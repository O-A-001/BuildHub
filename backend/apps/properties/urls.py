from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    BlockViewSet,
    BuildingViewSet,
    EntranceViewSet,
    FloorViewSet,
    ImportJobViewSet,
    InventoryStatsView,
    UnitDocumentViewSet,
    UnitMediaViewSet,
    UnitTypeViewSet,
    UnitViewSet,
)

router = DefaultRouter()
router.register("buildings", BuildingViewSet, basename="building")
router.register("blocks", BlockViewSet, basename="block")
router.register("entrances", EntranceViewSet, basename="entrance")
router.register("floors", FloorViewSet, basename="floor")
router.register("units", UnitViewSet, basename="unit")
router.register("unit-types", UnitTypeViewSet, basename="unit-type")
router.register("unit-imports", ImportJobViewSet, basename="unit-import")
router.register("unit-media", UnitMediaViewSet, basename="unit-media")
router.register("unit-documents", UnitDocumentViewSet, basename="unit-document")

urlpatterns = [
    path("inventory/stats/", InventoryStatsView.as_view(), name="inventory-stats"),
    *router.urls,
]
