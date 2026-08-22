"""Phase 11.14 — Platform Super Admin: дарвоза, реестр ва панел.

Ин файл ду чизро месанҷад: сарҳадро (кӣ дохил намешавад) ва ҳисобро (MRR/ARR).
Ҳамаи ҳелперҳои умумии се файли ``test_platform_*`` низ ин ҷоянд, то фикстура
дар як ҷо бошад — ``tests/test_platform_suspension.py`` ва
``tests/test_platform_impersonation.py`` онҳоро ``from tests import
test_platform_admin as fx`` мехонанд.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient, APIRequestFactory

from apps.audit.models import AuditEvent
from apps.authentication import services as auth_services
from apps.authentication.models import TOTPDevice
from apps.common import exceptions as err
from apps.companies.models import Company
from apps.platform_admin import errors_platform as perr
from apps.platform_admin import services_dashboard
from apps.platform_admin.constants import (
    PLATFORM_PERMISSION_CODES,
    PLATFORM_PERMISSIONS,
    PLATFORM_THROTTLE_SCOPES,
    PlatformPermission,
    PlatformRole,
)
from apps.platform_admin.models import PlatformMembership
from apps.platform_admin.permissions_platform import HasPlatformPermission
from apps.subscriptions.models import BillingPeriod, Plan, Subscription

DASHBOARD_URL = "/api/v1/platform/dashboard/"
COMPANIES_URL = "/api/v1/platform/companies/"
MEMBERS_URL = "/api/v1/platform/members/"
AUDIT_URL = "/api/v1/platform/audit/"


# =============================================================================
# Ҳелперҳои умумии се файли платформа
# =============================================================================
def enable_totp(user) -> TOTPDevice:
    """Дастгоҳи 2FA-и ТАСДИҚШУДА.

    ``secret_encrypted`` қимати сохта мегирад: дарвозаи платформа рамзро
    ҳеҷ гоҳ кушода намебинад — он танҳо ``confirmed``-ро месанҷад. Гузоштани
    рамзи воқеӣ ин ҷо тестро ба калиди Fernet мебаст ва ҳеҷ чизи навро
    исбот намекард.
    """
    return TOTPDevice.objects.create(
        user=user,
        secret_encrypted="test-not-a-real-secret",
        confirmed=True,
        confirmed_at=timezone.now(),
    )


def make_platform_user(make_user, role: str = PlatformRole.SUPER_ADMIN, *, mfa: bool = True):
    """Корбари платформа бо нақш ва (ихтиёран) 2FA."""
    user = make_user()
    membership = PlatformMembership.objects.create(user=user, role=role)
    if mfa:
        enable_totp(user)
    return user, membership


def platform_client(user) -> APIClient:
    """Клиенти API БЕ ҳеҷ контексти ширкат — маҳз ҳамон чизе, ки платформа аст."""
    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


def error_code(response) -> str:
    return response.json()["error"]["code"]


# =============================================================================
# 1. Реестри иҷозатҳо (§16)
# =============================================================================
def test_platform_permission_registry_shape():
    """Се нақш, ДУВОЗДАҲ код ва ҳеҷ коди берун аз реестр.

    Рақам дар Phase 17.6 аз 10 ба 11 расид: ``platform.operations_view``
    илова шуд (саломатии амалиётӣ — вазифаҳои ноком, нокомии webhook ва
    таҳвили паём). Он ба ҳар СЕ нақш дода шудааст, зеро мушкили техникӣ
    саволи молиявӣ нест ва оператори дастгирӣ маҳз ҳамон касест, ки бояд
    онро аввал бубинад.

    Қадами дувоздаҳум ҶУДОИИ ХОНИШ ВА НАВИШТ аст:
    ``platform.operations_manage`` қайди «нокомии вазифа ҳал шуд»-ро мепӯшонад
    ва бар хилофи ``operations_view`` ба ҳар се нақш дода НАМЕШАВАД. Аз ин рӯ
    ҳалқаи поён ҳамоно ``operations_view``-ро барои ҳар нақш талаб мекунад,
    вале ``operations_manage``-ро НЕ — ҳамин фарқ маънои тамоми ин код аст.
    """
    assert set(PLATFORM_PERMISSIONS) == {
        PlatformRole.SUPER_ADMIN,
        PlatformRole.SUPPORT,
        PlatformRole.BILLING,
    }
    assert len(PLATFORM_PERMISSION_CODES) == 12
    assert PlatformPermission.OPERATIONS_VIEW in PLATFORM_PERMISSION_CODES
    assert PlatformPermission.OPERATIONS_MANAGE in PLATFORM_PERMISSION_CODES
    for role, codes in PLATFORM_PERMISSIONS.items():
        assert set(codes) <= set(PLATFORM_PERMISSION_CODES), role
        # Ҳар нақш бояд дарвозаи умумиро дошта бошад, вагарна вай ба панел
        # умуман роҳ надорад ва мавҷудияташ маъно надошт.
        assert PlatformPermission.ACCESS in codes, role
        assert PlatformPermission.OPERATIONS_VIEW in codes, role


def test_super_admin_has_every_code():
    assert set(PLATFORM_PERMISSIONS[PlatformRole.SUPER_ADMIN]) == set(PLATFORM_PERMISSION_CODES)


def test_support_and_billing_are_strict_subsets():
    """Дастгирӣ боздошта наметавонад; billing вуруд ба ҳисоб надорад."""
    support = set(PLATFORM_PERMISSIONS[PlatformRole.SUPPORT])
    billing = set(PLATFORM_PERMISSIONS[PlatformRole.BILLING])

    assert PlatformPermission.COMPANY_SUSPEND not in support
    assert PlatformPermission.COMPANY_MANAGE not in support
    assert PlatformPermission.IMPERSONATE not in billing
    assert PlatformPermission.IMPERSONATE_WRITE not in support
    assert PlatformPermission.BILLING_MANAGE not in support

    # Ҳарду мушкили амалиётиро МЕБИНАНД, вале танҳо дастгирӣ онро «ҳалшуда»
    # эълон карда метавонад: ин ваъдаи ТЕХНИКӢ аст, на молиявӣ.
    assert PlatformPermission.OPERATIONS_MANAGE in support
    assert PlatformPermission.OPERATIONS_MANAGE not in billing
    assert PlatformPermission.OPERATIONS_VIEW in billing


def test_platform_error_codes_have_expected_status():
    """Ҳар синфи хатои платформа статуси интизориро медиҳад."""
    expected = {
        perr.PlatformAccessDenied: 403,
        perr.PlatformRoleInvalid: 422,
        perr.PlatformMfaRequired: 403,
        perr.CompanySuspensionReasonRequired: 422,
        perr.CompanyAlreadySuspended: 409,
        perr.CompanyNotSuspended: 409,
        perr.ImpersonationNotAllowed: 403,
        perr.ImpersonationSessionExpired: 401,
        perr.ImpersonationReadOnly: 403,
        perr.SupportSessionRestricted: 403,
        # Phase 11.9: ду ҳолати то ин дам `business_rule_violation`-и умумӣ.
        perr.SupportSessionReasonRequired: 422,
        perr.SupportSessionTtlInvalid: 422,
    }
    assert len(perr.PLATFORM_ERROR_STATUS) == 12
    for cls, status in expected.items():
        assert cls().http_status == status, cls.__name__
        assert perr.PLATFORM_ERROR_STATUS[cls.code] == status


def test_throttle_scopes_are_declared():
    """Чор scope эълон шудаанд — рӯйхат барои ``DEFAULT_THROTTLE_RATES``."""
    assert PLATFORM_THROTTLE_SCOPES == (
        "platform_read",
        "platform_write",
        "platform_suspend",
        "platform_impersonate",
    )


# =============================================================================
# 2. Дарвоза: набудани узвият → 404, набудани 2FA → 403
# =============================================================================
@pytest.mark.security
@pytest.mark.parametrize("url", [DASHBOARD_URL, COMPANIES_URL, MEMBERS_URL, AUDIT_URL])
def test_ordinary_user_gets_404_not_403(make_company, url):
    """Мавҷудияти сарҳади платформа ба корбари оддӣ ошкор НАМЕШАВАД.

    403 ба скрипт мегӯяд «ин ҷо чизе ҳаст»; 404 ҳеҷ чиз намегӯяд.
    """
    _company, owner, _membership = make_company()
    response = platform_client(owner).get(url)
    assert response.status_code == 404
    assert error_code(response) == "not_found"


@pytest.mark.security
def test_anonymous_gets_401(api):
    assert api.get(DASHBOARD_URL).status_code == 401


@pytest.mark.security
def test_platform_membership_without_mfa_is_rejected(make_user):
    """Узвият ҳаст, вале 2FA нест → ``platform_mfa_required`` (403)."""
    user, _membership = make_platform_user(make_user, mfa=False)
    response = platform_client(user).get(DASHBOARD_URL)
    assert response.status_code == 403
    assert error_code(response) == "platform_mfa_required"


@pytest.mark.security
def test_revoked_membership_falls_back_to_404(make_user):
    user, membership = make_platform_user(make_user)
    membership.revoke("offboarding")
    response = platform_client(user).get(DASHBOARD_URL)
    assert response.status_code == 404


# =============================================================================
# 3. Fail-closed: view-и бе эълони иҷозат РАД мешавад
# =============================================================================
class _ViewWithoutDeclaration:
    """View-и «фаромӯшшуда» — ҳеҷ ``required_platform_permission`` надорад."""


@pytest.mark.security
def test_view_without_declared_permission_is_denied(make_user, db):
    """Фарқи ҳалкунанда аз ``HasPermission``: ин ҷо fail-CLOSED аст.

    ``apps/common/permissions_drf.py:120`` ``if not code: return True`` дорад.
    Ҳамон сатр дар платформа як view-и фаромӯшшударо ба дари кушода барои ҳар
    се нақш табдил медод.
    """
    user, _membership = make_platform_user(make_user)
    request = APIRequestFactory().get("/api/v1/platform/whatever/")
    request.user = user

    with pytest.raises(err.PermissionDenied) as excinfo:
        HasPlatformPermission().has_permission(request, _ViewWithoutDeclaration())
    assert excinfo.value.details["reason"] == "platform_permission_not_declared"


@pytest.mark.security
def test_role_without_platform_access_is_denied(make_user, db, monkeypatch):
    """Коди мушаххас бе ``platform.access`` кор намекунад."""

    class _View:
        required_platform_permission = PlatformPermission.COMPANY_VIEW

    user, membership = make_platform_user(make_user, role=PlatformRole.SUPPORT)
    monkeypatch.setitem(
        PLATFORM_PERMISSIONS,
        PlatformRole.SUPPORT,
        (PlatformPermission.COMPANY_VIEW,),  # `platform.access` қасдан нест
    )
    request = APIRequestFactory().get("/api/v1/platform/companies/")
    request.user = user

    with pytest.raises(perr.PlatformAccessDenied) as excinfo:
        HasPlatformPermission().has_permission(request, _View())
    assert excinfo.value.details["required_permission"] == PlatformPermission.ACCESS
    assert membership.role == PlatformRole.SUPPORT


@pytest.mark.security
def test_unknown_role_is_rejected(make_user, db):
    class _View:
        required_platform_permission = PlatformPermission.ACCESS

    user, membership = make_platform_user(make_user)
    PlatformMembership.objects.filter(pk=membership.pk).update(role="ghost_role")

    request = APIRequestFactory().get("/api/v1/platform/dashboard/")
    request.user = user
    with pytest.raises(perr.PlatformRoleInvalid):
        HasPlatformPermission().has_permission(request, _View())


@pytest.mark.security
def test_billing_role_cannot_manage_members(make_user):
    user, _membership = make_platform_user(make_user, role=PlatformRole.BILLING)
    response = platform_client(user).get(MEMBERS_URL)
    assert response.status_code == 403
    assert error_code(response) == "platform_access_denied"


# =============================================================================
# 4. Dashboard ва MRR/ARR (§21)
# =============================================================================
def _make_paid_company(make_company, plan: Plan, name: str, slug: str):
    company, owner, _membership = make_company(name=name, slug=slug)
    Subscription.all_objects.filter(company=company).update(
        plan=plan,
        plan_code=plan.code,
        status=Subscription.Status.ACTIVE,
    )
    return company, owner


@pytest.mark.django_db
def test_annual_plan_is_divided_by_twelve(make_company):
    """Тести ОШКОРи §21 бо рақами дақиқ.

    Плани солона 12 000 → ҳиссаи MRR маҳз 1 000.00, на 12 000. Плани моҳона
    250 → 250.00. Ҷамъ: 1 250.00; ARR = 15 000.00.
    """
    annual = Plan.objects.create(
        code="annual-pro",
        name="Annual pro",
        billing_period=BillingPeriod.ANNUAL,
        annual_price=Decimal("12000.00"),
        monthly_price=Decimal("0.00"),
    )
    monthly = Plan.objects.create(
        code="monthly-basic",
        name="Monthly basic",
        billing_period=BillingPeriod.MONTHLY,
        monthly_price=Decimal("250.00"),
        annual_price=Decimal("2500.00"),
    )
    _make_paid_company(make_company, annual, "Annual LLC", "annual-llc")
    _make_paid_company(make_company, monthly, "Monthly LLC", "monthly-llc")

    # Ширкати севум дар trial мемонад — ба MRR НАМЕДАРОЯД.
    make_company(name="Trial LLC", slug="trial-llc")

    assert services_dashboard.monthly_recurring_revenue() == Decimal("1250.00")
    assert services_dashboard.annual_recurring_revenue() == Decimal("15000.00")


@pytest.mark.django_db
def test_mrr_ignores_cancelled_and_trial(make_company):
    plan = Plan.objects.create(
        code="std",
        name="Standard",
        billing_period=BillingPeriod.MONTHLY,
        monthly_price=Decimal("100.00"),
    )
    company, _owner = _make_paid_company(make_company, plan, "Live LLC", "live-llc")
    dead, _owner2 = _make_paid_company(make_company, plan, "Dead LLC", "dead-llc")
    Subscription.all_objects.filter(company=dead).update(status=Subscription.Status.CANCELLED)

    assert services_dashboard.monthly_recurring_revenue() == Decimal("100.00")
    assert Company.all_objects.filter(pk=company.pk).exists()


@pytest.mark.django_db
def test_dashboard_endpoint(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    make_company(name="Alpha LLC", slug="alpha-llc")
    make_company(name="Beta LLC", slug="beta-llc")

    response = platform_client(user).get(DASHBOARD_URL)
    assert response.status_code == 200
    body = response.json()
    assert body["companies"]["total"] >= 2
    assert body["companies"]["active"] >= 2
    # Пул ҲАМЕША сатри Decimal аст — ҳеҷ float дар JSON.
    assert isinstance(body["mrr"], str)
    assert body["currency"] == "TJS"
    assert body["active_users"] >= 2


# =============================================================================
# 5. Рӯйхат ва тафсилоти ширкат (§17)
# =============================================================================
@pytest.mark.django_db
def test_company_list_and_filters(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company(name="Gamma LLC", slug="gamma-llc")
    other, _owner2, _m2 = make_company(name="Delta LLC", slug="delta-llc")
    client = platform_client(user)

    response = client.get(COMPANIES_URL)
    assert response.status_code == 200
    slugs = {row["slug"] for row in response.json()["results"]}
    assert {"gamma-llc", "delta-llc"} <= slugs

    # Ҷустуҷӯ
    found = client.get(COMPANIES_URL, {"q": "Gamma"}).json()["results"]
    assert [row["slug"] for row in found] == ["gamma-llc"]

    # Филтри ҳолат
    Company.all_objects.filter(pk=other.pk).update(status=Company.Status.SUSPENDED)
    suspended = client.get(COMPANIES_URL, {"suspended": "true"}).json()["results"]
    assert [row["slug"] for row in suspended] == ["delta-llc"]

    # Сатр соҳиб, план ва шумориш дорад (бе N+1 — ниг. ``company_rows``).
    row = next(r for r in client.get(COMPANIES_URL).json()["results"] if r["slug"] == "gamma-llc")
    assert row["owner_email"]
    assert row["user_count"] == 1
    assert row["subscription_status"] == Subscription.Status.TRIAL
    assert row["id"] == str(company.pk)


@pytest.mark.django_db
def test_company_detail_sections(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company(name="Epsilon LLC", slug="epsilon-llc")

    response = platform_client(user).get(f"{COMPANIES_URL}{company.pk}/")
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"overview", "subscription", "usage", "users", "security", "audit"}
    assert body["overview"]["slug"] == "epsilon-llc"
    assert body["users"][0]["email"]
    assert body["security"]["members_total"] == 1
    assert "storage_bytes" in body["usage"]


@pytest.mark.django_db
def test_company_detail_unknown_id_is_404(make_user):
    user, _membership = make_platform_user(make_user)
    response = platform_client(user).get(f"{COMPANIES_URL}00000000-0000-0000-0000-000000000000/")
    assert response.status_code == 404


# =============================================================================
# 6. Идораи узвияти платформа
# =============================================================================
@pytest.mark.django_db
def test_member_lifecycle(make_user):
    admin, _membership = make_platform_user(make_user)
    target = make_user()
    client = platform_client(admin)

    created = client.post(
        MEMBERS_URL,
        {"user_id": str(target.pk), "role": PlatformRole.SUPPORT, "note": "L1 support"},
        format="json",
    )
    assert created.status_code == 201, created.json()
    membership_id = created.json()["id"]
    assert created.json()["role"] == PlatformRole.SUPPORT

    listed = client.get(MEMBERS_URL, {"active": "true"}).json()["results"]
    assert membership_id in {row["id"] for row in listed}

    revoked = client.delete(f"{MEMBERS_URL}{membership_id}/")
    assert revoked.status_code == 200
    assert revoked.json()["revoked_at"] is not None

    # Пас аз бекоркунӣ корбар дигар ба панел роҳ надорад.
    enable_totp(target)
    assert platform_client(target).get(DASHBOARD_URL).status_code == 404


@pytest.mark.django_db
def test_grant_membership_is_audited(make_user):
    admin, _membership = make_platform_user(make_user)
    target = make_user()
    platform_client(admin).post(
        MEMBERS_URL, {"user_id": str(target.pk), "role": PlatformRole.BILLING}, format="json"
    )
    event = AuditEvent.objects.filter(action="platform.membership_granted").first()
    assert event is not None
    assert event.severity == AuditEvent.Severity.CRITICAL
    assert event.source == "platform"
    assert event.metadata["target_user_id"] == str(target.pk)


@pytest.mark.django_db
def test_invalid_role_is_rejected(make_user):
    admin, _membership = make_platform_user(make_user)
    target = make_user()
    response = platform_client(admin).post(
        MEMBERS_URL, {"user_id": str(target.pk), "role": "root"}, format="json"
    )
    assert response.status_code == 400


# =============================================================================
# 7. Аудити сатҳи платформа
# =============================================================================
@pytest.mark.django_db
def test_platform_audit_endpoint(make_user, make_company):
    admin, _membership = make_platform_user(make_user)
    target = make_user()
    client = platform_client(admin)
    client.post(
        MEMBERS_URL, {"user_id": str(target.pk), "role": PlatformRole.SUPPORT}, format="json"
    )

    response = client.get(AUDIT_URL)
    assert response.status_code == 200
    actions = {row["action"] for row in response.json()["results"]}
    assert "platform.membership_granted" in actions


@pytest.mark.django_db
def test_support_role_can_read_audit_but_not_members(make_user):
    user, _membership = make_platform_user(make_user, role=PlatformRole.SUPPORT)
    client = platform_client(user)
    assert client.get(AUDIT_URL).status_code == 200
    assert client.get(MEMBERS_URL).status_code == 403
