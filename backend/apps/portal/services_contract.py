"""Қабати service-и шартнома ва ҳуҷҷатҳои муштарӣ (Phase 9.3).

*** СЕ ИНВАРИАНТИ ИН МОДУЛ ***

1. **Шартномаи имзошуда таҳрир НАМЕШАВАД.** ``ensure_contract_editable``
   ягона дарвоза аст ва ҳам сервис, ҳам viewset аз он мегузаранд. Тағйир
   танҳо ``create_version`` (сатри НАВ + ``supersedes``) ё ``addendum``.
2. **Матритсаи гузариш ЯГОНА нуқтаи ҳақиқат аст** (``TRANSITIONS``). Ҳеҷ ҷо
   ``contract.status = ...``-и мустақим берун аз ин модул нест.
3. **Муштарӣ ``draft``/``prepared``-ро НАМЕБИНАД.** Ин на филтри намоиш, балки
   қоидаи домен аст ва ``customer_visible_contracts`` онро дар ЯК ҷо
   мебандад — то viewset-и нав онро фаромӯш карда натавонад.

*** ЧАРО ``signed`` ҲУҶҶАТ ТАЛАБ МЕКУНАД ***

E-signature вуҷуд надорад (ниг. ``models_contract``). Ягона далели воқеии
имзо файли скани санади имзошуда аст. Агар гузариш ба ``signed`` бе файл
иҷозат мешуд, ҳолати ҳуқуқии баландтарини система ба як клики беасос
табдил меёфт.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.approvals import ensure_decision_guards
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check
from apps.procurement import services_sequences
from apps.procurement.models_foundation import DocumentType

from . import events, notifications
from .models_contract import (
    CUSTOMER_VISIBLE_CONTRACT_STATUSES,
    CUSTOMER_VISIBLE_DOCUMENT_VISIBILITIES,
    EDITABLE_CONTRACT_STATUSES,
    LOCKED_CONTRACT_STATUSES,
    ContractApprovalDecision,
    ContractPartyRole,
    CustomerContract,
    CustomerContractApproval,
    CustomerContractDocument,
    CustomerContractParty,
    CustomerContractStatus,
    CustomerContractType,
    CustomerContractVersion,
    CustomerDocumentType,
    DocumentVisibility,
)
from .models_customer import CustomerProfile
from .models_property import CustomerProperty

#: Slug-и audit.
ENTITY_TYPE = "customer_contract"
DOCUMENT_ENTITY_TYPE = "customer_document"

_ZERO = Decimal("0.00")

#: Матритсаи гузариши шартнома — нуқтаи ЯГОНАи ҳақиқат.
#:
#: ``superseded`` дар ҳеҷ рӯйхат НЕСТ: ба он танҳо ``create_version``
#: мегузаронад ва ҳеҷ гоҳ дархости ``transition/``. ``completed`` ва
#: ``cancelled`` ҳолатҳои ХОТИМАанд.
TRANSITIONS: dict[str, set[str]] = {
    CustomerContractStatus.DRAFT: {
        CustomerContractStatus.PREPARED,
        CustomerContractStatus.CANCELLED,
    },
    CustomerContractStatus.PREPARED: {
        CustomerContractStatus.SENT_TO_CUSTOMER,
        CustomerContractStatus.DRAFT,
        CustomerContractStatus.CANCELLED,
    },
    CustomerContractStatus.SENT_TO_CUSTOMER: {
        CustomerContractStatus.AWAITING_SIGNATURE,
        CustomerContractStatus.PREPARED,
        CustomerContractStatus.CANCELLED,
    },
    CustomerContractStatus.AWAITING_SIGNATURE: {
        CustomerContractStatus.SIGNED,
        CustomerContractStatus.SENT_TO_CUSTOMER,
        CustomerContractStatus.CANCELLED,
    },
    CustomerContractStatus.SIGNED: {
        CustomerContractStatus.ACTIVE,
        CustomerContractStatus.CANCELLED,
    },
    CustomerContractStatus.ACTIVE: {
        CustomerContractStatus.COMPLETED,
        CustomerContractStatus.CANCELLED,
    },
    CustomerContractStatus.COMPLETED: set(),
    CustomerContractStatus.CANCELLED: set(),
    CustomerContractStatus.SUPERSEDED: set(),
}

#: Гузаришҳое, ки сабаб ТАЛАБ мекунанд.
REASON_REQUIRED_STATUSES: frozenset[str] = frozenset({CustomerContractStatus.CANCELLED})

#: Майдонҳое, ки нусхаи нави версия аз сатри кӯҳна мегирад.
_COPIED_FIELDS: tuple[str, ...] = (
    "contract_type",
    "currency",
    "contract_value",
    "external_number",
    "effective_date",
    "internal_note",
)

#: Майдонҳое, ки ``create_version`` иваз карда метавонад.
CHANGEABLE_VERSION_FIELDS: frozenset[str] = frozenset(
    {
        "contract_type",
        "currency",
        "contract_value",
        "external_number",
        "effective_date",
        "internal_note",
    }
)


def check_tenant(company, obj, *, label: str) -> None:
    """Ҳар объекти вобаста бояд ҲАМОН tenant-ро дошта бошад.

    Ин санҷиш илова бар ``for_company``-и queryset аст: сервис метавонад
    объектро аз ҷои дигар (task, seed, воридот) гирад, ки дар он ҷо filter-и
    tenant набуд.
    """
    if obj is None:
        return
    if getattr(obj, "company_id", None) != company.pk:
        raise err.CustomerWrongTenant(details={label: str(getattr(obj, "pk", ""))})


# =============================================================================
# Дарвозаҳо
# =============================================================================
def ensure_contract_editable(contract: CustomerContract) -> None:
    """Таҳрири мустақим танҳо дар ``draft``/``prepared``."""
    if contract.status in EDITABLE_CONTRACT_STATUSES:
        return
    if contract.status in LOCKED_CONTRACT_STATUSES:
        raise err.CustomerPlanNotEditable(
            "Шартномаи имзошуда танҳо тавассути версияи нав ё замима тағйир меёбад.",
            details={
                "contract_id": str(contract.pk),
                "status": contract.status,
                "reason": "contract_requires_new_version",
            },
        )
    raise err.CustomerPlanNotEditable(
        "Шартнома дар ин ҳолат таҳрир намешавад.",
        details={
            "contract_id": str(contract.pk),
            "status": contract.status,
            "reason": "contract_not_editable",
        },
    )


def customer_visible_contracts(queryset):
    """Филтри ЯГОНАи сарҳади муштарӣ — ``draft``/``prepared`` вуҷуд надоранд."""
    return queryset.filter(status__in=sorted(CUSTOMER_VISIBLE_CONTRACT_STATUSES))


def customer_visible_documents(queryset):
    """Филтри ЯГОНАи ҳуҷҷат — ``internal`` ба муштарӣ намерасад."""
    return queryset.filter(visibility__in=sorted(CUSTOMER_VISIBLE_DOCUMENT_VISIBILITIES))


# =============================================================================
# Сохтан ва таҳрир
# =============================================================================
def create_contract(
    *,
    company,
    customer: CustomerProfile,
    property: CustomerProperty,
    contract_type: str = CustomerContractType.SALE_CONTRACT,
    contract_value: Decimal | str | int = _ZERO,
    currency: str = "TJS",
    external_number: str = "",
    effective_date=None,
    internal_note: str = "",
    actor=None,
    request: Any = None,
) -> CustomerContract:
    """Шартномаи НАВ дар ҳолати ``draft``.

    ``property`` бояд ба ҲАМОН муштарӣ тааллуқ дошта бошад: бе ин санҷиш
    корманд метавонист шартномаи муштарии A-ро ба квартираи муштарии B
    бандад ва ҳарду дар порталашон ҳамон объектро медиданд.
    """
    check_tenant(company, customer, label="customer_id")
    check_tenant(company, property, label="property_id")
    if property.customer_id != customer.pk:
        raise err.ValidationError(
            "Объекти интихобшуда ба ин муштарӣ тааллуқ надорад.",
            details={"property_id": str(property.pk), "customer_id": str(customer.pk)},
        )
    if contract_type not in CustomerContractType.values:
        raise err.ValidationError(
            "Навъи шартнома номаълум аст.",
            details={"contract_type": contract_type, "allowed": list(CustomerContractType.values)},
        )

    value = to_money(contract_value or _ZERO)
    if value < _ZERO:
        raise err.ValidationError(
            "Маблағи шартнома манфӣ шуда наметавонад.", details={"contract_value": str(value)}
        )

    with transaction.atomic():
        number = services_sequences.allocate_number(company, DocumentType.CUSTOMER_CONTRACT)
        contract = CustomerContract.objects.create(
            company=company,
            customer=customer,
            property=property,
            contract_number=number,
            external_number=(external_number or "").strip()[:64],
            contract_type=contract_type,
            status=CustomerContractStatus.DRAFT,
            currency=currency,
            contract_value=value,
            effective_date=effective_date,
            internal_note=internal_note or "",
            created_by=actor,
            updated_by=actor,
        )
        # Харидори асосӣ ҳамеша тарафи шартнома аст — сатри дастӣ талаб
        # кардан танҳо роҳи фаромӯш кардани он мебуд.
        CustomerContractParty.objects.create(
            company=company,
            contract=contract,
            customer=customer,
            party_role=ContractPartyRole.BUYER,
            created_by=actor,
            updated_by=actor,
        )

    audit.record(
        f"{ENTITY_TYPE}.created",
        company=company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=contract.pk,
        entity_label=str(contract),
        new_values={"contract_type": contract_type, "status": contract.status},
        severity="notice",
        request=request,
    )
    return contract


def add_party(
    *,
    contract: CustomerContract,
    party_role: str,
    customer: CustomerProfile | None = None,
    full_name: str = "",
    note: str = "",
    actor=None,
    request: Any = None,
) -> CustomerContractParty:
    """Тарафи иловагӣ (ҳамхаридор, кафил, намоянда)."""
    ensure_contract_editable(contract)
    if party_role not in ContractPartyRole.values:
        raise err.ValidationError(
            "Нақши тараф номаълум аст.",
            details={"party_role": party_role, "allowed": list(ContractPartyRole.values)},
        )
    check_tenant(contract.company, customer, label="customer_id")
    name = (full_name or "").strip()
    if customer is None and not name:
        raise err.ValidationError(
            "Тараф бояд ё профили муштарӣ, ё ному насаб дошта бошад.",
            details=[{"field": "full_name", "code": "required", "message": "Номро нависед."}],
        )

    party = CustomerContractParty.objects.create(
        company=contract.company,
        contract=contract,
        customer=customer,
        party_role=party_role,
        full_name=name[:255],
        note=(note or "")[:500],
        created_by=actor,
        updated_by=actor,
    )
    audit.record(
        f"{ENTITY_TYPE}.party_added",
        company=contract.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=contract.pk,
        entity_label=str(contract),
        new_values={"party_role": party_role, "has_profile": customer is not None},
        request=request,
    )
    return party


# =============================================================================
# Гузариши ҳолат
# =============================================================================
def _ensure_signature_evidence(contract: CustomerContract) -> None:
    """``signed`` бе санади боркардашуда иҷозат НЕСТ (ниг. docstring-и модул)."""
    has_document = (
        CustomerContractDocument.objects.for_company_id(contract.company_id)
        .filter(contract=contract)
        .exists()
    )
    if not has_document:
        raise err.ValidationError(
            "Барои ҳолати «имзошуда» санади имзошуда бор карда шавад.",
            details={
                "contract_id": str(contract.pk),
                "reason": "signed_document_required",
            },
        )


def _advance_property_link(
    contract: CustomerContract, to_status: str, *, actor=None, request: Any = None
) -> None:
    """Ҳолати алоқаи объектро ҳамроҳи шартнома пеш мебарад.

    *** ЧАРО ИН ФУНКСИЯ ЛОЗИМ ШУД ***

    Матритсаи алоқа занҷири пурра дорад:

        reserved → contract_pending → contracted → active → handover_pending
                 → handed_over

    ``convert_reservation_to_contract`` ҳалқаи ЯКУМро мебандад
    (``reserved → contract_pending``), ва ``_sync_property_status``-и
    ``services_handover`` ду ҳалқаи ОХИРро (``active → … → handed_over``).
    Байни онҳо — ``contract_pending → contracted → active`` — ҲЕҶ ронанда
    набуд: ``grep PropertyLinkStatus.ACTIVE`` берун аз ``services_property``
    танҳо як ХОНИШ медод.

    Оқибати воқеӣ, ки дар ширкати санҷишӣ ба даст омад: супоридан пурра
    анҷом меёфт, давраи кафолат сохта мешуд ва муштарӣ онро дар кабинети худ
    МЕДИД — вале ``POST /portal/warranty/`` ``422
    property_not_handed_over`` медод, зеро алоқа ҳанӯз дар
    ``contract_pending`` буд. ``_sync_property_status`` бошад танҳо аз
    ``active`` оғоз мекунад ва дар ин ҳолат хомӯшона ҳеҷ кор намекард.

    *** ЧАРО ДАР ҲАМИН ТРАНЗАКСИЯ, НА BEST-EFFORT ***

    Ҳамон асосе, ки дар ``convert_reservation_to_contract`` навишта шудааст:
    маҳз ин ҳолат ба муштарӣ дар портал нишон дода мешавад ва дарвозаи
    кафолат аз он вобаста аст. Нокомии хомӯш маҳз ҳамон камбудиеро месозад,
    ки ин функсия мебандад.

    *** ЧАРО ДУ ҚАДАМИ ҶУДО ***

    Матритса гузариши якбораи ``contract_pending → active``-ро иҷозат
    намедиҳад. ``signed`` ҳуҷҷати имзошударо тасдиқ мекунад
    (``contracted``), ва ``active`` шартномаи амалкунандаро (``active``).
    """
    from . import services_property

    link = contract.property
    if link is None:
        return
    Status = CustomerProperty.Status
    # Калидҳо ошкоро `str`-анд: `to_status` аз API ҳамчун сатр меояд ва
    # `TextChoices` дар муқоиса ба сатр баробар аст, вале навъаш дигар.
    targets: dict[str, tuple[str, str]] = {
        str(CustomerContractStatus.SIGNED): (Status.CONTRACT_PENDING, Status.CONTRACTED),
        str(CustomerContractStatus.ACTIVE): (Status.CONTRACTED, Status.ACTIVE),
    }
    pair = targets.get(to_status)
    if pair is None:
        return
    expected_from, target = pair
    if link.status != expected_from:
        return
    services_property.transition_property(
        link=link,
        to_status=target,
        expected_version=link.row_version,
        actor=actor,
        request=request,
    )


def transition_contract(
    *,
    contract: CustomerContract,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    signed_date=None,
    request: Any = None,
) -> CustomerContract:
    """Ҳолати шартномаро тибқи матритса иваз мекунад (зери қулфи сатр)."""
    if to_status not in CustomerContractStatus.values:
        raise err.ValidationError(
            "Ҳолати шартнома номаълум аст.",
            details={"to_status": to_status, "allowed": list(CustomerContractStatus.values)},
        )
    if to_status == CustomerContractStatus.SUPERSEDED:
        # Ба ин ҳолат танҳо версиягузорӣ мебарад — дархости мустақим не.
        raise err.Conflict(
            "Ҳолати «иваз шуда» танҳо аз версиягузорӣ ба даст меояд.",
            details={"to_status": to_status},
        )

    with transaction.atomic():
        locked = lock_and_check(
            CustomerContract,
            pk=contract.pk,
            company=contract.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        from_status = locked.status
        allowed = TRANSITIONS.get(from_status, set())
        if to_status not in allowed:
            raise err.Conflict(
                "Гузариши ҳолати шартнома иҷозат дода намешавад.",
                details={
                    "from_status": from_status,
                    "to_status": to_status,
                    "allowed": sorted(allowed),
                },
            )
        if to_status in REASON_REQUIRED_STATUSES and not (reason or "").strip():
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
            )

        updates = ["status", "updated_by", "row_version", "updated_at"]
        if to_status == CustomerContractStatus.SIGNED:
            _ensure_signature_evidence(locked)
            locked.signed_date = signed_date or locked.signed_date or timezone.localdate()
            updates.append("signed_date")
        locked.status = to_status
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=updates)

        if to_status == CustomerContractStatus.SENT_TO_CUSTOMER:
            _announce_contract(locked)

        _advance_property_link(locked, to_status, actor=actor, request=request)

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


def _announce_contract(contract: CustomerContract) -> None:
    """Рӯйдод + огоҳиномаи in-app ҳангоми дастрас шудани шартнома.

    Payload ТАНҲО ID ва навъро мебарад — маблағ ва рақами шартнома ба гурӯҳи
    ``company.<id>`` намераванд (ниг. ``events.py``).
    """
    payload = {
        "contract_id": str(contract.pk),
        "customer_id": str(contract.customer_id),
        "kind": contract.contract_type,
        "status": contract.status,
    }
    notifications.broadcast_after_commit(contract.company_id, events.CONTRACT_AVAILABLE, payload)
    notifications.notify_customer(
        customer=contract.customer,
        event=events.CONTRACT_AVAILABLE,
        data=payload,
        dedupe_key=f"{events.CONTRACT_AVAILABLE}:{contract.pk}",
    )


def record_approval(
    *,
    contract: CustomerContract,
    decision: str,
    actor=None,
    reason: str = "",
    request: Any = None,
) -> CustomerContractApproval:
    """Сабти қарори тасдиқи ДОХИЛӢ — append-only, ҳеҷ гоҳ таҳрир намешавад.

    ``actor`` ҲАТМист: қарори тасдиқ бе қароргиранда на имзост, на далел —
    ва бе он дарвозаи худ-тасдиқро иҷро кардан ғайриимкон аст.

    【ХУД-ТАСДИҚ】 то ин ҷо ҳеҷ санҷиш набуд: ҳамон корбаре, ки шартномаро
    сохтааст, тасдиқи «ДОХИЛӢ»-и онро низ мегузошт — яъне ҷудоии вазифа, ки
    ин сатр барояш вуҷуд дорад, танҳо дар seed риоя мешуд. Дарвоза ҳамон
    дарвозаи ягонаи лоиҳа аст (`apps.common.approvals`) ва ҳамон танзимот
    (``ProcurementSettings.self_approval_allowed``)-ро мехонад.
    """
    if decision not in ContractApprovalDecision.values:
        raise err.ValidationError(
            "Қарори тасдиқ номаълум аст.",
            details={"decision": decision, "allowed": list(ContractApprovalDecision.values)},
        )
    text = (reason or "").strip()
    if decision == ContractApprovalDecision.REJECTED and not text:
        raise err.ValidationError(
            "Барои рад кардан сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
        )
    ensure_decision_guards(contract, actor=actor, company=contract.company)

    approval = CustomerContractApproval.objects.create(
        company=contract.company,
        contract=contract,
        decided_by=actor,
        decision=decision,
        reason=text,
        decided_at=timezone.now(),
        created_by=actor,
        updated_by=actor,
    )
    audit.record(
        f"{ENTITY_TYPE}.approval_recorded",
        company=contract.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=contract.pk,
        entity_label=str(contract),
        new_values={"decision": decision},
        reason=text,
        severity="notice",
        request=request,
    )
    return approval


# =============================================================================
# Версиягузорӣ
# =============================================================================
def _snapshot(contract: CustomerContract) -> dict[str, Any]:
    return {
        "contract_number": contract.contract_number,
        "contract_type": contract.contract_type,
        "status": contract.status,
        "currency": contract.currency,
        "contract_value": str(contract.contract_value),
        "external_number": contract.external_number,
        "signed_date": contract.signed_date.isoformat() if contract.signed_date else None,
        "effective_date": (
            contract.effective_date.isoformat() if contract.effective_date else None
        ),
        "version": contract.version,
    }


def create_version(
    *,
    contract: CustomerContract,
    reason: str,
    changes: dict[str, Any] | None = None,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> CustomerContract:
    """Нусхаи НАВи шартнома месозад ва кӯҳнаро ``superseded`` мекунад.

    Сабаб ҲАТМИСТ — дар сатҳи база низ (``ck_..._reason_required``). Сатри
    кӯҳна тағйир НАМЕЁБАД, ба ҷуз ҳолат: маҳз ҳамин кафолат медиҳад, ки
    нусхаи дар дасти муштарӣ буда ҳамеша бо сатри база мувофиқ мемонад.
    """
    text = (reason or "").strip()
    if not text:
        raise err.ValidationError(
            "Барои версияи нав сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
        )
    payload = dict(changes or {})
    unknown = sorted(set(payload) - CHANGEABLE_VERSION_FIELDS)
    if unknown:
        raise err.ValidationError(
            "Ин майдонҳо дар версияи нав тағйир дода намешаванд.",
            details={"fields": unknown, "allowed": sorted(CHANGEABLE_VERSION_FIELDS)},
        )

    with transaction.atomic():
        old = lock_and_check(
            CustomerContract,
            pk=contract.pk,
            company=contract.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if old.status in {
            CustomerContractStatus.SUPERSEDED,
            CustomerContractStatus.CANCELLED,
        }:
            raise err.Conflict(
                "Шартномаи бекоршуда ё аллакай ивазшуда версияи нав намегирад.",
                details={"status": old.status},
            )

        before = _snapshot(old)
        values = {field: getattr(old, field) for field in _COPIED_FIELDS}
        values.update(payload)
        if "contract_value" in values:
            values["contract_value"] = to_money(values["contract_value"] or _ZERO)

        number = services_sequences.allocate_number(old.company, DocumentType.CUSTOMER_CONTRACT)
        fresh = CustomerContract.objects.create(
            company=old.company,
            customer_id=old.customer_id,
            property_id=old.property_id,
            contract_number=number,
            status=CustomerContractStatus.DRAFT,
            version=old.version + 1,
            supersedes=old,
            created_by=actor,
            updated_by=actor,
            **values,
        )

        sequence = (
            CustomerContractVersion.objects.for_company_id(old.company_id)
            .filter(contract=old)
            .count()
            + 1
        )
        CustomerContractVersion.objects.create(
            company=old.company,
            contract=old,
            sequence=sequence,
            reason=text,
            snapshot={"before": before, "after": _snapshot(fresh)},
            new_contract=fresh,
            applied=True,
            created_by=actor,
            updated_by=actor,
        )

        old.status = CustomerContractStatus.SUPERSEDED
        old.updated_by = actor
        old.bump_version()
        old.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

    audit.record(
        f"{ENTITY_TYPE}.versioned",
        company=old.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=old.pk,
        entity_label=str(old),
        old_values={"status": before["status"], "version": before["version"]},
        new_values={"contract_id": str(fresh.pk), "version": fresh.version},
        reason=text,
        severity="notice",
        request=request,
    )
    return fresh


# =============================================================================
# Ҳуҷҷатҳо
# =============================================================================
def attach_document(
    *,
    company,
    customer: CustomerProfile,
    file,
    title: str,
    document_type: str = CustomerDocumentType.OTHER,
    visibility: str = DocumentVisibility.INTERNAL,
    contract: CustomerContract | None = None,
    property: CustomerProperty | None = None,
    issued_at=None,
    actor=None,
    request: Any = None,
) -> CustomerContractDocument:
    """Ҳуҷҷатро ба муштарӣ мебандад.

    ``visibility`` пешфарз ``internal`` аст: намоён кардан ҳатман амали
    ОШКОР бошад. Ҳангоми намоён шудан ба муштарӣ рӯйдод ва огоҳинома
    меравад — вале ``object_key``/URL дар ҳеҷ payload намеравад.
    """
    check_tenant(company, customer, label="customer_id")
    check_tenant(company, file, label="file_id")
    check_tenant(company, contract, label="contract_id")
    check_tenant(company, property, label="property_id")

    if document_type not in CustomerDocumentType.values:
        raise err.ValidationError(
            "Навъи ҳуҷҷат номаълум аст.",
            details={"document_type": document_type, "allowed": list(CustomerDocumentType.values)},
        )
    if visibility not in DocumentVisibility.values:
        raise err.ValidationError(
            "Дараҷаи намоёнии ҳуҷҷат номаълум аст.",
            details={"visibility": visibility, "allowed": list(DocumentVisibility.values)},
        )
    if contract is not None and contract.customer_id != customer.pk:
        raise err.ValidationError(
            "Шартнома ба ин муштарӣ тааллуқ надорад.",
            details={"contract_id": str(contract.pk)},
        )
    if property is not None and property.customer_id != customer.pk:
        raise err.ValidationError(
            "Объект ба ин муштарӣ тааллуқ надорад.",
            details={"property_id": str(property.pk)},
        )

    with transaction.atomic():
        document = CustomerContractDocument.objects.create(
            company=company,
            customer=customer,
            contract=contract,
            property=property,
            file=file,
            document_type=document_type,
            visibility=visibility,
            title=(title or "").strip()[:255],
            issued_at=issued_at,
            uploaded_by=actor,
            created_by=actor,
            updated_by=actor,
        )
        if document.is_customer_visible:
            _announce_document(document)

    audit.record(
        f"{DOCUMENT_ENTITY_TYPE}.attached",
        company=company,
        actor=actor,
        entity_type=DOCUMENT_ENTITY_TYPE,
        entity_id=document.pk,
        entity_label=str(document),
        new_values={"document_type": document_type, "visibility": visibility},
        severity="notice",
        request=request,
    )
    return document


def set_document_visibility(
    *,
    document: CustomerContractDocument,
    visibility: str,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> CustomerContractDocument:
    """Намоёнии ҳуҷҷатро иваз мекунад (зери қулфи сатр)."""
    if visibility not in DocumentVisibility.values:
        raise err.ValidationError(
            "Дараҷаи намоёнии ҳуҷҷат номаълум аст.",
            details={"visibility": visibility, "allowed": list(DocumentVisibility.values)},
        )
    with transaction.atomic():
        locked = lock_and_check(
            CustomerContractDocument,
            pk=document.pk,
            company=document.company,
            expected_version=expected_version,
            entity_type=DOCUMENT_ENTITY_TYPE,
        )
        was_visible = locked.is_customer_visible
        old_visibility = locked.visibility
        locked.visibility = visibility
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["visibility", "updated_by", "row_version", "updated_at"])
        if locked.is_customer_visible and not was_visible:
            _announce_document(locked)

    audit.record(
        f"{DOCUMENT_ENTITY_TYPE}.visibility_changed",
        company=locked.company,
        actor=actor,
        entity_type=DOCUMENT_ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"visibility": old_visibility},
        new_values={"visibility": visibility},
        severity="notice",
        request=request,
    )
    return locked


def _announce_document(document: CustomerContractDocument) -> None:
    payload = {
        "document_id": str(document.pk),
        "customer_id": str(document.customer_id),
        "document_kind": document.document_type,
    }
    notifications.broadcast_after_commit(document.company_id, events.DOCUMENT_AVAILABLE, payload)
    notifications.notify_customer(
        customer=document.customer,
        event=events.DOCUMENT_AVAILABLE,
        data=payload,
        dedupe_key=f"{events.DOCUMENT_AVAILABLE}:{document.pk}",
    )


def document_download_url(document: CustomerContractDocument) -> str:
    """URL-и имзошудаи кӯтоҳмуддат — ТАНҲО пас аз санҷиши эгадорӣ.

    Даъваткунанда БОЯД аллакай тасдиқ карда бошад, ки сатр ба муштарии
    дархосткунанда тааллуқ дорад (``CustomerScopedViewSetMixin``). Ин ҷо
    санҷиши охирини tenant барои файл мемонад — ҳамон намунаи
    ``services_property._floor_plan_url``: ҳатто маълумоти вайрони таърихӣ
    URL нагирад.

    URL дар log ҲЕҶ ГОҲ сабт намешавад ва ба ҳеҷ payload-и рӯйдод намеравад.
    """
    from apps.files.storage import get_storage

    file = document.file
    if file is None:  # pragma: no cover — ``PROTECT`` инро намегузорад
        raise err.CustomerDocumentNotFound()
    if file.company_id != document.company_id:  # pragma: no cover — маълумоти вайрон
        raise err.CustomerDocumentNotFound()
    return get_storage().presign_download(file.object_key)


# =============================================================================
# Банд -> шартнома (P0-1)
# =============================================================================
def create_contract_from_reservation(
    *,
    reservation,
    expected_version: int,
    contract_type: str = CustomerContractType.SALE_CONTRACT,
    contract_value: Decimal | str | int | None = None,
    external_number: str = "",
    effective_date=None,
    internal_note: str = "",
    actor=None,
    request: Any = None,
) -> tuple[CustomerContract, CustomerProperty]:
    """Аз банди ТАСДИҚШУДА шартномаи ``draft`` месозад ва бандро мебандад.

    *** ЧӢ БУД ***

    Байни ``Reservation`` ва ``CustomerContract`` ҲЕҶ роҳ набуд: на FK, на
    endpoint, на гузариш. Ҳолати ``converted_to_contract`` дар ТАМОМИ код
    танҳо дар ``seed_sales_crm`` гузошта мешуд. Дар амал корманд пас аз тасдиқи
    банд шартномаро ДАСТӢ месохт ва воҳид, нарх ва муштариро аз НАВ ворид
    мекард — се ҷои нусхабардории дастӣ дар маркази давраи фурӯш.

    *** СЕ ҚИСМ ДАР ЯК ТРАНЗАКСИЯ ***

    1. алоқаи муштарӣ ↔ объект (``link_from_reservation``, ИДЕМПОТЕНТӢ) —
       он аллакай вуҷуд дошт, вале ҲЕҶ КАС онро даъват намекард;
    2. худи шартнома (``create_contract``) — бо ҳамон валидатсия, ҳамон
       рақамгузорӣ ва ҳамон сатри ``CustomerContractParty``;
    3. гузариши банд (``reservations.services.mark_converted_to_contract``).

    Ҳар се бояд ё якҷоя рӯй диҳанд, ё ҳеҷ кадом: шартномаи бе банди
    басташуда объектро дар ``allowed-actions`` ҳамчун «ҳанӯз тасдиқшуда»
    мемонд ва корманд онро дуюмбора табдил дода метавонист.

    *** ЧАРО НАРХ АЗ SNAPSHOT МЕОЯД ***

    ``confirm_reservation`` маҳз барои ҳамин ``final_price_snapshot``-ро дар
    лаҳзаи тасдиқ қайд мекунад: нархи объект баъдтар тағйир меёбад, вале ба
    муштарӣ ҳамон рақами тасдиқшуда ваъда дода шудааст. ``contract_value``-и
    ошкор танҳо он гоҳ қабул мешавад, ки корманд онро БОШУУРОНА нависад
    (тахфифи иловагӣ, яклухт кардан).
    """
    from apps.reservations import services as reservation_services

    from . import services_property

    company = reservation.company
    value = (
        contract_value
        if contract_value is not None
        else (reservation.final_price_snapshot or _ZERO)
    )

    with transaction.atomic():
        # ``link_from_reservation`` худаш ҳолати ``confirmed``-ро талаб мекунад
        # ва профили муштариро меёбад — такрори он санҷишҳо ин ҷо ду ҷои
        # ҳақиқат месохт. Он ДАРУНИ транзаксия аст: агар шартнома баъдтар
        # ноком шавад (масалан рақамгузорӣ ё валидатсия), алоқаи «нимкора»
        # набояд боқӣ монад — вагарна такрори амал ``Conflict``-и
        # «алоқаи фаъол аллакай ҳаст» медод ва корманд ба бунбаст мерасид.
        link = services_property.link_from_reservation(
            reservation=reservation, actor=actor, request=request
        )
        contract = create_contract(
            company=company,
            customer=link.customer,
            property=link,
            contract_type=contract_type,
            contract_value=value,
            currency=reservation.currency or "TJS",
            external_number=external_number,
            effective_date=effective_date,
            internal_note=internal_note,
            actor=actor,
            request=request,
        )
        # Алоқа акнун «шартнома дар кор» аст. Best-effort НЕСТ: маҳз ҳамин
        # ҳолат ба муштарӣ дар портал нишон дода мешавад ва бе он алоқа дар
        # ``reserved`` мемонад, гарчанде банд аллакай баста шудааст.
        if link.status == CustomerProperty.Status.RESERVED:
            link = services_property.transition_property(
                link=link,
                to_status=CustomerProperty.Status.CONTRACT_PENDING,
                expected_version=link.row_version,
                actor=actor,
                request=request,
            )
        reservation_services.mark_converted_to_contract(
            reservation=reservation,
            actor=actor,
            expected_version=expected_version,
            contract_id=contract.pk,
            contract_number=contract.contract_number,
            request=request,
        )
    return contract, link


__all__ = [
    "CHANGEABLE_VERSION_FIELDS",
    "DOCUMENT_ENTITY_TYPE",
    "ENTITY_TYPE",
    "REASON_REQUIRED_STATUSES",
    "TRANSITIONS",
    "add_party",
    "attach_document",
    "check_tenant",
    "create_contract",
    "create_contract_from_reservation",
    "create_version",
    "customer_visible_contracts",
    "customer_visible_documents",
    "document_download_url",
    "ensure_contract_editable",
    "record_approval",
    "set_document_visibility",
    "transition_contract",
]
