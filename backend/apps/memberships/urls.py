from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import InvitationAcceptView, InvitationCreateView, MembershipViewSet

router = DefaultRouter()
router.register("memberships", MembershipViewSet, basename="membership")

urlpatterns = [
    path("invitations/", InvitationCreateView.as_view(), name="invitation-create"),
    path("invitations/accept/", InvitationAcceptView.as_view(), name="invitation-accept"),
    *router.urls,
]
