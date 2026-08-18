"""Phase 8.2 — касбу малака ва сертификатҳо: статуси деривативӣ, verify, PII,
талаботсанҷӣ, изолятсия.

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
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.workforce import services_qualification, services_worker
from apps.workforce.models_qualification import (
    CertificationStatus,
    CertificationType,
    Skill,
    Trade,
    WorkerCertification,
    WorkerSkill,
    WorkforceQualificationRequirement,
)
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

TRADES_URL = "/api/v1/workforce/trades/"
SKILLS_URL = "/api/v1/workforce/skills/"
WORKER_SKILLS_URL = "/api/v1/workforce/worker-skills/"
CERT_TYPES_URL = "/api/v1/workforce/certification-types/"
CERTS_URL = "/api/v1/workforce/worker-certifications/"
REQS_URL = "/api/v1/workforce/qualification-requirements/"

FULL_CERT_NUMBER = "TJ-CERT-98765432"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="hr_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _worker(company, **extra) -> WorkerProfile:
    data = {
        "first_name": extra.pop("first_name", "Фаррух"),
        "last_name": extra.pop("last_name", "Раҳимов"),
        **extra,
    }
    return services_worker.create_worker(company, actor=None, **data)


def _trade(company, code="ELEC", name="Барқчӣ") -> Trade:
    return Trade.objects.create(company=company, code=code, name=name)


def _skill(company, code="WELD", name="Кафшергарӣ", trade=None) -> Skill:
    return Skill.objects.create(company=company, code=code, name=name, trade=trade)


def _cert_type(company, code="HEIGHT", **extra) -> CertificationType:
    return CertificationType.objects.create(
        company=company, code=code, name=extra.pop("name", "Кор дар баландӣ"), **extra
    )


def _cert(
    company,
    worker,
    cert_type,
    *,
    issued=None,
    expiry=None,
    verified=True,
    revoked=False,
    number=FULL_CERT_NUMBER,
) -> WorkerCertification:
    issued = issued or (timezone.localdate() - dt.timedelta(days=365))
    return WorkerCertification.objects.create(
        company=company,
        worker=worker,
        certification_type=cert_type,
        certificate_number=number,
        issued_date=issued,
        expiry_date=expiry,
        revoked=revoked,
        revoked_reason="сабаби бекоркунӣ" if revoked else "",
        verified_at=timezone.now() if verified else None,
    )


# =============================================================================
# Статуси деривативӣ — панҷ ҳолат ва марзи 30 рӯз
# =============================================================================
def test_status_valid_with_far_or_no_expiry(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    cert_type = _cert_type(company)
    far = _cert(company, worker, cert_type, expiry=timezone.localdate() + dt.timedelta(days=60))
    endless = _cert(company, worker, cert_type, expiry=None)
    assert far.status == CertificationStatus.VALID
    assert endless.status == CertificationStatus.VALID


def test_status_expiring_soon_boundary_30_days(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    cert_type = _cert_type(company)
    today = timezone.localdate()
    at_boundary = _cert(company, worker, cert_type, expiry=today + dt.timedelta(days=30))
    past_boundary = _cert(company, worker, cert_type, expiry=today + dt.timedelta(days=31))
    # Рӯзи охирини амал ҳам expiring_soon аст, на expired.
    on_last_day = _cert(company, worker, cert_type, expiry=today)
    assert at_boundary.status == CertificationStatus.EXPIRING_SOON
    assert past_boundary.status == CertificationStatus.VALID
    assert on_last_day.status == CertificationStatus.EXPIRING_SOON


def test_status_expired(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    cert = _cert(
        company,
        worker,
        _cert_type(company),
        expiry=timezone.localdate() - dt.timedelta(days=1),
    )
    assert cert.status == CertificationStatus.EXPIRED


def test_status_revoked_wins_over_valid_expiry(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    cert = _cert(
        company,
        worker,
        _cert_type(company),
        expiry=timezone.localdate() + dt.timedelta(days=365),
        revoked=True,
    )
    # Сертификати бекоршуда ҳеҷ гоҳ valid нест.
    assert cert.status == CertificationStatus.REVOKED
    assert cert.is_active is False


def test_status_pending_verification(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    cert = _cert(
        company,
        worker,
        _cert_type(company),
        expiry=timezone.localdate() + dt.timedelta(days=365),
        verified=False,
    )
    assert cert.status == CertificationStatus.PENDING_VERIFICATION


def test_status_filter_annotate_matches_property(make_company, auth_client):
    """``?status=`` (annotate) бояд бо property якхела ҳукм кунад."""
    company, owner, _ = make_company()
    worker = _worker(company)
    cert_type = _cert_type(company)
    today = timezone.localdate()
    expected = {
        "valid": _cert(company, worker, cert_type, expiry=today + dt.timedelta(days=90)),
        "expiring_soon": _cert(company, worker, cert_type, expiry=today + dt.timedelta(days=10)),
        "expired": _cert(company, worker, cert_type, expiry=today - dt.timedelta(days=2)),
        "revoked": _cert(company, worker, cert_type, expiry=None, revoked=True),
        "pending_verification": _cert(company, worker, cert_type, expiry=None, verified=False),
    }
    client = auth_client(owner, company)
    for status_value, cert in expected.items():
        rows = client.get(f"{CERTS_URL}?status={status_value}").json()["results"]
        assert [row["id"] for row in rows] == [str(cert.id)], status_value
        assert rows[0]["status"] == status_value


def test_status_filter_unknown_value_returns_400(make_company, auth_client):
    company, owner, _ = make_company()
    client = auth_client(owner, company)
    resp = client.get(f"{CERTS_URL}?status=nonsense")
    assert resp.status_code == 400


# =============================================================================
# Маҳдудияти expiry >= issued
# =============================================================================
def test_expiry_before_issued_rejected_by_api(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert_type = _cert_type(company)
    client = auth_client(owner, company)
    resp = client.post(
        CERTS_URL,
        {
            "worker": str(worker.id),
            "certification_type": str(cert_type.id),
            "issued_date": "2026-05-01",
            "expiry_date": "2026-04-30",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert "expiry_date" in json.dumps(resp.json())


def test_expiry_before_issued_rejected_by_db_constraint(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    cert_type = _cert_type(company)
    with pytest.raises(IntegrityError), transaction.atomic():
        WorkerCertification.objects.create(
            company=company,
            worker=worker,
            certification_type=cert_type,
            issued_date=dt.date(2026, 5, 1),
            expiry_date=dt.date(2026, 4, 30),
        )


def test_requires_expiry_type_demands_expiry_date(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert_type = _cert_type(company, code="SAFE", requires_expiry=True, validity_months=12)
    client = auth_client(owner, company)
    resp = client.post(
        CERTS_URL,
        {
            "worker": str(worker.id),
            "certification_type": str(cert_type.id),
            "issued_date": "2026-01-01",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert "expiry_date" in json.dumps(resp.json())


# =============================================================================
# Verify — иҷозат, гузаришҳои мантиқӣ, stale
# =============================================================================
def test_verify_sets_verifier_and_audits_without_number(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert = _cert(company, worker, _cert_type(company), expiry=None, verified=False)
    client = auth_client(owner, company)
    resp = client.post(
        f"{CERTS_URL}{cert.id}/verify/", {"expected_version": cert.row_version}, format="json"
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["verified_at"] is not None
    assert body["verified_by"] is not None
    assert body["status"] == CertificationStatus.VALID
    assert body["row_version"] == cert.row_version + 1
    event = AuditEvent.objects.get(company=company, action="worker_certification.verified")
    blob = json.dumps([event.old_values, event.new_values, event.entity_label])
    assert FULL_CERT_NUMBER not in blob


def test_verify_requires_verify_certification_permission(make_company, make_user, auth_client):
    company, _, _ = make_company()
    worker = _worker(company)
    cert = _cert(company, worker, _cert_type(company), expiry=None, verified=False)
    operator = make_user()
    _member(company, operator, role="engineer")  # manage_skills ҳаст, verify НЕ
    resp = auth_client(operator, company).post(
        f"{CERTS_URL}{cert.id}/verify/", {"expected_version": cert.row_version}, format="json"
    )
    assert resp.status_code == 403
    assert (
        resp.json()["error"]["details"]["required_permission"] == "workforce.verify_certification"
    )


def test_verify_revoked_certification_rejected(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert = _cert(company, worker, _cert_type(company), expiry=None, verified=False, revoked=True)
    resp = auth_client(owner, company).post(
        f"{CERTS_URL}{cert.id}/verify/", {"expected_version": cert.row_version}, format="json"
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "certification_invalid"


def test_verify_expired_certification_rejected(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert = _cert(
        company,
        worker,
        _cert_type(company),
        expiry=timezone.localdate() - dt.timedelta(days=1),
        verified=False,
    )
    resp = auth_client(owner, company).post(
        f"{CERTS_URL}{cert.id}/verify/", {"expected_version": cert.row_version}, format="json"
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "certification_expired"


def test_verify_twice_conflicts(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert = _cert(company, worker, _cert_type(company), expiry=None, verified=True)
    resp = auth_client(owner, company).post(
        f"{CERTS_URL}{cert.id}/verify/", {"expected_version": cert.row_version}, format="json"
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "conflict"


def test_verify_rejects_stale_version(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert = _cert(company, worker, _cert_type(company), expiry=None, verified=False)
    resp = auth_client(owner, company).post(
        f"{CERTS_URL}{cert.id}/verify/", {"expected_version": cert.row_version + 5}, format="json"
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"


# =============================================================================
# PII — маскинги рақами сертификат ва log
# =============================================================================
def test_certificate_number_masked_without_view_sensitive(make_company, make_user, auth_client):
    company, _, _ = make_company()
    worker = _worker(company)
    _cert(company, worker, _cert_type(company), expiry=None)
    operator = make_user()
    _member(company, operator, role="engineer")  # workforce.view, БЕ view_sensitive
    listed = auth_client(operator, company).get(CERTS_URL).json()["results"][0]
    assert listed["certificate_number"] == f"****{FULL_CERT_NUMBER[-4:]}"
    assert FULL_CERT_NUMBER not in json.dumps(listed)

    hr = make_user()
    _member(company, hr, role="hr_manager")  # view_sensitive дорад
    detail = auth_client(hr, company).get(CERTS_URL).json()["results"][0]
    assert detail["certificate_number"] == FULL_CERT_NUMBER


def test_certificate_number_never_reaches_logs_or_audit(make_company, auth_client, caplog):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert_type = _cert_type(company)
    client = auth_client(owner, company)
    with caplog.at_level(logging.DEBUG):
        created = client.post(
            CERTS_URL,
            {
                "worker": str(worker.id),
                "certification_type": str(cert_type.id),
                "certificate_number": FULL_CERT_NUMBER,
                "issued_date": "2026-01-01",
            },
            format="json",
        )
        assert created.status_code == 201, created.json()
        client.patch(
            f"{CERTS_URL}{created.json()['id']}/",
            {"issued_by": "Идораи меҳнат", "expected_version": created.json()["row_version"]},
            format="json",
        )
        client.post(
            f"{CERTS_URL}{created.json()['id']}/verify/",
            {"expected_version": created.json()["row_version"] + 1},
            format="json",
        )
    assert FULL_CERT_NUMBER not in caplog.text
    for event in AuditEvent.objects.filter(company=company):
        blob = json.dumps([event.old_values, event.new_values, event.entity_label])
        assert FULL_CERT_NUMBER not in blob


# =============================================================================
# WorkerSkill — ягонагӣ ва тасдиқ
# =============================================================================
def test_worker_skill_unique_per_alive_row(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    skill = _skill(company)
    client = auth_client(owner, company)
    payload = {"worker": str(worker.id), "skill": str(skill.id), "level": "advanced"}
    first = client.post(WORKER_SKILLS_URL, payload, format="json")
    assert first.status_code == 201, first.json()
    duplicate = client.post(WORKER_SKILLS_URL, payload, format="json")
    assert duplicate.status_code == 409

    # Пас аз soft-delete ҳамон малака аз нав илова мешавад.
    row = WorkerSkill.objects.get(pk=first.json()["id"])
    row.soft_delete()
    again = client.post(WORKER_SKILLS_URL, payload, format="json")
    assert again.status_code == 201, again.json()


def test_worker_skill_verified_stamped_by_server(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    skill = _skill(company)
    client = auth_client(owner, company)
    created = client.post(
        WORKER_SKILLS_URL,
        {"worker": str(worker.id), "skill": str(skill.id), "level": "expert", "verified": True},
        format="json",
    )
    assert created.status_code == 201, created.json()
    assert created.json()["verified_by"] == str(owner.id)
    assert created.json()["verified_at"] is not None

    # Бекор кардани тасдиқ изи тасдиқкунандаро тоза мекунад.
    cleared = client.patch(
        f"{WORKER_SKILLS_URL}{created.json()['id']}/",
        {"verified": False, "expected_version": created.json()["row_version"]},
        format="json",
    )
    assert cleared.status_code == 200, cleared.json()
    assert cleared.json()["verified_by"] is None
    assert cleared.json()["verified_at"] is None


# =============================================================================
# evaluate_worker_qualifications
# =============================================================================
def _requirement(company, trade, **extra) -> WorkforceQualificationRequirement:
    return WorkforceQualificationRequirement.objects.create(
        company=company,
        scope=WorkforceQualificationRequirement.Scope.TRADE,
        trade=trade,
        **extra,
    )


def test_evaluate_satisfied_with_trade_cert_and_skill(make_company):
    company, _, _ = make_company()
    trade = _trade(company)
    worker = _worker(company)
    worker.primary_trade = trade
    worker.save(update_fields=["primary_trade", "updated_at"])
    cert_type = _cert_type(company)
    _cert(company, worker, cert_type, expiry=timezone.localdate() + dt.timedelta(days=90))
    skill = _skill(company)
    WorkerSkill.objects.create(company=company, worker=worker, skill=skill, level="advanced")
    requirement = _requirement(
        company,
        trade,
        required_trade=trade,
        required_certification_type=cert_type,
        required_skill=skill,
        min_level="intermediate",
    )
    result = services_qualification.evaluate_worker_qualifications(worker, requirement)
    assert result == {"satisfied": True, "missing": []}


def test_evaluate_missing_certification(make_company):
    company, _, _ = make_company()
    trade = _trade(company)
    worker = _worker(company)
    requirement = _requirement(company, trade, required_certification_type=_cert_type(company))
    result = services_qualification.evaluate_worker_qualifications(worker, requirement)
    assert result["satisfied"] is False
    assert [row["kind"] for row in result["missing"]] == ["certification"]


def test_evaluate_expired_or_revoked_cert_does_not_satisfy(make_company):
    company, _, _ = make_company()
    trade = _trade(company)
    worker = _worker(company)
    cert_type = _cert_type(company)
    _cert(company, worker, cert_type, expiry=timezone.localdate() - dt.timedelta(days=1))
    _cert(company, worker, cert_type, expiry=None, revoked=True)
    requirement = _requirement(company, trade, required_certification_type=cert_type)
    result = services_qualification.evaluate_worker_qualifications(worker, requirement)
    assert result["satisfied"] is False
    assert result["missing"][0]["reason"] == "certification_missing_or_inactive"


def test_evaluate_skill_level_too_low(make_company):
    company, _, _ = make_company()
    trade = _trade(company)
    worker = _worker(company)
    skill = _skill(company)
    WorkerSkill.objects.create(company=company, worker=worker, skill=skill, level="beginner")
    requirement = _requirement(company, trade, required_skill=skill, min_level="advanced")
    result = services_qualification.evaluate_worker_qualifications(worker, requirement)
    assert result["satisfied"] is False
    missing = result["missing"][0]
    assert missing["reason"] == "skill_level_too_low"
    assert missing["current_level"] == "beginner"
    assert missing["min_level"] == "advanced"


def test_evaluate_trade_mismatch_and_multiple_requirements(make_company):
    company, _, _ = make_company()
    trade = _trade(company)
    other_trade = _trade(company, code="PLUMB", name="Сантехник")
    worker = _worker(company)
    worker.primary_trade = other_trade
    worker.save(update_fields=["primary_trade", "updated_at"])
    first = _requirement(company, trade, required_trade=trade)
    second = _requirement(company, trade, required_certification_type=_cert_type(company))
    result = services_qualification.evaluate_worker_qualifications(worker, [first, second])
    assert result["satisfied"] is False
    assert sorted(row["kind"] for row in result["missing"]) == ["certification", "trade"]


# =============================================================================
# Талаботи тахассусӣ — validation
# =============================================================================
def test_requirement_scope_anchor_and_required_fields(make_company, auth_client):
    company, owner, _ = make_company()
    trade = _trade(company)
    client = auth_client(owner, company)
    # Лангари scope нест -> 400.
    no_anchor = client.post(
        REQS_URL,
        {"scope": "trade", "required_trade": str(trade.id)},
        format="json",
    )
    assert no_anchor.status_code == 400
    # Ҳеҷ талаботе нест -> 400.
    no_required = client.post(REQS_URL, {"scope": "trade", "trade": str(trade.id)}, format="json")
    assert no_required.status_code == 400
    # min_level бе required_skill -> 400.
    dangling_level = client.post(
        REQS_URL,
        {
            "scope": "trade",
            "trade": str(trade.id),
            "required_trade": str(trade.id),
            "min_level": "expert",
        },
        format="json",
    )
    assert dangling_level.status_code == 400
    ok = client.post(
        REQS_URL,
        {"scope": "trade", "trade": str(trade.id), "required_trade": str(trade.id)},
        format="json",
    )
    assert ok.status_code == 201, ok.json()


# =============================================================================
# Луғатҳо — ягонагии код ва изолятсия
# =============================================================================
def test_trade_code_unique_per_company(make_company, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta")
    _trade(company_a)
    duplicate = auth_client(owner_a, company_a).post(
        TRADES_URL, {"code": "ELEC", "name": "Барқчӣ"}, format="json"
    )
    assert duplicate.status_code == 409
    # Ҳамон код дар ширкати дигар озод аст.
    other = auth_client(owner_b, company_b).post(
        TRADES_URL, {"code": "ELEC", "name": "Барқчӣ"}, format="json"
    )
    assert other.status_code == 201, other.json()


def test_qualification_tenant_isolation(make_company, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta")
    foreign_trade = _trade(company_a)
    foreign_cert = _cert(company_a, _worker(company_a), _cert_type(company_a), expiry=None)
    client = auth_client(owner_b, company_b)
    assert client.get(f"{TRADES_URL}{foreign_trade.id}/").status_code == 404
    assert client.get(f"{CERTS_URL}{foreign_cert.id}/").status_code == 404
    assert client.get(CERTS_URL).json()["results"] == []


def test_cross_tenant_skill_reference_rejected(make_company, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta")
    foreign_skill = _skill(company_a)
    worker_b = _worker(company_b)
    resp = auth_client(owner_b, company_b).post(
        WORKER_SKILLS_URL,
        {"worker": str(worker_b.id), "skill": str(foreign_skill.id)},
        format="json",
    )
    # FK-и бегона дар queryset-и tenant нест -> 400, на leak-и мавҷудият.
    assert resp.status_code == 400


# =============================================================================
# Иҷозатҳо
# =============================================================================
def test_list_requires_workforce_view(make_company, make_user, auth_client):
    company, _, _ = make_company()
    outsider = make_user()
    _member(company, outsider, role="employee")  # бе иҷозатҳои workforce
    resp = auth_client(outsider, company).get(TRADES_URL)
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "workforce.view"


def test_create_requires_manage_skills(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # workforce.view, БЕ manage_skills
    client = auth_client(viewer, company)
    assert client.get(TRADES_URL).status_code == 200
    resp = client.post(TRADES_URL, {"code": "ELEC", "name": "Барқчӣ"}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "workforce.manage_skills"


# =============================================================================
# Optimistic locking
# =============================================================================
def test_trade_patch_requires_version_and_rejects_stale(make_company, auth_client):
    company, owner, _ = make_company()
    trade = _trade(company)
    client = auth_client(owner, company)
    detail = f"{TRADES_URL}{trade.id}/"

    without_version = client.patch(detail, {"name": "Нав"}, format="json")
    assert without_version.status_code == 400
    assert without_version.json()["error"]["code"] == "expected_version_required"

    ok = client.patch(detail, {"name": "Нав", "expected_version": trade.row_version}, format="json")
    assert ok.status_code == 200, ok.json()

    stale = client.patch(
        detail, {"name": "Кӯҳна", "expected_version": trade.row_version}, format="json"
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


def test_certification_destroy_soft_deletes_with_version(make_company, auth_client):
    company, owner, _ = make_company()
    cert = _cert(company, _worker(company), _cert_type(company), expiry=None)
    client = auth_client(owner, company)
    resp = client.delete(
        f"{CERTS_URL}{cert.id}/", {"expected_version": cert.row_version}, format="json"
    )
    assert resp.status_code == 204
    assert WorkerCertification.objects.filter(pk=cert.pk).count() == 0
    assert WorkerCertification.all_objects.filter(pk=cert.pk).count() == 1


# =============================================================================
# Филтри expiring_within
# =============================================================================
def test_expiring_within_filter(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert_type = _cert_type(company)
    today = timezone.localdate()
    soon = _cert(company, worker, cert_type, expiry=today + dt.timedelta(days=10))
    _cert(company, worker, cert_type, expiry=today + dt.timedelta(days=40))
    _cert(company, worker, cert_type, expiry=today - dt.timedelta(days=1))  # expired
    _cert(company, worker, cert_type, expiry=today + dt.timedelta(days=5), revoked=True)
    client = auth_client(owner, company)
    rows = client.get(f"{CERTS_URL}?expiring_within=30").json()["results"]
    assert [row["id"] for row in rows] == [str(soon.id)]


def test_expiring_within_rejects_non_integer(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).get(f"{CERTS_URL}?expiring_within=abc")
    assert resp.status_code == 400


# =============================================================================
# Номи корманд дар реестр (регрессия: UI порчаи UUID нишон медод)
# =============================================================================
#
# Реестри сертификатҳо сутуни «корманд» дорад, вале serializer ТАНҲО `worker`
# (UUID) медод — UI маҷбур буд `worker.slice(0, 8)` нишон диҳад. Ҳамон намунаи
# аллакай мавҷуди модул (`WorkTeamMemberSerializer.worker_display`) ин ҷо низ
# татбиқ мешавад.
def test_certification_list_returns_worker_display_name(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company, first_name="Фаррух", last_name="Раҳимов")
    _cert(company, worker, _cert_type(company), expiry=None)
    rows = auth_client(owner, company).get(CERTS_URL).json()["results"]
    assert rows[0]["worker_display"] == "Фаррух Раҳимов"
    assert rows[0]["worker_display"] == worker.display_name


def test_expiring_view_also_returns_worker_display_name(make_company, auth_client):
    """Намуди `?expiring_within=` ҳамон serializer аст — ном бояд бошад."""
    company, owner, _ = make_company()
    worker = _worker(company, first_name="Зарина", last_name="Салимова")
    _cert(
        company,
        worker,
        _cert_type(company),
        expiry=timezone.localdate() + dt.timedelta(days=10),
    )
    rows = auth_client(owner, company).get(f"{CERTS_URL}?expiring_within=30").json()["results"]
    assert [row["worker_display"] for row in rows] == ["Зарина Салимова"]


def test_certification_worker_display_has_no_n_plus_one(make_company, django_assert_num_queries):
    """Queryset-и ВОҚЕИИ viewset бо ``select_related("worker")`` аст —
    номи корманд барои ҳар сатр дархости иловагӣ намезанад."""
    from apps.workforce.serializers_qualification import WorkerCertificationSerializer
    from apps.workforce.views_qualification import WorkerCertificationViewSet

    company, _, _ = make_company()
    cert_type = _cert_type(company)
    for index in range(5):
        _cert(company, _worker(company, first_name=f"Корманд{index}"), cert_type, expiry=None)

    queryset = WorkerCertificationViewSet.queryset.filter(company=company)
    with django_assert_num_queries(1):
        rows = WorkerCertificationSerializer(queryset, many=True).data
        assert len({row["worker_display"] for row in rows}) == 5


# =============================================================================
# Номи малака дар ҷадвали малакаҳо (регрессия: UI UUID-и ХОМ чоп мекард)
# =============================================================================
def test_worker_skill_list_returns_skill_name(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    skill = _skill(company, name="Кафшергарӣ")
    WorkerSkill.objects.create(company=company, worker=worker, skill=skill)
    rows = auth_client(owner, company).get(WORKER_SKILLS_URL).json()["results"]
    assert rows[0]["skill_name"] == "Кафшергарӣ"


def test_worker_skill_name_has_no_n_plus_one(make_company, django_assert_num_queries):
    """Queryset-и ВОҚЕИИ viewset аллакай ``select_related("skill")`` дорад."""
    from apps.workforce.serializers_qualification import WorkerSkillSerializer
    from apps.workforce.views_qualification import WorkerSkillViewSet

    company, _, _ = make_company()
    worker = _worker(company)
    for index in range(5):
        skill = _skill(company, code=f"SK{index}", name=f"Малакаи {index}")
        WorkerSkill.objects.create(company=company, worker=worker, skill=skill)

    queryset = WorkerSkillViewSet.queryset.filter(company=company)
    with django_assert_num_queries(1):
        rows = WorkerSkillSerializer(queryset, many=True).data
        assert len({row["skill_name"] for row in rows}) == 5
