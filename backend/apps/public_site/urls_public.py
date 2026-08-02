"""URL-ҳои Public API (/api/public/v1/) — сарҳади бе auth-и сайти оммавӣ."""

from django.urls import path

from apps.projects import public_views as project_views
from apps.properties import public_views as property_views
from apps.properties import public_views_detail as property_detail_views
from apps.public_site import views_locations, views_public, views_search
from apps.public_site.urls_content import content_public_urlpatterns
from apps.public_site.urls_inquiry import urlpatterns as inquiry_urlpatterns
from apps.public_site.views_office import PublicOfficeListView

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
    # ТАРТИБ МУҲИМ: ин сатр ҳатман ПАС АЗ `filter-options/` меистад — вагарна
    # `filter-options` худаш ҳамчун slug гирифта мешавад ва endpoint-и метадода
    # ба тафсилоти квартираи вуҷуднадошта мерафт.
    path(
        "apartments/<slug:slug>/",
        property_detail_views.PublicApartmentDetailView.as_view(),
        name="public-apartment-detail",
    ),
    path("search/", views_search.PublicSearchView.as_view(), name="public-search"),
    path("locations/", views_locations.PublicLocationsView.as_view(), name="public-locations"),
    path("offices/", PublicOfficeListView.as_view(), name="public-offices"),
    # CMS-и оммавӣ (4.12) ва формаҳои оммавӣ (4.9/4.13) дар модулҳои худ
    # эълон шудаанд — ин ҷо танҳо ҷамъ карда мешаванд, то ҳар agent файли
    # худро дошта бошад ва бархӯрди дифф нашавад.
    *content_public_urlpatterns,
    *inquiry_urlpatterns,
    path("site/robots/", views_public.PublicRobotsView.as_view(), name="public-site-robots"),
    path("site/sitemap/", views_public.PublicSitemapView.as_view(), name="public-site-sitemap"),
    # Phase 4.14: ҳадафи 301-и роҳҳои кӯҳна/ғайриканоникӣ (танҳо роҳи дохилӣ).
    path("site/redirect/", views_public.PublicRedirectView.as_view(), name="public-site-redirect"),
]
