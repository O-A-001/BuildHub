"""Phase 11.16 — боздоштани ширкат (§18).

Се савол санҷида мешавад:

1. Оё сабаб ВОҚЕАН ҳатмист (ҳам дар API, ҳам дар қабати сервис)?
2. Оё пас аз боздоштан дастрасии муштарӣ БАСТА ва маълумот ДАСТ НАХӮРДА аст?
3. Оё такрори амал пешбинишаванда аст (409, на 500 ва на «хомӯшона ОК»)?
"""

from __future__ import annotations

import pytest

from apps.audit.models import AuditEvent
from apps.companies.models import Branch, Company
from apps.memberships.models import Membership
from apps.platform_admin import errors_platform as perr
from apps.platform_admin import services_platform
from apps.platform_admin.constants import PlatformRole
from apps.platform_admin.models import CompanySuspension
from tests import test_platform_admin as fx

COMPANIES_URL = "/api/v1/platform/companies/"
TENANT_URL = "/api/v1/companies/current/"


def suspend_url(company) -> str:
    return f"{COMPANIES_URL}{company.pk}/suspend/"


def reactivate_url(company) -> str:
    return f"{COMPANIES_URL}{company.pk}/reactivate/"


def tenant_client(auth_client, user, company):
    return auth_client(user, company)


# =============================================================================
# 1. Сабаб ҲАТМӢ
# =============================================================================
@pytest.mark.django_db
def test_suspend_without_reason_is_422(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, _owner, _membership = make_company(name="NoReason LLC", slug="noreason-llc")

    response = fx.platform_client(admin).post(suspend_url(company), {}, format="json")
    assert response.status_code == 422
    assert fx.error_code(response) == "company_suspension_reason_required"

    company.refresh_from_db()
    assert company.status == Company.Status.ACTIVE


@pytest.mark.django_db
def test_blank_reason_is_rejected_at_service_layer(make_user, make_company):
    """Сервис ҳамон санҷишро ТАКРОР мекунад — вай аз task/command низ даъват мешавад."""
    admin, _m = fx.make_platform_user(make_user)
    company, _owner, _membership = make_company(name="Blank LLC", slug="blank-llc")

    with pytest.raises(perr.CompanySuspensionReasonRequired):
        services_platform.suspend_company(company, actor=admin, reason="   ")


# =============================================================================
# 2. Боздоштан: дастрасӣ баста, маълумот боқӣ
# =============================================================================
@pytest.mark.django_db
def test_suspend_blocks_access_and_keeps_data(make_user, make_company, auth_client):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Zeta LLC", slug="zeta-llc")

    before = {
        "branches": Branch.all_objects.filter(company=company).count(),
        "members": Membership.all_objects.filter(company=company).count(),
    }
    assert tenant_client(auth_client, owner, company).get(TENANT_URL).status_code == 200

    response = fx.platform_client(admin).post(
        suspend_url(company), {"reason": "пардохт нашуд"}, format="json"
    )
    assert response.status_code == 201, response.json()

    company.refresh_from_db()
    assert company.status == Company.Status.SUSPENDED

    # Дастрасӣ баста — дарвозаи МАРКАЗИИ ``apps/common/tenancy.py``.
    blocked = tenant_client(auth_client, owner, company).get(TENANT_URL)
    assert blocked.status_code == 403
    assert fx.error_code(blocked) == "company_inactive"

    # Маълумот ДАСТ НАХӮРДА.
    after = {
        "branches": Branch.all_objects.filter(company=company).count(),
        "members": Membership.all_objects.filter(company=company).count(),
    }
    assert after == before


@pytest.mark.django_db
def test_suspend_writes_history_and_critical_audit(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, _owner, _membership = make_company(name="Eta LLC", slug="eta-llc")

    fx.platform_client(admin).post(
        suspend_url(company), {"reason": "шартнома қатъ шуд"}, format="json"
    )

    row = CompanySuspension.objects.get(company=company)
    assert row.action == CompanySuspension.Action.SUSPENDED
    assert row.reason == "шартнома қатъ шуд"
    assert row.actor_id == admin.pk
    assert row.metadata["previous_status"] == Company.Status.ACTIVE

    event = AuditEvent.objects.filter(action="platform.company_suspended").first()
    assert event is not None
    assert event.severity == AuditEvent.Severity.CRITICAL
    assert event.source == "platform"
    assert event.company_id == company.pk


@pytest.mark.django_db
def test_suspension_history_is_append_only(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, _owner, _membership = make_company(name="Theta LLC", slug="theta-llc")
    row = services_platform.suspend_company(company, actor=admin, reason="тест")

    from django.core.exceptions import ValidationError as DjangoValidationError

    row.reason = "тағйирёфта"
    with pytest.raises(DjangoValidationError):
        row.save()


# =============================================================================
# 3. Такрор ва тартиби ҳолатҳо
# =============================================================================
@pytest.mark.django_db
def test_double_suspend_is_409(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, _owner, _membership = make_company(name="Iota LLC", slug="iota-llc")
    client = fx.platform_client(admin)

    assert client.post(suspend_url(company), {"reason": "бор 1"}, format="json").status_code == 201
    repeat = client.post(suspend_url(company), {"reason": "бор 2"}, format="json")
    assert repeat.status_code == 409
    assert fx.error_code(repeat) == "company_already_suspended"
    # Сатри дуюми таърих сохта НАШУД.
    assert CompanySuspension.objects.filter(company=company).count() == 1


@pytest.mark.django_db
def test_reactivate_of_live_company_is_409(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, _owner, _membership = make_company(name="Kappa LLC", slug="kappa-llc")

    response = fx.platform_client(admin).post(
        reactivate_url(company), {"reason": "хатои оператор"}, format="json"
    )
    assert response.status_code == 409
    assert fx.error_code(response) == "company_not_suspended"


@pytest.mark.django_db
def test_reactivate_restores_access(make_user, make_company, auth_client):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Lambda LLC", slug="lambda-llc")
    client = fx.platform_client(admin)

    client.post(suspend_url(company), {"reason": "қарз"}, format="json")
    assert tenant_client(auth_client, owner, company).get(TENANT_URL).status_code == 403

    response = client.post(reactivate_url(company), {"reason": "пардохт шуд"}, format="json")
    assert response.status_code == 201
    company.refresh_from_db()
    assert company.status == Company.Status.ACTIVE
    assert tenant_client(auth_client, owner, company).get(TENANT_URL).status_code == 200

    event = AuditEvent.objects.filter(action="platform.company_reactivated").first()
    assert event is not None and event.severity == AuditEvent.Severity.CRITICAL


@pytest.mark.django_db
def test_suspend_reactivate_cycle_is_predictable(make_user, make_company):
    """Ду давраи пурра → чор сатри таърих бо тартиби дуруст."""
    admin, _m = fx.make_platform_user(make_user)
    company, _owner, _membership = make_company(name="Mu LLC", slug="mu-llc")
    client = fx.platform_client(admin)

    for index in range(2):
        assert (
            client.post(
                suspend_url(company), {"reason": f"давра {index}"}, format="json"
            ).status_code
            == 201
        )
        assert (
            client.post(
                reactivate_url(company), {"reason": f"барқарор {index}"}, format="json"
            ).status_code
            == 201
        )

    actions = list(
        CompanySuspension.objects.filter(company=company)
        .order_by("created_at")
        .values_list("action", flat=True)
    )
    assert actions == ["suspended", "reactivated", "suspended", "reactivated"]


# =============================================================================
# 4. Нақш: `support` боздошта наметавонад
# =============================================================================
@pytest.mark.security
@pytest.mark.django_db
def test_support_role_cannot_suspend(make_user, make_company):
    user, _m = fx.make_platform_user(make_user, role=PlatformRole.SUPPORT)
    company, _owner, _membership = make_company(name="Nu LLC", slug="nu-llc")

    response = fx.platform_client(user).post(
        suspend_url(company), {"reason": "кӯшиши бе ҳақ"}, format="json"
    )
    assert response.status_code == 403
    assert fx.error_code(response) == "platform_access_denied"
    company.refresh_from_db()
    assert company.status == Company.Status.ACTIVE


@pytest.mark.security
@pytest.mark.django_db
def test_billing_role_cannot_suspend(make_user, make_company):
    user, _m = fx.make_platform_user(make_user, role=PlatformRole.BILLING)
    company, _owner, _membership = make_company(name="Xi LLC", slug="xi-llc")

    response = fx.platform_client(user).post(
        suspend_url(company), {"reason": "кӯшиши бе ҳақ"}, format="json"
    )
    assert response.status_code == 403
