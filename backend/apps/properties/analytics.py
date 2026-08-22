"""Read-only inventory analytics: building chessboard and aggregate stats.

All queries are company-scoped. Money and area are Decimal and rendered as
strings (matching DRF's COERCE_DECIMAL_TO_STRING) to avoid float precision loss.

*** ДОИРАИ ЛОИҲА: АВВАЛ ФИЛТР, БАЪД ҶАМЪБАНДӢ ***

``inventory_stats`` даҳ ``aggregate``-ро дар ЯК пурсиш ҳисоб мекунад. То ин
тағйир ҳамаи онҳо рӯи ТАМОМИ ширкат мерафтанд: мудири як лоиҳа ҳамон
``unit_count``, ҳамон ``value.total`` ва ҳамон ``sell_through_rate``-и соҳибро
мегирифт — яъне рақами молиявии лоиҳаҳои бегона.

Доира ба ХУДИ ``qs`` пеш аз ``aggregate`` ва пеш аз ``values(...)`` зада
мешавад, бинобар ин ҳеҷ ҷамъе нест, ки шартро аз даст диҳад.

``building_chessboard`` доираи ҶУДО намегирад ва ин қасдан аст: бино ба он
аз ``BuildingViewSet.get_object()`` меояд, ки аллакай ба доира маҳдуд аст —
бинои беруни доира то ин ҷо умуман нарасида **404** мегирад. Такрори филтр
ин ҷо ду манбаи ҳақиқат месохт.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db.models import Avg, Count, Q, Sum

from apps.permissions.services import authz

_ZERO = Decimal("0")


def _money(value) -> str:
    return str(value if value is not None else _ZERO)


def _cell(unit) -> dict:
    return {
        "id": str(unit.id),
        "number": unit.number,
        "label": unit.label,
        "status": unit.status,
        "rooms": unit.rooms,
        "total_area": None if unit.total_area is None else str(unit.total_area),
        "base_price": None if unit.base_price is None else str(unit.base_price),
        "current_price": None if unit.current_price is None else str(unit.current_price),
        "currency": unit.currency,
        "position": unit.position,
        "unit_type": str(unit.unit_type_id) if unit.unit_type_id else None,
    }


def building_chessboard(company, building, *, entrance_id=None, block_id=None) -> dict:
    """Grid of a building's units: rows are floors (top floor first)."""
    from .models import Unit

    units = Unit.objects.for_company(company).filter(building=building)
    if entrance_id is not None:
        units = units.filter(entrance_id=entrance_id)
    if block_id is not None:
        units = units.filter(block_id=block_id)
    units = units.exclude(status=Unit.Status.ARCHIVED).order_by("position", "number")

    floors: dict = {}
    status_counts: dict = {}
    for unit in units:
        floors.setdefault(unit.floor_number, []).append(_cell(unit))
        status_counts[unit.status] = status_counts.get(unit.status, 0) + 1

    # Highest floor first; None floor_number sorts last.
    ordered = sorted(floors.items(), key=lambda kv: (kv[0] is None, -(kv[0] or 0)))
    rows = [{"floor_number": floor_number, "units": cells} for floor_number, cells in ordered]

    return {
        "building": {
            "id": str(building.id),
            "name": building.name,
            "code": building.code,
            "status": building.status,
        },
        "floors": rows,
        "unit_count": sum(status_counts.values()),
        "status_counts": status_counts,
    }


def inventory_stats(
    company, *, project=None, building=None, project_scope: tuple[Any, ...] | None = None
) -> dict:
    """Aggregate inventory metrics for a company, optionally scoped.

    ``project``/``building`` филтрҳои ИХТИЁРИИ корбаранд; ``project_scope``
    доираи АВТОРИЗАТСИЯ аст (``authz.project_scope_ids``). Ҳарду бо ``AND``
    мепайванданд ва ҳарду ПЕШ аз ``aggregate`` меафтанд.

    ``project_scope=()`` (корбари бе ягон таъинот) ба ``building__project_id
    IN ()`` мубаддал мешавад — сифр сатр, на «филтр нест». Ин фарқи ``None``
    ва ``()`` ҳастаи тамоми қабат аст (ниг. ``authz.project_scope_ids``).
    """
    from .models import Unit

    qs = Unit.objects.for_company(company).exclude(status=Unit.Status.ARCHIVED)
    # Роҳ ҳамон роҳи ``UnitViewSet`` аст (``building__project_id``), то экран
    # ва ҷамъбандӣ ҳеҷ гоҳ ду маҷмӯаи гуногунро нишон надиҳанд.
    qs = qs.filter(authz.project_scope_q(project_scope, "building__project_id"))
    if project is not None:
        qs = qs.filter(project=project)
    if building is not None:
        qs = qs.filter(building=building)

    sold = [Unit.Status.BOOKED, Unit.Status.SOLD]
    available = Unit.Status.AVAILABLE
    reserved = Unit.Status.RESERVED

    # Aliases must not collide with model field names, or a later Sum() would
    # resolve the field to the earlier aggregate instead of the column.
    agg = qs.aggregate(
        n_units=Count("id"),
        area_total=Sum("total_area"),
        value_total=Sum("current_price"),
        n_available=Count("id", filter=Q(status=available)),
        area_available=Sum("total_area", filter=Q(status=available)),
        value_available=Sum("current_price", filter=Q(status=available)),
        n_reserved=Count("id", filter=Q(status=reserved)),
        n_sold=Count("id", filter=Q(status__in=sold)),
        area_sold=Sum("total_area", filter=Q(status__in=sold)),
        value_sold=Sum("current_price", filter=Q(status__in=sold)),
        avg_ppm2=Avg("price_per_m2"),
    )

    by_status = {row["status"]: row["n"] for row in qs.values("status").annotate(n=Count("id"))}

    unit_count = agg["n_units"] or 0
    sold_count = agg["n_sold"] or 0
    sell_through = (
        (Decimal(sold_count) / Decimal(unit_count) * Decimal(100)).quantize(Decimal("0.01"))
        if unit_count
        else _ZERO
    )

    return {
        "unit_count": unit_count,
        "by_status": by_status,
        "area": {
            "total": _money(agg["area_total"]),
            "available": _money(agg["area_available"]),
            "sold": _money(agg["area_sold"]),
        },
        "value": {
            "total": _money(agg["value_total"]),
            "available": _money(agg["value_available"]),
            "sold": _money(agg["value_sold"]),
        },
        "available_count": agg["n_available"] or 0,
        "reserved_count": agg["n_reserved"] or 0,
        "sold_count": sold_count,
        "avg_price_per_m2": (None if agg["avg_ppm2"] is None else _money(agg["avg_ppm2"])),
        "sell_through_rate": str(sell_through),
    }
