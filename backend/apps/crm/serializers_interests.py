"""Serializer-ҳои ``UnitInterest``.

Ду қоидаи ҳатмии ин файл:

1. **Ҳамаи майдонҳои намоиш танҳо ХОНДАНӢанд.** Ҳар навиштан аз қабати service
   мегузарад (қулф, таърих, audit, ``row_version``), бинобар ин ``ModelSerializer``
   ҳеҷ гоҳ ``save()`` намекунад. Маҳз ҳамин ``price_snapshot``/``unit_snapshot``-ро
   ТАҒЙИРНОПАЗИР нигоҳ медорад: ягон роҳи навишти онҳо аз API вуҷуд надорад.
2. **FK-ҳои дархости сохтан бо tenant МАҲДУД НАМЕШАВАНД.** Ин қасдан аст:
   ``TenantPrimaryKeyRelatedField`` ID-и ширкати дигарро ба хатои норавшани
   «вуҷуд надорад» табдил медод, ҳол он ки қарордоди Phase 3 коди ошкорои
   ``cross_tenant_reference``-ро талаб мекунад. Санҷиш дар ``services_interests.
   _same_company`` аст — ҳамон қоидаи ``AssignLeadSerializer``.
"""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

from apps.properties.models import Unit

from .models import (
    CRMContact,
    CRMHistorySource,
    Lead,
    Opportunity,
    UnitInterest,
    UnitInterestHistory,
)

#: Майдонҳое, ки ҳам дар намоиши муфассал ва ҳам дар қарордоди API мемонанд.
_INTEREST_READ_FIELDS = [
    "id",
    "lead",
    "opportunity",
    "contact",
    "unit",
    "interest_level",
    "source",
    "note",
    "quoted_price",
    "quoted_currency",
    "price_snapshot",
    "unit_snapshot",
    "is_primary",
    "is_active",
    "rejected_at",
    "rejection_reason",
    "created_by",
    "created_at",
    "updated_at",
    "row_version",
]


class UnitInterestSerializer(serializers.ModelSerializer):
    """Намоиши пурраи таваҷҷуҳ. Ҳама чиз read-only — ниг. docstring-и модул."""

    class Meta:
        model = UnitInterest
        fields = _INTEREST_READ_FIELDS
        read_only_fields = fields


class UnitInterestListSerializer(serializers.ModelSerializer):
    """Сатри рӯйхат — сабук, вале бо контексти барои ҷадвал зарурӣ.

    ``unit_number``/``contact_name``/``project`` аз сатрҳои алоқаманд гирифта
    мешаванд, бинобар ин queryset-и view ҳатман ``select_related`` дорад:
    вагарна ҳар сатри саҳифа ду дархости иловагӣ медод (N+1). Ҳудуди шумораи
    дархост бо тест муҳофизат мешавад.

    ``project`` UUID-и лоиҳа аст (барои филтр ва пайванд), ``project_name``
    бошад МАТНИ намоиши ҳамон лоиҳа. ``lead_title``/``opportunity_title``
    ``default=""`` доранд, зеро ҳарду FK nullable-анд ва ҷадвал набояд ``null``
    гирад.
    """

    unit_number = serializers.CharField(source="unit.number", read_only=True)
    contact_name = serializers.CharField(source="contact.display_name", read_only=True)
    project = serializers.UUIDField(source="unit.project_id", read_only=True)
    project_name = serializers.CharField(source="unit.project.name", read_only=True, default="")
    lead_title = serializers.CharField(source="lead.title", read_only=True, default="")
    opportunity_title = serializers.CharField(
        source="opportunity.title", read_only=True, default=""
    )

    class Meta:
        model = UnitInterest
        fields = [
            "id",
            "lead",
            "lead_title",
            "opportunity",
            "opportunity_title",
            "contact",
            "contact_name",
            "unit",
            "unit_number",
            "project",
            "project_name",
            "interest_level",
            "source",
            "quoted_price",
            "quoted_currency",
            "is_primary",
            "is_active",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class UnitInterestCreateSerializer(serializers.Serializer):
    """Дархости сохтани таваҷҷуҳ.

    ``expected_version`` дар ин ҷо НЕСТ: сатр ҳанӯз вуҷуд надорад ва optimistic
    locking чизе барои муқоиса надорад. Ҳимояи рақобат аз ду ҷои дигар меояд:
    қулфи сатри ``Unit`` дар service ва constraint-и ``uq_unit_interest_opp_unit``
    дар сатҳи база.
    """

    contact = serializers.PrimaryKeyRelatedField(queryset=CRMContact.objects.all())
    unit = serializers.PrimaryKeyRelatedField(queryset=Unit.objects.all())
    lead = serializers.PrimaryKeyRelatedField(
        queryset=Lead.objects.all(), required=False, allow_null=True
    )
    opportunity = serializers.PrimaryKeyRelatedField(
        queryset=Opportunity.objects.all(), required=False, allow_null=True
    )
    interest_level = serializers.ChoiceField(
        choices=UnitInterest.InterestLevel.choices,
        required=False,
        default=UnitInterest.InterestLevel.INTERESTED,
    )
    note = serializers.CharField(max_length=512, required=False, allow_blank=True, default="")
    quoted_price = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True, min_value=Decimal("0")
    )
    # ЭЗОҲ: `source` номи махфузи `serializers.Field` аст. Дар вақти иҷро
    # `SerializerMetaclass` майдонҳои эълоншударо аз атрибутҳои синф ба
    # `_declared_fields` мебарорад, бинобар ин ҳеҷ пахшкунӣ намемонад. mypy
    # metaclass-ро моделсозӣ намекунад ва инро ҳамчун ихтилоф мебинад.
    source = serializers.ChoiceField(  # type: ignore[assignment]
        choices=CRMHistorySource.choices, required=False, default=CRMHistorySource.MANUAL
    )
    #: Убури сиёсати ҳолати объект (``sold``/``cancelled``) — иҷозати
    #: ``crm_unit_interest.manage`` дар қабати service ҳатман санҷида мешавад.
    force = serializers.BooleanField(required=False, default=False)


class UnitInterestUpdateSerializer(serializers.Serializer):
    """Дархости навсозии оддӣ.

    Ҳеҷ майдон ``default`` НАДОРАД ва ин муҳим аст: ``PATCH``-и бо танҳо
    ``note`` набояд ``interest_level``-ро ба қимати пешфарз баргардонад. Майдони
    нафиристодашуда умуман дар ``validated_data`` пайдо намешавад ва ба service
    намерасад.
    """

    interest_level = serializers.ChoiceField(
        choices=UnitInterest.InterestLevel.choices, required=False
    )
    note = serializers.CharField(max_length=512, required=False, allow_blank=True)
    quoted_price = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True, min_value=Decimal("0")
    )
    # Ҳамон сабаби боло: `source` махфуз аст, вале metaclass онро мебарорад.
    source = serializers.ChoiceField(  # type: ignore[assignment]
        choices=CRMHistorySource.choices, required=False
    )
    expected_version = serializers.IntegerField(min_value=0)


class MakePrimarySerializer(serializers.Serializer):
    """Дархости «объекти асосӣ» — сабаб ихтиёрӣ."""

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class RejectInterestSerializer(serializers.Serializer):
    """Дархости рад — сабаб ҲАТМист (``allow_blank=False``).

    Бе сабаб ҳисоботи «чаро муштарӣ ин объектро интихоб накард» ба рақами холӣ
    табдил меёбад, бинобар ин талабот дар ҳарду қабат такрор мешавад: ин ҷо 400-и
    майдон, дар service бошад ``validation_error``-и домен.
    """

    reason = serializers.CharField(max_length=255, allow_blank=False)
    expected_version = serializers.IntegerField(min_value=0)


class RestoreInterestSerializer(serializers.Serializer):
    """Дархости барқарорсозӣ — сабаб ихтиёрӣ."""

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class UnitInterestHistorySerializer(serializers.ModelSerializer):
    """Сатри таърихи append-only бо контексти пурраи аудит."""

    class Meta:
        model = UnitInterestHistory
        fields = [
            "id",
            "unit_interest",
            "from_level",
            "to_level",
            "from_is_primary",
            "to_is_primary",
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
class UnitInterestWarningSerializer(serializers.Serializer):
    """Огоҳии сиёсати ҳолати объект (амал иҷро шуд, вале бо шарт)."""

    code = serializers.CharField()
    status = serializers.CharField()
    message = serializers.CharField()


class UnitInterestCreatedSerializer(serializers.Serializer):
    """Ҷавоби ``POST`` — худи сатр + огоҳиҳои сиёсати ҳолати объект."""

    unit_interest = UnitInterestSerializer()
    warnings = UnitInterestWarningSerializer(many=True)


class AllowedActionItemSerializer(serializers.Serializer):
    """Як амали иҷозатдодашуда бо талаботи он."""

    action = serializers.CharField()
    requires_reason = serializers.BooleanField()
    required_permission = serializers.CharField()


class UnitInterestAllowedActionsSerializer(serializers.Serializer):
    """Ҷавоби ``allowed-actions`` — манбаи ягонаи қоидаҳо барои frontend."""

    unit_interest_id = serializers.CharField()
    interest_level = serializers.CharField()
    is_primary = serializers.BooleanField()
    is_active = serializers.BooleanField()
    row_version = serializers.IntegerField()
    actions = serializers.ListField(child=serializers.CharField())
    allowed_actions = AllowedActionItemSerializer(many=True)
