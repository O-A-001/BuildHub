"""Амалиёти ПЛАТФОРМА — саломатии система дар миқёси ҳамаи муштариён (§17.6).

*** САВОЛЕ, КИ ИН МОДУЛ ҶАВОБ МЕДИҲАД ***

«Ҳозир дар система чӣ шикастааст ва он ба кадом муштарӣ дахл дорад?»
То ин мавҷ ҷавоб танҳо дар се ҷои ҷудо буд ва ҳеҷ кадоме cross-tenant набуд:
``/integrations/overview/`` (як ширкат), логи контейнер (вазифаҳои ноком) ва
``/health/ready/`` (танҳо база + кэш). Оператор маҷбур буд, ки ба ҳисоби ҳар
муштарӣ ворид шавад, то бифаҳмад webhook-и ӯ мурдааст.

*** ЧАРО ҲАМА ҶО ``all_objects`` ***

Ҳамон истиснои ошкори ``services_dashboard``/``services_platform_billing``:
ин апп ҚАСДАН cross-tenant аст ва ҳар queryset ``all_objects``-ро ОШКОРО
менависад, то дар review намоён бошад, ки филтри tenant НЕСТ. ``.alive()``
ҳамеша ҳаст.

*** ЧАРО МАНТИҚИ «диққат талаб мекунад» АЗ НАВ НАВИШТА НАШУД ***

``apps/integrations/services_overview.attention_rows`` ҳамон се ҳолатро
(``webhook_disabled_by_failures``, ``delivery_exhausted``,
``api_key_expiring_soon``) бо коди устувор, дараҷаи вазнинӣ ва ``object_id``
месозад. Нусхаи дуюм ҳатман рӯзе аз аслаш ҷудо мешуд: коди нав дар ҷадвали
tenant пайдо мешуд ва дар панели платформа не. Аз ин рӯ он функсия
queryset-и тайёрро мегирад ва ин ҷо ҳамон функсия бо queryset-и cross-tenant
даъват мешавад — мантиқ ЯКТОСТ.

*** ҚОИДАИ PII ***

Ин намуд аз болои ҳамаи муштариён меистад ва оператори платформа ҳуқуқи
дидани МАЗМУНи муштариро надорад. Аз ин рӯ ошкоро БЕРУН гузошта шудаанд:

* ``WebhookDelivery.payload`` ва ``response_snippet`` — дарунашон маълумоти
  худи муштарӣ ва ҷавоби сервери ӯст;
* ``Notification.title``/``body``/``data`` ва почтаи гиранда — мазмуни паём;
* аргументҳои вазифаи ноком (ниг. ``TaskFailure``).

Он чи ҲАСТ: шумора, ҳолат, коди хато, вақт ва ID-и объект. Маҳз ҳамин барои
қарори амалиётӣ кофист.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from django.db import transaction
from django.db.models import Count, Q, QuerySet
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.integrations.models_api_key import ApiKey, ApiKeyStatus
from apps.integrations.models_webhook import (
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from apps.integrations.services_overview import (
    ATTENTION_LIMIT,
    EXPIRING_SOON_DAYS,
    attention_rows,
)
from apps.notifications.models import DeliveryAttempt

from .models import TaskFailure
from .services_platform import AUDIT_SOURCE_PLATFORM

__all__ = [
    "ATTENTION_WINDOW_HOURS",
    "DELIVERY_WINDOW_HOURS",
    "attention_feed",
    "notification_delivery_queryset",
    "notification_delivery_rows",
    "operations_summary",
    "parse_window_hours",
    "resolve_task_failure",
    "task_failure_queryset",
    "task_failure_rows",
    "webhook_delivery_queryset",
    "webhook_delivery_rows",
]

#: Тирезаи «ҳозир» барои феҳристи диққат. 24 соат ҳамон қиматест, ки
#: ``services_overview.WINDOW_HOURS`` барои як ширкат истифода мебарад —
#: ду рақами гуногун дар ду панел оператори ҳамонро ба хатогӣ мебурданд.
ATTENTION_WINDOW_HOURS = 24

#: Тирезаи пешфарзи рӯйхати таҳвил (соат). Филтри ``hours`` онро иваз мекунад.
DELIVERY_WINDOW_HOURS = 24

#: Ҳадди боло барои ``hours`` — ``?hours=1000000`` сканкунии тамоми ҷадвалро
#: бе ҳеҷ фоида мехост.
MAX_WINDOW_HOURS = 24 * 30

#: Ҳадди сатрҳо дар ҳар коди феҳристи диққат (ба ҳар КОД, на ба ҷамъ).
ATTENTION_FEED_LIMIT = ATTENTION_LIMIT

#: Ҳолатҳои таҳвили webhook, ки НОКОМӢ ҳисоб мешаванд.
FAILED_DELIVERY_STATUSES: tuple[str, ...] = (
    WebhookDeliveryStatus.FAILED,
    WebhookDeliveryStatus.EXHAUSTED,
)

#: Дарозии максималии матни хатои сервери мизоҷ дар ҷавоб. Худи матн аз
#: сервери БЕГОНА меояд ва метавонад ҳар чиз бошад — бурида мешавад, вале
#: ``response_snippet`` (бадани ҷавоб) умуман дода намешавад.
ERROR_TEXT_LIMIT = 200


# =============================================================================
# Ёрирасонҳои филтр
# =============================================================================
def parse_window_hours(raw: Any, *, default: int = DELIVERY_WINDOW_HOURS) -> int:
    """``?hours=`` бо ҳадди боло ва fail-loud барои қимати нодуруст."""
    if raw is None or raw == "":
        return default
    try:
        hours = int(raw)
    except (TypeError, ValueError):
        raise err.ValidationError(
            "Параметри `hours` бояд адад бошад.",
            details=[{"field": "hours", "code": "invalid"}],
        ) from None
    if not (1 <= hours <= MAX_WINDOW_HOURS):
        raise err.ValidationError(
            f"Параметри `hours` бояд аз 1 то {MAX_WINDOW_HOURS} бошад.",
            details=[{"field": "hours", "code": "out_of_range"}],
        )
    return hours


def _as_bool(raw: Any) -> bool | None:
    if raw is None or raw == "":
        return None
    if isinstance(raw, bool):
        return raw
    return str(raw).strip().lower() in ("1", "true", "yes", "on")


def _validate_choice(value: str, allowed: tuple[str, ...], *, field: str) -> str:
    """Қимати ношинос РАД мешавад, на хомӯшона нодида гирифта.

    Филтри бесаробон хатари воқеӣ дорад: ``?status=faild`` (хатои имло)
    рӯйхати ПУРРАро бармегардонд ва оператор боварӣ ҳосил мекард, ки ҳамаи
    он сатрҳо ноком шудаанд.
    """
    if value not in allowed:
        raise err.ValidationError(
            f"Қимати `{field}` эътироф нашуд.",
            details=[{"field": field, "code": "invalid_choice", "allowed": list(allowed)}],
        )
    return value


# =============================================================================
# 1. Феҳристи «диққат талаб мекунад» — cross-tenant
# =============================================================================
def attention_feed(params: dict[str, Any] | None = None, *, moment=None) -> dict[str, Any]:
    """Ҳамон сохтори ``services_overview``, вале аз болои ҲАМАИ ширкатҳо.

    Ҳар сатр ду калиди иловагӣ дорад — ``company_id`` ва ``company_name`` —
    вагарна оператор мушкилро мебинад, вале намедонад, ки ба кӣ занг занад.

    Филтрҳо: ``severity`` (``critical``/``warning``), ``code``, ``hours``.
    """
    params = params or {}
    now = moment or timezone.now()
    hours = parse_window_hours(params.get("hours"), default=ATTENTION_WINDOW_HOURS)
    since = now - dt.timedelta(hours=hours)

    items = attention_rows(
        endpoints=WebhookEndpoint.all_objects.alive(),
        deliveries=WebhookDelivery.all_objects.alive(),
        api_keys=ApiKey.all_objects.alive(),
        now=now,
        since=since,
        limit=ATTENTION_FEED_LIMIT,
        with_company=True,
    )

    severity = (params.get("severity") or "").strip()
    if severity:
        items = [row for row in items if row["severity"] == severity]
    code = (params.get("code") or "").strip()
    if code:
        items = [row for row in items if row["code"] == code]
    company = (params.get("company") or "").strip()
    if company:
        items = [row for row in items if row["company_id"] == company]

    by_severity: dict[str, int] = {}
    for row in items:
        by_severity[row["severity"]] = by_severity.get(row["severity"], 0) + 1

    return {
        "items": items,
        "total": len(items),
        "by_severity": by_severity,
        "window_hours": hours,
        "row_limit_per_code": ATTENTION_FEED_LIMIT,
        "generated_at": now,
    }


# =============================================================================
# 2. Таҳвили webhook — cross-tenant
# =============================================================================
def webhook_delivery_queryset(params: dict[str, Any] | None = None, *, moment=None) -> QuerySet:
    """Таҳвилҳои webhook аз болои ҳамаи ширкатҳо.

    Пешфарз танҳо НОКОМҲО (``failed``/``exhausted``) — саҳифа маҳз барои
    мушкил аст ва рӯйхати пешфарзи «ҳама» онро бемаъно мекард. Барои дидани
    ҳама ``?status=`` бо қимати мушаххас дода мешавад.

    ``select_related`` ошкор аст: бе он ҳар сатр ду дархости иловагӣ
    (``company``, ``endpoint``) мекард.
    """
    params = params or {}
    now = moment or timezone.now()
    hours = parse_window_hours(params.get("hours"))
    queryset: QuerySet = (
        WebhookDelivery.all_objects.alive()
        .filter(created_at__gte=now - dt.timedelta(hours=hours))
        .select_related("company", "endpoint")
        .order_by("-created_at")
    )

    status = (params.get("status") or "").strip()
    if status:
        _validate_choice(status, tuple(WebhookDeliveryStatus.values), field="status")
        queryset = queryset.filter(status=status)
    else:
        queryset = queryset.filter(status__in=FAILED_DELIVERY_STATUSES)

    company = (params.get("company") or "").strip()
    if company:
        queryset = queryset.filter(company_id=company)

    event_code = (params.get("event_code") or "").strip()
    if event_code:
        queryset = queryset.filter(event_code=event_code)

    endpoint = (params.get("endpoint") or "").strip()
    if endpoint:
        queryset = queryset.filter(endpoint_id=endpoint)
    return queryset


def webhook_delivery_rows(deliveries) -> list[dict[str, Any]]:
    """Сатрҳои рӯйхат — БЕ ``payload`` ва БЕ ``response_snippet`` (ниг. §PII)."""
    rows: list[dict[str, Any]] = []
    for delivery in deliveries:
        rows.append(
            {
                "id": delivery.pk,
                "company_id": delivery.company_id,
                "company_name": getattr(delivery.company, "name", "") or "",
                "endpoint_id": delivery.endpoint_id,
                "endpoint_name": getattr(delivery.endpoint, "name", "") or "",
                "event_code": delivery.event_code,
                "status": delivery.status,
                "attempt_count": int(delivery.attempt_count or 0),
                "response_status": delivery.response_status,
                "error_message": (delivery.error_message or "")[:ERROR_TEXT_LIMIT],
                "duration_ms": delivery.duration_ms,
                "next_attempt_at": delivery.next_attempt_at,
                "completed_at": delivery.completed_at,
                "created_at": delivery.created_at,
            }
        )
    return rows


# =============================================================================
# 3. Таҳвили огоҳинома (email/sms/in-app) — cross-tenant
# =============================================================================
def notification_delivery_queryset(
    params: dict[str, Any] | None = None, *, moment=None
) -> QuerySet:
    """``DeliveryAttempt`` аз болои ҳамаи ширкатҳо.

    *** ЧАРО ФИЛТР АЗ РӮИ ``notification__company`` ***

    ``DeliveryAttempt`` майдони ``company`` НАДОРАД ва ин қасдан аст (ниг.
    ``apps/notifications/models.py``) — ширкат аз огоҳиномаи волид меояд.
    Аз ин рӯ ҳар филтри ширкат ҳатман ``notification__company_id`` аст ва
    ``notification__deleted_at__isnull=True`` илова мешавад: огоҳиномаи
    soft-delete-шуда набояд дар ҳисоботи амалиётӣ бошад.

    Пешфарз танҳо ``failed`` — ҳамон мантиқи рӯйхати webhook.
    """
    params = params or {}
    now = moment or timezone.now()
    hours = parse_window_hours(params.get("hours"))
    queryset: QuerySet = (
        DeliveryAttempt.objects.filter(
            created_at__gte=now - dt.timedelta(hours=hours),
            notification__deleted_at__isnull=True,
        )
        .select_related("notification", "notification__company")
        .order_by("-created_at")
    )

    status = (params.get("status") or "").strip()
    if status:
        _validate_choice(status, tuple(DeliveryAttempt.Status.values), field="status")
        queryset = queryset.filter(status=status)
    else:
        queryset = queryset.filter(status=DeliveryAttempt.Status.FAILED)

    channel = (params.get("channel") or "").strip()
    if channel:
        _validate_choice(channel, tuple(DeliveryAttempt.Channel.values), field="channel")
        queryset = queryset.filter(channel=channel)

    company = (params.get("company") or "").strip()
    if company:
        queryset = queryset.filter(notification__company_id=company)

    provider = (params.get("provider") or "").strip()
    if provider:
        queryset = queryset.filter(provider=provider)

    error_code = (params.get("error_code") or "").strip()
    if error_code:
        queryset = queryset.filter(error_code=error_code)
    return queryset


def notification_delivery_rows(attempts) -> list[dict[str, Any]]:
    """Сатрҳо БЕ ``title``/``body``/``data`` ва БЕ почтаи гиранда (§PII).

    ``notification_type`` (масалан ``invoice_issued``) дода мешавад: он коди
    СИСТЕМА аст, на матни муштарӣ, ва бе он оператор намефаҳмид, ки кадом
    ҷараёни маҳсулот шикастааст.
    """
    rows: list[dict[str, Any]] = []
    for attempt in attempts:
        notification = attempt.notification
        rows.append(
            {
                "id": attempt.pk,
                "company_id": getattr(notification, "company_id", None),
                "company_name": getattr(getattr(notification, "company", None), "name", "") or "",
                "notification_id": attempt.notification_id,
                "notification_type": getattr(notification, "type", "") or "",
                "recipient_id": getattr(notification, "recipient_id", None),
                "channel": attempt.channel,
                "provider": attempt.provider,
                "status": attempt.status,
                "attempt": int(attempt.attempt or 0),
                "error_code": attempt.error_code,
                "scheduled_for": attempt.scheduled_for,
                "sent_at": attempt.sent_at,
                "failed_at": attempt.failed_at,
                "created_at": attempt.created_at,
            }
        )
    return rows


# =============================================================================
# 4. Вазифаҳои ноками Celery
# =============================================================================
def task_failure_queryset(params: dict[str, Any] | None = None) -> QuerySet:
    """Реестри нокомии вазифаҳо. Пешфарз танҳо КУШОДА (``resolved_at`` холӣ)."""
    params = params or {}
    queryset: QuerySet = TaskFailure.objects.all().order_by("-last_seen_at")

    resolved = _as_bool(params.get("resolved"))
    if resolved is None:
        queryset = queryset.filter(resolved_at__isnull=True)
    elif resolved:
        queryset = queryset.filter(resolved_at__isnull=False)
    else:
        queryset = queryset.filter(resolved_at__isnull=True)

    task_name = (params.get("task_name") or "").strip()
    if task_name:
        queryset = queryset.filter(task_name=task_name)

    queue = (params.get("queue") or "").strip()
    if queue:
        queryset = queryset.filter(queue=queue)

    search = (params.get("q") or "").strip()
    if search:
        queryset = queryset.filter(
            Q(task_name__icontains=search) | Q(exception_class__icontains=search)
        )
    return queryset


def task_failure_rows(failures) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for row in failures:
        rows.append(
            {
                "id": row.pk,
                "task_name": row.task_name,
                "queue": row.queue,
                "exception_class": row.exception_class,
                "exception_message": row.exception_message,
                "last_task_id": row.last_task_id,
                "occurrences": int(row.occurrences or 0),
                "first_seen_at": row.first_seen_at,
                "last_seen_at": row.last_seen_at,
                "resolved_at": row.resolved_at,
                "resolved_by_id": row.resolved_by_id,
                "resolve_note": row.resolve_note,
            }
        )
    return rows


@transaction.atomic
def resolve_task_failure(
    failure: TaskFailure, *, actor, note: str = "", request=None
) -> TaskFailure:
    """«Дидам ва ҳал кардам» — сатр аз рӯйхати кушода мебарояд.

    Сатр ҲАЗФ намешавад: таърихи он ки кадом вазифа кай шикаста буд, худаш
    маълумоти амалиётист. Ва такрори НАВи ҳамон хато онро дубора мекушояд
    (``signals_celery.record_failure``) — «ҳалшуда» ҳеҷ гоҳ ба хомӯшкунаки
    доимӣ табдил намеёбад.

    Идемпотент аст: сатри аллакай ҳалшуда бетағйир бармегардад, то тугмаи ду
    бор пахшшуда муаллифи қарорро иваз накунад.
    """
    locked = TaskFailure.objects.select_for_update().get(pk=failure.pk)
    if locked.resolved_at is not None:
        return locked

    locked.resolved_at = timezone.now()
    locked.resolved_by = actor
    locked.resolve_note = (note or "").strip()[:500]
    locked.save(update_fields=["resolved_at", "resolved_by", "resolve_note", "updated_at"])

    audit.record(
        "platform.task_failure_resolved",
        actor=actor,
        entity_type="platform_task_failure",
        entity_id=locked.pk,
        entity_label=locked.task_name,
        new_values={
            "exception_class": locked.exception_class,
            "occurrences": locked.occurrences,
        },
        reason=locked.resolve_note,
        severity="notice",
        source=AUDIT_SOURCE_PLATFORM,
        request=request,
    )
    return locked


# =============================================================================
# 5. Ҷамъбасти амалиётӣ
# =============================================================================
def operations_summary(*, moment=None, hours: int = DELIVERY_WINDOW_HOURS) -> dict[str, Any]:
    """Панҷ рақами саҳифаи «Амалиёт» — ҳар кадом дар ЯК дархост.

    Ҳар рақам таърифи ошкор дорад ва ҳеҷ кадоме «саломатӣ»-и умумӣ иддао
    намекунад: ``webhook_endpoints_disabled`` = endpoint-ҳое, ки СИСТЕМА
    хомӯш кард; ``deliveries_failed`` = таҳвили ноком дар тиреза (на ҷамъи
    таърихӣ) ва ғайра. Ҳолати broker/worker/анбор дар ин ҷо НЕСТ — он
    ченкунии ЗИНДА аст ва дар ``apps/health/checks.py`` меистад, то рақами
    кэшшуда ҳеҷ гоҳ ҳамчун ҳолати ҳозира хонда нашавад.
    """
    now = moment or timezone.now()
    since = now - dt.timedelta(hours=hours)
    soon = now + dt.timedelta(days=EXPIRING_SOON_DAYS)

    endpoints = WebhookEndpoint.all_objects.alive().aggregate(
        total=Count("id"),
        disabled=Count("id", filter=Q(status=WebhookEndpointStatus.DISABLED_BY_FAILURES)),
        paused=Count("id", filter=Q(status=WebhookEndpointStatus.PAUSED)),
    )
    deliveries = (
        WebhookDelivery.all_objects.alive()
        .filter(created_at__gte=since)
        .aggregate(
            total=Count("id"),
            succeeded=Count("id", filter=Q(status=WebhookDeliveryStatus.SUCCEEDED)),
            failed=Count("id", filter=Q(status__in=FAILED_DELIVERY_STATUSES)),
            exhausted=Count("id", filter=Q(status=WebhookDeliveryStatus.EXHAUSTED)),
        )
    )
    notifications = DeliveryAttempt.objects.filter(
        created_at__gte=since, notification__deleted_at__isnull=True
    ).aggregate(
        total=Count("id"),
        sent=Count("id", filter=Q(status=DeliveryAttempt.Status.SENT)),
        failed=Count("id", filter=Q(status=DeliveryAttempt.Status.FAILED)),
        deferred=Count("id", filter=Q(status=DeliveryAttempt.Status.DEFERRED)),
    )
    tasks = TaskFailure.objects.aggregate(
        open_failures=Count("id", filter=Q(resolved_at__isnull=True)),
        resolved_failures=Count("id", filter=Q(resolved_at__isnull=False)),
    )
    api_keys_expiring = (
        ApiKey.all_objects.alive()
        .filter(status=ApiKeyStatus.ACTIVE, expires_at__gt=now, expires_at__lte=soon)
        .count()
    )

    return {
        "window_hours": hours,
        "webhook_endpoints_total": int(endpoints["total"] or 0),
        "webhook_endpoints_disabled": int(endpoints["disabled"] or 0),
        "webhook_endpoints_paused": int(endpoints["paused"] or 0),
        "webhook_deliveries_total": int(deliveries["total"] or 0),
        "webhook_deliveries_succeeded": int(deliveries["succeeded"] or 0),
        "webhook_deliveries_failed": int(deliveries["failed"] or 0),
        "webhook_deliveries_exhausted": int(deliveries["exhausted"] or 0),
        "notification_attempts_total": int(notifications["total"] or 0),
        "notification_attempts_sent": int(notifications["sent"] or 0),
        "notification_attempts_failed": int(notifications["failed"] or 0),
        "notification_attempts_deferred": int(notifications["deferred"] or 0),
        "task_failures_open": int(tasks["open_failures"] or 0),
        "task_failures_resolved": int(tasks["resolved_failures"] or 0),
        "api_keys_expiring_soon": int(api_keys_expiring),
        "api_key_expiry_window_days": EXPIRING_SOON_DAYS,
        "generated_at": now,
    }
