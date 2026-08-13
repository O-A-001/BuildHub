"""Serializer-ҳои webhook (Phase 12, §W1-B).

*** ҲАМОН ҚАРОРДОДИ ``serializers_api_key``: ДУ SERIALIZER-и ҶАВОБ ***

``WebhookEndpointSerializer`` майдони ``secret`` УМУМАН надорад — на ҳамчун
``None``, на ҳамчун сатри холӣ. Майдоне, ки «баъзан пур мешавад», рӯзе бо як
``if``-и хатогӣ дар ``list`` ҳам пур мешуд. ``WebhookEndpointCreatedSerializer``
ягона роҳи баровардани сирри хом аст ва танҳо дар ду ҷавоб истифода мешавад:
``POST /webhooks/`` ва ``POST /webhooks/{id}/rotate-secret/``.

*** ЧАРО ВАЛИДАТСИЯИ БИЗНЕС ИН ҶО НЕСТ ***

``url``/``events``/``headers_extra`` дар ``services_webhook`` санҷида мешаванд.
Сабаб дар docstring-и ҳамон модул: serializer роҳи ЯГОНАИ расидан ба модел
нест. Ин ҷо танҳо шакл (навъ, дарозӣ, ҳатмӣ будан) месанҷад.
"""

from __future__ import annotations

from rest_framework import serializers

from .event_catalog import EVENT_CATALOG
from .models_webhook import WebhookDelivery, WebhookEndpoint

__all__ = [
    "EventDefinitionSerializer",
    "WebhookDeliverySerializer",
    "WebhookEndpointCreateSerializer",
    "WebhookEndpointCreatedSerializer",
    "WebhookEndpointSerializer",
    "WebhookEndpointUpdateSerializer",
    "event_catalog_payload",
]


class EventDefinitionSerializer(serializers.Serializer):
    """Каталоги рӯйдодҳо барои UI-и обуна."""

    code = serializers.CharField()
    domain = serializers.CharField()
    name_key = serializers.CharField()
    description_key = serializers.CharField()


class WebhookEndpointSerializer(serializers.ModelSerializer):
    """Ҷавоби ХОНИШ — сирр ин ҷо вуҷуд надорад ва ҳеҷ гоҳ нахоҳад дошт."""

    created_by_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = WebhookEndpoint
        fields = [
            "id",
            "name",
            "url",
            "secret_prefix",
            "events",
            "status",
            "description",
            "headers_extra",
            "consecutive_failures",
            "disabled_at",
            "last_success_at",
            "last_failure_at",
            "created_by_id",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class WebhookEndpointCreatedSerializer(WebhookEndpointSerializer):
    """Ҷавоби СОХТАН/РОТАТСИЯ — ягона ҷои баромадани сирри хом.

    ``secret`` майдони ҳисобшаванда аст ва аз ``context["raw_secret"]`` меояд,
    на аз модел: дар модел чунин майдон вуҷуд надорад, бинобар ин ҳеҷ роҳи
    тасодуфан баровардани он аз ҷои дигар нест.
    """

    secret = serializers.SerializerMethodField()

    class Meta(WebhookEndpointSerializer.Meta):
        fields = [*WebhookEndpointSerializer.Meta.fields, "secret"]
        read_only_fields = fields

    def get_secret(self, obj) -> str:
        return str(self.context.get("raw_secret") or "")


class WebhookEndpointCreateSerializer(serializers.Serializer):
    """Бадани ``POST /webhooks/``.

    ``events`` бо ``ChoiceField`` маҳдуд НАМЕШАВАД: он ``400 validation_error``
    медод, дар ҳоле ки қарордод барои коди ношинос ``422 webhook_event_unknown``
    талаб мекунад. Санҷиш дар ``services_webhook.validate_events`` мемонад.
    """

    name = serializers.CharField(max_length=120)
    url = serializers.CharField(max_length=2048)
    events = serializers.ListField(child=serializers.CharField(), allow_empty=False)
    description = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    headers_extra = serializers.DictField(
        child=serializers.CharField(allow_blank=True), required=False, default=dict
    )


class WebhookEndpointUpdateSerializer(serializers.Serializer):
    """Бадани ``PATCH`` — ҳамаи майдонҳо ихтиёрӣ, ``expected_version`` ҲАТМӢ.

    ``expected_version`` ин ҷо эълон намешавад: онро ``LockedVersionMixin`` аз
    ``request.data`` мехонад ва набудани он 400-и ``expected_version_required``
    медиҳад — ҳамон қарордоди ҳамаи моделҳои versioned.
    """

    name = serializers.CharField(max_length=120, required=False)
    url = serializers.CharField(max_length=2048, required=False)
    events = serializers.ListField(child=serializers.CharField(), required=False, allow_empty=False)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    headers_extra = serializers.DictField(
        child=serializers.CharField(allow_blank=True), required=False
    )
    status = serializers.CharField(max_length=24, required=False)


class WebhookDeliverySerializer(serializers.ModelSerializer):
    """Журнали таҳвил.

    ``payload`` дохил мешавад, вале он АЛЛАКАЙ бо ``safe_json`` ниқоб шудааст
    (ниг. ``services_webhook._clean_payload``) — иҷозати ``view_deliveries``
    хатари ПАСТ дорад ва набояд ба маълумоти хом бирасад.
    """

    endpoint_id = serializers.UUIDField(read_only=True)
    replay_of_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = WebhookDelivery
        fields = [
            "id",
            "endpoint_id",
            "event_code",
            "event_id",
            "payload",
            "status",
            "attempt_count",
            "next_attempt_at",
            "response_status",
            "response_snippet",
            "error_message",
            "duration_ms",
            "replay_of_id",
            "created_at",
            "completed_at",
        ]
        read_only_fields = fields


def event_catalog_payload() -> list[dict]:
    """Каталоги 136 рӯйдод ҳамчун рӯйхати dict (тартиби алифбоӣ барои UI)."""
    return [
        {
            "code": definition.code,
            "domain": definition.domain,
            "name_key": definition.name_key,
            "description_key": definition.description_key,
        }
        for _code, definition in sorted(EVENT_CATALOG.items())
    ]
