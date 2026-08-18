"""W2-C — иҷрои ВОҚЕИИ давраи ҳаёти обуна (бекоркунӣ, барқарорсозӣ, хотима).

Ин файл се сӯрохии ба ҳам вобастаро мебандад, ки ҳамаашон дар stack-и ЗИНДА
исбот шуданд ва ҳамаашон ба ЯК натиҷа мебурданд — «хидмати ройгони абадӣ»:

1. **``cancel_at_period_end`` иҷрокунанда надошт.** Парчам гузошта мешуд ва
   ҳеҷ сатри код онро намехонд, то обунаро хотима диҳад. Обунаи бо давраи 65
   рӯз дар ГУЗАШТА ҳамоно ``active`` бо ҳамаи entitlement-ҳои кушода буд.
2. **``reactivate`` давраи нави РОЙГОН медод** ва ``suspended``-ро мекушод.
   Ҳалқаи ``cancel`` → ``reactivate``, ки ҳар 29 рӯз такрор мешуд,
   ``current_period_end``-ро ҳамеша дар оянда нигоҳ медошт ва
   ``generate_recurring_invoices`` ҳеҷ гоҳ ба шарти худ намерасид.
3. **``change_plan`` ҳолати обунаро намесанҷид.** Занҷири
   ``cancel`` → ``change-plan(professional)`` → ``reactivate`` дар СЕ дархост ва
   БЕ ЯГОН пардохт ба «фаъол + плани гаронтар» мебурд.

Тестҳо қасдан дар файли ҶУДО ҳастанд: ``test_saas_subscription.py`` рафтори
ПЕШТАРАи ҳамин функсияҳоро тавсиф мекунад ва он ҷо мондани ду ҳақиқат
хонандаро гумроҳ мекард.
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.subscriptions import services_billing, tasks_billing
from apps.subscriptions import services_subscription as lifecycle
from apps.subscriptions.models import Plan, Subscription
from apps.subscriptions.models_billing import BillingInvoice, InvoiceStatus, PaymentStatus
from tests.test_saas_subscription import attach_plan, error_code

CANCEL_URL = "/api/v1/subscriptions/cancel/"
CHANGE_URL = "/api/v1/subscriptions/change-plan/"
REACTIVATE_URL = "/api/v1/subscriptions/reactivate/"

S = Subscription.Status


@pytest.fixture
def seeded_plans(db):
    """Каталоги планҳо.

    Аз нав эълон мешавад, на import: import-и fixture онро дар ҳарду модул
    сабт мекунад ва ``ruff`` онро ҳамчун ``F811`` мехонад — ҳамон қоидаи
    ``test_saas_billing.py``.
    """
    call_command("seed_plans")


def with_period(subscription: Subscription, *, days_left: int) -> Subscription:
    """Давраи ҳисоби ошкор — ҳар тести ин файл ба он такя мекунад."""
    now = timezone.now()
    subscription.current_period_start = now - dt.timedelta(days=30 - days_left)
    subscription.current_period_end = now + dt.timedelta(days=days_left)
    subscription.save(update_fields=["current_period_start", "current_period_end"])
    return subscription


def open_invoice(company, subscription=None, *, days_overdue: int | None = None) -> BillingInvoice:
    now = timezone.now()
    invoice = services_billing.create_invoice(
        company,
        subscription=subscription,
        plan_code="starter",
        period_start=now - dt.timedelta(days=30),
        period_end=now,
        lines=[{"description": "Обунаи моҳона", "quantity": "1", "unit_price": "490.00"}],
    )
    if days_overdue is not None:
        invoice.due_date = timezone.localdate(now) - dt.timedelta(days=days_overdue)
        invoice.save(update_fields=["due_date"])
    return invoice


# =============================================================================
# 1. `cancel(at_period_end=True)` акнун ``ends_at`` мегузорад
# =============================================================================
@pytest.mark.django_db
def test_cancel_at_period_end_sets_ends_at_to_the_period_end(seeded_plans, make_company):
    """Бе ``ends_at`` парчам ҳеҷ гоҳ ба ҳақиқат табдил намеёфт."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=10)

    lifecycle.cancel(subscription, at_period_end=True)

    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is True
    assert subscription.ends_at == subscription.current_period_end
    # Дар ДОХИЛИ давра дастрасӣ ҳамоно кор мекунад — ин ҳақи муштарӣ аст.
    assert subscription.is_active is True


@pytest.mark.django_db
def test_access_closes_by_itself_once_the_paid_period_is_over(seeded_plans, make_company):
    """Мудофиаи АВВАЛ: ҳеҷ вазифаи фонӣ лозим нест."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=1)
    lifecycle.cancel(subscription, at_period_end=True)

    subscription.refresh_from_db()
    subscription.ends_at = timezone.now() - dt.timedelta(minutes=1)
    subscription.save(update_fields=["ends_at"])

    # Ҳолат ҳанӯз ``active`` аст (онро вазифа иваз мекунад), вале ДАСТРАСӢ не.
    assert subscription.status == S.ACTIVE
    assert subscription.is_active is False


@pytest.mark.django_db
def test_cancel_without_a_period_derives_one_instead_of_cutting_access(seeded_plans, make_company):
    """``current_period_end=NULL`` на «абадӣ фаъол» аст, на «фавран хомӯш».

    ``provision_company`` обунаро БЕ давраи ҳисоб месозад. ``NULL`` гузоштани
    ``ends_at`` сӯрохии «ройгони абадӣ»-ро бармегардонд; гузоштани ``now``
    бошад муштариро барои бекоркунӣ ҶАЗО медод — дар ҳоле ки маҳз маънои
    ``at_period_end=True`` «то охири давра кор кун» аст.
    """
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    Subscription.objects.filter(pk=subscription.pk).update(
        current_period_end=None, starts_at=timezone.now()
    )
    subscription.refresh_from_db()

    lifecycle.cancel(subscription, at_period_end=True)

    subscription.refresh_from_db()
    assert subscription.ends_at is not None
    assert subscription.ends_at > timezone.now()
    assert subscription.is_active is True


# =============================================================================
# 2. Вазифаи нави `expire_subscriptions`
# =============================================================================
@pytest.mark.django_db
def test_expire_subscriptions_closes_a_cancelled_subscription_whose_period_is_over(
    seeded_plans, make_company
):
    """Мудофиаи ДУЮМ: ``status`` низ ба ҳақиқат меояд."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=-65)
    Subscription.objects.filter(pk=subscription.pk).update(cancel_at_period_end=True)

    result = tasks_billing.expire_subscriptions(now=timezone.now())

    subscription.refresh_from_db()
    assert result["processed"] == 1
    assert subscription.status == S.EXPIRED
    assert subscription.is_active is False


@pytest.mark.django_db
def test_expire_subscriptions_leaves_a_running_period_alone(seeded_plans, make_company):
    """Муштарӣ то охири давраи ПАРДОХТААШ ҳақ дорад — вазифа онро даст намезанад."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=10)
    lifecycle.cancel(subscription, at_period_end=True)

    result = tasks_billing.expire_subscriptions(now=timezone.now())

    subscription.refresh_from_db()
    assert result["processed"] == 0
    assert subscription.status == S.ACTIVE
    assert subscription.is_active is True


@pytest.mark.django_db
def test_expire_subscriptions_ignores_a_subscription_without_the_flag(seeded_plans, make_company):
    """Обунаи муқаррарии давраш гузашта кори ``generate_recurring_invoices`` аст."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=-40)

    result = tasks_billing.expire_subscriptions(now=timezone.now())

    subscription.refresh_from_db()
    assert result["scanned"] == 0
    assert subscription.status == S.ACTIVE


@pytest.mark.django_db
def test_expire_subscriptions_is_idempotent(seeded_plans, make_company):
    """Иҷрои дуюм ҳеҷ чизро дубора коркард намекунад."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=-65)
    Subscription.objects.filter(pk=subscription.pk).update(cancel_at_period_end=True)

    tasks_billing.expire_subscriptions(now=timezone.now())
    second = tasks_billing.expire_subscriptions(now=timezone.now())

    assert second["processed"] == 0
    subscription.refresh_from_db()
    assert subscription.status == S.EXPIRED


# =============================================================================
# 3. `reactivate` дигар давраи ройгон намедиҳад
# =============================================================================
@pytest.mark.django_db
def test_reactivate_does_not_grant_a_fresh_thirty_day_period(seeded_plans, make_company):
    """Қалби ҳалқаи «ройгони абадӣ»."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=3)
    original_end = subscription.current_period_end

    lifecycle.cancel(subscription, at_period_end=False)
    subscription.refresh_from_db()
    assert subscription.status == S.CANCELLED

    lifecycle.reactivate(subscription)

    subscription.refresh_from_db()
    assert subscription.status == S.ACTIVE
    assert subscription.current_period_end == original_end
    assert subscription.ends_at is None


@pytest.mark.django_db
def test_a_repeated_cancel_reactivate_loop_never_extends_the_period(seeded_plans, make_company):
    """Шаш даъвати пайдарпай — давра бояд ҲАМОН бимонад."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=3)
    original_end = subscription.current_period_end

    for _ in range(3):
        lifecycle.cancel(subscription, at_period_end=False)
        subscription.refresh_from_db()
        lifecycle.reactivate(subscription)
        subscription.refresh_from_db()

    assert subscription.current_period_end == original_end


@pytest.mark.django_db
def test_reactivate_is_refused_while_an_unpaid_invoice_exists(seeded_plans, make_company):
    """Бе ин дарвоза ширкат қарзи худро аз занҷири dunning пинҳон мекард."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter", status=S.CANCELLED), days_left=3)
    invoice = open_invoice(company, subscription)
    assert invoice.status == InvoiceStatus.OPEN

    with pytest.raises(err.SubscriptionUnpaidInvoices) as excinfo:
        lifecycle.reactivate(subscription)

    assert excinfo.value.details["count"] == 1
    subscription.refresh_from_db()
    assert subscription.status == S.CANCELLED


@pytest.mark.django_db
def test_a_pending_cancellation_can_still_be_undone_with_an_open_invoice(
    seeded_plans, make_company
):
    """Дарвозаи ҳисобнома ба роҳи «бекориро бекор кун» тааллуқ НАДОРАД.

    Обунаи фаъол қариб ҳамеша ҳисобномаи ``open``-и мӯҳлаташ нарасида дорад.
    Манъи ин роҳ корбарро дар дом мемонд — ва он роҳ ҳеҷ давра ва ҳеҷ
    дастрасии иловагӣ намедиҳад.
    """
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=10)
    open_invoice(company, subscription)
    lifecycle.cancel(subscription, at_period_end=True)

    lifecycle.reactivate(subscription)

    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is False
    assert subscription.ends_at is None
    assert subscription.status == S.ACTIVE


# =============================================================================
# 4. `suspended` → `active` танҳо бо пардохти ВОҚЕӢ
# =============================================================================
@pytest.mark.django_db
def test_a_suspended_subscription_cannot_reactivate_itself(seeded_plans, make_company):
    """Ширкати барои НАПАРДОХТАН хомӯшшуда бо ЯК даъват барнамегардад."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter", status=S.SUSPENDED), days_left=3)

    with pytest.raises(err.SubscriptionPaymentRequired):
        lifecycle.reactivate(subscription)

    subscription.refresh_from_db()
    assert subscription.status == S.SUSPENDED
    assert subscription.is_active is False


@pytest.mark.django_db
def test_the_suspended_to_active_edge_is_closed_at_the_transition_matrix_too(
    seeded_plans, make_company
):
    """Мудофиаи дуюм: ҳар даъваткунандаи ДИГАР низ бе пардохт намегузарад."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter", status=S.SUSPENDED), days_left=3)

    with pytest.raises(err.SubscriptionPaymentRequired):
        lifecycle.activate(subscription, reason="манам оператор")

    subscription.refresh_from_db()
    assert subscription.status == S.SUSPENDED


@pytest.mark.django_db
def test_a_real_payment_revives_a_suspended_subscription(seeded_plans, make_company):
    """Роҳи ЯГОНАи бозгашт — пули воқеӣ, ки ҳисобномаро мепӯшад."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter", status=S.SUSPENDED), days_left=-5)
    invoice = open_invoice(company, subscription, days_overdue=5)

    services_billing.record_payment(
        company,
        invoice=invoice,
        external_id="revive-1",
        amount=invoice.total,
        currency=invoice.currency,
    )

    invoice.refresh_from_db()
    subscription.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID
    assert subscription.status == S.ACTIVE
    assert subscription.is_active is True


@pytest.mark.django_db
def test_paying_one_invoice_while_another_is_owed_does_not_revive(seeded_plans, make_company):
    """Пардохти як ҳисобнома қарзи БОҚИМОНДАро намебахшад.

    *** СӮРОХЕ, КИ ИН ТЕСТ ОНРО МЕБАНДАД ***

    Мо роҳи `reactivate`-ро бо дарвозаи «ҳисобномаи пардохтнашуда ҳаст?»
    бастем. Вале роҳи ПАРДОХТ ҳамон сӯрохро аз дари паҳлуӣ кушода мемонд:
    `_revive_subscription_after_payment` ҲАР ҳисобномаро, ки `paid` мешуд,
    ҳамчун сабаби зиндакунӣ мешумурд. Яъне ширкати боздошта метавонист як
    ҳисобномаи хурдро пардохт кунад, обунаи худро зинда созад ва қарзи
    аслиро пардохт накунад.

    Ин фарзия нест: маҳз ҳамин рафторро `seed_saas_demo` ошкор кард —
    сенарияи `d` бо пардохти ҳисобномаи ду моҳ пеш хомӯшона `active` мешуд.
    """
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter", status=S.SUSPENDED), days_left=-5)
    small = open_invoice(company, subscription, days_overdue=40)
    big = open_invoice(company, subscription, days_overdue=5)

    services_billing.record_payment(
        company,
        invoice=small,
        external_id="partial-debt-1",
        amount=small.total,
        currency=small.currency,
    )

    small.refresh_from_db()
    subscription.refresh_from_db()
    assert small.status == InvoiceStatus.PAID
    assert subscription.status == S.SUSPENDED, "қарзи боқимонда бояд обунаро хомӯш нигоҳ дорад"

    # Ва вақте ҚАРЗИ ОХИРИН низ пӯшида шуд — бозгашт кор мекунад.
    services_billing.record_payment(
        company,
        invoice=big,
        external_id="partial-debt-2",
        amount=big.total,
        currency=big.currency,
    )

    subscription.refresh_from_db()
    assert subscription.status == S.ACTIVE


@pytest.mark.django_db
def test_a_partial_payment_does_not_revive_a_suspended_subscription(seeded_plans, make_company):
    """Як сомонӣ набояд ширкати хомӯшшударо кушояд."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter", status=S.SUSPENDED), days_left=-5)
    invoice = open_invoice(company, subscription, days_overdue=5)

    services_billing.record_payment(
        company,
        invoice=invoice,
        external_id="partial-1",
        amount="1.00",
        currency=invoice.currency,
    )

    invoice.refresh_from_db()
    subscription.refresh_from_db()
    assert invoice.status != InvoiceStatus.PAID
    assert subscription.status == S.SUSPENDED


@pytest.mark.django_db
def test_a_failed_payment_does_not_revive_a_suspended_subscription(seeded_plans, make_company):
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter", status=S.SUSPENDED), days_left=-5)
    invoice = open_invoice(company, subscription, days_overdue=5)

    services_billing.record_payment(
        company,
        invoice=invoice,
        external_id="failed-1",
        amount=invoice.total,
        currency=invoice.currency,
        status=PaymentStatus.FAILED,
        failure_reason="маблағи нокифоя",
    )

    subscription.refresh_from_db()
    assert subscription.status == S.SUSPENDED


# =============================================================================
# 5. `change_plan` ҳолати обунаро месанҷад
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("dead_status", [S.CANCELLED, S.EXPIRED, S.SUSPENDED])
def test_change_plan_is_refused_for_a_dead_subscription(seeded_plans, make_company, dead_status):
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter", status=dead_status)
    target = Plan.objects.get(code="professional")

    with pytest.raises(err.InvalidPlanChange) as excinfo:
        lifecycle.change_plan(
            subscription, new_plan=target, expected_version=subscription.row_version
        )

    assert excinfo.value.details["reason"] == "subscription_not_live"
    subscription.refresh_from_db()
    assert subscription.plan_code == "starter"


@pytest.mark.django_db
@pytest.mark.parametrize("live_status", [S.TRIAL, S.ACTIVE, S.PAST_DUE, S.GRACE_PERIOD])
def test_change_plan_still_works_for_a_live_subscription(seeded_plans, make_company, live_status):
    """Регрессия: пасткунӣ маҳз дар ``past_due`` роҳи баромадан аз қарз аст."""
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter", status=live_status)
    target = Plan.objects.get(code="professional")

    lifecycle.change_plan(subscription, new_plan=target, expected_version=subscription.row_version)

    subscription.refresh_from_db()
    assert subscription.plan_code == "professional"
    assert subscription.status == live_status


@pytest.mark.django_db
def test_the_free_upgrade_chain_breaks_at_the_second_request(
    seeded_plans, make_company, auth_client
):
    """Занҷири зиндаи verifier: ``cancel`` → ``change-plan`` → ``reactivate``."""
    company, owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=3)
    client = auth_client(owner, company)

    assert client.post(CANCEL_URL, {"at_period_end": False}, format="json").status_code == 200
    subscription.refresh_from_db()

    response = client.post(
        CHANGE_URL,
        {"plan_code": "professional", "expected_version": subscription.row_version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="chain-1",
    )

    assert response.status_code == 422
    assert error_code(response) == "invalid_plan_change"
    subscription.refresh_from_db()
    assert subscription.plan_code == "starter"


# =============================================================================
# 6. Ҷараёни МУҚАРРАРӢ — регрессия нашавад
# =============================================================================
@pytest.mark.django_db
def test_the_ordinary_cancel_then_undo_flow_still_works_over_http(
    seeded_plans, make_company, auth_client
):
    company, owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter"), days_left=12)
    original_end = subscription.current_period_end
    client = auth_client(owner, company)

    assert client.post(CANCEL_URL, {"at_period_end": True}, format="json").status_code == 200
    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is True
    assert subscription.is_active is True

    assert client.post(REACTIVATE_URL, {}, format="json").status_code == 200
    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is False
    assert subscription.ends_at is None
    assert subscription.current_period_end == original_end
    assert subscription.is_active is True


@pytest.mark.django_db
def test_reviving_a_cancelled_subscription_without_debt_still_works(seeded_plans, make_company):
    """Регрессия: роҳи ``cancelled → active`` бе қарз бояд боз шавад."""
    company, _owner, _m = make_company()
    subscription = with_period(attach_plan(company, "starter", status=S.CANCELLED), days_left=6)

    lifecycle.reactivate(subscription)

    subscription.refresh_from_db()
    assert subscription.status == S.ACTIVE
    assert subscription.is_active is True


@pytest.mark.parametrize(
    ("code", "status"),
    sorted(
        {
            ErrorCode.SUBSCRIPTION_UNPAID_INVOICES: 409,
            ErrorCode.SUBSCRIPTION_PAYMENT_REQUIRED: 409,
        }.items()
    ),
)
def test_the_new_error_codes_are_declared_in_all_three_places(code, status):
    """``ErrorCode`` + ``DEFAULT_HTTP_STATUS`` + синфи ``AppError``.

    Камбудии классикӣ: код дар реестр илова мешавад, вале ҷадвали статус
    фаромӯш мемонад ва ҳар истисно ба ҷои 409 хомӯшона 500 медиҳад.
    """
    declared = {
        value
        for name, value in vars(ErrorCode).items()
        if not name.startswith("_") and isinstance(value, str)
    }
    assert code in declared
    assert DEFAULT_HTTP_STATUS[code] == status

    classes = [
        obj
        for obj in vars(err).values()
        if isinstance(obj, type)
        and issubclass(obj, err.AppError)
        and getattr(obj, "code", "") == code
    ]
    assert len(classes) == 1, f"барои «{code}» дақиқан як синф лозим аст"
    assert classes[0]().http_status == status


@pytest.mark.django_db
def test_reviving_a_subscription_without_a_period_bootstraps_one(seeded_plans, make_company):
    """Давраи ``NULL`` обунаро аз ҳисобномадиҳӣ БЕРУН мемонд — сӯрохии дигар."""
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter", status=S.CANCELLED)
    Subscription.objects.filter(pk=subscription.pk).update(
        current_period_start=None, current_period_end=None
    )
    subscription.refresh_from_db()

    lifecycle.reactivate(subscription)

    subscription.refresh_from_db()
    assert subscription.current_period_end is not None
