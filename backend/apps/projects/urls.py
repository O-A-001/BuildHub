from rest_framework.routers import DefaultRouter

from .stage_views import ConstructionStageViewSet
from .views import ProjectViewSet

router = DefaultRouter()
router.register("projects", ProjectViewSet, basename="project")
router.register("construction-stages", ConstructionStageViewSet, basename="construction-stage")

urlpatterns = [*router.urls]
