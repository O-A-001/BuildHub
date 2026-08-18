"""Phase 9.1 — шахсияти муштарӣ, даъват, вуруд ва дарвозаи портал.

Диққати ин файл ба СЕ чиз аст:

1. **Дарвоза ду тараф дорад.** Корманд ба ``/portal/**`` роҳ надорад; муштарӣ
   ба API-и дохилӣ роҳ надорад. Ҳарду бо ҳамон коди устувор.
2. **Токен якдафъаина аст** ва мӯҳлат дорад.
3. **Сессияи портал аз сессияи корманд ҶУДОСТ** — cookie-и дигар, роҳи дигар.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.authentication.models import UserSession
from apps.common.api.errors import ErrorCode
from apps.crm.models import CRMContact
from apps.memberships.models import Membership, MemberType
from apps.permissions.services import assign_role, create_default_scope
from apps.portal import services_customer
from apps.portal.cookies_portal import PORTAL_CSRF_COOKIE, PORTAL_REFRESH_COOKIE
from apps.portal.models_customer import CustomerInvitation, CustomerProfile, PortalStatus

pytestmark = [pytest.mark.django_db, pytest.mark.security]

CUSTOMERS_URL = "/api/v1/customers/"
PORTAL_LOGIN = "/api/v1/portal/auth/login/"
PORTAL_ACTIVATE = "/api/v1/portal/auth/activate/"
PORTAL_LOGOUT = "/api/v1/portal/auth/logout/"
PORTAL_ME = "/api/v1/portal/me/"
PORTAL_PROPERTIES = "/api/v1/portal/properties/"
CRM_CONTACTS = "/api/v1/crm/contacts/"
PROPERTY_UNITS = "/api/v1/units/"

PASSWORD = "Str0ng-Passw0rd!"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Сатилҳои throttle байни тестҳо тоза мешаванд.

    ``portal_login``/``portal_activate`` ҳадди сахт доранд ва cache-и
    ``locmem`` дар доираи як process зинда мемонад — бе ин fixture тести
    даҳум 429 мегирифт ва нокомӣ ба амнияти воқеӣ ҳеҷ рабте намедошт.
    """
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


def _contact(company, *, email="buyer@example.com", phone="992446006161", name="Алишер Ҷ."):
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Алишер",
        last_name="Ҷӯраев",
        display_name=name,
        email=email,
        primary_phone=phone,
        notes="ёддошти дохилӣ",
        is_blacklisted=False,
    )


def _customer(company, actor, **contact_kwargs):
    contact = _contact(company, **contact_kwargs)
    return services_customer.create_customer(company=company, contact=contact, actor=actor)


def _activate(api, company, customer, actor, *, password=PASSWORD):
    """Даъват + фаъолсозӣ; профили ФАЪОЛро бармегардонад."""
    _invitation, raw = services_customer.invite_customer(customer=customer, actor=actor)
    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": password},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 200, resp.content
    customer.refresh_from_db()
    return customer


def _login(api, company, identifier, password=PASSWORD):
    return api.post(
        PORTAL_LOGIN,
        {"identifier": identifier, "password": password},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )


def _portal_client(api_factory, company, customer):
    """Клиенти аутентификатсияшудаи муштарӣ (Bearer, ҳамчун дигар тестҳо)."""
    from rest_framework.test import APIClient

    from apps.authentication import services as auth_services

    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(customer.user, company=company)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return client


# =============================================================================
# 1. Сохтани муштарӣ ва рақами тағйирнопазир (§98, банди 8)
# =============================================================================
def test_create_customer_allocates_yearless_number(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    assert customer.customer_number == "CUS-000001"
    assert customer.portal_status == PortalStatus.INVITED
    # Танзимоти огоҳинома дар ҳамон транзаксия сохта мешавад.
    assert customer.preference is not None


def test_customer_number_is_immutable(make_company):
    from apps.common import exceptions as err

    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    customer.customer_number = "CUS-999999"
    with pytest.raises(err.ImmutableRecord):
        customer.save()


def test_two_customers_never_share_a_number(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    first = _customer(company, owner, email="a@example.com", phone="992446006161")
    second = _customer(company, owner, email="b@example.com", phone="992446006162")
    assert first.customer_number != second.customer_number
    assert {first.customer_number, second.customer_number} == {"CUS-000001", "CUS-000002"}


def test_duplicate_profile_for_contact_is_conflict(make_company):
    from apps.common import exceptions as err

    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    services_customer.create_customer(company=company, contact=contact, actor=owner)
    with pytest.raises(err.CustomerAlreadyActive):
        services_customer.create_customer(company=company, contact=contact, actor=owner)


def test_contact_from_another_tenant_is_rejected(make_company):
    from apps.common import exceptions as err

    first, owner, _ = make_company("Acme", slug="acme")
    second, _o2, _ = make_company("Beta", slug="beta")
    foreign_contact = _contact(second)
    with pytest.raises(err.CustomerWrongTenant):
        services_customer.create_customer(company=first, contact=foreign_contact, actor=owner)


# =============================================================================
# 2. Даъватнома: якдафъаина ва мӯҳлатдор (§98, бандҳои 3–4)
# =============================================================================
def test_invitation_token_is_single_use(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    _invitation, raw = services_customer.invite_customer(customer=customer, actor=owner)

    first = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert first.status_code == 200, first.content

    second = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert second.status_code == 400
    assert second.json()["error"]["code"] == ErrorCode.CUSTOMER_INVITATION_INVALID


def test_expired_invitation_returns_expired_code(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    invitation, raw = services_customer.invite_customer(customer=customer, actor=owner)
    CustomerInvitation.objects.filter(pk=invitation.pk).update(
        expires_at=timezone.now() - timedelta(minutes=1)
    )
    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 410
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_INVITATION_EXPIRED


def test_new_invitation_revokes_the_previous_one(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    _first, old_token = services_customer.invite_customer(customer=customer, actor=owner)
    _second, new_token = services_customer.invite_customer(customer=customer, actor=owner)

    stale = api.post(
        PORTAL_ACTIVATE,
        {"token": old_token, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert stale.status_code == 400
    assert stale.json()["error"]["code"] == ErrorCode.CUSTOMER_INVITATION_INVALID

    fresh = api.post(
        PORTAL_ACTIVATE,
        {"token": new_token, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert fresh.status_code == 200


def test_raw_token_is_never_persisted(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    invitation, raw = services_customer.invite_customer(customer=customer, actor=owner)
    invitation.refresh_from_db()
    assert raw not in invitation.token_hash
    assert len(invitation.token_hash) == 64


def test_activation_creates_customer_membership(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    assert customer.portal_status == PortalStatus.ACTIVE
    assert customer.user is not None
    membership = customer.membership
    assert membership is not None
    assert membership.member_type == MemberType.CUSTOMER
    assert membership.status == Membership.Status.ACTIVE


# =============================================================================
# 3. Вуруд ва дарвозаи ду-тарафа (§98, бандҳои 5–6)
# =============================================================================
def test_customer_can_login_to_the_portal(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    resp = _login(api, company, customer.contact.email)
    assert resp.status_code == 200, resp.content
    body = resp.json()
    assert body["access"]
    assert body["csrf_token"]
    # ``refresh`` ҲЕҶ ГОҲ дар бадан намеравад — танҳо дар cookie-и HttpOnly.
    assert "refresh" not in body


def test_staff_cannot_login_to_the_portal(api, make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    staff = make_user("staff@example.com", password=PASSWORD)
    _staff(company, staff)
    resp = _login(api, company, "staff@example.com")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_ACCESS_DENIED


@pytest.mark.parametrize("blocked", [PortalStatus.SUSPENDED, PortalStatus.DISABLED])
def test_blocked_customer_cannot_login(api, make_company, blocked):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    services_customer.set_portal_status(
        customer=customer, to_status=blocked, actor=owner, reason="тафтиш"
    )
    resp = _login(api, company, customer.contact.email)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_PORTAL_DISABLED


@pytest.mark.parametrize("blocked", [PortalStatus.SUSPENDED, PortalStatus.DISABLED])
@pytest.mark.parametrize("url", [PORTAL_ME, PORTAL_PROPERTIES])
def test_blocked_customer_is_locked_out_of_every_portal_endpoint(api, make_company, blocked, url):
    """ДУ қабати ҳимоя, ва ҳарду санҷида мешаванд.

    1. Токени МАВҶУДА кор намекунад, зеро сессия бекор шудааст (401) — маҳз
       ин қабат таъхири «то анҷоми мӯҳлати access» -ро аз байн мебарад.
    2. Токени НАВ низ кор намекунад: дарвозаи ``portal_status`` 403
       ``customer_portal_disabled`` медиҳад — яъне ҳатто аз нав додани токен
       дастрасиро барқарор намекунад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    client = _portal_client(api, company, customer)
    assert client.get(url).status_code == 200

    services_customer.set_portal_status(
        customer=customer, to_status=blocked, actor=owner, reason="тафтиш"
    )
    # Қабати 1 — сессияи кӯҳна мурдааст.
    assert client.get(url).status_code == 401

    # Қабати 2 — токени тоза ҳам ба дарвозаи ҳолати портал бармехӯрад.
    fresh = _portal_client(api, company, customer)
    resp = fresh.get(url)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_PORTAL_DISABLED


def test_blocking_revokes_active_sessions(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    _login(api, company, customer.contact.email)
    assert UserSession.objects.filter(user=customer.user, revoked_at__isnull=True).exists()

    services_customer.set_portal_status(
        customer=customer, to_status=PortalStatus.DISABLED, actor=owner, reason="қарз"
    )
    assert not UserSession.objects.filter(user=customer.user, revoked_at__isnull=True).exists()


@pytest.mark.parametrize("url", [PORTAL_ME, PORTAL_PROPERTIES])
def test_staff_is_denied_on_portal_endpoints(make_company, make_user, auth_client, url):
    company, _owner, _ = make_company("Acme", slug="acme")
    staff = make_user("staff@example.com")
    _staff(company, staff)
    resp = auth_client(staff, company).get(url)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_ACCESS_DENIED


@pytest.mark.parametrize("url", [CRM_CONTACTS, PROPERTY_UNITS, CUSTOMERS_URL])
def test_customer_is_denied_on_internal_api(api, make_company, url):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    client = _portal_client(api, company, customer)
    resp = client.get(url)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_ACCESS_DENIED


# =============================================================================
# 4. Cookie-и портал аз cookie-и корманд ҷудост (§98, банди 7)
# =============================================================================
def test_portal_cookies_have_their_own_name_and_path(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    resp = _login(api, company, customer.contact.email)

    assert PORTAL_REFRESH_COOKIE in resp.cookies
    assert PORTAL_CSRF_COOKIE in resp.cookies
    # Cookie-и КОРМАНД дар ҷавоби портал умуман нест.
    assert "bh_refresh" not in resp.cookies
    assert "bh_csrf" not in resp.cookies

    refresh_cookie = resp.cookies[PORTAL_REFRESH_COOKIE]
    assert refresh_cookie["path"] == "/api/v1/portal/auth/"
    assert refresh_cookie["httponly"] is True


def test_the_portal_csrf_cookie_is_readable_from_the_portal_pages(api, make_company):
    """Cookie-и CSRF бояд аз саҳифаи ``/customer/*`` ХОНДА шавад.

    *** КАМБУДИЕ, КИ ИН ТЕСТ ОНРО МЕБАНДАД (QA-и зинда, Phase 18) ***

    Роҳи ин cookie ``/api/v1/portal/`` буд ва тести пешина маҳз ҳамон қиматро
    талаб мекард — яъне гейт хатогиро ҲИМОЯ мекард. Вале double-submit танҳо
    он вақт кор мекунад, ки JS қиматро хонда тавонад: браузер cookie-ро ба
    саҳифаи ``/customer/dashboard`` намедод, ``document.cookie`` холӣ буд,
    ``X-CSRF-Token`` фиристода намешуд ва ҳар refresh ``csrf_token_mismatch``
    мегирифт.

    Барои муштарӣ ин маънои маргро дар ҳар боркунии ПУРРАИ саҳифа дошт: F5,
    истиноди мустақим, bookmark, табаки нав. Навигатсияи дохилии SPA кор
    мекард, бинобар ин камбудӣ дар клики муқаррарӣ ноаён монд.

    Санҷиш ба сатри ``"/"`` баста НАМЕШАВАД, балки ба ҲАМОН чизе, ки муҳим
    аст: роҳи cookie бояд саҳифаи порталро фаро гирад ва cookie бояд барои JS
    хондашаванда бошад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    resp = _login(api, company, customer.contact.email)

    csrf_cookie = resp.cookies[PORTAL_CSRF_COOKIE]
    assert csrf_cookie["httponly"] == "", "JS бояд қиматро хонда тавонад"

    portal_page = "/customer/dashboard"
    cookie_path = csrf_cookie["path"]
    assert portal_page.startswith(cookie_path.rstrip("/") or "/"), (
        f"cookie бо роҳи {cookie_path!r} ба саҳифаи {portal_page!r} намерасад — "
        "double-submit дар ҳар боркунии пурраи саҳифа мешиканад"
    )

    # Ҷудоии сарҳад ба cookie-и REFRESH такя мекунад, на ба CSRF: он ҳамоно
    # HttpOnly ва бо роҳи танги худ мемонад (санҷиши боло). Пас фарох кардани
    # роҳи CSRF марзи корманд/муштариро суст НАМЕКУНАД.
    assert resp.cookies[PORTAL_REFRESH_COOKIE]["path"] == "/api/v1/portal/auth/"


def test_staff_session_survives_a_customer_login(api, make_company, make_user):
    """Вуруди муштарӣ дар ҳамон браузер сессияи кормандро НАМЕКУШАД."""
    from rest_framework.test import APIClient

    company, owner, _ = make_company("Acme", slug="acme")
    staff = make_user("staff@example.com", password=PASSWORD)
    _staff(company, staff)
    customer = _activate(api, company, _customer(company, owner), owner)

    browser = APIClient()
    staff_login = browser.post(
        "/api/v1/auth/login/",
        {"identifier": "staff@example.com", "password": PASSWORD},
        format="json",
    )
    assert staff_login.status_code == 200
    staff_refresh = browser.cookies["bh_refresh"].value

    portal_login = browser.post(
        PORTAL_LOGIN,
        {"identifier": customer.contact.email, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert portal_login.status_code == 200
    # Cookie-и корманд бо ҳамон қимат зинда мондааст.
    assert browser.cookies["bh_refresh"].value == staff_refresh
    assert browser.cookies[PORTAL_REFRESH_COOKIE].value != staff_refresh
    # Ва сессияи кормандӣ ҳанӯз кор мекунад.
    assert UserSession.objects.filter(user=staff, revoked_at__isnull=True).count() == 1


def test_portal_logout_clears_only_portal_cookies(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    client = _portal_client(api, company, customer)
    resp = client.post(PORTAL_LOGOUT, {}, format="json")
    assert resp.status_code == 204
    assert set(resp.cookies) == {PORTAL_REFRESH_COOKIE, PORTAL_CSRF_COOKIE}


# =============================================================================
# 5. ``/portal/me/`` — allowlist-и қатъӣ (§98, банди 10)
# =============================================================================
INTERNAL_KEYS = {
    "notes",
    "assigned_to",
    "is_blacklisted",
    "is_vip",
    "document_reference",
    "created_by",
    "updated_by",
    "contact",
    "contact_id",
    "user",
    "user_id",
    "membership",
    "membership_id",
    "deleted_at",
    "company",
}


def test_portal_me_never_leaks_internal_fields(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    client = _portal_client(api, company, customer)
    body = client.get(PORTAL_ME).json()

    assert body["customer_number"] == customer.customer_number
    assert body["display_name"] == customer.contact.display_name
    leaked = INTERNAL_KEYS & set(body)
    assert not leaked, f"майдони дохилӣ дар ҷавоби портал: {sorted(leaked)}"


def test_portal_me_patch_accepts_only_language_and_notifications(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    client = _portal_client(api, company, customer)

    resp = client.patch(
        PORTAL_ME,
        {
            "preferred_language": "ru",
            "channel_sms": True,
            # Инҳо ҳатто эълон нашудаанд — бесадо партофта мешаванд.
            "portal_status": "disabled",
            "notes": "ман худам менависам",
            "customer_number": "CUS-999999",
        },
        format="json",
    )
    assert resp.status_code == 200, resp.content
    customer.refresh_from_db()
    assert customer.preferred_language == "ru"
    assert customer.portal_status == PortalStatus.ACTIVE
    assert customer.notes == ""
    assert customer.customer_number == "CUS-000001"
    assert services_customer.get_preference(customer).channel_sms is True


# =============================================================================
# 6. Мизи кории корманд: иҷозат, маскинг ва даъват (§98, банди 11)
# =============================================================================
def test_staff_customer_crud_requires_permissions(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    payload = {"contact": str(contact.id)}

    agent = make_user("agent@example.com")
    _staff(company, agent, role="sales_agent")
    denied = auth_client(agent, company).post(CUSTOMERS_URL, payload, format="json")
    assert denied.status_code == 403

    created = auth_client(owner, company).post(CUSTOMERS_URL, payload, format="json")
    assert created.status_code == 201, created.content
    assert created.json()["customer_number"] == "CUS-000001"


def test_pii_is_masked_without_view_sensitive(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)

    manager = make_user("manager@example.com")
    _staff(company, manager, role="sales_manager")
    masked = auth_client(manager, company).get(f"{CUSTOMERS_URL}{customer.id}/").json()
    assert masked["primary_phone"] != customer.contact.primary_phone
    assert "•" in masked["primary_phone"]
    assert masked["email"].startswith("b•••@")

    # ``director`` иҷозати ``customers.view_sensitive`` дорад.
    full = auth_client(owner, company).get(f"{CUSTOMERS_URL}{customer.id}/").json()
    assert full["primary_phone"] == customer.contact.primary_phone
    assert full["email"] == customer.contact.email


def test_invite_endpoint_exposes_token_only_in_dev(make_company, auth_client, settings):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    client = auth_client(owner, company)

    settings.PORTAL_EXPOSE_INVITE_TOKEN = True
    dev = client.post(f"{CUSTOMERS_URL}{customer.id}/invite/", {}, format="json")
    assert dev.status_code == 200, dev.content
    assert dev.json()["activation_token"]
    assert dev.json()["expires_at"]

    settings.PORTAL_EXPOSE_INVITE_TOKEN = False
    prod = client.post(f"{CUSTOMERS_URL}{customer.id}/invite/", {}, format="json")
    assert prod.status_code == 200, prod.content
    body = prod.json()
    assert body["activation_token"] is None
    assert body["activation_url"] is None
    assert body["expires_at"]


def test_status_action_enforces_the_transition_matrix(api, make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    client = auth_client(owner, company)
    url = f"{CUSTOMERS_URL}{customer.id}/status/"

    # ``suspended`` БЕ сабаб қабул намешавад.
    no_reason = client.post(
        url,
        {"to_status": PortalStatus.SUSPENDED, "expected_version": customer.row_version},
        format="json",
    )
    assert no_reason.status_code == 400

    ok = client.post(
        url,
        {
            "to_status": PortalStatus.SUSPENDED,
            "reason": "қарзи кушода",
            "expected_version": customer.row_version,
        },
        format="json",
    )
    assert ok.status_code == 200, ok.content
    customer.refresh_from_db()
    assert customer.portal_status == PortalStatus.SUSPENDED

    # ``archived`` -> ҳеҷ ҷо; аввал ба он мерасонем.
    archived = client.post(
        url,
        {
            "to_status": PortalStatus.ARCHIVED,
            "reason": "муомила хотима",
            "expected_version": customer.row_version,
        },
        format="json",
    )
    assert archived.status_code == 200, archived.content
    customer.refresh_from_db()
    assert customer.portal_status == PortalStatus.ARCHIVED
    blocked = client.post(
        url,
        {
            "to_status": PortalStatus.ACTIVE,
            "reason": "аз нав",
            "expected_version": customer.row_version,
        },
        format="json",
    )
    assert blocked.status_code == 409


def test_status_action_requires_expected_version(api, make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    resp = auth_client(owner, company).post(
        f"{CUSTOMERS_URL}{customer.id}/status/",
        {"to_status": PortalStatus.DISABLED, "reason": "тест"},
        format="json",
    )
    assert resp.status_code == 400


# =============================================================================
# 7. Изолятсияи tenant (§98, банди 2)
# =============================================================================
def test_cross_tenant_customer_is_not_found(make_company, auth_client):
    first, owner_a, _ = make_company("Acme", slug="acme")
    second, owner_b, _ = make_company("Beta", slug="beta")
    foreign = _customer(second, owner_b)

    resp = auth_client(owner_a, first).get(f"{CUSTOMERS_URL}{foreign.id}/")
    assert resp.status_code == 404


def test_customer_numbers_restart_per_tenant(make_company):
    first, owner_a, _ = make_company("Acme", slug="acme")
    second, owner_b, _ = make_company("Beta", slug="beta")
    assert _customer(first, owner_a).customer_number == "CUS-000001"
    assert _customer(second, owner_b).customer_number == "CUS-000001"


def test_activation_token_of_another_tenant_is_invalid(api, make_company):
    """Токен бо ширкати НОДУРУСТ кор намекунад — ``for_company`` дар service."""
    first, owner_a, _ = make_company("Acme", slug="acme")
    second, _owner_b, _ = make_company("Beta", slug="beta")
    customer = _customer(first, owner_a)
    _invitation, raw = services_customer.invite_customer(customer=customer, actor=owner_a)

    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(second.id),
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_INVITATION_INVALID


def test_profile_is_scoped_to_the_company_of_the_request(api, make_company, make_user):
    """Ҳамон корбар дар ду ширкат — ҳар ширкат профили ХУДРО мебинад."""
    first, owner_a, _ = make_company("Acme", slug="acme")
    second, owner_b, _ = make_company("Beta", slug="beta")

    customer_a = _activate(api, first, _customer(first, owner_a), owner_a)
    contact_b = _contact(second)
    customer_b = services_customer.create_customer(company=second, contact=contact_b, actor=owner_b)
    customer_b = _activate(api, second, customer_b, owner_b)

    assert customer_a.user_id == customer_b.user_id
    assert customer_a.customer_number == customer_b.customer_number == "CUS-000001"

    client_a = _portal_client(api, first, customer_a)
    assert client_a.get(PORTAL_ME).json()["customer_number"] == "CUS-000001"
    assert CustomerProfile.objects.for_company(first).count() == 1
    assert CustomerProfile.objects.for_company(second).count() == 1
