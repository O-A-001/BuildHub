from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasActiveCompany, HasPermission

from . import services
from .models import Notification, NotificationPreference
from .serializers import (
    NotificationPreferenceSerializer,
    NotificationSerializer,
    PreferenceUpsertSerializer,
    WsTicketSerializer,
)
from .ws_tickets import issue_ticket


class NotificationViewSet(
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = NotificationSerializer
    queryset = Notification.objects.all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "notification.view",
        "retrieve": "notification.view",
        "read": "notification.view",
    }

    def get_queryset(self):
        # Company-scoped AND restricted to the current user's own notifications.
        return super().get_queryset().filter(recipient=self.request.user)

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        notification = self.get_object()
        services.mark_read(notification)
        return Response(NotificationSerializer(notification).data)


class WsTicketView(APIView):
    """Ticket-и якдафъаинаи WebSocket медиҳад (ниг. ``ws_tickets.py``).

    Чаро permission махсус лозим нест: WS-ро ҳар узви фаъоли ширкат кушода
    метавонад — айнан ҳамон шарте, ки ``HasActiveCompany`` месанҷад. Ticket
    ҳамон scope-ро мегирад, ки худи дархост дошт (user + company) — бо он
    ба ширкати дигар пайваст шудан номумкин аст.
    """

    permission_classes = [HasActiveCompany]

    @extend_schema(tags=["notifications"], request=None, responses=WsTicketSerializer)
    def post(self, request):
        ticket, expires_in = issue_ticket(str(request.user.id), str(request.company.id))
        # ЭҲТИЁТ: ticket ҳеҷ гоҳ log нашавад — танҳо дар ҷавоб бармегардад.
        return Response({"ticket": ticket, "expires_in": expires_in})


class NotificationPreferenceView(APIView):
    permission_classes = [HasPermission]
    required_permissions = {"GET": "notification.view", "PATCH": "notification.manage_preferences"}

    def get_required_permission(self, request):
        # HEAD must enforce the same permission as GET (DRF routes HEAD->get).
        method = "GET" if request.method == "HEAD" else request.method
        return self.required_permissions.get(method)

    @extend_schema(tags=["notifications"], responses=NotificationPreferenceSerializer(many=True))
    def get(self, request):
        prefs = NotificationPreference.objects.filter(user=request.user, company=request.company)
        return Response({"results": NotificationPreferenceSerializer(prefs, many=True).data})

    @extend_schema(
        tags=["notifications"],
        request=PreferenceUpsertSerializer,
        responses=NotificationPreferenceSerializer,
    )
    def patch(self, request):
        data = PreferenceUpsertSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        pref, _ = NotificationPreference.objects.update_or_create(
            user=request.user,
            company=request.company,
            event_type=data.validated_data["event_type"],
            defaults={
                "in_app_enabled": data.validated_data["in_app_enabled"],
                "email_enabled": data.validated_data["email_enabled"],
                "sms_enabled": data.validated_data["sms_enabled"],
            },
        )
        return Response(NotificationPreferenceSerializer(pref).data)
