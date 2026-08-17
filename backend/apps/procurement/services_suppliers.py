"""Қабати service-и таъминкунандагон (Phase 6.2): код, матритсаи гузариш, PII.

*** ЧАРО МАТРИТСАИ ГУЗАРИШ ДАР ЯК ҶО АСТ ***

Ҳолати таъминкунанда аз чор ҷой тағйир меёбад (submit/approve/suspend/block/
archive) ва агар ҳар action қоидаи худро дошта бошад, ногузир яке аз онҳо
ҳолати манъшударо мегузаронд. ``transition`` нуқтаи ЯГОНАи ҳақиқат аст:
матритса, ҳатмияти reason, флоуи тасдиқ (policy -> ``services_approvals``)
ва audit ҳама дар ҳамин ҷо.

*** PII ***

Рақами ҳисоби бонкӣ аз ин модул ТАНҲО дар шакли маскшуда мебарояд:
``mask_account`` дар audit, дар ``__str__``-и модел ва дар serializer-и оддӣ
истифода мешавад. Ҳеҷ функсияи ин модул рақами пурраро log намекунад.
"""

from __future__ import annotations

import re
from datetime import date
from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.locks import company_number_lock

from . import services_approvals
from .models_foundation import ApprovalDocumentType
from .models_suppliers import Supplier, SupplierContract

#: Slug-и audit барои таъминкунанда.
ENTITY_TYPE = "supplier"

#: Префикс ва пахнои коди таъминкунанда: ``SUP-000001``.
SUPPLIER_CODE_PREFIX = "SUP"
SUPPLIER_CODE_WIDTH = 6

_CODE_RE = re.compile(rf"^{SUPPLIER_CODE_PREFIX}-(\d+)$")

#: Матритсаи гузариши ҳолат. Бойгонӣ танҳо аз ҳолатҳои ҒАЙРИФАЪОЛ (draft/
#: suspended/blocked) иҷозат аст: таъминкунандаи approved аввал бояд боздошта
#: шавад, то ҳуҷҷатҳои кушодааш огоҳона баста шаванд.
TRANSITIONS: dict[str, set[str]] = {
    Supplier.Status.DRAFT: {
        Supplier.Status.PENDING_REVIEW,
        Supplier.Status.BLOCKED,
        Supplier.Status.ARCHIVED,
    },
    Supplier.Status.PENDING_REVIEW: {Supplier.Status.APPROVED, Supplier.Status.BLOCKED},
    Supplier.Status.APPROVED: {Supplier.Status.SUSPENDED, Supplier.Status.BLOCKED},
    Supplier.Status.SUSPENDED: {
        Supplier.Status.APPROVED,
        Supplier.Status.BLOCKED,
        Supplier.Status.ARCHIVED,
    },
    Supplier.Status.BLOCKED: {Supplier.Status.ARCHIVED},
    Supplier.Status.ARCHIVED: set(),
}

#: Ҳолатҳое, ки бе сабаб гузаштан ба онҳо манъ аст — боздошт ва блок изи
#: одилона металабанд, вагарна аудит «кӣ ва чаро»-ро гум мекунад.
REASON_REQUIRED: set[str] = {Supplier.Status.SUSPENDED, Supplier.Status.BLOCKED}


def mask_account(value: str | None) -> str:
    """Рақами ҳисоб дар шакли бехатар: танҳо 4 рақами охир.

    Барои рақами кӯтоҳ (≤4 аломат) ҲЕҶ рақаме намебарояд — «маскинг»-и
    ``12`` ҳамчун ``****12`` худи рақамро медод.
    """
    if not value:
        return ""
    if len(value) <= 4:
        return "****"
    return f"****{value[-4:]}"


# =============================================================================
# Сохтани таъминкунанда
# =============================================================================
def next_supplier_code(company) -> str:
    """Коди навбатӣ: max+1 дар зери қулфи МАСЛИҲАТИИ ширкат.

    【ЧАРО】``all_objects``: коди сатри soft-delete-шуда ҳам банд аст —
    constraint-и ``uq_supplier_company_code`` шарти deleted надорад ва код
    ҳеҷ гоҳ такроран бахшида намешавад. Дар дохили transaction даъват шавад.

    【ЧАРО ҚУЛФИ МАСЛИҲАТӢ】Айнан ҳамон камбудии ``next_worker_number``:
    ``select_for_update()`` сатрҳои МАВҶУДАро қулф мекунад ва вориди НАВРО
    намебандад. Ин ҷо тести ҳамзамонӣ вуҷуд надошт, бинобар ин камбудӣ ноаён
    буд — вале код ҳамон аст ва ҳамон race-ро дорад.
    """
    company_number_lock("procurement.supplier_code", company.pk)
    codes = (
        Supplier.all_objects.for_company(company)
        .order_by()
        .select_for_update()
        .values_list("supplier_code", flat=True)
    )
    last = 0
    for code in codes:
        match = _CODE_RE.match(code)
        if match:
            last = max(last, int(match.group(1)))
    return f"{SUPPLIER_CODE_PREFIX}-{last + 1:0{SUPPLIER_CODE_WIDTH}d}"


def _existing_by_tax_id(company, tax_id: str) -> Supplier | None:
    if not tax_id:
        return None
    return Supplier.objects.for_company(company).filter(tax_id=tax_id).first()


def create_supplier(
    company,
    *,
    actor,
    categories: list | None = None,
    request: Any = None,
    **data: Any,
) -> Supplier:
    """Таъминкунандаи нав бо коди autogen; дубликати РМА -> 409.

    Ду ҳимоя аз дубликат: санҷиши пешакӣ (409-и хушсифат бо ID-и сатри
    мавҷуда) ва constraint-и база — вай ду transaction-и ҳамзамонро, ки ҳарду
    «дубликат нест»-ро диданд, аз ҳам ҷудо мекунад.
    """
    tax_id = (data.get("tax_id") or "").strip()
    data["tax_id"] = tax_id
    existing = _existing_by_tax_id(company, tax_id)
    if existing is not None:
        raise err.SupplierDuplicate(details={"tax_id": tax_id, "supplier_id": str(existing.pk)})

    # Се кӯшиш: ҳарифи ҳамзамон метавонад маҳз ҳамин кодро гирад (дар SQLite
    # қулф no-op аст); ҳар кӯшиш кодро аз нав ҳисоб мекунад.
    for _attempt in range(3):
        try:
            with transaction.atomic():
                supplier = Supplier.objects.create(
                    company=company,
                    supplier_code=next_supplier_code(company),
                    created_by=actor,
                    updated_by=actor,
                    **data,
                )
                if categories:
                    supplier.categories.set(categories)
        except IntegrityError:
            duplicate = _existing_by_tax_id(company, tax_id)
            if duplicate is not None:
                raise err.SupplierDuplicate(
                    details={"tax_id": tax_id, "supplier_id": str(duplicate.pk)}
                ) from None
            continue
        audit.record(
            "supplier.created",
            company=company,
            actor=actor,
            entity_type=ENTITY_TYPE,
            entity_id=supplier.pk,
            entity_label=str(supplier)[:255],
            new_values={"supplier_code": supplier.supplier_code, "status": supplier.status},
            severity="notice",
            request=request,
        )
        return supplier
    raise err.Conflict("Коди таъминкунанда бахшида нашуд — такрор кунед.")


# =============================================================================
# Гузаришҳои ҳолат
# =============================================================================
def transition(
    supplier: Supplier,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request: Any = None,
) -> Supplier:
    """Гузариши ягонаи ҳолат: матритса + reason + тасдиқ + audit.

    ``supplier`` бояд аллакай зери қулф бошад (``locked_instance`` дар view) —
    ин ҷо танҳо мантиқи домен аст, на қулф.
    """
    old_status = supplier.status
    allowed = TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    if new_status in REASON_REQUIRED and not reason.strip():
        raise err.ValidationError(
            "Барои ин гузариш сабаб ҳатмист.",
            details={"to": new_status, "field": "reason"},
        )

    # pending_review -> approved аз занҷири тасдиқ мегузарад, агар сиёсати
    # SUPPLIER мавҷуд бошад; бе сиёсат — тасдиқи мустақим (иҷозати
    # ``procurement.approve``-ро view месанҷад). suspended -> approved
    # РЕАКТИВАТСИЯ аст, на тасдиқи нав — аз занҷир намегузарад.
    if new_status == Supplier.Status.APPROVED and old_status == Supplier.Status.PENDING_REVIEW:
        policy = services_approvals.resolve_policy(
            supplier.company, ApprovalDocumentType.SUPPLIER, Decimal("0")
        )
        if policy is not None:
            services_approvals.decide(
                supplier,
                document_type=ApprovalDocumentType.SUPPLIER,
                approver_membership=membership,
                decision="approved",
                reason=reason,
                request=request,
            )

    supplier.status = new_status
    update_fields = ["status", "updated_by", "row_version", "updated_at"]
    if new_status == Supplier.Status.ARCHIVED:
        supplier.archived_at = timezone.now()
        update_fields.append("archived_at")
    supplier.updated_by = membership.user
    supplier.bump_version()
    supplier.save(update_fields=update_fields)

    audit.record(
        f"supplier.{new_status}",
        company=supplier.company,
        actor=membership.user,
        membership=membership,
        entity_type=ENTITY_TYPE,
        entity_id=supplier.pk,
        entity_label=str(supplier)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return supplier


def archive_supplier(
    supplier: Supplier, *, membership, reason: str = "", request: Any = None
) -> Supplier:
    """Бойгонӣ; шартномаи ФАЪОЛ монеъ аст — аввал он бояд баста шавад."""
    active_contracts = list(
        SupplierContract.objects.for_company(supplier.company)
        .filter(supplier=supplier, status=SupplierContract.Status.ACTIVE)
        .values_list("pk", flat=True)
    )
    if active_contracts:
        raise err.Conflict(
            "Таъминкунанда шартномаи фаъол дорад ва бойгонӣ намешавад.",
            details={"active_contracts": [str(pk) for pk in active_contracts]},
        )
    return transition(
        supplier, Supplier.Status.ARCHIVED, membership=membership, reason=reason, request=request
    )


def check_destroy_allowed(supplier: Supplier) -> None:
    """Ҳазф (soft-delete) танҳо барои сатри «холӣ» — вагарна танҳо бойгонӣ.

    Ҳуҷҷат ё шартномаи мавҷуда маънои изи ҳуқуқӣ дорад; ҳазфи реша он изро
    аз рӯйхатҳо пинҳон мекард.
    """
    if supplier.documents.exists() or supplier.contracts.exists():
        raise err.Conflict(
            "Таъминкунандаи дорои ҳуҷҷат ё шартнома ҳазф намешавад — бойгонӣ кунед.",
            details={"supplier_id": str(supplier.pk)},
        )


def ensure_supplier_usable(supplier: Supplier) -> None:
    """Дарвозаи W3: таъминкунандаи блок/бойгонишуда ҳуҷҷати нав намегирад.

    Ҳоло ягон ҳуҷҷати гардиш ин функсияро даъват намекунад — вай ҚАСДАН дар
    W2 таъриф шудааст, то PR/RFQ/PO дар W3 ҳама аз ЯК дарвоза гузаранд.
    """
    if supplier.status == Supplier.Status.BLOCKED:
        raise err.SupplierBlocked(details={"supplier_id": str(supplier.pk)})
    if supplier.status == Supplier.Status.ARCHIVED:
        raise err.SupplierNotFound(details={"supplier_id": str(supplier.pk)})


# =============================================================================
# Шартнома: expiry
# =============================================================================
def refresh_contract_status(
    contract: SupplierContract, *, today: date | None = None
) -> SupplierContract:
    """``active`` бо ``end_date``-и гузашта -> ``expired`` (идемпотент).

    Сана аз БЕРУН дода мешавад (пешфарз — имрӯз): ҳамон дарси симулятсияи
    соати Phase 5 — service ба соати девор баста намешавад ва тест метавонад
    сарҳадро дақиқ санҷад.
    """
    if today is None:
        today = timezone.localdate()
    if (
        contract.status == SupplierContract.Status.ACTIVE
        and contract.end_date is not None
        and contract.end_date < today
    ):
        contract.status = SupplierContract.Status.EXPIRED
        contract.bump_version()
        contract.save(update_fields=["status", "row_version", "updated_at"])
    return contract
