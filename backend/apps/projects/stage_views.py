from __future__ import annotations

from typing import cast

from django.contrib.auth import get_user_model
from rest_framework import serializers, viewsets

from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.serializers import ProjectScopedPrimaryKeyRelatedField

from .models import ConstructionStage, Project
from .serializers import ConstructionStageSerializer


class ConstructionStageWriteSerializer(ConstructionStageSerializer):
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    # Without an explicit queryset this is User.objects.all() — any user id in
    # the platform would validate (cross-tenant assignment + existence oracle).
    responsible_user = serializers.PrimaryKeyRelatedField(
        queryset=get_user_model().objects.none(), required=False, allow_null=True
    )

    class Meta(ConstructionStageSerializer.Meta):
        pass

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        company = getattr(request, "company", None) if request else None
        if company is not None:
            from apps.memberships.models import Membership

            # ``queryset`` танҳо дар relational field вуҷуд дорад — эълони
            # base-и DRF онро намедонад, бинобар ин навъ ошкоро гуфта мешавад.
            field = cast(serializers.PrimaryKeyRelatedField, self.fields["responsible_user"])
            field.queryset = get_user_model().objects.filter(
                id__in=Membership.objects.filter(
                    company=company, status=Membership.Status.ACTIVE
                ).values("user_id")
            )


class ConstructionStageViewSet(
    ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    #: Доираи лоиҳа. ``ConstructionStage.project`` FK-и ҲАТМист (``CASCADE``,
    #: бе ``null=True``) — марҳилаи бе лоиҳа вуҷуд надорад, аз ин рӯ
    #: ``nullable`` гузошта намешавад.
    project_scope_field = "project_id"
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
