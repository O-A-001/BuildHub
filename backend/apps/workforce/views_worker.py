"""API-и феҳристи кормандон (Phase 8.1).

Се қоидаи ҳатмии viewset-ҳои лоиҳа (ҳамон услуби Phase 6/7):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст — action-и фаромӯшшуда
   пӯшида мемонад, на кушода.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update`` меравад.**
3. **DELETE = soft-delete бо version.**

*** PII ***

Флаги ``pii_visible`` (``workforce.view_sensitive``) ЯК БОР дар context ҳисоб
мешавад; serializer бе он PII-ро маск мекунад. Суроғаҳо ва контактҳои
фавқулодда ҲАТТО дар list танҳо бо view_sensitive хонда мешаванд. Audit-и
навсозӣ танҳо НОМҲОИ майдонҳои тағйирёфтаро сабт мекунад, на қиматҳоро —
телефони пурра ба ҳеҷ log/audit намеравад.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_worker
from .models_worker import WorkerAddress, WorkerEmergencyContact, WorkerProfile
from .serializers_worker import (
    WorkerAddressSerializer,
    WorkerEmergencyContactSerializer,
    WorkerSerializer,
    WorkerTransitionSerializer,
    WorkerWriteSerializer,
)

VIEW_PERMISSION = "workforce.view"
MANAGE_PERMISSION = "workforce.manage"
SENSITIVE_PERMISSION = "workforce.view_sensitive"

#: Коди «ҳеҷ кас надорад» — ниг. шарҳи модул (ҳамон доми Phase 5).
_PERMISSION_DENY_ALL = "workforce.__unmapped_action__"

_TRUTHY = {"1", "true", "yes", "on"}


def _wants_archived(request) -> bool:
    # Ҳангоми сохтани схемаи OpenAPI дархост вуҷуд надорад.
    if request is None:
        return False
    return str(request.query_params.get("include_archived", "")).lower() in _TRUTHY


# *** ЧАРО ПАРВАНДАИ КАДРӢ ДОИРАИ ЛОИҲА НАМЕГИРАД ***
#
# ``WorkerProfile`` ва сатрҳои тобеи он (суроға, шахси тамос, малака,
# шаҳодатнома, ҳуҷҷат, изофакорӣ, рухсатӣ) майдони ``project`` НАДОРАНД ва
# худи корбари корӣ низ надоранд: коргар КАДРи ШИРКАТ аст, на объект. Ӯ
# метавонад имрӯз дар лоиҳаи А, пагоҳ дар Б бошад ё умуман дар резерв.
# Маҳдуд кардани феҳристи кадрӣ аз рӯи таъинот шӯъбаи кадрҳоро (``hr_manager``
# ``project.view_all`` надорад) аз ҳисоби худи кормандон маҳрум мекард.
#
# PII-и ин ҷадвалҳо бо қабати ИҶОЗАТ ҳимоя мешавад, на бо доира:
# ``workforce.view_sensitive`` барои суроға/тамос ва ``manage_documents``/
# ``verify_documents`` барои ҳуҷҷат — ``engineer``/``foreman`` (``_WF_OPERATE``)
# ҳеҷ яке аз онҳоро НАДОРАНД.
#
# Он чи КОРГАР дар ЛОИҲА мекунад — таъинот, ҳозирӣ, баст, табел, инструктаж —
# доира ДОРАД ва маҳз аз он ҷо PII-и рӯзона (вақти омад/рафт, ҳайати объект)
# баста мешавад.
class WorkerViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Корманд: CRUD + гузаришҳои ҳолат.

    Ҳолат танҳо аз action-ҳо тағйир меёбад; PATCH-и одӣ status-ро намебинад
    (write serializer онро надорад) — матритсаи гузариш дар қабати service
    ягона нуқтаи ҳақиқат аст.
    """

    queryset = (
        WorkerProfile.objects.select_related("user", "photo", "primary_branch")
        .prefetch_related("addresses", "emergency_contacts")
        .all()
    )
    serializer_class = WorkerSerializer
    detail_serializer_class = WorkerSerializer
    audit_entity = "worker"
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "employment_type", "primary_branch"]
    # ДИҚҚАТ: personal_phone/personal_email ҚАСДАН дар search нестанд — ҷустуҷӯ
    # набояд PII-ро ошкор кунад ё мавҷудияти онро тасдиқ кунад.
    search_fields = [
        "worker_number",
        "first_name",
        "last_name",
        "middle_name",
        "display_name",
        "work_phone",
    ]
    ordering_fields = ["worker_number", "last_name", "status", "hire_date", "created_at"]
    ordering = ["worker_number"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_PERMISSION,
        "update": MANAGE_PERMISSION,
        "partial_update": MANAGE_PERMISSION,
        "destroy": MANAGE_PERMISSION,
        "activate": MANAGE_PERMISSION,
        "suspend": MANAGE_PERMISSION,
        "terminate": MANAGE_PERMISSION,
        "archive": MANAGE_PERMISSION,
        "restore": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_context(self):
        context = super().get_serializer_context()
        # Лazy import — ҳамон сабаби permissions_drf: давраи import.
        from apps.permissions.services import authz

        membership = context.get("membership")
        context["pii_visible"] = authz.has_permission(membership, SENSITIVE_PERMISSION)
        return context

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return WorkerWriteSerializer
        return WorkerSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == "list" and not _wants_archived(self.request):
            queryset = queryset.filter(archived_at__isnull=True)
        return queryset

    @extend_schema(
        tags=["workforce-workers"],
        request=WorkerWriteSerializer,
        responses=WorkerSerializer,
    )
    @idempotent("worker_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        worker = services_worker.create_worker(
            request.company,
            actor=request.user,
            request=request,
            **write.validated_data,
        )
        # ``json_safe``: ҷавоб метавонад дар IdempotencyRecord (JSONField)
        # захира шавад — UUID/date-ҳои хоми serializer он ҷо TypeError медоданд.
        # Ниқоби ``safe_json`` ин ҷо НАДУРУСТ буд: он ``code``-и корманд ва
        # монандашро ба ``***`` табдил медод.
        rendered = json_safe(self._render(worker))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def perform_update(self, serializer):
        """Audit-и навсозӣ БЕ қиматҳо: танҳо номи майдонҳои тағйирёфта.

        Diff-и пешфарзи ``InventoryViewSetMixin`` тамоми serializer.data-ро
        сабт мекард — яъне телефони шахсии пурра ба audit мерафт.
        """
        instance = serializer.instance
        kwargs = self._actor_kwargs(creating=False)
        kwargs["row_version"] = instance.row_version + 1
        updated = serializer.save(**kwargs)
        self._record(
            "updated",
            updated,
            new={"fields": sorted(serializer.validated_data.keys())},
        )

    @extend_schema(tags=["workforce-workers"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- гузаришҳои ҳолат -----------------------------------------------------
    def _transition(self, request, new_status: str):
        payload = WorkerTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reason = payload.validated_data.get("reason", "")
        expected = payload.validated_data["expected_version"]
        with transaction.atomic():
            worker = self.locked_instance(expected_version=expected)
            services_worker.transition(
                worker,
                new_status,
                membership=request.membership,
                reason=reason,
                request=request,
            )
        return Response(json_safe(self._render(worker)))

    @extend_schema(
        tags=["workforce-workers"],
        request=WorkerTransitionSerializer,
        responses=WorkerSerializer,
    )
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        """draft/on_leave/suspended/inactive -> active (матритса месанҷад)."""
        return self._transition(request, WorkerProfile.Status.ACTIVE)

    @extend_schema(
        tags=["workforce-workers"],
        request=WorkerTransitionSerializer,
        responses=WorkerSerializer,
    )
    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        return self._transition(request, WorkerProfile.Status.SUSPENDED)

    @extend_schema(
        tags=["workforce-workers"],
        request=WorkerTransitionSerializer,
        responses=WorkerSerializer,
    )
    @action(detail=True, methods=["post"])
    def terminate(self, request, pk=None):
        return self._transition(request, WorkerProfile.Status.TERMINATED)

    @extend_schema(
        tags=["workforce-workers"],
        request=WorkerTransitionSerializer,
        responses=WorkerSerializer,
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        return self._transition(request, WorkerProfile.Status.ARCHIVED)

    @extend_schema(
        tags=["workforce-workers"],
        request=WorkerTransitionSerializer,
        responses=WorkerSerializer,
    )
    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        payload = WorkerTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        expected = payload.validated_data["expected_version"]
        with transaction.atomic():
            worker = self.locked_instance(expected_version=expected)
            services_worker.restore_worker(worker, membership=request.membership, request=request)
        return Response(json_safe(self._render(worker)))


class _WorkerPiiChildViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и сатрҳои PII-и тобеи корманд.

    Хондан ТАНҲО бо ``workforce.view_sensitive`` — ҳатто рӯйхат; навиштан бо
    ``workforce.manage``. Audit ҳеҷ гоҳ қимати PII-ро сабт намекунад — танҳо
    ID-и корманд ва номи майдонҳо (``entity_label`` ҳам PII надорад, ниг.
    ``__str__``-и моделҳо).
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = {
        "list": SENSITIVE_PERMISSION,
        "retrieve": SENSITIVE_PERMISSION,
        "create": MANAGE_PERMISSION,
        "update": MANAGE_PERMISSION,
        "partial_update": MANAGE_PERMISSION,
        "destroy": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    filterset_fields = ["worker"]
    # Ҷустуҷӯ ҚАСДАН нест: search аз болои майдонҳои PII худ роҳи leak аст.
    search_fields: list[str] = []
    ordering_fields = ["created_at"]
    ordering = ["-created_at"]

    def perform_create(self, serializer):
        instance = serializer.save(
            company=self.request.company, **self._actor_kwargs(creating=True)
        )
        self._record(
            "created",
            instance,
            new={"worker": str(instance.worker_id)},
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

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class WorkerAddressViewSet(_WorkerPiiChildViewSet):
    queryset = WorkerAddress.objects.select_related("worker").all()
    serializer_class = WorkerAddressSerializer
    audit_entity = "worker_address"


class WorkerEmergencyContactViewSet(_WorkerPiiChildViewSet):
    queryset = WorkerEmergencyContact.objects.select_related("worker").all()
    serializer_class = WorkerEmergencyContactSerializer
    audit_entity = "worker_emergency_contact"
