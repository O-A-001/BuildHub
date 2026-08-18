"""Router-и риояи қонун.

Роҳҳо бо префикси ``compliance/`` дар ``apps/common/api/urls_v1.py`` васл
мешаванд (як сатр — қадами интегратор). То васл шудан endpoint-ҳо 404 медиҳанд
ва тестҳо қабати service-ро мустақим месанҷанд — ҳамон қарордоди
``apps/crm/urls_exports.py``.
"""

from rest_framework.routers import DefaultRouter

from .views import AccountDeletionRequestViewSet, DataExportJobViewSet

router = DefaultRouter()
router.register("exports", DataExportJobViewSet, basename="compliance-export")
router.register("deletion-requests", AccountDeletionRequestViewSet, basename="compliance-deletion")

urlpatterns = router.urls
