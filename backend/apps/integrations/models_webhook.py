"""Моделҳои webhook-и БЕРУНшаванда (Phase 12, §W1-B).

*** ДУ МОДЕЛ БО ДУ ХАЁТИ ТАМОМАН ГУНОГУН ***

``WebhookEndpoint`` — танзимот: чанд даҳ сатр дар як ширкат, кам тағйир
меёбад, versioned аст (``InventoryModel`` → ``row_version``), soft-delete
дорад ва ба audit меравад.

``WebhookDelivery`` — журнал: ҳазорҳо сатр дар як рӯз, ҳеҷ гоҳ таҳрир
намешавад ба ҷуз гузариши ҳолат, ва бо ``purge_webhook_deliveries`` тоза
мешавад. Он versioned НЕСТ ва набояд бошад: optimistic locking барои сатре, ки
танҳо worker менависад, ҳеҷ маъно надорад ва танҳо як ``UPDATE``-и иловагӣ
медод.

*** СИРР ***

``secret_encrypted`` — Fernet рӯи ``WEBHOOK_ENCRYPTION_KEY`` (ҳамон намунаи
``apps/authentication/crypto.py`` барои ``TOTP_ENCRYPTION_KEY``). Чаро
рамзгузорӣ, на hash мисли ``ApiKey``? Зеро мо сиррро ХОНДА бояд тавонем: имзо
дар ҳар таҳвил аз нав ҳисоб мешавад. Ин фарқи бунёдии «эътимодномаи ВОРИДшуда»
(hash кофист) ва «эътимодномаи БЕРУНшуда» (бояд кушода шавад) аст.

``secret_prefix`` 4 аломати аввали сирр аст ва ОШКОР мемонад — танҳо барои он,
ки одам дар UI бифаҳмад «ин ҳамон сиррест, ки ман дар .env гузоштам?». Чор
аломат аз 43 ҳеҷ энтропияи амалӣ намедиҳад.

*** ЧАРО ``UniqueConstraint(endpoint, event_id)`` ***

``event_id`` идентификатори ХУДИ рӯйдод аст (на таҳвил): як ``invoice.paid``
метавонад аз ду роҳ ба ``enqueue_event`` расад (сигнали домен + task-и
такрорӣ). Бе маҳдудият мизоҷ ҳамон рӯйдодро ду бор мегирифт — ва идемпотентии
тарафи ӯ ба ``X-BuildHub-Delivery`` такя карда наметавонад, зеро он барои ҳар
кӯшиш ЯГОНА аст. Маҳдудият дар БАЗА аст, на дар Python: ду worker-и ҳамзамон
санҷиши пешакиро ҳарду мегузаронданд.
"""

from __future__ import annotations

import uuid

from django.db import models

from apps.common.domain import InventoryModel
from apps.common.models import TenantOwnedModel

__all__ = [
    "WebhookDelivery",
    "WebhookDeliveryStatus",
    "WebhookEndpoint",
    "WebhookEndpointStatus",
]

#: Сарлавҳаҳое, ки мизоҷ дар ``headers_extra`` гузошта НАМЕТАВОНАД.
#:
#: 【ЧАРО МАҲЗ ИНҲО】``Authorization`` ва ``Cookie`` эътимоднома мебаранд. Агар
#: мизоҷ онҳоро таъин карда метавонист, як endpoint-и webhook ба воситаи
#: универсалии фиристодани эътимодномаи дилхоҳ аз IP-и СЕРВЕРИ мо ба хости
#: дилхоҳ табдил меёфт — яъне ҳамон SSRF, вале бо эътимоднома. Сарлавҳаҳои
#: ``X-BuildHub-*`` низ манъанд: онҳо имзоро мебаранд ва бознависии онҳо
#: тасдиқи мизоҷро мешикаст (ниг. ``signing.build_headers``).
FORBIDDEN_EXTRA_HEADERS: tuple[str, ...] = (
    "authorization",
    "cookie",
    "set-cookie",
    "proxy-authorization",
)


class WebhookEndpointStatus(models.TextChoices):
    """Се ҳолат; яке аз онҳо аз ҷониби СИСТЕМА гузошта мешавад.

    ``paused`` — қарори ОДАМ (соҳиб танзимотро тағйир медиҳад).
    ``disabled_by_failures`` — қарори СИСТЕМА пас аз 20 нокомии пайдарпай.
    Ҳолати сеюм бо ``paused`` як карда нашуд қасдан: UI бояд битавонад
    «шумо хомӯш кардед» ва «мо хомӯш кардем, зеро суроға мурда» -ро фарқ
    кунад, вагарна соҳиб ҳеҷ гоҳ намефаҳмид, ки чаро маълумот намеояд.
    """

    ACTIVE = "active", "Active"
    PAUSED = "paused", "Paused"
    DISABLED_BY_FAILURES = "disabled_by_failures", "Disabled by failures"


class WebhookDeliveryStatus(models.TextChoices):
    """Шаш ҳолат — ҳар яке ба саволи МУШАХХАСИ дастгирӣ ҷавоб медиҳад.

    ``pending`` — дар навбат. ``delivering`` — worker онро ҳозир қулф кардааст.
    ``succeeded`` — ``2xx``.
    ``failed`` — рад шуд ва ТАКРОР НАМЕШАВАД (``4xx``-и доимӣ, SSRF, redirect).
    ``exhausted`` — ҳамаи ``WEBHOOK_MAX_ATTEMPTS`` кӯшиш сарф шуд.
    ``dropped`` — endpoint пеш аз навбат хомӯш шуд.

    ``failed`` ва ``exhausted`` қасдан ҶУДОанд: якум камбудии ТАНЗИМОТ аст
    (401/404 — одам бояд дахолат кунад), дуюм камбудии ДАСТРАСӢ (сервер
    хомӯш буд). Бо як ҳолат панели дастгирӣ ин дуро фарқ карда наметавонист.
    """

    PENDING = "pending", "Pending"
    DELIVERING = "delivering", "Delivering"
    SUCCEEDED = "succeeded", "Succeeded"
    FAILED = "failed", "Failed"
    EXHAUSTED = "exhausted", "Exhausted"
    DROPPED = "dropped", "Dropped"

    @classmethod
    def terminal(cls) -> tuple[str, ...]:
        return (cls.SUCCEEDED, cls.FAILED, cls.EXHAUSTED, cls.DROPPED)


class WebhookEndpoint(InventoryModel):
    name = models.CharField(max_length=120)

    #: Суроғаи мизоҷ. ``URLField`` ҚАСДАН истифода НАМЕШАВАД: валидатори он
    #: ``file://``-ро рад мекунад, вале ``http://127.0.0.1``-ро мегузаронад ва
    #: бо ин «эҳсоси бардурӯғи бехатарӣ» медиҳад. Ягона дарвоза
    #: ``ssrf.validate_webhook_url`` аст ва он дар қабати сервис меистад.
    url = models.CharField(max_length=2048)

    #: Fernet-и сирри имзо. Сирри ХОМ дар ҳеҷ ҷо (база, log, audit, ҷавоби
    #: ``GET``) намемонад — танҳо дар ҷавоби ``POST`` ва ``rotate-secret``.
    secret_encrypted = models.TextField()
    #: 4 аломати аввали сирр — барои шинохти визуалӣ дар UI.
    secret_prefix = models.CharField(max_length=8, blank=True, default="")

    #: Рӯйхати кодҳои ``EVENT_CATALOG``. JSON аст, на M2M: каталог СОБИТ дар
    #: код аст (136 рӯйдод) ва ҷадвали алоҳида танҳо як JOIN дар роҳи ҳар
    #: рӯйдод медод, бе ҳеҷ фоидаи маълумотӣ.
    events = models.JSONField(default=list, blank=True)

    status = models.CharField(
        max_length=24,
        choices=WebhookEndpointStatus.choices,
        default=WebhookEndpointStatus.ACTIVE,
        db_index=True,
    )
    description = models.CharField(max_length=255, blank=True, default="")

    #: Сарлавҳаҳои иловагии мизоҷ (масалан ``X-Tenant``). Калидҳои
    #: ``FORBIDDEN_EXTRA_HEADERS`` дар қабати сервис рад мешаванд.
    headers_extra = models.JSONField(default=dict, blank=True)

    #: Ҳисобкунаки нокомии ПАЙДАРПАЙ (аз рӯи ТАҲВИЛ, на аз рӯи кӯшиш).
    #: Ҳар муваффақият онро ба сифр бармегардонад.
    consecutive_failures = models.PositiveIntegerField(default=0)
    disabled_at = models.DateTimeField(null=True, blank=True)
    last_success_at = models.DateTimeField(null=True, blank=True)
    last_failure_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "integrations_webhook_endpoint"
        ordering = ["-created_at"]
        indexes = [
            # Саҳифаи «Webhook-ҳо»-и ширкат бо филтри ҳолат.
            models.Index(fields=["company", "status"], name="ix_webhook_company_status"),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.status})"

    @property
    def is_active(self) -> bool:
        return self.status == WebhookEndpointStatus.ACTIVE and self.deleted_at is None

    def subscribes_to(self, event_code: str) -> bool:
        """Оби обуна ба ин код. Рӯйхати холӣ маънои «ҳеҷ чиз» дорад, на «ҳама».

        Ин интихоби ошкор аст: «холӣ = ҳама» доми классикист — endpoint-и
        нимтайёр якбора ҳамаи 136 рӯйдоди ширкатро ба суроғаи бегона мебурд.
        """
        return event_code in set(self.events or ())


class WebhookDelivery(TenantOwnedModel):
    endpoint = models.ForeignKey(
        WebhookEndpoint,
        on_delete=models.CASCADE,
        related_name="deliveries",
    )
    event_code = models.CharField(max_length=120, db_index=True)

    #: Идентификатори ХУДИ рӯйдод (на таҳвил) — ниг. docstring-и модул.
    event_id = models.UUIDField(default=uuid.uuid4, editable=False)

    #: Payload-и АЛЛАКАЙ тозашуда. Тозакунӣ дар ``services_webhook`` меравад,
    #: то дар база ҳеҷ гоҳ маълумоти ниқобношуда нанишинад.
    payload = models.JSONField(default=dict, blank=True)

    status = models.CharField(
        max_length=16,
        choices=WebhookDeliveryStatus.choices,
        default=WebhookDeliveryStatus.PENDING,
        db_index=True,
    )
    attempt_count = models.PositiveIntegerField(default=0)
    next_attempt_at = models.DateTimeField(null=True, blank=True)

    response_status = models.PositiveSmallIntegerField(null=True, blank=True)
    #: Максимум 1 КБ ва аз сирр филтршуда — ниг. ``http_client.sanitize_snippet``.
    response_snippet = models.TextField(blank=True, default="")
    error_message = models.CharField(max_length=500, blank=True, default="")
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    #: Таҳвиле, ки ин сатр такрори (replay) он аст.
    replay_of = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="replays",
    )

    class Meta:
        db_table = "integrations_webhook_delivery"
        ordering = ["-created_at"]
        constraints = [
            # Як рӯйдод — як навбат ба як endpoint. Ниг. docstring-и модул.
            models.UniqueConstraint(
                fields=["endpoint", "event_id"], name="uq_webhook_delivery_endpoint_event"
            ),
        ]
        indexes = [
            # ``sweep_webhook_retries``: навбати такрори ин ширкат.
            models.Index(
                fields=["company", "endpoint", "status", "next_attempt_at"],
                name="ix_webhook_delivery_retry",
            ),
            # Саҳифаи «Журнали таҳвил» бо филтри рӯйдод.
            models.Index(
                fields=["company", "event_code", "created_at"],
                name="ix_webhook_delivery_event",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.event_code} -> {self.endpoint_id} ({self.status})"

    @property
    def is_terminal(self) -> bool:
        return self.status in WebhookDeliveryStatus.terminal()
