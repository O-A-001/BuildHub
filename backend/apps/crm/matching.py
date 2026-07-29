"""Муҳаррики matching-и объектҳо — ДЕТЕРМИНИСТӢ ва ШАРҲДОДАШАВАНДА.

Ин модул барои як ``Lead`` объектҳои мувофиқро меёбад ва ба ҳар кадоме хол
(0..100) мегузорад. Се қоидаи бетағйири он:

1. **Ҳеҷ AI, ҳеҷ random.** Ҳамон дархост -> ҳамон натиҷа, ҳамеша. Тартиби
   ниҳоӣ ``score DESC, unit.id ASC`` аст: ҳатто ҳангоми баробарии хол ду
   даъвати пайдарпай АЙНАН як тартибро медиҳанд.
2. **Ҳар хол шарҳ дода мешавад.** Ҳар омил сабаби худро бо коди УСТУВОР ва
   параметрҳо бармегардонад (``{"code": ..., "params": ..., "message": ...}``),
   бинобар ин frontend метавонад матни худро тарҷума кунад ва дар айни замон
   матни тоҷикии тайёр низ дорад.
3. **Ҳисоби пул ҳамеша ``Decimal``.** Ҳеҷ ҷо ``float`` нест — вагарна ду
   даъвати «якхела» метавонистанд бо як воҳид фарқкунанда хол диҳанд ва
   детерминизм гум мешуд.

Бинои алгоритм
--------------

Ҳар омил функсияи ҷудогонаи ``_score_<factor>`` дорад, ки се чиз
бармегардонад: ``(ratio, reason_code, reason_params)``. ``ratio`` дар ҳудуди
``0.0..1.0`` аст ё ``None``.

``None`` маънои «муштарӣ дар ин бора ХОҲИШ НАДОДААСТ»-ро дорад. Чунин омил аз
ҳисоб тамоман БАРОВАРДА мешавад ва вазни он худ аз худ ба омилҳои боқимонда
тақсим мешавад (зеро махраҷи формула ҷамъи вазнҳои ИСТИФОДАШУДА аст). Ин
муҳимтарин қарори модул аст: агар lead буҷа надода бошад, объект набояд барои
«номаълумии буҷа» 0 бал гирад — вагарна ҳамаи lead-ҳои нимкора холи паст
мегирифтанд ва рейтинг бемаъно мешуд.

Фарқи «хоҳиш надодааст» аз «маълумот нест» низ бошуурона аст: агар муштарӣ
буҷа дода бошад, вале объект нарх надошта бошад, ин омил ``ratio=0`` мегирад
ва сабаби ``*_unknown`` медиҳад. Агент бояд бинад, ки объект маълумоти нарх
надорад — ин камбудии воқеии сабт аст, на бетарафӣ.

Формула::

    score = round(Σ(ratio_i · weight_i) / Σ(weight_i) · 100)

бо ``i`` танҳо аз рӯи омилҳое, ки ``ratio``-и онҳо ``None`` нест ва вазни
онҳо аз сифр калон аст.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

from django.db.models import Q

from apps.common import exceptions as err
from apps.common.pagination import DefaultPageNumberPagination
from apps.properties.models import Unit, UnitFeatureDefinition, UnitFeatureValue

from .models import Lead, UnitInterest

ZERO = Decimal("0")
ONE = Decimal("1")
HUNDRED = Decimal("100")

# --- вазнҳо -------------------------------------------------------------------
#: Вазнҳои пешфарз; ҷамъашон маҳз 100 аст.
DEFAULT_WEIGHTS: dict[str, Decimal] = {
    "price": Decimal("30"),
    "area": Decimal("20"),
    "rooms": Decimal("15"),
    "project": Decimal("10"),
    "floor": Decimal("10"),
    "features": Decimal("15"),
}

#: Тартиби собити омилҳо — сабабҳо ҳамеша бо ҳамин тартиб бармегарданд, то
#: ҷавоби API байтбабайт такроршаванда бошад.
FACTOR_ORDER: tuple[str, ...] = ("price", "area", "rooms", "project", "floor", "features")

# --- константаҳои ҳисоб -------------------------------------------------------
#: Аз ин ҳад боло сабаб «мувофиқ» ҳисоб мешавад, вагарна «номувофиқ».
MATCH_THRESHOLD = Decimal("0.8")
#: Ҳадди таҳаммул барои нарх/масоҳат: 25% берун аз ҳудуди дархостшуда.
RANGE_TOLERANCE = Decimal("0.25")
#: Ҳар ҳуҷраи фарқ чӣ қадар бал мебарорад.
ROOM_PENALTY = Decimal("0.25")
#: Ҳар ошёнаи фарқ чӣ қадар бал мебарорад.
FLOOR_PENALTY = Decimal("0.2")

# --- филтри ҳолат -------------------------------------------------------------
#: Бо нобаёнӣ танҳо объектҳои дастрас пешниҳод мешаванд.
DEFAULT_STATUSES: tuple[str, ...] = (Unit.Status.AVAILABLE,)

#: Ҳолатҳое, ки ҲЕҶ ГОҲ дар натиҷа пайдо намешаванд — ҳатто агар корбар онҳоро
#: ошкоро дар ``statuses`` пурсад.
#:
#: Сабаб: matching воситаи ПЕШНИҲОД ба муштарӣ аст. Объекти фурӯхташуда, бекор-
#: ё бойгонишуда дигар моли фурӯш нест, ва як бор пешниҳод кардани он ба
#: муштарӣ ваъдаи иҷронашаванда месозад (ва баъд «бубахшед, фурӯхта шуд»).
#: Бинобар ин рӯйхат дар қабати домен, на дар serializer, филтр мешавад — то
#: ҳеҷ роҳи дигари даъват (job, скрипт, тести дохилӣ) онро гузашта натавонад.
#: Филтр ХОМӮШона аст: дархост хато намедиҳад, танҳо ин ҳолатҳо нест мешаванд.
FORBIDDEN_STATUSES: tuple[str, ...] = (
    Unit.Status.SOLD,
    Unit.Status.CANCELLED,
    Unit.Status.ARCHIVED,
)

# --- ҳудуди номзадҳо ----------------------------------------------------------
#: Чанд объект барои холгузорӣ гирифта мешавад (холгузорӣ дар Python аст,
#: бинобар ин пул бояд ҳадди аниқ дошта бошад).
DEFAULT_CANDIDATE_LIMIT = 50
MAX_CANDIDATE_LIMIT = 500

# --- иҷозатҳо -----------------------------------------------------------------
#: Барои даъвати худи endpoint (ҳарду ҳатманд).
VIEW_PERMISSION = "crm_lead.view"
UNIT_VIEW_PERMISSION = "unit.view"
#: Барои парчами ``can_create_interest``.
INTEREST_PERMISSION = "crm_unit_interest.manage"
#: Барои парчами ``can_create_hold``.
HOLD_PERMISSION = "reservation.create_hold"


# --- матнҳои сабаб ------------------------------------------------------------
#: Код -> шаблони матни тоҷикӣ. Код қарордоди УСТУВОР аст (frontend аз рӯи он
#: тарҷума мекунад), матн бошад танҳо фолбэки тайёр.
_MESSAGES: dict[str, str] = {
    "price_in_range": "Нарх дар доираи буҷаи муштарӣ аст ({price} {currency}).",
    "price_above": "Нарх аз ҳадди болои буҷа {delta} {currency} зиёд аст.",
    "price_below": "Нарх аз ҳадди поёни дархостшуда {delta} {currency} кам аст.",
    "price_unknown": "Нархи объект муайян нашудааст.",
    "area_in_range": "Масоҳат ба хоҳиши муштарӣ мувофиқ аст ({area} м²).",
    "area_above": "Масоҳат аз хоҳиши муштарӣ {delta} м² зиёд аст.",
    "area_below": "Масоҳат аз хоҳиши муштарӣ {delta} м² кам аст.",
    "area_unknown": "Масоҳати объект нишон дода нашудааст.",
    "rooms_match": "Шумораи ҳуҷраҳо ба хоҳиши муштарӣ мувофиқ аст ({rooms}).",
    "rooms_more": "Шумораи ҳуҷраҳо аз хоҳиши муштарӣ {delta} ҳуҷра зиёд аст.",
    "rooms_fewer": "Шумораи ҳуҷраҳо аз хоҳиши муштарӣ {delta} ҳуҷра кам аст.",
    "rooms_unknown": "Шумораи ҳуҷраҳои объект нишон дода нашудааст.",
    "project_match": "Объект дар лоиҳаи дархостшуда ҷойгир аст.",
    "project_mismatch": "Объект дар лоиҳаи дигар ҷойгир аст.",
    "unit_type_match": "Навъи объект ба дархости муштарӣ мувофиқ аст.",
    "unit_type_mismatch": "Навъи объект аз дархости муштарӣ фарқ мекунад.",
    "project_and_type_match": "Ҳам лоиҳа ва ҳам навъи объект мувофиқанд.",
    "floor_in_range": "Ошёна ба хоҳиши муштарӣ мувофиқ аст ({floor}).",
    "floor_above": "Ошёна аз хоҳиши муштарӣ {delta} ошёна баландтар аст.",
    "floor_below": "Ошёна аз хоҳиши муштарӣ {delta} ошёна поёнтар аст.",
    "floor_unknown": "Ошёнаи объект нишон дода нашудааст.",
    "features_all_match": "Ҳамаи {requested_count} хусусияти дархостшуда мавҷуданд.",
    "features_partial": (
        "Аз {requested_count} хусусият {matched_count}-тоаш мавҷуд аст; "
        "намерасад: {missing_text}."
    ),
    "features_none": "Ҳеҷ яке аз {requested_count} хусусияти дархостшуда мавҷуд нест.",
}


# --- натиҷаҳо -----------------------------------------------------------------
@dataclass(frozen=True)
class MatchScore:
    """Натиҷаи ТОЗАИ холгузорӣ — бе иҷозат, бе база, бе саҳифабандӣ."""

    score: int
    matched_reasons: list[dict[str, Any]]
    mismatched_reasons: list[dict[str, Any]]


@dataclass(frozen=True)
class UnitMatch:
    """Як сатри натиҷа: объект + хол + сабабҳо + амалҳои имконпазир."""

    unit: Unit
    score: int
    matched_reasons: list[dict[str, Any]]
    mismatched_reasons: list[dict[str, Any]]
    can_create_interest: bool
    can_create_hold: bool


@dataclass(frozen=True)
class MatchPage:
    """Саҳифаи натиҷа — қарордоди ҷавоби API."""

    count: int
    page: int
    page_size: int
    num_pages: int
    results: list[UnitMatch]


# --- ёридиҳандаҳои рақамӣ -----------------------------------------------------
def _decimal(value: Any) -> Decimal | None:
    """Ҳар қиматро бехатар ба ``Decimal`` табдил медиҳад (ё ``None``).

    Табдил тавассути ``str`` меравад: ``Decimal(float)`` думи дуӣ меорад
    (``Decimal(0.1)`` -> ``0.1000...5551``) ва хол метавонист аз рӯи навъи
    майдон фарқ кунад.
    """
    if value is None:
        return None
    if isinstance(value, Decimal):
        return value
    if isinstance(value, bool):
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _money(value: Decimal) -> str:
    """Пулро ҳамчун сатри ду рақами баъди вергул бармегардонад.

    Сатр аст, на ``float``: параметрҳои сабаб ба JSON мераванд ва ``Decimal``
    сериализатсия намешавад, вале ``float`` дақиқии тангаро вайрон мекунад.
    """
    return str(value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _clamp01(value: Decimal) -> Decimal:
    if value <= ZERO:
        return ZERO
    if value >= ONE:
        return ONE
    return value


def _interval_delta(value: Decimal, low: Decimal | None, high: Decimal | None) -> Decimal:
    """Масофаи ИМЗОДОР аз қимат то доираи ``[low, high]``.

    Манфӣ = поёнтар аз ҳадди поён, мусбат = болотар аз ҳадди боло, сифр = дохил.
    Ҳудуди ``None`` маънои «маҳдудият нест»-ро дорад.
    """
    if low is not None and value < low:
        return value - low
    if high is not None and value > high:
        return value - high
    return ZERO


def _range_ratio(
    value: Decimal, low: Decimal | None, high: Decimal | None, *, tolerance_fraction: Decimal
) -> Decimal:
    """Камшавии ХАТӢ берун аз доира, бо ҳадди таҳаммули фоизӣ.

    Дар дохили доира ``1.0``. Берун аз он ``1 - фарқ/таҳаммул``, ки дар он
    ``таҳаммул = |ҳудуди вайроншуда| · tolerance_fraction``. Яъне ҳангоми
    ``tolerance_fraction=0.25`` объекти 25% гаронтар аз ҳадди боло ``0.0``
    мегирад, ва 12.5% гаронтар — ``0.5``.

    Чаро таҳаммул фоизӣ аст, на мутлақ: 5000 сомонӣ барои хонаи 50 000-сомонӣ
    ва барои хонаи 500 000-сомонӣ маънои тамоман гуногун дорад.
    """
    delta = _interval_delta(value, low, high)
    if delta == ZERO:
        return ONE
    bound = low if delta < ZERO else high
    # ``bound`` ҳатман пур аст: ``_interval_delta`` танҳо ҳангоми мавҷудияти
    # ҳудуд қимати ғайрисифр бармегардонад.
    tolerance = abs(bound if bound is not None else ZERO) * tolerance_fraction
    if tolerance <= ZERO:
        return ZERO
    return _clamp01(ONE - (abs(delta) / tolerance))


def _reason(code: str, **params: Any) -> dict[str, Any]:
    """Сабабро ҳамчун ``{code, params, message}`` месозад."""
    return {"code": code, "params": params, "message": _MESSAGES[code].format(**params)}


# --- вазнҳо -------------------------------------------------------------------
def normalize_weights(raw: Mapping[str, Any] | None) -> dict[str, Decimal]:
    """Вазнҳои корбарро тафтиш ва НОРМАЛИЗАТСИЯ мекунад.

    Қоидаҳо:

    * ``None`` ё dict-и холӣ -> вазнҳои пешфарз;
    * калиди номаълум -> ``validation_error`` (400);
    * қимати ғайрирақамӣ ё МАНФӢ -> ``validation_error`` (400);
    * ҷамъи вазнҳо ``0`` -> ``validation_error`` (400) — вагарна махраҷи
      формула сифр мешуд;
    * ҷамъ != 100 -> **хато НЕСТ**, балки нормализатсия: ҳар вазн ба
      ``вазн / ҷамъ · 100`` иваз мешавад.

    Чаро нормализатсия, на хато: вазн ифодаи НИСБАТи муҳиммӣ аст, на воҳиди
    ченак. Корбаре, ки ``{"price": 3, "area": 1}`` мефиристад, дақиқан ҳамон
    чизро мегӯяд, ки ``{"price": 75, "area": 25}`` — маҷбур кардани ӯ ба ҷамъи
    маҳз 100 танҳо кори ҳисобиро ба frontend мепартояд ва ҳеҷ хатогиро
    пешгирӣ намекунад.

    ЭЗОҲ дар бораи калидҳои НАДОДАШУДА: агар корбар ``weights`` фиристад, он
    вазнҳои пешфарзро ПУРРА иваз мекунад — омили номбарнашуда вазни ``0``
    мегирад. Ин қасдан аст: «ман танҳо нарх ва масоҳатро мехоҳам» бояд маҳз
    ҳамин маъноро диҳад, на «нарх ва масоҳат + ҳамаи пешфарзҳо».
    """
    if not raw:
        return dict(DEFAULT_WEIGHTS)

    unknown = sorted(str(key) for key in raw if key not in DEFAULT_WEIGHTS)
    if unknown:
        raise err.ValidationError(
            "Калиди номаълум дар вазнҳо.",
            details={
                "field": "weights",
                "reason": "unknown_key",
                "unknown": unknown,
                "allowed": list(FACTOR_ORDER),
            },
        )

    values: dict[str, Decimal] = {}
    for factor in FACTOR_ORDER:
        if factor not in raw:
            values[factor] = ZERO
            continue
        weight = _decimal(raw[factor])
        if weight is None:
            raise err.ValidationError(
                "Вазн бояд рақам бошад.",
                details={"field": "weights", "reason": "not_a_number", "factor": factor},
            )
        if weight < ZERO:
            raise err.ValidationError(
                "Вазн манфӣ буда наметавонад.",
                details={"field": "weights", "reason": "negative", "factor": factor},
            )
        values[factor] = weight

    total = sum(values.values(), ZERO)
    if total <= ZERO:
        raise err.ValidationError(
            "Ҷамъи вазнҳо бояд аз сифр калон бошад.",
            details={"field": "weights", "reason": "zero_total"},
        )
    if total == HUNDRED:
        return values
    return {factor: (weight / total) * HUNDRED for factor, weight in values.items()}


# --- филтри ҳолат -------------------------------------------------------------
def resolve_statuses(requested: Sequence[str] | None) -> tuple[str, ...]:
    """Ҳолатҳои дархостшударо ба рӯйхати иҷозатдодашуда табдил медиҳад.

    ``sold``/``cancelled``/``archived`` ХОМӮШона нест мешаванд (ниг.
    ``FORBIDDEN_STATUSES``). Агар баъди филтр ҳеҷ ҳолат намонад, натиҷа ХОЛӢ
    мешавад — на бозгашт ба пешфарз: корбар ошкоро танҳо ҳолатҳои манъшударо
    пурсид ва ба ҷои он объектҳои дигарро гирифтан барояш ногаҳонӣ мебуд.
    """
    if requested is None:
        return DEFAULT_STATUSES
    seen: dict[str, None] = {}
    for status in requested:
        value = str(status)
        if value in FORBIDDEN_STATUSES:
            continue
        seen.setdefault(value, None)
    if not seen and not requested:
        return DEFAULT_STATUSES
    return tuple(seen)


# --- омилҳо (функсияҳои ТОЗА: бе база, бе I/O) --------------------------------
def _price_range(lead: Any) -> tuple[Decimal | None, Decimal | None]:
    """Доираи нархи муштарӣ: аввал ``preferred_price_*``, баъд ``estimated_budget_*``."""
    low = _decimal(getattr(lead, "preferred_price_min", None))
    high = _decimal(getattr(lead, "preferred_price_max", None))
    if low is None and high is None:
        low = _decimal(getattr(lead, "estimated_budget_min", None))
        high = _decimal(getattr(lead, "estimated_budget_max", None))
    return low, high


def _unit_price(unit: Any) -> Decimal | None:
    """Нархи амалкунандаи объект: ``final_price`` -> ``current_price`` -> ``base_price``."""
    for field in ("final_price", "current_price", "base_price"):
        value = _decimal(getattr(unit, field, None))
        if value is not None:
            return value
    return None


def _score_price(lead: Any, unit: Any) -> tuple[Decimal | None, str, dict[str, Any]]:
    """Нархи объектро бо буҷаи муштарӣ муқоиса мекунад (ҳамааш ``Decimal``)."""
    low, high = _price_range(lead)
    if low is None and high is None:
        return None, "", {}

    currency = str(getattr(unit, "currency", "") or "")
    price = _unit_price(unit)
    if price is None:
        return ZERO, "price_unknown", {"currency": currency}

    ratio = _range_ratio(price, low, high, tolerance_fraction=RANGE_TOLERANCE)
    delta = _interval_delta(price, low, high)
    if delta == ZERO:
        return ratio, "price_in_range", {"price": _money(price), "currency": currency}
    code = "price_above" if delta > ZERO else "price_below"
    return ratio, code, {"delta": _money(abs(delta)), "price": _money(price), "currency": currency}


def _score_area(lead: Any, unit: Any) -> tuple[Decimal | None, str, dict[str, Any]]:
    """Масоҳати умумии объектро бо доираи дархостшуда муқоиса мекунад."""
    low = _decimal(getattr(lead, "preferred_area_min", None))
    high = _decimal(getattr(lead, "preferred_area_max", None))
    if low is None and high is None:
        return None, "", {}

    area = _decimal(getattr(unit, "total_area", None))
    if area is None:
        return ZERO, "area_unknown", {}

    ratio = _range_ratio(area, low, high, tolerance_fraction=RANGE_TOLERANCE)
    delta = _interval_delta(area, low, high)
    if delta == ZERO:
        return ratio, "area_in_range", {"area": _money(area)}
    code = "area_above" if delta > ZERO else "area_below"
    return ratio, code, {"delta": _money(abs(delta)), "area": _money(area)}


def _score_rooms(lead: Any, unit: Any) -> tuple[Decimal | None, str, dict[str, Any]]:
    """Шумораи ҳуҷраҳо: ҳар ҳуҷраи фарқ ``ROOM_PENALTY`` бал мебарорад.

    ``bedrooms`` АЛОҲИДА бо ҳамон доира ҳисоб шуда, бо ``rooms`` миёна гирифта
    мешавад. Сабаб: дар бозор «хонаи 3-хона» ҳам «3 ҳуҷраи умумӣ» ва ҳам «3
    хонаи хоб» фаҳмида мешавад, ва як lead набояд танҳо аз рӯи қарордоди сабти
    ширкат ҷазо гирад.

    ``rooms``/``bedrooms``-и сифр «нишон дода нашудааст» ҳисоб мешавад (майдон
    ``PositiveSmallIntegerField(default=0)`` аст, яъне сифр қимати пешфарз
    аст, на далели «хонаи бе ҳуҷра»), бинобар ин чунин зерхол умуман гирифта
    намешавад.
    """
    low = _decimal(getattr(lead, "preferred_rooms_min", None))
    high = _decimal(getattr(lead, "preferred_rooms_max", None))
    if low is None and high is None:
        return None, "", {}

    values: list[int] = []
    for field in ("rooms", "bedrooms"):
        raw = getattr(unit, field, None)
        if raw:
            values.append(int(raw))
    if not values:
        return ZERO, "rooms_unknown", {}

    ratios = [
        _clamp01(ONE - ROOM_PENALTY * abs(_interval_delta(Decimal(value), low, high)))
        for value in values
    ]
    ratio = sum(ratios, ZERO) / Decimal(len(ratios))

    primary = values[0]
    delta = _interval_delta(Decimal(primary), low, high)
    if delta == ZERO:
        return ratio, "rooms_match", {"rooms": primary}
    code = "rooms_more" if delta > ZERO else "rooms_fewer"
    return ratio, code, {"delta": int(abs(delta)), "rooms": primary}


def _score_project(lead: Any, unit: Any) -> tuple[Decimal | None, str, dict[str, Any]]:
    """Лоиҳа ва навъи объект — ҳарду «ҳа/не» ва миёнаи онҳо.

    Ҳарду талабот дар як омил ҷамъ шудаанд, зеро ҳарду ҷавоби «объект аслан
    ҳамон чизест, ки муштарӣ мехост?»-ро медиҳанд ва бо ҳам вазни якхела
    доранд.
    """
    want_project = getattr(lead, "preferred_project_id", None)
    want_type = getattr(lead, "preferred_unit_type_id", None)
    if want_project is None and want_type is None:
        return None, "", {}

    subs: list[Decimal] = []
    project_ok: bool | None = None
    type_ok: bool | None = None

    if want_project is not None:
        project_ok = getattr(unit, "project_id", None) == want_project
        subs.append(ONE if project_ok else ZERO)
    if want_type is not None:
        type_ok = getattr(unit, "unit_type_id", None) == want_type
        subs.append(ONE if type_ok else ZERO)

    ratio = sum(subs, ZERO) / Decimal(len(subs))

    if project_ok is None:
        code = "unit_type_match" if type_ok else "unit_type_mismatch"
    elif type_ok is None:
        code = "project_match" if project_ok else "project_mismatch"
    elif project_ok and type_ok:
        code = "project_and_type_match"
    elif not project_ok:
        code = "project_mismatch"
    else:
        code = "unit_type_mismatch"
    return ratio, code, {}


def _score_floor(lead: Any, unit: Any) -> tuple[Decimal | None, str, dict[str, Any]]:
    """Ошёна: ҳар ошёнаи фарқ ``FLOOR_PENALTY`` бал мебарорад."""
    low = _decimal(getattr(lead, "preferred_floor_min", None))
    high = _decimal(getattr(lead, "preferred_floor_max", None))
    if low is None and high is None:
        return None, "", {}

    raw = getattr(unit, "floor_number", None)
    if raw is None:
        return ZERO, "floor_unknown", {}

    floor = int(raw)
    delta = _interval_delta(Decimal(floor), low, high)
    ratio = _clamp01(ONE - FLOOR_PENALTY * abs(delta))
    if delta == ZERO:
        return ratio, "floor_in_range", {"floor": floor}
    code = "floor_above" if delta > ZERO else "floor_below"
    return ratio, code, {"delta": int(abs(delta)), "floor": floor}


def requested_features(lead: Any) -> list[str]:
    """Кодҳои хусусиятҳои дархостшуда — тозашуда, бетакрор ва МУРАТТАБ.

    Тартиби собит лозим аст, то параметрҳои сабаб (ва демак ҷавоби API) барои
    ҳамон lead ҳамеша якхела бошанд.
    """
    raw = getattr(lead, "preferred_features", None) or []
    if not isinstance(raw, Iterable) or isinstance(raw, str | bytes):
        return []
    codes = {str(item).strip() for item in raw if str(item).strip()}
    return sorted(codes)


def _score_features(
    lead: Any, feature_codes: frozenset[str]
) -> tuple[Decimal | None, str, dict[str, Any]]:
    """Хусусиятҳо: ``ratio = мувофиқат / талабшуда``.

    Имзои ин функсия аз омилҳои дигар фарқ мекунад (``unit`` намегирад, балки
    маҷмӯи ТАЙЁРи кодҳои хусусиятҳои объектро мегирад). Ин қасдан аст: хондани
    ``UnitFeatureValue`` барои ҳар объект алоҳида маҳз ҳамон N+1-е мебуд, ки
    ин endpoint аз он ҳимоя мешавад — ҳамаи қиматҳо ЯК бор пеш аз ҳалқа
    гирифта мешаванд (ниг. ``_feature_codes_by_unit``).
    """
    requested = requested_features(lead)
    if not requested:
        return None, "", {}

    matched = [code for code in requested if code in feature_codes]
    missing = [code for code in requested if code not in feature_codes]
    ratio = Decimal(len(matched)) / Decimal(len(requested))
    params: dict[str, Any] = {
        "requested": requested,
        "matched": matched,
        "missing": missing,
        "requested_count": len(requested),
        "matched_count": len(matched),
        "missing_text": ", ".join(missing),
    }
    if not missing:
        code = "features_all_match"
    elif matched:
        code = "features_partial"
    else:
        code = "features_none"
    return ratio, code, params


# --- холи ниҳоӣ ---------------------------------------------------------------
def score_unit(
    lead: Any,
    unit: Any,
    *,
    weights: Mapping[str, Any] | None = None,
    feature_codes: Iterable[str] = (),
) -> MatchScore:
    """Холи як объектро ҳисоб мекунад — функсияи ТОЗА (бе база, бе I/O).

    Маҳз ин функсия дар тестҳо ҷудогона санҷида мешавад: ``lead`` ва ``unit``
    метавонанд объектҳои оддии дорои ҳамон атрибутҳо бошанд.

    Вазни омили НАИСТИФОДА (``ratio is None``) ба махраҷ дохил намешавад,
    бинобар ин ба омилҳои боқимонда мутаносибан тақсим мешавад.
    """
    normalized = normalize_weights(weights)
    codes = frozenset(feature_codes)

    scored: list[tuple[str, Decimal | None, str, dict[str, Any]]] = [
        ("price", *_score_price(lead, unit)),
        ("area", *_score_area(lead, unit)),
        ("rooms", *_score_rooms(lead, unit)),
        ("project", *_score_project(lead, unit)),
        ("floor", *_score_floor(lead, unit)),
        ("features", *_score_features(lead, codes)),
    ]

    numerator = ZERO
    denominator = ZERO
    matched: list[dict[str, Any]] = []
    mismatched: list[dict[str, Any]] = []

    for factor, ratio, code, params in scored:
        if ratio is None:
            continue
        weight = normalized.get(factor, ZERO)
        if weight > ZERO:
            numerator += ratio * weight
            denominator += weight
        # Сабаб новобаста аз вазн дода мешавад: агент бояд ҳатто омили
        # вазни-сифрдоштаро бубинад, вагарна «чаро ин объект?» бе ҷавоб мемонад.
        bucket = matched if ratio >= MATCH_THRESHOLD else mismatched
        bucket.append(_reason(code, **params))

    if denominator <= ZERO:
        # Ҳеҷ омили вазндор татбиқ нашуд — хол 0, вале сабабҳо боқӣ мемонанд.
        return MatchScore(score=0, matched_reasons=matched, mismatched_reasons=mismatched)

    raw_score = (numerator / denominator) * HUNDRED
    score = int(raw_score.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    score = max(0, min(100, score))
    return MatchScore(score=score, matched_reasons=matched, mismatched_reasons=mismatched)


# --- маълумоти оммавӣ (ЯК дархост барои ҳамаи объектҳо) -----------------------
def _feature_codes_by_unit(company: Any, unit_ids: Sequence[Any]) -> dict[Any, frozenset[str]]:
    """Кодҳои хусусиятҳои МАВҶУДи ҳар объект — ЯК query барои тамоми рӯйхат.

    «Мавҷуд» вобаста ба навъи хусусият фаҳмида мешавад: барои ``boolean`` танҳо
    ``True``, барои дигарҳо — қимати пур. Хусусияти ``boolean=False`` мавҷуд
    ҳисоб намешавад, вагарна «балкон надорад» ҳамчун «балкон дорад» мешумурд.
    """
    if not unit_ids:
        return {}
    value_type = UnitFeatureDefinition.ValueType
    rows = (
        UnitFeatureValue.objects.for_company(company)
        .filter(unit_id__in=unit_ids)
        .values_list(
            "unit_id",
            "feature__code",
            "feature__value_type",
            "value_boolean",
            "value_text",
            "value_integer",
            "value_decimal",
            "value_choice",
        )
    )
    collected: dict[Any, set[str]] = {}
    for unit_id, code, kind, boolean, text, integer, decimal, choice in rows:
        if kind == value_type.BOOLEAN:
            present = boolean is True
        elif kind == value_type.TEXT:
            present = bool(text)
        elif kind == value_type.INTEGER:
            present = integer is not None
        elif kind == value_type.DECIMAL:
            present = decimal is not None
        elif kind == value_type.CHOICE:
            present = bool(choice)
        else:  # pragma: no cover - навъи номаълум (маълумоти кӯҳна)
            present = False
        if present:
            collected.setdefault(unit_id, set()).add(str(code))
    return {unit_id: frozenset(codes) for unit_id, codes in collected.items()}


def _units_with_active_interest(company: Any, lead: Lead, unit_ids: Sequence[Any]) -> set[Any]:
    """Объектҳое, ки барои ҳамин муштарӣ аллакай таваҷҷуҳи ФАЪОЛ доранд.

    Ҳам таваҷҷуҳи мустақими lead ва ҳам таваҷҷуҳи deal-и ҳамин lead ҳисоб
    мешавад (``opportunity__lead``): баъди конверсия таваҷҷуҳҳо ба deal
    мегузаранд ва бе ин шарт як объект дубора пешниҳод мешуд.

    ЯК query бо ``unit_id__in`` — новобаста аз шумораи объектҳо.
    """
    if not unit_ids:
        return set()
    rows = (
        UnitInterest.objects.for_company(company)
        .filter(is_active=True, unit_id__in=unit_ids)
        .filter(Q(lead_id=lead.pk) | Q(opportunity__lead_id=lead.pk))
        .values_list("unit_id", flat=True)
    )
    return set(rows)


def _units_with_active_hold(company: Any, unit_ids: Sequence[Any]) -> set[Any]:
    """Объектҳое, ки банди ФАЪОЛ доранд — ЯК query.

    Import-и ``apps.reservations`` дар дохили функсия аст: ``apps.reservations``
    аз ``apps.crm`` вобаста аст, бинобар ин import-и сатҳи модул вобастагии
    даврӣ месохт.
    """
    if not unit_ids:
        return set()
    from apps.reservations.models import ACTIVE_RESERVATION_STATUSES, Reservation

    rows = (
        Reservation.objects.for_company(company)
        .filter(unit_id__in=unit_ids, status__in=ACTIVE_RESERVATION_STATUSES)
        .values_list("unit_id", flat=True)
    )
    return set(rows)


# --- саҳифабандӣ --------------------------------------------------------------
def _paginate(matches: list[UnitMatch], *, page: int | None, page_size: int | None) -> MatchPage:
    """Саҳифабандии рӯйхати АЛЛАКАЙ мураттабшуда.

    Пешфарз ва ҳадди боло аз ``DefaultPageNumberPagination``-и лоиҳа гирифта
    мешаванд, вале худи буриш дастӣ иҷро мешавад: параметрҳо дар ин endpoint
    дар БАДАНАИ ``POST`` меоянд (на дар query string), ва тартиб бо хол ҳисоб
    мешавад, яъне дар сатҳи база саҳифабандӣ карда намешавад.
    """
    size = int(page_size or DefaultPageNumberPagination.page_size)
    size = max(1, min(size, DefaultPageNumberPagination.max_page_size))

    count = len(matches)
    num_pages = max(1, -(-count // size))  # ceil
    current = max(1, int(page or 1))
    if current > num_pages:
        current = num_pages
    start = (current - 1) * size
    return MatchPage(
        count=count,
        page=current,
        page_size=size,
        num_pages=num_pages,
        results=matches[start : start + size],
    )


# --- нуқтаи вуруди хидматӣ ----------------------------------------------------
def match_units(
    *,
    lead: Lead,
    company: Any,
    has_permission: Callable[[str], bool],
    project: Any = None,
    building: Any = None,
    statuses: Sequence[str] | None = None,
    limit: int | None = None,
    page: int | None = None,
    page_size: int | None = None,
    weights: Mapping[str, Any] | None = None,
) -> MatchPage:
    """Объектҳои мувофиқи ин lead-ро меёбад, хол мегузорад ва шарҳ медиҳад.

    Тартиби иҷро:

    1. вазнҳо тафтиш/нормализатсия мешаванд (хатои 400 ПЕШ аз ҳар дархости
       база бармегардад);
    2. ҳолатҳои манъшуда хомӯшона бароварда мешаванд;
    3. пули номзадҳо бо тартиби ``id ASC`` маҳдуд мешавад (``limit``) — то
       ҳамон дархост ҳамон пулро гирад;
    4. хусусиятҳо, таваҷҷуҳҳо ва бандҳо ҳар кадом бо ЯК query гирифта мешаванд;
    5. ҳар объект хол мегирад, рӯйхат бо ``score DESC, id ASC`` мураттаб ва
       саҳифабандӣ мешавад.

    Queryset ҳатман ``Unit.objects.for_company(company)`` аст — объекти ширкати
    дигар ҳатто ҳангоми дархости ошкоро ба натиҷа намеафтад.
    """
    normalized = normalize_weights(weights)
    allowed_statuses = resolve_statuses(statuses)

    candidate_limit = int(limit or DEFAULT_CANDIDATE_LIMIT)
    candidate_limit = max(1, min(candidate_limit, MAX_CANDIDATE_LIMIT))

    queryset = Unit.objects.for_company(company).filter(status__in=allowed_statuses)
    if project is not None:
        queryset = queryset.filter(project=project)
    if building is not None:
        queryset = queryset.filter(building=building)
    units = list(queryset.order_by("id")[:candidate_limit])
    unit_ids = [unit.pk for unit in units]

    features_by_unit = _feature_codes_by_unit(company, unit_ids)

    # Иҷозат ЯК бор санҷида мешавад (ҳар даъват дархости база аст) ва агар
    # набошад, дархости мувофиқ умуман иҷро намешавад — парчам ҳар ҳол ``False``.
    may_create_interest = has_permission(INTEREST_PERMISSION)
    may_create_hold = has_permission(HOLD_PERMISSION)
    interested_ids = (
        _units_with_active_interest(company, lead, unit_ids) if may_create_interest else set()
    )
    held_ids = _units_with_active_hold(company, unit_ids) if may_create_hold else set()

    matches: list[UnitMatch] = []
    for unit in units:
        scored = score_unit(
            lead,
            unit,
            weights=normalized,
            feature_codes=features_by_unit.get(unit.pk, frozenset()),
        )
        matches.append(
            UnitMatch(
                unit=unit,
                score=scored.score,
                matched_reasons=scored.matched_reasons,
                mismatched_reasons=scored.mismatched_reasons,
                can_create_interest=may_create_interest and unit.pk not in interested_ids,
                can_create_hold=(
                    may_create_hold
                    and unit.status == Unit.Status.AVAILABLE
                    and unit.pk not in held_ids
                ),
            )
        )

    # ДЕТЕРМИНИЗМ: холи баробар бо ``id`` шикаста мешавад, бинобар ин тартиб ҳеҷ
    # гоҳ аз тартиби тасодуфии база вобаста нест.
    matches.sort(key=lambda item: (-item.score, str(item.unit.pk)))
    return _paginate(matches, page=page, page_size=page_size)
