from rest_framework.routers import DefaultRouter

from .views import (
    BlockViewSet,
    BuildingViewSet,
    EntranceViewSet,
    FloorViewSet,
    UnitTypeViewSet,
)

router = DefaultRouter()
router.register("buildings", BuildingViewSet, basename="building")
router.register("blocks", BlockViewSet, basename="block")
router.register("entrances", EntranceViewSet, basename="entrance")
router.register("floors", FloorViewSet, basename="floor")
router.register("unit-types", UnitTypeViewSet, basename="unit-type")

urlpatterns = [*router.urls]
