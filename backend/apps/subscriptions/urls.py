"""Роҳҳои платформаи SaaS.

ТАРТИБ: ``plans/features/`` ҲАТМАН пеш аз ҳар роҳи эҳтимолии ``plans/<...>``
меистад. Ҳамин қоида ба ``subscriptions/`` низ дахл дорад: ҳамаи роҳҳои
СОБИТ (``current/``, ``entitlements/``, ``change-plan/``, …) пеш аз router
навишта мешаванд, то ҳеҷ ``<pk>``-и оянда онҳоро набояд. Ҳозир router барои
``subscriptions/`` нест ва бархӯрд вуҷуд надорад, вале тартиб ошкоро нигоҳ
дошта мешавад — доми ``DefaultRouter``-и Phase 4/5/10 маҳз бо чунин «ҳозир
бехатар» сар мешуд.

``billing/profile/`` низ ПЕШ аз router меистад: router ``billing/invoices/``
ва ``billing/payments/``-ро мебандад ва префикси ``billing/`` муштарак аст.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CurrentSubscriptionView,
    EntitlementsView,
    FeatureCatalogView,
    PlanCatalogView,
)
from .views_analytics import BillingSummaryView, UsageHistoryView
from .views_billing import (
    BillingInvoiceViewSet,
    BillingPaymentViewSet,
    BillingProfileView,
    BillingWebhookView,
)
from .views_subscription import (
    PlanChangePreviewView,
    SubscriptionCancelView,
    SubscriptionChangePlanView,
    SubscriptionReactivateView,
    UsageView,
)

router = DefaultRouter()
router.register("billing/invoices", BillingInvoiceViewSet, basename="billing-invoice")
router.register("billing/payments", BillingPaymentViewSet, basename="billing-payment")

urlpatterns = [
    # --- сарҳади ОММАВӢ (бе auth) ---
    path("plans/features/", FeatureCatalogView.as_view(), name="plan-features"),
    path("plans/", PlanCatalogView.as_view(), name="plan-catalog"),
    # Webhook — сарҳади ОММАВӢ бо имзо ба ҷои auth. Пеш аз router меистад,
    # то ҳеҷ префикси ``billing/`` онро напӯшонад.
    path(
        "billing/webhooks/<str:provider>/",
        BillingWebhookView.as_view(),
        name="billing-webhook",
    ),
    # --- сарҳади ДОХИЛӢ ---
    # ``billing/summary/`` ва ``billing/profile/`` ПЕШ аз router меистанд:
    # router префикси ``billing/`` -ро (invoices/payments) банд мекунад ва
    # ҳамон қоидаи тартиби файл дар ин ҷо низ ошкоро нигоҳ дошта мешавад.
    path("billing/summary/", BillingSummaryView.as_view(), name="billing-summary"),
    path("billing/profile/", BillingProfileView.as_view(), name="billing-profile"),
    path("subscriptions/current/", CurrentSubscriptionView.as_view(), name="subscription-current"),
    path(
        "subscriptions/entitlements/",
        EntitlementsView.as_view(),
        name="subscription-entitlements",
    ),
    path(
        "subscriptions/plan-change-preview/",
        PlanChangePreviewView.as_view(),
        name="subscription-plan-change-preview",
    ),
    path(
        "subscriptions/change-plan/",
        SubscriptionChangePlanView.as_view(),
        name="subscription-change-plan",
    ),
    path("subscriptions/cancel/", SubscriptionCancelView.as_view(), name="subscription-cancel"),
    path(
        "subscriptions/reactivate/",
        SubscriptionReactivateView.as_view(),
        name="subscription-reactivate",
    ),
    # ``usage/history/`` ҲАТМАН пеш аз ``usage/`` меистад — вагарна роҳи
    # кӯтоҳтар онро мепӯшонд (Django аввалин мутобиқатро мегирад).
    path("usage/history/", UsageHistoryView.as_view(), name="saas-usage-history"),
    path("usage/", UsageView.as_view(), name="saas-usage"),
    path("", include(router.urls)),
]
