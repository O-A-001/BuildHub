"""Боркунии файл дар портали МУШТАРӢ (Phase 9.8, ислоҳи 1).

``POST /api/v1/portal/uploads/presign/`` ва ``POST …/uploads/complete/``.

*** ЧАРО ЭНДПОИНТИ КОРМАНДӢ КУШОДА НАМЕШАВАД ***

Сабабҳо дар ``services_upload``-и ҳамин app ҳастанд. Ин ҷо танҳо қабати HTTP:
дарвозаи ``IsCustomerMembership`` (аз ``CustomerScopedViewSetMixin``), throttle-и
``portal_upload`` ва ду serializer. Ҳеҷ мантиқи файл ин ҷо нест.

*** ЧАРО ``get_queryset`` ПУРРА ИВАЗ МЕШАВАД ***

``FileObject`` ба ``CustomerProfile`` ``ForeignKey`` НАДОРАД — эгадории он
``uploaded_by`` (корбар) аст. Ҳамон қарори ``PortalNotificationViewSet``:
mixin барои ДАРВОЗА (профили фаъол + узвияти муштарӣ) мемонад, вале филтр
дасти худамон навишта мешавад. Илова бар ``uploaded_by`` филтри ``category``
низ ҳаст: файли кормандӣ (масалан экспорти CRM) ҳатто барои ҳамон корбар ба
``complete/``-и портал намеояд.
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.utils import extend_schema
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.common.utils import safe_json
from apps.files.models import FileObject

from . import services_upload
from .mixins import CustomerScopedViewSetMixin

PORTAL_UPLOADS_TAG = "portal-uploads"


class PortalUploadPresignSerializer(serializers.Serializer):
    """Дархости presign.

    ``is_private`` ҚАСДАН НЕСТ: ҳар файли портал хусусист ва интихоб ба
    муштарӣ дода намешавад. ``category`` ҳатмист — «пешфарзи умумӣ» маънои
    файли бе мақсадро дошт, ки баъдан ба ҳар ҷо васл мешуд.
    """

    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=120)
    size = serializers.IntegerField(min_value=1)
    category = serializers.ChoiceField(choices=sorted(services_upload.PORTAL_UPLOAD_CATEGORIES))


class PortalUploadCompleteSerializer(serializers.Serializer):
    file_id = serializers.UUIDField()
    checksum = serializers.CharField(required=False, allow_blank=True, default="", max_length=128)


class PortalUploadTargetSerializer(serializers.Serializer):
    """Ҷои боркунӣ — ҳамон қарордоди ``apps.files``-и мавҷуда."""

    method = serializers.CharField()
    url = serializers.CharField()
    headers = serializers.DictField(child=serializers.CharField(), required=False)
    expires_in = serializers.IntegerField(allow_null=True, required=False)


class PortalUploadFileSerializer(serializers.Serializer):
    """Проексияи БЕХАТАРи файл барои муштарӣ.

    ``object_key``, ``bucket`` ва ``uploaded_by`` ин ҷо НЕСТАНД: калиди объект
    сохтори дохилии анборро ошкор мекунад ва муштарӣ барои кор бо файл танҳо
    ``id``-ро лозим дорад.
    """

    id = serializers.UUIDField()
    category = serializers.CharField()
    original_filename = serializers.CharField()
    content_type = serializers.CharField()
    size = serializers.IntegerField()
    status = serializers.CharField()
    created_at = serializers.DateTimeField()
    completed_at = serializers.DateTimeField(allow_null=True)


class PortalUploadPresignResponseSerializer(serializers.Serializer):
    file = PortalUploadFileSerializer()
    upload = PortalUploadTargetSerializer()


def build_file_row(file_object: FileObject) -> dict[str, Any]:
    return {
        "id": file_object.id,
        "category": file_object.category,
        "original_filename": file_object.original_filename,
        "content_type": file_object.content_type,
        "size": file_object.size,
        "status": file_object.status,
        "created_at": file_object.created_at,
        "completed_at": file_object.completed_at,
    }


class PortalUploadViewSet(CustomerScopedViewSetMixin, viewsets.GenericViewSet):
    """``/api/v1/portal/uploads/`` — ду action-и собит, ҳеҷ ``list``/``retrieve``.

    Рӯйхати файлҳо ҚАСДАН нест: муштарӣ файлро на «дар анбор», балки дар
    сатри вобастааш мебинад (далели пардохт, замимаи дархост, далели кафолат)
    ва ҳар яке серҳадҳои худро дорад.
    """

    queryset = FileObject.objects.all()
    serializer_class = PortalUploadPresignSerializer
    http_method_names = ["post", "head", "options"]
    throttle_classes = [CompanyScopedRateThrottle]
    #: ҲАР ДУ action маҳдуд мешаванд: ``complete/`` низ навиштани база аст ва
    #: ҳалқаи бемаҳдудияти он ҳамон қадар зараровар.
    throttle_scope_map = {
        "presign": ThrottleScope.PORTAL_UPLOAD,
        "complete": ThrottleScope.PORTAL_UPLOAD,
    }

    def get_queryset(self):
        # ҚАСДАН БЕ ``super()`` — ниг. docstring-и модул.
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        # Профил ҳамоно ҳал мешавад: он дарвозаи «портали фаъол»-ро иҷро
        # мекунад (муштарии басташуда файл бор карда наметавонад).
        self.get_customer_profile()
        return FileObject.objects.for_company(company).filter(
            uploaded_by=self.request.user,
            category__in=sorted(services_upload.PORTAL_UPLOAD_CATEGORIES),
        )

    @extend_schema(
        tags=[PORTAL_UPLOADS_TAG],
        summary="Presign барои боркунии файли муштарӣ",
        request=PortalUploadPresignSerializer,
        responses={201: PortalUploadPresignResponseSerializer},
    )
    @action(detail=False, methods=["post"], url_path="presign")
    def presign(self, request):
        write = PortalUploadPresignSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        file_object, upload = services_upload.presign(
            company=request.company,
            user=request.user,
            filename=write.validated_data["filename"],
            content_type=write.validated_data["content_type"],
            size=write.validated_data["size"],
            category=write.validated_data["category"],
            request=request,
        )
        body = PortalUploadPresignResponseSerializer(
            {"file": build_file_row(file_object), "upload": upload}
        ).data
        return Response(safe_json(body), status=201)

    @extend_schema(
        tags=[PORTAL_UPLOADS_TAG],
        summary="Ба итмом расонидани боркунӣ",
        request=PortalUploadCompleteSerializer,
        responses={200: PortalUploadFileSerializer},
    )
    @action(detail=False, methods=["post"], url_path="complete")
    def complete(self, request):
        write = PortalUploadCompleteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        # ``get_queryset`` аллакай tenant + муаллиф + категорияро маҳдуд
        # мекунад, бинобар ин файли каси дигар ин ҷо 404 медиҳад, на 403.
        file_object = self.get_queryset().filter(pk=write.validated_data["file_id"]).first()
        if file_object is None:
            raise err.CustomerDocumentNotFound(
                details={"file_id": str(write.validated_data["file_id"])}
            )
        row = services_upload.complete(
            file_object=file_object,
            checksum=write.validated_data.get("checksum", ""),
            request=request,
        )
        return Response(safe_json(PortalUploadFileSerializer(build_file_row(row)).data))


__all__ = [
    "PORTAL_UPLOADS_TAG",
    "PortalUploadCompleteSerializer",
    "PortalUploadFileSerializer",
    "PortalUploadPresignResponseSerializer",
    "PortalUploadPresignSerializer",
    "PortalUploadViewSet",
    "build_file_row",
]
