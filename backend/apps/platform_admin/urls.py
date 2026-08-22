"""Роҳҳои панели платформа — ``/api/v1/platform/…``.

ТАРТИБ: роҳҳои СОБИТ (``dashboard/``, ``members/``, ``audit/``,
``support-sessions/``) ПЕШ аз роҳҳои дорои параметр меистанд. Ҳозир ҳама
префикси гуногун доранд ва бархӯрд нест, вале тартиб ошкоро нигоҳ дошта
мешавад — ҳамон доми ``DefaultRouter``-и Phase 4/5/10, ки бо «ҳозир бехатар»
сар мешуд.

``companies/<uuid:company_id>/`` навъи ``uuid`` дорад: ин ҳимояи дуюм аст, то
``companies/summary/``-и эҳтимолии оянда ҳамчун ID хонда нашавад.

*** ``auth/`` — на танҳо роҳ, балки САРҲАДИ COOKIE (11.W4-A) ***

Префикси ``auth/`` ҳамзамон роҳи cookie-и ``bh_platform_refresh`` мебошад
(``cookies_platform.PLATFORM_REFRESH_COOKIE_PATH``). Браузер онро ТАНҲО ба
ҳамин зерроҳ мефиристад, яъне кӯчонидани ин се роҳ ба ҷои дигар сессияи
консолро хомӯшона мекушад. Ҳар тағйир бояд дар ҳарду файл якҷоя шавад — ва
тести қарордоди ``api-client/src/platform`` ҳамонро талаб мекунад.

Файл дар ``apps/common/api/urls_v1.py`` бо як сатр васл мешавад::

    path("platform/", include("apps.platform_admin.urls")),
"""

from __future__ import annotations

from django.urls import path

from .views_analytics import PlatformAnalyticsView
from .views_operations import (
    PlatformAttentionView,
    PlatformNotificationDeliveryListView,
    PlatformOperationsHealthView,
    PlatformOperationsSummaryView,
    PlatformTaskFailureListView,
    PlatformTaskFailureResolveView,
    PlatformWebhookDeliveryListView,
)
from .views_plans import (
    PlatformPlanArchiveView,
    PlatformPlanDetailView,
    PlatformPlanListView,
    PlatformPlanReorderView,
)
from .views_platform import (
    PlatformAuditActionListView,
    PlatformAuditView,
    PlatformCompanyDetailView,
    PlatformCompanyListView,
    PlatformCompanyReactivateView,
    PlatformCompanySuspendView,
    PlatformDashboardView,
    PlatformMemberDetailView,
    PlatformMemberListView,
)
from .views_platform_auth import (
    PlatformLoginView,
    PlatformLogoutView,
    PlatformMeView,
    PlatformRefreshView,
)
from .views_platform_billing import (
    PlatformBillingSummaryView,
    PlatformInvoiceIssueView,
    PlatformInvoiceListView,
    PlatformInvoiceVoidView,
    PlatformPaymentConfirmView,
    PlatformPaymentListView,
    PlatformPaymentRefundView,
    PlatformPaymentRejectView,
    PlatformSubscriptionCancelView,
    PlatformSubscriptionChangePlanView,
    PlatformSubscriptionListView,
    PlatformSubscriptionReactivateView,
)
from .views_support import SupportSessionEndView, SupportSessionListCreateView

app_name = "platform_admin"

urlpatterns = [
    # --- сарҳади АУТЕНТИФИКАТСИЯ (11.W4-A) ---
    # ҲАТМАН дар аввал: ``auth/`` ва ``me/`` роҳҳои собитанд ва ҳеҷ роҳи
    # параметрдор набояд онҳоро бипӯшонад. Роҳи ``auth/`` ҳамзамон роҳи
    # cookie-и ``bh_platform_refresh`` мебошад (ниг. ``cookies_platform``) —
    # ҳар кӯчонидани он сарҳади сессияро мешиканад.
    path("auth/login/", PlatformLoginView.as_view(), name="platform-auth-login"),
    path("auth/refresh/", PlatformRefreshView.as_view(), name="platform-auth-refresh"),
    path("auth/logout/", PlatformLogoutView.as_view(), name="platform-auth-logout"),
    path("me/", PlatformMeView.as_view(), name="platform-me"),
    # --- роҳҳои собит ---
    path("dashboard/", PlatformDashboardView.as_view(), name="platform-dashboard"),
    path("analytics/", PlatformAnalyticsView.as_view(), name="platform-analytics"),
    path("members/", PlatformMemberListView.as_view(), name="platform-members"),
    path(
        "members/<uuid:membership_id>/",
        PlatformMemberDetailView.as_view(),
        name="platform-member-detail",
    ),
    path(
        "audit/actions/",
        PlatformAuditActionListView.as_view(),
        name="platform-audit-actions",
    ),
    path("audit/", PlatformAuditView.as_view(), name="platform-audit"),
    path(
        "support-sessions/",
        SupportSessionListCreateView.as_view(),
        name="platform-support-sessions",
    ),
    path(
        "support-sessions/<uuid:session_id>/end/",
        SupportSessionEndView.as_view(),
        name="platform-support-session-end",
    ),
    # --- биллинги платформа (11.19) — ҳама ТАНҲО ХОНИШ ---
    # ``billing/summary/`` пеш аз ҳар роҳи эҳтимолии ``billing/<...>`` меистад:
    # ҳозир рақиб нест, вале ҳамон қоидаи тартиби файл (доми `DefaultRouter`-и
    # Phase 4/5/10, ки бо «ҳозир бехатар» сар мешуд).
    path("billing/summary/", PlatformBillingSummaryView.as_view(), name="platform-billing-summary"),
    path(
        "subscriptions/",
        PlatformSubscriptionListView.as_view(),
        name="platform-subscriptions",
    ),
    path(
        "subscriptions/<uuid:subscription_id>/change-plan/",
        PlatformSubscriptionChangePlanView.as_view(),
        name="platform-subscription-change-plan",
    ),
    path(
        "subscriptions/<uuid:subscription_id>/cancel/",
        PlatformSubscriptionCancelView.as_view(),
        name="platform-subscription-cancel",
    ),
    path(
        "subscriptions/<uuid:subscription_id>/reactivate/",
        PlatformSubscriptionReactivateView.as_view(),
        name="platform-subscription-reactivate",
    ),
    path("invoices/", PlatformInvoiceListView.as_view(), name="platform-invoices"),
    path(
        "invoices/<uuid:invoice_id>/issue/",
        PlatformInvoiceIssueView.as_view(),
        name="platform-invoice-issue",
    ),
    path(
        "invoices/<uuid:invoice_id>/void/",
        PlatformInvoiceVoidView.as_view(),
        name="platform-invoice-void",
    ),
    path("payments/", PlatformPaymentListView.as_view(), name="platform-payments"),
    # Қарори ОПЕРАТОР дар бораи эъломияи пардохти муштарӣ (P0-2). То ин мавҷ
    # ``services_billing`` ҳар се сервисро дошт, вале ҳеҷ роҳи HTTP надошт —
    # ``confirm`` 404 медод ва ягона роҳи корӣ ``manage.py billing_payment`` буд.
    path(
        "payments/<uuid:payment_id>/confirm/",
        PlatformPaymentConfirmView.as_view(),
        name="platform-payment-confirm",
    ),
    path(
        "payments/<uuid:payment_id>/reject/",
        PlatformPaymentRejectView.as_view(),
        name="platform-payment-reject",
    ),
    path(
        "payments/<uuid:payment_id>/refund/",
        PlatformPaymentRefundView.as_view(),
        name="platform-payment-refund",
    ),
    # --- амалиёти платформа (17.6) ---
    # ``operations/`` бе параметр меистад ва ҳамаи зерроҳҳо префикси ошкор
    # доранд — бархӯрд бо ``operations/<id>/``-и эҳтимолии оянда нест.
    path(
        "operations/",
        PlatformOperationsSummaryView.as_view(),
        name="platform-operations",
    ),
    path(
        "operations/attention/",
        PlatformAttentionView.as_view(),
        name="platform-operations-attention",
    ),
    path(
        "operations/health/",
        PlatformOperationsHealthView.as_view(),
        name="platform-operations-health",
    ),
    path(
        "operations/webhook-deliveries/",
        PlatformWebhookDeliveryListView.as_view(),
        name="platform-operations-webhook-deliveries",
    ),
    path(
        "operations/notification-deliveries/",
        PlatformNotificationDeliveryListView.as_view(),
        name="platform-operations-notification-deliveries",
    ),
    # ``task-failures/`` пеш аз ``task-failures/<uuid:…>/resolve/`` меистад —
    # ҳамон қоидаи тартиби файл.
    path(
        "operations/task-failures/",
        PlatformTaskFailureListView.as_view(),
        name="platform-operations-task-failures",
    ),
    path(
        "operations/task-failures/<uuid:failure_id>/resolve/",
        PlatformTaskFailureResolveView.as_view(),
        name="platform-operations-task-failure-resolve",
    ),
    # --- каталоги планҳо (11.18) ---
    # ``plans/reorder/`` ҲАТМАН пеш аз ``plans/<uuid:plan_id>/`` меистад,
    # вагарна ``reorder`` ҳамчун ID хонда мешуд. Навъи ``uuid`` ҳимояи дуюм аст.
    path("plans/reorder/", PlatformPlanReorderView.as_view(), name="platform-plan-reorder"),
    path("plans/", PlatformPlanListView.as_view(), name="platform-plans"),
    path(
        "plans/<uuid:plan_id>/archive/",
        PlatformPlanArchiveView.as_view(),
        name="platform-plan-archive",
    ),
    path("plans/<uuid:plan_id>/", PlatformPlanDetailView.as_view(), name="platform-plan-detail"),
    # --- ширкатҳо ---
    path("companies/", PlatformCompanyListView.as_view(), name="platform-companies"),
    path(
        "companies/<uuid:company_id>/",
        PlatformCompanyDetailView.as_view(),
        name="platform-company-detail",
    ),
    path(
        "companies/<uuid:company_id>/suspend/",
        PlatformCompanySuspendView.as_view(),
        name="platform-company-suspend",
    ),
    path(
        "companies/<uuid:company_id>/reactivate/",
        PlatformCompanyReactivateView.as_view(),
        name="platform-company-reactivate",
    ),
]
