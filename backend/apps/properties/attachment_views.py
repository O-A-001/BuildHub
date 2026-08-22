"""Serializer-ҳо ва ViewSet-ҳои медиа/ҳуҷҷатҳои Лоиҳа ва Бино.

Семантика айнан аз ``UnitMediaViewSet`` / ``UnitDocumentViewSet`` гирифта
шудааст:

* ҳангоми хондан URL-и имзошуда (presigned) баргардонида мешавад;
* танҳо файли ``READY``/``UPLOADED`` замима шуда метавонад (вагарна 400);
* ``is_cover=True`` бародаронро хомӯш карда, ``parent.cover_image``-ро мегузорад;
* ҳуҷҷати махфӣ бе иҷозати ``project_document.view_confidential`` тамоман
  дида намешавад (404, на 403 — то мавҷудияташ ошкор нашавад);
* ``destroy`` ҳазфи мулоим (soft delete) мекунад;
* queryset ҳамеша тавассути ``TenantScopedViewSetMixin`` ба ширкат маҳдуд аст,
  бинобар ин объекти ширкати дигар ҳамеша 404 медиҳад.

Иҷозатҳо: барои ҳарду сатҳ (Project ва Building) рамзҳои ``project_media.*``
ва ``project_document.*`` истифода мешаванд — рамзҳои алоҳидаи ``building_*``
дар ``apps/permissions/constants.py`` вуҷуд надоранд.
"""

from __future__ import annotations

from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.mixins import ProjectScopedViewSetMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.files import services as file_services
from apps.files.models import FileObject
from apps.projects.models import Project

from .attachment_models import (
    BuildingDocument,
    BuildingMedia,
    ProjectDocument,
    ProjectMedia,
)
from .models import Building
from .serializers import _presigned_url, _validate_ready_file

#: Рамзҳои иҷозат — барои Building низ ҳамонҳо истифода мешаванд.
MEDIA_PERMISSIONS = {
    "list": "project_media.view",
    "retrieve": "project_media.view",
    "create": "project_media.upload",
    "destroy": "project_media.delete",
    "download": "project_media.view",
}
DOCUMENT_PERMISSIONS = {
    "list": "project_document.view",
    "retrieve": "project_document.view",
    "create": "project_document.upload",
    "destroy": "project_document.delete",
    "download": "project_document.view",
}
DOCUMENT_CONFIDENTIAL_PERMISSION = "project_document.view_confidential"

_MEDIA_FIELDS = [
    "id",
    "file",
    "kind",
    "title",
    "caption",
    "is_cover",
    "sort_order",
    "original_filename",
    "content_type",
    "size",
    "url",
    "uploaded_by",
    "created_at",
]
_DOCUMENT_FIELDS = [
    "id",
    "file",
    "doc_type",
    "title",
    "is_confidential",
    "original_filename",
    "content_type",
    "size",
    "url",
    "uploaded_by",
    "created_at",
]


# --- Serializer-ҳои хониш ----------------------------------------------------
class _AttachmentReadSerializer(serializers.ModelSerializer):
    """Майдонҳои муштараки хониш: маълумоти файл + URL-и имзошуда."""

    original_filename = serializers.CharField(source="file.original_filename", read_only=True)
    content_type = serializers.CharField(source="file.content_type", read_only=True)
    size = serializers.IntegerField(source="file.size", read_only=True)
    url = serializers.SerializerMethodField()

    def get_url(self, obj) -> str | None:
        return _presigned_url(obj.file)


class ProjectMediaSerializer(_AttachmentReadSerializer):
    class Meta:
        model = ProjectMedia
        fields = ["project", *_MEDIA_FIELDS]
        read_only_fields = fields


class ProjectMediaWriteSerializer(serializers.ModelSerializer):
    project = ProjectScopedPrimaryKeyRelatedField(model=Project, project_field="id")
    file = TenantPrimaryKeyRelatedField(model=FileObject)

    class Meta:
        model = ProjectMedia
        fields = ["project", "file", "kind", "title", "caption", "is_cover", "sort_order"]

    def validate_file(self, value):
        return _validate_ready_file(value)


class ProjectDocumentSerializer(_AttachmentReadSerializer):
    class Meta:
        model = ProjectDocument
        fields = ["project", *_DOCUMENT_FIELDS]
        read_only_fields = fields


class ProjectDocumentWriteSerializer(serializers.ModelSerializer):
    project = ProjectScopedPrimaryKeyRelatedField(model=Project, project_field="id")
    file = TenantPrimaryKeyRelatedField(model=FileObject)

    class Meta:
        model = ProjectDocument
        fields = ["project", "file", "doc_type", "title", "is_confidential"]

    def validate_file(self, value):
        return _validate_ready_file(value)


class BuildingMediaSerializer(_AttachmentReadSerializer):
    class Meta:
        model = BuildingMedia
        fields = ["building", *_MEDIA_FIELDS]
        read_only_fields = fields


class BuildingMediaWriteSerializer(serializers.ModelSerializer):
    building = ProjectScopedPrimaryKeyRelatedField(model=Building, project_field="project_id")
    file = TenantPrimaryKeyRelatedField(model=FileObject)

    class Meta:
        model = BuildingMedia
        fields = ["building", "file", "kind", "title", "caption", "is_cover", "sort_order"]

    def validate_file(self, value):
        return _validate_ready_file(value)


class BuildingDocumentSerializer(_AttachmentReadSerializer):
    class Meta:
        model = BuildingDocument
        fields = ["building", *_DOCUMENT_FIELDS]
        read_only_fields = fields


class BuildingDocumentWriteSerializer(serializers.ModelSerializer):
    building = ProjectScopedPrimaryKeyRelatedField(model=Building, project_field="project_id")
    file = TenantPrimaryKeyRelatedField(model=FileObject)

    class Meta:
        model = BuildingDocument
        fields = ["building", "file", "doc_type", "title", "is_confidential"]

    def validate_file(self, value):
        return _validate_ready_file(value)


# --- ViewSet-ҳо --------------------------------------------------------------
class _AttachmentMediaViewSet(
    ProjectScopedViewSetMixin, TenantScopedViewSetMixin, viewsets.ModelViewSet
):
    """Асоси муштарак барои медиаи Лоиҳа/Бино.

    Зерсинфҳо ``parent_field`` (номи FK-и волид), ``project_scope_field`` ва
    ҷуфти serializer-ҳоро муайян мекунанд; боқӣ — ҳамон рафтори
    ``UnitMediaViewSet``.

    ``project_scope_field`` дар ин ҷои муштарак эълон НАМЕШАВАД: волиди
    зерсинфҳо гуногун аст (``project`` vs ``building``) ва «пешфарзи оқилона»
    маҳз ҳамон хатоест, ки ``ProjectScopedViewSetMixin`` ошкоро манъ мекунад.
    """

    #: Номи майдони FK ба волид ("project" ё "building").
    parent_field: str = ""
    read_serializer_class: type[serializers.ModelSerializer]
    write_serializer_class: type[serializers.ModelSerializer]

    permission_classes = [HasPermission]
    required_permissions = MEDIA_PERMISSIONS
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_serializer_class(self):
        return (
            self.write_serializer_class if self.action == "create" else self.read_serializer_class
        )

    def perform_create(self, serializer):
        media = serializer.save(company=self.request.company, uploaded_by=self.request.user)
        if media.is_cover:
            self._set_cover(media)

    def _set_cover(self, media):
        """Танҳо як cover: бародаронро хомӯш карда, cover_image-и волидро мегузорем."""
        parent = getattr(media, self.parent_field)
        siblings = {self.parent_field: parent}
        type(media).objects.for_company(self.request.company).filter(**siblings).exclude(
            pk=media.pk
        ).update(is_cover=False)
        parent.cover_image_id = media.file_id
        parent.updated_by = self.request.user
        parent.save(update_fields=["cover_image", "updated_by", "updated_at"])

    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        self.perform_create(write)
        return Response(self.read_serializer_class(write.instance).data, status=201)

    def perform_destroy(self, instance):
        instance.soft_delete(by=self.request.user)


class _AttachmentDocumentViewSet(
    ProjectScopedViewSetMixin, TenantScopedViewSetMixin, viewsets.ModelViewSet
):
    """Асоси муштарак барои ҳуҷҷатҳои Лоиҳа/Бино (бо назорати махфият).

    Доира ва махфият ду филтри МУСТАҚИЛанд: ``project_scope_field`` дар
    зерсинф эълон мешавад (ниг. ``_AttachmentMediaViewSet``), ва
    ``get_queryset``-и ин ҷо болои он филтри ``is_confidential``-ро мегузорад.
    """

    parent_field: str = ""
    read_serializer_class: type[serializers.ModelSerializer]
    write_serializer_class: type[serializers.ModelSerializer]

    permission_classes = [HasPermission]
    required_permissions = DOCUMENT_PERMISSIONS
    http_method_names = ["get", "post", "delete", "head", "options"]

    def _can_see_confidential(self) -> bool:
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, DOCUMENT_CONFIDENTIAL_PERMISSION)

    def get_queryset(self):
        qs = super().get_queryset()
        if not self._can_see_confidential():
            qs = qs.filter(is_confidential=False)
        return qs

    def get_serializer_class(self):
        return (
            self.write_serializer_class if self.action == "create" else self.read_serializer_class
        )

    def perform_create(self, serializer):
        serializer.save(company=self.request.company, uploaded_by=self.request.user)

    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        self.perform_create(write)
        return Response(self.read_serializer_class(write.instance).data, status=201)

    def perform_destroy(self, instance):
        instance.soft_delete(by=self.request.user)


class ProjectMediaViewSet(_AttachmentMediaViewSet):
    """Сурат/рендер/мастер-плани лоиҳа."""

    #: FK-и ``project`` ҳатмист → ``nullable`` лозим нест.
    project_scope_field = "project_id"
    queryset = ProjectMedia.objects.select_related("file", "project").all()
    parent_field = "project"
    read_serializer_class = ProjectMediaSerializer
    write_serializer_class = ProjectMediaWriteSerializer
    filterset_fields = ["project", "kind", "is_cover"]
    ordering = ["project", "sort_order"]

    @extend_schema(tags=["project-media"], responses=None)
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        media = self.get_object()
        url = file_services.download_url(media.file, actor=request.user, request=request)
        return Response({"url": url, "expires_in": settings.FILE_SIGNED_URL_TTL})


class ProjectDocumentViewSet(_AttachmentDocumentViewSet):
    """Ҳуҷҷатҳои лоиҳа; махфиҳо иҷозати иловагӣ мехоҳанд."""

    #: FK-и ``project`` ҳатмист → ``nullable`` лозим нест.
    project_scope_field = "project_id"
    queryset = ProjectDocument.objects.select_related("file", "project").all()
    parent_field = "project"
    read_serializer_class = ProjectDocumentSerializer
    write_serializer_class = ProjectDocumentWriteSerializer
    filterset_fields = ["project", "doc_type", "is_confidential"]
    ordering = ["project", "-created_at"]

    @extend_schema(tags=["project-documents"], responses=None)
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        # queryset аллакай ҳуҷҷати махфиро пинҳон кардааст, агар иҷозат набошад.
        document = self.get_object()
        url = file_services.download_url(document.file, actor=request.user, request=request)
        return Response({"url": url, "expires_in": settings.FILE_SIGNED_URL_TTL})


class BuildingMediaViewSet(_AttachmentMediaViewSet):
    """Сурат/рендер/нақшаи бино."""

    #: Бино тавассути ``building__project`` мерасад — ҳарду hop ҳатмист.
    project_scope_field = "building__project_id"
    queryset = BuildingMedia.objects.select_related("file", "building").all()
    parent_field = "building"
    read_serializer_class = BuildingMediaSerializer
    write_serializer_class = BuildingMediaWriteSerializer
    filterset_fields = ["building", "kind", "is_cover"]
    ordering = ["building", "sort_order"]

    @extend_schema(tags=["building-media"], responses=None)
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        media = self.get_object()
        url = file_services.download_url(media.file, actor=request.user, request=request)
        return Response({"url": url, "expires_in": settings.FILE_SIGNED_URL_TTL})


class BuildingDocumentViewSet(_AttachmentDocumentViewSet):
    """Ҳуҷҷатҳои бино; махфиҳо иҷозати иловагӣ мехоҳанд."""

    #: Ҳамон роҳи ``BuildingMediaViewSet``.
    project_scope_field = "building__project_id"
    queryset = BuildingDocument.objects.select_related("file", "building").all()
    parent_field = "building"
    read_serializer_class = BuildingDocumentSerializer
    write_serializer_class = BuildingDocumentWriteSerializer
    filterset_fields = ["building", "doc_type", "is_confidential"]
    ordering = ["building", "-created_at"]

    @extend_schema(tags=["building-documents"], responses=None)
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        # queryset аллакай ҳуҷҷати махфиро пинҳон кардааст, агар иҷозат набошад.
        document = self.get_object()
        url = file_services.download_url(document.file, actor=request.user, request=request)
        return Response({"url": url, "expires_in": settings.FILE_SIGNED_URL_TTL})
