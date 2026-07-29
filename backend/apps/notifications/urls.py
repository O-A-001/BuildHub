from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import NotificationPreferenceView, NotificationViewSet, WsTicketView

router = DefaultRouter()
router.register("notifications", NotificationViewSet, basename="notification")

urlpatterns = [
    path(
        "notification-preferences/",
        NotificationPreferenceView.as_view(),
        name="notification-preferences",
    ),
    # Ticket-и якдафъаинаи WS — то токен ба query string (ва log-и nginx) наравад.
    path(
        "notifications/ws-ticket/",
        WsTicketView.as_view(),
        name="notification-ws-ticket",
    ),
    *router.urls,
]
