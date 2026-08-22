"""URL-ҳои идоракунии дохилӣ (/api/v1/public-site/) — Phase 4.1, agent A1.

Танзимот singleton-и tenant аст, бинобар ин бо ``path()`` васл мешавад, на бо
router; доменҳо ва навигатсия ViewSet-ҳои муқаррарианд.
"""

from django.urls import path
from rest_framework.routers import DefaultRouter

from .urls_content import content_manage_urlpatterns
from .views_inquiry_manage import (
    PublicInquiryManageViewSet,
    PublicReservationRequestManageViewSet,
)
from .views_manage import (
    CompanyDomainViewSet,
    LandingFeaturedOptionsViewSet,
    LandingPageViewSet,
    LandingSectionViewSet,
    PublicNavigationItemViewSet,
    PublicSiteSettingsViewSet,
)
from .views_office import PublicOfficeViewSet

router = DefaultRouter()
router.register("domains", CompanyDomainViewSet, basename="public-site-domain")
# Phase 4.13 — офисҳои оммавӣ (CRUD, тартиб, тарҷума, publish/unpublish).
router.register("offices", PublicOfficeViewSet, basename="public-site-office")
router.register("navigation", PublicNavigationItemViewSet, basename="public-site-navigation")
# P0-4 — сатҳи ИДОРАи дархостҳои оммавӣ. То ин ҷо ҷадвалҳо танҳо МЕНАВИШТАНД:
# ҳеҷ endpoint, ҳеҷ сатр дар admin, 0 истинод дар dashboard.
router.register("inquiries", PublicInquiryManageViewSet, basename="public-site-inquiry")
router.register(
    "reservation-requests",
    PublicReservationRequestManageViewSet,
    basename="public-site-reservation-request",
)
router.register("homepage/sections", LandingSectionViewSet, basename="public-site-homepage-section")
router.register(
    "homepage/featured-options",
    LandingFeaturedOptionsViewSet,
    basename="public-site-homepage-featured",
)

urlpatterns = [
    # Manage-и CMS (4.12) — router дар модули худи он сохта мешавад.
    *content_manage_urlpatterns,
    path(
        "homepage/",
        LandingPageViewSet.as_view({"get": "retrieve", "patch": "partial_update"}),
        name="public-site-homepage",
    ),
    path(
        "homepage/reorder/",
        LandingPageViewSet.as_view({"post": "reorder"}),
        name="public-site-homepage-reorder",
    ),
    path(
        "homepage/preview/",
        LandingPageViewSet.as_view({"post": "preview"}),
        name="public-site-homepage-preview",
    ),
    path(
        "homepage/publish/",
        LandingPageViewSet.as_view({"post": "publish"}),
        name="public-site-homepage-publish",
    ),
    path(
        "homepage/unpublish/",
        LandingPageViewSet.as_view({"post": "unpublish"}),
        name="public-site-homepage-unpublish",
    ),
    path(
        "settings/",
        PublicSiteSettingsViewSet.as_view({"get": "retrieve", "patch": "partial_update"}),
        name="public-site-settings",
    ),
    path(
        "settings/publish/",
        PublicSiteSettingsViewSet.as_view({"post": "publish"}),
        name="public-site-publish",
    ),
    path(
        "settings/unpublish/",
        PublicSiteSettingsViewSet.as_view({"post": "unpublish"}),
        name="public-site-unpublish",
    ),
    *router.urls,
]
