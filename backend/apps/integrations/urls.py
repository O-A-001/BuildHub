"""Роҳҳои ИДОРАИ интегратсияҳо — ``/api/v1/integrations/``.

Ҳамон қарордоди фазаҳои пешин: роҳҳои СОБИТ ПЕШ аз ``DefaultRouter``.
``scopes/``, ``events/``, ``overview/`` ва ``providers/`` ҳозир бо ҳеҷ роҳи
router бархӯрд намекунанд, вале тартиб ошкоро нигоҳ дошта мешавад — доми
Phase 4/5 маҳз бо чунин «ҳозир бехатар» сар мешуд.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views_api_key import ApiKeyViewSet, ApiScopeCatalogView
from .views_overview import (
    CompanyIntegrationViewSet,
    IntegrationOverviewView,
    ProviderCatalogView,
)
from .views_webhook import WebhookDeliveryViewSet, WebhookEndpointViewSet, WebhookEventCatalogView

router = DefaultRouter()
router.register("api-keys", ApiKeyViewSet, basename="integration-api-key")
router.register("webhooks", WebhookEndpointViewSet, basename="integration-webhook")
router.register("deliveries", WebhookDeliveryViewSet, basename="integration-webhook-delivery")
router.register("connections", CompanyIntegrationViewSet, basename="integration-connection")

urlpatterns = [
    path("overview/", IntegrationOverviewView.as_view(), name="integration-overview"),
    path("providers/", ProviderCatalogView.as_view(), name="integration-provider-catalog"),
    path("scopes/", ApiScopeCatalogView.as_view(), name="integration-scope-catalog"),
    path("events/", WebhookEventCatalogView.as_view(), name="integration-event-catalog"),
    path("", include(router.urls)),
]
