"""Phase 8.8 — ҳуҷҷатҳо, бехатарӣ ва дастрасӣ ба объект: статуси деривативӣ,
verify/reject/revoke, PII, evaluate_site_access, файли private, изолятсия.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и workforce дар
``apps/workforce/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро
бо префикси ``workforce/`` васл мекунад.
"""

from __future__ import annotations

import datetime as dt
import json
import logging

import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.construction.models import ConstructionRoleAssignment
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement.models_foundation import ProcurementSettings
from apps.projects.models import Project
from apps.workforce import services_safety, services_worker
from apps.workforce.models_assignment import AssignmentStatus, WorkerAssignment
from apps.workforce.models_org import ContractorWorkerLink, WorkforceContractor
from apps.workforce.models_qualification import CertificationType, WorkerCertification
from apps.workforce.models_safety import (
    PPERequirement,
    SafetyInduction,
    SiteAccessRule,
    WorkerDocument,
    WorkerDocumentStatus,
    WorkerDocumentType,
)
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

DOC_TYPES_URL = "/api/v1/workforce/worker-document-types/"
DOCS_URL = "/api/v1/workforce/worker-documents/"
INDUCTIONS_URL = "/api/v1/workforce/safety-inductions/"
PPE_URL = "/api/v1/workforce/ppe-requirements/"
RULES_URL = "/api/v1/workforce/site-access-rules/"
EVALUATE_URL = "/api/v1/workforce/access/evaluate/"

FULL_DOC_NUMBER = "TJ-PASS-12345678"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="hr_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _worker(company, *, status="active", **extra) -> WorkerProfile:
    data = {
        "first_name": extra.pop("first_name", "Фаррух"),
        "last_name": extra.pop("last_name", "Раҳимов"),
        **extra,
    }
    worker = services_worker.create_worker(company, actor=None, **data)
    if status != worker.status:
        worker.status = status
        worker.save(update_fields=["status", "updated_at"])
    return worker


_seq = {"n": 0}


def _tag(prefix: str) -> str:
    _seq["n"] += 1
    return f"{prefix}-{_seq['n']:03d}"


def _project(company, **extra) -> Project:
    tag = _tag("P")
    return Project.objects.create(company=company, name=tag, code=tag, **extra)


def _doc_type(company, code=None, **extra) -> WorkerDocumentType:
    return WorkerDocumentType.objects.create(
        company=company,
        code=code or _tag("DT"),
        name=extra.pop("name", "Шиноснома"),
        **extra,
    )


def _doc(
    company,
    worker,
    doc_type,
    *,
    issued=None,
    expiry=None,
    status=WorkerDocumentStatus.VALID,
    number=FULL_DOC_NUMBER,
    **extra,
) -> WorkerDocument:
    issued = issued or (timezone.localdate() - dt.timedelta(days=365))
    return WorkerDocument.objects.create(
        company=company,
        worker=worker,
        document_type=doc_type,
        document_number=number,
        issued_date=issued,
        expiry_date=expiry,
        status=status,
        verified_at=timezone.now() if status == WorkerDocumentStatus.VALID else None,
        **extra,
    )


def _file(company, owner=None, *, private=True) -> FileObject:
    tag = _tag("F")
    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="worker-documents",
        original_filename=f"{tag}.pdf",
        object_key=f"companies/{company.pk}/worker-documents/{tag}",
        bucket="test",
        content_type="application/pdf",
        size=64,
        status=FileObject.Status.READY,
        is_private=private,
    )


def _induction(company, worker, project, *, completed=None, expires=None, **extra):
    return SafetyInduction.objects.create(
        company=company,
        worker=worker,
        project=project,
        completed_at=completed or (timezone.now() - dt.timedelta(days=1)),
        expires_at=expires,
        **extra,
    )


def _assignment(company, worker, project, *, status=AssignmentStatus.ACTIVE) -> WorkerAssignment:
    return WorkerAssignment.objects.create(
        company=company,
        worker=worker,
        project=project,
        start_date=timezone.localdate() - dt.timedelta(days=10),
        status=status,
    )


def _rule(company, project, **extra) -> SiteAccessRule:
    return SiteAccessRule.objects.create(company=company, project=project, **extra)


def _open_site(company, worker, project) -> None:
    """Таъинот + инструктажи амалкунанда — ҳадди ақалли қоидаи пешфарз."""
    _assignment(company, worker, project)
    _induction(company, worker, project)


# =============================================================================
# Статуси деривативии ҳуҷҷат — панҷ ҳолат ва марз
# =============================================================================
def test_document_derived_status_pending_and_valid(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    pending = _doc(company, worker, doc_type, status=WorkerDocumentStatus.PENDING, expiry=None)
    valid = _doc(company, worker, doc_type, expiry=timezone.localdate() + dt.timedelta(days=60))
    endless = _doc(company, worker, doc_type, expiry=None)
    assert pending.derived_status == WorkerDocumentStatus.PENDING
    assert valid.derived_status == WorkerDocumentStatus.VALID
    assert endless.derived_status == WorkerDocumentStatus.VALID


def test_document_derived_status_expiring_soon_boundary_30_days(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    today = timezone.localdate()
    at_boundary = _doc(company, worker, doc_type, expiry=today + dt.timedelta(days=30))
    past_boundary = _doc(company, worker, doc_type, expiry=today + dt.timedelta(days=31))
    # Рӯзи охирини амал ҳам expiring_soon аст, на expired.
    on_last_day = _doc(company, worker, doc_type, expiry=today)
    assert at_boundary.derived_status == WorkerDocumentStatus.EXPIRING_SOON
    assert past_boundary.derived_status == WorkerDocumentStatus.VALID
    assert on_last_day.derived_status == WorkerDocumentStatus.EXPIRING_SOON


def test_document_derived_status_expired_even_for_pending(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    yesterday = timezone.localdate() - dt.timedelta(days=1)
    expired_valid = _doc(company, worker, doc_type, expiry=yesterday)
    expired_pending = _doc(
        company, worker, doc_type, status=WorkerDocumentStatus.PENDING, expiry=yesterday
    )
    assert expired_valid.derived_status == WorkerDocumentStatus.EXPIRED
    # «Мӯҳлат гузашт» аз «ҳанӯз тасдиқнашуда» муҳимтар аст.
    assert expired_pending.derived_status == WorkerDocumentStatus.EXPIRED
    assert expired_pending.is_active is False


def test_document_rejected_and_revoked_win_over_expiry(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    future = timezone.localdate() + dt.timedelta(days=365)
    rejected = _doc(company, worker, doc_type, status=WorkerDocumentStatus.REJECTED, expiry=future)
    revoked = _doc(
        company,
        worker,
        doc_type,
        status=WorkerDocumentStatus.REVOKED,
        expiry=timezone.localdate() - dt.timedelta(days=1),
    )
    assert rejected.derived_status == WorkerDocumentStatus.REJECTED
    # Ҳатто expiry-и гузашта revoked-ро иваз намекунад — тартиби афзалият.
    assert revoked.derived_status == WorkerDocumentStatus.REVOKED
    assert rejected.is_active is False


def test_document_status_filter_annotate_matches_property(make_company, auth_client):
    """``?status=`` (annotate) бояд бо property якхела ҳукм кунад."""
    company, owner, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    today = timezone.localdate()
    expected = {
        "valid": _doc(company, worker, doc_type, expiry=today + dt.timedelta(days=90)),
        "expiring_soon": _doc(company, worker, doc_type, expiry=today + dt.timedelta(days=10)),
        "expired": _doc(company, worker, doc_type, expiry=today - dt.timedelta(days=2)),
        "pending": _doc(
            company, worker, doc_type, status=WorkerDocumentStatus.PENDING, expiry=None
        ),
        "rejected": _doc(
            company, worker, doc_type, status=WorkerDocumentStatus.REJECTED, expiry=None
        ),
        "revoked": _doc(
            company, worker, doc_type, status=WorkerDocumentStatus.REVOKED, expiry=None
        ),
    }
    client = auth_client(owner, company)
    for status_value, doc in expected.items():
        rows = client.get(f"{DOCS_URL}?status={status_value}").json()["results"]
        assert [row["id"] for row in rows] == [str(doc.id)], status_value
        assert rows[0]["derived_status"] == status_value
        assert doc.derived_status == status_value


def test_document_status_filter_unknown_value_returns_400(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).get(f"{DOCS_URL}?status=nonsense")
    assert resp.status_code == 400


# =============================================================================
# Маҳдудиятҳо ва филтри expiring_within
# =============================================================================
def test_document_expiry_before_issued_rejected_by_api(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    resp = auth_client(owner, company).post(
        DOCS_URL,
        {
            "worker": str(worker.id),
            "document_type": str(doc_type.id),
            "issued_date": "2026-05-01",
            "expiry_date": "2026-04-30",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert "expiry_date" in json.dumps(resp.json())


def test_document_expiry_before_issued_rejected_by_db_constraint(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    with pytest.raises(IntegrityError), transaction.atomic():
        WorkerDocument.objects.create(
            company=company,
            worker=worker,
            document_type=doc_type,
            issued_date=dt.date(2026, 5, 1),
            expiry_date=dt.date(2026, 4, 30),
        )


def test_requires_expiry_type_demands_expiry_date(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company, requires_expiry=True)
    resp = auth_client(owner, company).post(
        DOCS_URL,
        {
            "worker": str(worker.id),
            "document_type": str(doc_type.id),
            "issued_date": "2026-01-01",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert "expiry_date" in json.dumps(resp.json())


def test_expiring_within_filter_excludes_rejected_revoked(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    today = timezone.localdate()
    soon = _doc(company, worker, doc_type, expiry=today + dt.timedelta(days=10))
    _doc(company, worker, doc_type, expiry=today + dt.timedelta(days=40))
    _doc(company, worker, doc_type, expiry=today - dt.timedelta(days=1))  # expired
    _doc(
        company,
        worker,
        doc_type,
        status=WorkerDocumentStatus.REVOKED,
        expiry=today + dt.timedelta(days=5),
    )
    client = auth_client(owner, company)
    rows = client.get(f"{DOCS_URL}?expiring_within=30").json()["results"]
    assert [row["id"] for row in rows] == [str(soon.id)]
    assert client.get(f"{DOCS_URL}?expiring_within=abc").status_code == 400


# =============================================================================
# PII — маскинги document_number ва log
# =============================================================================
def test_document_number_masked_without_view_sensitive(make_company, make_user, auth_client):
    company, _, _ = make_company()
    worker = _worker(company)
    _doc(company, worker, _doc_type(company), expiry=None)
    operator = make_user()
    _member(company, operator, role="engineer")  # workforce.view, БЕ view_sensitive
    listed = auth_client(operator, company).get(DOCS_URL).json()["results"][0]
    assert listed["document_number"] == f"****{FULL_DOC_NUMBER[-4:]}"
    assert FULL_DOC_NUMBER not in json.dumps(listed)

    hr = make_user()
    _member(company, hr, role="hr_manager")  # view_sensitive дорад
    detail = auth_client(hr, company).get(DOCS_URL).json()["results"][0]
    assert detail["document_number"] == FULL_DOC_NUMBER


def test_document_number_never_reaches_logs_or_audit(make_company, make_user, auth_client, caplog):
    company, owner, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    client = auth_client(owner, company)
    # Тасдиқкунанда КОРБАРИ ДИГАР аст: боркунанда ҳуҷҷати худро тасдиқ карда
    # наметавонад (W0-B), вагарна `verify` 422 мешуд ва тест ҳодисаи
    # `worker_document.verified`-ро умуман намесанҷид.
    verifier = make_user()
    _member(company, verifier, role="hr_manager")
    verifier_client = auth_client(verifier, company)
    with caplog.at_level(logging.DEBUG):
        created = client.post(
            DOCS_URL,
            {
                "worker": str(worker.id),
                "document_type": str(doc_type.id),
                "document_number": FULL_DOC_NUMBER,
                "issued_date": "2026-01-01",
            },
            format="json",
        )
        assert created.status_code == 201, created.json()
        client.patch(
            f"{DOCS_URL}{created.json()['id']}/",
            {"issued_date": "2026-01-02", "expected_version": created.json()["row_version"]},
            format="json",
        )
        verified = verifier_client.post(
            f"{DOCS_URL}{created.json()['id']}/verify/",
            {"expected_version": created.json()["row_version"] + 1},
            format="json",
        )
        assert verified.status_code == 200, verified.json()
    assert AuditEvent.objects.filter(company=company, action="worker_document.verified").exists()
    assert FULL_DOC_NUMBER not in caplog.text
    for event in AuditEvent.objects.filter(company=company):
        blob = json.dumps([event.old_values, event.new_values, event.entity_label])
        assert FULL_DOC_NUMBER not in blob


# =============================================================================
# Гузаришҳо: verify / reject / revoke
# =============================================================================
def test_verify_sets_status_and_verifier(make_company, auth_client):
    company, owner, _ = make_company()
    doc = _doc(
        company,
        _worker(company),
        _doc_type(company),
        status=WorkerDocumentStatus.PENDING,
        expiry=None,
    )
    resp = auth_client(owner, company).post(
        f"{DOCS_URL}{doc.id}/verify/", {"expected_version": doc.row_version}, format="json"
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == WorkerDocumentStatus.VALID
    assert body["derived_status"] == WorkerDocumentStatus.VALID
    assert body["verified_by"] is not None
    assert body["verified_at"] is not None
    assert body["row_version"] == doc.row_version + 1
    event = AuditEvent.objects.get(company=company, action="worker_document.verified")
    assert FULL_DOC_NUMBER not in json.dumps([event.new_values, event.entity_label])


def test_verify_requires_verify_documents_permission(make_company, make_user, auth_client):
    company, _, _ = make_company()
    doc = _doc(
        company,
        _worker(company),
        _doc_type(company),
        status=WorkerDocumentStatus.PENDING,
        expiry=None,
    )
    operator = make_user()
    _member(company, operator, role="engineer")  # manage_safety ҳаст, verify_documents НЕ
    resp = auth_client(operator, company).post(
        f"{DOCS_URL}{doc.id}/verify/", {"expected_version": doc.row_version}, format="json"
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "workforce.verify_documents"


def test_verify_already_valid_conflicts(make_company, auth_client):
    company, owner, _ = make_company()
    doc = _doc(company, _worker(company), _doc_type(company), expiry=None)
    resp = auth_client(owner, company).post(
        f"{DOCS_URL}{doc.id}/verify/", {"expected_version": doc.row_version}, format="json"
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "conflict"


def test_verify_expired_document_rejected_with_stable_code(make_company, auth_client):
    company, owner, _ = make_company()
    doc = _doc(
        company,
        _worker(company),
        _doc_type(company),
        status=WorkerDocumentStatus.PENDING,
        expiry=timezone.localdate() - dt.timedelta(days=1),
    )
    resp = auth_client(owner, company).post(
        f"{DOCS_URL}{doc.id}/verify/", {"expected_version": doc.row_version}, format="json"
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "worker_document_expired"


def test_verify_rejected_document_conflicts(make_company, auth_client):
    company, owner, _ = make_company()
    doc = _doc(
        company,
        _worker(company),
        _doc_type(company),
        status=WorkerDocumentStatus.REJECTED,
        expiry=None,
    )
    resp = auth_client(owner, company).post(
        f"{DOCS_URL}{doc.id}/verify/", {"expected_version": doc.row_version}, format="json"
    )
    assert resp.status_code == 409


def test_reject_requires_reason_and_only_pending(make_company, auth_client):
    company, owner, _ = make_company()
    doc = _doc(
        company,
        _worker(company),
        _doc_type(company),
        status=WorkerDocumentStatus.PENDING,
        expiry=None,
    )
    client = auth_client(owner, company)
    url = f"{DOCS_URL}{doc.id}/reject/"
    no_reason = client.post(url, {"expected_version": doc.row_version}, format="json")
    assert no_reason.status_code == 400

    ok = client.post(
        url, {"expected_version": doc.row_version, "reason": "скан нохоно"}, format="json"
    )
    assert ok.status_code == 200, ok.json()
    assert ok.json()["status"] == WorkerDocumentStatus.REJECTED
    assert ok.json()["derived_status"] == WorkerDocumentStatus.REJECTED

    again = client.post(
        url, {"expected_version": ok.json()["row_version"], "reason": "боз"}, format="json"
    )
    assert again.status_code == 409


def test_revoke_valid_document_and_double_revoke_conflicts(make_company, auth_client):
    company, owner, _ = make_company()
    doc = _doc(company, _worker(company), _doc_type(company), expiry=None)
    client = auth_client(owner, company)
    url = f"{DOCS_URL}{doc.id}/revoke/"
    ok = client.post(
        url, {"expected_version": doc.row_version, "reason": "қалбакӣ баромад"}, format="json"
    )
    assert ok.status_code == 200, ok.json()
    assert ok.json()["status"] == WorkerDocumentStatus.REVOKED

    again = client.post(
        url, {"expected_version": ok.json()["row_version"], "reason": "боз"}, format="json"
    )
    assert again.status_code == 409


def test_document_transitions_reject_stale_version(make_company, auth_client):
    company, owner, _ = make_company()
    doc = _doc(
        company,
        _worker(company),
        _doc_type(company),
        status=WorkerDocumentStatus.PENDING,
        expiry=None,
    )
    resp = auth_client(owner, company).post(
        f"{DOCS_URL}{doc.id}/verify/", {"expected_version": doc.row_version + 5}, format="json"
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"


# =============================================================================
# Файли private — танҳо view_sensitive Ё verify_documents
# =============================================================================
def test_document_file_download_requires_sensitive_or_verify(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    file_object = _file(company, owner)
    doc = _doc(company, _worker(company), _doc_type(company), expiry=None, file=file_object)

    operator = make_user()
    _member(company, operator, role="engineer")  # view дорад, вале на sensitive/verify
    denied = auth_client(operator, company).get(f"{DOCS_URL}{doc.id}/download-url/")
    assert denied.status_code == 403

    hr = make_user()
    _member(company, hr, role="hr_manager")  # view_sensitive + verify_documents
    allowed = auth_client(hr, company).get(f"{DOCS_URL}{doc.id}/download-url/")
    assert allowed.status_code == 200, allowed.json()
    assert allowed.json()["url"]


def test_document_without_file_download_returns_404(make_company, auth_client):
    company, owner, _ = make_company()
    doc = _doc(company, _worker(company), _doc_type(company), expiry=None, file=None)
    resp = auth_client(owner, company).get(f"{DOCS_URL}{doc.id}/download-url/")
    assert resp.status_code == 404


# =============================================================================
# Иҷозатҳо (CRUD)
# =============================================================================
def test_document_create_requires_manage_documents(make_company, make_user, auth_client):
    company, _, _ = make_company()
    worker = _worker(company)
    doc_type = _doc_type(company)
    operator = make_user()
    _member(company, operator, role="engineer")  # manage_safety ҳаст, manage_documents НЕ
    client = auth_client(operator, company)
    assert client.get(DOCS_URL).status_code == 200
    resp = client.post(
        DOCS_URL,
        {"worker": str(worker.id), "document_type": str(doc_type.id), "issued_date": "2026-01-01"},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "workforce.manage_documents"


def test_site_access_rule_requires_manage_site_access(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    hr = make_user()
    _member(company, hr, role="hr_manager")  # manage_site_access НАДОРАД
    denied = auth_client(hr, company).post(RULES_URL, {"project": str(project.id)}, format="json")
    assert denied.status_code == 403
    assert (
        denied.json()["error"]["details"]["required_permission"] == "workforce.manage_site_access"
    )
    allowed = auth_client(owner, company).post(
        RULES_URL, {"project": str(project.id)}, format="json"
    )
    assert allowed.status_code == 201, allowed.json()


def test_safety_induction_requires_manage_safety(make_company, make_user, auth_client):
    company, _, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    viewer = make_user()
    _member(company, viewer, role="accountant")  # workforce.view, БЕ manage_safety
    payload = {
        "worker": str(worker.id),
        "project": str(project.id),
        "completed_at": timezone.now().isoformat(),
    }
    denied = auth_client(viewer, company).post(INDUCTIONS_URL, payload, format="json")
    assert denied.status_code == 403
    assert denied.json()["error"]["details"]["required_permission"] == "workforce.manage_safety"

    engineer = make_user()
    _member(company, engineer, role="engineer")  # manage_safety дорад
    # 【ЧАРО ТАЪИНОТ ИЛОВА ШУД】Мавзӯи ин тест ИҶОЗАТ аст, на доира. `engineer`
    # `project.view_all` НАДОРАД, бинобар ин бе `ConstructionRoleAssignment`
    # доираи ӯ ХОЛӢ мешавад — вай ин лоиҳаро дар `/workforce/safety-inductions/`
    # умуман намебинад, ва аз ин мавҷ ба он инструктаж ҳам навишта наметавонад
    # (навишти КӮР). Таъинот саҳнаро воқеӣ мекунад ва интизории тест — 201 бо
    # `manage_safety` — тағйир НАМЕЁБАД.
    ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=engineer, role="engineer"
    )
    allowed = auth_client(engineer, company).post(INDUCTIONS_URL, payload, format="json")
    assert allowed.status_code == 201, allowed.json()
    assert allowed.json()["status"] == "valid"


# =============================================================================
# Ягонагӣ: PPE ва SiteAccessRule
# =============================================================================
def test_ppe_requirement_unique_per_project_item(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    client = auth_client(owner, company)
    payload = {"project": str(project.id), "item": "helmet"}
    first = client.post(PPE_URL, payload, format="json")
    assert first.status_code == 201, first.json()
    duplicate = client.post(PPE_URL, payload, format="json")
    assert duplicate.status_code == 409
    # Item-и дигар барои ҳамон лоиҳа озод аст.
    other = client.post(PPE_URL, {"project": str(project.id), "item": "harness"}, format="json")
    assert other.status_code == 201, other.json()


def test_site_access_rule_one_alive_rule_per_project(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    _rule(company, project)
    duplicate = auth_client(owner, company).post(
        RULES_URL, {"project": str(project.id)}, format="json"
    )
    assert duplicate.status_code == 409


def test_document_type_code_unique_per_company(make_company, auth_client):
    company, owner, _ = make_company()
    _doc_type(company, code="PASSPORT")
    duplicate = auth_client(owner, company).post(
        DOC_TYPES_URL, {"code": "PASSPORT", "name": "Шиноснома"}, format="json"
    )
    assert duplicate.status_code == 409


# =============================================================================
# evaluate_site_access
# =============================================================================
def test_evaluate_all_requirements_met_allowed(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    _open_site(company, worker, project)
    cert_type = CertificationType.objects.create(company=company, code=_tag("CT"), name="Баландӣ")
    WorkerCertification.objects.create(
        company=company,
        worker=worker,
        certification_type=cert_type,
        issued_date=timezone.localdate() - dt.timedelta(days=30),
        expiry_date=timezone.localdate() + dt.timedelta(days=180),
        verified_at=timezone.now(),
    )
    doc_type = _doc_type(company)
    _doc(company, worker, doc_type, expiry=timezone.localdate() + dt.timedelta(days=180))
    rule = _rule(company, project)
    rule.required_certification_types.add(cert_type)
    rule.required_document_types.add(doc_type)

    result = services_safety.evaluate_site_access(worker, project)
    assert result == {"allowed": True, "blocked": [], "warnings": []}


def test_evaluate_suspended_and_terminated_worker_blocked(make_company):
    company, _, _ = make_company()
    project = _project(company)
    for status in ("suspended", "terminated"):
        worker = _worker(company, status=status)
        _open_site(company, worker, project)
        result = services_safety.evaluate_site_access(worker, project)
        assert result["allowed"] is False, status
        assert {"code": "worker_not_active", "kind": "worker", "status": status} in result[
            "blocked"
        ]


def test_evaluate_assignment_missing_blocked_and_rule_opt_out(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    _induction(company, worker, project)  # инструктаж ҳаст, таъинот НЕ
    result = services_safety.evaluate_site_access(worker, project)
    assert result["allowed"] is False
    assert [row["code"] for row in result["blocked"]] == ["assignment_missing"]

    # Таъиноти танҳо planned ҳам кофӣ нест.
    _assignment(company, worker, project, status=AssignmentStatus.PLANNED)
    still = services_safety.evaluate_site_access(worker, project)
    assert still["allowed"] is False

    # Қоида метавонад талаби таъинотро хомӯш кунад.
    _rule(company, project, require_active_assignment=False)
    relaxed = services_safety.evaluate_site_access(worker, project)
    assert relaxed["allowed"] is True


def test_evaluate_induction_missing_and_expired(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    _assignment(company, worker, project)
    missing = services_safety.evaluate_site_access(worker, project)
    assert [row["code"] for row in missing["blocked"]] == ["induction_missing"]

    _induction(
        company,
        worker,
        project,
        completed=timezone.now() - dt.timedelta(days=400),
        expires=timezone.now() - dt.timedelta(days=35),
    )
    expired = services_safety.evaluate_site_access(worker, project)
    assert [row["code"] for row in expired["blocked"]] == ["induction_expired"]

    # Инструктажи нави амалкунанда роҳро мекушояд.
    _induction(company, worker, project)
    fresh = services_safety.evaluate_site_access(worker, project)
    assert fresh["allowed"] is True


def test_evaluate_required_certification_expired_blocked_soon_warns(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    _open_site(company, worker, project)
    cert_type = CertificationType.objects.create(company=company, code=_tag("CT"), name="Баландӣ")
    rule = _rule(company, project)
    rule.required_certification_types.add(cert_type)

    cert = WorkerCertification.objects.create(
        company=company,
        worker=worker,
        certification_type=cert_type,
        issued_date=timezone.localdate() - dt.timedelta(days=400),
        expiry_date=timezone.localdate() - dt.timedelta(days=1),
        verified_at=timezone.now(),
    )
    expired = services_safety.evaluate_site_access(worker, project)
    assert expired["allowed"] is False
    assert [row["code"] for row in expired["blocked"]] == ["certification_missing_or_inactive"]

    # Ба қарибӣ мегузарад -> танҳо огоҳӣ, на манъ.
    cert.expiry_date = timezone.localdate() + dt.timedelta(days=10)
    cert.save(update_fields=["expiry_date", "updated_at"])
    soon = services_safety.evaluate_site_access(worker, project)
    assert soon["allowed"] is True
    assert [row["code"] for row in soon["warnings"]] == ["certification_expiring_soon"]


def test_evaluate_required_document_expired_blocked_soon_warns(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    _open_site(company, worker, project)
    doc_type = _doc_type(company)
    rule = _rule(company, project)
    rule.required_document_types.add(doc_type)

    missing = services_safety.evaluate_site_access(worker, project)
    assert missing["allowed"] is False
    assert [row["code"] for row in missing["blocked"]] == ["document_missing_or_expired"]

    doc = _doc(company, worker, doc_type, expiry=timezone.localdate() - dt.timedelta(days=1))
    expired = services_safety.evaluate_site_access(worker, project)
    assert expired["allowed"] is False
    assert [row["code"] for row in expired["blocked"]] == ["document_missing_or_expired"]

    doc.expiry_date = timezone.localdate() + dt.timedelta(days=10)
    doc.save(update_fields=["expiry_date", "updated_at"])
    soon = services_safety.evaluate_site_access(worker, project)
    assert soon["allowed"] is True
    assert [row["code"] for row in soon["warnings"]] == ["document_expiring_soon"]


def test_evaluate_global_required_document_type_applies_without_rule(make_company):
    """Навъи required_for_site_access дар ҲАМАИ объектҳо талаб мешавад."""
    company, _, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    _open_site(company, worker, project)
    doc_type = _doc_type(company, required_for_site_access=True)

    result = services_safety.evaluate_site_access(worker, project)
    assert result["allowed"] is False
    assert [row["code"] for row in result["blocked"]] == ["document_missing_or_expired"]

    _doc(company, worker, doc_type, expiry=None)
    satisfied = services_safety.evaluate_site_access(worker, project)
    assert satisfied["allowed"] is True


def test_evaluate_blocked_contractor_blocks_worker(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    _open_site(company, worker, project)
    contractor = WorkforceContractor.objects.create(
        company=company,
        name="Бригадаи мавсимӣ",
        code=_tag("C"),
        status=WorkforceContractor.Status.BLOCKED,
    )
    link = ContractorWorkerLink.objects.create(
        company=company,
        contractor=contractor,
        worker=worker,
        started_at=timezone.localdate() - dt.timedelta(days=30),
    )
    result = services_safety.evaluate_site_access(worker, project)
    assert result["allowed"] is False
    assert [row["code"] for row in result["blocked"]] == ["contractor_blocked"]

    # Пайванди анҷомёфта дигар монеа нест.
    link.ended_at = timezone.localdate()
    link.save(update_fields=["ended_at", "updated_at"])
    ended = services_safety.evaluate_site_access(worker, project)
    assert ended["allowed"] is True


def test_access_evaluate_endpoint(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    _open_site(company, worker, project)
    client = auth_client(owner, company)

    resp = client.get(f"{EVALUATE_URL}?worker={worker.id}&project={project.id}")
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["allowed"] is True
    assert body["worker_id"] == str(worker.id)
    assert body["project_id"] == str(project.id)

    assert client.get(f"{EVALUATE_URL}?project={project.id}").status_code == 400
    assert client.get(f"{EVALUATE_URL}?worker={worker.id}").status_code == 400


def test_access_evaluate_endpoint_foreign_refs_404(make_company, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta")
    foreign_worker = _worker(company_a)
    foreign_project = _project(company_a)
    own_worker = _worker(company_b)
    client = auth_client(owner_b, company_b)
    assert (
        client.get(
            f"{EVALUATE_URL}?worker={foreign_worker.id}&project={foreign_project.id}"
        ).status_code
        == 404
    )
    assert (
        client.get(
            f"{EVALUATE_URL}?worker={own_worker.id}&project={foreign_project.id}"
        ).status_code
        == 404
    )


# =============================================================================
# Изолятсияи tenant ва optimistic locking
# =============================================================================
def test_safety_tenant_isolation(make_company, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta")
    foreign_doc = _doc(company_a, _worker(company_a), _doc_type(company_a), expiry=None)
    foreign_type = _doc_type(company_a, code="FOREIGN")
    client = auth_client(owner_b, company_b)
    assert client.get(f"{DOCS_URL}{foreign_doc.id}/").status_code == 404
    assert client.get(DOCS_URL).json()["results"] == []
    # FK-и бегона дар queryset-и tenant нест -> 400, на leak-и мавҷудият.
    resp = client.post(
        DOCS_URL,
        {
            "worker": str(_worker(company_b).id),
            "document_type": str(foreign_type.id),
            "issued_date": "2026-01-01",
        },
        format="json",
    )
    assert resp.status_code == 400


def test_document_patch_requires_version_and_soft_delete(make_company, auth_client):
    company, owner, _ = make_company()
    doc = _doc(company, _worker(company), _doc_type(company), expiry=None)
    client = auth_client(owner, company)
    detail = f"{DOCS_URL}{doc.id}/"

    without_version = client.patch(detail, {"issued_date": "2026-02-01"}, format="json")
    assert without_version.status_code == 400
    assert without_version.json()["error"]["code"] == "expected_version_required"

    stale = client.patch(
        detail,
        {"issued_date": "2026-02-01", "expected_version": doc.row_version + 5},
        format="json",
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"

    deleted = client.delete(detail, {"expected_version": doc.row_version}, format="json")
    assert deleted.status_code == 204
    assert WorkerDocument.objects.filter(pk=doc.pk).count() == 0
    assert WorkerDocument.all_objects.filter(pk=doc.pk).count() == 1


def test_ppe_requirement_soft_delete_frees_unique_slot(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    ppe = PPERequirement.objects.create(company=company, project=project, item="helmet")
    client = auth_client(owner, company)
    resp = client.delete(
        f"{PPE_URL}{ppe.id}/", {"expected_version": ppe.row_version}, format="json"
    )
    assert resp.status_code == 204
    again = client.post(PPE_URL, {"project": str(project.id), "item": "helmet"}, format="json")
    assert again.status_code == 201, again.json()


# =============================================================================
# W0-B — дарвозаи ХУД-ТАСДИҚ ва идемпотентии қарори ҳуҷҷат
# =============================================================================
#
# Дарвоза ҳамон дарвозаи муҳаррики марказист, бинобар ин код
# ``business_rule_violation`` (422) бо ``details.reason ==
# "self_approval_forbidden"`` аст — на коди нави домени workforce.
_SELF_APPROVAL_REASON = "self_approval_forbidden"


def _uploaded_doc(client, company, *, number=FULL_DOC_NUMBER) -> dict:
    """Ҳуҷҷати аз рӯи API боршуда — ``created_by`` маҳз даъватгар мешавад."""
    resp = client.post(
        DOCS_URL,
        {
            "worker": str(_worker(company).id),
            "document_type": str(_doc_type(company).id),
            "document_number": number,
            "issued_date": "2026-01-01",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    return resp.json()


def test_uploader_cannot_verify_own_document(make_company, auth_client):
    company, owner, _ = make_company()
    client = auth_client(owner, company)
    created = _uploaded_doc(client, company)

    resp = client.post(
        f"{DOCS_URL}{created['id']}/verify/",
        {"expected_version": created["row_version"]},
        format="json",
    )

    assert resp.status_code == 422, resp.json()
    assert resp.json()["error"]["code"] == "business_rule_violation"
    assert resp.json()["error"]["details"]["reason"] == _SELF_APPROVAL_REASON
    assert WorkerDocument.objects.get(pk=created["id"]).status == WorkerDocumentStatus.PENDING


def test_uploader_cannot_reject_own_document(make_company, auth_client):
    """Рад ҳамон ҚАРОР аст — вагарна боркунанда даври қарорро худаш мебаст."""
    company, owner, _ = make_company()
    client = auth_client(owner, company)
    created = _uploaded_doc(client, company)

    resp = client.post(
        f"{DOCS_URL}{created['id']}/reject/",
        {"expected_version": created["row_version"], "reason": "скан нохоно"},
        format="json",
    )

    assert resp.status_code == 422, resp.json()
    assert resp.json()["error"]["details"]["reason"] == _SELF_APPROVAL_REASON


def test_uploader_may_still_revoke_own_document(make_company, auth_client):
    """Бекоркунӣ қарори тасдиқ НЕСТ — манъи он регресси бехатарӣ мебуд."""
    company, owner, _ = make_company()
    client = auth_client(owner, company)
    created = _uploaded_doc(client, company)

    resp = client.post(
        f"{DOCS_URL}{created['id']}/revoke/",
        {"expected_version": created["row_version"], "reason": "қалбакӣ баромад"},
        format="json",
    )

    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == WorkerDocumentStatus.REVOKED


def test_worker_document_self_verify_allowed_by_explicit_setting(make_company, auth_client):
    company, owner, _ = make_company()
    ProcurementSettings.objects.create(company=company, self_approval_allowed=True)
    client = auth_client(owner, company)
    created = _uploaded_doc(client, company)

    resp = client.post(
        f"{DOCS_URL}{created['id']}/verify/",
        {"expected_version": created["row_version"]},
        format="json",
    )

    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == WorkerDocumentStatus.VALID


def test_second_verifier_still_verifies_and_rejects(make_company, make_user, auth_client):
    """Рафтори кӯҳна нашикастааст: корбари дуюми ваколатдор қарор медиҳад."""
    company, owner, _ = make_company()
    uploader_client = auth_client(owner, company)
    verifier = make_user()
    _member(company, verifier, role="hr_manager")
    verifier_client = auth_client(verifier, company)

    first = _uploaded_doc(uploader_client, company)
    verified = verifier_client.post(
        f"{DOCS_URL}{first['id']}/verify/",
        {"expected_version": first["row_version"]},
        format="json",
    )
    assert verified.status_code == 200, verified.json()
    assert verified.json()["status"] == WorkerDocumentStatus.VALID

    second = _uploaded_doc(uploader_client, company, number="TJ-PASS-87654321")
    rejected = verifier_client.post(
        f"{DOCS_URL}{second['id']}/reject/",
        {"expected_version": second["row_version"], "reason": "скан нохоно"},
        format="json",
    )
    assert rejected.status_code == 200, rejected.json()
    assert rejected.json()["status"] == WorkerDocumentStatus.REJECTED


def test_verifier_from_another_tenant_gets_404(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    other, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user()
    _member(other, outsider, role="hr_manager")
    created = _uploaded_doc(auth_client(owner, company), company)

    resp = auth_client(outsider, other).post(
        f"{DOCS_URL}{created['id']}/verify/",
        {"expected_version": created["row_version"]},
        format="json",
    )

    assert resp.status_code == 404, resp.json()


def test_repeated_verify_with_same_key_replays_the_response(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    verifier = make_user()
    _member(company, verifier, role="hr_manager")
    verifier_client = auth_client(verifier, company)
    created = _uploaded_doc(auth_client(owner, company), company)
    url = f"{DOCS_URL}{created['id']}/verify/"
    body = {"expected_version": created["row_version"]}

    first = verifier_client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="wd-1")
    second = verifier_client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="wd-1")

    assert first.status_code == 200, first.json()
    # Бе идемпотентӣ дархости дуюм `stale_version` (409) медод.
    assert second.status_code == 200, second.json()
    assert second.json() == first.json()
    assert (
        AuditEvent.objects.filter(company=company, action="worker_document.verified").count() == 1
    )


def test_verify_same_key_different_body_conflicts(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    verifier = make_user()
    _member(company, verifier, role="hr_manager")
    verifier_client = auth_client(verifier, company)
    created = _uploaded_doc(auth_client(owner, company), company)
    url = f"{DOCS_URL}{created['id']}/verify/"

    verifier_client.post(
        url,
        {"expected_version": created["row_version"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="wd-2",
    )
    resp = verifier_client.post(
        url,
        {"expected_version": created["row_version"], "reason": "бе сабаб"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="wd-2",
    )

    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "idempotency_key_conflict"


def test_verify_and_revoke_share_one_idempotency_scope(make_company, make_user, auth_client):
    """Як калид дар verify ва revoke → 409, на ду навишти зидди ҳамдигар."""
    company, owner, _ = make_company()
    verifier = make_user()
    _member(company, verifier, role="hr_manager")
    verifier_client = auth_client(verifier, company)
    created = _uploaded_doc(auth_client(owner, company), company)

    verified = verifier_client.post(
        f"{DOCS_URL}{created['id']}/verify/",
        {"expected_version": created["row_version"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="wd-3",
    )
    assert verified.status_code == 200, verified.json()

    resp = verifier_client.post(
        f"{DOCS_URL}{created['id']}/revoke/",
        {"expected_version": verified.json()["row_version"], "reason": "қалбакӣ"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="wd-3",
    )

    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "idempotency_key_conflict"
    assert WorkerDocument.objects.get(pk=created["id"]).status == WorkerDocumentStatus.VALID


# =============================================================================
# Майдонҳои НОМ дар реестрҳо (P1-1)
# =============================================================================
# Реестрҳои UI сутунҳои «корманд»/«лоиҳа»/«навъи ҳуҷҷат» доранд. Бе ин
# майдонҳо dashboard UUID-и хом нишон медиҳад ё барои ҳар сатр дархости
# иловагӣ мезанад. Ду чизро исбот мекунем: (1) ном дар ҷавоби API ҳаст ва
# холӣ нест, (2) илова кардани ном шумораи дархостро ЗИЁД НАМЕКУНАД —
# `select_related`-и viewset онро мебандад. Барои (2) 3 сатр лозим аст:
# бо 1 сатр N+1 пинҳон мемонад (1 сатр ҳамеша 1 дархости иловагӣ аст).
def test_worker_document_list_carries_document_type_name(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company, first_name="Салим", last_name="Каримов")
    doc_type = _doc_type(company, name="Шиносномаи хориҷӣ")
    _doc(company, worker, doc_type)

    row = auth_client(owner, company).get(DOCS_URL).json()["results"][0]

    assert row["worker_display"] == "Салим Каримов"
    assert row["document_type_name"] == "Шиносномаи хориҷӣ"


def test_worker_document_names_do_not_add_queries(make_company, django_assert_num_queries):
    from apps.workforce.serializers_safety import WorkerDocumentSerializer
    from apps.workforce.views_safety import WorkerDocumentViewSet

    company, _owner, _ = make_company()
    for _index in range(3):
        _doc(company, _worker(company), _doc_type(company))

    queryset = WorkerDocumentViewSet.queryset.filter(company=company)
    with django_assert_num_queries(1):
        rows = WorkerDocumentSerializer(queryset, many=True).data
    assert len(rows) == 3
    assert all(row["document_type_name"] for row in rows)


def test_safety_induction_list_carries_worker_and_project_names(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company, first_name="Салим", last_name="Каримов")
    project = _project(company)
    _induction(company, worker, project)

    row = auth_client(owner, company).get(INDUCTIONS_URL).json()["results"][0]

    assert row["worker_display"] == "Салим Каримов"
    assert row["worker_number"] == worker.worker_number
    assert row["project_name"] == project.name


def test_safety_induction_names_do_not_add_queries(make_company, django_assert_num_queries):
    from apps.workforce.serializers_safety import SafetyInductionSerializer
    from apps.workforce.views_safety import SafetyInductionViewSet

    company, _owner, _ = make_company()
    for _index in range(3):
        _induction(company, _worker(company), _project(company))

    queryset = SafetyInductionViewSet.queryset.filter(company=company)
    with django_assert_num_queries(1):
        rows = SafetyInductionSerializer(queryset, many=True).data
    assert len(rows) == 3
    assert all(row["project_name"] and row["worker_display"] for row in rows)


def test_ppe_requirement_list_carries_project_name(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    PPERequirement.objects.create(company=company, project=project, item="helmet")

    row = auth_client(owner, company).get(PPE_URL).json()["results"][0]

    assert row["project_name"] == project.name


def test_ppe_requirement_project_name_does_not_add_queries(make_company, django_assert_num_queries):
    from apps.workforce.serializers_safety import PPERequirementSerializer
    from apps.workforce.views_safety import PPERequirementViewSet

    company, _owner, _ = make_company()
    for _index in range(3):
        PPERequirement.objects.create(company=company, project=_project(company), item="helmet")

    queryset = PPERequirementViewSet.queryset.filter(company=company)
    with django_assert_num_queries(1):
        rows = PPERequirementSerializer(queryset, many=True).data
    assert len(rows) == 3
    assert all(row["project_name"] for row in rows)


def test_site_access_rule_list_carries_project_name(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    _rule(company, project)

    row = auth_client(owner, company).get(RULES_URL).json()["results"][0]

    assert row["project_name"] == project.name


def test_site_access_rule_project_name_does_not_add_queries(
    make_company, django_assert_num_queries
):
    from apps.workforce.serializers_safety import SiteAccessRuleSerializer
    from apps.workforce.views_safety import SiteAccessRuleViewSet

    company, _owner, _ = make_company()
    for _index in range(3):
        _rule(company, _project(company))

    queryset = SiteAccessRuleViewSet.queryset.filter(company=company)
    #: 1 дархост барои сатрҳо + 2 барои prefetch-и m2m — `project_name` илова
    #: намекунад, зеро `select_related("project")` аллакай ҳаст.
    with django_assert_num_queries(3):
        rows = SiteAccessRuleSerializer(queryset, many=True).data
    assert len(rows) == 3
    assert all(row["project_name"] for row in rows)
