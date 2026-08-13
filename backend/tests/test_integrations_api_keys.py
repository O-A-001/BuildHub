"""Phase 12 W0-A — калидҳои API, доираҳо ва сарҳади берунии ``/api/ext/v1/``.

Ин файл сарҳадҳои ҚАРОРДОДро месанҷад:

* сирр як бор берун меравад ва дар база ҳеҷ гоҳ хом намемонад;
* эътимоднома чӣ гуна рад мешавад (се коди ҷудои 401);
* доира fail-CLOSED аст — view-и бе эълон РАД мешавад;
* изолятсияи tenant дар сарҳади берунӣ 404 медиҳад, на 403;
* ҳадди план ва throttle ҳарду кор мекунанд;
* калид дар log/ҷавоб/audit намеояд;
* 【§W2-C】калид ҳеҷ гоҳ аз узвияти худ ПУРҚУВВАТТАР намешавад — на ҳангоми
  сохтан, на пас аз кӯтоҳ шудани нақш.
"""

from __future__ import annotations

import datetime as dt
import json
import logging

import pytest
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.common.throttling import API_SCOPES_THROTTLE, check_throttle_scopes
from apps.integrations import services_api_key as key_services
from apps.integrations.models import ApiKey, ApiKeyStatus
from apps.integrations.permissions_api import HasApiKeyScope
from apps.integrations.scope_registry import (
    API_SCOPE_CODES,
    API_SCOPES,
    ApiScope,
    required_permissions_for,
)
from apps.memberships.models import Membership
from apps.permissions.constants import ALL_CODES
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import create_default_scope
from apps.projects.models import Project
from apps.subscriptions.limit_registry import Limit
from apps.subscriptions.models import Subscription
from apps.subscriptions.models_usage import CompanyUsage

API_KEYS_URL = "/api/v1/integrations/api-keys/"
SCOPES_URL = "/api/v1/integrations/scopes/"
EXT_PROJECTS_URL = "/api/ext/v1/projects/"

#: Ҳамаи 11 коди Phase 12 бо статуси интизорӣ (§W0-A).
INTEGRATION_ERROR_CODES: dict[str, int] = {
    "api_key_not_found": 404,
    "api_key_invalid": 401,
    "api_key_expired": 401,
    "api_key_revoked": 401,
    "api_scope_denied": 403,
    "api_scope_unknown": 422,
    "api_rate_limit_exceeded": 429,
    "integration_not_found": 404,
    "integration_disabled": 422,
    "integration_wrong_tenant": 403,
    "integration_stale_version": 409,
}


# =============================================================================
# Fixtures
# =============================================================================
@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Сатилҳои throttle байни тестҳо ҳеҷ гоҳ мерос намемонанд."""
    cache.clear()
    yield
    cache.clear()


def _enable_api_access(company, *, enabled: bool = True) -> None:
    """Обунаи ширкат ба имконияти ``api_access`` баста мешавад.

    ``provision_company`` обунаи trial-и БЕ план месозад ва он ҳеҷ
    entitlement надорад — яъне пешфарз ``api_access`` ХОМӮШ аст. Ин ҷо он
    тавассути override-и обуна кушода мешавад: ҳамон роҳе, ки план барои
    ширкати воқеӣ истифода мебарад, вале бе сохтани каталоги пурраи планҳо.
    """
    subscription = Subscription.objects.get(company=company)
    subscription.entitlements = {"api_access": enabled}
    subscription.save(update_fields=["entitlements", "updated_at"])


@pytest.fixture
def api_company(make_company):
    company, owner, membership = make_company(name="Integrations LLC", slug="integrations-llc")
    _enable_api_access(company)
    return company, owner, membership


@pytest.fixture
def make_key(db):
    def _make(company, membership, *, scopes=None, expires_at=None):
        return key_services.create_api_key(
            company,
            membership,
            name="CI integration",
            scopes=scopes if scopes is not None else [ApiScope.PROJECTS_READ],
            expires_at=expires_at,
        )

    return _make


@pytest.fixture
def key_client(api):
    def _make(raw: str):
        from rest_framework.test import APIClient

        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"ApiKey {raw}")
        return client

    return _make


def _project(company, *, code: str = "P-1", name: str = "Лоиҳа") -> Project:
    return Project.objects.create(company=company, name=name, code=code)


def _rest_framework_with_rate(scope: str, rate: str) -> dict:
    """Нусхаи ``REST_FRAMEWORK`` бо ЯК rate-и ивазшуда.

    ``override_settings`` калиди боло-сатҳиро пурра иваз мекунад, бинобар ин
    dict-и пурра нусхабардорӣ мешавад — вагарна ҳамаи scope-ҳои дигар гум
    мешуданд ва ``check_throttle_scopes`` дар ҳамон тест меафтод.
    """
    from django.conf import settings as django_settings

    config = dict(django_settings.REST_FRAMEWORK)
    config["DEFAULT_THROTTLE_RATES"] = {**config["DEFAULT_THROTTLE_RATES"], scope: rate}
    return config


# =============================================================================
# 1. Сохтани калид: сирр як бор
# =============================================================================
@pytest.mark.django_db
def test_create_returns_secret_once_and_stores_only_hash(api_company, auth_client):
    company, owner, _membership = api_company
    client = auth_client(owner, company)

    response = client.post(
        API_KEYS_URL,
        {"name": "Sync", "scopes": [ApiScope.PROJECTS_READ, ApiScope.CRM_READ]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="key-create-1",
    )
    assert response.status_code == 201, response.data
    raw = response.data["key"]
    assert raw.startswith("bh_live_")
    assert "." in raw

    key = ApiKey.objects.get(company=company)
    # Доира ба тартиби РЕЕСТР меояд, на ба тартиби дархост.
    assert key.scopes == [ApiScope.PROJECTS_READ, ApiScope.CRM_READ]
    # Дар база ҳеҷ гоҳ на сатри хом, на сирр.
    assert key.secret_hash != raw
    assert raw.split(".", 1)[1] not in key.secret_hash
    assert len(key.secret_hash) == 64

    # ХОНИШ сирр НАДОРАД — на дар рӯйхат, на дар тафсилот.
    listed = client.get(API_KEYS_URL)
    assert listed.status_code == 200
    row = listed.data["results"][0]
    assert "key" not in row
    assert row["prefix"] == key.prefix

    detail = client.get(f"{API_KEYS_URL}{key.pk}/")
    assert detail.status_code == 200
    assert "key" not in detail.data


@pytest.mark.django_db
def test_unknown_scope_is_422_with_catalog(api_company, auth_client):
    company, owner, _membership = api_company
    client = auth_client(owner, company)
    response = client.post(
        API_KEYS_URL,
        {"name": "Bad", "scopes": ["crm.read", "totally.unknown"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="key-create-bad",
    )
    assert response.status_code == 422
    body = response.data["error"]
    assert body["code"] == ErrorCode.API_SCOPE_UNKNOWN
    assert body["details"]["unknown"] == ["totally.unknown"]
    assert body["details"]["known"] == list(API_SCOPE_CODES)
    assert not ApiKey.objects.exists()


# =============================================================================
# 2. Аутентификатсия
# =============================================================================
@pytest.mark.django_db
def test_valid_key_authenticates(api_company, make_key, key_client):
    company, _owner, membership = api_company
    _project(company)
    _key, raw = make_key(company, membership)

    response = key_client(raw).get(EXT_PROJECTS_URL)
    assert response.status_code == 200
    # Пагинатсияи КУРСОРӢ ``count`` надорад (§W1-A, ``pagination_ext.py``):
    # ҳар саҳифа як ``COUNT(*)``-и пурра меовард ва барои мизоҷи мошинӣ,
    # ки то ``next=null`` меравад, ин рақам ҳеҷ лозим нест.
    assert len(response.data["results"]) == 1


@pytest.mark.django_db
@pytest.mark.parametrize(
    "mutate,expected_code",
    [
        ("garbage", ErrorCode.API_KEY_INVALID),
        ("wrong_secret", ErrorCode.API_KEY_INVALID),
        ("revoked", ErrorCode.API_KEY_REVOKED),
        ("expired", ErrorCode.API_KEY_EXPIRED),
    ],
)
def test_rejected_keys_return_401_with_precise_code(
    api_company, make_key, key_client, mutate, expected_code
):
    company, _owner, membership = api_company
    key, raw = make_key(company, membership)

    if mutate == "garbage":
        raw = "bh_live_nosuchprefix.nosuchsecret"
    elif mutate == "wrong_secret":
        raw = f"{raw.split('.', 1)[0]}.wrong-secret-value"
    elif mutate == "revoked":
        key_services.revoke_api_key(key, reason="test")
    elif mutate == "expired":
        key.expires_at = timezone.now() - dt.timedelta(minutes=1)
        key.save(update_fields=["expires_at", "updated_at"])

    response = key_client(raw).get(EXT_PROJECTS_URL)
    assert response.status_code == 401
    assert response.data["error"]["code"] == expected_code


@pytest.mark.django_db
def test_api_key_cannot_open_the_internal_boundary(api_company, make_key, key_client):
    """Калид ба ``/api/v1/**`` роҳ НАДОРАД — вагарна доираҳо маъно гум мекунанд.

    Сарҳади дохилӣ ``HasApiKeyScope`` надорад ва танҳо RBAC-и узвиятро
    месанҷад. Агар калид он ҷо кор мекард, як калиди ``crm.read`` ба ҳамаи
    ҳуқуқи корбари созанда мерасид.
    """
    company, _owner, membership = api_company
    _key, raw = make_key(company, membership)
    client = key_client(raw)

    for url in (SCOPES_URL, API_KEYS_URL, "/api/v1/projects/"):
        response = client.get(url)
        assert response.status_code == 401, url
        body = response.data["error"]
        assert body["code"] == ErrorCode.API_KEY_INVALID
        assert body["details"] == {"reason": "external_boundary_only"}


@pytest.mark.django_db
def test_jwt_requests_are_untouched_by_the_api_key_backend(api_company, auth_client):
    """Синфи нав дуюм меистад ва сарлавҳаи ``Bearer``-ро ҳеҷ гоҳ намебинад."""
    company, owner, _membership = api_company
    response = auth_client(owner, company).get(SCOPES_URL)
    assert response.status_code == 200
    assert len(response.data) == len(API_SCOPE_CODES)


@pytest.mark.django_db
def test_last_used_is_recorded_but_not_on_every_request(api_company, make_key, key_client):
    company, _owner, membership = api_company
    key, raw = make_key(company, membership)
    client = key_client(raw)

    client.get(EXT_PROJECTS_URL)
    key.refresh_from_db()
    first = key.last_used_at
    assert first is not None

    # Дархости дуюм дар дохили фосила — навиштани нав НАМЕШАВАД.
    client.get(EXT_PROJECTS_URL)
    key.refresh_from_db()
    assert key.last_used_at == first


# =============================================================================
# 3. Изолятсияи tenant — 404, на 403
# =============================================================================
@pytest.mark.django_db
def test_cross_tenant_object_is_404(api_company, make_company, make_key, key_client):
    company_a, _owner_a, membership_a = api_company
    company_b, _owner_b, _membership_b = make_company(name="Other LLC", slug="other-llc")
    foreign = _project(company_b, code="B-1")
    _key, raw = make_key(company_a, membership_a)

    client = key_client(raw)
    assert client.get(f"{EXT_PROJECTS_URL}{foreign.pk}/").status_code == 404
    listing = client.get(EXT_PROJECTS_URL)
    assert listing.status_code == 200
    assert listing.data["results"] == []


# =============================================================================
# 4. Доира: fail-closed ва рад бо рӯйхати зарурӣ
# =============================================================================
class _ViewWithoutScopes:
    """View-и «фаромӯшшуда» — ``required_scopes`` эълон НАМЕКУНАД."""


@pytest.mark.django_db
def test_view_without_required_scopes_is_denied(rf):
    """FAIL-CLOSED: набудани эълон РАД аст, на иҷозат.

    Ин ҷо худи синфи permission озмуда мешавад ва на як роҳи воқеӣ: view-и
    нодуруст ҳеҷ гоҳ ба URLconf роҳ дода намешавад, вале маҳз ҳамин ҳолати
    «касе эълонро фаромӯш кард» бояд рад шавад.
    """
    request = rf.get("/api/ext/v1/anything/")
    request.auth = {"api_key_id": "abc", "scopes": (ApiScope.PROJECTS_READ,), "company_id": "x"}

    with pytest.raises(err.PermissionDenied) as excinfo:
        HasApiKeyScope().has_permission(request, _ViewWithoutScopes())
    assert excinfo.value.details == {"reason": "required_scopes_not_declared"}


@pytest.mark.django_db
def test_insufficient_scope_returns_403_with_required_scopes(api_company, make_key, key_client):
    company, _owner, membership = api_company
    _project(company)
    _key, raw = make_key(company, membership, scopes=[ApiScope.CRM_READ])

    response = key_client(raw).get(EXT_PROJECTS_URL)
    assert response.status_code == 403
    body = response.data["error"]
    assert body["code"] == ErrorCode.API_SCOPE_DENIED
    assert body["details"]["required_scopes"] == [ApiScope.PROJECTS_READ]
    assert body["details"]["scopes"] == [ApiScope.CRM_READ]


@pytest.mark.django_db
def test_jwt_token_cannot_open_the_external_boundary(api_company, auth_client):
    """Токени мизи корӣ доира надорад — сарҳади берунӣ ӯро қабул намекунад."""
    company, owner, _membership = api_company
    _project(company)
    response = auth_client(owner, company).get(EXT_PROJECTS_URL)
    assert response.status_code == 401
    assert response.data["error"]["code"] == ErrorCode.API_KEY_INVALID


# =============================================================================
# 5. Дарвозаи плани ``api_access``
# =============================================================================
@pytest.mark.django_db
def test_plan_without_api_access_cannot_create_keys(make_company, auth_client):
    company, owner, _membership = make_company(name="No API LLC", slug="no-api-llc")
    _enable_api_access(company, enabled=False)
    response = auth_client(owner, company).post(
        API_KEYS_URL,
        {"name": "Sync", "scopes": [ApiScope.PROJECTS_READ]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="key-create-nofeature",
    )
    assert response.status_code == 403
    assert response.data["error"]["code"] == ErrorCode.FEATURE_NOT_AVAILABLE
    assert response.data["error"]["details"]["upgrade_required"] is True
    assert not ApiKey.objects.exists()


# =============================================================================
# 6. Бекоркунӣ ва ротатсия
# =============================================================================
@pytest.mark.django_db
def test_revoke_kills_the_key(api_company, make_key, key_client, auth_client):
    company, owner, membership = api_company
    _project(company)
    key, raw = make_key(company, membership)
    assert key_client(raw).get(EXT_PROJECTS_URL).status_code == 200

    response = auth_client(owner, company).post(
        f"{API_KEYS_URL}{key.pk}/revoke/", {"reason": "фош шуд"}, format="json"
    )
    assert response.status_code == 200
    assert response.data["status"] == ApiKeyStatus.REVOKED
    assert "key" not in response.data

    assert key_client(raw).get(EXT_PROJECTS_URL).status_code == 401


@pytest.mark.django_db
def test_rotate_issues_a_new_key_and_kills_the_old_one(
    api_company, make_key, key_client, auth_client
):
    company, owner, membership = api_company
    _project(company)
    key, old_raw = make_key(company, membership, scopes=[ApiScope.PROJECTS_READ])

    response = auth_client(owner, company).post(
        f"{API_KEYS_URL}{key.pk}/rotate/", {}, format="json"
    )
    assert response.status_code == 201
    new_raw = response.data["key"]
    assert new_raw != old_raw
    assert response.data["scopes"] == [ApiScope.PROJECTS_READ]
    assert response.data["rotated_from_id"] == str(key.pk)

    assert key_client(new_raw).get(EXT_PROJECTS_URL).status_code == 200
    assert key_client(old_raw).get(EXT_PROJECTS_URL).status_code == 401

    key.refresh_from_db()
    assert key.status == ApiKeyStatus.REVOKED
    assert key.revoke_reason == "rotated"


# =============================================================================
# 7. Throttle
# =============================================================================
@pytest.mark.django_db
def test_external_read_is_throttled_per_key(api_company, make_key, key_client):
    company, _owner, membership = api_company
    _project(company)
    _key, raw = make_key(company, membership)
    client = key_client(raw)

    with override_settings(REST_FRAMEWORK=_rest_framework_with_rate("api_ext_read", "2/min")):
        assert client.get(EXT_PROJECTS_URL).status_code == 200
        second = client.get(EXT_PROJECTS_URL)
        assert second.status_code == 200
        # Сарлавҳаҳои ``RateLimit-*`` барои мизоҷи МОШИНӢ.
        assert second["RateLimit-Limit"] == "2"
        assert second["RateLimit-Remaining"] == "0"
        assert int(second["RateLimit-Reset"]) > 0

        blocked = client.get(EXT_PROJECTS_URL)
        assert blocked.status_code == 429
        assert blocked.data["error"]["code"] == ErrorCode.RATE_LIMITED


# =============================================================================
# 8. Ҳисоби ``api_requests_month``
# =============================================================================
@pytest.mark.django_db
def test_external_requests_are_counted_towards_the_plan(api_company, make_key, key_client):
    company, _owner, membership = api_company
    _project(company)
    _key, raw = make_key(company, membership)

    key_client(raw).get(EXT_PROJECTS_URL)

    usage = CompanyUsage.objects.get(company=company, metric=Limit.API_REQUESTS_MONTH)
    assert usage.value >= 1


@pytest.mark.django_db
def test_monthly_quota_returns_429_with_a_dedicated_code(api_company, make_key, key_client):
    company, _owner, membership = api_company
    _project(company)
    _key, raw = make_key(company, membership)

    subscription = Subscription.objects.get(company=company)
    subscription.limits = {Limit.API_REQUESTS_MONTH: 1}
    subscription.save(update_fields=["limits", "updated_at"])
    CompanyUsage.objects.update_or_create(
        company=company,
        metric=Limit.API_REQUESTS_MONTH,
        defaults={"value": 5, "computed_at": timezone.now()},
    )

    response = key_client(raw).get(EXT_PROJECTS_URL)
    assert response.status_code == 429
    body = response.data["error"]
    assert body["code"] == ErrorCode.API_RATE_LIMIT_EXCEEDED
    assert body["details"]["resource"] == Limit.API_REQUESTS_MONTH
    assert body["details"]["upgrade_required"] is True


# =============================================================================
# 9. Калид дар ҳеҷ ҷо намемонад
# =============================================================================
@pytest.mark.django_db
def test_api_key_never_leaks_into_logs_or_audit(api_company, auth_client, key_client, caplog):
    company, owner, _membership = api_company
    _project(company)
    client = auth_client(owner, company)

    with caplog.at_level(logging.DEBUG):
        created = client.post(
            API_KEYS_URL,
            {"name": "Leaky", "scopes": [ApiScope.PROJECTS_READ]},
            format="json",
            HTTP_IDEMPOTENCY_KEY="key-create-leak",
        )
        assert created.status_code == 201
        raw = created.data["key"]
        secret = raw.split(".", 1)[1]
        key_client(raw).get(EXT_PROJECTS_URL)
        # Дархости нодуруст низ набояд эътимодномаро ба log барорад.
        key_client("bh_live_zzz.zzz").get(EXT_PROJECTS_URL)

    logged = "\n".join(record.getMessage() for record in caplog.records)
    assert raw not in logged
    assert secret not in logged

    audit_blob = json.dumps(
        list(
            AuditEvent.objects.filter(company=company).values(
                "action", "new_values", "old_values", "metadata", "entity_label"
            )
        ),
        default=str,
    )
    assert raw not in audit_blob
    assert secret not in audit_blob
    # Префикс қасдан ҲАСТ — ӯ қисми ошкори калид ва ягона нахи таҳқиқот аст.
    assert "integration.api_key.create" in audit_blob

    # Идемпотентӣ низ сирри кӯҳнаро дубора берун намедиҳад: сатри нав сохта
    # намешавад ва ҷавоби нигоҳдошташуда бо ҳамон калид бармегардад.
    assert ApiKey.objects.filter(company=company).count() == 1


# =============================================================================
# 10. Реестри хатоҳо — 11 код дар СЕ ҷой
# =============================================================================
def test_integration_error_codes_registered():
    assert len(INTEGRATION_ERROR_CODES) == 11
    for code, status in INTEGRATION_ERROR_CODES.items():
        attribute = code.upper()
        assert hasattr(ErrorCode, attribute), f"ErrorCode.{attribute} нест"
        assert getattr(ErrorCode, attribute) == code
        assert DEFAULT_HTTP_STATUS[code] == status, code


def test_integration_error_codes_have_exception_classes():
    """Ҳар код дақиқан ЯК синф дорад — сервис ``AppError``-и хом намесозад."""
    for code, status in INTEGRATION_ERROR_CODES.items():
        classes = [
            obj
            for obj in vars(err).values()
            if isinstance(obj, type) and issubclass(obj, err.AppError) and obj.code == code
        ]
        assert len(classes) == 1, f"барои {code} дақиқан як синф лозим аст"
        assert classes[0]().http_status == status, code


def test_existing_error_anchors_untouched():
    """Регресси Phase 9/10/11: блоки нав анкерҳои пешинро наҷунбонад."""
    assert DEFAULT_HTTP_STATUS[ErrorCode.PLAN_FEATURE_UNKNOWN] == 422
    assert DEFAULT_HTTP_STATUS[ErrorCode.USAGE_WINDOW_INVALID] == 422
    assert DEFAULT_HTTP_STATUS[ErrorCode.EXECUTIVE_SAVED_VIEW_NOT_FOUND] == 404
    assert DEFAULT_HTTP_STATUS[ErrorCode.VALIDATION_ERROR] == 400


# =============================================================================
# 11. Реестрҳо ва танзимот
# =============================================================================
def test_scope_registry_shape():
    # 12, на 13: ``documents.read`` дар §W1-A ҳазф шуд — дар Phase 12 ягон
    # endpoint-и ҳуҷҷат вуҷуд надорад ва scope-и фурӯхташудаи холӣ дурӯғи UI
    # аст (ниг. шарҳро дар ``scope_registry.ApiScope``).
    assert len(API_SCOPE_CODES) == 12
    assert len(set(API_SCOPE_CODES)) == 12
    for code, definition in API_SCOPES.items():
        assert definition.code == code
        assert definition.name_key == f"integrations.scopes.{code}.name"
        assert definition.description_key == f"integrations.scopes.{code}.description"
        assert code.split(".")[-1] in ("read", "write", "manage")
    # ``write=True`` танҳо барои доираҳои НАВИШТАН.
    writable = sorted(code for code, d in API_SCOPES.items() if d.write)
    assert writable == [ApiScope.CRM_WRITE, ApiScope.WEBHOOKS_MANAGE]


def test_new_throttle_scopes_are_configured():
    """``check_throttle_scopes`` тоза — ҳар scope-и нав rate дорад."""
    assert check_throttle_scopes() == []
    from rest_framework.settings import api_settings

    rates = api_settings.DEFAULT_THROTTLE_RATES
    for scope in API_SCOPES_THROTTLE:
        assert rates.get(scope), scope


# =============================================================================
# 12. §W2-C — калид аз узвияти худ пурқувваттар намешавад
# =============================================================================
#
# Нуқси аслӣ: ``create_api_key`` танҳо плани ``api_access`` ва дурустии номи
# scope-ро месанҷид, ва ``HasApiKeyScope`` ``authz``-ро умуман даъват намекард.
# Натиҷа — коргари фурӯши бе ``finance.view`` калиди ``finance.read`` месохт ва
# тамоми молияи ширкатро мехонд.
#
# Ду дарвоза озмуда мешаванд ва ДУЮМӢ муҳимтар аст: нақш метавонад ПАС аз
# сохтани калид кӯтоҳ шавад ва он гоҳ санҷиши лаҳзаи сохтан ҳеҷ чизро
# муҳофизат намекунад.

EXT_CONTACTS_URL = "/api/ext/v1/crm/contacts/"

#: Ҳадди ақали кори бо саҳифаи «Интегратсия» — бе он корбар ҳатто ба
#: ``POST /api-keys/`` намерасад ва тест ба ҷои ``422`` ``403``-и RBAC-и
#: view-ро мегирифт.
_KEY_ADMIN_CODES: tuple[str, ...] = ("integration.view", "integration.manage_api_keys")


def _limited_membership(company, user, codes, *, role_code="ext-limited"):
    """Узвият бо нақши ФАРМОИШИИ ширкат ва маҳз ҳамин кодҳо.

    Шаблони системавӣ (``sales_agent`` ва ғ.) қасдан истифода намешавад:
    рӯйхати он метавонад бо ҳар мавҷ иваз шавад ва он гоҳ тест на дарвозаро,
    балки таркиби шаблонро месанҷид. Нақши фармоишӣ маҷмӯи ДАҚИҚ медиҳад.
    """
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(
        company=company, code=role_code, name="Limited", is_system=False, is_custom=True
    )
    RolePermission.objects.bulk_create(
        [
            RolePermission(role=role, permission=permission)
            for permission in Permission.objects.filter(code__in=list(codes))
        ]
    )
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


def _drop_permission(company, code: str) -> None:
    """Иҷозатро аз нақши фармоишии ширкат мегирад (нақш кӯтоҳ мешавад)."""
    deleted, _ = RolePermission.objects.filter(
        role__company=company, permission__code=code
    ).delete()
    assert deleted, f"иҷозати {code} дар нақш набуд — тест чизеро намесанҷид"


class _ViewWithScopes:
    """View-и сунъӣ бо ``required_scopes``-и додашуда."""

    def __init__(self, scopes: tuple[str, ...]) -> None:
        self.required_scopes = scopes


# --- дарвозаи СОХТАН --------------------------------------------------------
@pytest.mark.django_db
def test_member_without_finance_view_cannot_mint_a_finance_key(api_company, make_user, auth_client):
    """Нуқси асосӣ: доираи аз худи корбар ВАСЕЪТАР → ``422``, на калид."""
    company, _owner, _membership = api_company
    user = make_user("limited@example.com")
    _limited_membership(company, user, (*_KEY_ADMIN_CODES, "project.view"))

    response = auth_client(user, company).post(
        API_KEYS_URL,
        {"name": "Молия", "scopes": [ApiScope.PROJECTS_READ, ApiScope.FINANCE_READ]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="w2c-finance",
    )
    assert response.status_code == 422, response.data
    body = response.data["error"]
    assert body["code"] == ErrorCode.API_SCOPE_DENIED
    assert body["details"]["missing_scopes"] == [ApiScope.FINANCE_READ]
    assert body["details"]["missing_permissions"] == ["finance.view"]
    # Доираи ИҶОЗАТДОДАШУДА дар паём нест — рад пурра аст, на қисман: калиди
    # «нисфи дархостшуда» мизоҷро ба хатои хомӯш мебурд.
    assert not ApiKey.objects.exists()


@pytest.mark.django_db
def test_member_with_finance_view_can_mint_a_finance_key(api_company, make_user, auth_client):
    """Ҳамон корбар бо ``finance.view`` — ``201``. Дарвоза бидуни асос сахт нест."""
    company, _owner, _membership = api_company
    user = make_user("finance@example.com")
    _limited_membership(company, user, (*_KEY_ADMIN_CODES, "finance.view"))

    response = auth_client(user, company).post(
        API_KEYS_URL,
        {"name": "1С", "scopes": [ApiScope.FINANCE_READ]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="w2c-finance-ok",
    )
    assert response.status_code == 201, response.data
    assert response.data["scopes"] == [ApiScope.FINANCE_READ]


@pytest.mark.django_db
def test_owner_can_mint_a_key_with_every_scope(api_company, auth_client):
    """``owner`` иҷозати ``*`` дорад — ҳеҷ доира ба ӯ баста нест."""
    company, owner, _membership = api_company
    response = auth_client(owner, company).post(
        API_KEYS_URL,
        {"name": "Ҳама", "scopes": list(API_SCOPE_CODES)},
        format="json",
        HTTP_IDEMPOTENCY_KEY="w2c-owner-all",
    )
    assert response.status_code == 201, response.data
    assert response.data["scopes"] == list(API_SCOPE_CODES)


# --- дарвозаи ИСТИФОДА (муҳимтарин) -----------------------------------------
@pytest.mark.django_db
def test_key_stops_working_when_the_role_is_shrunk_after_creation(
    api_company, make_user, make_key, key_client
):
    """МУҲИМТАРИН тест: калиди дирӯза имтиёзи кӯҳнаро нигоҳ намедорад.

    Агар танҳо лаҳзаи сохтан санҷида мешуд, гирифтани нақш аз корбар ҳеҷ
    таъсир намекард ва интегратсия то рӯзи бекоркунии дастии калид дастрасии
    пурраро нигоҳ медошт — маҳз он ҳолате, ки аудити дастрасӣ ошкор карда
    наметавонад.
    """
    company, _owner, _membership = api_company
    _project(company)
    user = make_user("shrunk@example.com")
    membership = _limited_membership(company, user, (*_KEY_ADMIN_CODES, "project.view"))
    _key, raw = make_key(company, membership, scopes=[ApiScope.PROJECTS_READ])

    assert key_client(raw).get(EXT_PROJECTS_URL).status_code == 200

    _drop_permission(company, "project.view")

    response = key_client(raw).get(EXT_PROJECTS_URL)
    assert response.status_code == 403
    body = response.data["error"]
    assert body["code"] == ErrorCode.API_SCOPE_DENIED
    # Доира ҳанӯз дар калид ҲАСТ — рад маҳз аз рӯи иҷозат аст.
    assert body["details"]["required_scopes"] == [ApiScope.PROJECTS_READ]
    assert body["details"]["scopes"] == [ApiScope.PROJECTS_READ]
    assert body["details"]["missing_permissions"] == ["project.view"]
    assert body["details"]["reason"] == "membership_permissions_revoked"


@pytest.mark.django_db
def test_inactive_membership_still_fails_before_the_permission_gate(
    api_company, make_user, make_key, key_client
):
    """Рафтори МАВҶУДА нашикастааст: узвияти боздошташуда ҳамон коди кӯҳна.

    Дарвозаи нав ПАС аз ``resolve_request_tenant`` меистад, бинобар ин
    боздоштани узвият ҳамоно ``membership_inactive`` медиҳад, на коди нави
    доира. Ин муҳим аст: ду сабаби тамоман гуногун набояд ба як паём афтанд.
    """
    company, _owner, _membership = api_company
    _project(company)
    user = make_user("suspended@example.com")
    membership = _limited_membership(company, user, (*_KEY_ADMIN_CODES, "project.view"))
    _key, raw = make_key(company, membership, scopes=[ApiScope.PROJECTS_READ])
    assert key_client(raw).get(EXT_PROJECTS_URL).status_code == 200

    membership.status = Membership.Status.SUSPENDED
    membership.save(update_fields=["status", "updated_at"])

    response = key_client(raw).get(EXT_PROJECTS_URL)
    assert response.status_code == 403
    assert response.data["error"]["code"] == "membership_inactive"


@pytest.mark.django_db
def test_rotate_is_refused_when_the_membership_lost_the_permission(
    api_company, make_user, make_key, auth_client
):
    """Ротатсия калиди навро аз узвияти ҲОЗИРА мегирад, на аз таърих."""
    company, owner, _membership = api_company
    user = make_user("rotator@example.com")
    membership = _limited_membership(company, user, (*_KEY_ADMIN_CODES, "project.view"))
    key, _raw = make_key(company, membership, scopes=[ApiScope.PROJECTS_READ])

    _drop_permission(company, "project.view")

    response = auth_client(owner, company).post(
        f"{API_KEYS_URL}{key.pk}/rotate/", {}, format="json"
    )
    assert response.status_code == 422, response.data
    body = response.data["error"]
    assert body["code"] == ErrorCode.API_SCOPE_DENIED
    assert body["details"]["missing_permissions"] == ["project.view"]
    # Калиди кӯҳна ҳам сохта нашуд, ҳам КУШТА нашуд: ротатсияи ноком набояд
    # мизоҷро бе ҳеҷ калид монад.
    key.refresh_from_db()
    assert key.status == ApiKeyStatus.ACTIVE
    assert ApiKey.objects.filter(company=company).count() == 1


# --- каталоги ``GET /scopes/`` ----------------------------------------------
@pytest.mark.django_db
def test_scope_catalog_marks_what_the_current_user_may_grant(api_company, make_user, auth_client):
    """``grantable`` барои узви маҳдуд ``false``, барои ``owner`` ``true``."""
    company, owner, _membership = api_company
    user = make_user("catalog@example.com")
    _limited_membership(company, user, (*_KEY_ADMIN_CODES, "project.view"))

    limited = auth_client(user, company).get(SCOPES_URL)
    assert limited.status_code == 200
    rows = {row["code"]: row for row in limited.data}
    assert rows[ApiScope.PROJECTS_READ]["grantable"] is True
    assert rows[ApiScope.PROJECTS_READ]["missing_permissions"] == []
    assert rows[ApiScope.FINANCE_READ]["grantable"] is False
    assert rows[ApiScope.FINANCE_READ]["missing_permissions"] == ["finance.view"]
    assert rows[ApiScope.FINANCE_READ]["required_permissions"] == ["finance.view"]

    everything = auth_client(owner, company).get(SCOPES_URL)
    assert everything.status_code == 200
    assert all(row["grantable"] for row in everything.data)


# --- худи харита ------------------------------------------------------------
def test_every_scope_maps_to_real_permissions():
    """Ҳар scope иҷозати НОХОЛӢ дорад ва ҳар код ВОҚЕАН вуҷуд дорад.

    Ин тести ошкори «иҷозати сохта» аст: хатои имло (``finanсe.view``) дар
    ҳарфи кириллӣ ҳеҷ гоҳ ба ҳеҷ узвият намерасад ва дарвозаро на кушода, балки
    АБАДӢ пӯшида мекард — калиди қонунӣ ҳам кор намекард. Ҳарду тарафи хато
    хомӯшанд, бинобар ин санҷиш бо реестри ҳақиқӣ меравад.
    """
    known = set(ALL_CODES)
    for code, definition in API_SCOPES.items():
        assert definition.required_permissions, f"scope-и {code} бе иҷозат аст"
        assert len(set(definition.required_permissions)) == len(
            definition.required_permissions
        ), f"такрор дар иҷозатҳои {code}"
        for permission in definition.required_permissions:
            assert permission in known, f"{code}: иҷозати {permission} дар реестр нест"


def test_write_scope_includes_the_read_permissions_of_its_domain():
    """``crm.write`` ҳамеша аз ``crm.read`` васеътар аст, на танҳо дигар.

    ``ExtLeadViewSet`` пас аз ``POST``/``PATCH`` ҳамон ``ExtLeadSerializer``-и
    ХОНИШро бармегардонад — яъне доираи навишт маълумотро низ ошкор мекунад.
    """
    read = set(API_SCOPES[ApiScope.CRM_READ].required_permissions)
    write = set(API_SCOPES[ApiScope.CRM_WRITE].required_permissions)
    assert read < write
    assert {"crm_contact.create", "crm_lead.create", "crm_lead.update"} <= write


def test_sensitive_permissions_follow_the_payload():
    """Иҷозати ҳассос маҳз он ҷост, ки майдони ҳассос аз serializer мебарояд.

    ``crm.read``/``customers.read`` телефон ва e-mail-и ПУРРА мебароранд →
    иҷозати ҳассос ҲАТМИСТ. ``finance.read`` бошад ``payment_reference``-ро
    танҳо МАСКШУДА медиҳад ва ``workforce.read`` умуман ҳеҷ PII надорад →
    талаб кардани иҷозати ҳассос он ҷо сахтии БЕАСОС мебуд ва интегратсияи
    қонуниро мебаст.
    """
    assert "crm_contact.view_sensitive" in API_SCOPES[ApiScope.CRM_READ].required_permissions
    assert "customers.view_sensitive" in API_SCOPES[ApiScope.CUSTOMERS_READ].required_permissions
    assert "finance.view_sensitive" not in API_SCOPES[ApiScope.FINANCE_READ].required_permissions
    assert (
        "workforce.view_sensitive" not in API_SCOPES[ApiScope.WORKFORCE_READ].required_permissions
    )


# --- буҷети дархост ---------------------------------------------------------
@pytest.mark.django_db
def test_permission_gate_query_budget_is_flat(
    api_company, make_key, key_client, django_assert_max_num_queries, monkeypatch
):
    """Дарвозаи нав ба ҲАР дархост сарбории СОБИТ илова мекунад.

    Ду чиз исбот мешавад:

    1. ``authz.permission_codes`` дар як дархост ЯК БОР даъват мешавад — ҳатто
       барои ``crm.read``, ки ЧОР иҷозат талаб мекунад. Роҳи соддалавҳона
       (``has_permission`` дар ҳалқа) ин ҷо ҳашт ``SELECT`` медод.
    2. Шумораи пурсиш аз шумораи доираҳои КАЛИД вобаста нест: калиди як-доира
       ва калиди ҳама-доира ба ҳамон endpoint ҳамон буҷетро сарф мекунанд.
    """
    from apps.permissions.services import authz

    company, _owner, membership = api_company
    _project(company)

    calls: list[object] = []
    original = authz.permission_codes

    def counting(target):
        calls.append(target)
        return original(target)

    monkeypatch.setattr(authz, "permission_codes", counting)

    # ``crm.read`` = чор иҷозат, аз ҷумла ``crm_contact.view_sensitive``.
    _key, crm_raw = make_key(company, membership, scopes=[ApiScope.CRM_READ])
    calls.clear()
    assert key_client(crm_raw).get(EXT_CONTACTS_URL).status_code == 200
    assert len(calls) == 1

    narrow_key, narrow_raw = make_key(company, membership, scopes=[ApiScope.PROJECTS_READ])
    wide_key, wide_raw = make_key(company, membership, scopes=list(API_SCOPE_CODES))
    assert narrow_key.pk != wide_key.pk

    # Гарм кардани кэши квота/обуна — вагарна дархости ЯКУМ ҳамеша гаронтар аст.
    key_client(narrow_raw).get(EXT_PROJECTS_URL)
    key_client(wide_raw).get(EXT_PROJECTS_URL)

    with django_assert_max_num_queries(30) as narrow:
        assert key_client(narrow_raw).get(EXT_PROJECTS_URL).status_code == 200
    with django_assert_max_num_queries(len(narrow.captured_queries)) as wide:
        assert key_client(wide_raw).get(EXT_PROJECTS_URL).status_code == 200
    assert len(wide.captured_queries) == len(narrow.captured_queries)


@pytest.mark.django_db
def test_permission_codes_are_cached_for_the_whole_request(api_company, make_key, rf):
    """Дар доираи ЯК дархост маҷмӯи иҷозат такроран гирифта намешавад."""
    from apps.authentication.auth_backends import ApiKeyPrincipal
    from apps.integrations.permissions_api import key_membership_permission_codes

    company, _owner, membership = api_company
    key, _raw = make_key(company, membership, scopes=[ApiScope.CRM_WRITE])

    request = rf.get("/api/ext/v1/crm/leads/")
    request.user = membership.user
    request.auth = ApiKeyPrincipal(key)

    first = key_membership_permission_codes(request, request.auth)
    assert required_permissions_for([ApiScope.CRM_WRITE]) != ()
    assert set(required_permissions_for([ApiScope.CRM_WRITE])) <= first

    with django_assert_num_queries_zero():
        assert key_membership_permission_codes(request, request.auth) is first


def django_assert_num_queries_zero():
    """``CaptureQueriesContext``-и ҳатмии сифр — ёридиҳандаи хондашаванда."""
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    class _Zero(CaptureQueriesContext):
        def __exit__(self, *args):
            super().__exit__(*args)
            assert len(self.captured_queries) == 0, self.captured_queries

    return _Zero(connection)
