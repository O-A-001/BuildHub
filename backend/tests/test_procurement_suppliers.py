"""Phase 6.2 — таъминкунандагон: код, матритсаи гузариш, PII ва шартномаҳо.

Ҳамон қарордоди ``test_procurement_foundation``: тестҳо ROOT_URLCONF-и
ВОҚЕИРО мезананд (бе ``pytest.mark.urls``) — вайрон шудани сабти router маҳз
ҳамин ҷо сурх мешавад.
"""

from __future__ import annotations

import logging
import uuid
from datetime import date, timedelta
from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_suppliers
from apps.procurement.models_foundation import ApprovalDecision, ApprovalPolicy
from apps.procurement.models_suppliers import (
    Supplier,
    SupplierBankDetail,
    SupplierContract,
)

pytestmark = [pytest.mark.django_db]

SUPPLIERS_URL = "/api/v1/procurement/suppliers/"
CATEGORIES_URL = "/api/v1/procurement/supplier-categories/"
CONTACTS_URL = "/api/v1/procurement/supplier-contacts/"
EVALUATIONS_URL = "/api/v1/procurement/supplier-evaluations/"
CONTRACTS_URL = "/api/v1/procurement/supplier-contracts/"

FULL_ACCOUNT = "20202972000123459876"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="procurement_manager", *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _supplier(company, actor, **overrides) -> Supplier:
    data = {"legal_name": "Сомон Сохтмон ҶДММ", "tax_id": ""}
    data.update(overrides)
    return services_suppliers.create_supplier(company, actor=actor, **data)


def _set_status(supplier: Supplier, status: str) -> Supplier:
    """Ҳолатро мустақим мегузорад — барои омода кардани саҳна, на флоу."""
    supplier.status = status
    supplier.save(update_fields=["status", "updated_at"])
    return supplier


def _file(company) -> FileObject:
    return FileObject.objects.create(
        company=company,
        original_filename="doc.pdf",
        object_key=f"companies/{company.id}/supplier/{uuid.uuid4()}",
        bucket="test",
        content_type="application/pdf",
        status=FileObject.Status.READY,
    )


def _contract(company, supplier, actor, **overrides) -> SupplierContract:
    data = {
        "company": company,
        "supplier": supplier,
        "contract_number": f"CT-{uuid.uuid4().hex[:8]}",
        "start_date": date(2026, 1, 1),
        "status": SupplierContract.Status.ACTIVE,
        "created_by": actor,
        "updated_by": actor,
    }
    data.update(overrides)
    return SupplierContract.objects.create(**data)


# =============================================================================
# create_supplier: коди autogen ва дубликати РМА
# =============================================================================
def test_create_supplier_autogenerates_sequential_codes(make_company, make_user):
    company, owner, _ = make_company()
    first = _supplier(company, owner)
    second = _supplier(company, owner, legal_name="Барқи Тоҷик ҶСК")
    assert first.supplier_code == "SUP-000001"
    assert second.supplier_code == "SUP-000002"
    assert first.status == Supplier.Status.DRAFT


def test_supplier_code_is_tenant_isolated(make_company):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="sup-alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="sup-beta")
    _supplier(company_a, owner_a)
    b = _supplier(company_b, owner_b)
    # Ширкати дигар ҳисобкунаки ҶУДО дорад — аз 1 сар мекунад.
    assert b.supplier_code == "SUP-000001"


def test_create_supplier_duplicate_tax_id_conflict(make_company):
    company, owner, _ = make_company()
    existing = _supplier(company, owner, tax_id="0102030405")
    with pytest.raises(err.SupplierDuplicate) as excinfo:
        _supplier(company, owner, legal_name="Дубликат", tax_id="0102030405")
    assert excinfo.value.details["supplier_id"] == str(existing.pk)
    assert Supplier.objects.count() == 1


def test_create_supplier_blank_tax_id_never_duplicate(make_company):
    company, owner, _ = make_company()
    _supplier(company, owner, tax_id="")
    _supplier(company, owner, legal_name="Дигар", tax_id="")
    assert Supplier.objects.count() == 2


def test_create_supplier_api_duplicate_tax_id_409(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)

    first = client.post(SUPPLIERS_URL, {"legal_name": "Аввалин", "tax_id": "555001"}, format="json")
    assert first.status_code == 201
    assert first.data["supplier_code"] == "SUP-000001"

    duplicate = client.post(
        SUPPLIERS_URL, {"legal_name": "Такрорӣ", "tax_id": "555001"}, format="json"
    )
    assert duplicate.status_code == 409
    assert duplicate.data["error"]["code"] == "supplier_duplicate"


def test_create_supplier_forbidden_without_manage(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # procurement.view танҳо
    client = auth_client(viewer, company)
    response = client.post(SUPPLIERS_URL, {"legal_name": "Мамнӯъ"}, format="json")
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


# =============================================================================
# Матритсаи гузариш
# =============================================================================
def test_full_happy_path_draft_to_approved_to_suspended_and_back(
    make_company, make_user, auth_client
):
    company, _, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager, role="procurement_manager")
    _member(company, director, role="director")
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)

    created = manager_client.post(SUPPLIERS_URL, {"legal_name": "Роҳи Абрешим"}, format="json").data

    url = f"{SUPPLIERS_URL}{created['id']}/"
    submitted = manager_client.post(
        f"{url}submit-for-review/", {"expected_version": created["row_version"]}, format="json"
    )
    assert submitted.status_code == 200
    assert submitted.data["status"] == "pending_review"

    approved = director_client.post(
        f"{url}approve/", {"expected_version": submitted.data["row_version"]}, format="json"
    )
    assert approved.status_code == 200
    assert approved.data["status"] == "approved"

    suspended = director_client.post(
        f"{url}suspend/",
        {"expected_version": approved.data["row_version"], "reason": "Таъхири интиқол"},
        format="json",
    )
    assert suspended.status_code == 200
    assert suspended.data["status"] == "suspended"

    # suspended -> approved реактиватсия аст ва аз занҷири тасдиқ намегузарад.
    reactivated = director_client.post(
        f"{url}approve/",
        {"expected_version": suspended.data["row_version"]},
        format="json",
    )
    assert reactivated.status_code == 200
    assert reactivated.data["status"] == "approved"


def test_invalid_transitions_rejected(make_company, make_user):
    company, owner, membership = make_company()
    supplier = _supplier(company, owner)

    # draft -> approved: бе баррасӣ тасдиқ нест.
    with pytest.raises(err.InvalidStatusTransition):
        services_suppliers.transition(supplier, Supplier.Status.APPROVED, membership=membership)
    # draft -> suspended: боздошт танҳо барои approved.
    with pytest.raises(err.InvalidStatusTransition):
        services_suppliers.transition(
            supplier, Supplier.Status.SUSPENDED, membership=membership, reason="х"
        )
    # archived ҳолати ниҳоист.
    _set_status(supplier, Supplier.Status.ARCHIVED)
    with pytest.raises(err.InvalidStatusTransition):
        services_suppliers.transition(
            supplier, Supplier.Status.PENDING_REVIEW, membership=membership
        )
    supplier.refresh_from_db()
    assert supplier.status == Supplier.Status.ARCHIVED


def test_suspend_and_block_require_reason(make_company, make_user):
    company, owner, membership = make_company()
    supplier = _set_status(_supplier(company, owner), Supplier.Status.APPROVED)

    with pytest.raises(err.ValidationError):
        services_suppliers.transition(
            supplier, Supplier.Status.SUSPENDED, membership=membership, reason="  "
        )
    with pytest.raises(err.ValidationError):
        services_suppliers.transition(supplier, Supplier.Status.BLOCKED, membership=membership)
    supplier.refresh_from_db()
    assert supplier.status == Supplier.Status.APPROVED


@pytest.mark.parametrize(
    "start_status",
    [
        Supplier.Status.DRAFT,
        Supplier.Status.PENDING_REVIEW,
        Supplier.Status.APPROVED,
        Supplier.Status.SUSPENDED,
    ],
)
def test_block_allowed_from_every_live_status(make_company, start_status):
    company, owner, membership = make_company()
    supplier = _set_status(_supplier(company, owner), start_status)
    services_suppliers.transition(
        supplier, Supplier.Status.BLOCKED, membership=membership, reason="Қаллобӣ"
    )
    supplier.refresh_from_db()
    assert supplier.status == Supplier.Status.BLOCKED
    assert AuditEvent.objects.filter(
        company=company, action="supplier.blocked", entity_id=str(supplier.pk)
    ).exists()


def test_approve_requires_approve_permission(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager, role="procurement_manager")  # manage ҳаст, approve нест
    client = auth_client(manager, company)
    created = client.post(SUPPLIERS_URL, {"legal_name": "Бе тасдиқ"}, format="json").data
    url = f"{SUPPLIERS_URL}{created['id']}/"
    submitted = client.post(
        f"{url}submit-for-review/", {"expected_version": created["row_version"]}, format="json"
    ).data

    response = client.post(
        f"{url}approve/", {"expected_version": submitted["row_version"]}, format="json"
    )
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


def test_transition_requires_expected_version(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    created = client.post(SUPPLIERS_URL, {"legal_name": "Бе version"}, format="json").data

    response = client.post(f"{SUPPLIERS_URL}{created['id']}/submit-for-review/", {}, format="json")
    assert response.status_code == 400


def test_transition_stale_version_conflict(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    created = client.post(SUPPLIERS_URL, {"legal_name": "Кӯҳна"}, format="json").data

    response = client.post(
        f"{SUPPLIERS_URL}{created['id']}/submit-for-review/",
        {"expected_version": created["row_version"] + 5},
        format="json",
    )
    assert response.status_code == 409
    assert response.data["error"]["code"] == "stale_version"


# =============================================================================
# Тасдиқ тавассути занҷири policy
# =============================================================================
def test_approve_with_policy_records_approval_decision(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager, role="procurement_manager")
    director_membership = _member(company, director, role="director")
    ApprovalPolicy.objects.create(
        company=company, document_type="SUPPLIER", min_amount=Decimal("0.00")
    )
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)

    created = manager_client.post(SUPPLIERS_URL, {"legal_name": "Бо занҷир"}, format="json").data
    url = f"{SUPPLIERS_URL}{created['id']}/"
    submitted = manager_client.post(
        f"{url}submit-for-review/", {"expected_version": created["row_version"]}, format="json"
    ).data

    approved = director_client.post(
        f"{url}approve/",
        {"expected_version": submitted["row_version"], "reason": "Ҳуҷҷатҳо пурраанд"},
        format="json",
    )
    assert approved.status_code == 200
    decision = ApprovalDecision.objects.get(
        company=company, document_type="SUPPLIER", document_id=created["id"]
    )
    assert decision.approver == director
    assert decision.decision == "approved"
    assert decision.approver == director_membership.user


def test_approve_with_policy_self_approval_forbidden(make_company, make_user, auth_client):
    """Муаллифи корт бо policy худашро тасдиқ карда наметавонад (422)."""
    company, _, _ = make_company()
    creator = make_user()
    _member(company, creator, role="director")  # approve дорад, вале муаллиф аст
    ApprovalPolicy.objects.create(
        company=company, document_type="SUPPLIER", min_amount=Decimal("0.00")
    )
    client = auth_client(creator, company)
    created = client.post(SUPPLIERS_URL, {"legal_name": "Худтасдиқ"}, format="json").data
    url = f"{SUPPLIERS_URL}{created['id']}/"
    submitted = client.post(
        f"{url}submit-for-review/", {"expected_version": created["row_version"]}, format="json"
    ).data

    response = client.post(
        f"{url}approve/", {"expected_version": submitted["row_version"]}, format="json"
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "business_rule_violation"
    supplier = Supplier.objects.get(pk=created["id"])
    assert supplier.status == Supplier.Status.PENDING_REVIEW


# =============================================================================
# Блок ва бойгонӣ
# =============================================================================
def test_blocked_supplier_is_unusable_for_future_documents(make_company):
    company, owner, _ = make_company()
    supplier = _set_status(_supplier(company, owner), Supplier.Status.BLOCKED)
    with pytest.raises(err.SupplierBlocked) as excinfo:
        services_suppliers.ensure_supplier_usable(supplier)
    assert excinfo.value.details["supplier_id"] == str(supplier.pk)


def test_archive_only_from_inactive_statuses(make_company):
    company, owner, membership = make_company()
    approved = _set_status(_supplier(company, owner), Supplier.Status.APPROVED)
    with pytest.raises(err.InvalidStatusTransition):
        services_suppliers.archive_supplier(approved, membership=membership)

    suspended = _set_status(
        _supplier(company, owner, legal_name="Боздошта"), Supplier.Status.SUSPENDED
    )
    services_suppliers.archive_supplier(suspended, membership=membership)
    suspended.refresh_from_db()
    assert suspended.status == Supplier.Status.ARCHIVED
    assert suspended.archived_at is not None


def test_archive_rejected_when_active_contract_exists(make_company):
    company, owner, membership = make_company()
    supplier = _set_status(_supplier(company, owner), Supplier.Status.SUSPENDED)
    contract = _contract(company, supplier, owner)

    with pytest.raises(err.Conflict) as excinfo:
        services_suppliers.archive_supplier(supplier, membership=membership)
    assert str(contract.pk) in excinfo.value.details["active_contracts"]
    supplier.refresh_from_db()
    assert supplier.status == Supplier.Status.SUSPENDED

    # Шартнома баста шуд — бойгонӣ иҷозат аст.
    contract.status = SupplierContract.Status.TERMINATED
    contract.save(update_fields=["status", "updated_at"])
    services_suppliers.archive_supplier(supplier, membership=membership)
    supplier.refresh_from_db()
    assert supplier.status == Supplier.Status.ARCHIVED


def test_destroy_forbidden_with_contract_allowed_when_empty(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)

    with_contract = _supplier(company, owner)
    _contract(company, with_contract, owner)
    response = client.delete(
        f"{SUPPLIERS_URL}{with_contract.pk}/",
        {"expected_version": with_contract.row_version},
        format="json",
    )
    assert response.status_code == 409
    assert Supplier.objects.filter(pk=with_contract.pk).exists()

    empty = _supplier(company, owner, legal_name="Холӣ")
    response = client.delete(
        f"{SUPPLIERS_URL}{empty.pk}/", {"expected_version": empty.row_version}, format="json"
    )
    assert response.status_code == 204
    assert not Supplier.objects.filter(pk=empty.pk).exists()
    assert Supplier.all_objects.filter(pk=empty.pk).exists()


# =============================================================================
# PII: реквизити бонкӣ
# =============================================================================
def test_bank_detail_masked_in_plain_supplier_detail(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # view ҳаст, manage нест
    supplier = _supplier(company, owner)
    SupplierBankDetail.objects.create(
        company=company,
        supplier=supplier,
        bank_name="Амонатбонк",
        account_number=FULL_ACCOUNT,
    )
    client = auth_client(viewer, company)

    detail = client.get(f"{SUPPLIERS_URL}{supplier.pk}/")
    assert detail.status_code == 200
    assert detail.data["bank_details"][0]["account_number"] == "****9876"
    assert FULL_ACCOUNT not in str(detail.data)

    listing = client.get(SUPPLIERS_URL)
    assert listing.status_code == 200
    assert FULL_ACCOUNT not in str(listing.data)


def test_bank_details_full_requires_manage(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    viewer, manager = make_user(), make_user()
    _member(company, viewer, role="accountant")
    _member(company, manager, role="procurement_manager")
    supplier = _supplier(company, owner)
    SupplierBankDetail.objects.create(
        company=company,
        supplier=supplier,
        bank_name="Амонатбонк",
        account_number=FULL_ACCOUNT,
    )
    url = f"{SUPPLIERS_URL}{supplier.pk}/bank-details/"

    forbidden = auth_client(viewer, company).get(url)
    assert forbidden.status_code == 403

    full = auth_client(manager, company).get(url)
    assert full.status_code == 200
    assert full.data[0]["account_number"] == FULL_ACCOUNT


def test_bank_detail_full_number_never_in_logs_or_audit(
    make_company, make_user, auth_client, caplog
):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    supplier = _supplier(company, manager)
    client = auth_client(manager, company)

    with caplog.at_level(logging.DEBUG):
        response = client.post(
            f"{SUPPLIERS_URL}{supplier.pk}/bank-details/",
            {"bank_name": "Ориёнбонк", "account_number": FULL_ACCOUNT},
            format="json",
        )
    assert response.status_code == 201
    # Ҷавоби худи action пурра аст (клиенти manage) …
    assert response.data["account_number"] == FULL_ACCOUNT
    # … вале ҳеҷ log ва ҳеҷ сабти audit рақами пурраро надорад.
    assert FULL_ACCOUNT not in caplog.text
    for event in AuditEvent.objects.filter(company=company):
        assert FULL_ACCOUNT not in str(event.new_values)
        assert FULL_ACCOUNT not in str(event.old_values)
        assert FULL_ACCOUNT not in event.entity_label
    masked_event = AuditEvent.objects.get(company=company, action="supplier.bank_detail_added")
    assert masked_event.new_values["account_number"] == "****9876"


def test_mask_account_short_values_fully_hidden():
    assert services_suppliers.mask_account("1234") == "****"
    assert services_suppliers.mask_account("") == ""
    assert services_suppliers.mask_account("123456789") == "****6789"


# =============================================================================
# Tenant isolation
# =============================================================================
def test_supplier_cross_tenant_returns_404(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="sup-alpha2")
    company_b, _, _ = make_company(name="Beta LLC", slug="sup-beta2")
    supplier_a = _supplier(company_a, owner_a)
    outsider = make_user()
    _member(company_b, outsider)
    client = auth_client(outsider, company_b)

    assert client.get(f"{SUPPLIERS_URL}{supplier_a.pk}/").status_code == 404
    listing = client.get(SUPPLIERS_URL)
    assert listing.data["count"] == 0
    blocked = client.post(
        f"{SUPPLIERS_URL}{supplier_a.pk}/block/",
        {"expected_version": 1, "reason": "кӯшиши бегона"},
        format="json",
    )
    assert blocked.status_code == 404
    supplier_a.refresh_from_db()
    assert supplier_a.status == Supplier.Status.DRAFT


def test_contact_cannot_reference_foreign_supplier(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="sup-alpha3")
    company_b, _, _ = make_company(name="Beta LLC", slug="sup-beta3")
    supplier_a = _supplier(company_a, owner_a)
    manager_b = make_user()
    _member(company_b, manager_b)
    client = auth_client(manager_b, company_b)

    response = client.post(
        CONTACTS_URL,
        {"supplier": str(supplier_a.pk), "name": "Ҷосус"},
        format="json",
    )
    assert response.status_code == 400


# =============================================================================
# Контактҳо: як асосӣ
# =============================================================================
def test_second_primary_contact_conflicts(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    first = client.post(
        CONTACTS_URL,
        {"supplier": str(supplier.pk), "name": "Аслӣ", "is_primary": True},
        format="json",
    )
    assert first.status_code == 201

    second = client.post(
        CONTACTS_URL,
        {"supplier": str(supplier.pk), "name": "Дуюм", "is_primary": True},
        format="json",
    )
    assert second.status_code == 409

    ordinary = client.post(
        CONTACTS_URL,
        {"supplier": str(supplier.pk), "name": "Одӣ", "is_primary": False},
        format="json",
    )
    assert ordinary.status_code == 201


# =============================================================================
# Арзёбӣ: 0..10
# =============================================================================
def test_evaluation_scores_validated_0_10(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    def payload(**overrides):
        base = {
            "supplier": str(supplier.pk),
            "period": "2026-Q1",
            "quality": "8.5",
            "delivery": "7.0",
            "price": "9.0",
            "communication": "6.5",
            "compliance": "10.0",
        }
        base.update(overrides)
        return base

    ok = client.post(EVALUATIONS_URL, payload(), format="json")
    assert ok.status_code == 201
    assert Decimal(ok.data["compliance"]) == Decimal("10.0")

    too_high = client.post(
        EVALUATIONS_URL, payload(period="2026-Q2", quality="10.5"), format="json"
    )
    assert too_high.status_code == 400

    negative = client.post(EVALUATIONS_URL, payload(period="2026-Q3", delivery="-1"), format="json")
    assert negative.status_code == 400


# =============================================================================
# Шартнома: рақами ягона ва expiry
# =============================================================================
def test_contract_number_unique_per_company(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    body = {
        "supplier": str(supplier.pk),
        "contract_number": "CT-2026-01",
        "start_date": "2026-01-01",
    }
    assert client.post(CONTRACTS_URL, body, format="json").status_code == 201
    duplicate = client.post(CONTRACTS_URL, body, format="json")
    assert duplicate.status_code == 409


def test_contract_end_date_before_start_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    response = client.post(
        CONTRACTS_URL,
        {
            "supplier": str(supplier.pk),
            "contract_number": "CT-BAD",
            "start_date": "2026-05-01",
            "end_date": "2026-04-01",
        },
        format="json",
    )
    assert response.status_code == 400


def test_contract_expiry_status_transitions_on_deadline(make_company):
    company, owner, _ = make_company()
    supplier = _supplier(company, owner)
    today = date(2026, 8, 5)
    expired = _contract(company, supplier, owner, end_date=today - timedelta(days=1))
    still_active = _contract(company, supplier, owner, end_date=today)
    open_ended = _contract(company, supplier, owner, end_date=None)

    services_suppliers.refresh_contract_status(expired, today=today)
    services_suppliers.refresh_contract_status(still_active, today=today)
    services_suppliers.refresh_contract_status(open_ended, today=today)

    expired.refresh_from_db()
    still_active.refresh_from_db()
    open_ended.refresh_from_db()
    assert expired.status == SupplierContract.Status.EXPIRED
    # Рӯзи охирин ҳанӯз эътибор дорад: танҳо end_date < today мегузаронад.
    assert still_active.status == SupplierContract.Status.ACTIVE
    assert open_ended.status == SupplierContract.Status.ACTIVE
    # Идемпотентӣ: даъвати такрорӣ ҳолатро дигар тағйир намедиҳад.
    version = expired.row_version
    services_suppliers.refresh_contract_status(expired, today=today)
    expired.refresh_from_db()
    assert expired.row_version == version


# =============================================================================
# Idempotency: submit-for-review
# =============================================================================
def test_submit_for_review_idempotent_replay(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    created = client.post(SUPPLIERS_URL, {"legal_name": "Такрорнопазир"}, format="json").data
    url = f"{SUPPLIERS_URL}{created['id']}/submit-for-review/"
    body = {"expected_version": created["row_version"]}
    key = "submit-review-key-1"

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert first.status_code == 200
    assert first.data["status"] == "pending_review"

    # Такрор бо ҳамон калид ва ҳамон payload: ҷавоби захирашуда бармегардад,
    # гарчанде version-и сатр аллакай пеш рафтааст — гузариши дуюм НЕСТ.
    replay = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert replay.status_code == 200
    assert replay.data == first.data
    supplier = Supplier.objects.get(pk=created["id"])
    assert supplier.status == Supplier.Status.PENDING_REVIEW
    assert supplier.row_version == first.data["row_version"]
    assert (
        AuditEvent.objects.filter(
            company=company, action="supplier.pending_review", entity_id=created["id"]
        ).count()
        == 1
    )

    # Ҳамон калид бо payload-и дигар — 409-и ошкоро.
    conflict = client.post(url, {"expected_version": 99}, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert conflict.status_code == 409
    assert conflict.data["error"]["code"] == "idempotency_key_conflict"


# =============================================================================
# Категорияҳо ва MaterialSupplier
# =============================================================================
def test_category_crud_and_supplier_filter(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)

    category = client.post(
        CATEGORIES_URL, {"name": "Масолеҳи сохтмонӣ", "code": "CONSTR"}, format="json"
    )
    assert category.status_code == 201
    duplicate = client.post(CATEGORIES_URL, {"name": "Такрор", "code": "CONSTR"}, format="json")
    assert duplicate.status_code == 409

    created = client.post(
        SUPPLIERS_URL,
        {"legal_name": "Семент ҶДММ", "categories": [category.data["id"]]},
        format="json",
    )
    assert created.status_code == 201
    assert created.data["categories"] == [category.data["id"]]

    filtered = client.get(SUPPLIERS_URL, {"categories": category.data["id"]})
    assert filtered.data["count"] == 1


def test_material_supplier_link_activated(make_company, make_user):
    """MaterialSupplier (warehouse) фаъол шуд ва ба Supplier мепайвандад."""
    from apps.warehouse.models import Material, MaterialSupplier, UnitOfMeasure

    company, owner, _ = make_company()
    unit = UnitOfMeasure.objects.create(company=company, code="kg", name="Килограмм")
    material = Material.objects.create(
        company=company, sku="CEM-001", name="Семент М400", base_unit=unit
    )
    supplier = _supplier(company, owner)
    link = MaterialSupplier.objects.create(
        company=company,
        material=material,
        supplier=supplier,
        last_price=Decimal("120.50"),
        is_preferred=True,
    )
    assert supplier.material_links.get() == link
    assert material.supplier_links.get() == link
