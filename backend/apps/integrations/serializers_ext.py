"""Serializer-ҳои сарҳади БЕРУНӢ ``/api/ext/v1/`` (Phase 12, §W1-A).

*** ЧАРО СХЕМАИ ҶУДО, НА ``ProjectSerializer``-и дохилӣ ***

Serializer-и дохилӣ ба ЯК мизоҷ хидмат мекунад — frontend-и мо, ки бо ҳамон
commit меравад. Илова кардани майдон ба он бехатар аст. Ҳамон serializer дар
сарҳади оммавӣ ду хатари ҷиддӣ меорад:

1. **Ихроҷи худкор.** Майдони нави модел (масалан ``margin_percent``) фардо
   бе ҳеҷ қарор ба API-и мизоҷони бегона мебарояд. Аз ин рӯ ин ҷо ҳар
   serializer рӯйхати САФЕДи ошкор дорад: ``fields = (...)`` бо ном, ҳеҷ гоҳ
   ``__all__`` ва ҳеҷ гоҳ ``exclude`` (``exclude`` баръакс кор мекунад —
   майдони нав ХУДКОР дохил мешавад).
2. **Бархӯрди компонентҳои OpenAPI.** ``ProjectSerializer`` дар схема ба
   компоненти ``Project`` меафтад. Агар сарҳади берунӣ ҳамон номро гирад,
   генератори SDK-и мизоҷ ду шакли гуногунро ба як синф мечаспонад. Префикси
   ``Ext`` инро мебандад: ``ExtProjectSerializer`` → ``ExtProject``.

*** ЧӢ ҲЕҶ ГОҲ БЕРУН НАМЕРАВАД ***

* ``created_by``/``updated_by`` — e-mail ва номи КОРМАНДИ мо. Мизоҷ барои
  маълумоти амволу муштарӣ пул медиҳад, на барои дафтари кадрҳои мо. (Ин
  маҳз он чизест, ки ``ProjectSerializer``-и дохилӣ ошкор мекард — ниг.
  ``ExtProjectSerializer``.)
* Ёддошти дохилӣ: ``sales_note``, ``blocked_reason``, ``price_note``,
  ``lost_comment``, ``notes``, ``internal_code``.
* Ҳисоби дохилӣ: ``weighted_value``, ``weighted_area``, ``score``,
  ``discount_*``, ``pricing_area_type``. Нархи ФУРӮШ мебарояд
  (``base_price``, ``final_price``, ``current_price``), вале сохти он не —
  вагарна мизоҷ маржаи моро аз ду адад ҳисоб мекард.
* Телефон/e-mail ТАНҲО дар ``crm.read``/``customers.read``. Дар
  ``properties.read`` ҳеҷ майдони тамос нест: калиди сайти амвол набояд ба
  дафтари телефони мо расад.

*** ЧАРО ``id`` + ``updated_at`` ДАР ҲАМА ***

Бе ``id`` мизоҷ сатрро бо сатри худаш пайваст карда наметавонад; бе
``updated_at`` ӯ намедонад, ки кадом сатр аз кашиши гузашта тағйир ёфт. Ин ду
майдон қарордоди БАРОБАРСОЗӢанд, на маълумот. ``row_version`` низ ҳаст — вай
барои ``If-Match``/ETag-и оянда ва барои ошкор кардани ихтилофи навсозӣ.

*** ПУЛ ҲАМЕША САТР ***

``Decimal`` → сатр (``coerce_to_string=True``). JSON рақами шинокунанда дорад,
на даҳӣ: ``121500.10`` дар JavaScript ба ``121500.09999999999`` табдил меёбад.
Барои маълумоти молиявӣ ин хатои хомӯш аст, бинобар ин ҳар қимати ``Decimal``
(нарх ва масоҳат) ҳамчун сатр меравад.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any, ClassVar

from rest_framework import serializers

from apps.common.serializers import TenantPrimaryKeyRelatedField
from apps.crm.models import CRMContact, Lead, LeadSource, Opportunity
from apps.portal.models_customer import CustomerProfile
from apps.projects.models import Project
from apps.properties.models import Building, Unit

__all__ = [
    "ExtBuildingSerializer",
    "ExtContactSerializer",
    "ExtCustomerSerializer",
    "ExtDealSerializer",
    "ExtLeadCreateSerializer",
    "ExtLeadSerializer",
    "ExtLeadUpdateSerializer",
    "ExtProjectSerializer",
    "ExtRelatedUuidField",
    "ExtUnitSerializer",
]


def _decimal(max_digits: int, decimal_places: int) -> serializers.DecimalField:
    """Қимати даҳӣ ҳамчун САТР — ниг. docstring-и модул.

    ``read_only`` қасдан ин ҷост: ҳамаи истифодабарандагони ин ёридиҳанда
    майдони ХОНИШанд ва як ҷои марказӣ имкони фаромӯш карданро мебандад.
    """
    return serializers.DecimalField(
        max_digits=max_digits,
        decimal_places=decimal_places,
        coerce_to_string=True,
        read_only=True,
    )


def _money() -> serializers.DecimalField:
    """Пул: ҳамон дақиқии ``DecimalField(16, 2)``-и моделҳои домен."""
    return _decimal(16, 2)


def _area() -> serializers.DecimalField:
    """Масоҳат/андоза: ``DecimalField(12, 2)``. Низ сатр, на float."""
    return _decimal(12, 2)


class ExtRelatedUuidField(serializers.PrimaryKeyRelatedField):
    """FK ҳамчун САТРи UUID, на объекти ``uuid.UUID``.

    *** ЧАРО ИН МУҲИМ АСТ, ҲАРЧАНД JSON ЯК ХЕЛ МЕБАРОЯД ***

    ``PrimaryKeyRelatedField``-и стандартӣ ``value.pk``-и ХОМ бармегардонад,
    яъне дар ``response.data`` объекти ``uuid.UUID`` мемонад. Renderer-и JSON
    онро дар лаҳзаи охирин ба сатр табдил медиҳад ва ҳамааш дуруст менамояд —
    то он даме, ки касе ``response.data``-ро ҲИФЗ кунад. Маҳз ин дар қабати
    идемпотентӣ рӯй медиҳад: ``IdempotencyRecord.response_body`` ``JSONField``
    аст ва ``json.dumps`` бо ``TypeError: Object of type UUID is not JSON
    serializable`` меафтад — яъне ``POST /crm/leads/`` бо ``500``.

    ``pk_field`` ҳамин масъаларо дар ЯК ҷо мебандад ва
    ``use_pk_only_optimization``-ро вайрон намекунад: объекти алоқаманд
    ҳамоно БОР НАМЕШАВАД (ниг. ``ExtUnitViewSet`` дар бораи N+1).
    """

    def __init__(self, **kwargs: Any) -> None:
        kwargs.setdefault("pk_field", serializers.UUIDField(format="hex_verbose"))
        super().__init__(**kwargs)


class _ExtReadSerializer(serializers.ModelSerializer):
    """Асоси ҳар serializer-и ХОНИШи сарҳади берунӣ.

    Ду кафолат медиҳад:

    * «ҳама чиз танҳо хониш» — дар сарҳади оммавӣ майдони тасодуфан
      навишташаванда маънои онро дошт, ки калиди ``*.read`` маълумотро тағйир
      дода метавонад;
    * ҳар FK ҳамчун сатри UUID мебарояд (``ExtRelatedUuidField``).
    """

    serializer_related_field = ExtRelatedUuidField

    def get_fields(self) -> dict[str, Any]:
        fields = super().get_fields()
        for field in fields.values():
            field.read_only = True
        return fields


# =============================================================================
# properties.read
# =============================================================================
class ExtProjectSerializer(_ExtReadSerializer):
    """``ExtProject`` — лоиҳа дар API-и берунӣ (``projects.read``).

    Ин синф ``ProjectSerializer``-и дохилиро дар сарҳади берунӣ ИВАЗ мекунад.
    Сабаб конкретӣ аст: он ``created_by``/``updated_by`` дошт, яъне ҳар мизоҷи
    интегратсия ID-и кормандони моро мегирифт.
    """

    latitude = _decimal(9, 6)
    longitude = _decimal(9, 6)
    total_land_area = _decimal(14, 2)
    total_building_area = _decimal(14, 2)
    default_price_per_m2 = _money()

    class Meta:
        model = Project
        fields = (
            "id",
            "name",
            "code",
            "slug",
            "description",
            "status",
            "project_type",
            "country",
            "region",
            "city",
            "district",
            "address",
            "latitude",
            "longitude",
            "planned_start_date",
            "actual_start_date",
            "planned_completion_date",
            "actual_completion_date",
            "total_land_area",
            "total_building_area",
            "currency",
            "default_price_per_m2",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        )


class ExtBuildingSerializer(_ExtReadSerializer):
    """``ExtBuilding`` — бино (``properties.read``)."""

    total_area = _decimal(14, 2)
    saleable_area = _decimal(14, 2)
    latitude = _decimal(9, 6)
    longitude = _decimal(9, 6)

    class Meta:
        model = Building
        fields = (
            "id",
            "project",
            "name",
            "code",
            "building_number",
            "description",
            "status",
            "construction_type",
            "floors_above_ground",
            "floors_below_ground",
            "planned_completion_date",
            "actual_completion_date",
            "total_area",
            "saleable_area",
            "address",
            "latitude",
            "longitude",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        )


class ExtUnitSerializer(_ExtReadSerializer):
    """``ExtUnit`` — хона/воҳиди фурӯш (``properties.read``).

    ``external_reference`` қасдан ҲАСТ: маҳз ӯ барои ҳамин навъи интегратсия
    сохта шудааст — мизоҷ ID-и системаи ХУДашро он ҷо мемонад ва баъд ду
    системаро бе ҷадвали мутобиқат мепайвандад.

    Аз нарх танҳо ``base_price``/``final_price``/``current_price`` мебароянд.
    ``discount_type``/``discount_value``/``discount_amount``/
    ``discount_percent`` НЕСТАНД: аз ҷуфти «нархи аслӣ + тахфиф» сиёсати
    тахфифи ширкат ҳисоб мешавад ва он ба рақиб бо як калиди ``properties.read``
    намеравад.
    """

    total_area = _area()
    living_area = _area()
    kitchen_area = _area()
    balcony_area = _area()
    terrace_area = _area()
    commercial_area = _area()
    land_area = _area()
    ceiling_height = _decimal(5, 2)
    base_price = _money()
    final_price = _money()
    current_price = _money()

    class Meta:
        model = Unit
        fields = (
            "id",
            "project",
            "building",
            "block",
            "entrance",
            "floor",
            "unit_type",
            "number",
            "code",
            "label",
            "external_reference",
            "status",
            "rooms",
            "bedrooms",
            "bathrooms",
            "balconies_count",
            "floor_number",
            "total_area",
            "living_area",
            "kitchen_area",
            "balcony_area",
            "terrace_area",
            "commercial_area",
            "land_area",
            "ceiling_height",
            "orientation",
            "view",
            "view_type",
            "finishing_type",
            "condition",
            "is_furnished",
            "is_corner",
            "is_duplex",
            "is_accessible",
            "is_featured",
            "is_public",
            "availability_date",
            "currency",
            "base_price",
            "final_price",
            "current_price",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        )


# =============================================================================
# crm.read
# =============================================================================
class ExtContactSerializer(_ExtReadSerializer):
    """``ExtContact`` — контакти CRM (``crm.read``).

    ``primary_phone``/``email`` МАҲЗ ин ҷо иҷозат доранд: калиди ``crm.read``
    барои ҳамин харида мешавад (телефония, рассылка, чатбот). Дар
    ``properties.read`` ҳамин майдонҳо нестанд.

    ``marketing_consent``/``personal_data_consent``/``consent_at`` ҲАТМИСТ ва
    на «иловагӣ»: интегратсияи рассылка бе онҳо қонунро вайрон мекунад ва
    масъулият ба МО бармегардад. Додани телефон бе розигӣ маънои онро дошт,
    ки мо ба мизоҷ имкони қонуншиканӣ фурӯхтем.

    НЕСТАНД: ``notes`` (ёддошти агент), ``document_reference`` (шиноснома),
    ``tax_id``/``registration_number``, ``birth_date``/``gender``,
    ``is_vip``/``is_blacklisted`` (баҳогузории ДОХИЛӢ, на далел).
    """

    class Meta:
        model = CRMContact
        fields = (
            "id",
            "contact_type",
            "display_name",
            "first_name",
            "last_name",
            "middle_name",
            "organization_name",
            "primary_phone",
            "email",
            "preferred_language",
            "country",
            "region",
            "city",
            "district",
            "address",
            "marketing_consent",
            "personal_data_consent",
            "consent_source",
            "consent_at",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        )


class ExtLeadSerializer(_ExtReadSerializer):
    """``ExtLead`` — дархости эҳтимолии харид (``crm.read``).

    ``assigned_to`` ҳамчун UUID-и ХОМ меравад, бе ном ва бе e-mail: мизоҷ
    бояд битавонад lead-ҳоро аз рӯи масъул гурӯҳбандӣ ва филтр кунад
    (``?assigned_to=``), вале ин ба ӯ ҳуқуқи донистани ном намедиҳад.

    ``score`` НЕСТ — он холи дохилии scoring-и мост, на далели муштарӣ.
    ``lost_comment`` низ нест: он матни озоди агент аст.
    """

    estimated_budget_min = _money()
    estimated_budget_max = _money()
    preferred_area_min = _area()
    preferred_area_max = _area()
    preferred_price_min = _money()
    preferred_price_max = _money()

    class Meta:
        model = Lead
        fields = (
            "id",
            "contact",
            "title",
            "source",
            "source_detail",
            "campaign_reference",
            "status",
            "priority",
            "temperature",
            "assigned_to",
            "team",
            "estimated_budget_min",
            "estimated_budget_max",
            "currency",
            "preferred_project",
            "preferred_unit_type",
            "preferred_rooms_min",
            "preferred_rooms_max",
            "preferred_area_min",
            "preferred_area_max",
            "preferred_price_min",
            "preferred_price_max",
            "preferred_floor_min",
            "preferred_floor_max",
            "preferred_location",
            "purchase_timeline",
            "financing_type",
            "first_contact_at",
            "last_contact_at",
            "next_follow_up_at",
            "qualified_at",
            "converted_at",
            "lost_at",
            "lost_reason",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        )


class ExtDealSerializer(_ExtReadSerializer):
    """``ExtDeal`` — созиш (модели ``Opportunity``) дар ``crm.read``.

    Ном дар URL ``deals`` аст, на ``opportunities``: ``deal`` истилоҳи
    маъмулии CRM-и бегона аст ва қарордоди оммавӣ бо луғати мизоҷ навишта
    мешавад, на бо луғати модели мо.

    ``weighted_value`` НЕСТ: он қимат × эҳтимолият аст — асбоби ПЕШБИНИИ
    дохилии мо. ``offered_price`` + ``discount_*`` низ нестанд: аз онҳо
    ҳудуди музокираи мо ҳисоб мешавад. Танҳо ``final_offered_price`` —
    нархи воқеии пешниҳодшуда — мебарояд.
    """

    estimated_value = _money()
    final_offered_price = _money()

    class Meta:
        model = Opportunity
        fields = (
            "id",
            "lead",
            "contact",
            "title",
            "stage",
            "status",
            "priority",
            "assigned_to",
            "sales_team",
            "estimated_value",
            "expected_close_date",
            "probability_percent",
            "currency",
            "primary_project",
            "primary_unit",
            "final_offered_price",
            "external_reference",
            "stage_entered_at",
            "won_at",
            "lost_at",
            "lost_reason",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        )


# =============================================================================
# customers.read
# =============================================================================
class ExtCustomerSerializer(_ExtReadSerializer):
    """``ExtCustomer`` — профили порталии харидор (``customers.read``).

    Ин ҳамон ``CRMContact`` НЕСТ: контакт ҳар шахси маълум аст, харидор
    шахсест, ки аллакай шартнома/дастрасии портал дорад. Аз ин рӯ ду scope-и
    ҷудо — интегратсияи ҳисобдорӣ танҳо харидорон лозим дорад ва набояд ба
    тамоми пойгоҳи lead-ҳо расад.

    ``display_name``/``primary_phone``/``email`` хосиятҳои модел мебошанд ва
    аз ``contact`` хонда мешаванд — маҳз аз ҳамин сабаб view ҳатман
    ``select_related("contact")`` мекунад, вагарна ҳар сатр се пурсиши иловагӣ
    медод.

    ``notes`` НЕСТ — дар худи модел он ҳамчун «ёддошти ДОХИЛӢ, ба муштарӣ
    ҳеҷ гоҳ нишон дода намешавад» ҳуҷҷатгузорӣ шудааст. ``user``/``membership``
    низ нестанд: онҳо сохти ҳисобҳои дохилии мо мебошанд.
    """

    display_name = serializers.CharField(read_only=True)
    primary_phone = serializers.CharField(read_only=True)
    email = serializers.CharField(read_only=True)

    class Meta:
        model = CustomerProfile
        fields = (
            "id",
            "customer_number",
            "contact",
            "display_name",
            "primary_phone",
            "email",
            "portal_status",
            "preferred_language",
            "phone_verified",
            "email_verified",
            "last_login_at",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        )


# =============================================================================
# crm.write
# =============================================================================
class ExtLeadCreateSerializer(serializers.Serializer):
    """``ExtLeadCreate`` — форми сайт → CRM.

    *** ЧАРО ``Serializer``, НА ``ModelSerializer`` ***

    Мизоҷи берунӣ ``contact_id`` НАДОРАД. Форми сайт танҳо ном, телефон ва
    матн дорад. ``LeadWriteSerializer``-и дохилӣ бошад ``contact``-и ҳатмӣ
    мехоҳад — он барои агенте навишта шудааст, ки контактро аллакай дар
    экран мебинад. Аз ин рӯ ин ҷо шакли ҲАМВОРи вуруд аст ва ҳалли контакт
    (ёфтан ё сохтан) дар view тавассути ``crm.services_contacts`` меравад.

    ``status`` дар вуруд УМУМАН нест: lead-и нав ҳамеша ``new`` аст ва
    гузариши ҳолат матритсаи худ, таърих ва қулфи худро дорад
    (``services_leads.change_lead_status``).
    """

    #: Маълумоти шахс. Ҳеҷ кадоме алоҳида ҳатмӣ нест, вале бе телефон ва бе
    #: e-mail lead коғази бекор аст — ``validate`` инро месанҷад.
    first_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    organization_name = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    email = serializers.EmailField(max_length=254, required=False, allow_blank=True, default="")

    #: Маълумоти худи lead.
    title = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    # ЭЗОҲ: майдони модел маҳз ``source`` ном дорад, вале ``source`` дар
    # ``rest_framework.fields.Field`` атрибути хидматӣ (сатр) аст. Дар runtime
    # ихтилоф нест — metaclass ҳамаи майдонҳоро ба ``_declared_fields`` мебарорад
    # — вале type checker эъломияи синфи асосиро мебинад. Номи майдонро иваз
    # кардан мумкин нест: он қисми қарордоди ОММАВИСТ.
    source = TenantPrimaryKeyRelatedField(  # type: ignore[assignment]
        model=LeadSource, required=False, allow_null=True, default=None
    )
    source_detail = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    campaign_reference = serializers.CharField(
        max_length=128, required=False, allow_blank=True, default=""
    )
    preferred_project = TenantPrimaryKeyRelatedField(
        model=Project, required=False, allow_null=True, default=None
    )
    preferred_location = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    preferred_rooms_min = serializers.IntegerField(
        min_value=0, max_value=32767, required=False, allow_null=True, default=None
    )
    preferred_rooms_max = serializers.IntegerField(
        min_value=0, max_value=32767, required=False, allow_null=True, default=None
    )
    preferred_price_min = serializers.DecimalField(
        max_digits=16,
        decimal_places=2,
        min_value=Decimal("0"),
        required=False,
        allow_null=True,
        default=None,
    )
    preferred_price_max = serializers.DecimalField(
        max_digits=16,
        decimal_places=2,
        min_value=Decimal("0"),
        required=False,
        allow_null=True,
        default=None,
    )
    currency = serializers.CharField(max_length=3, required=False, default="TJS")

    #: Розигии GDPR-монанд. Пешфарз ``False`` — розигӣ ҳеҷ гоҳ тахмин
    #: намешавад, ҳатто агар форма онро нафиристад.
    marketing_consent = serializers.BooleanField(required=False, default=False)
    personal_data_consent = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not (attrs.get("phone") or attrs.get("email")):
            raise serializers.ValidationError(
                {
                    "phone": (
                        "Ҳадди ақал яке аз ``phone`` ё ``email`` лозим аст — "
                        "вагарна бо ин lead тамос гирифтан ғайриимкон аст."
                    )
                }
            )
        if not (
            attrs.get("first_name") or attrs.get("last_name") or attrs.get("organization_name")
        ):
            raise serializers.ValidationError({"first_name": "Ном ё номи ташкилот лозим аст."})
        low, high = attrs.get("preferred_rooms_min"), attrs.get("preferred_rooms_max")
        if low is not None and high is not None and low > high:
            raise serializers.ValidationError(
                {"preferred_rooms_max": "Ҳадди боло аз ҳадди поён хурд буда наметавонад."}
            )
        low, high = attrs.get("preferred_price_min"), attrs.get("preferred_price_max")
        if low is not None and high is not None and low > high:
            raise serializers.ValidationError(
                {"preferred_price_max": "Ҳадди боло аз ҳадди поён хурд буда наметавонад."}
            )
        return attrs


class ExtLeadUpdateSerializer(serializers.ModelSerializer):
    """``ExtLeadUpdate`` — навсозии ғанисозии lead (``crm.write``).

    Рӯйхат қасдан кӯтоҳ аст. Он чизе, ки ин ҷо НЕСТ ва чаро:

    * ``status`` — гузариш матритса, сабаби ҳатмӣ, сатри таърих ва қулфи
      оптимистӣ дорад (``services_leads.change_lead_status``). ``PATCH``-и
      оддӣ ҳамаи инро убур мекард ва воронка бемаъно мешуд.
    * ``assigned_to`` — таъин узвияти ФАЪОЛро талаб мекунад ва огоҳинома
      мефиристад (``services_leads.assign_lead``).
    * ``contact`` — иваз кардани соҳиби lead амали хатарнок аст ва дар
      сарҳади берунӣ ҳеҷ кейси дуруст надорад.
    """

    source = TenantPrimaryKeyRelatedField(  # type: ignore[assignment]
        model=LeadSource, required=False, allow_null=True
    )
    preferred_project = TenantPrimaryKeyRelatedField(model=Project, required=False, allow_null=True)

    class Meta:
        model = Lead
        fields: ClassVar[tuple[str, ...]] = (
            "title",
            "source",
            "source_detail",
            "campaign_reference",
            "preferred_project",
            "preferred_location",
            "preferred_rooms_min",
            "preferred_rooms_max",
            "preferred_price_min",
            "preferred_price_max",
            "next_follow_up_at",
        )

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        def pick(field: str):
            return attrs.get(field, getattr(self.instance, field, None))

        for low_name, high_name in (
            ("preferred_rooms_min", "preferred_rooms_max"),
            ("preferred_price_min", "preferred_price_max"),
        ):
            low, high = pick(low_name), pick(high_name)
            if low is not None and high is not None and low > high:
                raise serializers.ValidationError(
                    {high_name: "Ҳадди боло аз ҳадди поён хурд буда наметавонад."}
                )
        for field in ("preferred_price_min", "preferred_price_max"):
            value = attrs.get(field)
            if value is not None and value < 0:
                raise serializers.ValidationError({field: "Қимат манфӣ буда наметавонад."})
        return attrs
