"""Қабати service-и супоридани объект (Phase 9.8, §63).

*** ЧОР МАСЪАЛАИ АСОСӢ ***

1. **Омодагӣ як ФУНКСИЯ аст, на ҳолат.** ``evaluate_handover_readiness``
   ҳамеша аз НАВ ҳисоб мекунад ва натиҷаро дар ``blockers_snapshot`` менависад.
   Ҳолати ``ready`` танҳо вақте гузошта мешавад, ки ҳамин функсия рост диҳад —
   яъне ҳеҷ роҳи «дастӣ ready кардан» нест.
2. **Сиёсат дар сатҳи tenant.** ``PortalHandoverPolicy`` (агар бошад) →
   ``settings.PORTAL_HANDOVER_*`` (пешфарзи насб). Ҳеҷ константаи сахт дар код.
3. **Нуқс дар Phase 5 мемонад.** ``add_defect`` нуқси ВОҚЕИро тавассути
   ``construction.services_defect.create_defect`` месозад ва танҳо проексияи
   бехатарро дар ``HandoverDefect`` нигоҳ медорад (ниг. ``models_handover``).
4. **Қабул ИДЕМПОТЕНТӢ нест — он ОШКОРО такрорро рад мекунад.**

*** ЧАРО ҚАБУЛИ ТАКРОРӢ 409 МЕДИҲАД, НА ҲАМОН НАТИҶА ***

Ду вариант буд: (а) такрор ҳамон 200-ро диҳад (идемпотентии ҳақиқӣ), (б)
такрор ``CUSTOMER_HANDOVER_ALREADY_ACCEPTED`` (409) диҳад.

Варианти (а) барои амали БЕТАРАФ дуруст аст. Вале қабули санади супоридан
амали ҳуқуқист ва вақти он далел аст. Агар такрор 200 диҳад, интерфейс
наметавонад фарқ кунад «ман ҳозир қабул кардам» аз «касе пеш аз ман қабул
кардааст» — масалан ҳамхаридори дуюм, ки ҳамон ҳисоб дорад. Коди 409 ин
фарқро ОШКОР мекунад ва ``details.accepted_at``-ро медиҳад.

Ҳимоя аз такрори ТАСОДУФӢ (ду клик, retry-и шабака) бо ``expected_version``
таъмин мешавад: дархости дуюм бо ҳамон версия ``stale_version`` мегирад.
"""

from __future__ import annotations

import logging
from decimal import Decimal, InvalidOperation
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from . import events, notifications
from .models_contract import (
    CustomerContract,
    CustomerContractDocument,
    CustomerContractStatus,
    DocumentVisibility,
)
from .models_customer import CustomerProfile
from .models_handover import (
    ACTIVE_HANDOVER_STATUSES,
    OPEN_HANDOVER_DEFECT_STATUSES,
    HandoverAcceptance,
    HandoverAppointment,
    HandoverAppointmentStatus,
    HandoverChecklist,
    HandoverChecklistItem,
    HandoverChecklistItemResult,
    HandoverChecklistTemplate,
    HandoverDefect,
    HandoverDefectReporter,
    HandoverDocument,
    HandoverDocumentType,
    HandoverPaymentPolicy,
    HandoverStatus,
    PortalHandoverPolicy,
    PropertyHandover,
)
from .models_property import CustomerProperty, PropertyLinkStatus
from .models_warranty import WarrantyType

log = logging.getLogger("buildhub.portal")

#: Slug-и audit.
ENTITY_TYPE = "property_handover"
DEFECT_ENTITY_TYPE = "handover_defect"

#: Матритсаи гузариш — нуқтаи ЯГОНАи ҳақиқат.
#:
#: ``cancelled`` аз ҳар ҳолати ФАЪОЛ имконпазир аст (объект метавонад фурӯхта
#: нашавад, шартнома бекор шавад), вале ``completed`` ТАНҲО аз ``accepted``:
#: санади хотима бе қабул маънои надорад.
TRANSITIONS: dict[str, set[str]] = {
    HandoverStatus.NOT_READY: {
        HandoverStatus.PREPARING,
        HandoverStatus.CANCELLED,
    },
    HandoverStatus.PREPARING: {
        HandoverStatus.READY,
        HandoverStatus.NOT_READY,
        HandoverStatus.CANCELLED,
    },
    HandoverStatus.READY: {
        HandoverStatus.SCHEDULED,
        HandoverStatus.PREPARING,
        HandoverStatus.CANCELLED,
    },
    HandoverStatus.SCHEDULED: {
        HandoverStatus.INSPECTION_IN_PROGRESS,
        HandoverStatus.READY,
        HandoverStatus.CANCELLED,
    },
    HandoverStatus.INSPECTION_IN_PROGRESS: {
        HandoverStatus.ISSUES_FOUND,
        HandoverStatus.READY_FOR_ACCEPTANCE,
        HandoverStatus.CANCELLED,
    },
    HandoverStatus.ISSUES_FOUND: {
        HandoverStatus.AWAITING_RESOLUTION,
        HandoverStatus.CANCELLED,
    },
    HandoverStatus.AWAITING_RESOLUTION: {
        HandoverStatus.INSPECTION_IN_PROGRESS,
        HandoverStatus.READY_FOR_ACCEPTANCE,
        HandoverStatus.CANCELLED,
    },
    HandoverStatus.READY_FOR_ACCEPTANCE: {
        # ``accepted`` ТАНҲО аз ``accept/``-и ҷудогона меояд — ниг.
        # ``DEDICATED_TARGETS``.
        HandoverStatus.ACCEPTED,
        HandoverStatus.ISSUES_FOUND,
        HandoverStatus.CANCELLED,
    },
    HandoverStatus.ACCEPTED: {
        HandoverStatus.COMPLETED,
    },
    HandoverStatus.COMPLETED: set(),
    HandoverStatus.CANCELLED: set(),
}

#: Ҳолатҳое, ки танҳо аз endpoint-и МАХСУС гузошта мешаванд.
#:
#: 【ЧАРО】``accept`` ду тарафро (муштарӣ ва корманд), сатри
#: ``HandoverAcceptance`` ва санаи қабулро якҷоя менависад. Иҷозати
#: ``transition``-и умумӣ ба ``accepted`` маънои сатри «қабулшуда бе қабул»-ро
#: дошт — ҳамон дарси ``DEDICATED_TARGETS``-и ``construction.services_defect``.
DEDICATED_TARGETS: frozenset[str] = frozenset({HandoverStatus.ACCEPTED})

#: Гузаришҳое, ки сабаб ТАЛАБ мекунанд.
REASON_REQUIRED_STATUSES: frozenset[str] = frozenset({HandoverStatus.CANCELLED})

#: Ҳолатҳое, ки бе омодагии тасдиқшуда гузошта намешаванд.
READINESS_GATED_STATUSES: frozenset[str] = frozenset({HandoverStatus.READY})

#: Ҳолати шартнома, ки объектро «фурӯхташуда» мешуморад.
ACTIVE_CONTRACT_STATUSES: frozenset[str] = frozenset(
    {
        CustomerContractStatus.SIGNED,
        CustomerContractStatus.ACTIVE,
        CustomerContractStatus.COMPLETED,
    }
)

#: Ҳолати ``FileObject``, ки файлро воқеан боршуда мешуморад.
READY_FILE_STATUSES: frozenset[str] = frozenset({"ready", "uploaded"})

_ZERO = Decimal("0")


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def handover_queryset():
    """Queryset-и пурра — ҳамаи сервисҳо ва view-ҳо ҳаминро истифода мебаранд."""
    return PropertyHandover.objects.select_related(
        "customer",
        "customer__contact",
        "property",
        "property__unit",
        "property__project",
    )


def check_tenant(company, obj, *, label: str) -> None:
    if obj is None:
        return
    if getattr(obj, "company_id", None) != company.pk:
        raise err.CustomerWrongTenant(details={label: str(getattr(obj, "pk", ""))})


def resolve_policy(company) -> dict[str, Any]:
    """Сиёсати супоридани ширкат: сатри tenant → пешфарзи ``settings``.

    Сатр ИХТИЁРӢ аст (ниг. ``PortalHandoverPolicy``), бинобар ин ҳеҷ
    migration-и маълумот барои tenant-ҳои мавҷуда лозим намешавад.
    """
    row = PortalHandoverPolicy.objects.for_company(company).first()
    if row is not None:
        return {
            "payment_policy": row.payment_policy,
            "progress_threshold_percent": int(row.progress_threshold_percent),
            "require_contract_documents": bool(row.require_contract_documents),
            "block_on_open_defects": bool(row.block_on_open_defects),
            "auto_start_warranty": bool(row.auto_start_warranty),
            "warranty_months": int(row.warranty_months),
            "warranty_type": row.warranty_type,
            "warranty_terms": row.warranty_terms or "",
            "source": "company",
        }
    default_policy = str(
        getattr(settings, "PORTAL_HANDOVER_PAYMENT_POLICY", HandoverPaymentPolicy.NO_OVERDUE)
    )
    if default_policy not in HandoverPaymentPolicy.values:  # pragma: no cover — танзимоти вайрон
        default_policy = HandoverPaymentPolicy.NO_OVERDUE
    # ``getattr`` бо пешфарзи ошкор: ``config/settings/base.py`` дар ин мавҷ ба
    # агенти дигар тааллуқ дорад ва эълони нав ҷои худро он ҷо надорад. Сиёсати
    # tenant (``PortalHandoverPolicy``) роҳи асосии танзим аст; ин ҷо танҳо
    # пешфарзи насб мемонад.
    warranty_type = str(getattr(settings, "PORTAL_WARRANTY_TYPE", WarrantyType.OTHER))
    if warranty_type not in WarrantyType.values:  # pragma: no cover — танзимоти вайрон
        warranty_type = WarrantyType.OTHER
    return {
        "payment_policy": default_policy,
        "progress_threshold_percent": int(
            getattr(settings, "PORTAL_HANDOVER_PROGRESS_THRESHOLD", 100)
        ),
        "require_contract_documents": True,
        "block_on_open_defects": True,
        "auto_start_warranty": bool(getattr(settings, "PORTAL_WARRANTY_AUTO_START", True)),
        "warranty_months": max(1, int(getattr(settings, "PORTAL_WARRANTY_MONTHS", 24))),
        "warranty_type": warranty_type,
        "warranty_terms": str(getattr(settings, "PORTAL_WARRANTY_TERMS", "")),
        "source": "settings",
    }


def published_progress_percent(link: CustomerProperty) -> Decimal | None:
    """Фоизи НАШРШУДАи сохтмон барои ин объект (ё ``None``).

    *** ЧАРО МАҲЗ НАШРШУДА, НА ҶАМЪБАСТИ ЗИНДА ***

    Ҷамъбасти зинда (``construction.services_rollup``) маълумоти ДОХИЛист:
    он ҳар рӯз тағйир меёбад ва ҳеҷ кас онро тасдиқ накардааст. Агар дарвозаи
    супоридан ба он такя мекард, объект метавонист субҳ «омода» ва бегоҳ
    «омода не» шавад — бидуни ҳеҷ қарори инсонӣ. Фоизи НАШРШУДА бошад
    қарори ошкори корманд аст (``services_progress.publish``) ва маҳз ҳамон
    рақамро муштарӣ дар кабинети худ мебинад: як манбаи ҳақиқат барои ҳарду
    тараф.
    """
    from .services_progress import customer_publications_for_property

    publication = (
        customer_publications_for_property(link).order_by("-as_of_date", "-published_at").first()
    )
    if publication is None:
        return None
    snapshot = publication.published_snapshot or {}
    raw = snapshot.get("building_percent") or snapshot.get("percent")
    if raw in (None, ""):
        return None
    try:
        return Decimal(str(raw))
    except (InvalidOperation, ValueError):  # pragma: no cover — snapshot-и вайрон
        return None


def _blocker(code: str, message: str, **extra: Any) -> dict[str, Any]:
    row: dict[str, Any] = {"code": code, "message": message}
    row.update(extra)
    return row


# =============================================================================
# Омодагӣ (§63)
# =============================================================================
def evaluate_handover_readiness(link: CustomerProperty) -> dict[str, Any]:
    """Панҷ дарвозаи омодагӣ — натиҷа ``{ready, blockers, warnings}``.

    Ҳар blocker ``{"code", "message"}`` дорад: код барои клиент (тарҷума ва
    амали пешниҳодшаванда), матн барои корманд. Рӯйхат ҲАМЕША пурра ҳисоб
    мешавад — «аввалин хато»-ро баргардонидан маънои онро дошт, ки корманд
    панҷ бор муроҷиат мекард, то панҷ сабабро бифаҳмад.
    """
    company = link.company
    policy = resolve_policy(company)
    blockers: list[dict[str, Any]] = []
    warnings: list[dict[str, Any]] = []

    # --- 1. Шартномаи фаъол ---------------------------------------------------
    contract = (
        CustomerContract.objects.for_company_id(company.pk)
        .filter(
            customer_id=link.customer_id,
            property=link,
            status__in=sorted(ACTIVE_CONTRACT_STATUSES),
        )
        .order_by("-created_at")
        .first()
    )
    if contract is None:
        blockers.append(_blocker("contract_missing", "Шартномаи имзошудаи фаъол ёфт нашуд."))

    # --- 2. Сиёсати пардохт ---------------------------------------------------
    from .services_payment import customer_balance

    balance = customer_balance(link.customer, property=link)
    outstanding = Decimal(str(balance.get("outstanding") or _ZERO))
    overdue = Decimal(str(balance.get("overdue") or _ZERO))
    payment_policy = policy["payment_policy"]
    if payment_policy == HandoverPaymentPolicy.FULLY_PAID and outstanding > _ZERO:
        blockers.append(
            _blocker(
                "payment_outstanding",
                "Тибқи сиёсати ширкат объект танҳо пас аз пардохти пурра супорида мешавад.",
            )
        )
    elif payment_policy == HandoverPaymentPolicy.NO_OVERDUE and overdue > _ZERO:
        blockers.append(_blocker("payment_overdue", "Қисти муҳлаташ гузашта мавҷуд аст."))
    elif payment_policy == HandoverPaymentPolicy.NONE and outstanding > _ZERO:
        # Огоҳӣ, на blocker: ширкат ошкоро гуфтааст, ки қарз ба супоридан
        # халал намерасонад — вале корманд бояд инро БИНАД.
        warnings.append(
            _blocker("payment_outstanding", "Қарзи кушода ҳаст, вале сиёсат онро намебандад.")
        )
    elif payment_policy == HandoverPaymentPolicy.NO_OVERDUE and outstanding > _ZERO:
        warnings.append(
            _blocker("payment_outstanding", "Қарзи оянда ҳаст, вале муҳлат ҳанӯз нагузаштааст.")
        )

    # --- 3. Омодагии сохтмон --------------------------------------------------
    threshold = Decimal(str(policy["progress_threshold_percent"]))
    percent = published_progress_percent(link)
    if percent is None:
        blockers.append(
            _blocker(
                "construction_not_ready",
                "Пешрафти нашршудаи сохтмон барои ин объект вуҷуд надорад.",
                required_percent=str(threshold),
            )
        )
    elif percent < threshold:
        blockers.append(
            _blocker(
                "construction_not_ready",
                "Фоизи нашршудаи сохтмон аз ҳадди талабшуда камтар аст.",
                required_percent=str(threshold),
                current_percent=str(percent),
            )
        )

    # --- 4. Ҳуҷҷатҳои ҲАТМӢ ---------------------------------------------------
    #
    # 【ЧАРО МАҲЗ ҲОЛАТИ ФАЙЛ】``CustomerContractDocument`` бе ``file`` вуҷуд
    # дошта наметавонад (FK-и ҳатмӣ), бинобар ин «сатр ҳаст = ҳуҷҷат ҳаст»
    # санҷиши бемаъно мебуд. Ҳолати ВОҚЕИИ пуррагӣ ҳолати худи файл аст:
    # сатри ``pending`` маънои presign-и оғозшуда, вале боркунии нотамомро
    # дорад — маҳз ҳамон ҳолате, ки корманд онро «ҳуҷҷат ҳаст» мешуморад.
    if policy["require_contract_documents"]:
        required_documents = CustomerContractDocument.objects.for_company_id(company.pk).filter(
            customer_id=link.customer_id,
            visibility=DocumentVisibility.CUSTOMER_REQUIRED,
        )
        if contract is not None:
            required_documents = required_documents.filter(contract=contract)
        missing = [
            row
            for row in required_documents.select_related("file")
            if row.file is None or row.file.status not in READY_FILE_STATUSES
        ]
        if missing:
            blockers.append(
                _blocker(
                    "documents_missing",
                    "Ҳуҷҷатҳои ҳатмии шартнома пурра бор карда нашудаанд.",
                    count=len(missing),
                )
            )

    # --- 5. Нуқсҳои кушода ----------------------------------------------------
    if policy["block_on_open_defects"]:
        open_defects = HandoverDefect.objects.for_company_id(company.pk).filter(
            handover__property=link,
            handover__status__in=sorted(ACTIVE_HANDOVER_STATUSES),
            status_cache__in=sorted(OPEN_HANDOVER_DEFECT_STATUSES),
        )
        count = open_defects.count()
        if count:
            blockers.append(
                _blocker("open_defects", "Нуқсҳои бартарафнашуда мавҷуданд.", count=count)
            )

    return {"ready": not blockers, "blockers": blockers, "warnings": warnings, "policy": policy}


def refresh_readiness(handover: PropertyHandover, *, actor=None) -> dict[str, Any]:
    """Омодагиро аз нав ҳисоб мекунад ва snapshot-ро менависад."""
    result = evaluate_handover_readiness(handover.property)
    handover.blockers_snapshot = result["blockers"]
    handover.readiness_checked_at = timezone.now()
    handover.updated_by = actor or handover.updated_by
    handover.save(
        update_fields=["blockers_snapshot", "readiness_checked_at", "updated_by", "updated_at"]
    )
    return result


# =============================================================================
# Сохтан
# =============================================================================
def create_handover(
    *,
    company,
    property: CustomerProperty,
    actor=None,
    note: str = "",
    request: Any = None,
) -> PropertyHandover:
    """Раванди супоридани нав — ҳамеша дар ``not_ready``.

    ``status`` параметр НЕСТ: раванд наметавонад «аллакай омода» таваллуд
    шавад, вагарна дарвозаи §63 як роҳи гардиш мегирифт (ҳамон қарори
    ``construction.services_defect.create_defect``).
    """
    from apps.procurement.models_foundation import DocumentType
    from apps.procurement.services_sequences import allocate_number

    check_tenant(company, property, label="property_id")
    customer = property.customer
    check_tenant(company, customer, label="customer_id")

    if property.status == PropertyLinkStatus.CANCELLED:
        raise err.ValidationError(
            "Алоқаи бекоршуда супорида намешавад.",
            details={"property_id": str(property.pk), "status": property.status},
        )

    existing = (
        PropertyHandover.objects.for_company_id(company.pk)
        .filter(property=property, status__in=sorted(ACTIVE_HANDOVER_STATUSES))
        .first()
    )
    if existing is not None:
        raise err.Conflict(
            "Барои ин объект аллакай раванди фаъоли супоридан вуҷуд дорад.",
            details={"handover_id": str(existing.pk), "status": existing.status},
        )

    with transaction.atomic():
        number = allocate_number(company, DocumentType.HANDOVER)
        handover = PropertyHandover.objects.create(
            company=company,
            customer=customer,
            property=property,
            handover_number=number,
            status=HandoverStatus.NOT_READY,
            note=note,
            created_by=actor,
            updated_by=actor,
        )

    audit.record(
        f"{ENTITY_TYPE}.created",
        company=company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=handover.pk,
        entity_label=str(handover),
        new_values={"status": handover.status, "property_id": str(property.pk)},
        severity="notice",
        request=request,
    )
    return handover


# =============================================================================
# Гузариш
# =============================================================================
def _event_payload(handover: PropertyHandover) -> dict[str, Any]:
    """Payload — ТАНҲО ID ва ҳолати сервер (ниг. ``events.py``)."""
    return {
        "handover_id": str(handover.pk),
        "customer_id": str(handover.customer_id),
        "property_id": str(handover.property_id),
        "status": handover.status,
    }


def _announce(handover: PropertyHandover, event: str, extra: dict[str, Any] | None = None) -> None:
    payload = _event_payload(handover)
    if extra:
        payload.update(extra)
    notifications.broadcast_after_commit(handover.company_id, event, payload)
    notifications.notify_customer(
        customer=handover.customer,
        event=event,
        data=payload,
        dedupe_key=f"{event}:{handover.pk}:{handover.status}",
    )


def transition_handover(
    *,
    handover: PropertyHandover,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    request: Any = None,
) -> PropertyHandover:
    """Ҳолати раванди супоридан — тибқи матритса, зери қулфи сатр."""
    if to_status not in HandoverStatus.values:
        raise err.ValidationError(
            "Ҳолати супоридан номаълум аст.",
            details={"to_status": to_status, "allowed": list(HandoverStatus.values)},
        )
    if to_status in DEDICATED_TARGETS:
        raise err.HandoverTransitionInvalid(
            "Ин ҳолат танҳо тавассути endpoint-и махсус гузошта мешавад.",
            details={"to_status": to_status, "reason": "dedicated_endpoint_required"},
        )

    readiness: dict[str, Any] | None = None
    with transaction.atomic():
        locked = lock_and_check(
            PropertyHandover,
            pk=handover.pk,
            company=handover.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        from_status = locked.status
        allowed = TRANSITIONS.get(from_status, set()) - DEDICATED_TARGETS
        if to_status not in allowed:
            raise err.HandoverTransitionInvalid(
                details={
                    "from_status": from_status,
                    "to_status": to_status,
                    "allowed": sorted(allowed),
                },
            )
        clean_reason = (reason or "").strip()
        if to_status in REASON_REQUIRED_STATUSES and not clean_reason:
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
            )

        # Дарвозаи §63 — ``ready`` танҳо бо омодагии ТАСДИҚШУДА.
        if to_status in READINESS_GATED_STATUSES:
            readiness = evaluate_handover_readiness(locked.property)
            locked.blockers_snapshot = readiness["blockers"]
            locked.readiness_checked_at = timezone.now()
            if not readiness["ready"]:
                # *** ЧАРО SNAPSHOT ҲАНГОМИ РАД САБТ НАМЕШАВАД ***
                # Мо дар дохили ``transaction.atomic()`` ҳастем ва истисно
                # ҳамаи навиштаҳои ҳамин блокро БЕКОР мекунад — сабти
                # «нимкора» танҳо иллюзияи устуворӣ медод. Барои сабти
                # ҳақиқӣ endpoint-и ҷудогонаи ``readiness/`` ҳаст
                # (``refresh_readiness``), ки берун аз ҳар транзаксия кор
                # мекунад ва маҳз онро интерфейс пеш аз ``ready`` даъват
                # мекунад.
                raise err.HandoverNotReady(
                    details={
                        "blockers": readiness["blockers"],
                        "warnings": readiness["warnings"],
                    },
                )

        now = timezone.now()
        updates = ["status", "updated_by", "row_version", "updated_at"]
        locked.status = to_status
        locked.updated_by = actor
        if readiness is not None:
            updates.extend(["blockers_snapshot", "readiness_checked_at"])
        if to_status == HandoverStatus.COMPLETED:
            locked.completed_at = now
            updates.append("completed_at")
        if to_status == HandoverStatus.CANCELLED:
            locked.cancel_reason = clean_reason[:255]
            updates.append("cancel_reason")
        locked.bump_version()
        locked.save(update_fields=updates)

        if to_status == HandoverStatus.READY:
            _announce(locked, events.HANDOVER_READY)
        if to_status == HandoverStatus.COMPLETED:
            _sync_property_status(locked, actor=actor)
            _start_warranty(locked, actor=actor, request=request)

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


def _sync_property_status(handover: PropertyHandover, *, actor=None) -> None:
    """Алоқаи объектро ба ``handed_over`` мебарад — BEST-EFFORT.

    Матритсаи ``services_property`` ҳамон роҳро талаб мекунад
    (``active → handover_pending → handed_over``), бинобар ин ду қадам иҷро
    мешавад. Нокомии он санади супоридани анҷомёфтаро БЕКОР намекунад:
    ҳолати алоқа проексияи қулай аст, на манбаи ҳақиқати супоридан.
    """
    from . import services_property

    link = handover.property
    try:
        if link.status == PropertyLinkStatus.ACTIVE:
            link = services_property.transition_property(
                link=link,
                to_status=PropertyLinkStatus.HANDOVER_PENDING,
                expected_version=link.row_version,
                actor=actor,
            )
        if link.status == PropertyLinkStatus.HANDOVER_PENDING:
            services_property.transition_property(
                link=link,
                to_status=PropertyLinkStatus.HANDED_OVER,
                expected_version=link.row_version,
                actor=actor,
            )
    except err.AppError:  # pragma: no cover — ҳолати ғайримунтазираи алоқа
        log.warning(
            "portal_handover_property_sync_failed",
            extra={"handover_id": str(handover.pk)},
        )


def _start_warranty(handover: PropertyHandover, *, actor=None, request: Any = None) -> None:
    """Давраи кафолатро пас аз анҷоми супоридан оғоз мекунад — BEST-EFFORT.

    *** ЧАРО МАҲЗ ``completed``, НА ``accepted`` ***

    ``accepted`` маънои «ду тараф тугмаро пахш карданд»-ро дорад; санади хотима
    (калид, ҳисобкунакҳо, ҳуҷҷатҳо) баъд аз он меояд. Мӯҳлати кафолат аз рӯзи
    ВОҚЕИИ супоридани калид ҳисоб мешавад, ва маҳз ``completed`` ҳамон рӯз аст —
    ҳамон нуқтае, ки ``_sync_property_status`` алоқаро ``handed_over`` мекунад
    ва ``services_warranty.create_request`` маҳз ҳамин ҳолатро талаб мекунад.

    *** ЧАРО BEST-EFFORT ***

    Ҳамон сабаби ``_sync_property_status``: санади супоридани АНҶОМЁФТА далели
    ҳуқуқист ва набояд аз нокомии сатри кафолат бекор шавад. Хато дар log
    мемонад ва корманд давраро аз ``/customers/warranty-periods/`` дастӣ месозад.
    """
    from . import services_warranty

    try:
        services_warranty.start_period_for_handover(handover, actor=actor, request=request)
    except err.AppError:  # pragma: no cover — сиёсати вайрони tenant
        log.warning(
            "portal_handover_warranty_start_failed",
            extra={"handover_id": str(handover.pk)},
        )


# =============================================================================
# Вохӯрӣ
# =============================================================================
def schedule_appointment(
    *,
    handover: PropertyHandover,
    scheduled_at,
    expected_version: int,
    location: str = "",
    staff=None,
    note: str = "",
    actor=None,
    request: Any = None,
) -> HandoverAppointment:
    """Вохӯрии супоридан — сатри нав + гузариш ба ``scheduled``.

    Вохӯрии қаблӣ ``rescheduled`` мешавад, на нест — ниг.
    docstring-и ``HandoverAppointment``.
    """
    if scheduled_at is None:
        raise err.ValidationError(
            "Санаи вохӯрӣ ҳатмист.",
            details=[
                {"field": "scheduled_at", "code": "required", "message": "Санаро интихоб кунед."}
            ],
        )
    if timezone.is_naive(scheduled_at):  # pragma: no cover — serializer инро намедиҳад
        raise err.ValidationError(
            "Санаи вохӯрӣ бояд минтақаи вақт дошта бошад.",
            details=[{"field": "scheduled_at", "code": "invalid", "message": "TZ ҳатмист."}],
        )
    if scheduled_at <= timezone.now():
        raise err.ValidationError(
            "Санаи вохӯрӣ бояд дар оянда бошад.",
            details=[
                {"field": "scheduled_at", "code": "invalid", "message": "Санаи гузашта қабул нест."}
            ],
        )

    with transaction.atomic():
        locked = lock_and_check(
            PropertyHandover,
            pk=handover.pk,
            company=handover.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        from_status = locked.status
        if from_status not in {HandoverStatus.READY, HandoverStatus.SCHEDULED}:
            raise err.HandoverTransitionInvalid(
                "Вохӯрӣ танҳо барои объекти омода таъин мешавад.",
                details={"from_status": from_status, "to_status": HandoverStatus.SCHEDULED},
            )
        if staff is not None:
            check_tenant(locked.company, getattr(staff, "company", None), label="staff_id")

        HandoverAppointment.objects.for_company_id(locked.company_id).filter(
            handover=locked,
            status__in=[
                HandoverAppointmentStatus.PROPOSED,
                HandoverAppointmentStatus.CONFIRMED,
            ],
        ).update(status=HandoverAppointmentStatus.RESCHEDULED, updated_at=timezone.now())

        appointment = HandoverAppointment.objects.create(
            company=locked.company,
            handover=locked,
            scheduled_at=scheduled_at,
            location=(location or "")[:255],
            staff=staff,
            status=HandoverAppointmentStatus.CONFIRMED,
            note=(note or "")[:500],
            created_by=actor,
            updated_by=actor,
        )

        locked.status = HandoverStatus.SCHEDULED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

        _announce(
            locked,
            events.HANDOVER_SCHEDULED,
            {"scheduled_date": scheduled_at.date().isoformat()},
        )

    audit.record(
        f"{ENTITY_TYPE}.scheduled",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"status": from_status},
        new_values={"status": locked.status, "appointment_id": str(appointment.pk)},
        severity="notice",
        request=request,
    )
    return appointment


# =============================================================================
# Рӯйхати санҷиш
# =============================================================================
def build_checklist(
    *,
    handover: PropertyHandover,
    template: HandoverChecklistTemplate | None = None,
    actor=None,
) -> HandoverChecklist:
    """Рӯйхати санҷишро аз шаблон НУСХА мебардорад (як бор).

    Такрор сатри мавҷударо бармегардонад, на дуюмро месозад: ``OneToOne``
    аллакай инро дар база кафолат медиҳад ва хатои ``IntegrityError``
    барои амали бетараф ҷавоби бад аст.
    """
    existing = (
        HandoverChecklist.objects.for_company_id(handover.company_id)
        .filter(handover=handover)
        .first()
    )
    if existing is not None:
        return existing

    if template is None:
        template = (
            HandoverChecklistTemplate.objects.for_company_id(handover.company_id)
            .filter(is_active=True, is_default=True)
            .first()
        )
    check_tenant(handover.company, template, label="template_id")

    with transaction.atomic():
        checklist = HandoverChecklist.objects.create(
            company=handover.company,
            handover=handover,
            template=template,
            template_name=getattr(template, "name", ""),
            created_by=actor,
            updated_by=actor,
        )
        if template is not None:
            rows = template.items.filter(deleted_at__isnull=True).order_by(
                "sort_order", "created_at"
            )
            for row in rows:
                HandoverChecklistItem.objects.create(
                    company=handover.company,
                    checklist=checklist,
                    key=row.key,
                    title=row.title,
                    sort_order=row.sort_order,
                    requires_reading=row.requires_reading,
                    created_by=actor,
                    updated_by=actor,
                )
    return checklist


def set_checklist_result(
    *,
    item: HandoverChecklistItem,
    result: str,
    reading_value: str = "",
    note: str = "",
    actor=None,
    request: Any = None,
) -> HandoverChecklistItem:
    """Натиҷаи як сатри санҷишро мегузорад."""
    if result not in HandoverChecklistItemResult.values:
        raise err.ValidationError(
            "Натиҷаи санҷиш номаълум аст.",
            details={"result": result, "allowed": list(HandoverChecklistItemResult.values)},
        )
    clean_reading = (reading_value or "").strip()[:64]
    if item.requires_reading and result == HandoverChecklistItemResult.OK and not clean_reading:
        raise err.ValidationError(
            "Барои ин сатр нишондоди ҳисобкунак ҳатмист.",
            details=[
                {
                    "field": "reading_value",
                    "code": "required",
                    "message": "Нишондодро нависед.",
                }
            ],
        )

    item.result = result
    item.reading_value = clean_reading
    item.note = (note or "").strip()[:500]
    item.checked_by = actor
    item.checked_at = timezone.now()
    item.updated_by = actor
    item.bump_version()
    item.save(
        update_fields=[
            "result",
            "reading_value",
            "note",
            "checked_by",
            "checked_at",
            "updated_by",
            "row_version",
            "updated_at",
        ]
    )
    audit.record(
        "handover_checklist_item.checked",
        company=item.company,
        actor=actor,
        entity_type="handover_checklist_item",
        entity_id=item.pk,
        entity_label=str(item),
        new_values={"result": result},
        request=request,
    )
    return item


# =============================================================================
# Нуқс — пул ба Phase 5
# =============================================================================
def resolve_unit_location(company, *, project, unit):
    """``ConstructionLocation(kind="unit")``-и ҳамин квартираро меёбад ё месозад.

    *** ЧАРО СОХТА МЕШАВАД, НА ХАТО ДОДА ***

    Варианти дигар ин буд: агар ҷойгиршавӣ набошад, ``ConstructionLocationInvalid``
    диҳем ва корманд онро дастӣ созад. Он рад шуд: ``ConstructionLocation``
    сатри СОФИ техникист (лоиҳа + навъ + FK), маънои тиҷоратӣ надорад ва
    ҳеҷ қарори инсониро талаб намекунад. Маҷбур кардани корманд ба сохтани он
    маънои онро дошт, ки санҷиши супоридан дар нимаи роҳ бо хатои номафҳум
    меистад.

    ``get_or_create``-и оддӣ кофист: ``uq``-и ҷудогона ин ҷо нест, бинобар ин
    дар ҳолати race ду сатри якхела пайдо шуда метавонад — вале ҳарду ба
    ҳамон квартира ишора мекунанд ва ҳеҷ маънои дугона намедиҳанд.
    """
    from apps.construction.models import ConstructionLocation

    existing = (
        ConstructionLocation.objects.for_company(company)
        .filter(project=project, kind=ConstructionLocation.Kind.UNIT, unit=unit)
        .first()
    )
    if existing is not None:
        return existing
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.UNIT,
        unit=unit,
        label=str(getattr(unit, "number", "") or ""),
    )


def add_defect(
    *,
    handover: PropertyHandover,
    title: str,
    description: str = "",
    checklist_item: HandoverChecklistItem | None = None,
    reported_by_kind: str = HandoverDefectReporter.STAFF,
    severity: str = "medium",
    actor=None,
    request: Any = None,
) -> HandoverDefect:
    """Нуқси ВОҚЕИИ Phase 5 месозад ва проексияи бехатарро нигоҳ медорад."""
    from apps.construction.services_defect import create_defect

    if reported_by_kind not in HandoverDefectReporter.values:
        raise err.ValidationError(
            "Навъи хабардиҳанда номаълум аст.",
            details={
                "reported_by_kind": reported_by_kind,
                "allowed": list(HandoverDefectReporter.values),
            },
        )
    clean_title = (title or "").strip()[:255]
    if not clean_title:
        raise err.ValidationError(
            "Сарлавҳаи нуқс ҳатмист.",
            details=[{"field": "title", "code": "required", "message": "Сарлавҳаро нависед."}],
        )
    check_tenant(handover.company, checklist_item, label="checklist_item_id")

    link = handover.property
    company = handover.company
    with transaction.atomic():
        location = resolve_unit_location(company, project=link.project, unit=link.unit)
        source = create_defect(
            company=company,
            project=link.project,
            location=location,
            title=clean_title,
            description=description,
            severity=severity,
            actor=actor,
            request=request,
        )
        row = HandoverDefect.objects.create(
            company=company,
            handover=handover,
            checklist_item=checklist_item,
            construction_defect=source,
            title=clean_title,
            description=description,
            reported_by_kind=reported_by_kind,
            status_cache=source.status,
            created_by=actor,
            updated_by=actor,
        )

    audit.record(
        f"{DEFECT_ENTITY_TYPE}.created",
        company=company,
        actor=actor,
        entity_type=DEFECT_ENTITY_TYPE,
        entity_id=row.pk,
        entity_label=str(row),
        new_values={
            "handover_id": str(handover.pk),
            "construction_defect_id": str(source.pk),
            "reported_by_kind": reported_by_kind,
        },
        severity="notice",
        request=request,
    )
    return row


def sync_defect_status(row: HandoverDefect) -> HandoverDefect:
    """Кэши ҳолатро аз нуқси воқеӣ нав мекунад — ЯГОНА нависандаи кэш."""
    source = row.construction_defect
    if source is None:
        return row
    changed = row.status_cache != source.status
    row.status_cache = source.status
    resolved_at = getattr(source, "verified_at", None) or getattr(source, "resolved_at", None)
    if row.resolved_at != resolved_at:
        row.resolved_at = resolved_at
        changed = True
    if changed:
        row.save(update_fields=["status_cache", "resolved_at", "updated_at"])
    return row


def sync_handover_defects(handover: PropertyHandover) -> int:
    """Ҳамаи кэшҳои як раванд — барои ``retrieve`` ва dashboard."""
    rows = (
        HandoverDefect.objects.for_company_id(handover.company_id)
        .select_related("construction_defect")
        .filter(handover=handover)
    )
    count = 0
    for row in rows:
        sync_defect_status(row)
        count += 1
    return count


# =============================================================================
# Ҳуҷҷат
# =============================================================================
def add_document(
    *,
    handover: PropertyHandover,
    file,
    document_type: str = HandoverDocumentType.OTHER,
    visibility: str = DocumentVisibility.INTERNAL,
    title: str = "",
    actor=None,
    request: Any = None,
) -> HandoverDocument:
    """Ҳуҷҷати санадро васл мекунад."""
    if document_type not in HandoverDocumentType.values:
        raise err.ValidationError(
            "Навъи ҳуҷҷати супоридан номаълум аст.",
            details={
                "document_type": document_type,
                "allowed": list(HandoverDocumentType.values),
            },
        )
    if visibility not in DocumentVisibility.values:
        raise err.ValidationError(
            "Дараҷаи намоиши ҳуҷҷат номаълум аст.",
            details={"visibility": visibility, "allowed": list(DocumentVisibility.values)},
        )
    check_tenant(handover.company, file, label="file_id")

    row = HandoverDocument.objects.create(
        company=handover.company,
        handover=handover,
        file=file,
        document_type=document_type,
        visibility=visibility,
        title=(title or "")[:255],
        created_by=actor,
        updated_by=actor,
    )
    if row.is_customer_visible:
        notifications.notify_customer(
            customer=handover.customer,
            event=events.DOCUMENT_AVAILABLE,
            data={
                "handover_id": str(handover.pk),
                "document_kind": document_type,
                "customer_id": str(handover.customer_id),
            },
            dedupe_key=f"{events.DOCUMENT_AVAILABLE}:handover:{row.pk}",
        )
    audit.record(
        "handover_document.attached",
        company=handover.company,
        actor=actor,
        entity_type="handover_document",
        entity_id=row.pk,
        entity_label=str(row),
        new_values={"document_type": document_type, "visibility": visibility},
        request=request,
    )
    return row


# =============================================================================
# Қабул
# =============================================================================
def accept_handover(
    *,
    handover: PropertyHandover,
    expected_version: int,
    side: str,
    actor=None,
    signed_document=None,
    note: str = "",
    request: Any = None,
) -> PropertyHandover:
    """Тасдиқи як тарафро сабт мекунад; ду тараф → ``accepted``.

    ``side`` — ``customer`` ё ``staff``. Такрори ҳамон тараф
    ``CUSTOMER_HANDOVER_ALREADY_ACCEPTED`` (409) медиҳад — сабаб дар
    docstring-и модул.
    """
    if side not in {HandoverDefectReporter.CUSTOMER, HandoverDefectReporter.STAFF}:
        raise err.ValidationError(
            "Тарафи қабул номаълум аст.",
            details={
                "side": side,
                "allowed": [HandoverDefectReporter.CUSTOMER, HandoverDefectReporter.STAFF],
            },
        )
    check_tenant(handover.company, signed_document, label="signed_document_id")

    with transaction.atomic():
        locked = lock_and_check(
            PropertyHandover,
            pk=handover.pk,
            company=handover.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        from_status = locked.status
        if from_status in {HandoverStatus.ACCEPTED, HandoverStatus.COMPLETED}:
            raise err.CustomerHandoverAlreadyAccepted(
                details={
                    "handover_id": str(locked.pk),
                    "status": from_status,
                    "accepted_at": locked.accepted_at.isoformat() if locked.accepted_at else None,
                }
            )
        if from_status != HandoverStatus.READY_FOR_ACCEPTANCE:
            raise err.HandoverTransitionInvalid(
                "Қабул танҳо аз ҳолати «омода барои қабул» имконпазир аст.",
                details={
                    "from_status": from_status,
                    "to_status": HandoverStatus.ACCEPTED,
                    "allowed": [HandoverStatus.READY_FOR_ACCEPTANCE],
                },
            )

        acceptance, _created = HandoverAcceptance.objects.get_or_create(
            company=locked.company,
            handover=locked,
            defaults={"created_by": actor, "updated_by": actor},
        )
        now = timezone.now()
        if side == HandoverDefectReporter.CUSTOMER:
            if acceptance.accepted_by_customer:
                raise err.CustomerHandoverAlreadyAccepted(
                    details={
                        "handover_id": str(locked.pk),
                        "side": side,
                        "accepted_at": (
                            acceptance.accepted_by_customer_at.isoformat()
                            if acceptance.accepted_by_customer_at
                            else None
                        ),
                    }
                )
            acceptance.accepted_by_customer = True
            acceptance.accepted_by_customer_at = now
            acceptance.accepted_by_customer_user = actor
        else:
            if acceptance.accepted_by_staff:
                raise err.CustomerHandoverAlreadyAccepted(
                    details={
                        "handover_id": str(locked.pk),
                        "side": side,
                        "accepted_at": (
                            acceptance.accepted_by_staff_at.isoformat()
                            if acceptance.accepted_by_staff_at
                            else None
                        ),
                    }
                )
            acceptance.accepted_by_staff = True
            acceptance.accepted_by_staff_at = now
            acceptance.accepted_by_staff_user = actor
        if signed_document is not None:
            acceptance.signed_document = signed_document
        if note:
            acceptance.note = note[:500]
        acceptance.updated_by = actor
        acceptance.bump_version()
        acceptance.save()

        if acceptance.is_complete:
            locked.status = HandoverStatus.ACCEPTED
            locked.accepted_at = now
            locked.updated_by = actor
            locked.bump_version()
            locked.save(
                update_fields=[
                    "status",
                    "accepted_at",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
        else:
            # Версия ҳамоно ҳаракат мекунад: тарафи дуюм бояд маълумоти
            # НАВро хонад, вагарна `expected_version`-и кӯҳна тасодуфан
            # мегузашт.
            locked.updated_by = actor
            locked.bump_version()
            locked.save(update_fields=["updated_by", "row_version", "updated_at"])

    audit.record(
        f"{ENTITY_TYPE}.accepted",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"status": from_status},
        new_values={"status": locked.status, "side": side},
        severity="notice",
        request=request,
    )
    return locked


# =============================================================================
# Хониши муштарӣ
# =============================================================================
def customer_handovers(customer: CustomerProfile):
    """Равандҳое, ки МАҲЗ ин муштарӣ мебинад."""
    return handover_queryset().for_company_id(customer.company_id).filter(customer=customer)


def handover_summary(handover: PropertyHandover) -> dict[str, Any]:
    """Ҷамъбасти БЕХАТАР барои портал ва dashboard (§75).

    Ҳеҷ ``note``, ҳеҷ масъул, ҳеҷ маълумоти дохилӣ. ``blockers`` танҳо
    ҳамчун ШУМОРА меравад: матни blocker барои корманд навишта шудааст ва
    метавонад ҷузъиёти дохилӣ (масалан «нуқси кушода: 3») дошта бошад.
    """
    appointment = (
        HandoverAppointment.objects.for_company_id(handover.company_id)
        .filter(
            handover=handover,
            status__in=[
                HandoverAppointmentStatus.PROPOSED,
                HandoverAppointmentStatus.CONFIRMED,
            ],
        )
        .order_by("scheduled_at")
        .first()
    )
    blockers = handover.blockers_snapshot or []
    return {
        "id": handover.id,
        "handover_number": handover.handover_number,
        "status": handover.status,
        "readiness": not blockers and handover.readiness_checked_at is not None,
        "blockers_count": len(blockers),
        "appointment": (
            {
                "id": appointment.id,
                "scheduled_at": appointment.scheduled_at,
                "location": appointment.location,
                "status": appointment.status,
            }
            if appointment is not None
            else None
        ),
        "accepted_at": handover.accepted_at,
        "completed_at": handover.completed_at,
    }


__all__ = [
    "ACTIVE_CONTRACT_STATUSES",
    "DEDICATED_TARGETS",
    "DEFECT_ENTITY_TYPE",
    "ENTITY_TYPE",
    "READINESS_GATED_STATUSES",
    "REASON_REQUIRED_STATUSES",
    "TRANSITIONS",
    "accept_handover",
    "add_defect",
    "add_document",
    "build_checklist",
    "check_tenant",
    "create_handover",
    "customer_handovers",
    "evaluate_handover_readiness",
    "handover_queryset",
    "handover_summary",
    "published_progress_percent",
    "refresh_readiness",
    "resolve_policy",
    "resolve_unit_location",
    "schedule_appointment",
    "set_checklist_result",
    "sync_defect_status",
    "sync_handover_defects",
    "transition_handover",
]
