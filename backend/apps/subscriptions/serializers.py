"""Serializer-ҳои каталоги план ва обуна (Phase 11 W0).

Ҳама ТАНҲО ХОНИШанд. Ивази план дар ин мавҷ endpoint надорад: он ҳисоби
молиявиро тағйир медиҳад ва бидуни занҷири пардохт (мавҷи оянда) нимкора
мебуд.
"""

from __future__ import annotations

from rest_framework import serializers

from .feature_registry import FEATURE_CODES, FEATURE_REGISTRY
from .limit_registry import LIMIT_CODES, LIMIT_REGISTRY
from .models import Plan, Subscription


class PlanSerializer(serializers.ModelSerializer):
    """Плани каталоги ОММАВӢ — бе auth дида мешавад.

    Ҳеҷ майдони дохилӣ (``is_active``, ``archived_at``) намебарояд: каталог
    сарҳади оммавист ва набояд ҳолати амалиётии платформаро ошкор кунад.
    """

    class Meta:
        model = Plan
        fields = [
            "id",
            "code",
            "name",
            "description",
            "billing_period",
            "monthly_price",
            "annual_price",
            "currency",
            "trial_days",
            "sort_order",
            "entitlements",
            "limits",
        ]
        read_only_fields = fields


class FeatureDefinitionSerializer(serializers.Serializer):
    """Таърифи имконият аз реестри КОД (``feature_registry``)."""

    code = serializers.CharField(read_only=True)
    name_key = serializers.CharField(read_only=True)
    module = serializers.CharField(read_only=True)
    description_key = serializers.CharField(read_only=True)


class LimitDefinitionSerializer(serializers.Serializer):
    """Таърифи ҳудуд аз реестри КОД (``limit_registry``)."""

    code = serializers.CharField(read_only=True)
    name_key = serializers.CharField(read_only=True)
    unit = serializers.CharField(read_only=True)
    counter_backed = serializers.BooleanField(read_only=True)


class EntitlementSnapshotSerializer(serializers.Serializer):
    """Сохти ҷавоби ``entitlement_snapshot`` — ҳамеша ПУРРА.

    Калидҳои ``features``/``limits``/``usage`` динамикӣ мебошанд (аз реестр),
    бинобар ин ``DictField`` истифода мешавад. ``limits`` ``allow_null`` аст:
    ``None`` = бемаҳдудият (ниг. ``services_entitlements.get_limit``).
    """

    plan_code = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    features = serializers.DictField(child=serializers.BooleanField(), read_only=True)
    limits = serializers.DictField(child=serializers.IntegerField(allow_null=True), read_only=True)
    usage = serializers.DictField(child=serializers.IntegerField(), read_only=True)


class SubscriptionSerializer(serializers.ModelSerializer):
    """Обунаи ҷорӣ бо ҳамаи маълумоти лозимаи UI дар ЯК дархост.

    ``plan``/``entitlements``/``limits``/``usage`` дохил карда шудаанд, то
    саҳифаи «Обуна» се дархост нафиристад ва ҳолати ним-боршуда нишон надиҳад.
    """

    is_active = serializers.BooleanField(read_only=True)
    is_trial = serializers.BooleanField(read_only=True)
    trial_days_left = serializers.IntegerField(read_only=True, allow_null=True)
    plan = PlanSerializer(read_only=True)
    #: Merge-и ниҳоӣ (план + override) — маҳз он чи дарвозаҳо мебинанд.
    effective_entitlements = serializers.SerializerMethodField()
    effective_limits = serializers.SerializerMethodField()
    usage = serializers.SerializerMethodField()
    #: ``JSONField``-и хом дар схема БЕ навъ меомад (``over_limit_resources: {}``)
    #: ва client-и тавлидшуда онро ``unknown`` мегирифт. Эълони ошкор ба он
    #: ``string[]``-и дурустро медиҳад.
    over_limit_resources = serializers.ListField(child=serializers.CharField(), read_only=True)

    class Meta:
        model = Subscription
        fields = [
            "id",
            "plan",
            "plan_code",
            "previous_plan_code",
            "status",
            "starts_at",
            "ends_at",
            "trial_ends_at",
            "current_period_start",
            "current_period_end",
            "cancel_at_period_end",
            "cancelled_at",
            "grace_until",
            "changed_at",
            "entitlements",
            "limits",
            "effective_entitlements",
            "effective_limits",
            "usage",
            "is_active",
            "is_trial",
            "trial_days_left",
            "created_at",
            # --- Phase 11.10 ------------------------------------------------
            # 【ЧАРО ИН СЕ МАЙДОН ИЛОВА ШУДАНД ВА ЧАРО ДАР ОХИР】
            # ``row_version`` бе ин ҷавоб умуман дастрас НАБУД — ва
            # ``POST /subscriptions/change-plan/`` маҳз ``expected_version``-ро
            # ҲАТМӢ талаб мекунад (§32). Яъне бе он мизоҷ ягона mutation-и
            # молиявии фазаро иҷро карда наметавонист.
            # ``over_limit_*`` ҳолати пасткунии МАҶБУРиро (``?force=true``)
            # нишон медиҳанд, то UI баннери «шумо аз ҳадди план болотаред»-ро
            # ҳамон ҷо бе дархости дуюм кашад.
            # Тартиб: ҳамеша ба ПОЁН илова мешавад — тести қарордоди мизоҷ
            # (`frontend/packages/api-client/.../contract.test.ts`) рӯйхатро
            # АЙНАН муқоиса мекунад ва илова дар мобайн ҳамаи майдонҳои
            # баъдиро «ҷойивазшуда» нишон медод.
            "row_version",
            "over_limit_since",
            "over_limit_resources",
        ]
        read_only_fields = fields

    def get_effective_entitlements(self, obj: Subscription) -> dict:
        merged = obj.merged_entitlements()
        return {code: bool(merged.get(code, False)) for code in FEATURE_CODES}

    def get_effective_limits(self, obj: Subscription) -> dict:
        merged = obj.merged_limits()
        return {
            code: (None if merged.get(code, None) is None else int(merged[code]))
            for code in LIMIT_CODES
        }

    def get_usage(self, obj: Subscription) -> dict:
        from . import services_entitlements as entitlements

        return {code: entitlements.get_usage(obj.company, code) for code in LIMIT_CODES}


class SubscriptionEventSerializer(serializers.Serializer):
    """Сатри журнали давраи ҳаёт (танҳо хониш)."""

    id = serializers.UUIDField(read_only=True)
    event_type = serializers.CharField(read_only=True)
    from_status = serializers.CharField(read_only=True)
    to_status = serializers.CharField(read_only=True)
    from_plan_code = serializers.CharField(read_only=True)
    to_plan_code = serializers.CharField(read_only=True)
    reason = serializers.CharField(read_only=True)
    metadata = serializers.DictField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)


def feature_catalog() -> list[dict]:
    """Реестри имкониятҳо ҳамчун рӯйхати оддӣ (барои serializer/тест)."""
    return [
        {
            "code": item.code,
            "name_key": item.name_key,
            "module": item.module,
            "description_key": item.description_key,
        }
        for item in FEATURE_REGISTRY.values()
    ]


def limit_catalog() -> list[dict]:
    """Реестри ҳудудҳо ҳамчун рӯйхати оддӣ."""
    return [
        {
            "code": item.code,
            "name_key": item.name_key,
            "unit": item.unit,
            "counter_backed": item.counter_backed,
        }
        for item in LIMIT_REGISTRY.values()
    ]
