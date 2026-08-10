"""Қабати service-и пешбинӣ, тафовут ва ҷараёни пул (Phase 7.7).

*** ҲАМАИ ФОРМУЛАҲО ЯК ҶО ***

Ин модул ягона ҷоест, ки ``ETC``/``EAC``/``VAC`` ҳисоб мешаванд. Ҳар як
формула функсияи ҶУДОи худро дорад, на сатре дар дохили як ҳисоби калон:

- ҳар кадомро тест бо рақами ДАСТӢ санҷида метавонад (``2 000 − 1 200 = 800``),
  на танҳо натиҷаи ниҳоиро, ки даҳ ҷузъ дорад;
- вақте роҳбар мепурсад «ин рақам аз куҷо омад», ҷавоб як функсияи
  дувоздаҳсатра аст, на пурсиши SQL-и сеқабата;
- иваз кардани як формула (масалан ``budget_remaining``) ба дигарҳо даст
  намезанад.

*** ҲИСОБИ ДУКАРАТА — САБАБИ АСОСИИ ЭҲТИЁТ ***

::

    committed   ваъда   ─┐
    accrual     эҳтимол ─┼─ ЧОР ҶАВОБИ ГУНОГУН БА ЧОР САВОЛ
    actual      воқеӣ   ─┤   ҶАМЪИ ОНҲО РАҚАМИ БЕМАЪНОСТ
    cash/paid   пул     ─┘

``EAC = actual + ETC`` — маҳз ва ТАНҲО ``actual``. ``accrual`` дар натиҷа
НИШОН дода мешавад (то корбар бубинад, ки мол омадаасту ҳисобнома нест), вале
ба ``EAC`` ҲЕҶ ГОҲ ҷамъ намешавад: як хариди 10 000 сомонӣ дар як лаҳза ҳам
``accrual`` ҳам ``actual`` дошта метавонад ва ҷамъи онҳо 20 000 медод.
``committed`` низ ҷамъ намешавад — он ба ``ETC`` тавассути
``remaining_commitment`` (яъне ҚИСМИ ҲАНӮЗ ХАРҶНАШУДА) меравад, на яклухт.
Тести марказӣ: ``test_accrual_never_reaches_eac``.

*** ЧАРО ҶАМЪИ LEDGER ``posted`` + ``reversed`` МЕГИРАД ***

Сторно сатри НАВи манфии ``posted`` месозад ва сатри аслиро ``reversed``
мекунад (ниг. ``models_cost.LEDGER_STATUSES``). Агар ин ҷо ҷамъ танҳо
``posted``-ро мегирифт, ҷуфти «аслӣ + баръакс» ``0 + (−X) = −X`` медод —
яъне сторнои як хароҷот лоиҳаро «даромаднок» нишон медод ва ``VAC`` бесадо
беҳтар мешуд. Бо ҳарду ҳолат ҷуфт маҳз ба сифр меафтад.

*** ЧАРО ҲИСОБОТ ДАВРАИ БАСТАРО ҚАБУЛ МЕКУНАД ***

``services_periods.ensure_open(..., allow_closed=True)``: пешбинӣ НАВИШТИ
ledger нест, он хониш аст. Рад кардани моҳи басташуда маънои онро дошт, ки
ҳисоботи ҷамъбастии соли гузашта умуман сохта намешавад.
"""

from __future__ import annotations

import calendar
import datetime as dt
from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check
from apps.construction.models_progress import ProgressSnapshot
from apps.projects.models import Project

from . import services_periods
from .models_budget import ProjectBudget
from .models_change_order import ChangeOrder
from .models_contract import Commitment, ContractMilestone
from .models_cost import LEDGER_STATUSES, ProjectCostTransaction
from .models_forecast import (
    OPEN_COMMITMENT_STATUSES,
    PERIOD_LENGTH,
    ProjectCashFlowEntry,
    ProjectForecast,
    ProjectForecastSnapshot,
)
from .models_invoice import PAYABLE_INVOICE_STATUSES, VendorInvoice

__all__ = [
    "CASH_FLOW_ENTITY",
    "ENTITY_TYPE",
    "MAX_CASH_FLOW_MONTHS",
    "SNAPSHOT_ENTITY",
    "actual",
    "actual_against_commitments",
    "calculate",
    "cash_flow",
    "committed",
    "current_budget",
    "estimate_at_completion",
    "estimate_to_complete",
    "load_forecast",
    "original_budget",
    "paid",
    "period_of",
    "project_progress",
    "refresh_cash_flow",
    "remaining_commitment",
    "set_forecast",
    "take_snapshot",
    "variance_at_completion",
]

#: Slug-ҳои ягона барои audit.
ENTITY_TYPE = "finance_project_forecast"
SNAPSHOT_ENTITY = "finance_forecast_snapshot"
CASH_FLOW_ENTITY = "finance_cash_flow_entry"

_ZERO = Decimal("0.00")
_ONE = Decimal("1")
_HUNDRED = Decimal("100")

_METHOD = ProjectForecast.EtcMethod
_BASIS = ProjectCostTransaction.Basis

#: Уфуқи ҳадди аксари ҷадвали ҷараёни пул. Маҳдудият қасдан аст: ``months``
#: аз клиент меояд ва ``?months=100000`` сад ҳазор сатр месохт — DoS-и бе ҳеҷ
#: ҳиллаи махсус.
MAX_CASH_FLOW_MONTHS = 60
DEFAULT_CASH_FLOW_MONTHS = 12

#: Марҳилаҳое, ки ҳанӯз ба ҳисобнома табдил НАЁФТААНД.
#:
#: 【ЧАРО ``invoiced``/``paid`` НЕСТАНД】 ҳамин ки марҳила ҳисобнома гирифт,
#: ҳамон пул дар ``VendorInvoice`` низ ҳаст ва ҳарду ба нақшаи ҳамон моҳ
#: мерафтанд — ҳисоби дукарата дар ҷадвали пул.
_PLANNED_MILESTONE_STATUSES: tuple[str, ...] = (
    ContractMilestone.Status.PENDING,
    ContractMilestone.Status.ACHIEVED,
)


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


def load_project(company, value: Any) -> Project:
    """Лоиҳаро дар доираи tenant бор мекунад; лоиҳаи бегона -> 404.

    Ҳарду ҳолат (нест ва бегона) ЯК ҷавоб медиҳанд — вагарна ҷавоб худаш
    мавҷудияти лоиҳаи ширкати дигарро тасдиқ мекард.
    """
    if isinstance(value, Project):
        if value.company_id != company.id:
            raise err.NotFound()
        return value
    project = Project.objects.for_company(company).filter(pk=value).first()
    if project is None:
        raise err.NotFound()
    return project


def period_of(value: dt.date | dt.datetime) -> str:
    """Санаро ба калиди давра ``YYYY-MM`` мубаддал мекунад."""
    if isinstance(value, dt.datetime):
        value = timezone.localdate(value) if timezone.is_aware(value) else value.date()
    return f"{value.year:04d}-{value.month:02d}"


def normalize_period(value: Any) -> str:
    """Ҳар шакли даврро ба ``YYYY-MM`` меорад ва онро ТАФТИШ мекунад.

    【ЧАРО ТАФТИШ ДАР PYTHON, НА ДАР БАЗА】 ``CheckConstraint``-и regex дар
    SQLite (тестҳо) ва PostgreSQL (production) ду рафтори гуногун дорад —
    маҳдудияте, ки дар як муҳит кор мекунад ва дар дигаре не, аз набудани он
    бадтар аст. Ин ҷо дарвозаи ЯГОНАи навишти ``period`` аст.
    """
    if isinstance(value, dt.date | dt.datetime):
        return period_of(value)
    text = str(value or "").strip()
    if len(text) != PERIOD_LENGTH or text[4] != "-":
        raise err.ForecastInvalid(
            "Давра бояд дар шакли YYYY-MM бошад.",
            details={"field": "period", "received": text},
        )
    year, _, month = text.partition("-")
    if not (year.isdigit() and month.isdigit()) or not 1 <= int(month) <= 12:
        raise err.ForecastInvalid(
            "Давра бояд дар шакли YYYY-MM бошад.",
            details={"field": "period", "received": text},
        )
    return f"{int(year):04d}-{int(month):02d}"


def period_bounds(period: str) -> tuple[dt.date, dt.date]:
    """Рӯзи АВВАЛ ва ОХИРИ давра — ҳудуди пурсиши ``transaction_date``."""
    year, month = int(period[:4]), int(period[5:])
    last_day = calendar.monthrange(year, month)[1]
    return dt.date(year, month, 1), dt.date(year, month, last_day)


def _add_months(day: dt.date, count: int) -> dt.date:
    """Рӯзи аввали моҳи ``count`` моҳ пас аз моҳи ``day``."""
    index = (day.year * 12 + day.month - 1) + count
    return dt.date(index // 12, index % 12 + 1, 1)


def _months_window(months: int, start: dt.date | None) -> list[str]:
    """Рӯйхати даврҳои ``YYYY-MM`` аз моҳи ``start`` (пешфарз — ҷорӣ)."""
    if months < 1 or months > MAX_CASH_FLOW_MONTHS:
        raise err.ForecastInvalid(
            f"Шумораи моҳҳо бояд аз 1 то {MAX_CASH_FLOW_MONTHS} бошад.",
            details={"field": "months", "received": str(months)},
        )
    first = (start or timezone.localdate()).replace(day=1)
    return [period_of(_add_months(first, offset)) for offset in range(months)]


# =============================================================================
# ФОРМУЛАҲО — ҳар кадом ҷудо, ҳар кадом бо тести худ
# =============================================================================
def approved_budget(project) -> ProjectBudget | None:
    """Ягона буҷети ТАСДИҚШУДАи лоиҳа (ё ``None``).

    Ягонагиро ``uq_finance_budget_one_approved_per_project`` дар сатҳи база
    кафолат медиҳад — ин ҷо ``.first()`` бехатар аст.
    """
    return (
        ProjectBudget.objects.for_company(project.company)
        .filter(project=project, status=ProjectBudget.Status.APPROVED)
        .first()
    )


def original_budget(project) -> Decimal:
    """``original_budget`` = ``original_total``-и буҷети тасдиқшуда.

    Лоиҳаи бе буҷети тасдиқшуда сифр мегирад, на хато: пешбинӣ дар марҳилаи
    аввал ҳам бояд кор кунад (он гоҳ ``VAC`` фавран манфӣ мешавад ва маҳз
    ҳамин сигнал лозим аст — «мо бе буҷет харҷ мекунем»).
    """
    budget = approved_budget(project)
    return to_money(budget.original_total) if budget is not None else _ZERO


def implemented_change_total(project) -> Decimal:
    """Ҷамъи ``cost_impact``-и фармоишҳои тағйироти ТАТБИҚШУДА.

    【ЧАРО ``implemented``, НА ``approved``】 «тасдиқ шуд» ва «ба буҷет зада
    шуд» ду ҳодисаи гуногунанд ва байни онҳо вақт мегузарад (ниг.
    ``models_change_order``). Гирифтани ``approved`` буҷети ҷориро аз рақами
    воқеии буҷет пеш мебурд — лоиҳа солимтар менамуд, назар ба он ки ҳаст.

    Метавонад МАНФӢ бошад: камкунии ҳаҷм ҳамон қадар тағйироти қонунист.
    """
    total = (
        ChangeOrder.objects.for_company(project.company)
        .filter(project=project, status=ChangeOrder.Status.IMPLEMENTED)
        .aggregate(total=Sum("cost_impact"))["total"]
    )
    return to_money(total or _ZERO)


def current_budget(project) -> Decimal:
    """``current_budget = original_budget + Σ(CO-и implemented)``."""
    return to_money(original_budget(project) + implemented_change_total(project))


def committed(project) -> Decimal:
    """Ӯҳдадории КУШОДА = ``Σ(current_amount − released_amount)``.

    Танҳо ``active``/``partially_released`` (ниг.
    ``models_forecast.OPEN_COMMITMENT_STATUSES``). Ин ЧЕНАКИ ҶУДОст ва ба
    ``actual`` ҳеҷ гоҳ ҷамъ намешавад.
    """
    rows = (
        Commitment.objects.for_company(project.company)
        .filter(project=project, status__in=OPEN_COMMITMENT_STATUSES)
        .aggregate(current=Sum("current_amount"), released=Sum("released_amount"))
    )
    return to_money((rows["current"] or _ZERO) - (rows["released"] or _ZERO))


def _basis_total(project, basis: str) -> Decimal:
    """Ҷамъи ledger дар як ченак — ``posted`` + ``reversed`` (ниг. модул)."""
    total = (
        ProjectCostTransaction.objects.for_company(project.company)
        .filter(project=project, basis=basis, status__in=LEDGER_STATUSES)
        .aggregate(total=Sum("amount"))["total"]
    )
    return to_money(total or _ZERO)


def actual(project) -> Decimal:
    """Хароҷоти ВОҚЕӢ — ``basis=actual`` -и ledger. Ягона ҷузъи ``EAC``."""
    return _basis_total(project, _BASIS.ACTUAL)


def paid(project) -> Decimal:
    """Пули аз ҳисоб баромада — ``basis=cash`` -и ledger."""
    return _basis_total(project, _BASIS.CASH)


def accrual(project) -> Decimal:
    """Қарзи ЭҲТИМОЛӢ — ``basis=accrual``.

    НИШОН дода мешавад, вале ба ``EAC`` ҲЕҶ ГОҲ намеравад: пас аз омадани
    ҳисобнома ҳамон пул ``actual`` мешавад ва ҷамъи ду ченак ду баробар медод
    (ниг. ``services_cost.release_accrual``).
    """
    return _basis_total(project, _BASIS.ACCRUAL)


def actual_against_commitments(project) -> Decimal:
    """Он қисми ``actual``, ки аллакай ба ҳисоби ӯҳдадориҳои КУШОДА рафтааст.

    【ЧАРО ИН РАҚАМ УМУМАН ЛОЗИМ АСТ】 ``committed`` ваъдаи ПУРРАи ҳуҷҷат аст
    (масалан PO-и 10 000). Вақте ҳисобномаи 6 000-и ҳамон PO тасдиқ мешавад,
    ин 6 000 дар ``actual`` пайдо мешавад, вале ``Commitment.released_amount``
    худ ба худ намеафзояд (озодкунӣ амали ОШКОРОи ``services_commitment``
    аст). Агар ``ETC`` ҳамон лаҳза ҳарду — 10 000-и ваъда ва 6 000-и воқеиро —
    мегирифт, лоиҳа 16 000 хароҷоти оянда нишон медод, дар ҳоле ки воқеан
    боз 4 000 мондааст. Маҳз барои ҳамин ``remaining_commitment`` тарҳ мекунад.

    【ЧАРО ҲИСОБНОМА БА PO/ШАРТНОМА ТАРҶУМА МЕШАВАД】 сатри хароҷот манбаи
    худро ҳамчун «ҳисобномаи X» медонад, вале ӯҳдадорӣ манбаи худро ҳамчун
    «PO-и Y» медонад. Бе ин тарҷума ҳеҷ гоҳ маълум намешуд, ки ин хароҷот ба
    кадом ваъда мезанад — ва тарҳ умуман кор намекард.
    """
    company = project.company
    open_sources = set(
        Commitment.objects.for_company(company)
        .filter(project=project, status__in=OPEN_COMMITMENT_STATUSES)
        .values_list("source_id", flat=True)
    )
    if not open_sources:
        return _ZERO

    rows = list(
        ProjectCostTransaction.objects.for_company(company)
        .filter(project=project, basis=_BASIS.ACTUAL, status__in=LEDGER_STATUSES)
        .exclude(source_id=None)
        .values_list("source_type", "source_id", "amount")
    )
    if not rows:
        return _ZERO

    invoice_ids = [
        source_id
        for source_type, source_id, _amount in rows
        if source_type == ProjectCostTransaction.SourceType.VENDOR_INVOICE
    ]
    invoice_links: dict[Any, tuple[Any, Any]] = {}
    if invoice_ids:
        invoice_links = {
            pk: (order_id, contract_id)
            for pk, order_id, contract_id in VendorInvoice.objects.for_company(company)
            .filter(pk__in=invoice_ids)
            .values_list("pk", "purchase_order_id", "contract_id")
        }

    total = _ZERO
    for source_type, source_id, amount in rows:
        keys: tuple[Any, ...] = (source_id,)
        if source_type == ProjectCostTransaction.SourceType.VENDOR_INVOICE:
            order_id, contract_id = invoice_links.get(source_id, (None, None))
            keys = (source_id, order_id, contract_id)
        if any(key is not None and key in open_sources for key in keys):
            total += amount
    return to_money(total)


def remaining_commitment(project) -> Decimal:
    """``max(committed − actual_against_commitments, 0)``.

    Сифр — ҳадди поён: агар ҳисобномаҳо аз ваъда гузаранд (over-invoice), ин
    рақам манфӣ мешуд ва ``ETC``-ро СУСТ мекард — яъне маҳз он лаҳзае, ки
    лоиҳа аз назорат мебарояд, пешбинӣ беҳтар менамуд.
    """
    value = committed(project) - actual_against_commitments(project)
    return value if value > _ZERO else _ZERO


def project_progress(project) -> Decimal | None:
    """Пешрафти ВОҚЕИИ лоиҳа ҳамчун ҳиссаи ``0…1`` (ё ``None``).

    Манбаъ ``construction.ProgressSnapshot`` -и сатҳи ЛОИҲА
    (``wbs_node IS NULL``) — ҳамон ҷамъбасти яхзада, ки apps/construction
    месозад. Ҳисоби мустақили пешрафт дар молия манбаи ДУЮМИ ҳақиқат месохт ва
    ду модул ҳатман ду рақами гуногун медоданд.
    """
    snapshot = (
        ProgressSnapshot.objects.for_company(project.company)
        .filter(project=project, wbs_node__isnull=True)
        .order_by("-snapshot_date")
        .first()
    )
    if snapshot is None:
        return None
    return (snapshot.actual_progress or _ZERO) / _HUNDRED


def estimate_to_complete(project, forecast: ProjectForecast | None = None) -> tuple[Decimal, str]:
    """``ETC`` ва усули ВОҚЕАН истифодашуда.

    ================================  =========================================
    Усул                              Формула
    ================================  =========================================
    ``manual``                        ``forecast.etc_amount``
    ``remaining_commitment``          ``remaining_commitment(project)``
    ``budget_remaining``              ``max(current_budget − actual, 0)``
    ``progress_based``                ``max(current_budget × (1−p) − actual, 0)``
    ================================  =========================================

    【ЧАРО ДУ ҚИМАТ БАРМЕГАРДАД】 ``progress_based`` бе маълумоти пешрафт
    имконнопазир аст ва ба ``budget_remaining`` бармегардад. Агар функсия
    танҳо рақам медод, ҳисобот мегуфт «аз рӯи пешрафт», дар ҳоле ки пешрафт
    умуман истифода нашудааст — дурӯғи хомӯш. Усули ВОҚЕӢ ба ҷавоби API ва ба
    snapshot меравад.

    【ЧАРО ``max(…, 0)`` ДАР ҲАМА ҶО】 ``ETC``-и манфӣ маънои «то анҷом пул ба
    мо бармегардад»-ро медод. Дар лоиҳаи аз буҷет гузашта ``current_budget −
    actual`` маҳз манфӣ мешавад; бе ҳадди поён ``EAC`` аз ``actual`` КАМТАР
    мешуд — яъне «мо камтар аз он ки аллакай харҷ кардаем, харҷ хоҳем кард».
    Ҳақиқати аз буҷет гузаштан дар ``VAC`` дида мешавад, на дар ``ETC``-и каҷ.
    """
    method = forecast.etc_method if forecast is not None else _METHOD.BUDGET_REMAINING

    if method == _METHOD.MANUAL:
        return to_money(forecast.etc_amount if forecast is not None else _ZERO), method

    if method == _METHOD.REMAINING_COMMITMENT:
        return remaining_commitment(project), method

    spent = actual(project)
    budget = current_budget(project)

    if method == _METHOD.PROGRESS_BASED:
        progress = project_progress(project)
        if progress is not None:
            value = to_money(budget * (_ONE - progress)) - spent
            return (value if value > _ZERO else _ZERO), method
        # Бозгашти ошкоро — ниг. docstring.
        method = _METHOD.BUDGET_REMAINING

    value = budget - spent
    return (value if value > _ZERO else _ZERO), _METHOD.BUDGET_REMAINING


def estimate_at_completion(spent: Decimal, etc: Decimal) -> Decimal:
    """``EAC = actual + ETC`` — ва ҳеҷ ҷузъи дигар.

    Маҳз ин ҷо ``committed`` ва ``accrual`` ба натиҷа НАМЕРАСАНД. Илова
    кардани ҳатто якеашон ҳисоби дукарата месохт (ниг. docstring-и модул).
    """
    return to_money(spent + etc)


def variance_at_completion(budget: Decimal, eac: Decimal) -> Decimal:
    """``VAC = current_budget − EAC``; МАНФӢ = аз буҷет гузаштан."""
    return to_money(budget - eac)


# =============================================================================
# Ҳисоби пурра
# =============================================================================
def calculate(project, forecast: ProjectForecast | None = None) -> dict[str, Any]:
    """Ҳамаи рақамҳои пешбинии як лоиҳа дар ЯК dict.

    Калиди «ҷамъи умумӣ» надорад — қасдан, ҳамон қоидаи
    ``services_cost.project_cost_summary``: ``committed + accrual + actual +
    paid`` рақами бемаъност.

    ``accrual`` дар ҷавоб ҲАСТ, вале ба ``eac`` дохил намешавад — он барои
    корбар аст («мол омад, ҳисобнома дар роҳ»), на барои формула.
    """
    if forecast is None:
        forecast = (
            ProjectForecast.objects.for_company(project.company).filter(project=project).first()
        )

    spent = actual(project)
    budget_current = current_budget(project)
    etc, effective_method = estimate_to_complete(project, forecast)
    eac = estimate_at_completion(spent, etc)
    progress = project_progress(project)

    return {
        "project_id": str(project.pk),
        "currency": forecast.currency if forecast is not None else "TJS",
        "etc_method": forecast.etc_method if forecast is not None else _METHOD.BUDGET_REMAINING,
        "effective_etc_method": effective_method,
        "original_budget": original_budget(project),
        "current_budget": budget_current,
        "committed": committed(project),
        # ЧЕНАКИ АЛОҲИДА — ба ``eac`` дохил НАМЕШАВАД.
        "accrual": accrual(project),
        "actual": spent,
        "paid": paid(project),
        "actual_against_commitments": actual_against_commitments(project),
        "remaining_commitment": remaining_commitment(project),
        "progress": progress,
        "etc": etc,
        "eac": eac,
        "vac": variance_at_completion(budget_current, eac),
        "calculated_at": timezone.now(),
    }


# =============================================================================
# Танзими пешбинӣ
# =============================================================================
def load_forecast(company, project) -> ProjectForecast | None:
    """Танзими пешбинии лоиҳа (ё ``None``, агар ҳанӯз гузошта нашуда бошад)."""
    return ProjectForecast.objects.for_company(company).filter(project=project).first()


def _validate_method(method: str, etc_amount: Decimal | None, manual_reason: str) -> None:
    """Қоидаҳои усул — ЯК ҷо барои сохтан ва навсозӣ."""
    if method not in _METHOD.values:
        raise err.ForecastInvalid(
            "Усули ҳисоби ETC номаълум аст.",
            details={"field": "etc_method", "received": str(method)},
        )
    if method == _METHOD.MANUAL:
        if not (manual_reason or "").strip():
            raise err.ForecastInvalid(
                "Барои усули дастӣ сабаб ҳатмист.",
                details={"field": "manual_reason", "reason": "manual_reason_required"},
            )
        if etc_amount is None:
            raise err.ForecastInvalid(
                "Барои усули дастӣ маблағи ETC ҳатмист.",
                details={"field": "etc_amount", "reason": "etc_amount_required"},
            )
    if etc_amount is not None and etc_amount < _ZERO:
        raise err.ForecastInvalid(
            "Маблағи ETC манфӣ буда наметавонад.", details={"field": "etc_amount"}
        )


def set_forecast(
    company,
    project,
    *,
    etc_method: str,
    etc_amount: Decimal | None = None,
    manual_reason: str = "",
    currency: str = "TJS",
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> ProjectForecast:
    """Танзими пешбиниро месозад ё навсозӣ мекунад ва аз нав ҳисоб мекунад.

    【ЧАРО ЯК ФУНКСИЯ БАРОИ СОХТАН ВА НАВСОЗӢ】 клиент ID-и сатрро надорад — ӯ
    лоиҳаро медонад. Ду endpoint («сохтан» ва «навсозӣ») корбарро маҷбур
    мекард аввал бипурсад «оё вуҷуд дорад?» ва байни ду дархост race месохт.

    【ЧАРО ``expected_version`` ҲАНГОМИ СОХТАН ЛОЗИМ НЕСТ】 сатри ҳанӯз
    насохташуда version надорад ва талаби он корбарро маҷбур мекард рақами
    сохта фиристад. Вале ҳамин ки сатр ВУҶУД дорад, version ҲАТМӢ мешавад —
    вагарна ду роҳбар метавонистанд усулро ҳамзамон иваз кунанд ва охирин
    бесадо ғолиб мешуд.
    """
    amount = to_money(etc_amount) if etc_amount is not None else None
    reason = (manual_reason or "").strip()
    _validate_method(etc_method, amount, reason)

    existing = load_forecast(company, project)
    if existing is not None and expected_version is None:
        raise err.ExpectedVersionRequired(
            details={"reason": "forecast_exists", "forecast_id": str(existing.pk)}
        )
    # Пас аз санҷиши боло version ҳатман ҳаст, агар сатр мавҷуд бошад.
    version = expected_version if expected_version is not None else 0

    now = timezone.now()
    if existing is None:
        try:
            with transaction.atomic():
                forecast = ProjectForecast.objects.create(
                    company=company,
                    project=project,
                    currency=currency,
                    etc_method=etc_method,
                    etc_amount=amount or _ZERO,
                    manual_reason=reason,
                    last_calculated_at=now,
                    created_by=actor,
                    updated_by=actor,
                )
        except IntegrityError as exc:
            # Ду дархости ҲАМЗАМОН ба ``uq_project_forecast_company_project``
            # мезананд — бозанда бояд ҷавоби фаҳмо гирад, на 500.
            raise err.Conflict(
                "Барои ин лоиҳа пешбинӣ аллакай вуҷуд дорад.",
                details={"reason": "forecast_exists", "project": str(project.pk)},
            ) from exc
        _audit(
            "created",
            forecast,
            actor=actor,
            membership=membership,
            new={"etc_method": forecast.etc_method, "etc_amount": str(forecast.etc_amount)},
            request=request,
        )
        return forecast

    with transaction.atomic():
        locked = lock_and_check(
            ProjectForecast,
            pk=existing.pk,
            company=company,
            expected_version=version,
            entity_type=ENTITY_TYPE,
        )
        before = {
            "etc_method": locked.etc_method,
            "etc_amount": str(locked.etc_amount),
            "manual_reason": locked.manual_reason,
        }
        locked.etc_method = etc_method
        locked.etc_amount = amount if amount is not None else locked.etc_amount
        # Сабаб танҳо ҳамроҳи усули дастӣ маъно дорад: нигоҳ доштани сабаби
        # кӯҳна дар усули формулавӣ шарҳи бегона ба рақами сервер мечаспонд.
        locked.manual_reason = reason if etc_method == _METHOD.MANUAL else ""
        locked.currency = currency
        locked.last_calculated_at = now
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=[
                "etc_method",
                "etc_amount",
                "manual_reason",
                "currency",
                "last_calculated_at",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )

    _audit(
        "updated",
        locked,
        actor=actor,
        membership=membership,
        old=before,
        new={
            "etc_method": locked.etc_method,
            "etc_amount": str(locked.etc_amount),
            "manual_reason": locked.manual_reason,
        },
        request=request,
    )
    return locked


# =============================================================================
# Snapshot — далели таърихӣ
# =============================================================================
def _snapshot_payload(numbers: dict[str, Any]) -> dict[str, Any]:
    """Тафсилоти snapshot ҳамчун JSON — сутунҳо танҳо нӯҳ рақами асосӣ доранд."""
    return {
        "currency": numbers["currency"],
        "etc_method": numbers["etc_method"],
        "effective_etc_method": numbers["effective_etc_method"],
        "accrual": str(numbers["accrual"]),
        "actual_against_commitments": str(numbers["actual_against_commitments"]),
        "progress": str(numbers["progress"]) if numbers["progress"] is not None else None,
        "calculated_at": numbers["calculated_at"].isoformat(),
        # Огоҳии ошкоро дар худи ҳуҷҷат: ҳар кӣ snapshot-ро мехонад, мебинад,
        # ки ин чор рақам ҷамъшаванда НЕСТанд.
        "measures_are_separate": ["committed", "accrual", "actual", "paid"],
    }


def take_snapshot(
    project,
    period: Any = None,
    *,
    actor=None,
    membership=None,
    request=None,
) -> ProjectForecastSnapshot:
    """Рақамҳои ҷориро барои як давра ЯХ мекунад — идемпотентӣ.

    Даъвати такрорӣ дар ҳамон давра сатри МАВҶУДАро бармегардонад, на сатри
    дуюм: snapshot далели таърихист ва «ҳақиқати дуюми ҳамон моҳ» вуҷуд надорад
    (``uq_forecast_snapshot_company_project_period``). Ислоҳ танҳо ҳазфи нарм ва
    гирифтани snapshot-и НАВ аст — ҳарду дар audit мемонанд.

    Давра метавонад БАСТА бошад: ин хониш аст, на навишти ledger — ниг.
    docstring-и модул (``allow_closed=True``).
    """
    company = project.company
    key = normalize_period(period if period is not None else timezone.localdate())
    first_day, _last_day = period_bounds(key)
    services_periods.ensure_open(company, first_day, allow_closed=True)

    existing = (
        ProjectForecastSnapshot.objects.for_company(company)
        .filter(project=project, period=key)
        .first()
    )
    if existing is not None:
        return existing

    numbers = calculate(project)
    try:
        with transaction.atomic():
            snapshot = ProjectForecastSnapshot.objects.create(
                company=company,
                project=project,
                taken_at=timezone.now(),
                period=key,
                original_budget=numbers["original_budget"],
                current_budget=numbers["current_budget"],
                committed=numbers["committed"],
                actual=numbers["actual"],
                paid=numbers["paid"],
                remaining_commitment=numbers["remaining_commitment"],
                etc=numbers["etc"],
                eac=numbers["eac"],
                vac=numbers["vac"],
                payload=_snapshot_payload(numbers),
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError:
        # Ду дархости ҳамзамон — бозанда ҳамон сатрро мегирад (идемпотентӣ).
        winner = (
            ProjectForecastSnapshot.objects.for_company(company)
            .filter(project=project, period=key)
            .first()
        )
        if winner is None:  # pragma: no cover — танҳо ҳангоми хатои дигари база
            raise
        return winner

    _audit(
        "taken",
        snapshot,
        entity_type=SNAPSHOT_ENTITY,
        actor=actor,
        membership=membership,
        new={"period": key, "eac": str(snapshot.eac), "vac": str(snapshot.vac)},
        request=request,
    )
    return snapshot


# =============================================================================
# Ҷараёни пул
# =============================================================================
def _planned_by_period(project, periods: list[str]) -> dict[str, Decimal]:
    """Нақшаи баромади пул: марҳилаҳои шартнома + мӯҳлати ҳисобномаҳо.

    Ду манбаъ қасдан ва бе ҳамдигарро такрор кардан:

    - ``ContractMilestone`` — пули ВАЪДАШУДА, ки ҳанӯз ҳисобнома надорад
      (``pending``/``achieved``, ниг. ``_PLANNED_MILESTONE_STATUSES``);
    - ``VendorInvoice`` — пули ҲИСОБШУДА ва ҳанӯз пардохтнашуда
      (``outstanding = total − paid``) дар моҳи ``due_date``.

    Ҳамин ки марҳила ҳисобнома мегирад, ҳолати он ``invoiced`` мешавад ва аз
    манбаи аввал мебарояд — вагарна ҳамон пул дар ҷадвал ДУ БОР меистод.
    """
    company = project.company
    window = set(periods)
    totals: dict[str, Decimal] = {key: _ZERO for key in periods}

    milestones = (
        ContractMilestone.objects.for_company(company)
        .filter(contract__project=project, status__in=_PLANNED_MILESTONE_STATUSES)
        .values_list("due_date", "amount")
    )
    for due_date, amount in milestones:
        key = period_of(due_date)
        if key in window:
            totals[key] += amount

    invoices = (
        VendorInvoice.objects.for_company(company)
        .filter(project=project, status__in=PAYABLE_INVOICE_STATUSES)
        .exclude(due_date=None)
        .values_list("due_date", "total_amount", "paid_amount")
    )
    for due_date, total_amount, paid_amount in invoices:
        key = period_of(due_date)
        if key not in window:
            continue
        outstanding = total_amount - paid_amount
        if outstanding > _ZERO:
            totals[key] += outstanding

    return {key: to_money(value) for key, value in totals.items()}


def _actual_paid_by_period(project, periods: list[str]) -> dict[str, Decimal]:
    """Пардохти ВОҚЕИИ ҳар моҳ — ``basis=cash`` -и ledger аз рӯи сана.

    Ҷамъ ``posted`` + ``reversed`` мегирад (ниг. docstring-и модул), бинобар
    ин моҳе, ки дар он пардохти моҳи гузашта сторно шудааст, метавонад ҷамъи
    СОФИ манфӣ дошта бошад — ва маҳз ҳамин ҳақиқат аст.
    """
    company = project.company
    totals: dict[str, Decimal] = {key: _ZERO for key in periods}
    if not periods:
        return totals
    start, _ = period_bounds(periods[0])
    _, end = period_bounds(periods[-1])

    rows = (
        ProjectCostTransaction.objects.for_company(company)
        .filter(
            project=project,
            basis=_BASIS.CASH,
            status__in=LEDGER_STATUSES,
            transaction_date__gte=start,
            transaction_date__lte=end,
        )
        .values_list("transaction_date", "amount")
    )
    for day, amount in rows:
        totals[period_of(day)] += amount
    return {key: to_money(value) for key, value in totals.items()}


def _forecast_by_period(remaining: Decimal, periods: list[str]) -> dict[str, Decimal]:
    """Ӯҳдадории боқимондаро баробар ба моҳҳо тақсим мекунад.

    【ЧАРО МОҲИ ОХИР БОҚИМОНДАРО МЕГИРАД】 ``1 000 / 3`` дар пул 333.33 медиҳад
    ва се моҳ 999.99 месозад — як тин гум мешавад. Дар ҷадвале, ки бо
    ``remaining_commitment`` муқоиса мешавад, ҳамон як тин саволи «чаро ҷамъ
    намехонад» месозад. Моҳи охир тафовутро ба худ мегирад ва ҷамъ ҲАМЕША
    маҳз ба рақами аслӣ баробар мешавад.
    """
    count = len(periods)
    totals: dict[str, Decimal] = {key: _ZERO for key in periods}
    if count == 0 or remaining <= _ZERO:
        return totals
    share = to_money(remaining / count)
    running = _ZERO
    for key in periods[:-1]:
        totals[key] = share
        running += share
    totals[periods[-1]] = to_money(remaining - running)
    return totals


def cash_flow(
    project,
    months: int = DEFAULT_CASH_FLOW_MONTHS,
    *,
    start: dt.date | None = None,
) -> list[dict[str, Any]]:
    """Ҷадвали моҳонаи пул — се рақами ҶУДО дар ҳар моҳ.

    Тиреза аз моҳи ҶОРӢ сар мешавад ва ``months`` моҳ ба пеш меравад
    (``start`` танҳо барои ҳисоботи таърихӣ ва тест). Дар ҳар моҳ:

    - ``planned_outgoing`` — аз ҳуҷҷатҳо (``_planned_by_period``);
    - ``actual_paid`` — аз ledger (``_actual_paid_by_period``);
    - ``forecast_outgoing`` — ``remaining_commitment``, ба моҳҳо тақсимшуда.

    Ин се рақам ҶАМЪ НАМЕШАВАНД: аввалӣ ваъда, дуюмӣ факт, сеюмӣ модел. Ҷавоб
    ``notes``-и сатри захирашударо (агар бошад) низ меорад — шарҳи одам ягона
    чизест, ки ҳисоб онро сохта наметавонад.
    """
    periods = _months_window(months, start)
    planned = _planned_by_period(project, periods)
    actual_paid = _actual_paid_by_period(project, periods)
    forecast = _forecast_by_period(remaining_commitment(project), periods)
    notes = dict(
        ProjectCashFlowEntry.objects.for_company(project.company)
        .filter(project=project, period__in=periods)
        .values_list("period", "notes")
    )

    return [
        {
            "period": key,
            "planned_outgoing": planned[key],
            "actual_paid": actual_paid[key],
            "forecast_outgoing": forecast[key],
            "notes": notes.get(key, ""),
        }
        for key in periods
    ]


def refresh_cash_flow(
    project,
    months: int = DEFAULT_CASH_FLOW_MONTHS,
    *,
    start: dt.date | None = None,
    actor=None,
) -> list[ProjectCashFlowEntry]:
    """Сатрҳои ``ProjectCashFlowEntry``-ро аз нав ҳисоб мекунад — идемпотентӣ.

    Ягона ҷои НАВИШТИ ин ҷадвал. Даъвати такрорӣ сатри мавҷударо НАВСОЗӢ
    мекунад (``uq_cash_flow_entry_company_project_period``), на сатри дуюм
    месозад.

    【ЧАРО ``notes`` ДАСТ НАМЕХӮРАД】 се рақам аз система меоянд ва ҳар дафъа аз
    нав ҳисоб мешаванд; ``notes`` матни одам аст («таъминкунанда таъхир
    мекунад»). Нест кардани он ҳангоми ҳисоби навбатӣ маънои гум кардани
    ягона донише мебуд, ки система худаш надорад.
    """
    rows = cash_flow(project, months, start=start)
    saved: list[ProjectCashFlowEntry] = []
    with transaction.atomic():
        for row in rows:
            entry = (
                ProjectCashFlowEntry.objects.for_company(project.company)
                .select_for_update()
                .filter(project=project, period=row["period"])
                .first()
            )
            if entry is None:
                entry = ProjectCashFlowEntry.objects.create(
                    company=project.company,
                    project=project,
                    period=row["period"],
                    planned_outgoing=row["planned_outgoing"],
                    actual_paid=row["actual_paid"],
                    forecast_outgoing=row["forecast_outgoing"],
                    created_by=actor,
                    updated_by=actor,
                )
            else:
                entry.planned_outgoing = row["planned_outgoing"]
                entry.actual_paid = row["actual_paid"]
                entry.forecast_outgoing = row["forecast_outgoing"]
                entry.updated_by = actor
                entry.bump_version()
                entry.save(
                    update_fields=[
                        "planned_outgoing",
                        "actual_paid",
                        "forecast_outgoing",
                        "updated_by",
                        "row_version",
                        "updated_at",
                    ]
                )
            saved.append(entry)
    return saved
