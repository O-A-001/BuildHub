"""Роҳҳои платформаи SaaS.

ТАРТИБ: ``plans/features/`` ҲАТМАН пеш аз ҳар роҳи эҳтимолии ``plans/<...>``
меистад. Ҳозир router нест ва бархӯрд вуҷуд надорад, вале тартиб ошкоро
нигоҳ дошта мешавад — доми ``DefaultRouter``-и Phase 4/5/10 маҳз бо чунин
«ҳозир бехатар» сар мешуд.
"""

from django.urls import path

from .views import (
    CurrentSubscriptionView,
    EntitlementsView,
    FeatureCatalogView,
    PlanCatalogView,
)

urlpatterns = [
    # --- сарҳади ОММАВӢ (бе auth) ---
    path("plans/features/", FeatureCatalogView.as_view(), name="plan-features"),
    path("plans/", PlanCatalogView.as_view(), name="plan-catalog"),
    # --- сарҳади ДОХИЛӢ ---
    path("subscriptions/current/", CurrentSubscriptionView.as_view(), name="subscription-current"),
    path(
        "subscriptions/entitlements/",
        EntitlementsView.as_view(),
        name="subscription-entitlements",
    ),
]
