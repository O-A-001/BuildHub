"""URL-ҳои Public API (/api/public/v1/) — сарҳади бе auth-и сайти оммавӣ."""

from django.urls import path

from apps.projects import public_views as project_views
from apps.properties import public_views as property_views
from apps.public_site import views_public

urlpatterns = [
    path("homepage/", views_public.PublicHomepageView.as_view(), name="public-homepage"),
    path("projects/", project_views.PublicProjectCatalogView.as_view(), name="public-projects"),
    path(
        "projects/<slug:slug>/",
        project_views.PublicProjectDetailView.as_view(),
        name="public-project-detail",
    ),
    path(
        "projects/<slug:project_slug>/buildings/",
        property_views.PublicBuildingListView.as_view(),
        name="public-buildings",
    ),
    path(
        "projects/<slug:project_slug>/buildings/<slug:building_slug>/",
        property_views.PublicBuildingDetailView.as_view(),
        name="public-building-detail",
    ),
    path(
        "projects/<slug:project_slug>/buildings/<slug:building_slug>/floors/",
        property_views.PublicFloorListView.as_view(),
        name="public-building-floors",
    ),
    path(
        (
            "projects/<slug:project_slug>/buildings/<slug:building_slug>/"
            "floors/<slug:floor_identifier>/"
        ),
        property_views.PublicFloorDetailView.as_view(),
        name="public-floor-detail",
    ),
    path(
        "site/bootstrap/", views_public.PublicBootstrapView.as_view(), name="public-site-bootstrap"
    ),
    path("company/", views_public.PublicCompanyView.as_view(), name="public-site-company"),
    path(
        "site/settings/", views_public.PublicSiteSettingsView.as_view(), name="public-site-settings"
    ),
    path(
        "apartments/",
        property_views.PublicApartmentCatalogView.as_view(),
        name="public-apartments",
    ),
    path(
        "apartments/filter-options/",
        property_views.PublicApartmentFilterOptionsView.as_view(),
        name="public-apartment-filter-options",
    ),
    path("site/robots/", views_public.PublicRobotsView.as_view(), name="public-site-robots"),
    path("site/sitemap/", views_public.PublicSitemapView.as_view(), name="public-site-sitemap"),
]
