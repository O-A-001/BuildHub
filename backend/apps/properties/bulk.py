"""Bulk unit create/update with a preview/commit protocol.

Every bulk op is all-or-nothing on commit: if any item fails validation nothing
is written and per-item errors are returned. Preview runs the same validation
without persisting. A configurable cap (INVENTORY_BULK_LIMIT, default 1000)
guards against runaway batches -> 422 bulk_limit_exceeded.

*** ДОИРАИ ЛОИҲА — ЧАРО ПАРАМЕТРИ ОШКОР ***

``UnitViewSet`` ``ProjectScopedViewSetMixin`` дорад, вале он танҳо ба
``get_queryset()`` таъсир мекунад. Амали ``@action(detail=False)`` ба
``get_object()`` намерасад ва то ин ислоҳ ин ҷо ``Unit.objects.for_company()``-и
хom истифода мешуд — яъне муҳандиси ба ЯК лоиҳа таъиншуда воҳиди лоиҳаи
БЕГОНАРО (ки ``GET`` барояш 404 медод) бо ``bulk-update`` тағйир дода
метавонист::

    GET   /units/<воҳиди бегона>/ -> 404
    POST  /units/bulk-update/ {"unit_ids": [<ҳамон>], …} -> {"updated": 1}

Аз ин рӯ ҳар ду сервис ``project_scope``-ро ҲАТМӢ мегиранд: ``None`` = бе
маҳдудият (соҳиб/директор/муҳосиб), ``tuple`` = МАҲЗ ҳамин лоиҳаҳо (метавонад
холӣ бошад — он гоҳ ҳеҷ сатр). Пешфарз ҚАСДАН нест: даъватгари нав маҷбур аст
доираро ошкоро нишон диҳад, вагарна ``TypeError`` мегирад — на дарвозаи
хомӯшона кушода.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.conf import settings
from django.db import transaction

from apps.common import exceptions as err
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.limit_registry import Limit

from . import services

# Fields a bulk update may touch. status/price go through the transition and
# pricing services (and require their own permissions); the rest are scalar.
_STRUCTURAL_FIELDS = {"is_active", "sort_order"}
_PRICE_FIELDS = {"base_price", "price_per_m2", "discount_percent"}
_ALLOWED_CHANGE_KEYS = _STRUCTURAL_FIELDS | _PRICE_FIELDS | {"status", "reason"}

# Whitelisted bulk-update filter keys -> ORM lookups.
_FILTER_MAP = {
    "building": "building_id",
    "block": "block_id",
    "entrance": "entrance_id",
    "floor": "floor_id",
    "floor_number": "floor_number",
    "status": "status",
    "rooms": "rooms",
    "is_active": "is_active",
    "unit_type": "unit_type_id",
}


def _limit() -> int:
    return int(getattr(settings, "INVENTORY_BULK_LIMIT", 1000))


#: Роҳи лоиҳа дар ``Unit``. АЙНАН ҳамон роҳест, ки
#: ``UnitViewSet.project_scope_field`` барои ХОНДАН истифода мебарад — ва маҳз
#: аз ``building`` меравад, на аз сутуни денормализатсияшудаи ``Unit.project``.
UNIT_PROJECT_PATH = "building__project_id"
#: Роҳи лоиҳа дар ``Building`` — ҳамон ``BuildingViewSet.project_scope_field``.
BUILDING_PROJECT_PATH = "project_id"


def scoped_units(company, project_scope):
    """``Unit``-и ҳамин ширкат ВА ҳамин доираи лоиҳа."""
    from apps.permissions.services import authz

    from .models import Unit

    return Unit.objects.for_company(company).filter(
        authz.project_scope_q(project_scope, UNIT_PROJECT_PATH)
    )


def bulk_create_units(
    company, *, building_id, defaults, items, context, actor, commit, project_scope
):
    """Validate (and optionally create) a batch of units under one building."""
    from apps.permissions.services import authz

    from .models import Building
    from .serializers import UnitWriteSerializer

    if len(items) > _limit():
        raise err.BulkLimitExceeded(details={"limit": _limit(), "received": len(items)})

    base_defaults = dict(defaults or {})
    if building_id:
        # Бинои берун аз доира АЗ ҚУЕРYSET меафтад ва ҳамон **404**-ро мегирад,
        # ки ``GET /buildings/<id>/`` медиҳад — мавҷудият фош намешавад.
        building = (
            Building.objects.for_company(company)
            .filter(authz.project_scope_q(project_scope, BUILDING_PROJECT_PATH))
            .filter(pk=building_id)
            .first()
        )
        if building is None:
            raise err.NotFound()
        base_defaults.setdefault("building", str(building.id))
        base_defaults.setdefault("project", str(building.project_id))

    results: list[dict] = []
    valid_serializers: list = []
    seen: dict = {}
    all_valid = True

    for idx, raw in enumerate(items):
        data = {**base_defaults, **(raw or {})}
        number = data.get("number")
        ser = UnitWriteSerializer(data=data, context=context)
        # validate() may raise a domain AppError (DuplicateUnit/HierarchyMismatch)
        # which is_valid() does not trap — collect it as a per-item error instead
        # of letting it abort the whole batch.
        #: Хатоҳои элемент — ё аз serializer, ё аз хатои домении ``AppError``.
        errors: dict[str, Any] | None
        try:
            ok = ser.is_valid()
            errors = None if ok else ser.errors
        except err.AppError as exc:
            ok = False
            errors = {"detail": exc.message, "code": exc.code, "details": exc.details}

        # Duplicate detection *within* the batch (DB duplicates are caught by
        # the serializer against existing rows).
        if ok and number is not None:
            key = (str(data.get("building")), str(number))
            if key in seen:
                ok = False
                errors = {"number": ["Дубликат дар дохили ин даста."]}
            else:
                seen[key] = idx

        if ok:
            valid_serializers.append(ser)
        else:
            all_valid = False
        results.append({"index": idx, "number": number, "valid": ok, "errors": errors})

    created_ids: list[str] = []
    if commit and all_valid:
        with transaction.atomic():
            # Ҳадди ``units`` барои ТАМОМИ даста ЯКБОРА банд мешавад. Даъвати
            # ҷудогона барои ҳар сатр дастаро нимкора мегузошт: 300 сатр аз
            # 500-и иҷозатдодашуда навишта мешуданд ва 200-и боқӣ 409 мегирифт,
            # дар ҳоле ки қарордоди ин сервис «ҳама ё ҳеҷ» аст.
            entitlements.consume_slot(company, Limit.UNITS, amount=len(valid_serializers))
            for ser in valid_serializers:
                instance = ser.save(company=company, created_by=actor, updated_by=actor)
                created_ids.append(str(instance.id))

    return {
        "mode": "commit" if commit else "preview",
        "count": len(items),
        "valid": all_valid,
        "created": created_ids,
        "created_count": len(created_ids),
        "items": results,
    }


def _apply_filters(qs, filters: dict):
    lookups = {}
    for key, value in (filters or {}).items():
        if key in _FILTER_MAP and value not in (None, ""):
            lookups[_FILTER_MAP[key]] = value
    return qs.filter(**lookups) if lookups else qs


def _validate_change_values(changes: dict) -> None:
    """Coerce/validate raw client values BEFORE any DB work.

    Without this, garbage like base_price="abc" reached Decimal() during the
    commit loop and surfaced as a 500 — and preview happily reported it valid.
    """
    from decimal import InvalidOperation

    from .models import Unit

    for field in _PRICE_FIELDS:
        if field not in changes or changes[field] is None:
            continue
        try:
            value = Decimal(str(changes[field]))
        except (InvalidOperation, ArithmeticError, TypeError, ValueError) as exc:
            raise err.ValidationError(
                "Қимати рақамӣ нодуруст аст.",
                details={"field": field, "value": str(changes[field])},
            ) from exc
        if value < 0:
            raise err.InvalidPrice(details={"field": field, "reason": "negative"})
        if field == "discount_percent" and value > 100:
            raise err.DiscountOutOfRange(details={"discount_percent": str(value)})
        changes[field] = value

    if "status" in changes and changes["status"] not in Unit.Status.values:
        raise err.ValidationError(
            "Ҳолати номаълум.", details={"field": "status", "value": str(changes["status"])}
        )
    if "is_active" in changes and not isinstance(changes["is_active"], bool):
        raise err.ValidationError("is_active бояд boolean бошад.", details={"field": "is_active"})
    if "sort_order" in changes:
        try:
            changes["sort_order"] = int(changes["sort_order"])
        except (TypeError, ValueError) as exc:
            raise err.ValidationError(
                "sort_order бояд рақам бошад.", details={"field": "sort_order"}
            ) from exc


def bulk_update_units(
    company,
    *,
    unit_ids,
    filters,
    changes,
    actor,
    commit,
    allow_status,
    allow_price,
    project_scope,
    has_permission=None,
):
    """Apply a uniform change to a scoped set of units (preview or commit)."""
    from .models import Unit

    unknown = set(changes) - _ALLOWED_CHANGE_KEYS
    if unknown:
        raise err.ValidationError(
            "Майдонҳои тағйирнашаванда.", details={"unknown_fields": sorted(unknown)}
        )
    effective = {k: v for k, v in changes.items() if k != "reason"}
    if not effective:
        raise err.ValidationError("Ягон майдони тағйир нест.")

    _validate_change_values(changes)

    status_change = "status" in changes
    price_change = bool(_PRICE_FIELDS & set(changes))
    if status_change and not allow_status:
        raise err.PermissionDenied(details={"required_permission": "unit.change_status"})
    if price_change and not allow_price:
        raise err.PermissionDenied(details={"required_permission": "unit.change_price"})

    # ДОИРА ПЕШ аз ҳама чиз: ҳам ``unit_ids``, ҳам ``filters`` аз ҳамин
    # queryset-и танг мебароянд, бинобар ин ҳеҷ роҳи гардиш нест. ID-и берун аз
    # доира ва ID-и тамоман набуда ЯК натиҷа медиҳанд (``matched: 0``) — ҳамон
    # рафторе, ки ``for_company`` барои ширкати бегона дорад.
    qs = scoped_units(company, project_scope).exclude(status=Unit.Status.ARCHIVED)
    if unit_ids:
        qs = qs.filter(id__in=unit_ids)
    elif filters:
        qs = _apply_filters(qs, filters)
    else:
        raise err.ValidationError("unit_ids ё filters лозим аст.")

    matched = list(qs)
    if len(matched) > _limit():
        raise err.BulkLimitExceeded(details={"limit": _limit(), "matched": len(matched)})

    reason = changes.get("reason", "")
    errors: list[dict] = []
    if status_change:
        target = changes["status"]
        for unit in matched:
            if target not in services.allowed_status_targets(unit.status):
                errors.append(
                    {
                        "id": str(unit.id),
                        "error": "invalid_status_transition",
                        "from": unit.status,
                        "to": target,
                    }
                )

    valid = not errors
    result = {
        "mode": "commit" if commit else "preview",
        "matched": len(matched),
        "valid": valid,
        "errors": errors,
        "changes": changes,
        "updated": 0,
    }
    if not commit or not valid:
        return result

    structural = {k: changes[k] for k in _STRUCTURAL_FIELDS if k in changes}
    with transaction.atomic():
        for unit in matched:
            # Дар амалиёти оммавӣ version-и ҳар объект аз ҳолати ҷории худи
            # он гирифта мешавад: клиент барои ҳар сатр version фиристода
            # наметавонад, вале қулфи сатр ва таърих ҳамоно кор мекунанд.
            if price_change:
                unit, _ = services.change_unit_price(
                    unit,
                    expected_version=unit.row_version,
                    base_price=changes.get("base_price"),
                    price_per_m2=changes.get("price_per_m2"),
                    discount_type=changes.get("discount_type"),
                    discount_value=changes.get("discount_value"),
                    discount_percent=changes.get("discount_percent"),
                    actor=actor,
                    reason=reason,
                    source="bulk_update",
                )
            if status_change:
                unit, _ = services.change_unit_status(
                    unit,
                    to_status=changes["status"],
                    expected_version=unit.row_version,
                    actor=actor,
                    reason=reason,
                    source="bulk_update",
                    has_permission=has_permission,
                )
            if structural:
                for field, value in structural.items():
                    setattr(unit, field, value)
                unit.updated_by = actor
                unit.row_version += 1
                unit.save(
                    update_fields=[*structural.keys(), "updated_by", "row_version", "updated_at"]
                )
    result["updated"] = len(matched)
    return result
