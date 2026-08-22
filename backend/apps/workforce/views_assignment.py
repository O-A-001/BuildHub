"""API-и 8.4: таъиноти корманд/даста ва roster-и лоиҳа.

Се қоидаи ҳатмии viewset-ҳои лоиҳа (ҳамон услуби 8.1–8.3):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update`` меравад.**
3. **DELETE = soft-delete бо version.**

*** ЧАРО PATCH БАЪДИ SAVE РЕ-ВАЛИДАТСИЯ МЕШАВАД ***

Навсозии таъиноти ФАЪОЛ метавонист allocation-ро аз 50 ба 90 бардорад ва
қоидаи иқтидорро давр занад. Барои ҳамин update аввал дар дохили transaction
менависад, баъд ``revalidate_assignment_update`` ҳолати навро месанҷад —
хато transaction-ро пурра бармегардонад, як байти нодуруст ҳам намемонад.

*** ROSTER ***

``GET /workforce/projects/<project_id>/roster/`` — APIView, на ViewSet:
захира надорад (на pk-и худ, на create). Роҳи СОБИТ аст ва дар ``urls.py``
ҲАТМАН пеш аз ``router.urls`` меистад (доми DefaultRouter-pk-и Phase 4/5).
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_assignment
from .models_assignment import AssignmentStatus, TeamAssignment, WorkerAssignment
from .scope import require_project_in_scope
from .serializers_assignment import (
    AssignmentTransitionSerializer,
    TeamAssignmentSerializer,
    TeamAssignmentWriteSerializer,
    WorkerAssignmentSerializer,
    WorkerAssignmentWriteSerializer,
)
from .views_worker import _PERMISSION_DENY_ALL, VIEW_PERMISSION

ASSIGN_PERMISSION = "workforce.assign"


class WorkerAssignmentViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Таъиноти корманд: CRUD + гузаришҳо (матритса дар service)."""

    #: Таъиноти корманд ба лоиҳа — маҳз ҳамон ҷадвале, ки доираро месозад;
    #: ``project`` майдони ҳатмист.
    project_scope_field = "project_id"
    queryset = WorkerAssignment.objects.select_related(
        "worker", "project", "building", "wbs_node", "task", "location", "trade", "supervisor"
    ).all()
    serializer_class = WorkerAssignmentSerializer
    detail_serializer_class = WorkerAssignmentSerializer
    audit_entity = services_assignment.WORKER_ASSIGNMENT_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "worker", "project", "building", "task", "trade", "supervisor"]
    search_fields: list[str] = []
    ordering_fields = ["start_date", "end_date", "status", "created_at"]
    ordering = ["-start_date", "-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": ASSIGN_PERMISSION,
        "update": ASSIGN_PERMISSION,
        "partial_update": ASSIGN_PERMISSION,
        "destroy": ASSIGN_PERMISSION,
        "activate": ASSIGN_PERMISSION,
        "pause": ASSIGN_PERMISSION,
        "resume": ASSIGN_PERMISSION,
        "complete": ASSIGN_PERMISSION,
        "cancel": ASSIGN_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return WorkerAssignmentWriteSerializer
        return WorkerAssignmentSerializer

    @extend_schema(
        tags=["workforce-assignments"],
        request=WorkerAssignmentWriteSerializer,
        responses=WorkerAssignmentSerializer,
    )
    @idempotent("worker_assignment_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        assignment = services_assignment.create_worker_assignment(
            request.company,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        rendered = json_safe(self._render(assignment))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def update(self, request, *args, **kwargs):
        """PATCH бо қулф + ре-валидатсияи қоидаҳо (ниг. шарҳи модул)."""
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            kwargs_save = self._actor_kwargs(creating=False)
            kwargs_save["row_version"] = instance.row_version + 1
            updated = write.save(**kwargs_save)
            # Хато ин ҷо тамоми transaction-ро бармегардонад.
            services_assignment.revalidate_assignment_update(updated)
            self._record("updated", updated, new={"fields": sorted(write.validated_data.keys())})
            data = json_safe(self._render(updated))
        return Response(data)

    @extend_schema(tags=["workforce-assignments"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            # Таъиноти зинда бо task набояд сатри construction-ро дарбеҳ монад.
            if instance.status in {AssignmentStatus.ACTIVE, AssignmentStatus.PAUSED}:
                services_assignment.unsync_task_assignee(instance, actor=request.user)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- гузаришҳои ҳолат -----------------------------------------------------
    def _transition(self, request, new_status: str):
        payload = AssignmentTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            assignment = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            services_assignment.worker_assignment_transition(
                assignment,
                new_status,
                membership=request.membership,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(assignment)))

    @extend_schema(
        tags=["workforce-assignments"],
        request=AssignmentTransitionSerializer,
        responses=WorkerAssignmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        return self._transition(request, AssignmentStatus.ACTIVE)

    @extend_schema(
        tags=["workforce-assignments"],
        request=AssignmentTransitionSerializer,
        responses=WorkerAssignmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def pause(self, request, pk=None):
        return self._transition(request, AssignmentStatus.PAUSED)

    @extend_schema(
        tags=["workforce-assignments"],
        request=AssignmentTransitionSerializer,
        responses=WorkerAssignmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def resume(self, request, pk=None):
        return self._transition(request, AssignmentStatus.ACTIVE)

    @extend_schema(
        tags=["workforce-assignments"],
        request=AssignmentTransitionSerializer,
        responses=WorkerAssignmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        return self._transition(request, AssignmentStatus.COMPLETED)

    @extend_schema(
        tags=["workforce-assignments"],
        request=AssignmentTransitionSerializer,
        responses=WorkerAssignmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, AssignmentStatus.CANCELLED)


class TeamAssignmentViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Таъиноти даста: CRUD + activate/complete/cancel.

    ``activate`` барои ҳар узви фаъол WorkerAssignment месозад ва
    ``members_snapshot`` сабт мекунад (ниг. ``services_assignment``).
    """

    #: Таъиноти ДАСТА ба лоиҳа — ``project`` ҳатмист.
    project_scope_field = "project_id"
    queryset = TeamAssignment.objects.select_related(
        "team", "project", "building", "wbs_node", "task"
    ).all()
    serializer_class = TeamAssignmentSerializer
    detail_serializer_class = TeamAssignmentSerializer
    audit_entity = services_assignment.TEAM_ASSIGNMENT_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "team", "project", "building", "task"]
    search_fields: list[str] = []
    ordering_fields = ["start_date", "end_date", "status", "created_at"]
    ordering = ["-start_date", "-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": ASSIGN_PERMISSION,
        "update": ASSIGN_PERMISSION,
        "partial_update": ASSIGN_PERMISSION,
        "destroy": ASSIGN_PERMISSION,
        "activate": ASSIGN_PERMISSION,
        "complete": ASSIGN_PERMISSION,
        "cancel": ASSIGN_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return TeamAssignmentWriteSerializer
        return TeamAssignmentSerializer

    @extend_schema(
        tags=["workforce-assignments"],
        request=TeamAssignmentWriteSerializer,
        responses=TeamAssignmentSerializer,
    )
    @idempotent("team_assignment_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        assignment = services_assignment.create_team_assignment(
            request.company,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        rendered = json_safe(self._render(assignment))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def update(self, request, *args, **kwargs):
        """PATCH бо қулф + ре-валидатсияи ҳадафҳо/санаҳо дар transaction."""
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            kwargs_save = self._actor_kwargs(creating=False)
            kwargs_save["row_version"] = instance.row_version + 1
            updated = write.save(**kwargs_save)
            services_assignment.ensure_targets_same_project(
                updated.project,
                building=updated.building,
                wbs_node=updated.wbs_node,
                task=updated.task,
            )
            services_assignment.ensure_dates_valid(updated.start_date, updated.end_date)
            self._record("updated", updated, new={"fields": sorted(write.validated_data.keys())})
            data = json_safe(self._render(updated))
        return Response(data)

    @extend_schema(tags=["workforce-assignments"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- гузаришҳои ҳолат -----------------------------------------------------
    @extend_schema(
        tags=["workforce-assignments"],
        request=AssignmentTransitionSerializer,
        responses=TeamAssignmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        payload = AssignmentTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            assignment = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            services_assignment.activate_team_assignment(
                assignment, membership=request.membership, request=request
            )
        return Response(json_safe(self._render(assignment)))

    def _transition(self, request, new_status: str):
        payload = AssignmentTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            assignment = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            services_assignment.team_assignment_transition(
                assignment,
                new_status,
                membership=request.membership,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(assignment)))

    @extend_schema(
        tags=["workforce-assignments"],
        request=AssignmentTransitionSerializer,
        responses=TeamAssignmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        return self._transition(request, AssignmentStatus.COMPLETED)

    @extend_schema(
        tags=["workforce-assignments"],
        request=AssignmentTransitionSerializer,
        responses=TeamAssignmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, AssignmentStatus.CANCELLED)


class ProjectRosterView(APIView):
    """``GET /workforce/projects/<project_id>/roster/`` — ҳайати фаъоли лоиҳа.

    Таъиноти ФАЪОЛИ корманд ва даста бо worker/trade/иқтидор. ID-и лоиҳаи
    бегона/носанҷида 404 мегирад (tenant isolation), на рӯйхати холии
    гумроҳкунанда.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = VIEW_PERMISSION

    @extend_schema(tags=["workforce-assignments"], responses={200: WorkerAssignmentSerializer})
    def get(self, request, project_id):
        project = Project.objects.for_company(request.company).filter(pk=project_id).first()
        if project is None:
            raise err.NotFound("Лоиҳа ёфт нашуд.", details={"project_id": str(project_id)})
        # Лоиҳа аз URL меояд — ``get_queryset`` ин ҷо вуҷуд надорад. Ҳайати
        # лоиҳа рӯйхати номи коргарон аст, яъне PII: бе ин сатр муҳандиси
        # лоиҳаи А ҳайати пурраи лоиҳаи Б-ро мехонд.
        require_project_in_scope(request, project)
        context = {"request": request}
        worker_rows = (
            WorkerAssignment.objects.for_company(request.company)
            .filter(project=project, status=AssignmentStatus.ACTIVE)
            # ҳамон сабаб: `WorkerAssignmentSerializer` низ `project_name` дорад.
            .select_related("worker", "trade", "supervisor", "project")
            .order_by("worker__worker_number", "pk")
        )
        team_rows = (
            TeamAssignment.objects.for_company(request.company)
            .filter(project=project, status=AssignmentStatus.ACTIVE)
            # `project` низ: `TeamAssignmentSerializer` `project_name` дорад ва
            # бе ин ҳар сатр як дархости иловагӣ мезад.
            .select_related("team", "project")
            .order_by("team__code", "pk")
        )
        return Response(
            json_safe(
                {
                    "project_id": str(project.pk),
                    "workers": WorkerAssignmentSerializer(
                        worker_rows, many=True, context=context
                    ).data,
                    "teams": TeamAssignmentSerializer(team_rows, many=True, context=context).data,
                }
            )
        )
