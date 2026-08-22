from __future__ import annotations

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import ProjectScopedViewSetMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.files import services as file_services

# ``hooks`` қасдан ягона чизест, ки аз ``integrations`` гирифта мешавад: он
# сарҳади устувори «домен -> webhook» аст ва дар сатҳи модул ҳеҷ вобастагии
# вазнин (``httpx``, моделҳои integrations) намекашад.
from apps.integrations.hooks import publish_inventory_event
from apps.permissions.services import authz
from apps.projects import public_services as project_public_services
from apps.projects.models import Project
from apps.public_site import services as public_site_services
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.limit_registry import Limit

from . import (
    analytics,
    bulk,
    events,
    import_units,
    public_bulk,
    public_services,
    services,
    tasks,
)
from .feature_views import UnitFeaturesMixin
from .filters import UnitFilter
from .models import (
    Block,
    Building,
    Entrance,
    Floor,
    ImportJob,
    Unit,
    UnitDocument,
    UnitMedia,
    UnitStatusHistory,
    UnitType,
)
from .public_serializers import (
    BuildingPublicProfileSerializer,
    BuildingPublicProfileUpdateSerializer,
    FloorBulkSerializer,
    FloorPublicProfileSerializer,
    FloorPublicProfileUpdateSerializer,
    FloorReorderSerializer,
    PreviewResponseSerializer,
    PropertyPublicExpectedVersionSerializer,
)
from .serializers import (
    ArchiveSerializer,
    BlockSerializer,
    BlockWriteSerializer,
    BuildingChangeStatusSerializer,
    BuildingListSerializer,
    BuildingSerializer,
    BuildingWriteSerializer,
    BulkCreateSerializer,
    BulkUpdateSerializer,
    ChangePriceSerializer,
    ChangeStatusSerializer,
    EntranceSerializer,
    EntranceWriteSerializer,
    FloorSerializer,
    FloorWriteSerializer,
    ImportJobListSerializer,
    ImportJobSerializer,
    ImportUploadSerializer,
    RestoreSerializer,
    ReverseSaleSerializer,
    UnitDocumentSerializer,
    UnitDocumentWriteSerializer,
    UnitListSerializer,
    UnitMediaSerializer,
    UnitMediaWriteSerializer,
    UnitPriceHistorySerializer,
    UnitPublicBulkResultSerializer,
    UnitPublicBulkSerializer,
    UnitPublicProfileSerializer,
    UnitPublicProfileUpdateSerializer,
    UnitSerializer,
    UnitStatusHistorySerializer,
    UnitTypeSerializer,
    UnitTypeWriteSerializer,
    UnitWriteSerializer,
)


class BuildingViewSet(ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``). ``Building.project``
    #: FK-и ҲАТМист (``CASCADE``, бе ``null=True``) — бинои «беруни лоиҳа»
    #: вуҷуд надорад, бинобар ин ``nullable`` гузошта НАМЕШАВАД: сатри бе
    #: лоиҳа набояд ба ҳама намоён шавад, зеро он умуман сохта намешавад.
    project_scope_field = "project_id"
    audit_entity = "building"
    detail_serializer_class = BuildingSerializer
    queryset = Building.objects.select_related("project").all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "building.view",
        "retrieve": "building.view",
        "create": "building.create",
        "update": "building.update",
        "partial_update": "building.update",
        # Гузариш ҳамон дараҷаи `update`-ро мехоҳад; бекоркунӣ дар `services`
        # иҷозати иловагиро талаб мекунад.
        "change_status": "building.update",
        "archive": "building.archive",
        "restore": "building.restore",
        "chessboard": "unit.view",
        "public_profile": "buildings.public_view_config",
        "public_preview": "buildings.public_preview",
        "public_publish": "buildings.public_publish",
        "public_unpublish": "buildings.public_publish",
        "public_floors_bulk": "floors.public_manage",
        "public_floors_reorder": "floors.public_manage",
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_fields = ["project", "status", "construction_type", "is_active"]
    search_fields = ["name", "code", "building_number"]
    ordering_fields = ["name", "code", "sort_order", "created_at"]
    ordering = ["project", "sort_order", "name"]

    def get_required_permission(self, request):
        if self.action == "public_profile" and request.method == "PATCH":
            return "buildings.public_manage"
        if self.action == "public_floors_bulk" and request.data.get("action") == "publish":
            return "floors.public_publish"
        return self.required_permissions.get(self.action)

    def get_queryset(self):
        qs = super().get_queryset()
        include_archived = str(self.request.query_params.get("include_archived", "")).lower() in (
            "1",
            "true",
            "yes",
        )
        if not include_archived and self.action == "list":
            qs = qs.exclude(status=Building.Status.ARCHIVED)
        return qs

    def get_serializer_class(self):
        if self.action == "list":
            return BuildingListSerializer
        if self.action in ("create", "update", "partial_update"):
            return BuildingWriteSerializer
        return BuildingSerializer

    def _has_permission(self, code: str) -> bool:
        return authz.has_permission(self.request.membership, code)

    @extend_schema(
        tags=["buildings"], request=BuildingChangeStatusSerializer, responses=BuildingSerializer
    )
    @action(detail=True, methods=["post"], url_path="change-status")
    def change_status(self, request, pk=None):
        """Ҳолати биноро тағйир медиҳад (version ҳатмӣ, қулф дар service).

        Ин ягона роҳи навиштани `status` аст: `PATCH {"status": …}` ошкоро
        рад мешавад (ниг. `services.assert_status_not_in_payload`).
        """
        building = self.get_object()
        payload = BuildingChangeStatusSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        before = {"status": building.status}
        building = services.change_building_status(
            building,
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            has_permission=self._has_permission,
        )
        self._record(
            "status_changed",
            building,
            old=before,
            new={"status": building.status},
            severity="notice",
            reason=payload.validated_data.get("reason", ""),
        )
        return Response(BuildingSerializer(building).data)

    @extend_schema(tags=["buildings"], request=None, responses=BuildingSerializer)
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Биноро ба бойгонӣ мебарад — version ҳатмӣ ва сатр қулф мешавад."""
        expected = self.get_expected_version()
        # Ҳамон қоидаи Project: қулф танҳо дар дохили transaction кор мекунад.
        with transaction.atomic():
            building = self.locked_instance(expected_version=expected)
            building.status = Building.Status.ARCHIVED
            building.archived_at = timezone.now()
            building.is_active = False
            building.updated_by = request.user
            building.row_version += 1
            building.save(
                update_fields=[
                    "status",
                    "archived_at",
                    "is_active",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
        self._record("archived", building, severity="warning")
        return Response(BuildingSerializer(building).data)

    @extend_schema(tags=["buildings"], request=None, responses=BuildingSerializer)
    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        """Биноро аз бойгонӣ бармегардонад — version ҳатмист."""
        expected = self.get_expected_version()
        with transaction.atomic():
            building = self.locked_instance(expected_version=expected)
            building.status = Building.Status.DRAFT
            building.archived_at = None
            building.is_active = True
            building.updated_by = request.user
            building.row_version += 1
            building.save(
                update_fields=[
                    "status",
                    "archived_at",
                    "is_active",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
        self._record("restored", building, severity="notice")
        return Response(BuildingSerializer(building).data)

    @extend_schema(tags=["buildings"], responses=None)
    @action(detail=True, methods=["get"])
    def chessboard(self, request, pk=None):
        building = self.get_object()
        data = analytics.building_chessboard(
            request.company,
            building,
            entrance_id=request.query_params.get("entrance") or None,
            block_id=request.query_params.get("block") or None,
        )
        return Response(data)

    @extend_schema(
        tags=["buildings-public-config"],
        methods=["GET"],
        responses=BuildingPublicProfileSerializer,
    )
    @extend_schema(
        tags=["buildings-public-config"],
        methods=["PATCH"],
        request=BuildingPublicProfileUpdateSerializer,
        responses=BuildingPublicProfileSerializer,
    )
    @action(detail=True, methods=["get", "patch"], url_path="public-profile")
    def public_profile(self, request, pk=None):
        building = self.get_object()
        profile = public_services.ensure_profile(building)
        if request.method == "PATCH":
            serializer = BuildingPublicProfileUpdateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            fields = set(serializer.validated_data)
            if fields & {"cover_image", "hero_image", "og_image", "gallery"}:
                authz.require_permission(
                    request.membership,
                    "buildings.public_media_manage",
                )
            if "documents" in fields:
                authz.require_permission(
                    request.membership,
                    "buildings.public_document_manage",
                )
            if "floors" in fields and any(
                "plan_image" in row for row in serializer.validated_data["floors"]
            ):
                authz.require_permission(
                    request.membership,
                    "buildings.public_media_manage",
                )
            profile = public_services.update_profile(
                profile,
                dict(serializer.validated_data),
                actor=request.user,
                request=request,
            )
        return Response(
            BuildingPublicProfileSerializer(public_services.internal_payload(profile)).data
        )

    @extend_schema(
        tags=["buildings-public-config"],
        request=None,
        responses=PreviewResponseSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public-profile/preview")
    def public_preview(self, request, pk=None):
        building = self.get_object()
        profile = public_services.ensure_profile(building)
        project_profile = project_public_services.ensure_profile(building.project)
        token, expires_in = public_services.issue_preview_token(
            profile,
            actor=request.user,
            request=request,
        )
        site = public_site_services.ensure_site_settings(request.company)
        locale = site.default_locale
        prefix = f"/c/{site.path_slug}" if site.path_slug else ""
        data = {
            "token": token,
            "expires_in": expires_in,
            "url": (
                f"{prefix}/{locale}/projects/{project_profile.public_slug}"
                f"/buildings/{profile.public_slug}?preview_token={token}"
            ),
        }
        return Response(PreviewResponseSerializer(data).data)

    @extend_schema(
        tags=["buildings-public-config"],
        request=PropertyPublicExpectedVersionSerializer,
        responses=BuildingPublicProfileSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public-profile/publish")
    def public_publish(self, request, pk=None):
        serializer = PropertyPublicExpectedVersionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = public_services.publish_profile(
            public_services.ensure_profile(self.get_object()),
            expected_version=serializer.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(
            BuildingPublicProfileSerializer(public_services.internal_payload(profile)).data
        )

    @extend_schema(
        tags=["buildings-public-config"],
        request=PropertyPublicExpectedVersionSerializer,
        responses=BuildingPublicProfileSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public-profile/unpublish")
    def public_unpublish(self, request, pk=None):
        serializer = PropertyPublicExpectedVersionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = public_services.unpublish_profile(
            public_services.ensure_profile(self.get_object()),
            expected_version=serializer.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(
            BuildingPublicProfileSerializer(public_services.internal_payload(profile)).data
        )

    @extend_schema(
        tags=["buildings-public-config"],
        request=FloorReorderSerializer,
        responses=FloorPublicProfileSerializer(many=True),
    )
    @action(detail=True, methods=["post"], url_path="public-floors/reorder")
    def public_floors_reorder(self, request, pk=None):
        serializer = FloorReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = public_services.ensure_profile(self.get_object())
        floors = public_services.reorder_floors(
            profile,
            list(serializer.validated_data["items"]),
            actor=request.user,
            request=request,
        )
        return Response(
            FloorPublicProfileSerializer(
                [public_services._floor_internal_payload(row) for row in floors],
                many=True,
            ).data
        )

    @extend_schema(
        tags=["buildings-public-config"],
        request=FloorBulkSerializer,
        responses=FloorPublicProfileSerializer(many=True),
    )
    @action(detail=True, methods=["post"], url_path="public-floors/bulk")
    def public_floors_bulk(self, request, pk=None):
        serializer = FloorBulkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        floors = public_services.bulk_update_floors(
            public_services.ensure_profile(self.get_object()),
            action=serializer.validated_data["action"],
            items=list(serializer.validated_data["items"]),
            actor=request.user,
            request=request,
        )
        return Response(
            FloorPublicProfileSerializer(
                [public_services._floor_internal_payload(row) for row in floors],
                many=True,
            ).data
        )


class _StructureViewSet(ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Shared config for Block/Entrance/Floor (soft-delete on destroy).

    *** ДОИРАИ ЛОИҲА ***

    Ҳар се модел майдони ``project`` НАДОРАНД — онҳо тавассути ``building``
    ба лоиҳа мерасанд, ва ``Building.project`` ҳатмист. Аз ин рӯ роҳ ин ҷо
    ЯК бор эълон мешавад ва ``nullable`` лозим нест: блок/даромадгоҳ/ошёнаи
    «бе бино» вуҷуд надорад (``building`` дар ҳар се ``CASCADE``-и ҳатмист).
    """

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "building__project_id"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def perform_destroy(self, instance):
        instance.soft_delete(by=self.request.user)
        self._record("archived", instance, severity="warning")


class BlockViewSet(_StructureViewSet):
    audit_entity = "block"
    detail_serializer_class = BlockSerializer
    queryset = Block.objects.select_related("building").all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "block.view",
        "retrieve": "block.view",
        "create": "block.manage",
        "update": "block.manage",
        "partial_update": "block.manage",
        "destroy": "block.manage",
    }
    filterset_fields = ["building", "is_active"]
    search_fields = ["name", "code"]
    ordering_fields = ["sort_order", "name", "created_at"]

    def get_serializer_class(self):
        return (
            BlockWriteSerializer
            if self.action in ("create", "update", "partial_update")
            else BlockSerializer
        )


class EntranceViewSet(_StructureViewSet):
    audit_entity = "entrance"
    detail_serializer_class = EntranceSerializer
    queryset = Entrance.objects.select_related("building", "block").all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "entrance.view",
        "retrieve": "entrance.view",
        "create": "entrance.manage",
        "update": "entrance.manage",
        "partial_update": "entrance.manage",
        "destroy": "entrance.manage",
    }
    filterset_fields = ["building", "block", "is_active"]
    search_fields = ["name", "code"]
    ordering_fields = ["sort_order", "code", "created_at"]

    def get_serializer_class(self):
        return (
            EntranceWriteSerializer
            if self.action in ("create", "update", "partial_update")
            else EntranceSerializer
        )


class FloorViewSet(_StructureViewSet):
    audit_entity = "floor"
    detail_serializer_class = FloorSerializer
    queryset = Floor.objects.select_related("building", "block", "entrance").all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "floor.view",
        "retrieve": "floor.view",
        "create": "floor.manage",
        "update": "floor.manage",
        "partial_update": "floor.manage",
        "destroy": "floor.manage",
        "public_profile": "buildings.public_view_config",
        "public_preview": "buildings.public_preview",
        "public_publish": "floors.public_publish",
        "public_unpublish": "floors.public_publish",
    }
    filterset_fields = ["building", "block", "entrance", "floor_type", "is_active"]
    ordering_fields = ["number", "sort_order", "created_at"]
    ordering = ["building", "number"]

    def get_required_permission(self, request):
        if self.action == "public_profile" and request.method == "PATCH":
            return "floors.public_manage"
        return self.required_permissions.get(self.action)

    def get_serializer_class(self):
        return (
            FloorWriteSerializer
            if self.action in ("create", "update", "partial_update")
            else FloorSerializer
        )

    @extend_schema(
        tags=["floors-public-config"],
        methods=["GET"],
        responses=FloorPublicProfileSerializer,
    )
    @extend_schema(
        tags=["floors-public-config"],
        methods=["PATCH"],
        request=FloorPublicProfileUpdateSerializer,
        responses=FloorPublicProfileSerializer,
    )
    @action(detail=True, methods=["get", "patch"], url_path="public-profile")
    def public_profile(self, request, pk=None):
        floor = self.get_object()
        profile = public_services.ensure_floor_profile(floor)
        if request.method == "PATCH":
            serializer = FloorPublicProfileUpdateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            if "plan_image" in serializer.validated_data:
                authz.require_permission(
                    request.membership,
                    "buildings.public_media_manage",
                )
            profile = public_services.update_floor_profile(
                profile,
                dict(serializer.validated_data),
                actor=request.user,
                request=request,
            )
        return Response(
            FloorPublicProfileSerializer(public_services._floor_internal_payload(profile)).data
        )

    @extend_schema(
        tags=["floors-public-config"],
        request=None,
        responses=PreviewResponseSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public-profile/preview")
    def public_preview(self, request, pk=None):
        profile = public_services.ensure_floor_profile(self.get_object())
        building_profile = profile.building_profile
        project_profile = project_public_services.ensure_profile(profile.floor.building.project)
        token, expires_in = public_services.issue_floor_preview_token(
            profile,
            actor=request.user,
            request=request,
        )
        site = public_site_services.ensure_site_settings(request.company)
        locale = site.default_locale
        prefix = f"/c/{site.path_slug}" if site.path_slug else ""
        data = {
            "token": token,
            "expires_in": expires_in,
            "url": (
                f"{prefix}/{locale}/projects/{project_profile.public_slug}"
                f"/buildings/{building_profile.public_slug}/floors/"
                f"{profile.public_identifier}?preview_token={token}"
            ),
        }
        return Response(PreviewResponseSerializer(data).data)

    @extend_schema(
        tags=["floors-public-config"],
        request=PropertyPublicExpectedVersionSerializer,
        responses=FloorPublicProfileSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public-profile/publish")
    def public_publish(self, request, pk=None):
        serializer = PropertyPublicExpectedVersionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = public_services.publish_floor_profile(
            public_services.ensure_floor_profile(self.get_object()),
            expected_version=serializer.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(
            FloorPublicProfileSerializer(public_services._floor_internal_payload(profile)).data
        )

    @extend_schema(
        tags=["floors-public-config"],
        request=PropertyPublicExpectedVersionSerializer,
        responses=FloorPublicProfileSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public-profile/unpublish")
    def public_unpublish(self, request, pk=None):
        serializer = PropertyPublicExpectedVersionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = public_services.unpublish_floor_profile(
            public_services.ensure_floor_profile(self.get_object()),
            expected_version=serializer.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(
            FloorPublicProfileSerializer(public_services._floor_internal_payload(profile)).data
        )


class UnitViewSet(
    UnitFeaturesMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    #: Доираи лоиҳа. Роҳ ҚАСДАН аз ``building`` меравад, на аз сутуни
    #: ``Unit.project``: ҳарду мавҷуданд ва ``services.validate_unit_parents``
    #: баробарии онҳоро ҳангоми сохтан талаб мекунад, вале ``building`` роҳи
    #: СОХТОРист, дар ҳоле ки ``project`` нусхаи денормализатсияшуда аст.
    #: Такя ба нусха маънои онро дошт, ки ҳар ҷои нави навиштани ``project``
    #: метавонад доираро хомӯшона гум кунад. ``building`` ҳатмист ва аллакай
    #: дар ``select_related`` аст — ҷамъи иловагӣ намедиҳад.
    project_scope_field = "building__project_id"
    audit_entity = "unit"
    detail_serializer_class = UnitSerializer
    queryset = Unit.objects.select_related(
        "project", "building", "block", "entrance", "floor", "unit_type"
    ).all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "unit.view",
        "retrieve": "unit.view",
        "create": "unit.create",
        "update": "unit.update",
        "partial_update": "unit.update",
        "archive": "unit.archive",
        "restore": "unit.restore",
        "change_status": "unit.change_status",
        "change_price": "unit.change_price",
        "status_history": "unit_status_history.view",
        "price_history": "unit_price_history.view",
        "bulk_create": "unit.bulk_create",
        "bulk_update": "unit.bulk_update",
        "reverse_sale": "unit.reverse_sale",
        "allowed_actions": "unit.view",
        # --- Phase 4.5: каталоги оммавии квартираҳо ---
        "public_profile": "units.public_view_config",
        "public_preview": "units.public_preview",
        "public_publish": "units.public_publish",
        "public_unpublish": "units.public_publish",
        "public_bulk": "units.public_bulk_manage",
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_class = UnitFilter
    search_fields = [
        "number",
        "code",
        "label",
        "internal_code",
        "cadastral_number",
        "external_reference",
    ]
    ordering_fields = [
        "number",
        "floor_number",
        "position",
        "total_area",
        "price_per_m2",
        "base_price",
        "final_price",
        "availability_date",
        "created_at",
        "updated_at",
    ]
    ordering = ["building", "floor_number", "position", "number"]

    def get_queryset(self):
        qs = super().get_queryset()
        include_archived = str(self.request.query_params.get("include_archived", "")).lower() in (
            "1",
            "true",
            "yes",
        )
        if not include_archived and self.action == "list":
            qs = qs.exclude(status=Unit.Status.ARCHIVED)
        return qs

    def get_required_permission(self, request):
        """Дидан аз ТАҒЙИР ҷудост — ҳамон қоидаи ``BuildingViewSet``.

        ``GET .../public/`` бо ``units.public_view_config`` кифоя аст, вале
        ``PATCH`` ҳатман ``units.public_manage`` мехоҳад: корманде, ки танҳо
        танзимотро дида метавонад, набояд онро тағйир диҳад.

        Ҳамаи ҳолатҳои дигар ба ``super()`` мегузаранд, на ба
        ``required_permissions``-и мустақим: ``UnitFeaturesMixin`` низ ҳамин
        метод дорад ва ``features`` (GET vs POST)-ро он ҳал мекунад. Хондани
        мустақими луғат он қоидаро хомӯшона мекушт ва POST-и феатура бе
        иҷозат мегузашт.
        """
        if self.action == "public_profile" and request.method == "PATCH":
            return "units.public_manage"
        return super().get_required_permission(request)

    def get_serializer_class(self):
        if self.action == "list":
            return UnitListSerializer
        if self.action in ("create", "update", "partial_update"):
            return UnitWriteSerializer
        return UnitSerializer

    def _broadcast(self, event, unit, **extra):
        """Пахши realtime + webhook-и берунӣ бо ЯК payload.

        Webhook ҳатман пас аз commit меравад (``publish_inventory_event``):
        ин метод дар дохили транзаксияи action даъват мешавад ва мизоҷи берунӣ
        набояд тағйироти rollback-шударо бигирад.
        """
        payload = {
            "unit_id": str(unit.id),
            "building_id": str(unit.building_id),
            "status": unit.status,
            **extra,
        }
        events.broadcast_inventory(self.request.company.id, event, payload)
        publish_inventory_event(self.request.company.id, event, payload)

    def perform_create(self, serializer):
        """Ҳадди ``units`` — банди ҷой дар ҳамон транзаксияи сохтан.

        Ҳамон далели ``ProjectViewSet.perform_create``: қулфи обуна ва
        ``INSERT`` бояд як транзаксия бошанд, вагарна ду дархости ҳамзамон
        ҳарду мегузаранд. Broadcast БЕРУН аз транзаксия мемонад — ҳодисаи
        WS набояд ба навиштан таъсир кунад.
        """
        with transaction.atomic():
            entitlements.consume_slot(self.request.company, Limit.UNITS)
            super().perform_create(serializer)
        self._broadcast(events.UNIT_CREATED, serializer.instance)

    @extend_schema(tags=["units"], request=ArchiveSerializer, responses=UnitSerializer)
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Объектро ба бойгонӣ мебарад — бо version-и ҳатмӣ, қулф ва сабаб."""
        payload = ArchiveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reason = payload.validated_data.get("reason", "")
        expected = self.get_expected_version()

        with transaction.atomic():
            unit = self.locked_instance(expected_version=expected)
            if unit.status == Unit.Status.ARCHIVED:
                raise err.Conflict(
                    "Объект аллакай дар бойгонӣ аст.",
                    details={"status": unit.status, "reason": "already_archived"},
                )
            previous_status = unit.status
            version_before = unit.row_version
            unit.status = Unit.Status.ARCHIVED
            unit.archived_at = timezone.now()
            unit.is_active = False
            unit.updated_by = request.user
            unit.row_version += 1
            unit.save(
                update_fields=[
                    "status",
                    "archived_at",
                    "is_active",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
            UnitStatusHistory.objects.create(
                company=unit.company,
                unit=unit,
                from_status=previous_status,
                to_status=Unit.Status.ARCHIVED,
                reason=reason,
                source=UnitStatusHistory.Source.MANUAL,
                metadata={"previous_status": previous_status},
                version_before=version_before,
                version_after=unit.row_version,
                changed_by=request.user,
            )
        self._record("archived", unit, severity="warning", reason=reason)
        self._broadcast(events.UNIT_ARCHIVED, unit)
        return Response(UnitSerializer(unit).data)

    @extend_schema(tags=["units"], request=RestoreSerializer, responses=UnitSerializer)
    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        """Объектро аз бойгонӣ бармегардонад.

        Ҳолати пешина аз таърих гирифта мешавад; агар он дастрас набошад ё
        барои барқарорсозӣ мувофиқ набошад, ба `draft` бармегардад.
        """
        payload = RestoreSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reason = payload.validated_data.get("reason", "")
        expected = self.get_expected_version()

        with transaction.atomic():
            unit = self.locked_instance(expected_version=expected)
            if unit.status != Unit.Status.ARCHIVED:
                raise err.Conflict(
                    "Танҳо объекти бойгонишударо барқарор кардан мумкин аст.",
                    details={"status": unit.status, "reason": "not_archived"},
                )
            last_archive = (
                UnitStatusHistory.objects.filter(unit=unit, to_status=Unit.Status.ARCHIVED)
                .order_by("-created_at")
                .first()
            )
            previous = (
                (last_archive.metadata or {}).get("previous_status") if last_archive else None
            )
            restorable = {
                Unit.Status.DRAFT,
                Unit.Status.AVAILABLE,
                Unit.Status.BLOCKED,
                Unit.Status.NOT_FOR_SALE,
            }
            target = previous if previous in restorable else Unit.Status.DRAFT

            version_before = unit.row_version
            unit.status = target
            unit.archived_at = None
            unit.is_active = True
            unit.updated_by = request.user
            unit.row_version += 1
            unit.save(
                update_fields=[
                    "status",
                    "archived_at",
                    "is_active",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
            UnitStatusHistory.objects.create(
                company=unit.company,
                unit=unit,
                from_status=Unit.Status.ARCHIVED,
                to_status=target,
                reason=reason,
                source=UnitStatusHistory.Source.MANUAL,
                metadata={"restored_to": target},
                version_before=version_before,
                version_after=unit.row_version,
                changed_by=request.user,
            )
        self._record("restored", unit, severity="notice", reason=reason)
        self._broadcast(events.UNIT_RESTORED, unit)
        return Response(UnitSerializer(unit).data)

    @extend_schema(tags=["units"], request=ChangeStatusSerializer, responses=UnitSerializer)
    @action(detail=True, methods=["post"], url_path="change-status")
    def change_status(self, request, pk=None):
        """Ҳолати объектро тағйир медиҳад (version ҳатмӣ, қулф дар service)."""
        unit = self.get_object()
        payload = ChangeStatusSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        expected = self.get_expected_version()
        before = {"status": unit.status}
        unit, _history = services.change_unit_status(
            unit,
            to_status=payload.validated_data["to_status"],
            expected_version=expected,
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            has_permission=self._has_permission,
        )
        self._record(
            "status_changed",
            unit,
            old=before,
            new={"status": unit.status},
            severity="notice",
            reason=payload.validated_data.get("reason", ""),
        )
        self._broadcast(events.UNIT_STATUS_CHANGED, unit, from_status=before["status"])
        return Response(UnitSerializer(unit).data)

    @extend_schema(tags=["units"], request=ChangePriceSerializer, responses=UnitSerializer)
    @action(detail=True, methods=["post"], url_path="change-price")
    def change_price(self, request, pk=None):
        """Нархи объектро тағйир медиҳад (version ҳатмӣ, қулф дар service)."""
        unit = self.get_object()
        payload = ChangePriceSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        expected = self.get_expected_version()
        before = {"base_price": str(unit.base_price), "current_price": str(unit.current_price)}
        data = payload.validated_data
        unit, _history = services.change_unit_price(
            unit,
            expected_version=expected,
            base_price=data.get("base_price"),
            price_per_m2=data.get("price_per_m2"),
            discount_type=data.get("discount_type"),
            discount_value=data.get("discount_value"),
            discount_percent=data.get("discount_percent"),
            pricing_area_type=data.get("pricing_area_type"),
            price_locked_until=data.get("price_locked_until"),
            can_lock_price=self._has_permission("unit.lock_price"),
            actor=request.user,
            reason=data.get("reason", ""),
        )
        self._record(
            "price_changed",
            unit,
            old=before,
            new={"base_price": str(unit.base_price), "current_price": str(unit.current_price)},
            severity="notice",
            reason=data.get("reason", ""),
        )
        self._broadcast(
            events.UNIT_PRICE_CHANGED,
            unit,
            current_price=None if unit.current_price is None else str(unit.current_price),
        )
        return Response(UnitSerializer(unit).data)

    @extend_schema(tags=["units"], request=ReverseSaleSerializer, responses=UnitSerializer)
    @action(detail=True, methods=["post"], url_path="reverse-sale")
    def reverse_sale(self, request, pk=None):
        """Фурӯшро бекор мекунад (sold -> available) — иҷозати алоҳида лозим.

        `change-status` гузариши sold -> available-ро иҷозат намедиҳад; ин
        ягона роҳи қонунист ва ҳатман сабаб ва истинод талаб мекунад.
        """
        unit = self.get_object()
        payload = ReverseSaleSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        expected = self.get_expected_version()
        reference = {
            key: data[key]
            for key in ("contract_id", "cancellation_reference", "approved_by")
            if data.get(key)
        }
        before = {"status": unit.status}
        unit, _history = services.reverse_unit_sale(
            unit,
            expected_version=expected,
            reason=data["reason"],
            actor=request.user,
            reference=reference,
        )
        self._record(
            "sale_reversed",
            unit,
            old=before,
            new={"status": unit.status, "reference": reference},
            severity="warning",
            reason=data["reason"],
        )
        self._broadcast(events.UNIT_SALE_REVERSED, unit, from_status=before["status"])
        return Response(UnitSerializer(unit).data)

    @extend_schema(tags=["units"], responses=None)
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        """Амалҳо ва гузаришҳои иҷозатдодашуда барои ин объект.

        Frontend бояд танҳо ҳаминро истифода барад — рӯйхати ҳолатҳо ҳеҷ гоҳ
        дар frontend hardcode нашавад. Backend манбаи ҳақиқат мемонад.
        """
        unit = self.get_object()
        return Response(self._allowed_actions_payload(unit))

    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад (барои service-ҳо)."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _allowed_actions_payload(self, unit) -> dict:
        """Амалҳои имконпазирро аз ҳолат + иҷозат + қулфи нарх ҳисоб мекунад."""
        from django.utils import timezone as _tz

        has = self._has_permission
        archived = unit.status == Unit.Status.ARCHIVED
        price_locked = bool(
            unit.price_locked_until is not None and unit.price_locked_until > _tz.now()
        )

        actions = ["view"]
        if not archived and has("unit.update"):
            actions.append("update")
        if not archived and not price_locked and has("unit.change_price"):
            actions.append("change_price")
        if not archived and has("unit.archive"):
            actions.append("archive")
        if archived and has("unit.restore"):
            actions.append("restore")
        if unit.status == Unit.Status.SOLD and has("unit.reverse_sale"):
            actions.append("reverse_sale")

        transitions = []
        if not archived and has("unit.change_status"):
            for item in services.allowed_transitions_detail(unit.status):
                required = item["required_permission"]
                if required and not has(required):
                    continue
                transitions.append(item)
                # Амали кӯтоҳ барои ҳолатҳои маъмул.
                shortcut = {
                    Unit.Status.RESERVED: "reserve",
                    Unit.Status.BOOKED: "book",
                    Unit.Status.BLOCKED: "block",
                }.get(item["to_status"])
                if shortcut:
                    actions.append(shortcut)

        return {
            "unit_id": str(unit.id),
            "status": unit.status,
            "row_version": unit.row_version,
            "price_locked": price_locked,
            "actions": actions,
            "allowed_status_transitions": transitions,
        }

    @extend_schema(tags=["units"], responses=UnitStatusHistorySerializer(many=True))
    @action(detail=True, methods=["get"], url_path="status-history")
    def status_history(self, request, pk=None):
        unit = self.get_object()
        qs = unit.status_history.for_company(request.company).order_by("-created_at")
        page = self.paginate_queryset(qs)
        serializer = UnitStatusHistorySerializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    @extend_schema(tags=["units"], responses=UnitPriceHistorySerializer(many=True))
    @action(detail=True, methods=["get"], url_path="price-history")
    def price_history(self, request, pk=None):
        unit = self.get_object()
        qs = unit.price_history.for_company(request.company).order_by("-created_at")
        page = self.paginate_queryset(qs)
        serializer = UnitPriceHistorySerializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    @extend_schema(tags=["units"], request=BulkCreateSerializer, responses=None)
    @action(detail=False, methods=["post"], url_path="bulk-create")
    def bulk_create(self, request):
        payload = BulkCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        commit = data["mode"] == "commit"
        result = bulk.bulk_create_units(
            request.company,
            building_id=data.get("building"),
            defaults=data.get("defaults") or {},
            items=data["items"],
            context=self.get_serializer_context(),
            actor=request.user,
            commit=commit,
            # ҲАМОН доирае, ки ``get_queryset()`` барои хондан истифода
            # мебарад — амали ``detail=False`` ба ``get_object()`` намерасад ва
            # доираро БОЯД ошкоро гузаронад.
            project_scope=self.get_project_scope_ids(),
        )
        if commit and result["valid"]:
            self._record(
                "bulk_created",
                self._pseudo(result["created"]),
                new={"created_count": result["created_count"]},
                severity="notice",
            )
            bulk_payload = {"op": "create", "count": result["created_count"]}
            events.broadcast_inventory(request.company.id, events.UNIT_BULK_CHANGED, bulk_payload)
            publish_inventory_event(request.company.id, events.UNIT_BULK_CHANGED, bulk_payload)
            return Response(result, status=201)
        status_code = 422 if commit else 200
        return Response(result, status=status_code)

    @extend_schema(tags=["units"], request=BulkUpdateSerializer, responses=None)
    @action(detail=False, methods=["post"], url_path="bulk-update")
    def bulk_update(self, request):
        from apps.permissions.services import authz

        payload = BulkUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        commit = data["mode"] == "commit"
        result = bulk.bulk_update_units(
            request.company,
            unit_ids=[str(u) for u in data.get("unit_ids") or []],
            filters=data.get("filters") or {},
            changes=data["changes"],
            actor=request.user,
            commit=commit,
            allow_status=authz.has_permission(request.membership, "unit.change_status"),
            allow_price=authz.has_permission(request.membership, "unit.change_price"),
            # ҲАМОН доираи хониш: ҳам ``unit_ids`` ва ҳам ``filters`` дар
            # дохили он мемонанд.
            project_scope=self.get_project_scope_ids(),
            has_permission=self._has_permission,
        )
        if commit and result["valid"]:
            self._record(
                "bulk_updated",
                self._pseudo([]),
                new={"updated": result["updated"], "changes": result["changes"]},
                severity="notice",
            )
            bulk_payload = {"op": "update", "count": result["updated"]}
            events.broadcast_inventory(request.company.id, events.UNIT_BULK_CHANGED, bulk_payload)
            publish_inventory_event(request.company.id, events.UNIT_BULK_CHANGED, bulk_payload)
            return Response(result, status=200)
        status_code = 422 if commit else 200
        return Response(result, status=status_code)

    # --- Phase 4.5: manage API-и каталоги оммавии квартираҳо ----------------
    #
    # Ҳамаи мантиқ дар ``public_services``/``public_bulk`` аст. Ин action-ҳо
    # танҳо се кор мекунанд: (1) объектро дар доираи tenant мегиранд —
    # ``get_object`` барои ширкати бегона 404 медиҳад; (2) шакли вурудро бо
    # serializer месанҷанд; (3) натиҷаи service-ро тавассути serializer-и
    # ошкори майдонҳо бармегардонанд.

    @extend_schema(
        tags=["units-public-config"],
        methods=["GET"],
        responses=UnitPublicProfileSerializer,
    )
    @extend_schema(
        tags=["units-public-config"],
        methods=["PATCH"],
        request=UnitPublicProfileUpdateSerializer,
        responses=UnitPublicProfileSerializer,
    )
    @action(detail=True, methods=["get", "patch"], url_path="public")
    def public_profile(self, request, pk=None):
        unit = self.get_object()
        profile = public_services.ensure_unit_profile(unit)
        if request.method == "PATCH":
            serializer = UnitPublicProfileUpdateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            if set(serializer.validated_data) & {"cover_image", "floor_plan_image"}:
                # Медиа иҷозати ҷудогона дорад: тағйири матн ва тағйири расми
                # оммавӣ хатари гуногун доранд.
                authz.require_permission(request.membership, "units.public_media_manage")
            profile = public_services.update_unit_profile(
                profile,
                dict(serializer.validated_data),
                actor=request.user,
                request=request,
            )
        return Response(
            UnitPublicProfileSerializer(public_services.unit_internal_payload(profile)).data
        )

    @extend_schema(
        tags=["units-public-config"],
        request=None,
        responses=PreviewResponseSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public/preview")
    def public_preview(self, request, pk=None):
        profile = public_services.ensure_unit_profile(self.get_object())
        token, expires_in = public_bulk.issue_unit_preview_token(
            profile,
            actor=request.user,
            request=request,
        )
        site = public_site_services.ensure_site_settings(request.company)
        prefix = f"/c/{site.path_slug}" if site.path_slug else ""
        data = {
            "token": token,
            "expires_in": expires_in,
            # Сафҳаи алоҳидаи квартира ба Phase 4.6 гузошта шудааст, бинобар ин
            # preview ба худи КАТАЛОГ мебарад — он ҷо объекти нанашршуда бо
            # token намоён мешавад.
            "url": f"{prefix}/{site.default_locale}/apartments?preview_token={token}",
        }
        return Response(PreviewResponseSerializer(data).data)

    @extend_schema(
        tags=["units-public-config"],
        request=PropertyPublicExpectedVersionSerializer,
        responses=UnitPublicProfileSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public/publish")
    def public_publish(self, request, pk=None):
        serializer = PropertyPublicExpectedVersionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = public_services.publish_unit(
            public_services.ensure_unit_profile(self.get_object()),
            expected_version=serializer.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(
            UnitPublicProfileSerializer(public_services.unit_internal_payload(profile)).data
        )

    @extend_schema(
        tags=["units-public-config"],
        request=PropertyPublicExpectedVersionSerializer,
        responses=UnitPublicProfileSerializer,
    )
    @action(detail=True, methods=["post"], url_path="public/unpublish")
    def public_unpublish(self, request, pk=None):
        serializer = PropertyPublicExpectedVersionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = public_services.unpublish_unit(
            public_services.ensure_unit_profile(self.get_object()),
            expected_version=serializer.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(
            UnitPublicProfileSerializer(public_services.unit_internal_payload(profile)).data
        )

    @extend_schema(
        tags=["units-public-config"],
        request=UnitPublicBulkSerializer,
        responses=UnitPublicBulkResultSerializer,
    )
    @action(detail=False, methods=["post"], url_path="public/bulk")
    def public_bulk(self, request):
        """Амали гурӯҳӣ: ``preview`` шуморро медиҳад, ``commit`` менависад.

        Publish/unpublish-и гурӯҳӣ ИЛОВА бар ``units.public_bulk_manage``
        иҷозати ``units.public_publish``-ро низ талаб мекунад — вагарна ҳадди
        нашр бо як дархости гурӯҳӣ давр зада мешуд.
        """
        payload = UnitPublicBulkSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        if data["action"] in public_bulk.PUBLISH_ACTIONS:
            authz.require_permission(request.membership, "units.public_publish")
        commit = data["mode"] == "commit"
        result = public_bulk.bulk_update_unit_profiles(
            request.company,
            action=data["action"],
            unit_ids=[str(value) for value in data.get("unit_ids") or []],
            visibility=data.get("visibility"),
            is_featured=data.get("is_featured"),
            display_order=data.get("display_order"),
            commit=commit,
            actor=request.user,
            request=request,
            # Бе ин ``matched: 1`` + ҳолати муфассали волидон оракули пурраи
            # мавҷудияти воҳиди лоиҳаи бегона мешуд — ва ``commit`` онро ба
            # сайти ОММАВӢ мебаровард.
            project_scope=self.get_project_scope_ids(),
        )
        status_code = 422 if (commit and not result["valid"]) else 200
        return Response(UnitPublicBulkResultSerializer(result).data, status=status_code)

    class _PseudoEntity:
        """Lightweight stand-in so _record can log a batch event without a row."""

        def __init__(self, pk, label):
            self.pk = pk
            self._label = label

        def __str__(self):
            return self._label

    def _pseudo(self, ids):
        return self._PseudoEntity(pk=(ids[0] if ids else "-"), label=f"bulk:{len(ids)}")


class UnitTypeViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    """Company-scoped + global unit types (company=NULL)."""

    #: Танҳо барои МОДЕЛ: доираи воқеӣ дар ``get_queryset`` гузошта мешавад.
    #: Бе ин эълон drf-spectacular ``get_queryset()``-и БЕ дархостро даъват
    #: мекунад ва акнун ба ``CompanyRequired`` меафтад — яъне схема бе огоҳӣ
    #: тавлид намешуд (ҳамон намунаи ``UnitFeatureDefinitionViewSet``).
    queryset = UnitType.objects.all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "unit.view",
        "retrieve": "unit.view",
        "create": "unit.create",
        "update": "unit.create",
        "partial_update": "unit.create",
        "destroy": "unit.create",
    }
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["category", "is_active"]
    ordering_fields = ["sort_order", "name"]
    ordering = ["sort_order", "name"]

    def get_queryset(self):
        # UnitType isn't a TenantOwnedModel; scope manually to global + company.
        #
        # ``company is None`` ошкоро РАД мешавад (ҳамон намунаи
        # ``UnitFeatureDefinitionViewSet``): бе ин санҷиш шарт ба
        # ``company_id IS NULL`` фурӯ мерафт ва ``get_queryset`` бе гарди
        # ``.for_company()``-и mixin мемонд. Ҳоло ``HasPermission`` пештар
        # ``CompanyRequired`` мепартояд, вале ин ҷо такя ба тартиби
        # permission_classes нест — ниг. docstring-и ``apps/common/mixins.py``.
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        return UnitType.objects.filter(Q(company__isnull=True) | Q(company=company))

    def get_serializer_class(self):
        return (
            UnitTypeWriteSerializer
            if self.action in ("create", "update", "partial_update")
            else UnitTypeSerializer
        )

    def perform_create(self, serializer):
        serializer.save(company=self.request.company)

    def perform_update(self, serializer):
        # Global types can't be edited by a tenant.
        if serializer.instance.company_id is None:
            raise err.PermissionDenied("Навъи глобалиро тағйир додан мумкин нест.")
        serializer.save()

    def perform_destroy(self, instance):
        if instance.company_id is None:
            raise err.PermissionDenied("Навъи глобалиро ҳазф кардан мумкин нест.")
        instance.delete()


class UnitMediaViewSet(ProjectScopedViewSetMixin, TenantScopedViewSetMixin, viewsets.ModelViewSet):
    """Photos/renders/floorplans for a unit, backed by uploaded FileObjects."""

    #: Доираи лоиҳа тавассути объект → бино (ҳамон қарори ``UnitViewSet``).
    #: ``unit`` FK-и ҳатмист → ``nullable`` лозим нест.
    project_scope_field = "unit__building__project_id"
    queryset = UnitMedia.objects.select_related("file", "unit").all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "unit_media.view",
        "retrieve": "unit_media.view",
        "create": "unit_media.upload",
        "destroy": "unit_media.delete",
        "download": "unit_media.view",
    }
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["unit", "kind", "is_cover"]
    ordering = ["unit", "sort_order"]

    def get_serializer_class(self):
        return UnitMediaWriteSerializer if self.action == "create" else UnitMediaSerializer

    def perform_create(self, serializer):
        media = serializer.save(company=self.request.company, uploaded_by=self.request.user)
        if media.is_cover:
            self._set_cover(media)

    def _set_cover(self, media):
        UnitMedia.objects.for_company(self.request.company).filter(unit=media.unit).exclude(
            pk=media.pk
        ).update(is_cover=False)
        unit = media.unit
        unit.cover_image_id = media.file_id
        unit.updated_by = self.request.user
        unit.save(update_fields=["cover_image", "updated_by", "updated_at"])

    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        self.perform_create(write)
        return Response(UnitMediaSerializer(write.instance).data, status=201)

    def perform_destroy(self, instance):
        instance.soft_delete(by=self.request.user)

    @extend_schema(tags=["unit-media"], responses=None)
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        media = self.get_object()
        url = file_services.download_url(media.file, actor=request.user, request=request)
        return Response({"url": url, "expires_in": settings.FILE_SIGNED_URL_TTL})


class UnitDocumentViewSet(
    ProjectScopedViewSetMixin, TenantScopedViewSetMixin, viewsets.ModelViewSet
):
    """Documents attached to a unit; confidential ones need extra permission."""

    #: Доираи лоиҳа — ҳамон роҳи ``UnitMediaViewSet``. Ин ҷо ду филтри
    #: мустақил ҷамъ мешаванд: махфият (аллакай буд) ва лоиҳа (нав).
    project_scope_field = "unit__building__project_id"
    queryset = UnitDocument.objects.select_related("file", "unit").all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "unit_document.view",
        "retrieve": "unit_document.view",
        "create": "unit_document.upload",
        "destroy": "unit_document.delete",
        "download": "unit_document.view",
    }
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["unit", "doc_type", "is_confidential"]
    ordering = ["unit", "-created_at"]

    def _can_see_confidential(self) -> bool:
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, "unit_document.view_confidential")

    def get_queryset(self):
        qs = super().get_queryset()
        if not self._can_see_confidential():
            qs = qs.filter(is_confidential=False)
        return qs

    def get_serializer_class(self):
        return UnitDocumentWriteSerializer if self.action == "create" else UnitDocumentSerializer

    def perform_create(self, serializer):
        serializer.save(company=self.request.company, uploaded_by=self.request.user)

    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        self.perform_create(write)
        return Response(UnitDocumentSerializer(write.instance).data, status=201)

    def perform_destroy(self, instance):
        instance.soft_delete(by=self.request.user)

    @extend_schema(tags=["unit-documents"], responses=None)
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        document = self.get_object()  # queryset already hides confidential if not allowed
        url = file_services.download_url(document.file, actor=request.user, request=request)
        return Response({"url": url, "expires_in": settings.FILE_SIGNED_URL_TTL})


class InventoryStatsView(APIView):
    """Aggregate inventory metrics, optionally scoped by project or building.

    *** ЧАРО ДОИРА ИН ҶО ДАСТӢ ЗАДА МЕШАВАД ***

    Ин ``APIView`` аст ва ``queryset`` надорад — ``ProjectScopedViewSetMixin``
    ба он ҳеҷ рабте надорад. Ду кори ҷудо лозим аст:

    1. доира ба ``inventory_stats`` дода мешавад, то ҷамъбандӣ ПАС аз филтр
       равад (мантиқ дар ``analytics.inventory_stats``);
    2. ``?project=``/``?building=`` бо ҳамон доира санҷида мешаванд — берун аз
       доира **404**, на 403 ва на «ҷамъи холӣ». Бе банди 2 як параметр
       рақамҳои лоиҳаи бегонаро бармегардонд, ҳарчанд филтри банди 1 кор
       мекард: ``?project=<бегона>`` ба ``AND``-и «лоиҳаи бегона ВА доира»
       меафтод ва 200-и холӣ медод — яъне ҷавоб мавҷудияти лоиҳаро тасдиқ
       мекард.
    """

    permission_classes = [HasPermission]
    required_permission = "inventory_stats.view"

    @extend_schema(tags=["inventory"], responses=None)
    def get(self, request):
        scope = authz.project_scope_ids(getattr(request, "membership", None))
        project = self._resolve(Project, request.query_params.get("project"), request.company)
        building = self._resolve(Building, request.query_params.get("building"), request.company)
        # Ҳарду параметр ба ҳамон ЯК санҷиш мераванд; барои бино лоиҳаи он
        # гирифта мешавад, зеро бино роҳи худро ба лоиҳа тавассути FK дорад.
        for candidate, project_id in (
            (project, getattr(project, "pk", None)),
            (building, getattr(building, "project_id", None)),
        ):
            if candidate is not None and not authz.scope_contains(scope, project_id):
                raise err.NotFound()
        data = analytics.inventory_stats(
            request.company, project=project, building=building, project_scope=scope
        )
        return Response(data)

    @staticmethod
    def _resolve(model, raw_id, company):
        if not raw_id:
            return None
        obj = model.objects.for_company(company).filter(pk=raw_id).first()
        if obj is None:
            raise err.NotFound()
        return obj


# Max upload size for an import file (5 MB) — capped rows also bound the work.
_MAX_IMPORT_BYTES = 5 * 1024 * 1024


class ImportJobViewSet(ProjectScopedViewSetMixin, TenantScopedViewSetMixin, viewsets.ModelViewSet):
    """CSV/XLSX unit imports: upload validates, confirm creates (async)."""

    #: ``ImportJob.project`` дар модел ``null=True`` аст, вале ``nullable``
    #: ин ҷо ҚАСДАН ГУЗОШТА НАМЕШАВАД. Сабаб: ``create()`` ҳамеша
    #: ``project_id=building.project_id`` мегузорад — сатри бе лоиҳа фақат
    #: пас аз ``SET_NULL``-и ҳазфи лоиҳа пайдо мешавад. Чунин сатр «дороии
    #: умумиширкатӣ» НЕСТ, балки ятими лоиҳаи нобудшуда аст, ва намоиши он
    #: ба ҳама маънои фош кардани таърихи воридоти лоиҳаи бегонаро дошт.
    #: Соҳиб ва нақшҳои ``project.view_all`` онро ҳамоно мебинанд (доираи
    #: онҳо ``None`` аст ва филтр умуман зада намешавад).
    project_scope_field = "project_id"
    queryset = ImportJob.objects.select_related("project", "building").all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "unit_import.view",
        "retrieve": "unit_import.view",
        "create": "unit_import.create",
        "confirm": "unit_import.confirm",
        "cancel": "unit_import.cancel",
    }
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["status", "kind", "building", "project"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        return ImportJobListSerializer if self.action == "list" else ImportJobSerializer

    def _audit(self, action_name, job, *, severity="info"):
        audit.record(
            f"unit_import.{action_name}",
            company=self.request.company,
            actor=self.request.user,
            membership=self.request.membership,
            entity_type="unit_import",
            entity_id=job.pk,
            entity_label=str(job)[:255],
            severity=severity,
            request=self.request,
        )

    def create(self, request, *args, **kwargs):
        payload = ImportUploadSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        upload = payload.validated_data["file"]
        name = upload.name or ""
        if not (name.lower().endswith(".csv") or name.lower().endswith(".xlsx")):
            raise err.ImportInvalidFile(details={"reason": "unsupported_extension"})
        if upload.size and upload.size > _MAX_IMPORT_BYTES:
            raise err.ImportInvalidFile(
                details={"reason": "too_large", "max_bytes": _MAX_IMPORT_BYTES}
            )

        # Доираи ЛОИҲА ин ҷо ОШКОРО зада мешавад: ``create`` бознависӣ шудааст
        # ва ба ``get_queryset()``-и mixin ҳеҷ гоҳ намерасад. Бе ин филтр
        # корбари ба як лоиҳа таъиншуда метавонист ба бинои лоиҳаи БЕГОНА
        # файли CSV бор кунад — ҳамон «навишти КӮР»-и ``bulk-create``.
        scope = self.get_project_scope_ids()
        building = (
            Building.objects.for_company(request.company)
            .filter(authz.project_scope_q(scope, "project_id"))
            .filter(pk=payload.validated_data["building"])
            .first()
        )
        if building is None:
            raise err.NotFound()
        # The project is client-supplied: it must belong to this tenant AND to
        # the selected building, otherwise a cross-tenant FK would be stored.
        raw_project = payload.validated_data.get("project")
        if raw_project:
            project = (
                Project.objects.for_company(request.company)
                .filter(authz.project_scope_q(scope, "id"))
                .filter(pk=raw_project)
                .first()
            )
            if project is None:
                raise err.NotFound()
            if project.id != building.project_id:
                raise err.HierarchyMismatch(
                    "Building ба ин лоиҳа тааллуқ надорад.", details={"field": "project"}
                )
            project_id = project.id
        else:
            project_id = building.project_id

        content = upload.read()
        job = ImportJob.objects.create(
            company=request.company,
            kind=ImportJob.Kind.UNITS,
            building=building,
            project_id=project_id,
            original_filename=name[:255],
            content_type=(getattr(upload, "content_type", "") or "")[:128],
            created_by=request.user,
            status=ImportJob.Status.PENDING,
        )
        import_units.validate_job(job, content)
        job.refresh_from_db()
        self._audit("created", job, severity="notice")
        return Response(ImportJobSerializer(job).data, status=201)

    @extend_schema(tags=["imports"], request=None, responses=ImportJobSerializer)
    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        job = self.get_object()
        if job.status != ImportJob.Status.VALIDATED:
            raise err.ImportNotReady(details={"status": job.status})
        if job.valid_rows == 0:
            raise err.ImportNotReady(
                "Ягон сатри дуруст барои воридот нест.", details={"reason": "no_valid_rows"}
            )
        tasks.import_units_from_job.delay(str(job.id), str(request.user.id))
        job.refresh_from_db()
        self._audit("confirmed", job, severity="notice")
        return Response(ImportJobSerializer(job).data)

    @extend_schema(tags=["imports"], request=None, responses=ImportJobSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        job = self.get_object()
        # IMPORTING is also non-cancellable: the worker owns the job now and
        # would race the cancel (its COMPLETED write would clobber CANCELLED).
        if job.status in (
            ImportJob.Status.COMPLETED,
            ImportJob.Status.CANCELLED,
            ImportJob.Status.IMPORTING,
        ):
            raise err.Conflict(details={"status": job.status})
        job.status = ImportJob.Status.CANCELLED
        job.finished_at = timezone.now()
        job.save(update_fields=["status", "finished_at", "updated_at"])
        self._audit("cancelled", job, severity="warning")
        return Response(ImportJobSerializer(job).data)
