"""Router-и ``PropertyShowing``.

Файли алоҳида нигоҳ дошта мешавад, то ``apps/crm/urls.py``-и умумӣ танҳо ин
модулро ҳамроҳ кунад ва қисмҳои гуногуни CRM бо ҳам бархӯрд накунанд.
"""

from rest_framework.routers import DefaultRouter

from .views_showings import PropertyShowingViewSet

router = DefaultRouter()
router.register("crm/showings", PropertyShowingViewSet, basename="crm-showing")

urlpatterns = router.urls
