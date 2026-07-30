"""Root URL configuration — mounts API v1 and OpenAPI schema/docs."""

from django.conf import settings
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include("apps.common.api.urls_v1")),
    # Public API-и вебсайти оммавӣ — бе auth, сарҳади ҷудогона аз API-и дохилӣ.
    path("api/public/v1/", include("apps.public_site.urls_public")),
    # OpenAPI schema + docs
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
]

if settings.DEBUG:
    urlpatterns += [path("api/health/", include("apps.health.urls"))]
