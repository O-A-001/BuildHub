"""API-и ядрои захира (Phase 6.4).

Се қоидаи ҳатмии viewset-ҳо ҳамон қоидаҳои `views_catalog` мебошанд; илова:

*** ЧАРО `StockItemViewSet` ТАНҲО ХОНИШ АСТ ***

Баланс кэши ҷамъи ҳаракатҳост (ниг. `models_stock`). Ҳар роҳи навиштани
мустақим — PATCH, PUT, DELETE — маънои «ислоҳи бе ҳуҷҷат»-ро медошт, ки
маҳз ҳамон чизест, ки ledger бояд манъ кунад. 405, на 403: ин на масъалаи
иҷозат, балки набудани худи амал аст.

*** ЧАРО ИҶОЗАТИ ҲАРАКАТ АЗ НАВЪИ ОН ВОБАСТА АСТ ***

`warehouse.receive/issue/transfer/adjust` ҷудо-ҷудоянд (ниг.
`permissions/constants.py`) — қабулкунанда набояд ислоҳи захира карда
тавонад. Барои ҳамин `get_required_permission` навъи ҳаракатро мехонад:
барои `create` аз payload, барои амалҳои detail аз худи сатр (дар доираи
tenant — сатри бегона `None` ва баъдан 404-и get_object мешавад, на ифшо).
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework import status as http_status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_stock
from .models_stock import (
    MAX_LOCATION_DEPTH,
    StockCount,
    StockItem,
    StockMovement,
    StockReservation,
    Warehouse,
    WarehouseLocation,
)
from .serializers_stock import (
    MovementActionSerializer,
    MovementReverseSerializer,
    StockCountCreateSerializer,
    StockCountSerializer,
    StockCountSubmitSerializer,
    StockItemSerializer,
    StockMovementCreateSerializer,
    StockMovementSerializer,
    StockReservationCreateSerializer,
    StockReservationSerializer,
    TransferSerializer,
    WarehouseLocationSerializer,
    WarehouseSerializer,
)
from .views_catalog import _CatalogViewSet

VIEW_PERMISSION = "warehouse.view"
MANAGE_PERMISSION = "warehouse.manage"
RECEIVE_PERMISSION = "warehouse.receive"
ISSUE_PERMISSION = "warehouse.issue"
TRANSFER_PERMISSION = "warehouse.transfer"
ADJUST_PERMISSION = "warehouse.adjust"
AUDIT_PERMISSION = "warehouse.audit"

#: Коди «ҳеҷ кас надорад» — action-и фаромӯшшуда пӯшида мемонад.
_PERMISSION_DENY_ALL = "warehouse.__unmapped_action__"

#: Навъи ҳаракат -> иҷозати амалиёт (ниг. docstring-и модул).
_MOVEMENT_TYPE_PERMISSION: dict[str, str] = {
    StockMovement.MovementType.RECEIPT: RECEIVE_PERMISSION,
    StockMovement.MovementType.RETURN_TO_WAREHOUSE: RECEIVE_PERMISSION,
    StockMovement.MovementType.ISSUE: ISSUE_PERMISSION,
    StockMovement.MovementType.CONSUMPTION: ISSUE_PERMISSION,
    StockMovement.MovementType.RETURN_TO_SUPPLIER: ISSUE_PERMISSION,
    StockMovement.MovementType.TRANSFER_OUT: TRANSFER_PERMISSION,
    StockMovement.MovementType.TRANSFER_IN: TRANSFER_PERMISSION,
    StockMovement.MovementType.ADJUSTMENT_IN: ADJUST_PERMISSION,
    StockMovement.MovementType.ADJUSTMENT_OUT: ADJUST_PERMISSION,
    StockMovement.MovementType.REVERSAL: ADJUST_PERMISSION,
}


# =============================================================================
# Анбор ва ҷойгирҳо — CRUD-и муқаррарӣ (manage)
# =============================================================================
class WarehouseViewSet(ProjectScopedViewSetMixin, _CatalogViewSet):
    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``). FK ихтиёрист ва
    #: анбори БЕ лоиҳа МАРКАЗӢ аст — вай ба ҳама дида мешавад, вагарна
    #: модули анбор барои ҳар касе ғайр аз соҳиб холӣ мешуд (аксари ширкатҳо
    #: як анбори марказӣ доранд). Ҳамон қарори ``finance.CostCenter``.
    project_scope_field = "project_id"
    project_scope_nullable = True

    queryset = Warehouse.objects.select_related("branch", "project").all()
    serializer_class = WarehouseSerializer
    audit_entity = "warehouse"
    filterset_fields = ["warehouse_type", "status", "branch", "project"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]

    def check_destroy_allowed(self, instance: Warehouse) -> None:
        # Анбори дорои захира ҳазф намешавад — таърихи ledger бе марказ мемонд.
        if StockItem.objects.filter(warehouse=instance, quantity_on_hand__gt=0).exists():
            raise err.Conflict(
                "Анбори дорои захира ҳазф намешавад.", details={"warehouse": str(instance.pk)}
            )


#: Занҷири волидайн то умқи ҳадди аксар — `location_depth` занҷирро сатр ба
#: сатр боло меравад; бе ин select_related ҳар зинаи дуртар аз `parent` як
#: SELECT-и нав мешуд (N+1 дар рӯйхати саҳифаи 200-сатра).
_PARENT_CHAIN = "__".join(["parent"] * max(MAX_LOCATION_DEPTH - 1, 1))


class WarehouseLocationViewSet(ProjectScopedViewSetMixin, _CatalogViewSet):
    #: Ҷойгир ба анбор баста аст — доираро аз ҳамон ҷо мегирад. Бе ин,
    #: сохтори анбори лоиҳаи бегона аз ин сарҳад мебаромад.
    project_scope_field = "warehouse__project_id"
    project_scope_nullable = True

    queryset = WarehouseLocation.objects.select_related("warehouse", _PARENT_CHAIN).all()
    serializer_class = WarehouseLocationSerializer
    audit_entity = "warehouse_location"
    filterset_fields = ["warehouse", "parent", "kind", "is_active"]
    search_fields = ["code"]
    ordering_fields = ["code", "created_at"]
    ordering = ["code"]

    def check_destroy_allowed(self, instance: WarehouseLocation) -> None:
        if (
            instance.children.exists()
            or StockItem.objects.filter(location=instance, quantity_on_hand__gt=0).exists()
        ):
            raise err.Conflict(
                "Ҷойгири дорои зерҷойгир ё захира ҳазф намешавад.",
                details={"location": str(instance.pk)},
            )


# =============================================================================
# StockItem — READ-ONLY
# =============================================================================
class StockItemViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Балансро танҳо ҳаракат тағйир медиҳад — PUT/PATCH/DELETE 405."""

    #: ``StockItem`` майдони лоиҳа НАДОРАД — банди он ба лоиҳа тавассути
    #: анбор меравад (ҳамон роҳе, ки ``services_analytics.stock_value``
    #: истифода мебарад).
    project_scope_field = "warehouse__project_id"
    project_scope_nullable = True

    queryset = StockItem.objects.select_related(
        "warehouse", "location", "material", "batch", "serial"
    ).all()
    serializer_class = StockItemSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    # «default» ин ҷо ҚАСДАН view аст, на deny-all: viewset сирф хониш аст
    # (http_method_names танҳо GET) ва деny-all методи нораворо ба 403
    # мебурд, дар ҳоле ки ҷавоби дуруст 405 аст — «чунин амал вуҷуд надорад».
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "default": VIEW_PERMISSION,
    }
    http_method_names = ["get", "head", "options"]
    filterset_fields = ["warehouse", "location", "material", "batch"]
    ordering_fields = ["created_at", "quantity_on_hand"]
    ordering = ["created_at"]
    audit_entity = "stock_item"


# =============================================================================
# Ҳаракатҳо
# =============================================================================
class StockMovementViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    #: Ҳаракат ба анбори МАНБАЪ баста аст. ``destination_warehouse``
    #: ҚАСДАН санҷида намешавад: ҷуфти интиқол ду сатр месозад ва ҳар
    #: тарафи он дар анбори худ намоён мемонад — вагарна нимаи ledger аз
    #: соҳиби анбори қабулкунанда пинҳон мешуд.
    project_scope_field = "warehouse__project_id"
    project_scope_nullable = True

    queryset = (
        StockMovement.objects.select_related(
            "warehouse", "destination_warehouse", "reversed_movement"
        )
        .prefetch_related("lines")
        .all()
    )
    serializer_class = StockMovementSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["warehouse", "movement_type", "status"]
    ordering_fields = ["created_at", "number", "posted_at"]
    ordering = ["-created_at"]
    audit_entity = services_stock.AUDIT_ENTITY_MOVEMENT
    detail_serializer_class = StockMovementSerializer

    def get_required_permission(self, request) -> str:
        if self.action in {"list", "retrieve"}:
            return VIEW_PERMISSION
        if self.action == "create":
            movement_type = request.data.get("movement_type")
            return _MOVEMENT_TYPE_PERMISSION.get(movement_type, _PERMISSION_DENY_ALL)
        if self.action == "reverse":
            return ADJUST_PERMISSION
        if self.action in {"post_movement", "cancel"}:
            movement_type = (
                StockMovement.objects.for_company(request.company)
                .filter(pk=self.kwargs.get("pk"))
                .order_by()
                .values_list("movement_type", flat=True)
                .first()
            )
            if movement_type is None:
                # Сатр нест ё бегона — иҷозати view кофист, get_object 404 медиҳад.
                return VIEW_PERMISSION
            return _MOVEMENT_TYPE_PERMISSION.get(movement_type, _PERMISSION_DENY_ALL)
        return _PERMISSION_DENY_ALL

    @extend_schema(
        tags=["warehouse-stock"],
        request=StockMovementCreateSerializer,
        responses=StockMovementSerializer,
    )
    @idempotent("stock_movement_create", required=False)
    def create(self, request, *args, **kwargs):
        write = StockMovementCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        movement = services_stock.create_movement(
            request.company,
            actor=request.user,
            movement_type=data["movement_type"],
            warehouse=data["warehouse"],
            lines=data["lines"],
            reference_type=data.get("reference_type", ""),
            reference_id=data.get("reference_id", ""),
            reason=data.get("reason", ""),
        )
        self._record("created", movement, severity="notice")
        return Response(self._render(movement), status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["warehouse-stock"],
        request=MovementActionSerializer,
        responses=StockMovementSerializer,
    )
    @action(detail=True, methods=["post"], url_path="post")
    @idempotent("stock_movement_post", required=False)
    def post_movement(self, request, pk=None):
        payload = MovementActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        movement = self.get_object()
        posted = services_stock.post_movement(
            movement,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
        )
        self._record("posted", posted, severity="notice")
        return Response(self._render(posted))

    @extend_schema(
        tags=["warehouse-stock"],
        request=MovementReverseSerializer,
        responses=StockMovementSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("stock_movement_reverse", required=False)
    def reverse(self, request, pk=None):
        payload = MovementReverseSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        movement = self.get_object()
        reversal = services_stock.reverse_movement(
            movement,
            actor=request.user,
            reason=payload.validated_data["reason"],
            expected_version=payload.validated_data["expected_version"],
        )
        self._record(
            "reversed", movement, severity="notice", reason=payload.validated_data["reason"]
        )
        return Response(self._render(reversal))

    @extend_schema(
        tags=["warehouse-stock"],
        request=MovementActionSerializer,
        responses=StockMovementSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        payload = MovementActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        movement = self.get_object()
        cancelled = services_stock.cancel_movement(
            movement,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
        )
        self._record("cancelled", cancelled, severity="notice")
        return Response(self._render(cancelled))


# =============================================================================
# Интиқол — ҷуфти атомӣ
# =============================================================================
class TransferViewSet(AuditContextMixin, viewsets.ViewSet):
    """POST /warehouse/transfers/ — transfer_out + transfer_in дар як transaction.

    *** ЧАРО ИН ҶО САБТИ АУДИТИ ХУДРО ДОРАД ***

    Ин ягона роҳи навиштани захира аст, ки аз ``InventoryViewSetMixin``
    намегузарад: вай ``ViewSet``-и оддист, queryset надорад ва бинобар ин
    ҳеҷ гоҳ ба ``_record`` намерасид. ``services_stock`` низ ягон
    ``audit.record`` надорад. Дар натиҷа ЯГОНА амалиёте, ки миқдорро аз як
    ҷои ҷисмонӣ ба ҷои дигар мебарад, дар журнал ҲЕҶ пайраҳа намемонд —
    дар стеки зинда интиқоли воқеии ``TRF-2026-000003/000004`` (30 кг) сохта
    шуд ва ``/api/v1/audit-events/?page_size=20`` ягон сатр нишон надод, дар
    ҳоле ки ҳамон қабули оддӣ ду сатр (``created`` + ``posted``) медод.
    Аз нигоҳи тафтишот ин маънои «мол гум шуд ва ҳеҷ кас ҳеҷ чиз накард»-ро
    дошт.

    Сатр ПАС аз transaction навишта мешавад: интиқоли нокомшуда набояд дар
    журнал бошад. ``old_values``/``new_values`` маҳз ҳамон чизеро мегиранд,
    ки тафтишотчӣ мепурсад — аз КАДОМ анбор, ба КАДОМ анбор, кадом мол,
    чанд.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    required_permissions = {
        "create": TRANSFER_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    #: Ҳамон slug-и ``StockMovementViewSet`` — ҳарду тарафи ledger дар
    #: журнал зери ЯК навъи объект ҷамъ мешаванд ва филтри ``?entity_type=``
    #: интиқолро аз ҳаракати оддӣ ҷудо намекунад.
    audit_entity = services_stock.AUDIT_ENTITY_MOVEMENT

    def get_serializer_context(self) -> dict:
        return {
            "request": self.request,
            "company": getattr(self.request, "company", None),
            "membership": getattr(self.request, "membership", None),
        }

    @staticmethod
    def _warehouse_snapshot(warehouse, movement) -> dict:
        return {
            "warehouse_id": str(warehouse.pk),
            "warehouse_code": warehouse.code,
            "warehouse_name": warehouse.name,
            "project_id": str(warehouse.project_id) if warehouse.project_id else None,
            "movement_number": movement.number,
            "movement_id": str(movement.pk),
        }

    @extend_schema(
        tags=["warehouse-stock"],
        request=TransferSerializer,
        responses=StockMovementSerializer(many=True),
    )
    @idempotent("stock_transfer_create", required=False)
    def create(self, request):
        write = TransferSerializer(data=request.data, context=self.get_serializer_context())
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        source = data["source_warehouse"]
        destination = data["destination_warehouse"]
        with transaction.atomic():
            out_movement, in_movement = services_stock.transfer(
                source,
                destination,
                data["lines"],
                actor=request.user,
            )
        audit.record(
            "stock_movement.transferred",
            company=request.company,
            actor=request.user,
            membership=getattr(request, "membership", None),
            entity_type=self.audit_entity,
            entity_id=out_movement.pk,
            entity_label=f"{out_movement.number} → {in_movement.number}"[:255],
            old_values=self._warehouse_snapshot(source, out_movement),
            new_values={
                **self._warehouse_snapshot(destination, in_movement),
                "lines": [
                    {
                        "material_id": str(line["material"].pk),
                        "material_sku": line["material"].sku,
                        "quantity": str(line["quantity"]),
                        "unit": line["unit"].code,
                    }
                    for line in data["lines"]
                ],
            },
            severity="notice",
            request=request,
        )
        serializer = StockMovementSerializer(
            [out_movement, in_movement], many=True, context=self.get_serializer_context()
        )
        return Response(serializer.data, status=http_status.HTTP_201_CREATED)


# =============================================================================
# Банд
# =============================================================================
class StockReservationViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    #: Банд майдони ХУДИ лоиҳа дорад — ҳамон майдонро мегирем, на роҳи
    #: анбор: банди лоиҳаи A дар анбори марказӣ бояд ба лоиҳаи A тааллуқ
    #: дошта бошад. FK ихтиёрист (банди бе лоиҳа = захираи умумиширкатӣ).
    project_scope_field = "project_id"
    project_scope_nullable = True

    queryset = StockReservation.objects.select_related("warehouse", "material", "batch").all()
    serializer_class = StockReservationSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": ISSUE_PERMISSION,
        "release": ISSUE_PERMISSION,
        "consume": ISSUE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["warehouse", "material", "status", "project", "task"]
    ordering_fields = ["created_at", "expires_at"]
    ordering = ["-created_at"]
    audit_entity = services_stock.AUDIT_ENTITY_RESERVATION
    detail_serializer_class = StockReservationSerializer

    @extend_schema(
        tags=["warehouse-stock"],
        request=StockReservationCreateSerializer,
        responses=StockReservationSerializer,
    )
    @idempotent("stock_reservation_create", required=False)
    def create(self, request, *args, **kwargs):
        write = StockReservationCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        reservation = services_stock.reserve(
            data["warehouse"],
            data["material"],
            data["quantity"],
            batch=data.get("batch"),
            project=data.get("project"),
            task=data.get("task"),
            expires_at=data.get("expires_at"),
            actor=request.user,
        )
        self._record("created", reservation, severity="notice")
        return Response(self._render(reservation), status=http_status.HTTP_201_CREATED)

    @extend_schema(tags=["warehouse-stock"], responses=StockReservationSerializer)
    @action(detail=True, methods=["post"])
    def release(self, request, pk=None):
        reservation = self.get_object()
        released = services_stock.release_reservation(reservation, actor=request.user)
        self._record("released", released, severity="notice")
        return Response(self._render(released))

    @extend_schema(tags=["warehouse-stock"], responses=StockMovementSerializer)
    @action(detail=True, methods=["post"])
    def consume(self, request, pk=None):
        reservation = self.get_object()
        movement = services_stock.consume_reservation(reservation, actor=request.user)
        self._record("consumed", reservation, severity="notice")
        return Response(
            StockMovementSerializer(movement, context=self.get_serializer_context()).data
        )


# =============================================================================
# Барӯйхатгирӣ
# =============================================================================
class StockCountViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    #: Барӯйхатгирӣ ҳамеша дар як анбор мегузарад — доира аз ҳамон ҷо.
    project_scope_field = "warehouse__project_id"
    project_scope_nullable = True

    queryset = StockCount.objects.select_related("warehouse").prefetch_related("lines").all()
    serializer_class = StockCountSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": AUDIT_PERMISSION,
        "start": AUDIT_PERMISSION,
        "submit": AUDIT_PERMISSION,
        "approve": AUDIT_PERMISSION,
        "post_count": AUDIT_PERMISSION,
        "cancel": AUDIT_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["warehouse", "status"]
    ordering_fields = ["created_at", "number"]
    ordering = ["-created_at"]
    audit_entity = services_stock.AUDIT_ENTITY_COUNT
    detail_serializer_class = StockCountSerializer

    @extend_schema(
        tags=["warehouse-stock"],
        request=StockCountCreateSerializer,
        responses=StockCountSerializer,
    )
    @idempotent("stock_count_create", required=False)
    def create(self, request, *args, **kwargs):
        write = StockCountCreateSerializer(data=request.data, context=self.get_serializer_context())
        write.is_valid(raise_exception=True)
        count = services_stock.create_count(write.validated_data["warehouse"], actor=request.user)
        self._record("created", count, severity="notice")
        return Response(self._render(count), status=http_status.HTTP_201_CREATED)

    def _versioned_action(self, request, service_func, action_name: str, **extra):
        payload = MovementActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        count = self.get_object()
        result = service_func(
            count,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            **extra,
        )
        self._record(action_name, count, severity="notice")
        return result

    @extend_schema(
        tags=["warehouse-stock"], request=MovementActionSerializer, responses=StockCountSerializer
    )
    @action(detail=True, methods=["post"])
    def start(self, request, pk=None):
        result = self._versioned_action(request, services_stock.start_count, "started")
        return Response(self._render(result))

    @extend_schema(
        tags=["warehouse-stock"], request=StockCountSubmitSerializer, responses=StockCountSerializer
    )
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        payload = StockCountSubmitSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        count = self.get_object()
        result = services_stock.submit_count(
            count,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            counted_lines=payload.validated_data["lines"],
        )
        self._record("submitted", result, severity="notice")
        return Response(self._render(result))

    @extend_schema(
        tags=["warehouse-stock"], request=MovementActionSerializer, responses=StockCountSerializer
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        result = self._versioned_action(request, services_stock.approve_count, "approved")
        return Response(self._render(result))

    @extend_schema(
        tags=["warehouse-stock"], request=MovementActionSerializer, responses=StockCountSerializer
    )
    @action(detail=True, methods=["post"], url_path="post")
    @idempotent("stock_count_post", required=False)
    def post_count(self, request, pk=None):
        self._versioned_action(request, services_stock.post_count, "posted")
        count = self.get_object()
        return Response(self._render(count))

    @extend_schema(
        tags=["warehouse-stock"], request=MovementActionSerializer, responses=StockCountSerializer
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        result = self._versioned_action(request, services_stock.cancel_count, "cancelled")
        return Response(self._render(result))
