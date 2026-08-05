"""Реестри router-и модули таҷҳизот (Phase 6).

*** ФАЙЛИ ОРКЕСТРАТОР *** — ниг. docstring-и `apps/procurement/urls.py`.
"""

from rest_framework.routers import DefaultRouter

from apps.equipment.views import (
    EquipmentAssignmentViewSet,
    EquipmentCategoryViewSet,
    EquipmentDocumentViewSet,
    EquipmentDowntimeViewSet,
    EquipmentMaintenancePlanViewSet,
    EquipmentMaintenanceRecordViewSet,
    EquipmentUsageLogViewSet,
    EquipmentViewSet,
)

router = DefaultRouter()

# --- W3: equipment domain (6.8) ---
router.register("categories", EquipmentCategoryViewSet, basename="equipment-category")
router.register("equipment", EquipmentViewSet, basename="equipment")
router.register("assignments", EquipmentAssignmentViewSet, basename="equipment-assignment")
router.register("usage-logs", EquipmentUsageLogViewSet, basename="equipment-usage-log")
router.register(
    "maintenance-plans", EquipmentMaintenancePlanViewSet, basename="equipment-maintenance-plan"
)
router.register(
    "maintenance-records",
    EquipmentMaintenanceRecordViewSet,
    basename="equipment-maintenance-record",
)
router.register("downtimes", EquipmentDowntimeViewSet, basename="equipment-downtime")
router.register("documents", EquipmentDocumentViewSet, basename="equipment-document")

urlpatterns = [
    *router.urls,
]
