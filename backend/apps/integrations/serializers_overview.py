"""Serializer-ҳои ҷамъбаст ва пайвасти provider (Phase 12, §W2-E).

*** ЧАРО ``Serializer``-и ОШКОР, НА ``ModelSerializer`` ***

``overview`` ба ҳеҷ модел рост намеояд — вай натиҷаи ҳашт ``aggregate`` аст.
Сохти ҷавоб ин ҷо ошкоро эълон мешавад, то ``spectacular`` схемаи ВОҚЕӢ
барорад ва frontend бо ``openapi.yaml`` кор кунад, на бо тахмин.

*** ЧАРО ``CharField`` БАРОИ ``status``, НА ``ChoiceField`` ***

Ду сабаб. Якум: ``status``-и пайваст дар ҷавоб ҲИСОБШУДА аст
(``resolve_connection_state``), на майдони модел — ``ChoiceField`` ба он
маънои ҳимоя намедод. Дуюм: дар бадани ``PATCH`` ``ChoiceField``
``400 validation_error`` медод, дар ҳоле ки қарордоди ``services_overview``
барои ҳолати номумкин ``422 business_rule_violation`` талаб мекунад — ҳамон
қарори ``WebhookEndpointUpdateSerializer.status``.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models_provider import CompanyIntegration
from .providers import get_provider

__all__ = [
    "ApiKeySummarySerializer",
    "AttentionItemSerializer",
    "CompanyIntegrationCreateSerializer",
    "CompanyIntegrationSerializer",
    "CompanyIntegrationUpdateSerializer",
    "DeliveryDayPointSerializer",
    "DeliverySummarySerializer",
    "IntegrationOverviewSerializer",
    "ProviderDefinitionSerializer",
    "WebhookSummarySerializer",
]


# =============================================================================
# Ҷамъбаст
# =============================================================================
class ApiKeySummarySerializer(serializers.Serializer):
    total = serializers.IntegerField()
    active = serializers.IntegerField()
    revoked = serializers.IntegerField()
    #: Калидҳои ФАЪОЛ, ки дар 14 рӯзи оянда мӯҳлаташон мегузарад.
    expiring_soon = serializers.IntegerField()


class WebhookSummarySerializer(serializers.Serializer):
    total = serializers.IntegerField()
    active = serializers.IntegerField()
    paused = serializers.IntegerField()
    #: Хомӯшшуда бо қарори СИСТЕМА (20 нокомии пайдарпай) — ҳолати аз ҳама
    #: вазнин ва ҳамеша дар ``attention`` низ мебарояд.
    disabled_by_failures = serializers.IntegerField()


class DeliverySummarySerializer(serializers.Serializer):
    """``total`` ба ҷамъи чор майдони дигар баробар НЕСТ — ниг.
    ``services_overview._delivery_window`` (``dropped`` сутун надорад)."""

    total = serializers.IntegerField()
    succeeded = serializers.IntegerField()
    failed = serializers.IntegerField()
    #: ``pending`` + ``delivering``.
    pending = serializers.IntegerField()
    exhausted = serializers.IntegerField()


class DeliveryDayPointSerializer(serializers.Serializer):
    """Як сутуни диаграммаи 7-рӯза. ``failed`` = ``failed`` + ``exhausted``."""

    date = serializers.DateField()
    succeeded = serializers.IntegerField()
    failed = serializers.IntegerField()


class AttentionItemSerializer(serializers.Serializer):
    """Як мушкили АМАЛӢ бо объекти мушаххас.

    ``code`` устувор аст ва матни тарҷумаро frontend интихоб мекунад;
    ``context`` рақамҳои лозимаро мебарад (``days_left``,
    ``consecutive_failures``, ``attempt_count``).
    """

    code = serializers.CharField()
    severity = serializers.CharField()
    object_type = serializers.CharField()
    object_id = serializers.CharField()
    object_label = serializers.CharField()
    # ``SerializerMetaclass`` майдонҳои эълоншударо аз атрибутҳои синф БЕРУН
    # мекашад (``attrs.pop``) ва ба ``_declared_fields`` мемонад, бинобар ин
    # хосияти ``Field.context``-и DRF дар runtime дастнорас намемонад. mypy
    # ин рафтори метаклассро моделсозӣ намекунад — аз ин рӯ ignore-и нуқтавӣ.
    context = serializers.DictField()  # type: ignore[assignment]


class IntegrationOverviewSerializer(serializers.Serializer):
    """Ҷавоби ``GET /api/v1/integrations/overview/``."""

    api_keys = ApiKeySummarySerializer()
    webhooks = WebhookSummarySerializer()
    deliveries_24h = DeliverySummarySerializer()
    deliveries_7d = DeliveryDayPointSerializer(many=True)
    last_delivery_at = serializers.DateTimeField(allow_null=True)
    last_failure_at = serializers.DateTimeField(allow_null=True)
    attention = AttentionItemSerializer(many=True)
    #: Тирезаи ``deliveries_24h`` дар соат — то UI сарлавҳаро сахт нанависад.
    window_hours = serializers.IntegerField()
    generated_at = serializers.DateTimeField()


# =============================================================================
# Provider ва пайваст
# =============================================================================
class ProviderDefinitionSerializer(serializers.Serializer):
    """Каталоги provider-ҳо. Дар Phase 12 маҳз ДУ сатр — ниг. ``providers``."""

    code = serializers.CharField()
    name_key = serializers.CharField()
    description_key = serializers.CharField()
    kind = serializers.CharField()
    capabilities = serializers.ListField(child=serializers.CharField())
    is_demo = serializers.BooleanField()


class CompanyIntegrationSerializer(serializers.ModelSerializer):
    """Ҷавоби хониш.

    ``status`` ҲИСОБШУДА аст ва аз ``resolve_connection_state`` меояд;
    ``requested_status`` сатри базаро ошкоро нишон медиҳад. Ҳарду лозиманд:
    бе якум саҳифа «Пайваст»-и дурӯғ менавишт, бе дуюм соҳиб намефаҳмид, ки
    худаш чиро эълон карда буд.

    Контекст аз view ``integration_backing`` мегирад — натиҷаи ЯК даъвати
    ``backing_state`` (2 пурсиш) барои тамоми ҷавоб. Бе он ҳар сатр ду
    пурсиши худро мезад ва рӯйхат ба ``N+1``-и классикӣ табдил меёфт.
    """

    status = serializers.SerializerMethodField()
    status_reason = serializers.SerializerMethodField()
    #: Сатри ХУДИ база — бе ҳеҷ ҳисоб.
    requested_status = serializers.CharField(source="status", read_only=True)
    provider = serializers.SerializerMethodField()
    created_by_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = CompanyIntegration
        fields = [
            "id",
            "provider_code",
            "provider",
            "status",
            "status_reason",
            "requested_status",
            "connected_at",
            "last_sync_at",
            "settings",
            "is_demo",
            "created_by_id",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def _state(self, obj) -> dict:
        from .services_overview import resolve_connection_state

        backing = self.context.get("integration_backing") or {}
        return resolve_connection_state(obj, backing)

    def get_status(self, obj) -> str:
        return str(self._state(obj)["status"])

    def get_status_reason(self, obj) -> str:
        return str(self._state(obj)["reason"])

    @extend_schema_field(ProviderDefinitionSerializer(allow_null=True))
    def get_provider(self, obj):
        """Тавсифи provider аз реестр; ``null`` — коди аз реестр ҳазфшуда.

        Сатри база метавонад аз provider «дертар» зинда монад. Ҷавоби ``null``
        (ба ҷои истисно) қасдан аст: як сатри кӯҳна набояд тамоми рӯйхатро
        афтонад, ва ``status`` дар чунин ҳолат аллакай ``error`` мешавад.
        """
        definition = get_provider(obj.provider_code)
        if definition is None:
            return None
        return {
            "code": definition.code,
            "name_key": definition.name_key,
            "description_key": definition.description_key,
            "kind": definition.kind,
            "capabilities": list(definition.capabilities),
            "is_demo": definition.is_demo,
        }


class CompanyIntegrationCreateSerializer(serializers.Serializer):
    """Бадани ``POST /connections/``.

    ``provider_code`` бо ``ChoiceField`` маҳдуд НАМЕШАВАД — ниг. docstring-и
    модул: коди ношинос бояд ``422``-и қарордод гирад, на ``400``.

    ``status`` дар бадан НЕСТ: сохтани пайванд худаш маънои «пайваст мекунам»
    дорад ва имкони сохтани сатри фавран ``disconnected`` танҳо ҳолати
    бемаъно медод.
    """

    provider_code = serializers.CharField(max_length=64)
    settings = serializers.DictField(required=False)
    #: Ошкоро дар API мавҷуд аст, то ``seed_integrations`` ва QA сатри худро
    #: тамға зада тавонанд. Пешфарз ҳамеша ``False``.
    is_demo = serializers.BooleanField(required=False, default=False)


class CompanyIntegrationUpdateSerializer(serializers.Serializer):
    """Бадани ``PATCH`` — ``expected_version`` ҲАТМӢ.

    ``expected_version`` ин ҷо эълон намешавад: онро ``LockedVersionMixin`` аз
    ``request.data`` мехонад — ҳамон қарордоди ҳамаи моделҳои versioned.
    ``provider_code`` тағйирнопазир аст (ниг. ``update_connection``).
    """

    status = serializers.CharField(max_length=16, required=False)
    settings = serializers.DictField(required=False)
    last_sync_at = serializers.DateTimeField(required=False, allow_null=True)
