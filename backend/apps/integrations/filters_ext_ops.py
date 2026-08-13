"""Филтрҳои доменҳои АМАЛИЁТИИ сарҳади берунӣ (Phase 12, §W1-C).

*** ЧАРО ФАЙЛИ ҶУДО АЗ ``filters_ext.py`` ***

``filters_ext.py`` доменҳои «фурӯш»-ро дорад (лоиҳа, бино, воҳид, CRM,
мизоҷ), ин ҷо доменҳои АМАЛИЁТӢ ҷамъ мешаванд: сохтмон, таъминот, анбор,
молия ва кадрҳо. Ҷудоӣ на бо завқ, балки бо ду сабаби амалӣ аст:

* ин панҷ домен ЯКҶОЯ ҳаракат мекунанд — 1С ҳисобнома ва пардохтро мекашад,
  системаи муздгирӣ ҳозириро, BI бақияи анборро. Тағйири яке аксаран ҳамон
  рӯз ба чоряки дигар мерасад ва як review-и ягона мехоҳад;
* ду мавҷ ҳамзамон ба ЯК файл наменависанд.

*** ЧАРО МАРЗИ БОЛОИИ САНА АЛОҲИДА КОР КАРДА МЕШАВАД ***

``issued_to``/``received_to``/``date_to`` барои мизоҷ маънои «ТО ОХИРИ ҳамон
рӯз»-ро доранд. Се майдони мақсад (``invoice_date``, ``payment_date``,
``date``) ``DateField``-анд, яъне ``__lte=<сана>`` ХУДАШ фарогир аст ва доми
классикии ``time.min`` ин ҷо худ ба худ намеояд.

Вале мизоҷи мошинӣ аксаран на сана, балки ``datetime``-и пурраи ISO мефиристад
(вай онро аз соати кашиши гузашта мегирад). Маҳз он ҷо дом кушода мешавад:
``2026-01-05T23:30:00+05:00`` бояд рӯзи 5-умро ДОХИЛ кунад, на онро партояд.
Аз ин рӯ ҳар ду шакл аввал ба ЛАҲЗА табдил меёбад (``parse_moment`` — ҳамон
қарордоди ``apps/platform_admin/services_platform_billing.py::_parse_moment``:
сана + ``time.max`` дар минтақаи МАҲАЛЛӢ), ва баъд аз он санаи маҳаллӣ гирифта
мешавад. Бо ҳамин ҳарду шакли вуруд ҳамон як марзро медиҳанд.

*** ЧАРО ХАТОИ САНА ОШКОР АСТ ***

``?issued_to=kecha`` набояд хомӯшона нодида монад: филтри кор накарда маънои
онро дошт, ки мизоҷ ҳисобномаҳои зиёдатиро ба муҳосибот мебарад ва ҳеҷ гоҳ
намефаҳмад чаро. Ҳар шакли нодуруст ``400 validation_error`` бо номи маҳз
ҳамон параметр мегирад.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime
from django_filters import rest_framework as filters
from django_filters.constants import EMPTY_VALUES

from apps.common import exceptions as err
from apps.construction.models_progress import ProgressUpdate
from apps.construction.models_task import ConstructionTask
from apps.finance.models_invoice import PaymentRecord, VendorInvoice
from apps.procurement.models_orders import PurchaseOrder
from apps.procurement.models_suppliers import Supplier
from apps.warehouse.models_stock import StockItem, StockMovement
from apps.workforce.models_attendance import AttendanceRecord
from apps.workforce.models_worker import WorkerProfile

from .filters_ext import ExtBaseFilter

__all__ = [
    "ExtAttendanceFilter",
    "ExtConstructionTaskFilter",
    "ExtDayBoundFilter",
    "ExtEmployeeFilter",
    "ExtPaymentFilter",
    "ExtProgressFilter",
    "ExtPurchaseOrderFilter",
    "ExtStockItemFilter",
    "ExtStockMovementFilter",
    "ExtSupplierFilter",
    "ExtVendorInvoiceFilter",
    "parse_moment",
]


def parse_moment(raw: str | None, *, end_of_day: bool = False) -> dt.datetime | None:
    """``2026-01-05`` ё ``2026-01-05T10:00:00Z`` → лаҳзаи бо минтақа.

    Ҳамон қарордоди ``_parse_moment``-и Phase 11: сана дар минтақаи МАҲАЛЛии
    платформа ҳал мешавад, на дар UTC. Дар Душанбе (+05) ҳисобномаи соати
    01:00-и маҳаллӣ дар UTC ҳанӯз рӯзи гузашта аст ва марзи UTC онро аз
    филтри «аз имрӯз» мепартофт.

    ``None`` маънои «шакл шинохта нашуд»-ро дорад — тасмим дар даъваткунанда
    аст (``ExtDayBoundFilter`` онро ба ``400`` табдил медиҳад).
    """
    if not raw:
        return None
    parsed = parse_datetime(raw)
    if parsed is not None:
        if timezone.is_naive(parsed):
            return timezone.make_aware(parsed)
        return parsed
    day = parse_date(raw)
    if day is None:
        return None
    moment = dt.datetime.combine(day, dt.time.max if end_of_day else dt.time.min)
    return timezone.make_aware(moment)


class ExtDayBoundFilter(filters.CharFilter):
    """Марзи РӮЗ барои майдони ``DateField``.

    ``CharFilter``, на ``DateFilter``: ``DateFilter`` танҳо ``YYYY-MM-DD``-ро
    мефаҳмад ва ``datetime``-и пурраро ҳамчун хато рад мекунад — вале маҳз
    ҳамон шаклро интегратсия аз соати кашиши гузашта мегирад. Ин ҷо ҳарду
    шакл қабул мешавад ва ба санаи МАҲАЛЛӢ табдил меёбад (ниг. docstring-и
    модул).
    """

    def __init__(self, *args: Any, param: str = "", end_of_day: bool = False, **kwargs: Any):
        #: Номи параметри ПУРСИШ — он ба паёми хато меравад. Худи
        #: ``django_filters`` онро дар худи filter нигоҳ намедорад
        #: (``field_name`` номи майдони МОДЕЛ аст), бинобар ин ошкоро дода
        #: мешавад.
        self.param = param
        self.end_of_day = end_of_day
        super().__init__(*args, **kwargs)

    def filter(self, qs, value):
        # Ном аз қарордоди ``django_filters.Filter`` меояд ва иваз намешавад.
        if value in EMPTY_VALUES:
            return qs
        moment = parse_moment(value, end_of_day=self.end_of_day)
        if moment is None:
            raise err.ValidationError(
                "Санаи нодуруст.",
                details=[
                    {
                        "field": self.param or self.field_name,
                        "code": "invalid_date",
                        "message": "Шакли интизорӣ: YYYY-MM-DD ё ISO-8601 бо минтақа.",
                    }
                ],
            )
        return qs.filter(**{f"{self.field_name}__{self.lookup_expr}": timezone.localdate(moment)})


# =============================================================================
# construction.read
# =============================================================================
class ExtConstructionTaskFilter(ExtBaseFilter):
    """``GET /construction/tasks/`` — ``?status=``, ``?project=``, ``?updated_since=``."""

    status = filters.ChoiceFilter(choices=ConstructionTask.Status.choices)
    project = filters.UUIDFilter(field_name="project_id")

    class Meta:
        model = ConstructionTask
        fields: list[str] = []


class ExtProgressFilter(ExtBaseFilter):
    """``GET /construction/progress/`` — танҳо ``?updated_since=``.

    Филтри ``project``/``wbs_node`` қасдан НЕСТ: ҳар параметри нави сарҳади
    оммавӣ пас аз нашр абадист. Рӯйхат бо як филтр оғоз мешавад ва васеъ
    кардани он тағйири мутобиқи ақибист, тангкунӣ — не.
    """

    class Meta:
        model = ProgressUpdate
        fields: list[str] = []


# =============================================================================
# procurement.read
# =============================================================================
class ExtPurchaseOrderFilter(ExtBaseFilter):
    """``GET /procurement/orders/`` — ``?status=``, ``?supplier=``, ``?updated_since=``."""

    status = filters.ChoiceFilter(choices=PurchaseOrder.Status.choices)
    supplier = filters.UUIDFilter(field_name="supplier_id")

    class Meta:
        model = PurchaseOrder
        fields: list[str] = []


class ExtSupplierFilter(ExtBaseFilter):
    """``GET /procurement/suppliers/`` — танҳо ``?updated_since=``."""

    class Meta:
        model = Supplier
        fields: list[str] = []


# =============================================================================
# warehouse.read
# =============================================================================
class ExtStockItemFilter(ExtBaseFilter):
    """``GET /warehouse/stock/`` — ``?warehouse=``, ``?material=``, ``?updated_since=``.

    Маҳз ин ду филтр кейси BI-ро мебанданд: «бақияи маводи X дар анбори Y».
    """

    warehouse = filters.UUIDFilter(field_name="warehouse_id")
    material = filters.UUIDFilter(field_name="material_id")

    class Meta:
        model = StockItem
        fields: list[str] = []


class ExtStockMovementFilter(ExtBaseFilter):
    """``GET /warehouse/movements/`` — танҳо ``?updated_since=``."""

    class Meta:
        model = StockMovement
        fields: list[str] = []


# =============================================================================
# finance.read
# =============================================================================
class ExtVendorInvoiceFilter(ExtBaseFilter):
    """``GET /finance/invoices/`` — ``?status=``, ``?issued_from=``, ``?issued_to=``.

    ``issued_*`` ба ``invoice_date`` мебарояд, на ба ``created_at``: барои
    муҳосибот санаи ҲУҶҶАТ ҳақиқат аст, на санаи воридкунии он ба система.
    """

    status = filters.ChoiceFilter(choices=VendorInvoice.Status.choices)
    issued_from = ExtDayBoundFilter(
        field_name="invoice_date", lookup_expr="gte", param="issued_from"
    )
    issued_to = ExtDayBoundFilter(
        field_name="invoice_date", lookup_expr="lte", param="issued_to", end_of_day=True
    )

    class Meta:
        model = VendorInvoice
        fields: list[str] = []


class ExtPaymentFilter(ExtBaseFilter):
    """``GET /finance/payments/`` — ``?received_from=``, ``?received_to=``."""

    received_from = ExtDayBoundFilter(
        field_name="payment_date", lookup_expr="gte", param="received_from"
    )
    received_to = ExtDayBoundFilter(
        field_name="payment_date", lookup_expr="lte", param="received_to", end_of_day=True
    )

    class Meta:
        model = PaymentRecord
        fields: list[str] = []


# =============================================================================
# workforce.read
# =============================================================================
class ExtEmployeeFilter(ExtBaseFilter):
    """``GET /workforce/employees/`` — танҳо ``?updated_since=``."""

    class Meta:
        model = WorkerProfile
        fields: list[str] = []


class ExtAttendanceFilter(ExtBaseFilter):
    """``GET /workforce/attendance/`` — ``?employee=``, ``?date_from=``, ``?date_to=``.

    Параметр ``employee`` ном дорад, на ``worker``: дар қарордоди ОММАВӢ
    ресурс ``/workforce/employees/`` аст ва ду номи гуногун барои як чиз
    мизоҷро ба хатогӣ мебаранд. Номи дохилии модел (``worker``) сарҳадро
    убур намекунад.
    """

    employee = filters.UUIDFilter(field_name="worker_id")
    date_from = ExtDayBoundFilter(field_name="date", lookup_expr="gte", param="date_from")
    date_to = ExtDayBoundFilter(
        field_name="date", lookup_expr="lte", param="date_to", end_of_day=True
    )

    class Meta:
        model = AttendanceRecord
        fields: list[str] = []
