"""URL-ҳои Public API (/api/public/v1/) — сарҳади бе auth-и сайти оммавӣ."""

from django.urls import path

from apps.public_site import views_public

urlpatterns = [
    path("homepage/", views_public.PublicHomepageView.as_view(), name="public-homepage"),
    path(
        "site/bootstrap/", views_public.PublicBootstrapView.as_view(), name="public-site-bootstrap"
    ),
    path("company/", views_public.PublicCompanyView.as_view(), name="public-site-company"),
    path(
        "site/settings/", views_public.PublicSiteSettingsView.as_view(), name="public-site-settings"
    ),
    path("site/robots/", views_public.PublicRobotsView.as_view(), name="public-site-robots"),
    path("site/sitemap/", views_public.PublicSitemapView.as_view(), name="public-site-sitemap"),
]
