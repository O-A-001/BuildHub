"""Serializer-ҳои санҷиш ва назорати сифат (Phase 5.6).

Ду қоидаи ҳатмии ин файл (ҳамон қоидаҳои ``crm.serializers_attachments``):

1. **Майдонҳои намоиш ТАНҲО хонданӣанд.** Ҳар навиштан аз
   ``services_inspection`` мегузарад — маҳз он ҷо қулф, матритсаи гузариш,
   таърих ва audit ҳастанд.
2. **FK-ҳои дархост бо tenant МАҲДУД НАМЕШАВАНД.** ID-и ширкати дигар набояд
   ба «вуҷуд надорад»-и норавшан табдил ёбад — қарордоди Phase 3 коди ошкорои
   ``cross_tenant_reference``-ро талаб мекунад ва санҷиш дар қабати service аст.

Метаданнҳои ҳассоси файл (``object_key``, ``bucket``, ``checksum``) дар ҲЕҶ
serializer нестанд: боркашӣ танҳо тавассути amali ``download-url``.
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.utils import extend_schema_serializer
from rest_framework import serializers

from apps.projects.models import Project

from .models import ConstructionLocation
from .models_inspection import (
    ApprovalDecision,
    CertificateStatus,
    CertificateType,
    Inspection,
    InspectionApproval,
    InspectionEvidence,
    InspectionItemResult,
    InspectionStatus,
    InspectionTemplate,
    InspectionTemplateItem,
    InspectionType,
    ItemResult,
    ItemSeverity,
    QualityCertificate,
)

#: Натиҷаҳое, ки клиент метавонад ошкоро дархост кунад. ``cancelled`` ин ҷо
#: НЕСТ: бекоркунӣ amali ҷудогонаи худро бо сабаби ҳатмӣ дорад.
_REQUESTABLE_OUTCOMES = (
    InspectionStatus.PASSED,
    InspectionStatus.FAILED,
    InspectionStatus.CONDITIONAL,
)


def _user_queryset() -> Any:
    """Queryset-и корбарон барои FK-ҳои дархост.

    Бе маҳдудияти tenant — ниг. қоидаи 2-и docstring-и модул: узвияти
    инспектор дар ``services_inspection.validate_inspector`` санҷида мешавад ва
    ID-и бегона коди ошкорои ``cross_tenant_reference`` мегирад.
    """
    from django.contrib.auth import get_user_model

    return get_user_model().objects.all()


class InspectionExpectedVersionSerializer(serializers.Serializer):
    """Пайкараи ҳадди ақали ҳар mutation — version ҳатмист.

    Номи синф қасдан беназир аст (на танҳо ``ExpectedVersion``): drf-spectacular
    компонентро аз номи синф месозад ва ``ExpectedVersionRequest``-и умумӣ бо
    ҳамноми ``projects``/``document`` бархӯрд мекард. Декоратори
    ``component_name`` ин ҷо кор намекунад, зеро зерсинфҳо онро мерос мегиранд.
    """

    expected_version = serializers.IntegerField(min_value=0)


class ReasonSerializer(InspectionExpectedVersionSerializer):
    """Амалҳое, ки бе «чаро» қабул намешаванд (бозкушоӣ, бекоркунӣ, бекор)."""

    reason = serializers.CharField(max_length=2000)


class OptionalReasonSerializer(InspectionExpectedVersionSerializer):
    """Амалҳое, ки сабабро қабул мекунанд, вале талаб намекунанд (бойгонӣ)."""

    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")


# --- шаблонҳо ----------------------------------------------------------------
class InspectionTemplateItemSerializer(serializers.ModelSerializer):
    """Банди шаблон — намоиш."""

    class Meta:
        model = InspectionTemplateItem
        fields = [
            "id",
            "code",
            "title",
            "description",
            "acceptance_criteria",
            "is_critical",
            "requires_evidence",
            "sort_order",
        ]
        read_only_fields = fields


class InspectionTemplateItemWriteSerializer(serializers.Serializer):
    """Банди шаблон — дархост (сохтан/ивазкунии пурраи рӯйхат)."""

    code = serializers.CharField(max_length=64)
    title = serializers.CharField(max_length=255)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    acceptance_criteria = serializers.CharField(required=False, allow_blank=True, default="")
    is_critical = serializers.BooleanField(required=False, default=False)
    requires_evidence = serializers.BooleanField(required=False, default=False)
    sort_order = serializers.IntegerField(required=False, min_value=0, default=0)


class InspectionTemplateSerializer(serializers.ModelSerializer):
    """Шаблон бо бандҳояш — намоиш."""

    items = InspectionTemplateItemSerializer(many=True, read_only=True)

    class Meta:
        model = InspectionTemplate
        fields = [
            "id",
            "code",
            "name",
            "inspection_type",
            "description",
            "version",
            "is_active",
            "archived_at",
            "items",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class InspectionTemplateCreateSerializer(serializers.Serializer):
    """Сохтани шаблон — бандҳо ҳатмианд (шаблони холӣ маъно надорад)."""

    code = serializers.CharField(max_length=64)
    name = serializers.CharField(max_length=255)
    inspection_type = serializers.ChoiceField(choices=InspectionType.choices)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    is_active = serializers.BooleanField(required=False, default=True)
    items = InspectionTemplateItemWriteSerializer(many=True)


class InspectionTemplateUpdateSerializer(InspectionExpectedVersionSerializer):
    """Навсозии шаблон — ``items`` ихтиёрӣ; агар дода шавад, ПУРРА иваз мешавад."""

    name = serializers.CharField(max_length=255, required=False)
    inspection_type = serializers.ChoiceField(choices=InspectionType.choices, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)
    items = InspectionTemplateItemWriteSerializer(many=True, required=False)


# --- санҷиш ------------------------------------------------------------------
class InspectionItemResultSerializer(serializers.ModelSerializer):
    """Ҷавоби банд — намоиш."""

    class Meta:
        model = InspectionItemResult
        fields = [
            "id",
            "item_key",
            "title",
            "is_critical",
            "requires_evidence",
            "sort_order",
            "result",
            "comment",
            "severity",
            "corrective_action_required",
            "checked_at",
            "checked_by",
            "row_version",
        ]
        read_only_fields = fields


class InspectionEvidenceSerializer(serializers.ModelSerializer):
    """Далел — танҳо метаданни БЕХАТАРи файл (бе ``object_key``/``bucket``)."""

    original_filename = serializers.CharField(source="file.original_filename", read_only=True)
    content_type = serializers.CharField(source="file.content_type", read_only=True)
    size = serializers.IntegerField(source="file.size", read_only=True)
    file_status = serializers.CharField(source="file.status", read_only=True)
    item_key = serializers.CharField(source="item_result.item_key", read_only=True, default="")

    class Meta:
        model = InspectionEvidence
        fields = [
            "id",
            "inspection",
            "item_result",
            "item_key",
            "caption",
            "captured_at",
            "file",
            "original_filename",
            "content_type",
            "size",
            "file_status",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class InspectionApprovalSerializer(serializers.ModelSerializer):
    """Қарори тасдиқ — намоиш."""

    class Meta:
        model = InspectionApproval
        fields = [
            "id",
            "decision",
            "approver",
            "decided_at",
            "comment",
            "status_at_decision",
            "created_at",
        ]
        read_only_fields = fields


class InspectionListSerializer(serializers.ModelSerializer):
    """Сатри рӯйхат — сабук: бе бандҳо ва бе snapshot."""

    class Meta:
        model = Inspection
        fields = [
            "id",
            "project",
            "location",
            "template",
            "template_version",
            "title",
            "inspection_type",
            "status",
            "inspector",
            "scheduled_at",
            "started_at",
            "completed_at",
            "conditions_due_at",
            "result_summary",
            "reopened_count",
            "approved_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class InspectionSerializer(InspectionListSerializer):
    """Санҷиши пурра — бо бандҳо, далелҳо, тасдиқҳо ва snapshot."""

    item_results = InspectionItemResultSerializer(many=True, read_only=True)
    evidence = InspectionEvidenceSerializer(many=True, read_only=True)
    approvals = InspectionApprovalSerializer(many=True, read_only=True)
    allowed_transitions = serializers.SerializerMethodField()
    allowed_actions = serializers.SerializerMethodField()

    class Meta(InspectionListSerializer.Meta):
        fields = [
            *InspectionListSerializer.Meta.fields,
            "notes",
            "template_snapshot",
            "approved_by",
            "item_results",
            "evidence",
            "approvals",
            "allowed_transitions",
            "allowed_actions",
        ]
        read_only_fields = fields

    def get_allowed_transitions(self, obj: Inspection) -> list[str]:
        from .services_inspection import allowed_transitions

        return allowed_transitions(obj.status)

    def get_allowed_actions(self, obj: Inspection) -> list[dict[str, Any]]:
        """Ҳамон қарордоди вазифа/нуқс/ҳисобот/пешрафт — ниг. эзоҳи поён.

        *** ЧАРО МАЙДОНИ НАВ, НА ИВАЗИ ``allowed_transitions`` ***

        Дар чор домени дигар ``allowed_transitions`` объекти пурра медиҳад, дар
        санҷиш бошад ``list[str]``. Ивази шакли ҳамон майдон роҳи «тоза»
        менамуд, вале он мизоҷони МАВҶУДРО мешикаст: ҳам типи
        ``Inspection.allowed_transitions: InspectionStatus[]``-и пакети
        ``@buildhub/types``, ҳам коде, ки ҳоло рӯйхати сатрҳоро мустақиман ба
        тугма табдил медиҳад. Барои сарҳади оммавӣ ин тағйири шикананда аст ва
        ба навбати офлайн ҳеҷ фоида намедод.

        Номи ``allowed_actions`` тасодуфӣ нест: ин ҳамон номест, ки нуқс дар
        ``GET /defects/{id}/allowed-actions/`` истифода мебарад ва ҳамон
        сохтори сатр (``action``/``to_status``/``requires_reason``/
        ``required_permission``). Калиди ``action`` барои санҷиш ҲАЛКУНАНДА
        аст: ``in_progress`` ҳам аз ``start`` ва ҳам аз ``reopen`` меояд, пас
        танҳо ``to_status`` ба UI намегӯяд, кадом endpoint-ро занад.
        """
        from .services_inspection import allowed_actions_detail

        return allowed_actions_detail(obj.status)


class InspectionCreateSerializer(serializers.Serializer):
    """Сохтани санҷиш. FK-ҳо бо tenant маҳдуд НАМЕШАВАНД — ниг. docstring."""

    project = serializers.PrimaryKeyRelatedField(queryset=Project.objects.all())
    template = serializers.PrimaryKeyRelatedField(
        queryset=InspectionTemplate.objects.all(), required=False, allow_null=True
    )
    location = serializers.PrimaryKeyRelatedField(
        queryset=ConstructionLocation.objects.all(), required=False, allow_null=True
    )
    inspector: Any = serializers.PrimaryKeyRelatedField(
        queryset=_user_queryset(), required=False, allow_null=True
    )
    title = serializers.CharField(max_length=255)
    #: Ихтиёрӣ: агар шаблон дода шавад, навъ аз он гирифта мешавад.
    inspection_type = serializers.ChoiceField(choices=InspectionType.choices, required=False)
    scheduled_at = serializers.DateTimeField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class InspectionUpdateSerializer(InspectionExpectedVersionSerializer):
    """Навсозии майдонҳои таҳриршаванда — то анҷоми санҷиш.

    ``conditions_due_at`` ин ҷо НЕСТ — ниг. ``services_inspection.update_inspection``.
    """

    title = serializers.CharField(max_length=255, required=False)
    notes = serializers.CharField(required=False, allow_blank=True)
    location = serializers.PrimaryKeyRelatedField(
        queryset=ConstructionLocation.objects.all(), required=False, allow_null=True
    )
    inspector: Any = serializers.PrimaryKeyRelatedField(
        queryset=_user_queryset(), required=False, allow_null=True
    )
    scheduled_at = serializers.DateTimeField(required=False, allow_null=True)
    #: То ОҒОЗ иваз мешавад; сервис баъд аз оғоз ``template_locked_after_start``
    #: медиҳад. Бе ин майдон санҷиши бе шаблон ба бунбаст меафтод.
    template = serializers.PrimaryKeyRelatedField(
        queryset=InspectionTemplate.objects.all(), required=False, allow_null=True
    )

    def validate(self, attrs: dict) -> dict:
        """Калиди номаълумро РАД мекунад.

        ``services_inspection.update_inspection`` муҳофизати ``unknown`` дорад,
        вале он ба он ҳеҷ гоҳ намерасид: ``Serializer`` калидҳои эълоннашударо
        хомӯшона мепартояд, бинобар ин ``set(data) - editable`` ҳамеша холӣ буд
        ва муҳофизат КОДИ МУРДА. Натиҷа барои корбар аз ҳама бадтарин шакли
        нокомӣ буд — HTTP 200 ва ҳеҷ тағйирот.
        """
        unknown = sorted(set(self.initial_data) - set(self.fields))
        if unknown:
            raise serializers.ValidationError(
                {name: "Ин майдон баъд аз сохтан таҳрир намешавад." for name in unknown}
            )
        return attrs


class InspectionScheduleSerializer(InspectionExpectedVersionSerializer):
    """Ба нақша гузоштан — сана ҳатмӣ, инспектор метавонад иваз шавад."""

    scheduled_at = serializers.DateTimeField()
    inspector: Any = serializers.PrimaryKeyRelatedField(
        queryset=_user_queryset(), required=False, allow_null=True
    )


class InspectionResultItemSerializer(serializers.Serializer):
    """Ҷавоби як банд дар ``submit-results``.

    ``not_checked`` дар ин ҷо низ иҷозат дода мешавад, вале service онро рад
    мекунад (``InspectionResultIncomplete``) — коди хато бояд УСТУВОР бошад,
    на «маълумот нодуруст» аз serializer.
    """

    item_key = serializers.CharField(max_length=64)
    result = serializers.ChoiceField(choices=ItemResult.choices)
    comment = serializers.CharField(required=False, allow_blank=True, default="")
    severity = serializers.ChoiceField(
        choices=ItemSeverity.choices, required=False, allow_blank=True, default=""
    )
    corrective_action_required = serializers.BooleanField(required=False, default=False)


class InspectionSubmitResultsSerializer(InspectionExpectedVersionSerializer):
    """Сабти натиҷаҳо ва ҷамъбасти санҷиш."""

    items = InspectionResultItemSerializer(many=True)
    #: Ихтиёрӣ: агар дода нашавад, service натиҷаро аз ҷавобҳо БАРМЕОРАД.
    outcome = serializers.ChoiceField(choices=_REQUESTABLE_OUTCOMES, required=False)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    conditions_due_at = serializers.DateTimeField(required=False, allow_null=True)


class InspectionApproveSerializer(InspectionExpectedVersionSerializer):
    """Тасдиқ/радди санҷиш — барои радд эзоҳ ҳатмист (санҷиш дар service)."""

    decision = serializers.ChoiceField(choices=ApprovalDecision.choices)
    comment = serializers.CharField(required=False, allow_blank=True, default="")


class InspectionApproveResponseSerializer(serializers.Serializer):
    """Ҷавоби ``approve`` — санҷиши навшуда + сатри қарор."""

    inspection = InspectionSerializer()
    approval = InspectionApprovalSerializer()


# --- далелҳо ва боркунӣ ------------------------------------------------------
class EvidenceUploadRequestSerializer(InspectionExpectedVersionSerializer):
    """Дархости боркунии далел — ``item_key`` ихтиёрӣ (акси умумии объект).

    ``expected_version``-и САНҶИШ (на далел) ҳатмист: дарвозаи ин amal ҳолати
    санҷиш аст ва он бояд дар дохили қулф санҷида шавад — ниг.
    ``services_inspection.request_evidence_upload``.
    """

    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=120)
    size = serializers.IntegerField(min_value=1)
    item_key = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    caption = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class UploadCompleteSerializer(InspectionExpectedVersionSerializer):
    """Анҷоми боркунӣ — checksum ихтиёрӣ, version ҳатмӣ."""

    checksum = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")


@extend_schema_serializer(component_name="ConstructionInspectionPresignedUpload")
class PresignedUploadSerializer(serializers.Serializer):
    """Қисмати presigned PUT — барои OpenAPI."""

    method = serializers.CharField()
    url = serializers.CharField()
    headers = serializers.DictField(child=serializers.CharField())
    expires_in = serializers.IntegerField()


class EvidenceCreatedSerializer(serializers.Serializer):
    """Ҷавоби ``request-evidence-upload``."""

    evidence = InspectionEvidenceSerializer()
    upload = PresignedUploadSerializer()


@extend_schema_serializer(component_name="ConstructionInspectionDownloadUrl")
class DownloadUrlSerializer(serializers.Serializer):
    """Ҷавоби ``download-url`` — URL-и имзошудаи кӯтоҳумр."""

    url = serializers.CharField()
    expires_in = serializers.IntegerField()


# --- сертификатҳо ------------------------------------------------------------
class QualityCertificateSerializer(serializers.ModelSerializer):
    """Сертификат — намоиш бо метаданни бехатари файл."""

    original_filename = serializers.CharField(source="file.original_filename", read_only=True)
    file_status = serializers.CharField(source="file.status", read_only=True)
    is_expired = serializers.SerializerMethodField()

    class Meta:
        model = QualityCertificate
        fields = [
            "id",
            "project",
            "inspection",
            "number",
            "certificate_type",
            "issuer",
            "issue_date",
            "expires_at",
            "status",
            "notes",
            "revoked_at",
            "revoked_reason",
            "file",
            "original_filename",
            "file_status",
            "is_expired",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_is_expired(self, obj: QualityCertificate) -> bool:
        return obj.is_expired()


class QualityCertificateCreateSerializer(serializers.Serializer):
    """Сабти сертификати БЕРУНА — рақам, сана ва додашуда ҳатмианд."""

    project = serializers.PrimaryKeyRelatedField(queryset=Project.objects.all())
    inspection = serializers.PrimaryKeyRelatedField(
        queryset=Inspection.objects.all(), required=False, allow_null=True
    )
    number = serializers.CharField(max_length=128)
    certificate_type = serializers.ChoiceField(
        choices=CertificateType.choices, required=False, default=CertificateType.OTHER
    )
    issuer = serializers.CharField(max_length=255)
    issue_date = serializers.DateField()
    expires_at = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class CertificateUploadRequestSerializer(InspectionExpectedVersionSerializer):
    """Дархости боркунии скани сертификат."""

    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=120)
    size = serializers.IntegerField(min_value=1)


class CertificateCreatedSerializer(serializers.Serializer):
    """Ҷавоби ``request-upload``-и сертификат."""

    certificate = QualityCertificateSerializer()
    upload = PresignedUploadSerializer()


class CertificateRevokeSerializer(ReasonSerializer):
    """Бекоркунии сертификат — сабаб ҳатмист (ҳуҷҷат аз гардиш мебарояд)."""


class CertificateStatusFilterSerializer(serializers.Serializer):
    """Филтри ҳолат барои рӯйхат — барои OpenAPI."""

    status = serializers.ChoiceField(choices=CertificateStatus.choices, required=False)
