"""Реестри router-и модули таъминот (Phase 6).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди `apps/construction/urls.py` (Phase 5): агентҳои домен ин
файлро ТАҒЙИР НАМЕДИҲАНД — онҳо viewset-ҳояшонро дар `views_*.py` эълон
мекунанд ва оркестратор ин ҷо сабт мекунад. Ҳамин тавр бархӯрди route дар
ЯК ҷо ошкор мешавад, на дар runtime.
"""

from rest_framework.routers import DefaultRouter

from apps.procurement.views_analytics import ANALYTICS_URLPATTERNS
from apps.procurement.views_foundation import ApprovalPolicyViewSet, ProcurementSettingsViewSet
from apps.procurement.views_orders import (
    DeliveryScheduleViewSet,
    PurchaseOrderLineViewSet,
    PurchaseOrderViewSet,
    SupplierDeliveryViewSet,
)
from apps.procurement.views_requests import (
    MaterialRequirementViewSet,
    PurchaseRequestLineViewSet,
    PurchaseRequestViewSet,
    RFQViewSet,
    SupplierQuotationViewSet,
)
from apps.procurement.views_suppliers import (
    SupplierAddressViewSet,
    SupplierCategoryViewSet,
    SupplierContactViewSet,
    SupplierContractViewSet,
    SupplierDocumentViewSet,
    SupplierEvaluationViewSet,
    SupplierViewSet,
)

router = DefaultRouter()

# --- W1: foundation ---
router.register(r"settings", ProcurementSettingsViewSet, basename="procurement-settings")
router.register(
    r"approval-policies", ApprovalPolicyViewSet, basename="procurement-approval-policies"
)

# --- W2: suppliers & contracts ---
router.register(r"suppliers", SupplierViewSet, basename="procurement-suppliers")
router.register(
    r"supplier-categories", SupplierCategoryViewSet, basename="procurement-supplier-categories"
)
router.register(
    r"supplier-contacts", SupplierContactViewSet, basename="procurement-supplier-contacts"
)
router.register(
    r"supplier-addresses", SupplierAddressViewSet, basename="procurement-supplier-addresses"
)
router.register(
    r"supplier-documents", SupplierDocumentViewSet, basename="procurement-supplier-documents"
)
router.register(
    r"supplier-evaluations", SupplierEvaluationViewSet, basename="procurement-supplier-evaluations"
)
router.register(
    r"supplier-contracts", SupplierContractViewSet, basename="procurement-supplier-contracts"
)

# --- W3a (Agent P): requirements, purchase requests, RFQ, quotations ---
router.register(
    r"material-requirements",
    MaterialRequirementViewSet,
    basename="procurement-material-requirements",
)
router.register(
    r"purchase-requests", PurchaseRequestViewSet, basename="procurement-purchase-requests"
)
router.register(
    r"purchase-request-lines",
    PurchaseRequestLineViewSet,
    basename="procurement-purchase-request-lines",
)
router.register(r"rfqs", RFQViewSet, basename="procurement-rfqs")
router.register(
    r"supplier-quotations", SupplierQuotationViewSet, basename="procurement-supplier-quotations"
)

# --- W3a (Agent P): purchase orders & deliveries ---
router.register(r"purchase-orders", PurchaseOrderViewSet, basename="procurement-purchase-orders")
router.register(
    r"purchase-order-lines",
    PurchaseOrderLineViewSet,
    basename="procurement-purchase-order-lines",
)
router.register(
    r"delivery-schedules", DeliveryScheduleViewSet, basename="procurement-delivery-schedules"
)
router.register(
    r"supplier-deliveries", SupplierDeliveryViewSet, basename="procurement-supplier-deliveries"
)

urlpatterns = [
    # --- W4: analytics ---
    # Сегменти собити `analytics/` ҲАТМАН пеш аз router.urls — вагарна
    # DefaultRouter онро ҳамчун pk мехонад (дарси Phase 4/5).
    *ANALYTICS_URLPATTERNS,
    *router.urls,
]
