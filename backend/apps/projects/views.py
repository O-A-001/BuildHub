from __future__ import annotations

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.permissions_drf import HasPermission

from .models import Project
from .serializers import ProjectListSerializer, ProjectSerializer, ProjectWriteSerializer


class ProjectViewSet(InventoryViewSetMixin, viewsets.ModelViewSet):
    audit_entity = "project"
    detail_serializer_class = ProjectSerializer
    queryset = Project.objects.all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "project.view",
        "retrieve": "project.view",
        "create": "project.create",
        "update": "project.update",
        "partial_update": "project.update",
        "archive": "project.archive",
        "restore": "project.restore",
        "summary": "project.view",
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_fields = ["status", "project_type", "city", "is_active"]
    search_fields = ["name", "code", "address"]
    ordering_fields = ["name", "code", "created_at", "updated_at", "status"]
    ordering = ["name"]

    def get_queryset(self):
        qs = (
            super()
            .get_queryset()
            .annotate(
                buildings_count=Count("buildings", filter=Q(buildings__deleted_at__isnull=True))
            )
        )
        include_archived = str(self.request.query_params.get("include_archived", "")).lower() in (
            "1",
            "true",
            "yes",
        )
        if not include_archived and self.action in ("list",):
            qs = qs.exclude(status=Project.Status.ARCHIVED)
        return qs

    def get_serializer_class(self):
        if self.action == "list":
            return ProjectListSerializer
        if self.action in ("create", "update", "partial_update"):
            return ProjectWriteSerializer
        return ProjectSerializer

    @extend_schema(tags=["projects"], request=None, responses=ProjectSerializer)
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Лоиҳаро ба бойгонӣ мебарад — version ҳатмӣ ва сатр қулф мешавад."""
        expected = self.get_expected_version()
        # ``select_for_update`` берун аз transaction дар PostgreSQL хатои
        # ``TransactionManagementError`` медиҳад (дар тестҳо дида намешавад,
        # зеро pytest ҳар тестро худаш дар transaction мепечонад).
        with transaction.atomic():
            project = self.locked_instance(expected_version=expected)

            project.status = Project.Status.ARCHIVED
            project.archived_at = timezone.now()
            project.is_active = False
            project.updated_by = request.user
            project.row_version += 1
            project.save(
                update_fields=[
                    "status",
                    "archived_at",
                    "is_active",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
        self._record("archived", project, severity="warning")
        return Response(ProjectSerializer(project).data)

    @extend_schema(tags=["projects"], request=None, responses=ProjectSerializer)
    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        """Лоиҳаро аз бойгонӣ бармегардонад — version ҳатмист."""
        expected = self.get_expected_version()
        with transaction.atomic():
            project = self.locked_instance(expected_version=expected)
            project.status = Project.Status.DRAFT
            project.archived_at = None
            project.is_active = True
            project.updated_by = request.user
            project.row_version += 1
            project.save(
                update_fields=[
                    "status",
                    "archived_at",
                    "is_active",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
        self._record("restored", project, severity="notice")
        return Response(ProjectSerializer(project).data)

    @extend_schema(tags=["projects"])
    @action(detail=True, methods=["get"])
    def summary(self, request, pk=None):
        project = self.get_object()
        from apps.properties.models import Building

        b_qs = Building.objects.for_company(request.company).filter(project=project)
        return Response(
            {
                "project_id": str(project.id),
                "name": project.name,
                "status": project.status,
                "currency": project.currency,
                "buildings": b_qs.count(),
            }
        )
