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


# --- Status transitions (Phase 2C) ------------------------------------------
# Archive/unarchive go through the dedicated archive/restore endpoints, so
# ``archived`` is never a change_status source or target here.
def _status_transitions() -> dict[str, set[str]]:
    from .models import Unit

    s = Unit.Status
    return {
        s.DRAFT: {s.AVAILABLE, s.UNAVAILABLE, s.BLOCKED},
        s.AVAILABLE: {s.RESERVED, s.BOOKED, s.BLOCKED, s.UNAVAILABLE},
        s.RESERVED: {s.AVAILABLE, s.BOOKED, s.BLOCKED},
        s.BOOKED: {s.SOLD, s.RESERVED, s.AVAILABLE},
        s.SOLD: {s.AVAILABLE},
        s.BLOCKED: {s.AVAILABLE, s.UNAVAILABLE},
        s.UNAVAILABLE: {s.AVAILABLE, s.DRAFT},
        s.ARCHIVED: set(),
    }


def allowed_status_targets(current: str) -> set[str]:
    return _status_transitions().get(current, set())


def change_unit_status(unit, *, to_status: str, actor=None, reason: str = ""):
    """Transition a unit's status, appending a UnitStatusHistory row.

    Concurrency-safe: the row is locked (SELECT ... FOR UPDATE on PostgreSQL;
    no-op on SQLite) and the transition is validated against the *database*
    state, so two concurrent reservations cannot both succeed. Raises
    InvalidStatusTransition (409) for a disallowed move (including a no-op).
    """
    from django.db import transaction

    from .models import Unit, UnitStatusHistory

    with transaction.atomic():
        locked = Unit.objects.select_for_update().get(pk=unit.pk)
        current = locked.status
        if to_status not in allowed_status_targets(current):
            raise err.InvalidStatusTransition(
                details={
                    "from": current,
                    "to": to_status,
                    "allowed": sorted(allowed_status_targets(current)),
                }
            )
        locked.status = to_status
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        history = UnitStatusHistory.objects.create(
            company=locked.company,
            unit=locked,
            from_status=current,
            to_status=to_status,
            reason=reason or "",
            changed_by=actor,
        )
    return locked, history


# --- Pricing (Phase 2C) -----------------------------------------------------
def _validate_price(value, field: str):
    if value is None:
        return None
    price = Decimal(value)
    if price < 0:
        raise err.InvalidPrice(details={"field": field, "reason": "negative"})
    return price


def change_unit_price(
    unit,
    *,
    base_price=None,
    price_per_m2=None,
    discount_percent=None,
    actor=None,
    reason: str = "",
):
    """Change a unit's price, appending a UnitPriceHistory row.

    At least one of base_price/price_per_m2/discount_percent must be provided.
    Money stays Decimal; current_price is recomputed from base and discount.
    Concurrency-safe: the unit row is locked so concurrent price changes
    serialize and the old/new snapshot in the history is never torn.
    """
    from django.db import transaction

    from .models import Unit, UnitPriceHistory

    if base_price is None and price_per_m2 is None and discount_percent is None:
        raise err.ValidationError(
            "Ҳадди ақал як майдони нарх лозим аст.",
            details={"fields": ["base_price", "price_per_m2", "discount_percent"]},
        )

    if discount_percent is not None:
        new_discount = Decimal(discount_percent)
        if new_discount < 0 or new_discount > 100:
            raise err.DiscountOutOfRange(details={"discount_percent": str(new_discount)})

    with transaction.atomic():
        locked = Unit.objects.select_for_update().get(pk=unit.pk)
        new_base = (
            locked.base_price if base_price is None else _validate_price(base_price, "base_price")
        )
        new_ppm = (
            locked.price_per_m2
            if price_per_m2 is None
            else _validate_price(price_per_m2, "price_per_m2")
        )
        if discount_percent is None:
            new_discount = locked.discount_percent or Decimal(0)

        old_base = locked.base_price
        old_current = locked.current_price
        new_current = effective_price(new_base, new_discount)

        locked.base_price = new_base
        locked.price_per_m2 = new_ppm
        locked.discount_percent = new_discount
        locked.current_price = new_current
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "base_price",
                "price_per_m2",
                "discount_percent",
                "current_price",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        history = UnitPriceHistory.objects.create(
            company=locked.company,
            unit=locked,
            currency=locked.currency,
            old_base_price=old_base,
            new_base_price=new_base,
            old_current_price=old_current,
            new_current_price=new_current,
            price_per_m2=new_ppm,
            discount_percent=new_discount,
            reason=reason or "",
            changed_by=actor,
        )
    return locked, history
