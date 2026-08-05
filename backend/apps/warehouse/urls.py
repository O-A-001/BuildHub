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

router = DefaultRouter()

# --- W1: material catalog ---
router.register("units", UnitOfMeasureViewSet, basename="warehouse-unit")
router.register("unit-conversions", UnitConversionViewSet, basename="warehouse-unit-conversion")
router.register(
    "material-categories", MaterialCategoryViewSet, basename="warehouse-material-category"
)
router.register("materials", MaterialViewSet, basename="warehouse-material")
router.register("material-barcodes", MaterialBarcodeViewSet, basename="warehouse-material-barcode")

urlpatterns = [
    *router.urls,
]
