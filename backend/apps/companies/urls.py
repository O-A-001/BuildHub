from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import BranchViewSet, CurrentCompanyView

router = DefaultRouter()
router.register("branches", BranchViewSet, basename="branch")

urlpatterns = [
    path("companies/current/", CurrentCompanyView.as_view(), name="company-current"),
    *router.urls,
]
