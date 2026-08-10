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

    ``contract``/``installment_plan``/``balance``/``construction_progress``/
    ``handover`` ҚАСДАН ҳозир ``null``-анд: сохтори ҷавоб ҲОЗИР қатъӣ мешавад,
    то клиенти frontend баъди мавҷҳои 9.3+ шакли ҷавобро иваз накунад.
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
    contract = serializers.JSONField(allow_null=True)
    installment_plan = serializers.JSONField(allow_null=True)
    balance = serializers.JSONField(allow_null=True)
    construction_progress = serializers.JSONField(allow_null=True)
    handover = serializers.JSONField(allow_null=True)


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
