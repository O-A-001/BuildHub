from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission

from . import services
from .models import FileObject
from .serializers import (
    CompleteUploadSerializer,
    FileObjectSerializer,
    PresignUploadSerializer,
)


class FileViewSet(
    TenantScopedViewSetMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = FileObjectSerializer
    queryset = FileObject.objects.all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "file.view",
        "retrieve": "file.view",
        "destroy": "file.delete",
        "presign_upload": "file.upload",
        "complete_upload": "file.upload",
        "download_url": "file.view",
    }

    @extend_schema(tags=["files"], request=PresignUploadSerializer)
    @action(detail=False, methods=["post"], url_path="presign-upload")
    def presign_upload(self, request):
        data = PresignUploadSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        file_object, presign = services.initiate_upload(
            company=request.company,
            uploaded_by=request.user,
            filename=data.validated_data["filename"],
            content_type=data.validated_data["content_type"],
            size=data.validated_data["size"],
            category=data.validated_data["category"],
            is_private=data.validated_data["is_private"],
            request=request,
        )
        return Response(
            {"file": FileObjectSerializer(file_object).data, "upload": presign}, status=201
        )

    @extend_schema(tags=["files"], request=CompleteUploadSerializer)
    @action(detail=False, methods=["post"], url_path="complete-upload")
    @idempotent("file_complete", required=False)
    def complete_upload(self, request):
        data = CompleteUploadSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        file_object = self.get_queryset().filter(id=data.validated_data["file_id"]).first()
        if file_object is None:
            raise err.AppError("Файл ёфт нашуд.", code="file_not_found", http_status=404)
        services.complete_upload(
            file_object, checksum=data.validated_data.get("checksum", ""), request=request
        )
        return Response(FileObjectSerializer(file_object).data)

    @extend_schema(tags=["files"])
    @action(detail=True, methods=["get"], url_path="download-url")
    def download_url(self, request, pk=None):
        file_object = self.get_object()
        url = services.download_url(file_object, actor=request.user, request=request)
        return Response({"url": url, "expires_in": None})

    def perform_destroy(self, instance):
        services.delete_file(instance, by=self.request.user, request=self.request)
