from __future__ import annotations

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import filters
from rest_framework.generics import ListAPIView

from apps.audit import services as audit
from apps.common.permissions_drf import HasPermission

from .models import AuditEvent
from .serializers import AuditEventSerializer


class AuditEventListView(ListAPIView):
    """Read-only, company-scoped audit log. There is no create/update/delete."""

    serializer_class = AuditEventSerializer
    permission_classes = [HasPermission]
    required_permission = "audit.view"
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ["action", "category", "entity_type", "severity", "actor"]
    ordering_fields = ["occurred_at"]
    ordering = ["-occurred_at"]

    def get_queryset(self):
        # Ҳангоми тавлиди схема drf-spectacular view-ро бе request-и воқеӣ
        # эҷод мекунад, бинобар ин ``request.company`` вуҷуд надорад. Дар ин
        # ҳолат queryset-и холии ҳамон модел бармегардонем — рафтори runtime
        # тағйир намеёбад, зеро парчам танҳо ҳангоми introspection гузошта
        # мешавад.
        if getattr(self, "swagger_fake_view", False):
            return AuditEvent.objects.none()
        return AuditEvent.objects.filter(company=self.request.company)

    @extend_schema(tags=["audit"])
    def get(self, request, *args, **kwargs):
        # Viewing the audit log is itself an audited action.
        audit.record(
            "audit.viewed",
            company=request.company,
            actor=request.user,
            membership=request.membership,
            entity_type="audit",
            request=request,
        )
        return super().get(request, *args, **kwargs)
