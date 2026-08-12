"""Phase 11 W0 — entitlement engine ва дарвозаи DRF.

Ин файл маҳз §7-ро месанҷад: ҳар савол дар бораи иҷозат аз ЯК API мегузарад
ва ҳеҷ ҷо ба ``plan_code`` муқоиса намешавад.
"""

from __future__ import annotations

import pytest
from django.core.management import call_command
from rest_framework.test import APIRequestFactory

from apps.common import exceptions as err
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.feature_registry import FEATURE_CODES
from apps.subscriptions.limit_registry import LIMIT_CODES
from apps.subscriptions.models import Plan, Subscription
from apps.subscriptions.permissions_saas import RequiresFeature, require_feature_gate

ENTITLEMENTS_URL = "/api/v1/subscriptions/entitlements/"
CURRENT_URL = "/api/v1/subscriptions/current/"


def _attach_plan(company, code: str, *, status=Subscription.Status.ACTIVE) -> Subscription:
    plan = Plan.objects.get(code=code)
    subscription = Subscription.objects.get(company=company)
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = status
    subscription.save()
    return subscription


@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


# =============================================================================
# 1. Merge-и план + override
# =============================================================================
@pytest.mark.django_db
def test_has_feature_merges_plan_and_subscription_override(seeded_plans, make_company):
    company, _owner, _m = make_company()
    subscription = _attach_plan(company, "starter")

    # Плани `starter` пулро надорад.
    assert entitlements.has_feature(company, "finance") is False
    assert entitlements.has_feature(company, "crm") is True

    # Override-и сатҳи ШИРКАТ ба болои план мегузарад.
    subscription.entitlements = {"finance": True}
    subscription.save()
    assert entitlements.has_feature(company, "finance") is True


@pytest.mark.django_db
def test_override_can_also_revoke_a_plan_feature(seeded_plans, make_company):
    """Override дуҷониба аст — на танҳо иловакунанда."""
    company, _owner, _m = make_company()
    subscription = _attach_plan(company, "business")
    assert entitlements.has_feature(company, "api_access") is True

    subscription.entitlements = {"api_access": False}
    subscription.save()
    assert entitlements.has_feature(company, "api_access") is False


@pytest.mark.django_db
def test_inactive_subscription_grants_nothing(seeded_plans, make_company):
    """Обунаи боздошта ҳамаи модулҳоро мебандад — на танҳо пардохтро."""
    company, _owner, _m = make_company()
    _attach_plan(company, "business", status=Subscription.Status.SUSPENDED)
    for code in FEATURE_CODES:
        assert entitlements.has_feature(company, code) is False


@pytest.mark.django_db
def test_grace_period_keeps_access(seeded_plans, make_company):
    """`grace_period` маҳз барои он ҳаст, ки дастрасӣ ҳанӯз кор кунад."""
    from datetime import timedelta

    from django.utils import timezone

    company, _owner, _m = make_company()
    subscription = _attach_plan(company, "business", status=Subscription.Status.GRACE_PERIOD)
    subscription.grace_until = timezone.now() + timedelta(days=3)
    subscription.save()
    assert subscription.is_active is True
    assert entitlements.has_feature(company, "finance") is True

    # ...вале пас аз гузаштани мӯҳлат — не.
    subscription.grace_until = timezone.now() - timedelta(seconds=1)
    subscription.save()
    assert Subscription.objects.get(pk=subscription.pk).is_active is False
    assert entitlements.has_feature(company, "finance") is False


@pytest.mark.django_db
def test_company_without_subscription_is_fail_closed(make_company):
    company, _owner, _m = make_company()
    Subscription.objects.filter(company=company).delete()
    assert entitlements.get_subscription(company) is None
    assert entitlements.has_feature(company, "crm") is False
    assert entitlements.get_limit(company, "users") == 0


# =============================================================================
# 2. ``require_feature`` → 403
# =============================================================================
@pytest.mark.django_db
def test_require_feature_raises_403_with_upgrade_details(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "starter")

    with pytest.raises(err.FeatureNotAvailable) as exc:
        entitlements.require_feature(company, "finance")
    assert exc.value.code == "feature_not_available"
    assert exc.value.http_status == 403
    assert exc.value.details["feature"] == "finance"
    assert exc.value.details["plan_code"] == "starter"
    assert exc.value.details["upgrade_required"] is True


@pytest.mark.django_db
def test_require_feature_passes_for_entitled_plan(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "professional")
    entitlements.require_feature(company, "finance")  # хато намепартояд


@pytest.mark.django_db
def test_require_subscription_distinguishes_the_three_reasons(seeded_plans, make_company):
    """Се сабаб — се код, зеро UI барои ҳар кадом амали дигар пешниҳод мекунад."""
    company, _owner, _m = make_company()

    # (1) обуна умуман нест
    Subscription.objects.filter(company=company).delete()
    with pytest.raises(err.SubscriptionRequired):
        entitlements.require_subscription(company)

    # (2) trial-и гузашта
    from datetime import timedelta

    from django.utils import timezone

    subscription = Subscription.objects.create(
        company=company,
        plan_code="trial",
        status=Subscription.Status.TRIAL,
        ends_at=timezone.now() - timedelta(days=1),
    )
    with pytest.raises(err.TrialExpired):
        entitlements.require_subscription(company)

    # (3) обунаи пулакии хотимаёфта
    subscription.status = Subscription.Status.EXPIRED
    subscription.save()
    with pytest.raises(err.SubscriptionExpired) as exc:
        entitlements.require_subscription(company)
    assert exc.value.http_status == 403


# =============================================================================
# 3. Дарвозаи DRF
# =============================================================================
class _FakeView:
    required_feature = "finance"


@pytest.mark.django_db
def test_requires_feature_permission_blocks_and_allows(seeded_plans, make_company):
    company, _owner, _m = make_company()
    request = APIRequestFactory().get("/")
    request.company = company
    permission = RequiresFeature()

    _attach_plan(company, "starter")
    with pytest.raises(err.FeatureNotAvailable):
        permission.has_permission(request, _FakeView())

    _attach_plan(company, "professional")
    assert permission.has_permission(request, _FakeView()) is True


@pytest.mark.django_db
def test_requires_feature_is_transparent_without_declaration(seeded_plans, make_company):
    """View-и бе ``required_feature`` мегузарад (ниг. docstring-и модул)."""
    company, _owner, _m = make_company()
    _attach_plan(company, "starter")
    request = APIRequestFactory().get("/")
    request.company = company

    class _NoFeatureView:
        pass

    assert RequiresFeature().has_permission(request, _NoFeatureView()) is True


@pytest.mark.django_db
def test_requires_feature_is_fail_closed_without_tenant(seeded_plans):
    """Бе tenant дарвоза ҲЕҶ ГОҲ кушода намемонад."""
    request = APIRequestFactory().get("/")
    request.company = None
    with pytest.raises(err.CompanyRequired):
        RequiresFeature().has_permission(request, _FakeView())


def test_requires_feature_does_not_replace_has_active_company():
    """§3: дарвозаи нав ба RBAC ИЛОВА мешавад, онро ИВАЗ намекунад."""
    from apps.common.permissions_drf import HasActiveCompany, HasPermission

    assert not issubclass(RequiresFeature, HasActiveCompany)
    assert not issubclass(RequiresFeature, HasPermission)
    # ...ва ҳамзамон синфи permission-и ҳақиқии DRF аст.
    from rest_framework.permissions import BasePermission

    assert issubclass(RequiresFeature, BasePermission)


@pytest.mark.django_db
def test_require_feature_gate_decorator(seeded_plans, make_company):
    company, _owner, _m = make_company()
    request = APIRequestFactory().get("/")
    request.company = company

    @require_feature_gate("finance")
    def _view(req):
        return "ok"

    _attach_plan(company, "starter")
    with pytest.raises(err.FeatureNotAvailable):
        _view(request)

    _attach_plan(company, "professional")
    assert _view(request) == "ok"


@pytest.mark.django_db
def test_require_feature_gate_supports_bound_methods(seeded_plans, make_company):
    """Декоратор ҳам барои функсия, ҳам барои метод (``self, request``)."""
    company, _owner, _m = make_company()
    _attach_plan(company, "professional")
    request = APIRequestFactory().get("/")
    request.company = company

    class _View:
        @require_feature_gate("finance")
        def get(self, req):
            return "ok"

    assert _View().get(request) == "ok"


# =============================================================================
# 4. ``entitlement_snapshot``
# =============================================================================
@pytest.mark.django_db
def test_entitlement_snapshot_shape(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "professional")

    snapshot = entitlements.entitlement_snapshot(company)
    assert set(snapshot) == {
        "plan_code",
        "status",
        "is_active",
        "features",
        "limits",
        "usage",
    }
    # Сохт ҳамеша ПУРРА аст — ҳар коди реестр ҳозир.
    assert set(snapshot["features"]) == set(FEATURE_CODES)
    assert set(snapshot["limits"]) == set(LIMIT_CODES)
    assert set(snapshot["usage"]) == set(LIMIT_CODES)
    assert all(isinstance(v, bool) for v in snapshot["features"].values())
    assert snapshot["plan_code"] == "professional"
    assert snapshot["is_active"] is True
    assert snapshot["features"]["finance"] is True
    assert snapshot["features"]["custom_domain"] is False


@pytest.mark.django_db
def test_entitlement_snapshot_unlimited_plan_uses_none(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "enterprise")
    snapshot = entitlements.entitlement_snapshot(company)
    assert all(snapshot["limits"][key] is None for key in LIMIT_CODES)


@pytest.mark.django_db
def test_entitlement_snapshot_without_subscription(make_company):
    company, _owner, _m = make_company()
    Subscription.objects.filter(company=company).delete()
    snapshot = entitlements.entitlement_snapshot(company)
    assert snapshot["is_active"] is False
    assert snapshot["plan_code"] == ""
    assert not any(snapshot["features"].values())


# =============================================================================
# 5. Endpoint-ҳо
# =============================================================================
@pytest.mark.django_db
def test_entitlements_endpoint(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    _attach_plan(company, "professional")
    resp = auth_client(owner, company).get(ENTITLEMENTS_URL)
    assert resp.status_code == 200, resp.content
    body = resp.json()
    assert body["plan_code"] == "professional"
    assert body["features"]["finance"] is True
    assert set(body["limits"]) == set(LIMIT_CODES)


@pytest.mark.django_db
def test_current_subscription_endpoint_is_complete(seeded_plans, make_company, auth_client):
    """Як дархост — план, ҳолат, давра, merge ва истифода."""
    company, owner, _m = make_company()
    _attach_plan(company, "professional")
    resp = auth_client(owner, company).get(CURRENT_URL)
    assert resp.status_code == 200, resp.content
    body = resp.json()
    assert body["plan"]["code"] == "professional"
    assert body["status"] == "active"
    assert body["is_active"] is True
    assert set(body["effective_entitlements"]) == set(FEATURE_CODES)
    assert set(body["effective_limits"]) == set(LIMIT_CODES)
    assert set(body["usage"]) == set(LIMIT_CODES)
    for field in ("current_period_start", "current_period_end", "grace_until", "cancelled_at"):
        assert field in body


@pytest.mark.django_db
def test_current_subscription_requires_auth(api):
    assert api.get(CURRENT_URL).status_code == 401


@pytest.mark.django_db
def test_current_subscription_missing_row_returns_404(make_company, auth_client):
    company, owner, _m = make_company()
    Subscription.objects.filter(company=company).delete()
    resp = auth_client(owner, company).get(CURRENT_URL)
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "subscription_not_found"


@pytest.mark.django_db
def test_cross_tenant_subscription_is_not_visible(seeded_plans, make_company, auth_client):
    """Корбари ширкати A ҳеҷ гоҳ обунаи ширкати B-ро намебинад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _attach_plan(company_a, "starter")
    _attach_plan(company_b, "business")

    resp = auth_client(owner_a, company_a).get(CURRENT_URL)
    assert resp.status_code == 200
    assert resp.json()["plan_code"] == "starter"

    # Кӯшиши гирифтани tenant-и бегона.
    #
    # ДИҚҚАТ: токен БЕ ширкат дода мешавад. Агар токен даъвои `company_id`
    # медошт, ``resolve_request_tenant`` маҳз онро мегирифт ва сарлавҳа
    # тамоман хонда намешуд — яъне тест «ҳамлаи» худро иҷро намекард ва
    # хомӯшона сабз мемонд. Танҳо дар набудани даъво сарлавҳа ба кор меравад
    # (``TENANT_HEADER_TRUSTED`` дар тестҳо `True` аст).
    client = auth_client(owner_a)
    client.defaults["HTTP_X_COMPANY_ID"] = str(company_b.id)
    hostile = client.get(CURRENT_URL)
    assert hostile.status_code == 403, hostile.content
    # Дарвоза дар қабати УЗВИЯТ меистад — то view-и обуна корбар намерасад.
    assert hostile.json()["error"]["code"] == "membership_required"

    # Дар қабати СЕРВИС низ ҳеҷ чиз намедарояд: снапшоти ширкати A ҳеҷ гоҳ
    # имкониятҳои плани ширкати B-ро намегирад.
    snapshot_a = entitlements.entitlement_snapshot(company_a)
    assert snapshot_a["plan_code"] == "starter"
    assert snapshot_a["features"]["api_access"] is False
    assert entitlements.entitlement_snapshot(company_b)["features"]["api_access"] is True


@pytest.mark.django_db
def test_trial_subscription_from_provisioning(make_company, auth_client):
    """``provision_company`` обунаи `trial`-и 14-рӯза месозад — регресс."""
    company, owner, _m = make_company()
    subscription = Subscription.objects.get(company=company)
    assert subscription.status == Subscription.Status.TRIAL
    assert subscription.trial_ends_at is not None
    assert subscription.is_trial is True
    assert subscription.trial_days_left is not None

    resp = auth_client(owner, company).get(CURRENT_URL)
    assert resp.json()["is_trial"] is True
