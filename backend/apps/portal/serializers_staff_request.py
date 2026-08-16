"""Serializer-ҳои мизи кории КОРМАНД барои дархостҳо (Phase 9.7).

Ин ҷо ``ModelSerializer`` иҷозат дода мешавад — гиранда корманди дорои
``customers.manage_requests`` аст ва майдонҳои хидматӣ (``assigned_to``,
``crm_activity_id``, ду ҳисобкунаки хонданашуда) маҳз ба ӯ лозим доранд.

*** ТОЗАКУНИИ МАТН ДАР ҲАРДУ САРҲАД ***

``PlainTextField`` аз ``serializers_portal_request`` дубора истифода мешавад:
паёми корманд низ ба кабинети МУШТАРӢ меравад ва як тег дар он ҳамон XSS-и
байнисарҳадӣ мебуд, танҳо дар самти муқобил. Ду татбиқи тозакунӣ маънои ду
рафтори гуногунро дошт.

*** ЧАРО ҲОЛАТ ВА РАҚАМ ДАР WRITE SERIALIZER НЕСТАНД ***

``status``, ``request_number``, ``resolved_at``, ``closed_at`` ва
ҳисобкунакҳо ҳама аз сервис меоянд. Дар serializer навишташаванда буданашон
маънои онро дошт, ки як ``PATCH`` метавонад матритсаи гузаришро давр занад.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.common.serializers import TenantPrimaryKeyRelatedField
from apps.files.models import FileObject

from .models_customer import CustomerProfile
from .models_property import CustomerProperty
from .models_request import (
    CustomerRequest,
    CustomerRequestAttachment,
    CustomerRequestMessage,
    CustomerRequestPriority,
    CustomerRequestStatus,
    CustomerRequestStatusHistory,
    CustomerRequestType,
)
from .serializers_portal_request import PlainTextField

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


class CustomerRequestAttachmentSerializer(serializers.ModelSerializer):
    file_name = serializers.CharField(source="file.original_filename", read_only=True, default="")

    class Meta:
        model = CustomerRequestAttachment
        fields = ["id", "message", "file", "file_name", "caption", *_AUDIT_FIELDS]
        read_only_fields = fields


class CustomerRequestMessageSerializer(serializers.ModelSerializer):
    attachments = CustomerRequestAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = CustomerRequestMessage
        fields = [
            "id",
            "request",
            "author_kind",
            "author",
            "body",
            "read_by_customer_at",
            "read_by_staff_at",
            "attachments",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class CustomerRequestStatusHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerRequestStatusHistory
        fields = [
            "id",
            "request",
            "from_status",
            "to_status",
            "reason",
            "actor",
            "actor_kind",
            "created_at",
        ]
        read_only_fields = fields


class CustomerRequestSerializer(serializers.ModelSerializer):
    customer_number = serializers.CharField(
        source="customer.customer_number", read_only=True, default=""
    )
    unit_number = serializers.CharField(source="property.unit.number", read_only=True, default="")
    messages_count = serializers.SerializerMethodField()

    class Meta:
        model = CustomerRequest
        fields = [
            "id",
            "customer",
            "customer_number",
            "property",
            "unit_number",
            "request_number",
            "request_type",
            "subject",
            "description",
            "priority",
            "status",
            "assigned_to",
            "resolved_at",
            "closed_at",
            "last_message_at",
            "unread_for_customer",
            "unread_for_staff",
            "crm_activity_id",
            "messages_count",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_messages_count(self, obj) -> int:
        """Аз аннотатсия, агар бошад; вагарна аз худи алоқа.

        Рӯйхат аннотатсияи ``messages_count``-ро мегирад (ниг.
        ``CustomerRequestViewSet.get_queryset``) ва он ҷо ``obj.messages.count()``
        як query ба ҲАР сатр мешуд. Барои як объект (ҷавоби ``create``,
        ``assign``, ``transition``…) аннотатсия нест ва як ``COUNT`` арзон аст,
        бинобар ин роҳи кӯҳна ҳамчун фолбэк мемонад — ва serializer берун аз
        viewset низ кор мекунад.
        """
        annotated = getattr(obj, "messages_count", None)
        if annotated is not None:
            return int(annotated)
        return obj.messages.count()


class CustomerRequestCreateSerializer(serializers.Serializer):
    """Дархост аз номи муштарӣ (занг, вохӯрӣ, мактуб).

    Маҳдудияти шабонарӯзии §56 ба ин роҳ ТААЛЛУҚ НАДОРАД: он худсарпоии
    порталро мебандад, на кори корманд.
    """

    customer = TenantPrimaryKeyRelatedField(CustomerProfile)
    property = TenantPrimaryKeyRelatedField(
        CustomerProperty, required=False, allow_null=True, default=None
    )
    subject = PlainTextField(max_length=255)
    description = PlainTextField(max_length=8000, required=False, allow_blank=True, default="")
    request_type = serializers.ChoiceField(
        choices=CustomerRequestType.choices,
        required=False,
        default=CustomerRequestType.GENERAL,
    )
    priority = serializers.ChoiceField(
        choices=CustomerRequestPriority.choices,
        required=False,
        default=CustomerRequestPriority.NORMAL,
    )


class CustomerRequestUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerRequest
        fields = ["request_type", "priority", "subject", "description"]
        extra_kwargs = {name: {"required": False} for name in fields}


class CustomerRequestMessageCreateSerializer(serializers.Serializer):
    body = PlainTextField(max_length=8000)
    files = serializers.ListField(
        child=TenantPrimaryKeyRelatedField(FileObject),
        required=False,
        allow_empty=True,
        default=list,
    )


class CustomerRequestTransitionSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=CustomerRequestStatus.choices)
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class CustomerRequestAssignSerializer(serializers.Serializer):
    #: ``None`` = таъинотро гирифтан (дархост ба навбати умумӣ бармегардад).
    assigned_to = serializers.UUIDField(required=False, allow_null=True, default=None)
    expected_version = serializers.IntegerField(min_value=0)


__all__ = [
    "CustomerRequestAssignSerializer",
    "CustomerRequestAttachmentSerializer",
    "CustomerRequestCreateSerializer",
    "CustomerRequestMessageCreateSerializer",
    "CustomerRequestMessageSerializer",
    "CustomerRequestSerializer",
    "CustomerRequestStatusHistorySerializer",
    "CustomerRequestTransitionSerializer",
    "CustomerRequestUpdateSerializer",
]
