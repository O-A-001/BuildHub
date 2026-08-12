"""Phase 11.7 + 11.10 — давраи ҳаёти обуна ва ивази план.

Се инварианти марказӣ:

1. **Матритсаи гузариш ЯГОНА аст.** Ҳар гузариши берун аз ҷадвал 422 мегирад
   ва ҳар гузариши раво сатри ``SubscriptionEvent`` мемонад.
2. **Downgrade маълумотро ҲЕҶ ГОҲ нест намекунад** (§12). Роҳи пешфарз рад
   (409 бо ``over_limits``), роҳи алтернативӣ ``force`` — ва он ҳам танҳо
   ҲОЛАТ месозад, на ҳазф.
3. **Ду ``change_plan``-и ҳамзамон ЯК тағйир медиҳанд** (§32).
"""

from __future__ import annotations

import pytest
from django.core.management import call_command

from apps.common import exceptions as err
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.subscriptions import services_subscription as lifecycle
from apps.subscriptions.models import Plan, Subscription, SubscriptionEvent

CHANGE_URL = "/api/v1/subscriptions/change-plan/"
CANCEL_URL = "/api/v1/subscriptions/cancel/"
REACTIVATE_URL = "/api/v1/subscriptions/reactivate/"
PREVIEW_URL = "/api/v1/subscriptions/plan-change-preview/"
USAGE_URL = "/api/v1/usage/"

S = Subscription.Status


@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


def error_code(response) -> str:
    return response.json()["error"]["code"]


def attach_plan(company, code: str, *, status: str = S.ACTIVE) -> Subscription:
    plan = Plan.objects.get(code=code)
    subscription = Subscription.objects.get(company=company)
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = status
    subscription.save()
    return subscription


def grant(membership, *codes: str) -> None:
    """Ба узвият нақши техникӣ бо иҷозатҳои дархостшуда медиҳад.

    Бандли тайёр истифода намешавад: ин ҷо маҳз як иҷозати ҷудогона санҷида
    мешавад (масалан ``billing.view`` БЕ ``billing.manage``), ва бандл ҳамеша
    зиёдтар медод.
    """
    role, _ = Role.objects.get_or_create(
        company=membership.company,
        code=f"test-{'-'.join(sorted(codes)).replace('.', '_')}"[:50],
        defaults={"name": "Тест", "is_active": True},
    )
    for code in codes:
        permission = Permission.objects.filter(code=code).first()
        if permission is not None:
            RolePermission.objects.get_or_create(role=role, permission=permission)
    MembershipRole.objects.get_or_create(membership=membership, role=role)


def make_projects(company, count: int) -> None:
    from apps.projects.models import Project

    for index in range(count):
        Project.objects.create(company=company, name=f"Лоиҳа {index}", code=f"P{index:03d}")


# =============================================================================
# 1. Матритсаи гузариш: trial → active → past_due → grace → suspended → expired
# =============================================================================
@pytest.mark.django_db
def test_full_lifecycle_matrix_and_events(seeded_plans, make_company):
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter", status=S.TRIAL)

    lifecycle.activate(subscription, reason="payment")
    assert subscription.status == S.ACTIVE

    lifecycle.mark_past_due(subscription)
    assert subscription.status == S.PAST_DUE

    lifecycle.start_grace(subscription, days=3)
    assert subscription.status == S.GRACE_PERIOD
    assert subscription.grace_until is not None

    lifecycle.suspend(subscription, reason="grace_over")
    assert subscription.status == S.SUSPENDED

    lifecycle.expire(subscription)
    assert subscription.status == S.EXPIRED

    types = list(
        SubscriptionEvent.objects.filter(subscription=subscription)
        .order_by("created_at")
        .values_list("event_type", flat=True)
    )
    for expected in ("activated", "past_due", "grace_started", "suspended", "expired"):
        assert expected in types, types


@pytest.mark.django_db
def test_transition_outside_matrix_is_rejected(seeded_plans, make_company):
    """``expired → past_due`` дар ҷадвал нест — 422, на навиштани хомӯшона."""
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter", status=S.EXPIRED)

    with pytest.raises(err.InvalidPlanChange):
        lifecycle.mark_past_due(subscription)

    subscription.refresh_from_db()
    assert subscription.status == S.EXPIRED


@pytest.mark.django_db
def test_transition_to_same_status_is_a_no_op(seeded_plans, make_company):
    """Задачаи такрорӣ набояд ҳодисаи дуюм созад."""
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter", status=S.ACTIVE)
    before = SubscriptionEvent.objects.filter(subscription=subscription).count()

    lifecycle.activate(subscription)

    assert SubscriptionEvent.objects.filter(subscription=subscription).count() == before


@pytest.mark.django_db
def test_expired_trial_records_trial_ended_not_expired(seeded_plans, make_company):
    """``trial`` → ``expired`` ҳодисаи ``trial_ended`` мемонад — ҳисоботи churn."""
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter", status=S.TRIAL)

    lifecycle.expire(subscription, reason="trial_over")

    assert SubscriptionEvent.objects.filter(
        subscription=subscription, event_type=SubscriptionEvent.EventType.TRIAL_ENDED
    ).exists()


# =============================================================================
# 2. Upgrade фавран; downgrade бо истифодаи зиёд → 409; force → маълумот боқӣ
# =============================================================================
@pytest.mark.django_db
def test_upgrade_is_immediate(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")

    response = auth_client(owner, company).post(
        CHANGE_URL,
        {"plan_code": "professional", "expected_version": subscription.row_version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="up-1",
    )
    assert response.status_code == 200, response.json()
    assert response.json()["plan_code"] == "professional"

    subscription.refresh_from_db()
    assert subscription.plan_code == "professional"
    assert subscription.previous_plan_code == "starter"
    assert subscription.over_limit_since is None


@pytest.mark.django_db
def test_downgrade_with_excess_usage_is_409_with_over_limits(
    seeded_plans, make_company, auth_client
):
    company, owner, _m = make_company()
    subscription = attach_plan(company, "professional")
    starter_limit = int(Plan.objects.get(code="starter").limits["projects"])
    make_projects(company, starter_limit + 2)

    response = auth_client(owner, company).post(
        CHANGE_URL,
        {"plan_code": "starter", "expected_version": subscription.row_version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="down-1",
    )
    assert response.status_code == 409
    assert error_code(response) == "downgrade_usage_exceeded"
    over = response.json()["error"]["details"]["over_limits"]
    assert {item["resource"] for item in over} >= {"projects"}
    row = next(item for item in over if item["resource"] == "projects")
    assert row["current"] == starter_limit + 2
    assert row["limit"] == starter_limit

    subscription.refresh_from_db()
    assert subscription.plan_code == "professional"


@pytest.mark.django_db
def test_forced_downgrade_keeps_all_data_and_records_over_limit(
    seeded_plans, make_company, auth_client
):
    """§12: маълумот ҲЕҶ ГОҲ нест намешавад — план иваз, лоиҳаҳо ҷои худ."""
    from apps.projects.models import Project

    company, owner, _m = make_company()
    subscription = attach_plan(company, "professional")
    starter_limit = int(Plan.objects.get(code="starter").limits["projects"])
    make_projects(company, starter_limit + 2)
    before = Project.objects.for_company(company).count()

    response = auth_client(owner, company).post(
        f"{CHANGE_URL}?force=true",
        {"plan_code": "starter", "expected_version": subscription.row_version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="down-force-1",
    )
    assert response.status_code == 200, response.json()

    subscription.refresh_from_db()
    assert subscription.plan_code == "starter"
    assert subscription.over_limit_since is not None
    assert "projects" in subscription.over_limit_resources
    # МАЪЛУМОТ БОҚӢ — ҳамон рақам, ҳеҷ ҳазф.
    assert Project.objects.for_company(company).count() == before


@pytest.mark.django_db
def test_forced_downgrade_still_blocks_new_objects(seeded_plans, make_company):
    """Мавҷудаҳо мемонанд, вале ҷои НАВ нест — ин аз ``require_capacity`` меояд."""
    from apps.subscriptions import services_entitlements as gate

    company, _owner, _m = make_company()
    subscription = attach_plan(company, "professional")
    starter_limit = int(Plan.objects.get(code="starter").limits["projects"])
    make_projects(company, starter_limit + 1)

    lifecycle.change_plan(
        subscription,
        new_plan=Plan.objects.get(code="starter"),
        actor=None,
        expected_version=subscription.row_version,
        force=True,
    )
    with pytest.raises(err.PlanLimitReached):
        gate.require_capacity(company, "projects")


@pytest.mark.django_db
def test_preview_reports_direction_and_blocking(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    attach_plan(company, "professional")
    starter_limit = int(Plan.objects.get(code="starter").limits["projects"])
    make_projects(company, starter_limit + 1)

    client = auth_client(owner, company)
    down = client.get(f"{PREVIEW_URL}?plan_code=starter").json()
    assert down["direction"] == "downgrade"
    assert down["blocked"] is True
    assert down["over_limits"]
    assert down["proration"] == "none"

    up = client.get(f"{PREVIEW_URL}?plan_code=enterprise").json()
    assert up["direction"] == "upgrade"
    assert up["blocked"] is False


@pytest.mark.django_db
def test_change_to_same_plan_is_422(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")

    response = auth_client(owner, company).post(
        CHANGE_URL,
        {"plan_code": "starter", "expected_version": subscription.row_version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="same-1",
    )
    assert response.status_code == 422
    assert error_code(response) == "invalid_plan_change"


@pytest.mark.django_db
def test_unknown_plan_is_404(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")

    response = auth_client(owner, company).post(
        CHANGE_URL,
        {"plan_code": "no-such-plan", "expected_version": subscription.row_version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="ghost-1",
    )
    assert response.status_code == 404
    assert error_code(response) == "plan_not_found"


# =============================================================================
# 3. Идемпотентӣ ва қулфи оптимистӣ (§32)
# =============================================================================
@pytest.mark.django_db
def test_change_plan_is_idempotent_for_the_same_key(seeded_plans, make_company, auth_client):
    """Ду дархост бо ҲАМОН ``Idempotency-Key`` → ЯК тағйир ва ЯК ҳодиса."""
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    client = auth_client(owner, company)
    body = {"plan_code": "professional", "expected_version": subscription.row_version}

    first = client.post(CHANGE_URL, body, format="json", HTTP_IDEMPOTENCY_KEY="idem-1")
    second = client.post(CHANGE_URL, body, format="json", HTTP_IDEMPOTENCY_KEY="idem-1")

    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json()["plan_code"] == "professional"
    assert (
        SubscriptionEvent.objects.filter(
            subscription=subscription, event_type=SubscriptionEvent.EventType.PLAN_CHANGED
        ).count()
        == 1
    )


@pytest.mark.django_db
def test_second_request_with_stale_version_is_409(seeded_plans, make_company, auth_client):
    """Калиди ГУНОГУН, вале version кӯҳна → ``saas_stale_version``."""
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    client = auth_client(owner, company)
    stale = subscription.row_version

    first = client.post(
        CHANGE_URL,
        {"plan_code": "professional", "expected_version": stale},
        format="json",
        HTTP_IDEMPOTENCY_KEY="k-1",
    )
    assert first.status_code == 200

    second = client.post(
        CHANGE_URL,
        {"plan_code": "enterprise", "expected_version": stale},
        format="json",
        HTTP_IDEMPOTENCY_KEY="k-2",
    )
    assert second.status_code == 409
    assert error_code(second) == "saas_stale_version"


@pytest.mark.django_db
def test_change_plan_requires_idempotency_key(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")

    response = auth_client(owner, company).post(
        CHANGE_URL,
        {"plan_code": "professional", "expected_version": subscription.row_version},
        format="json",
    )
    assert response.status_code == 400
    assert error_code(response) == "idempotency_key_missing"


# =============================================================================
# 4. Бекоркунӣ ва барқарорсозӣ
# =============================================================================
@pytest.mark.django_db
def test_cancel_at_period_end_keeps_access(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")

    response = auth_client(owner, company).post(
        CANCEL_URL, {"at_period_end": True, "reason": "гарон"}, format="json"
    )
    assert response.status_code == 200

    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is True
    # Ҳолат ДАСТ НАХӮРД — обуна ҳанӯз кор мекунад.
    assert subscription.status == S.ACTIVE
    assert subscription.is_active is True


@pytest.mark.django_db
def test_cancel_now_moves_to_cancelled(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")

    auth_client(owner, company).post(CANCEL_URL, {"at_period_end": False}, format="json")

    subscription.refresh_from_db()
    assert subscription.status == S.CANCELLED
    assert subscription.is_active is False


@pytest.mark.django_db
def test_reactivate_clears_pending_cancel(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    client = auth_client(owner, company)
    client.post(CANCEL_URL, {"at_period_end": True}, format="json")

    response = client.post(REACTIVATE_URL, {}, format="json")
    assert response.status_code == 200

    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is False
    assert subscription.status == S.ACTIVE


@pytest.mark.django_db
def test_reactivate_revives_a_cancelled_subscription(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter", status=S.CANCELLED)

    auth_client(owner, company).post(REACTIVATE_URL, {}, format="json")

    subscription.refresh_from_db()
    assert subscription.status == S.ACTIVE


# =============================================================================
# 5. Дарвозаи иҷозат
# =============================================================================
@pytest.mark.django_db
def test_subscription_view_cannot_change_plan(seeded_plans, make_company, make_user, auth_client):
    """``subscription.view`` бе ``subscription.change`` → 403."""
    from apps.memberships.models import Membership, MemberType

    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    viewer = make_user()
    membership = Membership.objects.create(
        company=company, user=viewer, status=Membership.Status.ACTIVE, member_type=MemberType.STAFF
    )
    grant(membership, "subscription.view")

    response = auth_client(viewer, company).post(
        CHANGE_URL,
        {"plan_code": "professional", "expected_version": subscription.row_version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="viewer-1",
    )
    assert response.status_code == 403
    assert error_code(response) == "permission_denied"


@pytest.mark.django_db
def test_usage_endpoint_reports_limits_and_percent(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    attach_plan(company, "starter")
    make_projects(company, 2)

    response = auth_client(owner, company).get(USAGE_URL)
    assert response.status_code == 200
    body = response.json()
    metrics = {item["resource"]: item for item in body["metrics"]}
    assert metrics["projects"]["current"] == 2
    assert metrics["projects"]["limit"] == int(Plan.objects.get(code="starter").limits["projects"])
    assert metrics["projects"]["percent"] is not None
    assert metrics["projects"]["over_limit"] is False


@pytest.mark.django_db
def test_usage_percent_is_null_for_unlimited(seeded_plans, make_company, auth_client):
    """``None`` = бемаҳдудият; фоизи он маъно надорад ва ``0`` гумроҳкунанда буд."""
    company, owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    subscription.limits = {**(subscription.limits or {}), "projects": None}
    subscription.save()

    body = auth_client(owner, company).get(USAGE_URL).json()
    metrics = {item["resource"]: item for item in body["metrics"]}
    assert metrics["projects"]["limit"] is None
    assert metrics["projects"]["percent"] is None
