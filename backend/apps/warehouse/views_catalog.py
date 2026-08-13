"""API-и феҳристи мавод (Phase 6.3).

Се қоидаи ҳатмии viewset-ҳои ин лоиҳа (ҳамон услуби `construction.views_*`):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ҲАМЕША ба коди «ҳеҷ кас надорад» баста аст — `HasPermission`
   қимати холиро ҳамчун ИҶОЗАТ мешуморад, бинобар ин action-и нави
   фаромӯшшуда бе ин пешфарз кушода мемонд.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update`` меравад** — `InventoryViewSetMixin.update` ва
   `atomic_locked` инро медиҳанд.
3. **DELETE = soft-delete бо version.** Сатр аз `objects` пинҳон мешавад,
   вале дар база мемонад (аудит ва барқарорсозӣ). Воҳид/категорияи
   истифодашаванда ҳазф намешавад — 409, на SET_NULL-и хомӯш.
"""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from .models_catalog import (
    MAX_CATEGORY_DEPTH,
    Material,
    MaterialBarcode,
    MaterialCategory,
    UnitConversion,
    UnitOfMeasure,
)
from .serializers_catalog import (
    MaterialArchiveSerializer,
    MaterialBarcodeSerializer,
    MaterialCategorySerializer,
    MaterialSerializer,
    UnitConversionSerializer,
    UnitOfMeasureSerializer,
)

VIEW_PERMISSION = "warehouse.view"
MANAGE_PERMISSION = "warehouse.manage"

#: Коди «ҳеҷ кас надорад» — ниг. шарҳи модул (ҳамон доми Phase 5).
_PERMISSION_DENY_ALL = "warehouse.__unmapped_action__"

_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_PERMISSION,
    "update": MANAGE_PERMISSION,
    "partial_update": MANAGE_PERMISSION,
    "destroy": MANAGE_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}


class _CatalogViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и умумии феҳрист: tenant-scope, version-lock, audit, soft-delete."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    required_permissions = _CRUD_PERMISSIONS
    # PUT нест — қарордоди лоиҳа PATCH-и қисмист.
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def check_destroy_allowed(self, instance) -> None:
        """Hook — синфи мушаххас истифодаи сатрро месанҷад (пешфарз: озод)."""

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            self.check_destroy_allowed(instance)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class UnitOfMeasureViewSet(_CatalogViewSet):
    queryset = UnitOfMeasure.objects.all()
    serializer_class = UnitOfMeasureSerializer
    audit_entity = "warehouse_unit"
    filterset_fields = ["category", "is_active"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]

    def check_destroy_allowed(self, instance: UnitOfMeasure) -> None:
        # Ҳазфи воҳиди истифодашаванда захира ва табдилҳоро бемаъно мекард;
        # PROTECT-и FK танҳо ҳазфи ҷисмониро мебандад, soft-delete-ро не.
        in_use = (
            Material.objects.filter(base_unit=instance).exists()
            or UnitConversion.objects.filter(from_unit=instance).exists()
            or UnitConversion.objects.filter(to_unit=instance).exists()
        )
        if in_use:
            raise err.Conflict(
                "Воҳид истифода мешавад ва ҳазф намешавад.",
                details={"unit": str(instance.pk)},
            )


class UnitConversionViewSet(_CatalogViewSet):
    queryset = UnitConversion.objects.select_related("from_unit", "to_unit").all()
    serializer_class = UnitConversionSerializer
    audit_entity = "warehouse_unit_conversion"
    filterset_fields = ["from_unit", "to_unit"]
    search_fields: list[str] = []
    ordering_fields = ["created_at"]
    ordering = ["created_at"]


#: Занҷири волидайн то умқи ҳадди аксар — `category_depth` занҷирро сатр ба
#: сатр боло меравад; бе ин ҳар зинаи дуртар аз `parent` дар рӯйхат як
#: SELECT-и нав мешуд (N+1, ҳамон дарси `views_stock._PARENT_CHAIN`).
_CATEGORY_PARENT_CHAIN = "__".join(["parent"] * max(MAX_CATEGORY_DEPTH - 1, 1))


class MaterialCategoryViewSet(_CatalogViewSet):
    queryset = MaterialCategory.objects.select_related(_CATEGORY_PARENT_CHAIN).all()
    serializer_class = MaterialCategorySerializer
    audit_entity = "warehouse_material_category"
    filterset_fields = ["parent"]
    search_fields = ["code", "name"]
    ordering_fields = ["sort_order", "code", "created_at"]
    ordering = ["sort_order", "code"]

    def check_destroy_allowed(self, instance: MaterialCategory) -> None:
        if instance.children.exists() or instance.materials.exists():
            raise err.Conflict(
                "Категорияи дорои зеркатегория ё мавод ҳазф намешавад.",
                details={"category": str(instance.pk)},
            )


class MaterialViewSet(_CatalogViewSet):
    """Феҳристи мавод: CRUD + ҷустуҷӯ/филтр + бойгонӣ бо version-lock."""

    queryset = Material.objects.select_related("category", "base_unit").all()
    serializer_class = MaterialSerializer
    audit_entity = "material"
    filterset_fields = ["material_type", "status", "category"]
    search_fields = ["sku", "name", "brand"]
    ordering_fields = ["sku", "name", "status", "created_at"]
    ordering = ["sku"]
    # DELETE нест: мавод таърихи ҳаракатҳо дорад — роҳи ягона бойгонист.
    http_method_names = ["get", "post", "patch", "head", "options"]
    required_permissions = {
        **_CRUD_PERMISSIONS,
        "archive": MANAGE_PERMISSION,
    }

    @idempotent("warehouse_material_create", required=False)
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @extend_schema(
        tags=["warehouse-catalog"],
        request=MaterialArchiveSerializer,
        responses=MaterialSerializer,
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Бойгонӣ: status=archived + archived_at, танҳо бо version-и дуруст.

        Амали такрорӣ (маводи аллакай бойгонишуда бо version-и дуруст)
        ҳолати ҷориро бармегардонад — 409 намедиҳад, зеро натиҷаи хостаи
        клиент аллакай ҳосил аст.
        """
        expected = self.get_expected_version()
        with transaction.atomic():
            material = self.locked_instance(expected_version=expected)
            if material.status != Material.Status.ARCHIVED:
                material.status = Material.Status.ARCHIVED
                material.archived_at = timezone.now()
                material.updated_by = request.user
                material.row_version += 1
                material.save(
                    update_fields=[
                        "status",
                        "archived_at",
                        "updated_by",
                        "row_version",
                        "updated_at",
                    ]
                )
                self._record("archived", material, severity="notice")
        return Response(self._render(material))


class MaterialBarcodeViewSet(_CatalogViewSet):
    """Штрих-кодҳо — na nested: филтр аз рӯи `?material=<uuid>`."""

    queryset = MaterialBarcode.objects.select_related("material").all()
    serializer_class = MaterialBarcodeSerializer
    audit_entity = "material_barcode"
    filterset_fields = ["material", "barcode_type"]
    search_fields = ["value"]
    ordering_fields = ["created_at", "value"]
    ordering = ["created_at"]
