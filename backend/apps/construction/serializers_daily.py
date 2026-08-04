"""Serializer-ҳои ҳисоботи рӯзонаи объект (Phase 5.4).

Ду қоидаи ҳатмии ин файл (ҳамон қоидаҳои ``crm.serializers_attachments``):

1. **Ҳеҷ қоидаи домен ин ҷо нест.** Матритсаи гузариш, ҷудоии вазифа, қулфи
   ҳисоботи супоридашуда ва санаи оянда дар ``services_daily`` мебошанд.
   Serializer танҳо ШАКЛи payload-ро месанҷад (навъ, ҳудуд, ҳатмият).
2. **FK-ҳои дархост бо tenant МАҲДУД НАМЕШАВАНД.** ID-и ширкати дигар набояд
   ба «майдон нодуруст»-и норавшан табдил ёбад: ``services_daily`` барои он
   коди ошкорои ``construction_wrong_tenant`` (404) медиҳад. Барои ҳамин
   ``wbs_node``/``location`` ҳамчун ``UUIDField`` қабул мешаванд — ҳалли онҳо
   як пурсиши гурӯҳӣ дар service аст, на N дархости serializer.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from drf_spectacular.utils import extend_schema_serializer
from rest_framework import serializers

from apps.projects.models import Project

from . import services_daily as services
from .models_daily import (
    MAX_HOURS_PER_DAY,
    MAX_TEMPERATURE_C,
    MIN_TEMPERATURE_C,
    DailyReportAttachment,
    DailyReportEquipmentEntry,
    DailyReportIssue,
    DailyReportMaterialNote,
    DailyReportShift,
    DailyReportWorkEntry,
    DailyReportWorkerEntry,
    DailySiteReport,
    WeatherCondition,
    WeatherSource,
)

#: Ҳадди сатрҳо дар як коллексия. Ҳисоботи 500-сатра ҳуҷҷат нест, балки
#: импорти ноаён аст — ва он қулфи transaction-ро дароз мекунад.
MAX_COLLECTION_ROWS = 200


# --- сатрҳо: хондан ----------------------------------------------------------
class DailyReportWorkEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = DailyReportWorkEntry
        fields = [
            "id",
            "wbs_node",
            "location",
            "description",
            "quantity",
            "unit_of_measure",
            "sort_order",
        ]
        read_only_fields = fields


class DailyReportWorkerEntrySerializer(serializers.ModelSerializer):
    man_hours = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = DailyReportWorkerEntry
        fields = [
            "id",
            "trade",
            "contractor_label",
            "count",
            "hours",
            "man_hours",
            "sort_order",
        ]
        read_only_fields = fields


class DailyReportEquipmentEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = DailyReportEquipmentEntry
        fields = ["id", "label", "hours_used", "downtime_hours", "notes", "sort_order"]
        read_only_fields = fields


class DailyReportMaterialNoteSerializer(serializers.ModelSerializer):
    class Meta:
        model = DailyReportMaterialNote
        fields = [
            "id",
            "kind",
            "material_label",
            "quantity",
            "unit_of_measure",
            "note",
            "sort_order",
        ]
        read_only_fields = fields


class DailyReportIssueSerializer(serializers.ModelSerializer):
    class Meta:
        model = DailyReportIssue
        fields = ["id", "severity", "description", "resolved", "resolved_at", "sort_order"]
        read_only_fields = fields


class DailyReportAttachmentSerializer(serializers.ModelSerializer):
    """Замима БЕ ``object_key``/``bucket``/``checksum`` — роҳи хом ошкор нашавад."""

    original_filename = serializers.CharField(source="file.original_filename", read_only=True)
    content_type = serializers.CharField(source="file.content_type", read_only=True)
    size = serializers.IntegerField(source="file.size", read_only=True)
    file_status = serializers.CharField(source="file.status", read_only=True)

    class Meta:
        model = DailyReportAttachment
        fields = [
            "id",
            "report",
            "issue",
            "kind",
            "caption",
            "file",
            "original_filename",
            "content_type",
            "size",
            "file_status",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


# --- сатрҳо: навиштан --------------------------------------------------------
class WorkEntryWriteSerializer(serializers.Serializer):
    """Сатри кор. Ҳадди ақал як нишондиҳандаи ҷой (WBS ё ҷойгиршавӣ) ҳатмист."""

    wbs_node = serializers.UUIDField(required=False, allow_null=True)
    location = serializers.UUIDField(required=False, allow_null=True)
    description = serializers.CharField(max_length=4000)
    quantity = serializers.DecimalField(
        max_digits=14, decimal_places=3, required=False, allow_null=True, min_value=Decimal("0")
    )
    unit_of_measure = serializers.CharField(
        max_length=32, required=False, allow_blank=True, default=""
    )
    sort_order = serializers.IntegerField(required=False, min_value=0)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs.get("wbs_node") and not attrs.get("location"):
            raise serializers.ValidationError(
                {"location": "Ҳадди ақал яке аз wbs_node ё location лозим аст."}
            )
        if attrs.get("quantity") is not None and not (attrs.get("unit_of_measure") or "").strip():
            raise serializers.ValidationError(
                {"unit_of_measure": "Барои миқдор воҳиди ченак ҳатмист."}
            )
        return attrs


class WorkerEntryWriteSerializer(serializers.Serializer):
    """Сатри қувваи корӣ. ``hours`` соати ЯК нафар аст (ниг. модел)."""

    trade = serializers.CharField(max_length=64)
    contractor_label = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    count = serializers.IntegerField(min_value=1)
    hours = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        default=Decimal("0.00"),
        min_value=Decimal("0"),
        max_value=MAX_HOURS_PER_DAY,
    )
    sort_order = serializers.IntegerField(required=False, min_value=0)


class EquipmentEntryWriteSerializer(serializers.Serializer):
    # ``label`` дар ``rest_framework.fields.Field`` атрибути худро дорад, вале
    # metaclass-и DRF майдонҳои эълоншударо аз синф мебарорад — бархӯрд танҳо
    # барои type checker аст, на дар runtime. Номи майдон бо модел як хел
    # мемонад: ивази он қарордоди APIро бе фоида мешикаст.
    label = serializers.CharField(max_length=255)  # type: ignore[assignment]
    hours_used = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        default=Decimal("0.00"),
        min_value=Decimal("0"),
        max_value=MAX_HOURS_PER_DAY,
    )
    downtime_hours = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        default=Decimal("0.00"),
        min_value=Decimal("0"),
        max_value=MAX_HOURS_PER_DAY,
    )
    notes = serializers.CharField(max_length=4000, required=False, allow_blank=True, default="")
    sort_order = serializers.IntegerField(required=False, min_value=0)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        total = (attrs.get("hours_used") or Decimal("0")) + (
            attrs.get("downtime_hours") or Decimal("0")
        )
        if total > MAX_HOURS_PER_DAY:
            raise serializers.ValidationError(
                {"hours_used": "Ҷамъи соати корӣ ва бекористӣ аз 24 гузашта наметавонад."}
            )
        return attrs


class MaterialNoteWriteSerializer(serializers.Serializer):
    """Мушоҳидаи мавод — ҳаракати анбор НАМЕСОЗАД (ниг. модел)."""

    kind = serializers.ChoiceField(
        choices=DailyReportMaterialNote.Kind.choices,
        required=False,
        default=DailyReportMaterialNote.Kind.REMARK,
    )
    material_label = serializers.CharField(max_length=255)
    quantity = serializers.DecimalField(
        max_digits=14, decimal_places=3, required=False, allow_null=True, min_value=Decimal("0")
    )
    unit_of_measure = serializers.CharField(
        max_length=32, required=False, allow_blank=True, default=""
    )
    note = serializers.CharField(max_length=4000, required=False, allow_blank=True, default="")
    sort_order = serializers.IntegerField(required=False, min_value=0)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if attrs.get("quantity") is not None and not (attrs.get("unit_of_measure") or "").strip():
            raise serializers.ValidationError(
                {"unit_of_measure": "Барои миқдор воҳиди ченак ҳатмист."}
            )
        return attrs


class IssueWriteSerializer(serializers.Serializer):
    """Монеаи рӯз. ``resolved_at`` аз клиент қабул намешавад — вақти сервер.

    ``id`` ягона майдони «ID-и сатр» дар тамоми ин файл аст ва ин ҚАСДАН
    истисно мебошад: ба монеа замима (сурат) истинод мекунад. Агар клиент
    ``id``-и хондашударо баргардонад, ҳамон сатр ҷойбаҷой навсозӣ мешавад ва
    пайванди сурат нигоҳ дошта мешавад; бе он сатр аз нав сохта мешуд ва
    сурат бесоҳиб мемонд. Дар коллексияҳои дигар чунин майдон НЕСТ — ба онҳо
    ҳеҷ кас истинод намекунад.
    """

    id = serializers.UUIDField(required=False)
    severity = serializers.ChoiceField(
        choices=DailyReportIssue.Severity.choices,
        required=False,
        default=DailyReportIssue.Severity.MEDIUM,
    )
    description = serializers.CharField(max_length=4000)
    resolved = serializers.BooleanField(required=False, default=False)
    sort_order = serializers.IntegerField(required=False, min_value=0)


#: Ном дар payload -> serializer-и сатр. Ҳамон калидҳои ``services.CHILD_MODELS``.
CHILD_SERIALIZERS: dict[str, type[serializers.Serializer]] = {
    "work_entries": WorkEntryWriteSerializer,
    "worker_entries": WorkerEntryWriteSerializer,
    "equipment_entries": EquipmentEntryWriteSerializer,
    "material_notes": MaterialNoteWriteSerializer,
    "issues": IssueWriteSerializer,
}


class _CollectionsMixin(serializers.Serializer):
    """Коллексияҳои сатрҳо — ҳамаашон ихтиёрӣ, ҳар яке replace-all.

    Калиди НАБУДА маънои «даст нарасон»-ро дорад, калиди бо рӯйхати ХОЛӢ
    маънои «ҳамаро тоза кун». Ин фарқ қасдан аст: бе он ҳар patch-и сарлавҳа
    ҳамаи сатрҳоро нест мекард.
    """

    work_entries = serializers.ListField(
        child=WorkEntryWriteSerializer(), required=False, max_length=MAX_COLLECTION_ROWS
    )
    worker_entries = serializers.ListField(
        child=WorkerEntryWriteSerializer(), required=False, max_length=MAX_COLLECTION_ROWS
    )
    equipment_entries = serializers.ListField(
        child=EquipmentEntryWriteSerializer(), required=False, max_length=MAX_COLLECTION_ROWS
    )
    material_notes = serializers.ListField(
        child=MaterialNoteWriteSerializer(), required=False, max_length=MAX_COLLECTION_ROWS
    )
    issues = serializers.ListField(
        child=IssueWriteSerializer(), required=False, max_length=MAX_COLLECTION_ROWS
    )


# --- сарлавҳа ----------------------------------------------------------------
class DailySiteReportSerializer(serializers.ModelSerializer):
    """Ҳисоботи пурра бо ҳамаи сатрҳо ва гузаришҳои имконпазир."""

    work_entries = DailyReportWorkEntrySerializer(many=True, read_only=True)
    worker_entries = DailyReportWorkerEntrySerializer(many=True, read_only=True)
    equipment_entries = DailyReportEquipmentEntrySerializer(many=True, read_only=True)
    material_notes = DailyReportMaterialNoteSerializer(many=True, read_only=True)
    issues = DailyReportIssueSerializer(many=True, read_only=True)
    attachments = DailyReportAttachmentSerializer(many=True, read_only=True)
    is_editable = serializers.BooleanField(read_only=True)
    allowed_transitions = serializers.SerializerMethodField()

    class Meta:
        model = DailySiteReport
        fields = [
            "id",
            "project",
            "report_date",
            "shift",
            "status",
            "author",
            "supervisor",
            "weather",
            "weather_source",
            "temperature_c",
            "site_conditions",
            "worker_count",
            "submitted_at",
            "approved_at",
            "reject_reason",
            "is_editable",
            "allowed_transitions",
            "work_entries",
            "worker_entries",
            "equipment_entries",
            "material_notes",
            "issues",
            "attachments",
            "created_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_allowed_transitions(self, obj: DailySiteReport) -> list[dict[str, Any]]:
        return services.allowed_transitions_detail(obj.status)


class DailySiteReportListSerializer(serializers.ModelSerializer):
    """Рӯйхат БЕ сатрҳо — вагарна ҳар саҳифа даҳҳо ҷадвалро мекашид."""

    class Meta:
        model = DailySiteReport
        fields = [
            "id",
            "project",
            "report_date",
            "shift",
            "status",
            "author",
            "supervisor",
            "weather",
            "temperature_c",
            "worker_count",
            "submitted_at",
            "approved_at",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class DailySiteReportCreateSerializer(_CollectionsMixin):
    """Сохтани ҳисобот. ``status`` қабул НАМЕШАВАД — ҳамеша ``draft``."""

    project = serializers.PrimaryKeyRelatedField(queryset=Project.objects.all())
    report_date = serializers.DateField()
    shift = serializers.ChoiceField(
        choices=DailyReportShift.choices, required=False, default=DailyReportShift.DAY
    )
    weather = serializers.ChoiceField(
        choices=WeatherCondition.choices, required=False, default=WeatherCondition.UNKNOWN
    )
    weather_source = serializers.ChoiceField(
        choices=WeatherSource.choices, required=False, default=WeatherSource.MANUAL
    )
    temperature_c = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        allow_null=True,
        min_value=MIN_TEMPERATURE_C,
        max_value=MAX_TEMPERATURE_C,
    )
    site_conditions = serializers.CharField(
        max_length=8000, required=False, allow_blank=True, default=""
    )
    worker_count = serializers.IntegerField(required=False, min_value=0, default=0)


class DailySiteReportUpdateSerializer(_CollectionsMixin):
    """Навсозии сарлавҳа/сатрҳо — ``expected_version`` ҳатмист.

    ``project`` ва ``report_date`` ин ҷо НЕСТАНД: кӯчонидани ҳисобот ба лоиҳа
    ё санаи дигар маънои сохтани ҳуҷҷати ДИГАР аст — барои он ``duplicate``
    вуҷуд дорад.
    """

    expected_version = serializers.IntegerField(min_value=0)
    shift = serializers.ChoiceField(choices=DailyReportShift.choices, required=False)
    weather = serializers.ChoiceField(choices=WeatherCondition.choices, required=False)
    weather_source = serializers.ChoiceField(choices=WeatherSource.choices, required=False)
    temperature_c = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        allow_null=True,
        min_value=MIN_TEMPERATURE_C,
        max_value=MAX_TEMPERATURE_C,
    )
    site_conditions = serializers.CharField(max_length=8000, required=False, allow_blank=True)
    worker_count = serializers.IntegerField(required=False, min_value=0)


class DailyReportTransitionSerializer(serializers.Serializer):
    """``submit``/``approve``/``reject``/``reopen`` — сабаб ихтиёрӣ дар шакл.

    Ҳатмияти сабаб аз ГУЗАРИШ вобаста аст (рад ва кушодан онро талаб
    мекунанд), бинобар ин он дар ``services_daily`` санҷида мешавад, на ин ҷо.
    """

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")


class DailyReportDuplicateSerializer(serializers.Serializer):
    """Нусхаи ҳисобот барои санаи нав ҳамчун ``draft``."""

    expected_version = serializers.IntegerField(min_value=0)
    report_date = serializers.DateField()
    shift = serializers.ChoiceField(choices=DailyReportShift.choices, required=False)


class DailyReportAttachmentUploadSerializer(serializers.Serializer):
    """Дархости оғози боркунӣ — санҷиши MIME/extension дар service аст."""

    expected_version = serializers.IntegerField(min_value=0)
    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=120)
    size = serializers.IntegerField(min_value=1)
    kind = serializers.ChoiceField(
        choices=DailyReportAttachment.Kind.choices,
        required=False,
        default=DailyReportAttachment.Kind.PHOTO,
    )
    caption = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    issue = serializers.UUIDField(required=False, allow_null=True)


class DailyReportAttachmentCompleteSerializer(serializers.Serializer):
    """Анҷоми боркунӣ — ``expected_version``-и ЗАМИМА, на ҳисобот."""

    attachment = serializers.UUIDField()
    expected_version = serializers.IntegerField(min_value=0)
    checksum = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")


class DailyReportAttachmentRemoveSerializer(serializers.Serializer):
    """Бардоштани замима — ``expected_version``-и ЗАМИМА, на ҳисобот.

    ``checksum`` ин ҷо маъно надорад, бинобар ин serializer-и алоҳида аст:
    майдони изофӣ дар қарордоди ҳазф корбарро гумроҳ мекунад.
    """

    attachment = serializers.UUIDField()
    expected_version = serializers.IntegerField(min_value=0)


# --- ҷавобҳои сохта (барои OpenAPI) ------------------------------------------
@extend_schema_serializer(component_name="ConstructionDailyPresignedUpload")
class PresignedUploadSerializer(serializers.Serializer):
    """Қисмати presigned PUT — шакли ҳамон ``files.storage.presign_upload``."""

    method = serializers.CharField()
    url = serializers.CharField()
    headers = serializers.DictField(required=False)
    expires_in = serializers.IntegerField(required=False)


class DailyReportAttachmentCreatedSerializer(serializers.Serializer):
    attachment = DailyReportAttachmentSerializer()
    upload = PresignedUploadSerializer()


class DailyReportDownloadUrlSerializer(serializers.Serializer):
    url = serializers.CharField()
    expires_in = serializers.IntegerField()


class DailyReportHistorySerializer(serializers.Serializer):
    """Сатри таърих аз ҷадвали ЯГОНАИ ``ConstructionStatusHistory``."""

    id = serializers.UUIDField(read_only=True)
    from_status = serializers.CharField(read_only=True)
    to_status = serializers.CharField(read_only=True)
    reason = serializers.CharField(read_only=True)
    #: ``changed_by_id`` мустақим гирифта мешавад, то ҳар сатри таърих як
    #: дархости иловагӣ ба ҷадвали корбарон назанад.
    changed_by = serializers.UUIDField(source="changed_by_id", read_only=True)
    occurred_at = serializers.DateTimeField(read_only=True)
    metadata = serializers.DictField(read_only=True)
