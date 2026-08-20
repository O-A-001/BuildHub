"""Phase 5.4 — ҳисоботи рӯзонаи объект (``apps.construction``).

**Дар бораи URL — қоидаи ҷиддӣ.** Ин файл ҲЕҶ ГОҲ URLconf-и худро намесозад
ва ``settings.ROOT_URLCONF``-ро иваз намекунад. Пештар маҳз ҳамин ҳилла
(router-и маҳаллӣ + ``ROOT_URLCONF = __name__``) ба тестҳо иҷозат медод, ки
сабз бошанд, дар ҳоле ки домен ба барномаи воқеӣ ВАСЛ НАШУДА буд — ҳамон
камбудие, ки дар Phase 4.5 каталогро то браузер бурд. Ҳоло ҳамаи дархостҳо
аз URLconf-и ВОҚЕИИ лоиҳа (``config.urls`` → ``apps.common.api.urls_v1`` →
``apps.construction.urls``) мегузаранд, бинобар ин канда шудани сабти router
фавран сурх мешавад (ниг. ``test_routes_are_mounted_in_the_project_urlconf``).

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад: ягонагии рӯз/баст (ҳам дар
service, ҳам дар база), матритсаи гузариш, қулфи ҳисоботи супоридашуда,
ҷудоии вазифа (муаллиф худашро тасдиқ карда наметавонад), сиёсати санаи
оянда, ҷудокунии tenant (404, на 403), иҷозат (403 бо
``details.required_permission``), version-и кӯҳна (409) ва он ки ҳар гузариш
дар ``ConstructionStatusHistory`` сатри худро мемонад.
"""

from __future__ import annotations

import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from django.apps import apps as django_apps
from django.db import IntegrityError, transaction
from django.urls import reverse
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.construction.models import (
    ConstructionLocation,
    ConstructionProjectSettings,
    ConstructionRoleAssignment,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
from apps.construction.models_daily import (
    DailyReportAttachment,
    DailyReportEquipmentEntry,
    DailyReportIssue,
    DailyReportMaterialNote,
    DailyReportWorkEntry,
    DailyReportWorkerEntry,
    DailySiteReport,
)
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = pytest.mark.django_db

URL = "/api/v1/construction/daily-reports/"

#: Рақами ягона барои constraint-и ``uq_project_company_code``.
_SEQ = {"project": 0}


# --- ёридиҳандаҳо ------------------------------------------------------------
#
# *** ДОИРАИ ЛОИҲА ДАР ИН ФАЙЛ ***
#
# Аз лаҳзаи ба кор даромадани доираи ЛОИҲА (``authz.project_scope_ids``)
# корбари бе ``project.view_all`` ва бе ``ConstructionRoleAssignment`` доираи
# ``()`` мегирад — яъне ҳар ҳисоботи рӯзона барояш 404 мешавад.
#
# Ҳамаи тестҳои ин файл дар бораи ГУЗАРИШҲОи ҳолат ва ИҶОЗАТанд («оё муҳандис
# тасдиқ карда метавонад?»), на дар бораи доира. Барои он ки ҷавоби интизорӣ
# бетағйир монад, ҳар узв ба ҳар лоиҳаи ҳамон ширкат таъин мешавад — новобаста
# аз тартиби сохтани онҳо (баъзе тестҳо аввал лоиҳа месозанд, баъзеашон аввал
# корбар), бинобар ин ҳарду ёридиҳанда ҳамдигарро пурра мекунанд.
def _link_scope(company, *, user=None, project=None) -> None:
    users = (
        [user]
        if user is not None
        else [membership.user for membership in Membership.objects.filter(company=company)]
    )
    projects = [project] if project is not None else list(Project.objects.filter(company=company))
    for target_user in users:
        for target_project in projects:
            ConstructionRoleAssignment.objects.get_or_create(
                company=company,
                project=target_project,
                user=target_user,
                role=ConstructionRoleAssignment.Role.ENGINEER,
            )


def _member(company, user, role="engineer") -> Membership:
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    _link_scope(company, user=user)
    return membership


def _project(company, **extra) -> Project:
    _SEQ["project"] += 1
    tag = f"DR{_SEQ['project']}"
    project = Project.objects.create(company=company, name=f"Лоиҳа {tag}", code=tag, **extra)
    _link_scope(company, project=project)
    return project


def _settings_row(project, **extra) -> ConstructionProjectSettings:
    return ConstructionProjectSettings.objects.create(
        company=project.company, project=project, **extra
    )


def _location(company, project, **extra) -> ConstructionLocation:
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.PROJECT,
        label=extra.pop("label", "Тамоми объект"),
        **extra,
    )


def _wbs(company, project, code="WBS-1") -> WorkBreakdownNode:
    return WorkBreakdownNode.objects.create(
        company=company, project=project, code=code, name=f"Гиреҳ {code}"
    )


def _today(offset: int = 0):
    return timezone.localdate() + timedelta(days=offset)


def _error(response) -> dict:
    return response.json()["error"]


def _payload(project, *, report_date=None, **extra) -> dict:
    body = {
        "project": str(project.id),
        "report_date": (report_date or _today(-1)).isoformat(),
        "shift": "day",
        "worker_count": 12,
    }
    body.update(extra)
    return body


def _create(client, project, **extra):
    return client.post(URL, _payload(project, **extra), format="json")


def _post(client, report_id, action: str, body: dict):
    return client.post(f"{URL}{report_id}/{action}/", body, format="json")


def _make_report(client, project, **extra) -> dict:
    resp = _create(client, project, **extra)
    assert resp.status_code == 201, resp.json()
    return resp.json()


# =============================================================================
# А. Сохтан, ягонагӣ ва сиёсати сана
# =============================================================================
def test_create_returns_draft_with_all_collections(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    location = _location(company, project)
    node = _wbs(company, project)
    body = _payload(
        project,
        weather="rain",
        temperature_c="18.50",
        site_conditions="Замин тар аст.",
        work_entries=[
            {
                "wbs_node": str(node.id),
                "location": str(location.id),
                "description": "Бетонрезии таҳкурсӣ",
                "quantity": "12.500",
                "unit_of_measure": "м3",
            }
        ],
        worker_entries=[{"trade": "бетонрез", "count": 6, "hours": "8.00"}],
        equipment_entries=[{"label": "Кран", "hours_used": "6.00", "downtime_hours": "2.00"}],
        material_notes=[
            {
                "kind": "delivered",
                "material_label": "Семент",
                "quantity": "3.000",
                "unit_of_measure": "т",
            }
        ],
        issues=[{"severity": "high", "description": "Бетон дер омад"}],
    )
    resp = auth_client(owner, company).post(URL, body, format="json")
    assert resp.status_code == 201, resp.json()
    data = resp.json()
    assert data["status"] == "draft"
    assert data["author"] == str(owner.id)
    assert data["weather"] == "rain"
    assert data["temperature_c"] == "18.50"
    assert len(data["work_entries"]) == 1
    assert len(data["worker_entries"]) == 1
    assert len(data["equipment_entries"]) == 1
    assert len(data["material_notes"]) == 1
    assert len(data["issues"]) == 1


def test_create_stores_decimal_not_float(make_company, auth_client):
    """Ҳарорат ва миқдор ``Decimal`` мемонанд — на float-и думдор."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    node = _wbs(company, project)
    data = _make_report(
        auth_client(owner, company),
        project,
        temperature_c="-7.25",
        work_entries=[
            {
                "wbs_node": str(node.id),
                "description": "Изолятсия",
                "quantity": "0.125",
                "unit_of_measure": "м2",
            }
        ],
    )
    report = DailySiteReport.objects.get(pk=data["id"])
    assert report.temperature_c == Decimal("-7.25")
    assert report.work_entries.get().quantity == Decimal("0.125")


def test_create_writes_status_history(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    data = _make_report(auth_client(owner, company), project)
    row = ConstructionStatusHistory.objects.get(entity_id=data["id"])
    assert (row.entity_type, row.from_status, row.to_status) == ("daily_report", "", "draft")
    assert row.project_id == project.id


def test_create_writes_audit_event(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    data = _make_report(auth_client(owner, company), project)
    event = AuditEvent.objects.get(action="construction_daily_report.created")
    assert event.entity_id == data["id"]
    assert event.new_values["shift"] == "day"


def test_second_report_for_same_date_and_shift_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    _make_report(client, project)
    resp = _create(client, project)
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "daily_report_already_exists"
    assert _error(resp)["details"]["shift"] == "day"


def test_same_date_different_shift_is_allowed(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    _make_report(client, project, shift="day")
    assert _create(client, project, shift="night").status_code == 201


def test_database_constraint_blocks_duplicate_slot(make_company):
    """Кафолат аз constraint меояд, на аз санҷиши Python."""
    from apps.accounts.models import User
    from apps.companies.services import provision_company

    owner = User.objects.create_user(email="c@example.com", password="Str0ng-Passw0rd!")
    company, _membership, _ = provision_company(name="Gamma", owner_user=owner, slug="gamma")
    project = _project(company)
    DailySiteReport.objects.create(
        company=company, project=project, report_date=_today(-1), shift="day"
    )
    with pytest.raises(IntegrityError), transaction.atomic():
        DailySiteReport.objects.create(
            company=company, project=project, report_date=_today(-1), shift="day"
        )


def test_future_date_rejected_by_default(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    resp = _create(auth_client(owner, company), project, report_date=_today(3))
    assert resp.status_code == 422, resp.json()
    assert _error(resp)["code"] == "schedule_date_invalid"
    assert _error(resp)["details"]["reason"] == "future_not_allowed"


def test_future_date_allowed_when_project_settings_permit(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    _settings_row(project, allow_future_daily_report=True)
    resp = _create(auth_client(owner, company), project, report_date=_today(3))
    assert resp.status_code == 201, resp.json()


def test_today_and_past_dates_are_always_allowed(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    assert _create(client, project, report_date=_today(0)).status_code == 201
    assert _create(client, project, report_date=_today(-30)).status_code == 201


def test_broken_project_timezone_falls_back_to_server_date(make_company, auth_client):
    """Танзимоти нодурусти минтақа набояд ҳисоботро блок кунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    _settings_row(project, timezone="Nowhere/Nocity")
    assert _create(auth_client(owner, company), project, report_date=_today(0)).status_code == 201


# =============================================================================
# Б. Санҷиши сатрҳо ва истинодҳо
# =============================================================================
def test_work_entry_without_target_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    resp = _create(
        auth_client(owner, company),
        project,
        work_entries=[{"description": "Кор бе ҷой"}],
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"


def test_work_entry_quantity_requires_unit(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    node = _wbs(company, project)
    resp = _create(
        auth_client(owner, company),
        project,
        work_entries=[{"wbs_node": str(node.id), "description": "Девор", "quantity": "10.000"}],
    )
    assert resp.status_code == 400, resp.json()
    fields = {item["field"] for item in _error(resp)["details"]}
    assert "work_entries.0.unit_of_measure" in fields


def test_work_entry_wbs_from_other_project_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    other_node = _wbs(company, _project(company), code="OTHER-1")
    resp = _create(
        auth_client(owner, company),
        project,
        work_entries=[{"wbs_node": str(other_node.id), "description": "Кор"}],
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "hierarchy_mismatch"


def test_work_entry_wbs_of_other_company_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    project = _project(company_a)
    foreign_node = _wbs(company_b, _project(company_b), code="B-1")
    resp = _create(
        auth_client(owner_a, company_a),
        project,
        work_entries=[{"wbs_node": str(foreign_node.id), "description": "Кор"}],
    )
    assert resp.status_code == 404, resp.json()
    assert _error(resp)["code"] == "wbs_node_not_found"


def test_work_entry_location_from_other_project_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    foreign_location = _location(company, _project(company))
    resp = _create(
        auth_client(owner, company),
        project,
        work_entries=[{"location": str(foreign_location.id), "description": "Кор"}],
    )
    assert resp.status_code == 422, resp.json()
    assert _error(resp)["code"] == "construction_location_invalid"


def test_equipment_hours_over_a_day_are_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    resp = _create(
        auth_client(owner, company),
        project,
        equipment_entries=[{"label": "Кран", "hours_used": "20.00", "downtime_hours": "10.00"}],
    )
    assert resp.status_code == 400, resp.json()


def test_worker_entry_count_must_be_positive(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    resp = _create(
        auth_client(owner, company),
        project,
        worker_entries=[{"trade": "сувоқчӣ", "count": 0, "hours": "8.00"}],
    )
    assert resp.status_code == 400, resp.json()


def test_temperature_out_of_range_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    resp = _create(auth_client(owner, company), project, temperature_c="250.00")
    assert resp.status_code == 400, resp.json()


def test_worker_entry_exposes_man_hours(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    data = _make_report(
        auth_client(owner, company),
        project,
        worker_entries=[{"trade": "бетонрез", "count": 5, "hours": "7.50"}],
    )
    assert Decimal(data["worker_entries"][0]["man_hours"]) == Decimal("37.50")


#: Моделҳое, ки сохтани ҳисобот бо қайди мавод ҲАҚ дорад ба онҳо сатр илова
#: кунад. Рӯйхат ДАСТӢ навишта шудааст — маҳз ин рӯйхат кафолати «қайди мавод
#: ҳуҷҷати анбор намесозад»-ро нигоҳ медорад. Агар рӯзе дар ``services_daily``
#: навиштан ба модели ҳаракати анбор (ё ба ҳар модели дигар) илова шавад,
#: диффи поён онро ҳатман нишон медиҳад ва тест бо НОМИ он модел сурх мешавад.
_MODELS_A_REPORT_MAY_TOUCH: frozenset[str] = frozenset(
    {
        "construction.DailySiteReport",
        "construction.DailyReportMaterialNote",
        "construction.ConstructionStatusHistory",
        "audit.AuditEvent",
    }
)


def _row_counts() -> dict[str, int]:
    """Шумораи сатрҳои ҲАМАИ моделҳои лоиҳа — снапшоти пеш/баъд.

    ``_base_manager`` истифода мешавад, на ``objects``: manager-и пешфарз
    сатрҳои нарм-ҳазфшударо пинҳон мекунад ва навиштани ноаён метавонад аз
    назар дур монад.
    """
    return {model._meta.label: model._base_manager.count() for model in django_apps.get_models()}


def test_material_note_touches_no_model_outside_the_daily_report(make_company, auth_client):
    """Қайди мавод МУШОҲИДА аст — ҳеҷ ҳуҷҷати анбор (ва ҳеҷ модели дигар) намесозад.

    Тести пештара тавтология буд: он ``DailyReportMaterialNote.objects.count()``
    -ро месанҷид, яъне ХУДИ ҳамон моделро. Ҳатто агар service ҳаракати анбор
    месохт, он сабз мемонд. Ин ҷо диффи ПУРРАИ базаи додаҳо гирифта мешавад,
    бинобар ин навиштани ҳар модели бегона фавран ошкор мешавад.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)

    before = _row_counts()
    data = _make_report(
        client,
        project,
        material_notes=[
            {
                "kind": "shortage",
                "material_label": "Арматура",
                "quantity": "2.000",
                "unit_of_measure": "т",
            }
        ],
    )
    after = _row_counts()

    note = DailyReportMaterialNote.objects.get(report_id=data["id"])
    assert note.kind == "shortage"
    assert note.quantity == Decimal("2.000")

    touched = {label for label, count in after.items() if count != before.get(label, 0)}
    assert touched == _MODELS_A_REPORT_MAY_TOUCH, f"моделҳои ғайричашмдошт: {sorted(touched)}"


# =============================================================================
# В. Таҳрир, replace-all ва қулфи ҳолат
# =============================================================================
def test_update_replaces_collection(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    node = _wbs(company, project)
    client = auth_client(owner, company)
    data = _make_report(
        client,
        project,
        work_entries=[{"wbs_node": str(node.id), "description": "Аввал"}],
    )
    resp = client.patch(
        f"{URL}{data['id']}/",
        {
            "expected_version": data["row_version"],
            "work_entries": [
                {"wbs_node": str(node.id), "description": "Дуюм"},
                {"wbs_node": str(node.id), "description": "Сеюм"},
            ],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    descriptions = [row["description"] for row in resp.json()["work_entries"]]
    assert descriptions == ["Дуюм", "Сеюм"]


def test_update_without_collection_key_keeps_rows(make_company, auth_client):
    """Калиди набуда = «даст нарасон»; калиди холӣ = «тоза кун»."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    node = _wbs(company, project)
    client = auth_client(owner, company)
    data = _make_report(
        client, project, work_entries=[{"wbs_node": str(node.id), "description": "Кор"}]
    )
    resp = client.patch(
        f"{URL}{data['id']}/",
        {"expected_version": data["row_version"], "worker_count": 33},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["worker_count"] == 33
    assert len(resp.json()["work_entries"]) == 1


def test_update_with_empty_list_clears_rows(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    node = _wbs(company, project)
    client = auth_client(owner, company)
    data = _make_report(
        client, project, work_entries=[{"wbs_node": str(node.id), "description": "Кор"}]
    )
    resp = client.patch(
        f"{URL}{data['id']}/",
        {"expected_version": data["row_version"], "work_entries": []},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["work_entries"] == []


def test_update_with_stale_version_returns_409(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    body = {"expected_version": data["row_version"], "worker_count": 5}
    assert client.patch(f"{URL}{data['id']}/", body, format="json").status_code == 200
    stale = client.patch(f"{URL}{data['id']}/", body, format="json")
    assert stale.status_code == 409, stale.json()
    assert _error(stale)["code"] == "stale_version"


def test_update_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    resp = client.patch(f"{URL}{data['id']}/", {"worker_count": 4}, format="json")
    assert resp.status_code == 400, resp.json()


def test_submitted_report_cannot_be_edited(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    submitted = _post(client, data["id"], "submit", {"expected_version": data["row_version"]})
    assert submitted.status_code == 200, submitted.json()
    resp = client.patch(
        f"{URL}{data['id']}/",
        {"expected_version": submitted.json()["row_version"], "worker_count": 9},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "immutable_record"
    assert _error(resp)["details"]["reason"] == "report_locked"


def test_reopened_report_can_be_edited_again(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("author@example.com")
    _member(company, author, "engineer")
    author_client = auth_client(author, company)
    owner_client = auth_client(owner, company)

    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    reopened = _post(
        owner_client,
        data["id"],
        "reopen",
        {"expected_version": submitted["row_version"], "reason": "Рақами коргарон нодуруст"},
    )
    assert reopened.status_code == 200, reopened.json()
    resp = author_client.patch(
        f"{URL}{data['id']}/",
        {"expected_version": reopened.json()["row_version"], "worker_count": 41},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["worker_count"] == 41


def test_changing_shift_into_taken_slot_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    day = _make_report(client, project, shift="day")
    night = _make_report(client, project, shift="night")
    resp = client.patch(
        f"{URL}{night['id']}/",
        {"expected_version": night["row_version"], "shift": "day"},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "daily_report_already_exists"
    assert DailySiteReport.objects.get(pk=day["id"]).shift == "day"


# =============================================================================
# Г. Матритсаи гузариш
# =============================================================================
def test_submit_moves_draft_to_submitted(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    resp = _post(client, data["id"], "submit", {"expected_version": data["row_version"]})
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == "submitted"
    assert resp.json()["submitted_at"] is not None


def test_approve_directly_from_draft_is_invalid(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    resp = _post(client, data["id"], "approve", {"expected_version": data["row_version"]})
    assert resp.status_code == 422, resp.json()
    assert _error(resp)["code"] == "daily_report_transition_invalid"
    assert _error(resp)["details"]["allowed"] == ["submitted"]


def test_approved_report_cannot_be_submitted_again(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("a1@example.com")
    _member(company, author, "engineer")
    author_client = auth_client(author, company)
    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    approved = _post(
        auth_client(owner, company),
        data["id"],
        "approve",
        {"expected_version": submitted["row_version"]},
    ).json()
    resp = _post(author_client, data["id"], "submit", {"expected_version": approved["row_version"]})
    assert resp.status_code == 422, resp.json()
    assert _error(resp)["details"]["allowed"] == ["reopened"]


def test_reject_requires_reason(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("a2@example.com")
    _member(company, author, "engineer")
    author_client = auth_client(author, company)
    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    resp = _post(
        auth_client(owner, company),
        data["id"],
        "reject",
        {"expected_version": submitted["row_version"], "reason": "   "},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    assert _error(resp)["details"]["field"] == "reason"


def test_reject_stores_reason_and_allows_resubmit(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("a3@example.com")
    _member(company, author, "engineer")
    author_client = auth_client(author, company)
    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    rejected = _post(
        auth_client(owner, company),
        data["id"],
        "reject",
        {"expected_version": submitted["row_version"], "reason": "Сатри техника нест"},
    )
    assert rejected.status_code == 200, rejected.json()
    assert rejected.json()["status"] == "rejected"
    assert rejected.json()["reject_reason"] == "Сатри техника нест"

    again = _post(
        author_client,
        data["id"],
        "submit",
        {"expected_version": rejected.json()["row_version"]},
    )
    assert again.status_code == 200, again.json()
    # Сабаби рад бо супоридани нав пок мешавад — вагарна ҳисоботи дурусти
    # ҳозира сабаби кӯҳнаи радро нигоҳ медошт.
    assert again.json()["reject_reason"] == ""


def test_rejected_report_is_editable(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("a4@example.com")
    _member(company, author, "engineer")
    author_client = auth_client(author, company)
    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    rejected = _post(
        auth_client(owner, company),
        data["id"],
        "reject",
        {"expected_version": submitted["row_version"], "reason": "нодуруст"},
    ).json()
    resp = author_client.patch(
        f"{URL}{data['id']}/",
        {"expected_version": rejected["row_version"], "worker_count": 7},
        format="json",
    )
    assert resp.status_code == 200, resp.json()


def test_author_cannot_approve_own_report(make_company, auth_client):
    """Ҷудоии вазифа: ҳатто соҳиби иҷозат ҳисоботи ХУДРО тасдиқ намекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    submitted = _post(
        client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    resp = _post(client, data["id"], "approve", {"expected_version": submitted["row_version"]})
    assert resp.status_code == 422, resp.json()
    assert _error(resp)["code"] == "daily_report_transition_invalid"
    assert _error(resp)["details"]["reason"] == "author_cannot_approve"


def test_another_user_can_approve_and_becomes_supervisor(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("a5@example.com")
    _member(company, author, "engineer")
    author_client = auth_client(author, company)
    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    resp = _post(
        auth_client(owner, company),
        data["id"],
        "approve",
        {"expected_version": submitted["row_version"]},
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == "approved"
    assert resp.json()["supervisor"] == str(owner.id)
    assert resp.json()["approved_at"] is not None


def test_reopen_requires_reason(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("a6@example.com")
    _member(company, author, "engineer")
    author_client = auth_client(author, company)
    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    approved = _post(
        auth_client(owner, company),
        data["id"],
        "approve",
        {"expected_version": submitted["row_version"]},
    ).json()
    resp = _post(
        auth_client(owner, company),
        data["id"],
        "reopen",
        {"expected_version": approved["row_version"]},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["field"] == "reason"


def test_reopen_clears_approval_stamps(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("a7@example.com")
    _member(company, author, "engineer")
    author_client = auth_client(author, company)
    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    approved = _post(
        auth_client(owner, company),
        data["id"],
        "approve",
        {"expected_version": submitted["row_version"]},
    ).json()
    reopened = _post(
        auth_client(owner, company),
        data["id"],
        "reopen",
        {"expected_version": approved["row_version"], "reason": "Ислоҳи ҳисоб"},
    )
    assert reopened.status_code == 200, reopened.json()
    assert reopened.json()["status"] == "reopened"
    assert reopened.json()["approved_at"] is None
    assert reopened.json()["submitted_at"] is None


def test_transition_with_stale_version_returns_409(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    assert (
        _post(client, data["id"], "submit", {"expected_version": data["row_version"]}).status_code
        == 200
    )
    stale = _post(client, data["id"], "submit", {"expected_version": data["row_version"]})
    assert stale.status_code == 409, stale.json()
    assert _error(stale)["code"] == "stale_version"


def test_every_transition_appends_history(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("a8@example.com")
    _member(company, author, "engineer")
    author_client = auth_client(author, company)
    owner_client = auth_client(owner, company)

    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    rejected = _post(
        owner_client,
        data["id"],
        "reject",
        {"expected_version": submitted["row_version"], "reason": "нопурра"},
    ).json()
    resubmitted = _post(
        author_client, data["id"], "submit", {"expected_version": rejected["row_version"]}
    ).json()
    _post(owner_client, data["id"], "approve", {"expected_version": resubmitted["row_version"]})

    history = author_client.get(f"{URL}{data['id']}/history/")
    assert history.status_code == 200, history.json()
    chain = [(row["from_status"], row["to_status"]) for row in reversed(history.json())]
    assert chain == [
        ("", "draft"),
        ("draft", "submitted"),
        ("submitted", "rejected"),
        ("rejected", "submitted"),
        ("submitted", "approved"),
    ]


def test_history_rows_are_append_only(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    data = _make_report(auth_client(owner, company), project)
    row = ConstructionStatusHistory.objects.get(entity_id=data["id"])
    row.to_status = "approved"
    with pytest.raises(ValueError):
        row.save()


def test_allowed_transitions_are_exposed(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    assert [item["to_status"] for item in data["allowed_transitions"]] == ["submitted"]

    submitted = _post(
        client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    targets = {item["to_status"]: item for item in submitted["allowed_transitions"]}
    assert set(targets) == {"approved", "rejected", "reopened"}
    assert targets["rejected"]["requires_reason"] is True
    assert targets["approved"]["required_permission"] == "construction.approve"


def test_is_editable_flag_follows_status(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    assert data["is_editable"] is True
    submitted = _post(
        client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    assert submitted["is_editable"] is False


# =============================================================================
# Д. Иҷозат ва ҷудокунии tenant
# =============================================================================
def test_engineer_cannot_approve(make_company, auth_client, make_user):
    """``construction.manage`` барои тасдиқ кофӣ нест — 403 бо коди иҷозат."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    author = make_user("a9@example.com")
    reviewer = make_user("r1@example.com")
    _member(company, author, "engineer")
    _member(company, reviewer, "engineer")
    author_client = auth_client(author, company)
    data = _make_report(author_client, project)
    submitted = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    resp = _post(
        auth_client(reviewer, company),
        data["id"],
        "approve",
        {"expected_version": submitted["row_version"]},
    )
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["code"] == "permission_denied"
    assert _error(resp)["details"]["required_permission"] == "construction.approve"


def test_contractor_cannot_create_report(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    contractor = make_user("sub@example.com")
    _member(company, contractor, "contractor")
    resp = _create(auth_client(contractor, company), project)
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "construction.manage"


def test_contractor_can_list_reports(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    _make_report(auth_client(owner, company), project)
    contractor = make_user("sub2@example.com")
    _member(company, contractor, "contractor")
    resp = auth_client(contractor, company).get(URL)
    assert resp.status_code == 200, resp.json()
    assert resp.json()["count"] == 1


def test_employee_without_construction_view_is_denied(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    employee = make_user("emp@example.com")
    _member(company, employee, "employee")
    resp = auth_client(employee, company).get(URL)
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "construction.view"


def test_list_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    _make_report(auth_client(owner_a, company_a), _project(company_a))
    _make_report(auth_client(owner_b, company_b), _project(company_b))
    assert auth_client(owner_a, company_a).get(URL).json()["count"] == 1


def test_cross_tenant_report_detail_is_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    foreign = _make_report(auth_client(owner_b, company_b), _project(company_b))
    client = auth_client(owner_a, company_a)
    assert client.get(f"{URL}{foreign['id']}/").status_code == 404
    submit = _post(client, foreign["id"], "submit", {"expected_version": foreign["row_version"]})
    assert submit.status_code == 404


def test_create_for_project_of_other_company_is_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign_project = _project(company_b)
    resp = _create(auth_client(owner_a, company_a), foreign_project)
    assert resp.status_code == 404, resp.json()
    assert _error(resp)["code"] == "construction_wrong_tenant"


def test_unknown_project_uuid_is_validation_error(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    resp = auth_client(owner, company).post(
        URL,
        {"project": str(uuid.uuid4()), "report_date": _today(-1).isoformat()},
        format="json",
    )
    assert resp.status_code == 400, resp.json()


def test_delete_is_not_allowed(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    data = _make_report(auth_client(owner, company), project)
    assert auth_client(owner, company).delete(f"{URL}{data['id']}/").status_code == 405


# =============================================================================
# Е. Нусхабардорӣ
# =============================================================================
def test_duplicate_copies_repeating_rows_as_draft(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    node = _wbs(company, project)
    client = auth_client(owner, company)
    data = _make_report(
        client,
        project,
        report_date=_today(-2),
        weather="rain",
        temperature_c="12.00",
        work_entries=[
            {
                "wbs_node": str(node.id),
                "description": "Сувоқ",
                "quantity": "40.000",
                "unit_of_measure": "м2",
            }
        ],
        worker_entries=[{"trade": "сувоқчӣ", "count": 4, "hours": "8.00"}],
        equipment_entries=[{"label": "Подъёмник", "hours_used": "5.00"}],
        material_notes=[{"kind": "delivered", "material_label": "Гаҷ"}],
        issues=[{"severity": "critical", "description": "Барқ набуд"}],
    )
    resp = _post(
        client,
        data["id"],
        "duplicate",
        {"expected_version": data["row_version"], "report_date": _today(-1).isoformat()},
    )
    assert resp.status_code == 201, resp.json()
    copy = resp.json()
    assert copy["status"] == "draft"
    assert copy["report_date"] == _today(-1).isoformat()
    assert len(copy["work_entries"]) == 1
    assert len(copy["worker_entries"]) == 1
    assert len(copy["equipment_entries"]) == 1
    assert len(copy["material_notes"]) == 1
    # Монеаи дирӯза ҳодисаи ҳамон рӯз аст — нусха намешавад.
    assert copy["issues"] == []


def test_duplicate_does_not_copy_weather(make_company, auth_client):
    """Обу ҳаво маълумоти РӮЗи мушаххас аст — такрори он ҳисоботро дурӯғин мекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(
        client, project, report_date=_today(-2), weather="snow", temperature_c="-3.00"
    )
    copy = _post(
        client,
        data["id"],
        "duplicate",
        {"expected_version": data["row_version"], "report_date": _today(-1).isoformat()},
    ).json()
    assert copy["weather"] == "unknown"
    assert copy["temperature_c"] is None


def test_duplicate_into_taken_slot_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    source = _make_report(client, project, report_date=_today(-2))
    _make_report(client, project, report_date=_today(-1))
    resp = _post(
        client,
        source["id"],
        "duplicate",
        {"expected_version": source["row_version"], "report_date": _today(-1).isoformat()},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "daily_report_already_exists"


def test_duplicate_into_same_slot_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    source = _make_report(client, project, report_date=_today(-2))
    resp = _post(
        client,
        source["id"],
        "duplicate",
        {"expected_version": source["row_version"], "report_date": _today(-2).isoformat()},
    )
    assert resp.status_code == 409, resp.json()


def test_duplicate_with_stale_version_returns_409(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    source = _make_report(client, project, report_date=_today(-3))
    resp = _post(
        client,
        source["id"],
        "duplicate",
        {"expected_version": source["row_version"] + 7, "report_date": _today(-1).isoformat()},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "stale_version"


def test_duplicate_into_future_date_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    source = _make_report(client, project, report_date=_today(-1))
    resp = _post(
        client,
        source["id"],
        "duplicate",
        {"expected_version": source["row_version"], "report_date": _today(5).isoformat()},
    )
    assert resp.status_code == 422, resp.json()
    assert _error(resp)["code"] == "schedule_date_invalid"


def test_duplicate_can_target_another_shift(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    source = _make_report(client, project, report_date=_today(-1), shift="day")
    resp = _post(
        client,
        source["id"],
        "duplicate",
        {
            "expected_version": source["row_version"],
            "report_date": _today(-1).isoformat(),
            "shift": "night",
        },
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["shift"] == "night"


# =============================================================================
# Ж. Замимаҳо (файлҳои ХУСУСӢ)
# =============================================================================
def test_attachment_upload_flow_marks_file_ready(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    requested = _post(
        client,
        data["id"],
        "attachments",
        {
            "expected_version": data["row_version"],
            "filename": "obyekt.jpg",
            "content_type": "image/jpeg",
            "size": 2048,
            "caption": "Таҳкурсӣ",
        },
    )
    assert requested.status_code == 201, requested.json()
    attachment_id = requested.json()["attachment"]["id"]
    assert requested.json()["upload"]["method"] == "PUT"

    attachment = DailyReportAttachment.objects.get(pk=attachment_id)
    assert attachment.file.is_private is True
    assert attachment.file.status == FileObject.Status.PENDING

    completed = _post(
        client,
        data["id"],
        "attachments-complete",
        {
            "attachment": attachment_id,
            "expected_version": requested.json()["attachment"]["row_version"],
        },
    )
    assert completed.status_code == 200, completed.json()
    attachment.refresh_from_db()
    assert attachment.file.status == FileObject.Status.READY


def test_attachment_rejects_mime_extension_mismatch(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    resp = _post(
        client,
        data["id"],
        "attachments",
        {
            "expected_version": data["row_version"],
            "filename": "hisobot.pdf",
            "content_type": "image/png",
            "size": 512,
        },
    )
    assert resp.status_code == 415, resp.json()
    assert _error(resp)["code"] == "file_extension_mismatch"


def test_attachment_cannot_be_added_to_submitted_report(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    submitted = _post(
        client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    resp = _post(
        client,
        data["id"],
        "attachments",
        {
            "expected_version": submitted["row_version"],
            "filename": "late.jpg",
            "content_type": "image/jpeg",
            "size": 100,
        },
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "immutable_record"


def test_attachment_download_url_is_audited(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    requested = _post(
        client,
        data["id"],
        "attachments",
        {
            "expected_version": data["row_version"],
            "filename": "plan.pdf",
            "content_type": "application/pdf",
            "size": 4096,
        },
    ).json()
    attachment_id = requested["attachment"]["id"]
    _post(
        client,
        data["id"],
        "attachments-complete",
        {"attachment": attachment_id, "expected_version": requested["attachment"]["row_version"]},
    )
    resp = _post(client, data["id"], "attachments-download-url", {"attachment": attachment_id})
    assert resp.status_code == 200, resp.json()
    assert resp.json()["url"]
    assert AuditEvent.objects.filter(
        action="construction_daily_report_attachment.downloaded"
    ).exists()


def test_attachment_of_another_report_is_404(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    first = _make_report(client, project, report_date=_today(-1))
    second = _make_report(client, project, report_date=_today(-2))
    requested = _post(
        client,
        first["id"],
        "attachments",
        {
            "expected_version": first["row_version"],
            "filename": "foto.png",
            "content_type": "image/png",
            "size": 300,
        },
    ).json()
    resp = _post(
        client,
        second["id"],
        "attachments-complete",
        {
            "attachment": requested["attachment"]["id"],
            "expected_version": requested["attachment"]["row_version"],
        },
    )
    assert resp.status_code == 404, resp.json()


def test_attachment_raw_storage_key_never_leaves_the_api(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    requested = _post(
        client,
        data["id"],
        "attachments",
        {
            "expected_version": data["row_version"],
            "filename": "foto.webp",
            "content_type": "image/webp",
            "size": 700,
        },
    )
    body = requested.json()["attachment"]
    assert "object_key" not in body
    assert "bucket" not in body
    assert "checksum" not in body


# =============================================================================
# З. Қабати service бидуни HTTP (қоидаҳои соф доменӣ)
# =============================================================================
def test_service_transition_matrix_has_no_dead_end(make_company):
    """Аз ҳар ҳолат бояд роҳи бозгашт ба таҳрир вуҷуд дошта бошад."""
    from apps.construction import services_daily as services

    for status in services.Status.values:
        targets = services.allowed_targets(status)
        assert targets, f"ҳолати {status} бе гузариш аст"
    assert services.Status.APPROVED in services.ALLOWED_TRANSITIONS[services.Status.SUBMITTED]
    assert services.Status.REOPENED in services.ALLOWED_TRANSITIONS[services.Status.APPROVED]


def test_service_editable_statuses_match_model_property(make_company):
    from apps.construction import services_daily as services

    for status in services.Status.values:
        report = DailySiteReport(status=status)
        assert report.is_editable == (status in services.EDITABLE_STATUSES)


def test_service_rejects_report_row_without_children_targets(make_company):
    """Сатрҳои ҷадвал бе ҳисобот вуҷуд надоранд — ҳазфи ҳисобот онҳоро мебарад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    report = DailySiteReport.objects.create(
        company=company, project=project, report_date=_today(-1), shift="day"
    )
    node = _wbs(company, project)
    DailyReportWorkEntry.objects.create(
        company=company, report=report, wbs_node=node, description="Кор"
    )
    DailyReportWorkerEntry.objects.create(
        company=company, report=report, trade="ф", count=1, hours=Decimal("8.00")
    )
    DailyReportEquipmentEntry.objects.create(company=company, report=report, label="Кран")
    DailyReportIssue.objects.create(company=company, report=report, description="х")
    report.delete()
    assert DailyReportWorkEntry.objects.count() == 0
    assert DailyReportWorkerEntry.objects.count() == 0
    assert DailyReportEquipmentEntry.objects.count() == 0
    assert DailyReportIssue.objects.count() == 0


def test_issue_resolved_at_is_set_by_server(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    data = _make_report(
        auth_client(owner, company),
        project,
        issues=[
            {"severity": "low", "description": "Ҳалшуда", "resolved": True},
            {"severity": "low", "description": "Кушода", "resolved": False},
        ],
    )
    rows = {row["description"]: row for row in data["issues"]}
    assert rows["Ҳалшуда"]["resolved_at"] is not None
    assert rows["Кушода"]["resolved_at"] is None


# =============================================================================
# И. Васлшавии роҳҳо ба барномаи ВОҚЕӢ
# =============================================================================
def test_routes_are_mounted_in_the_project_urlconf():
    """Роҳҳо дар URLconf-и ВОҚЕИИ лоиҳа мавҷуданд, на дар URLconf-и тестӣ.

    Ин ягона тестест, ки канда шудани сатри ``router.register(...)`` дар
    ``apps/construction/urls.py``-и МУШТАРАК-ро мустақиман мегирад. Ҳамаи
    тестҳои дигари ин файл низ аз ҳамин URLconf мегузаранд, вале ин ҷо
    роҳи КОНКРЕТӢ ҳарф ба ҳарф муқоиса мешавад: тағйири префикс ё номи
    сегмент қарордоди клиентро мешиканад ва бояд сурх шавад.
    """
    report_id = uuid.uuid4()
    assert reverse("construction-daily-report-list") == URL
    assert reverse("construction-daily-report-detail", args=[report_id]) == f"{URL}{report_id}/"
    for action, segment in (
        ("submit", "submit"),
        ("approve", "approve"),
        ("reject", "reject"),
        ("reopen", "reopen"),
        ("duplicate", "duplicate"),
        ("history", "history"),
        ("request-attachment", "attachments"),
        ("complete-attachment", "attachments-complete"),
        ("remove-attachment", "attachments-remove"),
        ("attachment-download-url", "attachments-download-url"),
    ):
        assert (
            reverse(f"construction-daily-report-{action}", args=[report_id])
            == f"{URL}{report_id}/{segment}/"
        )


def test_daily_report_is_reachable_over_the_real_prefix(make_company, auth_client):
    """Роҳи ``/api/v1/construction/daily-reports/`` дар ҳақиқат ҷавоб медиҳад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    resp = auth_client(owner, company).get(URL)
    assert resp.status_code == 200, resp.json()


# =============================================================================
# Й. МАТРИТСАИ ГУЗАРИШ — литерали МУСТАҚИЛ
# =============================================================================
# *** ЧАРО ИН ҶО ЛИТЕРАЛИ ДАСТӢ АСТ ***
#
# Тесте, ки матритсаро аз ``services_daily.ALLOWED_TRANSITIONS`` мегирад,
# ТАВТОЛОГИЯ аст: он ҳар тағйири матритсаро (аз ҷумла тағйири тасодуфиро)
# ҳамчун «дуруст» қабул мекунад. Санҷиши ҳақиқӣ: реализатсияро тамоман
# хомӯш кардан ва дидан, ки тестҳо сурх мешаванд.
#
# Бинобар ин рӯйхати поён ДАСТӢ навишта шудааст ва аз ҳеҷ модули service
# import НАМЕШАВАД. Ҳар ҷуфти (аз, ба)-и БЕРУН аз он ҳатман МАНЪ мешавад.
_ALLOWED_MATRIX: dict[str, frozenset[str]] = {
    "draft": frozenset({"submitted"}),
    "submitted": frozenset({"approved", "rejected", "reopened"}),
    "approved": frozenset({"reopened"}),
    "rejected": frozenset({"submitted"}),
    "reopened": frozenset({"submitted"}),
}

#: Ҳамаи ҳолатҳои домен — низ дастӣ, то илова шудани ҳолати нав бе тест
#: нагузарад (ниг. ``test_matrix_literal_covers_every_model_status``).
_ALL_STATUSES: tuple[str, ...] = ("draft", "submitted", "approved", "rejected", "reopened")

#: Ҳолати мақсад -> action-и HTTP. ``draft`` action надорад — ба он бо
#: гузариш расидан мумкин нест ва маҳз ҳамин қоида санҷида мешавад.
_ACTION_FOR: dict[str, str] = {
    "submitted": "submit",
    "approved": "approve",
    "rejected": "reject",
    "reopened": "reopen",
}


def _matrix_actors(company, auth_client, make_user, tag: str):
    """Муаллиф (engineer) ва тасдиқкунанда (owner) — ҷудо, вагарна ҷудоии
    вазифа матритсаро пӯшонда мемонад."""
    author = make_user(f"matrix-{tag}@example.com")
    _member(company, author, "engineer")
    return auth_client(author, company), author


def _drive_to(status: str, *, company, author_client, owner_client) -> dict:
    """Ҳисоботро бо роҳҳои ИҶОЗАТДОДАШУДА то ҳолати додашуда мебарад.

    Ҳар даъват лоиҳаи НАВ месозад: калиди ягонагӣ (лоиҳа+сана+баст) як аст ва
    ҳисоботҳои гуногун набояд ба ҳам халал расонанд.
    """
    project = _project(company)
    data = _make_report(author_client, project)
    if status == "draft":
        return data
    data = _post(
        author_client, data["id"], "submit", {"expected_version": data["row_version"]}
    ).json()
    if status == "submitted":
        return data
    if status == "rejected":
        return _post(
            owner_client,
            data["id"],
            "reject",
            {"expected_version": data["row_version"], "reason": "сабаби рад"},
        ).json()
    if status == "reopened":
        return _post(
            owner_client,
            data["id"],
            "reopen",
            {"expected_version": data["row_version"], "reason": "сабаби кушодан"},
        ).json()
    if status == "approved":
        return _post(
            owner_client, data["id"], "approve", {"expected_version": data["row_version"]}
        ).json()
    raise AssertionError(f"ҳолати номаълум: {status}")


def test_matrix_literal_covers_every_model_status():
    """Литерали дастӣ бо ҳолатҳои ВОҚЕИИ модел мувофиқ аст.

    Бе ин санҷиш илова шудани ҳолати нав ба ``DailyReportStatus`` ноаён
    мемонд: матритса санҷида мешуд, вале ҳолати нав дар он умуман набуд.
    """
    assert set(_ALL_STATUSES) == set(DailySiteReport.Status.values)
    assert set(_ALLOWED_MATRIX) == set(_ALL_STATUSES)


def test_forbidden_transitions_are_refused_at_the_service_door(make_company, make_user):
    """ҲАР ҷуфти берун аз литерал дар ``services_daily.transition`` рад мешавад.

    Маҳз қабати service санҷида мешавад, зеро он ЯГОНА дари гузариш аст: ба
    ``draft`` умуман action-и HTTP нест, вале роҳи барномавӣ ҳаст ва он низ
    бояд баста бошад. ``has_permission`` ҳамеша ``True`` мегардонад ва актёр
    муаллиф НЕСТ — то на иҷозат ва на ҷудоии вазифа хатои матритсаро
    пӯшонда натавонад.
    """
    from apps.construction import services_daily as services

    company, owner, _ = make_company("Alpha", slug="alpha")
    author = make_user("matrix-svc@example.com")
    _member(company, author, "engineer")

    checked = 0
    for source in _ALL_STATUSES:
        report = _service_report_in(source, company=company, author=author)
        for target in _ALL_STATUSES:
            if target in _ALLOWED_MATRIX[source]:
                continue
            with pytest.raises(err.DailyReportTransitionInvalid) as raised:
                services.transition(
                    report=report,
                    to_status=target,
                    actor=owner,
                    expected_version=report.row_version,
                    reason="сабаб",
                    has_permission=lambda _code: True,
                )
            assert raised.value.details["from"] == source
            assert raised.value.details["to"] == target
            report.refresh_from_db()
            assert report.status == source, f"{source}->{target} ҳолатро тағйир дод"
            checked += 1
    # 5 ҳолат × 5 мақсад − 7 ҷуфти иҷозатдодашуда = 18 ҷуфти манъ.
    assert checked == 18


def _service_report_in(status: str, *, company, author) -> DailySiteReport:
    """Сатри ҳисоботро БЕВОСИТА дар ҳолати додашуда месозад.

    Ин ҷо service даъват НАМЕШАВАД: барои санҷиши матритса ҳолати ибтидоӣ
    бояд аз худи матритса вобаста набошад.
    """
    report = DailySiteReport.objects.create(
        company=company,
        project=_project(company),
        report_date=_today(-1),
        shift="day",
        author=author,
        status=status,
        reject_reason="сабаби кӯҳна" if status == "rejected" else "",
        submitted_at=timezone.now() if status in ("submitted", "approved") else None,
        approved_at=timezone.now() if status == "approved" else None,
    )
    return report


def test_forbidden_transitions_are_refused_over_http(make_company, auth_client, make_user):
    """Ҳамон литерал дар сатҳи HTTP — view матритсаро дур зада наметавонад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    author_client, _author = _matrix_actors(company, auth_client, make_user, "http-neg")
    owner_client = auth_client(owner, company)

    checked = 0
    for source in _ALL_STATUSES:
        data = _drive_to(
            source, company=company, author_client=author_client, owner_client=owner_client
        )
        for target, action in _ACTION_FOR.items():
            if target in _ALLOWED_MATRIX[source]:
                continue
            resp = _post(
                owner_client,
                data["id"],
                action,
                {"expected_version": data["row_version"], "reason": "сабаб"},
            )
            assert resp.status_code == 422, f"{source}->{target}: {resp.status_code} {resp.json()}"
            assert _error(resp)["code"] == "daily_report_transition_invalid"
            assert sorted(_error(resp)["details"]["allowed"]) == sorted(_ALLOWED_MATRIX[source])
            assert DailySiteReport.objects.get(pk=data["id"]).status == source
            checked += 1
    # 5 ҳолат × 4 action − 7 ҷуфти иҷозатдодашуда = 13 ҷуфти манъ.
    assert checked == 13


def test_allowed_transitions_really_work_over_http(make_company, auth_client, make_user):
    """Тарафи МУСБАТИ ҳамон литерал: ҳар ҷуфти иҷозатдодашуда кор мекунад.

    Бе он матритсаи «ҳама чиз манъ» низ тестҳои манфиро мегузаронд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    author_client, _author = _matrix_actors(company, auth_client, make_user, "http-pos")
    owner_client = auth_client(owner, company)

    checked = 0
    for source, targets in _ALLOWED_MATRIX.items():
        for target in sorted(targets):
            data = _drive_to(
                source, company=company, author_client=author_client, owner_client=owner_client
            )
            resp = _post(
                owner_client,
                data["id"],
                _ACTION_FOR[target],
                {"expected_version": data["row_version"], "reason": "сабаб"},
            )
            assert resp.status_code == 200, f"{source}->{target}: {resp.json()}"
            assert resp.json()["status"] == target
            checked += 1
    assert checked == 7


def test_every_matrix_transition_writes_history(make_company, auth_client, make_user):
    """Ҳар гузариши ИҶОЗАТДОДАШУДА сатри ``ConstructionStatusHistory`` мемонад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    author_client, _author = _matrix_actors(company, auth_client, make_user, "hist")
    owner_client = auth_client(owner, company)

    for source, targets in _ALLOWED_MATRIX.items():
        for target in sorted(targets):
            data = _drive_to(
                source, company=company, author_client=author_client, owner_client=owner_client
            )
            before = ConstructionStatusHistory.objects.filter(entity_id=data["id"]).count()
            resp = _post(
                owner_client,
                data["id"],
                _ACTION_FOR[target],
                {"expected_version": data["row_version"], "reason": "сабаб"},
            )
            assert resp.status_code == 200, resp.json()
            rows = ConstructionStatusHistory.objects.filter(entity_id=data["id"]).order_by(
                "occurred_at"
            )
            assert rows.count() == before + 1, f"{source}->{target} таърих нанавишт"
            last = rows.last()
            assert (last.from_status, last.to_status) == (source, target)
            assert last.entity_type == "daily_report"


# =============================================================================
# К. Пайванди сурат → монеа (replace-all-и монеаҳо додаро гум намекунад)
# =============================================================================
def _attach(client, report: dict, *, filename="foto.jpg", content_type="image/jpeg", issue=None):
    """Замимаро бор мекунад ва ҷавоби ``attachment``-ро бармегардонад."""
    body = {
        "expected_version": report["row_version"],
        "filename": filename,
        "content_type": content_type,
        "size": 1024,
    }
    if issue is not None:
        body["issue"] = issue
    resp = _post(client, report["id"], "attachments", body)
    assert resp.status_code == 201, resp.json()
    return resp.json()["attachment"]


def _detail(client, report_id) -> dict:
    resp = client.get(f"{URL}{report_id}/")
    assert resp.status_code == 200, resp.json()
    return resp.json()


def test_resending_an_issue_with_its_id_keeps_the_photo_linked(make_company, auth_client):
    """Таҳрири рӯйхати монеаҳо пайванди сурат→монеаро НАМЕШИКАНАД.

    Пештар ``_replace_children`` ҳазфи САХТ мезад, collector-и Django
    ``DailyReportAttachment.issue``-ро (``SET_NULL``) холӣ мекард ва сурат
    ХОМӮШОНА бесоҳиб мемонд — бе ҳеҷ роҳи барқарорсозӣ, зеро endpoint-и
    навсозии замима вуҷуд надорад.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project, issues=[{"severity": "high", "description": "Бетон дер"}])
    issue_id = data["issues"][0]["id"]
    attachment = _attach(client, data, issue=issue_id)

    fresh = _detail(client, data["id"])
    resp = client.patch(
        f"{URL}{data['id']}/",
        {
            "expected_version": fresh["row_version"],
            "issues": [
                {"id": issue_id, "severity": "critical", "description": "Бетон дер"},
                {"severity": "low", "description": "Монеаи нав"},
            ],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()

    rows = {row["id"]: row for row in resp.json()["issues"]}
    assert issue_id in rows, "ID-и монеаи мавҷуда бояд НАТАҒЙИР монад"
    assert rows[issue_id]["severity"] == "critical"
    assert len(rows) == 2
    assert DailyReportAttachment.objects.get(pk=attachment["id"]).issue_id == uuid.UUID(issue_id)


def test_issue_update_in_place_keeps_the_original_resolved_at(make_company, auth_client):
    """Такрори ҳамон рӯйхат соати ҳалро ба ҳозира намекӯчонад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project, issues=[{"description": "Ҳалшуда", "resolved": True}])
    issue = data["issues"][0]
    resp = client.patch(
        f"{URL}{data['id']}/",
        {
            "expected_version": data["row_version"],
            "issues": [{"id": issue["id"], "description": "Ҳалшуда", "resolved": True}],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["issues"][0]["resolved_at"] == issue["resolved_at"]


def test_issue_reopened_in_place_clears_resolved_at(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project, issues=[{"description": "Ҳалшуда", "resolved": True}])
    issue_id = data["issues"][0]["id"]
    resp = client.patch(
        f"{URL}{data['id']}/",
        {
            "expected_version": data["row_version"],
            "issues": [{"id": issue_id, "description": "Ҳалшуда", "resolved": False}],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["issues"][0]["resolved"] is False
    assert resp.json()["issues"][0]["resolved_at"] is None


def test_dropping_an_issue_that_still_has_a_photo_is_refused(make_company, auth_client):
    """Гумшавии дода ҳеҷ гоҳ ХОМӮШ нест — хатои ошкори домен дода мешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project, issues=[{"description": "Бетон дер"}])
    issue_id = data["issues"][0]["id"]
    attachment = _attach(client, data, issue=issue_id)

    fresh = _detail(client, data["id"])
    resp = client.patch(
        f"{URL}{data['id']}/",
        {"expected_version": fresh["row_version"], "issues": []},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "conflict"
    assert _error(resp)["details"]["reason"] == "issue_has_attachments"
    assert _error(resp)["details"]["issues"] == [issue_id]
    # Ҳеҷ чиз тағйир наёфт: на монеа, на пайванди сурат.
    assert DailyReportIssue.objects.filter(pk=issue_id).exists()
    assert DailyReportAttachment.objects.get(pk=attachment["id"]).issue_id == uuid.UUID(issue_id)


def test_resending_an_issue_without_id_while_a_photo_points_at_it_is_refused(
    make_company, auth_client
):
    """Ҳамон payload-и «бе id» — маҳз ҳамин ҳолат пештар додаро хомӯш мекушт."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project, issues=[{"severity": "high", "description": "Бетон дер"}])
    issue_id = data["issues"][0]["id"]
    attachment = _attach(client, data, issue=issue_id)

    fresh = _detail(client, data["id"])
    resp = client.patch(
        f"{URL}{data['id']}/",
        {
            "expected_version": fresh["row_version"],
            "issues": [{"severity": "high", "description": "Бетон дер"}],
        },
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "issue_has_attachments"
    assert DailyReportAttachment.objects.get(pk=attachment["id"]).issue_id == uuid.UUID(issue_id)


def test_issues_without_photos_are_still_replaced_wholesale(make_company, auth_client):
    """Монеаи бе сурат ҳамон қоидаи replace-all-ро нигоҳ медорад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project, issues=[{"description": "Кӯҳна"}])
    resp = client.patch(
        f"{URL}{data['id']}/",
        {"expected_version": data["row_version"], "issues": [{"description": "Нав"}]},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert [row["description"] for row in resp.json()["issues"]] == ["Нав"]
    assert DailyReportIssue.objects.filter(report_id=data["id"]).count() == 1


def test_issue_id_of_another_report_is_404(make_company, auth_client):
    """ID-и монеаи ҳисоботи дигар мавҷудияти худро ошкор намекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    first = _make_report(client, project, report_date=_today(-1), issues=[{"description": "А"}])
    second = _make_report(client, project, report_date=_today(-2))
    resp = client.patch(
        f"{URL}{second['id']}/",
        {
            "expected_version": second["row_version"],
            "issues": [{"id": first["issues"][0]["id"], "description": "Дуздида"}],
        },
        format="json",
    )
    assert resp.status_code == 404, resp.json()
    assert _error(resp)["details"]["field"] == "issues"
    # Монеаи ҳисоботи аввал даст нахӯрд.
    assert DailyReportIssue.objects.filter(report_id=first["id"]).count() == 1


def test_unknown_issue_id_is_404(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    resp = client.patch(
        f"{URL}{data['id']}/",
        {
            "expected_version": data["row_version"],
            "issues": [{"id": str(uuid.uuid4()), "description": "Аз ҳеҷ ҷо"}],
        },
        format="json",
    )
    assert resp.status_code == 404, resp.json()


# =============================================================================
# Л. Замима: қулфи оптимистӣ ва бардоштан
# =============================================================================
def test_attachment_upload_bumps_the_report_version(make_company, auth_client):
    """Боркунӣ payload-и detail-ро тағйир медиҳад — version бояд бардошта шавад.

    Бе ин бардошт клиенти дорои version-и N илова шудани суратро умуман
    намедид ва ҳамон ``expected_version`` шумораи номаҳдуди боркуниро иҷозат
    медод — яъне қулфи оптимистӣ барои ин роҳ сохта буд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    _attach(client, data)

    fresh = _detail(client, data["id"])
    assert fresh["row_version"] > data["row_version"]
    assert len(fresh["attachments"]) == 1


def test_second_upload_with_the_same_version_is_409(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    _attach(client, data)
    stale = _post(
        client,
        data["id"],
        "attachments",
        {
            "expected_version": data["row_version"],
            "filename": "duyum.jpg",
            "content_type": "image/jpeg",
            "size": 512,
        },
    )
    assert stale.status_code == 409, stale.json()
    assert _error(stale)["code"] == "stale_version"


def test_attachment_can_be_removed_from_an_open_report(make_company, auth_client):
    """Сурати ХАТО роҳи бардоштан дорад — вагарна он абадӣ дар ҳисобот мемонд."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    attachment = _attach(client, data)
    file_id = attachment["file"]

    fresh = _detail(client, data["id"])
    resp = _post(
        client,
        data["id"],
        "attachments-remove",
        {"attachment": attachment["id"], "expected_version": attachment["row_version"]},
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["attachments"] == []
    assert resp.json()["row_version"] > fresh["row_version"]
    # Сатр НАРМ ҳазф шуд (таърих мемонад), файл ба тозакунии storage рафт.
    assert not DailyReportAttachment.objects.filter(pk=attachment["id"]).exists()
    assert DailyReportAttachment.all_objects.get(pk=attachment["id"]).deleted_at is not None
    assert FileObject.all_objects.get(pk=file_id).status == FileObject.Status.DELETED


def test_attachment_removal_is_audited(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    attachment = _attach(client, data)
    _post(
        client,
        data["id"],
        "attachments-remove",
        {"attachment": attachment["id"], "expected_version": attachment["row_version"]},
    )
    assert AuditEvent.objects.filter(
        action="construction_daily_report_attachment.removed", entity_id=attachment["id"]
    ).exists()


def test_attachment_cannot_be_removed_from_a_submitted_report(make_company, auth_client):
    """Ҳисоботи қулфшуда далели ҳуқуқист — сурати он бардошта намешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    attachment = _attach(client, data)
    fresh = _detail(client, data["id"])
    submitted = _post(
        client, data["id"], "submit", {"expected_version": fresh["row_version"]}
    ).json()
    assert submitted["status"] == "submitted"

    resp = _post(
        client,
        data["id"],
        "attachments-remove",
        {"attachment": attachment["id"], "expected_version": attachment["row_version"]},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "immutable_record"
    assert DailyReportAttachment.objects.filter(pk=attachment["id"]).exists()


def test_attachment_removal_requires_the_current_version(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    attachment = _attach(client, data)
    resp = _post(
        client,
        data["id"],
        "attachments-remove",
        {"attachment": attachment["id"], "expected_version": attachment["row_version"] + 5},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "stale_version"
    assert DailyReportAttachment.objects.filter(pk=attachment["id"]).exists()


def test_attachment_of_another_report_cannot_be_removed(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    first = _make_report(client, project, report_date=_today(-1))
    second = _make_report(client, project, report_date=_today(-2))
    attachment = _attach(client, first)
    resp = _post(
        client,
        second["id"],
        "attachments-remove",
        {"attachment": attachment["id"], "expected_version": attachment["row_version"]},
    )
    assert resp.status_code == 404, resp.json()
    assert DailyReportAttachment.objects.filter(pk=attachment["id"]).exists()


def test_contractor_cannot_remove_an_attachment(make_company, auth_client, make_user):
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project)
    attachment = _attach(client, data)
    contractor = make_user("sub3@example.com")
    _member(company, contractor, "contractor")
    resp = _post(
        auth_client(contractor, company),
        data["id"],
        "attachments-remove",
        {"attachment": attachment["id"], "expected_version": attachment["row_version"]},
    )
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "construction.manage"


def test_removing_the_photo_frees_its_issue_for_deletion(make_company, auth_client):
    """Роҳи пурраи барқарорсозӣ: сурат бардошта шуд → монеа ҳазф мешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)
    client = auth_client(owner, company)
    data = _make_report(client, project, issues=[{"description": "Бетон дер"}])
    issue_id = data["issues"][0]["id"]
    attachment = _attach(client, data, issue=issue_id)

    removed = _post(
        client,
        data["id"],
        "attachments-remove",
        {"attachment": attachment["id"], "expected_version": attachment["row_version"]},
    )
    assert removed.status_code == 200, removed.json()
    resp = client.patch(
        f"{URL}{data['id']}/",
        {"expected_version": removed.json()["row_version"], "issues": []},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["issues"] == []
    assert not DailyReportIssue.objects.filter(pk=issue_id).exists()
