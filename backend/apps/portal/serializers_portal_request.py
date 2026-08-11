"""Сарҳади МУШТАРӢ барои дархостҳо ва огоҳиномаҳо (Phase 9.7).

Allowlist-и ДАСТӢ — ҳамон сабаби ``serializers_portal.py``.

*** ЧИ ҲЕҶ ГОҲ БА МУШТАРӢ НАМЕБАРОЯД ***

``assigned_to`` (номи корманд ва худи факти таъинот), ``crm_activity_id``,
``unread_for_staff``, ``read_by_staff_at``, ``created_by``/``updated_by``,
матни сабаби гузариш ва тамоми ``status_history`` — ҳамаи инҳо ташкили
ДОХИЛИИ корро ошкор мекунанд.

*** ЧАРО ``author_kind``, НА НОМИ МУАЛЛИФ ***

Муштарӣ бояд бидонад «ин ҷавоби ширкат аст» ё «ин матни худи ман аст». Номи
корманди мушаххас ба ин савол чизе илова намекунад, вале PII-и корманд ва
сохтори дохилии дастаро ошкор мекунад.

*** ХАТАРИ HTML ***

``body`` ҳангоми ВУРУД бо ``services_request.plain_text`` тоза мешавад ва дар
база аллакай матни оддист. Тозакунӣ маҳз дар serializer аст, то ҳар роҳи нави
навиштан (портал, корманд, import) аз ҳамон як дарвоза гузарад.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from .models_request import (
    CustomerRequest,
    CustomerRequestMessage,
    CustomerRequestPriority,
    CustomerRequestType,
)
from .services_request import plain_text


class PlainTextField(serializers.CharField):
    """``CharField``-и матни ОДДӢ — тегҳо тоза ва пас аз он холӣ рад мешавад.

    Тозакунӣ ҳамеша (на танҳо рад) иҷро мешавад: муштарии оддӣ метавонад
    тасодуфан ``<`` нависад ва ҷавоби 400 барои ӯ фаҳмо нест. Вале агар пас
    аз тозакунӣ ҳеҷ матн намонад, вуруд рад мешавад.
    """

    def to_internal_value(self, data: Any) -> str:
        value = plain_text(super().to_internal_value(data))
        if not value and not self.allow_blank:
            self.fail("blank")
        return value


# =============================================================================
# Дархостҳо
# =============================================================================
class PortalRequestListSerializer(serializers.Serializer):
    """Сатри рӯйхати «дархостҳои ман»."""

    id = serializers.UUIDField()
    request_number = serializers.CharField()
    request_type = serializers.CharField()
    subject = serializers.CharField(allow_blank=True)
    priority = serializers.CharField()
    status = serializers.CharField()
    created_at = serializers.DateTimeField()
    last_message_at = serializers.DateTimeField(allow_null=True)
    resolved_at = serializers.DateTimeField(allow_null=True)
    #: ТАНҲО ҳисоби ХУДИ муштарӣ — ``unread_for_staff`` ин ҷо намеояд.
    unread_count = serializers.IntegerField()
    unit_number = serializers.CharField(allow_blank=True)


class PortalRequestAttachmentSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    caption = serializers.CharField(allow_blank=True)
    filename = serializers.CharField(allow_blank=True)
    url = serializers.CharField(allow_null=True)


class PortalRequestMessageSerializer(serializers.Serializer):
    """Паём — БЕ номи муаллиф (ниг. docstring-и модул)."""

    id = serializers.UUIDField()
    author_kind = serializers.CharField()
    body = serializers.CharField(allow_blank=True)
    created_at = serializers.DateTimeField()
    read_at = serializers.DateTimeField(allow_null=True)
    attachments = PortalRequestAttachmentSerializer(many=True)


class PortalRequestDetailSerializer(PortalRequestListSerializer):
    description = serializers.CharField(allow_blank=True)
    messages_count = serializers.IntegerField()


class PortalRequestCreateSerializer(serializers.Serializer):
    """Сохтани дархост аз портал.

    ``status``, ``assigned_to`` ва ``request_number`` ин ҷо ҚАСДАН нестанд:
    ҳолати ибтидоӣ ҳамеша ``open`` аст, таъинот кори корманд ва рақам аз
    ҳисобкунаки ягона меояд.
    """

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
    property = serializers.UUIDField(required=False, allow_null=True, default=None)


class PortalRequestMessageCreateSerializer(serializers.Serializer):
    body = PlainTextField(max_length=8000)
    #: ID-и файлҳо; эгадорӣ ва tenant дар view санҷида мешаванд.
    file_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, allow_empty=True, default=list
    )


class PortalRequestCancelSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(max_length=255)


# =============================================================================
# Огоҳиномаҳо (§117)
# =============================================================================
#: Калидҳои ``Notification.data``, ки ба портал баромада метавонанд. Ҳамаи
#: рӯйдодҳои портал аллакай тавассути ``events.scrub_payload`` мегузаранд,
#: вале ин ҷадвал ба ҲАМАИ огоҳиномаҳои корбар нигоҳ мекунад — аз ҷумла ба
#: онҳое, ки домени дигар (масалан CRM) сохтааст.
NOTIFICATION_DATA_KEYS: frozenset[str] = frozenset(
    {
        "event",
        "status",
        "from_status",
        "to_status",
        "kind",
        "request_kind",
        "document_kind",
        "date",
        "due_date",
        "published_at",
        "days_left",
        "days_overdue",
        "installment_index",
    }
)

_ID_SUFFIXES = ("_id", "_ids")


def scrub_notification_data(data: Any) -> dict[str, Any]:
    """``Notification.data``-ро то калидҳои бехатар маҳдуд мекунад."""
    if not isinstance(data, dict):
        return {}
    return {
        key: value
        for key, value in data.items()
        if key in NOTIFICATION_DATA_KEYS or str(key).endswith(_ID_SUFFIXES)
    }


class PortalNotificationSerializer(serializers.Serializer):
    """Огоҳиномаи in-app.

    ``body`` ҚАСДАН НЕСТ: ``portal.notifications`` онро ҳамеша холӣ месозад ва
    домени дигар метавонад матни дохилиро дар он гузошта бошад.

    Калид ``payload`` аст, на ``data``: ``data`` номи ЗАХИРАШУДАИ худи
    ``serializers.Serializer`` мебошад (``serializer.data``) ва майдони
    ҳамном қарордоди синфи асосиро мепӯшонад — ҳамон доми
    ``PortalFloorRefSerializer.label``.
    """

    id = serializers.UUIDField()
    type = serializers.CharField()
    title = serializers.CharField(allow_blank=True)
    status = serializers.CharField()
    created_at = serializers.DateTimeField()
    read_at = serializers.DateTimeField(allow_null=True)
    payload = serializers.DictField()


class PortalNotificationCountSerializer(serializers.Serializer):
    count = serializers.IntegerField()


class PortalNotificationReadAllSerializer(serializers.Serializer):
    updated = serializers.IntegerField()


# =============================================================================
# Сохтани сатрҳо
# =============================================================================
def build_request_row(request_row: CustomerRequest) -> dict[str, Any]:
    """Сатри рӯйхат — ЯГОНА ҷои харитасозӣ."""
    link = request_row.property
    unit = getattr(link, "unit", None)
    return {
        "id": request_row.id,
        "request_number": request_row.request_number,
        "request_type": request_row.request_type,
        "subject": request_row.subject,
        "priority": request_row.priority,
        "status": request_row.status,
        "created_at": request_row.created_at,
        "last_message_at": request_row.last_message_at,
        "resolved_at": request_row.resolved_at,
        "unread_count": request_row.unread_for_customer,
        "unit_number": getattr(unit, "number", "") or "",
    }


def build_request_detail(request_row: CustomerRequest, *, messages_count: int) -> dict[str, Any]:
    row = build_request_row(request_row)
    row["description"] = request_row.description
    row["messages_count"] = messages_count
    return row


def build_message_row(message: CustomerRequestMessage) -> dict[str, Any]:
    """Паём + замимаҳо бо URL-и имзошудаи кӯтоҳмуддат."""
    from apps.files.storage import get_storage

    storage = get_storage()
    attachments = []
    for item in message.attachments.all():
        file_object = item.file
        if file_object is None:  # pragma: no cover — маълумоти вайрон
            continue
        if str(file_object.company_id) != str(message.company_id):  # pragma: no cover
            continue
        attachments.append(
            {
                "id": item.pk,
                "caption": item.caption,
                "filename": file_object.original_filename or "",
                "url": storage.presign_download(file_object.object_key),
            }
        )
    return {
        "id": message.id,
        "author_kind": message.author_kind,
        "body": message.body,
        "created_at": message.created_at,
        "read_at": message.read_by_customer_at,
        "attachments": attachments,
    }


def build_notification_row(notification) -> dict[str, Any]:
    return {
        "id": notification.id,
        "type": notification.type,
        "title": notification.title,
        "status": notification.status,
        "created_at": notification.created_at,
        "read_at": notification.read_at,
        "payload": scrub_notification_data(notification.data),
    }


__all__ = [
    "NOTIFICATION_DATA_KEYS",
    "PlainTextField",
    "PortalNotificationCountSerializer",
    "PortalNotificationReadAllSerializer",
    "PortalNotificationSerializer",
    "PortalRequestAttachmentSerializer",
    "PortalRequestCancelSerializer",
    "PortalRequestCreateSerializer",
    "PortalRequestDetailSerializer",
    "PortalRequestListSerializer",
    "PortalRequestMessageCreateSerializer",
    "PortalRequestMessageSerializer",
    "build_message_row",
    "build_notification_row",
    "build_request_detail",
    "build_request_row",
    "scrub_notification_data",
]
