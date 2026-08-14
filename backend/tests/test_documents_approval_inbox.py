"""Phase 13 W1-A — сабади ЯГОНАИ тасдиқ.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад:

1. сабад бандҳоро аз ҲАР СЕ манбаъ медиҳад (муҳаррики марказӣ, ҳуҷҷати
   сохтмон, шартномаи муштарӣ);
2. банди делегатӣ бо ``on_behalf_of``-и ОШКОР меояд;
3. корбари бе иҷозати ДОМЕН банди он навъро УМУМАН намебинад;
4. сатри ширкати бегона ҳеҷ гоҳ намеояд;
5. буҷети дархост СОБИТ аст — 3 банд ва 30 банд ҳамон рақами пурсишро медиҳанд;
6. Маркази назорат (``executive``) ҲАМОН рақамро медиҳад, ки сабади нав —
   ду манбаи ҳақиқат вуҷуд надорад;
7. диспетчери қарор ба сервиси ДОМЕН меравад ва мантиқи тасдиқро такрор
   намекунад.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.documents import services_inbox
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import authz, create_default_scope
from apps.procurement.models_foundation import (
    ApprovalDocumentType,
    ApprovalPolicy,
    ApprovalStep,
)
from apps.procurement.models_requests import PurchaseRequest
from apps.projects.models import Project

pytestmark = pytest.mark.django_db

INBOX_URL = "/api/v1/documents/approvals/inbox/"

APPROVER_CODES = (
    "approval.inbox_view",
    "approval.delegate_manage",
    "procurement.view",
    "procurement.approve",
    "construction.view",
    "construction.approve",
    "customers.view",
    "customers.manage_contracts",
)


# =============================================================================
# ёридиҳандаҳо
# =============================================================================
def member(company, user, codes):
    role_code = f"role-{user.pk.hex[:8]}"
    role = Role.objects.create(
        company=company, code=role_code, name=role_code, is_system=False, is_custom=True
    )
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


def checker(membership):
    return lambda code: bool(authz.has_permission(membership, code))


def project_of(company):
    return Project.objects.filter(company=company).first() or Project.objects.create(
        company=company, name="Лоиҳа", code=f"P-{uuid.uuid4().hex[:6]}"
    )


def purchase_requests(company, count=1, *, author=None):
    project = project_of(company)
    rows = []
    for _ in range(count):
        rows.append(
            PurchaseRequest.objects.create(
                company=company,
                number=f"PR-{uuid.uuid4().hex[:8]}",
                project=project,
                required_date=timezone.localdate() + dt.timedelta(days=10),
                status=PurchaseRequest.Status.SUBMITTED,
                total_estimated=Decimal("5000.00"),
                created_by=author,
            )
        )
    return rows


def pr_policy(company, membership):
    policy = ApprovalPolicy.objects.create(
        company=company,
        document_type=ApprovalDocumentType.PURCHASE_REQUEST,
        min_amount=Decimal("0"),
        is_active=True,
    )
    ApprovalStep.objects.create(
        company=company, policy=policy, sequence=1, approver_user=membership.user
    )
    return policy


def construction_document(company, *, approver, author=None):
    """Ҳуҷҷати сохтмон дар ``under_review`` бо сатри қарори ИНТИЗОРӢ.

    Моделҳо мустақим сохта мешаванд: ин тест сабадро месанҷад, на ҷараёни
    ревизияи домени сохтмонро (он тести худро дорад).
    """
    from apps.construction.models_document import (
        ConstructionDocument,
        ConstructionDocumentApproval,
        ConstructionDocumentRevision,
        DocumentApprovalDecision,
        DocumentStatus,
    )

    document = ConstructionDocument.objects.create(
        company=company,
        project=project_of(company),
        document_number=f"DR-{uuid.uuid4().hex[:6]}",
        title="Нақшаи ошёнаи якум",
        status=DocumentStatus.UNDER_REVIEW,
        author=author,
        created_by=author,
    )
    file_obj = FileObject.objects.create(
        company=company,
        original_filename="plan.pdf",
        object_key=f"companies/{company.pk}/documents/{uuid.uuid4()}",
        bucket="test",
        content_type="application/pdf",
    )
    revision = ConstructionDocumentRevision.objects.create(
        company=company,
        document=document,
        revision_code="A",
        file=file_obj,
        checksum="x" * 64,
        file_size=2048,
        content_type="application/pdf",
    )
    document.current_revision = revision
    document.save(update_fields=["current_revision"])
    ConstructionDocumentApproval.objects.create(
        company=company,
        document=document,
        revision=revision,
        approver=approver.user,
        sequence=1,
        decision=DocumentApprovalDecision.PENDING,
    )
    return document


def customer_contract(company, actor):
    """Шартномаи муштарӣ дар ҳолати ``prepared`` ва БЕ сатри қарор."""
    from apps.crm.models import CRMContact
    from apps.portal import services_contract, services_customer, services_property
    from apps.portal.models_contract import CustomerContract, CustomerContractStatus
    from apps.properties.models import Building, Floor, Unit

    project = project_of(company)
    suffix = uuid.uuid4().hex[:6]
    building = Building.objects.create(
        company=company, project=project, name="Бино", code=f"B{suffix}", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=3, label="3")
    unit = Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=suffix,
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
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name=f"Муштарӣ {suffix}",
        email=f"c{suffix}@example.com",
        primary_phone=f"+9929{suffix[:6]}",
    )
    customer = services_customer.create_customer(company=company, contact=contact, actor=actor)
    link = services_property.link_property(
        company=company, customer=customer, unit=unit, actor=actor
    )
    contract = services_contract.create_contract(
        company=company,
        customer=customer,
        property=link,
        contract_value=Decimal("500000.00"),
        actor=actor,
    )
    CustomerContract.objects.filter(pk=contract.pk).update(status=CustomerContractStatus.PREPARED)
    contract.refresh_from_db()
    return contract


@pytest.fixture
def world(make_company, make_user):
    """Ширкат + тасдиқкунандаи пурраҳуқуқ."""
    company, owner, owner_membership = make_company(
        "Acme", slug=f"acme-inbox-{uuid.uuid4().hex[:6]}"
    )
    approver = member(company, make_user(), APPROVER_CODES)
    return {
        "company": company,
        "owner": owner,
        "owner_membership": owner_membership,
        "approver": approver,
    }


def items_for(world, membership, **kwargs):
    return services_inbox.inbox_items(
        world["company"],
        membership=membership,
        has_permission=checker(membership),
        **kwargs,
    )


# =============================================================================
# 1. Федератсияи се манбаъ
# =============================================================================
def test_inbox_federates_all_three_sources(world):
    company, approver = world["company"], world["approver"]
    pr_policy(company, approver)
    pr = purchase_requests(company)[0]
    document = construction_document(company, approver=approver, author=world["owner"])
    contract = customer_contract(company, world["owner"])

    items = items_for(world, approver)

    by_kind = {item["kind"]: item for item in items}
    assert set(by_kind) == {"purchase_request", "construction_document", "customer_contract"}
    assert by_kind["purchase_request"]["document_id"] == str(pr.pk)
    assert by_kind["construction_document"]["document_id"] == str(document.pk)
    assert by_kind["customer_contract"]["document_id"] == str(contract.pk)
    for item in items:
        assert item["url"].startswith("/"), item
        assert item["decision_endpoint"].startswith("/api/v1/documents/approvals/"), item
        assert item["on_behalf_of"] is None


def test_inbox_endpoint_returns_the_same_items(world, auth_client):
    company, approver = world["company"], world["approver"]
    pr_policy(company, approver)
    purchase_requests(company)

    response = auth_client(approver.user, company).get(INBOX_URL)

    assert response.status_code == 200
    assert response.data["count"] == 1
    assert response.data["counts_by_module"] == {"procurement": 1}
    assert response.data["items"][0]["kind"] == "purchase_request"


def test_inbox_entry_point_permission_is_required(world, auth_client, make_user):
    """Бе ``approval.inbox_view`` дари вуруд УМУМАН кушода намешавад."""
    nobody = member(world["company"], make_user(), ["procurement.view"])

    response = auth_client(nobody.user, world["company"]).get(INBOX_URL)

    assert response.status_code == 403


def test_filters_narrow_the_list(world):
    company, approver = world["company"], world["approver"]
    pr_policy(company, approver)
    purchase_requests(company)
    construction_document(company, approver=approver, author=world["owner"])

    assert {i["kind"] for i in items_for(world, approver, module="construction")} == {
        "construction_document"
    }
    assert {i["kind"] for i in items_for(world, approver, kind="purchase_request")} == {
        "purchase_request"
    }
    assert items_for(world, approver, overdue=True) == []


def test_overdue_filter_uses_the_declared_threshold(world):
    company, approver = world["company"], world["approver"]
    pr_policy(company, approver)
    rows = purchase_requests(company)
    old = timezone.now() - dt.timedelta(days=services_inbox.OVERDUE_AFTER_DAYS + 1)
    PurchaseRequest.objects.filter(pk=rows[0].pk).update(created_at=old)

    overdue = items_for(world, approver, overdue=True)

    assert [item["document_id"] for item in overdue] == [str(rows[0].pk)]


# =============================================================================
# 2. Бандҳои делегатӣ
# =============================================================================
def test_delegated_items_carry_on_behalf_of(world, make_user):
    from apps.documents.services_delegation import create_delegation

    company = world["company"]
    delegator = world["approver"]
    substitute = member(company, make_user(), APPROVER_CODES)
    pr_policy(company, delegator)
    pr = purchase_requests(company)[0]
    now = timezone.now()
    create_delegation(
        company=company,
        delegator_id=delegator.pk,
        delegate_id=substitute.pk,
        starts_at=now - dt.timedelta(hours=1),
        ends_at=now + dt.timedelta(days=5),
        document_types=[],
        actor=delegator.user,
        actor_membership=delegator,
    )

    items = items_for(world, substitute)

    assert len(items) == 1
    assert items[0]["document_id"] == str(pr.pk)
    assert items[0]["on_behalf_of"]["membership_id"] == str(delegator.pk)
    assert items[0]["on_behalf_of"]["user_id"] == str(delegator.user_id)
    # Соҳиби аслӣ банди ХУДРО бе ``on_behalf_of`` мебинад.
    assert items_for(world, delegator)[0]["on_behalf_of"] is None


def test_delegation_never_reaches_the_two_domain_sources(world, make_user):
    """ҚАРЗИ ОШКОР: делегатсия танҳо дар муҳаррики МАРКАЗӢ ҳал мешавад.

    Ҳуҷҷати сохтмон сатри қарорро бо ҷуфти ``(revision, approver)`` муайян
    мекунад ва делегат чунин сатр надорад — ниг. docstring-и
    ``apps/documents/services_inbox.py``. Тест ин ҳудудро САБТ мекунад, то он
    хомӯшона «худ ба худ» кор карда истад ё нашавад.
    """
    from apps.documents.services_delegation import create_delegation

    company = world["company"]
    delegator = world["approver"]
    substitute = member(company, make_user(), APPROVER_CODES)
    construction_document(company, approver=delegator, author=world["owner"])
    now = timezone.now()
    create_delegation(
        company=company,
        delegator_id=delegator.pk,
        delegate_id=substitute.pk,
        starts_at=now - dt.timedelta(hours=1),
        ends_at=now + dt.timedelta(days=5),
        actor=delegator.user,
        actor_membership=delegator,
    )

    assert items_for(world, substitute) == []
    assert len(items_for(world, delegator)) == 1


# =============================================================================
# 3. Иҷозати ДОМЕН
# =============================================================================
def test_user_without_the_domain_permission_does_not_see_the_kind(world, make_user):
    company = world["company"]
    approver = world["approver"]
    pr_policy(company, approver)
    purchase_requests(company)
    construction_document(company, approver=approver, author=world["owner"])

    # Ҳамон корбар, вале бе ``procurement.view``.
    limited = member(
        company,
        make_user(),
        ["approval.inbox_view", "construction.view", "construction.approve"],
    )
    construction_document(company, approver=limited, author=world["owner"])

    kinds = {item["kind"] for item in items_for(world, limited)}

    assert kinds == {"construction_document"}


def test_can_decide_is_false_without_the_decide_permission(world, make_user):
    """Тугмаи ДУРӮҒ сохта намешавад: банд намоён, вале амал дастнорас.

    Ин ҳолати ВОҚЕИСТ: корбар метавонад ба қадами сиёсат баста шавад, вале
    иҷозати домении ӯ баъдан гирифта шавад. Банд бояд намоён монад (ӯ мебинад,
    ки чӣ интизор аст), вале ``decision_endpoint`` ошкоро ``None`` шавад.
    """
    company = world["company"]
    viewer = member(company, make_user(), ["approval.inbox_view", "procurement.view"])
    pr_policy(company, viewer)
    purchase_requests(company)

    items = items_for(world, viewer)

    assert len(items) == 1
    assert items[0]["can_decide"] is False
    assert items[0]["available_decisions"] == []
    assert items[0]["decision_endpoint"] is None


def test_inbox_view_alone_opens_nothing(world, make_user):
    """``approval.inbox_view`` дари ВУРУД аст ва ягон сатрро намебинонад."""
    company = world["company"]
    pr_policy(company, world["approver"])
    purchase_requests(company)
    naked = member(company, make_user(), ["approval.inbox_view"])

    assert items_for(world, naked) == []


# =============================================================================
# 4. Изолятсияи tenant
# =============================================================================
def test_cross_tenant_items_are_invisible(world, make_company, make_user):
    other_company, other_owner, _ = make_company("Beta", slug=f"beta-inbox-{uuid.uuid4().hex[:6]}")
    other_approver = member(other_company, make_user(), APPROVER_CODES)
    pr_policy(other_company, other_approver)
    purchase_requests(other_company)
    construction_document(other_company, approver=other_approver, author=other_owner)
    customer_contract(other_company, other_owner)

    assert items_for(world, world["approver"]) == []


# =============================================================================
# 5. Буҷети дархост
# =============================================================================
def test_query_budget_is_flat(world):
    """3 банд ва 30 банд — ҲАМОН шумораи пурсиш.

    Санҷиш дар қабати SERVICE меравад, на дар HTTP: дархости веб пурсишҳои
    аутентификатсия ва иҷозатро низ дорад ва онҳо аз кэши ҳар дархост вобаста
    мебошанд — яъне рақам ноустувор мешуд ва тест «дурӯғи сабз» медод.
    """
    company, approver = world["company"], world["approver"]
    pr_policy(company, approver)
    purchase_requests(company, 3)

    with CaptureQueriesContext(connection) as small:
        assert len(items_for(world, approver)) == 3

    purchase_requests(company, 27)

    with CaptureQueriesContext(connection) as large:
        assert len(items_for(world, approver)) == 30

    assert len(small.captured_queries) == len(
        large.captured_queries
    ), "Буҷети пурсиш аз шумораи бандҳо вобаста шуд — N+1 пайдо шудааст."


def test_query_budget_stays_flat_with_the_two_domain_sources(world):
    company, approver = world["company"], world["approver"]
    construction_document(company, approver=approver, author=world["owner"])

    with CaptureQueriesContext(connection) as small:
        assert len(items_for(world, approver)) == 1

    for _ in range(9):
        construction_document(company, approver=approver, author=world["owner"])

    with CaptureQueriesContext(connection) as large:
        assert len(items_for(world, approver)) == 10

    assert len(small.captured_queries) == len(large.captured_queries)


# =============================================================================
# 6. Маркази назорат ҲАМОН рақамро медиҳад
# =============================================================================
def test_executive_inbox_matches_the_unified_inbox(world):
    """Ду манбаи ҳақиқат вуҷуд надорад — §66 аз ҳамон сервис мехонад."""
    from apps.executive.services_inbox import inbox as executive_inbox

    company = world["company"]
    owner_membership = world["owner_membership"]
    pr_policy(company, owner_membership)
    purchase_requests(company)
    construction_document(company, approver=owner_membership, author=None)
    customer_contract(company, world["owner"])

    unified = items_for(world, owner_membership)
    executive = executive_inbox(
        company,
        membership=owner_membership,
        scope_ids=None,
        include_restricted=True,
    )

    assert executive["counts"]["awaiting_my_decision"] == len(unified) == 3
    assert {item["id"] for item in executive["sections"]["awaiting_my_decision"]} == {
        item["document_id"] for item in unified
    }
    for item in executive["sections"]["awaiting_my_decision"]:
        assert item["source_link"]["url"].startswith("/")


# =============================================================================
# 7. Диспетчери қарор
# =============================================================================
def _decide_url(kind, document_id):
    return f"/api/v1/documents/approvals/{kind}/{document_id}/decide/"


def test_decide_routes_to_the_central_engine(world, auth_client):
    company, approver = world["company"], world["approver"]
    pr_policy(company, approver)
    pr = purchase_requests(company)[0]

    response = auth_client(approver.user, company).post(
        _decide_url("purchase_request", pr.pk),
        {"decision": "approved", "reason": "ба тартиб"},
        format="json",
    )

    assert response.status_code == 200, response.data
    pr.refresh_from_db()
    assert pr.status == PurchaseRequest.Status.APPROVED
    assert response.data["status"] == PurchaseRequest.Status.APPROVED


def test_decide_routes_to_the_construction_service(world, auth_client):
    from apps.construction.models_document import DocumentStatus

    company, approver = world["company"], world["approver"]
    document = construction_document(company, approver=approver, author=world["owner"])

    response = auth_client(approver.user, company).post(
        _decide_url("construction_document", document.pk),
        {"decision": "approved", "expected_version": document.row_version},
        format="json",
    )

    assert response.status_code == 200, response.data
    document.refresh_from_db()
    assert document.status == DocumentStatus.APPROVED


def test_construction_decision_requires_expected_version(world, auth_client):
    company, approver = world["company"], world["approver"]
    document = construction_document(company, approver=approver, author=world["owner"])

    response = auth_client(approver.user, company).post(
        _decide_url("construction_document", document.pk),
        {"decision": "approved"},
        format="json",
    )

    assert response.status_code == 400
    assert response.data["error"]["code"] == "expected_version_required"


def test_decide_routes_to_the_portal_service(world, auth_client):
    from apps.portal.models_contract import CustomerContractApproval

    company, approver = world["company"], world["approver"]
    contract = customer_contract(company, world["owner"])

    response = auth_client(approver.user, company).post(
        _decide_url("customer_contract", contract.pk),
        {"decision": "approved"},
        format="json",
    )

    assert response.status_code == 200, response.data
    assert CustomerContractApproval.objects.filter(contract=contract).count() == 1


def test_decide_needs_the_domain_permission(world, auth_client, make_user):
    company, approver = world["company"], world["approver"]
    pr_policy(company, approver)
    pr = purchase_requests(company)[0]
    weak = member(company, make_user(), ["approval.inbox_view", "procurement.view"])

    response = auth_client(weak.user, company).post(
        _decide_url("purchase_request", pr.pk),
        {"decision": "approved"},
        format="json",
    )

    assert response.status_code == 403
    assert response.data["error"]["details"]["required_permission"] == "procurement.approve"


def test_unknown_kind_gives_the_stable_code(world, auth_client):
    response = auth_client(world["approver"].user, world["company"]).post(
        _decide_url("no_such_kind", uuid.uuid4()),
        {"decision": "approved"},
        format="json",
    )

    assert response.status_code == 422
    assert response.data["error"]["code"] == "document_kind_unknown"


def test_cross_tenant_document_is_not_found(world, auth_client, make_company, make_user):
    other_company, other_owner, _ = make_company(
        "Delta", slug=f"delta-inbox-{uuid.uuid4().hex[:6]}"
    )
    other_approver = member(other_company, make_user(), APPROVER_CODES)
    pr_policy(other_company, other_approver)
    foreign = purchase_requests(other_company)[0]

    response = auth_client(world["approver"].user, world["company"]).post(
        _decide_url("purchase_request", foreign.pk),
        {"decision": "approved"},
        format="json",
    )

    assert response.status_code == 404


def test_project_contract_has_no_reject_button(world):
    """Тугмаи ДУРӮҒ сохта намешавад — домен ``reject``-и ҷудо надорад."""
    kinds = services_inbox.inbox_kinds()

    assert kinds["project_contract"].decisions == ("approved",)
    assert kinds["purchase_request"].decisions == ("approved", "rejected")


def test_registry_covers_every_central_engine_type():
    """Ҳар навъи муҳаррики марказӣ дар реестри сабад аст — пӯшиши ОШКОР."""
    from apps.procurement.services_approvals import _pending_specs

    kinds = services_inbox.inbox_kinds()
    for spec in _pending_specs():
        assert spec.source_type in kinds, spec.source_type
        assert kinds[spec.source_type].document_type == spec.document_type
    assert {"construction_document", "customer_contract"} <= set(kinds)


# =============================================================================
# Каталоги навъҳои тасдиқ (W3-A)
# =============================================================================
APPROVAL_KINDS_URL = "/api/v1/documents/approval-kinds/"


def test_approval_kinds_endpoint_mirrors_the_inbox_registry(world, auth_client):
    """``GET /documents/approval-kinds/`` реестри САБАД аст, на реестри ФЕҲРИСТ.

    То W3-A реестри ``inbox_kinds()`` сарҳади оммавӣ надошт ва
    ``ApprovalDelegation.document_types`` ҳеҷ гоҳ пур намешуд — майдони
    эълоншуда, вале истифоданашаванда.
    """
    from apps.documents.registry import DOCUMENT_KINDS

    response = auth_client(world["approver"].user, world["company"]).get(APPROVAL_KINDS_URL)

    assert response.status_code == 200
    codes = {row["code"] for row in response.data}
    assert codes == set(services_inbox.inbox_kinds())
    # Навъҳои муҳаррики марказӣ дар реестри ФЕҲРИСТ умуман нестанд.
    assert "purchase_request" in codes
    assert "purchase_request" not in DOCUMENT_KINDS


def test_approval_kinds_marks_the_delegation_boundary(world, auth_client):
    """Марзи ОШКОР: делегатсия танҳо дар муҳаррики МАРКАЗӢ ҳал мешавад."""
    rows = {
        row["code"]: row
        for row in auth_client(world["approver"].user, world["company"])
        .get(APPROVAL_KINDS_URL)
        .data
    }

    assert rows["purchase_request"]["supports_delegation"] is True
    assert rows["construction_document"]["supports_delegation"] is False
    assert rows["customer_contract"]["supports_delegation"] is False
    for code, row in rows.items():
        assert row["supports_delegation"] == (row["source"] == services_inbox.SOURCE_ENGINE), code
