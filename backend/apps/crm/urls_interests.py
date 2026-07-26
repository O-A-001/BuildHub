"""Router-и ``UnitInterest``.

Файли алоҳида нигоҳ дошта мешавад, то ``apps/crm/urls.py``-и умумӣ танҳо ин
модулро ҳамроҳ кунад ва қисмҳои гуногуни CRM бо ҳам бархӯрд накунанд.
"""

from rest_framework.routers import DefaultRouter

from .views_interests import UnitInterestViewSet

router = DefaultRouter()
router.register("crm/unit-interests", UnitInterestViewSet, basename="crm-unit-interest")

urlpatterns = router.urls
