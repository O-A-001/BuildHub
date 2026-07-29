"""Router-и ``CRMActivity`` ва ``CRMNote``.

Файли алоҳида нигоҳ дошта мешавад, то ``apps/crm/urls.py``-и умумӣ танҳо ин
модулро ҳамроҳ кунад ва қисмҳои гуногуни CRM бо ҳам бархӯрд накунанд.
"""

from rest_framework.routers import DefaultRouter

from .views_activities import CRMActivityViewSet, CRMNoteViewSet

router = DefaultRouter()
router.register("crm/activities", CRMActivityViewSet, basename="crm-activity")
router.register("crm/notes", CRMNoteViewSet, basename="crm-note")

urlpatterns = router.urls
