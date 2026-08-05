"""Реестри router-и модули таъминот (Phase 6).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди `apps/construction/urls.py` (Phase 5): агентҳои домен ин
файлро ТАҒЙИР НАМЕДИҲАНД — онҳо viewset-ҳояшонро дар `views_*.py` эълон
мекунанд ва оркестратор ин ҷо сабт мекунад. Ҳамин тавр бархӯрди route дар
ЯК ҷо ошкор мешавад, на дар runtime.
"""

from rest_framework.routers import DefaultRouter

from apps.procurement.views_foundation import ApprovalPolicyViewSet, ProcurementSettingsViewSet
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

urlpatterns = [
    *router.urls,
]
