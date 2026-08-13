"""View-ҳои портфели лоиҳаҳо ва бекоркунии саломатӣ (Phase 10.2, §138).

Ҳамон қоидаи ``views_foundation``: ҳар viewset калиди ``"default"``-и
ПӮШИДА дорад (``executive.__unmapped_action__``), то action-и ба
``required_permissions`` илованашуда кушода намонад.

Хониш ``executive.view_portfolio``, навиштан ``executive.manage_portfolio``.
Ду коди ҷудо, зеро дидани таркиби портфел кори ҳаррӯзаи ҳар роҳбар аст,
таҳрири он бошад қарори маъмурӣ.
"""

from __future__ import annotations

from typing import ClassVar

from django.db import transaction
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.request import Request
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.permissions.services import authz
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_portfolio
from .models_portfolio import ProjectHealthOverride, ProjectPortfolio
from .serializers_portfolio import (
    HealthOverrideEnvelopeSerializer,
    HealthOverrideWriteSerializer,
    PortfolioProjectWriteSerializer,
    PortfolioSerializer,
    PortfolioWriteSerializer,
    ProjectHealthOverrideSerializer,
)

__all__ = ["ExecutivePortfolioViewSet", "ProjectHealthOverrideView"]

EXECUTIVE_TAG = "executive"
VIEW_PORTFOLIO = "executive.view_portfolio"
MANAGE_PORTFOLIO = "executive.manage_portfolio"
_PERMISSION_DENY_ALL = "executive.__unmapped_action__"


def _scope(request):
    """Scope-и лоиҳа + дарвозаи ``executive.view`` дар як сатр."""
    return authz.accessible_project_ids(request.membership)


def _project_or_404(request, raw_id):
    """Лоиҳаи ширкат бо санҷиши scope. Берун аз scope → 404 (на 403)."""
    from apps.projects.models import Project

    project = Project.objects.for_company(request.company).filter(pk=raw_id).first()
    if project is None:
        raise err.ExecutiveProjectNotFound(details={"project": str(raw_id)})
    allowed = _scope(request)
    if allowed is not None and project.pk not in set(allowed):
        raise err.ExecutiveProjectNotFound(details={"project": str(raw_id)})
    return project


class ExecutivePortfolioViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и портфел + идоракунии таркиб.

    ``ModelViewSet``-и оддӣ НЕСТ: ``create``/``update`` ба
    ``services_portfolio`` мераванд, зеро се дарвозаи домен (tenant-и мудир,
    такрори код, эҳёи сатри нарм ҳазфшуда) набояд дар serializer пароканда
    шаванд.
    """

    queryset = ProjectPortfolio.objects.all()
    serializer_class = PortfolioSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ["status"]
    search_fields = ["name", "code"]
    ordering_fields = ["sort_order", "code", "name", "created_at"]
    ordering = ["sort_order", "code"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PORTFOLIO,
        "retrieve": VIEW_PORTFOLIO,
        "create": MANAGE_PORTFOLIO,
        "update": MANAGE_PORTFOLIO,
        "partial_update": MANAGE_PORTFOLIO,
        "destroy": MANAGE_PORTFOLIO,
        "add_project": MANAGE_PORTFOLIO,
        "remove_project": MANAGE_PORTFOLIO,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_context(self):  # type: ignore[override]
        context = super().get_serializer_context()
        # Scope ЯК бор ҳал мешавад ва ба serializer дода мешавад — вагарна
        # ҳар сатри рӯйхат ``accessible_project_ids``-и худро мезад.
        context["scope_ids"] = _scope(self.request)
        return context

    def _instance(self) -> ProjectPortfolio:
        row = self.get_queryset().filter(pk=self.kwargs["pk"]).first()
        if row is None:
            raise err.ExecutivePortfolioNotFound(details={"portfolio": str(self.kwargs["pk"])})
        return row

    def _manager(self, raw_id):
        if raw_id is None:
            return None
        from apps.accounts.models import User

        user = User.objects.filter(pk=raw_id).first()
        if user is None:
            raise err.PortfolioMembershipInvalid(details={"manager": str(raw_id)})
        return user

    # --- CRUD -----------------------------------------------------------------
    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: PortfolioSerializer(many=True)})
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: PortfolioSerializer})
    def retrieve(self, request, *args, **kwargs):
        return Response(self.get_serializer(self._instance()).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=PortfolioWriteSerializer,
        responses={201: PortfolioSerializer},
    )
    def create(self, request, *args, **kwargs):
        write = PortfolioWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        data.pop("expected_version", None)
        portfolio = services_portfolio.create_portfolio(
            company=request.company,
            actor=request.user,
            membership=request.membership,
            request=request,
            manager=self._manager(data.pop("manager", None)),
            **data,
        )
        return Response(self.get_serializer(portfolio).data, status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=PortfolioWriteSerializer,
        responses={200: PortfolioSerializer},
    )
    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        write = PortfolioWriteSerializer(data=request.data, partial=partial)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        expected = data.pop("expected_version", None)
        with transaction.atomic():
            portfolio = self._instance()
            _check_version(portfolio, expected)
            if "manager" in data:
                data["manager"] = self._manager(data["manager"])
            portfolio = services_portfolio.update_portfolio(
                portfolio=portfolio,
                actor=request.user,
                membership=request.membership,
                request=request,
                **data,
            )
        return Response(self.get_serializer(portfolio).data)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, partial=True, **kwargs)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        with transaction.atomic():
            portfolio = self._instance()
            portfolio.soft_delete(by=request.user)
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- таркиб ---------------------------------------------------------------
    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=PortfolioProjectWriteSerializer,
        responses={201: PortfolioSerializer},
    )
    @action(detail=True, methods=["post"], url_path="projects")
    def add_project(self, request: Request, pk=None):
        write = PortfolioProjectWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        portfolio = self._instance()
        project = _project_or_404(request, write.validated_data["project"])
        services_portfolio.add_project(
            portfolio=portfolio,
            project=project,
            actor=request.user,
            membership=request.membership,
            note=write.validated_data.get("note", ""),
            request=request,
        )
        return Response(self.get_serializer(portfolio).data, status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        parameters=[OpenApiParameter("project_id", str, location=OpenApiParameter.PATH)],
        responses={204: None},
    )
    @action(detail=True, methods=["delete"], url_path=r"projects/(?P<project_id>[^/.]+)")
    def remove_project(self, request: Request, pk=None, project_id=None):
        portfolio = self._instance()
        project = _project_or_404(request, project_id)
        services_portfolio.remove_project(
            portfolio=portfolio,
            project=project,
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(status=http_status.HTTP_204_NO_CONTENT)


def _check_version(instance, expected) -> None:
    """Қулфи оптимистӣ — версияи кӯҳна → ``EXECUTIVE_STALE_VERSION`` (409)."""
    if expected is not None and int(expected) != instance.row_version:
        raise err.ExecutiveStaleVersion(
            details={"expected": int(expected), "actual": instance.row_version}
        )


class ProjectHealthOverrideView(viewsets.ViewSet):
    """``GET``/``PUT``/``DELETE /executive/projects/{project_id}/health-override/``.

    Бекоркунии дастӣ ҳолати СИСТЕМАВИРО пинҳон намекунад — ниг.
    ``services_health.project_health``. Ин ҷо танҳо сатри танзимот идора
    мешавад.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    required_permissions: ClassVar[dict[str, str]] = {
        "retrieve": "executive.view",
        "update": "executive.manage_risks",
        "destroy": "executive.manage_risks",
        "default": _PERMISSION_DENY_ALL,
    }

    def _row(self, request, project) -> ProjectHealthOverride | None:
        return (
            ProjectHealthOverride.objects.for_company(request.company)
            .filter(project=project)
            .first()
        )

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: HealthOverrideEnvelopeSerializer})
    def retrieve(self, request: Request, project_id=None) -> Response:
        """Ҷавоб ҳамеша ЛИФОФА аст: ``{"override": null}`` ё ``{"override": {...}}``.

        Ҷисми ``null``-и холӣ ҳамчун ``Content-Type``-и нодуруст бармегашт ва
        мизоҷи JSON онро хонда наметавонист; лифофа қарордодро устувор
        мекунад ва майдонҳои иловагии оянда ҷой мегиранд.
        """
        project = _project_or_404(request, project_id)
        row = self._row(request, project)
        return Response(
            {"override": None if row is None else ProjectHealthOverrideSerializer(row).data}
        )

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=HealthOverrideWriteSerializer,
        responses={200: HealthOverrideEnvelopeSerializer},
    )
    def update(self, request: Request, project_id=None) -> Response:
        write = HealthOverrideWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        expected = data.pop("expected_version", None)
        project = _project_or_404(request, project_id)
        with transaction.atomic():
            row = self._row(request, project)
            if row is None:
                row = ProjectHealthOverride.objects.create(
                    company=request.company,
                    project=project,
                    set_by=request.user,
                    created_by=request.user,
                    updated_by=request.user,
                    **data,
                )
            else:
                _check_version(row, expected)
                for key, value in data.items():
                    setattr(row, key, value)
                # ``request.user`` навъи ``User | AnonymousUser`` дорад;
                # ``HasPermission`` аллакай кафолат медиҳад, ки корбар
                # аутентификатсияшуда аст.
                row.set_by = request.user  # type: ignore[assignment]
                row.updated_by = request.user  # type: ignore[assignment]
                row.row_version += 1
                row.save()
        return Response({"override": ProjectHealthOverrideSerializer(row).data})

    @extend_schema(tags=[EXECUTIVE_TAG], responses={204: None})
    def destroy(self, request: Request, project_id=None) -> Response:
        project = _project_or_404(request, project_id)
        row = self._row(request, project)
        if row is not None:
            row.soft_delete(by=request.user)
        return Response(status=http_status.HTTP_204_NO_CONTENT)
