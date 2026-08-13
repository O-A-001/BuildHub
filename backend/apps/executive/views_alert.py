"""API-и огоҳӣ, қоидаҳо ва Management Inbox (Phase 10.6).

Ҳамон қоидаи ҳамаи viewset-ҳои Phase 10: калиди ``"default"``-и ПӮШИДА, то
action-и фаромӯшшуда кушода намонад.

Хониш ``executive.view``, навиштан ``executive.manage_alerts``.

*** SCOPE ***

Огоҳии лоиҳаи берун аз ``accessible_project_ids`` умуман дар queryset нест →
404, на 403 (ҳамон далели ``views_risk``). Огоҳии БЕ лоиҳа (сатҳи ширкат) ба
ҳар соҳиби ``executive.view`` намоён аст.

*** ЧАРО ``evaluate`` ENDPOINT ДОРАД ***

Муҳаррик ҳар соат аз Celery меравад (``tasks_alerts``). Вале роҳбар пас аз
сохтани қоидаи нав натиҷаро ФАВРАН мехоҳад, вагарна то соати оянда фикр
мекунад, ки қоида кор намекунад. ``POST /executive/alerts/evaluate/``
ҳамон функсияи идемпотентиро даъват мекунад — ҳеҷ мантиқи дуюм нест.
"""

from __future__ import annotations

from typing import ClassVar

from django.db import transaction
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission
from apps.permissions.services import authz
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_alert, services_inbox, services_risk
from .alert_metrics import ALERT_METRICS
from .models_alert import ExecutiveAlert, ExecutiveAlertRule
from .serializers_alert import (
    AlertAcknowledgeWriteSerializer,
    AlertAssignWriteSerializer,
    AlertDismissWriteSerializer,
    AlertMetricSerializer,
    AlertResolveWriteSerializer,
    AlertRuleSerializer,
    AlertRuleWriteSerializer,
    AlertTransitionWriteSerializer,
    ExecutiveAlertSerializer,
    InboxSerializer,
    ManualAlertWriteSerializer,
)

__all__ = [
    "AlertMetricListView",
    "ExecutiveAlertRuleViewSet",
    "ExecutiveAlertViewSet",
    "ExecutiveInboxView",
]

EXECUTIVE_TAG = "executive"
VIEW_PERMISSION = "executive.view"
MANAGE_ALERTS = "executive.manage_alerts"
_PERMISSION_DENY_ALL = "executive.__unmapped_action__"


def _scope(request):
    return authz.accessible_project_ids(request.membership)


def _check_version(instance, expected) -> None:
    if expected is not None and int(expected) != instance.row_version:
        raise err.ExecutiveStaleVersion(
            details={"expected": int(expected), "actual": instance.row_version}
        )


class EvaluateResultSerializer(serializers.Serializer):
    """Ҳисобкунакҳои як иҷрои муҳаррик — ҳамон калидҳои ``evaluate_rules``."""

    rules = serializers.IntegerField()
    rows = serializers.IntegerField()
    created = serializers.IntegerField()
    updated = serializers.IntegerField()
    resolved = serializers.IntegerField()
    flagged = serializers.IntegerField()
    skipped = serializers.IntegerField()


# =============================================================================
# 1. Реестри метрика (§111)
# =============================================================================
class AlertMetricListView(APIView):
    """``GET /executive/alert-metrics/`` — РӮЙХАТИ САФЕД барои конструктори UI.

    Бе ин endpoint frontend маҷбур мешуд рӯйхати кодҳоро дар худаш такрор
    кунад — ва он нусха ногузир аз реестри backend ҷудо мешуд.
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
        summary="Метрикаҳои иҷозатдодашудаи қоидаи огоҳӣ",
        responses={200: AlertMetricSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        _scope(request)  # дарвозаи ``executive.view``
        rows = [
            {
                "code": metric.code,
                "name_key": metric.name_key,
                "category": metric.category,
                "unit": metric.unit,
                "permission": metric.permission,
                "higher_is_worse": metric.higher_is_worse,
            }
            for metric in ALERT_METRICS.values()
        ]
        return Response(AlertMetricSerializer(rows, many=True).data)


# =============================================================================
# 2. Қоидаҳо
# =============================================================================
class ExecutiveAlertRuleViewSet(viewsets.ModelViewSet):
    """CRUD-и қоидаи огоҳӣ. ``metric`` ҳамеша аз рӯйхати сафед (§111)."""

    queryset = ExecutiveAlertRule.objects.all()
    serializer_class = AlertRuleSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ["category", "severity", "is_active"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "category", "created_at"]
    ordering = ["category", "code"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_ALERTS,
        "update": MANAGE_ALERTS,
        "partial_update": MANAGE_ALERTS,
        "destroy": MANAGE_ALERTS,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_queryset(self):  # type: ignore[override]
        _scope(self.request)  # дарвозаи ``executive.view``
        return services_alert.rule_queryset(self.request.company)

    def _instance(self) -> ExecutiveAlertRule:
        row = self.get_queryset().filter(pk=self.kwargs["pk"]).first()
        if row is None:
            raise err.AlertNotFound(details={"rule": str(self.kwargs["pk"])})
        return row

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: AlertRuleSerializer(many=True)})
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: AlertRuleSerializer})
    def retrieve(self, request, *args, **kwargs):
        return Response(AlertRuleSerializer(self._instance()).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG], request=AlertRuleWriteSerializer, responses={201: AlertRuleSerializer}
    )
    def create(self, request, *args, **kwargs):
        write = AlertRuleWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        data.pop("expected_version", None)
        if self.get_queryset().filter(code=data["code"]).exists():
            raise err.Conflict(
                "Қоида бо чунин код аллакай вуҷуд дорад.", details={"code": data["code"]}
            )
        row = ExecutiveAlertRule.objects.create(
            company=request.company,
            created_by=request.user,
            updated_by=request.user,
            **data,
        )
        return Response(AlertRuleSerializer(row).data, status=201)

    @extend_schema(
        tags=[EXECUTIVE_TAG], request=AlertRuleWriteSerializer, responses={200: AlertRuleSerializer}
    )
    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        write = AlertRuleWriteSerializer(data=request.data, partial=partial)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        expected = data.pop("expected_version", None)
        with transaction.atomic():
            row = self._instance()
            _check_version(row, expected)
            for key, value in data.items():
                setattr(row, key, value)
            row.updated_by = request.user
            row.row_version += 1
            row.save()
        return Response(AlertRuleSerializer(row).data)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, partial=True, **kwargs)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        row = self._instance()
        row.soft_delete(by=request.user)
        return Response(status=204)


# =============================================================================
# 3. Огоҳиҳо
# =============================================================================
class ExecutiveAlertViewSet(viewsets.ModelViewSet):
    """Хониши огоҳӣ + амалҳои ҳаёти он.

    ``PUT``/``PATCH``-и умумӣ ҚАСДАН нест: ҳолати огоҳӣ танҳо аз
    ``acknowledge``/``transition``/``resolve``/``dismiss`` ҳаракат мекунад —
    вагарна матритсаи гузариш бемаъно мешуд.
    """

    queryset = ExecutiveAlert.objects.all()
    serializer_class = ExecutiveAlertSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["status", "severity", "category", "project", "ready_for_review"]
    search_fields = ["title_key", "rule_code"]
    ordering_fields = ["last_seen_at", "first_seen_at", "severity", "occurrence_count"]
    ordering = ["-last_seen_at"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_ALERTS,
        "destroy": MANAGE_ALERTS,
        "acknowledge": MANAGE_ALERTS,
        "assign": MANAGE_ALERTS,
        "transition": MANAGE_ALERTS,
        "resolve": MANAGE_ALERTS,
        "dismiss": MANAGE_ALERTS,
        "evaluate": MANAGE_ALERTS,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_queryset(self):  # type: ignore[override]
        return services_alert.alert_queryset(self.request.company, scope_ids=_scope(self.request))

    def _instance(self) -> ExecutiveAlert:
        row = self.get_queryset().filter(pk=self.kwargs["pk"]).first()
        if row is None:
            raise err.AlertNotFound(details={"alert": str(self.kwargs["pk"])})
        return row

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: ExecutiveAlertSerializer(many=True)})
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={200: ExecutiveAlertSerializer})
    def retrieve(self, request, *args, **kwargs):
        return Response(ExecutiveAlertSerializer(self._instance()).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Огоҳии дастӣ (бе қоида); source_type/source_id ҳатмӣ (§132)",
        request=ManualAlertWriteSerializer,
        responses={201: ExecutiveAlertSerializer},
    )
    def create(self, request, *args, **kwargs):
        write = ManualAlertWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        project = None
        raw_project = data.get("project")
        if raw_project is not None:
            from .views_risk import _project_or_404

            project = _project_or_404(request, raw_project)
        alert = services_alert.create_manual_alert(
            company=request.company,
            actor=request.user,
            membership=request.membership,
            request=request,
            category=data["category"],
            severity=data["severity"],
            title_key=data["title_key"],
            detail=data.get("detail") or {},
            project=project,
            source_type=data["source_type"],
            source_id=data["source_id"],
        )
        return Response(ExecutiveAlertSerializer(alert).data, status=201)

    @extend_schema(tags=[EXECUTIVE_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        alert = self._instance()
        alert.soft_delete(by=request.user)
        return Response(status=204)

    # --- амалҳо ----------------------------------------------------------------
    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=AlertAcknowledgeWriteSerializer,
        responses={200: ExecutiveAlertSerializer},
    )
    @action(detail=True, methods=["post"], url_path="acknowledge")
    def acknowledge(self, request: Request, pk=None):
        write = AlertAcknowledgeWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        alert = services_alert.acknowledge_alert(
            alert=self._instance(),
            actor=request.user,
            membership=request.membership,
            request=request,
            note=write.validated_data.get("note", ""),
        )
        return Response(ExecutiveAlertSerializer(alert).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=AlertAssignWriteSerializer,
        responses={200: ExecutiveAlertSerializer},
    )
    @action(detail=True, methods=["post"], url_path="assign")
    def assign(self, request: Request, pk=None):
        write = AlertAssignWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        from apps.accounts.models import User

        user = User.objects.filter(pk=write.validated_data["user"]).first()
        if user is None:
            raise err.ValidationError(details={"user": str(write.validated_data["user"])})
        alert = services_alert.assign_alert(
            alert=self._instance(),
            user=user,
            actor=request.user,
            membership=request.membership,
            request=request,
            note=write.validated_data.get("note", ""),
        )
        return Response(ExecutiveAlertSerializer(alert).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=AlertTransitionWriteSerializer,
        responses={200: ExecutiveAlertSerializer},
    )
    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request: Request, pk=None):
        write = AlertTransitionWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        alert = services_alert.transition_alert(
            alert=self._instance(),
            to_status=write.validated_data["to_status"],
            reason=write.validated_data.get("reason", ""),
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(ExecutiveAlertSerializer(alert).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=AlertResolveWriteSerializer,
        responses={200: ExecutiveAlertSerializer},
    )
    @action(detail=True, methods=["post"], url_path="resolve")
    def resolve(self, request: Request, pk=None):
        write = AlertResolveWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        alert = services_alert.resolve_alert(
            alert=self._instance(),
            actor=request.user,
            membership=request.membership,
            request=request,
            reason=write.validated_data.get("reason", ""),
        )
        return Response(ExecutiveAlertSerializer(alert).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        request=AlertDismissWriteSerializer,
        responses={200: ExecutiveAlertSerializer},
    )
    @action(detail=True, methods=["post"], url_path="dismiss")
    def dismiss(self, request: Request, pk=None):
        write = AlertDismissWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        alert = services_alert.dismiss_alert(
            alert=self._instance(),
            actor=request.user,
            membership=request.membership,
            request=request,
            reason=write.validated_data["reason"],
        )
        return Response(ExecutiveAlertSerializer(alert).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Муҳаррики арзёбиро ФАВРАН меронад (идемпотентӣ)",
        request=None,
        responses={200: EvaluateResultSerializer},
    )
    @action(detail=False, methods=["post"], url_path="evaluate")
    def evaluate(self, request: Request):
        _scope(request)
        return Response(services_alert.evaluate_rules(request.company))


# =============================================================================
# 4. Management Inbox (§66, §67, §68)
# =============================================================================
class ExecutiveInboxView(APIView):
    """``GET /executive/inbox/`` — шаш бахши кории роҳбар."""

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
        summary="Management Inbox: критикӣ, мӯҳлат, тасдиқҳои интизории ман",
        parameters=[
            OpenApiParameter(
                "section",
                str,
                description="Танҳо як бахш: critical|due_today|overdue|"
                "awaiting_my_decision|acknowledged|resolved",
            )
        ],
        responses={200: InboxSerializer},
    )
    def get(self, request: Request) -> Response:
        data = services_inbox.inbox(
            request.company,
            membership=request.membership,
            scope_ids=_scope(request),
            include_restricted=services_risk.can_see_restricted(request.membership),
        )
        section = request.query_params.get("section")
        if section:
            if section not in services_inbox.INBOX_SECTIONS:
                raise err.BusinessRuleViolation(
                    details={"section": section, "allowed": list(services_inbox.INBOX_SECTIONS)}
                )
            data = {
                **data,
                "sections": {section: data["sections"][section]},
                "counts": {section: data["counts"][section]},
            }
        return Response(data)
