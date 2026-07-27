"""Router-и луғатҳои CRM, дастаи фурӯш ва endpoint-ҳои ``meta``.

Файли алоҳида нигоҳ дошта мешавад, то ``apps/crm/urls.py``-и умумӣ танҳо ин
модулро ҳамроҳ кунад ва қисмҳои гуногуни CRM бо ҳам бархӯрд накунанд.

Endpoint-ҳои ``meta`` бо ``path()`` эълон мешаванд, на бо router: онҳо ViewSet
нестанд ва ҳеҷ сатр надоранд — ҳар кадом як ҷадвали доимии домен аст.
"""

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views_dictionaries import (
    ActivityTypeViewSet,
    CRMEnumsView,
    CRMStatusesView,
    DealStageViewSet,
    LeadSourceViewSet,
    LostReasonViewSet,
    SalesTeamViewSet,
)

router = DefaultRouter()
router.register("crm/lead-sources", LeadSourceViewSet, basename="crm-lead-source")
router.register("crm/lost-reasons", LostReasonViewSet, basename="crm-lost-reason")
router.register("crm/deal-stages", DealStageViewSet, basename="crm-deal-stage")
router.register("crm/sales-teams", SalesTeamViewSet, basename="crm-sales-team")
router.register("crm/activity-types", ActivityTypeViewSet, basename="crm-activity-type")

urlpatterns = [
    *router.urls,
    path("crm/meta/enums/", CRMEnumsView.as_view(), name="crm-meta-enums"),
    path("crm/meta/statuses/", CRMStatusesView.as_view(), name="crm-meta-statuses"),
]
