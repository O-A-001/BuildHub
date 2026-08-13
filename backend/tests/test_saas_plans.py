"""Phase 11 W0 — каталоги планҳо, реестрҳо ва реестри хатоҳо.

Ин файл сарҳадҳои ҚАРОРДОДро месанҷад: чӣ берун меравад (каталог), чӣ дар
код собит аст (реестрҳо, кодҳои хато) ва чӣ ҳеҷ гоҳ рӯй намедиҳад (ҳазфи
физикии план).
"""

from __future__ import annotations

import pytest
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.management import call_command

from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.subscriptions.feature_registry import FEATURE_CODES, FEATURE_REGISTRY
from apps.subscriptions.limit_registry import LIMIT_CODES, LIMIT_REGISTRY
from apps.subscriptions.models import Plan, Subscription

PLANS_URL = "/api/v1/plans/"
FEATURES_URL = "/api/v1/plans/features/"

#: Ҳамаи 12 коди Phase 11 бо статуси интизорӣ (§7-и супориш).
SAAS_ERROR_CODES: dict[str, int] = {
    "plan_not_found": 404,
    "plan_limit_reached": 409,
    "feature_not_available": 403,
    "subscription_required": 403,
    "subscription_expired": 403,
    "subscription_not_found": 404,
    "trial_expired": 403,
    "invalid_plan_change": 422,
    "downgrade_usage_exceeded": 409,
    "usage_metric_unknown": 422,
    "saas_wrong_tenant": 403,
    "saas_stale_version": 409,
}


# =============================================================================
# 1. Реестри хатоҳо (§7) — 12 код
# =============================================================================
def test_saas_error_codes_registered():
    assert len(SAAS_ERROR_CODES) == 12
    for code, status in SAAS_ERROR_CODES.items():
        attribute = code.upper()
        assert hasattr(ErrorCode, attribute), f"ErrorCode.{attribute} нест"
        assert getattr(ErrorCode, attribute) == code
        assert DEFAULT_HTTP_STATUS[code] == status, code


def test_saas_error_codes_have_exception_classes():
    """Ҳар код дақиқан ЯК синф дорад — сервис ``AppError``-и хом намесозад."""
    for code, status in SAAS_ERROR_CODES.items():
        classes = [
            obj
            for obj in vars(err).values()
            if isinstance(obj, type) and issubclass(obj, err.AppError) and obj.code == code
        ]
        assert len(classes) == 1, f"барои {code} дақиқан як синф лозим аст"
        assert classes[0]().http_status == status, code


def test_existing_error_anchors_untouched():
    """Регресси Phase 8/9/10: блоки нав анкерҳои пешинро наҷунбонад."""
    assert DEFAULT_HTTP_STATUS[ErrorCode.EXECUTIVE_SAVED_VIEW_NOT_FOUND] == 404
    assert DEFAULT_HTTP_STATUS[ErrorCode.CUSTOMER_WRONG_TENANT] == 403
    assert DEFAULT_HTTP_STATUS[ErrorCode.FINANCE_WRONG_TENANT] == 404
    assert DEFAULT_HTTP_STATUS[ErrorCode.VALIDATION_ERROR] == 400


# =============================================================================
# 2. Реестрҳои код
# =============================================================================
def test_feature_registry_shape():
    assert len(FEATURE_CODES) == 14
    assert len(set(FEATURE_CODES)) == 14
    for code, definition in FEATURE_REGISTRY.items():
        assert definition.code == code
        assert definition.name_key == f"saas.features.{code}.name"
        assert definition.description_key == f"saas.features.{code}.description"
        assert definition.module


def test_limit_registry_shape():
    assert set(LIMIT_CODES) == {
        "users",
        "projects",
        "units",
        "storage_bytes",
        "api_requests_month",
        "custom_domains",
    }
    for code, definition in LIMIT_REGISTRY.items():
        assert definition.code == code
        assert callable(definition.resolver)
    # Танҳо ``api_requests_month`` counter-ӣ аст — ҳақиқати ҳамаи дигарҳо дар
    # ҷадвали домен аст (ниг. docstring-и ``limit_registry``).
    counter_backed = {c for c, d in LIMIT_REGISTRY.items() if d.counter_backed}
    assert counter_backed == {"api_requests_month"}


def test_registries_are_frozen():
    """``frozen`` dataclass — ҳеҷ кас реестрро дар runtime тағйир намедиҳад."""
    from dataclasses import FrozenInstanceError

    with pytest.raises(FrozenInstanceError):
        FEATURE_REGISTRY["crm"].code = "hacked"  # type: ignore[misc]
    with pytest.raises(FrozenInstanceError):
        LIMIT_REGISTRY["users"].code = "hacked"  # type: ignore[misc]


def test_unknown_limit_key_raises_422():
    from apps.subscriptions.limit_registry import get_limit_definition

    with pytest.raises(err.UsageMetricUnknown) as exc:
        get_limit_definition("no_such_metric")
    assert exc.value.http_status == 422
    assert exc.value.details["metric"] == "no_such_metric"


# =============================================================================
# 3. Seed-и каталог
# =============================================================================
@pytest.mark.django_db
def test_seed_plans_is_idempotent():
    call_command("seed_plans")
    first = {p.code: p.pk for p in Plan.objects.all()}
    assert set(first) == {"trial", "starter", "professional", "business", "enterprise"}

    call_command("seed_plans")
    second = {p.code: p.pk for p in Plan.objects.all()}
    # Ҳамон панҷ сатр, ҳамон PK — сатри нав сохта нашуд.
    assert second == first


@pytest.mark.django_db
def test_seeded_plans_cover_every_registry_key():
    """Ҳар план ҳамаи калидҳои реестрро ОШКОР дорад (ниг. ``_features``)."""
    call_command("seed_plans")
    for plan in Plan.objects.all():
        assert set(plan.entitlements) == set(FEATURE_CODES), plan.code
        assert set(plan.limits) == set(LIMIT_CODES), plan.code


@pytest.mark.django_db
def test_seeded_plan_feature_boundaries():
    """Марзи маҳсулот: starter БЕ пул/роҳбарият, business ҲАМА."""
    call_command("seed_plans")
    starter = Plan.objects.get(code="starter")
    professional = Plan.objects.get(code="professional")
    business = Plan.objects.get(code="business")
    enterprise = Plan.objects.get(code="enterprise")

    assert starter.entitlements["finance"] is False
    assert starter.entitlements["executive"] is False
    assert starter.entitlements["crm"] is True

    assert professional.entitlements["finance"] is True
    assert professional.entitlements["executive"] is True
    # Ду сифати платформавӣ аз `business` сар мешаванд.
    assert professional.entitlements["custom_domain"] is False
    assert professional.entitlements["api_access"] is False

    assert all(business.entitlements[code] for code in FEATURE_CODES)
    assert all(enterprise.entitlements[code] for code in FEATURE_CODES)
    # `enterprise` бемаҳдудият аст — ``None`` дар ҳар ҳудуд.
    assert all(enterprise.limits[code] is None for code in LIMIT_CODES)


# =============================================================================
# 4. Каталоги ОММАВӢ
# =============================================================================
@pytest.mark.django_db
def test_plan_catalog_works_without_auth(api):
    call_command("seed_plans")
    resp = api.get(PLANS_URL)
    assert resp.status_code == 200, resp.content
    codes = [row["code"] for row in resp.json()]
    # Танҳо планҳои оммавӣ; `trial`/`enterprise` берун мемонанд.
    assert codes == ["starter", "professional", "business"]


@pytest.mark.django_db
def test_plan_catalog_hides_non_public_and_archived(api):
    call_command("seed_plans")
    Plan.objects.get(code="professional").archive()
    resp = api.get(PLANS_URL)
    assert resp.status_code == 200
    codes = [row["code"] for row in resp.json()]
    assert "professional" not in codes
    assert "trial" not in codes  # is_public=False
    assert codes == ["starter", "business"]


@pytest.mark.django_db
def test_plan_catalog_ordering_follows_sort_order(api):
    call_command("seed_plans")
    resp = api.get(PLANS_URL)
    orders = [row["sort_order"] for row in resp.json()]
    assert orders == sorted(orders)


@pytest.mark.django_db
def test_plan_catalog_hides_internal_fields(api):
    """Сарҳади оммавӣ ҳолати амалиётии платформаро ошкор намекунад."""
    call_command("seed_plans")
    row = api.get(PLANS_URL).json()[0]
    assert "is_active" not in row
    assert "archived_at" not in row
    assert "is_public" not in row


@pytest.mark.django_db
def test_plan_catalog_ignores_stale_authorization_header(api):
    """``authentication_classes = []`` — токени кӯҳна саҳифаро намешиканад."""
    api.credentials(HTTP_AUTHORIZATION="Bearer not-a-real-token")
    resp = api.get(PLANS_URL)
    assert resp.status_code == 200


@pytest.mark.django_db
def test_feature_catalog_public(api):
    resp = api.get(FEATURES_URL)
    assert resp.status_code == 200, resp.content
    body = resp.json()
    assert [row["code"] for row in body["features"]] == list(FEATURE_CODES)
    assert [row["code"] for row in body["limits"]] == list(LIMIT_CODES)


# =============================================================================
# 5. План ҳазф намешавад — танҳо архив
# =============================================================================
@pytest.mark.django_db
def test_plan_hard_delete_is_forbidden():
    call_command("seed_plans")
    plan = Plan.objects.get(code="starter")
    with pytest.raises(DjangoValidationError):
        plan.delete()
    assert Plan.objects.filter(code="starter").exists()


@pytest.mark.django_db
def test_archived_plan_keeps_existing_subscription_working(make_company):
    """Архив каталогро тоза мекунад, вале обунаи кориро НАМЕШИКАНАД."""
    from apps.subscriptions import services_entitlements as entitlements

    call_command("seed_plans")
    company, _owner, _m = make_company()
    plan = Plan.objects.get(code="professional")
    subscription = Subscription.objects.get(company=company)
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = Subscription.Status.ACTIVE
    subscription.save()

    plan.archive()

    assert entitlements.has_feature(company, "finance") is True
    assert Plan.objects.get(code="professional").is_archived is True


@pytest.mark.django_db
def test_plan_archive_is_idempotent():
    call_command("seed_plans")
    plan = Plan.objects.get(code="starter")
    plan.archive()
    first = plan.archived_at
    plan.archive()
    assert plan.archived_at == first


# =============================================================================
# 6. Реестри иҷозатҳо
# =============================================================================
def test_saas_permissions_registered():
    from apps.permissions.constants import ALL_CODES, ROLE_TEMPLATES

    for code in ("billing.view", "billing.manage", "subscription.change", "usage.view"):
        assert code in ALL_CODES, code
    assert len(ALL_CODES) == len(set(ALL_CODES))

    director = ROLE_TEMPLATES["director"][1]
    accountant = ROLE_TEMPLATES["accountant"][1]
    assert "billing.view" in director
    assert "usage.view" in director
    assert "subscription.view" in director
    assert "billing.view" in accountant
    assert "billing.manage" in accountant


def test_subscription_change_is_owner_only():
    """`subscription.change` ба ҳеҷ шаблон дода намешавад — танҳо `owner` (`*`)."""
    from apps.permissions.constants import ROLE_TEMPLATES

    for code, (_name, perms) in ROLE_TEMPLATES.items():
        if perms == "*":
            assert code == "owner"
            continue
        assert "subscription.change" not in perms, code


def test_billing_manage_not_granted_to_director():
    """Роҳбар ҳисобро МЕБИНАД, вале идора намекунад — ҷудоии вазифа."""
    from apps.permissions.constants import ROLE_TEMPLATES

    assert "billing.manage" not in ROLE_TEMPLATES["director"][1]


# =============================================================================
# 7. Throttle scope
# =============================================================================
def test_saas_plans_throttle_scope_configured():
    from rest_framework.settings import api_settings

    from apps.common.throttling import SAAS_SCOPES, ThrottleScope

    assert ThrottleScope.SAAS_PLANS in SAAS_SCOPES
    rates = api_settings.DEFAULT_THROTTLE_RATES or {}
    assert rates.get(ThrottleScope.SAAS_PLANS), "scope-и saas_plans rate надорад"
