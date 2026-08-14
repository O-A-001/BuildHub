"""Муҳаррики таҳвили webhook: кӯшиш, такрор, хомӯшкунӣ, тозакунӣ (§W1-B).

*** СЕ TASK ВА ЧАРО МАҲЗ СЕ ***

* ``deliver_webhook`` — як кӯшиши таҳвил. Дар навбати ``webhooks``, зеро он
  ягона кори мост, ки ба шабакаи БЕГОНА мебарояд ва бо timeout чен мешавад.
* ``sweep_webhook_retries`` — ҳар 5 дақиқа сатрҳои «вақташон расида»-ро аз нав
  мепартояд. **Ин мудофиаи дуюм аст, на ҷадвали асосӣ.** Ҷадвали асосӣ
  ``countdown``-и худи Celery мебошад; вале ``countdown`` дар БРОКЕР зиндагӣ
  мекунад, ва restart-и Redis (ё ``acks_late`` + куштани worker) метавонад
  паёмро гум кунад. Ҳолати ҲАҚИҚӢ дар база (``next_attempt_at``) аст ва sweep
  маҳз аз он мехонад. Бе он таҳвили гумшуда абадӣ дар ``pending`` мемонд.
* ``purge_webhook_deliveries`` — журнал зуд мерӯяд (як ширкат бо 10 endpoint ва
  100 рӯйдод дар як рӯз = 1000 сатр/рӯз). Бе тозакунӣ ин ҷадвал дар як сол ба
  калонтарин ҷадвали база табдил меёфт.

*** ЧАРО ТАКРОР БА CELERY-и АВТОМАТӢ (``autoretry_for``) ВОГУЗОР НАШУД ***

``autoretry_for`` танҳо ба ИСТИСНО вокуниш мекунад. Ҳолати аз ҳама зуд-зуд —
``500`` бе истисно — барои он ноаён аст. Илова бар ин ҷадвали такрор бояд дар
БАЗА бошад (``next_attempt_at``), вагарна sweep кор карда наметавонист ва UI
«кӯшиши оянда кай?»-ро нишон дода наметавонист.

*** МАТРИТСАИ ҚАРОР ***

    2xx                       -> succeeded (ҳисобкунаки нокомӣ = 0)
    429                       -> retry, ``Retry-After`` эҳтиром мешавад
    408                       -> retry (timeout-и худи мизоҷ — гузаранда)
    дигар 4xx                 -> failed ФАВРАН, БЕ такрор
    3xx (redirect)            -> failed ФАВРАН (роҳи гузаштан аз SSRF)
    SSRF/URL                  -> failed ФАВРАН
    5xx / хатои шабака        -> retry
    кӯшишҳо тамом шуданд      -> exhausted

``4xx`` чаро бе такрор? ``400`` (payload-и нофаҳмо), ``401``/``403`` (сирри
нодуруст), ``404`` (роҳ иваз шуд), ``410`` — ҳеҷ кадоме бо такрор ислоҳ
намешавад. Такрори онҳо танҳо 5 маротиба ба сервери мизоҷ мезад ва endpoint-и
солимро зудтар ба ``disabled_by_failures`` мебурд.

*** ЧАРО JITTER ***

Ҳамаи таҳвилҳои як ҳодиса (масалан қатъии сервери мизоҷ) дар як лаҳза ноком
мешаванд ва бе jitter ҳамаашон дар як сония баргашта, ҳамон серверро дубора
мезананд (thundering herd). Jitter то ±20% пароканда мекунад.
"""

from __future__ import annotations

import datetime as dt
import json
import logging
import random
from typing import Any, Final

from celery import shared_task
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.common import exceptions as err

from . import services_webhook as services
from .http_client import post_webhook
from .models_webhook import (
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from .signing import build_headers

log = logging.getLogger("buildhub.integrations.webhook")

__all__ = [
    "BACKOFF_SCHEDULE",
    "DISABLE_AFTER_FAILURES",
    "deliver_webhook",
    "next_delay_seconds",
    "purge_webhook_deliveries",
    "sweep_webhook_retries",
]

#: Фосилаи такрор пас аз кӯшиши 1, 2, 3, 4 (сония): 1д, 5д, 30д, 2с, 6с.
#: Ҷамъан ~8.5 соат — тирезаи кофӣ барои қатъии шабонаи сервери мизоҷ ва дар
#: айни ҳол на он қадар дароз, ки рӯйдод маънои худро гум кунад.
BACKOFF_SCHEDULE: Final[tuple[int, ...]] = (60, 300, 1800, 7200, 21600)

#: ±20% пароканда — ниг. docstring-и модул.
JITTER_RATIO: Final = 0.2

#: Пас аз чанд нокомии ПАЙДАРПАЙ endpoint худкор хомӯш мешавад.
#:
#: 【ЧАРО 20】Ин тақрибан як шабонарӯзи қатъии пурра аст. Камтар — ва як
#: хидматрасонии нақшавии мизоҷ endpoint-и солимро мекушт; бештар — ва мо
#: моҳҳо ба суроғаи мурда мезадем.
DISABLE_AFTER_FAILURES: Final = 20

#: Пешфарзи нигоҳдории журнали таҳвил (рӯз).
DEFAULT_RETENTION_DAYS: Final = 30

#: Кодҳои ``4xx``, ки ГУЗАРАНДАанд ва такрор мехоҳанд.
RETRYABLE_CLIENT_CODES: Final[frozenset[int]] = frozenset({408, 429})

#: Сабабҳои радди SSRF, ки ГУЗАРАНДАанд.
#:
#: Ҳамаи сабабҳои дигар (``private_ip``, ``loopback``, ``link_local``,
#: ``scheme``, ``port``, ``userinfo``, ``redirect``, ``reserved``…) ҳақиқати
#: УСТУВОРи худи URL мебошанд — такрор танҳо ҳамон ҷавобро мегирад. Ҳалли ном
#: ягона қадамест, ки аз ҳолати ЛАҲЗАВИИ шабака вобаста аст.
TRANSIENT_SSRF_REASONS: Final[frozenset[str]] = frozenset({"dns_failed"})

#: Ҳадди ``Retry-After``-и мизоҷ (сония). Сервери носоз метавонад
#: ``Retry-After: 86400`` диҳад ва таҳвилро як шабонарӯз дар навбат нигоҳ
#: дорад — навбат ҷадвали МО-ст, на ӯ.
MAX_RETRY_AFTER: Final = 3600


def _max_attempts() -> int:
    return max(1, int(getattr(settings, "WEBHOOK_MAX_ATTEMPTS", 5)))


def next_delay_seconds(attempt: int, *, retry_after: int | None = None) -> int:
    """Фосила то кӯшиши навбатӣ пас аз кӯшиши ``attempt`` (аз 1 сар мешавад).

    ``retry_after``-и мизоҷ бартарӣ дорад (ин қарордоди HTTP аст), вале бо
    ``MAX_RETRY_AFTER`` маҳдуд мешавад ва jitter намегирад: сервер сонияи
    аниқро талаб кардааст.
    """
    if retry_after is not None and retry_after > 0:
        return min(int(retry_after), MAX_RETRY_AFTER)
    index = min(max(attempt, 1), len(BACKOFF_SCHEDULE)) - 1
    base = BACKOFF_SCHEDULE[index]
    jitter = random.uniform(-JITTER_RATIO, JITTER_RATIO)  # на криптография: пароканда, не сирр
    return max(1, int(base * (1 + jitter)))


def _lock(delivery_id: Any) -> WebhookDelivery | None:
    """Сатрро қулф мекунад ва танҳо агар он воқеан кор талаб кунад бармегардонад.

    ``.order_by()``-и ХОЛӢ ҳатмист: ``Meta.ordering`` аз рӯи ``-created_at``
    аст, вале ҳамон доми Phase 5 (``FOR UPDATE`` рӯи тарафи nullable-и OUTER
    JOIN) ҳангоми иловашавии ``select_related`` фавран бармегардад. Ниг.
    ``apps/common/versioning.lock_and_check``.
    """
    delivery = (
        WebhookDelivery.all_objects.order_by().select_for_update().filter(pk=delivery_id).first()
    )
    if delivery is None:
        return None
    if delivery.status not in (WebhookDeliveryStatus.PENDING, WebhookDeliveryStatus.DELIVERING):
        # Аллакай ниҳоӣ — такрори task (Celery ҳадди ақал як бор кафолат
        # медиҳад) набояд ҳамон рӯйдодро дубора фиристад.
        return None
    return delivery


def _finish(
    delivery: WebhookDelivery,
    *,
    status: str,
    response_status: int | None = None,
    snippet: str = "",
    error: str = "",
    duration_ms: int | None = None,
) -> None:
    delivery.status = status
    delivery.response_status = response_status
    delivery.response_snippet = snippet
    delivery.error_message = (error or "")[:500]
    delivery.duration_ms = duration_ms
    delivery.next_attempt_at = None
    delivery.completed_at = timezone.now()
    delivery.save(
        update_fields=[
            "status",
            "response_status",
            "response_snippet",
            "error_message",
            "duration_ms",
            "next_attempt_at",
            "completed_at",
            "attempt_count",
            "updated_at",
        ]
    )


def _record_success(endpoint: WebhookEndpoint) -> None:
    endpoint.consecutive_failures = 0
    endpoint.last_success_at = timezone.now()
    endpoint.save(update_fields=["consecutive_failures", "last_success_at", "updated_at"])


def _record_failure(endpoint: WebhookEndpoint) -> bool:
    """Ҳисобкунакро зиёд мекунад; ``True`` агар endpoint хомӯш шуда бошад.

    Ҳисобкунак аз рӯи ТАҲВИЛ-и ниҳоӣ меафзояд, на аз рӯи ҳар кӯшиш: вагарна як
    таҳвили 5-кӯшиша чоряки роҳи хомӯшшавиро мегузашт ва endpoint пас аз ҳамагӣ
    чор рӯйдоди нокоми як қатъии кӯтоҳ хомӯш мешуд.
    """
    endpoint.consecutive_failures = (endpoint.consecutive_failures or 0) + 1
    endpoint.last_failure_at = timezone.now()
    fields = ["consecutive_failures", "last_failure_at", "updated_at"]
    disabled = False
    if (
        endpoint.consecutive_failures >= DISABLE_AFTER_FAILURES
        and endpoint.status == WebhookEndpointStatus.ACTIVE
    ):
        endpoint.status = WebhookEndpointStatus.DISABLED_BY_FAILURES
        endpoint.disabled_at = timezone.now()
        fields += ["status", "disabled_at"]
        disabled = True
    endpoint.save(update_fields=fields)
    if disabled:
        _notify_disabled(endpoint)
    return disabled


def _notify_disabled(endpoint: WebhookEndpoint) -> None:
    """Огоҳиномаи дохилӣ ба дорандагони ``integration.manage_webhooks``.

    Framework-и нав сохта НАМЕШАВАД: ``apps/notifications`` ва
    ``permission_holder_ids``-и Phase 6 reuse мешаванд. Хатои қабати огоҳинома
    таҳвилро НАМЕАФТОНАД — endpoint аллакай хомӯш шудааст ва ҳолати база
    дурустест.
    """
    try:
        from apps.accounts.models import User
        from apps.notifications.services import notify
        from apps.procurement.notifications import permission_holder_ids

        holders = permission_holder_ids(endpoint.company_id, "integration.manage_webhooks")
        for user in User.objects.filter(pk__in=holders):
            notify(
                company=endpoint.company,
                recipient=user,
                type="integration.webhook_disabled",
                title="Webhook аз сабаби нокомиҳои пайдарпай хомӯш шуд",
                # ``body`` холист — ҳамон қарордоди Phase 5–11: суроға ва
                # ҷузъиёт танҳо аз REST-и муҳофизатшуда гирифта мешаванд.
                body="",
                data={
                    "endpoint_id": str(endpoint.pk),
                    "consecutive_failures": endpoint.consecutive_failures,
                },
            )
    except Exception:  # pragma: no cover — қабати огоҳинома
        log.warning("webhook_disable_notify_failed", extra={"endpoint_id": str(endpoint.pk)})


def _retry_or_exhaust(
    delivery: WebhookDelivery,
    endpoint: WebhookEndpoint,
    *,
    response_status: int | None,
    snippet: str,
    error: str,
    duration_ms: int | None,
    retry_after: int | None,
) -> None:
    if delivery.attempt_count >= _max_attempts():
        _finish(
            delivery,
            status=WebhookDeliveryStatus.EXHAUSTED,
            response_status=response_status,
            snippet=snippet,
            error=error,
            duration_ms=duration_ms,
        )
        _record_failure(endpoint)
        return

    delay = next_delay_seconds(delivery.attempt_count, retry_after=retry_after)
    delivery.status = WebhookDeliveryStatus.PENDING
    delivery.response_status = response_status
    delivery.response_snippet = snippet
    delivery.error_message = (error or "")[:500]
    delivery.duration_ms = duration_ms
    delivery.next_attempt_at = timezone.now() + dt.timedelta(seconds=delay)
    delivery.save(
        update_fields=[
            "status",
            "response_status",
            "response_snippet",
            "error_message",
            "duration_ms",
            "next_attempt_at",
            "attempt_count",
            "updated_at",
        ]
    )
    _enqueue_retry(delivery.pk, delay)


def _enqueue_retry(delivery_id: Any, delay: int) -> None:
    """Кӯшиши навбатиро мепартояд; нокомии брокер ба sweep вогузор мешавад."""
    try:
        deliver_webhook.apply_async(args=[str(delivery_id)], countdown=delay)
    except Exception:  # pragma: no cover — брокер дастнорас
        log.warning("webhook_retry_enqueue_failed", extra={"delivery_id": str(delivery_id)})


@shared_task(
    name="apps.integrations.tasks_webhook.deliver_webhook",
    queue="webhooks",
    acks_late=True,
)
def deliver_webhook(delivery_id: str) -> dict[str, Any]:
    """Як кӯшиши таҳвил. Ҳамеша dict-и JSON-safe бармегардонад."""
    with transaction.atomic():
        delivery = _lock(delivery_id)
        if delivery is None:
            return {"delivery_id": str(delivery_id), "result": "skipped"}
        endpoint = WebhookEndpoint.all_objects.filter(pk=delivery.endpoint_id).first()
        if endpoint is None or endpoint.deleted_at is not None:
            _finish(delivery, status=WebhookDeliveryStatus.DROPPED, error="endpoint_missing")
            return {"delivery_id": str(delivery_id), "result": "dropped"}
        if endpoint.status != WebhookEndpointStatus.ACTIVE:
            # Endpoint байни навбат ва иҷро хомӯш шуд — сатр ``dropped``
            # мешавад, на ``failed``: он НОКОМ нашуд, балки бемаъно шуд.
            _finish(delivery, status=WebhookDeliveryStatus.DROPPED, error="endpoint_disabled")
            return {"delivery_id": str(delivery_id), "result": "dropped"}

        delivery.status = WebhookDeliveryStatus.DELIVERING
        delivery.attempt_count = (delivery.attempt_count or 0) + 1
        delivery.save(update_fields=["status", "attempt_count", "updated_at"])
        attempt = delivery.attempt_count

    # --- Дархости шабака БЕРУН аз транзаксия --------------------------------
    # Нигоҳ доштани қулфи сатр то 10 сонияи timeout маънои онро дошт, ки як
    # endpoint-и сустҷавоб пул-и пайвастҳои базаро банд мекунад.
    secret = services.decrypt_secret(endpoint.secret_encrypted)
    body = json.dumps(
        {
            "event": delivery.event_code,
            "delivery_id": str(delivery.pk),
            "event_id": str(delivery.event_id),
            "company_id": str(delivery.company_id),
            "occurred_at": (delivery.created_at or timezone.now()).isoformat(),
            "data": delivery.payload or {},
        },
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode("utf-8")
    headers = build_headers(
        secret=secret,
        event_code=delivery.event_code,
        delivery_id=str(delivery.pk),
        raw_body=body,
        extra=endpoint.headers_extra or {},
    )

    try:
        response = post_webhook(endpoint.url, body=body, headers=headers, secret=secret)
    except err.WebhookUrlForbidden as exc:
        # Суроға дар байни сабт ва таҳвил мамнӯъ шуд (DNS иваз шуд ё
        # танзимот сахттар гардид).
        reason = (exc.details or {}).get("reason", "forbidden")
        with transaction.atomic():
            fresh = _lock(delivery.pk)
            if fresh is None:
                _record_failure(endpoint)
                return {"delivery_id": str(delivery_id), "result": "failed", "reason": reason}
            fresh.attempt_count = attempt
            if reason in TRANSIENT_SSRF_REASONS:
                # *** ЧАРО ``dns_failed`` ДОИМӢ НЕСТ ***
                # Рад аз рӯи СИЁСАТ (IP-и хусусӣ, схема, порт, redirect)
                # ҳақиқати устувор аст ва такрор ҳеҷ гоҳ ёрӣ намедиҳад.
                # Нокомии ҲАЛЛИ ном тамоман чизи дигар аст: сервери DNS
                # барнагашт, шабакаи коргар лаҳзае қатъ шуд, домен ҳанӯз
                # паҳн нашудааст. Дар QA-и зинда маҳз ҳамин ҳолат рӯй дод ва
                # ҳар таҳвил пас аз ЯК кӯшиш абадӣ «ноком» мешуд — яъне як
                # қатъии кӯтоҳи DNS рӯйдодҳои ҳамаи мизоҷонро мепартофт.
                _retry_or_exhaust(
                    fresh,
                    endpoint,
                    response_status=None,
                    snippet="",
                    error=f"ssrf:{reason}",
                    duration_ms=None,
                    retry_after=None,
                )
                # ``_record_failure`` ин ҷо даъват НАМЕШАВАД: то ҳолати НИҲОӢ
                # endpoint солим ҳисоб мешавад (ҳамон қоидаи такрори ``5xx``),
                # ва ҳангоми хастан худи ``_retry_or_exhaust`` онро мезанад.
                result = fresh.status
            else:
                _finish(fresh, status=WebhookDeliveryStatus.FAILED, error=f"ssrf:{reason}")
                _record_failure(endpoint)
                result = "failed"
        return {"delivery_id": str(delivery_id), "result": result, "reason": f"ssrf:{reason}"}

    with transaction.atomic():
        fresh = (
            WebhookDelivery.all_objects.order_by()
            .select_for_update()
            .filter(pk=delivery.pk)
            .first()
        )
        if fresh is None:  # pragma: no cover — сатр ҳамзамон ҳазф шуд
            return {"delivery_id": str(delivery_id), "result": "vanished"}
        fresh.attempt_count = attempt
        endpoint.refresh_from_db()

        if response.ok:
            _finish(
                fresh,
                status=WebhookDeliveryStatus.SUCCEEDED,
                response_status=response.status_code,
                snippet=response.snippet,
                duration_ms=response.duration_ms,
            )
            _record_success(endpoint)
            return {
                "delivery_id": str(delivery_id),
                "result": "succeeded",
                "status": response.status_code,
            }

        status_code = response.status_code
        permanent = (
            status_code is not None
            and 300 <= status_code < 500
            and status_code not in RETRYABLE_CLIENT_CODES
        )
        if permanent:
            _finish(
                fresh,
                status=WebhookDeliveryStatus.FAILED,
                response_status=status_code,
                snippet=response.snippet,
                error=response.error or f"http_{status_code}",
                duration_ms=response.duration_ms,
            )
            _record_failure(endpoint)
            return {"delivery_id": str(delivery_id), "result": "failed", "status": status_code}

        _retry_or_exhaust(
            fresh,
            endpoint,
            response_status=status_code,
            snippet=response.snippet,
            error=response.error or (f"http_{status_code}" if status_code else "network_error"),
            duration_ms=response.duration_ms,
            retry_after=response.retry_after,
        )
        return {
            "delivery_id": str(delivery_id),
            "result": fresh.status,
            "attempt": attempt,
            "status": status_code,
        }


@shared_task(
    name="apps.integrations.tasks_webhook.sweep_webhook_retries",
    queue="webhooks",
)
def sweep_webhook_retries(limit: int | None = None) -> dict[str, int]:
    """Таҳвилҳои «вақташон расида»-ро аз нав мепартояд — мудофиаи дуюм.

    Ниг. docstring-и модул: ҳолати ҲАҚИҚӢ дар база аст, на дар брокер.
    ``limit`` як иҷроро маҳдуд мекунад, то sweep худаш ба тӯфони task табдил
    наёбад — боқимонда дар иҷрои навбатӣ (пас аз 5 дақиқа) мегирад.
    """
    batch = int(limit or 500)
    now = timezone.now()
    ids = list(
        WebhookDelivery.all_objects.filter(
            status=WebhookDeliveryStatus.PENDING,
            next_attempt_at__lte=now,
        )
        .order_by("next_attempt_at")
        .values_list("pk", flat=True)[:batch]
    )
    for delivery_id in ids:
        _enqueue_retry(delivery_id, 0)
    if ids:
        log.info("webhook_sweep", extra={"requeued": len(ids)})
    return {"requeued": len(ids)}


@shared_task(
    name="apps.integrations.tasks_webhook.purge_webhook_deliveries",
    queue="maintenance",
)
def purge_webhook_deliveries(days: int | None = None, batch_size: int = 1000) -> dict[str, Any]:
    """Сатрҳои НИҲОИИ кӯҳнаи журнали таҳвилро ҳазф мекунад.

    Танҳо ҳолатҳои НИҲОӢ ҳазф мешаванд: таҳвили ``pending``-и кӯҳна метавонад
    натиҷаи қатъии дуру дароз бошад ва ҳазфи он рӯйдоди мизоҷро БЕСАДО гум
    мекард. Ҳазф порча-порча меравад — ҳамон намунаи ``apps/audit/retention``:
    як ``DELETE``-и азим ҷадвалро дар PostgreSQL қулф мекард.
    """
    retention = int(
        days
        if days is not None
        else getattr(settings, "WEBHOOK_DELIVERY_RETENTION_DAYS", DEFAULT_RETENTION_DAYS)
    )
    if retention <= 0:
        return {"retention_days": retention, "deleted": 0, "reason": "invalid_retention_days"}

    cutoff = timezone.now() - dt.timedelta(days=retention)
    queryset = WebhookDelivery.all_objects.filter(
        status__in=list(WebhookDeliveryStatus.terminal()),
        created_at__lt=cutoff,
    )
    deleted = 0
    while True:
        ids = list(queryset.values_list("pk", flat=True)[:batch_size])
        if not ids:
            break
        removed, _ = WebhookDelivery.all_objects.filter(pk__in=ids).delete()
        deleted += removed
        if len(ids) < batch_size:
            break
    log.info("webhook_purge", extra={"deleted": deleted, "retention_days": retention})
    return {"retention_days": retention, "deleted": deleted, "cutoff": cutoff.isoformat()}
