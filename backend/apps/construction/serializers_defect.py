"""Serializer-ҳои нуқс (Phase 5.7).

Се қоидаи ҳатмии ин файл:

1. **``status`` дар serializer-и НАВИШТ умуман нест.** Ҳолат танҳо аз
   action-ҳои махсус мегузарад. Агар он дар ``PATCH`` мебуд, як таҳрири оддии
   «ислоҳи сарлавҳа» метавонист нуқсро бе таърих, бе санади қабул ва бе аудит
   ``verified`` кунад — ва акти таҳвил ҳамон лаҳза дурӯғ мешуд.
2. **``assigned_to``, ``resolved_*``, ``verified_*`` ва ``short_code``
   read-only ҳастанд.** Масъул танҳо аз ``assign``, ҳал танҳо аз ``resolve``,
   қабул танҳо аз ``verify`` меояд; рамз бошад дар service сохта мешавад ва
   тағйири он истиноди коғазии сайтро мешикаст.
3. **FK-ҳо бо tenant МАҲДУД НАМЕШАВАНД.** Ин қасдан аст: қарордоди Phase 5
   барои истиноди бегона коди ``construction_wrong_tenant`` (404)-ро талаб
   мекунад, на хатои норавшани «вуҷуд надорад» дар сатҳи майдон. Санҷиш дар
   ``services_defect`` аст.
"""

from __future__ import annotations

from django.utils import timezone
from rest_framework import serializers

from apps.accounts.models import User
from apps.common.serializers import UserNameField
from apps.projects.models import Project

from .models import ConstructionLocation, ConstructionStatusHistory
from .models_defect import (
    ConstructionDefect,
    DefectAssignment,
    DefectCategory,
    DefectComment,
    DefectEvidence,
    DefectPriority,
    DefectSeverity,
    DefectStatus,
    DefectVerification,
    ResponsiblePartyKind,
)
from .models_inspection import Inspection
from .models_task import ConstructionTask
from .services_defect import OPEN_STATUSES

#: Майдонҳои намоиши муфассал — дар як ҷо, то ``DefectSerializer`` ва
#: серializer-ҳои ворисаш аз ҳам наафтанд.
_DEFECT_READ_FIELDS = [
    "id",
    "short_code",
    "project",
    "location",
    "location_label",
    "source_inspection",
    "source_task",
    "title",
    "description",
    "category",
    "severity",
    "priority",
    "status",
    "assigned_to",
    "assigned_to_name",
    "responsible_party",
    "responsible_party_kind",
    "due_date",
    "is_overdue",
    "detected_at",
    "resolved_at",
    "resolved_by",
    "verified_at",
    "verified_by",
    "resolution_note",
    "reopened_count",
    "archived_at",
    "created_at",
    "updated_at",
    "row_version",
]


class DefectSerializer(serializers.ModelSerializer):
    """Намоиши пурраи нуқс. Ҳама чиз read-only — навиштан аз service меравад."""

    location_label = serializers.CharField(source="location.label", read_only=True, default="")
    assigned_to_name = UserNameField(source="assigned_to")
    is_overdue = serializers.SerializerMethodField()

    class Meta:
        model = ConstructionDefect
        fields = _DEFECT_READ_FIELDS
        read_only_fields = fields

    def get_is_overdue(self, obj: ConstructionDefect) -> bool:
        """«Мӯҳлат гузашт» ҲИСОБ мешавад, на дар база нигоҳ дошта мешавад.

        Майдони boolean дар нимишаб дурӯғ мешуд ва барои рост нигоҳ доштанаш
        job-и шабона бояд ҳар сатрро UPDATE мекард — бе ягон фоида.
        """
        if obj.due_date is None or obj.status not in OPEN_STATUSES:
            return False
        return obj.due_date < timezone.localdate()


class DefectListSerializer(serializers.ModelSerializer):
    """Сатри рӯйхат — сабук, вале бо контексти барои ҷадвали сайт зарурӣ.

    ``location_label`` ва ``project_name`` аз сатрҳои алоқаманд гирифта
    мешаванд, бинобар ин queryset-и view ҳатман ``select_related`` дорад:
    вагарна ҳар сатри саҳифа ду дархости иловагӣ медод (N+1).
    """

    location_label = serializers.CharField(source="location.label", read_only=True, default="")
    project_name = serializers.CharField(source="project.name", read_only=True, default="")
    assigned_to_name = UserNameField(source="assigned_to")

    class Meta:
        model = ConstructionDefect
        fields = [
            "id",
            "short_code",
            "project",
            "project_name",
            "location",
            "location_label",
            "title",
            "category",
            "severity",
            "priority",
            "status",
            "assigned_to",
            "assigned_to_name",
            "due_date",
            "detected_at",
            "reopened_count",
            "archived_at",
            "row_version",
        ]
        read_only_fields = fields


class DefectCreateSerializer(serializers.Serializer):
    """Дархости сохтани нуқс.

    ``status`` нест — нуқс ҳамеша аз ``open`` сар мешавад. ``short_code`` низ
    нест: онро сервер месозад, вагарна корбар метавонист рамзи маънодор
    (масалан коди лоиҳа) гузорад ва талаботи «рамз маълумоти ҳассос надорад»
    вайрон мешуд. ``expected_version`` нест, зеро сатр ҳанӯз вуҷуд надорад.
    """

    project = serializers.PrimaryKeyRelatedField(queryset=Project.objects.all())
    location = serializers.PrimaryKeyRelatedField(queryset=ConstructionLocation.objects.all())
    #: Манбаи пайдоиш — ИХТИЁРӢ, вале бе он экрани санҷиш нуқси ба санҷиш
    #: ПАЙВАСТА сохта наметавонист: модел, ``services_defect.create_defect`` ва
    #: ``DefectSerializer`` ҳар се манбаъро дастгирӣ мекарданд, танҳо дархости
    #: сохтан онро қабул намекард ва пайванд ҳамеша ``null`` мемонд.
    #:
    #: Queryset бо tenant МАҲДУД НАМЕШАВАД — ниг. қоидаи 3-и docstring-и модул:
    #: истиноди ширкати дигар бояд коди ошкорои ``construction_wrong_tenant``
    #: (404) гирад, на «вуҷуд надорад»-и норавшани сатҳи майдон. Санҷиш дар
    #: ``services_defect._same_company`` аст.
    source_inspection = serializers.PrimaryKeyRelatedField(
        queryset=Inspection.objects.all(), required=False, allow_null=True
    )
    source_task = serializers.PrimaryKeyRelatedField(
        queryset=ConstructionTask.objects.all(), required=False, allow_null=True
    )
    title = serializers.CharField(max_length=255, allow_blank=False)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    category = serializers.ChoiceField(
        choices=DefectCategory.choices, required=False, default="", allow_blank=True
    )
    severity = serializers.ChoiceField(
        choices=DefectSeverity.choices, required=False, default=DefectSeverity.MEDIUM
    )
    priority = serializers.ChoiceField(
        choices=DefectPriority.choices, required=False, default="", allow_blank=True
    )
    responsible_party = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    responsible_party_kind = serializers.ChoiceField(
        choices=ResponsiblePartyKind.choices, required=False, default="", allow_blank=True
    )
    due_date = serializers.DateField(required=False, allow_null=True)
    detected_at = serializers.DateTimeField(required=False, allow_null=True)


class DefectUpdateSerializer(serializers.Serializer):
    """Дархости навсозии оддӣ — БЕ ``status`` ва БЕ ``assigned_to``.

    Ҳеҷ майдон ``default`` НАДОРАД: ``PATCH``-и бо танҳо ``title`` набояд
    ``due_date``-ро ба ``null`` баргардонад. Майдони нафиристодашуда умуман дар
    ``validated_data`` пайдо намешавад ва ба service намерасад.
    """

    location = serializers.PrimaryKeyRelatedField(
        queryset=ConstructionLocation.objects.all(), required=False
    )
    title = serializers.CharField(max_length=255, required=False, allow_blank=False)
    description = serializers.CharField(required=False, allow_blank=True)
    category = serializers.ChoiceField(choices=DefectCategory.choices, required=False)
    severity = serializers.ChoiceField(choices=DefectSeverity.choices, required=False)
    priority = serializers.ChoiceField(choices=DefectPriority.choices, required=False)
    responsible_party = serializers.CharField(max_length=255, required=False, allow_blank=True)
    responsible_party_kind = serializers.ChoiceField(
        choices=ResponsiblePartyKind.choices, required=False
    )
    due_date = serializers.DateField(required=False, allow_null=True)
    detected_at = serializers.DateTimeField(required=False)
    expected_version = serializers.IntegerField(min_value=0)


class DefectAssignSerializer(serializers.Serializer):
    """Дархости таъини масъул — ``assigned_to`` ҲАТМист."""

    assigned_to = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    due_date = serializers.DateField(required=False, allow_null=True)
    note = serializers.CharField(required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class DefectResolveSerializer(serializers.Serializer):
    """Дархости «ҳал шуд».

    ``note`` ин ҷо ихтиёрӣ аст, зеро далели аксии «баъд» метавонад ҷои онро
    гирад. Талаботи воқеӣ («далел Ё шарҳ») дар service аст — маҳз он ҷо, ки
    мавҷудияти далел дида мешавад.
    """

    note = serializers.CharField(required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class DefectVerifySerializer(serializers.Serializer):
    """Дархости қабул. ``passed=False`` нуқсро ба ``reopened`` бармегардонад."""

    passed = serializers.BooleanField(required=False, default=True)
    note = serializers.CharField(required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class DefectReopenSerializer(serializers.Serializer):
    """Дархости бозкушоӣ — ``reason`` ҲАТМист."""

    reason = serializers.CharField(max_length=512, allow_blank=False)
    expected_version = serializers.IntegerField(min_value=0)


class DefectStatusChangeSerializer(serializers.Serializer):
    """Гузариши ОДДИИ ҳолат (``in_progress``, ``rejected``, ``cancelled``…).

    ``assigned``/``resolved``/``verified``/``reopened`` ин ҷо қабул намешаванд —
    онҳо endpoint-и худро доранд; санҷиш дар service.
    """

    to_status = serializers.ChoiceField(choices=DefectStatus.choices)
    reason = serializers.CharField(max_length=512, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class DefectArchiveSerializer(serializers.Serializer):
    """Дархости бойгонӣ — танҳо version ва сабаби ихтиёрӣ."""

    reason = serializers.CharField(max_length=512, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class DefectCommentSerializer(serializers.ModelSerializer):
    author_name = UserNameField(source="author")

    class Meta:
        model = DefectComment
        fields = ["id", "defect", "author", "author_name", "body", "is_internal", "created_at"]
        read_only_fields = fields


class DefectCommentCreateSerializer(serializers.Serializer):
    """Шарҳи нав. ``expected_version`` нест: шарҳ ҳолати нуқсро тағйир намедиҳад."""

    body = serializers.CharField(allow_blank=False)
    is_internal = serializers.BooleanField(required=False, default=False)


class DefectAssignmentSerializer(serializers.ModelSerializer):
    assigned_to_name = UserNameField(source="assigned_to")

    class Meta:
        model = DefectAssignment
        fields = [
            "id",
            "defect",
            "assigned_to",
            "assigned_to_name",
            "assigned_by",
            "note",
            "due_date",
            "assigned_at",
            "released_at",
            "is_current",
        ]
        read_only_fields = fields


class DefectVerificationSerializer(serializers.ModelSerializer):
    verified_by_name = UserNameField(source="verified_by")

    class Meta:
        model = DefectVerification
        fields = [
            "id",
            "defect",
            "verified_by",
            "verified_by_name",
            "resolved_by",
            "passed",
            "note",
            "verified_at",
            "attempt",
        ]
        read_only_fields = fields


class DefectEvidenceSerializer(serializers.ModelSerializer):
    """Далел. URL-и файл ин ҷо НЕСТ — он танҳо аз ``download`` мегузарад.

    Гузоштани URL-и имзошуда дар ҳар ҷавоби рӯйхат маънои онро дошт, ки
    истиноди кӯтоҳумр ба log, ба таърихи браузер ва ба screenshot мерафт —
    бе ягон сабти «кӣ кай гирифт».
    """

    file_status = serializers.CharField(source="file.status", read_only=True, default="")
    file_name = serializers.CharField(source="file.original_filename", read_only=True, default="")
    content_type = serializers.CharField(source="file.content_type", read_only=True, default="")

    class Meta:
        model = DefectEvidence
        fields = [
            "id",
            "defect",
            "kind",
            "file",
            "file_name",
            "file_status",
            "content_type",
            "caption",
            "taken_at",
            "uploaded_by",
            "created_at",
        ]
        read_only_fields = fields


class DefectEvidenceUploadSerializer(serializers.Serializer):
    """Дархости presign барои далел."""

    kind = serializers.ChoiceField(choices=DefectEvidence.Kind.choices)
    filename = serializers.CharField(max_length=255, allow_blank=False)
    content_type = serializers.CharField(max_length=128, allow_blank=False)
    size = serializers.IntegerField(min_value=1)
    caption = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    taken_at = serializers.DateTimeField(required=False, allow_null=True)


class DefectEvidenceCompleteSerializer(serializers.Serializer):
    checksum = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")


class DefectEvidenceUploadResponseSerializer(serializers.Serializer):
    """Ҷавоби presign: худи сатри далел + маълумоти боркунӣ."""

    evidence = DefectEvidenceSerializer(read_only=True)
    upload = serializers.DictField(read_only=True)


class DefectDownloadResponseSerializer(serializers.Serializer):
    url = serializers.CharField(read_only=True)


class DefectHistorySerializer(serializers.ModelSerializer):
    """Сатри таърихи append-only-и муштараки модули сохтмон."""

    changed_by_name = UserNameField(source="changed_by")

    class Meta:
        model = ConstructionStatusHistory
        fields = [
            "id",
            "entity_type",
            "entity_id",
            "project",
            "from_status",
            "to_status",
            "reason",
            "changed_by",
            "changed_by_name",
            "occurred_at",
            "metadata",
        ]
        read_only_fields = fields


class DefectAllowedActionSerializer(serializers.Serializer):
    """Як амали иҷозатдодашуда бо талаботи он (барои UI)."""

    action = serializers.CharField()
    to_status = serializers.CharField()
    requires_reason = serializers.BooleanField()
    required_permission = serializers.CharField(allow_blank=True)
