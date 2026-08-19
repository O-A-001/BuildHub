"""Қабати сервиси банди объект: soft hold, тасдиқ, бекоркунӣ ва мӯҳлат.

Тамоми мантиқи ҳолати банд МАҲЗ дар ҳамин модул аст — view танҳо payload-ро
месанҷад ва натиҷаро render мекунад. Сабаб: як инварианти сахт вуҷуд дорад
(«як объект — як банди фаъол») ва он бояд як ҷо, дар дохили ҳамон transaction-е
ки менависад, ҳимоя шавад.

Тартиби ҳатмии ҳар mutation (ҳамон қоидаи ``apps/properties/services.py``):

1. ``expected_version`` аз payload (view бо ``parse_expected_version`` мегирад);
2. ``transaction.atomic()``;
3. ``lock_and_check(...)`` — қулфи сатр ВА санҷиши version дар дохили қулф;
4. санҷиши матритсаи гузариш;
5. тағйир + ``row_version += 1``;
6. сатри таърихи append-only (``ReservationStatusHistory``);
7. ``audit.record(...)``;
8. огоҳинома + рӯйдоди WebSocket.

**Тартиби қулфҳо.** Дар ҳама ҷо аввал ``Reservation``, баъд ``Unit`` қулф
мешавад. Ин тартиби ягона deadlock-ро истисно мекунад: ду transaction ҳеҷ гоҳ
қулфҳоро дар тартиби муқобил намегиранд. Ягона истисно ``create_hold`` аст — он
ҷо ҳанӯз ҳеҷ сатри ``Reservation`` вуҷуд надорад, бинобар ин аввал ``Unit`` қулф
мешавад ва баъд сатри нав ``INSERT`` мешавад (INSERT қулфи мавҷударо интизор
намешавад, пас ҳалқаи интизорӣ пайдо намешавад).
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.crm.models import CRMHistorySource
from apps.notifications import services as notifications
from apps.properties import services as property_services
from apps.properties.models import Unit

from . import events
from .models import (
    ACTIVE_RESERVATION_STATUSES,
    Reservation,
    ReservationNumberSequence,
    ReservationStatusHistory,
)

log = logging.getLogger("buildhub.reservations")

#: Slug-и entity барои audit ва ``StaleVersion``.
AUDIT_ENTITY = "reservation"

#: Ҳолатҳои ``Unit``, ки гузоштани банди навро иҷозат медиҳанд.
#:
#: Рӯйхати САФЕД аст, на сиёҳ. Сабаб: рӯйхати сиёҳ («ба ғайр аз sold/cancelled/
#: archived/blocked») ҳангоми илова шудани ҳолати нав хомӯшона иҷозат медиҳад,
#: ва хатои чунин навъ фақат вақте маълум мешавад, ки объекти нофурӯшӣ ба
#: муштарӣ ваъда дода шудааст. Рӯйхати сафед баръакс — ҳолати нав то он даме
#: манъ аст, ки касе онро бошуурона илова кунад.
HOLDABLE_UNIT_STATUSES: tuple[str, ...] = (Unit.Status.AVAILABLE,)

#: Аз кадом ҳолатҳо тасдиқ кардан мумкин аст.
CONFIRMABLE_STATUSES: tuple[str, ...] = (Reservation.Status.PENDING, Reservation.Status.ACTIVE)
#: Аз кадом ҳолатҳо бекор кардан мумкин аст.
#:
#: ``expired`` бо қасд дар рӯйхат аст: банди мӯҳлаташ гузашта метавонад расман
#: баста шавад («муштарӣ даст кашид»). Маҳз барои ҳамин санҷиши соҳибии банд
#: (ниг. ``_holds_unit``) ҳатмист — сатри кӯҳна набояд банди НАВРО озод кунад.
CANCELLABLE_STATUSES: tuple[str, ...] = (
    Reservation.Status.DRAFT,
    Reservation.Status.PENDING,
    Reservation.Status.ACTIVE,
    Reservation.Status.CONFIRMED,
    Reservation.Status.EXPIRED,
)
#: Аз кадом ҳолатҳо озод кардан мумкин аст (озодкунӣ — даст кашидани ихтиёрӣ).
RELEASABLE_STATUSES: tuple[str, ...] = (
    Reservation.Status.PENDING,
    Reservation.Status.ACTIVE,
    Reservation.Status.CONFIRMED,
)
#: Мӯҳлатро танҳо барои банди фаъол дароз кардан мумкин аст.
EXTENDABLE_STATUSES: tuple[str, ...] = (Reservation.Status.ACTIVE,)

#: Аз кадом ҳолат банд ба ШАРТНОМА мегузарад.
#:
#: 【ЧАРО ТАНҲО ``confirmed``】Маҳз ``confirm_reservation`` нархи ниҳоиро
#: (``final_price_snapshot`` + ``price_snapshot``) қайд мекунад ва объектро ба
#: ``booked`` мебарад. Шартнома аз ҳамон рақамҳо сохта мешавад, бинобар ин
#: гузариш аз ``active``/``pending`` маънои шартномаи бе нархи тасдиқшударо
#: дошт — яъне ҳамон коре, ки корманд ҳозир ДАСТӢ мекунад ва ки ин P0 маҳз онро
#: мебандад.
CONVERTIBLE_STATUSES: tuple[str, ...] = (Reservation.Status.CONFIRMED,)


# --- ёрирасонҳои дохилӣ -------------------------------------------------------
def _money(value: Any) -> str | None:
    """Пулро ба сатр табдил медиҳад — ҳеҷ гоҳ float.

    ``JSONField`` ``Decimal``-ро сериализатсия карда наметавонад, ва табдил ба
    ``float`` дақиқии тангаҳоро вайрон мекунад (0.1 + 0.2). Бинобар ин snapshot
    сатр нигоҳ медорад ва ҳангоми хондан бе талафот ба ``Decimal`` бармегардад.
    """
    if value is None:
        return None
    return str(Decimal(value))


def price_snapshot(unit: Unit) -> dict[str, Any]:
    """Нусхаи пурраи нархи объект дар лаҳзаи банд.

    Баъди банд нархи объект метавонад тағйир ёбад (аксия, азнавбаҳодиҳӣ), вале
    ба муштарӣ маҳз ҳамин рақамҳо гуфта шуда буданд. Бе snapshot ҳангоми
    ихтилоф исбот кардани шарти ваъдашуда ғайриимкон мешуд.
    """
    final = unit.final_price if unit.final_price is not None else unit.current_price
    return {
        "currency": unit.currency,
        "base_price": _money(unit.base_price),
        "price_per_m2": _money(unit.price_per_m2),
        "discount_type": unit.discount_type or "",
        "discount_value": _money(unit.discount_value),
        "discount_amount": _money(unit.discount_amount),
        "final_price": _money(final),
        "pricing_area_type": unit.pricing_area_type or "",
        "unit_row_version": unit.row_version,
        "captured_at": timezone.now().isoformat(),
    }


def _snapshot_fields(unit: Unit) -> dict[str, Any]:
    """Майдонҳои нархи ``Reservation``, ки аз объект гирифта мешаванд."""
    final = unit.final_price if unit.final_price is not None else unit.current_price
    return {
        "currency": unit.currency,
        "base_price_snapshot": unit.base_price,
        "discount_snapshot": unit.discount_amount,
        "final_price_snapshot": final,
        "price_snapshot": price_snapshot(unit),
    }


def _same_company(company, *objects: Any) -> None:
    """Ҳамаи истинодҳо бояд ба ҳамон tenant тааллуқ дошта бошанд."""
    for obj in objects:
        if obj is not None and getattr(obj, "company_id", None) != company.id:
            raise err.CrossTenantReference(details={"entity": obj.__class__.__name__.lower()})


def active_hold_for_unit(unit, *, exclude_pk=None) -> Reservation | None:
    """Банди фаъоли ҷории ин объектро бармегардонад (ё ``None``).

    Ҳамеша дар дохили transaction ва баъди қулфи ``Unit`` даъват шавад: берун
    аз қулф натиҷа фавран кӯҳна мешавад.
    """
    queryset = Reservation.objects.filter(
        unit_id=unit.pk, status__in=ACTIVE_RESERVATION_STATUSES
    ).order_by("-created_at")
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return queryset.first()


def _holds_unit(reservation: Reservation, unit) -> bool:
    """*** Оё МАҲЗ ҳамин reservation ҳоло соҳиби банди ин объект аст? ***

    Ин муҳимтарин санҷиши тамоми модул аст. Бе он чунин ҳолат имконпазир
    мешавад:

    1. R1 объекти U-ро банд мекунад -> U «reserved»;
    2. мӯҳлати R1 мегузарад, task онро «expired» мекунад -> U «available»;
    3. агенти дигар R2-ро месозад -> U боз «reserved» (ин дафъа аз они R2);
    4. интерфейси кӯҳнаи агенти аввал «бекор кардан»-и R1-ро мефиристад.

    Агар мо дар қадами 4 кӯр-кӯрона U-ро «available» кунем, банди R2 — банди
    ЗИНДА ва пардохтшаванда — нобуд мешавад ва объект ба муштарии сеюм фурӯхта
    мешавад. Бинобар ин ҳолати объектро танҳо он reservation тағйир дода
    метавонад, ки ҳоло дар ҳақиқат соҳиби банд аст.

    Санҷиш ҲАТМАН пеш аз иваз кардани ҳолати худи reservation иҷро мешавад —
    баъди иваз кардан ҷавоб ҳамеша «не» мешуд.
    """
    if reservation.status not in ACTIVE_RESERVATION_STATUSES:
        return False
    holder = active_hold_for_unit(unit)
    return holder is not None and holder.pk == reservation.pk


def _lock_unit(*, unit_id, company) -> Unit:
    """Сатри объектро қулф мекунад (бе санҷиши version)."""
    unit = Unit.objects.for_company(company).select_for_update().filter(pk=unit_id).first()
    if unit is None:
        raise err.NotFound()
    return unit


def _lock_reservation(reservation: Reservation, *, expected_version: int) -> Reservation:
    """Сатри бандро қулф мекунад ва version-ро дар дохили қулф месанҷад."""
    return lock_and_check(
        Reservation,
        pk=reservation.pk,
        company=reservation.company,
        expected_version=expected_version,
        entity_type=AUDIT_ENTITY,
    )


def _require_reason(reason: str, *, action: str) -> str:
    """Сабабро ҳатмӣ мекунад — барои амалҳои баргардонашаванда."""
    cleaned = (reason or "").strip()
    if not cleaned:
        raise err.ValidationError(
            "Барои ин амал сабаб ҳатмист.",
            details=[
                {"field": "reason", "code": "required", "message": f"{action}: сабаб ҳатмист."}
            ],
        )
    return cleaned[:255]


def _map_integrity_error(exc: IntegrityError) -> err.AppError:
    """``IntegrityError``-и база ба хатои домении фаҳмо табдил меёбад.

    Constraint-и ``uq_reservation_active_unit`` ҳимояи ОХИРИН аст: вақте ду
    transaction-и ҳамзамон ҳарду «объект озод аст»-ро мебинанд, маҳз ин index
    сатри дуюмро рад мекунад. Корбар бояд 409-и тозаро бинад, на 500.
    """
    text = str(exc)
    if "uq_reservation_active_unit" in text:
        return err.UnitAlreadyReserved(
            details={"reason": "concurrent_hold", "constraint": "uq_reservation_active_unit"}
        )
    if "uq_reservation_company_number" in text:
        return err.ReservationConflict(
            "Рақами банд такрор шуд.",
            details={"reason": "duplicate_number", "constraint": "uq_reservation_company_number"},
        )
    return err.Conflict(details={"reason": "integrity_error"})


def _record_history(
    reservation: Reservation,
    *,
    from_status: str,
    to_status: str,
    version_before: int,
    reason: str = "",
    actor=None,
    actor_role: str = "",
    source: str = CRMHistorySource.MANUAL,
    metadata: dict[str, Any] | None = None,
) -> ReservationStatusHistory:
    """Сатри append-only-и таърих — ҳар гузариш ҳатман сабт мешавад."""
    return ReservationStatusHistory.objects.create(
        company=reservation.company,
        reservation=reservation,
        from_status=from_status,
        to_status=to_status,
        reason=reason or "",
        source=source,
        metadata=metadata or {},
        actor_role=actor_role or "",
        version_before=version_before,
        version_after=reservation.row_version,
        changed_by=actor,
    )


def _audit(
    action: str,
    reservation: Reservation,
    *,
    actor=None,
    membership=None,
    old: Any = None,
    new: Any = None,
    reason: str = "",
    severity: str = "info",
    source: str = "api",
    request=None,
) -> None:
    audit.record(
        f"reservation.{action}",
        company=reservation.company,
        actor=actor,
        membership=membership,
        entity_type=AUDIT_ENTITY,
        entity_id=reservation.pk,
        entity_label=str(reservation)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        source=source,
        request=request,
    )


def _notify(
    reservation: Reservation,
    *,
    event: str,
    title: str,
    body: str = "",
    actor=None,
) -> None:
    """Ба масъул ва созанда огоҳинома мефиристад (best-effort).

    Худи иҷрокунанда огоҳинома намегирад — ӯ натиҷаро дар ҷавоби HTTP мебинад.
    Нокомии огоҳинома ҳеҷ гоҳ амали асосиро вайрон намекунад.
    """
    recipients: dict[Any, Any] = {}
    for user in (reservation.assigned_to, reservation.created_by):
        if user is None:
            continue
        if actor is not None and user.pk == actor.pk:
            continue
        recipients[user.pk] = user
    for user in recipients.values():
        try:
            notifications.notify(
                company=reservation.company,
                recipient=user,
                type=event,
                title=title,
                body=body,
                data={
                    "reservation_id": str(reservation.pk),
                    "reservation_number": reservation.reservation_number,
                    "unit_id": str(reservation.unit_id),
                    "status": reservation.status,
                },
            )
        except Exception:  # pragma: no cover - огоҳинома best-effort аст
            log.debug("reservation_notify_failed", extra={"reservation_id": str(reservation.pk)})


def _broadcast(reservation: Reservation, event: str, **extra: Any) -> None:
    """Рӯйдоди realtime барои шоҳмоти инвентар (best-effort).

    Webhook-и берунӣ ҳамон payload-ро мегирад, вале ҲАТМАН пас аз commit:
    ин ҷо ҳанӯз дохили транзаксияи банд ҳастем ва мизоҷи берунӣ набояд банди
    rollback-шударо бигирад (ниг. ``publish_inventory_event``).
    """
    from apps.integrations.hooks import publish_inventory_event

    payload = {
        "reservation_id": str(reservation.pk),
        "reservation_number": reservation.reservation_number,
        "unit_id": str(reservation.unit_id),
        "status": reservation.status,
        **extra,
    }
    events.broadcast_reservation(reservation.company_id, event, payload)
    publish_inventory_event(reservation.company_id, event, payload)


def _sync_unit_expiry(unit_id, expires_at: datetime | None) -> None:
    """Майдони кэши ``Unit.reservation_expires_at``-ро ҳамоҳанг мекунад.

    Ин майдон манбаи ҳақиқат НЕСТ (манбаъ — худи ``Reservation``), танҳо барои
    филтр ва рӯйхати зуд аст. Бинобар ин бо ``queryset.update()`` навишта
    мешавад: ``row_version`` бесабаб зиёд намешавад ва optimistic locking-и
    объектро вайрон намекунад.
    """
    Unit.objects.filter(pk=unit_id).update(reservation_expires_at=expires_at)


# --- A) рақами банд -----------------------------------------------------------
def next_reservation_number(company, *, now: datetime | None = None) -> str:
    """Рақами навбатии инсонхонро месозад: ``RES-{сол}-{рақам:06d}``.

    Ҳисобкунак бо ``SELECT ... FOR UPDATE`` қулф мешавад, бинобар ин ду
    дархости ҳамзамон ҳеҷ гоҳ ҳамон рақамро намегиранд: дуюмаш дар навбат
    меистад ва ``last_number``-и аллакай зиёдшударо мебинад.
    """
    moment = now or timezone.now()
    year = moment.year
    with transaction.atomic():
        # ``get_or_create`` худаш ``IntegrityError``-и рақобатро коркард мекунад
        # ва баъд сатрро аз нав мехонад.
        ReservationNumberSequence.objects.get_or_create(company=company, year=year)
        sequence = ReservationNumberSequence.objects.select_for_update().get(
            company=company, year=year
        )
        sequence.last_number += 1
        sequence.save(update_fields=["last_number", "updated_at"])
        return f"RES-{year}-{sequence.last_number:06d}"


def resolve_hold_hours(duration_hours: Any = None) -> int:
    """Мӯҳлати дархостшударо тафтиш мекунад ва ба соат бармегардонад."""
    max_hours = int(settings.RESERVATION_MAX_HOLD_HOURS)
    if duration_hours is None:
        return min(int(settings.RESERVATION_DEFAULT_HOLD_HOURS), max_hours)
    if isinstance(duration_hours, bool):
        raise err.InvalidHoldDuration(details={"received": str(duration_hours)})
    try:
        hours = int(duration_hours)
    except (TypeError, ValueError) as exc:
        raise err.InvalidHoldDuration(details={"received": str(duration_hours)}) from exc
    if hours < 1 or hours > max_hours:
        raise err.InvalidHoldDuration(
            details={"requested_hours": hours, "min_hours": 1, "max_hours": max_hours}
        )
    return hours


# --- B) сохтани банди муваққатӣ -----------------------------------------------
def create_hold(
    *,
    company,
    unit,
    contact,
    actor,
    expected_unit_version: int,
    lead=None,
    opportunity=None,
    duration_hours: Any = None,
    comment: str = "",
    internal_note: str = "",
    assigned_to=None,
    deposit_required: bool = False,
    deposit_amount: Decimal | None = None,
    membership=None,
    actor_role: str = "",
    request=None,
) -> Reservation:
    """Банди муваққатӣ (soft hold) мегузорад ва объектро ба ``reserved`` мебарад.

    Тартиб: қулфи ``Unit`` -> санҷиши ``expected_unit_version`` -> санҷиши
    ҳолати объект -> санҷиши банди фаъоли мавҷуда -> snapshot-и нарх -> INSERT
    (бо ҳимояи constraint) -> тағйири ҳолати объект тавассути
    ``properties.services.change_unit_status`` -> таърих/audit/огоҳинома.

    Ҳолати объект ҲЕҶ ГОҲ мустақим (``unit.status = ...``) навишта намешавад:
    ҳамон як хидмати марказӣ матритсаи гузариш, таърихи объект ва
    ``row_version``-ро идора мекунад.
    """
    hours = resolve_hold_hours(duration_hours)
    _same_company(company, unit, contact, lead, opportunity)

    with transaction.atomic():
        locked_unit = lock_and_check(
            Unit,
            pk=unit.pk,
            company=company,
            expected_version=expected_unit_version,
            entity_type="unit",
        )

        # Тартиб муҳим аст: аввал банди мавҷуда, баъд ҳолати объект. Объекти
        # банкардашуда ҳолати `reserved` дорад, ва агар аввал ҳолатро санҷем,
        # корбар «объект дастрас нест»-и норавшанро мегирифт ба ҷои «объект
        # банд аст» бо рақами банди рақиб.
        existing = active_hold_for_unit(locked_unit)
        if existing is not None:
            raise err.UnitAlreadyReserved(
                details={
                    "unit_id": str(locked_unit.pk),
                    "reservation_id": str(existing.pk),
                    "reservation_number": existing.reservation_number,
                    "reservation_status": existing.status,
                }
            )

        if locked_unit.status not in HOLDABLE_UNIT_STATUSES:
            raise err.UnitNotAvailable(
                details={
                    "unit_id": str(locked_unit.pk),
                    "status": locked_unit.status,
                    "allowed_statuses": list(HOLDABLE_UNIT_STATUSES),
                }
            )

        started_at = timezone.now()
        expires_at = started_at + timedelta(hours=hours)
        number = next_reservation_number(company, now=started_at)

        try:
            # Savepoint-и алоҳида: агар constraint сатрро рад кунад, transaction-и
            # берунӣ дар ҳолати «шикаста» намемонад ва мо хатои тозаро мепартоем.
            with transaction.atomic():
                reservation = Reservation.objects.create(
                    company=company,
                    reservation_number=number,
                    contact=contact,
                    lead=lead,
                    opportunity=opportunity,
                    unit=locked_unit,
                    status=Reservation.Status.ACTIVE,
                    reservation_type=Reservation.ReservationType.SOFT_HOLD,
                    hold_started_at=started_at,
                    hold_expires_at=expires_at,
                    deposit_required=deposit_required,
                    deposit_amount=deposit_amount,
                    deposit_status=(
                        Reservation.DepositStatus.PENDING
                        if deposit_required
                        else Reservation.DepositStatus.NOT_REQUIRED
                    ),
                    customer_comment=(comment or "")[:512],
                    internal_note=(internal_note or "")[:512],
                    assigned_to=assigned_to or actor,
                    expected_unit_version=expected_unit_version,
                    created_by=actor,
                    updated_by=actor,
                    **_snapshot_fields(locked_unit),
                )
        except IntegrityError as exc:
            raise _map_integrity_error(exc) from exc

        property_services.change_unit_status(
            locked_unit,
            to_status=Unit.Status.RESERVED,
            expected_version=locked_unit.row_version,
            actor=actor,
            reason=f"Банди {number}",
            source="manual",
            metadata={"reservation_id": str(reservation.pk), "reservation_number": number},
            actor_role=actor_role,
        )
        _sync_unit_expiry(locked_unit.pk, expires_at)

        _record_history(
            reservation,
            from_status="",
            to_status=Reservation.Status.ACTIVE,
            version_before=reservation.row_version,
            reason=comment or "",
            actor=actor,
            actor_role=actor_role,
            source=CRMHistorySource.MANUAL,
            metadata={"hold_hours": hours, "expires_at": expires_at.isoformat()},
        )

    _audit(
        "hold_created",
        reservation,
        actor=actor,
        membership=membership,
        new={
            "status": reservation.status,
            "unit_id": str(reservation.unit_id),
            "hold_expires_at": expires_at.isoformat(),
            "final_price": _money(reservation.final_price_snapshot),
        },
        severity="notice",
        request=request,
    )
    _notify(
        reservation,
        event="reservation.hold_created",
        title="Объект банд карда шуд",
        body=f"{number}: объект то {expires_at:%Y-%m-%d %H:%M} банд аст.",
        actor=actor,
    )
    _broadcast(reservation, events.RESERVATION_CREATED, unit_status=Unit.Status.RESERVED)
    return reservation


# --- C) тасдиқи банд ----------------------------------------------------------
def confirm_reservation(
    *,
    reservation: Reservation,
    actor,
    expected_version: int,
    expected_unit_version: int | None = None,
    reason: str = "",
    membership=None,
    actor_role: str = "",
    has_permission: Callable[[str], bool] | None = None,
    request=None,
) -> Reservation:
    """Бандро тасдиқ мекунад: объект аз ``reserved`` ба ``booked`` мегузарад.

    **Идемпотентӣ.** Агар банд аллакай ``confirmed`` бошад, ҳамон сатр бе хато
    бармегардонида мешавад — ва маҳз барои ҳамин санҷиши ҳолат ПЕШ аз санҷиши
    ``expected_version`` меояд. Дар акси ҳол дархости такрорӣ (retry-и шабака,
    ду пахши тугма) ҳатман ``stale_version`` мегирифт, зеро тасдиқи аввал
    version-ро зиёд кардааст — яъне амали аслан идемпотент ба корбар ҳамчун
    хато нишон дода мешуд.
    """
    company = reservation.company
    with transaction.atomic():
        locked = (
            Reservation.objects.for_company(company)
            .select_for_update()
            .filter(pk=reservation.pk)
            .first()
        )
        if locked is None:
            raise err.NotFound()

        if locked.status == Reservation.Status.CONFIRMED:
            return locked

        if locked.status not in CONFIRMABLE_STATUSES:
            raise err.ReservationNotActive(
                details={"status": locked.status, "allowed": list(CONFIRMABLE_STATUSES)}
            )

        if locked.row_version != expected_version:
            raise err.StaleVersion(
                entity_type=AUDIT_ENTITY,
                entity_id=locked.pk,
                expected=expected_version,
                current=locked.row_version,
            )

        now = timezone.now()
        if locked.hold_expires_at is not None and locked.hold_expires_at <= now:
            # Мӯҳлат гузаштааст: объект аз нигоҳи бизнес аллакай озод аст.
            # Роҳи дуруст — аввал `extend`, баъд `confirm`.
            raise err.ReservationExpired(
                details={
                    "hold_expires_at": locked.hold_expires_at.isoformat(),
                    "now": now.isoformat(),
                    "remedy": "extend",
                }
            )

        locked_unit = _lock_unit(unit_id=locked.unit_id, company=company)
        if expected_unit_version is not None and locked_unit.row_version != expected_unit_version:
            raise err.StaleVersion(
                entity_type="unit",
                entity_id=locked_unit.pk,
                expected=expected_unit_version,
                current=locked_unit.row_version,
            )
        if not _holds_unit(locked, locked_unit):
            raise err.ReservationConflict(
                "Ин банд дигар соҳиби объект нест.",
                details={"reason": "not_hold_owner", "unit_id": str(locked_unit.pk)},
            )

        previous_status = locked.status
        version_before = locked.row_version
        locked.status = Reservation.Status.CONFIRMED
        locked.reservation_type = Reservation.ReservationType.CONFIRMED_RESERVATION
        locked.confirmed_at = now
        locked.approved_by = actor
        locked.updated_by = actor
        locked.reason = (reason or "")[:255]
        # Нархи ниҳоӣ маҳз дар лаҳзаи тасдиқ қайд мешавад — шартнома аз ҳамин
        # рақамҳо сохта мешавад.
        for field, value in _snapshot_fields(locked_unit).items():
            setattr(locked, field, value)
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "reservation_type",
                "confirmed_at",
                "approved_by",
                "updated_by",
                "reason",
                "currency",
                "base_price_snapshot",
                "discount_snapshot",
                "final_price_snapshot",
                "price_snapshot",
                "row_version",
                "updated_at",
            ]
        )

        property_services.change_unit_status(
            locked_unit,
            to_status=Unit.Status.BOOKED,
            expected_version=locked_unit.row_version,
            actor=actor,
            reason=f"Тасдиқи банди {locked.reservation_number}",
            source="manual",
            metadata={"reservation_id": str(locked.pk)},
            actor_role=actor_role,
            has_permission=has_permission,
        )

        _record_history(
            locked,
            from_status=previous_status,
            to_status=Reservation.Status.CONFIRMED,
            version_before=version_before,
            reason=reason or "",
            actor=actor,
            actor_role=actor_role,
            source=CRMHistorySource.MANUAL,
            metadata={"final_price": _money(locked.final_price_snapshot)},
        )

    _audit(
        "confirmed",
        locked,
        actor=actor,
        membership=membership,
        old={"status": previous_status},
        new={"status": locked.status, "final_price": _money(locked.final_price_snapshot)},
        reason=reason or "",
        severity="notice",
        request=request,
    )
    _notify(
        locked,
        event="reservation.confirmed",
        title="Банд тасдиқ шуд",
        body=f"{locked.reservation_number}: банд тасдиқ карда шуд.",
        actor=actor,
    )
    _broadcast(locked, events.RESERVATION_CONFIRMED, unit_status=Unit.Status.BOOKED)
    return locked


# --- C2) гузариш ба шартнома --------------------------------------------------
def mark_converted_to_contract(
    *,
    reservation: Reservation,
    actor,
    expected_version: int,
    contract_id: Any,
    contract_number: str = "",
    membership=None,
    actor_role: str = "",
    request=None,
) -> Reservation:
    """Бандро ба ҳолати ``converted_to_contract`` мебарорад.

    *** ЧАРО ИН ФУНКСИЯ ФАҚАТ ГУЗАРИШИ ҲОЛАТ АСТ ***

    Шартномаро ``apps.portal.services_contract`` месозад — вобастагӣ дар ин
    лоиҳа ЯКТАРАФА аст (``portal`` → ``reservations``), ва даъвати муқобил аз
    ``reservations`` ба ``portal`` ҳалқаи import месохт. Аз ин рӯ тартиб чунин
    аст: ``portal`` шартномаро месозад ва баъд ҲАМИН функсияро даъват мекунад,
    ҳама дар як транзаксия. Ҳамон намунаи ``public_site.services_inquiry`` —
    он низ ``reservations.services.create_hold``-ро даъват мекунад, на баръакс.

    *** ЧАРО ОБЪЕКТ ``booked`` МЕМОНАД ***

    ``converted_to_contract`` дар ``ACTIVE_RESERVATION_STATUSES`` НЕСТ, яъне
    партиал unique дигар ин объектро намебандад. Вале ин маънои «объект озод
    аст»-ро НАДОРАД: банди объект акнун дар сатҳи ``Unit.status = booked``
    нигоҳ дошта мешавад (маҳз ҳамин дар docstring-и ``models.py`` навишта
    шудааст). Гузариш ба ``sold`` ба ин ҷо тааллуқ надорад — он қарори
    ИМЗОи шартнома аст, на қарори сохтани лоиҳаи он.
    """
    company = reservation.company
    with transaction.atomic():
        locked = _lock_reservation(reservation, expected_version=expected_version)
        if locked.status not in CONVERTIBLE_STATUSES:
            raise err.ReservationNotActive(
                details={"status": locked.status, "allowed": list(CONVERTIBLE_STATUSES)}
            )

        locked_unit = _lock_unit(unit_id=locked.unit_id, company=company)
        if not _holds_unit(locked, locked_unit):
            # Ҳамон санҷиши ``_terminate``: сатри кӯҳна набояд ҷараёни объекти
            # аллакай ба каси дигар додашударо идома диҳад.
            raise err.ReservationConflict(
                "Ин банд дигар соҳиби объект нест.",
                details={"reason": "not_hold_owner", "unit_id": str(locked_unit.pk)},
            )

        previous_status = locked.status
        version_before = locked.row_version
        locked.status = Reservation.Status.CONVERTED_TO_CONTRACT
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

        # Мӯҳлати банд дигар маъно надорад: шартнома ӯҳдадории нав аст ва
        # ``expire_reservations`` набояд ин сатрро дигар ламс кунад.
        _sync_unit_expiry(locked.unit_id, None)

        _record_history(
            locked,
            from_status=previous_status,
            to_status=Reservation.Status.CONVERTED_TO_CONTRACT,
            version_before=version_before,
            reason="",
            actor=actor,
            actor_role=actor_role,
            source=CRMHistorySource.MANUAL,
            metadata={
                "contract_id": str(contract_id),
                "contract_number": contract_number,
                "final_price": _money(locked.final_price_snapshot),
            },
        )

    _audit(
        "converted_to_contract",
        locked,
        actor=actor,
        membership=membership,
        old={"status": previous_status},
        new={
            "status": locked.status,
            "contract_id": str(contract_id),
            "contract_number": contract_number,
        },
        severity="notice",
        request=request,
    )
    _notify(
        locked,
        event=events.RESERVATION_CONVERTED,
        title="Банд ба шартнома гузашт",
        body=f"{locked.reservation_number}: шартномаи {contract_number} сохта шуд.",
        actor=actor,
    )
    _broadcast(
        locked,
        events.RESERVATION_CONVERTED,
        unit_status=locked_unit.status,
        contract_id=str(contract_id),
    )
    return locked


# --- D) бекоркунӣ / озодкунӣ --------------------------------------------------
def _terminate(
    *,
    reservation: Reservation,
    actor,
    expected_version: int,
    reason: str,
    to_status: str,
    allowed_from: tuple[str, ...],
    timestamp_field: str,
    action: str,
    event: str,
    title: str,
    membership=None,
    actor_role: str = "",
    has_permission: Callable[[str], bool] | None = None,
    source: str = CRMHistorySource.MANUAL,
    audit_source: str = "api",
    request=None,
) -> Reservation:
    """Мантиқи муштараки бекоркунӣ ва озодкунӣ (сабаб ҲАТМӢ).

    Фарқи ягона номи ҳолати ниҳоӣ ва сабти таърих аст, бинобар ин ду нусхаи
    ҷудогонаи ҳамон код нигоҳ дошта намешавад — вагарна санҷиши соҳибии банд
    дар яке аз онҳо фаромӯш мешуд.
    """
    cleaned_reason = _require_reason(reason, action=action)
    company = reservation.company

    with transaction.atomic():
        locked = _lock_reservation(reservation, expected_version=expected_version)
        if locked.status not in allowed_from:
            raise err.ReservationNotActive(
                details={"status": locked.status, "allowed": list(allowed_from)}
            )

        locked_unit = _lock_unit(unit_id=locked.unit_id, company=company)
        # *** САНҶИШИ КАЛИДӢ: оё ҳамин банд ҳоло соҳиби объект аст? ***
        # Ҷавоб ПЕШ аз иваз кардани ҳолати банд гирифта мешавад.
        owns_unit = _holds_unit(locked, locked_unit)

        previous_status = locked.status
        version_before = locked.row_version
        locked.status = to_status
        setattr(locked, timestamp_field, timezone.now())
        locked.reason = cleaned_reason
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                timestamp_field,
                "reason",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )

        released = _release_unit_if_owner(
            locked_unit,
            owns_unit=owns_unit,
            actor=actor,
            reason=cleaned_reason,
            reservation=locked,
            actor_role=actor_role,
            has_permission=has_permission,
            history_source="manual",
        )

        _record_history(
            locked,
            from_status=previous_status,
            to_status=to_status,
            version_before=version_before,
            reason=cleaned_reason,
            actor=actor,
            actor_role=actor_role,
            source=source,
            metadata={"unit_released": released, "was_hold_owner": owns_unit},
        )

    _audit(
        action,
        locked,
        actor=actor,
        membership=membership,
        old={"status": previous_status},
        new={"status": locked.status, "unit_released": released},
        reason=cleaned_reason,
        severity="warning",
        source=audit_source,
        request=request,
    )
    _notify(
        locked,
        event=event,
        title=title,
        body=f"{locked.reservation_number}: {cleaned_reason}",
        actor=actor,
    )
    _broadcast(locked, event, unit_released=released)
    return locked


def _release_unit_if_owner(
    unit,
    *,
    owns_unit: bool,
    actor,
    reason: str,
    reservation: Reservation,
    actor_role: str = "",
    has_permission: Callable[[str], bool] | None = None,
    history_source: str = "manual",
) -> bool:
    """Объектро танҳо он гоҳ ба ``available`` бармегардонад, ки банд аз они ӯ буд.

    Ду шарт ҳатманд:

    * ``owns_unit`` — маҳз ҳамин банд соҳиби банди фаъол буд (ниг.
      ``_holds_unit``); банди кӯҳна ҳеҷ гоҳ банди навро озод намекунад;
    * дар объект банди фаъоли ДИГАР намонда бошад — ҳимояи дуюм барои ҳолати
      нодиру дурушти маълумот.
    """
    if not owns_unit:
        return False
    other = active_hold_for_unit(unit, exclude_pk=reservation.pk)
    if other is not None:
        return False
    if Unit.Status.AVAILABLE not in property_services.allowed_status_targets(unit.status):
        # Масалан объект аллакай `sold` аст — банд ҳолати онро тағйир намедиҳад.
        return False

    property_services.change_unit_status(
        unit,
        to_status=Unit.Status.AVAILABLE,
        expected_version=unit.row_version,
        actor=actor,
        reason=reason or f"Банди {reservation.reservation_number} хотима ёфт",
        source=history_source,
        metadata={
            "reservation_id": str(reservation.pk),
            "reservation_number": reservation.reservation_number,
        },
        actor_role=actor_role,
        has_permission=has_permission,
    )
    _sync_unit_expiry(unit.pk, None)
    return True


def cancel_reservation(
    *,
    reservation: Reservation,
    actor,
    expected_version: int,
    reason: str,
    membership=None,
    actor_role: str = "",
    has_permission: Callable[[str], bool] | None = None,
    request=None,
) -> Reservation:
    """Бандро бекор мекунад (қарори идора/муштарӣ). Сабаб ҲАТМист."""
    return _terminate(
        reservation=reservation,
        actor=actor,
        expected_version=expected_version,
        reason=reason,
        to_status=Reservation.Status.CANCELLED,
        allowed_from=CANCELLABLE_STATUSES,
        timestamp_field="cancelled_at",
        action="cancelled",
        event=events.RESERVATION_CANCELLED,
        title="Банд бекор карда шуд",
        membership=membership,
        actor_role=actor_role,
        has_permission=has_permission,
        request=request,
    )


def release_reservation(
    *,
    reservation: Reservation,
    actor,
    expected_version: int,
    reason: str,
    membership=None,
    actor_role: str = "",
    has_permission: Callable[[str], bool] | None = None,
    request=None,
) -> Reservation:
    """Бандро озод мекунад (даст кашидани ихтиёрӣ). Сабаб ҲАТМист."""
    return _terminate(
        reservation=reservation,
        actor=actor,
        expected_version=expected_version,
        reason=reason,
        to_status=Reservation.Status.RELEASED,
        allowed_from=RELEASABLE_STATUSES,
        timestamp_field="released_at",
        action="released",
        event=events.RESERVATION_RELEASED,
        title="Банд озод карда шуд",
        membership=membership,
        actor_role=actor_role,
        has_permission=has_permission,
        request=request,
    )


# --- E) дарозкунии мӯҳлат -----------------------------------------------------
def extend_hold(
    *,
    reservation: Reservation,
    actor,
    expected_version: int,
    hours: Any,
    reason: str = "",
    membership=None,
    actor_role: str = "",
    request=None,
) -> Reservation:
    """Мӯҳлати банди фаъолро дароз мекунад — дар доираи ҳадди умумӣ.

    Ҳадди умумӣ (``RESERVATION_MAX_HOLD_HOURS``) аз ОҒОЗИ банд ҳисоб мешавад,
    на аз мӯҳлати ҷорӣ. Вагарна дарозкуниҳои пай дар пайи хурд объектро абадӣ
    аз бозор берун нигоҳ медоштанд ва «муваққатӣ» будани банд маъно намемонд.
    """
    extra_hours = resolve_hold_hours(hours)
    max_hours = int(settings.RESERVATION_MAX_HOLD_HOURS)

    with transaction.atomic():
        locked = _lock_reservation(reservation, expected_version=expected_version)
        if locked.status not in EXTENDABLE_STATUSES:
            if locked.status == Reservation.Status.CONFIRMED:
                raise err.ReservationAlreadyConfirmed(
                    details={"status": locked.status, "reason": "cannot_extend_confirmed"}
                )
            raise err.ReservationNotActive(
                details={"status": locked.status, "allowed": list(EXTENDABLE_STATUSES)}
            )

        now = timezone.now()
        started_at = locked.hold_started_at or locked.created_at or now
        current_expiry = locked.hold_expires_at or now
        # Агар мӯҳлат аллакай гузашта бошад, аз ҳозира ҳисоб мекунем — вагарна
        # «дарозкунӣ» мӯҳлатеро медод, ки ҳанӯз ҳам дар гузашта аст.
        base = max(current_expiry, now)
        new_expiry = base + timedelta(hours=extra_hours)

        total_hours = (new_expiry - started_at).total_seconds() / 3600
        if total_hours > max_hours:
            raise err.ReservationConflict(
                "Мӯҳлати умумии банд аз ҳадди иҷозатдодашуда мегузарад.",
                details={
                    "reason": "max_hold_exceeded",
                    "max_hours": max_hours,
                    "requested_total_hours": round(total_hours, 2),
                    "hold_started_at": started_at.isoformat(),
                },
            )

        previous_expiry = locked.hold_expires_at
        version_before = locked.row_version
        locked.hold_expires_at = new_expiry
        locked.reason = (reason or "")[:255]
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["hold_expires_at", "reason", "updated_by", "row_version", "updated_at"]
        )
        _sync_unit_expiry(locked.unit_id, new_expiry)

        _record_history(
            locked,
            from_status=locked.status,
            to_status=locked.status,
            version_before=version_before,
            reason=reason or "",
            actor=actor,
            actor_role=actor_role,
            source=CRMHistorySource.MANUAL,
            metadata={
                "action": "extended",
                "hours": extra_hours,
                "old_expires_at": previous_expiry.isoformat() if previous_expiry else None,
                "new_expires_at": new_expiry.isoformat(),
            },
        )

    _audit(
        "extended",
        locked,
        actor=actor,
        membership=membership,
        old={"hold_expires_at": previous_expiry.isoformat() if previous_expiry else None},
        new={"hold_expires_at": new_expiry.isoformat()},
        reason=reason or "",
        severity="notice",
        request=request,
    )
    _notify(
        locked,
        event="reservation.extended",
        title="Мӯҳлати банд дароз шуд",
        body=f"{locked.reservation_number}: то {new_expiry:%Y-%m-%d %H:%M}.",
        actor=actor,
    )
    _broadcast(locked, events.RESERVATION_EXTENDED, hold_expires_at=new_expiry.isoformat())
    return locked


# --- F) мӯҳлатгузаштаҳо (Celery) ----------------------------------------------
def expire_reservations(*, now: datetime | None = None, batch_size: int = 100) -> dict[str, int]:
    """Бандҳои мӯҳлаташон гузаштаро мебандад ва объектҳоро озод мекунад.

    Талаботи асосӣ — идемпотентӣ ва бехатарӣ дар рақобат:

    * ҳар банд дар transaction-и ЉУДОГОНА коркард мешавад, бинобар ин як
      сатри мушкил тамоми батчро барбод намедиҳад;
    * ``select_for_update(skip_locked=True)`` сатрҳоеро, ки корбар ё worker-и
      дигар ҳоло қулф кардааст, хомӯшона мегузарад — ду worker-и ҳамзамон як
      бандро ду бор коркард намекунанд ва ба ҳам интизор намешаванд;
    * шарти ``status=active`` ва ``hold_expires_at <= now`` ДУ БОР санҷида
      мешавад — бори дуюм дар дохили қулф, зеро байни хониш ва қулф корбар
      метавонист мӯҳлатро дароз кунад;
    * иҷрои такрорӣ ҳеҷ чизро тағйир намедиҳад: сатрҳо дигар ``active`` нестанд.

    Бандҳои ``confirmed`` даст расонида НАМЕшаванд — онҳо уҳдадории тасдиқшудаанд
    ва танҳо бо қарори инсон бекор мешаванд.
    """
    moment = now or timezone.now()
    candidate_ids = list(
        Reservation.objects.filter(
            status=Reservation.Status.ACTIVE, hold_expires_at__lte=moment
        ).values_list("pk", flat=True)[:batch_size]
    )

    expired_count = 0
    released_count = 0
    skipped_count = 0

    for reservation_id in candidate_ids:
        with transaction.atomic():
            locked = (
                Reservation.objects.select_for_update(skip_locked=True)
                .filter(
                    pk=reservation_id,
                    status=Reservation.Status.ACTIVE,
                    hold_expires_at__lte=moment,
                )
                .first()
            )
            if locked is None:
                skipped_count += 1
                continue

            locked_unit = _lock_unit(unit_id=locked.unit_id, company=locked.company)
            owns_unit = _holds_unit(locked, locked_unit)

            previous_status = locked.status
            version_before = locked.row_version
            locked.status = Reservation.Status.EXPIRED
            locked.expired_at = moment
            locked.row_version += 1
            locked.save(update_fields=["status", "expired_at", "row_version", "updated_at"])

            released = _release_unit_if_owner(
                locked_unit,
                owns_unit=owns_unit,
                actor=None,
                reason=f"Мӯҳлати банди {locked.reservation_number} гузашт",
                reservation=locked,
                history_source="system",
            )

            _record_history(
                locked,
                from_status=previous_status,
                to_status=Reservation.Status.EXPIRED,
                version_before=version_before,
                reason="Мӯҳлат гузашт",
                actor=None,
                source=CRMHistorySource.SYSTEM,
                metadata={"unit_released": released, "expired_at": moment.isoformat()},
            )

        expired_count += 1
        released_count += int(released)

        _audit(
            "expired",
            locked,
            actor=None,
            old={"status": previous_status},
            new={"status": locked.status, "unit_released": released},
            reason="Мӯҳлат гузашт",
            severity="warning",
            source="system",
        )
        _notify(
            locked,
            event="reservation.expired",
            title="Мӯҳлати банд гузашт",
            body=f"{locked.reservation_number}: объект ба фурӯш баргардонида шуд.",
            actor=None,
        )
        _broadcast(locked, events.RESERVATION_EXPIRED, unit_released=released)

    return {
        "scanned": len(candidate_ids),
        "expired": expired_count,
        "released_units": released_count,
        "skipped": skipped_count,
    }


# --- G) амалҳои иҷозатдодашуда ------------------------------------------------
def allowed_actions(
    reservation: Reservation, *, has_permission: Callable[[str], bool]
) -> dict[str, Any]:
    """Амалҳое, ки барои ин банд ва ин корбар ҳоло имконпазиранд.

    Frontend бояд МАҲЗ ҳаминро истифода барад — рӯйхати ҳолатҳо ва қоидаҳо ҳеҷ
    гоҳ дар клиент такрор нашавад. Backend манбаи ягонаи ҳақиқат мемонад,
    вагарна ду нусхаи қоида пайдо мешаванд ва онҳо ҳатман аз ҳам мемонанд.
    """
    now = timezone.now()
    is_expired = bool(reservation.hold_expires_at and reservation.hold_expires_at <= now)
    status = reservation.status

    # (амал, шарти ҳолат, иҷозат, сабаб ҳатмист?)
    catalogue: list[tuple[str, bool, str, bool]] = [
        ("view", True, "reservation.view", False),
        (
            "confirm",
            status in CONFIRMABLE_STATUSES and not is_expired,
            "reservation.confirm",
            False,
        ),
        ("extend", status in EXTENDABLE_STATUSES, "reservation.extend", False),
        # *** ЧАРО ИҶОЗАТИ ``customers.manage_contracts``, НА ``reservation.*`` ***
        #
        # Амали ВОҚЕИИ ин тугма сохтани ``CustomerContract`` аст; худи гузариши
        # банд натиҷаи он мебошад. Коди нави ``reservation.convert`` маънои онро
        # дошт, ки касе онро мегирад ва бе ҳуқуқи шартномасозӣ шартнома месозад.
        # Коди нав ба ``apps/permissions/constants.py`` илова НАМЕШАВАД — он
        # файл берун аз доираи ин мавҷ аст ва reuse ин ҷо ҳам дурусттар аст.
        (
            "convert_to_contract",
            status in CONVERTIBLE_STATUSES,
            "customers.manage_contracts",
            False,
        ),
        ("cancel", status in CANCELLABLE_STATUSES, "reservation.cancel", True),
        ("release", status in RELEASABLE_STATUSES, "reservation.release", True),
    ]

    detailed = [
        {
            "action": action,
            "requires_reason": requires_reason,
            "required_permission": permission,
        }
        for action, available, permission, requires_reason in catalogue
        if available and has_permission(permission)
    ]

    return {
        "reservation_id": str(reservation.pk),
        "status": status,
        "row_version": reservation.row_version,
        "hold_expires_at": (
            reservation.hold_expires_at.isoformat() if reservation.hold_expires_at else None
        ),
        "is_expired": is_expired,
        "is_active_hold": reservation.is_active_hold,
        "actions": [item["action"] for item in detailed],
        "allowed_actions": detailed,
    }
