"""Serializer-ҳои саҳифаи «Амалиёт»-и платформа (Phase 17.6).

*** ЧАРО ҲАР МАЙДОН ДАСТӢ ЭЪЛОН МЕШАВАД ***

Ҳамон сабаби ``serializers_platform_billing``: сатрҳо аз сервис ҳамчун
``dict`` меоянд ва ``ModelSerializer`` ин ҷо хатарнок аст. ``WebhookDelivery``
майдони ``payload`` ва ``response_snippet`` дорад, ``Notification`` бошад
``title``/``body``/``data`` — маҳз он чи ба панели cross-tenant НАБОЯД
барояд. ``fields = "__all__"`` рӯзе ҳамаашро мебаровард ва ҳеҷ кас инро дар
review намедид. Рӯйхати ошкори майдон ин доми PII-ро мебандад.

Ҳар синф префикси ``Platform`` дорад — талаботи ``drf-spectacular``
(компонент аз номи синф сохта мешавад).
"""

from __future__ import annotations

from rest_framework import serializers

__all__ = [
    "PlatformAttentionFeedSerializer",
    "PlatformAttentionRowSerializer",
    "PlatformHealthCheckSerializer",
    "PlatformHealthSerializer",
    "PlatformNotificationDeliveryRowSerializer",
    "PlatformOperationsSummarySerializer",
    "PlatformTaskFailureResolveSerializer",
    "PlatformTaskFailureRowSerializer",
    "PlatformWebhookDeliveryRowSerializer",
]


class PlatformAttentionRowSerializer(serializers.Serializer):
    """Як сатри «диққат талаб мекунад» — ҳамон сохтори ``services_overview``.

    ``context`` ``DictField``-и озод аст ва ин қасдан: ҳар код маълумоти
    худро мегузорад (``consecutive_failures``, ``attempt_count``,
    ``days_left``). Схемаи сахт ин ҷо маънои се синфи serializer барои се
    коди феҳрист мебуд — ва ҳар коди нав тағйири схема талаб мекард.
    """

    code = serializers.CharField(read_only=True)
    severity = serializers.CharField(read_only=True)
    object_type = serializers.CharField(read_only=True)
    object_id = serializers.CharField(read_only=True)
    object_label = serializers.CharField(read_only=True, allow_blank=True)
    # ``type: ignore`` қасдан ва бехатар: ``SerializerMetaclass._get_declared_fields``
    # ҳар майдони эълоншударо аз namespace-и синф БЕРУН мекунад
    # (``attrs.pop(field_name)``), бинобар ин ``Field.context``-и меросӣ дар
    # runtime дар ҷои худ мемонад ва ``serializer.context`` кор мекунад.
    # mypy metaclass-ро намедонад ва инро ҳамчун пӯшонидани атрибут мехонад.
    # Номи майдон бояд маҳз ``context`` монад: он қарордоди
    # ``services_overview.attention_rows`` аст.
    context = serializers.DictField(read_only=True)  # type: ignore[assignment]
    company_id = serializers.CharField(read_only=True)
    company_name = serializers.CharField(read_only=True, allow_blank=True)


class PlatformAttentionFeedSerializer(serializers.Serializer):
    """``row_limit_per_code`` қасдан дар ҷавоб аст.

    Феҳрист барои ҲАР код то ``ATTENTION_FEED_LIMIT`` сатр мегирад. Бе ин
    рақам мизоҷ «20 мушкил» -ро ҳамчун «ҳамагӣ 20 мушкил» мехонд, дар ҳоле
    ки шояд садто бошад. ``total`` шумораи сатрҳои БАРГАРДОНИДАШУДА аст, на
    ҷамъи воқеӣ — ва ҳамин ҷо ошкоро гуфта мешавад.
    """

    items = PlatformAttentionRowSerializer(many=True, read_only=True)
    total = serializers.IntegerField(read_only=True)
    by_severity = serializers.DictField(child=serializers.IntegerField(), read_only=True)
    window_hours = serializers.IntegerField(read_only=True)
    row_limit_per_code = serializers.IntegerField(read_only=True)
    generated_at = serializers.DateTimeField(read_only=True)


class PlatformWebhookDeliveryRowSerializer(serializers.Serializer):
    """Сатри таҳвили webhook.

    ``payload`` ва ``response_snippet`` ОШКОРО НЕСТАНД: аввалӣ маълумоти
    худи муштарӣ, дуюмӣ ҷавоби сервери ӯ. ``error_message`` то 200 нишона
    бурида мешавад (``services_operations.ERROR_TEXT_LIMIT``).
    """

    id = serializers.UUIDField(read_only=True)
    company_id = serializers.UUIDField(read_only=True)
    company_name = serializers.CharField(read_only=True, allow_blank=True)
    endpoint_id = serializers.UUIDField(read_only=True, allow_null=True)
    endpoint_name = serializers.CharField(read_only=True, allow_blank=True)
    event_code = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    attempt_count = serializers.IntegerField(read_only=True)
    response_status = serializers.IntegerField(read_only=True, allow_null=True)
    error_message = serializers.CharField(read_only=True, allow_blank=True)
    duration_ms = serializers.IntegerField(read_only=True, allow_null=True)
    next_attempt_at = serializers.DateTimeField(read_only=True, allow_null=True)
    completed_at = serializers.DateTimeField(read_only=True, allow_null=True)
    created_at = serializers.DateTimeField(read_only=True)


class PlatformNotificationDeliveryRowSerializer(serializers.Serializer):
    """Сатри кӯшиши таҳвили огоҳинома.

    ``title``/``body``/``data``-и огоҳинома ва почтаи гиранда ОШКОРО
    НЕСТАНД. ``notification_type`` коди СИСТЕМА аст (``invoice_issued`` ва
    ғ.) ва бе он оператор намефаҳмид, кадом ҷараён шикастааст.
    """

    id = serializers.UUIDField(read_only=True)
    company_id = serializers.UUIDField(read_only=True, allow_null=True)
    company_name = serializers.CharField(read_only=True, allow_blank=True)
    notification_id = serializers.UUIDField(read_only=True)
    notification_type = serializers.CharField(read_only=True, allow_blank=True)
    recipient_id = serializers.UUIDField(read_only=True, allow_null=True)
    channel = serializers.CharField(read_only=True)
    provider = serializers.CharField(read_only=True, allow_blank=True)
    status = serializers.CharField(read_only=True)
    attempt = serializers.IntegerField(read_only=True)
    error_code = serializers.CharField(read_only=True, allow_blank=True)
    scheduled_for = serializers.DateTimeField(read_only=True, allow_null=True)
    sent_at = serializers.DateTimeField(read_only=True, allow_null=True)
    failed_at = serializers.DateTimeField(read_only=True, allow_null=True)
    created_at = serializers.DateTimeField(read_only=True)


class PlatformTaskFailureRowSerializer(serializers.Serializer):
    """Сатри реестри нокомии вазифа — ҶАМЪбаст, на як иҷрои алоҳида.

    ``occurrences`` шумораи такрори ҲАМОН ҷуфти (вазифа, синфи истисно) аст.
    ``last_task_id`` барои ҷустуҷӯи ҳамон иҷро дар логи сервер меравад:
    traceback дар база нест ва ҳамин ID роҳи расидан ба он аст.
    """

    id = serializers.UUIDField(read_only=True)
    task_name = serializers.CharField(read_only=True)
    queue = serializers.CharField(read_only=True, allow_blank=True)
    exception_class = serializers.CharField(read_only=True)
    exception_message = serializers.CharField(read_only=True, allow_blank=True)
    last_task_id = serializers.CharField(read_only=True, allow_blank=True)
    occurrences = serializers.IntegerField(read_only=True)
    first_seen_at = serializers.DateTimeField(read_only=True)
    last_seen_at = serializers.DateTimeField(read_only=True)
    resolved_at = serializers.DateTimeField(read_only=True, allow_null=True)
    resolved_by_id = serializers.UUIDField(read_only=True, allow_null=True)
    resolve_note = serializers.CharField(read_only=True, allow_blank=True)


class PlatformTaskFailureResolveSerializer(serializers.Serializer):
    """Қайд «дидам ва ҳал кардам». Эзоҳ ихтиёрист.

    Сабаб дар ин ҷо ҲАТМӢ НЕСТ (баръакси боздоштани ширкат): ин амал ба
    муштарӣ ҳеҷ таъсир надорад ва талаби матни ҳатмӣ операторро ба навиштани
    «ok» водор мекард — журнали пур аз калимаи бемаъно аз журнали холӣ
    бадтар аст.
    """

    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class PlatformOperationsSummarySerializer(serializers.Serializer):
    """Ҷамъбасти саҳифа. Таърифи ҳар рақам дар ``operations_summary``."""

    window_hours = serializers.IntegerField(read_only=True)
    webhook_endpoints_total = serializers.IntegerField(read_only=True)
    webhook_endpoints_disabled = serializers.IntegerField(read_only=True)
    webhook_endpoints_paused = serializers.IntegerField(read_only=True)
    webhook_deliveries_total = serializers.IntegerField(read_only=True)
    webhook_deliveries_succeeded = serializers.IntegerField(read_only=True)
    webhook_deliveries_failed = serializers.IntegerField(read_only=True)
    webhook_deliveries_exhausted = serializers.IntegerField(read_only=True)
    notification_attempts_total = serializers.IntegerField(read_only=True)
    notification_attempts_sent = serializers.IntegerField(read_only=True)
    notification_attempts_failed = serializers.IntegerField(read_only=True)
    notification_attempts_deferred = serializers.IntegerField(read_only=True)
    task_failures_open = serializers.IntegerField(read_only=True)
    task_failures_resolved = serializers.IntegerField(read_only=True)
    api_keys_expiring_soon = serializers.IntegerField(read_only=True)
    api_key_expiry_window_days = serializers.IntegerField(read_only=True)
    generated_at = serializers.DateTimeField(read_only=True)


class PlatformHealthCheckSerializer(serializers.Serializer):
    """Натиҷаи ЯК ченкунӣ.

    ``detail`` матни ошкори маънои ченкунӣ аст ва ҳатман хонда мешавад:
    ``ok=True`` барои анбор метавонад маънои «backend маҳаллӣ аст ва ҳеҷ
    ченкунии шабакавӣ иҷро нашуд»-ро дошта бошад.
    """

    ok = serializers.BooleanField(read_only=True)
    detail = serializers.CharField(read_only=True, allow_blank=True)
    latency_ms = serializers.FloatField(read_only=True)
    worker_count = serializers.IntegerField(read_only=True, required=False)
    workers = serializers.ListField(child=serializers.CharField(), read_only=True, required=False)
    timeout_seconds = serializers.FloatField(read_only=True, required=False)


class PlatformHealthSerializer(serializers.Serializer):
    """``GET /platform/operations/health/`` — ченкунии ЗИНДА, на кэш.

    ``degraded`` рӯйхати номи ченкуниҳои ноком аст — то UI бе гаштан аз рӯи
    ``checks`` фавран сарлавҳа нависад.
    """

    status = serializers.CharField(read_only=True)
    checks = serializers.DictField(child=PlatformHealthCheckSerializer(), read_only=True)
    degraded = serializers.ListField(child=serializers.CharField(), read_only=True)
    checked_at = serializers.DateTimeField(read_only=True)
