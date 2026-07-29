"""Router-и замимаҳои CRM (``CRMAttachment``).

Файли алоҳида нигоҳ дошта мешавад, то ``apps/crm/urls.py``-и умумӣ тағйир
наёбад — васлкунӣ қадами ҷудогона аст (як сатр: ``from .urls_attachments
import urlpatterns as attachment_urls`` + илова ба рӯйхат). То васл endpoint-ҳо
404 медиҳанд ва тестҳо қабати service-ро мустақим месанҷанд.
"""

from rest_framework.routers import DefaultRouter

from .views_attachments import CRMAttachmentViewSet

router = DefaultRouter()
router.register("crm/attachments", CRMAttachmentViewSet, basename="crm-attachment")

urlpatterns = router.urls
