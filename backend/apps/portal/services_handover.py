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
from django.db.models import Q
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
    HandoverChecklistTemplateItem,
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
#: Slug-и audit барои сиёсати супоридани ширкат (``PortalHandoverPolicy``).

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

#: Ҳолатҳое, ки дарвозаи «нуқси кушода»-ро мегузаранд.
#:
#: 【ЧАРО ТАНҲО ИН ЯК ДАРВОЗА, НА ҲАМАИ ``evaluate_handover_readiness``】
#: ``ready_for_acceptance`` дар МИЁНАИ ҷараён меистад: дарвозаи пурраи §63
#: (шартнома, қарз, фоизи сохтмон, ҳуҷҷатҳо) аллакай ҳангоми ``ready``
#: гузашта буд. Такрори пурраи он маънои онро дошт, ки қисти нави
#: муҳлатгузашта раванди дар санҷиш бударо мебаст — сиёсате, ки ҳеҷ кас
#: эълон накардааст. Нуқс бошад маҳз дар ҳамин марҳила пайдо мешавад
#: (``POST defects/`` ҳолати супоридро тағйир НАМЕДИҲАД), бинобар ин танҳо
#: ҳамон як дарвоза ин ҷо такрор мешавад.
#:
#: 【ЧАРО ҲАРДУ РОҲ】``inspection_in_progress`` ва ``awaiting_resolution``
#: ҳарду ба ҲАМОН ҳолат мебаранд. Бастани танҳо якеаш роҳи дуюмро ба сӯрохи
#: хомӯш табдил медод.
DEFECT_GATED_STATUSES: frozenset[str] = frozenset({HandoverStatus.READY_FOR_ACCEPTANCE})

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


POLICY_ENTITY_TYPE = "portal_handover_policy"


def materialize_policy(company, *, actor=None) -> PortalHandoverPolicy:
    """Сатри сиёсати ширкатро бармегардонад ва дар аввалин муроҷиат МЕСОЗАД.

    *** ЧАРО САТР ДАР ХОНИШ СОХТА МЕШАВАД ***

    ``PortalHandoverPolicy`` то ин мавҷ ҳеҷ endpoint надошт: ширкат сиёсати
    ТИҶОРАТии худро танҳо аз Django admin ё seed иваз карда метавонист. Дар
    натиҷа ширкате, ки модули WBS-и сохтмонро истифода намебарад, ҳеҷ гоҳ
    фоизи НАШРШУДА надошт, ҳадди пешфарзи 100 ҳеҷ гоҳ иҷро намешуд ва
    ``construction_not_ready`` абадӣ мемонд — яъне ҳеҷ объект супорида
    намешуд. Роҳи ҳал endpoint аст, вале ``PATCH`` ба сатре лозим аст, ки
    ``id`` ва ``row_version`` дошта бошад (қулфи оптимистӣ). Аз ин рӯ
    ``GET`` сатрро lazily месозад — ҳамон намунаи
    ``ProcurementSettingsViewSet.list``.

    *** ЧАРО ПЕШФАРЗҲО АЗ ``resolve_policy``, НА АЗ ХУДИ МОДЕЛ ***

    Пешфарзи майдонҳои модел ва ``settings.PORTAL_HANDOVER_*`` метавонанд
    ФАРҚ кунанд (насби мушаххас ``PORTAL_HANDOVER_PROGRESS_THRESHOLD``-ро
    иваз карда метавонад). Агар сатр бо пешфарзи МОДЕЛ сохта мешуд, худи
    КУШОДАНИ саҳифа рафтори дарвозаро хомӯшона тағйир медод. Сатр ин ҷо
    моддисозии ҳамон сиёсатест, ки АЛЛАКАЙ амал мекард: пас аз сохтан
    ``evaluate_handover_readiness`` айнан ҳамон ҷавобро медиҳад.
    """
    effective = resolve_policy(company)
    row, _created = PortalHandoverPolicy.objects.get_or_create(
        company=company,
        defaults={
            "payment_policy": effective["payment_policy"],
            "progress_threshold_percent": effective["progress_threshold_percent"],
            "require_contract_documents": effective["require_contract_documents"],
            "block_on_open_defects": effective["block_on_open_defects"],
            "auto_start_warranty": effective["auto_start_warranty"],
            "warranty_months": effective["warranty_months"],
            "warranty_type": effective["warranty_type"],
            "warranty_terms": effective["warranty_terms"],
            "created_by": actor,
            "updated_by": actor,
        },
    )
    return row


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


def open_defect_blocker(link: CustomerProperty, policy: dict[str, Any]) -> dict[str, Any] | None:
    """Дарвозаи «нуқси кушода» — ЯК татбиқ барои ҳар се ҷои даъват.

    *** ЧАРО ИН АЗ ``evaluate_handover_readiness`` БАРОВАРДА ШУД ***

    Сиёсати ``block_on_open_defects`` то ин ислоҳ ТАНҲО дар дохили
    ``evaluate_handover_readiness`` санҷида мешуд, ва он танҳо дарвозаи
    ВОРУДи ҷараёнро мебаст (``… → ready``). Дар натиҷа маҳсулот ҳамзамон ду
    гапи ба ҳам зидро мегуфт: ``readiness/`` ``open_defects``-ро нишон медод,
    вале ``transition → ready_for_acceptance`` ҳамон лаҳза 200 мегирифт —
    яъне сиёсат ОҒОЗи супоридани объектро мебаст ва АНҶОМи онро не, ки маънои
    баръакс дорад.

    Такрори ин пурсиш дар ду ҷои дигар маънои се манбаи ҳақиқатро дошт;
    бинобар ин он ин ҷо ЯК ҷо мемонад ва ҳамон шакли ``_blocker``-ро
    бармегардонад, то харитаи хатои UI ЯГОНА бошад.
    """
    if not policy["block_on_open_defects"]:
        return None
    # *** ЧАРО ДАРВОЗА ҲОЛАТИ ЗИНДА МЕХОНАД, НА ``status_cache`` ***
    #
    # ``status_cache`` қасдан вуҷуд дорад ва барои рӯйхати МУШТАРӢ дуруст аст
    # (ниг. docstring-и ``models_handover``): он JOIN-и ҳар дархостро ба
    # ``construction_defect`` бартараф мекунад, то хатои scope-и Phase 5
    # фавран ба портал нарасад.
    #
    # Вале кэшро танҳо ``sync_handover_defects`` менависад, ва он аз
    # ``GET /defects/`` даъват мешавад — на аз ``readiness``. Дар натиҷа
    # корманд нуқсро дар модули сохтмон ҳал мекард, омодагиро мепурсид ва
    # ҳамоно «баста» мегирифт, то даме ки ТАСОДУФАН tab-и нуқсҳоро мекушод.
    # Санҷиши зинда: `readiness → ['open_defects']`, сипас `GET /defects/`
    # (`resolved`), сипас ҳамон `readiness → []`.
    #
    # Дарвоза аз рӯйхати намоиш фарқ мекунад: он ҷавоби ҲА/НЕ медиҳад, ки
    # гузаришро мебандад, ва ҷавоби кӯҳна ду ҳақиқати ба ҳам зидро месозад.
    # Бинобар ин ин ҷо ҳолати ЗИНДА хонда мешавад; кэш барои намоиш даст
    # нахӯрдааст. Дархост тарафи КОРМАНД аст ва аллакай бо ``company``
    # маҳдуд шудааст, пас асоси «кэш JOIN-ро бартараф мекунад» ин ҷо амал
    # намекунад.
    open_statuses = sorted(OPEN_HANDOVER_DEFECT_STATUSES)
    rows = HandoverDefect.objects.for_company_id(link.company_id).filter(
        handover__property=link,
        handover__status__in=sorted(ACTIVE_HANDOVER_STATUSES),
    )
    count = rows.filter(
        # Нуқсе, ки ҷуфти воқеии Phase 5 дорад — ҳолати ЗИНДА;
        # нуқси бе ҷуфт (масалан аз муштарӣ) — кэши худаш ягона манбаъ аст.
        Q(construction_defect__isnull=False, construction_defect__status__in=open_statuses)
        | Q(construction_defect__isnull=True, status_cache__in=open_statuses)
    ).count()
    if not count:
        return None
    return _blocker("open_defects", "Нуқсҳои бартарафнашуда мавҷуданд.", count=count)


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
    #
    # 【ЧАРО ҲАДДИ 0 ДАРВОЗАРО ХОМӮШ МЕКУНАД】Ҳар чор дарвозаи дигар калиди
    # ОШКОРИ хомӯшкунӣ доранд (``payment_policy=none``,
    # ``require_contract_documents=False``, ``block_on_open_defects=False``) —
    # ин ЯГОНА дарвозае буд, ки надошт. Оқибаташ дар ширкати воқеӣ дида шуд:
    # ширкате, ки модули WBS-и сохтмонро истифода намебарад, ҳеҷ гоҳ нашри
    # пешрафт надорад, ``percent is None`` мешавад ва шохаи «нашр нест» ҳадди
    # сиёсатро УМУМАН намепурсид — яъне ҳадро ба 0 фуровардан ҳам кӯмак
    # намекард ва ҳеҷ объект ҳеҷ гоҳ супорида намешуд.
    #
    # Ҳадди 0 маънои «ман аз сохтмон ҳеҷ фоиз талаб намекунам»-ро дорад ва
    # ҳамин тавр ҳам хонда мешавад. Барои сатрҳои мавҷуда ин рафторро танҳо
    # дар ҳамон ҳолати вайрон (нашр нест) тағйир медиҳад: ҳадди 0 бо нашри
    # мавҷуд аллакай ҳеҷ гоҳ намебаст (``percent < 0`` ғайриимкон аст).
    threshold = Decimal(str(policy["progress_threshold_percent"]))
    if threshold > _ZERO:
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
    defect_blocker = open_defect_blocker(link, policy)
    if defect_blocker is not None:
        blockers.append(defect_blocker)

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

        # Дарвозаи нуқс — ниг. ``DEFECT_GATED_STATUSES``.
        if to_status in DEFECT_GATED_STATUSES:
            defect_blocker = open_defect_blocker(locked.property, resolve_policy(locked.company))
            if defect_blocker is not None:
                raise err.HandoverNotReady(
                    details={"blockers": [defect_blocker], "warnings": []},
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
# Шаблони рӯйхати санҷиш
# =============================================================================
#
# *** ЧАРО ИН БАХШ УМУМАН ПАЙДО ШУД ***
#
# ``HandoverChecklistTemplate`` аз рӯзи сохта шуданаш ТАНҲО аз ``seed_portal``
# сохта мешуд: на endpoint, на UI. Оқибаташ дар ширкати воқеӣ дида шуд —
# ``POST /customers/handovers/{id}/checklist/`` бо 201 ҷавоб медод ва рӯйхати
# ХОЛӢ месохт, зеро ҳеҷ шаблоне барои нусхабардорӣ набуд. Санҷиши супоридан
# маънои худро гум мекард: нуқс аз куҷо ёфта мешавад, агар ҳеҷ банде барои
# санҷидан набошад?
#
# *** ЧАРО МУҲАРРИКИ НАВ СОХТА НАШУД ***
#
# Семантикаи snapshot АЛЛАКАЙ дар сатҳи додаҳо буд: ``build_checklist``
# бандҳоро ба ``HandoverChecklistItem`` НУСХА мебардорад ва
# ``HandoverChecklist`` майдонҳои ``template``/``template_name``-ро нигоҳ
# медорад. Камбудӣ на дар муҳаррик, балки дар НАБУДАНИ дарвозаи идора буд.
# Ин бахш маҳз ҳамон дарвозаро мекушояд ва ба ҳамон ``build_checklist``
# мерасонад — ҳеҷ роҳи дуюми сохтани рӯйхат пайдо намешавад.

#: Slug-и audit.
TEMPLATE_ENTITY_TYPE = "handover_checklist_template"
TEMPLATE_ITEM_ENTITY_TYPE = "handover_checklist_template_item"

#: Ҳолати шаблон нисбат ба ЯК раванди супоридан.
#:
#: 【ЧАРО СЕ ҲОЛАТ, НА РӮЙХАТИ ХОЛӢ】«Шаблон нест» ва «шаблон ҳаст, вале банд
#: надорад» ду камбудии ГУНОГУНанд ва ду амали гуногун мехоҳанд: аввалӣ —
#: «шаблон созед», дуюмӣ — «ба шаблон банд илова кунед». Рӯйхати холии
#: хомӯшона ҳарду сабабро пинҳон мекард — маҳз ҳамин чиз камбудии аслиро
#: чанд моҳ ноаён нигоҳ дошт.
TEMPLATE_STATE_MISSING = "missing"
TEMPLATE_STATE_EMPTY = "empty"
TEMPLATE_STATE_READY = "ready"


def template_queryset():
    """Queryset-и пурраи шаблон — view ва сервисҳо ҳаминро истифода мебаранд."""
    return HandoverChecklistTemplate.objects.select_related("project")


def template_item_queryset():
    """Queryset-и бандҳои шаблон (ҳамеша бо шаблони худ)."""
    return HandoverChecklistTemplateItem.objects.select_related("template")


def template_items(template: HandoverChecklistTemplate):
    """Бандҳои ЗИНДАи шаблон бо тартиби ягона.

    Ҳамон тартиб дар рӯйхати идора ва дар ``build_checklist`` истифода
    мешавад — вагарна reorder дар экран кор мекард, вале дар рӯйхати воқеии
    супоридан не.
    """
    return template.items.filter(deleted_at__isnull=True).order_by("sort_order", "created_at")


def resolve_template(handover: PropertyHandover) -> HandoverChecklistTemplate | None:
    """Шаблони ФАЪОЛи пешфарз барои ҳамин раванди супоридан.

    Тартиб: пешфарзи ЛОИҲА → пешфарзи ШИРКАТ → ҳеҷ.

    【ЧАРО ЛОИҲА АВВАЛ】Ширкате, ки ҳам манзили оддӣ ва ҳам маркази савдо
    месозад, як рӯйхати ягонаи санҷиш дошта наметавонад. Доираи лоиҳа маҳз
    ҳамин ҳолатро мебандад, вале ширкатҳои якнавъро маҷбур намекунад: агар
    лоиҳа шаблони худро надошта бошад, шаблони умумиишкатӣ кор мекунад.
    """
    project_id = getattr(handover.property, "project_id", None)
    base = (
        template_queryset()
        .for_company_id(handover.company_id)
        .filter(is_active=True, is_default=True)
    )
    if project_id is not None:
        scoped = base.filter(project_id=project_id).first()
        if scoped is not None:
            return scoped
    return base.filter(project__isnull=True).first()


def pending_template_state(
    handover: PropertyHandover,
) -> tuple[HandoverChecklistTemplate | None, str]:
    """Ҳолати шаблон ПЕШ аз он ки рӯйхат сохта шавад."""
    template = resolve_template(handover)
    if template is None:
        return None, TEMPLATE_STATE_MISSING
    if not template_items(template).exists():
        return template, TEMPLATE_STATE_EMPTY
    return template, TEMPLATE_STATE_READY


def checklist_template_state(checklist: HandoverChecklist) -> str:
    """Ҳолати шаблон барои рӯйхати АЛЛАКАЙ сохташуда.

    Санҷиш ба ``template_name`` такя мекунад, на ба ``template_id``: FK
    ``SET_NULL`` аст ва шаблони нестшуда сатри кӯҳнаро ба «шаблон набуд»
    табдил медод — ҳол он ки он вақт шаблон БУД ва номаш дар snapshot мондааст.
    """
    if not checklist.template_name and checklist.template_id is None:
        return TEMPLATE_STATE_MISSING
    if not checklist.items.filter(deleted_at__isnull=True).exists():
        return TEMPLATE_STATE_EMPTY
    return TEMPLATE_STATE_READY


def _template_scope_conflict(
    *, company, project, exclude_pk=None
) -> HandoverChecklistTemplate | None:
    """Шаблони пешфарзи ҲАМОН доира (агар бошад)."""
    rows = (
        HandoverChecklistTemplate.objects.for_company(company)
        .filter(is_default=True)
        .select_for_update()
    )
    rows = rows.filter(project__isnull=True) if project is None else rows.filter(project=project)
    if exclude_pk is not None:
        rows = rows.exclude(pk=exclude_pk)
    return rows.order_by().first()


def _demote_scope_default(*, company, project, exclude_pk=None, actor=None) -> None:
    """Пешфарзи қаблии ҲАМОН доираро паст мекунад.

    【ЧАРО ХОМӮШОНА, НА ХАТО】Дар база constraint-и «як пешфарз ба як доира»
    ҳаст ва бе ин қадам ҳар «инро пешфарз кун» ба ``IntegrityError`` — яъне
    500 — мебурд. Барои корбар «пешфарзро иваз кардан» ЯК амал аст, на ду.
    """
    previous = _template_scope_conflict(company=company, project=project, exclude_pk=exclude_pk)
    if previous is None:
        return
    previous.is_default = False
    previous.updated_by = actor
    previous.bump_version()
    previous.save(update_fields=["is_default", "updated_by", "row_version", "updated_at"])


def assert_template_code_free(*, company, code: str, exclude_pk=None) -> None:
    """``code`` дар доираи ШИРКАТ ягона аст — санҷиши ПЕШАКӢ.

    【ЧАРО ШИРКАТ, НА ЛОИҲА】``code`` шиносаи МОШИНӢ аст (воридот, экспорт,
    ҳисобот). Агар ду лоиҳа ҳар яке ``standard``-и худро дошта бошанд, ҳар
    ҳавола ба ``standard`` номуайян мешуд. Ном (``name``) барои одам аст ва
    ҳеҷ маҳдудияте надорад.

    Constraint-и база шарти ``deleted_at`` дорад, бинобар ин DRF онро худаш
    ба validator табдил намедиҳад — санҷиш ошкоро ин ҷо меистад, вагарна
    такрор ба ``IntegrityError`` (500) мебурд.
    """
    rows = HandoverChecklistTemplate.objects.for_company(company).filter(code=code)
    if exclude_pk is not None:
        rows = rows.exclude(pk=exclude_pk)
    if rows.exists():
        raise err.ValidationError(
            "Ин рамз аллакай дар ширкат истифода мешавад.",
            details=[{"field": "code", "code": "duplicate", "message": "Рамзи дигар нависед."}],
        )


def create_template(
    *,
    company,
    name: str,
    code: str,
    description: str = "",
    project=None,
    is_default: bool = False,
    is_active: bool = True,
    actor=None,
    request: Any = None,
) -> HandoverChecklistTemplate:
    """Шаблони нав. ``is_default`` пешфарзи қаблии ҳамон доираро паст мекунад."""
    check_tenant(company, project, label="project")
    with transaction.atomic():
        assert_template_code_free(company=company, code=code)
        if is_default:
            _demote_scope_default(company=company, project=project, actor=actor)
        template = HandoverChecklistTemplate.objects.create(
            company=company,
            name=name,
            code=code,
            description=description,
            project=project,
            is_default=is_default,
            is_active=is_active,
            created_by=actor,
            updated_by=actor,
        )
    audit.record(
        f"{TEMPLATE_ENTITY_TYPE}.created",
        company=company,
        actor=actor,
        entity_type=TEMPLATE_ENTITY_TYPE,
        entity_id=template.pk,
        entity_label=str(template),
        # 【ЧАРО ``template_code``, НА ``code``】``mask_sensitive`` калиди
        # ``code``-ро секрет мешуморад ва дар журнали аудит ``***`` менавишт —
        # яъне «кадом шаблон сохта шуд» дар таърих гум мешуд.
        new_values={
            "template_code": code,
            "is_default": is_default,
            "project": str(project.pk) if project else None,
        },
        severity="notice",
        request=request,
    )
    return template


def update_template(
    *,
    template: HandoverChecklistTemplate,
    expected_version: int,
    changes: dict[str, Any],
    actor=None,
    request: Any = None,
) -> HandoverChecklistTemplate:
    """Таҳрири шаблон — version дар ДОХИЛи қулф санҷида мешавад."""
    with transaction.atomic():
        locked = lock_and_check(
            HandoverChecklistTemplate,
            pk=template.pk,
            company=template.company,
            expected_version=expected_version,
            entity_type=TEMPLATE_ENTITY_TYPE,
        )
        before = {
            "name": locked.name,
            "template_code": locked.code,
            "is_default": locked.is_default,
            "is_active": locked.is_active,
            "project": str(locked.project_id) if locked.project_id else None,
        }
        if "code" in changes and changes["code"] != locked.code:
            assert_template_code_free(
                company=locked.company, code=changes["code"], exclude_pk=locked.pk
            )
        if "project" in changes:
            check_tenant(locked.company, changes["project"], label="project")

        target_project = changes.get("project", locked.project)
        target_default = changes.get("is_default", locked.is_default)
        target_active = changes.get("is_active", locked.is_active)
        # Шаблони ХОМӮШ пешфарз буда наметавонад: он гоҳ ҷои пешфарз банд
        # мемонад, вале ``resolve_template`` (``is_active=True``) онро
        # намеёбад — яъне ширкат бе пешфарз мемонад ва сабабашро намебинад.
        if target_default and not target_active:
            raise err.ValidationError(
                "Шаблони ғайрифаъол пешфарз шуда наметавонад.",
                details=[
                    {
                        "field": "is_default",
                        "code": "inactive_default",
                        "message": "Аввал шаблонро фаъол кунед.",
                    }
                ],
            )
        if target_default:
            _demote_scope_default(
                company=locked.company,
                project=target_project,
                exclude_pk=locked.pk,
                actor=actor,
            )

        fields: list[str] = []
        for name, value in changes.items():
            setattr(locked, name, value)
            fields.append(name)
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=[*fields, "updated_by", "row_version", "updated_at"])

    audit.record(
        f"{TEMPLATE_ENTITY_TYPE}.updated",
        company=locked.company,
        actor=actor,
        entity_type=TEMPLATE_ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values=before,
        new_values={
            "name": locked.name,
            "template_code": locked.code,
            "is_default": locked.is_default,
            "is_active": locked.is_active,
        },
        request=request,
    )
    return template_queryset().get(pk=locked.pk)


def archive_template(
    *,
    template: HandoverChecklistTemplate,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> HandoverChecklistTemplate:
    """Шаблонро ба бойгонӣ мебарад — аз интихоби ХУДКОР мебарояд.

    Бойгонӣ ``is_default``-ро низ пок мекунад: вагарна ҷои пешфарзи доира
    банд мемонд ва шаблони нав пешфарз шуда наметавонист, ҳол он ки шаблони
    бойгонишуда ҳеҷ гоҳ интихоб намешавад.

    Ҳамон қарордоди ``BuildingViewSet.archive``: ``archived_at`` + байрақи
    фаъолият дар ЯК транзаксия, version ҳатмӣ.
    """
    with transaction.atomic():
        locked = lock_and_check(
            HandoverChecklistTemplate,
            pk=template.pk,
            company=template.company,
            expected_version=expected_version,
            entity_type=TEMPLATE_ENTITY_TYPE,
        )
        if locked.archived_at is not None:
            raise err.ValidationError(
                "Шаблон аллакай дар бойгонӣ аст.",
                details={"reason": "already_archived", "template": str(locked.pk)},
            )
        locked.archived_at = timezone.now()
        locked.is_active = False
        locked.is_default = False
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=[
                "archived_at",
                "is_active",
                "is_default",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
    audit.record(
        f"{TEMPLATE_ENTITY_TYPE}.archived",
        company=locked.company,
        actor=actor,
        entity_type=TEMPLATE_ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        severity="warning",
        request=request,
    )
    return template_queryset().get(pk=locked.pk)


def restore_template(
    *,
    template: HandoverChecklistTemplate,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> HandoverChecklistTemplate:
    """Шаблонро аз бойгонӣ бармегардонад — ФАЪОЛ, вале НЕ пешфарз.

    Пешфарз барқарор НАМЕШАВАД: дар байни бойгонӣ ва баргардонидан шаблони
    дигар пешфарз шуда метавонист ва баргардонидани хомӯшона онро мешикаст.
    Пешфарз қарори ОШКОРи корбар аст (``PATCH is_default``).
    """
    with transaction.atomic():
        locked = lock_and_check(
            HandoverChecklistTemplate,
            pk=template.pk,
            company=template.company,
            expected_version=expected_version,
            entity_type=TEMPLATE_ENTITY_TYPE,
        )
        if locked.archived_at is None:
            raise err.ValidationError(
                "Шаблон дар бойгонӣ нест.",
                details={"reason": "not_archived", "template": str(locked.pk)},
            )
        locked.archived_at = None
        locked.is_active = True
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["archived_at", "is_active", "updated_by", "row_version", "updated_at"]
        )
    audit.record(
        f"{TEMPLATE_ENTITY_TYPE}.restored",
        company=locked.company,
        actor=actor,
        entity_type=TEMPLATE_ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        severity="notice",
        request=request,
    )
    return template_queryset().get(pk=locked.pk)


def delete_template(
    *,
    template: HandoverChecklistTemplate,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> None:
    """Нест кардани шаблон — шаблони ПЕШФАРЗ рад мешавад.

    *** ЧАРО МАҲЗ ``is_default`` ***

    Дар ин модел «системавӣ» майдони алоҳида надорад ва дошта наметавонад:
    ҳар шаблон ба ШИРКАТ тааллуқ дорад (``TenantOwnedModel``), сатри ҷаҳонӣ
    вуҷуд надорад. Шаблони пешфарз бошад маҳз ҳамонест, ки ``resolve_template``
    ба ҳар супоридани НАВ медиҳад — нест кардани он айнан ҳамон камбудиеро
    бармегардонад, ки ин мавҷ мебандад (рӯйхати холӣ дар ҳар супоридани нав).
    Бинобар ин нест кардан РАД мешавад ва корбар аввал бояд ошкоро пешфарзро
    иваз кунад (``PATCH is_default=false`` ё пешфарз кардани шаблони дигар).
    Барои «дигар истифода намешавад» роҳи дуруст БОЙГОНӢ аст, на нестшавӣ.
    """
    with transaction.atomic():
        locked = lock_and_check(
            HandoverChecklistTemplate,
            pk=template.pk,
            company=template.company,
            expected_version=expected_version,
            entity_type=TEMPLATE_ENTITY_TYPE,
        )
        if locked.is_default:
            # ``Conflict`` (409), на коди НАВ: реестри хатоҳо се ҷой дорад
            # (backend + i18n + types) ва барои як қоидаи ҳолатӣ кушодани
            # ҳар се фоида надошт. Сабаб дар ``details.reason`` мемонад ва
            # UI матни худро аз ҳамон мегирад.
            raise err.Conflict(
                "Шаблони пешфарз нест карда намешавад.",
                details={
                    "reason": "default_template_protected",
                    "template": str(locked.pk),
                    "hint": "Аввал шаблони дигарро пешфарз кунед ё инро ба бойгонӣ баред.",
                },
            )
        locked.soft_delete(by=actor)
    audit.record(
        f"{TEMPLATE_ENTITY_TYPE}.deleted",
        company=locked.company,
        actor=actor,
        entity_type=TEMPLATE_ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        severity="warning",
        request=request,
    )


def assert_item_key_free(*, template: HandoverChecklistTemplate, key: str, exclude_pk=None) -> None:
    """``key`` дар доираи ЯК шаблон ягона аст (constraint-и база)."""
    rows = template.items.filter(deleted_at__isnull=True, key=key)
    if exclude_pk is not None:
        rows = rows.exclude(pk=exclude_pk)
    if rows.exists():
        raise err.ValidationError(
            "Ин калид дар шаблон аллакай ҳаст.",
            details=[{"field": "key", "code": "duplicate", "message": "Калиди дигар нависед."}],
        )


def add_template_item(
    *,
    template: HandoverChecklistTemplate,
    key: str,
    title: str,
    sort_order: int | None = None,
    requires_reading: bool = False,
    actor=None,
    request: Any = None,
) -> HandoverChecklistTemplateItem:
    """Банди нав. Бе ``sort_order`` ба ОХИРи рӯйхат меафтад."""
    with transaction.atomic():
        assert_item_key_free(template=template, key=key)
        if sort_order is None:
            last = template_items(template).order_by("-sort_order").first()
            sort_order = (last.sort_order + 1) if last is not None else 1
        row = HandoverChecklistTemplateItem.objects.create(
            company=template.company,
            template=template,
            key=key,
            title=title,
            sort_order=sort_order,
            requires_reading=requires_reading,
            created_by=actor,
            updated_by=actor,
        )
    audit.record(
        f"{TEMPLATE_ITEM_ENTITY_TYPE}.created",
        company=template.company,
        actor=actor,
        entity_type=TEMPLATE_ITEM_ENTITY_TYPE,
        entity_id=row.pk,
        entity_label=str(row),
        new_values={"key": key, "title": title, "sort_order": sort_order},
        request=request,
    )
    return row


def update_template_item(
    *,
    item: HandoverChecklistTemplateItem,
    expected_version: int,
    changes: dict[str, Any],
    actor=None,
    request: Any = None,
) -> HandoverChecklistTemplateItem:
    """Таҳрири банд — version дар дохили қулф."""
    with transaction.atomic():
        locked = lock_and_check(
            HandoverChecklistTemplateItem,
            pk=item.pk,
            company=item.company,
            expected_version=expected_version,
            entity_type=TEMPLATE_ITEM_ENTITY_TYPE,
        )
        before = {"key": locked.key, "title": locked.title, "sort_order": locked.sort_order}
        if "key" in changes and changes["key"] != locked.key:
            assert_item_key_free(template=locked.template, key=changes["key"], exclude_pk=locked.pk)
        fields: list[str] = []
        for name, value in changes.items():
            setattr(locked, name, value)
            fields.append(name)
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=[*fields, "updated_by", "row_version", "updated_at"])
    audit.record(
        f"{TEMPLATE_ITEM_ENTITY_TYPE}.updated",
        company=locked.company,
        actor=actor,
        entity_type=TEMPLATE_ITEM_ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values=before,
        new_values={"key": locked.key, "title": locked.title, "sort_order": locked.sort_order},
        request=request,
    )
    return template_item_queryset().get(pk=locked.pk)


def delete_template_item(
    *,
    item: HandoverChecklistTemplateItem,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> None:
    """Банди шаблонро нест мекунад (soft-delete).

    Рӯйхатҳои АЛЛАКАЙ сохташуда даст намерасанд — онҳо нусхаи ҷудогонаанд
    (ниг. ``build_checklist``). Маҳз ҳамин чиз ин амалро бехатар мекунад.
    """
    with transaction.atomic():
        locked = lock_and_check(
            HandoverChecklistTemplateItem,
            pk=item.pk,
            company=item.company,
            expected_version=expected_version,
            entity_type=TEMPLATE_ITEM_ENTITY_TYPE,
        )
        locked.soft_delete(by=actor)
    audit.record(
        f"{TEMPLATE_ITEM_ENTITY_TYPE}.deleted",
        company=locked.company,
        actor=actor,
        entity_type=TEMPLATE_ITEM_ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        severity="notice",
        request=request,
    )


def reorder_template_items(
    *,
    template: HandoverChecklistTemplate,
    items: list[dict[str, Any]],
    actor=None,
    request: Any = None,
) -> list[HandoverChecklistTemplateItem]:
    """Тартиби бандҳоро аз нав мегузорад — ҳамон қарордоди ``reorder_floors``.

    Ҳар банд ``expected_version``-и худро дорад: тартиб додани рӯйхате, ки
    дар браузери дигар аллакай тағйир ёфтааст, ба 409 мебарад, на ба «кӣ
    охирин навишт, ҳамон ғолиб».

    Банде, ки ба ин шаблон тааллуқ надорад (аз ҷумла шаблони ширкати дигар),
    ``NotFound`` медиҳад — на 403: мавҷудияти сатр низ маълумот аст.
    """
    item_ids = [row["item"] for row in items]
    if len(item_ids) != len(set(item_ids)):
        raise err.ValidationError(
            "Дар рӯйхати тартиб такрор ҳаст.",
            details={"reason": "duplicate_item"},
        )
    with transaction.atomic():
        rows = {
            row.pk: row
            for row in HandoverChecklistTemplateItem.objects.select_for_update()
            .order_by()
            .filter(company=template.company, template=template, pk__in=item_ids)
        }
        if len(rows) != len(items):
            raise err.NotFound(
                "Банди шаблон ёфт нашуд.",
                details={"reason": "item_not_in_template"},
            )
        for payload in items:
            row = rows[payload["item"]]
            if row.row_version != payload["expected_version"]:
                raise err.StaleVersion(
                    entity_type=TEMPLATE_ITEM_ENTITY_TYPE,
                    entity_id=row.pk,
                    expected=payload["expected_version"],
                    current=row.row_version,
                )
            row.sort_order = payload["sort_order"]
            row.updated_by = actor
            row.bump_version()
            row.save(update_fields=["sort_order", "updated_by", "row_version", "updated_at"])
    audit.record(
        f"{TEMPLATE_ENTITY_TYPE}.items_reordered",
        company=template.company,
        actor=actor,
        entity_type=TEMPLATE_ENTITY_TYPE,
        entity_id=template.pk,
        entity_label=str(template),
        new_values={
            "items": [{"item": str(row["item"]), "sort_order": row["sort_order"]} for row in items]
        },
        severity="notice",
        request=request,
    )
    return list(template_items(template))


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
        # Интихоби ХУДКОР: пешфарзи ЛОИҲА → пешфарзи ШИРКАТ (ниг.
        # ``resolve_template``). Пештар ин ҷо танҳо як филтри ``is_default``-и
        # умумиишкатӣ буд; ҳоло мантиқи интихоб як ҷо мемонад ва ҳам API-и
        # идора, ҳам ин ҷо ҳамон ҷавобро мегиранд.
        template = resolve_template(handover)
    else:
        # Шаблони ОШКОРО фиристодашуда бояд ФАЪОЛ бошад — вагарна «бойгонӣ
        # шаблонро аз кор мебарорад» танҳо барои интихоби худкор рост меомад.
        check_tenant(handover.company, template, label="template_id")
        if not template.is_active:
            raise err.ValidationError(
                "Шаблони ғайрифаъол барои санҷиш истифода намешавад.",
                details=[
                    {
                        "field": "template",
                        "code": "inactive",
                        "message": "Шаблони фаъолро интихоб кунед.",
                    }
                ],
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
            # 【SNAPSHOT】Маҳз ин ҳалқа рӯйхатро аз шаблон ҶУДО мекунад: ҳар
            # банд сатри МУСТАҚИЛ мешавад ва тағйири баъдии шаблон (илова,
            # ҳазф, номи нав, тартиби нав) ба рӯйхати аллакай сохташуда ҳеҷ
            # дахл надорад. ``template_name`` низ маҳз барои ҳамин НУСХА
            # гирифта мешавад, на аз FK хонда мешавад.
            rows = template_items(template)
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

        # *** ЧАРО ДАРВОЗАИ НУҚС ИН ҶО ТАКРОР МЕШАВАД ***
        # Гузариш ба ``ready_for_acceptance`` акнун нуқси кушодаро мебандад,
        # вале нуқс МЕТАВОНАД баъд аз он пайдо шавад: ``add_defect`` ҳолати
        # супоридро тағйир НАМЕДИҲАД (қасдан — қарори «ин нуқс раванди
        # супоридро бармегардонад ё не» аз они корманд аст). Бе ин такрор
        # ҳамон сӯрохи қаблӣ як қадам поинтар мемонд: раванд то нуқс дар
        # ``ready_for_acceptance`` меистод ва калид бо нуқси кушода дода
        # мешуд.
        defect_blocker = open_defect_blocker(locked.property, resolve_policy(locked.company))
        if defect_blocker is not None:
            raise err.HandoverNotReady(
                details={"blockers": [defect_blocker], "warnings": []},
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
    "DEFECT_GATED_STATUSES",
    "ENTITY_TYPE",
    "POLICY_ENTITY_TYPE",
    "READINESS_GATED_STATUSES",
    "REASON_REQUIRED_STATUSES",
    "TEMPLATE_ENTITY_TYPE",
    "TEMPLATE_ITEM_ENTITY_TYPE",
    "TEMPLATE_STATE_EMPTY",
    "TEMPLATE_STATE_MISSING",
    "TEMPLATE_STATE_READY",
    "TRANSITIONS",
    "accept_handover",
    "add_defect",
    "add_document",
    "add_template_item",
    "archive_template",
    "assert_item_key_free",
    "assert_template_code_free",
    "build_checklist",
    "check_tenant",
    "checklist_template_state",
    "create_handover",
    "create_template",
    "customer_handovers",
    "delete_template",
    "delete_template_item",
    "evaluate_handover_readiness",
    "handover_queryset",
    "handover_summary",
    "materialize_policy",
    "open_defect_blocker",
    "pending_template_state",
    "published_progress_percent",
    "refresh_readiness",
    "reorder_template_items",
    "resolve_policy",
    "resolve_template",
    "resolve_unit_location",
    "restore_template",
    "schedule_appointment",
    "set_checklist_result",
    "sync_defect_status",
    "sync_handover_defects",
    "template_item_queryset",
    "template_items",
    "template_queryset",
    "transition_handover",
    "update_template",
    "update_template_item",
]
