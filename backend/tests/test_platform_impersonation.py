"""Phase 11.17 — сессияи дастгирӣ (impersonation), §19.

Тестҳо се сарҳадро месанҷанд:

* **кушодан** — сабаб ҳатмӣ, TTL ≤ 60 дақиқа, ҳадафи нораво рад мешавад;
* **токен** — ``user_id`` ҳадаф аст, ``act_sub`` super admin, ``impersonated``;
* **истифода** — read-only, амалҳои манъшуда, мӯҳлат ва бастани сессия.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.audit.models import AuditEvent
from apps.platform_admin.constants import (
    CLAIM_ACT_SUB,
    CLAIM_IMPERSONATED,
    CLAIM_SUPPORT_SESSION_ID,
    PlatformPermission,
    PlatformRole,
)
from apps.platform_admin.cookies_platform import SUPPORT_REFRESH_COOKIE
from apps.platform_admin.models import PlatformMembership, SupportSession
from tests import test_platform_admin as fx

SESSIONS_URL = "/api/v1/platform/support-sessions/"
TENANT_READ_URL = "/api/v1/companies/current/"
TENANT_WRITE_URL = "/api/v1/projects/"
PASSWORD_URL = "/api/v1/auth/password/change/"
PLATFORM_DASHBOARD_URL = "/api/v1/platform/dashboard/"


def bearer(access: str) -> APIClient:
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


def open_session(admin, company, target, **overrides):
    payload = {
        "company": str(company.pk),
        "target_user": str(target.pk),
        "reason": "тикети #1234 — муштарӣ хатои ҳисоб дорад",
    }
    payload.update(overrides)
    return fx.platform_client(admin).post(SESSIONS_URL, payload, format="json")


# =============================================================================
# 1. Кушодан: сабаб ва мӯҳлат
# =============================================================================
@pytest.mark.django_db
def test_reason_is_required(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Omicron LLC", slug="omicron-llc")

    response = open_session(admin, company, owner, reason="   ")
    assert response.status_code == 422
    assert response.json()["error"]["details"]["field"] == "reason"
    assert SupportSession.objects.count() == 0


@pytest.mark.django_db
def test_ttl_above_sixty_minutes_is_rejected(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Pi LLC", slug="pi-llc")

    response = open_session(admin, company, owner, ttl_minutes=61)
    assert response.status_code == 422
    details = response.json()["error"]["details"]
    assert details["reason"] == "ttl_out_of_range"
    assert details["max_ttl_minutes"] == 60
    assert SupportSession.objects.count() == 0


@pytest.mark.django_db
def test_ttl_at_the_limit_is_accepted(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Rho LLC", slug="rho-llc")

    response = open_session(admin, company, owner, ttl_minutes=60)
    assert response.status_code == 201, response.json()
    session = SupportSession.objects.get()
    assert session.expires_at > timezone.now()


@pytest.mark.security
@pytest.mark.django_db
def test_cannot_impersonate_platform_staff(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Sigma LLC", slug="sigma-llc")
    PlatformMembership.objects.create(user=owner, role=PlatformRole.SUPPORT)

    response = open_session(admin, company, owner)
    assert response.status_code == 403
    assert response.json()["error"]["details"]["reason"] == "target_is_platform_staff"


@pytest.mark.security
@pytest.mark.django_db
def test_write_session_requires_impersonate_write(make_user, make_company):
    """``support`` сессияи НАВИШТАНӢ кушода наметавонад."""
    user, _m = fx.make_platform_user(make_user, role=PlatformRole.SUPPORT)
    company, owner, _membership = make_company(name="Tau LLC", slug="tau-llc")

    response = open_session(user, company, owner, read_only=False)
    assert response.status_code == 403
    details = response.json()["error"]["details"]
    assert details["required_permission"] == PlatformPermission.IMPERSONATE_WRITE


@pytest.mark.security
@pytest.mark.django_db
def test_billing_role_cannot_open_session(make_user, make_company):
    user, _m = fx.make_platform_user(make_user, role=PlatformRole.BILLING)
    company, owner, _membership = make_company(name="Upsilon LLC", slug="upsilon-llc")

    response = open_session(user, company, owner)
    assert response.status_code == 403
    assert fx.error_code(response) == "platform_access_denied"


# =============================================================================
# 2. Токен: ҳадаф + actor
# =============================================================================
@pytest.mark.django_db
def test_token_carries_target_user_and_actor(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Phi LLC", slug="phi-llc")

    response = open_session(admin, company, owner)
    assert response.status_code == 201, response.json()
    body = response.json()

    token = AccessToken(body["access"])
    assert str(token["user_id"]) == str(owner.pk)
    assert token[CLAIM_ACT_SUB] == str(admin.pk)
    assert token[CLAIM_IMPERSONATED] is True
    assert token[CLAIM_SUPPORT_SESSION_ID] == body["session"]["id"]
    assert str(token["company_id"]) == str(company.pk)

    # Cookie-и ҷудогонаи сессияи дастгирӣ бо роҳи `/api/v1/platform/`.
    cookie = response.cookies[SUPPORT_REFRESH_COOKIE]
    assert cookie["path"] == "/api/v1/platform/"
    assert cookie["httponly"]


@pytest.mark.django_db
def test_impersonated_token_reads_target_company(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Chi LLC", slug="chi-llc")

    access = open_session(admin, company, owner).json()["access"]
    response = bearer(access).get(TENANT_READ_URL)
    assert response.status_code == 200
    assert response.json()["slug"] == "chi-llc"


# =============================================================================
# 3. READ-ONLY ва амалҳои манъшуда
# =============================================================================
@pytest.mark.security
@pytest.mark.django_db
@pytest.mark.parametrize("method", ["post", "patch", "delete"])
def test_read_only_session_blocks_every_write(make_user, make_company, method):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Psi LLC", slug="psi-llc")
    access = open_session(admin, company, owner).json()["access"]

    client = bearer(access)
    response = getattr(client, method)(TENANT_WRITE_URL, {}, format="json")
    assert response.status_code == 403
    assert fx.error_code(response) == "impersonation_read_only"


@pytest.mark.security
@pytest.mark.django_db
def test_write_session_still_blocks_restricted_actions(make_user, make_company):
    """Ҳатто бо ``read_only=False`` тағйири парол манъ аст."""
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Omega LLC", slug="omega-llc")

    access = open_session(admin, company, owner, read_only=False).json()["access"]
    response = bearer(access).post(
        PASSWORD_URL, {"old_password": "x", "new_password": "y"}, format="json"
    )
    assert response.status_code == 403
    assert fx.error_code(response) == "support_session_restricted"


@pytest.mark.security
@pytest.mark.django_db
def test_impersonated_token_cannot_reach_platform_panel(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Alpha2 LLC", slug="alpha2-llc")

    access = open_session(admin, company, owner).json()["access"]
    response = bearer(access).get(PLATFORM_DASHBOARD_URL)
    assert response.status_code == 403
    assert fx.error_code(response) == "support_session_restricted"


@pytest.mark.django_db
def test_write_session_allows_ordinary_write(make_user, make_company):
    """Сессияи навиштанӣ бояд воқеан навишта тавонад — вагарна маъно надорад."""
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Beta2 LLC", slug="beta2-llc")

    access = open_session(admin, company, owner, read_only=False).json()["access"]
    response = bearer(access).post(
        TENANT_WRITE_URL, {"name": "Лоиҳаи нав", "code": "P-001"}, format="json"
    )
    # Дарвозаи impersonation ин дархостро НАМЕБАНДАД; натиҷа аз худи
    # ``ProjectViewSet`` вобаста аст (201 ё 400-и валидатсия), вале ҳеҷ гоҳ
    # ``impersonation_read_only`` нест.
    assert response.status_code != 403
    if response.status_code >= 400:
        assert fx.error_code(response) != "impersonation_read_only"


# =============================================================================
# 4. Мӯҳлат ва бастани сессия
# =============================================================================
@pytest.mark.security
@pytest.mark.django_db
def test_expired_session_returns_401(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Gamma2 LLC", slug="gamma2-llc")
    access = open_session(admin, company, owner).json()["access"]

    SupportSession.objects.update(expires_at=timezone.now() - timedelta(minutes=1))
    response = bearer(access).get(TENANT_READ_URL)
    assert response.status_code == 401
    assert fx.error_code(response) == "impersonation_session_expired"


@pytest.mark.security
@pytest.mark.django_db
def test_end_closes_session_and_kills_token(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Delta2 LLC", slug="delta2-llc")
    created = open_session(admin, company, owner).json()
    access = created["access"]
    session_id = created["session"]["id"]

    assert bearer(access).get(TENANT_READ_URL).status_code == 200

    ended = fx.platform_client(admin).post(f"{SESSIONS_URL}{session_id}/end/", {}, format="json")
    assert ended.status_code == 200
    assert ended.json()["revoked_at"] is not None
    assert ended.json()["is_live"] is False

    # Токен дигар кор намекунад — ду қулф: ``UserSession`` ва ``SupportSession``.
    assert bearer(access).get(TENANT_READ_URL).status_code == 401

    # Такрори `end` бехатар аст.
    assert (
        fx.platform_client(admin)
        .post(f"{SESSIONS_URL}{session_id}/end/", {}, format="json")
        .status_code
        == 200
    )


@pytest.mark.django_db
def test_session_list_and_filters(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Epsilon2 LLC", slug="epsilon2-llc")
    open_session(admin, company, owner)

    client = fx.platform_client(admin)
    rows = client.get(SESSIONS_URL, {"live": "true"}).json()["results"]
    assert len(rows) == 1
    assert rows[0]["read_only"] is True
    assert rows[0]["company_id"] == str(company.pk)

    other = client.get(SESSIONS_URL, {"company": "00000000-0000-0000-0000-000000000000"}).json()
    assert other["results"] == []


# =============================================================================
# 5. Аудит
# =============================================================================
@pytest.mark.django_db
def test_start_and_end_are_audited_as_critical(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Zeta2 LLC", slug="zeta2-llc")
    created = open_session(admin, company, owner).json()

    started = AuditEvent.objects.get(action="platform.impersonation_started")
    assert started.severity == AuditEvent.Severity.CRITICAL
    assert started.source == "impersonation"
    assert started.metadata["acting_user_id"] == str(admin.pk)
    assert started.metadata["support_session_id"] == created["session"]["id"]
    assert started.company_id == company.pk

    fx.platform_client(admin).post(
        f"{SESSIONS_URL}{created['session']['id']}/end/", {}, format="json"
    )
    ended = AuditEvent.objects.get(action="platform.impersonation_ended")
    assert ended.severity == AuditEvent.Severity.CRITICAL
    assert ended.source == "impersonation"
    assert ended.metadata["support_session_id"] == created["session"]["id"]


@pytest.mark.security
@pytest.mark.django_db
def test_refresh_rotation_keeps_impersonation_claims(make_user, make_company):
    """Ротатсия набояд токени дастгириро ба токени ОДДӢ табдил диҳад.

    Бе ин ҳимоя як дархости ``/auth/refresh/`` тамоми дарвозаи read-only-ро
    хомӯш мекард ва оператор дастрасии пурраи ҳисоби бегонаро мегирифт.
    """
    from apps.authentication import services as auth_services

    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Eta2 LLC", slug="eta2-llc")
    created = open_session(admin, company, owner).json()

    new_access, _new_refresh = auth_services.rotate_refresh(created["refresh"])
    token = AccessToken(new_access)
    assert token[CLAIM_IMPERSONATED] is True
    assert token[CLAIM_ACT_SUB] == str(admin.pk)
    assert token[CLAIM_SUPPORT_SESSION_ID] == created["session"]["id"]

    response = bearer(new_access).post(TENANT_WRITE_URL, {}, format="json")
    assert response.status_code == 403
    assert fx.error_code(response) == "impersonation_read_only"


# =============================================================================
# 5. `select-company` набояд роҳи гурез аз сессияи дастгирӣ бошад (Phase 18)
# =============================================================================
# Камбудӣ: ``select_company`` токени НАВро бо ``AccessToken.for_user(user)``
# месохт ва танҳо ``company_id``/``session_id``/``family_id``-ро мекӯчонд.
# Claim-ҳои ``impersonated``/``act_sub``/``support_session_id`` мепариданд —
# яъне як дархост токени сессияи дастгириро ба токени ОДДИИ корбари ҳадаф
# табдил медод ва пас аз он ҳам ``enforce_impersonation_guard``, ҳам
# ``BlocksImpersonatedWrites`` хомӯш мешуданд (ҳарду аз ҳамон claim оғоз
# мешаванд). Ҳамла танҳо аз сессияи НАВИШТАНӢ кор мекард: дар сессияи
# read-only худи ``POST /auth/select-company/`` аллакай баста аст.
SELECT_COMPANY_URL = "/api/v1/auth/select-company/"
TOTP_SETUP_URL = "/api/v1/auth/2fa/setup/"


@pytest.mark.security
@pytest.mark.django_db
def test_write_session_cannot_swap_its_token_via_select_company(make_user, make_company):
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Theta2 LLC", slug="theta2-llc")
    access = open_session(admin, company, owner, read_only=False).json()["access"]

    # A — то ҳамла амали маҳдуд баста аст.
    blocked = bearer(access).post(TOTP_SETUP_URL, {}, format="json")
    assert blocked.status_code == 403
    assert fx.error_code(blocked) == "support_session_restricted"

    # B — маҳз ин ҷо токени «тоза» гирифта мешуд.
    swap = bearer(access).post(SELECT_COMPANY_URL, {"company_id": str(company.pk)}, format="json")
    assert swap.status_code == 403
    assert fx.error_code(swap) == "support_session_restricted"
    assert "access" not in swap.json()

    # C — токени аввала ҳамоно маҳдуд аст (ҳеҷ токени нав пайдо нашуд).
    still_blocked = bearer(access).post(TOTP_SETUP_URL, {}, format="json")
    assert still_blocked.status_code == 403
    assert fx.error_code(still_blocked) == "support_session_restricted"


@pytest.mark.security
@pytest.mark.django_db
def test_read_only_session_still_fails_before_the_new_check(make_user, make_company):
    """Регрессия: сессияи read-only ҳамон коди пештараи худро мегирад."""
    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Iota2 LLC", slug="iota2-llc")
    access = open_session(admin, company, owner).json()["access"]

    response = bearer(access).post(
        SELECT_COMPANY_URL, {"company_id": str(company.pk)}, format="json"
    )
    assert response.status_code == 403
    assert fx.error_code(response) == "impersonation_read_only"


@pytest.mark.django_db
def test_ordinary_user_select_company_is_untouched(make_user, make_company, auth_client):
    """Ҷараёни МУҚАРРАРӢ бе impersonation набояд шиканад."""
    company, owner, _membership = make_company(name="Kappa2 LLC", slug="kappa2-llc")

    response = auth_client(owner).post(
        SELECT_COMPANY_URL, {"company_id": str(company.pk)}, format="json"
    )
    assert response.status_code == 200, response.json()
    token = AccessToken(response.json()["access"])
    assert str(token["company_id"]) == str(company.pk)
    assert CLAIM_IMPERSONATED not in token.payload


# =============================================================================
# 7. Ҷудоии сессияи impersonation аз сессияи АСЛИИ платформа
# =============================================================================
# Ду ваъдаи ҷудо, ки то ин мавҷ ҳеҷ тест онҳоро нигоҳ намедошт:
#   * бастани сессияи дастгирӣ ТАНҲО токени ҳамон сессияро мекушад;
#   * сессияи оператори дигарро танҳо соҳиб ё `super_admin` мебандад.
@pytest.mark.security
@pytest.mark.django_db
def test_ending_a_session_never_touches_the_operator_platform_token(make_user, make_company):
    """Оператор пас аз бастани сессия дар панели платформа МЕМОНАД.

    `end_support_session` сатри `UserSession`-и токени impersonation-ро бекор
    мекунад ва он ба корбари ҲАДАФ тааллуқ дорад — `issue_tokens` барои ҳар
    даъват сатри НАВ месозад. Ин тест ҳамон ваъдаро мехкӯб мекунад: агар рӯзе
    касе ба ҷои `session.user_session` ҳамаи сессияҳои `actor`-ро бекор кунад,
    ҳамин ҷо сурх мешавад.
    """
    from apps.authentication.models import UserSession

    admin, _m = fx.make_platform_user(make_user)
    company, owner, _membership = make_company(name="Lambda2 LLC", slug="lambda2-llc")

    # ЯК клиенти платформа барои тамоми тест — токени он набояд бимирад.
    console = fx.platform_client(admin)
    created = console.post(
        SESSIONS_URL,
        {
            "company": str(company.pk),
            "target_user": str(owner.pk),
            "reason": "тикети #4242 — санҷиши ҷудоии сессия",
        },
        format="json",
    ).json()
    session_id = created["session"]["id"]

    assert console.post(f"{SESSIONS_URL}{session_id}/end/", {}, format="json").status_code == 200

    # 1. Токени КОНСОЛи оператор ҳамоно кор мекунад.
    assert console.get(PLATFORM_DASHBOARD_URL).status_code == 200
    # 2. Ҳеҷ сессияи худи оператор бекор нашуд.
    assert not UserSession.objects.filter(user=admin, revoked_at__isnull=False).exists()
    # 3. Вале маҳз сессияи impersonation бекор ШУД.
    impersonation = SupportSession.objects.get(pk=session_id).user_session
    assert impersonation is not None
    assert impersonation.user_id == owner.pk
    assert impersonation.revoked_at is not None


@pytest.mark.security
@pytest.mark.django_db
def test_operator_cannot_end_another_operators_session(make_user, make_company):
    """`platform.impersonate` ҳақи буридани сессияи ҳамкорро НАМЕДИҲАД."""
    owner_operator, _m1 = fx.make_platform_user(make_user, role=PlatformRole.SUPPORT)
    other_operator, _m2 = fx.make_platform_user(make_user, role=PlatformRole.SUPPORT)
    company, target, _membership = make_company(name="Mu2 LLC", slug="mu2-llc")

    created = open_session(owner_operator, company, target).json()
    session_id = created["session"]["id"]

    response = fx.platform_client(other_operator).post(
        f"{SESSIONS_URL}{session_id}/end/", {}, format="json"
    )

    assert response.status_code == 403
    assert fx.error_code(response) == "permission_denied"
    assert response.json()["error"]["details"]["reason"] == "not_session_owner"
    # Сессия ЗИНДА монд ва токени он кор мекунад.
    assert SupportSession.objects.get(pk=session_id).revoked_at is None
    assert bearer(created["access"]).get(TENANT_READ_URL).status_code == 200


@pytest.mark.security
@pytest.mark.django_db
def test_owner_and_super_admin_can_end_the_session(make_user, make_company):
    """Клапани бехатарӣ: соҳиб ХУДАШ, ва `super_admin` ҳар сессияро мебандад."""
    operator, _m1 = fx.make_platform_user(make_user, role=PlatformRole.SUPPORT)
    admin, _m2 = fx.make_platform_user(make_user, role=PlatformRole.SUPER_ADMIN)
    company, target, _membership = make_company(name="Nu2 LLC", slug="nu2-llc")

    # 1. Соҳиб сессияи ХУДРО мебандад.
    own = open_session(operator, company, target).json()["session"]["id"]
    assert (
        fx.platform_client(operator)
        .post(f"{SESSIONS_URL}{own}/end/", {}, format="json")
        .status_code
        == 200
    )

    # 2. `super_admin` сессияи оператори ДИГАРро мебурад.
    foreign = open_session(operator, company, target).json()["session"]["id"]
    response = fx.platform_client(admin).post(
        f"{SESSIONS_URL}{foreign}/end/", {"reason": "саркаш"}, format="json"
    )
    assert response.status_code == 200
    assert SupportSession.objects.get(pk=foreign).revoked_at is not None

    # Аудит ҷавоби «кӣ буррид?»-ро нигоҳ медорад — `actor` ва `ended_by_id`.
    event = AuditEvent.objects.filter(
        action="platform.impersonation_ended", entity_id=foreign
    ).get()
    assert event.severity == AuditEvent.Severity.CRITICAL
    assert event.actor_id == admin.pk
    assert event.metadata["ended_by_id"] == str(admin.pk)
    assert event.metadata["acting_user_id"] == str(operator.pk)
