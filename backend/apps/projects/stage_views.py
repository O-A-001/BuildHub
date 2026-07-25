from __future__ import annotations

from rest_framework import viewsets

from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.serializers import TenantPrimaryKeyRelatedField

from .models import ConstructionStage, Project
from .serializers import ConstructionStageSerializer


class ConstructionStageWriteSerializer(ConstructionStageSerializer):
    project = TenantPrimaryKeyRelatedField(Project)

    class Meta(ConstructionStageSerializer.Meta):
        pass


class ConstructionStageViewSet(InventoryViewSetMixin, viewsets.ModelViewSet):
    audit_entity = "construction_stage"
    queryset = ConstructionStage.objects.select_related("project").all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "project.view",
        "retrieve": "project.view",
        "create": "project.update",
        "update": "project.update",
        "partial_update": "project.update",
        "destroy": "project.update",
    }
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["project", "status"]
    ordering_fields = ["sequence", "created_at"]
    ordering = ["project", "sequence"]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return ConstructionStageWriteSerializer
        return ConstructionStageSerializer

    def perform_destroy(self, instance):
        instance.soft_delete(by=self.request.user)
        self._record("archived", instance, severity="warning")
