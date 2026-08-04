"""Serializer-ҳои ҳуҷҷатҳои сохтмон (Phase 5.8).

Ду қоидаи ҳатмии ин файл (ҳамон қоидаҳои `serializers_attachments`):

1. **Ҳамаи майдонҳои намоиш танҳо ХОНДАНӢанд.** Ҳар навиштан аз
   `services_document` мегузарад (қулф, матритсаи гузариш, таърих, audit).
   Serializer ҳеҷ гоҳ `status`-ро қабул намекунад — вагарна матритсаи гузариш
   роҳи гардиш пайдо мекард.
2. **FK-ҳои дархост бо tenant МАҲДУД НАМЕШАВАНД.** ID-и ширкати дигар набояд
   ба «мавҷуд нест»-и норавшан табдил ёбад: қарордоди Phase 5 коди ошкорои
   `construction_wrong_tenant` (404)-ро талаб мекунад ва санҷиш дар
   `services_document.validate_document_links` аст.

Метаданнаи ҳассоси файл (`object_key`, `bucket`) дар ҲЕҶ serializer нест:
роҳи хоми MinIO ба ҷавоб намебарояд. Боркашӣ танҳо тавассути amali
`download-url` бо URL-и имзошудаи кӯтоҳумр.
"""

from __future__ import annotations

from typing import Any, NoReturn

from drf_spectacular.utils import extend_schema_serializer
from rest_framework import serializers

from apps.common import exceptions as err
from apps.projects.models import Project

from .models import ConstructionLocation
from .models_document import (
    ConstructionDocument,
    ConstructionDocumentApproval,
    ConstructionDocumentDistribution,
    ConstructionDocumentRevision,
    DistributionPurpose,
    DocumentConfidentiality,
    DocumentDiscipline,
    DocumentTransmittal,
    DocumentType,
)

# --- Намоиш ------------------------------------------------------------------
_REVISION_READ_FIELDS = [
    "id",
    "document",
    "revision_code",
    "checksum",
    "file_size",
    "content_type",
    "original_filename",
    "file_status",
    "notes",
    "issued_at",
    "is_immutable",
    "created_by",
    "created_at",
    "updated_at",
    "row_version",
]


class ConstructionDocumentRevisionSerializer(serializers.ModelSerializer):
    """Ревизия: метаданни БЕХАТАРи файл, бе роҳи хом.

    `checksum` қасдан НАМОЁН аст (бар хилофи замимаҳои CRM): маҳз бо он гиранда
    месанҷад, ки файли боркардааш ҳамон нусхаи расмист.
    """

    original_filename = serializers.CharField(source="file.original_filename", read_only=True)
    file_status = serializers.CharField(source="file.status", read_only=True)

    class Meta:
        model = ConstructionDocumentRevision
        fields = _REVISION_READ_FIELDS
        read_only_fields = fields


class ConstructionDocumentSerializer(serializers.ModelSerializer):
    """Намоиши ҳуҷҷат бо ревизияи ҷорӣ."""

    current_revision = ConstructionDocumentRevisionSerializer(read_only=True)
    revisions_count = serializers.SerializerMethodField()

    class Meta:
        model = ConstructionDocument
        fields = [
            "id",
            "project",
            "location",
            "document_number",
            "title",
            "description",
            "doc_type",
            "discipline",
            "status",
            "confidentiality",
            "current_revision",
            "revisions_count",
            "author",
            "reviewer",
            "approver",
            "effective_date",
            "superseded_date",
            "superseded_by",
            "archived_at",
            "created_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_revisions_count(self, obj: ConstructionDocument) -> int:
        return obj.revisions.count()


class ConstructionDocumentListSerializer(serializers.ModelSerializer):
    """Рӯйхат — бе ревизияи ҷобаҷошуда, то `list` дархости иловагӣ надиҳад."""

    current_revision_code = serializers.CharField(
        source="current_revision.revision_code", read_only=True, default=""
    )

    class Meta:
        model = ConstructionDocument
        fields = [
            "id",
            "project",
            "document_number",
            "title",
            "doc_type",
            "discipline",
            "status",
            "confidentiality",
            "current_revision",
            "current_revision_code",
            "effective_date",
            "archived_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ConstructionDocumentApprovalSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConstructionDocumentApproval
        fields = [
            "id",
            "document",
            "revision",
            "approver",
            "sequence",
            "decision",
            "comment",
            "decided_at",
            "row_version",
        ]
        read_only_fields = fields


class ConstructionDocumentDistributionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConstructionDocumentDistribution
        fields = [
            "id",
            "transmittal",
            "document",
            "revision",
            "recipient",
            "issued_at",
            "acknowledged_at",
            "row_version",
        ]
        read_only_fields = fields


class DocumentTransmittalSerializer(serializers.ModelSerializer):
    distributions = ConstructionDocumentDistributionSerializer(many=True, read_only=True)

    class Meta:
        model = DocumentTransmittal
        fields = [
            "id",
            "project",
            "transmittal_number",
            "subject",
            "note",
            "purpose",
            "status",
            "due_date",
            "issued_by",
            "issued_at",
            "acknowledged_at",
            "distributions",
            "created_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class DocumentTransmittalListSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentTransmittal
        fields = [
            "id",
            "project",
            "transmittal_number",
            "subject",
            "purpose",
            "status",
            "due_date",
            "issued_at",
            "acknowledged_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ConstructionStatusHistorySerializer(serializers.Serializer):
    """Таърихи гузариш — сатрҳои `ConstructionStatusHistory` (append-only)."""

    id = serializers.UUIDField(read_only=True)
    entity_type = serializers.CharField(read_only=True)
    entity_id = serializers.UUIDField(read_only=True)
    from_status = serializers.CharField(read_only=True)
    to_status = serializers.CharField(read_only=True)
    reason = serializers.CharField(read_only=True)
    #: ``changed_by_id`` мустақим гирифта мешавад (ҳамчун ``DailyReportHistory``):
    #: ин ҳам як дархости иловагӣ ба ҷадвали корбаронро сарфа мекунад ва ҳам ба
    #: drf-spectacular навъи ошкор (UUID) медиҳад — ``PrimaryKeyRelatedField``-и
    #: бе модел навъи худро надошт.
    changed_by = serializers.UUIDField(source="changed_by_id", read_only=True)
    occurred_at = serializers.DateTimeField(read_only=True)
    metadata = serializers.DictField(read_only=True)


# --- Дархостҳо ---------------------------------------------------------------
class OpaqueReferenceField(serializers.PrimaryKeyRelatedField):
    """FK-и дархост: «умуман нест» ва «дар ширкати дигар ҳаст» ЯК ҷавоб медиҳанд.

    Queryset қасдан бе tenant мемонад (қарордоди Phase 5: коди ошкорои
    `construction_wrong_tenant`, санҷиш дар қабати service). Вале то ин ҷо
    ду роҳ ду ҷавоби ГУНОГУН медоданд: ID-и ширкати бегона → 404
    `construction_wrong_tenant` (аз service), ID-и вуҷуднадошта → 400
    `validation_error` бо `does_not_exist`. Ҳамин фарқ oracle-и мавҷудияти
    байнитенантӣ буд — доштани UUID кифоя буд, то тасдиқ шавад, ки он дар
    ширкати дигар ВОҚЕАН ҳаст.

    Ҳоло ҳарду роҳ ҳамон 404-и ягона медиҳанд. `incorrect_type` (payload-и
    нодуруст) ҳамчун хатои валидатсия мемонад: он дар бораи мавҷудият чизе
    намегӯяд.
    """

    def __init__(self, *args: Any, entity: str, **kwargs: Any) -> None:
        self.entity = entity
        super().__init__(*args, **kwargs)

    def fail(self, key: str, **kwargs: Any) -> NoReturn:
        if key == "does_not_exist":
            raise err.ConstructionWrongTenant(details={"entity": self.entity})
        super().fail(key, **kwargs)


class ConstructionDocumentCreateSerializer(serializers.Serializer):
    """Сохтани ҳуҷҷат. `status` вуҷуд надорад — ҳолат амал аст, на майдон."""

    project = OpaqueReferenceField(queryset=Project.objects.all(), entity="project")
    location = OpaqueReferenceField(
        queryset=ConstructionLocation.objects.all(),
        entity="construction_location",
        required=False,
        allow_null=True,
    )
    document_number = serializers.CharField(max_length=64)
    title = serializers.CharField(max_length=255)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    doc_type = serializers.ChoiceField(choices=DocumentType.choices, default=DocumentType.DRAWING)
    discipline = serializers.ChoiceField(
        choices=DocumentDiscipline.choices, default=DocumentDiscipline.GENERAL
    )
    confidentiality = serializers.ChoiceField(
        choices=DocumentConfidentiality.choices, default=DocumentConfidentiality.INTERNAL
    )


class ConstructionDocumentUpdateSerializer(serializers.Serializer):
    """Навсозии метаданна — ҳамаи майдонҳо ихтиёрӣ, version ҳатмӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    title = serializers.CharField(max_length=255, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    doc_type = serializers.ChoiceField(choices=DocumentType.choices, required=False)
    discipline = serializers.ChoiceField(choices=DocumentDiscipline.choices, required=False)
    confidentiality = serializers.ChoiceField(
        choices=DocumentConfidentiality.choices, required=False
    )
    location = OpaqueReferenceField(
        queryset=ConstructionLocation.objects.all(),
        entity="construction_location",
        required=False,
        allow_null=True,
    )


class RevisionCreateSerializer(serializers.Serializer):
    """Оғози боркунии ревизия — checksum ҲАТМӢ, version-и ҲУҶҶАТ ҳатмӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    revision_code = serializers.CharField(max_length=32)
    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=120)
    size = serializers.IntegerField(min_value=1)
    checksum = serializers.CharField(max_length=128)
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class RevisionCompleteSerializer(serializers.Serializer):
    """Анҷоми боркунӣ — checksum ихтиёрӣ (муқоиса бо эълоншуда)."""

    expected_version = serializers.IntegerField(min_value=0)
    checksum = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")


class SubmitReviewSerializer(serializers.Serializer):
    """Ба баррасӣ фиристодан — рӯйхати тасдиқкунандагон ҳатмист."""

    expected_version = serializers.IntegerField(min_value=0)
    approver_ids = serializers.ListField(child=serializers.UUIDField(), min_length=1, max_length=20)
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")


class ApproveSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    comment = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")
    with_comments = serializers.BooleanField(required=False, default=False)


class RejectSerializer(serializers.Serializer):
    """Рад — сабаб ҲАТМӢ (санҷиши воқеӣ дар service)."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(max_length=2000)


class IssueSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    effective_date = serializers.DateField(required=False, allow_null=True)
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")


class SupersedeSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    superseded_by = OpaqueReferenceField(
        queryset=ConstructionDocument.objects.all(),
        entity="superseded_by",
        required=False,
        allow_null=True,
    )
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")


@extend_schema_serializer(component_name="ConstructionDocumentArchive")
class ArchiveSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


@extend_schema_serializer(component_name="ConstructionDocumentExpectedVersion")
class ExpectedVersionSerializer(serializers.Serializer):
    """Барои амалҳое, ки ғайр аз version чизе намехоҳанд."""

    expected_version = serializers.IntegerField(min_value=0)


class TransmittalCreateSerializer(serializers.Serializer):
    """Сохтани transmittal ҳамроҳ бо сатрҳои тақсимот дар ЯК дархост."""

    project = OpaqueReferenceField(queryset=Project.objects.all(), entity="project")
    transmittal_number = serializers.CharField(max_length=64)
    subject = serializers.CharField(max_length=255)
    note = serializers.CharField(required=False, allow_blank=True, default="")
    purpose = serializers.ChoiceField(
        choices=DistributionPurpose.choices, default=DistributionPurpose.FOR_INFORMATION
    )
    due_date = serializers.DateField(required=False, allow_null=True)
    document_ids = serializers.ListField(child=serializers.UUIDField(), min_length=1, max_length=50)
    recipient_ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=50
    )


# --- Ҷавобҳои сохта (барои OpenAPI) ------------------------------------------
@extend_schema_serializer(component_name="ConstructionDocumentPresignedUpload")
class PresignedUploadSerializer(serializers.Serializer):
    """Қисмати presigned PUT — ҳамон қарордоди `apps.files.storage`."""

    method = serializers.CharField()
    url = serializers.CharField()
    headers = serializers.DictField(child=serializers.CharField())
    expires_in = serializers.IntegerField()


class RevisionCreatedSerializer(serializers.Serializer):
    """Ҷавоби сохтани ревизия — сатр + маълумоти боркунӣ."""

    revision = ConstructionDocumentRevisionSerializer()
    upload = PresignedUploadSerializer()


@extend_schema_serializer(component_name="ConstructionDocumentDownloadUrl")
class DownloadUrlSerializer(serializers.Serializer):
    """Ҷавоби `download-url` — URL-и имзошудаи кӯтоҳумр."""

    url = serializers.CharField()
    expires_in = serializers.IntegerField()
