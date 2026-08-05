"""Реестри router-и модули таъминот (Phase 6).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди `apps/construction/urls.py` (Phase 5): агентҳои домен ин
файлро ТАҒЙИР НАМЕДИҲАНД — онҳо viewset-ҳояшонро дар `views_*.py` эълон
мекунанд ва оркестратор ин ҷо сабт мекунад. Ҳамин тавр бархӯрди route дар
ЯК ҷо ошкор мешавад, на дар runtime.
"""

from rest_framework.routers import DefaultRouter

from apps.procurement.views_foundation import ApprovalPolicyViewSet, ProcurementSettingsViewSet

router = DefaultRouter()

# --- W1: foundation ---
router.register(r"settings", ProcurementSettingsViewSet, basename="procurement-settings")
router.register(
    r"approval-policies", ApprovalPolicyViewSet, basename="procurement-approval-policies"
)

urlpatterns = [
    *router.urls,
]
