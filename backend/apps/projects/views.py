from __future__ import annotations

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.permissions.services import authz
from apps.public_site import services as public_site_services
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.limit_registry import Limit

from . import public_services, services
from .models import Project
from .public_serializers import (
    ExpectedVersionSerializer,
    ProjectPreviewResponseSerializer,
    ProjectPublicProfileSerializer,
    ProjectPublicProfileUpdateSerializer,
)
from .serializers import (
    ProjectChangeStatusSerializer,
    ProjectListSerializer,
    ProjectSerializer,
    ProjectWriteSerializer,
)


class ProjectViewSet(ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Реестри лоиҳаҳо — САРЧАШМАИ доираи ҳамаи доменҳои дигар.

    *** ЧАРО МАҲЗ ИН ҶО ``project_scope_field = "id"`` ***

    Дар ҳамаи ҷадвалҳои дигар роҳ ба лоиҳа FK аст (``project_id``,
    ``building__project_id``). Дар ҷадвали ХУДИ лоиҳа роҳ калиди ибтидоист.
    Бе ин сатр мудири лоиҳае, ки МАҲЗ ба як лоиҳа таъин шудааст, дар
    ``/projects/`` ҳамаи лоиҳаҳои ширкатро мегирифт ва бо ҳар ``?project=``-и
    домени дигар ном ва рамзи лоиҳаи бегонаро мехонд — яъне тамоми қабати
    доира дар як endpoint кушода мемонд.

    ``nullable`` ГУЗОШТА НАМЕШАВАД: «лоиҳаи бе лоиҳа» вуҷуд надорад.
    """

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "id"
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
        # Гузариш ҳамон дараҷаи `update`-ро мехоҳад; гузаришҳои хатарнок
        # (бекоркунӣ) дар `services` иҷозати иловагиро талаб мекунанд.
        "change_status": "project.update",
        "archive": "project.archive",
        "restore": "project.restore",
        "summary": "project.view",
        "public_profile": "projects.public_view_config",
        "public_preview": "projects.public_preview",
        "public_publish": "projects.public_publish",
        "public_unpublish": "projects.public_publish",
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_fields = ["status", "project_type", "city", "is_active"]
    search_fields = ["name", "code", "address"]
    ordering_fields = ["name", "code", "created_at", "updated_at", "status"]
    ordering = ["name"]

    def get_required_permission(self, request):
        if self.action == "public_profile" and request.method == "PATCH":
            return "projects.public_manage"
        return self.required_permissions.get(self.action)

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

    def perform_create(self, serializer):
        """Ҳадди ``projects``-и план — банди ҷой дар ҳамон транзаксия.

        ``consume_slot`` ва худи ``INSERT`` бояд дар ЯК транзаксия бошанд:
        қулфи обуна то охири ҳамон транзаксия нигоҳ дошта мешавад, бинобар ин
        ду дархости ҳамзамон дар ҳадди 1 навбат мегиранд ва дуюмаш лоиҳаи
        аввалро аллакай мебинад → 409. Санҷиш дар ``create()`` (берун аз
        транзаксия) ҳарду-ро мегузаронд.
        """
        with transaction.atomic():
            entitlements.consume_slot(self.request.company, Limit.PROJECTS)
            super().perform_create(serializer)

    def _has_permission(self, code: str) -> bool:
        return authz.has_permission(self.request.membership, code)

    @extend_schema(
        tags=["projects"], request=ProjectChangeStatusSerializer, responses=ProjectSerializer
    )
    @action(detail=True, methods=["post"], url_path="change-status")
    def change_status(self, request, pk=None):
        """Ҳолати лоиҳаро тағйир медиҳад (version ҳатмӣ, қулф дар service).

        Ин ягона роҳи навиштани `status` аст: `PATCH {"status": …}` ошкоро
        рад мешавад (ниг. `services.assert_status_not_in_payload`).
        """
        project = self.get_object()
        payload = ProjectChangeStatusSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        before = {"status": project.status}
        project = services.change_project_status(
            project,
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            has_permission=self._has_permission,
        )
        self._record(
            "status_changed",
            project,
            old=before,
            new={"status": project.status},
            severity="notice",
            reason=payload.validated_data.get("reason", ""),
        )
        return Response(ProjectSerializer(project).data)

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

    @extend_schema(
        tags=["projects-public-config"],
        methods=["GET"],
        responses=ProjectPublicProfileSerializer,
    )
    @extend_schema(
        tags=["projects-public-config"],
        methods=["PATCH"],
        request=ProjectPublicProfileUpdateSerializer,
        responses=ProjectPublicProfileSerializer,
    )
    @action(detail=True, methods=["get", "patch"], url_path="public-profile")
    def public_profile(self, request, pk=None):
        project = self.get_object()
        profile = public_services.ensure_profile(project)
        if request.method == "PATCH":
            serializer = ProjectPublicProfileUpdateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            fields = set(serializer.validated_data)
            if fields & {"cover_image", "hero_image", "og_image", "gallery"}:
                authz.require_permission(request.membership, "projects.public_media_manage")
            if "documents" in fields:
                authz.require_permission(request.membership, "projects.public_document_manage")
            profile = public_services.update_profile(
                profile,
                dict(serializer.validated_data),
                actor=request.user,
                request=request,
            )
        data = public_services.internal_payload(profile)
        return Response(ProjectPublicProfileSerializer(data).data)

    @extend_schema(
        tags=["projects-public-config"],
        request=None,
        responses=ProjectPreviewResponseSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public-profile/preview")
    def public_preview(self, request, pk=None):
        project = self.get_object()
        profile = public_services.ensure_profile(project)
        token, expires_in = public_services.issue_preview_token(
            profile, actor=request.user, request=request
        )
        site = public_site_services.ensure_site_settings(request.company)
        locale = site.default_locale
        path_slug = site.path_slug
        prefix = f"/c/{path_slug}" if path_slug else ""
        data = {
            "token": token,
            "expires_in": expires_in,
            "url": (f"{prefix}/{locale}/projects/{profile.public_slug}" f"?preview_token={token}"),
        }
        return Response(ProjectPreviewResponseSerializer(data).data)

    @extend_schema(
        tags=["projects-public-config"],
        request=ExpectedVersionSerializer,
        responses=ProjectPublicProfileSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public-profile/publish")
    def public_publish(self, request, pk=None):
        serializer = ExpectedVersionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = public_services.ensure_profile(self.get_object())
        profile = public_services.publish_profile(
            profile,
            expected_version=serializer.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(
            ProjectPublicProfileSerializer(public_services.internal_payload(profile)).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(
        tags=["projects-public-config"],
        request=ExpectedVersionSerializer,
        responses=ProjectPublicProfileSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public-profile/unpublish")
    def public_unpublish(self, request, pk=None):
        serializer = ExpectedVersionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = public_services.ensure_profile(self.get_object())
        profile = public_services.unpublish_profile(
            profile,
            expected_version=serializer.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(
            ProjectPublicProfileSerializer(public_services.internal_payload(profile)).data
        )
