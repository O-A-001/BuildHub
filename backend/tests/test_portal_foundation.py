"""Phase 9 W0 — пойдевори портали муштарӣ.

Ин файл ТАНҲО пойдеворро месанҷад: дарвозаи ``member_type``, реестрҳои
муштарак (иҷозат, хато, рақамгузорӣ, рӯйдод) ва wiring-и URL. Мантиқи домен
(шартнома, қист, супоридан) дар ин мавҷ вуҷуд надорад ва санҷида намешавад.
"""

from __future__ import annotations

import pytest
from rest_framework.test import APIRequestFactory

from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.common.permissions_drf import HasActiveCompany, IsCustomerMembership
from apps.memberships.models import Membership, MemberType
from apps.permissions.constants import ALL_CODES, CUSTOMER_ROLE_CODE, ROLE_TEMPLATES
from apps.permissions.services import assign_role, create_default_scope

pytestmark = [pytest.mark.django_db, pytest.mark.security]

CRM_CONTACTS = "/api/v1/crm/contacts/"
PROPERTY_UNITS = "/api/v1/units/"

#: §82 — 32 коди хатои Phase 9 бо статуси HTTP-и интизорӣ. Рӯйхат ҚАСДАН
#: такрор мешавад (на аз худи ``errors.py`` гирифта мешавад): маҳз ҳамин
#: такрор хатои тасодуфии тағйири статусро дар review намоён мекунад.
PORTAL_ERROR_CODES: dict[str, int] = {
    "customer_not_found": 404,
    "customer_portal_disabled": 403,
    "customer_invitation_invalid": 400,
    "customer_invitation_expired": 410,
    "customer_property_not_found": 404,
    "customer_property_access_denied": 403,
    "customer_contract_not_found": 404,
    "customer_contract_not_available": 422,
    "installment_plan_not_found": 404,
    "installment_schedule_invalid": 422,
    "installment_already_paid": 409,
    "installment_overpayment": 422,
    "customer_payment_not_found": 404,
    "customer_payment_invalid": 422,
    "customer_payment_already_reversed": 409,
    "payment_proof_invalid": 422,
    "customer_document_not_found": 404,
    "customer_request_not_found": 404,
    "customer_request_transition_invalid": 422,
    "handover_not_ready": 422,
    "handover_not_found": 404,
    "handover_transition_invalid": 422,
    "warranty_expired": 422,
    "warranty_request_invalid": 422,
    "customer_wrong_tenant": 403,
    "customer_stale_version": 409,
    "customer_access_denied": 403,
    "customer_already_active": 409,
    "customer_plan_not_editable": 422,
    "customer_progress_not_published": 404,
    "customer_handover_already_accepted": 409,
    "customer_request_rate_limited": 429,
}

#: §60 — луғати рӯйдодҳо. Ҳам ҚАСДАН такрор мешавад (ниг. эзоҳи боло).
EXPECTED_PORTAL_EVENTS = {
    "portal.contract.available",
    "portal.installment.due_soon",
    "portal.installment.overdue",
    "portal.payment.confirmed",
    "portal.payment.rejected",
    "portal.document.available",
    "portal.progress.updated",
    "portal.request.replied",
    "portal.request.resolved",
    "portal.handover.scheduled",
    "portal.handover.ready",
    "portal.warranty.updated",
}

CUSTOMER_PERMISSION_CODES = [
    "customers.view",
    "customers.manage",
    "customers.invite",
    "customers.view_sensitive",
    "customers.manage_contracts",
    "customers.manage_installments",
    "customers.manage_payments",
    "customers.confirm_payments",
    "customers.manage_documents",
    "customers.manage_requests",
    "customers.manage_progress_publication",
    "customers.manage_handover",
    "customers.manage_warranty",
    "customers.export",
]


def _staff_member(company, user, role="director"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _customer_member(company, user):
    """Узвияти муштарӣ — БЕ ягон нақш (ҳамон чизе, ки портал месозад)."""
    return Membership.objects.create(
        company=company,
        user=user,
        status=Membership.Status.ACTIVE,
        member_type=MemberType.CUSTOMER,
    )


# =============================================================================
# 1. ``member_type`` ва мигратсия
# =============================================================================
def test_member_type_defaults_to_staff(make_company):
    """Сатрҳои мавҷуда бетағйир мемонанд — пешфарз ``staff``."""
    _company, _owner, membership = make_company("Acme", slug="acme")
    membership.refresh_from_db()
    assert membership.member_type == MemberType.STAFF
    assert membership.is_customer is False


def test_member_type_customer_flag(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    membership = _customer_member(company, make_user("buyer@example.com"))
    membership.refresh_from_db()
    assert membership.member_type == MemberType.CUSTOMER
    assert membership.is_customer is True


def test_member_type_is_indexed_and_persisted():
    """Майдон дар схема ҳаст ва индекс дорад (дарвоза ҳар дархостро мехонад)."""
    field = Membership._meta.get_field("member_type")
    assert field.db_index is True
    assert set(dict(field.choices)) == {"staff", "customer"}


# =============================================================================
# 2. Дарвозаи ягона: муштарӣ -> API-и ДОХИЛӢ = 403
# =============================================================================
@pytest.mark.parametrize("url", [CRM_CONTACTS, PROPERTY_UNITS])
def test_customer_membership_denied_on_internal_api(make_company, make_user, auth_client, url):
    company, _owner, _ = make_company("Acme", slug="acme")
    buyer = make_user("buyer@example.com")
    _customer_member(company, buyer)
    resp = auth_client(buyer, company).get(url)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_ACCESS_DENIED


def test_customer_denied_before_rbac_is_evaluated(make_company, make_user, auth_client):
    """Дарвоза ПЕШ аз RBAC меистад: ҳатто нақши director кӯмак намекунад.

    Ин муҳимтарин санҷиши мавҷ аст — он исбот мекунад, ки роҳи ягонаи кушодани
    endpoint-и дохилӣ ба муштарӣ ``allow_customer_membership``-и ОШКОР аст, на
    таъини тасодуфии нақш.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    buyer = make_user("buyer@example.com")
    membership = _customer_member(company, buyer)
    assign_role(membership, "director")
    create_default_scope(membership, "company")
    resp = auth_client(buyer, company).get(CRM_CONTACTS)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_ACCESS_DENIED


def test_staff_membership_still_passes_the_gate(make_company, auth_client):
    """Регресс: дарвозаи нав ба корманди муқаррарӣ ҳеҷ таъсир надорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    assert auth_client(owner, company).get(CRM_CONTACTS).status_code == 200


def test_view_may_opt_in_to_customer_membership(make_company, make_user):
    """``allow_customer_membership`` дар VIEW дарвозаро мекушояд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    buyer = make_user("buyer@example.com")
    membership = _customer_member(company, buyer)

    class _OpenView:
        allow_customer_membership = True

    class _ClosedView:
        pass

    request = _fake_request(buyer, company, membership)
    assert HasActiveCompany().has_permission(request, _OpenView()) is True
    with pytest.raises(err.CustomerAccessDenied):
        HasActiveCompany().has_permission(request, _ClosedView())


# =============================================================================
# 3. Тарафи муқобил: корманд -> портали муштарӣ = 403
# =============================================================================
def _fake_request(user, company, membership):
    """Дархости аллакай ҳалшуда — ``resolve_request_tenant`` аз нав кор намекунад."""
    request = APIRequestFactory().get("/")
    request.user = user
    request._tenant_resolved = True
    request.company = company
    request.membership = membership
    request.branch = None
    return request


def test_is_customer_membership_rejects_staff(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    staff = make_user("staff@example.com")
    membership = _staff_member(company, staff)
    request = _fake_request(staff, company, membership)
    with pytest.raises(err.CustomerAccessDenied) as exc:
        IsCustomerMembership().has_permission(request, object())
    assert exc.value.code == ErrorCode.CUSTOMER_ACCESS_DENIED
    assert exc.value.http_status == 403


def test_is_customer_membership_accepts_customer(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    buyer = make_user("buyer@example.com")
    membership = _customer_member(company, buyer)
    request = _fake_request(buyer, company, membership)
    assert IsCustomerMembership().has_permission(request, object()) is True


def test_has_permission_inherits_the_gate():
    """``HasPermission`` аз ``HasActiveCompany`` мерос мегирад — дарвоза худкор аст."""
    from apps.common.permissions_drf import HasPermission

    assert issubclass(HasPermission, HasActiveCompany)
    assert issubclass(IsCustomerMembership, HasActiveCompany)
    assert HasActiveCompany.allow_customer_membership is False
    assert IsCustomerMembership.allow_customer_membership is True


# =============================================================================
# 4. Реестри хатоҳо (§82) — 32 код
# =============================================================================
def test_portal_error_codes_registered():
    assert len(PORTAL_ERROR_CODES) == 32
    for code, status in PORTAL_ERROR_CODES.items():
        attribute = code.upper()
        assert hasattr(ErrorCode, attribute), f"ErrorCode.{attribute} нест"
        assert getattr(ErrorCode, attribute) == code
        assert DEFAULT_HTTP_STATUS[code] == status, code


def test_portal_error_codes_have_exception_classes():
    """Ҳар код синфи худро дорад — сервис ``AppError``-и хом намесозад."""
    for code, status in PORTAL_ERROR_CODES.items():
        classes = [
            obj
            for obj in vars(err).values()
            if isinstance(obj, type) and issubclass(obj, err.AppError) and obj.code == code
        ]
        assert len(classes) == 1, f"барои {code} дақиқан як синф лозим аст"
        assert classes[0]().http_status == status, code


def test_existing_error_anchors_untouched():
    """Регресси Phase 8: блоки нав анкерҳои фазаҳои пешинро наҷунбонад."""
    assert DEFAULT_HTTP_STATUS[ErrorCode.FINANCE_WRONG_TENANT] == 404
    assert DEFAULT_HTTP_STATUS[ErrorCode.CONTRACT_NOT_FOUND] == 404
    assert DEFAULT_HTTP_STATUS[ErrorCode.PAYMENT_INVALID] == 422
    assert DEFAULT_HTTP_STATUS[ErrorCode.SITE_ACCESS_DENIED] == 422
    assert DEFAULT_HTTP_STATUS[ErrorCode.VALIDATION_ERROR] == 400


# =============================================================================
# 5. Реестри иҷозатҳо ва нақши ``customer``
# =============================================================================
def test_customer_permissions_in_registry():
    for code in CUSTOMER_PERMISSION_CODES:
        assert code in ALL_CODES, code
    assert len(ALL_CODES) == len(set(ALL_CODES))


def test_customer_permissions_seeded(make_company):
    from apps.permissions.models import Permission
    from apps.permissions.services import seed_permissions

    make_company("Acme", slug="acme")
    seed_permissions()
    seeded = set(Permission.objects.filter(module="customers").values_list("code", flat=True))
    assert seeded == set(CUSTOMER_PERMISSION_CODES)


def test_customer_role_is_seeded_with_no_permissions(make_company):
    """Нақши муштарӣ ҚАСДАН холист — дастрасӣ бо ownership ҳал мешавад."""
    from apps.permissions.models import Role, RolePermission

    make_company("Acme", slug="acme")
    role = Role.objects.get(company__isnull=True, code=CUSTOMER_ROLE_CODE)
    assert role.is_system is True
    assert RolePermission.objects.filter(role=role).count() == 0
    assert ROLE_TEMPLATES[CUSTOMER_ROLE_CODE] == ("Муштарӣ", [])


def test_customer_role_cannot_be_assigned_by_staff(make_company):
    """Ҳатто ``owner`` нақши порталро аз мизи кории нақшҳо дода наметавонад."""
    from apps.permissions.models import Role
    from apps.permissions.services import authz

    _company, _owner, owner_membership = make_company("Acme", slug="acme")
    role = Role.objects.get(company__isnull=True, code=CUSTOMER_ROLE_CODE)
    assert authz.is_owner(owner_membership) is True
    assert authz.can_assign_role(owner_membership, role) is False
    assert authz.can_invite_with_role(owner_membership, role) is False


def test_customer_bundles_reach_the_right_roles():
    director = set(ROLE_TEMPLATES["director"][1])
    sales_manager = set(ROLE_TEMPLATES["sales_manager"][1])
    accountant = set(ROLE_TEMPLATES["accountant"][1])
    sales_agent = set(ROLE_TEMPLATES["sales_agent"][1])

    assert set(CUSTOMER_PERMISSION_CODES) <= director
    # Фурӯш кори ҳаррӯзаро мебарад, вале ба ПУЛ ва PII роҳ надорад.
    assert "customers.manage" in sales_manager
    assert "customers.invite" in sales_manager
    assert "customers.manage_payments" not in sales_manager
    assert "customers.view_sensitive" not in sales_manager
    # Муҳосибот пулро идора мекунад ва содирот мегирад.
    assert "customers.confirm_payments" in accountant
    assert "customers.manage_installments" in accountant
    assert "customers.export" in accountant
    # Ба агенти фурӯш ҳеҷ чиз нарасидааст.
    assert not {c for c in CUSTOMER_PERMISSION_CODES if c in sales_agent}
    # ``owner`` бе ин ҳам ``*`` дорад.
    assert ROLE_TEMPLATES["owner"][1] == "*"


# =============================================================================
# 6. Рақамгузорӣ: ``CUS-000001`` бе сол
# =============================================================================
def test_customer_number_has_no_year(make_company):
    from apps.procurement.models_foundation import DocumentType
    from apps.procurement.services_sequences import allocate_number

    company, _owner, _ = make_company("Acme", slug="acme")
    first = allocate_number(company, DocumentType.CUSTOMER)
    second = allocate_number(company, DocumentType.CUSTOMER)
    assert first == "CUS-000001"
    assert second == "CUS-000002"


def test_include_year_true_cannot_force_year_on_customer(make_company):
    """Реестр манбаи ҳақиқат аст — даъвати фаромӯшшуда форматро вайрон намекунад."""
    from apps.procurement.models_foundation import DocumentType
    from apps.procurement.services_sequences import allocate_number

    company, _owner, _ = make_company("Acme", slug="acme")
    assert allocate_number(company, DocumentType.CUSTOMER, include_year=True) == "CUS-000001"


def test_yearless_counter_survives_year_change(make_company):
    """Соли нав ҳисобкунаки муштариро аз нав сар намекунад."""
    from apps.procurement.models_foundation import DocumentType
    from apps.procurement.services_sequences import allocate_number

    company, _owner, _ = make_company("Acme", slug="acme")
    allocate_number(company, DocumentType.CUSTOMER)
    # ``year`` барои навъи бе сол ҳатто дар назар гирифта намешавад.
    assert allocate_number(company, DocumentType.CUSTOMER, year=2099) == "CUS-000002"


def test_other_documents_keep_the_year(make_company):
    from django.utils import timezone

    from apps.procurement.models_foundation import DocumentType
    from apps.procurement.services_sequences import allocate_number

    company, _owner, _ = make_company("Acme", slug="acme")
    year = timezone.now().year
    assert allocate_number(company, DocumentType.PURCHASE_REQUEST) == f"PR-{year}-000001"
    assert allocate_number(company, DocumentType.CUSTOMER_CONTRACT) == f"CSC-{year}-000001"


def test_new_document_types_registered():
    from apps.procurement.models_foundation import ApprovalDocumentType, DocumentType

    expected = {"CUS", "CSC", "INS", "CPAY", "RCP", "REQ", "HND", "WRQ"}
    assert expected <= set(DocumentType.values)
    # Оина: ``ApprovalDocumentType`` ҳамеша superset аст (ниг. Phase 6).
    assert expected <= set(ApprovalDocumentType.values)


def test_customer_numbers_are_tenant_isolated(make_company):
    """Ҳисобкунак ба ширкат вобаста аст — ду tenant ҳамдигарро намебинанд."""
    from apps.procurement.models_foundation import DocumentType
    from apps.procurement.services_sequences import allocate_number

    first, _o1, _ = make_company("Acme", slug="acme")
    second, _o2, _ = make_company("Beta", slug="beta")
    assert allocate_number(first, DocumentType.CUSTOMER) == "CUS-000001"
    assert allocate_number(second, DocumentType.CUSTOMER) == "CUS-000001"


# =============================================================================
# 7. Рӯйдодҳо (§60) ва wiring-и URL
# =============================================================================
def test_portal_events_contract():
    from apps.notifications.consumers import NotificationConsumer
    from apps.portal import events

    assert events.EVENT_TYPE == "portal.event"
    assert events.CONSUMER_HANDLER == "portal_event"
    assert hasattr(NotificationConsumer, events.CONSUMER_HANDLER)
    assert events.group_for("abc") == "company.abc"
    assert events.EVENTS == EXPECTED_PORTAL_EVENTS


def test_portal_payload_drops_pii_and_amounts():
    from apps.portal import events

    clean = events.scrub_payload(
        {
            "installment_id": "3f0c",
            "status": "overdue",
            "days_overdue": 5,
            # ҲАМАИ инҳо бояд партофта шаванд:
            "full_name": "Алишер",
            "phone": "+992900000000",
            "email": "buyer@example.com",
            "address": "Душанбе",
            "amount": "125000.00",
            "total": 125000,
            "balance": 1,
            "currency": "TJS",
            "comment": "матни озод",
            "national_id": "A1234567",
        }
    )
    assert clean == {"installment_id": "3f0c", "status": "overdue", "days_overdue": 5}


def test_portal_broadcast_is_best_effort():
    """Афтидани қабати каналҳо набояд ба даъваткунанда бирасад."""
    from apps.portal import events

    events.broadcast_portal("company-1", events.PAYMENT_CONFIRMED, {"payment_id": "1"})


@pytest.mark.parametrize(
    ("path", "expected_view"),
    [
        # Мавҷи W0 ин ҷо танҳо ``include``-ро месанҷид (router-и холӣ ->
        # ``Resolver404``). Аз мавҷи W1 ҳарду router route-и воқеӣ доранд,
        # бинобар ин санҷиш ба ҲАМОН мақсад — «ду сарҳад ба ду app-и дуруст
        # мераванд» — вале бо route-ҳои мавҷуда навишта мешавад.
        ("/api/v1/portal/auth/login/", "PortalLoginView"),
        ("/api/v1/portal/me/", "PortalMeView"),
        ("/api/v1/portal/properties/", "PortalPropertyViewSet"),
        ("/api/v1/customers/", "CustomerViewSet"),
        ("/api/v1/customers/property-links/", "CustomerPropertyViewSet"),
    ],
)
def test_portal_urls_are_wired(path, expected_view):
    """``include`` кор мекунад ва ҳар роҳ ба view-и интизорӣ мерасад."""
    from django.urls import resolve

    match = resolve(path)
    assert match.func.cls.__name__ == expected_view
    assert match.func.cls.__module__.startswith("apps.portal.")


def test_portal_app_is_installed():
    from django.apps import apps as django_apps

    config = django_apps.get_app_config("portal")
    assert config.name == "apps.portal"
