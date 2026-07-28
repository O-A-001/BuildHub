"""Serializer-ҳои ``PropertyShowing``.

Се қоидаи ҳатмии ин файл:

1. **``status`` дар serializer-и НАВИШТ УМУМАН НЕСТ.** Ҳолати намоиш танҳо аз
   action-ҳои махсус (``confirm``, ``complete``, ``cancel``, ``reschedule``,
   ``mark-no-show``) мегузарад. Агар он дар serializer-и навишт мебуд, як
   ``PATCH``-и оддии «ислоҳи ҷои вохӯрӣ» метавонист намоишро бе таърих, бе аудит
   ва бе санҷиши матритса ``completed`` кунад — ва ҳамон лаҳза талаботи
   марҳилаи ``negotiation``-и deal иҷрошуда ҳисоб мешуд.
2. **FK-ҳо бо tenant МАҲДУД НАМЕШАВАНД.** Ин қасдан аст:
   ``TenantPrimaryKeyRelatedField`` ID-и ширкати дигарро ба хатои норавшани
   «вуҷуд надорад» табдил медод, ҳол он ки қарордоди Phase 3 коди ошкорои
   ``cross_tenant_reference``-ро талаб мекунад. Санҷиш дар қабати service аст.
3. **``outcome`` ҳеҷ гоҳ дар навишти оддӣ нест** — он танҳо аз ``complete``
   меояд, вагарна касе метавонист намоиши «аллакай гузашта»-ро як зарба созад.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.accounts.models import User
from apps.common.serializers import UserNameField
from apps.properties.models import Unit

from .models import CRMContact, Lead, Opportunity, PropertyShowing, ShowingStatusHistory

#: Майдонҳои намоиши муфассали намоиш.
_SHOWING_READ_FIELDS = [
    "id",
    "contact",
    "lead",
    "opportunity",
    "unit",
    "scheduled_start",
    "scheduled_end",
    "assigned_agent",
    "status",
    "meeting_location",
    "customer_comment",
    "agent_comment",
    "outcome",
    "next_step",
    "reminder_sent_at",
    "created_by",
    "created_at",
    "updated_at",
    "row_version",
]


class ShowingSerializer(serializers.ModelSerializer):
    """Намоиши пурраи намоиш. Ҳама чиз read-only — навиштан аз service меравад."""

    class Meta:
        model = PropertyShowing
        fields = _SHOWING_READ_FIELDS
        read_only_fields = fields


class ShowingListSerializer(serializers.ModelSerializer):
    """Сатри рӯйхат — сабук, вале бо контексти барои ҷадвал ва тақвим зарурӣ.

    ``unit_number``/``contact_name``/``project`` аз сатрҳои алоқаманд гирифта
    мешаванд, бинобар ин queryset-и view ҳатман ``select_related`` дорад:
    вагарна ҳар сатри саҳифа дархостҳои иловагӣ медод (N+1). Ҳудуди шумораи
    дархост бо тест муҳофизат мешавад.

    ``project`` UUID-и лоиҳа аст (барои филтр ва пайванд), ``project_name``
    бошад МАТНИ намоиши ҳамон лоиҳа — ҷадвал набояд UUID нишон диҳад ва набояд
    барои ҳар сатр дархости иловагӣ фиристад. Ҳамаи майдонҳои матнӣ
    ``default=""`` доранд, то FK-и холӣ ба ``null`` табдил нашавад.
    """

    unit_number = serializers.CharField(source="unit.number", read_only=True, default="")
    contact_name = serializers.CharField(source="contact.display_name", read_only=True, default="")
    project = serializers.UUIDField(source="unit.project_id", read_only=True)
    project_name = serializers.CharField(source="unit.project.name", read_only=True, default="")
    agent_name = UserNameField(source="assigned_agent")
    opportunity_title = serializers.CharField(
        source="opportunity.title", read_only=True, default=""
    )

    class Meta:
        model = PropertyShowing
        fields = [
            "id",
            "contact",
            "contact_name",
            "lead",
            "opportunity",
            "opportunity_title",
            "unit",
            "unit_number",
            "project",
            "project_name",
            "status",
            "scheduled_start",
            "scheduled_end",
            "assigned_agent",
            "agent_name",
            "meeting_location",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class ShowingCreateSerializer(serializers.Serializer):
    """Дархости сохтани намоиш.

    ``status`` НЕСТ: намоиш ҳамеша аз ``scheduled`` сар мешавад. ``outcome`` низ
    нест — он танҳо аз ``complete`` мегузарад.

    ``expected_version`` низ нест: сатр ҳанӯз вуҷуд надорад ва optimistic
    locking чизе барои муқоиса надорад.
    """

    contact = serializers.PrimaryKeyRelatedField(queryset=CRMContact.objects.all())
    unit = serializers.PrimaryKeyRelatedField(queryset=Unit.objects.all())
    lead = serializers.PrimaryKeyRelatedField(
        queryset=Lead.objects.all(), required=False, allow_null=True
    )
    opportunity = serializers.PrimaryKeyRelatedField(
        queryset=Opportunity.objects.all(), required=False, allow_null=True
    )
    scheduled_start = serializers.DateTimeField()
    scheduled_end = serializers.DateTimeField()
    assigned_agent = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    meeting_location = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    customer_comment = serializers.CharField(
        max_length=512, required=False, allow_blank=True, default=""
    )
    agent_comment = serializers.CharField(
        max_length=512, required=False, allow_blank=True, default=""
    )
    next_step = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    #: Бархӯрди ҷадвалро аз ОГОҲӢ ба хатои сахт (409) табдил медиҳад.
    strict = serializers.BooleanField(required=False, default=False)
    #: Убури сиёсати ҳолати объект (``sold``/``cancelled``).
    force = serializers.BooleanField(required=False, default=False)


class ShowingUpdateSerializer(serializers.Serializer):
    """Дархости навсозии оддӣ — БЕ ``status`` ва БЕ ``outcome``.

    Ҳеҷ майдони домен ``default`` НАДОРАД ва ин муҳим аст: ``PATCH``-и бо танҳо
    ``meeting_location`` набояд вақти намоишро ба қимати пешфарз баргардонад.
    Майдони нафиристодашуда умуман дар ``validated_data`` пайдо намешавад ва ба
    service намерасад.
    """

    assigned_agent = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    scheduled_start = serializers.DateTimeField(required=False)
    scheduled_end = serializers.DateTimeField(required=False)
    meeting_location = serializers.CharField(max_length=255, required=False, allow_blank=True)
    customer_comment = serializers.CharField(max_length=512, required=False, allow_blank=True)
    agent_comment = serializers.CharField(max_length=512, required=False, allow_blank=True)
    next_step = serializers.CharField(max_length=255, required=False, allow_blank=True)
    strict = serializers.BooleanField(required=False, default=False)
    expected_version = serializers.IntegerField(min_value=0)


class ConfirmShowingSerializer(serializers.Serializer):
    """Дархости тасдиқ — сабаб ихтиёрӣ."""

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class CompleteShowingSerializer(serializers.Serializer):
    """Дархости хотима — ``outcome`` ҲАТМист (``allow_blank=False``).

    Талабот дар ҳарду қабат такрор мешавад: ин ҷо 400-и майдон, дар service
    бошад ``validation_error``-и домен. Сабаб: service метавонад аз job ё import
    низ даъват шавад, ки аз ин serializer намегузарад.
    """

    outcome = serializers.CharField(max_length=512, allow_blank=False)
    next_step = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class CancelShowingSerializer(serializers.Serializer):
    """Дархости бекоркунӣ — ``reason`` ҲАТМист."""

    reason = serializers.CharField(max_length=255, allow_blank=False)
    expected_version = serializers.IntegerField(min_value=0)


class NoShowSerializer(serializers.Serializer):
    """Дархости «мизоҷ наомад» — ``reason`` ҲАТМист."""

    reason = serializers.CharField(max_length=255, allow_blank=False)
    expected_version = serializers.IntegerField(min_value=0)


class RescheduleShowingSerializer(serializers.Serializer):
    """Дархости азнавтаъинкунии вақт — ҳарду вақт ҲАТМианд."""

    scheduled_start = serializers.DateTimeField()
    scheduled_end = serializers.DateTimeField()
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    strict = serializers.BooleanField(required=False, default=False)
    expected_version = serializers.IntegerField(min_value=0)


class ShowingHistorySerializer(serializers.ModelSerializer):
    """Сатри таърихи append-only бо контексти пурраи аудит."""

    class Meta:
        model = ShowingStatusHistory
        fields = [
            "id",
            "showing",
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
class ShowingWarningSerializer(serializers.Serializer):
    """Огоҳии амал (иҷро шуд, вале бо шарт) — масалан бархӯрди ҷадвал."""

    code = serializers.CharField()
    message = serializers.CharField()


class ShowingWithWarningsSerializer(ShowingSerializer):
    """Ҷавоби ҳар mutation — худи сатр + огоҳиҳо.

    ``warnings`` ҳамеша ҳаст (ҳатто холӣ), то клиент маҷбур нашавад мавҷудияти
    майдонро тафтиш кунад ва «огоҳии беэътибор»-ро аз даст надиҳад.
    """

    warnings = ShowingWarningSerializer(many=True, read_only=True)

    class Meta(ShowingSerializer.Meta):
        fields = [*_SHOWING_READ_FIELDS, "warnings"]
        read_only_fields = fields


class AllowedActionItemSerializer(serializers.Serializer):
    """Як амали иҷозатдодашуда бо талаботи он."""

    action = serializers.CharField()
    requires_reason = serializers.BooleanField()
    required_permission = serializers.CharField()


class ShowingTransitionSerializer(serializers.Serializer):
    """Гузариши дастрас бо талаботи сабаб/натиҷа/вақт."""

    to_status = serializers.CharField()
    requires_reason = serializers.BooleanField()
    requires_outcome = serializers.BooleanField()
    requires_schedule = serializers.BooleanField()


class ShowingAllowedActionsSerializer(serializers.Serializer):
    """Ҷавоби ``allowed-actions`` — манбаи ягонаи қоидаҳо барои frontend."""

    showing_id = serializers.CharField()
    status = serializers.CharField()
    row_version = serializers.IntegerField()
    actions = serializers.ListField(child=serializers.CharField())
    allowed_actions = AllowedActionItemSerializer(many=True)
    allowed_status_transitions = ShowingTransitionSerializer(many=True)
