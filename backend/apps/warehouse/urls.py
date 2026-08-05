"""Реестри router-и модули анбор (Phase 6).

*** ФАЙЛИ ОРКЕСТРАТОР *** — ниг. docstring-и `apps/procurement/urls.py`.
"""

from rest_framework.routers import DefaultRouter

from apps.warehouse.views_catalog import (
    MaterialBarcodeViewSet,
    MaterialCategoryViewSet,
    MaterialViewSet,
    UnitConversionViewSet,
    UnitOfMeasureViewSet,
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

urlpatterns = [
    *router.urls,
]
