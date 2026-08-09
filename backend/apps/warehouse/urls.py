"""Реестри router-и модули анбор (Phase 6).

*** ФАЙЛИ ОРКЕСТРАТОР *** — ниг. docstring-и `apps/procurement/urls.py`.
"""

from rest_framework.routers import DefaultRouter

from apps.warehouse.views_analytics import ANALYTICS_URLPATTERNS
from apps.warehouse.views_catalog import (
    MaterialBarcodeViewSet,
    MaterialCategoryViewSet,
    MaterialViewSet,
    UnitConversionViewSet,
    UnitOfMeasureViewSet,
)
from apps.warehouse.views_issues import (
    MaterialConsumptionViewSet,
    MaterialIssueViewSet,
    MaterialReturnViewSet,
    MaterialWasteViewSet,
)
from apps.warehouse.views_receiving import (
    GoodsReceiptViewSet,
    ReceivingInspectionViewSet,
    SupplierReturnViewSet,
)
from apps.warehouse.views_stock import (
    StockCountViewSet,
    StockItemViewSet,
    StockMovementViewSet,
    StockReservationViewSet,
    TransferViewSet,
    WarehouseLocationViewSet,
    WarehouseViewSet,
)

router = DefaultRouter()

# --- W1: material catalog ---
router.register("units", UnitOfMeasureViewSet, basename="warehouse-unit")
router.register("unit-conversions", UnitConversionViewSet, basename="warehouse-unit-conversion")
router.register(
    "material-categories", MaterialCategoryViewSet, basename="warehouse-material-category"
)
router.register("materials", MaterialViewSet, basename="warehouse-material")
router.register("material-barcodes", MaterialBarcodeViewSet, basename="warehouse-material-barcode")

# --- W2: stock core ---
router.register("warehouses", WarehouseViewSet, basename="warehouse-warehouse")
router.register("locations", WarehouseLocationViewSet, basename="warehouse-location")
router.register("stock-items", StockItemViewSet, basename="warehouse-stock-item")
router.register("movements", StockMovementViewSet, basename="warehouse-stock-movement")
router.register("transfers", TransferViewSet, basename="warehouse-transfer")
router.register("reservations", StockReservationViewSet, basename="warehouse-stock-reservation")
router.register("stock-counts", StockCountViewSet, basename="warehouse-stock-count")

# --- W3 (Agent G): goods receipt, issues, returns, waste ---
router.register("goods-receipts", GoodsReceiptViewSet, basename="warehouse-goods-receipt")
router.register(
    "receiving-inspections",
    ReceivingInspectionViewSet,
    basename="warehouse-receiving-inspection",
)
router.register("supplier-returns", SupplierReturnViewSet, basename="warehouse-supplier-return")
router.register("material-issues", MaterialIssueViewSet, basename="warehouse-material-issue")
router.register(
    "material-consumptions",
    MaterialConsumptionViewSet,
    basename="warehouse-material-consumption",
)
router.register("material-returns", MaterialReturnViewSet, basename="warehouse-material-return")
router.register("material-wastes", MaterialWasteViewSet, basename="warehouse-material-waste")

urlpatterns = [
    # --- W4: analytics ---
    # Сегменти собити `analytics/` ҲАТМАН пеш аз router.urls (дарси Phase 4/5).
    *ANALYTICS_URLPATTERNS,
    *router.urls,
]
