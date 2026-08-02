"""URL-ҳои CMS-и мазмуни оммавӣ (Phase 4.12).

Ин файл ҶУДОГОНА аст, зеро ``urls_public.py`` ва ``urls_manage.py`` файлҳои
МУШТАРАКИ якчанд фаза мебошанд. Оркестратор ҳар кадомро бо ЯК сатр васл
мекунад (ниг. ``needs_from_orchestrator`` дар ҳисоботи фаза):

* ``urls_public.py``  → ``*content_public_urlpatterns,``
* ``urls_manage.py``  → ``*content_manage_urlpatterns,``

ТАРТИБИ ROUTE МУҲИМ АСТ. ``content/banners/`` ҲАТМАН пеш аз
``content/<slug:content_type>/`` меистад — вагарна ``banners`` худаш ҳамчун
``content_type`` гирифта мешавад ва endpoint-и баннер ҳеҷ гоҳ намерасад.
Ҳамин хатар дар Phase 4.5 бо ``apartments/filter-options/`` вуҷуд дошт.
"""

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views_content import (
    ContentCategoryViewSet,
    ContentPageViewSet,
    PublicContentBannersView,
    PublicContentDetailView,
    PublicContentListView,
)

# --- Сарҳади оммавӣ (/api/public/v1/) ----------------------------------------
content_public_urlpatterns = [
    # ТАРТИБ: банерҳо ПЕШ аз навъи умумӣ (ниг. эзоҳи боло).
    path(
        "content/banners/",
        PublicContentBannersView.as_view(),
        name="public-content-banners",
    ),
    path(
        "content/<slug:content_type>/",
        PublicContentListView.as_view(),
        name="public-content-list",
    ),
    path(
        "content/<slug:content_type>/<slug:slug>/",
        PublicContentDetailView.as_view(),
        name="public-content-detail",
    ),
]

# --- Manage API (/api/v1/public-site/) ---------------------------------------
_router = DefaultRouter()
_router.register("content/pages", ContentPageViewSet, basename="public-site-content-page")
_router.register(
    "content/categories", ContentCategoryViewSet, basename="public-site-content-category"
)

content_manage_urlpatterns = list(_router.urls)

__all__ = ["content_manage_urlpatterns", "content_public_urlpatterns"]
