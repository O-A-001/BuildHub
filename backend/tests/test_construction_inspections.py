"""Phase 5.6 — санҷиш ва назорати сифат: API, домен ва бехатарӣ.

**Дар бораи ROOT_URLCONF.** Ин файл URLconf-и ХУСУСӢ НАДОРАД ва маркери
override-и URLconf-и pytest-ро истифода НАМЕБАРАД. Ҳамаи роҳҳо аз
ROOT_URLCONF-и ВОҚЕИИ production гирифта мешаванд — маҳз ҳамон реестре, ки
браузер мебинад (``apps/construction/urls.py`` → ``apps/common/api/urls_v1.py``).

URLconf-и маҳаллӣ дарвозаи асосиро хомӯш мекард: router-и тестӣ ViewSet-ро
БЕВОСИТА сабт мекард, бинобар ин ҳама сабз мемонд, ҳатто агар дар
``urls.py``-и воқеӣ сабт тамоман набошад ё action номи дигар дошта бошад —
маҳз ҳамин камбудӣ дар Phase 4.5 хатогиро то браузер бурда буд.

Роҳҳо бо ``django.urls.reverse`` ва ``basename``-и router сохта мешаванд, на
бо сатри дастӣ: ҳангоми тағйири префикс ё номи action тест худаш сурх мешавад,
ба ҷои он ки хомӯшона 404 гирад.

**Дар бораи ҷадвалҳо.** Migration-и ягонаи wave-ро оркестратор месозад
(``makemigrations`` барои агентҳо манъ аст). То он ҷадвалҳои домени 5.6 бо
``schema_editor`` аз ҳамон моделҳои ВОҚЕӢ сохта мешаванд — ин нусхаи моделҳо
нест, балки ҳамон DDL-е, ки migration меофарад. Ҷои васл маҳз ``post_migrate``
аст: Django ҳангоми сохтани базаи тестӣ мазмуни ҲАМАИ моделҳои сабтшударо
serialize мекунад, бинобар ин ҷадвали набуда тамоми session-ро дар
``django_db_setup`` мекушт, на танҳо тестҳои ин домен. Receiver идемпотент аст
— пас аз пайдо шудани migration ҳамин файл БЕ ЯГОН тағйир кор мекунад.

Ҳар тест ЯК кафолатро мустаҳкам мекунад: ҷудокунии tenant (UUID-и бегона →
404), иҷозат (403 + ``details.required_permission``), version-и кӯҳна (409),
матритсаи гузариш, тағйирнопазирии snapshot-и шаблон, банди критикӣ, талаби
далел, ҷудоии «худам кардам — худам қабул кардам» ва он ки сертификат бе
файли воқеӣ додашуда ҳисоб намешавад.
"""

from __future__ import annotations

import uuid
from datetime import date, timedelta

import pytest
from django.db import connection
from django.db.models.signals import post_migrate
from django.urls import reverse
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.construction.models import ConstructionLocation, ConstructionStatusHistory
from apps.construction.models_inspection import (
    Inspection,
    InspectionApproval,
    InspectionEvidence,
    InspectionItemResult,
    InspectionStatus,
    InspectionTemplate,
    InspectionTemplateItem,
    ItemResult,
    QualityCertificate,
)
from apps.construction.services_inspection import (
    TRANSITIONS,
    allowed_transitions,
    create_certificate,
    failed_items_for_defects,
)
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = pytest.mark.django_db

# --- Роҳҳо аз ROOT_URLCONF-и ВОҚЕӢ (ниг. docstring-и модул) -------------------
#: ``basename``-ҳо маҳз ҳамонанд, ки ``apps/construction/urls.py`` сабт кардааст.
TEMPLATES_URL = reverse("construction-inspection-template-list")
INSPECTIONS_URL = reverse("construction-inspection-list")
CERTIFICATES_URL = reverse("construction-certificate-list")


def _template_url(template_id, action: str = "detail") -> str:
    """Роҳи шаблон: ``detail`` ё номи ``@action``-и router."""
    return reverse(f"construction-inspection-template-{action}", kwargs={"pk": str(template_id)})


def _inspection_url(inspection_id, action: str = "detail", **extra) -> str:
    """Роҳи санҷиш; ``extra`` барои роҳҳои дусегмента (``evidence_id``)."""
    return reverse(f"construction-inspection-{action}", kwargs={"pk": str(inspection_id), **extra})


def _certificate_url(certificate_id, action: str = "detail") -> str:
    """Роҳи сертификат: ``detail`` ё номи ``@action``-и router."""
    return reverse(f"construction-certificate-{action}", kwargs={"pk": str(certificate_id)})


#: Моделҳое, ки то migration-и ягона бо ``schema_editor`` сохта мешаванд.
_MODELS = (
    InspectionTemplate,
    InspectionTemplateItem,
    Inspection,
    InspectionItemResult,
    InspectionEvidence,
    InspectionApproval,
    QualityCertificate,
)

#: Рақами ягона барои constraint-ҳои unique (сертификат, лоиҳа, шаблон).
_SEQ = {"cert": 0, "project": 0, "template": 0}


def _ensure_inspection_tables(sender=None, **kwargs) -> None:
    """Ҷадвали набударо месозад — ниг. docstring-и модул."""
    existing = set(connection.introspection.table_names())
    missing = [model for model in _MODELS if model._meta.db_table not in existing]
    if not missing:
        return
    with connection.schema_editor() as editor:
        for model in missing:
            editor.create_model(model)


post_migrate.connect(_ensure_inspection_tables, dispatch_uid="construction_inspection_tables")


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="engineer"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, code: str | None = None) -> Project:
    _SEQ["project"] += 1
    code = code or f"PRJ{_SEQ['project']}"
    return Project.objects.create(company=company, name=code, code=code)


def _template_payload(**overrides):
    _SEQ["template"] += 1
    payload = {
        "code": f"TPL{_SEQ['template']}",
        "name": "Санҷиши сохторӣ",
        "inspection_type": "structural",
        "items": [
            {"code": "A1", "title": "Армабандӣ", "is_critical": True, "sort_order": 1},
            {"code": "A2", "title": "Қолаб", "is_critical": False, "sort_order": 2},
        ],
    }
    payload.update(overrides)
    return payload


def _create_template(client, **overrides):
    resp = client.post(TEMPLATES_URL, _template_payload(**overrides), format="json")
    assert resp.status_code == 201, resp.json()
    return resp.json()


def _create_inspection(client, project, template=None, **extra):
    body = {"project": str(project.id), "title": "Санҷиши блоки A", **extra}
    if template is not None:
        body["template"] = template["id"]
    else:
        body.setdefault("inspection_type", "structural")
    resp = client.post(INSPECTIONS_URL, body, format="json")
    assert resp.status_code == 201, resp.json()
    return resp.json()


def _schedule(client, inspection, inspector, *, when=None):
    when = when or (timezone.now() + timedelta(days=1))
    resp = client.post(
        _inspection_url(inspection["id"], "schedule"),
        {
            "expected_version": inspection["row_version"],
            "scheduled_at": when.isoformat(),
            "inspector": str(inspector.id),
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    return resp.json()


def _start(client, inspection):
    resp = client.post(
        _inspection_url(inspection["id"], "start"),
        {"expected_version": inspection["row_version"]},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    return resp.json()


def _ready_inspection(client, project, template, inspector):
    """Санҷиши оғозшуда — нуқтаи оғози аксари тестҳои натиҷа."""
    inspection = _create_inspection(client, project, template)
    inspection = _schedule(client, inspection, inspector)
    return _start(client, inspection)


def _submit(client, inspection, items, **extra):
    body = {"expected_version": inspection["row_version"], "items": items, **extra}
    return client.post(_inspection_url(inspection["id"], "submit-results"), body, format="json")


def _error(resp) -> dict:
    return resp.json()["error"]


def _upload_evidence(client, inspection, *, item_key="", filename="foto.jpg"):
    """Ҷараёни пурраи далел: presign → complete (файл ``ready`` мешавад)."""
    resp = client.post(
        _inspection_url(inspection["id"], "request-evidence-upload"),
        {
            "expected_version": inspection["row_version"],
            "filename": filename,
            "content_type": "image/jpeg",
            "size": 2048,
            "item_key": item_key,
            "caption": "Далели банд",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    evidence = resp.json()["evidence"]
    done = client.post(
        _inspection_url(inspection["id"], "complete-evidence-upload", evidence_id=evidence["id"]),
        {"expected_version": evidence["row_version"]},
        format="json",
    )
    assert done.status_code == 200, done.json()
    return done.json()


def _certificate_payload(project, **overrides):
    _SEQ["cert"] += 1
    payload = {
        "project": str(project.id),
        "number": f"CERT-{_SEQ['cert']:05d}",
        "certificate_type": "lab_test",
        "issuer": "Лабораторияи давлатӣ",
        "issue_date": str(date(2026, 1, 15)),
    }
    payload.update(overrides)
    return payload


# =============================================================================
# Шаблонҳо
# =============================================================================
def test_template_created_with_items(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tpl")
    body = _create_template(auth_client(owner, company))
    assert body["version"] == 1
    assert [item["code"] for item in body["items"]] == ["A1", "A2"]
    assert body["items"][0]["is_critical"] is True


def test_template_without_items_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tpl2")
    resp = auth_client(owner, company).post(
        TEMPLATES_URL, _template_payload(items=[]), format="json"
    )
    assert resp.status_code == 400, resp.json()


def test_template_duplicate_item_code_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tpl3")
    payload = _template_payload(
        items=[{"code": "A1", "title": "Як"}, {"code": "A1", "title": "Ду"}]
    )
    resp = auth_client(owner, company).post(TEMPLATES_URL, payload, format="json")
    assert resp.status_code == 400
    assert _error(resp)["details"]["code"] == "A1"


def test_template_item_change_bumps_version(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tpl4")
    client = auth_client(owner, company)
    template = _create_template(client)
    resp = client.patch(
        _template_url(template["id"]),
        {
            "expected_version": template["row_version"],
            "items": [{"code": "B1", "title": "Банди нав"}],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["version"] == 2
    assert [item["code"] for item in resp.json()["items"]] == ["B1"]


def test_template_update_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tpl5")
    client = auth_client(owner, company)
    template = _create_template(client)
    resp = client.patch(
        _template_url(template["id"]),
        {"expected_version": 99, "name": "Дигар"},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"


def test_template_archive_hides_it_from_default_list(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tpl6")
    client = auth_client(owner, company)
    template = _create_template(client)
    resp = client.post(
        _template_url(template["id"], "archive"),
        {"expected_version": template["row_version"], "reason": "Кӯҳна шуд"},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    listed = client.get(TEMPLATES_URL).json()["results"]
    assert template["id"] not in {row["id"] for row in listed}
    with_archived = client.get(f"{TEMPLATES_URL}?include_archived=true").json()["results"]
    assert template["id"] in {row["id"] for row in with_archived}


def test_template_create_requires_template_manage_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Alpha", slug="alpha-tpl7")
    engineer = make_user("eng-tpl@example.com")
    _member(company, engineer, "engineer")  # construction.manage, вале template_manage нест
    resp = auth_client(engineer, company).post(TEMPLATES_URL, _template_payload(), format="json")
    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "construction.template_manage"


def test_template_of_other_tenant_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha-tpl8")
    company_b, owner_b, _ = make_company("Beta", slug="beta-tpl8")
    foreign = _create_template(auth_client(owner_b, company_b))
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(_template_url(foreign["id"])).status_code == 404
    assert foreign["id"] not in {row["id"] for row in client_a.get(TEMPLATES_URL).json()["results"]}


# =============================================================================
# Сохтани санҷиш ва snapshot
# =============================================================================
def test_inspection_snapshots_template_at_creation(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ins1")
    client = auth_client(owner, company)
    template = _create_template(client)
    body = _create_inspection(client, _project(company), template)
    assert body["status"] == InspectionStatus.DRAFT
    assert body["template_version"] == 1
    assert [item["key"] for item in body["template_snapshot"]["items"]] == ["A1", "A2"]


def test_template_edit_does_not_change_existing_inspection(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ins2")
    client = auth_client(owner, company)
    template = _create_template(client)
    inspection = _create_inspection(client, _project(company), template)

    client.patch(
        _template_url(template["id"]),
        {
            "expected_version": template["row_version"],
            "items": [{"code": "Z9", "title": "Банди тамоман дигар"}],
        },
        format="json",
    )
    fresh = client.get(_inspection_url(inspection["id"])).json()
    assert [item["key"] for item in fresh["template_snapshot"]["items"]] == ["A1", "A2"]
    assert fresh["template_version"] == 1


def test_inspection_rejects_project_of_another_tenant(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha-ins3")
    company_b, _owner_b, _ = make_company("Beta", slug="beta-ins3")
    foreign_project = _project(company_b)
    resp = auth_client(owner_a, company_a).post(
        INSPECTIONS_URL,
        {
            "project": str(foreign_project.id),
            "title": "Санҷиш",
            "inspection_type": "structural",
        },
        format="json",
    )
    assert resp.status_code == 404
    assert _error(resp)["code"] == "construction_project_not_found"


def test_inspection_rejects_location_from_another_project(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ins4")
    project_a = _project(company)
    project_b = _project(company)
    location = ConstructionLocation.objects.create(
        company=company, project=project_b, kind=ConstructionLocation.Kind.PROJECT, label="Блоки B"
    )
    resp = auth_client(owner, company).post(
        INSPECTIONS_URL,
        {
            "project": str(project_a.id),
            "location": str(location.id),
            "title": "Санҷиш",
            "inspection_type": "structural",
        },
        format="json",
    )
    assert resp.status_code == 422
    assert _error(resp)["code"] == "construction_location_invalid"


def test_inspector_must_be_active_member(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ins5")
    suspended = make_user("suspended@example.com")
    membership = _member(company, suspended, "engineer")
    membership.status = Membership.Status.SUSPENDED
    membership.save(update_fields=["status", "updated_at"])
    resp = auth_client(owner, company).post(
        INSPECTIONS_URL,
        {
            "project": str(_project(company).id),
            "title": "Санҷиш",
            "inspection_type": "structural",
            "inspector": str(suspended.id),
        },
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["reason"] == "membership_inactive"


def test_inspector_must_hold_construction_manage(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ins6")
    clerk = make_user("clerk@example.com")
    _member(company, clerk, "employee")  # ҳеҷ иҷозати сохтмон надорад
    resp = auth_client(owner, company).post(
        INSPECTIONS_URL,
        {
            "project": str(_project(company).id),
            "title": "Санҷиш",
            "inspection_type": "structural",
            "inspector": str(clerk.id),
        },
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["required_permission"] == "construction.manage"


def test_inspector_from_another_tenant_is_rejected(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha-ins7")
    _company_b, owner_b, _ = make_company("Beta", slug="beta-ins7")
    resp = auth_client(owner_a, company_a).post(
        INSPECTIONS_URL,
        {
            "project": str(_project(company_a).id),
            "title": "Санҷиш",
            "inspection_type": "structural",
            "inspector": str(owner_b.id),
        },
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["code"] == "cross_tenant_reference"


def test_inspection_of_other_tenant_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha-ins8")
    company_b, owner_b, _ = make_company("Beta", slug="beta-ins8")
    client_b = auth_client(owner_b, company_b)
    foreign = _create_inspection(client_b, _project(company_b))
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(_inspection_url(foreign["id"])).status_code == 404
    assert (
        client_a.post(
            _inspection_url(foreign["id"], "start"), {"expected_version": 1}, format="json"
        ).status_code
        == 404
    )


def test_random_uuid_is_not_found(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ins9")
    resp = auth_client(owner, company).get(_inspection_url(uuid.uuid4()))
    assert resp.status_code == 404


def test_listing_requires_construction_view(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Alpha", slug="alpha-ins10")
    clerk = make_user("clerk2@example.com")
    _member(company, clerk, "employee")
    resp = auth_client(clerk, company).get(INSPECTIONS_URL)
    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "construction.view"


def test_contractor_can_read_but_not_create(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ins11")
    _create_inspection(auth_client(owner, company), _project(company))
    contractor = make_user("contractor@example.com")
    _member(company, contractor, "contractor")
    client = auth_client(contractor, company)
    assert client.get(INSPECTIONS_URL).status_code == 200
    resp = client.post(
        INSPECTIONS_URL,
        {"project": str(_project(company).id), "title": "X", "inspection_type": "structural"},
        format="json",
    )
    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "construction.manage"


# =============================================================================
# Матритсаи гузариш
# =============================================================================
#: Ҷадвали МУСТАҚИЛи гузаришҳои иҷозатдодашуда — ДАСТӢ навишта шудааст ва
#: қасдан аз ``services_inspection`` ИМПОРТ НАМЕШАВАД.
#:
#: Агар тест матритсаро аз худи реализатсия мегирифт, ҳар хатои матритса
#: «дуруст» менамуд ва тест ҳамеша сабз мемонд — маҳз ҳамин камбудӣ дар
#: Phase 4.5 хатогиро то браузер бурда буд. Бинобар ин ин ҷо ду чиз ҷудо
#: санҷида мешавад: (1) реализатсия бо ин литерал баробар аст, (2) ҲАР ҷуфти
#: (from, to)-и БЕРУН аз ин литерал аз ҲАМАИ endpoint-ҳое, ки ба ҳамон ҳолат
#: мебаранд, 409 мегирад.
_ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "draft": {"scheduled", "cancelled"},
    "scheduled": {"in_progress", "cancelled"},
    "in_progress": {"passed", "failed", "conditional", "cancelled"},
    "passed": {"in_progress"},
    "failed": {"in_progress"},
    "conditional": {"in_progress"},
    "cancelled": set(),
}

#: Кадом amali API ба кадом ҳолат мебарад. ``draft`` қасдан НЕСТ: ягон endpoint
#: санҷишро ба ``draft`` барнамегардонад — танҳо сохтан онро таъин мекунад.
_ROUTES_TO: dict[str, tuple[str, ...]] = {
    "scheduled": ("schedule",),
    "in_progress": ("start", "reopen"),
    "passed": ("submit-results",),
    "failed": ("submit-results",),
    "conditional": ("submit-results",),
    "cancelled": ("cancel",),
}

#: Ҷавобҳое, ки ҳар натиҷаи ниҳоиро медиҳанд (шаблони пешфарз: A1 критикӣ).
_ITEMS_FOR = {
    "passed": [
        {"item_key": "A1", "result": "pass"},
        {"item_key": "A2", "result": "pass"},
    ],
    "failed": [
        {"item_key": "A1", "result": "fail", "severity": "critical"},
        {"item_key": "A2", "result": "pass"},
    ],
    "conditional": [
        {"item_key": "A1", "result": "pass"},
        {"item_key": "A2", "result": "fail", "severity": "minor"},
    ],
}


def _inspection_in_status(client, company, inspector, status: str) -> dict:
    """Санҷишро ТАНҲО тавассути API ба ҳолати додашуда мебарад."""
    inspection = _create_inspection(
        client, _project(company), _create_template(client), inspector=str(inspector.id)
    )
    if status == InspectionStatus.DRAFT:
        return inspection
    if status == InspectionStatus.CANCELLED:
        resp = client.post(
            _inspection_url(inspection["id"], "cancel"),
            {"expected_version": inspection["row_version"], "reason": "Объект дастнорас"},
            format="json",
        )
        assert resp.status_code == 200, resp.json()
        return resp.json()
    inspection = _schedule(client, inspection, inspector)
    if status == InspectionStatus.SCHEDULED:
        return inspection
    inspection = _start(client, inspection)
    if status == InspectionStatus.IN_PROGRESS:
        return inspection
    extra = {}
    if status == InspectionStatus.CONDITIONAL:
        extra["conditions_due_at"] = (timezone.now() + timedelta(days=7)).isoformat()
    resp = _submit(client, inspection, _ITEMS_FOR[status], outcome=status, **extra)
    assert resp.status_code == 200, resp.json()
    return resp.json()


def _attempt_transition(client, inspection: dict, target: str, route: str, inspector):
    """Кӯшиши расидан ба ``target`` тавассути маҳз ҳамон endpoint."""
    version = inspection["row_version"]
    if route == "schedule":
        return client.post(
            _inspection_url(inspection["id"], "schedule"),
            {
                "expected_version": version,
                "scheduled_at": (timezone.now() + timedelta(days=2)).isoformat(),
                "inspector": str(inspector.id),
            },
            format="json",
        )
    if route == "start":
        return client.post(
            _inspection_url(inspection["id"], "start"),
            {"expected_version": version},
            format="json",
        )
    if route == "reopen":
        return client.post(
            _inspection_url(inspection["id"], "reopen"),
            {"expected_version": version, "reason": "Кӯшиши матритса"},
            format="json",
        )
    if route == "cancel":
        return client.post(
            _inspection_url(inspection["id"], "cancel"),
            {"expected_version": version, "reason": "Кӯшиши матритса"},
            format="json",
        )
    assert route == "submit-results", route
    extra = {}
    if target == InspectionStatus.CONDITIONAL:
        extra["conditions_due_at"] = (timezone.now() + timedelta(days=7)).isoformat()
    return _submit(client, inspection, _ITEMS_FOR[target], outcome=target, **extra)


def test_implementation_matrix_equals_the_independent_literal():
    """Реализатсия набояд аз ҷадвали дастӣ дур равад (детектори drift)."""
    assert {status: set(targets) for status, targets in TRANSITIONS.items()} == _ALLOWED_TRANSITIONS


def test_matrix_advertises_only_targets_that_have_an_endpoint(make_company, auth_client):
    """``allowed_transitions`` ба клиент танҳо гузаришҳои ВОҚЕИро эълон кунад.

    Пештар ``scheduled`` ҳолати ``draft``-ро эълон мекард, ҳол он ки ягон
    endpoint санҷишро ба ``draft`` барнамегардонад — UI тугмаи бе amal месохт.
    """
    for current, targets in _ALLOWED_TRANSITIONS.items():
        unreachable = sorted(targets - set(_ROUTES_TO))
        assert unreachable == [], (current, unreachable)

    company, owner, _ = make_company("Alpha", slug="alpha-tr6")
    client = auth_client(owner, company)
    draft = _create_inspection(client, _project(company), _create_template(client))
    assert draft["allowed_transitions"] == sorted(_ALLOWED_TRANSITIONS["draft"])
    scheduled = _schedule(client, draft, owner)
    assert scheduled["allowed_transitions"] == sorted(_ALLOWED_TRANSITIONS["scheduled"])
    assert "draft" not in scheduled["allowed_transitions"]


@pytest.mark.parametrize("current", sorted(_ALLOWED_TRANSITIONS))
def test_every_forbidden_transition_is_rejected(make_company, auth_client, current):
    """Ҳар ҷуфти (from, to)-и берун аз ҷадвали дастӣ — 409 ва сатр бетағйир."""
    company, owner, _ = make_company("Alpha", slug=f"alpha-mx-{current}")
    client = auth_client(owner, company)
    inspection = _inspection_in_status(client, company, owner, current)
    assert inspection["status"] == current

    attempts = 0
    for target in sorted(set(_ALLOWED_TRANSITIONS) - _ALLOWED_TRANSITIONS[current]):
        for route in _ROUTES_TO.get(target, ()):
            resp = _attempt_transition(client, inspection, target, route, owner)
            context = (current, target, route, resp.status_code)
            assert resp.status_code == 409, (context, resp.json())
            assert _error(resp)["code"] == "invalid_status_transition", (context, resp.json())
            attempts += 1
    assert attempts > 0

    fresh = client.get(_inspection_url(inspection["id"])).json()
    assert fresh["status"] == current
    assert fresh["row_version"] == inspection["row_version"]


def test_start_cannot_reopen_a_finished_inspection(make_company, make_user, auth_client):
    """``start`` роҳи дуюми ``reopen`` НЕСТ — ҳатто барои санҷиши тасдиқшуда.

    Матритса ``passed → in_progress``-ро барои ``reopen`` иҷозат медиҳад;
    бе дарвозаи ҷудогона ҳамон роҳ ба ``start`` мекушод: бе сабаб, бе
    ``reopened_count``, бе иҷозати ``construction.approve`` — ва ``started_at``-и
    нав дар назди ``completed_at``-и кӯҳна constraint-и базаро мешикаст, яъне
    корбар 500 мегирифт.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-tr7")
    inspector = make_user("inspector-tr7@example.com")
    _member(company, inspector, "engineer")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, inspector)
    approved = client.post(
        _inspection_url(done["id"], "approve"),
        {"expected_version": done["row_version"], "decision": "approved"},
        format="json",
    ).json()["inspection"]
    assert approved["approved_at"] is not None

    resp = client.post(
        _inspection_url(done["id"], "start"),
        {"expected_version": approved["row_version"]},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "inspection_finalized"

    fresh = client.get(_inspection_url(done["id"])).json()
    assert fresh["status"] == InspectionStatus.PASSED
    assert fresh["approved_at"] is not None
    assert fresh["reopened_count"] == 0


def test_reopen_before_the_inspection_is_finished_is_rejected(make_company, auth_client):
    """``reopen``-и санҷиши ҳанӯз ОҒОЗНАШУДА манъ аст.

    Матритса ``scheduled → in_progress``-ро барои ``start`` иҷозат медиҳад.
    Бе дарвозаи ҷудогона ``reopen`` ҳамон роҳро мегирифт ва санҷишро БЕ ЯГОН
    ``InspectionItemResult`` ба ``in_progress`` мебурд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-tr8")
    client = auth_client(owner, company)
    scheduled = _inspection_in_status(client, company, owner, InspectionStatus.SCHEDULED)
    resp = client.post(
        _inspection_url(scheduled["id"], "reopen"),
        {"expected_version": scheduled["row_version"], "reason": "Пеш аз оғоз"},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "not_completed"

    fresh = client.get(_inspection_url(scheduled["id"])).json()
    assert fresh["status"] == InspectionStatus.SCHEDULED
    assert fresh["reopened_count"] == 0
    assert fresh["item_results"] == []


def test_results_without_materialized_rows_never_become_passed(make_company, auth_client):
    """Ҷамъбаст аз сатрҳои ВОҚЕӢ ҳисоб мешавад, на аз payload.

    Агар сатрҳо набошанд, ``summarize`` ҷадвали холӣ медод ва дарвозаи банди
    критикӣ хомӯш мешуд: ду банди афтодаи критикӣ ба ``passed`` мебаромад.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-tr9")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    InspectionItemResult.objects.filter(inspection_id=started["id"]).delete()

    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "fail", "severity": "critical"},
            {"item_key": "A2", "result": "fail", "severity": "critical"},
        ],
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "result_rows_out_of_sync"
    assert _error(resp)["details"]["missing_rows"] == ["A1", "A2"]

    fresh = client.get(_inspection_url(started["id"])).json()
    assert fresh["status"] == InspectionStatus.IN_PROGRESS
    assert fresh["completed_at"] is None


def test_transition_matrix_is_closed_and_cancel_is_terminal():
    assert TRANSITIONS[InspectionStatus.CANCELLED] == frozenset()
    assert allowed_transitions(InspectionStatus.DRAFT) == ["cancelled", "scheduled"]
    assert allowed_transitions(InspectionStatus.PASSED) == ["in_progress"]
    for targets in TRANSITIONS.values():
        assert targets <= set(TRANSITIONS)


def test_start_from_draft_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tr1")
    client = auth_client(owner, company)
    inspection = _create_inspection(client, _project(company), _create_template(client))
    resp = client.post(
        _inspection_url(inspection["id"], "start"),
        {"expected_version": inspection["row_version"]},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["code"] == "invalid_status_transition"
    assert _error(resp)["details"]["allowed"] == ["cancelled", "scheduled"]


def test_schedule_then_start_materializes_item_results(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tr2")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    assert started["status"] == InspectionStatus.IN_PROGRESS
    assert started["started_at"] is not None
    assert [row["item_key"] for row in started["item_results"]] == ["A1", "A2"]
    assert {row["result"] for row in started["item_results"]} == {ItemResult.NOT_CHECKED}


def test_start_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tr3")
    client = auth_client(owner, company)
    inspection = _create_inspection(client, _project(company), _create_template(client))
    inspection = _schedule(client, inspection, owner)
    resp = client.post(
        _inspection_url(inspection["id"], "start"), {"expected_version": 1}, format="json"
    )
    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"


def test_schedule_requires_assign_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tr4")
    inspection = _create_inspection(auth_client(owner, company), _project(company))
    contractor = make_user("contractor2@example.com")
    _member(company, contractor, "contractor")
    resp = auth_client(contractor, company).post(
        _inspection_url(inspection["id"], "schedule"),
        {
            "expected_version": inspection["row_version"],
            "scheduled_at": (timezone.now() + timedelta(days=1)).isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "construction.assign"


def test_cancel_requires_reason_and_is_terminal(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tr5")
    client = auth_client(owner, company)
    inspection = _create_inspection(client, _project(company), _create_template(client))
    no_reason = client.post(
        _inspection_url(inspection["id"], "cancel"),
        {"expected_version": inspection["row_version"]},
        format="json",
    )
    assert no_reason.status_code == 400

    cancelled = client.post(
        _inspection_url(inspection["id"], "cancel"),
        {"expected_version": inspection["row_version"], "reason": "Объект дастнорас"},
        format="json",
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == InspectionStatus.CANCELLED

    reopened = client.post(
        _inspection_url(inspection["id"], "reopen"),
        {"expected_version": cancelled.json()["row_version"], "reason": "Аз нав"},
        format="json",
    )
    assert reopened.status_code == 409
    assert _error(reopened)["code"] == "invalid_status_transition"


# =============================================================================
# Натиҷаҳо
# =============================================================================
def test_submit_rejects_missing_items(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res1")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(client, started, [{"item_key": "A1", "result": "pass"}])
    assert resp.status_code == 422
    assert _error(resp)["code"] == "inspection_result_incomplete"
    assert _error(resp)["details"]["missing_items"] == ["A2"]


def test_submit_rejects_unanswered_item(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res2")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "not_checked"},
        ],
    )
    assert resp.status_code == 422
    assert _error(resp)["details"]["unanswered_items"] == ["A2"]


def test_submit_rejects_unknown_item(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res3")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "pass"},
            {"item_key": "GHOST", "result": "pass"},
        ],
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["item_key"] == "GHOST"


def test_submit_rejects_duplicate_item(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res4")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A1", "result": "fail", "severity": "minor"},
            {"item_key": "A2", "result": "pass"},
        ],
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["item_key"] == "A1"


def test_failed_item_requires_severity(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res5")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "fail"},
        ],
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["field"] == "severity"


def test_severity_without_failure_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res6")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass", "severity": "major"},
            {"item_key": "A2", "result": "pass"},
        ],
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["item_key"] == "A1"


def test_all_pass_gives_passed_with_summary(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res7")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "not_applicable"},
        ],
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == InspectionStatus.PASSED
    assert body["completed_at"] is not None
    assert body["result_summary"] == {
        "total": 2,
        "passed": 1,
        "failed": 0,
        "not_applicable": 1,
        "critical_failed": 0,
        "corrective_actions": 0,
    }


def test_critical_failure_blocks_passed(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res8")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "fail", "severity": "critical"},
            {"item_key": "A2", "result": "pass"},
        ],
        outcome="passed",
    )
    assert resp.status_code == 422
    assert _error(resp)["code"] == "inspection_critical_failure"
    assert _error(resp)["details"]["critical_items"] == ["A1"]


def test_critical_failure_defaults_to_failed(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res9")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "fail", "severity": "critical"},
            {"item_key": "A2", "result": "pass"},
        ],
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == InspectionStatus.FAILED
    assert resp.json()["result_summary"]["critical_failed"] == 1


def test_non_critical_failure_needs_conditions_due_date(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res10")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    items = [
        {"item_key": "A1", "result": "pass"},
        {"item_key": "A2", "result": "fail", "severity": "minor"},
    ]
    without_date = _submit(client, started, items)
    assert without_date.status_code == 400
    assert _error(without_date)["details"]["field"] == "conditions_due_at"

    due = timezone.now() + timedelta(days=10)
    resp = _submit(client, started, items, conditions_due_at=due.isoformat())
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == InspectionStatus.CONDITIONAL
    assert resp.json()["conditions_due_at"] is not None


def test_reopened_conditional_clears_deadline_when_it_passes(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res15")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    conditional = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "fail", "severity": "minor"},
        ],
        conditions_due_at=(timezone.now() + timedelta(days=7)).isoformat(),
    ).json()
    assert conditional["conditions_due_at"] is not None

    reopened = client.post(
        _inspection_url(conditional["id"], "reopen"),
        {"expected_version": conditional["row_version"], "reason": "Қолаб ислоҳ шуд"},
        format="json",
    ).json()
    final = _submit(
        client,
        reopened,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "pass"},
        ],
    ).json()
    assert final["status"] == InspectionStatus.PASSED
    assert final["conditions_due_at"] is None


def test_editable_fields_exclude_conditions_due_at(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res16")
    client = auth_client(owner, company)
    inspection = _create_inspection(client, _project(company), _create_template(client))
    resp = client.patch(
        _inspection_url(inspection["id"]),
        {
            "expected_version": inspection["row_version"],
            "conditions_due_at": timezone.now().isoformat(),
        },
        format="json",
    )
    # 【ЧАРО ИН ТЕСТ АЗ 200 БА 400 ГУЗАШТ】
    # Нусхаи пешин рафтори КАМБУДИРО ҳамчун интизорӣ сабт карда буд:
    # «serializer майдони номаълумро хомӯшона мепартояд, пас 200». Ҳамон
    # беэътиноии хомӯш дар QA-и зинда санҷишро ба бунбаст бурд — `template`
    # низ ҳамин тавр мепарид ва корбар 200-и дурӯғин мегирифт.
    #
    # Нияти тест тағйир НАЁФТ: `conditions_due_at` ин ҷо таҳрир намешавад.
    # Танҳо тарзи ГУФТАНИ он тағйир ёфт — радди ошкоро ба ҷои хомӯшӣ.
    assert resp.status_code == 400, resp.json()
    assert resp.json()["error"]["details"][0]["field"] == "conditions_due_at"
    row = Inspection.objects.get(pk=inspection["id"])
    assert row.conditions_due_at is None
    assert row.row_version == inspection["row_version"]


def test_passed_outcome_rejected_when_non_critical_item_failed(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res11")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "fail", "severity": "minor"},
        ],
        outcome="passed",
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["allowed"] == ["conditional", "failed"]
    assert _error(resp)["details"]["failed_items"] == ["A2"]


def test_submit_requires_in_progress(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res12")
    client = auth_client(owner, company)
    inspection = _create_inspection(client, _project(company), _create_template(client))
    resp = _submit(
        client,
        inspection,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "pass"},
        ],
    )
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "not_in_progress"


def test_finalized_inspection_is_immutable(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res13")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    done = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "pass"},
        ],
    ).json()
    resp = client.patch(
        _inspection_url(done["id"]),
        {"expected_version": done["row_version"], "title": "Номи нав"},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "inspection_finalized"


def test_defect_handoff_payload_lists_corrective_actions(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-res14")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {
                "item_key": "A2",
                "result": "fail",
                "severity": "major",
                "corrective_action_required": True,
                "comment": "Қолаб рост нест",
            },
        ],
        conditions_due_at=(timezone.now() + timedelta(days=5)).isoformat(),
    )
    inspection = Inspection.objects.get(pk=started["id"])
    payload = failed_items_for_defects(inspection)
    assert len(payload) == 1
    assert payload[0]["item_key"] == "A2"
    assert payload[0]["severity"] == "major"
    assert payload[0]["inspection_id"] == str(inspection.pk)


# =============================================================================
# Далелҳо
# =============================================================================
def test_item_requiring_evidence_blocks_submit(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ev1")
    client = auth_client(owner, company)
    template = _create_template(
        client,
        items=[
            {"code": "W1", "title": "Гидроизолятсия", "requires_evidence": True},
            {"code": "W2", "title": "Дренаж"},
        ],
    )
    started = _ready_inspection(client, _project(company), template, owner)
    resp = _submit(
        client,
        started,
        [
            {"item_key": "W1", "result": "pass"},
            {"item_key": "W2", "result": "pass"},
        ],
    )
    assert resp.status_code == 422
    assert _error(resp)["details"]["missing_evidence"] == ["W1"]
    assert _error(resp)["details"]["reason"] == "evidence_required"


def test_uploaded_evidence_unblocks_submit(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ev2")
    client = auth_client(owner, company)
    template = _create_template(
        client, items=[{"code": "W1", "title": "Гидроизолятсия", "requires_evidence": True}]
    )
    started = _ready_inspection(client, _project(company), template, owner)
    evidence = _upload_evidence(client, started, item_key="W1")
    assert evidence["file_status"] == "ready"

    fresh = client.get(_inspection_url(started["id"])).json()
    resp = _submit(client, fresh, [{"item_key": "W1", "result": "pass"}])
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == InspectionStatus.PASSED


def test_evidence_response_hides_raw_storage_path(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ev3")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    evidence = _upload_evidence(client, started, item_key="A1")
    assert "object_key" not in evidence
    assert "bucket" not in evidence
    resp = client.post(
        _inspection_url(started["id"], "evidence-download-url", evidence_id=evidence["id"]),
        {},
        format="json",
    )
    assert resp.status_code == 200
    assert resp.json()["expires_in"] > 0


def test_evidence_rejects_extension_mismatch(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ev4")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = client.post(
        _inspection_url(started["id"], "request-evidence-upload"),
        {
            "expected_version": started["row_version"],
            "filename": "foto.exe",
            "content_type": "image/jpeg",
            "size": 100,
        },
        format="json",
    )
    assert resp.status_code == 415
    assert _error(resp)["code"] == "file_extension_mismatch"


def test_evidence_of_other_inspection_is_not_found(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ev5")
    client = auth_client(owner, company)
    project = _project(company)
    template = _create_template(client)
    first = _ready_inspection(client, project, template, owner)
    second = _ready_inspection(client, project, template, owner)
    evidence = _upload_evidence(client, first, item_key="A1")
    resp = client.post(
        _inspection_url(second["id"], "evidence-download-url", evidence_id=evidence["id"]),
        {},
        format="json",
    )
    assert resp.status_code == 404


def test_evidence_upload_blocked_on_finished_inspection(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ev6")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    done = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "pass"},
        ],
    ).json()
    resp = client.post(
        _inspection_url(started["id"], "request-evidence-upload"),
        {
            "expected_version": done["row_version"],
            "filename": "foto.jpg",
            "content_type": "image/jpeg",
            "size": 100,
        },
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "inspection_finalized"


def test_evidence_upload_requires_expected_version(make_company, auth_client):
    """Дархости далел ҳам mutation аст — бе version қабул намешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha-ev7")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = client.post(
        _inspection_url(started["id"], "request-evidence-upload"),
        {"filename": "foto.jpg", "content_type": "image/jpeg", "size": 100},
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["code"] == "validation_error"
    assert any(item.get("field") == "expected_version" for item in _error(resp)["details"])
    assert InspectionEvidence.objects.filter(inspection_id=started["id"]).count() == 0


def test_evidence_upload_rejects_stale_version(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ev8")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    resp = client.post(
        _inspection_url(started["id"], "request-evidence-upload"),
        {
            "expected_version": started["row_version"] + 5,
            "filename": "foto.jpg",
            "content_type": "image/jpeg",
            "size": 100,
        },
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"
    assert InspectionEvidence.objects.filter(inspection_id=started["id"]).count() == 0


def test_evidence_upload_loses_the_race_to_a_concurrent_submit(make_company, auth_client):
    """Далел ба санҷиши аллакай ҶАМЪБАСТШУДА баста намешавад.

    Ин ҳамон рақобати воқеист: клиент version-и то ``submit``-ро дар даст
    дорад. Бе қулф ва бе version ҳолат аз объекти кӯҳна хонда мешуд ва далел
    пас аз қабули санҷиш илова мегардид — яъне ҳуҷҷати сифат баъд аз имзо
    иваз мешуд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-ev9")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    stale_version = started["row_version"]
    done = _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "pass"},
        ],
    ).json()
    assert done["status"] == InspectionStatus.PASSED

    resp = client.post(
        _inspection_url(started["id"], "request-evidence-upload"),
        {
            "expected_version": stale_version,
            "filename": "foto.jpg",
            "content_type": "image/jpeg",
            "size": 100,
        },
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"
    assert InspectionEvidence.objects.filter(inspection_id=started["id"]).count() == 0


# =============================================================================
# Тасдиқ ва бозкушоӣ
# =============================================================================
def _passed_inspection(client, company, owner, inspector):
    started = _ready_inspection(client, _project(company), _create_template(client), inspector)
    return _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "pass"},
        ],
    ).json()


def test_self_approval_is_forbidden(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ap1")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, owner)
    resp = client.post(
        _inspection_url(done["id"], "approve"),
        {"expected_version": done["row_version"], "decision": "approved"},
        format="json",
    )
    assert resp.status_code == 403
    assert _error(resp)["details"]["reason"] == "self_approval_forbidden"


def test_another_user_can_approve(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ap2")
    inspector = make_user("inspector-ap2@example.com")
    _member(company, inspector, "engineer")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, inspector)
    resp = client.post(
        _inspection_url(done["id"], "approve"),
        {"expected_version": done["row_version"], "decision": "approved", "comment": "Қабул"},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["inspection"]["approved_at"] is not None
    assert resp.json()["approval"]["decision"] == "approved"
    assert resp.json()["approval"]["status_at_decision"] == InspectionStatus.PASSED


def test_rejection_returns_inspection_to_in_progress(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ap3")
    inspector = make_user("inspector-ap3@example.com")
    _member(company, inspector, "engineer")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, inspector)
    resp = client.post(
        _inspection_url(done["id"], "approve"),
        {
            "expected_version": done["row_version"],
            "decision": "rejected",
            "comment": "Аксҳо норавшананд",
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["inspection"]["status"] == InspectionStatus.IN_PROGRESS
    assert resp.json()["inspection"]["reopened_count"] == 1


def test_rejection_requires_comment(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ap4")
    inspector = make_user("inspector-ap4@example.com")
    _member(company, inspector, "engineer")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, inspector)
    resp = client.post(
        _inspection_url(done["id"], "approve"),
        {"expected_version": done["row_version"], "decision": "rejected"},
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["field"] == "comment"


def test_approve_requires_completed_inspection(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ap5")
    client = auth_client(owner, company)
    inspection = _create_inspection(client, _project(company), _create_template(client))
    resp = client.post(
        _inspection_url(inspection["id"], "approve"),
        {"expected_version": inspection["row_version"], "decision": "approved"},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "not_completed"


def test_approve_requires_approve_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ap6")
    inspector = make_user("inspector-ap6@example.com")
    _member(company, inspector, "engineer")
    done = _passed_inspection(auth_client(owner, company), company, owner, inspector)
    resp = auth_client(inspector, company).post(
        _inspection_url(done["id"], "approve"),
        {"expected_version": done["row_version"], "decision": "approved"},
        format="json",
    )
    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "construction.approve"


def test_reopen_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-rp1")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, owner)
    resp = client.post(
        _inspection_url(done["id"], "reopen"),
        {"expected_version": done["row_version"]},
        format="json",
    )
    assert resp.status_code == 400


def test_reopen_counts_and_writes_history(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-rp2")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, owner)
    resp = client.post(
        _inspection_url(done["id"], "reopen"),
        {"expected_version": done["row_version"], "reason": "Банди A2 аз нав санҷида шавад"},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == InspectionStatus.IN_PROGRESS
    assert resp.json()["reopened_count"] == 1
    rows = ConstructionStatusHistory.objects.filter(
        entity_type="construction_inspection", entity_id=done["id"]
    ).order_by("occurred_at")
    assert [row.to_status for row in rows] == [
        "draft",
        "scheduled",
        "in_progress",
        "passed",
        "in_progress",
    ]
    assert rows.last().reason.startswith("Банди A2")


def test_approved_inspection_cannot_be_reopened(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-rp3")
    inspector = make_user("inspector-rp3@example.com")
    _member(company, inspector, "engineer")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, inspector)
    approved = client.post(
        _inspection_url(done["id"], "approve"),
        {"expected_version": done["row_version"], "decision": "approved"},
        format="json",
    ).json()["inspection"]
    resp = client.post(
        _inspection_url(done["id"], "reopen"),
        {"expected_version": approved["row_version"], "reason": "Хато буд"},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "approved_immutable"


def test_double_approval_is_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-rp4")
    inspector = make_user("inspector-rp4@example.com")
    _member(company, inspector, "engineer")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, inspector)
    approved = client.post(
        _inspection_url(done["id"], "approve"),
        {"expected_version": done["row_version"], "decision": "approved"},
        format="json",
    ).json()["inspection"]
    resp = client.post(
        _inspection_url(done["id"], "approve"),
        {"expected_version": approved["row_version"], "decision": "approved"},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "already_approved"


def test_history_endpoint_returns_every_transition(make_company, auth_client):
    """ҲАР гузариш сатри худро дорад — на танҳо сатри охирин.

    Санҷиши пештара танҳо ``[-1] == "draft"`` буд: хомӯш кардани сабти таърих
    маҳз барои ``scheduled`` ва ``in_progress`` онро САБЗ мемонд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-hi1")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, owner)
    reopened = client.post(
        _inspection_url(done["id"], "reopen"),
        {"expected_version": done["row_version"], "reason": "Банди A2 такрор шавад"},
        format="json",
    )
    assert reopened.status_code == 200, reopened.json()
    resp = client.get(_inspection_url(done["id"], "history"))
    assert resp.status_code == 200
    rows = resp.json()
    # Тартиб ХРОНОЛОГӢ ва пурра — ҳар як гузариши амалишуда.
    assert [row["to_status"] for row in rows] == [
        "draft",
        "scheduled",
        "in_progress",
        "passed",
        "in_progress",
    ]
    assert [row["from_status"] for row in rows] == [
        "",
        "draft",
        "scheduled",
        "in_progress",
        "passed",
    ]
    assert rows[-1]["reason"].startswith("Банди A2")
    assert all(row["changed_by"] == str(owner.id) for row in rows)
    assert all(row["occurred_at"] for row in rows)


def test_lifecycle_is_audited(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-hi2")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, owner)
    actions = set(
        AuditEvent.objects.filter(
            company=company, entity_type="construction_inspection", entity_id=str(done["id"])
        ).values_list("action", flat=True)
    )
    assert {
        "construction_inspection.created",
        "construction_inspection.scheduled",
        "construction_inspection.started",
        "construction_inspection.results_submitted",
    } <= actions


def test_evidence_complete_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-hi3")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    created = client.post(
        _inspection_url(started["id"], "request-evidence-upload"),
        {
            "expected_version": started["row_version"],
            "filename": "foto.jpg",
            "content_type": "image/jpeg",
            "size": 512,
            "item_key": "A1",
        },
        format="json",
    ).json()["evidence"]
    resp = client.post(
        _inspection_url(started["id"], "complete-evidence-upload", evidence_id=created["id"]),
        {},
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["code"] == "validation_error"
    assert any(item.get("field") == "expected_version" for item in _error(resp)["details"])


def test_inspection_list_filters_by_status_and_project(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-hi4")
    client = auth_client(owner, company)
    template = _create_template(client)
    project_a = _project(company)
    project_b = _project(company)
    passed = _passed_inspection(client, company, owner, owner)
    draft = _create_inspection(client, project_b, template)
    _create_inspection(client, project_a, template)

    by_status = client.get(f"{INSPECTIONS_URL}?status=passed").json()["results"]
    assert {row["id"] for row in by_status} == {passed["id"]}
    by_project = client.get(f"{INSPECTIONS_URL}?project={project_b.id}").json()["results"]
    assert {row["id"] for row in by_project} == {draft["id"]}


# =============================================================================
# Сертификатҳо
# =============================================================================
def test_certificate_starts_as_draft(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c1")
    resp = auth_client(owner, company).post(
        CERTIFICATES_URL, _certificate_payload(_project(company)), format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["status"] == "draft"
    assert resp.json()["is_expired"] is False


def test_certificate_number_is_unique_per_company(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c2")
    client = auth_client(owner, company)
    project = _project(company)
    payload = _certificate_payload(project)
    assert client.post(CERTIFICATES_URL, payload, format="json").status_code == 201
    resp = client.post(CERTIFICATES_URL, payload, format="json")
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "duplicate_number"


def test_certificate_expiry_must_follow_issue_date(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c3")
    payload = _certificate_payload(_project(company), expires_at=str(date(2025, 1, 1)))
    resp = auth_client(owner, company).post(CERTIFICATES_URL, payload, format="json")
    assert resp.status_code == 400
    assert _error(resp)["details"]["field"] == "expires_at"


def test_certificate_cannot_be_issued_without_real_file(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c4")
    client = auth_client(owner, company)
    cert = client.post(
        CERTIFICATES_URL, _certificate_payload(_project(company)), format="json"
    ).json()
    resp = client.post(
        _certificate_url(cert["id"], "issue"),
        {"expected_version": cert["row_version"]},
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["reason"] == "file_not_ready"


def test_certificate_issued_after_upload(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c5")
    client = auth_client(owner, company)
    cert = client.post(
        CERTIFICATES_URL, _certificate_payload(_project(company)), format="json"
    ).json()
    upload = client.post(
        _certificate_url(cert["id"], "request-upload"),
        {
            "expected_version": cert["row_version"],
            "filename": "sertifikat.pdf",
            "content_type": "application/pdf",
            "size": 4096,
        },
        format="json",
    )
    assert upload.status_code == 201, upload.json()
    cert = upload.json()["certificate"]
    assert upload.json()["upload"]["method"] == "PUT"

    done = client.post(
        _certificate_url(cert["id"], "complete-upload"),
        {"expected_version": cert["row_version"]},
        format="json",
    )
    assert done.status_code == 200, done.json()
    cert = done.json()
    assert cert["file_status"] == "ready"

    issued = client.post(
        _certificate_url(cert["id"], "issue"),
        {"expected_version": cert["row_version"]},
        format="json",
    )
    assert issued.status_code == 200, issued.json()
    assert issued.json()["status"] == "issued"


def test_certificate_issue_requires_approve_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c6")
    cert = (
        auth_client(owner, company)
        .post(CERTIFICATES_URL, _certificate_payload(_project(company)), format="json")
        .json()
    )
    engineer = make_user("eng-c6@example.com")
    _member(company, engineer, "engineer")
    resp = auth_client(engineer, company).post(
        _certificate_url(cert["id"], "issue"),
        {"expected_version": cert["row_version"]},
        format="json",
    )
    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "construction.approve"


def test_certificate_revoke_requires_reason_and_is_terminal(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c7")
    client = auth_client(owner, company)
    cert = client.post(
        CERTIFICATES_URL, _certificate_payload(_project(company)), format="json"
    ).json()
    assert (
        client.post(
            _certificate_url(cert["id"], "revoke"),
            {"expected_version": cert["row_version"]},
            format="json",
        ).status_code
        == 400
    )
    revoked = client.post(
        _certificate_url(cert["id"], "revoke"),
        {"expected_version": cert["row_version"], "reason": "Ҳуҷҷат ҷаълӣ баромад"},
        format="json",
    )
    assert revoked.status_code == 200, revoked.json()
    assert revoked.json()["status"] == "revoked"
    again = client.post(
        _certificate_url(cert["id"], "revoke"),
        {"expected_version": revoked.json()["row_version"], "reason": "Такрор"},
        format="json",
    )
    assert again.status_code == 409
    assert _error(again)["details"]["reason"] == "already_revoked"


def test_certificate_requires_passed_inspection(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c8")
    client = auth_client(owner, company)
    project = _project(company)
    inspection = _create_inspection(client, project, _create_template(client))
    resp = client.post(
        CERTIFICATES_URL,
        _certificate_payload(project, inspection=inspection["id"]),
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["field"] == "inspection"


def test_certificate_of_other_tenant_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha-c9")
    company_b, owner_b, _ = make_company("Beta", slug="beta-c9")
    foreign = (
        auth_client(owner_b, company_b)
        .post(CERTIFICATES_URL, _certificate_payload(_project(company_b)), format="json")
        .json()
    )
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(_certificate_url(foreign["id"])).status_code == 404
    resp = client_a.post(
        _certificate_url(foreign["id"], "issue"), {"expected_version": 1}, format="json"
    )
    assert resp.status_code == 404


def test_certificate_upload_rejects_disallowed_type(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c10")
    client = auth_client(owner, company)
    cert = client.post(
        CERTIFICATES_URL, _certificate_payload(_project(company)), format="json"
    ).json()
    resp = client.post(
        _certificate_url(cert["id"], "request-upload"),
        {
            "expected_version": cert["row_version"],
            "filename": "malware.exe",
            "content_type": "application/x-msdownload",
            "size": 100,
        },
        format="json",
    )
    assert resp.status_code == 415
    assert _error(resp)["code"] == "file_type_not_allowed"


def test_certificate_cannot_be_deleted_or_edited(make_company, auth_client):
    """Ҳуҷҷати беруна таҳрир намешавад — ниг. docstring-и ``QualityCertificateViewSet``."""
    company, owner, _ = make_company("Alpha", slug="alpha-c11")
    client = auth_client(owner, company)
    cert = client.post(
        CERTIFICATES_URL, _certificate_payload(_project(company)), format="json"
    ).json()
    assert client.delete(_certificate_url(cert["id"])).status_code == 405
    patched = client.patch(
        _certificate_url(cert["id"]),
        {"expected_version": cert["row_version"], "issuer": "Дигар"},
        format="json",
    )
    assert patched.status_code == 405


def test_certificate_issue_writes_status_history(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c13")
    client = auth_client(owner, company)
    cert = client.post(
        CERTIFICATES_URL, _certificate_payload(_project(company)), format="json"
    ).json()
    upload = client.post(
        _certificate_url(cert["id"], "request-upload"),
        {
            "expected_version": cert["row_version"],
            "filename": "akt.pdf",
            "content_type": "application/pdf",
            "size": 1024,
        },
        format="json",
    ).json()["certificate"]
    done = client.post(
        _certificate_url(cert["id"], "complete-upload"),
        {"expected_version": upload["row_version"]},
        format="json",
    ).json()
    client.post(
        _certificate_url(cert["id"], "issue"),
        {"expected_version": done["row_version"]},
        format="json",
    )
    rows = ConstructionStatusHistory.objects.filter(
        entity_type="construction_quality_certificate", entity_id=cert["id"]
    ).order_by("occurred_at")
    assert [row.to_status for row in rows] == ["draft", "issued"]


def _issued_certificate(client, project) -> dict:
    """Ҷараёни пурраи сертификат: draft → файли ``ready`` → ``issued``."""
    cert = client.post(CERTIFICATES_URL, _certificate_payload(project), format="json").json()
    upload = client.post(
        _certificate_url(cert["id"], "request-upload"),
        {
            "expected_version": cert["row_version"],
            "filename": "sertifikat.pdf",
            "content_type": "application/pdf",
            "size": 4096,
        },
        format="json",
    )
    assert upload.status_code == 201, upload.json()
    cert = upload.json()["certificate"]
    done = client.post(
        _certificate_url(cert["id"], "complete-upload"),
        {"expected_version": cert["row_version"]},
        format="json",
    )
    assert done.status_code == 200, done.json()
    cert = done.json()
    issued = client.post(
        _certificate_url(cert["id"], "issue"),
        {"expected_version": cert["row_version"]},
        format="json",
    )
    assert issued.status_code == 200, issued.json()
    return issued.json()


def test_issued_certificate_cannot_lose_its_document(make_company, auth_client):
    """Сертификати ``issued`` ҳуҷҷати худро гум карда НАМЕТАВОНАД.

    Пештар ин ҷо танҳо ``revoked`` баста буд: дархости ДУЮМи боркунӣ ба
    сертификати додашуда файлро ба объекти НАВи ``pending`` иваз мекард —
    ҳолат ``issued`` мемонд, вале ``download-url`` 404 медод.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-c14")
    client = auth_client(owner, company)
    issued = _issued_certificate(client, _project(company))
    assert issued["status"] == "issued"
    assert issued["file_status"] == "ready"

    again = client.post(
        _certificate_url(issued["id"], "request-upload"),
        {
            "expected_version": issued["row_version"],
            "filename": "digar.pdf",
            "content_type": "application/pdf",
            "size": 2048,
        },
        format="json",
    )
    assert again.status_code == 409, again.json()
    assert _error(again)["details"]["reason"] == "certificate_not_draft"
    assert _error(again)["details"]["status"] == "issued"

    fresh = client.get(_certificate_url(issued["id"])).json()
    assert fresh["status"] == "issued"
    assert fresh["file_status"] == "ready"
    assert fresh["file"] == issued["file"]
    download = client.post(_certificate_url(issued["id"], "download-url"), {}, format="json")
    assert download.status_code == 200, download.json()
    assert download.json()["expires_in"] > 0


def test_revoked_certificate_still_refuses_a_new_file(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c15")
    client = auth_client(owner, company)
    cert = client.post(
        CERTIFICATES_URL, _certificate_payload(_project(company)), format="json"
    ).json()
    revoked = client.post(
        _certificate_url(cert["id"], "revoke"),
        {"expected_version": cert["row_version"], "reason": "Ҳуҷҷат ҷаълӣ баромад"},
        format="json",
    ).json()
    resp = client.post(
        _certificate_url(cert["id"], "request-upload"),
        {
            "expected_version": revoked["row_version"],
            "filename": "sertifikat.pdf",
            "content_type": "application/pdf",
            "size": 1024,
        },
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "certificate_not_draft"
    assert _error(resp)["details"]["status"] == "revoked"


def test_certificate_number_is_checked_on_the_stored_value(make_company):
    """Санҷиши такрор ва навишт бояд ЯК қиматро бинанд.

    Рақам дар база 128 аломат аст. Пештар санҷиш ба матни ПУРРА мерафт, вале
    навишт ба ``number[:128]`` — ду рақами дарозтар аз ҳад санҷишро мегузаштанд
    ва дуюмаш ба ``uq_quality_certificate_number`` мезад, яъне ба ҷои 409-и
    домен ``IntegrityError`` (500) мешуд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-c16")
    project = _project(company)
    base = "CERT-" + "7" * 130
    common = {"issuer": "Лабораторияи давлатӣ", "issue_date": date(2026, 1, 15)}
    create_certificate(
        company=company, actor=owner, project=project, data={"number": f"{base}-AAA", **common}
    )
    with pytest.raises(err.Conflict) as excinfo:
        create_certificate(
            company=company, actor=owner, project=project, data={"number": f"{base}-BBB", **common}
        )
    assert excinfo.value.details["reason"] == "duplicate_number"
    assert QualityCertificate.objects.filter(company=company).count() == 1


def test_duplicate_number_race_becomes_conflict_not_integrity_error(make_company, monkeypatch):
    """Ҳимояи ОХИРИН — constraint-и база, на танҳо санҷиши Python.

    Дар рақобати воқеӣ сатри ҳамзамон то commit НОНАМОЁН аст, бинобар ин
    санҷиши Python онро намебинад. Ин ҷо маҳз ҳамон нонамоёнӣ моделсозӣ
    мешавад: натиҷа бояд ҳамон 409-и домен бошад, на ``IntegrityError``.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-c17")
    project = _project(company)
    data = {
        "number": "CERT-RACE-001",
        "issuer": "Лабораторияи давлатӣ",
        "issue_date": date(2026, 3, 1),
    }
    create_certificate(company=company, actor=owner, project=project, data=dict(data))
    monkeypatch.setattr(
        QualityCertificate.objects,
        "for_company",
        lambda company: QualityCertificate.objects.none(),
    )
    with pytest.raises(err.Conflict) as excinfo:
        create_certificate(company=company, actor=owner, project=project, data=dict(data))
    assert excinfo.value.details["reason"] == "duplicate_number"
    assert QualityCertificate.objects.filter(company=company).count() == 1


def test_expired_certificate_is_reported_by_date(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c12")
    client = auth_client(owner, company)
    payload = _certificate_payload(
        _project(company),
        issue_date=str(date(2020, 1, 1)),
        expires_at=str(date(2021, 1, 1)),
    )
    cert = client.post(CERTIFICATES_URL, payload, format="json").json()
    stored = QualityCertificate.objects.get(pk=cert["id"])
    assert stored.status == "draft"
    assert stored.is_expired() is True
    assert client.get(_certificate_url(cert["id"])).json()["is_expired"] is True


# =============================================================================
# Таҳрири шаблон то оғоз
# =============================================================================
# 【КАМБУДИИ ВОҚЕӢ, КИ ИН ЧОР ТЕСТ МЕБАНДАНД】
# Дар QA-и зинда санҷиш БЕ шаблон сохта шуд (дар API шаблон ихтиёрист). Баъд:
#
#     PATCH /construction/inspections/{id}/ {"template": …}  → HTTP 200 ✅
#     GET   /construction/inspections/{id}/                  → template: null ❌
#     POST  /construction/inspections/{id}/start/            → 400 field=template
#
# Навсозӣ МУВАФФАҚ гузориш медод ва ҳеҷ кор намекард; санҷиш абадан
# оғознашаванда мемонд — объекти мурда, ки танҳо бекор карда мешуд.
#
# Ду сабаби МУСТАҚИЛ:
#   1. ``InspectionUpdateSerializer`` майдони ``template`` надошт;
#   2. ``Serializer`` калиди эълоннашударо ХОМӮШОНА мепартояд, бинобар ин
#      муҳофизати ``unknown``-и ``update_inspection`` ба худ ҳеҷ гоҳ намерасид
#      — коди мурда, ки ҳисси бардурӯғи бехатарӣ медод.
#
# Ки ин ислоҳ дуруст аст, худи маҳсулот мегӯяд: docstring-и ``start_inspection``
# ваъда медиҳад «то оғоз шаблон ҳанӯз иваз шуда метавонад» ва маҳз барои ҳамин
# сатрҳои натиҷа дар ``start`` сохта мешаванд, на ҳангоми сохтани санҷиш.
def test_template_can_be_attached_after_creation(make_company, auth_client):
    """Санҷиши бе шаблон сохташуда шаблон мегирад ва оғоз мешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha-tpl-late")
    client = auth_client(owner, company)
    project = _project(company)
    template = _create_template(client)

    inspection = _create_inspection(client, project)
    assert inspection["template"] is None

    resp = client.patch(
        _inspection_url(inspection["id"]),
        {"expected_version": inspection["row_version"], "template": template["id"]},
        format="json",
    )
    assert resp.status_code == 200, resp.json()

    # Ҷавоб ва база бояд РОЗӢ бошанд — маҳз ин ҷо камбудӣ пинҳон буд.
    body = resp.json()
    assert body["template"] == template["id"]
    row = Inspection.objects.get(pk=inspection["id"])
    assert str(row.template_id) == template["id"]
    assert row.template_version == template["version"]
    # snapshot бандҳоро бо калиди `key` нигоҳ медорад (ниг. `snapshot_items`).
    assert [item["key"] for item in row.snapshot_items] == ["A1", "A2"]

    # Ва акнун санҷиш воқеан оғоз мешавад — ҳамон чизе, ки баста буд.
    started = _start(client, _schedule(client, body, owner))
    assert started["status"] == InspectionStatus.IN_PROGRESS
    assert len(started["item_results"]) == 2


def test_patch_with_unknown_field_is_rejected_not_silently_ignored(make_company, auth_client):
    """Калиди номаълум 400 мегирад, на 200-и бемаънӣ.

    То ислоҳ ин дархост HTTP 200 мегирифт ва ҳеҷ чиз тағйир намеёфт — аз ҳама
    бадтарин шакли нокомӣ, зеро корбар бовар мекард, ки кор шуд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-tpl-unknown")
    client = auth_client(owner, company)
    inspection = _create_inspection(client, _project(company))

    resp = client.patch(
        _inspection_url(inspection["id"]),
        {"expected_version": inspection["row_version"], "inspection_type": "electrical"},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    row = Inspection.objects.get(pk=inspection["id"])
    assert row.row_version == inspection["row_version"], "версия бе ҳеҷ тағйирот боло рафт"
    assert row.inspection_type == "structural"


def test_template_is_locked_once_the_inspection_starts(make_company, auth_client):
    """Пас аз оғоз шаблон қулф аст.

    Дар ин лаҳза snapshot аллакай ба сатрҳои НАТИҶА моддӣ шудааст; иваз кардани
    шаблон ҷавобҳои додашударо аз бандҳояшон ҷудо мекард.
    """
    company, owner, _ = make_company("Alpha", slug="alpha-tpl-lock")
    client = auth_client(owner, company)
    project = _project(company)
    started = _ready_inspection(client, project, _create_template(client), owner)
    other = _create_template(client)

    resp = client.patch(
        _inspection_url(started["id"]),
        {"expected_version": started["row_version"], "template": other["id"]},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "template_locked_after_start"
    row = Inspection.objects.get(pk=started["id"])
    assert str(row.template_id) != other["id"]


def test_template_from_another_company_is_refused(make_company, auth_client):
    """Шаблони tenant-и бегона қабул намешавад ва санҷиш даст нахӯрда мемонад."""
    company, owner, _ = make_company("Alpha", slug="alpha-tpl-cross-a")
    other_company, other_owner, _ = make_company("Beta", slug="beta-tpl-cross-b")
    client = auth_client(owner, company)
    foreign = _create_template(auth_client(other_owner, other_company))

    inspection = _create_inspection(client, _project(company))
    resp = client.patch(
        _inspection_url(inspection["id"]),
        {"expected_version": inspection["row_version"], "template": foreign["id"]},
        format="json",
    )
    assert resp.status_code in (400, 404, 422), resp.json()
    row = Inspection.objects.get(pk=inspection["id"])
    assert row.template_id is None
