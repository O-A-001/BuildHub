"""Serializer-ҳои сарҳади МУШТАРӢ — allowlist-и ДАСТӢ (§81, қатъӣ).

*** ЧАРО ``serializers.Serializer``, НА ``ModelSerializer`` ***

``ModelSerializer`` майдонҳоро аз модел ҲОСИЛ мекунад. Ин маънои онро дорад,
ки майдони нави модел (масалан ``internal_margin`` ё ``lead_score``) ХУДКОР
ба ҷавоби портал меафтад ва ҳеҷ кас инро дар review намебинад — сатри
``fields``-и serializer тағйир наёфтааст. Дар сарҳади муштарӣ ин хатои
ошкоркунии маълумот аст.

Allowlist-и дастӣ рафтори баръаксро медиҳад: майдони эълоннашуда роҳи баромад
НАДОРАД. Ҳамон қарордоди ``apps/public_site/serializers_public.py`` (Phase 4).

*** ЧИ ҲЕҶ ГОҲ НАМЕБАРОЯД ***

``notes`` (ёддошти дохилӣ), ``assigned_to``, ``is_blacklisted``, ``is_vip``,
``lead_score``, ``document_reference``, ``created_by``/``updated_by``,
``deleted_at``, нархи дохилӣ/маржа, ID-и дохилии моделҳои дигар
(``contact_id``, ``membership_id``, ``user_id``).
"""

from __future__ import annotations

from rest_framework import serializers

from .models_customer import PortalLanguage
from .serializers_portal_billing import PortalContractListSerializer

# =============================================================================
# Auth
# =============================================================================


class PortalLoginSerializer(serializers.Serializer):
    """Вуруди муштарӣ: email ё телефон + парол."""

    identifier = serializers.CharField(max_length=255)
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)


class PortalActivateSerializer(serializers.Serializer):
    """Фаъолсозӣ бо токени даъватнома."""

    token = serializers.CharField(max_length=255, write_only=True, trim_whitespace=True)
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")


class PortalTokenResponseSerializer(serializers.Serializer):
    """Ҷавоби вуруд/навсозӣ. ``refresh`` дар cookie меравад, на ин ҷо."""

    access = serializers.CharField()
    csrf_token = serializers.CharField()


# =============================================================================
# Профили ман
# =============================================================================
class PortalPreferenceSerializer(serializers.Serializer):
    """Танзимоти огоҳинома — ягона бахши таҳриршавандаи профил."""

    channel_in_app = serializers.BooleanField()
    channel_email = serializers.BooleanField()
    channel_sms = serializers.BooleanField()
    event_types = serializers.ListField(child=serializers.CharField(max_length=64))


class PortalMeSerializer(serializers.Serializer):
    """Профили муштарӣ — allowlist.

    ``customer_number`` ва ``display_name`` маълумоти ХУДИ муштарианд, бинобар
    ин иҷозат дода мешаванд; ҳар чизи дигари CRM — не.
    """

    customer_number = serializers.CharField()
    display_name = serializers.CharField()
    preferred_language = serializers.CharField()
    portal_status = serializers.CharField()
    phone_verified = serializers.BooleanField()
    email_verified = serializers.BooleanField()
    last_login_at = serializers.DateTimeField(allow_null=True)
    properties_count = serializers.IntegerField()
    notifications = PortalPreferenceSerializer()


class PortalMeUpdateSerializer(serializers.Serializer):
    """PATCH-и профил: ТАНҲО забон ва танзимоти огоҳинома.

    Ҳеҷ майдони дигар (ном, телефон, email, ҳолат) ин ҷо эълон нашудааст —
    яъне роҳи тағйири он аз портал вуҷуд НАДОРАД. Тағйири PII аз тарафи
    муштарӣ дар мавҷи дархостҳо (9.7) ҳамчун ДАРХОСТИ тасдиқшаванда меояд,
    на ҳамчун навиштани мустақим ба CRM.
    """

    preferred_language = serializers.ChoiceField(choices=PortalLanguage.choices, required=False)
    channel_in_app = serializers.BooleanField(required=False)
    channel_email = serializers.BooleanField(required=False)
    channel_sms = serializers.BooleanField(required=False)
    event_types = serializers.ListField(child=serializers.CharField(max_length=64), required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдони таҳриршаванда фиристода нашуд.")
        return attrs


# =============================================================================
# Объектҳои ман
# =============================================================================
class PortalProjectRefSerializer(serializers.Serializer):
    id = serializers.UUIDField(allow_null=True)
    name = serializers.CharField(allow_blank=True)


class PortalBuildingRefSerializer(serializers.Serializer):
    id = serializers.UUIDField(allow_null=True)
    name = serializers.CharField(allow_blank=True)
    address = serializers.CharField(allow_blank=True)


class PortalFloorRefSerializer(serializers.Serializer):
    """Ошёна.

    Калид ``name`` аст, на ``label``: ``label`` номи ЗАХИРАШУДАИ худи
    ``serializers.Field`` аст (сарлавҳаи майдон дар форма/схема) ва эълони
    майдони ҳамном қарордоди синфи асосиро мешиканад. Илова бар он ``name``
    бо ``project``/``building``-и ҳамсоя як хел мешавад.
    """

    id = serializers.UUIDField(allow_null=True)
    number = serializers.IntegerField(allow_null=True)
    name = serializers.CharField(allow_blank=True)


class PortalUnitRefSerializer(serializers.Serializer):
    """Объект — БЕ нарх. Нарх ва маржа маълумоти дохилии фурӯшанд."""

    id = serializers.UUIDField()
    number = serializers.CharField()
    rooms = serializers.IntegerField()
    total_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    living_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    floor_number = serializers.IntegerField(allow_null=True)
    finishing_type = serializers.CharField(allow_blank=True)
    status = serializers.CharField()


class PortalPropertyListSerializer(serializers.Serializer):
    """Сатри рӯйхати «объектҳои ман»."""

    id = serializers.UUIDField()
    role = serializers.CharField()
    status = serializers.CharField()
    share_percent = serializers.DecimalField(max_digits=5, decimal_places=2, allow_null=True)
    project_name = serializers.CharField(allow_blank=True)
    building_name = serializers.CharField(allow_blank=True)
    unit_number = serializers.CharField()
    rooms = serializers.IntegerField()
    total_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    floor_number = serializers.IntegerField(allow_null=True)


class PortalPropertyDetailSerializer(serializers.Serializer):
    """Тафсилоти объект (§19).

    *** ЧАРО ``contract`` SERIALIZER-И ҲАМСОЯРО ҚАРЗ МЕГИРАД ***

    ``PortalContractListSerializer`` (``serializers_portal_billing.py``) маҳз
    ҳамон allowlist-е мебошад, ки саҳифаи ``/customer/contracts`` мехонад.
    Эълони рӯйхати ДУЮМи майдонҳо ин ҷо маънои онро дошт, ки ду экрани як
    кабинет ду сарҳади ҷудогона доранд ва як майдони нав метавонист аз якеаш
    барояд, аз дигараш не. Як serializer — як қарор.

    *** ЧАРО ``JSONField`` НЕ ***

    ``contract_value`` ``Decimal`` аст. ``JSONField`` онро ба encoder-и DRF
    медод ва он рақами пулро ба ``float`` табдил медод — доми классикии §42.
    Serializer-и ошкор ҳамон рақамро ҳамчун САТР мебарорад.

    ``installment_plan``/``balance``/``construction_progress``/``handover``
    ``JSONField``-и ``null`` мемонанд: онҳо endpoint-и ҶУДОГОНА доранд ва
    майдон танҳо барои устувории сохтори ҷавоб нигоҳ дошта мешавад.
    """

    id = serializers.UUIDField()
    role = serializers.CharField()
    status = serializers.CharField()
    share_percent = serializers.DecimalField(max_digits=5, decimal_places=2, allow_null=True)
    started_at = serializers.DateTimeField(allow_null=True)
    ended_at = serializers.DateTimeField(allow_null=True)
    project = PortalProjectRefSerializer()
    building = PortalBuildingRefSerializer()
    floor = PortalFloorRefSerializer()
    unit = PortalUnitRefSerializer()
    floor_plan_url = serializers.CharField(allow_null=True)
    #: ``null`` — объект танҳо банд аст ва ҳанӯз шартнома надорад. Ин «хато»
    #: ё «дастрас нест» НЕСТ: UI бояд маҳз «ҳанӯз шартнома нест» бигӯяд.
    contract = PortalContractListSerializer(allow_null=True)
    installment_plan = serializers.JSONField(allow_null=True)
    balance = serializers.JSONField(allow_null=True)
    construction_progress = serializers.JSONField(allow_null=True)
    handover = serializers.JSONField(allow_null=True)


# =============================================================================
# Брендинги ширкат ва реестри каналҳо (Phase 16)
# =============================================================================
class PortalBrandingSerializer(serializers.Serializer):
    """Брендинги ширкат барои сарлавҳаи кабинет — allowlist-и СЕ майдон.

    *** ЧАРО МАҲЗ СЕ МАЙДОН ***

    Манбаи брендинг ``PublicSiteSettings`` аст ва он даҳҳо майдон дорад:
    ``status``, ``subdomain``, ``analytics``, ``seo_*``, ҳамаи парчамҳои
    ``feature_*``. Ҳеҷ яке аз онҳо ба харидори квартира дахл надорад ва
    баъзеашон ошкоро дохилианд (кадом канали analytics васл шудааст, оё сайт
    ҳанӯз нашр нашудааст). Ҳамон қоидаи §81: майдони эълоннашуда роҳи баромад
    надорад, бинобар ин майдони нави ``PublicSiteSettings``-и оянда ин ҷавобро
    хомӯшона васеъ намекунад.

    ``logo_url`` ҳамеша URL-и ИМЗОШУДАИ кӯтоҳумр аст (``FILE_SIGNED_URL_TTL``)
    — ҳамон қарордоди аксҳои пешрафт ва замимаҳои дархост. Калиди хоми анбор
    (``object_key``) ва ID-и ``FileObject`` ҳеҷ гоҳ намебароянд: бо калид
    доштани ҳисоби анбор ҳар файли ҳамон bucket-ро кушодан мумкин мешуд.
    """

    #: Ҳамеша матни ғайрихолӣ: манбаи охирини fallback ``Company.name`` аст.
    company_name = serializers.CharField()
    #: ``null`` — логотип ё гузошта нашудааст, ё файли он барои омма кушода нест.
    logo_url = serializers.CharField(allow_null=True)
    #: ``null`` — ширкат рангро танзим накардааст ва портал палитраи ХУДРО
    #: нигоҳ медорад. Ранги «пешфарзи сохта» ин ҷо баргардонида НАМЕШАВАД:
    #: он ба мизоҷ мегуфт, ки интихоби ширкат аст, ҳол он ки ҳеҷ интихобе набуд.
    primary_color = serializers.CharField(allow_null=True)


class PortalChannelSerializer(serializers.Serializer):
    """Як сатри ``GET /portal/channels/`` — ҳолати ВОҚЕИИ канал.

    Роҳ маҳз ``channels/`` аст: номи ``notifications/channels/`` дар
    ``apps/portal/urls.py`` ҚАСДАН рад шудааст (он зери префикси router-и
    ``notifications`` меафтод ва танҳо аз ҳисоби тартиби рӯйхат кор мекард).

    *** ЧАРО НУСХАИ ҶУДО, НА ``NotificationChannelSerializer`` ***

    Ҳарду ҳозир ҳамон чор майдонро доранд, вале хонандаи онҳо як хел НЕСТ:
    он яке бо иҷозати кормандии ``notification.view`` кушода мешавад, ин яке
    ба ХАРИДОР мебарояд. Қарори §81 маҳз барои ҳамин ҳолат навишта шудааст:
    майдони нави реестр (масалан ``provider_hint``-и ҳозира ё ``credentials_ok``-и
    оянда) набояд бо ислоҳи serializer-и ҳамсоя ба сарҳади муштарӣ афтад.

    ``provider_hint`` ҚАСДАН НЕСТ: он номи ТЕХНИКИИ backend-и почта/шлюзи SMS
    аст (``django.core.mail.backends.smtp.EmailBackend``) ва ба харидор на
    фоида дорад, на маъно — вале ба ӯ сохти дохилии насбро мегӯяд.
    """

    code = serializers.CharField()
    #: Калиди тарҷума, на матн — ном дар ``@buildhub/i18n`` мемонад.
    name_key = serializers.CharField()
    #: Оё канал дар ИН насб воқеан кор мекунад.
    is_available = serializers.BooleanField()
    #: Оё канал танҳо ба log/хотира менависад (паём ба ҳеҷ кас намеравад).
    is_demo = serializers.BooleanField()


def build_property_list_row(link) -> dict:
    """Сатри рӯйхатро аз модел месозад — ЯГОНА ҷои харитасозӣ."""
    unit = link.unit
    return {
        "id": link.id,
        "role": link.role,
        "status": link.status,
        "share_percent": link.share_percent,
        "project_name": getattr(link.project, "name", "") or "",
        "building_name": getattr(getattr(unit, "building", None), "name", "") or "",
        "unit_number": unit.number,
        "rooms": unit.rooms,
        "total_area": unit.total_area,
        "floor_number": unit.floor_number,
    }
