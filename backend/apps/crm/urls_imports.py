"""Router-и воридоти CRM (``CRMImportJob``).

Файли алоҳида нигоҳ дошта мешавад, то ``apps/crm/urls.py``-и умумӣ тағйир
наёбад — васлкунӣ қадами ҷудогона аст (як сатр: ``from .urls_imports import
urlpatterns as import_urls`` + илова ба рӯйхат). То васл endpoint-ҳо 404
медиҳанд ва тестҳо қабати service-ро мустақим месанҷанд.
"""

from rest_framework.routers import DefaultRouter

from .views_imports import CRMImportJobViewSet

router = DefaultRouter()
router.register("crm/imports", CRMImportJobViewSet, basename="crm-import")

urlpatterns = router.urls
