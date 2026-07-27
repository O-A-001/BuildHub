"""Router-и содироти CRM (``CRMExportJob``).

Файли алоҳида нигоҳ дошта мешавад, то ``apps/crm/urls.py``-и умумӣ тағйир
наёбад — васлкунӣ қадами ҷудогона аст (як сатр: ``from .urls_exports import
urlpatterns as export_urls`` + илова ба рӯйхат). То васл endpoint-ҳо 404
медиҳанд ва тестҳо қабати service-ро мустақим месанҷанд.
"""

from rest_framework.routers import DefaultRouter

from .views_exports import CRMExportJobViewSet

router = DefaultRouter()
router.register("crm/exports", CRMExportJobViewSet, basename="crm-export")

urlpatterns = router.urls
