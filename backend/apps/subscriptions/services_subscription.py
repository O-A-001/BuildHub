"""Давраи ҳаёти обуна — trial, ивази план, бекоркунӣ (Phase 11.7 + 11.10).

*** МАТРИТСАИ ГУЗАРИШ — ЯГОНА ҶОЙ ***

Обуна ҳафт ҳолат дорад ва байни онҳо на ҳама роҳ равост. Агар гузариш дар ҳар
ҷои даъват «дастӣ» навишта мешуд (``subscription.status = "active"``), рӯзе
обунаи ``cancelled`` аз задачаи фонӣ ба ``past_due`` мебаромад ва ҳисоботи
churn бемаъно мешуд. ``ALLOWED_TRANSITIONS`` ин масъаларо дар як ҷадвал
мебандад ва ``_transition`` ягона роҳи навиштани ``status`` аст.

Ҷадвалро хондан лозим аст на ҳамчун бюрократия, балки ҳамчун қарори бизнес:

* ``trial → active`` — муштарӣ пул дод;
* ``trial → expired`` — вақт гузашт ва пул наомад (на ``cancelled``: касе
  қарор нагирифт, танҳо соат кор кард);
* ``active → past_due → grace_period → suspended`` — зинаҳои қарз. ``grace``
  байни «пул наомад» ва «хомӯш» ҶУДО меистад: бе он ягона роҳ фавран бастани
  ширкат буд;
* ``suspended → active`` — барқарорсозӣ пас аз пардохт;
* ``cancelled`` аз ҳар ҳолати зинда — ин ҚАРОРи корбар аст ва ҳамеша раво;
* аз ``expired``/``cancelled`` танҳо ``active`` (реактиватсия) — ба ``past_due``
  баргаштан маъно надорад.

*** UPGRADE ФАВРАН, DOWNGRADE БО ДАРВОЗА (§12) ***

Upgrade ҳеҷ монеа надорад: ҳадди нав калонтар аст ва ҳеҷ маълумот зери хатар
намеафтад.

Downgrade метавонад ба ҳолате барад, ки ширкат аллакай 30 лоиҳа дорад, вале
плани нав 10-ро иҷозат медиҳад. Се роҳи назариявӣ:

1. **ҳазфи худкор** — комилан МАНЪ (§12). Ҳеҷ система набояд маълумоти
   муштариро аз сабаби плани арзонтар нест кунад;
2. **рад** — ``DOWNGRADE_USAGE_EXCEEDED`` (409) бо ``details.over_limits``.
   Рафтори ПЕШФАРЗ. Муштарӣ мебинад, ки маҳз чӣ зиёд аст ва худаш тоза мекунад;
3. **иҷозати ошкор** — ``?force=true`` бо иҷозати ``subscription.change``.
   План иваз мешавад, ҳамаи маълумот боқӣ мемонад, ва обуна ба ҳолати
   «over limit» меафтад: сохтани объекти НАВ баста мешавад (ин худ ба худ аз
   ``require_capacity`` меояд), вале мавҷудаҳо кор мекунанд.

Роҳи сеюм маҳз барои он ҳаст, ки роҳи дуюм танҳо метавонад муштариро дар дом
нигоҳ дорад: ширкате, ки пул надорад, наметавонад плани гаронро тарк кунад ва
ба ҷои downgrade умуман меравад.

*** ЧАРО ДАВРАИ ҲИСОБ ҲАНГОМИ ИВАЗИ ПЛАН ДАСТ НАМЕХӮРАД ***

Ин қарори ошкор аст. Пропоратсия (proration) ду чизи иловагӣ талаб мекунад:
ҳуҷҷати credit note ва ҳисоби қисми истифоданашудаи давра. Ҳарду дар ин мавҷ
СОХТА НАШУДАНД, ва тақлиди онҳо (масалан «давраро аз нав сар кун») муштариро
ду бор ҳисоб мекард. Бинобар ин: entitlement-ҳо ФАВРАН иваз мешаванд, вале
пул аз ҳисобномаи ДАВРАИ ОЯНДА гирифта мешавад. Ин дар ``details``-и preview
низ ошкоро гуфта мешавад (``proration: "none"``).

*** ИДЕМПОТЕНТӢ (§32) ***

``change_plan`` се қабати ҳимоя дорад:

1. ``@idempotent`` дар қабати view (``Idempotency-Key``) — такрори ШАБАКАВӢ;
2. ``select_for_update`` — ду дархости ҲАМЗАМОН навбат мегиранд;
3. ``expected_version`` — дархости дуюм version-и кӯҳнаро мебарад ва
   ``saas_stale_version`` (409) мегирад.

Танҳо якум кофӣ набуд: ду дархост бо калидҳои ГУНОГУН ҳамон тағйирро ду бор
иҷро мекарданд.

*** ЗАНҶИРИ PROVIDER (Phase 17.1) — ЧАРО ӮРО НАВАСЛ ГУЗОШТАН МУМКИН НАБУД ***

То ин фаза ``cancel``/``change_plan`` ба ``billing_providers`` УМУМАН муроҷиат
намекарданд. Дар роҳи дастӣ ин намоён набуд (``ManualProvider`` ҳамааш ``no-op``
аст), вале маънои он ин буд: рӯзи гузаштан ба provider-и воқеӣ ҳар роҳи
пардохтро аз нав навиштан лозим мешуд — маҳз он коре, ки барои пешгирии он
абстраксия сохта шуда буд. Бадтараш, то он рӯз ҳар бекоркунӣ дар тарафи МО
кор мекард ва дар тарафи provider не: муштарӣ бекор мекард ва ҳисоби ӯ моҳи
оянда боз ҳам хонда мешуд.

Тартиб дар ҳар се амал ЯКХЕЛА аст ва он қасдан аст::

    қулф → валидатсия → ДАЪВАТИ PROVIDER → навиштани маҳаллӣ

Даъвати provider дар ДОХИЛИ транзаксия ва ПЕШ аз навиштан меистад. Се роҳи
дигар ҳама бадтаранд:

* «аввал маҳаллӣ, баъд provider» — нокомии provider ҳолати «дар мо бекор, дар
  ӯ фаъол» месохт, яъне муштарӣ пул медод ва хидмат намегирифт;
* «аввал provider, баъд транзаксия» — нокомии навиштани маҳаллӣ ҳолати
  баръаксро месохт;
* «баъд аз commit (``on_commit``)» — нокомии provider умуман ҲЕҶ ҶО намоён
  намешуд.

Нархи ин интихоб ошкор аст: қулфи сатр то анҷоми дархости шабака нигоҳ дошта
мешавад. Он бо ``STRIPE_TIMEOUT_SECONDS`` маҳдуд аст ва танҳо сатри ЯК обунаро
мебандад — ҳеҷ tenant-и дигар онро ҳис намекунад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.common import exceptions as err

from . import notifications as saas_notify
from . import services_email as emails
from . import services_entitlements as entitlements
from .billing_providers import BillingProvider, get_provider
from .limit_registry import LIMIT_CODES
from .models import Plan, Subscription, SubscriptionEvent

__all__ = [
    "ALLOWED_TRANSITIONS",
    "CHANGEABLE_STATUSES",
    "DIRECTION_DOWNGRADE",
    "DIRECTION_LATERAL",
    "DIRECTION_UPGRADE",
    "PAYMENT_ONLY_TRANSITIONS",
    "activate",
    "cancel",
    "change_plan",
    "expire",
    "mark_past_due",
    "over_limit_report",
    "preview_plan_change",
    "reactivate",
    "resolve_plan",
    "start_grace",
    "start_trial",
    "suspend",
    "sync_over_limit_state",
    "unpaid_invoice_numbers",
]

S = Subscription.Status

DIRECTION_UPGRADE = "upgrade"
DIRECTION_DOWNGRADE = "downgrade"
DIRECTION_LATERAL = "lateral"

#: Мӯҳлати пешфарзи давраи имтиёзӣ (рӯз) — аз ``past_due`` то ``suspended``.
DEFAULT_GRACE_DAYS = 7

#: Мӯҳлати давраи ҳисоб барои ҳар ``billing_period``.
PERIOD_DAYS = {"monthly": 30, "annual": 365}

#: Ҷадвали ягонаи гузариш — ниг. docstring-и модул.
ALLOWED_TRANSITIONS: dict[str, tuple[str, ...]] = {
    S.TRIAL: (S.ACTIVE, S.PAST_DUE, S.EXPIRED, S.CANCELLED),
    S.ACTIVE: (S.PAST_DUE, S.CANCELLED, S.EXPIRED, S.SUSPENDED),
    S.PAST_DUE: (S.ACTIVE, S.GRACE_PERIOD, S.SUSPENDED, S.CANCELLED, S.EXPIRED),
    S.GRACE_PERIOD: (S.ACTIVE, S.SUSPENDED, S.EXPIRED, S.CANCELLED),
    S.SUSPENDED: (S.ACTIVE, S.CANCELLED, S.EXPIRED),
    S.CANCELLED: (S.ACTIVE,),
    S.EXPIRED: (S.ACTIVE,),
}

#: Гузаришҳое, ки ҷадвал онҳоро раво мешуморад, вале ТАНҲО пардохти ВОҚЕӢ
#: онҳоро мекушояд.
#:
#: 【ЧАРО ҶАДВАЛИ ДУЮМ, НА БАРДОШТАНИ САТР АЗ ``ALLOWED_TRANSITIONS``】
#: ``suspended → active`` гузариши ДУРУСТ ва ЛОЗИМ аст: маҳз ҳамин роҳ ширкати
#: пулдодаро зинда мекунад. Бардоштани он аз ҷадвал роҳи барқарорсозиро УМУМАН
#: мебаст ва ``record_payment`` ба бунбаст меафтод. Масъала на дар ХУДИ гузариш,
#: балки дар ДАЪВАТКУНАНДАИ он аст: ``reactivate`` (як дархости HTTP аз ҳамон
#: соҳибе, ки бояд пул диҳад) набояд онро дошта бошад, ``record_payment`` бошад
#: бояд. Ҷадвали дуюм маҳз ҳамин фарқро сабт мекунад ва ҳар даъваткунандаи
#: ОЯНДАРО низ маҷбур мекунад ошкоро бигӯяд «ин ҷо пул воқеан омад».
#:
#: 【ЧАРО ИН МУДОФИАИ ДУЮМ АСТ】``reactivate`` худаш ҳам ``suspended``-ро рад
#: мекунад (ҷавоби ошкортар бо ``details``). Ин ҷадвал ҳимояи ҳар роҳи ДИГАР
#: аст — ҳар коде, ки фардо ``_transition(..., to_status=ACTIVE)``-ро бе фикри
#: пардохт менависад, ин ҷо меистад.
PAYMENT_ONLY_TRANSITIONS: frozenset[tuple[str, str]] = frozenset({(S.SUSPENDED, S.ACTIVE)})

#: Ҳолатҳое, ки ивази планро қабул мекунанд.
#:
#: 【ЧАРО ``LIVE_STATUSES``-и модел КОФӢ НЕСТ】``past_due`` дар он рӯйхат нест
#: (дастрасӣ ҳанӯз ҳаст, вале обуна дар қарз аст), вале ивази план маҳз он ҷо
#: бояд кор кунад: пасткунӣ ба плани арзонтар роҳи ВОҚЕИИ баромадан аз қарз аст.
#: Он чи манъ мешавад, обунаи МУРДА аст: ``cancelled``/``expired``/``suspended``.
#: Бе ин дарвоза занҷири ``cancel`` → ``change-plan(professional)`` →
#: ``reactivate`` дар СЕ дархост ва БЕ ЯГОН пардохт ба плани гаронтар мебурд.
CHANGEABLE_STATUSES: tuple[str, ...] = (S.TRIAL, S.ACTIVE, S.PAST_DUE, S.GRACE_PERIOD)


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def resolve_plan(plan_code: str) -> Plan:
    """Плани фаъоли архивнашуда ё ``PLAN_NOT_FOUND`` (404).

    Плани АРХИВШУДА қасдан 404 мегирад, на 422: аз нигоҳи мизоҷ он вуҷуд
    надорад. Обунаҳои мавҷуда бо он кор мекунанд (ниг. ``models.Plan``), вале
    ба он ГУЗАШТАН мумкин нест.
    """
    plan = Plan.objects.filter(code=(plan_code or "").strip()).first()
    if plan is None or plan.archived_at is not None or not plan.is_active:
        raise err.PlanNotFound(details={"plan_code": plan_code})
    return plan


def _plan_tier(plan: Plan | None) -> tuple[int, Decimal]:
    """«Зина»-и план барои муайян кардани самти гузариш.

    *** ЧАРО НАРХ ЯГОНА МЕЗОН БУДА НАМЕТАВОНАД ***

    Плани ``enterprise`` нархи ШАРТНОМАВӢ дорад ва дар каталог
    ``monthly_price = 0`` аст (``seed_plans``). Ранҷбандии танҳо аз рӯи нарх
    гузариши ``professional → enterprise``-ро «downgrade» мехонд — яъне
    беҳтарин плани мо ҳамчун пасткунӣ намоён мешуд ва дарвозаи §12 ба он
    беҳуда меафтод.

    Аз ин рӯ мезони АСОСӢ ``sort_order`` аст: он изҳори ХУДИ маҳсулот дар
    бораи тартиби зинаҳост ва ``seed_plans`` онро ошкоро мегузорад
    (trial → starter → professional → business → enterprise).

    Нарх мезони ДУЮМ мемонад — барои ду планои ҳамзина (масалан варианти
    моҳона ва солонаи ҳамон план). Нархи солона ба 12 тақсим мешавад, то
    ҳарду ба як миқёс оянд.
    """
    if plan is None:
        return (-1, Decimal("0.00"))
    if str(plan.billing_period) == "annual" and plan.annual_price:
        price = Decimal(plan.annual_price) / Decimal("12")
    else:
        price = Decimal(plan.monthly_price or 0)
    return (int(plan.sort_order or 0), price)


def _direction(current: Plan | None, new_plan: Plan) -> str:
    current_tier = _plan_tier(current)
    new_tier = _plan_tier(new_plan)
    if new_tier > current_tier:
        return DIRECTION_UPGRADE
    if new_tier < current_tier:
        return DIRECTION_DOWNGRADE
    return DIRECTION_LATERAL


def over_limit_report(company, plan: Plan) -> list[dict[str, Any]]:
    """Метрикаҳое, ки истифодаи ҶОРӢ аз ҳадди ин план зиёд аст.

    ``None`` = бемаҳдудият ва ҳеҷ гоҳ ба рӯйхат намеафтад (ниг.
    ``services_entitlements.get_limit``). Тартиб аз ``LIMIT_CODES`` меояд, то
    ҷавоб байни ду дархост ҷой иваз накунад.
    """
    limits = plan.limits or {}
    report: list[dict[str, Any]] = []
    for key in LIMIT_CODES:
        raw = limits.get(key, None)
        if raw is None:
            continue
        limit = int(raw)
        current = entitlements.get_usage(company, key)
        if current > limit:
            report.append({"resource": key, "current": current, "limit": limit})
    return report


@transaction.atomic
def sync_over_limit_state(company) -> list[str]:
    """Парчами «аз ҳад болотар»-ро бо истифодаи ВОҚЕӢ ҳамоҳанг мекунад.

    Рӯйхати захираҳои вайроншударо бармегардонад (холӣ = ҳама чиз хуб).

    *** ЧАРО ИН ФУНКСИЯ ЛОЗИМ ШУД (P1-3) ***

    То ин мавҷ ``over_limit_since`` ЯГОНА нависанда дошт — ``change_plan`` дар
    роҳи ``?force=true``. Ҳар ширкате, ки бо роҳи ДИГАР аз ҳад мебаромад
    (ҳудуди план дастӣ иваз шуд, ҳисобкунии нави ҳаҷм омад, маълумот аз роҳи
    бе ``consume_slot`` ворид шуд) абадӣ ``NULL`` мемонд. Баннери огоҳии
    ``/settings/usage`` сахт ба ``over_limit_since !== null`` баста аст —
    яъне вай ҲЕҶ ГОҲ намебаромад, дар ҳоле ки ҳисобкунакҳо сурх буданд.

    Ва баръакс: ҳеҷ чиз парчамро ПОК ҳам намекард. Ширкате, ки пас аз
    пасткунии маҷбурӣ маълумоти зиёдатиро ҳазф кард, баннери сурхро то абад
    мебурд. Ҳарду ним ҳамон як камбудӣ мебошанд ва ҳарду ин ҷо баста мешаванд.

    *** ЧАРО ``entitlements.get_limit``, НА ``over_limit_report`` ***

    ``over_limit_report`` ҳудудро аз ``plan.limits``-и як плани НОМЗАД мехонад
    — вай ба саволи «агар ба ин план гузарам, чӣ мешавад» ҷавоб медиҳад ва
    ``Subscription.limits``-и худи ширкатро (override) НОДИДА мегирад. Ин ҷо
    савол дигар аст: «ҳоло, бо ҳудудҳои ВОҚЕИИ ин ширкат, оё вай аз ҳад
    болотар аст?» ва ҷавоби он бояд бо ``UsageView`` СӮЗАН БА СӮЗАН рост ояд,
    вагарна ҷавоби API боз ҳам ба худ зид мешуд: ``over_limit: true`` дар
    метрика ва ``over_limit_since: null`` дар сатҳи боло.

    *** ЧАРО СОАТ АЗ НАВ ОҒОЗ НАМЕШАВАД ***

    ``over_limit_since`` ба саволи «АЗ КАЙ» ҷавоб медиҳад ва баннер маҳз ҳамон
    санаро нишон медиҳад. Гузоштани ``timezone.now()`` дар ҳар давр санаро
    ҳар рӯз «имрӯз» мекард — ҳам барои муштарӣ ва ҳам барои ҳисоботи
    платформа маънои худро гум мекард.
    """
    subscription = (
        Subscription.objects.select_for_update().order_by().filter(company=company).first()
    )
    if subscription is None:
        return []

    breached: list[str] = []
    for key in LIMIT_CODES:
        limit = entitlements.get_limit(company, key)
        if limit is None:
            # Бемаҳдудият — ҳеҷ гоҳ вайрон намешавад.
            continue
        if entitlements.get_usage(company, key) > limit:
            breached.append(key)

    # Санаи мавҷуда нигоҳ дошта мешавад; танҳо гузариши НАВ соатро оғоз мекунад.
    since = (subscription.over_limit_since or timezone.now()) if breached else None

    # *** ЧАРО ``UPDATE`` ШАРТӢ АСТ ***
    # Ин функсия аз задачаи ШАБОНА барои ҲАР ширкат даъват мешавад ва
    # аксарияти мутлақи онҳо дар ҳудуди худ мебошанд. Навиштани бешарт ҳар
    # шаб тамоми ҷадвали ``Subscription``-ро ба WAL мебурд ва — чизи
    # бадтарин — ``updated_at``-и ҳамаро ба «имшаб» иваз мекард, яъне савол
    # «ин обуна кай охирин бор тағйир ёфт?» абадӣ ҷавоби бемаъно мегирифт.
    if subscription.over_limit_since == since and subscription.over_limit_resources == breached:
        return breached

    subscription.over_limit_since = since
    subscription.over_limit_resources = breached
    subscription.save(update_fields=["over_limit_since", "over_limit_resources", "updated_at"])
    return breached


def preview_plan_change(subscription: Subscription, new_plan: Plan) -> dict[str, Any]:
    """Ҷавоби «агар ба ин план гузарам, чӣ мешавад» — БЕ ҳеҷ тағйир.

    Ин ягона роҳи он аст, ки UI тугмаи «Гузариш»-ро ПЕШ аз дархост хомӯш
    кунад ва рӯйхати зиёдатиро нишон диҳад. ``blocked`` танҳо барои downgrade
    ``True`` шуда метавонад.
    """
    direction = _direction(subscription.plan, new_plan)
    over = (
        over_limit_report(subscription.company, new_plan) if direction != DIRECTION_UPGRADE else []
    )
    return {
        "current_plan_code": subscription.plan_code,
        "new_plan_code": new_plan.code,
        "direction": direction,
        "blocked": bool(over),
        "over_limits": over,
        # Ошкоро эълон мешавад: дар ин мавҷ пропоратсия НЕСТ (ниг. docstring).
        "proration": "none",
        "effective": "immediate",
    }


def _record_event(
    subscription: Subscription,
    *,
    event_type: str,
    from_status: str = "",
    to_status: str = "",
    from_plan_code: str = "",
    to_plan_code: str = "",
    reason: str = "",
    actor=None,
    metadata: dict[str, Any] | None = None,
) -> SubscriptionEvent:
    return SubscriptionEvent.objects.create(
        company=subscription.company,
        subscription=subscription,
        event_type=event_type,
        from_status=from_status,
        to_status=to_status,
        from_plan_code=from_plan_code,
        to_plan_code=to_plan_code,
        reason=(reason or "")[:255],
        actor=actor,
        metadata=metadata or {},
    )


def _transition(
    subscription: Subscription,
    *,
    to_status: str,
    event_type: str,
    reason: str = "",
    actor=None,
    metadata: dict[str, Any] | None = None,
    extra_fields: dict[str, Any] | None = None,
    paid: bool = False,
) -> Subscription:
    """ЯГОНА роҳи навиштани ``Subscription.status``.

    Гузариши берун аз ҷадвал ``INVALID_PLAN_CHANGE`` (422) мегирад — ҳамон
    коде, ки «ин амал бо ҳолати ҷорӣ мувофиқ нест»-ро мегӯяд. Гузариш ба
    ҲАМОН ҳолат no-op аст ва ҳеҷ ҳодиса намесозад (идемпотентӣ барои задача).

    ``paid=True`` танҳо аз роҳи ПАРДОХТИ ВОҚЕӢ меояд (ниг.
    ``PAYMENT_ONLY_TRANSITIONS``). Он парчами «ин ҷо пул омад» аст ва
    даъваткунанда бояд онро ОШКОРО бигузорад — пешфарзи ``False`` кафолат
    медиҳад, ки коди фаромӯшкор дарвозаро хомӯшона нагузарад.
    """
    current = subscription.status
    if current == to_status:
        return subscription
    allowed = ALLOWED_TRANSITIONS.get(current, ())
    if to_status not in allowed:
        raise err.InvalidPlanChange(
            "Гузариши ҳолати обуна иҷозат дода намешавад.",
            details={"from": current, "to": to_status, "allowed": list(allowed)},
        )
    if not paid and (current, to_status) in PAYMENT_ONLY_TRANSITIONS:
        raise err.SubscriptionPaymentRequired(details={"from": current, "to": to_status})

    subscription.status = to_status
    fields = ["status", "row_version", "updated_at"]
    for key, value in (extra_fields or {}).items():
        setattr(subscription, key, value)
        fields.append(key)
    subscription.bump_version()
    subscription.save(update_fields=sorted(set(fields)))

    _record_event(
        subscription,
        event_type=event_type,
        from_status=current,
        to_status=to_status,
        to_plan_code=subscription.plan_code,
        reason=reason,
        actor=actor,
        metadata=metadata,
    )
    return subscription


def _period_end(plan: Plan | None, start) -> dt.datetime:
    days = PERIOD_DAYS.get(str(getattr(plan, "billing_period", "monthly")), 30)
    return start + dt.timedelta(days=days)


def _access_until(subscription: Subscription, now) -> dt.datetime:
    """То кай обунаи «дар охири давра бекоршуда» ҳанӯз кор мекунад.

    *** ЧАРО ЗАНҶИРИ БОЗГАШТ, НА ЯК МАЙДОН ***

    Ҷавоби асосӣ ``current_period_end`` аст — маҳз ҳамон давра, ки муштарӣ
    пардохт кардааст. Вале он метавонад ``NULL`` бошад: ``provision_company``
    обунаро БЕ давраи ҳисоб месозад ва ҳисобномаи аввал онро танҳо баъдтар
    мегузорад. Дар ин ҳолат:

    * ``now`` ҷавоби ҒАЛАТ аст — он дастрасиро дар ҳамон сония мебурд, дар
      ҳоле ки маҳз маънои ``at_period_end=True`` «то охири давра кор кун»
      мебошад. Ин ба муштарӣ ҷазои бекоркунӣ медод;
    * ``NULL`` гузоштан бадтар аст — он маҳз ҳамон сӯрохии «абадӣ фаъол»-ро
      бармегардонад, ки ин тамоми ислоҳ барои бастани он навишта шудааст.

    Ҷавоби рост ҳамон давраест, ки обуна МЕДОШТ: trial (``trial_ends_at``) ё
    давраи муқаррарии план аз ``starts_at``. Агар он аллакай гузашта бошад,
    натиҷа дар гузашта мемонад ва дастрасӣ дарҳол пӯшида мешавад — ин дуруст
    аст, зеро он давра воқеан тамом шудааст.
    """
    if subscription.current_period_end:
        return subscription.current_period_end
    if subscription.status == S.TRIAL and subscription.trial_ends_at:
        return subscription.trial_ends_at
    return _period_end(subscription.plan, subscription.starts_at or now)


def _lock(subscription: Subscription) -> Subscription:
    """Сатри ҳамин обунаро ҚУЛФ карда, нусхаи ТОЗАи онро бармегардонад.

    *** ЧАРО ``cancel``/``reactivate`` ҳам АКНУН қулф мегиранд ***

    То ин ислоҳ танҳо ``change_plan`` қулф дошт ва ин норасоии воқеӣ буд: ду
    даъвати ҳамзамони ``reactivate`` ҳарду санҷиши «ҳисобномаи пардохтнашуда
    ҳаст?»-ро дар як лаҳза мегузарониданд ва ҳарду ба навиштан мерасиданд.
    Санҷиш бе қулф маънои «дар лаҳзаи хондан рост буд» дорад, на «дар лаҳзаи
    навиштан рост аст» — маҳз ҳамон фарқе, ки ҳар дарвозаи молиявиро сӯрох
    мекунад.

    ``of=("self",)`` — ҳамон сабаби ``change_plan``: ``Subscription.plan``
    FK-и NULL-шаванда аст ва ``select_related`` ба ``LEFT OUTER JOIN`` меорад,
    ки PostgreSQL ба он ``FOR UPDATE`` намедиҳад.

    ``expected_version`` ин ҷо ТАЛАБ НАМЕШАВАД (фарқ аз ``change_plan``): он
    қарордоди API-ро иваз мекунад ва ҳар мизоҷи мавҷударо мешиканад. Қулф
    навиштани дукаратаро мебандад; тартиби ду дархости пайдарпай ин ҷо аҳамият
    надорад, зеро ҳарду амал идемпотентанд.
    """
    locked = (
        Subscription.objects.select_for_update(of=("self",))
        .order_by()
        .select_related("plan", "company")
        .filter(pk=subscription.pk)
        .first()
    )
    if locked is None:  # pragma: no cover — сатр байни ду қадам нест шуд
        raise err.SubscriptionNotFound()
    return locked


def _provider_for(subscription: Subscription) -> BillingProvider:
    """Provider-и ҲАМИН обуна (ниг. ``Subscription.provider``).

    *** ЧАРО КОДИ НОШИНОС ИН ҶО ХАТО МЕДИҲАД, НА БОЗГАШТ БА ``manual`` ***

    Обунаи бо ``provider="stripe"`` маънои онро дорад, ки пули он дар Stripe
    ҷорӣ мешавад. Агар калид аз танзимот бардошта шавад, бозгашти хомӯш ба
    ``ManualProvider`` бекоркуниро дар тарафи МО иҷро мекард ва дар тарафи
    Stripe не — яъне муштарӣ бекор мекард ва пардохти моҳи оянда ҳамоно
    гирифта мешуд, бе ҳеҷ аломати намоён. 422-и ошкор operator-ро маҷбур
    мекунад, ки конфигуратсияро барқарор кунад.
    """
    return get_provider(str(getattr(subscription, "provider", "") or "manual"))


# =============================================================================
# 1. Trial ва фаъолсозӣ
# =============================================================================
@transaction.atomic
def start_trial(company, plan: Plan, *, actor=None) -> Subscription:
    """Обунаро ба ҳолати ``trial``-и плани додашуда мебарад.

    Обунаи мавҷуда истифода мешавад, на нав: ``uq_subscription_one_per_company``
    сатри дуюмро намегузорад ва ``provision_company`` онро ҳамеша сохтааст.
    ``trial_days=0`` маънои «ин план trial надорад» дорад — обуна фавран
    ``active`` мешавад.
    """
    now = timezone.now()
    trial_days = int(plan.trial_days or 0)
    subscription = Subscription.objects.for_company(company).first()
    if subscription is None:  # pragma: no cover — provision онро месозад
        subscription = Subscription(company=company)

    previous = subscription.status if subscription.pk else ""
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = S.TRIAL if trial_days > 0 else S.ACTIVE
    subscription.starts_at = now
    subscription.trial_ends_at = now + dt.timedelta(days=trial_days) if trial_days else None
    subscription.current_period_start = now
    subscription.current_period_end = (
        now + dt.timedelta(days=trial_days) if trial_days else _period_end(plan, now)
    )
    subscription.changed_at = now
    subscription.bump_version()
    subscription.save()

    _record_event(
        subscription,
        event_type=(
            SubscriptionEvent.EventType.TRIAL_STARTED
            if trial_days
            else SubscriptionEvent.EventType.ACTIVATED
        ),
        from_status=previous,
        to_status=subscription.status,
        to_plan_code=plan.code,
        reason="start_trial",
        actor=actor,
        metadata={"trial_days": trial_days},
    )
    return subscription


@transaction.atomic
def activate(
    subscription: Subscription, *, reason: str = "payment", actor=None, paid: bool = False
) -> Subscription:
    """Обунаро ба ``active`` мебарад ва давраи навро мекушояд.

    Ҳамаи майдонҳои «қарз» ва «бекоркунӣ» тоза мешаванд: ҳолати нав бояд ҳеҷ
    пасмондаи ҳолати кӯҳнаро нагузорад, вагарна ``is_active`` баъдтар аз рӯи
    ``grace_until``/``ends_at``-и кӯҳна хулосаи ғалат мебаровард.

    *** ЧАРО ``cancel_at_period_end``/``ends_at`` ИН ҶО ТОЗА МЕШАВАНД ***

    ``activate`` давраи НАВро аз ``now`` мекушояд. Парчами «дар охири давра
    бекор кун» ба давраи КӮҲНА тааллуқ дошт ва он давра маҳз ҳозир пӯшида шуд;
    нигоҳ доштани он маънои онро дошт, ки давраи нави ПАРДОХТШУДА фавран бо
    ``ends_at``-и дар ГУЗАШТА буда тамғагузорӣ мешавад ва ``is_active``
    дарҳол ``False`` медиҳад — яъне муштарӣ пул медод ва дастрасӣ намегирифт.

    ``paid=True`` — «пул ВОҚЕАН омад». Танҳо бо он ``suspended → active``
    мегузарад (ниг. ``PAYMENT_ONLY_TRANSITIONS``); даъваткунандаи ягона
    ``services_billing.record_payment`` аст.
    """
    now = timezone.now()
    return _transition(
        subscription,
        to_status=S.ACTIVE,
        event_type=SubscriptionEvent.EventType.ACTIVATED,
        reason=reason,
        actor=actor,
        paid=paid,
        extra_fields={
            "grace_until": None,
            "ends_at": None,
            "cancel_at_period_end": False,
            "cancelled_at": None,
            "current_period_start": now,
            "current_period_end": _period_end(subscription.plan, now),
            "changed_at": now,
        },
    )


def unpaid_invoice_numbers(subscription: Subscription, *, limit: int = 20) -> list[str]:
    """Рақами ҳисобномаҳои ПАРДОХТНАШУДАи ҳамин ширкат (``open``/``past_due``).

    *** ЧАРО СКОПИ ШИРКАТ, НА СКОПИ ОБУНА ***

    ``BillingInvoice.subscription`` майдони NULL-шаванда аст: ҳисобномаи дастӣ
    (роҳи ``platform_admin``) метавонад ба обуна умуман пайваст набошад. Скопи
    обуна маҳз ҳамон ҳисобномаро НАМЕДИД ва дарвоза сӯрохи мегирифт. Ширкат як
    обунаи фаъол дорад (``uq_subscription_one_per_company``), бинобар ин ин ду
    скоп дар амал ҳамонанд — вале скопи ширкат ҳолати ноаёнро низ мебандад.

    Import-и дохилӣ: ``models_billing`` ба ин модул вобаста нест ва набояд
    даври import созад.
    """
    from .models_billing import BillingInvoice, InvoiceStatus

    return list(
        BillingInvoice.objects.filter(
            company_id=subscription.company_id,
            status__in=(InvoiceStatus.OPEN, InvoiceStatus.PAST_DUE),
        )
        .order_by("number")
        .values_list("number", flat=True)[:limit]
    )


# =============================================================================
# 2. Зинаҳои қарз
# =============================================================================
def mark_past_due(subscription: Subscription, *, reason: str = "payment_missing") -> Subscription:
    """``active``/``trial`` → ``past_due``. Дастрасӣ ҳанӯз кор мекунад."""
    return _transition(
        subscription,
        to_status=S.PAST_DUE,
        event_type=SubscriptionEvent.EventType.PAST_DUE,
        reason=reason,
    )


def start_grace(
    subscription: Subscription, *, days: int | None = None, reason: str = "grace"
) -> Subscription:
    """``past_due`` → ``grace_period`` бо мӯҳлати ``grace_until``.

    ``grace_until`` ҲАТМАН гузошта мешавад: бе он ``is_active`` давраи
    имтиёзиро АБАДӢ мехонд ва ширкати напардохта абадан кор мекард.
    """
    window = int(days if days is not None else DEFAULT_GRACE_DAYS)
    return _transition(
        subscription,
        to_status=S.GRACE_PERIOD,
        event_type=SubscriptionEvent.EventType.GRACE_STARTED,
        reason=reason,
        metadata={"grace_days": window},
        extra_fields={"grace_until": timezone.now() + dt.timedelta(days=window)},
    )


def suspend(subscription: Subscription, *, reason: str = "unpaid", actor=None) -> Subscription:
    """Дастрасӣ баста мешавад. МАЪЛУМОТ ДАСТ НАМЕХӮРАД."""
    result = _transition(
        subscription,
        to_status=S.SUSPENDED,
        event_type=SubscriptionEvent.EventType.SUSPENDED,
        reason=reason,
        actor=actor,
    )
    saas_notify.notify_company(
        company=subscription.company,
        event=saas_notify.COMPANY_SUSPENDED,
        data={"subscription_id": str(subscription.pk)},
        dedupe_key=f"{saas_notify.COMPANY_SUSPENDED}:{subscription.pk}:{result.row_version}",
    )
    suspend_to = _billing_email(subscription.company)
    emails.send_email_after_commit(
        template_code=emails.EmailTemplate.COMPANY_SUSPENDED,
        to=suspend_to,
        context={"company_name": subscription.company.name},
        locale=_billing_locale(subscription.company, suspend_to),
    )
    return result


def expire(subscription: Subscription, *, reason: str = "period_over") -> Subscription:
    """Мӯҳлат гузашт — ``expired``.

    ``expired`` аз ``cancelled`` ҶУДОСТ: якум натиҷаи СОАТ аст, дуюм қарори
    КОРБАР. Ҳисоботи churn ҳарду-ро ҷудо мехонад (ниг. ``models.Subscription``).
    """
    was_trial = subscription.status == S.TRIAL
    result = _transition(
        subscription,
        to_status=S.EXPIRED,
        event_type=(
            SubscriptionEvent.EventType.TRIAL_ENDED
            if was_trial
            else SubscriptionEvent.EventType.EXPIRED
        ),
        reason=reason,
        extra_fields={"ends_at": timezone.now()},
    )
    if was_trial:
        saas_notify.notify_company(
            company=subscription.company,
            event=saas_notify.TRIAL_EXPIRED,
            data={"subscription_id": str(subscription.pk)},
            dedupe_key=f"{saas_notify.TRIAL_EXPIRED}:{subscription.pk}",
        )
    return result


# =============================================================================
# 3. Бекоркунӣ ва барқарорсозӣ
# =============================================================================
@transaction.atomic
def cancel(
    subscription: Subscription,
    *,
    at_period_end: bool = True,
    reason: str = "",
    actor=None,
) -> Subscription:
    """Бекоркунӣ — ду роҳи КОМИЛАН ҷудо.

    ``at_period_end=True`` (пешфарз): обуна ҲОЗИР КОР МЕКУНАД ва танҳо парчами
    ``cancel_at_period_end`` гузошта мешавад. Ин рафтори дурусти маҳсулот аст —
    муштарӣ то охири давраи пардохтааш ҳақ дорад.

    ``at_period_end=False``: фавран ``cancelled``. Ин роҳи оператор аст (ё
    дархости ошкори муштарӣ) ва он ҳолати ҳақиқиро иваз мекунад.

    ``cancel_at_period_end`` ва ``status=cancelled`` ду чизи ГУНОГУНанд ва
    омехта кардани онҳо (ниг. ``models.Subscription``) яке аз домҳои асосии
    ҳар SaaS аст.

    Ҳарду роҳ ба provider ХАБАР медиҳанд ва маҳз бо ҳамон фарқият (ниг.
    docstring-и модул, бахши занҷири provider). Даъват ПАС аз санҷиши
    идемпотентӣ меистад: бекоркунии такрорӣ ҳеҷ дархости шабака намесозад.

    *** ЧАРО ``at_period_end=True`` АКНУН ``ends_at``-РО ҲАМ МЕГУЗОРАД ***

    То ин ислоҳ ин роҳ ТАНҲО парчам мегузошт ва дар тамоми код ҳеҷ сатре
    набуд, ки он парчамро хонда обунаро хотима диҳад: ``is_active``
    (``models.Subscription``) парчамро УМУМАН намебинад, ва ягона ҷои дигар —
    филтри ``generate_recurring_invoices`` — онро танҳо барои ХОРИҶ кардан
    истифода мебарад. Натиҷа ҳалқаи худтақвиятдиҳанда буд: ҳисобнома бароварда
    намешуд → ҳисобномаи мӯҳлатгузашта пайдо намешуд → ``process_past_due``
    ҳеҷ гоҳ зина намегузошт → обуна АБАДӢ фаъол мемонд ва ҳамаи entitlement-ҳо
    кушода буданд. Обунаи бо ``current_period_end``-и 65 рӯз дар гузашта дар
    stack-и зинда маҳз ҳамин рафторро нишон дод.

    ``ends_at = current_period_end`` мудофиаи АВВАЛ аст ва он ҳеҷ вазифаи фонӣ
    талаб намекунад: ``is_active`` ҳамин майдонро аллакай мехонад
    (``models.Subscription.is_active``), яъне дастрасӣ маҳз дар лаҳзаи дуруст
    худаш пӯшида мешавад. Мудофиаи ДУЮМ вазифаи ``expire_subscriptions`` аст,
    ки ҳолати ``status``-ро ҳам ба ҳақиқат меорад. Ҳарду лозиманд: якум
    дастрасиро дар вақт мебандад, дуюм ҳисоботи churn-ро рост мекунад.
    """
    now = timezone.now()
    locked = _lock(subscription)
    if at_period_end:
        if locked.cancel_at_period_end:
            return locked
        _provider_for(locked).cancel_subscription(locked, at_period_end=True)
        locked.cancel_at_period_end = True
        locked.cancelled_at = now
        # Дар тағйирёбандаи маҳаллӣ нигоҳ дошта мешавад, на аз `locked.ends_at`
        # хонда: майдони модел `null=True` аст ва хондани дубораи он назариявӣ
        # `None` медиҳад, дар ҳоле ки `_access_until` ҳамеша сана бармегардонад.
        access_until = _access_until(locked, now)
        locked.ends_at = access_until
        locked.bump_version()
        locked.save(
            update_fields=[
                "cancel_at_period_end",
                "cancelled_at",
                "ends_at",
                "row_version",
                "updated_at",
            ]
        )
        _record_event(
            locked,
            event_type=SubscriptionEvent.EventType.CANCELLED,
            from_status=locked.status,
            to_status=locked.status,
            to_plan_code=locked.plan_code,
            reason=reason or "cancel_at_period_end",
            actor=actor,
            metadata={"at_period_end": True, "ends_at": access_until.isoformat()},
        )
    elif locked.status != S.CANCELLED:
        _provider_for(locked).cancel_subscription(locked, at_period_end=False)
        _transition(
            locked,
            to_status=S.CANCELLED,
            event_type=SubscriptionEvent.EventType.CANCELLED,
            reason=reason or "cancel_now",
            actor=actor,
            metadata={"at_period_end": False},
            extra_fields={
                "cancel_at_period_end": True,
                "cancelled_at": now,
                "ends_at": now,
                # *** ЧАРО ИСТИНОДИ PROVIDER ТОЗА МЕШАВАД ***
                # Бекоркунии ФАВРӢ объекти обунаро дар тарафи provider нест
                # мекунад ва он дигар барқарор намешавад (``resume`` ба обунаи
                # нестшуда ҳатман хато медиҳад). Нигоҳ доштани идентификатори
                # мурда маънои онро дошт, ки реактиватсияи баъдӣ ба хатои
                # provider меафтад ва муштарӣ умуман барнамегашт. Тоза кардан
                # ҷавоби ростро медиҳад: барои бозгашт роҳи checkout лозим аст.
                "provider_subscription_id": "",
            },
        )

    cancel_to = _billing_email(locked.company)
    emails.send_email_after_commit(
        template_code=emails.EmailTemplate.SUBSCRIPTION_CANCELLED,
        to=cancel_to,
        context={
            "company_name": locked.company.name,
            "access_until": (
                locked.current_period_end.date().isoformat()
                if at_period_end and locked.current_period_end
                else now.date().isoformat()
            ),
        },
        locale=_billing_locale(locked.company, cancel_to),
    )
    return locked


@transaction.atomic
def reactivate(subscription: Subscription, *, actor=None, reason: str = "") -> Subscription:
    """Бекоркуниро баргардонида, обунаро ба ҳолати корӣ мебарорад.

    Ду ҳолати гуногун:

    * обуна ҲОЛО зинда аст ва танҳо ``cancel_at_period_end`` дорад → парчам
      (ва ``ends_at``-и ҳамроҳи он) бардошта мешавад, ҳолат даст намехӯрад.
      Обунаи provider ҲАНӮЗ ЗИНДА аст, бинобар ин ``resume_subscription``
      даъват мешавад — бе он парчами бекоркунӣ дар тарафи provider мемонд ва
      хидмат дар охири давра ҳамоно қатъ мешуд, дар ҳоле ки дар мизи кории
      муштарӣ обуна фаъол менамуд;
    * обуна ``cancelled``/``expired`` аст → ``active``. Ин ҷо ҳеҷ даъвати
      provider НЕСТ ва ин қасдан: обунаи ``cancelled`` дар тарафи provider
      аллакай нест шудааст (ниг. ``cancel``) ва барқарор намешавад. Роҳи
      дурусти бозгашти пул — checkout-и нав.

    *** ЧАРО ДАВРАИ ҲИСОБ ДИГАР АЗ НАВ СОХТА НАМЕШАВАД ***

    То ин ислоҳ роҳи дуюм ``current_period_start``/``current_period_end``-ро
    аз ``now`` АЗ НАВ мебаст, яъне ҳар барқарорсозӣ 30 рӯзи ройгон медод.
    Ҳалқаи ``cancel(at_period_end=False)`` → ``reactivate``, ки ҳар 29 рӯз
    такрор мешуд, ``current_period_end``-ро ҲАМЕША дар оянда нигоҳ медошт —
    ва шарти ``current_period_end__lte`` дар ``generate_recurring_invoices``
    ҳеҷ гоҳ иҷро намешуд. Обуна абадӣ ройгон кор мекард, бе ягон ҳисобнома.
    Шаш даъвати пайдарпай дар 250 мс ҳамааш 200 бармегардонданд.

    Акнун давра ДАВОМ мекунад: ``reactivate`` онро ДАСТ НАМЕЗАНАД. Агар давра
    аллакай гузашта бошад, обуна ба ҳисобномадиҳии МУҚАРРАРӢ бармегардад —
    ``generate_recurring_invoices`` дар иҷрои навбатии худ ҳисобномаи давраи
    навро мебарорад. Ягона истисно давраи КОМИЛАН холӣ аст (``NULL``): он ҷо
    чизе барои давом додан нест ва бе оғози давра обуна аз ҳисобномадиҳӣ БЕРУН
    мемонд (филтри вазифа ``current_period_end__isnull=False`` дорад), яъне
    ҳамон сӯрохии «ройгон» аз дари дигар бармегашт. Ҷои оғоз ``now`` нест,
    балки ``current_period_start``/``starts_at``-и АСЛӢ — вагарна ин истисно
    худаш ба тӯли давра табдил меёфт.

    *** ЧАРО ДУ ДАРВОЗА ***

    1. **ҳисобномаи пардохтнашуда** (``open``/``past_due``) → рад. Бе он
       ширкат метавонист бо ``cancel`` → ``reactivate`` қарзи худро аз назари
       занҷири dunning пинҳон кунад;
    2. **``suspended``** → рад. Ширкате, ки маҳз барои НАПАРДОХТАН тавассути
       ``past_due → grace_period → suspended`` хомӯш шудааст, набояд бо ЯК
       дархост худашро зинда кунад — вагарна тамоми механизми маҷбуркунии
       пардохт бекор мешавад. Ин дар ширкати ВОҚЕИИ demo (`Иншооти Рашт`, як
       ҳисобномаи пардохтнашуда) зинда исбот шуд. Роҳи ягона
       ``services_billing.record_payment`` аст (ниг. ``PAYMENT_ONLY_TRANSITIONS``).

    Дарвозаи ҳисобнома танҳо ба роҳи ЗИНДАКУНӢ тааллуқ дорад, на ба бардоштани
    парчами ``cancel_at_period_end``: обунаи фаъол ҳама вақт ҳисобномаи
    ``open``-и мӯҳлаташ ҳанӯз нарасида дорад ва манъи «бекориро бекор кун»
    барои он корбарро дар дом мемонд, дар ҳоле ки он роҳ ҳеҷ давра ва ҳеҷ
    дастрасии иловагӣ намедиҳад.
    """
    locked = _lock(subscription)
    if locked.cancel_at_period_end and locked.status in Subscription.LIVE_STATUSES:
        _provider_for(locked).resume_subscription(locked)
        locked.cancel_at_period_end = False
        locked.cancelled_at = None
        # ``cancel(at_period_end=True)`` ``ends_at``-ро гузошт — бе тоза кардани
        # он обуна дар охири ҳамон давра ҳамоно хомӯш мешуд ва «барқарорсозӣ»
        # танҳо як парчами намоишӣ мебуд.
        locked.ends_at = None
        locked.bump_version()
        locked.save(
            update_fields=[
                "cancel_at_period_end",
                "cancelled_at",
                "ends_at",
                "row_version",
                "updated_at",
            ]
        )
        _record_event(
            locked,
            event_type=SubscriptionEvent.EventType.REACTIVATED,
            from_status=locked.status,
            to_status=locked.status,
            to_plan_code=locked.plan_code,
            reason=reason or "reactivate",
            actor=actor,
            metadata={"cleared_cancel_at_period_end": True},
        )
        return locked

    if locked.status == S.SUSPENDED:
        raise err.SubscriptionPaymentRequired(details={"status": str(locked.status)})

    unpaid = unpaid_invoice_numbers(locked)
    if unpaid:
        raise err.SubscriptionUnpaidInvoices(
            details={"count": len(unpaid), "invoices": unpaid, "status": str(locked.status)}
        )

    extra_fields: dict[str, Any] = {
        "cancel_at_period_end": False,
        "cancelled_at": None,
        "grace_until": None,
        "ends_at": None,
        "changed_at": timezone.now(),
    }
    if locked.current_period_end is None:
        anchor = locked.current_period_start or locked.starts_at or timezone.now()
        extra_fields["current_period_start"] = anchor
        extra_fields["current_period_end"] = _period_end(locked.plan, anchor)

    result = _transition(
        locked,
        to_status=S.ACTIVE,
        event_type=SubscriptionEvent.EventType.REACTIVATED,
        reason=reason or "reactivate",
        actor=actor,
        extra_fields=extra_fields,
    )
    saas_notify.notify_company(
        company=locked.company,
        event=saas_notify.COMPANY_REACTIVATED,
        data={"subscription_id": str(locked.pk)},
        dedupe_key=f"{saas_notify.COMPANY_REACTIVATED}:{locked.pk}:{result.row_version}",
    )
    return result


# =============================================================================
# 4. Ивази план — қалби §12
# =============================================================================
@transaction.atomic
def change_plan(
    subscription: Subscription,
    *,
    new_plan: Plan,
    actor=None,
    expected_version: int,
    force: bool = False,
    reason: str = "",
    request=None,
) -> Subscription:
    """Планро иваз мекунад (upgrade фавран, downgrade бо дарвоза).

    Тартиб (ҳар қадам сабаби худро дорад):

    1. **қулфи сатр** — ду дархости ҳамзамон ин ҷо навбат мегиранд;
    2. **``expected_version``** — дархости дуюм version-и кӯҳнаро мебарад ва
       ``saas_stale_version`` (409) мегирад, яъне ду ``change_plan``-и
       ҳамзамон ЯК тағйир медиҳанд (§32);
    3. **валидатсия** — ҳамон план, плани архившуда → ``invalid_plan_change``;
    4. **дарвозаи downgrade** — истифодаи ҷорӣ аз ҳадди нав зиёд →
       ``downgrade_usage_exceeded`` (409) бо ``details.over_limits``, агар
       ``force`` набошад;
    5. **навиштан** — план, ``previous_plan_code``, ҳолати ``over_limit``;
    6. **ҳодиса + аудит + огоҳинома**.

    Маълумот ҲЕҶ ГОҲ нест намешавад — на дар роҳи оддӣ, на бо ``force``.
    """
    from apps.audit import services as audit

    # *** ЧАРО ``of=("self",)`` ***
    # ``Subscription.plan`` FK-и NULL-шаванда аст, бинобар ин
    # ``select_related("plan")`` ба SQL ``LEFT OUTER JOIN`` меорад. PostgreSQL
    # бошад ``FOR UPDATE``-ро ба тарафи NULL-шавандаи outer join ИҶОЗАТ
    # НАМЕДИҲАД ва дархостро бо ``FeatureNotSupported`` мепартояд — яъне ҳар
    # ``change_plan`` дар база PostgreSQL 500 медод (дар SQLite-и тестҳо
    # ``FOR UPDATE`` умуман сарфи назар мешавад ва хато пинҳон мемонд).
    # ``of=("self",)`` танҳо сатри ХУДИ обунаро қулф мекунад — маҳз ҳамон чизе,
    # ки ин ҷо лозим аст: ``plan`` ва ``company`` ин ҷо навишта намешаванд.
    locked = (
        Subscription.objects.select_for_update(of=("self",))
        .order_by()
        .select_related("plan", "company")
        .filter(pk=subscription.pk)
        .first()
    )
    if locked is None:  # pragma: no cover — сатр байни ду қадам нест шуд
        raise err.SubscriptionNotFound()
    if locked.row_version != int(expected_version):
        raise err.SaasStaleVersion(
            details={"expected": int(expected_version), "actual": locked.row_version}
        )
    # *** ЧАРО ҲОЛАТ ИН ҶО САНҶИДА МЕШАВАД ***
    # То ин ислоҳ байни қулф ва навиштан ТАНҲО ``row_version``, ``archived_at``
    # ва «ҳамон план» санҷида мешуданд — ҳеҷ санҷиши ``status`` набуд. Дар
    # stack-и зинда обунаи ``cancelled`` (ва ``suspended``, ва ``expired``)
    # планро бемонеа иваз мекард ва занҷири
    # ``cancel`` → ``change-plan(professional)`` → ``reactivate`` дар СЕ дархост
    # ва БЕ ЯГОН пардохт ба «фаъол + плани гаронтар» мебурд.
    if locked.status not in CHANGEABLE_STATUSES:
        raise err.InvalidPlanChange(
            details={
                "reason": "subscription_not_live",
                "status": str(locked.status),
                "allowed": [str(item) for item in CHANGEABLE_STATUSES],
            }
        )
    if new_plan.archived_at is not None or not new_plan.is_active:
        raise err.InvalidPlanChange(details={"plan_code": new_plan.code, "reason": "archived"})
    if locked.plan_code == new_plan.code:
        raise err.InvalidPlanChange(details={"plan_code": new_plan.code, "reason": "same_plan"})

    direction = _direction(locked.plan, new_plan)
    over = over_limit_report(locked.company, new_plan) if direction != DIRECTION_UPGRADE else []
    if over and not force:
        raise err.DowngradeUsageExceeded(
            details={
                "direction": direction,
                "new_plan_code": new_plan.code,
                "over_limits": over,
                # Роҳи алтернативӣ ОШКОРО номбар мешавад, то UI онро пешниҳод
                # кунад, на он ки корбар дар бунбаст монад.
                "force_allowed": True,
            }
        )

    # *** ДАЪВАТИ PROVIDER — ПЕШ АЗ ҲАР НАВИШТАНИ МАҲАЛЛӢ ***
    # Ниг. docstring-и модул. Агар provider ивази нархро рад кунад (масалан
    # плани нав дар он ҷо нарх надорад), тамоми транзаксия бекор мешавад ва
    # обуна дар плани КӮҲНА мемонад — ҳолати ягонае, ки дар он ҳисоби мо ва
    # entitlement-ҳои муштарӣ ҳамоҳанг мемонанд.
    _provider_for(locked).change_plan(locked, new_plan)

    now = timezone.now()
    previous_code = locked.plan_code
    locked.previous_plan_code = previous_code
    locked.plan = new_plan
    locked.plan_code = new_plan.code
    locked.changed_at = now
    # Ҳолати «аз ҳад болотар» — танҳо САБТ, ҳеҷ манъи иловагӣ (ниг. модел).
    locked.over_limit_since = now if over else None
    locked.over_limit_resources = [item["resource"] for item in over]
    locked.bump_version()
    locked.save(
        update_fields=[
            "plan",
            "plan_code",
            "previous_plan_code",
            "changed_at",
            "over_limit_since",
            "over_limit_resources",
            "row_version",
            "updated_at",
        ]
    )

    _record_event(
        locked,
        event_type=SubscriptionEvent.EventType.PLAN_CHANGED,
        from_status=locked.status,
        to_status=locked.status,
        from_plan_code=previous_code,
        to_plan_code=new_plan.code,
        reason=reason or direction,
        actor=actor,
        metadata={
            "direction": direction,
            "forced": bool(over),
            "over_limits": over,
            "proration": "none",
        },
    )
    audit.record(
        "saas.plan_changed",
        company=locked.company,
        actor=actor,
        entity_type="subscription",
        entity_id=locked.pk,
        entity_label=f"{previous_code}→{new_plan.code}",
        old_values={"plan_code": previous_code},
        new_values={"plan_code": new_plan.code, "direction": direction, "forced": bool(over)},
        reason=reason[:255] if reason else direction,
        severity="notice",
        source="subscription",
        request=request,
    )
    saas_notify.notify_company(
        company=locked.company,
        event=saas_notify.PLAN_CHANGED,
        data={
            "subscription_id": str(locked.pk),
            "from_plan_code": previous_code,
            "to_plan_code": new_plan.code,
            "direction": direction,
        },
        dedupe_key=f"{saas_notify.PLAN_CHANGED}:{locked.pk}:{locked.row_version}",
    )
    return locked


# =============================================================================
# Ёрирасон
# =============================================================================
def _billing_email(company) -> str:
    """Почтаи ҳисобу китоб (агар профил пур бошад) — вагарна сатри холӣ.

    Import-и дохилӣ: ``services_billing`` ба ин модул вобаста нест ва набояд
    даври import созад.
    """
    from .services_billing import get_profile

    profile = get_profile(company)
    return (profile.billing_email if profile else "") or ""


def _billing_locale(company, email: str) -> str:
    """Забони гирандаи мактуби биллинг — вогузор ба ``services_billing``.

    Занҷир ин ҷо ТАКРОР карда намешавад: ``billing_locale`` ягона ҷои қарор аст
    ва ҳар чор роҳи мактуби биллинг маҳз онро мехонад. Нусхаи дуюми занҷир
    маънои онро дошт, ки тағйири тартиби зинаҳо дар як файл ва фаромӯш шудани
    он дар дигаре ду ширкатро ба ду забони гуногун мебурд.

    Ҳамон import-и дохилӣ бо ҳамон далели ``_billing_email``: даври import.
    """
    from .services_billing import billing_locale

    return billing_locale(company, email)
