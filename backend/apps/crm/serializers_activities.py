"""Serializer-ҳои ``CRMActivity`` ва ``CRMNote``.

Се қоидаи ҳатмии ин файл:

1. **``status`` дар serializer-и НАВИШТ УМУМАН НЕСТ.** Ҳолати фаъолият танҳо аз
   action-ҳои махсус (``complete``, ``cancel``, ``reschedule``, ``reopen``)
   мегузарад. Агар он дар serializer-и навишт мебуд, як ``PATCH``-и оддии
   «таҳрири сарлавҳа» метавонист вохӯриро бе таърих, бе аудит ва бе санҷиши
   матритса хотима диҳад — яъне тамоми қабати гузариш бемаъно мешуд.
2. **FK-ҳо бо tenant МАҲДУД НАМЕШАВАНД.** Ин қасдан аст:
   ``TenantPrimaryKeyRelatedField`` ID-и ширкати дигарро ба хатои норавшани
   «вуҷуд надорад» табдил медод, ҳол он ки қарордоди Phase 3 коди ошкорои
   ``cross_tenant_reference``-ро талаб мекунад. Санҷиш дар қабати service аст.
3. **Матни пурраи ёддошт дар РӮЙХАТ бармегардад НЕ.** ``NoteListSerializer``
   танҳо ``body_preview`` (120 аломати аввал) медиҳад — сабаб дар docstring-и
   худи он.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.accounts.models import User
from apps.common.serializers import UserNameField

from . import services_activities, services_notes
from .models import (
    ActivityType,
    CRMActivity,
    CRMActivityHistory,
    CRMContact,
    CRMNote,
    CRMPriority,
    Lead,
    Opportunity,
)

#: Майдонҳои намоиши муфассали фаъолият.
_ACTIVITY_READ_FIELDS = [
    "id",
    "contact",
    "lead",
    "opportunity",
    "reservation_id",
    "activity_type",
    "subject",
    "description",
    "status",
    "priority",
    "assigned_to",
    "created_by",
    "scheduled_start",
    "scheduled_end",
    "completed_at",
    "cancelled_at",
    "outcome",
    "next_action",
    "next_action_at",
    "location",
    "meeting_link",
    "external_reference",
    "is_private",
    "reminder_sent_at",
    "overdue_marked_at",
    "created_at",
    "updated_at",
    "row_version",
]


class ActivitySerializer(serializers.ModelSerializer):
    """Намоиши пурраи фаъолият. Ҳама чиз read-only — навиштан аз service меравад.

    ``is_overdue`` майдони ҲИСОБШАВАНДА аст ва дар база НЕСТ: он функсияи вақти
    ҷорӣ аст (``status`` кушода ВА ``scheduled_end < now``). Майдони сабтшуда дар
    лаҳзаи гузаштани соат дурӯғ мешуд ва барои рост нигоҳ доштанаш job-и даврӣ
    бояд ҳар сатрро UPDATE мекард. Дар база танҳо ``overdue_marked_at`` мемонад
    ва он маънои дигар дорад — идемпотентии ОГОҲИНОМА (ниг. docstring-и
    ``apps.crm.services_activities``).
    """

    is_overdue = serializers.SerializerMethodField()

    class Meta:
        model = CRMActivity
        fields = [*_ACTIVITY_READ_FIELDS, "is_overdue"]
        read_only_fields = fields

    def get_is_overdue(self, obj: CRMActivity) -> bool:
        return services_activities.is_overdue(obj)


class ActivityListSerializer(serializers.ModelSerializer):
    """Сатри рӯйхат — сабук, вале бо контексти барои ҷадвал зарурӣ.

    ``activity_type_code``/``contact_name`` аз сатрҳои алоқаманд гирифта
    мешаванд, бинобар ин queryset-и view ҳатман ``select_related`` дорад:
    вагарна ҳар сатри саҳифа дархостҳои иловагӣ медод (N+1). Ҳудуди шумораи
    дархост бо тест муҳофизат мешавад.

    Майдонҳои ``*_name``/``*_title`` МАТНИ НАМОИШанд ва маҳз барои ҷадвал
    ҳастанд: бе онҳо frontend ё UUID-и хом нишон медод, ё барои ҳар сатр
    дархости иловагӣ мефиристод. Ҳамаи онҳо ``default=""`` доранд, то FK-и холӣ
    ба ``null`` табдил нашавад ва клиент санҷиши иловагӣ талаб накунад.
    """

    is_overdue = serializers.SerializerMethodField()
    activity_type_code = serializers.CharField(source="activity_type.code", read_only=True)
    activity_type_name = serializers.CharField(
        source="activity_type.name", read_only=True, default=""
    )
    contact_name = serializers.CharField(source="contact.display_name", read_only=True, default="")
    assigned_to_name = UserNameField(source="assigned_to")
    lead_title = serializers.CharField(source="lead.title", read_only=True, default="")
    opportunity_title = serializers.CharField(
        source="opportunity.title", read_only=True, default=""
    )

    class Meta:
        model = CRMActivity
        fields = [
            "id",
            "activity_type",
            "activity_type_code",
            "activity_type_name",
            "subject",
            "status",
            "priority",
            "assigned_to",
            "assigned_to_name",
            "contact",
            "contact_name",
            "lead",
            "lead_title",
            "opportunity",
            "opportunity_title",
            "scheduled_start",
            "scheduled_end",
            "is_private",
            "is_overdue",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_is_overdue(self, obj: CRMActivity) -> bool:
        return services_activities.is_overdue(obj)


class ActivityCreateSerializer(serializers.Serializer):
    """Дархости сохтани фаъолият.

    ``status`` НЕСТ: фаъолият ҳамеша аз ``planned`` сар мешавад. ``outcome`` низ
    нест — он танҳо аз ``complete`` мегузарад, вагарна касе метавонист фаъолияти
    «аллакай иҷрошуда»-ро як зарба созад.

    ``expected_version`` низ нест: сатр ҳанӯз вуҷуд надорад ва optimistic
    locking чизе барои муқоиса надорад.
    """

    activity_type = serializers.PrimaryKeyRelatedField(queryset=ActivityType.objects.all())
    contact = serializers.PrimaryKeyRelatedField(
        queryset=CRMContact.objects.all(), required=False, allow_null=True
    )
    lead = serializers.PrimaryKeyRelatedField(
        queryset=Lead.objects.all(), required=False, allow_null=True
    )
    opportunity = serializers.PrimaryKeyRelatedField(
        queryset=Opportunity.objects.all(), required=False, allow_null=True
    )
    reservation_id = serializers.UUIDField(required=False, allow_null=True)
    subject = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    description = serializers.CharField(required=False, allow_blank=True, default="")
    priority = serializers.ChoiceField(
        choices=CRMPriority.choices, required=False, default=CRMPriority.NORMAL
    )
    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    scheduled_start = serializers.DateTimeField(required=False, allow_null=True)
    scheduled_end = serializers.DateTimeField(required=False, allow_null=True)
    location = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    meeting_link = serializers.URLField(
        max_length=512, required=False, allow_blank=True, default=""
    )
    external_reference = serializers.CharField(
        max_length=128, required=False, allow_blank=True, default=""
    )
    next_action = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    next_action_at = serializers.DateTimeField(required=False, allow_null=True)
    is_private = serializers.BooleanField(required=False, default=False)
    #: Қабули бошууронаи бархӯрди ҷадвал (``activity_schedule_conflict``).
    allow_overlap = serializers.BooleanField(required=False, default=False)


class ActivityUpdateSerializer(serializers.Serializer):
    """Дархости навсозии оддӣ — БЕ ``status`` ва БЕ ``outcome``.

    Ҳеҷ майдон ``default`` НАДОРАД ва ин муҳим аст: ``PATCH``-и бо танҳо
    ``subject`` набояд ``priority``-ро ба қимати пешфарз баргардонад. Майдони
    нафиристодашуда умуман дар ``validated_data`` пайдо намешавад ва ба service
    намерасад.
    """

    activity_type = serializers.PrimaryKeyRelatedField(
        queryset=ActivityType.objects.all(), required=False
    )
    subject = serializers.CharField(max_length=255, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    priority = serializers.ChoiceField(choices=CRMPriority.choices, required=False)
    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    scheduled_start = serializers.DateTimeField(required=False, allow_null=True)
    scheduled_end = serializers.DateTimeField(required=False, allow_null=True)
    location = serializers.CharField(max_length=255, required=False, allow_blank=True)
    meeting_link = serializers.URLField(max_length=512, required=False, allow_blank=True)
    external_reference = serializers.CharField(max_length=128, required=False, allow_blank=True)
    next_action = serializers.CharField(max_length=255, required=False, allow_blank=True)
    next_action_at = serializers.DateTimeField(required=False, allow_null=True)
    is_private = serializers.BooleanField(required=False)
    allow_overlap = serializers.BooleanField(required=False, default=False)
    expected_version = serializers.IntegerField(min_value=0)


class CompleteActivitySerializer(serializers.Serializer):
    """Дархости хотима — ``outcome`` ҲАТМист (``allow_blank=False``).

    Талабот дар ҳарду қабат такрор мешавад: ин ҷо 400-и майдон, дар service
    бошад ``validation_error``-и домен. Сабаб: service метавонад аз job ё
    import низ даъват шавад, ки аз ин serializer намегузарад.
    """

    outcome = serializers.CharField(max_length=512, allow_blank=False)
    next_action = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    next_action_at = serializers.DateTimeField(required=False, allow_null=True)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class CancelActivitySerializer(serializers.Serializer):
    """Дархости бекоркунӣ — ``reason`` ҲАТМист."""

    reason = serializers.CharField(max_length=255, allow_blank=False)
    expected_version = serializers.IntegerField(min_value=0)


class RescheduleActivitySerializer(serializers.Serializer):
    """Дархости азнавтаъинкунии вақт — ҳарду вақт ҲАТМианд."""

    scheduled_start = serializers.DateTimeField()
    scheduled_end = serializers.DateTimeField()
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    allow_overlap = serializers.BooleanField(required=False, default=False)
    expected_version = serializers.IntegerField(min_value=0)


class ReopenActivitySerializer(serializers.Serializer):
    """Дархости аз нав кушодан — ``reason`` ҲАТМист ва иҷозати алоҳида лозим."""

    reason = serializers.CharField(max_length=255, allow_blank=False)
    expected_version = serializers.IntegerField(min_value=0)


class ActivityHistorySerializer(serializers.ModelSerializer):
    """Сатри таърихи append-only бо контексти пурраи аудит."""

    class Meta:
        model = CRMActivityHistory
        fields = [
            "id",
            "activity",
            "from_status",
            "to_status",
            "reason",
            "source",
            "metadata",
            "actor_role",
            "version_before",
            "version_after",
            "changed_by",
            "created_at",
        ]
        read_only_fields = fields


# --- ҷавобҳои сохта (барои OpenAPI) ------------------------------------------
class AllowedActionItemSerializer(serializers.Serializer):
    """Як амали иҷозатдодашуда бо талаботи он."""

    action = serializers.CharField()
    requires_reason = serializers.BooleanField()
    required_permission = serializers.CharField()


class ActivityTransitionSerializer(serializers.Serializer):
    """Гузариши дастрас бо талаботи сабаб/натиҷа."""

    to_status = serializers.CharField()
    requires_reason = serializers.BooleanField()
    requires_outcome = serializers.BooleanField()


class ActivityAllowedActionsSerializer(serializers.Serializer):
    """Ҷавоби ``allowed-actions`` — манбаи ягонаи қоидаҳо барои frontend."""

    activity_id = serializers.CharField()
    status = serializers.CharField()
    is_overdue = serializers.BooleanField()
    row_version = serializers.IntegerField()
    actions = serializers.ListField(child=serializers.CharField())
    allowed_actions = AllowedActionItemSerializer(many=True)
    allowed_status_transitions = ActivityTransitionSerializer(many=True)


# --- CRMNote -----------------------------------------------------------------
_NOTE_READ_FIELDS = [
    "id",
    "contact",
    "lead",
    "opportunity",
    "reservation_id",
    "body",
    "is_private",
    "supersedes",
    "is_current",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "row_version",
]


class NoteSerializer(serializers.ModelSerializer):
    """Намоиши пурраи ёддошт — матни пурра ТАНҲО дар ин ҷо."""

    class Meta:
        model = CRMNote
        fields = _NOTE_READ_FIELDS
        read_only_fields = fields


class NoteListSerializer(serializers.ModelSerializer):
    """Сатри рӯйхат — танҳо ПЕШНАМОИШИ матн (120 аломати аввал).

    Чаро матни пурра дар рӯйхат нест:

    * ёддошти CRM қариб ҳамеша маълумоти шахсии муштариро дар бар мегирад
      (ном, телефон, шартҳои созиш), ва як дархости рӯйхат даҳҳо сатрро якбора
      берун мебарорад — яъне содироти оммавии он маълумот бо як GET;
    * дидани матни пурра бояд амали ОШКОРО бошад: дархости ``detail`` ба як
      ёддошти мушаххас дахл дорад ва дар журнал ҳамчун ҳамон як сатр мемонад;
    * ҷадвали UI ҳамагӣ як сатри пешнамоиш нишон медиҳад — фиристодани матни
      пурра барои он танҳо трафики беҳуда мебуд.
    """

    body_preview = serializers.SerializerMethodField()

    class Meta:
        model = CRMNote
        fields = [
            "id",
            "contact",
            "lead",
            "opportunity",
            "reservation_id",
            "body_preview",
            "is_private",
            "is_current",
            "supersedes",
            "created_by",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_body_preview(self, obj: CRMNote) -> str:
        return (obj.body or "")[: services_notes.PREVIEW_LENGTH]


class NoteCreateSerializer(serializers.Serializer):
    """Дархости сохтани ёддошт.

    ``is_current``/``supersedes`` дар ин ҷо НЕСТАНД: занҷири ревизия танҳо аз
    ``revise`` сохта мешавад, вагарна клиент метавонист сатри «ҷорӣ»-и сохтаро
    дар мобайни занҷир ҷойгир кунад ва таърихи ёддоштро дурӯғ кунад.
    """

    body = serializers.CharField(allow_blank=False)
    contact = serializers.PrimaryKeyRelatedField(
        queryset=CRMContact.objects.all(), required=False, allow_null=True
    )
    lead = serializers.PrimaryKeyRelatedField(
        queryset=Lead.objects.all(), required=False, allow_null=True
    )
    opportunity = serializers.PrimaryKeyRelatedField(
        queryset=Opportunity.objects.all(), required=False, allow_null=True
    )
    reservation_id = serializers.UUIDField(required=False, allow_null=True)
    is_private = serializers.BooleanField(required=False, default=False)


class ReviseNoteSerializer(serializers.Serializer):
    """Дархости ревизия — матни НАВ ҳатмист.

    Пайвандҳо дар ин ҷо нестанд: ревизия ҳамон пайвандҳои сатри кӯҳнаро мерос
    мегирад (ниг. ``services_notes.revise_note``).
    """

    body = serializers.CharField(allow_blank=False)
    is_private = serializers.BooleanField(required=False)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class ArchiveNoteSerializer(serializers.Serializer):
    """Дархости бойгонӣ (soft delete) — сабаб ихтиёрӣ."""

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class NoteAllowedActionsSerializer(serializers.Serializer):
    """Ҷавоби ``allowed-actions``-и ёддошт."""

    note_id = serializers.CharField()
    is_current = serializers.BooleanField()
    is_private = serializers.BooleanField()
    row_version = serializers.IntegerField()
    actions = serializers.ListField(child=serializers.CharField())
    allowed_actions = AllowedActionItemSerializer(many=True)
