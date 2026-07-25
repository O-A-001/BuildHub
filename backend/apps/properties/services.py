"""Hierarchy validation for the property tree.

Serializer FK fields are already tenant-scoped (a cross-tenant id simply fails
to validate), so these helpers focus on parent/child consistency — e.g. a block
must belong to the same building as the entrance that references it, and a floor
must not mix parents from different buildings.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from apps.common import exceptions as err

_CENTS = Decimal("0.01")


def effective_price(base_price, discount_percent) -> Decimal | None:
    """Post-discount price, quantized to 2 decimals. Money stays Decimal."""
    if base_price is None:
        return None
    base = Decimal(base_price)
    discount = Decimal(discount_percent or 0)
    price = base * (Decimal(100) - discount) / Decimal(100)
    return price.quantize(_CENTS, rounding=ROUND_HALF_UP)


def _same_company(company, *objs) -> None:
    for obj in objs:
        if obj is not None and getattr(obj, "company_id", None) != company.id:
            raise err.CrossTenantReference(details={"entity": obj.__class__.__name__.lower()})


def validate_building_parent(company, *, project) -> None:
    _same_company(company, project)


def validate_block_parent(company, *, building) -> None:
    _same_company(company, building)


def validate_entrance_parents(company, *, building, block=None) -> None:
    _same_company(company, building, block)
    if block is not None and block.building_id != building.id:
        raise err.HierarchyMismatch(
            "Block ба ин building тааллуқ надорад.",
            details={"field": "block", "building_id": str(building.id)},
        )


def validate_floor_parents(company, *, building, block=None, entrance=None) -> None:
    _same_company(company, building, block, entrance)
    if block is not None and block.building_id != building.id:
        raise err.HierarchyMismatch(
            "Block ба ин building тааллуқ надорад.", details={"field": "block"}
        )
    if entrance is not None and entrance.building_id != building.id:
        raise err.HierarchyMismatch(
            "Entrance ба ин building тааллуқ надорад.", details={"field": "entrance"}
        )
    if entrance is not None and block is not None and entrance.block_id not in (None, block.id):
        raise err.HierarchyMismatch(
            "Entrance ба ин block тааллуқ надорад.", details={"field": "entrance"}
        )


def assert_floor_number_unique(company, *, building, entrance, number, exclude_pk=None) -> None:
    """Authoritative floor-number uniqueness (covers null entrance too)."""
    from .models import Floor

    qs = Floor.objects.for_company(company).filter(
        building=building, entrance=entrance, number=number
    )
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise err.Conflict(
            "Ин ошёна аллакай вуҷуд дорад.",
            details={"reason": "duplicate", "field": "number", "number": number},
        )


def validate_unit_parents(company, *, project, building, block=None, entrance=None, floor=None):
    """A unit's parents must be same-tenant and internally consistent."""
    _same_company(company, project, building, block, entrance, floor)
    if building.project_id != project.id:
        raise err.HierarchyMismatch(
            "Building ба ин лоиҳа тааллуқ надорад.", details={"field": "building"}
        )
    if block is not None and block.building_id != building.id:
        raise err.HierarchyMismatch(
            "Block ба ин building тааллуқ надорад.", details={"field": "block"}
        )
    if entrance is not None and entrance.building_id != building.id:
        raise err.HierarchyMismatch(
            "Entrance ба ин building тааллуқ надорад.", details={"field": "entrance"}
        )
    if floor is not None and floor.building_id != building.id:
        raise err.HierarchyMismatch(
            "Floor ба ин building тааллуқ надорад.", details={"field": "floor"}
        )
    if entrance is not None and block is not None and entrance.block_id not in (None, block.id):
        raise err.HierarchyMismatch(
            "Entrance ба ин block тааллуқ надорад.", details={"field": "entrance"}
        )
    if floor is not None and entrance is not None and floor.entrance_id not in (None, entrance.id):
        raise err.HierarchyMismatch(
            "Floor ба ин entrance тааллуқ надорад.", details={"field": "floor"}
        )


def assert_unit_number_unique(company, *, building, number, exclude_pk=None) -> None:
    """Authoritative unit-number uniqueness within a building (dual-DB safe)."""
    from .models import Unit

    qs = Unit.objects.for_company(company).filter(building=building, number=number)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise err.DuplicateUnit(
            details={"reason": "duplicate", "field": "number", "number": number},
        )
