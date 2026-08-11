"""Қабати service-и алоқаи муштарӣ ↔ объект (Phase 9.2).

*** ЧАРО ``available`` РАД МЕШАВАД (қарори ошкор) ***

Ҳолати иҷозатдодашудаи unit барои сохтани алоқа: ``reserved``, ``booked``,
``sold``. Объекти ``available`` ҚАСДАН рад мешавад:

* «available» маънои «дар бозор аст, ҳеҷ кас ҳақ надорад»-ро дорад. Сохтани
  алоқа бе банд/фурӯш маънои онро дошт, ки объект дар шоҳмотбозӣ (chessboard)
  озод менамояд, вале дар портал аллакай ба касе тааллуқ дорад — ду манбаи
  ҳақиқат;
* огоҳии сода («warning») дар API-и REST ҷои дуруст надорад: ҷавоби 201
  онро намебарад ва клиент онро нодида мегирад. Хатои ошкор амалро ба
  ҷои дурусташ — ``reservations``/``unit.change_status`` — мебарад.

*** ЯКБОРА ВА ФАҚАТ ОШКОР: ``link_from_reservation`` ***

Ҳар банди тасдиқшуда ХУДКОР ба портал НАМЕРАВАД. Дарвоза ошкор аст:
``Reservation(status=confirmed)`` ё ``Opportunity(status=won)`` — ва даъвати
ошкори ин функсия. Сабаб: банди «soft hold» ҳанӯз муомила нест ва кушодани
кабинети портал барои ҳар hold маънои ошкор кардани маълумоти лоиҳа ба ҳар
касест, ки як бор занг задааст.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from .models_customer import CustomerProfile
from .models_property import CustomerProperty, PropertyLinkStatus, PropertyRole

#: Slug-и audit.
ENTITY_TYPE = "customer_property"

#: Ҳолати unit, ки алоқаи муштариро қабул мекунад (ниг. docstring-и модул).
LINKABLE_UNIT_STATUSES: frozenset[str] = frozenset({"reserved", "booked", "sold"})

#: Матритсаи гузариши алоқа — нуқтаи ЯГОНАи ҳақиқат.
TRANSITIONS: dict[str, set[str]] = {
    PropertyLinkStatus.RESERVED: {
        PropertyLinkStatus.CONTRACT_PENDING,
        PropertyLinkStatus.CANCELLED,
    },
    PropertyLinkStatus.CONTRACT_PENDING: {
        PropertyLinkStatus.CONTRACTED,
        PropertyLinkStatus.RESERVED,
        PropertyLinkStatus.CANCELLED,
    },
    PropertyLinkStatus.CONTRACTED: {
        PropertyLinkStatus.ACTIVE,
        PropertyLinkStatus.CANCELLED,
    },
    PropertyLinkStatus.ACTIVE: {
        PropertyLinkStatus.HANDOVER_PENDING,
        PropertyLinkStatus.CANCELLED,
    },
    PropertyLinkStatus.HANDOVER_PENDING: {
        PropertyLinkStatus.HANDED_OVER,
        PropertyLinkStatus.ACTIVE,
        PropertyLinkStatus.CANCELLED,
    },
    PropertyLinkStatus.HANDED_OVER: set(),
    PropertyLinkStatus.CANCELLED: set(),
}

#: Ҳолатҳое, ки ``started_at``-ро мегузоранд (муомила расмӣ шуд).
STARTS_AT_STATUSES: frozenset[str] = frozenset({PropertyLinkStatus.CONTRACTED})

#: Ҳолатҳои ХОТИМА — ``ended_at`` гузошта мешавад.
ENDS_AT_STATUSES: frozenset[str] = frozenset(
    {PropertyLinkStatus.CANCELLED, PropertyLinkStatus.HANDED_OVER}
)


def _check_tenant(company, obj, *, label: str) -> None:
    if obj is None:
        return
    if getattr(obj, "company_id", None) != company.pk:
        raise err.CustomerWrongTenant(details={label: str(getattr(obj, "pk", ""))})


def active_link(*, customer: CustomerProfile, unit) -> CustomerProperty | None:
    """Алоқаи ФАЪОЛи ҳамин ҷуфтро меёбад (``cancelled`` ба ҳисоб намеравад)."""
    return (
        CustomerProperty.objects.for_company(customer.company)
        .filter(customer=customer, unit=unit)
        .exclude(status=PropertyLinkStatus.CANCELLED)
        .first()
    )


def link_property(
    *,
    company,
    customer: CustomerProfile,
    unit,
    role: str = PropertyRole.BUYER,
    status: str = PropertyLinkStatus.RESERVED,
    reservation=None,
    opportunity=None,
    share_percent: Decimal | None = None,
    actor=None,
    request: Any = None,
) -> CustomerProperty:
    """Объектро ба муштарӣ мебандад.

    Санҷишҳо: ҳамон tenant барои ҳар чор объект, ҳолати фурӯши мувофиқи unit,
    ва набудани алоқаи фаъоли такрорӣ. ЧАНД ҳамхаридор ба ЯК unit ИҶОЗАТ аст —
    constraint ``customer``-ро низ дар бар мегирад.
    """
    _check_tenant(company, customer, label="customer_id")
    _check_tenant(company, unit, label="unit_id")
    _check_tenant(company, reservation, label="reservation_id")
    _check_tenant(company, opportunity, label="opportunity_id")

    if role not in PropertyRole.values:
        raise err.ValidationError(
            "Нақши муштарӣ номаълум аст.",
            details={"role": role, "allowed": list(PropertyRole.values)},
        )
    if status not in PropertyLinkStatus.values or status == PropertyLinkStatus.CANCELLED:
        raise err.ValidationError(
            "Ҳолати ибтидоии алоқа номаълум аст.",
            details={
                "status": status,
                "allowed": sorted(set(PropertyLinkStatus.values) - {PropertyLinkStatus.CANCELLED}),
            },
        )
    if unit.status not in LINKABLE_UNIT_STATUSES:
        raise err.Conflict(
            "Ҳолати объект алоқаи муштариро қабул намекунад.",
            details={"unit_status": unit.status, "allowed": sorted(LINKABLE_UNIT_STATUSES)},
        )

    duplicate = active_link(customer=customer, unit=unit)
    if duplicate is not None:
        raise err.Conflict(
            "Барои ин муштарӣ ва объект алоқаи фаъол аллакай вуҷуд дорад.",
            details={"customer_property_id": str(duplicate.pk), "status": duplicate.status},
        )

    try:
        with transaction.atomic():
            link = CustomerProperty.objects.create(
                company=company,
                customer=customer,
                unit=unit,
                project_id=unit.project_id,
                reservation=reservation,
                opportunity=opportunity,
                role=role,
                status=status,
                share_percent=share_percent,
                started_at=timezone.now() if status in STARTS_AT_STATUSES else None,
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError as exc:
        raise err.Conflict("Барои ин муштарӣ ва объект алоқаи фаъол аллакай вуҷуд дорад.") from exc

    audit.record(
        f"{ENTITY_TYPE}.linked",
        company=company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=link.pk,
        entity_label=str(link),
        new_values={"unit_id": str(unit.pk), "role": role, "status": status},
        severity="notice",
        request=request,
    )
    return link


def transition_property(
    *,
    link: CustomerProperty,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    request: Any = None,
) -> CustomerProperty:
    """Ҳолати алоқаро тибқи матритса иваз мекунад (зери қулфи сатр).

    ``cancelled`` БЕ сабаб қабул намешавад: сатри бекоршуда таърих мемонад ва
    бе «чаро» он таърих бефоида аст.
    """
    if to_status not in PropertyLinkStatus.values:
        raise err.ValidationError(
            "Ҳолати алоқа номаълум аст.",
            details={"to_status": to_status, "allowed": list(PropertyLinkStatus.values)},
        )

    with transaction.atomic():
        locked = lock_and_check(
            CustomerProperty,
            pk=link.pk,
            company=link.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        from_status = locked.status
        allowed = TRANSITIONS.get(from_status, set())
        if to_status not in allowed:
            raise err.Conflict(
                "Гузариши ҳолати алоқа иҷозат дода намешавад.",
                details={
                    "from_status": from_status,
                    "to_status": to_status,
                    "allowed": sorted(allowed),
                },
            )
        if to_status == PropertyLinkStatus.CANCELLED and not (reason or "").strip():
            raise err.ValidationError(
                "Барои бекор кардани алоқа сабаб ҳатмист.",
                details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
            )

        updates = ["status", "updated_by", "row_version", "updated_at"]
        locked.status = to_status
        locked.updated_by = actor
        if to_status in STARTS_AT_STATUSES and locked.started_at is None:
            locked.started_at = timezone.now()
            updates.append("started_at")
        if to_status in ENDS_AT_STATUSES:
            locked.ended_at = timezone.now()
            updates.append("ended_at")
        if to_status == PropertyLinkStatus.CANCELLED:
            locked.cancel_reason = reason.strip()[:255]
            updates.append("cancel_reason")
        locked.bump_version()
        locked.save(update_fields=updates)

    audit.record(
        f"{ENTITY_TYPE}.status_changed",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"status": from_status},
        new_values={"status": to_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return locked


# =============================================================================
# Ҳамгироии Phase 3
# =============================================================================
def link_from_reservation(*, reservation, actor=None, request: Any = None) -> CustomerProperty:
    """Алоқаро аз банди ТАСДИҚШУДА месозад — ИДЕМПОТЕНТӢ.

    Ҳар банд худкор ба портал НАМЕРАВАД (ниг. docstring-и модул): танҳо
    ``status=confirmed`` қабул мешавад ва даъват ошкор аст.
    """
    from apps.reservations.models import Reservation

    if reservation.status != Reservation.Status.CONFIRMED:
        raise err.Conflict(
            "Танҳо банди тасдиқшуда ба портал мегузарад.",
            details={"reservation_status": reservation.status},
        )
    company = reservation.company
    customer = (
        CustomerProfile.objects.for_company(company)
        .filter(contact_id=reservation.contact_id)
        .first()
    )
    if customer is None:
        raise err.CustomerNotFound(
            "Барои контакти ин банд профили муштарӣ вуҷуд надорад.",
            details={"contact_id": str(reservation.contact_id)},
        )

    existing = active_link(customer=customer, unit=reservation.unit)
    if existing is not None:
        # Идемпотентӣ: такрори даъват сатри дуюм намесозад, вале истиноди
        # банди тасдиқшударо пур мекунад (агар холӣ буд).
        if existing.reservation_id is None:
            existing.reservation = reservation
            existing.bump_version()
            existing.save(update_fields=["reservation", "row_version", "updated_at"])
        return existing

    return link_property(
        company=company,
        customer=customer,
        unit=reservation.unit,
        role=PropertyRole.BUYER,
        status=PropertyLinkStatus.RESERVED,
        reservation=reservation,
        opportunity=reservation.opportunity,
        actor=actor,
        request=request,
    )


def link_from_opportunity(*, opportunity, actor=None, request: Any = None) -> CustomerProperty:
    """Алоқаро аз deal-и ``won`` месозад — ИДЕМПОТЕНТӢ."""
    from apps.crm.models import Opportunity

    if opportunity.status != Opportunity.Status.WON:
        raise err.Conflict(
            "Танҳо deal-и won ба портал мегузарад.",
            details={"opportunity_status": opportunity.status},
        )
    if opportunity.primary_unit_id is None:
        raise err.ValidationError(
            "Deal объекти асосӣ (primary_unit) надорад.",
            details={"opportunity_id": str(opportunity.pk)},
        )
    company = opportunity.company
    customer = (
        CustomerProfile.objects.for_company(company)
        .filter(contact_id=opportunity.contact_id)
        .first()
    )
    if customer is None:
        raise err.CustomerNotFound(
            "Барои контакти ин deal профили муштарӣ вуҷуд надорад.",
            details={"contact_id": str(opportunity.contact_id)},
        )

    existing = active_link(customer=customer, unit=opportunity.primary_unit)
    if existing is not None:
        if existing.opportunity_id is None:
            existing.opportunity = opportunity
            existing.bump_version()
            existing.save(update_fields=["opportunity", "row_version", "updated_at"])
        return existing

    return link_property(
        company=company,
        customer=customer,
        unit=opportunity.primary_unit,
        role=PropertyRole.BUYER,
        status=PropertyLinkStatus.CONTRACT_PENDING,
        opportunity=opportunity,
        actor=actor,
        request=request,
    )


# =============================================================================
# Тафсилоти объект барои портал (§19)
# =============================================================================
def _floor_plan_url(link: CustomerProperty) -> str | None:
    """URL-и имзошудаи планировка — ТАНҲО барои файли ҲАМИН tenant.

    Санҷиши tenant ин ҷо такрорӣ ба назар мерасад (``for_company`` аллакай
    ҳаст), вале маҳз ҳамин сатр кафолат медиҳад, ки ҳатто маълумоти вайрони
    таърихӣ (media-и ширкати дигар дар unit-и мо) URL-и имзошуда намегирад.
    """
    from apps.files.storage import get_storage
    from apps.properties.models import UnitMedia

    media = (
        UnitMedia.objects.for_company(link.company)
        .select_related("file")
        .filter(unit_id=link.unit_id, kind=UnitMedia.Kind.FLOORPLAN)
        .order_by("sort_order", "created_at")
        .first()
    )
    if media is None or media.file is None:
        return None
    if media.file.company_id != link.company_id:  # pragma: no cover — маълумоти вайрон
        return None
    return get_storage().presign_download(media.file.object_key)


def customer_property_detail(link: CustomerProperty) -> dict[str, Any]:
    """Тафсилоти §19 барои портал.

    Молия ва пешрафти сохтмон дар мавҷҳои 9.3+ пур мешаванд; сохтори ҷавоб
    ҲОЗИР муайян мешавад ва ҷои онҳо ``None``/холӣ мемонад — то клиент баъдтар
    шакли ҷавобро иваз накунад.
    """
    unit = link.unit
    building = getattr(unit, "building", None)
    floor = getattr(unit, "floor", None)
    project = getattr(link, "project", None)

    return {
        "id": link.id,
        "role": link.role,
        "status": link.status,
        "share_percent": link.share_percent,
        "started_at": link.started_at,
        "ended_at": link.ended_at,
        "project": {
            "id": getattr(project, "id", None),
            "name": getattr(project, "name", "") or "",
        },
        "building": {
            "id": getattr(building, "id", None),
            "name": getattr(building, "name", "") or "",
            "address": getattr(building, "address", "") or "",
        },
        "floor": {
            "id": getattr(floor, "id", None),
            "number": getattr(floor, "number", None),
            # ``name`` (на ``label``) — ниг. ``PortalFloorRefSerializer``.
            "name": getattr(floor, "label", "") or "",
        },
        "unit": {
            "id": unit.id,
            "number": unit.number,
            "rooms": unit.rooms,
            "total_area": unit.total_area,
            "living_area": unit.living_area,
            "floor_number": unit.floor_number,
            "finishing_type": unit.finishing_type or "",
            "status": unit.status,
        },
        "floor_plan_url": _floor_plan_url(link),
        # --- ҷойҳои ҳифзшуда барои мавҷҳои оянда (9.3+) ---
        "contract": None,
        "installment_plan": None,
        "balance": None,
        "construction_progress": None,
        "handover": None,
    }
