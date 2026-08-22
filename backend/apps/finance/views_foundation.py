"""API-и пойдевори молия (Phase 7.1): танзимот, кодҳо, марказҳо ва давраҳо.

Се қоидаи ҳатмии viewset-ҳои лоиҳа (ҳамон услуби Phase 5/6):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад**, ва калиди
   ``default`` ҲАМЕША ба коди «ҳеҷ кас надорад» баста аст — ``HasPermission``
   қимати холиро ҳамчун ИҶОЗАТ мешуморад, бинобар ин action-и нави
   фаромӯшшуда бе ин пешфарз кушода мемонд.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update``** — ``InventoryViewSetMixin``/``atomic_locked`` инро
   медиҳанд.
3. **View лоғар аст.** Ҳар mutation-и домен як даъвати service мебошад:
   ҳамон қоидаро Celery, импорт ва мавҷҳои баъдии Phase 7 даъват мекунанд ва
   агар қоида дар view мебуд, онҳо онро гум мекарданд.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.api.schema import SingletonAutoSchema
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_costcenters, services_costcodes, services_periods
from .filters_scope import SCOPED_FILTER_BACKENDS
from .models_foundation import CostCategory, CostCenter, CostCode, FinanceSettings, FinancialPeriod
from .serializers_foundation import (
    CostCategorySerializer,
    CostCenterSerializer,
    CostCenterUpdateSerializer,
    CostCenterWriteSerializer,
    CostCodeArchiveSerializer,
    CostCodeMoveSerializer,
    CostCodeSerializer,
    CostCodeTreeNodeSerializer,
    CostCodeUpdateSerializer,
    CostCodeWriteSerializer,
    FinanceSettingsSerializer,
    FinancialPeriodActionSerializer,
    FinancialPeriodSerializer,
    FinancialPeriodWriteSerializer,
)

VIEW_PERMISSION = "finance.view"
MANAGE_PERMISSION = "finance.manage_budget"

#: Коди «ҳеҷ кас надорад» — ниг. шарҳи модул.
_PERMISSION_DENY_ALL = "finance.__unmapped_action__"

_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_PERMISSION,
    "update": MANAGE_PERMISSION,
    "partial_update": MANAGE_PERMISSION,
    "destroy": MANAGE_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}

_TRUTHY = {"1", "true", "yes", "on"}


def _wants_archived(request) -> bool:
    # Ҳангоми сохтани схемаи OpenAPI дархост вуҷуд надорад.
    if request is None:
        return False
    return str(request.query_params.get("include_archived", "")).lower() in _TRUTHY


class FinanceSettingsViewSet(
    AuditContextMixin,
    InventoryViewSetMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Танзимоти молия — singleton-и ширкат.

    ``GET settings/`` ХУДИ объектро бармегардонад (на рӯйхат): клиент ID-и
    сатрро пешакӣ намедонад. Дар аввалин хониш сатр бо пешфарзҳо lazily сохта
    мешавад. ``PATCH settings/{id}/`` муқаррарӣ аст — бо ``expected_version``
    ва қулфи сатр.
    """

    # *** ЧАРО `SingletonAutoSchema` ВА `pagination_class = None` ***
    #
    # Ин сарҳад ҶАВОБИ ҲАМВОР медиҳад, вале схема `PaginatedFinanceSettingsList`
    # бо параметрҳои `page`/`page_size` эълон мекард — яъне ҳар мизоҷи аз схема
    # ТАВЛИДШУДА маҳз дар ин ҷо мешикаст. `@extend_schema(responses=…)` инро
    # ислоҳ карда наметавонист: drf-spectacular қарорро аз рӯи НОМИ амал
    # мегирад ва router GET-и коллексияро ҳамеша ба `list` мебандад.
    # Сабаби пурра — `apps/common/api/schema.py`.
    schema = SingletonAutoSchema()
    pagination_class = None

    queryset = FinanceSettings.objects.all()
    serializer_class = FinanceSettingsSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "update": MANAGE_PERMISSION,
        "partial_update": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "patch", "head", "options"]
    filter_backends: list = []
    audit_entity = "finance_settings"

    @extend_schema(
        tags=["finance-settings"],
        # `operation_id` ОШКОР аст: пас аз `SingletonAutoSchema` ин GET дигар
        # `…_list` ном намегирад ва бо GET-и `{id}/` бархӯрд мекард —
        # spectacular ба ном рақам мечаспонд ва мизоҷи тавлидшуда методи
        # `…Retrieve2` мегирифт.
        operation_id="finance_settings_current",
        responses=FinanceSettingsSerializer,
    )
    def list(self, request, *args, **kwargs):
        instance, _created = FinanceSettings.objects.get_or_create(
            company=request.company,
            defaults={"created_by": request.user, "updated_by": request.user},
        )
        return Response(self.get_serializer(instance).data)


class CostCategoryViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Феҳристи таснифи иқтисодии хароҷот — CRUD-и оддии versioned."""

    queryset = CostCategory.objects.all()
    serializer_class = CostCategorySerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    required_permissions = _CRUD_PERMISSIONS
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["kind", "is_active"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]
    audit_entity = "finance_cost_category"

    def destroy(self, request, *args, **kwargs):
        """Soft-delete бо ``expected_version``; категорияи истифодашуда — 409."""
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            if CostCode.objects.for_company(request.company).filter(category=instance).exists():
                raise err.Conflict(
                    "Категорияи истифодашуда ҳазф намешавад.",
                    details={"cost_category": str(instance.pk)},
                )
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=204)


class CostCodeViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Дарахти кодҳои хароҷот: CRUD + кӯчонидан + бойгонӣ + намоиши дарахт.

    Ҳар mutation ба ``services_costcodes`` меравад — маҳз он ҷо ``path``/
    ``depth``, санҷиши давра ва умқ дар як транзаксия бо қулф иҷро мешаванд.
    """

    queryset = CostCode.objects.select_related("parent", "category").all()
    serializer_class = CostCodeSerializer
    detail_serializer_class = CostCodeSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    required_permissions = {
        **_CRUD_PERMISSIONS,
        "tree": VIEW_PERMISSION,
        "move": MANAGE_PERMISSION,
        "archive": MANAGE_PERMISSION,
        "restore": MANAGE_PERMISSION,
    }
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["parent", "category", "is_active", "depth"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "display_order", "depth", "created_at"]
    ordering = ["path", "display_order", "code"]
    audit_entity = "finance_cost_code"

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == "list" and not _wants_archived(self.request):
            queryset = queryset.filter(archived_at__isnull=True)
        return queryset

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return CostCodeWriteSerializer
        if self.action in {"update", "partial_update"}:
            return CostCodeUpdateSerializer
        if self.action == "move":
            return CostCodeMoveSerializer
        if self.action in {"archive", "restore"}:
            return CostCodeArchiveSerializer
        return CostCodeSerializer

    @extend_schema(
        tags=["finance-cost-codes"],
        request=CostCodeWriteSerializer,
        responses=CostCodeSerializer,
    )
    @idempotent("finance_cost_code_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        node = services_costcodes.create_cost_code(
            request.company,
            actor=request.user,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        data = self._render(node)
        return Response(data, status=201, headers=self.get_success_headers(data))

    @extend_schema(
        tags=["finance-cost-codes"],
        request=CostCodeUpdateSerializer,
        responses=CostCodeSerializer,
    )
    def update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        # `get_object()` доираи tenant-ро татбиқ мекунад (cross-tenant -> 404);
        # қулф ва санҷиши version дар дохили service мераванд.
        instance = self.get_object()
        node = services_costcodes.update_cost_code(
            instance,
            expected_version=expected,
            actor=request.user,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        return Response(self._render(node))

    @extend_schema(tags=["finance-cost-codes"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        services_costcodes.soft_delete_cost_code(
            self.get_object(),
            expected_version=expected,
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(status=204)

    @extend_schema(tags=["finance-cost-codes"], responses=CostCodeTreeNodeSerializer(many=True))
    @action(detail=False, methods=["get"])
    def tree(self, request):
        """Дарахти пурраи кодҳо ҳамчун сохтори лона — бо ЯК пурсиш."""
        roots = services_costcodes.tree(request.company, include_archived=_wants_archived(request))
        return Response(CostCodeTreeNodeSerializer(roots, many=True).data)

    @extend_schema(
        tags=["finance-cost-codes"],
        request=CostCodeMoveSerializer,
        responses=CostCodeSerializer,
    )
    @action(detail=True, methods=["post"])
    def move(self, request, pk=None):
        """Кӯчонидани код бо тамоми зердарахташ (давра -> 422)."""
        expected = self.get_expected_version()
        payload = self.get_serializer(data=request.data)
        payload.is_valid(raise_exception=True)
        node = services_costcodes.move_cost_code(
            self.get_object(),
            payload.validated_data.get("parent"),
            expected_version=expected,
            actor=request.user,
            membership=request.membership,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(self._render(node))

    @extend_schema(
        tags=["finance-cost-codes"],
        request=CostCodeArchiveSerializer,
        responses=CostCodeSerializer,
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        expected = self.get_expected_version()
        payload = self.get_serializer(data=request.data)
        payload.is_valid(raise_exception=True)
        node = services_costcodes.archive_cost_code(
            self.get_object(),
            expected_version=expected,
            actor=request.user,
            membership=request.membership,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(self._render(node))

    @extend_schema(tags=["finance-cost-codes"], responses=CostCodeSerializer)
    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        expected = self.get_expected_version()
        node = services_costcodes.restore_cost_code(
            self.get_object(),
            expected_version=expected,
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(self._render(node))


class CostCenterViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Марказҳои хароҷот — ҳадаф дар лаҳзаи сохтан валид ва баста мешавад."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    project_scope_nullable = True
    queryset = CostCenter.objects.select_related(
        "project", "building", "block", "floor", "wbs_node", "task", "warehouse"
    ).all()
    serializer_class = CostCenterSerializer
    detail_serializer_class = CostCenterSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    required_permissions = _CRUD_PERMISSIONS
    http_method_names = ["get", "post", "patch", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["kind", "project", "is_active"]
    search_fields = ["label", "department"]
    ordering_fields = ["kind", "label", "created_at"]
    ordering = ["kind", "label"]
    audit_entity = "finance_cost_center"

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return CostCenterWriteSerializer
        if self.action in {"update", "partial_update"}:
            return CostCenterUpdateSerializer
        return CostCenterSerializer

    @extend_schema(
        tags=["finance-cost-centers"],
        request=CostCenterWriteSerializer,
        responses=CostCenterSerializer,
    )
    @idempotent("finance_cost_center_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        center = services_costcenters.create_cost_center(
            request.company,
            actor=request.user,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        data = self._render(center)
        return Response(data, status=201, headers=self.get_success_headers(data))

    @extend_schema(
        tags=["finance-cost-centers"],
        request=CostCenterUpdateSerializer,
        responses=CostCenterSerializer,
    )
    def update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        center = services_costcenters.update_cost_center(
            self.get_object(),
            expected_version=expected,
            label=write.validated_data.get("label"),
            is_active=write.validated_data.get("is_active"),
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(self._render(center))


class FinancialPeriodViewSet(
    AuditContextMixin,
    InventoryViewSetMixin,
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Тақвими молиявӣ: сохтани давра ва гузаришҳои ҳолати он.

    ``PATCH`` НЕСТ: сол/моҳ шахсияти давраанд ва ҳолат танҳо тавассути
    ``close``/``reopen``/``lock`` иваз мешавад — ҳар кадом бо
    ``expected_version``, қулф ва сатри audit.
    """

    queryset = FinancialPeriod.objects.all()
    serializer_class = FinancialPeriodSerializer
    detail_serializer_class = FinancialPeriodSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_PERMISSION,
        "close": MANAGE_PERMISSION,
        "reopen": MANAGE_PERMISSION,
        "lock": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "post", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["year", "month", "status"]
    ordering_fields = ["year", "month", "status"]
    ordering = ["-year", "-month"]
    audit_entity = "finance_period"

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return FinancialPeriodWriteSerializer
        if self.action in {"close", "reopen", "lock"}:
            return FinancialPeriodActionSerializer
        return FinancialPeriodSerializer

    @extend_schema(
        tags=["finance-periods"],
        request=FinancialPeriodWriteSerializer,
        responses=FinancialPeriodSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Идемпотентӣ: давраи аллакай мавҷуд ҳамон сатрро бармегардонад."""
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        period = services_periods.get_or_create_period(
            request.company,
            year=write.validated_data["year"],
            month=write.validated_data["month"],
            actor=request.user,
        )
        data = self._render(period)
        return Response(data, status=201, headers=self.get_success_headers(data))

    def _transition(self, request, to_status: str):
        expected = self.get_expected_version()
        payload = self.get_serializer(data=request.data)
        payload.is_valid(raise_exception=True)
        period = services_periods.change_status(
            self.get_object(),
            to_status=to_status,
            expected_version=expected,
            actor=request.user,
            membership=request.membership,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(self._render(period))

    @extend_schema(
        tags=["finance-periods"],
        request=FinancialPeriodActionSerializer,
        responses=FinancialPeriodSerializer,
    )
    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        return self._transition(request, FinancialPeriod.Status.CLOSED)

    @extend_schema(
        tags=["finance-periods"],
        request=FinancialPeriodActionSerializer,
        responses=FinancialPeriodSerializer,
    )
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        return self._transition(request, FinancialPeriod.Status.OPEN)

    @extend_schema(
        tags=["finance-periods"],
        request=FinancialPeriodActionSerializer,
        responses=FinancialPeriodSerializer,
    )
    @action(detail=True, methods=["post"])
    def lock(self, request, pk=None):
        return self._transition(request, FinancialPeriod.Status.LOCKED)
