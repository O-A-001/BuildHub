"""Router-и Lead ва Opportunity.

Файли алоҳида нигоҳ дошта мешавад, то ``apps/crm/urls.py``-и умумӣ танҳо ин
модулро ҳамроҳ кунад ва қисмҳои гуногуни CRM бо ҳам бархӯрд накунанд.
"""

from rest_framework.routers import DefaultRouter

from .views_leads import LeadViewSet, OpportunityViewSet

router = DefaultRouter()
router.register("crm/leads", LeadViewSet, basename="crm-lead")
router.register("crm/opportunities", OpportunityViewSet, basename="crm-opportunity")

urlpatterns = router.urls
