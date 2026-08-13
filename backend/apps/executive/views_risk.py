"""API-и феҳристи хатар (Phase 10.5).

Ҳамон қоидаи ``views_foundation``/``views_portfolio``: ҳар viewset калиди
``"default"``-и ПӮШИДА дорад (``executive.__unmapped_action__``), то action-и
ба ``required_permissions`` илованашуда кушода намонад.

Хониш ``executive.view``, навиштан ``executive.manage_risks``.

*** ДУ ДАРВОЗАИ ХОНИШ ***

1. **Scope-и лоиҳа.** Хатари лоиҳаи берун аз ``accessible_project_ids``
   умуман дар queryset нест → ҳам дар рӯйхат нест, ҳам бо ID 404 медиҳад
   (на 403: мавҷудияти лоиҳа худаш маълумоти тиҷоратист).
2. **§108 — ``visibility=restricted``.** Бе ``executive.view_sensitive``
   сатр дар queryset нест. Ҳамон 404, бо ҳамон далел.

Ҳарду дар ``get_queryset`` мебошанд, на дар serializer ва на дар ``filter_
queryset``: филтри бехатарӣ бояд дар ЯГОНА ҷои ҳатмии ҳар роҳи хониш бошад.
"""

from __future__ import annotations

from typing import Any, ClassVar

from django.db import transaction
from django.db.models import Count, Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.permissions.services import authz
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_risk
from .models_risk import (
    MITIGATION_OPEN_STATUSES,
    MitigationStatus,
    ProjectRisk,
    RiskCategory,
    RiskVisibility,
)
from .serializers_risk import (
    RiskAssessmentSerializer,
    RiskAssessWriteSerializer,
    RiskCategorySerializer,
    RiskCategoryWriteSerializer,
    RiskMatrixSerializer,
    RiskMitigationSerializer,
    RiskMitigationWriteSerializer,
    RiskReviewSerializer,
    RiskSerializer,
    RiskStatusHistorySerializer,
    RiskTransitionWriteSerializer,
    RiskWriteSerializer,
)

__all__ = [
    "ExecutiveRiskViewSet",
    "RiskCategoryViewSet",
    "RiskMatrixView",
]

EXECUTIVE_TAG = "executive"
VIEW_PERMISSION = "executive.view"
MANAGE_RISKS = "executive.manage_risks"
_PERMISSION_DENY_ALL = "executive.__unmapped_action__"


def _scope(request):
    """Scope-и лоиҳа + дарвозаи ``executive.view`` дар як сатр."""
    return authz.accessible_project_ids(request.membership)


def _check_version(instance, expected) -> None:
    """Қулфи оптимистӣ — версияи кӯҳна → ``EXECUTIVE_STALE_VERSION`` (409)."""
    if expected is not None and int(expected) != instance.row_version:
        raise err.ExecutiveStaleVersion(
            details={"expected": int(expected), "actual": instance.row_version}
        )


def _project_or_404(request, raw_id):
    """Лоиҳаи ширкат бо санҷиши scope. Берун аз scope → 404 (на 403)."""
    if raw_id is None:
        return None
    from apps.projects.models import Project

    project = Project.objects.for_company(request.company).filter(pk=raw_id).first()
    if project is None:
        raise err.ExecutiveProjectNotFound(details={"project": str(raw_id)})
    allowed = _scope(request)
    if allowed is not None and project.pk not in set(allowed):
        raise err.ExecutiveProjectNotFound(details={"project": str(raw_id)})
    return project


def _portfolio_or_404(request, raw_id):
    if raw_id is None:
        return None
    from .models_portfolio import ProjectPortfolio

    row = ProjectPortfolio.objects.for_company(request.company).filter(pk=raw_id).first()
    if row is None:
        raise err.ExecutivePortfolioNotFound(details={"portfolio": str(raw_id)})
    return row


def _member_or_422(request, raw_id):
    """Соҳиби хатар бояд узви ФАЪОЛИ ҳамин ширкат бошад.

    Бе ин санҷиш ҳар ``user_id``-и система ба хатар баста мешуд — роҳи
    оромонаи санҷидани мавҷудияти корбарони ширкатҳои дигар.
    """
    if raw_id is None:
        return None
    from apps.memberships.models import Membership

    row = (
        Membership.objects.filter(
            company=request.company, user_id=raw_id, status=Membership.Status.ACTIVE
        )
        .select_related("user")
        .first()
    )
    if row is None:
        raise err.BusinessRuleViolation(
            "Соҳиби хатар бояд узви фаъоли ҳамин ширкат бошад.",
            details={"owner": str(raw_id)},
        )
    return row.user


# =============================================================================
# 1. Луғати категория
# =============================================================================
class RiskCategoryViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и луғати категорияи хатар (§48).

    ``list`` луғати системавиро LAZILY seed мекунад: ширкати нав ҳеҷ сатр
    надорад ва аввалин экрани хатар холӣ мемонд (ҳамон қарори
    ``crm.ensure_system_deal_stages``).
    """

    queryset = RiskCategory.objects.all()
    serializer_class = RiskCategorySerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ["is_active", "is_system"]
    search_fields = ["code", "name"]
    ordering_fields = ["sort_order", "code", "name"]
    ordering = ["sort_order", "code"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_RISKS,
        "update": MANAGE_RISKS,
        "partial_update": MANAGE_RISKS,
        "destroy": MANAGE_RISKS,
        "default": _PERMISSION_DENY_ALL,
    }

    def _instance(self) -> RiskCategory:
        row = self.get_queryset().filter(pk=self.kwargs["pk"]).first()
        if row is None:
            raise err.RiskNotFound(details={"category": str(self.kwargs["pk"])})
        return row

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: RiskCategorySerializer(many=True)})
    def list(self, request, *args, **kwargs):
        _scope(request)  # дарвозаи ``executive.view``
        services_risk.ensure_system_categories(request.company)
        return super().list(request, *args, **kwargs)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=RiskCategoryWriteSerializer,
        responses={201: RiskCategorySerializer},
    )
    def create(self, request, *args, **kwargs):
        write = RiskCategoryWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        data.pop("expected_version", None)
        if self.get_queryset().filter(code=data["code"]).exists():
            raise err.Conflict(
                "Категория бо чунин код аллакай вуҷуд дорад.", details={"code": data["code"]}
            )
        row = RiskCategory.objects.create(
            company=request.company,
            created_by=request.user,
            updated_by=request.user,
            **data,
        )
        return Response(RiskCategorySerializer(row).data, status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=RiskCategoryWriteSerializer,
        responses={200: RiskCategorySerializer},
    )
    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        write = RiskCategoryWriteSerializer(data=request.data, partial=partial)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        expected = data.pop("expected_version", None)
        with transaction.atomic():
            row = self._instance()
            _check_version(row, expected)
            if row.is_system and "code" in data and data["code"] != row.code:
                # Коди системавӣ қарордоди қоидаҳои худкор аст — ивази он
                # ``suggest_system_risks``-ро хомӯшона мешикаст.
                raise err.BusinessRuleViolation(
                    "Коди категорияи системавӣ иваз намешавад.", details={"code": row.code}
                )
            for key, value in data.items():
                setattr(row, key, value)
            row.updated_by = request.user
            row.row_version += 1
            row.save()
        return Response(RiskCategorySerializer(row).data)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, partial=True, **kwargs)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        row = self._instance()
        if row.is_system:
            raise err.BusinessRuleViolation(
                "Категорияи системавӣ нест карда намешавад.", details={"code": row.code}
            )
        if row.risks.exists():
            # ``PROTECT`` дар база ҳамин корро мекунад, вале бо 500-и хом.
            raise err.Conflict("Категория хатарҳои вобаста дорад.", details={"code": row.code})
        row.soft_delete(by=request.user)
        return Response(status=http_status.HTTP_204_NO_CONTENT)


# =============================================================================
# 2. Феҳристи хатар
# =============================================================================
class ExecutiveRiskViewSet(viewsets.ModelViewSet):
    """CRUD-и хатар + баҳогузорӣ, гузариш, чора, бознигарӣ ва таърих."""

    queryset = ProjectRisk.objects.all()
    serializer_class = RiskSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ["status", "level", "category", "project", "source", "visibility"]
    search_fields = ["title"]
    ordering_fields = ["exposure", "identified_at", "due_date", "created_at"]
    ordering = ["-exposure", "-identified_at"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "reviews": VIEW_PERMISSION,
        "history": VIEW_PERMISSION,
        "assessments": VIEW_PERMISSION,
        "create": MANAGE_RISKS,
        "update": MANAGE_RISKS,
        "partial_update": MANAGE_RISKS,
        "destroy": MANAGE_RISKS,
        "assess": MANAGE_RISKS,
        "transition": MANAGE_RISKS,
        "mitigations": MANAGE_RISKS,
        "mitigation_detail": MANAGE_RISKS,
        "suggest": MANAGE_RISKS,
        "default": _PERMISSION_DENY_ALL,
    }

    # --- queryset -------------------------------------------------------------
    def get_queryset(self):  # type: ignore[override]
        """Ду дарвозаи бехатарӣ — ниг. docstring-и модул."""
        request = self.request
        queryset = services_risk.risk_queryset(
            request.company,
            scope_ids=_scope(request),
            include_restricted=services_risk.can_see_restricted(request.membership),
        )
        return queryset.select_related("category").annotate(
            open_mitigation_count=Count(
                "mitigations",
                filter=Q(mitigations__status__in=MITIGATION_OPEN_STATUSES)
                & Q(mitigations__deleted_at__isnull=True),
                distinct=True,
            )
        )

    def _instance(self) -> ProjectRisk:
        row = self.get_queryset().filter(pk=self.kwargs["pk"]).first()
        if row is None:
            raise err.RiskNotFound(details={"risk": str(self.kwargs["pk"])})
        return row

    # --- CRUD -----------------------------------------------------------------
    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Феҳристи хатар",
        responses={200: RiskSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: RiskSerializer})
    def retrieve(self, request, *args, **kwargs):
        return Response(RiskSerializer(self._instance()).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG], request=RiskWriteSerializer, responses={201: RiskSerializer}
    )
    def create(self, request, *args, **kwargs):
        write = RiskWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        data.pop("expected_version", None)
        risk = services_risk.create_risk(
            company=request.company,
            actor=request.user,
            membership=request.membership,
            request=request,
            title=data["title"],
            description=data.get("description", ""),
            category=services_risk.resolve_category(request.company, data["category_code"]),
            probability=data["probability"],
            impact=data["impact"],
            project=_project_or_404(request, data.get("project")),
            portfolio=_portfolio_or_404(request, data.get("portfolio")),
            owner=_member_or_422(request, data.get("owner")),
            identified_at=data.get("identified_at"),
            review_date=data.get("review_date"),
            due_date=data.get("due_date"),
            visibility=data.get("visibility") or RiskVisibility.NORMAL,
        )
        return Response(RiskSerializer(risk).data, status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=[EXECUTIVE_TAG], request=RiskWriteSerializer, responses={200: RiskSerializer}
    )
    def update(self, request, *args, **kwargs):
        write = RiskWriteSerializer(data=request.data, partial=True)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        expected = data.pop("expected_version", None)
        fields: dict[str, Any] = {}
        for key in ("title", "description", "review_date", "due_date", "visibility"):
            if key in data:
                fields[key] = data[key]
        if "category_code" in data:
            fields["category"] = services_risk.resolve_category(
                request.company, data["category_code"]
            )
        if "owner" in data:
            fields["owner"] = _member_or_422(request, data["owner"])
        if "portfolio" in data:
            fields["portfolio"] = _portfolio_or_404(request, data["portfolio"])
        with transaction.atomic():
            risk = self._instance()
            _check_version(risk, expected)
            # ``probability``/``impact`` аз ин роҳ НАМЕГУЗАРАНД: ҳар тағйири
            # баҳо бояд сатри баҳогузорӣ ва бознигарии худро гирад (§56).
            if "probability" in data or "impact" in data:
                risk = services_risk.assess_risk(
                    risk=risk,
                    probability=data.get("probability", risk.probability),
                    impact=data.get("impact", risk.impact),
                    actor=request.user,
                    membership=request.membership,
                    request=request,
                )
            if fields:
                risk = services_risk.update_risk(
                    risk=risk,
                    actor=request.user,
                    membership=request.membership,
                    request=request,
                    **fields,
                )
        return Response(RiskSerializer(risk).data)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        risk = self._instance()
        risk.soft_delete(by=request.user)
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- баҳогузорӣ ва гузариш -------------------------------------------------
    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Баҳогузории нав (exposure ва level серверӣ ҳисоб мешаванд)",
        request=RiskAssessWriteSerializer,
        responses={200: RiskSerializer},
    )
    @action(detail=True, methods=["post"], url_path="assess")
    def assess(self, request: Request, pk=None):
        write = RiskAssessWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            risk = services_risk.assess_risk(
                risk=self._instance(),
                probability=write.validated_data["probability"],
                impact=write.validated_data["impact"],
                comment=write.validated_data.get("comment", ""),
                actor=request.user,
                membership=request.membership,
                request=request,
            )
        return Response(RiskSerializer(risk).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Гузариши ҳолати хатар (§110)",
        request=RiskTransitionWriteSerializer,
        responses={200: RiskSerializer},
    )
    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request: Request, pk=None):
        write = RiskTransitionWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = write.validated_data
        with transaction.atomic():
            risk = self._instance()
            _check_version(risk, data.get("expected_version"))
            risk = services_risk.transition_risk(
                risk=risk,
                to_status=data["to_status"],
                reason=data.get("reason", ""),
                actor=request.user,
                membership=request.membership,
                request=request,
            )
        return Response(RiskSerializer(risk).data)

    # --- чораҳо ----------------------------------------------------------------
    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=RiskMitigationWriteSerializer,
        responses={200: RiskMitigationSerializer(many=True), 201: RiskMitigationSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="mitigations")
    def mitigations(self, request: Request, pk=None):
        risk = self._instance()
        if request.method == "GET":
            rows = risk.mitigations.all()
            return Response(RiskMitigationSerializer(rows, many=True).data)
        write = RiskMitigationWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        data.pop("expected_version", None)
        row = services_risk.create_mitigation(
            risk=risk,
            actor=request.user,
            membership=request.membership,
            request=request,
            action=data["action"],
            owner=_member_or_422(request, data.get("owner")),
            due_date=data.get("due_date"),
            status=data.get("status") or MitigationStatus.PLANNED,
            progress_percent=data.get("progress_percent", 0),
            note=data.get("note", ""),
        )
        return Response(RiskMitigationSerializer(row).data, status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        parameters=[OpenApiParameter("mitigation_id", str, location=OpenApiParameter.PATH)],
        request=RiskMitigationWriteSerializer,
        responses={200: RiskMitigationSerializer, 204: None},
    )
    @action(
        detail=True,
        methods=["patch", "delete"],
        url_path=r"mitigations/(?P<mitigation_id>[^/.]+)",
    )
    def mitigation_detail(self, request: Request, pk=None, mitigation_id=None):
        risk = self._instance()
        row = risk.mitigations.filter(pk=mitigation_id).first()
        if row is None:
            raise err.RiskNotFound(details={"mitigation": str(mitigation_id)})
        if request.method == "DELETE":
            row.soft_delete(by=request.user)
            return Response(status=http_status.HTTP_204_NO_CONTENT)
        write = RiskMitigationWriteSerializer(data=request.data, partial=True)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        expected = data.pop("expected_version", None)
        if "owner" in data:
            data["owner"] = _member_or_422(request, data["owner"])
        with transaction.atomic():
            _check_version(row, expected)
            row = services_risk.update_mitigation(
                mitigation=row,
                actor=request.user,
                membership=request.membership,
                request=request,
                **data,
            )
        return Response(RiskMitigationSerializer(row).data)

    # --- таърих ---------------------------------------------------------------
    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: RiskReviewSerializer(many=True)})
    @action(detail=True, methods=["get"], url_path="reviews")
    def reviews(self, request: Request, pk=None):
        risk = self._instance()
        return Response(RiskReviewSerializer(risk.reviews.all(), many=True).data)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: RiskAssessmentSerializer(many=True)})
    @action(detail=True, methods=["get"], url_path="assessments")
    def assessments(self, request: Request, pk=None):
        risk = self._instance()
        return Response(RiskAssessmentSerializer(risk.assessments.all(), many=True).data)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: RiskStatusHistorySerializer(many=True)})
    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request: Request, pk=None):
        risk = self._instance()
        return Response(RiskStatusHistorySerializer(risk.status_history.all(), many=True).data)

    # --- хатари худкор (§53, §54) ---------------------------------------------
    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Хатарҳои системавиро аз қоидаҳои детерминистӣ месозад",
        request=None,
        responses={200: RiskSerializer(many=True)},
    )
    @action(detail=False, methods=["post"], url_path="suggest")
    def suggest(self, request: Request):
        """ИДЕМПОТЕНТӢ: даъвати такрорӣ хатари дуюм намесозад (§53)."""
        from . import services_engine as engine

        query = engine.build_query(request.company, membership=request.membership)
        created = services_risk.suggest_system_risks(
            query,
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(RiskSerializer(created, many=True).data)


# =============================================================================
# 3. Матритсаи 5×5 (§58)
# =============================================================================
class RiskMatrixView(APIView):
    """``GET /executive/risk-matrix/`` — 5×5 бо шумора ва ID барои клик.

    ``APIView`` атрибути ``action`` надорад, бинобар ин иҷозат аз рӯи МЕТОД
    ҳал мешавад ва методи ношинос коди бесоҳиб мегирад (ҳамон қоидаи
    «пешфарз рад кун»-и ``views_foundation``).
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    _METHOD_PERMISSIONS: ClassVar[dict[str, str]] = {
        "GET": VIEW_PERMISSION,
        "HEAD": VIEW_PERMISSION,
        "OPTIONS": VIEW_PERMISSION,
    }

    def get_required_permission(self, request: Request) -> str:
        return self._METHOD_PERMISSIONS.get(request.method or "", _PERMISSION_DENY_ALL)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Матритсаи хатар 5×5",
        parameters=[
            OpenApiParameter("project", str, description="Танҳо хатари ин лоиҳа"),
            OpenApiParameter("category", str, description="Коди категория"),
        ],
        responses={200: RiskMatrixSerializer},
    )
    def get(self, request: Request) -> Response:
        queryset = services_risk.risk_queryset(
            request.company,
            scope_ids=_scope(request),
            include_restricted=services_risk.can_see_restricted(request.membership),
        )
        raw_project = request.query_params.get("project")
        if raw_project:
            project = _project_or_404(request, raw_project)
            queryset = queryset.filter(project=project)
        category_code = request.query_params.get("category")
        if category_code:
            queryset = queryset.filter(category__code=category_code)
        return Response(services_risk.risk_matrix(queryset))
