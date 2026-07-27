"""Маршрутҳои analytics-и CRM — ҳашт endpoint-и танҳо-хониш.

Ҳама бо ``path()`` эълон мешаванд, на бо router: инҳо ViewSet нестанд ва ҳеҷ
сатри худро надоранд — ҳар кадом як ҳисоботи aggregate аст.

ЭЗОҲ: ин файл ба ``apps/crm/urls.py`` ҲАНӮЗ васл нашудааст — васлкунӣ қадами
ҷудогона аст. То он лаҳза дархостҳо 404 медиҳанд ва ин интизорӣ дуруст аст.
"""

from django.urls import path

from .views_analytics import (
    CRMAnalyticsActivitiesView,
    CRMAnalyticsAgentsView,
    CRMAnalyticsFunnelView,
    CRMAnalyticsPipelineView,
    CRMAnalyticsReservationsView,
    CRMAnalyticsShowingsView,
    CRMAnalyticsSourcesView,
    CRMAnalyticsSummaryView,
)

urlpatterns = [
    path(
        "crm/analytics/summary/",
        CRMAnalyticsSummaryView.as_view(),
        name="crm-analytics-summary",
    ),
    path(
        "crm/analytics/funnel/",
        CRMAnalyticsFunnelView.as_view(),
        name="crm-analytics-funnel",
    ),
    path(
        "crm/analytics/pipeline/",
        CRMAnalyticsPipelineView.as_view(),
        name="crm-analytics-pipeline",
    ),
    path(
        "crm/analytics/sources/",
        CRMAnalyticsSourcesView.as_view(),
        name="crm-analytics-sources",
    ),
    path(
        "crm/analytics/agents/",
        CRMAnalyticsAgentsView.as_view(),
        name="crm-analytics-agents",
    ),
    path(
        "crm/analytics/activities/",
        CRMAnalyticsActivitiesView.as_view(),
        name="crm-analytics-activities",
    ),
    path(
        "crm/analytics/showings/",
        CRMAnalyticsShowingsView.as_view(),
        name="crm-analytics-showings",
    ),
    path(
        "crm/analytics/reservations/",
        CRMAnalyticsReservationsView.as_view(),
        name="crm-analytics-reservations",
    ),
]
