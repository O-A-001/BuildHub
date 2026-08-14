"""Роҳҳои доменҳои АМАЛИЁТИИ ``/api/ext/v1/`` (Phase 12, §W1-C).

Ҳар сатри ин файл қисми қарордоди ОММАВИСТ: ном ва шакли роҳ пас аз нашр
тағйирнопазир ҳисоб мешавад. Аз ин рӯ ҳар роҳ ОШКОР навишта мешавад ва ҳеҷ
router ҷои онро намегирад — ниг. docstring-и ``views_ext_ops.py``:
``ReadOnlyModelViewSet`` роҳи ``/{id}/``-ро худкор месозад ва барои шаш
ресурси рӯйхатӣ он бе ҳеҷ қарор кушода мемонд.

Гурӯҳбандии URL аз рӯи ДОМЕН аст (``/finance/invoices/``, на
``/invoices/``): мизоҷ доираи худро ҳамчун ``finance.read`` мебинад ва роҳ
бояд ҳамон нақшаро такрор кунад — вагарна барои ҳар endpoint ба ҷадвали
ҳуҷҷат нигоҳ мекард, то бифаҳмад кадом scope лозим аст.
"""

from typing import Any

from django.urls import path

from .views_ext_ops import (
    ExtAttendanceViewSet,
    ExtConstructionTaskViewSet,
    ExtEmployeeViewSet,
    ExtPaymentViewSet,
    ExtProgressViewSet,
    ExtPurchaseOrderViewSet,
    ExtStockItemViewSet,
    ExtStockMovementViewSet,
    ExtSupplierViewSet,
    ExtVendorInvoiceViewSet,
)

#: Танҳо ``GET``. Ҳар феъли дигар ``405`` мегирад — на аз рӯи танзим, балки
#: аз рӯи он ки дар харитаи action умуман вуҷуд надорад.
_LIST: dict[str, Any] = {"get": "list"}
_DETAIL: dict[str, Any] = {"get": "retrieve"}

urlpatterns = [
    # --- construction.read ---------------------------------------------------
    path(
        "construction/tasks/",
        ExtConstructionTaskViewSet.as_view(_LIST),
        name="ext-construction-task-list",
    ),
    path(
        "construction/tasks/<uuid:pk>/",
        ExtConstructionTaskViewSet.as_view(_DETAIL),
        name="ext-construction-task-detail",
    ),
    path(
        "construction/progress/",
        ExtProgressViewSet.as_view(_LIST),
        name="ext-construction-progress-list",
    ),
    # --- procurement.read ----------------------------------------------------
    path(
        "procurement/orders/",
        ExtPurchaseOrderViewSet.as_view(_LIST),
        name="ext-procurement-order-list",
    ),
    path(
        "procurement/orders/<uuid:pk>/",
        ExtPurchaseOrderViewSet.as_view(_DETAIL),
        name="ext-procurement-order-detail",
    ),
    path(
        "procurement/suppliers/",
        ExtSupplierViewSet.as_view(_LIST),
        name="ext-procurement-supplier-list",
    ),
    # --- warehouse.read ------------------------------------------------------
    path(
        "warehouse/stock/",
        ExtStockItemViewSet.as_view(_LIST),
        name="ext-warehouse-stock-list",
    ),
    path(
        "warehouse/movements/",
        ExtStockMovementViewSet.as_view(_LIST),
        name="ext-warehouse-movement-list",
    ),
    # --- finance.read --------------------------------------------------------
    path(
        "finance/invoices/",
        ExtVendorInvoiceViewSet.as_view(_LIST),
        name="ext-finance-invoice-list",
    ),
    path(
        "finance/invoices/<uuid:pk>/",
        ExtVendorInvoiceViewSet.as_view(_DETAIL),
        name="ext-finance-invoice-detail",
    ),
    path(
        "finance/payments/",
        ExtPaymentViewSet.as_view(_LIST),
        name="ext-finance-payment-list",
    ),
    # --- workforce.read ------------------------------------------------------
    path(
        "workforce/employees/",
        ExtEmployeeViewSet.as_view(_LIST),
        name="ext-workforce-employee-list",
    ),
    path(
        "workforce/employees/<uuid:pk>/",
        ExtEmployeeViewSet.as_view(_DETAIL),
        name="ext-workforce-employee-detail",
    ),
    path(
        "workforce/attendance/",
        ExtAttendanceViewSet.as_view(_LIST),
        name="ext-workforce-attendance-list",
    ),
]
