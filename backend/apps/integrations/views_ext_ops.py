"""Доменҳои АМАЛИЁТИИ сарҳади берунӣ ``/api/ext/v1/`` (Phase 12, §W1-C).

*** ЧАРО МАҲЗ ИН ПАНҶ ДОМЕН ***

Ин рӯйхат аз «чӣ дорем» намеояд, балки аз он ки интегратсияи ВОҚЕӢ чиро
мекашад:

* ``finance`` — 1С/бухгалтерия ҳисобнома ва пардохтро мегирад;
* ``workforce`` — системаи муздгирӣ ҳозириро (соатҳо), БЕ ягон тариф;
* ``warehouse`` — BI бақияи ҷорӣ ва ҳаракатро;
* ``procurement`` — фармоиш ва феҳристи таъминкунандагонро;
* ``construction`` — ҷадвали кор ва пешрафти тасдиқшударо.

Ҳама ТАНҲО-ХОНИШ. Навиштан аз берун дар ин мавҷ умуман вуҷуд надорад:
``ExtApiViewSet`` аз ``ReadOnlyModelViewSet`` мерос мегирад ва ҳар роҳ
ошкоро танҳо ба ``get``-и ``list``/``retrieve`` баста мешавад.

*** ЧАРО РОҲҲО ОШКОРАНД, НА ``DefaultRouter`` ***

Аз даҳ ресурс танҳо чорто ``/{id}/`` доранд — барои шаштои дигар саҳифаи
объекти ҷудо ҳеҷ кейс надорад (кӣ як сатри бақияи анборро бо ID мехонад?).
``ReadOnlyModelViewSet`` бошад ҳарду роҳро ХУДКОР месозад ва «хомӯшона
кушодани endpoint» маҳз он чизест, ки дар сарҳади оммавӣ бознагаштанист.
Дуюмин сабаб: ``urls_ext.py`` аллакай як ``DefaultRouter`` дорад ва
``DefaultRouter``-и дуюм бо ҳамон номи ``api-root`` бархӯрд мекард.

*** ЧАРО ИН ҶО СИНФИ ПОЙГОҲИ ҶУДО НЕСТ ***

Ҳар қоидаи умумии сарҳад аллакай дар ``ExtApiViewSet`` аст: курсор ба ҷои
саҳифа, ``DjangoFilterBackend``-и ягона (``?ordering=``/``?search=``
хориҷанд), танҳо ``GET`` ва рад кардани параметри НОМАЪЛУМ бо рӯйхати
сафеди аз ``filterset_class`` ҳосилшуда. Нусхаи дуюми ҳамон қоидаҳо дар
ин файл рӯзе аз асл ҷудо мешуд ва он гоҳ даҳ endpoint-и ин ҷо ва endpoint-ҳои
``views_ext.py`` ду рафтори гуногун медоштанд. Аз ин рӯ ҳар ресурси поён
ТАНҲО чор чизро эълон мекунад: queryset, serializer, filterset ва доира.
"""

from __future__ import annotations

from typing import ClassVar

from drf_spectacular.utils import extend_schema

from apps.construction.models_progress import EFFECTIVE_STATUSES, ProgressUpdate
from apps.construction.models_task import ConstructionTask
from apps.finance.models_invoice import PaymentRecord, VendorInvoice
from apps.procurement.models_orders import PurchaseOrder
from apps.procurement.models_suppliers import Supplier
from apps.warehouse.models_stock import StockItem, StockMovement
from apps.workforce.models_attendance import AttendanceRecord
from apps.workforce.models_worker import WorkerProfile

from .filters_ext_ops import (
    ExtAttendanceFilter,
    ExtConstructionTaskFilter,
    ExtEmployeeFilter,
    ExtPaymentFilter,
    ExtProgressFilter,
    ExtPurchaseOrderFilter,
    ExtStockItemFilter,
    ExtStockMovementFilter,
    ExtSupplierFilter,
    ExtVendorInvoiceFilter,
)
from .scope_registry import ApiScope
from .serializers_ext_ops import (
    ExtAttendanceSerializer,
    ExtConstructionTaskSerializer,
    ExtEmployeeSerializer,
    ExtPaymentSerializer,
    ExtProgressSerializer,
    ExtPurchaseOrderSerializer,
    ExtStockItemSerializer,
    ExtStockMovementSerializer,
    ExtSupplierSerializer,
    ExtVendorInvoiceSerializer,
)
from .views_ext import EXT_TAG, ExtApiViewSet, ExtCompanyWideViewSet

__all__ = [
    "ExtAttendanceViewSet",
    "ExtConstructionTaskViewSet",
    "ExtEmployeeViewSet",
    "ExtPaymentViewSet",
    "ExtProgressViewSet",
    "ExtPurchaseOrderViewSet",
    "ExtStockItemViewSet",
    "ExtStockMovementViewSet",
    "ExtSupplierViewSet",
    "ExtVendorInvoiceViewSet",
]


# =============================================================================
# construction.read
# =============================================================================
@extend_schema(tags=[EXT_TAG])
class ExtConstructionTaskViewSet(ExtApiViewSet):
    """``GET /construction/tasks/`` ва ``/construction/tasks/{id}/``."""

    #: ҲАМОН роҳи ``ConstructionTaskViewSet``-и дохилӣ.
    project_scope_field = "project_id"

    queryset = ConstructionTask.objects.all()
    serializer_class = ExtConstructionTaskSerializer
    filterset_class = ExtConstructionTaskFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.CONSTRUCTION_READ,)


@extend_schema(tags=[EXT_TAG])
class ExtProgressViewSet(ExtApiViewSet):
    """``GET /construction/progress/`` — эъломияҳои ТАСДИҚШУДА.

    *** ЧАРО ``EFFECTIVE_STATUSES``, НА ТАНҲО ``approved`` ***

    Леджери пешрафт сатри тасдиқшударо НЕСТ намекунад: он бо сатри МАНФИИ
    ҷуфти худ (``reversed``) ботил мегардад. Агар танҳо ``approved`` дода
    мешуд, мизоҷ сатри аслиро мегирифт ва бозгардонии онро ҳеҷ гоҳ намедид —
    яъне пешрафти ботилшуда дар ҳисоботи ӯ ҳамеша мемонд. ``EFFECTIVE_STATUSES``
    ҳамон таърифест, ки худи ``services_rollup`` истифода мебарад, бинобар ин
    ҷамъи мизоҷ бо ҷамъи мо баробар мемонад.

    Сатрҳои ``draft``/``submitted``/``rejected`` берун мемонанд: онҳо ҳанӯз
    (ё умуман) ҳақиқат нестанд ва дар ҳисоботи беруна ҷои худро надоранд.
    """

    #: ҲАМОН роҳи ``ProgressUpdateViewSet``-и дохилӣ. ``ProgressUpdate.project``
    #: FK-и ҲАТМист (``CASCADE``) — пешрафти «беруни лоиҳа» вуҷуд надорад.
    project_scope_field = "project_id"

    queryset = ProgressUpdate.objects.filter(status__in=EFFECTIVE_STATUSES).select_related(
        "wbs_node"
    )
    serializer_class = ExtProgressSerializer
    filterset_class = ExtProgressFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.CONSTRUCTION_READ,)


# =============================================================================
# procurement.read
# =============================================================================
@extend_schema(tags=[EXT_TAG])
class ExtPurchaseOrderViewSet(ExtApiViewSet):
    """``GET /procurement/orders/`` ва ``/procurement/orders/{id}/``.

    ``select_related("supplier")``: ``supplier_name`` дар ҳар сатр аст ва бе
    он як саҳифаи 200-сатра 200 пурсиши иловагӣ медод.
    """

    #: ҲАМОН роҳ ва ҳамон парчами ``PurchaseOrderViewSet``-и дохилӣ:
    #: ``PurchaseOrder.project`` ихтиёрист ва фармоиши БЕ лоиҳа хариди
    #: умумиширкатист (маъмурият, захираи марказӣ).
    project_scope_field = "project_id"
    project_scope_nullable = True

    queryset = PurchaseOrder.objects.select_related("supplier")
    serializer_class = ExtPurchaseOrderSerializer
    filterset_class = ExtPurchaseOrderFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.PROCUREMENT_READ,)


@extend_schema(tags=[EXT_TAG])
class ExtSupplierViewSet(ExtCompanyWideViewSet):
    """``GET /procurement/suppliers/``.

    ДОИРАИ ЛОИҲА НАМЕГИРАД. ``Supplier`` феҳристи УМУМИШИРКАТист ва майдони
    лоиҳа надорад — ҳамон таъминкунанда ба ҳамаи лоиҳаҳо мол медиҳад.
    ``SupplierViewSet``-и дохилӣ низ доира надорад.
    """

    queryset = Supplier.objects.all()
    serializer_class = ExtSupplierSerializer
    filterset_class = ExtSupplierFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.PROCUREMENT_READ,)


# =============================================================================
# warehouse.read
# =============================================================================
@extend_schema(tags=[EXT_TAG])
class ExtStockItemViewSet(ExtApiViewSet):
    """``GET /warehouse/stock/`` — бақияи ҷорӣ.

    Занҷири ``material__base_unit`` ҳатмист: бе воҳиди ченак рақами
    ``quantity_on_hand`` маъно надорад («500» — тонна ё халта?), ва он як
    зина чуқуртар аз мавод меистад.
    """

    #: ҲАМОН роҳ ва парчами ``StockItemViewSet``-и дохилӣ: ``StockItem``
    #: майдони лоиҳа надорад — банди он тавассути анбор меравад, ва анбори
    #: БЕ лоиҳа МАРКАЗист.
    project_scope_field = "warehouse__project_id"
    project_scope_nullable = True

    queryset = StockItem.objects.select_related("warehouse", "material", "material__base_unit")
    serializer_class = ExtStockItemSerializer
    filterset_class = ExtStockItemFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.WAREHOUSE_READ,)


@extend_schema(tags=[EXT_TAG])
class ExtStockMovementViewSet(ExtApiViewSet):
    """``GET /warehouse/movements/``."""

    #: ҲАМОН роҳ ва парчами ``StockMovementViewSet``-и дохилӣ: ҳаракат ба
    #: анбори МАНБАЪ баста аст; ҳар тарафи ҷуфти интиқол дар анбори худ
    #: намоён мемонад.
    project_scope_field = "warehouse__project_id"
    project_scope_nullable = True

    queryset = StockMovement.objects.all()
    serializer_class = ExtStockMovementSerializer
    filterset_class = ExtStockMovementFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.WAREHOUSE_READ,)


# =============================================================================
# finance.read
# =============================================================================
@extend_schema(tags=[EXT_TAG])
class ExtVendorInvoiceViewSet(ExtApiViewSet):
    """``GET /finance/invoices/`` ва ``/finance/invoices/{id}/``."""

    #: ҲАМОН роҳи ``VendorInvoiceViewSet``-и дохилӣ. ``VendorInvoice.project``
    #: FK-и ҲАТМист (``PROTECT``) — ҳисобномаи «беруни лоиҳа» вуҷуд надорад.
    project_scope_field = "project_id"

    queryset = VendorInvoice.objects.select_related("supplier")
    serializer_class = ExtVendorInvoiceSerializer
    filterset_class = ExtVendorInvoiceFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.FINANCE_READ,)


@extend_schema(tags=[EXT_TAG])
class ExtPaymentViewSet(ExtApiViewSet):
    """``GET /finance/payments/``."""

    #: ҲАМОН роҳи ``PaymentRecordViewSet``-и дохилӣ. ``PaymentRecord.project``
    #: FK-и ҲАТМист (``PROTECT``).
    project_scope_field = "project_id"

    queryset = PaymentRecord.objects.all()
    serializer_class = ExtPaymentSerializer
    filterset_class = ExtPaymentFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.FINANCE_READ,)


# =============================================================================
# workforce.read
# =============================================================================
@extend_schema(tags=[EXT_TAG])
class ExtEmployeeViewSet(ExtCompanyWideViewSet):
    """``GET /workforce/employees/`` ва ``/workforce/employees/{id}/``.

    ДОИРАИ ЛОИҲА НАМЕГИРАД. ``WorkerProfile`` феҳристи КАДРии ширкат аст ва
    майдони лоиҳа надорад — коргар ба лоиҳа тавассути таъиноти муваққатӣ
    (``WorkerAssignment``) баста мешавад ва метавонад ҳамзамон дар чанд ҷо
    бошад. ``WorkerViewSet``-и дохилӣ низ доира надорад.
    """

    queryset = WorkerProfile.objects.select_related("primary_trade")
    serializer_class = ExtEmployeeSerializer
    filterset_class = ExtEmployeeFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.WORKFORCE_READ,)


@extend_schema(tags=[EXT_TAG])
class ExtAttendanceViewSet(ExtApiViewSet):
    """``GET /workforce/attendance/`` — соатҳо ва ҳолат, бе ҳеҷ тариф."""

    #: ҲАМОН роҳи ``AttendanceRecordViewSet``-и дохилӣ.
    #: ``AttendanceRecord.project`` FK-и ҲАТМист (``CASCADE``) — ҳозирӣ
    #: ҳамеша дар як лоиҳа сабт мешавад.
    project_scope_field = "project_id"

    queryset = AttendanceRecord.objects.all()
    serializer_class = ExtAttendanceSerializer
    filterset_class = ExtAttendanceFilter
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.WORKFORCE_READ,)
