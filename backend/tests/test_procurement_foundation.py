"""Phase 6.1 — пойдевори таъминот: рақамгузорӣ, тасдиқ, танзимот ва API.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и воқеиро мезананд: router-ҳо дар
``apps/procurement/urls.py`` сабт шудаанд ва агар касе сабтро вайрон кунад,
ҳамин тестҳо сурх мешаванд — на танҳо гейти routing. URLconf-и «шахсӣ»
хатои wiring-ро пинҳон мекард.
"""

from __future__ import annotations

import threading
from decimal import Decimal

import pytest
from django.db import connection, connections

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_approvals, services_sequences
from apps.procurement.models_foundation import (
    ApprovalDecision,
    ApprovalDocumentType,
    ApprovalPolicy,
    ApprovalStep,
    DocumentType,
    NumberSequence,
    ProcurementSettings,
)

pytestmark = [pytest.mark.django_db]

SETTINGS_URL = "/api/v1/procurement/settings/"
POLICIES_URL = "/api/v1/procurement/approval-policies/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="employee", *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _document(company, created_by):
    """Ҳуҷҷати санҷишӣ барои ``decide`` — ҳар меросбари InventoryModel кофист."""
    return ApprovalPolicy.objects.create(
        company=company,
        document_type=ApprovalDocumentType.SUPPLIER,
        is_active=False,
        created_by=created_by,
        updated_by=created_by,
    )


# =============================================================================
# allocate_number
# =============================================================================
def test_allocate_number_format(make_company):
    company, _, _ = make_company()
    number = services_sequences.allocate_number(company, DocumentType.PURCHASE_REQUEST, year=2026)
    assert number == "PR-2026-000001"


def test_allocate_number_increments(make_company):
    company, _, _ = make_company()
    first = services_sequences.allocate_number(company, DocumentType.PURCHASE_ORDER, year=2026)
    second = services_sequences.allocate_number(company, DocumentType.PURCHASE_ORDER, year=2026)
    third = services_sequences.allocate_number(company, DocumentType.PURCHASE_ORDER, year=2026)
    assert [first, second, third] == ["PO-2026-000001", "PO-2026-000002", "PO-2026-000003"]


def test_allocate_number_prefix_defaults_to_document_type(make_company):
    company, _, _ = make_company()
    assert (
        services_sequences.allocate_number(company, DocumentType.GOODS_RECEIPT, year=2026)
        == "GRN-2026-000001"
    )
    sequence = NumberSequence.objects.get(company=company, document_type="GRN", year=2026)
    assert sequence.prefix == "GRN"


def test_allocate_number_tenant_isolated(make_company):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta")
    a1 = services_sequences.allocate_number(company_a, DocumentType.PURCHASE_REQUEST, year=2026)
    a2 = services_sequences.allocate_number(company_a, DocumentType.PURCHASE_REQUEST, year=2026)
    b1 = services_sequences.allocate_number(company_b, DocumentType.PURCHASE_REQUEST, year=2026)
    assert (a1, a2) == ("PR-2026-000001", "PR-2026-000002")
    # Ширкати дигар ҳисобкунаки ҶУДО дорад — аз 1 сар мекунад.
    assert b1 == "PR-2026-000001"


def test_allocate_number_new_year_starts_fresh(make_company):
    company, _, _ = make_company()
    services_sequences.allocate_number(company, DocumentType.STOCK_TRANSFER, year=2026)
    services_sequences.allocate_number(company, DocumentType.STOCK_TRANSFER, year=2026)
    assert (
        services_sequences.allocate_number(company, DocumentType.STOCK_TRANSFER, year=2027)
        == "TRF-2027-000001"
    )
    # Ҳисобкунаки соли кӯҳна паст нашуд.
    old = NumberSequence.objects.get(company=company, document_type="TRF", year=2026)
    assert old.last_number == 2


def test_allocate_number_rejects_unknown_document_type(make_company):
    company, _, _ = make_company()
    with pytest.raises(err.ValidationError):
        services_sequences.allocate_number(company, "XXX", year=2026)


def test_allocate_number_50_sequential_no_duplicates(make_company):
    company, _, _ = make_company()
    numbers = [
        services_sequences.allocate_number(company, DocumentType.MATERIAL_ISSUE, year=2026)
        for _ in range(50)
    ]
    assert len(set(numbers)) == 50
    assert numbers[-1] == "ISS-2026-000050"


@pytest.mark.django_db(transaction=True)
def test_allocate_number_concurrent_allocations_are_unique(make_company):
    """Сохторӣ барои PostgreSQL: 5 worker × 10 рақам -> 50 рақами ягона.

    Дар SQLite ``select_for_update`` no-op ва файли база якто аст — thread-ҳо
    танҳо «database is locked» медиҳанд, на санҷиши воқеӣ. Бинобар ин worker-ҳо
    дар PostgreSQL дар thread-ҳои ҳақиқӣ мераванд, дар SQLite бошад ҳамон
    ҳаҷми кор пай дар пай иҷро мешавад — тест дар ҳарду муҳит маънидор аст
    ва ҳеҷ гоҳ skip намешавад.
    """
    company, _, _ = make_company()
    numbers: list[str] = []
    errors: list[Exception] = []
    guard = threading.Lock()

    def worker() -> None:
        try:
            for _ in range(10):
                value = services_sequences.allocate_number(
                    company, DocumentType.PURCHASE_ORDER, year=2026
                )
                with guard:
                    numbers.append(value)
        except Exception as exc:  # pragma: no cover — танҳо ҳангоми шикаст
            with guard:
                errors.append(exc)
        finally:
            connections.close_all()

    if connection.vendor == "postgresql":
        threads = [threading.Thread(target=worker) for _ in range(5)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
    else:
        for _ in range(5):
            worker()

    assert errors == []
    assert len(numbers) == 50
    assert len(set(numbers)) == 50
    sequence = NumberSequence.objects.get(company=company, document_type="PO", year=2026)
    assert sequence.last_number == 50


def test_approval_document_type_superset():
    """ApprovalDocumentType = DocumentType + SUPPLIER — такрори қасдан санҷидашуда."""
    assert set(DocumentType.values) | {"SUPPLIER"} == set(ApprovalDocumentType.values)


# =============================================================================
# resolve_policy
# =============================================================================
def test_resolve_policy_by_amount(make_company):
    company, owner, _ = make_company()
    low = ApprovalPolicy.objects.create(
        company=company,
        document_type="PR",
        min_amount=Decimal("1000.00"),
        max_amount=Decimal("5000.00"),
    )
    high = ApprovalPolicy.objects.create(
        company=company, document_type="PR", min_amount=Decimal("5000.00"), max_amount=None
    )
    resolve = services_approvals.resolve_policy
    assert resolve(company, "PR", Decimal("999.99")) is None
    assert resolve(company, "PR", Decimal("1000.00")) == low
    assert resolve(company, "PR", Decimal("4999.99")) == low
    # Сарҳади боло ним-кушода аст: маҳз 5000 аллакай ба сиёсати боло меафтад.
    assert resolve(company, "PR", Decimal("5000.00")) == high
    assert resolve(company, "PR", Decimal("1000000.00")) == high
    # Навъи дигари ҳуҷҷат сиёсати худро металабад.
    assert resolve(company, "PO", Decimal("2000.00")) is None


def test_resolve_policy_prefers_most_specific(make_company):
    company, _, _ = make_company()
    ApprovalPolicy.objects.create(
        company=company, document_type="PO", min_amount=Decimal("0.00"), max_amount=None
    )
    specific = ApprovalPolicy.objects.create(
        company=company, document_type="PO", min_amount=Decimal("100000.00"), max_amount=None
    )
    found = services_approvals.resolve_policy(company, "PO", Decimal("250000.00"))
    assert found == specific


def test_resolve_policy_ignores_inactive_and_foreign_tenant(make_company):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha2")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta2")
    ApprovalPolicy.objects.create(
        company=company_a, document_type="PR", min_amount=Decimal("0.00"), is_active=False
    )
    ApprovalPolicy.objects.create(company=company_b, document_type="PR", min_amount=Decimal("0.00"))
    assert services_approvals.resolve_policy(company_a, "PR", Decimal("100.00")) is None


# =============================================================================
# decide
# =============================================================================
def test_decide_creates_decision_with_snapshot_and_audit(make_company, make_user):
    company, owner, _ = make_company()
    creator = make_user()
    approver = make_user()
    approver_membership = _member(company, approver, role="director")
    document = _document(company, creator)

    row = services_approvals.decide(
        document,
        document_type="SUPPLIER",
        approver_membership=approver_membership,
        decision=ApprovalDecision.Decision.APPROVED,
        reason="Ҳама шартҳо иҷро шуданд",
    )

    assert row.document_id == document.pk
    assert row.approver == approver
    assert row.decision == "approved"
    assert row.snapshot["id"] == str(document.pk)
    assert row.snapshot["entity"] == "procurement.approvalpolicy"
    assert "row_version" in row.snapshot
    assert AuditEvent.objects.filter(
        company=company, action="procurement.approval.decided", entity_id=str(row.pk)
    ).exists()


def test_decide_duplicate_is_idempotent(make_company, make_user):
    company, _, _ = make_company()
    creator, approver = make_user(), make_user()
    approver_membership = _member(company, approver, role="director")
    document = _document(company, creator)

    first = services_approvals.decide(
        document,
        document_type="SUPPLIER",
        approver_membership=approver_membership,
        decision="approved",
    )
    # Такрори ҲАМОН қарор — idempotent: ҳамон сатри аввал бармегардад.
    second = services_approvals.decide(
        document,
        document_type="SUPPLIER",
        approver_membership=approver_membership,
        decision="approved",
    )
    assert second.pk == first.pk
    assert second.decision == "approved"
    assert ApprovalDecision.objects.count() == 1

    # Қарори ДИГАР дубораистифода намешавад: сатри мавҷуда «имзои» қарори
    # муқобил ҳисоб намешавад — 409, на пинҳонкунӣ (аудити мухолифатӣ, HIGH).
    with pytest.raises(err.Conflict) as excinfo:
        services_approvals.decide(
            document,
            document_type="SUPPLIER",
            approver_membership=approver_membership,
            decision="rejected",
        )
    assert excinfo.value.details["existing_decision"] == "approved"
    assert ApprovalDecision.objects.count() == 1


def test_decide_self_approval_rejected_by_default(make_company, make_user):
    company, _, _ = make_company()
    creator = make_user()
    membership = _member(company, creator, role="director")
    document = _document(company, creator)

    with pytest.raises(err.BusinessRuleViolation) as excinfo:
        services_approvals.decide(
            document,
            document_type="SUPPLIER",
            approver_membership=membership,
            decision="approved",
        )
    assert excinfo.value.details["reason"] == "self_approval_forbidden"
    assert ApprovalDecision.objects.count() == 0


def test_decide_self_approval_allowed_when_settings_permit(make_company, make_user):
    company, _, _ = make_company()
    ProcurementSettings.objects.create(company=company, self_approval_allowed=True)
    creator = make_user()
    membership = _member(company, creator, role="director")
    document = _document(company, creator)

    row = services_approvals.decide(
        document,
        document_type="SUPPLIER",
        approver_membership=membership,
        decision="approved",
    )
    assert row.approver == creator


def test_decide_cross_tenant_approver_rejected(make_company, make_user):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha3")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta3")
    creator, outsider = make_user(), make_user()
    outsider_membership = _member(company_b, outsider, role="director")
    document = _document(company_a, creator)

    with pytest.raises(err.TenantMismatch):
        services_approvals.decide(
            document,
            document_type="SUPPLIER",
            approver_membership=outsider_membership,
            decision="approved",
        )
    assert ApprovalDecision.objects.count() == 0


def test_decide_inactive_membership_rejected(make_company, make_user):
    company, _, _ = make_company()
    creator, approver = make_user(), make_user()
    membership = _member(company, approver, role="director", status=Membership.Status.SUSPENDED)
    document = _document(company, creator)

    with pytest.raises(err.MembershipInactive):
        services_approvals.decide(
            document,
            document_type="SUPPLIER",
            approver_membership=membership,
            decision="approved",
        )


def test_decide_rejects_unknown_decision(make_company, make_user):
    company, _, _ = make_company()
    creator, approver = make_user(), make_user()
    membership = _member(company, approver, role="director")
    document = _document(company, creator)

    with pytest.raises(err.ValidationError):
        services_approvals.decide(
            document,
            document_type="SUPPLIER",
            approver_membership=membership,
            decision="maybe",
        )


# =============================================================================
# API: танзимот (singleton)
# =============================================================================
def test_settings_get_creates_singleton_with_defaults(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # procurement.view дорад
    client = auth_client(viewer, company)

    response = client.get(SETTINGS_URL)
    assert response.status_code == 200
    body = response.data
    assert body["default_currency"] == "TJS"
    assert body["allow_negative_stock"] is False
    assert body["self_approval_allowed"] is False
    assert Decimal(body["over_receipt_tolerance_percent"]) == Decimal("0.00")
    assert ProcurementSettings.objects.filter(company=company).count() == 1
    # Хониши такрорӣ сатри дуюм намесозад.
    client.get(SETTINGS_URL)
    assert ProcurementSettings.objects.filter(company=company).count() == 1


def test_settings_patch_with_version_and_permission(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager, role="procurement_manager")
    client = auth_client(manager, company)

    current = client.get(SETTINGS_URL).data
    response = client.patch(
        f"{SETTINGS_URL}{current['id']}/",
        {
            "expected_version": current["row_version"],
            "default_currency": "USD",
            "over_receipt_tolerance_percent": "5.00",
            "self_approval_allowed": True,
        },
        format="json",
    )
    assert response.status_code == 200
    assert response.data["default_currency"] == "USD"
    assert Decimal(response.data["over_receipt_tolerance_percent"]) == Decimal("5.00")
    assert response.data["self_approval_allowed"] is True
    assert response.data["row_version"] == current["row_version"] + 1


def test_settings_patch_requires_expected_version(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager, role="procurement_manager")
    client = auth_client(manager, company)
    current = client.get(SETTINGS_URL).data

    response = client.patch(
        f"{SETTINGS_URL}{current['id']}/", {"default_currency": "USD"}, format="json"
    )
    assert response.status_code == 400
    assert response.data["error"]["code"] == "expected_version_required"


def test_settings_patch_stale_version_conflict(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager, role="procurement_manager")
    client = auth_client(manager, company)
    current = client.get(SETTINGS_URL).data

    response = client.patch(
        f"{SETTINGS_URL}{current['id']}/",
        {"expected_version": current["row_version"] + 7, "default_currency": "USD"},
        format="json",
    )
    assert response.status_code == 409
    assert response.data["error"]["code"] == "stale_version"


def test_settings_update_forbidden_without_manage(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # view ҳаст, manage нест
    client = auth_client(viewer, company)
    current = client.get(SETTINGS_URL).data

    response = client.patch(
        f"{SETTINGS_URL}{current['id']}/",
        {"expected_version": current["row_version"], "default_currency": "USD"},
        format="json",
    )
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


def test_settings_cross_tenant_returns_404(make_company, make_user, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha4")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta4")
    settings_a = ProcurementSettings.objects.create(company=company_a)
    outsider = make_user()
    _member(company_b, outsider, role="procurement_manager")
    client = auth_client(outsider, company_b)

    assert client.get(f"{SETTINGS_URL}{settings_a.id}/").status_code == 404
    response = client.patch(
        f"{SETTINGS_URL}{settings_a.id}/",
        {"expected_version": 1, "default_currency": "USD"},
        format="json",
    )
    assert response.status_code == 404
    settings_a.refresh_from_db()
    assert settings_a.default_currency == "TJS"


# =============================================================================
# API: сиёсатҳои тасдиқ
# =============================================================================
def test_policy_create_with_steps_and_list(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager, role="procurement_manager")
    client = auth_client(manager, company)

    response = client.post(
        POLICIES_URL,
        {
            "document_type": "PR",
            "min_amount": "1000.00",
            "max_amount": "50000.00",
            "steps": [
                {"sequence": 1, "approver_role": "director"},
                {"sequence": 2, "approver_user": str(manager.id), "is_parallel": True},
            ],
        },
        format="json",
    )
    assert response.status_code == 201
    assert len(response.data["steps"]) == 2
    assert response.data["row_version"] == 1

    listed = client.get(POLICIES_URL)
    assert listed.status_code == 200
    assert listed.data["count"] == 1
    assert listed.data["results"][0]["document_type"] == "PR"


def test_policy_update_replaces_steps(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager, role="procurement_manager")
    client = auth_client(manager, company)
    created = client.post(
        POLICIES_URL,
        {
            "document_type": "PO",
            "min_amount": "0.00",
            "steps": [
                {"sequence": 1, "approver_role": "director"},
                {"sequence": 2, "approver_role": "owner"},
            ],
        },
        format="json",
    ).data

    response = client.patch(
        f"{POLICIES_URL}{created['id']}/",
        {
            "expected_version": created["row_version"],
            "steps": [{"sequence": 1, "approver_role": "branch_manager"}],
        },
        format="json",
    )
    assert response.status_code == 200
    assert [step["approver_role"] for step in response.data["steps"]] == ["branch_manager"]
    # Қадамҳои кӯҳна soft-delete шуданд, на нест — таърих зинда аст.
    assert ApprovalStep.objects.filter(policy_id=created["id"]).count() == 1
    assert ApprovalStep.all_objects.filter(policy_id=created["id"]).count() == 3


def test_policy_validation_rejects_bad_range_and_foreign_approver(
    make_company, make_user, auth_client
):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha5")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta5")
    manager = make_user()
    outsider = make_user()
    _member(company_a, manager, role="procurement_manager")
    _member(company_b, outsider, role="employee")
    client = auth_client(manager, company_a)

    bad_range = client.post(
        POLICIES_URL,
        {"document_type": "PR", "min_amount": "100.00", "max_amount": "100.00"},
        format="json",
    )
    assert bad_range.status_code == 400

    foreign_approver = client.post(
        POLICIES_URL,
        {
            "document_type": "PR",
            "min_amount": "0.00",
            "steps": [{"sequence": 1, "approver_user": str(outsider.id)}],
        },
        format="json",
    )
    assert foreign_approver.status_code == 400
    assert ApprovalPolicy.objects.count() == 0


def test_policy_create_forbidden_without_manage(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")
    client = auth_client(viewer, company)

    response = client.post(
        POLICIES_URL, {"document_type": "PR", "min_amount": "0.00"}, format="json"
    )
    assert response.status_code == 403


def test_policy_destroy_requires_version_and_soft_deletes(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager, role="procurement_manager")
    client = auth_client(manager, company)
    created = client.post(
        POLICIES_URL,
        {
            "document_type": "GRN",
            "min_amount": "0.00",
            "steps": [{"sequence": 1, "approver_role": "director"}],
        },
        format="json",
    ).data

    missing_version = client.delete(f"{POLICIES_URL}{created['id']}/")
    assert missing_version.status_code == 400
    assert missing_version.data["error"]["code"] == "expected_version_required"

    response = client.delete(
        f"{POLICIES_URL}{created['id']}/",
        {"expected_version": created["row_version"]},
        format="json",
    )
    assert response.status_code == 204
    assert ApprovalPolicy.objects.count() == 0
    assert ApprovalPolicy.all_objects.count() == 1
    assert ApprovalStep.objects.count() == 0


def test_policy_cross_tenant_returns_404(make_company, make_user, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha6")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta6")
    policy = ApprovalPolicy.objects.create(
        company=company_a, document_type="PR", min_amount=Decimal("0.00")
    )
    outsider = make_user()
    _member(company_b, outsider, role="procurement_manager")
    client = auth_client(outsider, company_b)

    assert client.get(f"{POLICIES_URL}{policy.id}/").status_code == 404
    response = client.patch(
        f"{POLICIES_URL}{policy.id}/",
        {"expected_version": 1, "is_active": False},
        format="json",
    )
    assert response.status_code == 404
