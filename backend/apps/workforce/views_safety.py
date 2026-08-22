"""API-и 8.8: ҳуҷҷатҳои корманд, омодагии бехатарӣ, СИЗ, дастрасӣ ба объект.

Ҳамон се қоидаи viewset-ҳои лоиҳа (ниг. ``views_worker``): ҳар action калид
дар ``required_permissions`` дорад ва ``default`` deny-all аст; ҳар mutation
бо ``expected_version`` зери қулф меравад; DELETE = soft-delete бо version.

*** PII ВА ФАЙЛ ***

``document_number`` бе ``workforce.view_sensitive`` маск мешавад (флаги
``pii_visible`` ЯК БОР дар context ҳисоб мешавад). Audit-и ҳуҷҷат ҲЕҶ ГОҲ
қимати рақамро сабт намекунад — танҳо номи майдонҳои тағйирёфта. Файли
ҳуҷҷат private аст: ``download-url`` онро танҳо бо ``view_sensitive`` Ё
``verify_documents`` мекушояд — ``workforce.view``-и оддӣ кофӣ НЕСТ.
"""

from __future__ import annotations

import datetime as dt
from typing import Any, cast

from django.db import transaction
from django.utils import timezone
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
from apps.files import services as file_services
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_safety
from .models_safety import (
    PPERequirement,
    SafetyInduction,
    SiteAccessRule,
    WorkerDocument,
    WorkerDocumentStatus,
    WorkerDocumentType,
)
from .models_worker import WorkerProfile
from .scope import require_project_in_scope
from .serializers_safety import (
    PPERequirementSerializer,
    SafetyInductionSerializer,
    SiteAccessRuleSerializer,
    WorkerDocumentSerializer,
    WorkerDocumentTransitionSerializer,
    WorkerDocumentTypeSerializer,
    WorkerDocumentWriteSerializer,
)

VIEW_PERMISSION = "workforce.view"
MANAGE_DOCUMENTS_PERMISSION = "workforce.manage_documents"
VERIFY_DOCUMENTS_PERMISSION = "workforce.verify_documents"
MANAGE_SAFETY_PERMISSION = "workforce.manage_safety"
MANAGE_SITE_ACCESS_PERMISSION = "workforce.manage_site_access"
SENSITIVE_PERMISSION = "workforce.view_sensitive"

#: Коди «ҳеҷ кас надорад» — action-и фаромӯшшуда пӯшида мемонад.
_PERMISSION_DENY_ALL = "workforce.__unmapped_action__"

#: Scope-и ЯГОНАИ verify/reject/revoke. Ин се роҳ се натиҷаи ЯК қарор дар
#: ҳамон ҳуҷҷатанд, бинобар ин такрори як `Idempotency-Key` дар байни онҳо
#: бояд 409 диҳад, на ду навишти зидди ҳамдигар (verify → сипас revoke бо
#: ҳамон калид). Бо scope-и алоҳида ҳар роҳ калидро аз нав «тоза» медид.
_DOCUMENT_DECIDE_SCOPE = "worker_document_decide"


def _crud_permissions(write_permission: str) -> dict[str, str]:
    return {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": write_permission,
        "update": write_permission,
        "partial_update": write_permission,
        "destroy": write_permission,
        "default": _PERMISSION_DENY_ALL,
    }


class _SafetyCrudViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и умумии 8.8: tenant-scope, version-lock, audit, soft-delete."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


# =============================================================================
# Навъи ҳуҷҷат
# =============================================================================
# *** ЧАРО ``WorkerDocumentType`` ДОИРА НАМЕГИРАД ***
# Навъи ҳуҷҷат («шиноснома», «дафтарчаи тиббӣ») феҳристи умумиширкатист ва
# майдони ``project`` надорад. Худи ҲУҶҶАТИ корманд PII аст ва доира мегирад.
class WorkerDocumentTypeViewSet(_SafetyCrudViewSet):
    queryset = WorkerDocumentType.objects.all()
    serializer_class = WorkerDocumentTypeSerializer
    audit_entity = "worker_document_type"
    required_permissions = _crud_permissions(MANAGE_DOCUMENTS_PERMISSION)
    filterset_fields = ["requires_expiry", "required_for_site_access"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]


# =============================================================================
# Ҳуҷҷати корманд
# =============================================================================
_DOCUMENT_STATUSES = {choice.value for choice in WorkerDocumentStatus}


# Ҳуҷҷати шахсии корманд (шиноснома, дафтарчаи тиббӣ) парвандаи КАДРист —
# доира намегирад. Ҳимояи он қабати ИҶОЗАТ аст: ``workforce.manage_documents``
# ва ``verify_documents``, ки ба ``engineer``/``foreman`` дода НАШУДААНД.
class WorkerDocumentViewSet(_SafetyCrudViewSet):
    """CRUD + verify/reject/revoke + филтрҳои ``?status=`` ва ``?expiring_within=N``."""

    queryset = WorkerDocument.objects.select_related("worker", "document_type", "file").all()
    serializer_class = WorkerDocumentSerializer
    detail_serializer_class = WorkerDocumentSerializer
    audit_entity = services_safety.ENTITY_DOCUMENT
    filterset_fields = ["worker", "document_type"]
    search_fields: list[str] = []  # рақами ҳуҷҷат PII аст — search нест
    ordering_fields = ["issued_date", "expiry_date", "created_at"]
    ordering = ["-created_at"]
    required_permissions = {
        **_crud_permissions(MANAGE_DOCUMENTS_PERMISSION),
        "verify": VERIFY_DOCUMENTS_PERMISSION,
        "reject": VERIFY_DOCUMENTS_PERMISSION,
        "revoke": VERIFY_DOCUMENTS_PERMISSION,
        # Дарвозаи дуюми файл (view_sensitive Ё verify_documents) дар худи
        # action аст — ин ҷо танҳо остонаи воридшавӣ.
        "download_url": VIEW_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return WorkerDocumentWriteSerializer
        return WorkerDocumentSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()
        # Lazy import — ҳамон сабаби permissions_drf: давраи import.
        from apps.permissions.services import authz

        membership = context.get("membership")
        context["pii_visible"] = authz.has_permission(membership, SENSITIVE_PERMISSION)
        return context

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action != "list":
            return queryset
        params = self.request.query_params if self.request is not None else {}
        wanted = params.get("status") if params else None
        if wanted:
            if wanted not in _DOCUMENT_STATUSES:
                raise err.ValidationError(
                    "Статуси номаълум.",
                    details={"status": wanted, "allowed": sorted(_DOCUMENT_STATUSES)},
                )
            # cast: annotate майдони динамикӣ месозад, ки stubs-и model намедонад.
            annotated = cast(Any, services_safety.annotate_document_status(queryset))
            queryset = annotated.filter(derived_status_db=wanted)
        expiring_raw = params.get("expiring_within") if params else None
        if expiring_raw is not None and expiring_raw != "":
            try:
                days = int(expiring_raw)
            except (TypeError, ValueError):
                raise err.ValidationError(
                    "expiring_within бояд адади рӯзҳо бошад.",
                    details={"expiring_within": str(expiring_raw)},
                ) from None
            if days < 0:
                raise err.ValidationError(
                    "expiring_within манфӣ буда наметавонад.",
                    details={"expiring_within": str(expiring_raw)},
                )
            today = timezone.localdate()
            queryset = queryset.exclude(
                status__in=[WorkerDocumentStatus.REJECTED, WorkerDocumentStatus.REVOKED]
            ).filter(
                expiry_date__isnull=False,
                expiry_date__gte=today,
                expiry_date__lte=today + dt.timedelta(days=days),
            )
        return queryset

    # --- audit БЕ PII ---------------------------------------------------------
    def perform_create(self, serializer):
        instance = serializer.save(
            company=self.request.company, **self._actor_kwargs(creating=True)
        )
        # Танҳо ID-ҳо ва номи майдонҳо — рақами ҳуҷҷат ба audit намеравад.
        self._record(
            "created",
            instance,
            new={
                "worker": str(instance.worker_id),
                "document_type": str(instance.document_type_id),
                "fields": sorted(serializer.validated_data.keys()),
            },
            severity="notice",
        )

    def perform_update(self, serializer):
        instance = serializer.instance
        kwargs = self._actor_kwargs(creating=False)
        kwargs["row_version"] = instance.row_version + 1
        updated = serializer.save(**kwargs)
        self._record(
            "updated",
            updated,
            new={
                "worker": str(updated.worker_id),
                "fields": sorted(serializer.validated_data.keys()),
            },
        )

    # --- гузаришҳои статус ----------------------------------------------------
    def _transition(self, request, handler) -> Response:
        payload = WorkerDocumentTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            document = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            handler(document, payload.validated_data["reason"])
        return Response(json_safe(self._render(document)))

    @extend_schema(
        tags=["workforce-safety"],
        request=WorkerDocumentTransitionSerializer,
        responses=WorkerDocumentSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_DOCUMENT_DECIDE_SCOPE, required=False)
    def verify(self, request, pk=None):
        return self._transition(
            request,
            lambda document, reason: services_safety.verify_document(
                document, membership=request.membership, request=request
            ),
        )

    @extend_schema(
        tags=["workforce-safety"],
        request=WorkerDocumentTransitionSerializer,
        responses=WorkerDocumentSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_DOCUMENT_DECIDE_SCOPE, required=False)
    def reject(self, request, pk=None):
        return self._transition(
            request,
            lambda document, reason: services_safety.reject_document(
                document, membership=request.membership, reason=reason, request=request
            ),
        )

    @extend_schema(
        tags=["workforce-safety"],
        request=WorkerDocumentTransitionSerializer,
        responses=WorkerDocumentSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_DOCUMENT_DECIDE_SCOPE, required=False)
    def revoke(self, request, pk=None):
        return self._transition(
            request,
            lambda document, reason: services_safety.revoke_document(
                document, membership=request.membership, reason=reason, request=request
            ),
        )

    # --- файли private --------------------------------------------------------
    @extend_schema(tags=["workforce-safety"], responses={200: None})
    @action(detail=True, methods=["get"], url_path="download-url")
    def download_url(self, request, pk=None):
        """URL-и имзошудаи кӯтоҳумр; танҳо view_sensitive Ё verify_documents.

        Скани ҳуҷҷат худи PII аст (расми шиноснома ва ғ.) — ``workforce.view``
        барои кушоданаш кофӣ нест, вале 403-и дақиқ медиҳем, на 404, зеро
        мавҷудияти сатр аллакай бо view дида мешавад.
        """
        from apps.permissions.services import authz

        membership = request.membership
        if not (
            authz.has_permission(membership, SENSITIVE_PERMISSION)
            or authz.has_permission(membership, VERIFY_DOCUMENTS_PERMISSION)
        ):
            raise err.PermissionDenied(
                details={
                    "required_permission": (f"{SENSITIVE_PERMISSION}|{VERIFY_DOCUMENTS_PERMISSION}")
                }
            )
        document = self.get_object()
        if document.file_id is None:
            raise err.NotFound("Ҳуҷҷат файл надорад.", details={"document_id": str(document.pk)})
        url = file_services.download_url(document.file, actor=request.user, request=request)
        return Response({"url": url, "expires_in": None})


# =============================================================================
# Омодагии бехатарӣ ва СИЗ
# =============================================================================
class SafetyInductionViewSet(ProjectScopedViewSetMixin, _SafetyCrudViewSet):
    #: Инструктажи бехатарӣ ҳамеша барои ЯК объект гузаронида мешавад.
    project_scope_field = "project_id"
    queryset = SafetyInduction.objects.select_related("worker", "project", "evidence").all()
    serializer_class = SafetyInductionSerializer
    audit_entity = "safety_induction"
    required_permissions = _crud_permissions(MANAGE_SAFETY_PERMISSION)
    filterset_fields = ["worker", "project", "induction_type"]
    search_fields: list[str] = []
    ordering_fields = ["completed_at", "expires_at", "created_at"]
    ordering = ["-completed_at"]


class PPERequirementViewSet(ProjectScopedViewSetMixin, _SafetyCrudViewSet):
    #: Талаботи СИЗ ба объект баста аст (``project`` ҳатмист).
    project_scope_field = "project_id"
    queryset = PPERequirement.objects.select_related("project").all()
    serializer_class = PPERequirementSerializer
    audit_entity = "ppe_requirement"
    required_permissions = _crud_permissions(MANAGE_SAFETY_PERMISSION)
    filterset_fields = ["project", "item", "is_mandatory"]
    search_fields: list[str] = []
    ordering_fields = ["item", "created_at"]
    ordering = ["item"]


# =============================================================================
# Қоидаи дастрасӣ ва арзёбӣ
# =============================================================================
class SiteAccessRuleViewSet(ProjectScopedViewSetMixin, _SafetyCrudViewSet):
    #: Қоидаи дохилшавӣ ба объект — ``project`` ҳатмист.
    project_scope_field = "project_id"
    queryset = SiteAccessRule.objects.select_related("project").prefetch_related(
        "required_certification_types", "required_document_types"
    )
    serializer_class = SiteAccessRuleSerializer
    audit_entity = "site_access_rule"
    required_permissions = _crud_permissions(MANAGE_SITE_ACCESS_PERMISSION)
    filterset_fields = ["project"]
    search_fields: list[str] = []
    ordering_fields = ["created_at"]
    ordering = ["-created_at"]


class SiteAccessEvaluateView(APIView):
    """GET /workforce/access/evaluate/?worker=&project= — роҳи СОБИТ пеш аз router."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = VIEW_PERMISSION

    @extend_schema(tags=["workforce-safety"], responses={200: None})
    def get(self, request):
        worker_id = request.query_params.get("worker")
        project_id = request.query_params.get("project")
        if not worker_id:
            raise err.ValidationError("Параметри worker ҳатмист.", details={"field": "worker"})
        if not project_id:
            raise err.ValidationError("Параметри project ҳатмист.", details={"field": "project"})
        worker = WorkerProfile.objects.for_company(request.company).filter(pk=worker_id).first()
        if worker is None:
            raise err.NotFound("Корманд ёфт нашуд.", details={"worker_id": str(worker_id)})
        project = Project.objects.for_company(request.company).filter(pk=project_id).first()
        if project is None:
            raise err.NotFound("Лоиҳа ёфт нашуд.", details={"project_id": str(project_id)})
        # Ҳарду параметр аз query меоянд — ``get_queryset`` ин ҷо нест.
        # Ҷавоб рӯйхати сабабҳои рад (шаҳодатномаи нокифоя, инструктажи
        # гузашта) медиҳад, яъне PII-и корманд.
        require_project_in_scope(request, project)
        result = services_safety.evaluate_site_access(worker, project, moment=timezone.now())
        return Response(
            json_safe({"worker_id": str(worker.pk), "project_id": str(project.pk), **result})
        )
