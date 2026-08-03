"""Ҷамъбасти пешрафт: вазифа → бастаи корӣ → марҳила → бино → лоиҳа (Phase 5.5).

*** ЧАРО БЕ FLOAT ***

Ҷамъбаст ба поён (rollup) миёнаи вазндор аст ва натиҷаи он ба ҳисоботи
пудратчӣ ва ба саҳифаи оммавии лоиҳа меравад. Бо ``float`` ҳамон як дарахт дар
ду мошин ду рақами гуногун медод (``0.1 + 0.2 != 0.3``) ва фарқи 0.01% дар
ҷадвал ҳамчун «маълумот номувофиқ» дида мешуд. Тамоми ҳисоб бо ``Decimal``
иҷро мешавад ва ЯК бор — ҳангоми баровардан — ба ду рақам ``ROUND_HALF_UP``
мешавад.

*** ЧАРО БЕ N+1 ***

Дарахти WBS метавонад ҳазорҳо гиреҳ дошта бошад. Рекурсия бо ``node.children``
ҳазор пурсиш медод. Ин ҷо буҷети пурсиш СОБИТ аст ва аз андозаи дарахт вобаста
нест:

1. танзимоти лоиҳа;      4. ченкуниҳои тасдиқшуда;
2. гиреҳҳои зердарахт;   5. ҷуфти (гиреҳ → бино) аз эълонҳо;
3. эълонҳои тасдиқшуда;  6. ҳамон ҷуфт аз ченкуниҳо.

Зердарахт бо ЯК пурсиши префиксӣ аз рӯи ``path`` гирифта мешавад. Худи дарахт
бошад аз ``parent_id`` сохта мешавад: ``path`` кэши индексист, вале манбаи
ҳақиқати муносибат ``parent_id`` аст — агар кэш кӯҳна бошад, натиҷа бояд боз
ҳам дуруст бошад.

*** ЧАРО ГИРЕҲИ ВОЛИД ЭЪЛОНИ ХУДРО НАМЕГИРАД ***

Агар гиреҳ фарзанд дошта бошад, фоизи он ҲАМЕША аз фарзандон ҷамъ мешавад.
Вагарна сарпараст метавонист болои ҷамъи кори бригада рақами дигар нависад ва
ду манбаи ҳақиқат пайдо мешуд. Эълони худи чунин гиреҳ дар ``own_percent``
дида мешавад, вале ба ҷамъбаст таъсир намерасонад.
"""

from __future__ import annotations

import datetime as dt
from collections import defaultdict
from dataclasses import dataclass, field
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal
from typing import Any
from uuid import UUID

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from .models import ConstructionProjectSettings, WorkBreakdownNode
from .models_progress import (
    EFFECTIVE_STATUSES,
    MAX_PERCENT,
    PERCENT_QUANT,
    QUANTITY_QUANT,
    ProgressMeasurement,
    ProgressSnapshot,
    ProgressStatus,
    ProgressUpdate,
)

ZERO = Decimal("0")
ONE = Decimal("1")
HUNDRED = Decimal("100")

#: Тақвими пешфарз, вақте ки лоиҳа ``working_days``-и худро надорад: душанбе—
#: шанбе. Дар сохтмони манзилии минтақа шаш рӯзи корӣ меъёр аст, ва тақвими
#: панҷрӯза «қафомонӣ»-и сунъии ~17% нишон медод.
DEFAULT_WORKING_DAYS: frozenset[int] = frozenset({0, 1, 2, 3, 4, 5})

#: Аз ин фарқият (воқеӣ − нақшавӣ) поинтар лоиҳа «дар хатар» ҳисоб мешавад.
AT_RISK_VARIANCE_POINTS = Decimal("-10.00")

#: Агар пешгӯии анҷом аз ин ҳудуд гузарад, суръати ҷорӣ маънои амалӣ надорад
#: (масалан 0.01% дар се моҳ) ва ба ҷои санаи бемаънӣ ``None`` бармегардад.
MAX_FORECAST_WORKING_DAYS = 7500

#: Sentinel-и «танзимот дода нашуд». ``None`` барои ин кор намешавад: лоиҳае,
#: ки танзимоти сохтмон НАДОРАД, қимати ҳақиқии ``None`` дорад — ва бе sentinel
#: ҳар даъвати дохилӣ онро аз нав аз база мепурсид, яъне буҷети пурсиш аз
#: мавҷудияти як сатр вобаста мешуд.
_UNSET: Any = object()


# --- Тақвими корӣ ------------------------------------------------------------
def working_days_of(settings_row: ConstructionProjectSettings | None) -> frozenset[int]:
    """Маҷмӯи рӯзҳои кории лоиҳа (0=душанбе … 6=якшанбе).

    Қиматҳои нодуруст (берун аз 0..6, ғайри-рақам) хомӯшона партофта мешаванд:
    танзимоти вайрон набояд ҳисоби пешрафтро тамоман бишиканад, вале набояд
    рӯзи ғайримавҷуд ҳам созад.
    """
    raw = getattr(settings_row, "working_days", None) or []
    days = {int(value) for value in raw if isinstance(value, int) and 0 <= int(value) <= 6}
    return frozenset(days) if days else DEFAULT_WORKING_DAYS


def count_working_days(start: dt.date, end: dt.date, days: frozenset[int]) -> int:
    """Шумораи рӯзҳои корӣ дар фосилаи ``[start, end]`` (ҳарду дохил).

    Ҳисоб арифметикӣ аст, на давр аз рӯи ҳар рӯз: ҳар 7 рӯзи тақвимӣ маҳз
    ``len(days)`` рӯзи корӣ дорад, бинобар ин танҳо думи камтар аз як ҳафта
    санҷида мешавад. Барои лоиҳаи панҷсола ин фарқи ҳазорҳо такрор аст.
    """
    if end < start or not days:
        return 0
    total_days = (end - start).days + 1
    full_weeks, remainder = divmod(total_days, 7)
    count = full_weeks * len(days)
    first_weekday = start.weekday()
    for offset in range(full_weeks * 7, full_weeks * 7 + remainder):
        if (first_weekday + offset) % 7 in days:
            count += 1
    return count


def add_working_days(start: dt.date, count: int, days: frozenset[int]) -> dt.date:
    """Санае, ки ``count`` рӯзи корӣ пас аз ``start`` меояд."""
    if count <= 0 or not days:
        return start
    per_week = len(days)
    weeks, rest = divmod(count, per_week)
    current = start + dt.timedelta(days=weeks * 7)
    # ``rest`` ҳамеша аз 7 хурд аст — давр маҳдуд ва пешбинишаванда мемонад.
    while rest > 0:
        current += dt.timedelta(days=1)
        if current.weekday() in days:
            rest -= 1
    return current


# --- Ёридиҳандаҳои Decimal ---------------------------------------------------
def q2(value: Decimal) -> Decimal:
    """Фоиз бо ду рақами баъди вергул — ЯГОНА ҷои мудавварсозии фоиз."""
    return value.quantize(PERCENT_QUANT, rounding=ROUND_HALF_UP)


def q4(value: Decimal) -> Decimal:
    """Миқдор бо чор рақами баъди вергул."""
    return value.quantize(QUANTITY_QUANT, rounding=ROUND_HALF_UP)


def clamp_percent(value: Decimal) -> Decimal:
    """Фоизро ба ҳудуди 0..100 маҳдуд мекунад."""
    if value < ZERO:
        return ZERO
    if value > MAX_PERCENT:
        return MAX_PERCENT
    return value


# --- Сохторҳои натиҷа --------------------------------------------------------
@dataclass(frozen=True)
class NodeRollup:
    """Ҳолати ҷамъбастшудаи як гиреҳи WBS."""

    node_id: UUID
    parent_id: UUID | None
    code: str
    name: str
    node_type: str
    depth: int
    weight: Decimal
    #: Фоизи ХУДИ гиреҳ (эълон ё аз ченкунӣ) — барои гиреҳи волид ба ҷамъбаст
    #: намеравад (ниг. docstring-и модул).
    own_percent: Decimal
    #: Фоизи ҷамъбастшуда, ки дар UI нишон дода мешавад.
    percent: Decimal
    planned_quantity: Decimal
    completed_quantity: Decimal
    unit: str
    is_leaf: bool
    has_own_progress: bool
    last_progress_at: dt.datetime | None


@dataclass(frozen=True)
class ScheduleVariance:
    """Нақша бар зидди воқеӣ барои як домени ҳисоб."""

    planned_progress: Decimal | None
    actual_progress: Decimal
    variance: Decimal | None
    schedule_delay_days: int
    forecast_completion: dt.date | None
    at_risk: bool
    is_stale: bool
    last_progress_at: dt.datetime | None
    planned_start: dt.date | None
    planned_end: dt.date | None


@dataclass(frozen=True)
class BuildingRollup:
    """Ҷамъбаст аз рӯи бино — тавассути ``ConstructionLocation``."""

    building_id: UUID
    percent: Decimal
    node_count: int


@dataclass(frozen=True)
class RollupResult:
    """Натиҷаи пурраи ҷамъбаст барои як лоиҳа (ё зердарахт)."""

    project_id: UUID
    method: str
    percent: Decimal
    nodes: dict[UUID, NodeRollup]
    roots: list[UUID]
    buildings: list[BuildingRollup] = field(default_factory=list)
    variance: ScheduleVariance | None = None


# --- Хондани маълумот (буҷети пурсиши собит) ---------------------------------
def project_settings(project: Any) -> ConstructionProjectSettings | None:
    """Танзимоти сохтмони лоиҳа ё ``None`` (пурсиши №1)."""
    return (
        ConstructionProjectSettings.objects.for_company(project.company_id)
        .filter(project=project)
        .first()
    )


def subtree_prefix(node: WorkBreakdownNode) -> str:
    """Префикси ``path``-и наслҳои гиреҳ.

    ``path`` рӯйхати волидайн аст ва ХУДИ гиреҳро дар бар намегирад, бинобар ин
    префикси наслҳо = ``path``-и гиреҳ + ID-и худи он.
    """
    return f"{node.path}/{node.pk}"


def _fetch_nodes(project: Any, root: WorkBreakdownNode | None) -> list[dict[str, Any]]:
    """Гиреҳҳои лоиҳа ё зердарахт — ЯК пурсиш (пурсиши №2).

    Гиреҳи бойгонишуда ҳисоб намешавад: кори бекоршуда набояд миёнаро поин
    барад — вагарна лағви як бастаи корӣ пешрафти лоиҳаро «мекушт».
    """
    queryset = WorkBreakdownNode.objects.for_company(project.company_id).filter(project=project)
    if root is not None:
        # ЯК пурсиши префиксӣ (индекси ``path``) + худи реша — на рекурсия.
        queryset = queryset.filter(Q(path__startswith=subtree_prefix(root)) | Q(pk=root.pk))
    queryset = queryset.exclude(status=WorkBreakdownNode.Status.ARCHIVED).filter(
        archived_at__isnull=True
    )
    return list(
        queryset.order_by("depth", "sort_order", "code").values(
            "id", "parent_id", "code", "name", "node_type", "depth", "weight", "path"
        )
    )


def _fetch_declared(project: Any, node_ids: set[UUID]) -> dict[UUID, tuple[Decimal, dt.datetime]]:
    """Эълони ОХИРИНИ тасдиқшуда барои ҳар гиреҳ — ЯК пурсиш (пурсиши №3).

    Тартиб ошкор дода шудааст (``approved_at``, сипас ``created_at``, сипас
    ``id``), бинобар ин «охирин» ҳатто ҳангоми ду тасдиқи ҳамзамон ҳамеша ҳамон
    сатр аст — натиҷа такроршаванда мемонад.
    """
    if not node_ids:
        return {}
    rows = (
        ProgressUpdate.objects.for_company(project.company_id)
        .filter(project=project, wbs_node_id__in=node_ids, status=ProgressStatus.APPROVED)
        .order_by("wbs_node_id", "approved_at", "created_at", "id")
        .values_list("wbs_node_id", "percent", "approved_at")
    )
    latest: dict[UUID, tuple[Decimal, dt.datetime]] = {}
    for node_id, percent, approved_at in rows:
        latest[node_id] = (Decimal(percent), approved_at)
    return latest


def _fetch_quantities(project: Any, node_ids: set[UUID]) -> dict[UUID, dict[str, Any]]:
    """Леджери ченкунӣ дар як пурсиш (пурсиши №4).

    ``increment`` имзодор аст, бинобар ин ҷамъи оддии он бозгардониҳоро ХУД БА
    ХУД ба ҳисоб мегирад — ба шарте ки ҳам сатри бозгардонидашуда ва ҳам ҷуфти
    манфии он ба ҷамъ дароянд (ниг. ``EFFECTIVE_STATUSES``).
    ``planned_quantity`` аз сатри ОХИРИН гирифта мешавад: агар нақша иваз шуда
    бошад, ҳақиқат нақшаи охирин аст, на калонтарин.
    """
    if not node_ids:
        return {}
    rows = (
        ProgressMeasurement.objects.for_company(project.company_id)
        .filter(project=project, wbs_node_id__in=node_ids, status__in=EFFECTIVE_STATUSES)
        .order_by("wbs_node_id", "measured_at", "created_at", "id")
        .values_list("wbs_node_id", "planned_quantity", "increment", "unit", "approved_at")
    )
    result: dict[UUID, dict[str, Any]] = {}
    for node_id, planned, increment, unit, approved_at in rows:
        entry = result.setdefault(
            node_id,
            {"planned": ZERO, "completed": ZERO, "unit": "", "last_at": None},
        )
        entry["planned"] = Decimal(planned)
        entry["completed"] = entry["completed"] + Decimal(increment)
        entry["unit"] = unit
        entry["last_at"] = approved_at
    return result


def _fetch_building_links(project: Any, node_ids: set[UUID]) -> dict[UUID, set[UUID]]:
    """Кадом гиреҳ ба кадом бино тааллуқ дорад (пурсишҳои №5 ва №6).

    Дарахти WBS ба ЛОИҲА баста аст, на ба бино, бинобар ин пайванди бино танҳо
    аз ``ConstructionLocation``-и сатрҳои пешрафт меояд. Ҳарду манбаъ (эълон ва
    ченкунӣ) гирифта мешавад, зеро бригада метавонад танҳо ченкунӣ фиристад.
    """
    if not node_ids:
        return {}
    links: dict[UUID, set[UUID]] = defaultdict(set)
    base = {
        "project": project,
        "wbs_node_id__in": node_ids,
        "status__in": EFFECTIVE_STATUSES,
        "location__building_id__isnull": False,
    }
    for model in (ProgressUpdate, ProgressMeasurement):
        rows = (
            model.objects.for_company(project.company_id)
            .filter(**base)
            .values_list("wbs_node_id", "location__building_id")
            .distinct()
        )
        for node_id, building_id in rows:
            links[node_id].add(building_id)
    return dict(links)


# --- Ҳисоби ҷамъбаст ---------------------------------------------------------
def own_percent_of(
    declared: tuple[Decimal, dt.datetime] | None, quantity: dict[str, Any] | None
) -> tuple[Decimal, bool, dt.datetime | None]:
    """Фоизи ХУДИ гиреҳ: ченкунӣ бар эълон бартарӣ дорад.

    Қоида ЯГОНА ҷост, зеро ҳар истеъмолкунанда пештар худаш интихоб мекард:
    агар миқдори нақшавӣ вуҷуд дошта бошад, фоиз ҳисобшаванда ва санҷидашаванда
    аст (``иҷрошуда/нақшавӣ``); эълони дастӣ баҳои субъективист ва танҳо
    ҳангоми набудани нақшаи миқдорӣ истифода мешавад.
    """
    if quantity and quantity["planned"] > ZERO:
        percent = clamp_percent(quantity["completed"] / quantity["planned"] * HUNDRED)
        return percent, True, quantity["last_at"]
    if declared is not None:
        return clamp_percent(declared[0]), True, declared[1]
    return ZERO, False, None


def _planned_totals(
    nodes: list[dict[str, Any]],
    children: dict[UUID | None, list[dict[str, Any]]],
    quantities: dict[UUID, dict[str, Any]],
) -> dict[UUID, Decimal]:
    """Миқдори нақшавии ЗЕРДАРАХТ барои усули ``quantity``.

    Вазни гиреҳи волид бояд ҳаҷми тамоми зердарахти он бошад, вагарна бастаи
    калон бо ҳамон вазни бастаи хурд ҳисоб мешуд.
    """
    totals: dict[UUID, Decimal] = {}
    for node in sorted(nodes, key=lambda item: -int(item["depth"])):
        node_id = node["id"]
        own = quantities.get(node_id, {}).get("planned", ZERO)
        total = own + sum(
            (totals.get(child["id"], ZERO) for child in children.get(node_id, [])), ZERO
        )
        totals[node_id] = total
    return totals


def _weights(
    group: list[dict[str, Any]],
    method: str,
    planned_totals: dict[UUID, Decimal],
) -> list[Decimal]:
    """Вазни ҳар фарзанд мувофиқи усули лоиҳа.

    Усули ``quantity`` вақте ки тамоми гурӯҳ миқдори нақшавӣ надорад, ба вазни
    баробар бармегардад: тақсим ба сифр натиҷаро нест мекард, ва «маълумот
    нест» набояд ҳамчун «пешрафт нест» намояд.
    """
    if method == ConstructionProjectSettings.ProgressMethod.WEIGHTED:
        return [Decimal(node["weight"]) for node in group]
    if method == ConstructionProjectSettings.ProgressMethod.QUANTITY:
        values = [planned_totals.get(node["id"], ZERO) for node in group]
        if sum(values, ZERO) > ZERO:
            return values
    return [ONE for _ in group]


def _weighted_average(values: list[Decimal], weights: list[Decimal]) -> Decimal:
    """Миёнаи вазндор; вазни ғайримусбат ба вазни баробар бармегардад."""
    total_weight = sum((weight for weight in weights if weight > ZERO), ZERO)
    if total_weight <= ZERO:
        if not values:
            return ZERO
        return sum(values, ZERO) / Decimal(len(values))
    weighted = sum(
        (value * weight for value, weight in zip(values, weights) if weight > ZERO), ZERO
    )
    return weighted / total_weight


def rollup_project(
    project: Any,
    *,
    root: WorkBreakdownNode | None = None,
    as_of: dt.date | None = None,
    settings_row: ConstructionProjectSettings | None = _UNSET,
    with_buildings: bool = True,
) -> RollupResult:
    """Пешрафтро аз барг то реша ҷамъ мекунад ва нақшаро бо воқеӣ муқоиса мекунад.

    Буҷети пурсиш собит аст (ниг. docstring-и модул) ва аз шумораи гиреҳ вобаста
    нест.
    """
    as_of = as_of or timezone.localdate()
    if settings_row is _UNSET:
        settings_row = project_settings(project)
    method = (
        settings_row.progress_method
        if settings_row is not None
        else ConstructionProjectSettings.ProgressMethod.EQUAL
    )

    nodes = _fetch_nodes(project, root)
    node_ids = {node["id"] for node in nodes}
    declared = _fetch_declared(project, node_ids)
    quantities = _fetch_quantities(project, node_ids)

    children: dict[UUID | None, list[dict[str, Any]]] = defaultdict(list)
    for node in nodes:
        children[node["parent_id"]].append(node)
    # Реша = гиреҳе, ки волидаш дар ҳамин маҷмӯа нест (зердарахт ҳам кор кунад).
    roots = [node for node in nodes if node["parent_id"] not in node_ids]

    planned_totals = _planned_totals(nodes, children, quantities)

    rolled: dict[UUID, Decimal] = {}
    result_nodes: dict[UUID, NodeRollup] = {}
    last_seen: dict[UUID, dt.datetime | None] = {}

    # Аз чуқуртарин сатҳ ба боло: вақте навбати волид мерасад, ҳамаи фарзандон
    # аллакай ҳисоб шудаанд — бинобар ин ягон рекурсия лозим нест.
    for node in sorted(nodes, key=lambda item: (-int(item["depth"]), item["code"])):
        node_id = node["id"]
        own, has_own, own_at = own_percent_of(declared.get(node_id), quantities.get(node_id))
        group = children.get(node_id, [])
        if group:
            values = [rolled[child["id"]] for child in group]
            percent = _weighted_average(values, _weights(group, method, planned_totals))
            child_times = [last_seen.get(child["id"]) for child in group]
            known = [item for item in child_times if item is not None]
            last_at = max(known) if known else None
            if own_at is not None and (last_at is None or own_at > last_at):
                last_at = own_at
        else:
            percent = own
            last_at = own_at
        rolled[node_id] = clamp_percent(percent)
        last_seen[node_id] = last_at
        quantity = quantities.get(node_id, {})
        result_nodes[node_id] = NodeRollup(
            node_id=node_id,
            parent_id=node["parent_id"],
            code=node["code"],
            name=node["name"],
            node_type=node["node_type"],
            depth=int(node["depth"]),
            weight=Decimal(node["weight"]),
            own_percent=q2(own),
            percent=q2(rolled[node_id]),
            planned_quantity=q4(quantity.get("planned", ZERO)),
            completed_quantity=q4(quantity.get("completed", ZERO)),
            unit=quantity.get("unit", ""),
            is_leaf=not group,
            has_own_progress=has_own,
            last_progress_at=last_at,
        )

    project_percent = clamp_percent(
        _weighted_average(
            [rolled[node["id"]] for node in roots], _weights(roots, method, planned_totals)
        )
    )
    root_times = [last_seen.get(node["id"]) for node in roots]
    known_times = [item for item in root_times if item is not None]
    last_progress_at = max(known_times) if known_times else None

    buildings: list[BuildingRollup] = []
    if with_buildings:
        buildings = _building_rollups(
            project, node_ids, result_nodes, method, planned_totals, nodes
        )

    variance = schedule_variance(
        project,
        actual_progress=q2(project_percent),
        last_progress_at=last_progress_at,
        as_of=as_of,
        settings_row=settings_row,
    )
    return RollupResult(
        project_id=project.pk,
        method=method,
        percent=q2(project_percent),
        nodes=result_nodes,
        roots=[node["id"] for node in roots],
        buildings=buildings,
        variance=variance,
    )


def _building_rollups(
    project: Any,
    node_ids: set[UUID],
    result_nodes: dict[UUID, NodeRollup],
    method: str,
    planned_totals: dict[UUID, Decimal],
    nodes: list[dict[str, Any]],
) -> list[BuildingRollup]:
    """Ҷамъбаст аз рӯи бино бо ҳамон усули вазн."""
    links = _fetch_building_links(project, node_ids)
    if not links:
        return []
    by_node = {node["id"]: node for node in nodes}
    grouped: dict[UUID, list[dict[str, Any]]] = defaultdict(list)
    for node_id, building_ids in links.items():
        for building_id in building_ids:
            grouped[building_id].append(by_node[node_id])
    rollups = []
    for building_id in sorted(grouped, key=str):
        group = grouped[building_id]
        values = [result_nodes[node["id"]].percent for node in group]
        percent = _weighted_average(values, _weights(group, method, planned_totals))
        rollups.append(
            BuildingRollup(
                building_id=building_id,
                percent=q2(clamp_percent(percent)),
                node_count=len(group),
            )
        )
    return rollups


# --- Нақша бар зидди воқеӣ ---------------------------------------------------
def planned_percent_for(
    start: dt.date | None,
    end: dt.date | None,
    as_of: dt.date,
    days: frozenset[int],
) -> Decimal | None:
    """Фоизи НАҚШАВӢ дар санаи ``as_of`` аз рӯи хатти рости рӯзҳои корӣ.

    Хатти рост қасдан интихоб шудааст: он ба ҳеҷ маълумоти иловагӣ ниёз надорад
    ва барои ҳамаи лоиҳаҳо якхела мешавад. Каҷхатти воқеии S-curve нақшаи
    сатҳи вазифаро талаб мекунад, ки домени ҷадвалбандӣ (5.2) месозад.
    """
    if start is None or end is None or end < start:
        return None
    total = count_working_days(start, end, days)
    if total == 0:
        return MAX_PERCENT if as_of >= end else ZERO
    if as_of < start:
        return ZERO
    elapsed = count_working_days(start, min(as_of, end), days)
    return clamp_percent(Decimal(elapsed) * HUNDRED / Decimal(total))


def _delay_working_days(
    start: dt.date, end: dt.date, as_of: dt.date, days: frozenset[int], actual: Decimal
) -> int:
    """Чанд рӯзи КОРӢ қафо: фарқи «имрӯз» ва рӯзи расидани нақша ба фоизи воқеӣ."""
    total = count_working_days(start, end, days)
    if total == 0 or as_of < start:
        return 0
    elapsed = count_working_days(start, min(as_of, end), days)
    target = int(
        (Decimal(total) * clamp_percent(actual) / HUNDRED).to_integral_value(rounding=ROUND_CEILING)
    )
    return max(0, elapsed - target)


def _forecast(
    start: dt.date, as_of: dt.date, days: frozenset[int], actual: Decimal
) -> dt.date | None:
    """Пешгӯии анҷом аз рӯи суръати миёнаи то имрӯз."""
    if actual >= MAX_PERCENT:
        return as_of
    if actual <= ZERO or as_of < start:
        return None
    elapsed = count_working_days(start, as_of, days)
    if elapsed <= 0:
        return None
    required = int((Decimal(elapsed) * HUNDRED / actual).to_integral_value(rounding=ROUND_CEILING))
    remaining = required - elapsed
    if remaining <= 0:
        return as_of
    if remaining > MAX_FORECAST_WORKING_DAYS:
        return None
    return add_working_days(as_of, remaining, days)


def schedule_variance(
    project: Any,
    *,
    actual_progress: Decimal,
    last_progress_at: dt.datetime | None,
    as_of: dt.date | None = None,
    settings_row: ConstructionProjectSettings | None = _UNSET,
    planned_start: dt.date | None = None,
    planned_end: dt.date | None = None,
) -> ScheduleVariance:
    """Нақша, фарқият, қафомонӣ, пешгӯӣ ва нишонаҳои хатар."""
    as_of = as_of or timezone.localdate()
    if settings_row is _UNSET:
        settings_row = project_settings(project)
    days = working_days_of(settings_row)
    start = planned_start if planned_start is not None else project.planned_start_date
    end = planned_end if planned_end is not None else project.planned_completion_date

    planned = planned_percent_for(start, end, as_of, days)
    variance = q2(actual_progress - planned) if planned is not None else None
    delay = (
        _delay_working_days(start, end, as_of, days, actual_progress)
        if start is not None and end is not None and end >= start
        else 0
    )
    forecast = _forecast(start, as_of, days, actual_progress) if start is not None else None

    stale_days = int(getattr(settings_row, "stale_progress_days", 7) or 7)
    if last_progress_at is not None:
        is_stale = (as_of - timezone.localtime(last_progress_at).date()).days > stale_days
    else:
        # Лоиҳае, ки ҳанӯз оғоз нашудааст, «кӯҳна» нест — вагарна ҳар лоиҳаи
        # ояндаи тақвим ҳамон рӯзи аввал сурх мешуд.
        is_stale = start is not None and as_of > start

    at_risk = is_stale or (variance is not None and variance <= AT_RISK_VARIANCE_POINTS)
    return ScheduleVariance(
        planned_progress=q2(planned) if planned is not None else None,
        actual_progress=q2(actual_progress),
        variance=variance,
        schedule_delay_days=delay,
        forecast_completion=forecast,
        at_risk=at_risk,
        is_stale=is_stale,
        last_progress_at=last_progress_at,
        planned_start=start,
        planned_end=end,
    )


# --- Ҳисоботи API ------------------------------------------------------------
def project_progress_report(
    project: Any, *, as_of: dt.date | None = None, root: WorkBreakdownNode | None = None
) -> dict[str, Any]:
    """Шакли ҷавоби ``GET /construction/projects/{id}/progress/``."""
    as_of = as_of or timezone.localdate()
    result = rollup_project(project, root=root, as_of=as_of)
    variance = result.variance
    return {
        "project_id": str(project.pk),
        "as_of": as_of,
        "method": result.method,
        "percent": result.percent,
        "planned_progress": variance.planned_progress if variance else None,
        "actual_progress": variance.actual_progress if variance else result.percent,
        "variance": variance.variance if variance else None,
        "schedule_delay_days": variance.schedule_delay_days if variance else 0,
        "forecast_completion": variance.forecast_completion if variance else None,
        "at_risk": variance.at_risk if variance else False,
        "is_stale": variance.is_stale if variance else False,
        "last_progress_at": variance.last_progress_at if variance else None,
        "planned_start": variance.planned_start if variance else None,
        "planned_end": variance.planned_end if variance else None,
        "nodes": [
            {
                "id": str(item.node_id),
                "parent_id": str(item.parent_id) if item.parent_id else None,
                "code": item.code,
                "name": item.name,
                "node_type": item.node_type,
                "depth": item.depth,
                "weight": item.weight,
                "percent": item.percent,
                "own_percent": item.own_percent,
                "planned_quantity": item.planned_quantity,
                "completed_quantity": item.completed_quantity,
                "unit": item.unit,
                "is_leaf": item.is_leaf,
                "has_own_progress": item.has_own_progress,
                "last_progress_at": item.last_progress_at,
            }
            for item in sorted(result.nodes.values(), key=lambda row: (row.depth, row.code))
        ],
        "buildings": [
            {
                "building_id": str(item.building_id),
                "percent": item.percent,
                "node_count": item.node_count,
            }
            for item in result.buildings
        ],
    }


# --- Суратҳои таърихӣ --------------------------------------------------------
def capture_snapshots(
    project: Any,
    *,
    as_of: dt.date | None = None,
    actor: Any = None,
    include_nodes: bool = True,
) -> list[ProgressSnapshot]:
    """Ҷамъбасти рӯзро дар ``ProgressSnapshot`` мебандад.

    Сурати рӯзи ГУЗАШТА бознависӣ намешавад: ҳисоботи бастаи моҳи гузашта набояд
    аз тасдиқи имрӯзаи як ченкунӣ тағйир ёбад. Сурати ҲАМИН рӯз аз нав навишта
    мешавад — он ҳанӯз ҳолати кории ҷорист.
    """
    as_of = as_of or timezone.localdate()
    today = timezone.localdate()
    result = rollup_project(project, as_of=as_of, with_buildings=False)
    settings_row = project_settings(project)

    rows: list[tuple[Any, Decimal, ScheduleVariance]] = []
    if result.variance is not None:
        rows.append((None, result.percent, result.variance))
    if include_nodes:
        for item in sorted(result.nodes.values(), key=lambda row: (row.depth, row.code)):
            rows.append(
                (
                    item.node_id,
                    item.percent,
                    schedule_variance(
                        project,
                        actual_progress=item.percent,
                        last_progress_at=item.last_progress_at,
                        as_of=as_of,
                        settings_row=settings_row,
                    ),
                )
            )

    saved: list[ProgressSnapshot] = []
    with transaction.atomic():
        for node_id, percent, variance in rows:
            existing = (
                ProgressSnapshot.objects.for_company(project.company_id)
                .filter(project=project, wbs_node_id=node_id, snapshot_date=as_of)
                .first()
            )
            if existing is not None and as_of < today:
                saved.append(existing)
                continue
            values = {
                "company_id": project.company_id,
                "project": project,
                "wbs_node_id": node_id,
                "snapshot_date": as_of,
                "method": result.method,
                "planned_progress": variance.planned_progress or ZERO,
                "actual_progress": percent,
                "variance": variance.variance or ZERO,
                "schedule_delay_days": variance.schedule_delay_days,
                "forecast_completion": variance.forecast_completion,
                "at_risk": variance.at_risk,
                "is_stale": variance.is_stale,
                "last_progress_at": variance.last_progress_at,
            }
            if existing is None:
                saved.append(ProgressSnapshot.objects.create(created_by=actor, **values))
                continue
            for field_name, value in values.items():
                setattr(existing, field_name, value)
            existing.updated_by = actor
            existing.row_version += 1
            existing.save()
            saved.append(existing)
    return saved
