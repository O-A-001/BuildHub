"""Serializer-ҳои панели платформа.

*** ЧАРО ``Serializer``, НА ``ModelSerializer`` ***

Ҷавобҳои ин апп аз якчанд ҷадвал ҷамъ мешаванд (ширкат + обуна + шумориш +
фаъолият) ва аз ҳеҷ модел рост намеоянд. ``ModelSerializer`` ин ҷо танҳо
васвасаи `fields = "__all__"` меовард — яъне ҳар майдони нави модели бегона
худ ба худ ба сарҳади платформа мебаромад. Рӯйхати ОШКОРИ майдонҳо ҳамин
хатарро мебандад.

Ҳамаи майдонҳои пул ``DecimalField(max_digits=16, decimal_places=2)``-анд —
ҳамон қарордоди ``apps/common/utils/money.py``; ҳеҷ ҷо ``FloatField``.
"""

from __future__ import annotations

from rest_framework import serializers

from .constants import PLATFORM_PERMISSIONS, SUPPORT_SESSION_MAX_TTL_MINUTES


# --- dashboard ---------------------------------------------------------------
class CompanyCountersSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    active = serializers.IntegerField()
    suspended = serializers.IntegerField()
    pending = serializers.IntegerField()
    archived = serializers.IntegerField()


class SubscriptionCountersSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    active = serializers.IntegerField()
    trial = serializers.IntegerField()
    past_due = serializers.IntegerField()
    grace_period = serializers.IntegerField()
    cancelled = serializers.IntegerField()
    expired = serializers.IntegerField()


class PlatformDashboardSerializer(serializers.Serializer):
    companies = CompanyCountersSerializer()
    subscriptions = SubscriptionCountersSerializer()
    mrr = serializers.DecimalField(max_digits=16, decimal_places=2)
    arr = serializers.DecimalField(max_digits=16, decimal_places=2)
    currency = serializers.CharField()
    new_companies_30d = serializers.IntegerField()
    active_users = serializers.IntegerField()
    storage_bytes = serializers.IntegerField()
    generated_at = serializers.DateTimeField()


# --- ширкатҳо ----------------------------------------------------------------
class PlatformCompanyRowSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    slug = serializers.CharField()
    status = serializers.CharField()
    owner_id = serializers.UUIDField(allow_null=True)
    owner_email = serializers.CharField(allow_blank=True)
    plan_code = serializers.CharField(allow_blank=True)
    subscription_status = serializers.CharField(allow_blank=True)
    trial_ends_at = serializers.DateTimeField(allow_null=True)
    user_count = serializers.IntegerField()
    project_count = serializers.IntegerField()
    #: Ҳаҷми анбори ҲАМИН ширкат (байт). То Phase 17.6 он танҳо дар
    #: ``/platform/companies/{id}/`` буд ва саволи «кӣ анборро мехӯрад?»
    #: аз рӯйхат ҷавоб надошт.
    storage_bytes = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    last_activity_at = serializers.DateTimeField(allow_null=True)


class PlatformCompanyDetailSerializer(serializers.Serializer):
    """Шаш бахши §17 — сохти онҳо дар ``services_companies.company_detail``."""

    overview = serializers.DictField()
    subscription = serializers.DictField()
    usage = serializers.DictField()
    users = serializers.ListField(child=serializers.DictField())
    security = serializers.DictField()
    audit = serializers.ListField(child=serializers.DictField())


class PlatformReasonSerializer(serializers.Serializer):
    """Бадани ягонаи ``suspend``/``reactivate``.

    ``allow_blank=False`` ин ҷо ошкоро гузошта шудааст, вале қабати сервис
    ҳамон санҷишро ТАКРОР мекунад ва коди дурусти
    ``company_suspension_reason_required`` (422)-ро медиҳад. Ду қабат қасдан:
    сервис метавонад аз ҷои дигар (management command, task) низ даъват шавад
    ва он ҷо ҳеҷ serializer нест.
    """

    reason = serializers.CharField(max_length=500, allow_blank=True, required=False, default="")
    metadata = serializers.DictField(required=False)


class CompanySuspensionSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    company_id = serializers.UUIDField()
    action = serializers.CharField()
    reason = serializers.CharField()
    actor_id = serializers.UUIDField(allow_null=True)
    metadata = serializers.DictField()
    created_at = serializers.DateTimeField()


# --- узвияти платформа -------------------------------------------------------
class PlatformMembershipSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    user_id = serializers.UUIDField()
    user_email = serializers.CharField(source="user.email", allow_blank=True)
    role = serializers.CharField()
    is_active = serializers.BooleanField()
    granted_by_id = serializers.UUIDField(allow_null=True)
    granted_at = serializers.DateTimeField()
    revoked_at = serializers.DateTimeField(allow_null=True)
    revoke_reason = serializers.CharField(allow_blank=True)
    note = serializers.CharField(allow_blank=True)


class PlatformMembershipCreateSerializer(serializers.Serializer):
    user_id = serializers.UUIDField()
    role = serializers.ChoiceField(choices=sorted(PLATFORM_PERMISSIONS))
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


# --- audit -------------------------------------------------------------------
class PlatformAuditEventSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    action = serializers.CharField()
    category = serializers.CharField(allow_blank=True)
    severity = serializers.CharField()
    # ``source`` номи майдони қарордоди ``AuditEvent`` аст. Дар DRF метаклас
    # ҳамаи майдонҳои эълоншударо аз атрибутҳои синф МЕБАРОРАД
    # (``SerializerMetaclass._get_declared_fields`` онҳоро ``pop`` мекунад),
    # бинобар ин ``Field.source``-и базавӣ пӯшонида НАМЕШАВАД. mypy инро
    # намебинад — ниг. тести ``test_platform_audit_endpoint``.
    source = serializers.CharField(allow_blank=True)  # type: ignore[assignment]
    company_id = serializers.UUIDField(allow_null=True)
    actor_id = serializers.UUIDField(allow_null=True)
    entity_type = serializers.CharField(allow_blank=True)
    entity_id = serializers.CharField(allow_blank=True)
    entity_label = serializers.CharField(allow_blank=True)
    reason = serializers.CharField(allow_blank=True)
    metadata = serializers.DictField()
    occurred_at = serializers.DateTimeField()


# --- сессияи дастгирӣ --------------------------------------------------------
class SupportSessionSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    actor_id = serializers.UUIDField()
    target_user_id = serializers.UUIDField()
    company_id = serializers.UUIDField()
    reason = serializers.CharField()
    consent_ref = serializers.CharField(allow_blank=True)
    # Ҳамон ҳолати ``source`` дар боло: ``read_only`` майдони қарордоди
    # ``SupportSession`` аст ва метакласи DRF онро аз синф мебарорад.
    read_only = serializers.BooleanField()  # type: ignore[assignment]
    expires_at = serializers.DateTimeField()
    revoked_at = serializers.DateTimeField(allow_null=True)
    ended_reason = serializers.CharField(allow_blank=True)
    is_live = serializers.BooleanField()
    created_at = serializers.DateTimeField()


class SupportSessionCreateSerializer(serializers.Serializer):
    """Бадани кушодани сессия.

    ``read_only`` пешфарз ``True`` аст ва ``ttl_minutes`` пешфарз надорад —
    қабати сервис онро аз ``SUPPORT_SESSION_DEFAULT_TTL_MINUTES`` мегирад.
    Ҳадди боло ин ҷо ҳам, ҳам дар сервис санҷида мешавад: serializer
    ``validation_error`` (400) медиҳад танҳо барои шакли нодуруст, вале
    қарори БИЗНЕСӢ («60 дақиқа ҳадди ниҳоист») дар сервис аст ва 422 медиҳад.
    """

    company = serializers.UUIDField()
    target_user = serializers.UUIDField()
    reason = serializers.CharField(max_length=500, allow_blank=True, required=False, default="")
    consent_ref = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    read_only = serializers.BooleanField(required=False, default=True)  # type: ignore[assignment]
    ttl_minutes = serializers.IntegerField(required=False, allow_null=True, default=None)


class SupportSessionTokenSerializer(serializers.Serializer):
    """Ҷавоби кушодани сессия — сатр + ҷуфти токен.

    ``refresh`` дар бадан ҳам бармегардад ва ҳам ба cookie-и
    ``bh_support_refresh`` меравад. Ҳамон қарордоди ``/auth/login/``-и лоиҳа:
    клиенти браузерӣ cookie-ро истифода мебарад, воситаи CLI-и дастгирӣ —
    баданро.
    """

    session = SupportSessionSerializer()
    access = serializers.CharField()
    refresh = serializers.CharField()
    expires_at = serializers.DateTimeField()
    max_ttl_minutes = serializers.IntegerField(default=SUPPORT_SESSION_MAX_TTL_MINUTES)
