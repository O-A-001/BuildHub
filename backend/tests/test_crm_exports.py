"""Содироти CRM (``CRMExportJob``) — service, task ва муҳофизҳо.

**Дар бораи URL.** Endpoint-ҳои содирот ҳанӯз ба ``apps/crm/urls.py`` васл
нашудаанд (васлкунӣ қадами ҷудогона аст ва он файл даст намехӯрад), бинобар ин
қариб ҳамаи тестҳо қабати SERVICE (``apps.crm.services_exports``) ва task-ҳоро
мустақим месанҷанд — маҳз ҳамон функсияҳое, ки ``views_exports`` даъват
мекунад. Маҷмӯа router-и худро ҳамроҳ НАМЕКУНАД. Ду тести охирини сатҳи HTTP
(``test_http_*``) то васл шудан МЕАФТАНД (404) — ин ҳолати интизоршуда аст ва
баъди васл онҳо бе тағйир сабз мешаванд.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад: содироти ҳар 6 target,
XLSX бе формула, экрани formula injection (= + - @ ва tab/CR), риояи филтрҳо,
ниқоб/хориҷи майдонҳои ҳассос, permission scope (ҳамон қоидаи analytics),
гейтҳои иҷозат, job-и худӣ/ширкати дигар, мӯҳлат (410), retry-бехатарӣ ва
тозакунӣ.
"""

from __future__ import annotations

import csv
import io
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from django.conf import settings
from django.test import override_settings
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.crm import services_exports as services
from apps.crm.export_models import CRMExportJob
from apps.crm.models import (
    ActivityType,
    CRMActivity,
    CRMContact,
    DealStage,
    Lead,
    Opportunity,
    PropertyShowing,
    SalesTeam,
)
from apps.crm.services_contacts import mask_contact_value
from apps.crm.services_opportunities import ensure_system_deal_stages
from apps.crm.tasks_exports import cleanup_expired_exports, run_export_job
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import authz
from apps.reservations.models import Reservation

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/crm/exports/"

#: Рақамҳои ягона барои constraint-ҳои unique (телефон, объект, рақами банд).
_SEQ = {"phone": 0, "unit": 0, "res": 0, "role": 0}


@pytest.fixture(autouse=True)
def _media_root(tmp_path):
    """Файлҳои содирот дар тестҳо ба ҷои муваққатӣ навишта мешаванд."""
    with override_settings(MEDIA_ROOT=str(tmp_path)):
        yield tmp_path


# --- ёрирасонҳо ---------------------------------------------------------------
def _checker(membership):
    """Санҷандаи иҷозат — ҳамон қарордоди ``views_exports._has_permission``."""
    return lambda code: authz.has_permission(membership, code)


def _grant(company, user, codes: tuple[str, ...]):
    """Узвият бо нақши фармоишӣ, ки МАҲЗ ҳамин кодҳоро медиҳад."""
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    _SEQ["role"] += 1
    role = Role.objects.create(
        company=company, code=f"custom-{_SEQ['role']}", name="Custom", is_custom=True
    )
    permissions = {p.code: p for p in Permission.objects.filter(code__in=codes)}
    missing = set(codes) - set(permissions)
    assert not missing, f"Кодҳои иҷозат ёфт нашуданд: {missing}"
    RolePermission.objects.bulk_create(
        [RolePermission(role=role, permission=permissions[code]) for code in codes]
    )
    MembershipRole.objects.create(membership=membership, role=role)
    return membership


def _contact(company, **extra) -> CRMContact:
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        display_name=extra.pop("display_name", f"Контакт {_SEQ['phone']}"),
        primary_phone=extra.pop("primary_phone", f"99290033{_SEQ['phone']:04d}"),
        **extra,
    )


def _lead(company, contact=None, **extra) -> Lead:
    return Lead.objects.create(company=company, contact=contact or _contact(company), **extra)


def _opportunity(company, **extra) -> Opportunity:
    lead = extra.pop("lead", None) or _lead(company)
    ensure_system_deal_stages(company)
    return Opportunity.objects.create(
        company=company,
        lead=lead,
        contact=lead.contact,
        stage=DealStage.objects.get(company=company, code=DealStage.Code.NEW),
        **extra,
    )


def _activity_type(company) -> ActivityType:
    row = ActivityType.objects.filter(company=company, code=ActivityType.Code.CALL).first()
    return row or ActivityType.objects.create(
        company=company, code=ActivityType.Code.CALL, name="Занг"
    )


def _activity(company, **extra) -> CRMActivity:
    return CRMActivity.objects.create(
        company=company,
        activity_type=_activity_type(company),
        contact=extra.pop("contact", None) or _contact(company),
        **extra,
    )


def _unit(company):
    from apps.projects.models import Project
    from apps.properties.models import Building, Unit

    _SEQ["unit"] += 1
    tag = f"EX{_SEQ['unit']}"
    project = Project.objects.create(company=company, name=tag, code=tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=tag,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _showing(company, **extra) -> PropertyShowing:
    start = extra.pop("start", None) or timezone.now()
    return PropertyShowing.objects.create(
        company=company,
        contact=extra.pop("contact", None) or _contact(company),
        unit=extra.pop("unit", None) or _unit(company),
        scheduled_start=start,
        scheduled_end=start + timedelta(hours=1),
        **extra,
    )


def _reservation(company, **extra) -> Reservation:
    _SEQ["res"] += 1
    return Reservation.objects.create(
        company=company,
        contact=extra.pop("contact", None) or _contact(company),
        unit=extra.pop("unit", None) or _unit(company),
        reservation_number=f"EX-{_SEQ['res']:05d}",
        **extra,
    )


_BUILDERS = {
    "contacts": _contact,
    "leads": _lead,
    "opportunities": _opportunity,
    "activities": _activity,
    "showings": _showing,
    "reservations": _reservation,
}

ALL_TARGETS = list(_BUILDERS)


def _make_job(company, actor, membership, target, fmt="csv", filters=None) -> CRMExportJob:
    return services.create_export_job(
        company=company,
        actor=actor,
        target=target,
        export_format=fmt,
        filters=filters or {},
        has_permission=_checker(membership),
    )


def _run(job) -> dict:
    return services.run_export(str(job.pk))


def _file_bytes(job) -> bytes:
    job.refresh_from_db()
    assert job.result_file_id is not None, job.error_note
    path = Path(settings.MEDIA_ROOT) / job.result_file.object_key
    return path.read_bytes()


def _rows(job) -> list[list[str]]:
    text = _file_bytes(job).decode("utf-8-sig")
    return list(csv.reader(io.StringIO(text)))


# --- 1. Содироти ҳар 6 target (CSV) ------------------------------------------
@pytest.mark.parametrize("target", ALL_TARGETS)
def test_export_each_target_csv(make_company, target):
    """Ҳар target як файли CSV бо сарлавҳа ва сатри маълумот месозад."""
    company, owner, membership = make_company("Acme", slug=f"acme-{target}")
    entity = _BUILDERS[target](company)
    job = _make_job(company, owner, membership, target)
    result = _run(job)
    assert result == {"status": "completed", "rows": 1}
    job.refresh_from_db()
    assert job.status == CRMExportJob.Status.COMPLETED
    assert job.row_count == 1
    rows = _rows(job)
    assert len(rows) == 2  # сарлавҳа + як сатр
    assert rows[0][0] == "id"
    assert str(entity.id) in [row[0] for row in rows[1:]]


def test_row_count_correct(make_company):
    """``row_count`` маҳз шумораи сатрҳои маълумот аст (бе сарлавҳа)."""
    company, owner, membership = make_company("Acme", slug="acme-count")
    for _index in range(3):
        _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["rows"] == 3
    job.refresh_from_db()
    assert job.row_count == 3
    assert len(_rows(job)) == 4


# --- 2. XLSX ------------------------------------------------------------------
def test_export_xlsx_contacts_headers_and_values(make_company):
    """XLSX: сарлавҳаҳо ва қиматҳо ҳамчун матн навишта мешаванд."""
    from openpyxl import load_workbook

    company, owner, membership = make_company("Acme", slug="acme-xlsx")
    contact = _contact(company, display_name="Karimov Ali")
    job = _make_job(company, owner, membership, "contacts", fmt="xlsx")
    assert _run(job)["status"] == "completed"
    workbook = load_workbook(io.BytesIO(_file_bytes(job)))
    sheet = workbook.active
    headers = [cell.value for cell in sheet[1]]
    assert headers[0] == "id"
    assert "display_name" in headers
    values = [cell.value for cell in sheet[2]]
    assert str(contact.id) in values
    assert "Karimov Ali" in values
    job.refresh_from_db()
    assert job.result_file.content_type == (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )


def test_export_xlsx_reservations_no_formula_cells(make_company):
    """XLSX ҳеҷ ҳуҷайраи формула надорад — ҳатто барои қимати =HYPERLINK."""
    from openpyxl import load_workbook

    company, owner, membership = make_company("Acme", slug="acme-xlsx2")
    contact = _contact(company, display_name='=HYPERLINK("http://evil.example")')
    _reservation(company, contact=contact)
    job = _make_job(company, owner, membership, "reservations", fmt="xlsx")
    assert _run(job)["status"] == "completed"
    workbook = load_workbook(io.BytesIO(_file_bytes(job)))
    sheet = workbook.active
    evil_seen = False
    for row in sheet.iter_rows():
        for cell in row:
            assert cell.data_type != "f", f"Формула дар {cell.coordinate}: {cell.value!r}"
            if isinstance(cell.value, str) and "HYPERLINK" in cell.value:
                evil_seen = True
                assert cell.value.startswith("'=")
    assert evil_seen


# --- 3. Formula injection -----------------------------------------------------
@pytest.mark.parametrize(
    "evil",
    [
        '=HYPERLINK("http://evil.example","x")',
        "+992 danger",
        "-cmd|' /C calc'!A0",
        "@SUM(1+9)*cmd",
    ],
)
def test_formula_injection_escaped_csv(make_company, evil):
    """Қимате, ки бо = + - @ сар мешавад, бо апостроф безарар мешавад."""
    company, owner, membership = make_company("Acme", slug="acme-inject")
    _contact(company, display_name=evil)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    rows = _rows(job)
    name_index = rows[0].index("display_name")
    assert rows[1][name_index] == "'" + evil


def test_tab_cr_prefixes_escaped(make_company):
    """Пешванди tab/CR низ безарар мешавад (Excel онҳоро махсус мехонад)."""
    company, owner, membership = make_company("Acme", slug="acme-tabcr")
    _contact(company, display_name="\tTAB-оғоз")
    _contact(company, display_name="\rCR-оғоз")
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    rows = _rows(job)
    name_index = rows[0].index("display_name")
    values = {row[name_index] for row in rows[1:]}
    assert values == {"'\tTAB-оғоз", "'\rCR-оғоз"}


def test_render_cell_numbers_and_dates_not_escaped():
    """Рақам/сана, ки худи мо месозем, апостроф намегирад (рақам мемонад)."""
    assert services.render_cell(Decimal("-5.00")) == "-5.00"
    assert services.render_cell(0) == "0"
    assert services.render_cell(None) == ""
    assert services.render_cell(True) == "true"
    moment = timezone.now()
    assert services.render_cell(moment) == moment.isoformat()
    # Матни озод бошад ҳатман безарар мешавад.
    assert services.render_cell("=1+1") == "'=1+1"


# --- 4. CSV барои Excel -------------------------------------------------------
def test_csv_quote_all_and_bom(make_company):
    """CSV бо BOM (utf-8-sig) ва QUOTE_ALL — Excel онро дуруст мекушояд."""
    company, owner, membership = make_company("Acme", slug="acme-bom")
    _contact(company, display_name="Раҳимова Нодира")
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    raw = _file_bytes(job)
    assert raw.startswith(b"\xef\xbb\xbf")
    first_line = raw.decode("utf-8-sig").splitlines()[0]
    assert first_line.startswith('"id","contact_type"')


def test_csv_roundtrip_special_characters(make_company):
    """Вергул, нохунак ва сатри нав дар қимат — баъди parse бетағйир."""
    tricky = 'Ivanov, "Ali"\nJr'
    company, owner, membership = make_company("Acme", slug="acme-quote")
    _contact(company, display_name=tricky)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    rows = _rows(job)
    name_index = rows[0].index("display_name")
    assert rows[1][name_index] == tricky


# --- 5. Риояи филтрҳо ---------------------------------------------------------
def test_leads_filter_status_respected(make_company):
    """Target-и leads маҳз филтрҳои leads-ро риоя мекунад."""
    company, owner, membership = make_company("Acme", slug="acme-lf")
    new_lead = _lead(company, status=Lead.Status.NEW)
    _lead(company, status=Lead.Status.CONTACTED)
    job = _make_job(company, owner, membership, "leads", filters={"status": "new"})
    assert _run(job)["rows"] == 1
    rows = _rows(job)
    assert rows[1][0] == str(new_lead.id)


def test_contacts_filter_city_respected(make_company):
    company, owner, membership = make_company("Acme", slug="acme-cf")
    match = _contact(company, city="Dushanbe")
    _contact(company, city="Khujand")
    job = _make_job(company, owner, membership, "contacts", filters={"city": "Dushanbe"})
    assert _run(job)["rows"] == 1
    assert _rows(job)[1][0] == str(match.id)


def test_reservations_filter_status_respected(make_company):
    company, owner, membership = make_company("Acme", slug="acme-rf")
    pending = _reservation(company, status=Reservation.Status.PENDING)
    _reservation(company, status=Reservation.Status.DRAFT)
    job = _make_job(company, owner, membership, "reservations", filters={"status": "pending"})
    assert _run(job)["rows"] == 1
    assert _rows(job)[1][0] == str(pending.id)


def test_boolean_filter_value_coerced(make_company):
    """Қимати bool-и JSON ба «true»-и филтр меафтад ва кор мекунад."""
    company, owner, membership = make_company("Acme", slug="acme-bool")
    vip = _contact(company, is_vip=True)
    _contact(company, is_vip=False)
    job = _make_job(company, owner, membership, "contacts", filters={"is_vip": True})
    assert _run(job)["rows"] == 1
    assert _rows(job)[1][0] == str(vip.id)


def test_unknown_filter_key_rejected(make_company):
    """Калиди берун аз FilterSet-и домен ҳангоми сохтан рад мешавад."""
    company, owner, membership = make_company("Acme", slug="acme-unk")
    with pytest.raises(err.ValidationError) as exc_info:
        _make_job(company, owner, membership, "leads", filters={"bogus": "1"})
    assert exc_info.value.details["unknown"] == ["bogus"]


def test_invalid_filter_value_rejected(make_company):
    """Қимати вайрон (санаи нодуруст) низ маҳз ҳангоми сохтан рад мешавад."""
    company, owner, membership = make_company("Acme", slug="acme-badval")
    with pytest.raises(err.ValidationError):
        _make_job(company, owner, membership, "leads", filters={"created_after": "not-a-date"})


# --- 6. Майдонҳои ҳассос ------------------------------------------------------
def test_sensitive_masked_without_permission(make_company, make_user):
    """Бе ``view_sensitive``: телефон/email ниқоб, document/notes ТАМОМАН нест."""
    company, _owner, _m = make_company("Acme", slug="acme-mask")
    _contact(
        company,
        primary_phone="992446006161",
        email="ali@example.com",
        document_reference="passport 1234",
        notes="махфӣ",
    )
    exporter = make_user()
    membership = _grant(company, exporter, ("crm_contact.export", "crm_analytics.view_company"))
    job = _make_job(company, exporter, membership, "contacts")
    assert _run(job)["status"] == "completed"
    rows = _rows(job)
    assert "document_reference" not in rows[0]
    assert "notes" not in rows[0]
    phone_index = rows[0].index("primary_phone")
    email_index = rows[0].index("email")
    assert "992446006161" not in rows[1][phone_index]
    assert rows[1][email_index] == str(mask_contact_value("email", "ali@example.com"))


def test_sensitive_full_with_permission(make_company, make_user):
    """Бо ``view_sensitive``: телефон/email пурра, document/notes ҳастанд."""
    company, _owner, _m = make_company("Acme", slug="acme-full")
    _contact(
        company,
        primary_phone="992446006161",
        email="ali@example.com",
        document_reference="passport 1234",
        notes="муштарии доимӣ",
    )
    exporter = make_user()
    membership = _grant(
        company,
        exporter,
        ("crm_contact.export", "crm_analytics.view_company", "crm_contact.view_sensitive"),
    )
    job = _make_job(company, exporter, membership, "contacts")
    assert _run(job)["status"] == "completed"
    rows = _rows(job)
    assert "document_reference" in rows[0]
    assert "notes" in rows[0]
    assert rows[1][rows[0].index("primary_phone")] == "992446006161"
    assert rows[1][rows[0].index("email")] == "ali@example.com"
    assert rows[1][rows[0].index("document_reference")] == "passport 1234"
    assert rows[1][rows[0].index("notes")] == "муштарии доимӣ"


def test_masked_phone_is_itself_sanitized(make_company, make_user):
    """Ниқоби телефон бо «+» сар мешавад — вай ҳам апостроф мегирад."""
    company, _owner, _m = make_company("Acme", slug="acme-maskesc")
    _contact(company, primary_phone="992446006161")
    exporter = make_user()
    membership = _grant(company, exporter, ("crm_contact.export", "crm_analytics.view_company"))
    job = _make_job(company, exporter, membership, "contacts")
    assert _run(job)["status"] == "completed"
    rows = _rows(job)
    cell = rows[1][rows[0].index("primary_phone")]
    expected = str(mask_contact_value("primary_phone", "992446006161"))
    assert expected.startswith("+")
    assert cell == "'" + expected


# --- 7. Гейтҳои иҷозат --------------------------------------------------------
def test_gate_contacts_denied_without_export_permission(make_company, make_user):
    company, _owner, _m = make_company("Acme", slug="acme-g1")
    user = make_user()
    membership = _grant(company, user, ("crm_contact.view",))
    with pytest.raises(err.PermissionDenied) as exc_info:
        _make_job(company, user, membership, "contacts")
    assert exc_info.value.details["required_permission"] == "crm_contact.export"


def test_gate_leads_denied_without_export_permission(make_company, make_user):
    company, _owner, _m = make_company("Acme", slug="acme-g2")
    user = make_user()
    membership = _grant(company, user, ("crm_lead.view",))
    with pytest.raises(err.PermissionDenied):
        _make_job(company, user, membership, "leads")


def test_gate_reservations_denied_without_export_permission(make_company, make_user):
    company, _owner, _m = make_company("Acme", slug="acme-g3")
    user = make_user()
    membership = _grant(company, user, ("reservation.view",))
    with pytest.raises(err.PermissionDenied):
        _make_job(company, user, membership, "reservations")


def test_gate_opportunities_requires_view_and_general(make_company, make_user):
    """Opportunity: view-и домен + гейти умумӣ — ҳарду якҷоя лозиманд."""
    company, _owner, _m = make_company("Acme", slug="acme-g4")
    only_view = make_user()
    membership_view = _grant(company, only_view, ("crm_opportunity.view",))
    with pytest.raises(err.PermissionDenied):
        _make_job(company, only_view, membership_view, "opportunities")

    only_general = make_user()
    membership_general = _grant(company, only_general, (services.GENERAL_EXPORT_PERMISSION,))
    with pytest.raises(err.PermissionDenied):
        _make_job(company, only_general, membership_general, "opportunities")

    both = make_user()
    membership_both = _grant(
        company, both, ("crm_opportunity.view", services.GENERAL_EXPORT_PERMISSION)
    )
    job = _make_job(company, both, membership_both, "opportunities")
    assert job.status == CRMExportJob.Status.PENDING


def test_gate_activities_requires_general(make_company, make_user):
    company, _owner, _m = make_company("Acme", slug="acme-g5")
    user = make_user()
    membership = _grant(company, user, ("crm_activity.view",))
    with pytest.raises(err.PermissionDenied):
        _make_job(company, user, membership, "activities")


def test_gate_showings_requires_general(make_company, make_user):
    company, _owner, _m = make_company("Acme", slug="acme-g6")
    user = make_user()
    membership = _grant(company, user, ("crm_showing.view",))
    with pytest.raises(err.PermissionDenied):
        _make_job(company, user, membership, "showings")


# --- 8. Permission scope (ҳамон қоидаи analytics) -----------------------------
def test_scope_own_only_assigned_rows(make_company, make_user):
    """Бо ``crm_analytics.view`` танҳо сатрҳои ба худи корбар таъиншуда."""
    company, _owner, _m = make_company("Acme", slug="acme-s1")
    agent = make_user()
    membership = _grant(company, agent, ("crm_lead.export", "crm_analytics.view"))
    mine = _lead(company, assigned_to=agent)
    _lead(company, assigned_to=make_user())  # сатри каси дигар
    job = _make_job(company, agent, membership, "leads")
    assert _run(job)["rows"] == 1
    assert _rows(job)[1][0] == str(mine.id)


def test_scope_own_excludes_unassigned(make_company, make_user):
    """Сатри БЕ масъул дар scope-и own намоён нест (ҳамон қоидаи analytics)."""
    company, _owner, _m = make_company("Acme", slug="acme-s2")
    agent = make_user()
    membership = _grant(company, agent, ("crm_lead.export", "crm_analytics.view"))
    _lead(company)  # unassigned
    job = _make_job(company, agent, membership, "leads")
    assert _run(job)["rows"] == 0


def test_scope_fallback_without_analytics_permission(make_company, make_user):
    """Бе ҳеҷ коди analytics scope ба МАҲДУДТАРИН (own) меафтад, на рад."""
    company, _owner, _m = make_company("Acme", slug="acme-s3")
    agent = make_user()
    membership = _grant(company, agent, ("crm_lead.export",))
    mine = _lead(company, assigned_to=agent)
    _lead(company)  # unassigned — берун аз own
    job = _make_job(company, agent, membership, "leads")
    assert _run(job)["rows"] == 1
    assert _rows(job)[1][0] == str(mine.id)


def test_scope_company_includes_all(make_company, make_user):
    """Бо ``view_company`` ҳамаи сатрҳо, аз ҷумла бе масъул, содир мешаванд."""
    company, _owner, _m = make_company("Acme", slug="acme-s4")
    exporter = make_user()
    membership = _grant(company, exporter, ("crm_lead.export", "crm_analytics.view_company"))
    _lead(company, assigned_to=make_user())
    _lead(company)  # unassigned
    job = _make_job(company, exporter, membership, "leads")
    assert _run(job)["rows"] == 2


def test_scope_team_includes_teammates(make_company, make_user):
    """Бо ``view_team`` сатрҳои аъзоёни дастаҳои корбар содир мешаванд."""
    company, _owner, _m = make_company("Acme", slug="acme-s5")
    agent = make_user()
    mate = make_user()
    stranger = make_user()
    membership = _grant(company, agent, ("crm_lead.export", "crm_analytics.view_team"))
    team = SalesTeam.objects.create(company=company, name="Team", code="team-a")
    team.members.add(agent, mate)
    mate_lead = _lead(company, assigned_to=mate)
    _lead(company, assigned_to=stranger)
    job = _make_job(company, agent, membership, "leads")
    assert _run(job)["rows"] == 1
    assert _rows(job)[1][0] == str(mate_lead.id)


# --- 9. Фаъолияти шахсӣ -------------------------------------------------------
def test_private_activity_excluded_without_permission(make_company, make_user):
    company, _owner, _m = make_company("Acme", slug="acme-p1")
    exporter = make_user()
    membership = _grant(
        company,
        exporter,
        ("crm_activity.view", services.GENERAL_EXPORT_PERMISSION, "crm_analytics.view_company"),
    )
    public = _activity(company, subject="Занг")
    _activity(company, subject="Махфӣ", is_private=True)
    job = _make_job(company, exporter, membership, "activities")
    assert _run(job)["rows"] == 1
    assert _rows(job)[1][0] == str(public.id)


def test_private_activity_included_with_permission(make_company, make_user):
    company, _owner, _m = make_company("Acme", slug="acme-p2")
    exporter = make_user()
    membership = _grant(
        company,
        exporter,
        (
            "crm_activity.view",
            services.GENERAL_EXPORT_PERMISSION,
            "crm_analytics.view_company",
            "crm_activity.view_private",
        ),
    )
    _activity(company, subject="Занг")
    _activity(company, subject="Махфӣ", is_private=True)
    job = _make_job(company, exporter, membership, "activities")
    assert _run(job)["rows"] == 2


# --- 10. Гейт ҳангоми иҷро аз нав санҷида мешавад -----------------------------
def test_run_rechecks_gate_and_fails_after_revocation(make_company, make_user):
    """Иҷозати байни дархост ва иҷро бозпасгирифта job-ро FAILED мекунад."""
    company, _owner, _m = make_company("Acme", slug="acme-revoke")
    user = make_user()
    Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    # Ҳангоми сохтан гейтро сунъӣ мегузарем — ҳолати «иҷозат баъдтар гирифта шуд».
    job = services.create_export_job(
        company=company,
        actor=user,
        target="contacts",
        export_format="csv",
        filters={},
        has_permission=lambda code: True,
    )
    result = _run(job)
    assert result["status"] == CRMExportJob.Status.FAILED
    job.refresh_from_db()
    assert job.status == CRMExportJob.Status.FAILED
    assert job.error_note == "permission_denied"
    assert job.result_file_id is None


# --- 11. Ҷудокунии tenant ва «job-ҳои худӣ» -----------------------------------
def test_job_of_other_company_invisible(make_company):
    """Job-и ширкати дигар ба queryset-и намоён намедарояд (-> 404)."""
    company_a, owner_a, _m_a = make_company("Acme", slug="acme-t1")
    company_b, owner_b, membership_b = make_company("Beta", slug="beta-t1")
    foreign_job = _make_job(company_b, owner_b, membership_b, "contacts")
    assert not CRMExportJob.objects.for_company(company_a).filter(pk=foreign_job.pk).exists()
    visible = services.visible_export_jobs(company=company_a, actor=owner_a)
    assert not visible.filter(pk=foreign_job.pk).exists()


def test_visible_jobs_only_own(make_company, make_user):
    """Дар як ширкат ҳам корбар танҳо job-ҳои ХУДРО мебинад."""
    company, owner, owner_membership = make_company("Acme", slug="acme-own")
    owner_job = _make_job(company, owner, owner_membership, "contacts")
    colleague = make_user()
    _grant(company, colleague, ("crm_contact.export",))
    visible = services.visible_export_jobs(company=company, actor=colleague)
    assert not visible.filter(pk=owner_job.pk).exists()
    assert services.visible_export_jobs(company=company, actor=owner).count() == 1


# --- 12. Download URL ---------------------------------------------------------
def test_download_url_success_and_audit(make_company):
    company, owner, membership = make_company("Acme", slug="acme-dl")
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    job.refresh_from_db()
    url, expires_in = services.issue_export_download_url(
        job=job, actor=owner, has_permission=_checker(membership)
    )
    assert job.result_file.object_key in url
    assert expires_in == int(settings.FILE_SIGNED_URL_TTL)
    assert AuditEvent.objects.filter(
        company=company, action="crm_export.downloaded", entity_id=str(job.pk)
    ).exists()


def test_download_after_expiry_returns_410(make_company):
    company, owner, membership = make_company("Acme", slug="acme-exp")
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    CRMExportJob.objects.filter(pk=job.pk).update(expires_at=timezone.now() - timedelta(hours=1))
    job.refresh_from_db()
    with pytest.raises(err.AppError) as exc_info:
        services.issue_export_download_url(job=job, actor=owner)
    assert exc_info.value.code == "export_expired"
    assert exc_info.value.http_status == 410


def test_download_expired_status_returns_410(make_company):
    company, owner, membership = make_company("Acme", slug="acme-exp2")
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    CRMExportJob.objects.filter(pk=job.pk).update(status=CRMExportJob.Status.EXPIRED)
    job.refresh_from_db()
    with pytest.raises(err.AppError) as exc_info:
        services.issue_export_download_url(job=job, actor=owner)
    assert exc_info.value.code == "export_expired"
    assert exc_info.value.http_status == 410


def test_download_not_ready_returns_409(make_company):
    company, owner, membership = make_company("Acme", slug="acme-nr")
    job = _make_job(company, owner, membership, "contacts")  # pending, ҳанӯз иҷро нашудааст
    with pytest.raises(err.AppError) as exc_info:
        services.issue_export_download_url(job=job, actor=owner)
    assert exc_info.value.code == "export_not_ready"
    assert exc_info.value.http_status == 409


def test_download_failed_returns_409(make_company):
    company, owner, membership = make_company("Acme", slug="acme-fail")
    job = _make_job(company, owner, membership, "contacts")
    services.mark_export_failed(job.pk, note="internal_error")
    job.refresh_from_db()
    with pytest.raises(err.AppError) as exc_info:
        services.issue_export_download_url(job=job, actor=owner)
    assert exc_info.value.code == "export_failed"
    assert exc_info.value.http_status == 409


# --- 13. Retry-бехатарӣ -------------------------------------------------------
def test_retry_does_not_create_second_file(make_company):
    """Расонидани такрории task файли дуюм намесозад ва job-ро вайрон намекунад."""
    company, owner, membership = make_company("Acme", slug="acme-retry")
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    first = run_export_job(str(job.pk))
    assert first["status"] == "completed"
    second = run_export_job(str(job.pk))
    assert second.get("skipped") is True
    assert FileObject.objects.filter(company=company, category="crm/exports").count() == 1
    job.refresh_from_db()
    assert job.status == CRMExportJob.Status.COMPLETED
    assert job.row_count == 1


def test_processing_claim_not_taken_twice(make_company):
    """Job-и дар ҳолати processing аз нав гирифта намешавад (файли дуюм нест)."""
    company, owner, membership = make_company("Acme", slug="acme-claim")
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    CRMExportJob.objects.filter(pk=job.pk).update(status=CRMExportJob.Status.PROCESSING)
    result = _run(job)
    assert result == {"status": CRMExportJob.Status.PROCESSING.value, "skipped": True}
    assert FileObject.objects.filter(company=company, category="crm/exports").count() == 0


# --- 14. Тозакунӣ -------------------------------------------------------------
def test_cleanup_expires_job_and_deletes_file(make_company):
    company, owner, membership = make_company("Acme", slug="acme-cl1")
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    CRMExportJob.objects.filter(pk=job.pk).update(expires_at=timezone.now() - timedelta(hours=1))

    result = cleanup_expired_exports()
    assert result["expired"] == 1
    job.refresh_from_db()
    assert job.status == CRMExportJob.Status.EXPIRED
    file_object = FileObject.all_objects.get(pk=job.result_file_id)
    assert file_object.status == FileObject.Status.DELETED
    assert AuditEvent.objects.filter(
        company=company, action="crm_export.expired", entity_id=str(job.pk)
    ).exists()


def test_cleanup_idempotent(make_company):
    company, owner, membership = make_company("Acme", slug="acme-cl2")
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    CRMExportJob.objects.filter(pk=job.pk).update(expires_at=timezone.now() - timedelta(hours=1))
    assert cleanup_expired_exports()["expired"] == 1
    second = cleanup_expired_exports()
    assert second["expired"] == 0
    assert second["scanned"] == 0


def test_cleanup_leaves_fresh_jobs_alone(make_company):
    company, owner, membership = make_company("Acme", slug="acme-cl3")
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    assert cleanup_expired_exports()["scanned"] == 0
    job.refresh_from_db()
    assert job.status == CRMExportJob.Status.COMPLETED


def test_cleanup_expires_stale_pending_job(make_company):
    """Job-и pending-и мӯҳлаташ гузашта низ expired мешавад (файл надорад)."""
    company, owner, membership = make_company("Acme", slug="acme-cl4")
    job = _make_job(company, owner, membership, "contacts")
    CRMExportJob.objects.filter(pk=job.pk).update(expires_at=timezone.now() - timedelta(hours=1))
    assert cleanup_expired_exports()["expired"] == 1
    job.refresh_from_db()
    assert job.status == CRMExportJob.Status.EXPIRED


# --- 15. Файли натиҷа ва мӯҳлат -----------------------------------------------
def test_result_file_private_and_tenant_prefixed(make_company):
    company, owner, membership = make_company("Acme", slug="acme-priv")
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    assert _run(job)["status"] == "completed"
    job.refresh_from_db()
    file_object = job.result_file
    assert file_object.is_private is True
    assert file_object.object_key.startswith(f"companies/{company.id}/crm/exports/")
    assert file_object.original_filename.startswith("crm-contacts-")
    assert file_object.original_filename.endswith(".csv")
    assert file_object.status == FileObject.Status.READY
    assert file_object.size == len(_file_bytes(job))
    assert len(file_object.checksum) == 64  # sha256 hex


def test_expires_at_default_24_hours(make_company):
    company, owner, membership = make_company("Acme", slug="acme-ttl")
    job = _make_job(company, owner, membership, "contacts")
    delta = job.expires_at - timezone.now()
    assert timedelta(hours=23, minutes=55) < delta <= timedelta(hours=24, minutes=5)


def test_expires_at_env_override(make_company):
    company, owner, membership = make_company("Acme", slug="acme-ttl2")
    with override_settings(CRM_EXPORT_TTL_HOURS=1):
        job = _make_job(company, owner, membership, "contacts")
    delta = job.expires_at - timezone.now()
    assert timedelta(minutes=55) < delta <= timedelta(hours=1, minutes=5)


def test_max_rows_cap_fails_job(make_company):
    """Ҳадди сатрҳо job-ро бо коди устувор ноком мекунад, на файли азим."""
    company, owner, membership = make_company("Acme", slug="acme-cap")
    _contact(company)
    _contact(company)
    job = _make_job(company, owner, membership, "contacts")
    with override_settings(CRM_EXPORT_MAX_ROWS=1):
        result = _run(job)
    assert result["status"] == CRMExportJob.Status.FAILED
    job.refresh_from_db()
    assert job.error_note == "bulk_limit_exceeded"
    assert job.result_file_id is None


def test_invalid_target_and_format_rejected(make_company):
    company, owner, membership = make_company("Acme", slug="acme-bad")
    with pytest.raises(err.ValidationError):
        _make_job(company, owner, membership, "bogus")
    with pytest.raises(err.ValidationError):
        _make_job(company, owner, membership, "contacts", fmt="pdf")


def test_create_records_audit(make_company):
    company, owner, membership = make_company("Acme", slug="acme-audit")
    job = _make_job(company, owner, membership, "leads")
    assert AuditEvent.objects.filter(
        company=company, action="crm_export.requested", entity_id=str(job.pk)
    ).exists()


# --- 16. Сатҳи HTTP (то васл шудани URL-ҳо МЕАФТАНД — ниг. docstring) ---------
def test_http_create_export_job(make_company, auth_client):
    """POST /api/v1/crm/exports/ — баъди васл 201 медиҳад (ҳоло 404)."""
    company, owner, _membership = make_company("Acme", slug="acme-http1")
    _contact(company)
    client = auth_client(owner, company)
    response = client.post(URL, {"target": "contacts", "format": "csv"}, format="json")
    assert response.status_code == 201, response.content
    body = response.json()
    assert body["target"] == "contacts"
    assert body["status"] in ("pending", "completed")
    assert "object_key" not in body


def test_http_list_only_own_jobs(make_company, auth_client):
    """GET /api/v1/crm/exports/ — рӯйхати job-ҳои худӣ (ҳоло 404 то васл)."""
    company, owner, membership = make_company("Acme", slug="acme-http2")
    _make_job(company, owner, membership, "contacts")
    client = auth_client(owner, company)
    response = client.get(URL)
    assert response.status_code == 200, response.content
    assert response.json()["count"] == 1
