"""Router-и endpoint-ҳои медиа/ҳуҷҷатҳои Лоиҳа ва Бино.

Дар файли алоҳида нигоҳ дошта мешавад, то ``apps/properties/urls.py``-и
муштарак тағйир наёбад. Барои фаъол кардан як сатр кофист (варианти 1) ё
чор ``router.register`` дар ``urls.py`` (варианти 2) — ниг. wiring_needed.
"""

from rest_framework.routers import DefaultRouter

from .attachment_views import (
    BuildingDocumentViewSet,
    BuildingMediaViewSet,
    ProjectDocumentViewSet,
    ProjectMediaViewSet,
)

router = DefaultRouter()
router.register("project-media", ProjectMediaViewSet, basename="project-media")
router.register("project-documents", ProjectDocumentViewSet, basename="project-document")
router.register("building-media", BuildingMediaViewSet, basename="building-media")
router.register("building-documents", BuildingDocumentViewSet, basename="building-document")

urlpatterns = [*router.urls]
