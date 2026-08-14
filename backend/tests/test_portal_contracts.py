"""Phase 9.3 — шартномаи муштарӣ ва ҳуҷҷатҳои ӯ.

Диққати ин файл (§98):

1. **Шартномаи ``draft`` барои муштарӣ 404 медиҳад**, на 403 ва на сатри холӣ.
2. **Ҳуҷҷати ``internal`` ба муштарӣ намерасад** ва URL-и имзошуда танҳо пас
   аз санҷиши эгадорӣ дода мешавад.
3. **Шартномаи имзошуда таҳрир намешавад** — танҳо версияи нав бо сабаби
   ҲАТМӢ.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.crm.models import CRMContact
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.portal import services_contract, services_customer, services_property
from apps.portal.models_contract import (
    ContractApprovalDecision,
    CustomerContract,
    CustomerContractStatus,
    CustomerContractType,
    CustomerContractVersion,
    CustomerDocumentType,
    DocumentVisibility,
)
from apps.procurement.models_foundation import ProcurementSettings
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

pytestmark = [pytest.mark.django_db, pytest.mark.security]

CUSTOMERS_URL = "/api/v1/customers/"
STAFF_CONTRACTS = "/api/v1/customers/contracts/"
STAFF_DOCUMENTS = "/api/v1/customers/documents/"
PORTAL_ACTIVATE = "/api/v1/portal/auth/activate/"
PORTAL_CONTRACTS = "/api/v1/portal/contracts/"
PORTAL_DOCUMENTS = "/api/v1/portal/documents/"
PASSWORD = "Str0ng-Passw0rd!"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _staff(company, user, role="director"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _unit(company, *, number="12"):
    project = Project.objects.create(company=company, name="Лоиҳа", code=f"P{number}")
    building = Building.objects.create(
        company=company, project=project, name="Бинои A", code=f"B{number}", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=3, label="3")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=number,
        status=Unit.Status.BOOKED,
        rooms=2,
        floor_number=3,
        total_area=Decimal("64.50"),
        living_area=Decimal("40.00"),
        currency="TJS",
        base_price=Decimal("500000.00"),
        final_price=Decimal("500000.00"),
        current_price=Decimal("500000.00"),
    )


def _customer(company, actor, *, email, phone, name="Муштарӣ"):
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name=name,
        email=email,
        primary_phone=phone,
    )
    return services_customer.create_customer(company=company, contact=contact, actor=actor)


def _activate(api, company, customer, actor):
    _invitation, raw = services_customer.invite_customer(customer=customer, actor=actor)
    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 200, resp.content
    customer.refresh_from_db()
    return customer


def _portal_client(company, customer):
    from rest_framework.test import APIClient

    from apps.authentication import services as auth_services

    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(customer.user, company=company)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return client


def _link(company, customer, unit, actor):
    return services_property.link_property(
        company=company, customer=customer, unit=unit, actor=actor
    )


def _file(company, *, name="act.pdf"):
    return FileObject.objects.create(
        company=company,
        category="customer_document",
        original_filename=name,
        object_key=f"companies/{company.id}/customer_document/{uuid.uuid4()}",
        bucket="buildhub",
        content_type="application/pdf",
        size=2048,
        status=FileObject.Status.READY,
    )


def _contract(company, customer, link, actor, **extra):
    return services_contract.create_contract(
        company=company,
        customer=customer,
        property=link,
        contract_value=extra.pop("contract_value", Decimal("500000.00")),
        actor=actor,
        **extra,
    )


def _document(company, customer, actor, *, visibility, contract=None):
    return services_contract.attach_document(
        company=company,
        customer=customer,
        file=_file(company),
        title="Санади имзошуда",
        document_type=CustomerDocumentType.CONTRACT,
        visibility=visibility,
        contract=contract,
        actor=actor,
    )


def _publish(contract, actor, *, attach_document_for_signing=False):
    """Шартномаро то ``sent_to_customer`` мебарад (ва то ``signed`` бо файл)."""
    contract = services_contract.transition_contract(
        contract=contract,
        to_status=CustomerContractStatus.PREPARED,
        expected_version=contract.row_version,
        actor=actor,
    )
    contract = services_contract.transition_contract(
        contract=contract,
        to_status=CustomerContractStatus.SENT_TO_CUSTOMER,
        expected_version=contract.row_version,
        actor=actor,
    )
    if not attach_document_for_signing:
        return contract
    contract = services_contract.transition_contract(
        contract=contract,
        to_status=CustomerContractStatus.AWAITING_SIGNATURE,
        expected_version=contract.row_version,
        actor=actor,
    )
    _document(
        contract.company,
        contract.customer,
        actor,
        visibility=DocumentVisibility.CUSTOMER_VISIBLE,
        contract=contract,
    )
    return services_contract.transition_contract(
        contract=contract,
        to_status=CustomerContractStatus.SIGNED,
        expected_version=contract.row_version,
        actor=actor,
    )


# =============================================================================
# 1. Сохтан ва инвариантҳо
# =============================================================================
def test_contract_number_is_allocated_and_property_must_match_customer(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    bob = _customer(company, owner, email="b@example.com", phone="992446006162")
    link_a = _link(company, alice, _unit(company, number="10"), owner)
    link_b = _link(company, bob, _unit(company, number="20"), owner)

    contract = _contract(company, alice, link_a, owner)
    assert contract.contract_number.startswith("CSC-")
    assert contract.status == CustomerContractStatus.DRAFT
    assert contract.version == 1
    # Харидори асосӣ ХУДКОР тарафи шартнома мешавад.
    assert contract.parties.count() == 1

    # Объекти муштарии ДИГАР ба шартномаи ин муштарӣ баста намешавад.
    with pytest.raises(err.ValidationError):
        _contract(company, alice, link_b, owner)


def test_cross_tenant_property_is_rejected(make_company):
    first, owner_a, _ = make_company("Acme", slug="acme")
    second, owner_b, _ = make_company("Beta", slug="beta")
    alice = _customer(first, owner_a, email="a@example.com", phone="992446006161")
    foreign_customer = _customer(second, owner_b, email="c@example.com", phone="992446006163")
    foreign_link = _link(second, foreign_customer, _unit(second, number="30"), owner_b)

    with pytest.raises(err.CustomerWrongTenant):
        _contract(first, alice, foreign_link, owner_a)


# =============================================================================
# 2. Матритсаи гузариш ва далели имзо
# =============================================================================
def test_transition_matrix_rejects_jumps_and_requires_reason(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)

    # draft -> signed ҷаҳиш иҷозат НЕСТ.
    with pytest.raises(err.Conflict):
        services_contract.transition_contract(
            contract=contract,
            to_status=CustomerContractStatus.SIGNED,
            expected_version=contract.row_version,
            actor=owner,
        )

    # ``cancelled`` БЕ сабаб рад мешавад.
    with pytest.raises(err.ValidationError):
        services_contract.transition_contract(
            contract=contract,
            to_status=CustomerContractStatus.CANCELLED,
            expected_version=contract.row_version,
            actor=owner,
        )

    # ``superseded`` танҳо аз версиягузорӣ меояд.
    with pytest.raises(err.Conflict):
        services_contract.transition_contract(
            contract=contract,
            to_status=CustomerContractStatus.SUPERSEDED,
            expected_version=contract.row_version,
            actor=owner,
        )


def test_signing_requires_an_uploaded_document(make_company):
    """E-signature НЕСТ — ``signed`` бе санади боркардашуда маъно надорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)
    contract = _publish(contract, owner)
    contract = services_contract.transition_contract(
        contract=contract,
        to_status=CustomerContractStatus.AWAITING_SIGNATURE,
        expected_version=contract.row_version,
        actor=owner,
    )
    with pytest.raises(err.ValidationError):
        services_contract.transition_contract(
            contract=contract,
            to_status=CustomerContractStatus.SIGNED,
            expected_version=contract.row_version,
            actor=owner,
        )

    _document(
        company, alice, owner, visibility=DocumentVisibility.CUSTOMER_VISIBLE, contract=contract
    )
    signed = services_contract.transition_contract(
        contract=contract,
        to_status=CustomerContractStatus.SIGNED,
        expected_version=contract.row_version,
        actor=owner,
    )
    assert signed.status == CustomerContractStatus.SIGNED
    assert signed.signed_date is not None


# =============================================================================
# 3. Версиягузорӣ (таҳрири хомӯшона МАНЪ)
# =============================================================================
def test_signed_contract_is_not_editable_and_needs_a_new_version(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)
    contract = _publish(contract, owner, attach_document_for_signing=True)

    with pytest.raises(err.CustomerPlanNotEditable) as exc:
        services_contract.ensure_contract_editable(contract)
    assert exc.value.details["reason"] == "contract_requires_new_version"

    # Версия БЕ сабаб рад мешавад.
    with pytest.raises(err.ValidationError):
        services_contract.create_version(
            contract=contract, reason="  ", expected_version=contract.row_version, actor=owner
        )

    fresh = services_contract.create_version(
        contract=contract,
        reason="нархи ниҳоӣ бо тахфиф ислоҳ шуд",
        changes={"contract_value": Decimal("480000.00")},
        expected_version=contract.row_version,
        actor=owner,
    )
    contract.refresh_from_db()
    assert contract.status == CustomerContractStatus.SUPERSEDED
    assert fresh.version == 2
    assert fresh.supersedes_id == contract.pk
    assert fresh.status == CustomerContractStatus.DRAFT
    assert fresh.contract_value == Decimal("480000.00")
    assert fresh.contract_number != contract.contract_number

    version_row = CustomerContractVersion.objects.for_company(company).get(contract=contract)
    assert version_row.sequence == 1
    assert version_row.applied is True
    assert version_row.snapshot["before"]["contract_value"] == "500000.00"
    assert version_row.snapshot["after"]["contract_value"] == "480000.00"


def test_version_rejects_unknown_fields(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)
    with pytest.raises(err.ValidationError):
        services_contract.create_version(
            contract=contract,
            reason="кӯшиши иваз кардани рақам",
            changes={"contract_number": "CSC-2026-999999"},
            expected_version=contract.row_version,
            actor=owner,
        )


# =============================================================================
# 4. Сарҳади муштарӣ (§98, бандҳои 1–2)
# =============================================================================
def test_draft_contract_is_invisible_to_the_customer(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    draft = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)

    client = _portal_client(company, alice)
    assert client.get(PORTAL_CONTRACTS).json()["results"] == []
    # 404, НА 403: мавҷудияти сатр тасдиқ намешавад.
    assert client.get(f"{PORTAL_CONTRACTS}{draft.id}/").status_code == 404

    published = _publish(draft, owner)
    listing = client.get(PORTAL_CONTRACTS).json()["results"]
    assert [row["id"] for row in listing] == [str(published.id)]
    assert client.get(f"{PORTAL_CONTRACTS}{published.id}/").status_code == 200


def test_customer_cannot_read_a_contract_of_another_customer(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    bob = _customer(company, owner, email="b@example.com", phone="992446006162")
    bob_contract = _publish(
        _contract(company, bob, _link(company, bob, _unit(company, number="20"), owner), owner),
        owner,
    )

    client = _portal_client(company, alice)
    assert client.get(f"{PORTAL_CONTRACTS}{bob_contract.id}/").status_code == 404


def test_portal_contract_payload_is_an_allowlist(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    contract = _contract(
        company,
        alice,
        _link(company, alice, _unit(company), owner),
        owner,
        internal_note="маржаи дохилӣ 12%",
    )
    contract = _publish(contract, owner)

    detail = _portal_client(company, alice).get(f"{PORTAL_CONTRACTS}{contract.id}/").json()
    forbidden = {
        "internal_note",
        "customer",
        "customer_id",
        "company",
        "created_by",
        "updated_by",
        "supersedes",
        "property",
    }
    assert not forbidden & set(detail)
    assert detail["contract_number"] == contract.contract_number
    assert detail["unit_number"]


def test_portal_contracts_are_read_only(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    contract = _publish(
        _contract(company, alice, _link(company, alice, _unit(company), owner), owner), owner
    )
    client = _portal_client(company, alice)
    assert client.post(PORTAL_CONTRACTS, {}, format="json").status_code == 405
    assert client.patch(f"{PORTAL_CONTRACTS}{contract.id}/", {}, format="json").status_code == 405
    assert client.delete(f"{PORTAL_CONTRACTS}{contract.id}/").status_code == 405


# =============================================================================
# 5. Ҳуҷҷатҳо ва URL-и имзошуда
# =============================================================================
def test_internal_documents_never_reach_the_customer(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    internal = _document(company, alice, owner, visibility=DocumentVisibility.INTERNAL)
    visible = _document(company, alice, owner, visibility=DocumentVisibility.CUSTOMER_VISIBLE)

    client = _portal_client(company, alice)
    ids = {row["id"] for row in client.get(PORTAL_DOCUMENTS).json()["results"]}
    assert ids == {str(visible.id)}
    assert client.get(f"{PORTAL_DOCUMENTS}{internal.id}/").status_code == 404
    # Ва URL-и имзошуда низ — 404, на 403.
    assert client.get(f"{PORTAL_DOCUMENTS}{internal.id}/download/").status_code == 404


def test_signed_url_requires_ownership_and_hides_the_object_key(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    bob = _customer(company, owner, email="b@example.com", phone="992446006162")
    mine = _document(company, alice, owner, visibility=DocumentVisibility.CUSTOMER_VISIBLE)
    theirs = _document(company, bob, owner, visibility=DocumentVisibility.CUSTOMER_VISIBLE)

    client = _portal_client(company, alice)
    ok = client.get(f"{PORTAL_DOCUMENTS}{mine.id}/download/")
    assert ok.status_code == 200, ok.content
    body = ok.json()
    assert body["url"]
    assert body["expires_in"] > 0
    assert "object_key" not in body and "bucket" not in body

    # Ҳуҷҷати муштарии ДИГАР -> 404.
    assert client.get(f"{PORTAL_DOCUMENTS}{theirs.id}/download/").status_code == 404

    # Дар рӯйхат низ ``file``/``object_key`` нест.
    row = client.get(PORTAL_DOCUMENTS).json()["results"][0]
    assert not {"file", "file_id", "object_key", "bucket", "customer"} & set(row)


def test_making_a_document_visible_announces_it(
    api, make_company, django_capture_on_commit_callbacks
):
    """Огоҳинома МАҲЗ аз ``transaction.on_commit`` мегузарад.

    ``django_capture_on_commit_callbacks(execute=True)`` ҳатмист: дар тест
    ҳама чиз дар транзаксияи rollback-шаванда меафтад ва callback-и воқеӣ
    ҳеҷ гоҳ иҷро намешавад. Ҳамин ҳатмият худаш исботи он аст, ки васлкунӣ
    воқеан ба commit баста аст (ҳамон назорати ``test_finance_notifications``).
    """
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    document = _document(company, alice, owner, visibility=DocumentVisibility.INTERNAL)
    client = _portal_client(company, alice)
    assert client.get(PORTAL_DOCUMENTS).json()["results"] == []

    with django_capture_on_commit_callbacks(execute=True):
        services_contract.set_document_visibility(
            document=document,
            visibility=DocumentVisibility.CUSTOMER_VISIBLE,
            expected_version=document.row_version,
            actor=owner,
        )
    assert len(client.get(PORTAL_DOCUMENTS).json()["results"]) == 1

    from apps.notifications.models import Notification

    assert Notification.objects.filter(
        company=company, recipient=alice.user, type="portal.document.available"
    ).exists()


# =============================================================================
# 6. Мизи кории корманд ва иҷозатҳо
# =============================================================================
def test_staff_contract_flow_over_http(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    link = _link(company, alice, _unit(company), owner)
    client = auth_client(owner, company)

    created = client.post(
        STAFF_CONTRACTS,
        {
            "customer": str(alice.id),
            "property": str(link.id),
            "contract_type": CustomerContractType.SALE_CONTRACT,
            "contract_value": "500000.00",
        },
        format="json",
    )
    assert created.status_code == 201, created.content
    contract_id = created.json()["id"]
    version = created.json()["row_version"]

    moved = client.post(
        f"{STAFF_CONTRACTS}{contract_id}/transition/",
        {"to_status": CustomerContractStatus.PREPARED, "expected_version": version},
        format="json",
    )
    assert moved.status_code == 200, moved.content
    assert moved.json()["status"] == CustomerContractStatus.PREPARED

    # Ҳуҷҷат бо намоёнии ПЕШФАРЗИ ДОХИЛӢ сохта мешавад.
    doc = client.post(
        STAFF_DOCUMENTS,
        {
            "customer": str(alice.id),
            "file": str(_file(company).id),
            "title": "Шартнома",
            "contract": contract_id,
        },
        format="json",
    )
    assert doc.status_code == 201, doc.content
    assert doc.json()["visibility"] == DocumentVisibility.INTERNAL


def test_editing_a_signed_contract_over_http_returns_422(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _publish(
        _contract(company, alice, _link(company, alice, _unit(company), owner), owner),
        owner,
        attach_document_for_signing=True,
    )
    resp = auth_client(owner, company).patch(
        f"{STAFF_CONTRACTS}{contract.id}/",
        {"contract_value": "1.00", "expected_version": contract.row_version},
        format="json",
    )
    assert resp.status_code == 422, resp.content
    assert resp.json()["error"]["code"] == "customer_plan_not_editable"


def test_contract_endpoints_require_the_contract_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    link = _link(company, alice, _unit(company), owner)

    agent = make_user("agent@example.com")
    _staff(company, agent, role="sales_agent")
    agent_client = auth_client(agent, company)
    payload = {"customer": str(alice.id), "property": str(link.id)}
    assert agent_client.post(STAFF_CONTRACTS, payload, format="json").status_code == 403
    assert (
        auth_client(owner, company).post(STAFF_CONTRACTS, payload, format="json").status_code == 201
    )


def test_staff_cannot_see_contracts_of_another_tenant(make_company, auth_client):
    first, owner_a, _ = make_company("Acme", slug="acme")
    second, owner_b, _ = make_company("Beta", slug="beta")
    foreign_customer = _customer(second, owner_b, email="c@example.com", phone="992446006163")
    foreign = _contract(
        second,
        foreign_customer,
        _link(second, foreign_customer, _unit(second, number="30"), owner_b),
        owner_b,
    )
    resp = auth_client(owner_a, first).get(f"{STAFF_CONTRACTS}{foreign.id}/")
    assert resp.status_code == 404
    assert CustomerContract.objects.for_company(first).count() == 0


# =============================================================================
# 6. W0-B — дарвозаи ХУД-ТАСДИҚ ва идемпотентии қарор
# =============================================================================
#
# То W0-B ``record_approval`` ҲЕҶ санҷиш надошт: ҳамон корбаре, ки шартномаро
# сохтааст, «тасдиқи ДОХИЛӢ»-и онро низ мегузошт. Ҳоло ҳамон дарвозаи ягонаи
# лоиҳа кор мекунад ва коди хато ҲАМОНест, ки муҳаррики марказӣ медиҳад.
_SELF_APPROVAL_REASON = "self_approval_forbidden"


def _approve_body(decision=ContractApprovalDecision.APPROVED, reason="Мувофиқа шуд"):
    return {"decision": decision, "reason": reason}


def test_contract_author_cannot_record_own_approval(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)

    resp = auth_client(owner, company).post(
        f"{STAFF_CONTRACTS}{contract.id}/approve/", _approve_body(), format="json"
    )

    assert resp.status_code == 422, resp.content
    assert resp.json()["error"]["code"] == "business_rule_violation"
    assert resp.json()["error"]["details"]["reason"] == _SELF_APPROVAL_REASON
    assert contract.approvals.count() == 0


def test_contract_self_approval_allowed_by_explicit_setting(make_company, auth_client):
    """Истиснои ошкор — ҳамон ``ProcurementSettings``, бе танзимоти нав."""
    company, owner, _ = make_company("Acme", slug="acme")
    ProcurementSettings.objects.create(company=company, self_approval_allowed=True)
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)

    resp = auth_client(owner, company).post(
        f"{STAFF_CONTRACTS}{contract.id}/approve/", _approve_body(), format="json"
    )

    assert resp.status_code == 201, resp.content
    assert contract.approvals.count() == 1


def test_second_manager_approves_and_rejects_with_reason(make_company, make_user, auth_client):
    """Рафтори кӯҳна нашикастааст: корбари дигари ваколатдор қарор медиҳад."""
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)
    lawyer = make_user("lawyer@example.com")
    _staff(company, lawyer)
    client = auth_client(lawyer, company)

    approved = client.post(
        f"{STAFF_CONTRACTS}{contract.id}/approve/", _approve_body(), format="json"
    )
    assert approved.status_code == 201, approved.content

    blank = client.post(
        f"{STAFF_CONTRACTS}{contract.id}/approve/",
        _approve_body(ContractApprovalDecision.REJECTED, ""),
        format="json",
    )
    assert blank.status_code == 400, blank.content

    rejected = client.post(
        f"{STAFF_CONTRACTS}{contract.id}/approve/",
        _approve_body(ContractApprovalDecision.REJECTED, "Шартҳо мувофиқ нестанд"),
        format="json",
    )
    assert rejected.status_code == 201, rejected.content
    assert contract.approvals.count() == 2


def test_contract_approval_from_another_tenant_is_404(make_company, make_user, auth_client):
    first, owner_a, _ = make_company("Acme", slug="acme")
    second, owner_b, _ = make_company("Beta", slug="beta")
    alice = _customer(first, owner_a, email="a@example.com", phone="992446006161")
    contract = _contract(first, alice, _link(first, alice, _unit(first), owner_a), owner_a)
    outsider = make_user("outsider@example.com")
    _staff(second, outsider)

    resp = auth_client(outsider, second).post(
        f"{STAFF_CONTRACTS}{contract.id}/approve/", _approve_body(), format="json"
    )

    assert resp.status_code == 404, resp.content
    assert contract.approvals.count() == 0


def test_repeated_contract_approval_with_same_key_writes_one_row(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)
    lawyer = make_user("lawyer@example.com")
    _staff(company, lawyer)
    client = auth_client(lawyer, company)
    url = f"{STAFF_CONTRACTS}{contract.id}/approve/"

    first = client.post(url, _approve_body(), format="json", HTTP_IDEMPOTENCY_KEY="csc-1")
    second = client.post(url, _approve_body(), format="json", HTTP_IDEMPOTENCY_KEY="csc-1")

    assert first.status_code == 201, first.content
    assert second.status_code == 201, second.content
    assert second.json() == first.json()
    # Бе идемпотентӣ ин ҷо ДУ сатри append-only мемонд.
    assert contract.approvals.count() == 1


def test_contract_approval_same_key_different_body_conflicts(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)
    lawyer = make_user("lawyer@example.com")
    _staff(company, lawyer)
    client = auth_client(lawyer, company)
    url = f"{STAFF_CONTRACTS}{contract.id}/approve/"

    client.post(url, _approve_body(), format="json", HTTP_IDEMPOTENCY_KEY="csc-2")
    resp = client.post(
        url,
        _approve_body(ContractApprovalDecision.REJECTED, "тағйири фикр"),
        format="json",
        HTTP_IDEMPOTENCY_KEY="csc-2",
    )

    assert resp.status_code == 409, resp.content
    assert resp.json()["error"]["code"] == "idempotency_key_conflict"
    assert contract.approvals.count() == 1


def test_contract_approval_without_key_still_works(make_company, make_user, auth_client):
    """``required=False``: frontend-и мавҷуда калид намефиристад."""
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    contract = _contract(company, alice, _link(company, alice, _unit(company), owner), owner)
    lawyer = make_user("lawyer@example.com")
    _staff(company, lawyer)

    resp = auth_client(lawyer, company).post(
        f"{STAFF_CONTRACTS}{contract.id}/approve/", _approve_body(), format="json"
    )

    assert resp.status_code == 201, resp.content
