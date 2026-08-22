"""Serializer-ҳои банди объект.

Ду қоидаи муҳим ин ҷо ҳимоя мешаванд:

* ҳамаи FK-ҳои воридотӣ ``TenantPrimaryKeyRelatedField``-анд — ID-и ширкати
  дигар умуман дар queryset нест, бинобар ин ба ҷои «ошкор кардани мавҷудият»
  хатои оддии 400 медиҳад;
* ҳолат, рақам ва snapshot-и нарх ФАҚАТ хонданӣанд — онҳоро танҳо қабати
  service тағйир дода метавонад (бо таърих, audit ва ``row_version``).
"""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

from apps.common.serializers import (
    AllowedActionItemSerializer,
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
    UserNameField,
)
from apps.crm.models import CRMContact, Lead, Opportunity
from apps.properties.models import Unit

from .models import Reservation, ReservationStatusHistory


class ReservationListSerializer(serializers.ModelSerializer):
    """Сатри рӯйхат — сабук, бе snapshot-и пурраи нарх.

    Майдонҳои ``*_name``/``*_number`` МАТНИ НАМОИШанд: бе онҳо ҷадвали frontend
    ё UUID-и хом нишон медод, ё барои ҳар сатр дархости иловагӣ мефиристод
    (N+1). Маълумот аллакай бор шудааст — queryset-и view ҳамаи ин relation-ҳоро
    ``select_related`` мекунад, бинобар ин арзиши онҳо СИФР query аст.
    ``default=""`` FK-и холиро ба сатри холӣ табдил медиҳад, на ба ``null``.
    """

    contact_name = serializers.CharField(source="contact.display_name", read_only=True, default="")
    unit_number = serializers.CharField(source="unit.number", read_only=True, default="")
    project_name = serializers.CharField(source="unit.project.name", read_only=True, default="")
    agent_name = UserNameField(source="assigned_to")

    class Meta:
        model = Reservation
        fields = [
            "id",
            "reservation_number",
            "status",
            "reservation_type",
            "unit",
            "unit_number",
            "project_name",
            "contact",
            "contact_name",
            "lead",
            "opportunity",
            "assigned_to",
            "agent_name",
            "hold_started_at",
            "hold_expires_at",
            "confirmed_at",
            "currency",
            "final_price_snapshot",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ReservationSerializer(serializers.ModelSerializer):
    """Намоиши пурраи банд."""

    class Meta:
        model = Reservation
        fields = [
            "id",
            "reservation_number",
            "status",
            "reservation_type",
            "unit",
            "contact",
            "lead",
            "opportunity",
            "hold_started_at",
            "hold_expires_at",
            "confirmed_at",
            "cancelled_at",
            "expired_at",
            "released_at",
            "currency",
            "base_price_snapshot",
            "discount_snapshot",
            "final_price_snapshot",
            "price_snapshot",
            "deposit_required",
            "deposit_amount",
            "deposit_status",
            "customer_comment",
            "internal_note",
            "reason",
            "assigned_to",
            "approved_by",
            "expected_unit_version",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class HoldCreateSerializer(serializers.Serializer):
    """Дархости банди муваққатӣ.

    ``expected_version`` ин ҷо version-и ОБЪЕКТ аст (на банд): банд ҳанӯз вуҷуд
    надорад, вале объект метавонист дар зери пои клиент тағйир ёбад (нарх ё
    ҳолат). Ҳарду номи калид қабул мешавад, то API бо боқимондаи система як хел
    бошад.
    """

    #: *** ЧАРО ``ProjectScoped…``, НА ``TenantPrimaryKeyRelatedField`` ***
    #:
    #: ``ReservationViewSet`` ҳоло доираи лоиҳа дорад ва банди лоиҳаи бегона
    #: ``404`` мешавад. Вале СОХТАН аз queryset намегузарад: агенти ба ЯК
    #: лоиҳа маҳдуд метавонист бо ``TenantPrimaryKeyRelatedField`` объекти
    #: лоиҳаи БЕГОНАРО банд кунад — ва он объектро барои агенти ҳақиқии ҳамон
    #: лоиҳа қулф мекард (инварианти «як банди фаъол барои як объект»).
    #: Роҳ ҳамон роҳи ``UnitViewSet`` аст — ``building``-и СОХТОРӢ, на нусхаи
    #: денормализатсияшудаи ``Unit.project``.
    unit = ProjectScopedPrimaryKeyRelatedField(Unit, project_field="building__project_id")
    contact = TenantPrimaryKeyRelatedField(model=CRMContact)
    lead = TenantPrimaryKeyRelatedField(model=Lead, required=False, allow_null=True)
    opportunity = TenantPrimaryKeyRelatedField(model=Opportunity, required=False, allow_null=True)
    # ``assigned_to`` бо қасд дар payload НЕСТ: масъул ҳамон касест, ки бандро
    # гузошт. Қабули ID-и корбар аз клиент роҳи осони таъини корбари ширкати
    # дигар мешуд, ва барои тағйири масъул амали алоҳидаи бо иҷозат ҳимояшуда
    # лозим аст, на майдони ниҳонии дархости банд.
    duration_hours = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    comment = serializers.CharField(max_length=512, required=False, allow_blank=True, default="")
    internal_note = serializers.CharField(
        max_length=512, required=False, allow_blank=True, default=""
    )
    deposit_required = serializers.BooleanField(required=False, default=False)
    deposit_amount = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True, min_value=Decimal("0")
    )
    expected_version = serializers.IntegerField(min_value=0)


class ConfirmSerializer(serializers.Serializer):
    """Дархости тасдиқи банд.

    ``expected_unit_version`` ихтиёрист: агар дода шавад, тасдиқ инчунин
    кафолат медиҳад, ки объект (нарх/ҳолат) баъди дидани клиент тағйир
    наёфтааст.
    """

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_unit_version = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    expected_version = serializers.IntegerField(min_value=0)


class ExtendSerializer(serializers.Serializer):
    """Дархости дарозкунии мӯҳлат."""

    hours = serializers.IntegerField(min_value=1)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class TerminateSerializer(serializers.Serializer):
    """Дархости бекоркунӣ/озодкунӣ — сабаб ҲАТМист.

    Сабаб маҷбурист, зеро ҳарду амал объектро ба бозор бармегардонанд ва баъдан
    савол ҳатман пайдо мешавад: «чаро банди муштарӣ бекор шуд?». Ҷавоб бояд дар
    таърих бошад, на дар хотираи касе.
    """

    reason = serializers.CharField(max_length=255, allow_blank=False)
    expected_version = serializers.IntegerField(min_value=0)


class ConvertToContractSerializer(serializers.Serializer):
    """Дархости «аз ин банд шартнома соз».

    ``contract_value`` ИХТИЁРӢ аст ва пешфарзаш ``final_price_snapshot``-и
    ҳамин банд мешавад — маҳз ҳамон рақаме, ки ҳангоми тасдиқ ба муштарӣ гуфта
    шуд. Дар майдон гузоштани он маънои қарори ОШКОРИ корманд дорад (тахфифи
    иловагӣ, яклухт кардан), на «аз нав ворид кардан»-и дастӣ.
    """

    contract_type = serializers.CharField(max_length=32, required=False, default="sale_contract")
    contract_value = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True, default=None
    )
    external_number = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    effective_date = serializers.DateField(required=False, allow_null=True, default=None)
    internal_note = serializers.CharField(
        max_length=4000, required=False, allow_blank=True, default=""
    )
    expected_version = serializers.IntegerField(min_value=0)


class ConvertToContractResultSerializer(serializers.Serializer):
    """Ҷавоби ``convert-to-contract`` — банди навшуда + шартномаи нав."""

    reservation = ReservationSerializer()
    contract_id = serializers.CharField()
    contract_number = serializers.CharField()
    contract_status = serializers.CharField()
    customer_id = serializers.CharField()
    customer_property_id = serializers.CharField()


class ReservationStatusHistorySerializer(serializers.ModelSerializer):
    """Сатри таърихи банд бо контексти пурраи аудит."""

    class Meta:
        model = ReservationStatusHistory
        fields = [
            "id",
            "reservation",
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
class AllowedActionsSerializer(serializers.Serializer):
    """Ҷавоби ``allowed-actions`` — сарчашмаи ягонаи қоидаҳо барои frontend."""

    reservation_id = serializers.CharField()
    status = serializers.CharField()
    row_version = serializers.IntegerField()
    hold_expires_at = serializers.DateTimeField(allow_null=True)
    is_expired = serializers.BooleanField()
    is_active_hold = serializers.BooleanField()
    actions = serializers.ListField(child=serializers.CharField())
    allowed_actions = AllowedActionItemSerializer(many=True)
