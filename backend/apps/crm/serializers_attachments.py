"""Serializer-ҳои замимаҳои CRM (``CRMAttachment``).

Ду қоидаи ҳатмии ин файл (ҳамон қоидаҳои ``serializers_interests``):

1. **Ҳамаи майдонҳои намоиш танҳо ХОНДАНӢанд.** Ҳар навиштан аз қабати
   ``services_attachments`` мегузарад (қулф, audit, ``row_version``).
2. **FK-ҳои дархост бо tenant МАҲДУД НАМЕШАВАНД.** ID-и ширкати дигар набояд
   ба «вуҷуд надорад»-и норавшан табдил ёбад — қарордоди Phase 3 коди ошкорои
   ``cross_tenant_reference``-ро талаб мекунад; санҷиш дар
   ``services_attachments.resolve_entity_link`` аст.

Метаданнҳои ҳассоси файл (``object_key``, ``bucket``, ``checksum``) дар ҲЕҶ
serializer нестанд: роҳи хоми MinIO ба ҷавобҳо намебарояд, боркашӣ танҳо
тавассути amali ``download-url`` бо URL-и имзошудаи кӯтоҳумр.
"""

from __future__ import annotations

from rest_framework import serializers

from .attachment_models import CRMAttachment, CRMAttachmentType
from .models import CRMActivity, CRMContact, Lead, Opportunity, PropertyShowing

#: Майдонҳои қарордоди хониш — БЕ object_key/bucket/checksum.
_ATTACHMENT_READ_FIELDS = [
    "id",
    "attachment_type",
    "is_confidential",
    "title",
    "note",
    "contact",
    "lead",
    "opportunity",
    "activity",
    "showing",
    "reservation_id",
    "file",
    "original_filename",
    "content_type",
    "size",
    "file_status",
    "archived_at",
    "created_by",
    "created_at",
    "updated_at",
    "row_version",
]


class CRMAttachmentSerializer(serializers.ModelSerializer):
    """Намоиши замима: пайванд + метаданни БЕХАТАРи файл (бе роҳи хом)."""

    original_filename = serializers.CharField(source="file.original_filename", read_only=True)
    content_type = serializers.CharField(source="file.content_type", read_only=True)
    size = serializers.IntegerField(source="file.size", read_only=True)
    file_status = serializers.CharField(source="file.status", read_only=True)

    class Meta:
        model = CRMAttachment
        fields = _ATTACHMENT_READ_FIELDS
        read_only_fields = fields


class CRMAttachmentRequestUploadSerializer(serializers.Serializer):
    """Дархости оғози боркунӣ (``request-upload``).

    Маҳз ЯК пайванд (contact/lead/opportunity/activity/showing/reservation_id)
    интизор аст — санҷиши «маҳз як» ва tenant дар қабати service аст, то коди
    хато устувор монад.
    """

    attachment_type = serializers.ChoiceField(choices=CRMAttachmentType.choices)
    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=120)
    size = serializers.IntegerField(min_value=1)
    is_confidential = serializers.BooleanField(required=False, default=False)
    title = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    note = serializers.CharField(max_length=512, required=False, allow_blank=True, default="")

    contact = serializers.PrimaryKeyRelatedField(
        queryset=CRMContact.objects.all(), required=False, allow_null=True
    )
    lead = serializers.PrimaryKeyRelatedField(
        queryset=Lead.objects.all(), required=False, allow_null=True
    )
    opportunity = serializers.PrimaryKeyRelatedField(
        queryset=Opportunity.objects.all(), required=False, allow_null=True
    )
    activity = serializers.PrimaryKeyRelatedField(
        queryset=CRMActivity.objects.all(), required=False, allow_null=True
    )
    showing = serializers.PrimaryKeyRelatedField(
        queryset=PropertyShowing.objects.all(), required=False, allow_null=True
    )
    reservation_id = serializers.UUIDField(required=False, allow_null=True)


class CRMAttachmentCompleteSerializer(serializers.Serializer):
    """Дархости анҷоми боркунӣ — checksum ихтиёрӣ, version ҳатмӣ."""

    checksum = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class CRMAttachmentDownloadSerializer(serializers.Serializer):
    """Дархости URL-и боркашӣ — version ихтиёрӣ (GET-и иттилоотӣ нест, POST)."""

    expected_version = serializers.IntegerField(min_value=0, required=False)


class CRMAttachmentArchiveSerializer(serializers.Serializer):
    """Дархости бойгонӣ/барқарор — сабаб ихтиёрӣ, version ҳатмӣ."""

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


# --- ҷавобҳои сохта (барои OpenAPI) ------------------------------------------
class PresignedUploadSerializer(serializers.Serializer):
    """Қисмати presigned PUT-и ҷавоби ``request-upload``."""

    method = serializers.CharField()
    url = serializers.CharField()
    headers = serializers.DictField(child=serializers.CharField())
    expires_in = serializers.IntegerField()


class CRMAttachmentCreatedSerializer(serializers.Serializer):
    """Ҷавоби ``request-upload`` — худи сатр + маълумоти боркунӣ."""

    attachment = CRMAttachmentSerializer()
    upload = PresignedUploadSerializer()


class CRMAttachmentDownloadUrlSerializer(serializers.Serializer):
    """Ҷавоби ``download-url`` — URL-и имзошудаи кӯтоҳумр."""

    url = serializers.CharField()
    expires_in = serializers.IntegerField()
