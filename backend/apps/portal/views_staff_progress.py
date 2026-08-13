"""Мизи кории КОРМАНД барои нашри пешрафт — ``/api/v1/customers/…`` (9.6).

Се қоидаи ҳатмии viewset-ҳои лоиҳа (услуби Phase 6/7/8):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст — action-и фаромӯшшуда
   ПӮШИДА мемонад, на кушода.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update``.**
3. **DELETE = soft-delete бо version.**

*** ЧАРО ЯК ИҶОЗАТ БАРОИ ҲАМА ***

``customers.manage_progress_publication`` иҷозати ХАВФНОК аст: он маҳз
муайян мекунад, ки чӣ ба харидор ошкор мешавад. Ҷудо кардани «дидан» аз
«нашр» ин ҷо маъно надорад — draft-и нашр аллакай ҳамон матни таҳририро дар
бар мегирад, ки нашр онро ошкор мекунад. Хониш бо ``customers.view`` иҷозат
дода мешавад, зеро он рӯйхати ҳолати нашрро нишон медиҳад, на мазмуни зинда.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import safe_json
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_progress
from .models_progress import CustomerProgressMedia, CustomerProgressPublication
from .serializers_staff_progress import (
    ProgressBlockersSerializer,
    ProgressMediaCreateSerializer,
    ProgressMediaSerializer,
    ProgressPublicationCreateSerializer,
    ProgressPublicationSerializer,
    ProgressPublicationUpdateSerializer,
    ProgressPublishSerializer,
    ProgressTranslationSerializer,
    ProgressTranslationWriteSerializer,
    ProgressUnpublishSerializer,
)

VIEW_PERMISSION = "customers.view"
MANAGE_PROGRESS = "customers.manage_progress_publication"

#: Коди «ҳеҷ кас надорад» — ниг. docstring-и модул.
_PERMISSION_DENY_ALL = "customers.__unmapped_action__"

STAFF_TAG = "customers-progress"


class CustomerProgressPublicationViewSet(
    AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """CRUD-и нашри пешрафт + матн + медиа + ``publish``/``unpublish``."""

    queryset = services_progress.publication_queryset()
    serializer_class = ProgressPublicationSerializer
    detail_serializer_class = ProgressPublicationSerializer
    audit_entity = services_progress.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["publication_status", "project", "building"]
    search_fields = ["title", "period_label"]
    ordering_fields = ["as_of_date", "published_at", "created_at"]
    ordering = ["-as_of_date"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "blockers": VIEW_PERMISSION,
        "create": MANAGE_PROGRESS,
        "update": MANAGE_PROGRESS,
        "partial_update": MANAGE_PROGRESS,
        "destroy": MANAGE_PROGRESS,
        "translations": MANAGE_PROGRESS,
        "media": MANAGE_PROGRESS,
        "remove_media": MANAGE_PROGRESS,
        "publish": MANAGE_PROGRESS,
        "unpublish": MANAGE_PROGRESS,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ProgressPublicationCreateSerializer
        if self.action in {"update", "partial_update"}:
            return ProgressPublicationUpdateSerializer
        return ProgressPublicationSerializer

    # --- CRUD -----------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        request=ProgressPublicationCreateSerializer,
        responses={201: ProgressPublicationSerializer},
    )
    @idempotent("customer_progress_publication_create", required=False)
    def create(self, request, *args, **kwargs):
        write = ProgressPublicationCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = write.validated_data
        building = data.get("building")
        if building is not None and building.project_id != data["project"].pk:
            raise err.ValidationError(
                "Бино ба ин лоиҳа тааллуқ надорад.",
                details={"building_id": str(building.pk), "project_id": str(data["project"].pk)},
            )
        publication = CustomerProgressPublication.objects.create(
            company=request.company,
            project=data["project"],
            building=building,
            title=data["title"],
            period_label=data["period_label"],
            as_of_date=data["as_of_date"],
            show_percent=data["show_percent"],
            show_milestones=data["show_milestones"],
            show_photos=data["show_photos"],
            show_forecast_month=data["show_forecast_month"],
            created_by=request.user,
            updated_by=request.user,
        )
        self._record("created", publication, new={"project_id": str(publication.project_id)})
        body = safe_json(self._render(publication))
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- матни таҳририӣ -------------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        methods=["GET"],
        summary="Матни нашр дар ҳамаи забонҳо",
        responses={200: ProgressTranslationSerializer(many=True)},
    )
    @extend_schema(
        tags=[STAFF_TAG],
        methods=["POST"],
        summary="Гузоштани матни як забон",
        request=ProgressTranslationWriteSerializer,
        responses={200: ProgressTranslationSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="translations")
    def translations(self, request, pk=None):
        publication = self.get_object()
        if request.method == "GET":
            rows = publication.translations.all().order_by("locale")
            return Response(ProgressTranslationSerializer(rows, many=True).data)
        write = ProgressTranslationWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        row = services_progress.set_translation(
            publication=publication,
            locale=write.validated_data["locale"],
            summary=write.validated_data["summary"],
            body=write.validated_data["body"],
            actor=request.user,
        )
        return Response(safe_json(ProgressTranslationSerializer(row).data))

    # --- медиа ----------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        methods=["GET"],
        summary="Аксҳои нашр",
        responses={200: ProgressMediaSerializer(many=True)},
    )
    @extend_schema(
        tags=[STAFF_TAG],
        methods=["POST"],
        summary="Илова кардани акси ОММАВӢ",
        request=ProgressMediaCreateSerializer,
        responses={201: ProgressMediaSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="media")
    def media(self, request, pk=None):
        publication = self.get_object()
        if request.method == "GET":
            rows = publication.media.select_related("file").order_by("sort_order", "created_at")
            return Response(ProgressMediaSerializer(rows, many=True).data)
        write = ProgressMediaCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        row = services_progress.add_media(
            publication=publication,
            file=write.validated_data["file"],
            caption=write.validated_data["caption"],
            sort_order=write.validated_data["sort_order"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(ProgressMediaSerializer(row).data), status=201)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Гирифтани акс аз нашр",
        responses={204: None},
        parameters=[
            OpenApiParameter(
                name="media_id",
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                description="UUID-и акси нашр.",
            )
        ],
    )
    @action(detail=True, methods=["delete"], url_path="media/(?P<media_id>[^/.]+)")
    def remove_media(self, request, pk=None, media_id=None):
        publication = self.get_object()
        row = (
            CustomerProgressMedia.objects.for_company(request.company)
            .filter(pk=media_id, publication=publication)
            .first()
        )
        if row is None:
            # Cross-tenant/cross-publication -> 404 (объект дар queryset нест).
            raise err.NotFound()
        row.soft_delete(by=request.user)
        self._record("media_detached", publication, new={"media_id": str(media_id)})
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- нашр -----------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        summary="Сабабҳои нашр нашудан",
        responses={200: ProgressBlockersSerializer},
    )
    @action(detail=True, methods=["get"], url_path="blockers")
    def blockers(self, request, pk=None):
        """ҲАМОН функсияе, ки ``publish`` месанҷад.

        Ҳисоби дуюм сохта намешавад: вагарна экрани корманд «ҳама чиз тайёр»
        нишон медод ва сервер нашрро рад мекард.
        """
        missing = services_progress.progress_publish_blockers(self.get_object())
        return Response(
            ProgressBlockersSerializer({"missing": missing, "can_publish": not missing}).data
        )

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Нашр ба портали муштарӣ",
        request=ProgressPublishSerializer,
        responses={200: ProgressPublicationSerializer},
    )
    @action(detail=True, methods=["post"], url_path="publish")
    def publish(self, request, pk=None):
        payload = ProgressPublishSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = services_progress.publish(
            self.get_object(),
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return Response(safe_json(self._render(updated)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Бекор кардани нашр",
        request=ProgressUnpublishSerializer,
        responses={200: ProgressPublicationSerializer},
    )
    @action(detail=True, methods=["post"], url_path="unpublish")
    def unpublish(self, request, pk=None):
        payload = ProgressUnpublishSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = services_progress.unpublish(
            self.get_object(),
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            reason=payload.validated_data["reason"],
            request=request,
        )
        return Response(safe_json(self._render(updated)))


__all__ = ["STAFF_TAG", "CustomerProgressPublicationViewSet"]
