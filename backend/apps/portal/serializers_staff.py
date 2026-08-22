"""Serializer-ҳои мизи кории КОРМАНД — ``/api/v1/customers/…`` (Phase 9.1–9.2).

*** PII: ҚОИДАИ МАСКИНГ ***

Бе иҷозати ``customers.view_sensitive`` (флаги ``pii_visible`` дар context, ки
viewset онро ЯК БОР ҳисоб мекунад) телефон ва email маскшуда мебароянд —
``mask_phone``/``mask_email``-и ``apps/crm/services_contacts.py`` дубора
истифода мешаванд, нусхаи дуюм сохта намешавад.

Пешфарзи БЕХАТАР: агар флаг дар context тамоман набошад (масалан serializer аз
ҷои дигар даъват шуд), PII МАСК мешавад.

``customer_number`` дар write serializer НЕСТ: он autogen ва тағйирнопазир аст.
``portal_status`` низ нест — он танҳо аз action-и ``status/`` тағйир меёбад,
то матритсаи гузариш ягона нуқтаи ҳақиқат бошад.
"""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.crm.models import CRMContact, Opportunity
from apps.crm.services_contacts import mask_email, mask_phone
from apps.properties.models import Unit
from apps.reservations.models import Reservation

from .models_customer import CustomerInvitation, CustomerProfile, PortalLanguage, PortalStatus
from .models_property import CustomerProperty, PropertyLinkStatus, PropertyRole

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


def _pii_visible(serializer: serializers.BaseSerializer) -> bool:
    return bool(serializer.context.get("pii_visible"))


# =============================================================================
# Муштарӣ
# =============================================================================
class CustomerSerializer(serializers.ModelSerializer):
    """Намоиши муштарӣ барои корманд; PII мувофиқи ``pii_visible``."""

    display_name = serializers.SerializerMethodField()
    primary_phone = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()
    properties_count = serializers.SerializerMethodField()

    class Meta:
        model = CustomerProfile
        fields = [
            "id",
            "customer_number",
            "contact",
            "user",
            "membership",
            "display_name",
            "primary_phone",
            "email",
            "portal_status",
            "preferred_language",
            "phone_verified",
            "email_verified",
            "last_login_at",
            "notes",
            "properties_count",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_display_name(self, obj: CustomerProfile) -> str:
        return obj.display_name

    def get_primary_phone(self, obj: CustomerProfile) -> str:
        value = obj.primary_phone
        return value if _pii_visible(self) else mask_phone(value)

    def get_email(self, obj: CustomerProfile) -> str:
        value = obj.email
        return value if _pii_visible(self) else mask_email(value)

    def get_properties_count(self, obj: CustomerProfile) -> int:
        return (
            CustomerProperty.objects.for_company(obj.company)
            .filter(customer=obj)
            .exclude(status=PropertyLinkStatus.CANCELLED)
            .count()
        )


class CustomerCreateSerializer(serializers.Serializer):
    """Сохтани профили портал барои контакти мавҷудаи CRM."""

    contact = TenantPrimaryKeyRelatedField(CRMContact)
    preferred_language = serializers.ChoiceField(
        choices=PortalLanguage.choices, required=False, allow_null=True
    )
    notes = serializers.CharField(max_length=4000, required=False, allow_blank=True, default="")


class CustomerUpdateSerializer(serializers.ModelSerializer):
    """PATCH: танҳо забон ва ёддошти дохилӣ.

    ``contact``/``user``/``membership``/``customer_number``/``portal_status``
    ҚАСДАН нестанд — ҳар кадоме аз онҳо мантиқи худро дорад ва тағйири
    мустақим инвариантҳоро вайрон мекард.
    """

    class Meta:
        model = CustomerProfile
        fields = ["preferred_language", "notes"]


class CustomerInviteSerializer(serializers.Serializer):
    channel = serializers.ChoiceField(
        choices=CustomerInvitation.Channel.choices,
        required=False,
        default=CustomerInvitation.Channel.EMAIL,
    )
    ttl_hours = serializers.IntegerField(required=False, min_value=1, max_value=720, default=72)


class CustomerInviteResponseSerializer(serializers.Serializer):
    """Ҷавоби даъват.

    ``activation_token``/``activation_url`` ТАНҲО вақте пур мешаванд, ки
    ``settings.PORTAL_EXPOSE_INVITE_TOKEN`` рост бошад (dev/QA). Дар
    production ҳарду ``null``-анд ва токен ҳеҷ ҷо — на дар ҷавоб, на дар log —
    намемонад.
    """

    invitation_id = serializers.UUIDField()
    channel = serializers.CharField()
    expires_at = serializers.DateTimeField()
    activation_token = serializers.CharField(allow_null=True)
    activation_url = serializers.CharField(allow_null=True)


class CustomerStatusSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=PortalStatus.choices)
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


# =============================================================================
# Алоқаи объект
# =============================================================================
class CustomerPropertySerializer(serializers.ModelSerializer):
    """Алоқаи муштарӣ ↔ объект барои мизи кории корманд."""

    unit_number = serializers.CharField(source="unit.number", read_only=True)
    project_name = serializers.CharField(source="project.name", read_only=True, default="")

    class Meta:
        model = CustomerProperty
        fields = [
            "id",
            "customer",
            "unit",
            "unit_number",
            "project",
            "project_name",
            "reservation",
            "opportunity",
            "role",
            "status",
            "share_percent",
            "started_at",
            "ended_at",
            "cancel_reason",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class CustomerPropertyCreateSerializer(serializers.Serializer):
    """Сохтани алоқа. ``project`` эълон НАШУДААСТ — аз ``unit`` пур мешавад."""

    unit = ProjectScopedPrimaryKeyRelatedField(Unit, project_field="building__project_id")
    role = serializers.ChoiceField(
        choices=PropertyRole.choices, required=False, default=PropertyRole.BUYER
    )
    status = serializers.ChoiceField(
        choices=PropertyLinkStatus.choices, required=False, default=PropertyLinkStatus.RESERVED
    )
    #: ``ReservationViewSet`` бронро аз рӯи ``unit__building__project_id`` ба
    #: доира маҳдуд мекунад — навишт ҳамон роҳро мегирад, вагарна корманди
    #: доираш танг брони лоиҳаи бегонаро ба муштарии худ мебаст.
    reservation = ProjectScopedPrimaryKeyRelatedField(
        Reservation,
        project_field="unit__building__project_id",
        required=False,
        allow_null=True,
        default=None,
    )
    opportunity = TenantPrimaryKeyRelatedField(
        Opportunity, required=False, allow_null=True, default=None
    )
    share_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        allow_null=True,
        default=None,
        # ``Decimal``, на ``int``: DRF барои қиматҳои ғайри-Decimal огоҳӣ
        # медиҳад ва муқоисаро ба float мебарад.
        min_value=Decimal("0"),
        max_value=Decimal("100"),
    )


class CustomerPropertyTransitionSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=PropertyLinkStatus.choices)
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)
