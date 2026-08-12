"""Entitlement engine — ДАРВОЗАИ ЯГОНАИ саволҳои «оё иҷозат ҳаст?» (Phase 11).

*** §7: ҲЕҶ ҶО ``if plan_code == "professional"`` ***

Ин ягона модулест, ки ҳақ дорад плану обунаро тафсир кунад. Ҳар код дар
система (view, сервис, задача, serializer) МАҲЗ ин API-ро даъват мекунад:

    has_feature / require_feature      — имконият (ҳаст/нест)
    get_limit / get_usage / can_consume / require_capacity — ҳудуд (рақам)
    entitlement_snapshot               — ҳамаашро якҷоя барои UI

Чаро ин қоида сахт аст. Муқоисаи мустақими ``plan_code`` мантиқи нархномаро
ба даҳҳо файл пош медиҳад: плани нав илова кардан маънои ҷустуҷӯи
``grep -r "professional"`` дар тамоми repo мешавад ва ҳар ҷои
фаромӯшшуда — ё имконияти ройгон, ё дарвозаи нодуруст пӯшида. Бо реестр
плани нав танҳо як сатри JSON аст.

*** ДУ САТҲИ САНҶИШИ ҲАД ***

``can_consume`` — санҷиши МУЛОИМ барои UI («тугмаро хомӯш кун»). Он қулф
намегирад ва натиҷаи он метавонад дар як миллисония кӯҳна шавад.

``require_capacity``/``consume_slot`` — санҷиши САХТ дар роҳи навиштан. Он
обунаро бо ``select_for_update`` мегирад ва ТАНҲО ПАС аз гирифтани қулф
истифодаро аз нав мешуморад. Ҳамин тартиб (қулф → шумориш) шарти
race-safe будан аст: ду дархости ҳамзамон навбат мегиранд ва дуюмаш
натиҷаи аввалро мебинад. Тартиби баръакс (шумориш → қулф) ҳарду-ро
мегузаронд — маҳз доми §8/§32.

*** ОБУНАИ НЕСТ ***

``get_subscription`` ``None`` бармегардонад ва ҳар функсияи болоӣ инро
ҳамчун «ҳеҷ имконият, ҳеҷ ҷой» мехонад (fail-closed). Ширкат бе обуна дар
маъмул вуҷуд надорад (``provision_company`` онро ҳамеша месозад), вале
маълумоти мерос ва тестҳо чунин ҳолат месозанд ва он набояд ба дастрасии
КУШОДА табдил ёбад.

*** МАНБАИ ENTITLEMENT МУАЙЯН НАШУДА (``has_entitlement_source``) ***

Аз ин ҷудо як ҳолати СЕВВУМ ҳаст, ки на «ҳа» аст, на «не»: обуна ҲАСТ, вале
ҳеҷ манбаи entitlement надорад — ``plan`` холӣ ва override ҳам холӣ.
``provision_company`` маҳз чунин обуна месозад (``plan_code="trial"``,
``plan=None``), зеро каталоги план seed-и ҶУДОГОНА аст ва метавонад тамоман
иҷро нашуда бошад. Барои чунин ширкат ``merged_entitlements()`` луғати холӣ
аст ва fail-closed маънои «ҳеҷ модул кор намекунад»-ро медод.

``has_entitlement_source`` маҳз ҳамин ҳолатро НОМ мегузорад. Онро ТАНҲО
дарвозаи DRF (``permissions_saas.RequiresFeature``) истифода мебарад ва маҳз
он ҷо fail-OPEN мешавад — ниг. шарҳи он модул. ``has_feature`` ва
``require_feature`` бетағйир fail-closed мемонанд, то снапшоти UI ва ҳисоби
платформа ҳеҷ гоҳ имконияти нахаридаро «ҳаст» нагӯянд.
"""

from __future__ import annotations

from typing import Any

from django.db import transaction

from apps.common import exceptions as err

from .feature_registry import FEATURE_CODES, is_valid_feature
from .limit_registry import LIMIT_CODES, get_limit_definition
from .models import Subscription

__all__ = [
    "can_consume",
    "consume_slot",
    "entitlement_snapshot",
    "gate_feature",
    "get_limit",
    "get_subscription",
    "get_usage",
    "has_entitlement_source",
    "has_feature",
    "require_capacity",
    "require_feature",
    "require_subscription",
]


# =============================================================================
# 1. Обуна
# =============================================================================
def get_subscription(company) -> Subscription | None:
    """Обунаи ширкат (ё ``None``).

    ``select_related("plan")`` ҳатмист: ҳар даъвати ``has_feature`` ба
    ``plan.entitlements`` мерасад ва бе он ҳар санҷиш як дархости иловагӣ
    мешуд.
    """
    if company is None:
        return None
    return Subscription.objects.select_related("plan").filter(company=company).first()


def has_entitlement_source(company) -> bool:
    """Оё барои ин ширкат МАНБАИ entitlement умуман муайян шудааст.

    ``True`` — обуна ҳаст ва ё ба план баста аст, ё override-и худро дорад,
    яъне саволи «оё ин имконият харида шудааст?» ҷавоби МАЪНОДОР дорад.

    ``False`` — ё обуна нест, ё обуна ҳаст, вале ``plan`` холӣ ва override
    холӣ (ниг. docstring-и модул). Ин ҳолати «нархнома ҳанӯз ба ин ширкат
    расонида нашудааст» аст, на ҳолати «ин имконият фурӯхта нашудааст».
    """
    subscription = get_subscription(company)
    if subscription is None:
        return False
    return bool(subscription.plan_id) or bool(subscription.entitlements)


def require_subscription(company) -> Subscription:
    """Обунаи ФАЪОЛ ё хатои дақиқи сабаб.

    Се ҳолат се коди ҷудо мегиранд, зеро UI барои ҳар кадом амали дигар
    пешниҳод мекунад: обуна нест → бақайдгирӣ; trial гузашт → интихоби план;
    мӯҳлат гузашт → пардохт.
    """
    subscription = get_subscription(company)
    if subscription is None:
        raise err.SubscriptionRequired(details={"upgrade_required": True})
    if subscription.is_active:
        return subscription
    if subscription.status == Subscription.Status.TRIAL:
        raise err.TrialExpired(details={"plan_code": subscription.plan_code})
    raise err.SubscriptionExpired(
        details={"plan_code": subscription.plan_code, "status": subscription.status}
    )


# =============================================================================
# 2. Имкониятҳо
# =============================================================================
def has_feature(company, feature: str) -> bool:
    """Оё ширкат ин имкониятро дорад (план + override-и обуна).

    Обунаи ғайрифаъол (мӯҳлат гузашта, боздошта, бекор) ``False`` медиҳад:
    вагарна ширкати пардохтнакарда ҳамаи модулҳоро нигоҳ медошт.
    """
    subscription = get_subscription(company)
    if subscription is None or not subscription.is_active:
        return False
    return subscription.has_feature(feature)


def gate_feature(company, feature: str) -> None:
    """Дарвозаи қабати DRF — ҳамон қоида, вале дар ЯК дархости база.

    *** ЧАРО ФУНКСИЯИ ҶУДО, НА ``has_entitlement_source`` + ``require_feature`` ***

    Ин дарвоза дар ҲАР дархости ҳар модул иҷро мешавад. Ду даъвати алоҳида ду
    маротиба ``get_subscription``-ро мезаданд, яъне ҳар endpoint-и системаро
    ду дархости иловагӣ гаронтар мекарданд ва буҷети дархости рӯйхатҳо
    (``django_assert_max_num_queries``) вайрон мешуд. Ин ҷо обуна ЯК бор
    гирифта мешавад ва ҳар се савол аз ҳамон объект ҷавоб мегиранд.

    Рафтор бо ``has_entitlement_source`` + ``require_feature`` МАЙДА ба МАЙДА
    як хел аст — тест ҳамин баробариро талаб мекунад.
    """
    subscription = get_subscription(company)
    if subscription is None or not (subscription.plan_id or subscription.entitlements):
        # Манбаи entitlement муайян нашудааст → fail-OPEN (ниг. `permissions_saas`).
        return
    if subscription.is_active and subscription.has_feature(feature):
        return
    raise err.FeatureNotAvailable(
        details={
            "feature": feature,
            "plan_code": subscription.plan_code,
            "upgrade_required": True,
        }
    )


def require_feature(company, feature: str) -> None:
    """Дарвозаи сахти имконият → ``FeatureNotAvailable`` (403).

    ``details`` ҳамеша ``upgrade_required`` дорад, то frontend як компоненти
    ягонаи «плани худро баланд кунед» дошта бошад.
    """
    if has_feature(company, feature):
        return
    raise err.FeatureNotAvailable(
        details={
            "feature": feature,
            "plan_code": _plan_code(company),
            "upgrade_required": True,
        }
    )


# =============================================================================
# 3. Ҳудудҳо ва истифода
# =============================================================================
def get_limit(company, key: str) -> int | None:
    """Ҳадди метрика; ``None`` = БЕМАҲДУДИЯТ.

    ``None`` қасдан аз ``0`` фарқ мекунад: ``0`` маънои «тамоман манъ»-ро
    дорад (плани поёнӣ метавонад ``custom_domains: 0`` дошта бошад), ``None``
    маънои «бе ҳад» (плани ``enterprise``). Омехта кардани онҳо ё ҳамаро
    мебаст, ё ҳамаро мекушод.
    """
    get_limit_definition(key)  # калиди ношинос → UsageMetricUnknown (422)
    subscription = get_subscription(company)
    if subscription is None:
        return 0
    value = subscription.limit_for(key, None)
    if value is None:
        return None
    return int(value)


def get_usage(company, key: str) -> int:
    """Истифодаи ҶОРӢ — ҳамеша аз resolver, на аз counter (ниг. `limit_registry`)."""
    definition = get_limit_definition(key)
    return int(definition.resolver(company))


def can_consume(company, key: str, *, amount: int = 1) -> bool:
    """Санҷиши МУЛОИМ барои UI. Қулф намегирад — ниг. docstring-и модул."""
    limit = get_limit(company, key)
    if limit is None:
        return True
    return get_usage(company, key) + amount <= limit


def require_capacity(company, key: str, *, amount: int = 1) -> None:
    """Санҷиши САХТ → ``PlanLimitReached`` (409) бо ``details``-и ягона.

    Ин функсия қулф НАМЕГИРАД ва барои роҳҳои хондан/тайёрӣ аст. Дар роҳи
    воқеии навиштан ``consume_slot`` истифода шавад — вагарна ду дархости
    ҳамзамон ҳарду мегузаранд.
    """
    limit = get_limit(company, key)
    if limit is None:
        return
    current = get_usage(company, key)
    if current + amount <= limit:
        return
    raise _limit_reached(key, current=current, limit=limit)


@transaction.atomic
def consume_slot(company, key: str, *, amount: int = 1) -> int:
    """Ҷои ҳудудро RACE-SAFE банд мекунад ва истифодаи навро бармегардонад.

    Тартиб (шарти дурустӣ, ниг. docstring-и модул):

    1. сатри обунаро бо ``select_for_update`` ҚУЛФ мекунад — ҳамаи
       даъваткунандагони ҳамзамони ҳамон ширкат ҳамин ҷо навбат мегиранд;
    2. ТАНҲО ПАС аз он resolver-ро иҷро мекунад — рақам аллакай натиҷаи
       амалиёти пешинаро дар бар мегирад;
    3. агар ҷой набошад, 409 мепартояд (транзаксия бекор мешавад);
    4. counter-и намоишро нав мекунад.

    ``.order_by()`` ҳатмист: ``Subscription`` тартиби пешфарз надорад, вале
    ``select_for_update`` бо ҳар ``ORDER BY``-и аз JOIN омада дар PostgreSQL
    хато медиҳад — ҳамон эҳтиёти ``services_assignment``.

    ЭЗОҲ: даъваткунанда бояд ХУДАШ дар ҳамон транзаксия сатри навро созад.
    Ин функсия «билет» намедиҳад — вай кафолат медиҳад, ки то охири
    транзаксияи ҷорӣ ҳеҷ кас ҳамон ҷойро гирифта наметавонад.
    """
    limit = get_limit(company, key)
    subscription = (
        Subscription.objects.select_for_update().order_by().filter(company=company).first()
    )
    if subscription is None:
        # Обуна нест — ҳеҷ ҷой нест (fail-closed). Қулф ҳам маъно надорад.
        raise _limit_reached(key, current=get_usage(company, key), limit=0)
    if limit is None:
        current = get_usage(company, key)
        _touch_counter(company, key, current + amount)
        return current + amount

    current = get_usage(company, key)
    if current + amount > limit:
        raise _limit_reached(key, current=current, limit=limit)
    new_value = current + amount
    _touch_counter(company, key, new_value)
    return new_value


# =============================================================================
# 4. Снапшоти якҷоя (барои UI)
# =============================================================================
def entitlement_snapshot(company) -> dict[str, Any]:
    """Ҳамаи имкониятҳо, ҳудудҳо ва истифода дар ЯК ҷавоб.

    Сохт ҳамеша ПУРРА аст — ҳар коди реестр ҳозир аст, ҳатто агар план онро
    надошта бошад (``False``/``0``). Ҷавоби «камбудӣ»-дор frontend-ро маҷбур
    мекард, ки набудани калидро худаш тафсир кунад ва ҳар тафсир хатари
    «ҳамчун иҷозатдодашуда хондан»-ро дошт.

    ``limits`` метавонад ``None`` дошта бошад — маънои бемаҳдудият (ниг.
    ``get_limit``).
    """
    subscription = get_subscription(company)
    active = bool(subscription and subscription.is_active)
    merged_limits = subscription.merged_limits() if subscription else {}

    merged_features = subscription.merged_entitlements() if subscription else {}

    features = {code: bool(active and merged_features.get(code, False)) for code in FEATURE_CODES}
    limits: dict[str, int | None] = {}
    usage: dict[str, int] = {}
    for key in LIMIT_CODES:
        raw = merged_limits.get(key, None) if subscription else 0
        limits[key] = None if raw is None else int(raw)
        usage[key] = get_usage(company, key)

    return {
        "plan_code": subscription.plan_code if subscription else "",
        "status": subscription.status if subscription else "",
        "is_active": active,
        "features": features,
        "limits": limits,
        "usage": usage,
    }


# =============================================================================
# Ёрирасонҳо
# =============================================================================
def _plan_code(company) -> str:
    subscription = get_subscription(company)
    return subscription.plan_code if subscription else ""


def _limit_reached(key: str, *, current: int, limit: int) -> err.PlanLimitReached:
    """``details``-и ЯГОНА барои ҳамаи ҳудудҳо — қарордоди UI.

    Шакл дар ду ҷои гуногун (``require_capacity`` ва ``consume_slot``) сохта
    мешавад, бинобар ин он маҳз ин ҷо як маротиба муайян шудааст.
    """
    return err.PlanLimitReached(
        details={
            "resource": key,
            "current": current,
            "limit": limit,
            "upgrade_required": True,
        }
    )


def _touch_counter(company, key: str, value: int) -> None:
    """Counter-и намоишро нав мекунад (манбаи ҳақиқат НЕСТ)."""
    from django.utils import timezone

    from .models_usage import CompanyUsage

    CompanyUsage.objects.update_or_create(
        company=company,
        metric=key,
        defaults={"value": value, "computed_at": timezone.now()},
    )


def is_feature_code(code: str) -> bool:
    """Ихтисори ошкор барои қабати view/тест."""
    return is_valid_feature(code)
