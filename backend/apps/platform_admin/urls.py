"""Роҳҳои панели платформа — ``/api/v1/platform/…``.

ТАРТИБ: роҳҳои СОБИТ (``dashboard/``, ``members/``, ``audit/``,
``support-sessions/``) ПЕШ аз роҳҳои дорои параметр меистанд. Ҳозир ҳама
префикси гуногун доранд ва бархӯрд нест, вале тартиб ошкоро нигоҳ дошта
мешавад — ҳамон доми ``DefaultRouter``-и Phase 4/5/10, ки бо «ҳозир бехатар»
сар мешуд.

``companies/<uuid:company_id>/`` навъи ``uuid`` дорад: ин ҳимояи дуюм аст, то
``companies/summary/``-и эҳтимолии оянда ҳамчун ID хонда нашавад.

Ин файл ба ``apps/common/api/urls_v1.py`` ВАСЛ НАШУДААСТ — он файл соҳиби
агенти дигар аст. Сатри лозимӣ::

    path("platform/", include("apps.platform_admin.urls")),
"""

from __future__ import annotations

from django.urls import path

from .views_platform import (
    PlatformAuditView,
    PlatformCompanyDetailView,
    PlatformCompanyListView,
    PlatformCompanyReactivateView,
    PlatformCompanySuspendView,
    PlatformDashboardView,
    PlatformMemberDetailView,
    PlatformMemberListView,
)
from .views_support import SupportSessionEndView, SupportSessionListCreateView

app_name = "platform_admin"

urlpatterns = [
    # --- роҳҳои собит ---
    path("dashboard/", PlatformDashboardView.as_view(), name="platform-dashboard"),
    path("members/", PlatformMemberListView.as_view(), name="platform-members"),
    path(
        "members/<uuid:membership_id>/",
        PlatformMemberDetailView.as_view(),
        name="platform-member-detail",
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
