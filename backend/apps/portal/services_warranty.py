"""Қабати service-и кафолат ва даъвоҳои кафолатӣ (Phase 9.8).

Қарорҳои асосӣ дар docstring-и ``models_warranty`` навишта шудаанд: ҳеҷ
муҳаррики тафсири ҳуқуқӣ, ва даъвои баъди мӯҳлат бо коди РАВШАН рад мешавад.

*** ЧАРО ДУ ДАРВОЗА, НА ЯК ***

``create_request`` ду шартро ҷудо месанҷад:

1. **объект супорида шудааст** (``PropertyLinkStatus.HANDED_OVER``) — то
   супоридан ҳар камбудӣ нуқси ОДДИИ Phase 5 аст ва ба муҳаррики кафолат
   умуман намеояд;
2. **давраи кафолат имрӯзро дар бар мегирад** — вагарна ``WARRANTY_EXPIRED``.

Ду хатои ҷудогона лозиманд, зеро ду амали ГУНОГУНи корбарро талаб мекунанд:
дар ҳолати якум муштарӣ бояд то супоридан интизор шавад, дар дуюм ба
хидмати ПУЛАКӢ муроҷиат кунад.

*** ЧАРО ``matmatching_period`` НИГОҲ ДОШТА МЕШАВАД ***

Даъво метавонад моҳҳо баррасӣ шавад ва дар ин муддат корманд давраи
кафолатро таҳрир карда метавонад (масалан хатои санаро ислоҳ кунад). Агар мо
ҳар дафъа аз нав ҳисоб мекардем, қарори дирӯзаи «қабул шуд» имрӯз бе асос
мемонд. Аз ин рӯ ``warranty_period`` дар лаҳзаи сохтан сабт мешавад.
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any

from django.db import models, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.company_time import company_localdate
from apps.common.versioning import lock_and_check

from . import events, notifications
from .models_customer import CustomerProfile
from .models_property import CustomerProperty, PropertyLinkStatus
from .models_warranty import (
    CLOSED_WARRANTY_STATUSES,
    OPEN_WARRANTY_STATUSES,
    WarrantyPeriod,
    WarrantyRequest,
    WarrantyRequestCategory,
    WarrantyRequestEvidence,
    WarrantyRequestStatus,
    WarrantyStatusHistory,
    WarrantyType,
)

log = logging.getLogger("buildhub.portal")

#: Slug-и audit.
ENTITY_TYPE = "warranty_request"
PERIOD_ENTITY_TYPE = "warranty_period"

#: Матритсаи гузариш — нуқтаи ЯГОНАи ҳақиқат.
#:
#: ``rejected`` ҳолати ХОТИМА аст, вале ``resolved`` не: агар муштарӣ бигӯяд
#: «дубора шикаст», даъво ба ``in_progress`` бармегардад ва тамоми таърих дар
#: як ҷо мемонад (ҳамон қарори ``services_request``).
TRANSITIONS: dict[str, set[str]] = {
    WarrantyRequestStatus.SUBMITTED: {
        WarrantyRequestStatus.UNDER_REVIEW,
        WarrantyRequestStatus.ACCEPTED,
        WarrantyRequestStatus.REJECTED,
    },
    WarrantyRequestStatus.UNDER_REVIEW: {
        WarrantyRequestStatus.ACCEPTED,
        WarrantyRequestStatus.REJECTED,
    },
    WarrantyRequestStatus.ACCEPTED: {
        WarrantyRequestStatus.SCHEDULED,
        WarrantyRequestStatus.IN_PROGRESS,
        WarrantyRequestStatus.REJECTED,
    },
    WarrantyRequestStatus.SCHEDULED: {
        WarrantyRequestStatus.IN_PROGRESS,
        WarrantyRequestStatus.ACCEPTED,
    },
    WarrantyRequestStatus.IN_PROGRESS: {
        WarrantyRequestStatus.RESOLVED,
        WarrantyRequestStatus.SCHEDULED,
    },
    WarrantyRequestStatus.RESOLVED: {
        WarrantyRequestStatus.CLOSED,
        WarrantyRequestStatus.IN_PROGRESS,
    },
    WarrantyRequestStatus.REJECTED: set(),
    WarrantyRequestStatus.CLOSED: set(),
}

#: Гузаришҳое, ки сабаб ТАЛАБ мекунанд.
REASON_REQUIRED_STATUSES: frozenset[str] = frozenset({WarrantyRequestStatus.REJECTED})

#: Гузарише, ки санаи вохӯриро ТАЛАБ мекунад.
SCHEDULE_REQUIRED_STATUSES: frozenset[str] = frozenset({WarrantyRequestStatus.SCHEDULED})


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def request_queryset():
    return WarrantyRequest.objects.select_related(
        "customer",
        "customer__contact",
        "property",
        "property__unit",
        "property__project",
        "warranty_period",
    )


def check_tenant(company, obj, *, label: str) -> None:
    if obj is None:
        return
    if getattr(obj, "company_id", None) != company.pk:
        raise err.CustomerWrongTenant(details={label: str(getattr(obj, "pk", ""))})


def periods_for_property(link: CustomerProperty):
    """Ҳамаи давраҳои кафолат, ки ба ин объект дахл доранд.

    Се доира дар як ``OR``: сатри маҳз ҳамин алоқа, сатри ҳамин квартира ва
    сатри тамоми лоиҳа. Тартиб аз рӯи ``ends_at``-и КАМШАВАНДА: даври
    дарозтарин аввал меояд ва маҳз он қарори «то кай кафолат ҳаст»-ро медиҳад.
    """
    return (
        WarrantyPeriod.objects.for_company_id(link.company_id)
        .filter(
            models.Q(property=link)
            | models.Q(unit_id=link.unit_id)
            | models.Q(project_id=link.project_id)
        )
        .order_by("-ends_at")
    )


def active_period(
    link: CustomerProperty,
    *,
    warranty_type: str | None = None,
    on: dt.date | None = None,
) -> WarrantyPeriod | None:
    """Давраи кафолати ФАЪОЛ дар санаи додашуда (ё ``None``)."""
    today = on or timezone.localdate()
    queryset = periods_for_property(link).filter(starts_at__lte=today, ends_at__gte=today)
    if warranty_type:
        queryset = queryset.filter(warranty_type=warranty_type)
    return queryset.first()


def latest_period(link: CustomerProperty) -> WarrantyPeriod | None:
    """Давраи бо дертарин ``ends_at`` — барои матни хатои «кай тамом шуд»."""
    return periods_for_property(link).first()


def warranty_state(link: CustomerProperty, *, on: dt.date | None = None) -> dict[str, Any]:
    """Ҳолати кафолати як объект — барои dashboard ва serializer."""
    today = on or timezone.localdate()
    active = active_period(link, on=today)
    reference = active or latest_period(link)
    return {
        "is_active": active is not None,
        "ends_at": reference.ends_at if reference is not None else None,
        "warranty_type": (active.warranty_type if active is not None else None),
        "periods_count": periods_for_property(link).count(),
    }


def _event_payload(row: WarrantyRequest) -> dict[str, Any]:
    return {
        "warranty_request_id": str(row.pk),
        "customer_id": str(row.customer_id),
        "property_id": str(row.property_id),
        "status": row.status,
        "kind": row.category,
    }


def _announce(row: WarrantyRequest) -> None:
    payload = _event_payload(row)
    notifications.broadcast_after_commit(row.company_id, events.WARRANTY_UPDATED, payload)
    notifications.notify_customer(
        customer=row.customer,
        event=events.WARRANTY_UPDATED,
        data=payload,
        dedupe_key=f"{events.WARRANTY_UPDATED}:{row.pk}:{row.status}",
    )


def _record_history(
    row: WarrantyRequest,
    *,
    from_status: str,
    to_status: str,
    reason: str = "",
    actor=None,
) -> WarrantyStatusHistory:
    return WarrantyStatusHistory.objects.create(
        company=row.company,
        request=row,
        from_status=from_status,
        to_status=to_status,
        reason=reason[:255],
        actor=actor,
        created_by=actor,
        updated_by=actor,
    )


# =============================================================================
# Давраи кафолат
# =============================================================================
def create_period(
    *,
    company,
    starts_at: dt.date,
    ends_at: dt.date,
    warranty_type: str = WarrantyType.OTHER,
    property: CustomerProperty | None = None,
    unit=None,
    project=None,
    terms: str = "",
    actor=None,
    request: Any = None,
) -> WarrantyPeriod:
    """Давраи кафолат — ДАСТӢ, бе ҳеҷ ҳисоби ҳуқуқӣ."""
    if warranty_type not in WarrantyType.values:
        raise err.ValidationError(
            "Навъи кафолат номаълум аст.",
            details={"warranty_type": warranty_type, "allowed": list(WarrantyType.values)},
        )
    if property is None and unit is None and project is None:
        raise err.ValidationError(
            "Доираи кафолат нишон дода нашудааст.",
            details=[
                {
                    "field": "property",
                    "code": "required",
                    "message": "Объект, квартира ё лоиҳаро интихоб кунед.",
                }
            ],
        )
    if ends_at < starts_at:
        raise err.ValidationError(
            "Санаи анҷоми кафолат аз санаи оғоз пештар шуда наметавонад.",
            details=[{"field": "ends_at", "code": "invalid", "message": "Санаро дуруст кунед."}],
        )
    check_tenant(company, property, label="property_id")
    check_tenant(company, unit, label="unit_id")
    check_tenant(company, project, label="project_id")

    row = WarrantyPeriod.objects.create(
        company=company,
        property=property,
        unit=unit if property is None else None,
        project=project if (property is None and unit is None) else None,
        warranty_type=warranty_type,
        starts_at=starts_at,
        ends_at=ends_at,
        terms=terms,
        created_by=actor,
        updated_by=actor,
    )
    audit.record(
        f"{PERIOD_ENTITY_TYPE}.created",
        company=company,
        actor=actor,
        entity_type=PERIOD_ENTITY_TYPE,
        entity_id=row.pk,
        entity_label=str(row),
        new_values={"warranty_type": warranty_type, "ends_at": ends_at.isoformat()},
        request=request,
    )
    return row


def start_period_for_handover(
    handover, *, actor=None, request: Any = None
) -> WarrantyPeriod | None:
    """Давраи кафолатро ҳангоми АНҶОМИ супоридан оғоз мекунад — ИДЕМПОТЕНТӢ.

    *** ЧАРО ИН ФУНКСИЯ ЛОЗИМ ШУД ***

    ``WarrantyPeriod`` ду роҳи сохтан дошт: endpoint-и кормандӣ (ки дар
    dashboard ҳеҷ саҳифа надошт) ва ``seed_portal``. Ба анҷоми супоридан он
    УМУМАН васл набуд — калимаи ``WarrantyPeriod`` дар ``services_handover``
    ҳатто вуҷуд надошт. Натиҷа: дар ҳар насби воқеӣ
    ``GET /portal/warranty/periods/`` холӣ буд ва ҳар даъвои муштарӣ
    ``WarrantyExpired`` мегирифт — яъне тамоми домени 9.8 мурда буд, дар ҳоле
    ки ҳамаи қисмҳои он навишта шуда буданд.

    *** ЧАРО ИН ТАФСИРИ ҲУҚУҚӢ НЕСТ ***

    Docstring-и ``models_warranty`` муҳаррики тафсири қонунро рад мекунад ва
    ин функсия онро вайрон намекунад: ҳеҷ навъи бино, ҳеҷ банди шартнома ва
    ҳеҷ истиснои «фарсудашавии табиӣ» ҳисоб намешавад. Ягона рақами
    истифодашаванда ``policy["warranty_months"]``-и ЭЪЛОНШУДАИ ҳамин ширкат
    аст, ва ҳосил ҳамон сатрест, ки корманд дастӣ месохт — бо ҳамон
    ``create_period``, бо ҳамон валидатсия ва бо ҳамон сабти audit. Ислоҳи он
    аз ``/customers/warranty-periods/{id}/`` дар дасти корманд мемонад.

    *** ЧАРО ИДЕМПОТЕНТӢ АЗ РӮИ ФАРОГИРӢ, НА АЗ РӮИ ҲОЛАТИ HANDOVER ***

    Такрори гузариш ба ``completed`` ғайриимкон аст (матритса онро мебандад),
    вале давра метавонад аллакай аз ҷои ДИГАР омада бошад: корманд онро дастӣ
    сохтааст, ё сатри тамоми ЛОИҲА аллакай ин квартираро мепӯшонад. Сохтани
    сатри дуюм ҳеҷ хатои техникӣ намедод, вале муштарӣ ду мӯҳлати гуногунро
    медид ва ``active_period`` дарозтаринро мегирифт — ваъдаи тасодуфӣ.
    """
    company = handover.company
    link = handover.property

    from .services_handover import resolve_policy

    policy = resolve_policy(company)
    if not policy.get("auto_start_warranty", True):
        return None

    today = company_localdate(company)
    existing = active_period(link, on=today)
    if existing is not None:
        log.debug(
            "portal_warranty_period_already_active",
            extra={"handover_id": str(handover.pk), "period_id": str(existing.pk)},
        )
        return existing

    months = max(1, int(policy.get("warranty_months", 24)))
    # `relativedelta` ба лоиҳа илова карда намешавад: ҳамон ҳисоб бо арифметикаи
    # оддии моҳ иҷро мешавад ва рӯзи «31»-и моҳи кӯтоҳ ба рӯзи охирини он моҳ
    # маҳкам мешавад — ҳамон рафтори интизории тақвим.
    ends_at = _add_months(today, months)
    return create_period(
        company=company,
        starts_at=today,
        ends_at=ends_at,
        warranty_type=policy.get("warranty_type", WarrantyType.OTHER),
        property=link,
        terms=policy.get("warranty_terms", ""),
        actor=actor,
        request=request,
    )


def _add_months(day: dt.date, months: int) -> dt.date:
    """``day + months`` бе вобастагии беруна; рӯзи барзиёд ба охири моҳ мечаспад."""
    import calendar

    total = day.month - 1 + months
    year = day.year + total // 12
    month = total % 12 + 1
    return day.replace(
        year=year, month=month, day=min(day.day, calendar.monthrange(year, month)[1])
    )


# =============================================================================
# Даъво
# =============================================================================
def create_request(
    *,
    company,
    customer: CustomerProfile,
    property: CustomerProperty,
    description: str = "",
    category: str = WarrantyRequestCategory.OTHER,
    location_note: str = "",
    preferred_contact: str = "",
    actor=None,
    allow_expired: bool = False,
    request: Any = None,
) -> WarrantyRequest:
    """Даъвои кафолатии нав — ҳамеша дар ``submitted``.

    ``allow_expired`` ТАНҲО барои ҷараёни КОРМАНД аст: сарҳади портал онро
    ҳеҷ гоҳ намедиҳад (ниг. ``views_portal_handover``). Ин қарори ошкори
    ширкат аст, ки дар ``accepted_after_expiry`` сабт мешавад ва баъдан дар
    ҳисобот дида мешавад.
    """
    from apps.procurement.models_foundation import DocumentType
    from apps.procurement.services_sequences import allocate_number

    from .services_request import plain_text

    check_tenant(company, customer, label="customer_id")
    check_tenant(company, property, label="property_id")
    if category not in WarrantyRequestCategory.values:
        raise err.ValidationError(
            "Категорияи даъво номаълум аст.",
            details={"category": category, "allowed": list(WarrantyRequestCategory.values)},
        )
    if property.customer_id != customer.pk:
        # Cross-customer → 404, на 403 (§98).
        raise err.CustomerPropertyNotFound(details={"property_id": str(property.pk)})

    if property.status != PropertyLinkStatus.HANDED_OVER:
        raise err.WarrantyRequestInvalid(
            "Даъвои кафолатӣ танҳо барои объекти супоридашуда қабул мешавад.",
            details={"property_status": property.status, "reason": "property_not_handed_over"},
        )

    period = active_period(property)
    expired = period is None
    if expired and not allow_expired:
        last = latest_period(property)
        raise err.WarrantyExpired(
            details={
                "property_id": str(property.pk),
                "ends_at": last.ends_at.isoformat() if last is not None else None,
                "reason": "no_active_warranty" if last is None else "warranty_expired",
            }
        )

    clean_description = plain_text(description)
    clean_location = plain_text(location_note)[:255]
    clean_contact = plain_text(preferred_contact)[:255]
    if not clean_description:
        raise err.ValidationError(
            "Тавсифи масъала ҳатмист.",
            details=[
                {"field": "description", "code": "required", "message": "Масъаларо шарҳ диҳед."}
            ],
        )

    with transaction.atomic():
        number = allocate_number(company, DocumentType.WARRANTY_REQUEST)
        row = WarrantyRequest.objects.create(
            company=company,
            customer=customer,
            property=property,
            request_number=number,
            category=category,
            description=clean_description,
            location_note=clean_location,
            preferred_contact=clean_contact,
            status=WarrantyRequestStatus.SUBMITTED,
            warranty_period=period,
            accepted_after_expiry=expired,
            created_by=actor,
            updated_by=actor,
        )
        _record_history(row, from_status="", to_status=WarrantyRequestStatus.SUBMITTED, actor=actor)
        _announce(row)

    audit.record(
        f"{ENTITY_TYPE}.created",
        company=company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=row.pk,
        entity_label=str(row),
        new_values={"category": category, "status": row.status},
        severity="notice",
        request=request,
    )
    return row


def add_evidence(
    *,
    row: WarrantyRequest,
    files: list,
    captions: dict[str, str] | None = None,
    actor=None,
    request: Any = None,
) -> list[WarrantyRequestEvidence]:
    """Далелҳоро васл мекунад. Даъвои БАСТА далели нав қабул намекунад."""
    if row.status in CLOSED_WARRANTY_STATUSES:
        raise err.WarrantyRequestInvalid(
            "Даъвои басташуда далели нав қабул намекунад.",
            details={"status": row.status},
        )
    created: list[WarrantyRequestEvidence] = []
    captions = captions or {}
    with transaction.atomic():
        for item in files:
            check_tenant(row.company, item, label="file_id")
            created.append(
                WarrantyRequestEvidence.objects.create(
                    company=row.company,
                    request=row,
                    file=item,
                    caption=(captions.get(str(item.pk), "") or "")[:255],
                    created_by=actor,
                    updated_by=actor,
                )
            )
    audit.record(
        f"{ENTITY_TYPE}.evidence_added",
        company=row.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=row.pk,
        entity_label=str(row),
        new_values={"count": len(created)},
        request=request,
    )
    return created


def transition_request(
    *,
    row: WarrantyRequest,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    scheduled_at=None,
    create_internal_defect: bool = False,
    request: Any = None,
) -> WarrantyRequest:
    """Ҳолати даъворо тибқи матритса иваз мекунад (зери қулфи сатр).

    ``create_internal_defect`` ТАНҲО ҳангоми ``accepted`` кор мекунад ва
    нуқси ВОҚЕИИ Phase 5 месозад — ҳамон пули ``services_handover.add_defect``
    (муҳаррики дуюми нуқс сохта НАМЕШАВАД).
    """
    if to_status not in WarrantyRequestStatus.values:
        raise err.ValidationError(
            "Ҳолати даъво номаълум аст.",
            details={"to_status": to_status, "allowed": list(WarrantyRequestStatus.values)},
        )

    with transaction.atomic():
        locked = lock_and_check(
            WarrantyRequest,
            pk=row.pk,
            company=row.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        from_status = locked.status
        allowed = TRANSITIONS.get(from_status, set())
        if to_status not in allowed:
            raise err.WarrantyRequestInvalid(
                "Гузариши ҳолати даъво иҷозат дода намешавад.",
                details={
                    "from_status": from_status,
                    "to_status": to_status,
                    "allowed": sorted(allowed),
                },
            )
        clean_reason = (reason or "").strip()
        if to_status in REASON_REQUIRED_STATUSES and not clean_reason:
            raise err.ValidationError(
                "Барои радди даъво сабаб ҳатмист.",
                details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
            )
        if to_status in SCHEDULE_REQUIRED_STATUSES and scheduled_at is None:
            raise err.ValidationError(
                "Барои ин гузариш санаи вохӯрӣ ҳатмист.",
                details=[
                    {
                        "field": "scheduled_at",
                        "code": "required",
                        "message": "Санаро интихоб кунед.",
                    }
                ],
            )

        now = timezone.now()
        updates = ["status", "updated_by", "row_version", "updated_at"]
        locked.status = to_status
        locked.updated_by = actor
        if to_status == WarrantyRequestStatus.REJECTED:
            locked.reject_reason = clean_reason[:500]
            updates.append("reject_reason")
        if scheduled_at is not None:
            locked.scheduled_at = scheduled_at
            updates.append("scheduled_at")
        if to_status == WarrantyRequestStatus.RESOLVED:
            locked.resolved_at = now
            updates.append("resolved_at")

        if (
            create_internal_defect
            and to_status == WarrantyRequestStatus.ACCEPTED
            and locked.construction_defect_id is None
        ):
            locked.construction_defect = _create_internal_defect(locked, actor=actor)
            updates.append("construction_defect")

        locked.bump_version()
        locked.save(update_fields=updates)

        _record_history(
            locked,
            from_status=from_status,
            to_status=to_status,
            reason=clean_reason,
            actor=actor,
        )
        _announce(locked)

    audit.record(
        f"{ENTITY_TYPE}.status_changed",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"status": from_status},
        new_values={"status": to_status},
        reason=clean_reason,
        severity="notice",
        request=request,
    )
    return locked


def _create_internal_defect(row: WarrantyRequest, *, actor=None):
    """Нуқси ВОҚЕИИ Phase 5 аз даъвои кафолатӣ.

    ``title`` рақами даъворо мебарад, на матни муштариро: сарлавҳаи нуқс дар
    рӯйхати прораб ва дар ҳисоботҳо пайдо мешавад ва матни худсар онро
    хонданашаванда мекард. Матни муштарӣ дар ``description`` мемонад.
    """
    from apps.construction.services_defect import create_defect

    from .services_handover import resolve_unit_location

    link = row.property
    location = resolve_unit_location(row.company, project=link.project, unit=link.unit)
    return create_defect(
        company=row.company,
        project=link.project,
        location=location,
        title=f"{row.request_number}: даъвои кафолатӣ",
        description=row.description,
        actor=actor,
    )


# =============================================================================
# Хониши муштарӣ
# =============================================================================
def customer_requests(customer: CustomerProfile):
    return request_queryset().for_company_id(customer.company_id).filter(customer=customer)


def request_summary(row: WarrantyRequest) -> dict[str, Any]:
    """Проексияи БЕХАТАР барои портал (§75).

    ``construction_defect`` ин ҷо НЕСТ: ID-и нуқси дохилӣ ба муштарӣ ҳеҷ
    маъно надорад ва танҳо роҳи кӯшиши хондани сатри дохилӣ мешуд.
    """
    return {
        "id": row.id,
        "request_number": row.request_number,
        "category": row.category,
        "description": row.description,
        "location_note": row.location_note,
        "status": row.status,
        # Сабаби рад ба муштарӣ МЕРАВАД: маҳз он мегӯяд, чаро рад шуд.
        "reject_reason": row.reject_reason,
        "scheduled_at": row.scheduled_at,
        "resolved_at": row.resolved_at,
        "created_at": row.created_at,
        "property_id": row.property_id,
        "is_open": row.status in OPEN_WARRANTY_STATUSES,
    }


__all__ = [
    "ENTITY_TYPE",
    "PERIOD_ENTITY_TYPE",
    "REASON_REQUIRED_STATUSES",
    "SCHEDULE_REQUIRED_STATUSES",
    "TRANSITIONS",
    "active_period",
    "add_evidence",
    "check_tenant",
    "create_period",
    "create_request",
    "customer_requests",
    "latest_period",
    "periods_for_property",
    "request_queryset",
    "request_summary",
    "transition_request",
    "warranty_state",
]
