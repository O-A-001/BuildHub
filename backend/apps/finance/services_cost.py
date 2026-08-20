"""Қабати service-и хароҷоти воқеӣ, тақсим ва интиқол (Phase 7.6).

*** ЯГОНА ДАРВОЗАИ НАВИШТИ LEDGER ***

Ҳеҷ ҷои дигар ба ``ProjectCostTransaction`` мустақим наменависад. Сабаб ҳамон
сабаби ``services_commitment`` аст: агар ҳар домен (анбор, ҳисобнома, пардохт,
таҷҳизот) сатри худро месохт, ҳисоби дукарата на дар як ҷо, балки дар чор ҷои
мустақил пайдо мешуд ва ҳар кадоме бо роҳи худ ислоҳ мешуд.

*** СЕ ЧЕНАКИ ҶУДО — ҲЕҶ ГОҲ ҶАМЪ НАМЕШАВАНД ***

``committed`` (ӯҳдадорӣ) · ``accrual`` (қарзи эҳтимолӣ) · ``actual`` (хароҷоти
воқеӣ) · ``cash`` (ҳаракати пул). Ниг. docstring-и ``models_cost``.
``project_cost_summary`` ҳар чорро АЛОҲИДА бармегардонад ва ягон калиди
«ҷамъи умумӣ» надорад — қасдан: чунин калид фавран ба ҳисоботи нодуруст
мерафт.

*** ЗАНҶИРИ КАЛИДӢ: GRN → ҳисобнома ***

::

    GoodsReceipt(posted)        -> accrue_from_goods_receipt()  -> accrual +10 000
    VendorInvoice(approved)     -> actual_from_invoice()        -> actual  +10 000
                                   ва ҲАМОН ЛАҲЗА                  accrual −10 000
                                   release_accrual()               (сторно)

Натиҷа: ``accrual = 0``, ``actual = 10 000``. Ҷамъ ДУ БАРОБАР НАМЕШАВАД.
Агар ``release_accrual`` даъват намешуд, лоиҳа 20 000 хароҷот нишон медод —
маҳз ҳамон хатои классикӣ, ки ин мавҷ мебандад. Тести марказӣ:
``test_grn_accrual_is_released_when_invoice_becomes_actual``.

*** ЧАРО ФУНКСИЯҲОИ ҲАМГИРОӢ DUCK-TYPING-АНД ***

Моделҳои ``VendorInvoice``/``Payment``-ро мавҷи 7.5 месозад. Агар ин ҷо онҳо
импорт мешуданд, ду мавҷ ба ҳам мебастанд ва ҳеҷ кадоме бе дигаре кор
намекард. Бинобар ин ``actual_from_invoice``/``cash_from_payment`` ОБЪЕКТро
ҳамчун параметр мегиранд ва танҳо ба атрибутҳои умумӣ такя мекунанд
(``company``/``project``/``total_amount``/``status``/``pk``). Рӯйхати дақиқи
атрибутҳо дар docstring-и ҳар функсия аст.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import SUPPORTED_CURRENCIES, to_money
from apps.common.versioning import lock_and_check
from apps.construction.models import WorkBreakdownNode
from apps.construction.models_task import ConstructionTask
from apps.projects.models import Project
from apps.properties.models import Building

from . import services_commitment, services_periods
from .models_contract import Commitment
from .models_cost import (
    ALLOCATABLE_BASES,
    LEDGER_STATUSES,
    CostAllocation,
    CostTransfer,
    ProjectCostTransaction,
)
from .models_foundation import CostCategory, CostCode

__all__ = [
    "ALLOCATION_ENTITY",
    "ENTITY_TYPE",
    "TRANSFER_ENTITY",
    "accrue_from_goods_receipt",
    "actual_from_invoice",
    "allocate",
    "apply_transfer",
    "approve_transfer",
    "cash_from_payment",
    "create_transaction",
    "create_transfer",
    "ensure_ledger_currency",
    "post_transaction",
    "project_cost_summary",
    "project_currency",
    "reject_multi_currency",
    "release_accrual",
    "release_actual_for_invoice",
    "release_cash_for_payment",
    "reverse_transaction",
    "update_transaction",
]

#: Slug-ҳои ягона барои audit.
ENTITY_TYPE = "finance_cost_transaction"
ALLOCATION_ENTITY = "finance_cost_allocation"
TRANSFER_ENTITY = "finance_cost_transfer"

_STATUS = ProjectCostTransaction.Status
_BASIS = ProjectCostTransaction.Basis
_SOURCE = ProjectCostTransaction.SourceType
_TRANSFER_STATUS = CostTransfer.Status

_ZERO = Decimal("0.00")
_HUNDRED = Decimal("100")
_CENT = Decimal("0.01")

#: Ҳолати ҳисобномае, ки хароҷоти ВОҚЕӢ месозад. Ҳисобномаи ``draft``/
#: ``submitted`` ҳанӯз ҳуҷҷати хароҷот нест — онро ҳанӯз касе тасдиқ накардааст.
INVOICE_ACTUAL_STATUSES: frozenset[str] = frozenset({"approved", "partially_paid", "paid"})

#: Ҳолати пардохте, ки ҳаракати ПУЛ месозад.
PAYMENT_CASH_STATUSES: frozenset[str] = frozenset({"posted", "completed", "cleared"})


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _audit(
    action: str,
    instance: Any,
    *,
    entity_type: str = ENTITY_TYPE,
    actor=None,
    membership=None,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "notice",
    request=None,
) -> None:
    audit.record(
        f"{entity_type}.{action}",
        company=instance.company,
        actor=actor,
        membership=membership,
        entity_type=entity_type,
        entity_id=instance.pk,
        entity_label=str(instance)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


def _load(company, model, value: Any):
    """FK-ро дар доираи ҳамон ширкат бор мекунад; cross-tenant -> 404-и молия."""
    if value is None:
        return None
    if isinstance(value, model):
        if value.company_id != company.id:
            raise err.FinanceWrongTenant()
        return value
    found = model.objects.for_company(company).filter(pk=value).first()
    if found is None:
        raise err.FinanceWrongTenant()
    return found


def load_transaction(company, value: Any) -> ProjectCostTransaction:
    """Сатри хароҷотро дар доираи tenant бор мекунад."""
    txn = _load(company, ProjectCostTransaction, value)
    if txn is None:
        raise err.NotFound()
    return txn


def _as_date(value: Any) -> dt.date:
    if isinstance(value, dt.datetime):
        return timezone.localdate(value) if timezone.is_aware(value) else value.date()
    if isinstance(value, dt.date):
        return value
    raise err.ValidationError("Сана нодуруст аст.", details={"field": "transaction_date"})


def _require_reason(reason: str, action: str) -> str:
    value = (reason or "").strip()
    if not value:
        raise err.ValidationError(
            f"Барои амали «{action}» сабаб ҳатмист.", details={"field": "reason"}
        )
    return value


def _ensure_targets_in_project(project, *, error, **targets) -> None:
    """Ҳар ҳадафи ихтиёрӣ бояд ба ҲАМОН лоиҳа тааллуқ дошта бошад.

    【ЧАРО ЛОЗИМ АСТ】 FK танҳо мавҷудият ва tenant-ро месанҷад, тааллуқи
    ЛОИҲАРО не. Гиреҳи WBS-и лоиҳаи ҳамсоя дар ҳамон ширкат комилан «дуруст»
    менамояд — ва хароҷоти лоиҳаи A хомӯшона дар ҳисоботи лоиҳаи B пайдо
    мешавад. Ин хатои ҷустуҷӯяш душвортарин аст, зеро ҳеҷ чиз нашикастааст:
    танҳо рақамҳо каҷанд.
    """
    project_id = getattr(project, "pk", project)
    for field, target in targets.items():
        if target is None:
            continue
        if target.project_id != project_id:
            raise error(
                "Ҳадаф ба лоиҳаи ин сабти хароҷот тааллуқ надорад.",
                details={
                    "field": field,
                    "expected_project": str(project_id),
                    "target_project": str(target.project_id),
                },
            )


def project_currency(project) -> str:
    """Асъори ЛОИҲА — ягона асъори ledger-и он.

    【ЧАРО ЛОИҲА, НА ҲУҶҶАТ】 ҳамаи ҷамъҳои ledger (``Sum("amount")`` дар
    ``_basis_total``, дар ``services_analytics``, дар EAC/VAC) сутуни
    ``currency``-ро ҲЕҶ ГОҲ намебинанд: онҳо танҳо рақамро ҷамъ мекунанд.
    То даме ки дар як лоиҳа ду асъор бошад, ҳар яке аз он ҷамъҳо 1 USD-ро
    ба 1 TJS баробар мешуморад ва ҳисобот хомӯшона дурӯғ мешавад. Ба ҷои он
    ки 33 ҷои ``Sum()`` бо филтри асъор ислоҳ шавад (ва сипас ҳар ҷои НАВ
    ҳамон хаторо такрор кунад), инварианти ЯГОНА дар ДАРВОЗАИ НАВИШТ гузошта
    мешавад: сатри ledger танҳо бо асъори лоиҳа дохил мешавад. Он гоҳ ҳар
    ``Sum()``-и ledger аз рӯи сохт ЯКАСЪОРА аст.
    """
    return (getattr(project, "currency", None) or "TJS").strip().upper()


#: Сабаби ЯГОНАИ радкунии асъор дар молияи лоиҳа — ниг. ``reject_multi_currency``.
MULTI_CURRENCY_REASON = "multi_currency_unsupported"

#: Матни ЯГОНА. Он МАҲДУДИЯТи маҳсулотро эълон мекунад, на хатои майдонро.
MULTI_CURRENCY_MESSAGE = (
    "Дар версияи ҷорӣ ҳамаи ҳуҷҷатҳои лоиҳа бояд бо асъори ҳамон лоиҳа бошанд. "
    "Кор бо якчанд асъор дастгирӣ намешавад."
)


def reject_multi_currency(
    *,
    requested: str,
    ledger_currency: str,
    check: str,
    **context: Any,
):
    """ЯГОНА ҷои қарори «асъори бегона рад мешавад» дар молияи лоиҳа.

    ***********************************************************************
    *** ЧАРО ЯК АСЪОР ДАР v1 — ҚАРЗИ ОШКОР, НА «ҲАЛ ШУД» ***
    ***********************************************************************

    Дар BuildHub қабати табдили курс (нархи асъор аз рӯи сана, сарчашмаи
    расмӣ, гирдкунӣ, таърихи курс) УМУМАН ВУҶУД НАДОРАД. Бе он ҷамъ кардани
    маблағҳои гуногунасъора рақами НОДУРУСТ намедиҳад — он рақами БЕМАЪНО
    медиҳад: ``Sum("amount")``-и Postgres сутуни ``currency``-ро намебинад ва
    ``1 USD + 1 TJS`` ҳамеша ``2`` мешавад. Ҳамин «2» баъд ба буҷет, ба EAC/VAC,
    ба ҳисоботи роҳбарият ва ба огоҳиномаи «аз буҷет гузашт» меравад.

    Аз ин рӯ v1 ОШКОРО як маҳдудияти маҳсулот дорад: **як лоиҳа — як асъор**.
    Ин на камбудии валидатсия, балки қарори эълоншуда аст, ва ҷавоби API низ
    бояд маҳз инро бигӯяд. То даме ки қабати курс сохта нашавад, мулоим кардани
    ин дарвоза маънои дубора кушодани ҳамон рақами бемаъноро дорад.

    ***********************************************************************

    *** ЧАРО ЯК ФУНКСИЯ, НА ПАЁМИ ХУДӢ ДАР ҲАР ҶО ***

    Асъор дар ЧОР роҳи навишт рад мешавад: ``create_transaction``,
    ``create_invoice``, ``create_payment`` ва тақсими пардохт
    (``_normalise_allocations`` + ҳимояи дуюми ``_ensure_payable``). Ҳар кадоме
    матни худро дошт ва се коди гуногун бармегардонд — UI наметавонист як
    ҳолати маҳсулотро як хел нишон диҳад, ва ҳар роҳи НАВ ҳамон парокандагиро
    такрор мекард. Акнун қарор як ҷост; роҳҳо танҳо контекст медиҳанд.

    *** ЧАРО ``business_rule_violation``, НА ``validation_error`` ***

    ``validation_error`` ба корбар мегӯяд «шумо майдонро нодуруст пур кардед»
    — вале ин ҷо сохти дархост ДУРУСТ аст ва корбар ҳеҷ чизро «ислоҳ карда»
    наметавонад: маҳдудият дар маҳсулот аст. 422 ``business_rule_violation``
    маҳз ҳамин маъноро дорад. (Пешниҳоди коди мушаххастар дар ҳисобот аст;
    ``apps/common/api/errors.py`` дар доираи ин мавҷ нест.)
    """
    raise err.BusinessRuleViolation(
        MULTI_CURRENCY_MESSAGE,
        details={
            "field": "currency",
            "reason": MULTI_CURRENCY_REASON,
            "check": check,
            "currency": requested,
            "project_currency": ledger_currency,
            "supported": list(SUPPORTED_CURRENCIES),
            **context,
        },
    )


def ensure_ledger_currency(project, currency: str | None) -> str:
    """Асъори сатрро месанҷад: дастгиришаванда ва бо асъори лоиҳа якхела.

    Ҳарду санҷиш аз ЯК қарор мегузаранд (``reject_multi_currency``) ва ҳамон
    як кодро медиҳанд: барои корбар «EUR-ро мо надорем» ва «USD ҳаст, вале ин
    лоиҳа бо TJS ҳисоб мекунад» ЯК маҳдудияти маҳсулотанд. Фарқи техникӣ дар
    ``details["check"]`` мемонад, то дастгирӣ дар лог онро ҷудо кунад.
    """
    value = (currency or "").strip().upper()
    expected = project_currency(project)
    project_id = str(getattr(project, "pk", project))
    if value not in SUPPORTED_CURRENCIES:
        reject_multi_currency(
            requested=value,
            ledger_currency=expected,
            check="unsupported_currency",
            project_id=project_id,
        )
    if value != expected:
        reject_multi_currency(
            requested=value,
            ledger_currency=expected,
            check="project_currency_mismatch",
            project_id=project_id,
        )
    return value


def _resolve_category(company, category, cost_code: CostCode) -> CostCategory | None:
    """Категория аз параметр ё аз худи коди хароҷот мерос гирифта мешавад.

    Такрори дастии категория дар ҳар сатр маънои он мебуд, ки ду сатри ҳамон
    код дар ҳисоботи «ҳиссаи мавод дар хароҷот» ба ду гурӯҳи гуногун меафтанд.
    """
    if category is not None:
        return _load(company, CostCategory, category)
    return cost_code.category


def _duplicate(
    company, *, source_type: str, source_id, basis: str, exclude_pk=None
) -> ProjectCostTransaction | None:
    """Сатри мавҷудаи ҳамон ``(манбаъ, basis)`` — ё ``None``."""
    if source_id is None:
        return None
    queryset = ProjectCostTransaction.objects.for_company(company).filter(
        source_type=source_type, source_id=source_id, basis=basis
    )
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return queryset.first()


def for_source(
    company, *, source_type: str, source_id, basis: str
) -> ProjectCostTransaction | None:
    """Сатри ledger-и ин манбаъ дар ин ченак — ягона роҳи ҷустуҷӯи манбаъ."""
    return _duplicate(company, source_type=source_type, source_id=source_id, basis=basis)


def _locked(txn: ProjectCostTransaction, *, expected_version: int | None):
    """Сатрро қулф мекунад; бо ``expected_version`` version низ санҷида мешавад.

    Даъвати ДОХИЛӢ (аз GRN/ҳисобнома) version надорад: он ҷо ҳуҷҷати манбаъ
    зери қулфи худаш аст ва корбар ID-и сатри ledger-ро надидааст.
    """
    if expected_version is not None:
        return lock_and_check(
            ProjectCostTransaction,
            pk=txn.pk,
            company=txn.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
    locked = (
        ProjectCostTransaction.objects.for_company(txn.company)
        .order_by()  # ниг. ``lock_and_check``: FOR UPDATE + JOIN-и ordering
        .select_for_update()
        .filter(pk=txn.pk)
        .first()
    )
    if locked is None:  # pragma: no cover — сатр байни ду дархост нест шуд
        raise err.NotFound()
    return locked


# =============================================================================
# Сабт ва пост
# =============================================================================
def create_transaction(
    company,
    *,
    project,
    cost_code,
    basis: str,
    source_type: str,
    transaction_date: Any,
    amount: Decimal | int | str,
    currency: str = "TJS",
    category=None,
    source_id=None,
    quantity: Decimal | None = None,
    description: str = "",
    wbs_node=None,
    building=None,
    status: str = _STATUS.PENDING,
    actor=None,
    membership=None,
    request=None,
) -> ProjectCostTransaction:
    """Сатри хароҷотро месозад (пешфарз ``pending``).

    Дарвозаи ягонаи сохтан: ин ҷо ҳам tenant, ҳам cross-project, ҳам давраи
    молиявӣ ва ҳам ҳисоби дукарата санҷида мешаванд. ``IntegrityError``-и
    маҳдудияти ягонагӣ ба ``CostDoubleCount`` (422) табдил меёбад — ду
    дархости ҲАМЗАМОН низ ҳамон ҷавоби фаҳморо мегиранд, на 500.
    """
    if basis not in _BASIS.values:
        raise err.ValidationError("Ченаки хароҷот номаълум аст.", details={"field": "basis"})
    if source_type not in _SOURCE.values:
        raise err.ValidationError("Навъи манбаъ номаълум аст.", details={"field": "source_type"})

    project = _load(company, Project, project)
    if project is None:
        raise err.ValidationError("Лоиҳа ҳатмист.", details={"field": "project"})
    resolved_code = _load(company, CostCode, cost_code)
    if resolved_code is None:
        raise err.CostCodeNotFound()
    wbs = _load(company, WorkBreakdownNode, wbs_node)
    bld = _load(company, Building, building)
    _ensure_targets_in_project(project, error=err.ValidationError, wbs_node=wbs, building=bld)

    # ИНВАРИАНТИ АСЪОР — ниг. ``ensure_ledger_currency``. Ин ҷо, дар дарвозаи
    # ЯГОНАИ навишти ledger, вагарна ҳар ҷамъи минбаъда USD-ро ба TJS ҷамъ
    # мекунад.
    currency = ensure_ledger_currency(project, currency)

    day = _as_date(transaction_date)
    # Давраи молиявӣ — дарвозаи ягонаи «ин сана ҳанӯз сабт қабул мекунад?».
    services_periods.ensure_open(company, day)

    value = to_money(amount)
    if value == _ZERO:
        raise err.ValidationError(
            "Маблағи хароҷот сифр буда наметавонад.", details={"field": "amount"}
        )

    existing = _duplicate(company, source_type=source_type, source_id=source_id, basis=basis)
    if existing is not None:
        raise err.CostDoubleCount(
            details={
                "reason": "source_already_recorded",
                "source_type": source_type,
                "source_id": str(source_id),
                "basis": basis,
                "transaction_id": str(existing.pk),
            }
        )

    now = timezone.now()
    try:
        with transaction.atomic():
            txn = ProjectCostTransaction.objects.create(
                company=company,
                project=project,
                cost_code=resolved_code,
                category=_resolve_category(company, category, resolved_code),
                source_type=source_type,
                source_id=source_id,
                basis=basis,
                transaction_date=day,
                currency=currency,
                amount=value,
                quantity=quantity,
                description=(description or "")[:512],
                status=status,
                posted_at=now if status != _STATUS.PENDING else None,
                wbs_node=wbs,
                building=bld,
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError as exc:
        # Ду дархости ҳамзамон барои ҳамон манбаъ: маҳдудияти база ғолибро
        # интихоб кард. Ҷавоб ҳамон 422-и доменӣ мемонад, на 500.
        raise err.CostDoubleCount(
            details={
                "reason": "source_already_recorded",
                "source_type": source_type,
                "source_id": str(source_id),
                "basis": basis,
            }
        ) from exc

    _audit(
        "created",
        txn,
        actor=actor,
        membership=membership,
        new={
            "basis": basis,
            "source_type": source_type,
            "source_id": str(source_id) if source_id else None,
            "amount": str(value),
            "currency": currency,
            "status": txn.status,
        },
        request=request,
    )
    return txn


def post_transaction(
    txn: ProjectCostTransaction,
    *,
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> ProjectCostTransaction:
    """``pending`` -> ``posted``: сатр ба ledger медарояд ва ях мебандад.

    Такрори дархост ИДЕМПОТЕНТӢ аст (сатри аллакай ``posted`` ҳамон тавр
    бармегардад): retry-и шабака набояд 422 диҳад ва набояд version-ро беҳуда
    бардорад. Сатри ``reversed`` бошад рад мешавад — «зинда кардани» сабти
    сторношуда таърихро мешиканад.
    """
    with transaction.atomic():
        locked = _locked(txn, expected_version=expected_version)
        if locked.status == _STATUS.POSTED:
            return locked
        if locked.status == _STATUS.REVERSED:
            raise err.ImmutableRecord(
                "Сабти сторношуда аз нав пост намешавад.",
                details={"transaction_id": str(locked.pk), "status": locked.status},
            )

        services_periods.ensure_open(locked.company, locked.transaction_date)

        # Ҳимояи дуюм: маҳдудияти база сатри дубораро дар лаҳзаи СОХТАН
        # мебандад, вале сатре, ки ҳанӯз ``pending`` буд, метавонад пас аз
        # сторнои ҳамсояи худ ба ledger равад. Ин ҷо ҳолати ВОҚЕИИ ledger
        # санҷида мешавад, на танҳо мавҷудияти сатр.
        rival = _duplicate(
            locked.company,
            source_type=locked.source_type,
            source_id=locked.source_id,
            basis=locked.basis,
            exclude_pk=locked.pk,
        )
        if rival is not None and rival.status == _STATUS.POSTED:
            raise err.CostDoubleCount(
                details={
                    "reason": "source_already_posted",
                    "source_type": locked.source_type,
                    "source_id": str(locked.source_id),
                    "basis": locked.basis,
                    "transaction_id": str(rival.pk),
                }
            )

        locked.status = _STATUS.POSTED
        locked.posted_at = timezone.now()
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["status", "posted_at", "updated_by", "row_version", "updated_at"]
        )

    _audit(
        "posted",
        locked,
        actor=actor,
        membership=membership,
        old={"status": _STATUS.PENDING},
        new={"status": _STATUS.POSTED, "amount": str(locked.amount), "basis": locked.basis},
        request=request,
    )
    return locked


def record_posted(company, **kwargs) -> ProjectCostTransaction:
    """``create_transaction`` + ``post_transaction`` дар ЯК транзаксия.

    Ҳамгироиҳои худкор (GRN, ҳисобнома, пардохт) сатри ``pending`` намехоҳанд:
    ҳуҷҷати манбаъ аллакай тасдиқ шудааст. Ду қадами ҷудо тирезаи вақт
    мекушод, ки дар он ҳуҷҷат тасдиқ аст, вале хароҷот ҳанӯз дар ledger нест.
    """
    actor = kwargs.get("actor")
    membership = kwargs.get("membership")
    request = kwargs.get("request")
    with transaction.atomic():
        txn = create_transaction(company, **kwargs)
        return post_transaction(txn, actor=actor, membership=membership, request=request)


def update_transaction(
    txn: ProjectCostTransaction,
    *,
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
    **fields: Any,
) -> ProjectCostTransaction:
    """Таҳрири сатр — ТАНҲО дар ``pending``.

    Сатри ``posted``/``reversed`` ҳуҷҷати ledger аст: таҳрири он ҳисоботи
    аллакай додашударо бе ҳеҷ нишона иваз мекард. Ислоҳ танҳо тавассути
    ``reverse_transaction`` ё ``CostTransfer``.
    """
    if not fields:
        raise err.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")

    with transaction.atomic():
        locked = _locked(txn, expected_version=expected_version)
        if locked.status != _STATUS.PENDING:
            raise err.ImmutableRecord(
                "Сабти постшуда таҳрир намешавад — сторно ё интиқол лозим.",
                details={
                    "transaction_id": str(locked.pk),
                    "status": locked.status,
                    "reason": "cost_transaction_immutable",
                },
            )

        company = locked.company
        old = {
            "amount": str(locked.amount),
            "cost_code": str(locked.cost_code_id),
            "transaction_date": locked.transaction_date.isoformat(),
        }
        update_fields: list[str] = []

        if "cost_code" in fields:
            code = _load(company, CostCode, fields["cost_code"])
            if code is None:
                raise err.CostCodeNotFound()
            locked.cost_code = code
            locked.category = _resolve_category(company, fields.get("category"), code)
            update_fields += ["cost_code", "category"]
        elif "category" in fields:
            locked.category = _resolve_category(company, fields["category"], locked.cost_code)
            update_fields.append("category")

        if "transaction_date" in fields:
            day = _as_date(fields["transaction_date"])
            services_periods.ensure_open(company, day)
            locked.transaction_date = day
            update_fields.append("transaction_date")

        if "amount" in fields:
            value = to_money(fields["amount"])
            if value == _ZERO:
                raise err.ValidationError(
                    "Маблағи хароҷот сифр буда наметавонад.", details={"field": "amount"}
                )
            _ensure_allocations_fit(locked, new_total=value)
            locked.amount = value
            update_fields.append("amount")

        for name in ("quantity", "description", "currency"):
            if name in fields:
                setattr(locked, name, fields[name])
                update_fields.append(name)

        if "wbs_node" in fields or "building" in fields:
            wbs = (
                _load(company, WorkBreakdownNode, fields["wbs_node"])
                if "wbs_node" in fields
                else locked.wbs_node
            )
            bld = (
                _load(company, Building, fields["building"])
                if "building" in fields
                else locked.building
            )
            _ensure_targets_in_project(
                locked.project, error=err.ValidationError, wbs_node=wbs, building=bld
            )
            locked.wbs_node = wbs
            locked.building = bld
            update_fields += ["wbs_node", "building"]

        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=[*set(update_fields), "updated_by", "row_version", "updated_at"])

    _audit(
        "updated",
        locked,
        actor=actor,
        membership=membership,
        old=old,
        new={
            "amount": str(locked.amount),
            "cost_code": str(locked.cost_code_id),
            "transaction_date": locked.transaction_date.isoformat(),
        },
        request=request,
    )
    return locked


def reverse_transaction(
    txn: ProjectCostTransaction,
    *,
    reason: str,
    reversal_date: Any = None,
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> ProjectCostTransaction:
    """Сатри ``posted``-ро сторно мекунад ва сатри НАВи баръаксро бармегардонад.

    【ЧАРО САТРИ НАВ, НА ҲАЗФ】 ниг. docstring-и ``models_cost``: сатри ledger
    ҳуҷҷат аст. Ҳазфи он ҳисоботи дирӯзаро хомӯшона иваз мекард ва «чаро рақам
    иваз шуд» ҷавоб намедошт.

    【ЧАРО САТРИ БАРЪАКС ``source_id`` НАДОРАД】 вагарна он ба маҳдудияти
    ``uq_cost_txn_company_source_basis`` мезад — ҳамон маҳдудияте, ки ҳисоби
    дукаратаро мебандад. Пайванд тавассути ``reversed_by``/``reverses``.

    【ЧАРО САНАИ СТОРНО ПЕШФАРЗ ИМРӮЗ АСТ】 сатри аслӣ метавонад дар моҳи
    басташуда бошад. Сторно ба ҳамон сана даромада наметавонад (``ensure_open``
    рад мекунад), ва набояд ҳам: ҳисоботи он моҳ аллакай дода шудааст. Ислоҳ
    дар давраи ҶОРӢ дида мешавад — ҳамон қоидаи муҳосибӣ.
    """
    note = _require_reason(reason, "сторнои хароҷот")

    with transaction.atomic():
        locked = _locked(txn, expected_version=expected_version)
        if locked.status != _STATUS.POSTED:
            raise err.ImmutableRecord(
                "Сторно танҳо барои сабти постшуда мумкин аст.",
                details={
                    "transaction_id": str(locked.pk),
                    "status": locked.status,
                    "reason": "cost_transaction_not_posted",
                },
            )
        if locked.reversed_by_id is not None:  # pragma: no cover — ҳимояи дукарата
            raise err.ImmutableRecord(
                "Ин сабт аллакай сторно шудааст.",
                details={"transaction_id": str(locked.pk)},
            )

        day = _as_date(reversal_date) if reversal_date is not None else timezone.localdate()
        services_periods.ensure_open(locked.company, day)

        now = timezone.now()
        reversal = ProjectCostTransaction.objects.create(
            company=locked.company,
            project=locked.project,
            cost_code=locked.cost_code,
            category=locked.category,
            source_type=locked.source_type,
            source_id=None,  # ниг. docstring — маҳдудияти ягонагӣ
            basis=locked.basis,
            transaction_date=day,
            currency=locked.currency,
            amount=-locked.amount,
            quantity=-locked.quantity if locked.quantity is not None else None,
            description=f"reversal:{locked.pk}"[:512],
            status=_STATUS.POSTED,
            posted_at=now,
            wbs_node=locked.wbs_node,
            building=locked.building,
            created_by=actor,
            updated_by=actor,
        )
        locked.status = _STATUS.REVERSED
        locked.reversed_by = reversal
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["status", "reversed_by", "updated_by", "row_version", "updated_at"]
        )

    _audit(
        "reversed",
        locked,
        actor=actor,
        membership=membership,
        old={"status": _STATUS.POSTED},
        new={"status": _STATUS.REVERSED, "reversal_id": str(reversal.pk)},
        reason=note,
        severity="warning",
        request=request,
    )
    return reversal


# =============================================================================
# Тақсим (allocation)
# =============================================================================
def _allocated_total(txn: ProjectCostTransaction, *, exclude_pk=None) -> Decimal:
    queryset = CostAllocation.objects.for_company(txn.company).filter(transaction=txn)
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return to_money(queryset.aggregate(total=Sum("amount"))["total"] or _ZERO)


def _ensure_allocations_fit(txn: ProjectCostTransaction, *, new_total: Decimal) -> None:
    """Камкунии маблағи сатр набояд тақсимҳои мавҷударо аз ҳад барорад."""
    allocated = _allocated_total(txn)
    if allocated > new_total:
        raise err.CostAllocationInvalid(
            "Маблағи нав аз ҷамъи тақсимҳои мавҷуда камтар аст.",
            details={
                "transaction_id": str(txn.pk),
                "new_amount": str(new_total),
                "allocated": str(allocated),
            },
        )


def _percentage_of(amount: Decimal, total: Decimal) -> Decimal | None:
    if total == _ZERO:  # pragma: no cover — маҳдудияти база сифрро намегузорад
        return None
    return (amount / total * _HUNDRED).quantize(_CENT)


def allocate(
    txn: ProjectCostTransaction,
    rows: list[dict[str, Any]],
    *,
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> list[CostAllocation]:
    """Сатри хароҷотро байни кодҳо/гиреҳҳо/биноҳо тақсим мекунад.

    Қоидаҳо (ҳама дар ҳамин як ҷо, ниг. ``CostAllocation``):

    - ``Σ allocations ≤ transaction.amount`` — зиёдтар ``CostAllocationInvalid``;
    - тақсими ҚИСМАН иҷозат аст, боқимонда дар ``unallocated_amount`` мемонад;
    - ҳадафҳо (WBS/бино/вазифа) бояд ба ЛОИҲАИ ҲАМОН сатр тааллуқ дошта бошанд;
    - сатри бо маблағи МАНФӢ (сторно, тарафи «аз»-и интиқол) тақсим намешавад:
      «ҳиссаи манфии кор» вуҷуд надорад;
    - тақсими сатри ``posted`` ИЛОВА мешавад, вале ИСЛОҲ намешавад — ниг.
      ``update_allocation``.
    """
    if not rows:
        raise err.ValidationError("Рӯйхати тақсим холӣ аст.", details={"field": "allocations"})

    created: list[CostAllocation] = []
    with transaction.atomic():
        locked = _locked(txn, expected_version=expected_version)
        if locked.status == _STATUS.REVERSED:
            raise err.CostAllocationInvalid(
                "Сабти сторношуда тақсим намешавад.",
                details={"transaction_id": str(locked.pk), "status": locked.status},
            )
        if locked.amount <= _ZERO:
            raise err.CostAllocationInvalid(
                "Сабти манфӣ тақсим намешавад.",
                details={"transaction_id": str(locked.pk), "amount": str(locked.amount)},
            )

        company = locked.company
        running = _allocated_total(locked)
        for index, row in enumerate(rows):
            amount = to_money(row.get("amount", _ZERO))
            if amount <= _ZERO:
                raise err.CostAllocationInvalid(
                    "Маблағи тақсим бояд аз сифр зиёд бошад.",
                    details={"index": index, "amount": str(amount)},
                )
            code = _load(company, CostCode, row.get("cost_code"))
            if code is None:
                raise err.CostCodeNotFound(details={"index": index})
            wbs = _load(company, WorkBreakdownNode, row.get("wbs_node"))
            bld = _load(company, Building, row.get("building"))
            task = _load(company, ConstructionTask, row.get("task"))
            _ensure_targets_in_project(
                locked.project,
                error=err.CostAllocationInvalid,
                wbs_node=wbs,
                building=bld,
                task=task,
            )

            running += amount
            if running > locked.amount:
                raise err.CostAllocationInvalid(
                    "Ҷамъи тақсим аз маблағи сабти хароҷот зиёд аст.",
                    details={
                        "transaction_id": str(locked.pk),
                        "transaction_amount": str(locked.amount),
                        "allocated_total": str(running),
                        "index": index,
                    },
                )

            created.append(
                CostAllocation.objects.create(
                    company=company,
                    transaction=locked,
                    cost_code=code,
                    wbs_node=wbs,
                    building=bld,
                    task=task,
                    amount=amount,
                    percentage=_percentage_of(amount, locked.amount),
                    created_by=actor,
                    updated_by=actor,
                )
            )

    for allocation in created:
        _audit(
            "created",
            allocation,
            entity_type=ALLOCATION_ENTITY,
            actor=actor,
            membership=membership,
            new={
                "transaction_id": str(txn.pk),
                "cost_code": str(allocation.cost_code_id),
                "amount": str(allocation.amount),
            },
            request=request,
        )
    return created


def _ensure_allocation_editable(allocation: CostAllocation) -> None:
    """Тақсими сатри ledger пас аз пост ислоҳ намешавад.

    Иловаи тақсими НАВ ба сатри ``posted`` иҷозат аст (аксар вақт ҳисобнома
    рӯзи дигар пурра тақсим мешавад), вале сатри тақсими аллакай сабтшуда
    худаш ҷузъи ҳамон ҳақиқати ledger аст. Ислоҳ роҳи расмии худро дорад —
    ``CostTransfer`` (бо сабаб ва тасдиқ).
    """
    if allocation.transaction.status != _STATUS.PENDING:
        raise err.ImmutableRecord(
            "Тақсими сабти постшуда тағйир намеёбад — интиқол лозим.",
            details={
                "allocation_id": str(allocation.pk),
                "transaction_id": str(allocation.transaction_id),
                "status": allocation.transaction.status,
                "reason": "cost_allocation_immutable",
            },
        )


def update_allocation(
    allocation: CostAllocation,
    *,
    expected_version: int,
    actor=None,
    membership=None,
    request=None,
    **fields: Any,
) -> CostAllocation:
    """Ислоҳи сатри тақсим — танҳо то пости транзаксия."""
    if not fields:
        raise err.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")

    with transaction.atomic():
        locked = lock_and_check(
            CostAllocation,
            pk=allocation.pk,
            company=allocation.company,
            expected_version=expected_version,
            entity_type=ALLOCATION_ENTITY,
        )
        _ensure_allocation_editable(locked)
        company = locked.company
        txn = locked.transaction
        old = {"amount": str(locked.amount), "cost_code": str(locked.cost_code_id)}

        if "cost_code" in fields:
            code = _load(company, CostCode, fields["cost_code"])
            if code is None:
                raise err.CostCodeNotFound()
            locked.cost_code = code
        if "wbs_node" in fields or "building" in fields or "task" in fields:
            wbs = (
                _load(company, WorkBreakdownNode, fields["wbs_node"])
                if "wbs_node" in fields
                else locked.wbs_node
            )
            bld = (
                _load(company, Building, fields["building"])
                if "building" in fields
                else locked.building
            )
            task = (
                _load(company, ConstructionTask, fields["task"])
                if "task" in fields
                else locked.task
            )
            _ensure_targets_in_project(
                txn.project,
                error=err.CostAllocationInvalid,
                wbs_node=wbs,
                building=bld,
                task=task,
            )
            locked.wbs_node, locked.building, locked.task = wbs, bld, task
        if "amount" in fields:
            amount = to_money(fields["amount"])
            if amount <= _ZERO:
                raise err.CostAllocationInvalid(
                    "Маблағи тақсим бояд аз сифр зиёд бошад.", details={"amount": str(amount)}
                )
            others = _allocated_total(txn, exclude_pk=locked.pk)
            if others + amount > txn.amount:
                raise err.CostAllocationInvalid(
                    "Ҷамъи тақсим аз маблағи сабти хароҷот зиёд аст.",
                    details={
                        "transaction_id": str(txn.pk),
                        "transaction_amount": str(txn.amount),
                        "allocated_total": str(others + amount),
                    },
                )
            locked.amount = amount
            locked.percentage = _percentage_of(amount, txn.amount)

        locked.updated_by = actor
        locked.bump_version()
        locked.save()

    _audit(
        "updated",
        locked,
        entity_type=ALLOCATION_ENTITY,
        actor=actor,
        membership=membership,
        old=old,
        new={"amount": str(locked.amount), "cost_code": str(locked.cost_code_id)},
        request=request,
    )
    return locked


def remove_allocation(
    allocation: CostAllocation,
    *,
    expected_version: int,
    actor=None,
    membership=None,
    request=None,
) -> None:
    """Ҳазфи нарми сатри тақсим — танҳо то пости транзаксия."""
    with transaction.atomic():
        locked = lock_and_check(
            CostAllocation,
            pk=allocation.pk,
            company=allocation.company,
            expected_version=expected_version,
            entity_type=ALLOCATION_ENTITY,
        )
        _ensure_allocation_editable(locked)
        locked.soft_delete(by=actor)

    _audit(
        "deleted",
        locked,
        entity_type=ALLOCATION_ENTITY,
        actor=actor,
        membership=membership,
        old={"amount": str(locked.amount)},
        request=request,
    )


# =============================================================================
# Интиқол (transfer)
# =============================================================================
def create_transfer(
    company,
    *,
    project,
    from_cost_code,
    to_cost_code,
    amount: Decimal | int | str,
    reason: str,
    transfer_date: Any = None,
    currency: str = "TJS",
    from_wbs=None,
    to_wbs=None,
    actor=None,
    membership=None,
    request=None,
) -> CostTransfer:
    """Ҳуҷҷати интиқоли хароҷотро дар ҳолати ``draft`` месозад."""
    note = _require_reason(reason, "интиқоли хароҷот")
    resolved_project = _load(company, Project, project)
    if resolved_project is None:
        raise err.ValidationError("Лоиҳа ҳатмист.", details={"field": "project"})
    source = _load(company, CostCode, from_cost_code)
    target = _load(company, CostCode, to_cost_code)
    if source is None or target is None:
        raise err.CostCodeNotFound()
    if source.pk == target.pk:
        raise err.CostTransferInvalid(
            "Интиқол ба худи ҳамон коди хароҷот маъно надорад.",
            details={"from_cost_code": str(source.pk), "to_cost_code": str(target.pk)},
        )

    value = to_money(amount)
    if value <= _ZERO:
        raise err.CostTransferInvalid(
            "Маблағи интиқол бояд аз сифр зиёд бошад.", details={"amount": str(value)}
        )

    day = _as_date(transfer_date) if transfer_date is not None else timezone.localdate()
    services_periods.ensure_open(company, day)

    out_node = _load(company, WorkBreakdownNode, from_wbs)
    in_node = _load(company, WorkBreakdownNode, to_wbs)
    _ensure_targets_in_project(
        resolved_project, error=err.CostTransferInvalid, from_wbs=out_node, to_wbs=in_node
    )

    transfer = CostTransfer.objects.create(
        company=company,
        project=resolved_project,
        from_cost_code=source,
        to_cost_code=target,
        from_wbs=out_node,
        to_wbs=in_node,
        amount=value,
        currency=currency,
        transfer_date=day,
        reason=note,
        status=_TRANSFER_STATUS.DRAFT,
        created_by=actor,
        updated_by=actor,
    )
    _audit(
        "created",
        transfer,
        entity_type=TRANSFER_ENTITY,
        actor=actor,
        membership=membership,
        new={
            "from_cost_code": str(source.pk),
            "to_cost_code": str(target.pk),
            "amount": str(value),
        },
        reason=note,
        request=request,
    )
    return transfer


def _locked_transfer(transfer: CostTransfer, *, expected_version: int) -> CostTransfer:
    return lock_and_check(
        CostTransfer,
        pk=transfer.pk,
        company=transfer.company,
        expected_version=expected_version,
        entity_type=TRANSFER_ENTITY,
    )


def approve_transfer(
    transfer: CostTransfer,
    *,
    expected_version: int,
    membership,
    reason: str = "",
    request=None,
) -> CostTransfer:
    """``draft`` -> ``approved``. Ваколати ҷудо (``finance.approve_budget``).

    Интиқол воситаи қонунии кӯчонидани хароҷот аст, вале ҳамчунин роҳи осони
    пинҳон кардани аз буҷет гузаштани як код. Барои ҳамин тасдиқи он на ба
    ``manage_cost``, балки ба ваколати БУҶЕТ баста аст — ҳамон касе, ки ҳадди
    буҷетро мебинад.
    """
    with transaction.atomic():
        locked = _locked_transfer(transfer, expected_version=expected_version)
        if locked.status == _TRANSFER_STATUS.APPROVED:
            return locked  # идемпотентӣ
        if locked.status != _TRANSFER_STATUS.DRAFT:
            raise err.InvalidStatusTransition(
                details={
                    "entity": TRANSFER_ENTITY,
                    "from": locked.status,
                    "to": _TRANSFER_STATUS.APPROVED.value,
                    "allowed": [],
                }
            )
        locked.status = _TRANSFER_STATUS.APPROVED
        locked.approved_by = membership.user
        locked.approved_at = timezone.now()
        locked.updated_by = membership.user
        locked.bump_version()
        locked.save(
            update_fields=[
                "status",
                "approved_by",
                "approved_at",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )

    _audit(
        "approved",
        locked,
        entity_type=TRANSFER_ENTITY,
        actor=membership.user,
        membership=membership,
        old={"status": _TRANSFER_STATUS.DRAFT.value},
        new={"status": _TRANSFER_STATUS.APPROVED.value},
        reason=reason,
        request=request,
    )
    return locked


def apply_transfer(
    transfer: CostTransfer,
    *,
    expected_version: int,
    membership,
    request=None,
) -> CostTransfer:
    """``approved`` -> ``applied``: ДУ сатри НАВи ledger месозад.

    Сатри аслӣ ҲЕҶ ГОҲ даст намехӯрад (ниг. ``CostTransfer``). Ҳарду сатр дар
    ЯК транзаксия сохта ва пост мешаванд — вагарна лаҳзае пайдо мешуд, ки пул
    аз коди кӯҳна рафтааст, вале ба коди нав нарасидааст, ва ҷамъи лоиҳа
    муваққатан камтар менамуд.
    """
    with transaction.atomic():
        locked = _locked_transfer(transfer, expected_version=expected_version)
        if locked.status == _TRANSFER_STATUS.APPLIED:
            return locked  # идемпотентӣ
        if locked.status != _TRANSFER_STATUS.APPROVED:
            raise err.CostTransferInvalid(
                "Интиқол пеш аз тасдиқ татбиқ намешавад.",
                details={
                    "transfer_id": str(locked.pk),
                    "status": locked.status,
                    "reason": "transfer_not_approved",
                },
            )

        services_periods.ensure_open(locked.company, locked.transfer_date)
        common = {
            "project": locked.project,
            "basis": _BASIS.ACTUAL,
            "source_type": _SOURCE.MANUAL,
            "transaction_date": locked.transfer_date,
            "currency": locked.currency,
            "actor": membership.user,
            "membership": membership,
            "request": request,
        }
        debit = record_posted(
            locked.company,
            cost_code=locked.from_cost_code,
            wbs_node=locked.from_wbs,
            amount=-locked.amount,
            description=f"cost_transfer_out:{locked.pk}",
            **common,
        )
        credit = record_posted(
            locked.company,
            cost_code=locked.to_cost_code,
            wbs_node=locked.to_wbs,
            amount=locked.amount,
            description=f"cost_transfer_in:{locked.pk}",
            **common,
        )

        locked.status = _TRANSFER_STATUS.APPLIED
        locked.applied_at = timezone.now()
        locked.from_transaction = debit
        locked.to_transaction = credit
        locked.updated_by = membership.user
        locked.bump_version()
        locked.save(
            update_fields=[
                "status",
                "applied_at",
                "from_transaction",
                "to_transaction",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )

    _audit(
        "applied",
        locked,
        entity_type=TRANSFER_ENTITY,
        actor=membership.user,
        membership=membership,
        old={"status": _TRANSFER_STATUS.APPROVED.value},
        new={
            "status": _TRANSFER_STATUS.APPLIED.value,
            "from_transaction": str(debit.pk),
            "to_transaction": str(credit.pk),
        },
        severity="warning",
        request=request,
    )
    return locked


# =============================================================================
# Ҳамгироӣ: қабули мол (GRN) — accrual
# =============================================================================
def _receipt_accrual_amount(receipt) -> tuple[Decimal, Decimal]:
    """``(маблағ, миқдор)``-и accrual аз сатрҳои GRN.

    Формула: ``миқдори ҚАБУЛШУДА × нархи сатри PO``. Маҳз ``quantity_accepted``,
    на ``quantity_received``: моли радшуда ё вайрон ба таъминкунанда бармегардад
    ва ҳеҷ гоҳ ҳисобнома намегирад — accrual барои он қарзи бардурӯғ месохт.

    Миқдори GRN дар воҳиди АСОСИИ мавод аст, нархи PO бошад дар воҳиди сатри
    PO. Бе табдил (``services_units.convert``) як «тонна»-и қабулшуда ба нархи
    «килограмм» зарб мешуд.
    """
    from apps.warehouse import services_units  # импорти локалӣ: танҳо хониш

    total = _ZERO
    quantity = Decimal("0.000")
    for line in receipt.lines.all():
        accepted = line.quantity_accepted
        if accepted <= 0 or line.order_line_id is None:
            # Сатри бе PO нарх надорад: GRN-и ад-hoc ҳуҷҷати молиявӣ нест ва
            # арзиши он танҳо аз ҳисобнома маълум мешавад.
            continue
        order_line = line.order_line
        in_order_unit = services_units.convert(accepted, line.material.base_unit, order_line.unit)
        total += to_money(in_order_unit * order_line.unit_price)
        quantity += accepted
    return to_money(total), quantity


def _receipt_cost_code(receipt, cost_code):
    """Коди хароҷоти accrual: параметр -> snapshot-и ӯҳдадорӣ -> сатрҳои PO.

    *** РОҲИ МАЪМУЛӢ АКНУН SNAPSHOT-И ӮҲДАДОРӢ АСТ ***

    Коди хароҷот дар ``PurchaseOrderLine.cost_code`` зиндагӣ мекунад ва
    ҳангоми сохтани ӯҳдадорӣ ба ``Commitment.cost_code`` мекӯчад
    (``services_commitment.purchase_order_cost_code``). GRN маҳз ҳамон
    snapshot-ро мехонад, на сатри ҷории PO: accrual бояд ҳамон кодеро гирад,
    ки ваъдаи ин пул дар он захира шудааст — вагарна «ваъда дар коди A, мол
    дар коди B» ва план-факти ҳеҷ як код намехонад.

    *** ЧАРО ДУЮМИН РОҲ (сатрҳои PO) ЛОЗИМ АСТ ***

    PO метавонад ӯҳдадории ХУДРО надошта бошад, зеро шартномаи зинда онро
    мепӯшонад (``find_covering_contract_commitment``). Он ҷо snapshot нест,
    вале сатрҳои PO код доранд ва тахмин лозим намешавад.

    *** ЧАРО ХАТО ҲАНӮЗ ҲАСТ ***

    Фармоиши КӮҲНА (то ҷорӣ шудани майдони код) ҳеҷ кадоме надорад. Ба ҷои
    тахмини хомӯш — ки хароҷотро ба коди тасодуфӣ мебурд — хатои возеҳ:
    беҳтар аст сабт нашавад, назар ба он ки дар коди нодуруст пайдо шавад.
    Пости анборро ин хато боз НАМЕДОРАД (``warehouse.services_receiving``) ва
    пас аз пур кардани код ``accrue_from_goods_receipt``-и идемпотентӣ онро
    ҳар вақт сохта метавонад.
    """
    if cost_code is not None:
        return _load(receipt.company, CostCode, cost_code)
    commitment = services_commitment.for_source(
        receipt.company,
        source_type=Commitment.SourceType.PURCHASE_ORDER,
        source_id=receipt.order_id,
    )
    if commitment is not None and commitment.cost_code_id is not None:
        return commitment.cost_code
    order = receipt.order
    if order is not None:
        from_lines = services_commitment.purchase_order_cost_code(order)
        if from_lines is not None:
            return from_lines
    raise err.BusinessRuleViolation(
        "Коди хароҷоти ин қабул муайян нашуд — онро ошкоро нишон диҳед.",
        details={
            "reason": "cost_code_required_for_accrual",
            "receipt_id": str(receipt.pk),
            "field": "cost_code",
        },
    )


def accrue_from_goods_receipt(
    receipt,
    *,
    cost_code=None,
    actor=None,
    membership=None,
    request=None,
) -> ProjectCostTransaction | None:
    """Аз GRN-и ``posted`` хароҷоти ЭҲТИМОЛӢ (``accrual``) месозад.

    ИДЕМПОТЕНТӢ: агар барои ҳамин GRN аллакай сатри ``accrual`` бошад (ҳатто
    сторношуда), ҳамон сатр бармегардад ва сатри нав СОХТА НАМЕШАВАД. Ин
    муҳимтарин ҷузъи ҳимоя аст: пас аз он ки ҳисобнома accrual-ро сторно кард,
    даъвати такрорӣ набояд онро «зинда» кунад ва хароҷотро ду баробар созад.

    ``None`` бармегардад, вақте GRN хароҷоти лоиҳа СОХТА НАМЕТАВОНАД:
    бе PO, бе лоиҳа ё бе миқдори қабулшуда. Ин ҳолати муқаррарист (хариди
    хоҷагии умумӣ ба буҷети лоиҳа намеравад), на хато.

    ``apps/warehouse`` ТАНҲО ХОНДА мешавад — ҳеҷ майдони он навишта намешавад.
    """
    if receipt.status != type(receipt).Status.POSTED:
        raise err.BusinessRuleViolation(
            "Accrual танҳо аз қабули постшуда сохта мешавад.",
            details={"receipt_id": str(receipt.pk), "status": receipt.status},
        )

    existing = for_source(
        receipt.company,
        source_type=_SOURCE.GOODS_RECEIPT,
        source_id=receipt.pk,
        basis=_BASIS.ACCRUAL,
    )
    if existing is not None:
        return existing

    order = receipt.order
    project = getattr(order, "project", None) if order is not None else None
    if project is None:
        return None

    amount, quantity = _receipt_accrual_amount(receipt)
    if amount <= _ZERO:
        return None

    day = receipt.received_at or receipt.posted_at or timezone.now()
    return record_posted(
        receipt.company,
        project=project,
        cost_code=_receipt_cost_code(receipt, cost_code),
        basis=_BASIS.ACCRUAL,
        source_type=_SOURCE.GOODS_RECEIPT,
        source_id=receipt.pk,
        transaction_date=_as_date(day),
        amount=amount,
        quantity=quantity,
        currency=order.currency,
        description=f"goods_receipt:{receipt.number}",
        actor=actor,
        membership=membership,
        request=request,
    )


def release_accrual(
    receipt_id,
    company,
    *,
    reason: str,
    actor=None,
    membership=None,
    request=None,
) -> ProjectCostTransaction | None:
    """Accrual-и як GRN-ро сторно мекунад — МАҲЗ ИН ҲИСОБИ ДУКАРАТАРО МЕБАНДАД.

    Вақте ҳисобномаи ҳамон қабул тасдиқ мешавад, ҳамон пул ҳамчун ``actual``
    ба ledger медарояд. Агар accrual боқӣ монад, ҳарду дар ҳисобот пайдо
    мешаванд ва хароҷоти лоиҳа ДУ БАРОБАР менамояд.

    Идемпотентӣ: агар accrual набошад ё аллакай сторно шуда бошад — ``None``,
    на хато. Тасдиқи такрории ҳисобнома набояд 422 диҳад.
    """
    accrual = for_source(
        company,
        source_type=_SOURCE.GOODS_RECEIPT,
        source_id=receipt_id,
        basis=_BASIS.ACCRUAL,
    )
    if accrual is None or accrual.status != _STATUS.POSTED:
        return None
    return reverse_transaction(
        accrual,
        reason=reason,
        actor=actor,
        membership=membership,
        request=request,
    )


# =============================================================================
# Ҳамгироӣ: ҳисобнома ва пардохт (duck-typing — мавҷи 7.5)
# =============================================================================
def _first_attr(obj, names: tuple[str, ...], default=None):
    for name in names:
        if hasattr(obj, name):
            value = getattr(obj, name)
            if value is not None:
                return value
    return default


def invoice_receipt_ids(invoice) -> list[Any]:
    """ID-и GRN-ҳое, ки ин ҳисобнома онҳоро мепӯшонад.

    Се роҳ (аз мушаххас ба умумӣ) — модели ҳисобномаи 7.5 ҳар кадомеро дошта
    метавонад ва ин ҷо ҳеҷ импорти сахт нест:

    1. ``invoice.goods_receipt_id`` — пайванди ЯККА;
    2. ``invoice.goods_receipts`` — related manager/M2M;
    3. ``invoice.purchase_order_id``/``order_id`` — ҳамаи GRN-ҳои ПОСТШУДАИ
       ҳамон фармоиш.

    Роҳи сеюм барои ҳолати маъмултарини сохтмон аст: ҳисобнома ба PO меояд, на
    ба як қабули мушаххас.
    """
    single = getattr(invoice, "goods_receipt_id", None)
    if single is not None:
        return [single]

    related = getattr(invoice, "goods_receipts", None)
    if related is not None and hasattr(related, "values_list"):
        ids = list(related.values_list("pk", flat=True))
        if ids:
            return ids

    order_id = _first_attr(invoice, ("purchase_order_id", "order_id"))
    if order_id is None:
        return []

    from apps.warehouse.models_receiving import GoodsReceipt

    return list(
        GoodsReceipt.objects.for_company(invoice.company)
        .filter(order_id=order_id, status=GoodsReceipt.Status.POSTED)
        .values_list("pk", flat=True)
    )


def actual_from_invoice(
    invoice,
    *,
    cost_code=None,
    actor=None,
    membership=None,
    request=None,
) -> ProjectCostTransaction | None:
    """Аз ҳисобномаи ТАСДИҚШУДА хароҷоти ВОҚЕӢ (``actual``) месозад.

    ***ВА ҲАТМАН accrual-и GRN-ҳои марбутро СТОРНО мекунад*** — маҳз ҳамин ду
    амали ҷуфт ҳисоби дукаратаро мебанданд. Ҳарду дар ЯК транзаксия: вагарна
    лаҳзае пайдо мешуд, ки ҳам accrual ҳам actual дар ledger ҳастанд ва
    ҳисоботи ҳамон лаҳза хароҷотро ду баробар нишон медод.

    **Қарордоди duck-typing** (модели ҳисобнома дар мавҷи 7.5 сохта мешавад,
    ин ҷо ҳеҷ импорти сахт нест). Объект бояд дошта бошад:

    - ``company``, ``pk``;
    - ``project`` (агар ``None`` бошад -> ``None`` бармегардад: ҳисобномаи
      хоҷагии умумӣ ба буҷети лоиҳа намеравад);
    - ``status`` — бояд дар ``INVOICE_ACTUAL_STATUSES`` бошад;
    - ``total_amount`` (ё ``amount``/``net_amount``);
    - ихтиёрӣ: ``currency``, ``invoice_date``/``document_date``/``date``,
      ``cost_code``, ``number``, ва яке аз пайвандҳои GRN
      (ниг. ``invoice_receipt_ids``).
    """
    status = getattr(invoice, "status", None)
    if status not in INVOICE_ACTUAL_STATUSES:
        raise err.BusinessRuleViolation(
            "Хароҷоти воқеӣ танҳо аз ҳисобномаи тасдиқшуда сохта мешавад.",
            details={
                "reason": "invoice_not_approved",
                "status": str(status),
                "allowed": sorted(INVOICE_ACTUAL_STATUSES),
            },
        )

    company = invoice.company
    existing = for_source(
        company,
        source_type=_SOURCE.VENDOR_INVOICE,
        source_id=invoice.pk,
        basis=_BASIS.ACTUAL,
    )
    if existing is not None:
        # Идемпотентӣ, вале accrual бояд ҳатман баста бошад: тасдиқи такрорӣ
        # набояд имконияти зинда мондани accrual-ро гузорад.
        _release_invoice_accruals(invoice, actor=actor, membership=membership, request=request)
        return existing

    project = getattr(invoice, "project", None)
    if project is None:
        return None

    amount = to_money(_first_attr(invoice, ("total_amount", "amount", "net_amount"), _ZERO))
    if amount <= _ZERO:
        return None

    code = cost_code if cost_code is not None else getattr(invoice, "cost_code", None)
    if code is None:
        raise err.BusinessRuleViolation(
            "Коди хароҷоти ин ҳисобнома муайян нашуд — онро ошкоро нишон диҳед.",
            details={"reason": "cost_code_required_for_actual", "field": "cost_code"},
        )

    day = _first_attr(
        invoice, ("invoice_date", "document_date", "date", "created_at"), timezone.now()
    )
    number = getattr(invoice, "number", None) or str(invoice.pk)

    with transaction.atomic():
        actual = record_posted(
            company,
            project=project,
            cost_code=code,
            basis=_BASIS.ACTUAL,
            source_type=_SOURCE.VENDOR_INVOICE,
            source_id=invoice.pk,
            transaction_date=_as_date(day),
            amount=amount,
            currency=getattr(invoice, "currency", "TJS"),
            description=f"vendor_invoice:{number}",
            actor=actor,
            membership=membership,
            request=request,
        )
        _release_invoice_accruals(invoice, actor=actor, membership=membership, request=request)
    return actual


def _release_invoice_accruals(invoice, *, actor=None, membership=None, request=None) -> None:
    """Ҳамаи accrual-ҳои GRN-ҳои ин ҳисобномаро сторно мекунад."""
    number = getattr(invoice, "number", None) or str(invoice.pk)
    for receipt_id in invoice_receipt_ids(invoice):
        release_accrual(
            receipt_id,
            invoice.company,
            reason=f"vendor_invoice_approved:{number}",
            actor=actor,
            membership=membership,
            request=request,
        )


def release_actual_for_invoice(
    invoice,
    *,
    reason: str,
    actor=None,
    membership=None,
    request=None,
) -> ProjectCostTransaction | None:
    """Хароҷоти ВОҚЕИИ ин ҳисобномаро сторно мекунад (бекоркунии ҳисобнома).

    ҶУФТИ ҲАТМИИ ``actual_from_invoice``. Бе он бекоркунии ҳисобномаи
    тасдиқшуда сатри ledger-ро ЗИНДА мемонд: ҳуҷҷат дигар вуҷуд надорад, вале
    буҷети лоиҳа то абад хароҷоти онро мебинад ва ҳеҷ роҳи ҳисоботӣ барои
    бартараф кардани он нест.

    Идемпотентӣ: агар сатр набошад ё аллакай сторно шуда бошад — ``None``,
    на хато (бекоркунии такрорӣ набояд 422 диҳад).
    """
    txn = for_source(
        invoice.company,
        source_type=_SOURCE.VENDOR_INVOICE,
        source_id=invoice.pk,
        basis=_BASIS.ACTUAL,
    )
    if txn is None or txn.status != _STATUS.POSTED:
        return None
    return reverse_transaction(
        txn,
        reason=reason,
        actor=actor,
        membership=membership,
        request=request,
    )


def release_cash_for_payment(
    payment,
    *,
    reason: str,
    actor=None,
    membership=None,
    request=None,
) -> ProjectCostTransaction | None:
    """Ҳаракати ПУЛи ин пардохтро сторно мекунад (сторнои пардохт).

    ҶУФТИ ҲАТМИИ ``cash_from_payment``. Пардохти сторношуда аз
    ``paid_amount``-и ҳисобнома худ аз худ мебарояд (``recalc_paid_amount``
    танҳо ``posted``-ро мешуморад), вале сатри ``cash``-и ledger чунин
    худкорӣ надорад — онро бояд ошкоро баргардонд, вагарна ҷараёни нақдинаи
    лоиҳа пули баргардонидашударо ҳамчун харҷшуда нишон медиҳад.
    """
    txn = for_source(
        payment.company,
        source_type=_SOURCE.PAYMENT,
        source_id=payment.pk,
        basis=_BASIS.CASH,
    )
    if txn is None or txn.status != _STATUS.POSTED:
        return None
    return reverse_transaction(
        txn,
        reason=reason,
        actor=actor,
        membership=membership,
        request=request,
    )


def cash_from_payment(
    payment,
    *,
    cost_code=None,
    actor=None,
    membership=None,
    request=None,
) -> ProjectCostTransaction | None:
    """Аз пардохти ``posted`` ҳаракати ПУЛ (``cash``) месозад.

    ``cash`` ЧЕНАКИ СЕЮМ аст ва ба ``actual`` ҲЕҶ ГОҲ ҷамъ намешавад: як
    ҳисобномаи 10 000 сомонӣ метавонад дар се пардохт баста шавад, ва он гоҳ
    ``actual = 10 000`` вале ``cash = 10 000`` низ — на 20 000. Пардохт
    хароҷоти НАВ намесозад, танҳо мегӯяд, ки пул кай аз ҳисоб баромад.

    **Қарордоди duck-typing**: ``company``, ``pk``, ``project``, ``status``
    (дар ``PAYMENT_CASH_STATUSES``), ``amount`` (ё ``total_amount``), ихтиёрӣ
    ``currency``, ``payment_date``/``paid_at``/``date``, ``cost_code``,
    ``number``.
    """
    status = getattr(payment, "status", None)
    if status not in PAYMENT_CASH_STATUSES:
        raise err.BusinessRuleViolation(
            "Ҳаракати пул танҳо аз пардохти постшуда сохта мешавад.",
            details={
                "reason": "payment_not_posted",
                "status": str(status),
                "allowed": sorted(PAYMENT_CASH_STATUSES),
            },
        )

    company = payment.company
    existing = for_source(
        company, source_type=_SOURCE.PAYMENT, source_id=payment.pk, basis=_BASIS.CASH
    )
    if existing is not None:
        return existing

    project = getattr(payment, "project", None)
    if project is None:
        return None

    amount = to_money(_first_attr(payment, ("amount", "total_amount"), _ZERO))
    if amount <= _ZERO:
        return None

    code = cost_code if cost_code is not None else getattr(payment, "cost_code", None)
    if code is None:
        raise err.BusinessRuleViolation(
            "Коди хароҷоти ин пардохт муайян нашуд — онро ошкоро нишон диҳед.",
            details={"reason": "cost_code_required_for_cash", "field": "cost_code"},
        )

    day = _first_attr(payment, ("payment_date", "paid_at", "date", "created_at"), timezone.now())
    number = getattr(payment, "number", None) or str(payment.pk)
    return record_posted(
        company,
        project=project,
        cost_code=code,
        basis=_BASIS.CASH,
        source_type=_SOURCE.PAYMENT,
        source_id=payment.pk,
        transaction_date=_as_date(day),
        amount=amount,
        currency=getattr(payment, "currency", "TJS"),
        description=f"payment:{number}",
        actor=actor,
        membership=membership,
        request=request,
    )


# =============================================================================
# Ҳисобот
# =============================================================================
def _basis_total(company, project, basis: str) -> Decimal:
    """Ҷамъи як ченак дар ledger.

    Филтр ``status__in=LEDGER_STATUSES`` аст, на ``status="posted"``: ҷуфти
    «аслӣ (reversed) + баръакс (posted)» бояд ба сифр афтад. Бо филтри
    ``posted``-и танҳо натиҷа ``−X`` мешуд ва сторно лоиҳаро даромаднок нишон
    медод — ниг. ``LEDGER_STATUSES``.
    """
    total = (
        ProjectCostTransaction.objects.for_company(company)
        .filter(
            project=project,
            basis=basis,
            status__in=LEDGER_STATUSES,
            # Ҳимояи ДУЮМ болои инварианти ``ensure_ledger_currency``: сатрҳои
            # то ин ислоҳ навишташуда метавонанд асъори бегона дошта бошанд ва
            # ҷамъи бефилтр онҳоро ҳамчун сомонӣ мешумурд.
            currency=project_currency(project),
        )
        .aggregate(total=Sum("amount"))["total"]
    )
    return to_money(total or _ZERO)


def project_cost_summary(project) -> dict[str, Any]:
    """Чор ченаки ҶУДОи лоиҳа — ҳеҷ калиди «ҷамъи умумӣ» надорад.

    Набудани чунин калид қасдан аст: ``committed + accrual + actual + cash``
    рақами бемаъност (ҳамон як хариди 10 000 чор бор ҳисоб мешавад). Ҳар
    истеъмолкунанда бояд ошкоро интихоб кунад, ки кадом ченакро мехонад.

    - ``committed`` — ӯҳдадории КУШОДА (``current − released``) аз
      ``Commitment``: «чӣ қадар ваъда додаем ва ҳанӯз накушодаем».
    - ``accrual`` — қарзи эҳтимолии GRN-ҳо; пас аз омадани ҳисобнома ба сифр
      меафтад.
    - ``actual`` — хароҷоти ВОҚЕӢ (ҳисобномаҳои тасдиқшуда + интиқолҳо).
    - ``cash`` — пули аз ҳисоб баромада.
    - ``unallocated`` — қисми хароҷоти ledger, ки ҳанӯз ба кодҳо тақсим нашуд.
      ТАНҲО аз ченакҳои ХАРОҶОТ (``ALLOCATABLE_BASES``) ва ТАНҲО бо асъори
      лоиҳа: ҷамъи ҳамаи ченакҳо ҳамон як хариди воқеиро се бор мешумурд.
    """
    company = project.company
    committed = (
        Commitment.objects.for_company(company)
        .filter(project=project)
        .exclude(status=Commitment.Status.CANCELLED)
        .aggregate(
            current=Sum("current_amount"),
            released=Sum("released_amount"),
        )
    )
    open_committed = to_money(committed["current"] or _ZERO) - to_money(
        committed["released"] or _ZERO
    )

    currency = project_currency(project)
    # ``basis__in=ALLOCATABLE_BASES`` — ниг. ``ALLOCATABLE_BASES``: ҷамъи ҳамаи
    # ченакҳо «тақсимнашуда»-ро се баробар варам мекард.
    ledger = ProjectCostTransaction.objects.for_company(company).filter(
        project=project,
        status__in=LEDGER_STATUSES,
        currency=currency,
        basis__in=ALLOCATABLE_BASES,
    )
    ledger_total = to_money(ledger.aggregate(total=Sum("amount"))["total"] or _ZERO)
    allocated = to_money(
        CostAllocation.objects.for_company(company)
        .filter(
            transaction__project=project,
            transaction__status__in=LEDGER_STATUSES,
            transaction__currency=currency,
            transaction__basis__in=ALLOCATABLE_BASES,
        )
        .aggregate(total=Sum("amount"))["total"]
        or _ZERO
    )

    return {
        "project_id": str(project.pk),
        "committed": str(open_committed),
        "accrual": str(_basis_total(company, project, _BASIS.ACCRUAL)),
        "actual": str(_basis_total(company, project, _BASIS.ACTUAL)),
        "cash": str(_basis_total(company, project, _BASIS.CASH)),
        "unallocated": str(ledger_total - allocated),
        "generated_at": timezone.now().isoformat(),
    }
