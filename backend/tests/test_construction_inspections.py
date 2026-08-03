"""Phase 5.6 — санҷиш ва назорати сифат: API, домен ва бехатарӣ.

**Дар бораи ROOT_URLCONF.** ``apps/construction/urls.py`` дар ин фаза файли
МУШТАРАК аст (ҳашт агент ҳамзамон кор мекунанд) ва аз ҷониби ин агент таҳрир
намешавад. Роҳҳо маҳз дар ҳамон префикси ``/api/v1/construction/`` васл
мешаванд, ки ``apps/common/api/urls_v1.py`` аллакай дорад — бинобар ин пас аз
сабти router аз ҷониби оркестратор ҳеҷ тест ва ҳеҷ URL тағйир намеёбад.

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
from django.urls import include, path
from django.utils import timezone
from rest_framework.routers import DefaultRouter

from apps.audit.models import AuditEvent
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
    failed_items_for_defects,
)
from apps.construction.views_inspection import (
    InspectionTemplateViewSet,
    InspectionViewSet,
    QualityCertificateViewSet,
)
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

# --- URLconf-и тестӣ (ниг. docstring-и модул) --------------------------------
_router = DefaultRouter()
_router.register(
    "inspection-templates", InspectionTemplateViewSet, basename="construction-inspection-template"
)
_router.register("inspections", InspectionViewSet, basename="construction-inspection")
_router.register("certificates", QualityCertificateViewSet, basename="construction-certificate")

urlpatterns = [path("api/v1/construction/", include(_router.urls))]

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.urls("tests.test_construction_inspections"),
]

TEMPLATES_URL = "/api/v1/construction/inspection-templates/"
INSPECTIONS_URL = "/api/v1/construction/inspections/"
CERTIFICATES_URL = "/api/v1/construction/certificates/"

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
        f"{INSPECTIONS_URL}{inspection['id']}/schedule/",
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
        f"{INSPECTIONS_URL}{inspection['id']}/start/",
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
    return client.post(f"{INSPECTIONS_URL}{inspection['id']}/submit-results/", body, format="json")


def _error(resp) -> dict:
    return resp.json()["error"]


def _upload_evidence(client, inspection, *, item_key="", filename="foto.jpg"):
    """Ҷараёни пурраи далел: presign → complete (файл ``ready`` мешавад)."""
    resp = client.post(
        f"{INSPECTIONS_URL}{inspection['id']}/request-evidence-upload/",
        {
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
        f"{INSPECTIONS_URL}{inspection['id']}/evidence/{evidence['id']}/complete/",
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
        f"{TEMPLATES_URL}{template['id']}/",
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
        f"{TEMPLATES_URL}{template['id']}/",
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
        f"{TEMPLATES_URL}{template['id']}/archive/",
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
    assert client_a.get(f"{TEMPLATES_URL}{foreign['id']}/").status_code == 404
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
        f"{TEMPLATES_URL}{template['id']}/",
        {
            "expected_version": template["row_version"],
            "items": [{"code": "Z9", "title": "Банди тамоман дигар"}],
        },
        format="json",
    )
    fresh = client.get(f"{INSPECTIONS_URL}{inspection['id']}/").json()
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
    assert client_a.get(f"{INSPECTIONS_URL}{foreign['id']}/").status_code == 404
    assert (
        client_a.post(
            f"{INSPECTIONS_URL}{foreign['id']}/start/", {"expected_version": 1}, format="json"
        ).status_code
        == 404
    )


def test_random_uuid_is_not_found(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ins9")
    resp = auth_client(owner, company).get(f"{INSPECTIONS_URL}{uuid.uuid4()}/")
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
        f"{INSPECTIONS_URL}{inspection['id']}/start/",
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
        f"{INSPECTIONS_URL}{inspection['id']}/start/", {"expected_version": 1}, format="json"
    )
    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"


def test_schedule_requires_assign_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-tr4")
    inspection = _create_inspection(auth_client(owner, company), _project(company))
    contractor = make_user("contractor2@example.com")
    _member(company, contractor, "contractor")
    resp = auth_client(contractor, company).post(
        f"{INSPECTIONS_URL}{inspection['id']}/schedule/",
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
        f"{INSPECTIONS_URL}{inspection['id']}/cancel/",
        {"expected_version": inspection["row_version"]},
        format="json",
    )
    assert no_reason.status_code == 400

    cancelled = client.post(
        f"{INSPECTIONS_URL}{inspection['id']}/cancel/",
        {"expected_version": inspection["row_version"], "reason": "Объект дастнорас"},
        format="json",
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == InspectionStatus.CANCELLED

    reopened = client.post(
        f"{INSPECTIONS_URL}{inspection['id']}/reopen/",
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
        f"{INSPECTIONS_URL}{conditional['id']}/reopen/",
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
        f"{INSPECTIONS_URL}{inspection['id']}/",
        {
            "expected_version": inspection["row_version"],
            "conditions_due_at": timezone.now().isoformat(),
        },
        format="json",
    )
    # Serializer майдони номаълумро хомӯшона партофт — сатр бетағйир мемонад.
    assert resp.status_code == 200, resp.json()
    assert resp.json()["conditions_due_at"] is None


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
        f"{INSPECTIONS_URL}{done['id']}/",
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

    fresh = client.get(f"{INSPECTIONS_URL}{started['id']}/").json()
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
        f"{INSPECTIONS_URL}{started['id']}/evidence/{evidence['id']}/download-url/",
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
        f"{INSPECTIONS_URL}{started['id']}/request-evidence-upload/",
        {"filename": "foto.exe", "content_type": "image/jpeg", "size": 100},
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
        f"{INSPECTIONS_URL}{second['id']}/evidence/{evidence['id']}/download-url/",
        {},
        format="json",
    )
    assert resp.status_code == 404


def test_evidence_upload_blocked_on_finished_inspection(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-ev6")
    client = auth_client(owner, company)
    started = _ready_inspection(client, _project(company), _create_template(client), owner)
    _submit(
        client,
        started,
        [
            {"item_key": "A1", "result": "pass"},
            {"item_key": "A2", "result": "pass"},
        ],
    )
    resp = client.post(
        f"{INSPECTIONS_URL}{started['id']}/request-evidence-upload/",
        {"filename": "foto.jpg", "content_type": "image/jpeg", "size": 100},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "inspection_finalized"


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
        f"{INSPECTIONS_URL}{done['id']}/approve/",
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
        f"{INSPECTIONS_URL}{done['id']}/approve/",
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
        f"{INSPECTIONS_URL}{done['id']}/approve/",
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
        f"{INSPECTIONS_URL}{done['id']}/approve/",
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
        f"{INSPECTIONS_URL}{inspection['id']}/approve/",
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
        f"{INSPECTIONS_URL}{done['id']}/approve/",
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
        f"{INSPECTIONS_URL}{done['id']}/reopen/",
        {"expected_version": done["row_version"]},
        format="json",
    )
    assert resp.status_code == 400


def test_reopen_counts_and_writes_history(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-rp2")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, owner)
    resp = client.post(
        f"{INSPECTIONS_URL}{done['id']}/reopen/",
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
        f"{INSPECTIONS_URL}{done['id']}/approve/",
        {"expected_version": done["row_version"], "decision": "approved"},
        format="json",
    ).json()["inspection"]
    resp = client.post(
        f"{INSPECTIONS_URL}{done['id']}/reopen/",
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
        f"{INSPECTIONS_URL}{done['id']}/approve/",
        {"expected_version": done["row_version"], "decision": "approved"},
        format="json",
    ).json()["inspection"]
    resp = client.post(
        f"{INSPECTIONS_URL}{done['id']}/approve/",
        {"expected_version": approved["row_version"], "decision": "approved"},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "already_approved"


def test_history_endpoint_returns_every_transition(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-hi1")
    client = auth_client(owner, company)
    done = _passed_inspection(client, company, owner, owner)
    resp = client.get(f"{INSPECTIONS_URL}{done['id']}/history/")
    assert resp.status_code == 200
    assert [row["to_status"] for row in resp.json()][-1] == "draft"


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
        f"{INSPECTIONS_URL}{started['id']}/request-evidence-upload/",
        {"filename": "foto.jpg", "content_type": "image/jpeg", "size": 512, "item_key": "A1"},
        format="json",
    ).json()["evidence"]
    resp = client.post(
        f"{INSPECTIONS_URL}{started['id']}/evidence/{created['id']}/complete/", {}, format="json"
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
        f"{CERTIFICATES_URL}{cert['id']}/issue/",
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
        f"{CERTIFICATES_URL}{cert['id']}/request-upload/",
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
        f"{CERTIFICATES_URL}{cert['id']}/complete-upload/",
        {"expected_version": cert["row_version"]},
        format="json",
    )
    assert done.status_code == 200, done.json()
    cert = done.json()
    assert cert["file_status"] == "ready"

    issued = client.post(
        f"{CERTIFICATES_URL}{cert['id']}/issue/",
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
        f"{CERTIFICATES_URL}{cert['id']}/issue/",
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
            f"{CERTIFICATES_URL}{cert['id']}/revoke/",
            {"expected_version": cert["row_version"]},
            format="json",
        ).status_code
        == 400
    )
    revoked = client.post(
        f"{CERTIFICATES_URL}{cert['id']}/revoke/",
        {"expected_version": cert["row_version"], "reason": "Ҳуҷҷат ҷаълӣ баромад"},
        format="json",
    )
    assert revoked.status_code == 200, revoked.json()
    assert revoked.json()["status"] == "revoked"
    again = client.post(
        f"{CERTIFICATES_URL}{cert['id']}/revoke/",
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
    assert client_a.get(f"{CERTIFICATES_URL}{foreign['id']}/").status_code == 404
    resp = client_a.post(
        f"{CERTIFICATES_URL}{foreign['id']}/issue/", {"expected_version": 1}, format="json"
    )
    assert resp.status_code == 404


def test_certificate_upload_rejects_disallowed_type(make_company, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-c10")
    client = auth_client(owner, company)
    cert = client.post(
        CERTIFICATES_URL, _certificate_payload(_project(company)), format="json"
    ).json()
    resp = client.post(
        f"{CERTIFICATES_URL}{cert['id']}/request-upload/",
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
    assert client.delete(f"{CERTIFICATES_URL}{cert['id']}/").status_code == 405
    patched = client.patch(
        f"{CERTIFICATES_URL}{cert['id']}/",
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
        f"{CERTIFICATES_URL}{cert['id']}/request-upload/",
        {
            "expected_version": cert["row_version"],
            "filename": "akt.pdf",
            "content_type": "application/pdf",
            "size": 1024,
        },
        format="json",
    ).json()["certificate"]
    done = client.post(
        f"{CERTIFICATES_URL}{cert['id']}/complete-upload/",
        {"expected_version": upload["row_version"]},
        format="json",
    ).json()
    client.post(
        f"{CERTIFICATES_URL}{cert['id']}/issue/",
        {"expected_version": done["row_version"]},
        format="json",
    )
    rows = ConstructionStatusHistory.objects.filter(
        entity_type="construction_quality_certificate", entity_id=cert["id"]
    ).order_by("occurred_at")
    assert [row.to_status for row in rows] == ["draft", "issued"]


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
    assert client.get(f"{CERTIFICATES_URL}{cert['id']}/").json()["is_expired"] is True
