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
_ZERO = Decimal("0.00")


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


def map_floor_integrity_error(exc):
    """`IntegrityError`-и constraint-и ошёнаро ба хатои домении 409 табдил медиҳад.

    Constraint-и база манбаи ниҳоии ҳақиқат аст (ду transaction-и ҳамзамон), вале
    ба корбар бояд паёми фаҳмо расад, на 500.
    """
    text = str(exc)
    if "uq_floor_b" in text:
        return err.Conflict(
            "Ин ошёна аллакай вуҷуд дорад.",
            details={"reason": "duplicate", "field": "number", "constraint": "floor_unique"},
        )
    return None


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


def validate_unit_identifiers(
    company, *, internal_code=None, cadastral_number=None, exclude_pk=None
) -> None:
    """Ягонагии шиносаҳои соҳавии объектро дар доираи ширкат таъмин мекунад.

    `internal_code` ва `cadastral_number` ихтиёрӣанд, вале агар дода шаванд,
    набояд такрор шаванд. Қимати холӣ маҳдудият эҷод намекунад — вагарна ҳамаи
    объектҳои бе рақами кадастрӣ бо ҳам ихтилоф мекарданд.
    """
    from .models import Unit

    checks = (
        ("internal_code", internal_code),
        ("cadastral_number", cadastral_number),
    )
    for field, value in checks:
        if value in (None, ""):
            continue
        qs = Unit.objects.for_company(company).filter(**{field: value})
        if exclude_pk is not None:
            qs = qs.exclude(pk=exclude_pk)
        if qs.exists():
            raise err.DuplicateUnit(
                details={"reason": "duplicate", "field": field, field: value},
            )


# --- Status transitions ------------------------------------------------------
# Матритсаи гузаришҳо. `archived` танҳо тавассути archive/restore иваз мешавад;
# `sold` ва `cancelled` гузариши оддӣ надоранд — аз `sold` баргаштан танҳо
# тавассути reverse-sale-и ҳифзшуда мумкин аст.
def _status_transitions() -> dict[str, set[str]]:
    from .models import Unit

    s = Unit.Status
    return {
        s.DRAFT: {s.AVAILABLE, s.NOT_FOR_SALE, s.BLOCKED},
        s.AVAILABLE: {s.RESERVED, s.BOOKED, s.BLOCKED, s.NOT_FOR_SALE, s.CANCELLED},
        s.RESERVED: {s.AVAILABLE, s.BOOKED, s.BLOCKED, s.CANCELLED},
        s.BOOKED: {s.SOLD, s.AVAILABLE, s.CANCELLED},
        s.BLOCKED: {s.AVAILABLE, s.NOT_FOR_SALE, s.CANCELLED},
        s.NOT_FOR_SALE: {s.DRAFT, s.AVAILABLE, s.CANCELLED},
        s.SOLD: set(),
        s.CANCELLED: set(),
        s.ARCHIVED: set(),
    }


def _reason_required_transitions() -> set:
    """Гузаришҳое, ки ҳатман сабаб (reason) талаб мекунанд."""
    from .models import Unit

    s = Unit.Status
    return {
        (s.BOOKED, s.AVAILABLE),
        (s.BOOKED, s.CANCELLED),
        (s.AVAILABLE, s.CANCELLED),
        (s.RESERVED, s.CANCELLED),
        (s.BLOCKED, s.CANCELLED),
        (s.NOT_FOR_SALE, s.CANCELLED),
        (s.DRAFT, s.BLOCKED),
        (s.AVAILABLE, s.BLOCKED),
        (s.RESERVED, s.BLOCKED),
        (s.DRAFT, s.NOT_FOR_SALE),
        (s.AVAILABLE, s.NOT_FOR_SALE),
        (s.BLOCKED, s.NOT_FOR_SALE),
    }


def _extra_permission_transitions() -> dict:
    """Гузаришҳое, ки ғайр аз `unit.change_status` иҷозати иловагӣ мехоҳанд."""
    from .models import Unit

    s = Unit.Status
    # Бекор кардани booking баргардонидани уҳдадорист — мисли reverse sale
    # иҷозати алоҳида талаб мекунад.
    return {(s.BOOKED, s.AVAILABLE): "unit.reverse_sale"}


def allowed_status_targets(current: str) -> set[str]:
    """Ҳолатҳое, ки аз ҳолати ҷорӣ бо гузариши оддӣ дастрасанд."""
    return _status_transitions().get(current, set())


def transition_requires_reason(from_status: str, to_status: str) -> bool:
    """Оё ин гузариш сабаби ҳатмӣ талаб мекунад?"""
    return (from_status, to_status) in _reason_required_transitions()


def transition_extra_permission(from_status: str, to_status: str):
    """Иҷозати иловагии лозимӣ барои ин гузариш (ё None)."""
    return _extra_permission_transitions().get((from_status, to_status))


def allowed_transitions_detail(current: str) -> list[dict]:
    """Барои API: гузаришҳои иҷозатдодашуда бо талаботи reason/permission."""
    return sorted(
        (
            {
                "to_status": target,
                "requires_reason": transition_requires_reason(current, target),
                "required_permission": transition_extra_permission(current, target),
            }
            for target in allowed_status_targets(current)
        ),
        key=lambda item: item["to_status"],
    )


def change_unit_status(
    unit,
    *,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    source: str = "manual",
    metadata: dict | None = None,
    actor_role: str = "",
    has_permission=None,
):
    """Ҳолати объектро бо санҷиши version ва қулфи сатри база тағйир медиҳад.

    Тартиб: сатр қулф мешавад -> version бо ҳолати ВОҚЕИИ база муқоиса мешавад
    -> матритсаи гузариш -> сабаб ва иҷозати иловагӣ -> навишт ва таърих.
    Ҳамааш дар як transaction, бинобар ин ду дархости ҳамзамон наметавонанд
    ҳарду муваффақ шаванд.

    ``has_permission`` — callable(code) -> bool барои гузаришҳое, ки иҷозати
    иловагӣ мехоҳанд (масалан booked -> available).
    """
    from django.db import transaction

    from apps.common.versioning import lock_and_check

    from .models import Unit, UnitStatusHistory

    with transaction.atomic():
        locked = lock_and_check(
            Unit,
            pk=unit.pk,
            company=unit.company,
            expected_version=expected_version,
            entity_type="unit",
        )
        current = locked.status
        if to_status not in allowed_status_targets(current):
            raise err.InvalidStatusTransition(
                details={
                    "from": current,
                    "to": to_status,
                    "allowed": sorted(allowed_status_targets(current)),
                }
            )

        required_permission = transition_extra_permission(current, to_status)
        if required_permission and not (has_permission and has_permission(required_permission)):
            raise err.PermissionDenied(details={"required_permission": required_permission})

        if transition_requires_reason(current, to_status) and not (reason or "").strip():
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details={"field": "reason", "from": current, "to": to_status},
            )

        version_before = locked.row_version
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
            source=source,
            metadata=metadata or {},
            actor_role=actor_role or "",
            version_before=version_before,
            version_after=locked.row_version,
            changed_by=actor,
        )
    return locked, history


def reverse_unit_sale(
    unit,
    *,
    expected_version: int,
    reason: str,
    actor=None,
    reference: dict | None = None,
    actor_role: str = "",
):
    """Фурӯши объектро бекор мекунад (sold -> available) — амали ҳифзшуда.

    Ин ягона роҳи баргаштан аз `sold` аст; `change-status` онро иҷозат
    намедиҳад. Сабаб ҳатмист; маълумоти истинод (contract_id,
    cancellation_reference, approved_by) дар таърих сабт мешавад.
    """
    from django.db import transaction

    from apps.common.versioning import lock_and_check

    from .models import Unit, UnitStatusHistory

    if not (reason or "").strip():
        raise err.ValidationError(
            "Барои бекор кардани фурӯш сабаб ҳатмист.", details={"field": "reason"}
        )

    with transaction.atomic():
        locked = lock_and_check(
            Unit,
            pk=unit.pk,
            company=unit.company,
            expected_version=expected_version,
            entity_type="unit",
        )
        if locked.status != Unit.Status.SOLD:
            raise err.InvalidStatusTransition(
                "Танҳо объекти фурӯхташударо бекор кардан мумкин аст.",
                details={"from": locked.status, "to": Unit.Status.AVAILABLE},
            )
        version_before = locked.row_version
        locked.status = Unit.Status.AVAILABLE
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        history = UnitStatusHistory.objects.create(
            company=locked.company,
            unit=locked,
            from_status=Unit.Status.SOLD,
            to_status=Unit.Status.AVAILABLE,
            reason=reason,
            source=UnitStatusHistory.Source.REVERSE_SALE,
            metadata=reference or {},
            actor_role=actor_role or "",
            version_before=version_before,
            version_after=locked.row_version,
            changed_by=actor,
        )
    return locked, history


# --- Нархгузорӣ ---------------------------------------------------------------
def _validate_price(value, field: str):
    """Нархро тафтиш мекунад: набояд манфӣ бошад."""
    if value is None:
        return None
    price = Decimal(value)
    if price < 0:
        raise err.InvalidPrice(details={"field": field, "reason": "negative"})
    return price


def compute_discount_amount(base_price, discount_type: str, discount_value) -> Decimal:
    """Маблағи тахфифро мувофиқи навъи он ҳисоб мекунад."""
    if base_price is None:
        return _ZERO
    base = Decimal(base_price)
    value = Decimal(discount_value or 0)
    if discount_type == "percent":
        return (base * value / Decimal(100)).quantize(_CENTS, rounding=ROUND_HALF_UP)
    if discount_type == "fixed":
        return min(value, base).quantize(_CENTS, rounding=ROUND_HALF_UP)
    return _ZERO


def compute_final_price(base_price, discount_type: str, discount_value) -> Decimal | None:
    """Нархи ниҳоӣ = нархи асосӣ - тахфиф (ҳеҷ гоҳ манфӣ намешавад)."""
    if base_price is None:
        return None
    base = Decimal(base_price)
    amount = compute_discount_amount(base, discount_type, discount_value)
    final = base - amount
    if final < 0:
        final = _ZERO
    return final.quantize(_CENTS, rounding=ROUND_HALF_UP)


def validate_discount(discount_type: str, discount_value) -> Decimal:
    """Тахфифро тафтиш мекунад: фоиз 0..100, маблағи собит ғайриманфӣ."""
    value = Decimal(discount_value or 0)
    if value < 0:
        raise err.InvalidPrice(details={"field": "discount_value", "reason": "negative"})
    if discount_type == "percent" and value > 100:
        raise err.DiscountOutOfRange(details={"discount_value": str(value)})
    return value


def resolve_pricing_area_values(
    *,
    pricing_area_type: str | None = None,
    total_area=None,
    living_area=None,
    weighted_area=None,
) -> Decimal | None:
    """Масоҳати нархгузориро аз қиматҳои хом мегирад (объекти сабтшуда лозим нест).

    Агар масоҳати интихобшуда холӣ бошад, ба `total_area` бармегардем — вагарна
    интихоби `weighted` дар объекти бе масоҳати вазншуда нархро нест мекард.

    Ҳам ҷараёни сохтан ва ҳам `change_unit_price` маҳз ҳаминро истифода
    мебаранд, то ду ҷои гуногун ду натиҷаи гуногун надиҳанд.
    """
    from .models import PricingAreaType

    # Калид ``str`` аст — навъи масоҳат аз payload ҳамчун сатри оддӣ меояд.
    mapping: dict[str, Decimal | None] = {
        PricingAreaType.TOTAL: total_area,
        PricingAreaType.LIVING: living_area,
        PricingAreaType.WEIGHTED: weighted_area,
    }
    area = mapping.get(pricing_area_type or PricingAreaType.TOTAL)
    if area is None:
        area = total_area
    return area


def resolve_pricing_area(unit, pricing_area_type: str | None) -> Decimal | None:
    """Масоҳатеро бармегардонад, ки барои ҳисоби нархи ин объект истифода мешавад."""
    return resolve_pricing_area_values(
        pricing_area_type=pricing_area_type,
        total_area=unit.total_area,
        living_area=unit.living_area,
        weighted_area=unit.weighted_area,
    )


def change_unit_price(
    unit,
    *,
    expected_version: int,
    base_price=None,
    price_per_m2=None,
    discount_type=None,
    discount_value=None,
    discount_percent=None,
    pricing_area_type=None,
    price_locked_until=None,
    can_lock_price: bool = False,
    actor=None,
    reason: str = "",
    source: str = "manual",
    metadata: dict | None = None,
    actor_role: str = "",
):
    """Нархи объектро бо санҷиши version ва қулфи сатр тағйир медиҳад.

    Version дар дохили ҳамон transaction санҷида мешавад, бинобар ин snappshot-и
    old/new дар таърих ҳеҷ гоҳ дарида намешавад. Пул ҳамеша Decimal аст.

    ``discount_percent`` майдони таърихист — агар дода шавад, ба
    ``discount_type=percent`` баробар аст.
    """
    from django.db import transaction

    from apps.common.versioning import lock_and_check

    from .models import Unit, UnitPriceHistory

    provided = [
        base_price,
        price_per_m2,
        discount_type,
        discount_value,
        discount_percent,
        pricing_area_type,
        price_locked_until,
    ]
    if all(v is None for v in provided):
        raise err.ValidationError(
            "Ҳадди ақал як майдони нарх лозим аст.",
            details={"fields": ["base_price", "price_per_m2", "discount_type", "discount_value"]},
        )

    # Қулфи нарх танҳо бо иҷозати алоҳида гузошта ё бардошта мешавад.
    if price_locked_until is not None and not can_lock_price:
        raise err.PermissionDenied(
            "Барои гузоштани қулфи нарх иҷозати `unit.lock_price` лозим аст.",
            details={"required_permission": "unit.lock_price"},
        )

    # Мутобиқати рӯйхати кӯҳна: discount_percent -> (percent, value).
    if discount_percent is not None and discount_type is None and discount_value is None:
        discount_type = "percent"
        discount_value = discount_percent

    with transaction.atomic():
        locked = lock_and_check(
            Unit,
            pk=unit.pk,
            company=unit.company,
            expected_version=expected_version,
            entity_type="unit",
        )

        # Қулфи нарх: то ин сана тағйир додан мумкин нест. Истиснои ягона —
        # соҳиби `unit.lock_price`, ки маҳз худи қулфро идора мекунад (вагарна
        # қулфи хато гузошташуда абадӣ мемонд).
        if locked.price_locked_until is not None and price_locked_until is None:
            from django.utils import timezone as _tz

            if locked.price_locked_until > _tz.now():
                raise err.BusinessRuleViolation(
                    "Нархи ин объект то санаи муайян қулф аст.",
                    details={
                        "price_locked_until": locked.price_locked_until.isoformat(),
                        "rule": "unit.price_locked",
                    },
                )

        new_area_type = locked.pricing_area_type if pricing_area_type is None else pricing_area_type
        new_ppm = (
            locked.price_per_m2
            if price_per_m2 is None
            else _validate_price(price_per_m2, "price_per_m2")
        )
        if base_price is not None:
            new_base = _validate_price(base_price, "base_price")
        elif price_per_m2 is not None or pricing_area_type is not None:
            # `base_price` ошкоро дода нашуд, вале нархи як метр ё навъи масоҳат
            # тағйир ёфт — server худаш аз нав ҳисоб мекунад, то frontend ҳеҷ гоҳ
            # манбаи ҳақиқат барои нархи ниҳоӣ набошад.
            area = resolve_pricing_area(locked, new_area_type)
            new_base = (
                (new_ppm * area).quantize(Decimal("0.01"))
                if new_ppm is not None and area is not None
                else locked.base_price
            )
        else:
            new_base = locked.base_price
        new_type = locked.discount_type if discount_type is None else discount_type
        new_value = locked.discount_value if discount_value is None else Decimal(discount_value)
        new_value = validate_discount(new_type, new_value)

        old = {
            "price_per_m2": locked.price_per_m2,
            "base_price": locked.base_price,
            "discount_type": locked.discount_type,
            "discount_value": locked.discount_value,
            "discount_amount": locked.discount_amount,
            "final_price": locked.final_price,
            "current_price": locked.current_price,
        }

        new_amount = compute_discount_amount(new_base, new_type, new_value)
        new_final = compute_final_price(new_base, new_type, new_value)

        version_before = locked.row_version
        locked.base_price = new_base
        locked.price_per_m2 = new_ppm
        locked.pricing_area_type = new_area_type
        locked.discount_type = new_type
        locked.discount_value = new_value
        locked.discount_amount = new_amount
        locked.final_price = new_final
        # Майдонҳои таърихӣ ҳамоҳанг нигоҳ дошта мешаванд.
        locked.current_price = new_final
        locked.discount_percent = new_value if new_type == "percent" else _ZERO
        if price_locked_until is not None:
            locked.price_locked_until = price_locked_until
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "base_price",
                "price_per_m2",
                "pricing_area_type",
                "discount_type",
                "discount_value",
                "discount_amount",
                "final_price",
                "current_price",
                "discount_percent",
                "price_locked_until",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        history = UnitPriceHistory.objects.create(
            company=locked.company,
            unit=locked,
            currency=locked.currency,
            old_price_per_m2=old["price_per_m2"],
            new_price_per_m2=new_ppm,
            old_base_price=old["base_price"],
            new_base_price=new_base,
            old_discount_type=old["discount_type"] or "",
            new_discount_type=new_type or "",
            old_discount_value=old["discount_value"],
            new_discount_value=new_value,
            old_discount_amount=old["discount_amount"],
            new_discount_amount=new_amount,
            old_final_price=old["final_price"],
            new_final_price=new_final,
            old_current_price=old["current_price"],
            new_current_price=new_final,
            price_per_m2=new_ppm,
            discount_percent=new_value if new_type == "percent" else _ZERO,
            reason=reason or "",
            source=source,
            metadata=metadata or {},
            actor_role=actor_role or "",
            version_before=version_before,
            version_after=locked.row_version,
            changed_by=actor,
        )
    return locked, history


# --- Гузариши ҳолати бино ------------------------------------------------------
# *** ЧАРО ИН ҶО ВА НА ДАР `BuildingWriteSerializer` ***
# `status` дар `BuildingWriteSerializer` набуд ва
# `PATCH {"status": "under_construction"}` **200** бармегардонд, вале ҳолат
# ҳамон `draft` мемонд. Шаш ҳолат аз ҳашт дастнорас буданд. Ҳалли иловаи майдони
# хом матритсаи гузаришро нест мекард (`draft -> commissioned` бе ягон монеа) ва
# `archived`-ро бе `archived_at` менавишт. Бинобар ин ҳамон намунаи
# `change_unit_status`-и ҳамин файл гирифта шуд.
#
# `archived` дар матритса НЕСТ: `BuildingViewSet.archive/restore` се майдонро
# якҷо тағйир медиҳад ва роҳи дуюм ду манбаи ҳақиқат месохт.

#: Иҷозати заминавии гузариш.
BUILDING_CHANGE_STATUS_PERMISSION = "building.update"


def _building_status_transitions() -> dict[str, set[str]]:
    from .models import Building

    s = Building.Status
    return {
        s.DRAFT: {s.PLANNED, s.CANCELLED},
        s.PLANNED: {s.UNDER_CONSTRUCTION, s.PAUSED, s.DRAFT, s.CANCELLED},
        s.UNDER_CONSTRUCTION: {s.COMPLETED, s.PAUSED, s.CANCELLED},
        s.PAUSED: {s.UNDER_CONSTRUCTION, s.CANCELLED},
        # Аз `completed` ду роҳ: ба истифода додан ё баргаштан ба корҳои ислоҳӣ.
        s.COMPLETED: {s.COMMISSIONED, s.UNDER_CONSTRUCTION},
        s.COMMISSIONED: set(),
        s.CANCELLED: {s.DRAFT},
        s.ARCHIVED: set(),
    }


def _building_reason_required() -> set:
    """Таваққуф, бекоркунӣ ва ҳар баргаштан ба қафо бе сабаб маъно надоранд."""
    from .models import Building

    s = Building.Status
    return {
        (s.DRAFT, s.CANCELLED),
        (s.PLANNED, s.CANCELLED),
        (s.UNDER_CONSTRUCTION, s.CANCELLED),
        (s.PAUSED, s.CANCELLED),
        (s.PLANNED, s.PAUSED),
        (s.UNDER_CONSTRUCTION, s.PAUSED),
        (s.PLANNED, s.DRAFT),
        (s.COMPLETED, s.UNDER_CONSTRUCTION),
        (s.CANCELLED, s.DRAFT),
    }


def building_allowed_status_targets(current: str) -> set[str]:
    """Ҳолатҳое, ки аз ҳолати ҷории бино дастрасанд."""
    return _building_status_transitions().get(current, set())


def building_transition_requires_reason(from_status: str, to_status: str) -> bool:
    """Оё ин гузариши бино сабаби ҳатмӣ мехоҳад?"""
    return (from_status, to_status) in _building_reason_required()


def building_transition_extra_permission(to_status: str):
    """Иҷозати иловагӣ (ё `None`).

    Бекор кардани бино таъсири ҳамон дараҷаи бойгонӣ дорад — коди мавҷудаи
    `high` истифода мешавад, то реестри иҷозатҳо ва seed-и нақшҳо даст нахӯранд.
    """
    from .models import Building

    if to_status == Building.Status.CANCELLED:
        return "building.archive"
    return None


def building_allowed_transitions_detail(current: str) -> list[dict]:
    """Барои API: гузаришҳои дастрас бо талаботи сабаб/иҷозат."""
    return sorted(
        (
            {
                "to_status": target,
                "requires_reason": building_transition_requires_reason(current, target),
                "required_permission": building_transition_extra_permission(target)
                or BUILDING_CHANGE_STATUS_PERMISSION,
            }
            for target in building_allowed_status_targets(current)
        ),
        key=lambda item: item["to_status"],
    )


def change_building_status(
    building,
    *,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    has_permission=None,
):
    """Ҳолати биноро бо санҷиши version ва қулфи сатр тағйир медиҳад.

    Тартиб ҳамон тартиби `change_unit_status` аст: қулф -> version ->
    матритса -> иҷозати иловагӣ -> сабаб -> навишт, ҳамааш дар як transaction.

    Таърих ба `audit` меравад: бино ҷадвали `*StatusHistory` надорад ва
    `archive`/`restore`-и мавҷуда низ маҳз ҳамин роҳро мегиранд.
    """
    from django.db import transaction

    from apps.common.versioning import lock_and_check

    from .models import Building

    with transaction.atomic():
        locked = lock_and_check(
            Building,
            pk=building.pk,
            company=building.company,
            expected_version=expected_version,
            entity_type="building",
        )
        current = locked.status
        if to_status not in building_allowed_status_targets(current):
            raise err.InvalidStatusTransition(
                details={
                    "from": current,
                    "to": to_status,
                    "allowed": sorted(building_allowed_status_targets(current)),
                }
            )

        required_permission = building_transition_extra_permission(to_status)
        if required_permission and not (has_permission and has_permission(required_permission)):
            raise err.PermissionDenied(details={"required_permission": required_permission})

        if building_transition_requires_reason(current, to_status) and not (reason or "").strip():
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details={"field": "reason", "from": current, "to": to_status},
            )

        locked.status = to_status
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    return locked


def assert_status_not_in_payload(initial_data, *, action_url: str) -> None:
    """`status` дар `PATCH`/`POST`-и оддӣ — хатои ОШКОР, на партофтани хомӯш.

    Пеш аз ин чунин дархост 200 бармегашт ва ҳеҷ чиз тағйир намеёфт.
    """
    if not hasattr(initial_data, "__contains__"):
        return
    if "status" not in initial_data:
        return
    raise err.ValidationError(
        "`status` бо навсозии оддӣ тағйир намеёбад.",
        details={"field": "status", "use_action": action_url},
    )
