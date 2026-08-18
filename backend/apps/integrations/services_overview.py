"""Ҷамъбасти Маркази интегратсия ва қабати пайвасти provider (Phase 12, §W2-E).

*** ЧАРО ЯК ENDPOINT, НА ЧОР ДАРХОСТИ UI ***

То ин мавҷ саҳифаи асосии «Интегратсия» маҷбур буд чор рӯйхатро кашад
(``api-keys/``, ``webhooks/``, ``deliveries/``, ``events/``), ҳар кадомро
саҳифабандӣ кунад ва баъд дар браузер бишуморад. Се камбудии воқеӣ:

1. **Рақами нодуруст.** ``count``-и саҳифаи аввал шумораи ПУРРА нест; UI ё
   ҳамаи саҳифаҳоро мекашид, ё рақами бардурӯғ нишон медод.
2. **Ҳуқуқи зиёдатӣ.** ``GET /api-keys/`` иҷозати ``manage_api_keys``-и
   ХАТАРИ БАЛАНД мехоҳад (ниг. ``views_api_key``). Директоре, ки танҳо
   мехоҳад бидонад «оё ҳама чиз кор мекунад?», маҷбур мешуд ҳуқуқи сохтани
   эътимодномаи доимиро гирад. ``overview`` бошад ``integration.view``-и
   хатари ПАСТ мегирад ва ҳеҷ префикс, ҳеҷ URL, ҳеҷ ном берун намебарорад —
   танҳо РАҚАМ ва рӯйхати мушкилот.
3. **Ҳолати ним-боршуда.** Чор дархост чор лаҳзаи гуногуни вақтро мегирифтанд.

*** БУҶЕТИ ДАРХОСТ ***

``build_overview`` МАҲЗ 8 пурсиш мезанад ва ин рақам аз шумораи endpoint,
калид ё таҳвил ВОБАСТА НЕСТ:

    1. ҷамъбасти калидҳо           5. силсилаи 7-рӯза
    2. ҷамъбасти endpoint-ҳо       6. attention: endpoint-ҳои хомӯшшуда
    3. охирин таҳвил/нокомӣ        7. attention: калидҳои наздики анҷом
    4. ҷамъбасти 24 соат           8. attention: таҳвилҳои ``exhausted``

Ҳеҷ ҳалқаи Python рӯи сатрҳои база нест: се пурсиши охирин ``LIMIT``-и собит
(``ATTENTION_LIMIT``) доранд. Тести ``test_overview_query_budget_is_flat`` бо
3 ва бо 30 endpoint ҳамон рақамро талаб мекунад.

*** ЧАРО ҲОЛАТИ ПАЙВАСТ ҲИСОБ МЕШАВАД, НА ХОНДА ***

``CompanyIntegration.status`` НИЯТро нигоҳ медорад (ниг. ``models_provider``).
Агар ҷавоби API маҳз ҳамон сатрро медод, саҳифа «Пайваст» менавишт дар ҳоле
ки endpoint паузашуда ва ҳеҷ рӯйдод намерафт. ``resolve_connection_state``
объекти ПУШТИБОНро мешуморад ва ҳолати воқеиро бармегардонад. Шумориш ЯК бор
барои тамоми рӯйхат иҷро мешавад (``backing_state``, 2 пурсиш) — на дар ҳалқа.
"""

from __future__ import annotations

import datetime as dt
import re
from typing import Any, Final

from django.db import IntegrityError, models, transaction
from django.db.models.functions import TruncDate
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from .models_api_key import ApiKey, ApiKeyStatus
from .models_provider import CompanyIntegration, CompanyIntegrationStatus
from .models_webhook import (
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from .providers import PROVIDER_REGISTRY, ProviderKind, get_provider, is_known_provider

__all__ = [
    "ATTENTION_LIMIT",
    "EXPIRING_SOON_DAYS",
    "SERIES_DAYS",
    "WINDOW_HOURS",
    "AttentionCode",
    "AttentionSeverity",
    "attention_rows",
    "backing_state",
    "build_overview",
    "create_connection",
    "delete_connection",
    "resolve_connection_state",
    "update_connection",
    "validate_provider_code",
    "validate_settings",
]

#: Тирезаи ҷамъбасти «ҳозир» — 24 соат. Саҳифа ба саволи «имрӯз чӣ шуд?» ҷавоб
#: медиҳад ва тирезаи калонтар нокомии тозаро дар ҷамъи ҳафта пинҳон мекард.
WINDOW_HOURS: Final = 24
#: Диаграммаи UI МАҲЗ 7 сутун дорад — рӯзи холӣ низ бо сифр меояд, вагарна
#: график «ҷаҳиш» мекард ва рӯзи бе таҳвил умуман нишон дода намешуд.
SERIES_DAYS: Final = 7
#: «Мӯҳлаташ наздик» = 14 рӯз. Ҳамон буҷаи амалӣ: ду ҳафта барои он кофист, ки
#: маъмур калиди навро созад, ба система гузорад ва кӯҳнаро бекор кунад.
EXPIRING_SOON_DAYS: Final = 14
#: Ҳадди сатрҳо дар ҳар пурсиши ``attention``. Рӯйхати огоҳӣ рӯйхати КОР аст,
#: на журнал: 20 сатр аллакай маънои «системаи шумо шикастааст»-ро дорад ва
#: сатри 500-ум ба ҳеҷ кас кӯмак намекунад. Ҳад ҳамзамон буҷети дархостро
#: аз андозаи маълумот ҷудо мекунад.
ATTENTION_LIMIT: Final = 20

#: Калидҳои ``settings``-е, ки эҳтимоли сирр буданашон ҳаст. Ниг.
#: ``validate_settings`` — рӯйхат ОШКОР аст ва ҳамчун зерсатр санҷида мешавад.
_SECRET_KEY_PATTERN: Final = re.compile(
    r"(secret|password|passwd|token|credential|private_key|api_key|apikey|authorization|access_key)",
    re.IGNORECASE,
)
#: Ҳадди андозаи ``settings`` — JSON-и бемаҳдудият ҷадвалро варам мекунад.
_MAX_SETTINGS_KEYS: Final = 30


class AttentionSeverity:
    """Се сатҳ; UI ранги худро маҳз аз онҳо мегирад."""

    CRITICAL = "critical"
    WARNING = "warning"
    INFO = "info"


class AttentionCode:
    """Кодҳои СОБИТИ мушкилот.

    Матни худсохти backend ба UI дода НАМЕШАВАД: фронт бо коди устувор
    тарҷумаи худро интихоб мекунад ва тағйири ибораи тоҷикӣ ҳеҷ гоҳ ба
    мигратсияи frontend табдил намеёбад. ``context`` рақамҳои лозимаро
    (масалан ``days_left``) мебарад.
    """

    WEBHOOK_DISABLED = "webhook_disabled_by_failures"
    API_KEY_EXPIRING = "api_key_expiring_soon"
    DELIVERY_EXHAUSTED = "delivery_exhausted"


# =============================================================================
# 1. Ҷамъбаст
# =============================================================================
def _api_key_summary(company, *, now: dt.datetime) -> dict[str, int]:
    """Пурсиши №1 — ЯК ``aggregate`` бо чор ``FILTER``.

    Чор ``count()``-и алоҳида чор рафту омади база медод; ``FILTER (WHERE …)``
    дар PostgreSQL ва SQLite ҳарду дастгирӣ мешавад ва Django онро аз
    ``Count(filter=…)`` месозад.
    """
    soon = now + dt.timedelta(days=EXPIRING_SOON_DAYS)
    live = models.Q(expires_at__isnull=True) | models.Q(expires_at__gt=now)
    row = ApiKey.objects.for_company(company).aggregate(
        total=models.Count("pk"),
        # ``active`` = ҳолати ``active`` ВА мӯҳлат нагузашта. Танҳо ``status``
        # дурӯғ мебуд: ҳеҷ задачаи даврӣ калиди мӯҳлатгузаштаро ба ``expired``
        # намегардонад (ниг. ``ApiKey.is_usable``).
        active=models.Count("pk", filter=models.Q(status=ApiKeyStatus.ACTIVE) & live),
        revoked=models.Count("pk", filter=models.Q(status=ApiKeyStatus.REVOKED)),
        expiring_soon=models.Count(
            "pk",
            filter=models.Q(status=ApiKeyStatus.ACTIVE, expires_at__gt=now, expires_at__lte=soon),
        ),
    )
    return {key: int(value or 0) for key, value in row.items()}


def _webhook_summary(company) -> dict[str, int]:
    """Пурсиши №2 — ҳамон намуна.

    ``objects`` (``TenantManager``) сатрҳои soft-delete-шударо аллакай пинҳон
    мекунад, бинобар ин ``total`` маънои «ҳозир вуҷуд дорад»-ро дорад.
    """
    row = WebhookEndpoint.objects.for_company(company).aggregate(
        total=models.Count("pk"),
        active=models.Count("pk", filter=models.Q(status=WebhookEndpointStatus.ACTIVE)),
        paused=models.Count("pk", filter=models.Q(status=WebhookEndpointStatus.PAUSED)),
        disabled_by_failures=models.Count(
            "pk", filter=models.Q(status=WebhookEndpointStatus.DISABLED_BY_FAILURES)
        ),
    )
    return {key: int(value or 0) for key, value in row.items()}


def _delivery_marks(company) -> dict[str, dt.datetime | None]:
    """Пурсиши №3 — охирин таҳвил ва охирин НОКОМӢ (бе тиреза).

    Тиреза ин ҷо ҚАСДАН нест: маҳз ҳолати «охирин таҳвил 40 рӯз пеш буд»
    маълумоти аз ҳама муҳим аст ва тирезаи 24-соата онро ба ``null``-и
    бемаъно табдил медод.
    """
    row = WebhookDelivery.objects.for_company(company).aggregate(
        last_delivery_at=models.Max("created_at"),
        last_failure_at=models.Max(
            "created_at",
            filter=models.Q(
                status__in=[WebhookDeliveryStatus.FAILED, WebhookDeliveryStatus.EXHAUSTED]
            ),
        ),
    )
    return row


def _delivery_window(company, *, since: dt.datetime) -> dict[str, int]:
    """Пурсиши №4 — ҷамъбасти 24 соат.

    ДИҚҚАТ: ``total`` ба ҷамъи чор майдони дигар БАРОБАР НЕСТ ва ин қасдан
    аст. ``dropped`` (endpoint пеш аз навбат хомӯш шуд) дар ``total`` ҳисоб
    мешавад, вале сутуни худро надорад: барои соҳиби ширкат он на муваффақият
    аст, на нокомӣ, ва сутуни панҷум танҳо диаграммаро печида мекард.

    ``pending`` ҳам ``pending`` ва ҳам ``delivering``-ро мебарад: барои одам
    ҳарду «ҳанӯз дар роҳ» маъно доранд, фарқи онҳо танҳо барои worker аст.
    """
    row = (
        WebhookDelivery.objects.for_company(company)
        .filter(created_at__gte=since)
        .aggregate(
            total=models.Count("pk"),
            succeeded=models.Count("pk", filter=models.Q(status=WebhookDeliveryStatus.SUCCEEDED)),
            failed=models.Count("pk", filter=models.Q(status=WebhookDeliveryStatus.FAILED)),
            pending=models.Count(
                "pk",
                filter=models.Q(
                    status__in=[
                        WebhookDeliveryStatus.PENDING,
                        WebhookDeliveryStatus.DELIVERING,
                    ]
                ),
            ),
            exhausted=models.Count("pk", filter=models.Q(status=WebhookDeliveryStatus.EXHAUSTED)),
        )
    )
    return {key: int(value or 0) for key, value in row.items()}


def _delivery_series(company, *, today: dt.date) -> list[dict[str, Any]]:
    """Пурсиши №5 — рӯз ба рӯз барои диаграммаи SVG.

    ``failed`` ин ҷо ``failed`` + ``exhausted`` аст — ҳарду нокомии НИҲОӢ
    мебошанд ва барои диаграмма фарқи «4xx-и доимӣ» ва «кӯшишҳо тамом шуд»
    маъно надорад (ҷудокунии дақиқ дар ``deliveries_24h`` мемонад). Бе ин
    ҷамъбаст рӯзе, ки дар он танҳо ``exhausted`` буд, дар график ХОЛӢ менамуд
    ва мизоҷ ҳеҷ мушкилиро намедид.

    Рӯзҳои холӣ бо сифр ПУР карда мешаванд: ``values().annotate()`` танҳо
    рӯзҳои мавҷударо медиҳад ва график бе ин қадам сутунҳоро мекӯчонд.
    """
    start = today - dt.timedelta(days=SERIES_DAYS - 1)
    rows = (
        WebhookDelivery.objects.for_company(company)
        .filter(created_at__date__gte=start, created_at__date__lte=today)
        .annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(
            succeeded=models.Count("pk", filter=models.Q(status=WebhookDeliveryStatus.SUCCEEDED)),
            failed=models.Count(
                "pk",
                filter=models.Q(
                    status__in=[
                        WebhookDeliveryStatus.FAILED,
                        WebhookDeliveryStatus.EXHAUSTED,
                    ]
                ),
            ),
        )
        .order_by("day")
    )
    by_day = {row["day"]: row for row in rows}
    series: list[dict[str, Any]] = []
    for offset in range(SERIES_DAYS):
        day = start + dt.timedelta(days=offset)
        row = by_day.get(day)
        series.append(
            {
                "date": day,
                "succeeded": int((row or {}).get("succeeded") or 0),
                "failed": int((row or {}).get("failed") or 0),
            }
        )
    return series


#: Майдонҳои иловагӣ, ки ҳангоми ``with_company=True`` ба ҳар ``values_list``
#: часпонида мешаванд. Тартиб МУҲИМ аст: ``_company_context`` маҳз ҳамин
#: тартибро мехонад.
_COMPANY_FIELDS: Final[tuple[str, ...]] = ("company_id", "company__name")


def _company_context(with_company: bool, tail: tuple) -> dict[str, Any]:
    """Ду калиди иловагии сатр, агар феҳрист cross-tenant бошад."""
    if not with_company:
        return {}
    company_id, company_name = tail
    return {"company_id": str(company_id), "company_name": company_name or ""}


def attention_rows(
    *,
    endpoints,
    deliveries,
    api_keys,
    now: dt.datetime,
    since: dt.datetime,
    limit: int = ATTENTION_LIMIT,
    with_company: bool = False,
) -> list[dict[str, Any]]:
    """Се пурсиши «диққат талаб мекунад» — аз ҳар queryset-и ДОДАШУДА.

    *** ЧАРО QUERYSET, НА ``company`` ***

    Панели ПЛАТФОРМА ҳамин рӯйхатро мехоҳад, вале дар миқёси ҳамаи
    муштариён (``apps/platform_admin/services_operations.py``). Нусхаи дуюми
    ин мантиқ ҳатман рӯзе аз аслаш ҷудо мешуд: коди нав дар як ҷо илова
    мешуд ва оператор дар панели худ онро намедид. Аз ин рӯ функсия
    queryset-и ТАЙЁРро мегирад ва худаш ҳеҷ гоҳ намедонад, ки филтри tenant
    ҳаст ё не — ҳамон қарор дар даъваткунанда меистад ва дар review намоён
    аст (``objects.for_company(...)`` дар муқобили ``all_objects.alive()``).

    Ҳар сатр объекти МУШАХХАС дорад (``object_id``), то UI тугмаи «кушодан»
    бисозад ва матни худсохт эҷод накунад. Тартиб собит аст: аввал
    ``critical`` (канали маълумот мурда), баъд ``warning``.

    ``values_list`` истифода мешавад, на объекти пурра: ин ҷо танҳо се майдон
    лозим аст ва бор кардани сатри пурраи ``WebhookEndpoint`` (бо
    ``secret_encrypted``!) ҳеҷ фоида надошт ва сиррро бе ҳеҷ зарурат ба хотира
    меовард.

    ``with_company=False`` пешфарз аст ва ҷавоби tenant-и оддиро БЕТАҒЙИР
    мегузорад: илова кардани ду калиди нав ба ``/integrations/overview/``
    қарордоди мавҷударо мешикаст.
    """
    items: list[dict[str, Any]] = []
    extra: tuple[str, ...] = _COMPANY_FIELDS if with_company else ()

    # №6 — endpoint-ҳое, ки СИСТЕМА хомӯш кард. Ин ҳолати аз ҳама вазнин аст:
    # рӯйдодҳо аллакай гум мешаванд ва танҳо дахолати одам онро бармегардонад.
    disabled = (
        endpoints.filter(status=WebhookEndpointStatus.DISABLED_BY_FAILURES)
        .order_by("-disabled_at", "-created_at")
        .values_list("pk", "name", "consecutive_failures", *extra)[:limit]
    )
    for row in disabled:
        pk, name, failures = row[0], row[1], row[2]
        items.append(
            {
                "code": AttentionCode.WEBHOOK_DISABLED,
                "severity": AttentionSeverity.CRITICAL,
                "object_type": "WebhookEndpoint",
                "object_id": str(pk),
                "object_label": name,
                "context": {"consecutive_failures": int(failures or 0)},
                **_company_context(with_company, row[3:]),
            }
        )

    # №7 — таҳвилҳое, ки ҳамаи кӯшишро сарф карданд. Ҳолати ``exhausted``
    # маънои «сервери мизоҷ дастрас набуд» дорад ва барои ӯ сигнали амал аст.
    exhausted = (
        deliveries.filter(status=WebhookDeliveryStatus.EXHAUSTED, created_at__gte=since)
        .order_by("-created_at")
        .values_list("pk", "event_code", "attempt_count", *extra)[:limit]
    )
    for row in exhausted:
        pk, event_code, attempts = row[0], row[1], row[2]
        items.append(
            {
                "code": AttentionCode.DELIVERY_EXHAUSTED,
                "severity": AttentionSeverity.WARNING,
                "object_type": "WebhookDelivery",
                "object_id": str(pk),
                "object_label": event_code,
                "context": {"attempt_count": int(attempts or 0)},
                **_company_context(with_company, row[3:]),
            }
        )

    # №8 — калидҳои наздики анҷом. ``days_left`` дар ``context`` меравад, то UI
    # «то 3 рӯз» -ро бе ҳисоби худ нависад.
    soon = now + dt.timedelta(days=EXPIRING_SOON_DAYS)
    expiring = (
        api_keys.filter(status=ApiKeyStatus.ACTIVE, expires_at__gt=now, expires_at__lte=soon)
        .order_by("expires_at")
        .values_list("pk", "name", "expires_at", *extra)[:limit]
    )
    for row in expiring:
        pk, name, expires_at = row[0], row[1], row[2]
        items.append(
            {
                "code": AttentionCode.API_KEY_EXPIRING,
                "severity": AttentionSeverity.WARNING,
                "object_type": "ApiKey",
                "object_id": str(pk),
                "object_label": name,
                "context": {
                    "expires_at": expires_at.isoformat(),
                    "days_left": max(0, (expires_at - now).days),
                },
                **_company_context(with_company, row[3:]),
            }
        )
    return items


def _attention(company, *, now: dt.datetime, since: dt.datetime) -> list[dict[str, Any]]:
    """Ҳамон се пурсиш, вале ҳатман дар доираи ЯК ширкат.

    Ин пӯшиши тунук аст ва қасдан чунин: ``for_company(company)`` дар ҳамин
    сатр намоён мемонад, то тести ``test_overview_ignores_other_tenant`` ва
    ҳар review фавран бубинанд, ки филтри tenant ҲАСТ.
    """
    return attention_rows(
        endpoints=WebhookEndpoint.objects.for_company(company),
        deliveries=WebhookDelivery.objects.for_company(company),
        api_keys=ApiKey.objects.for_company(company),
        now=now,
        since=since,
    )


def build_overview(company) -> dict[str, Any]:
    """Ҷамъбасти пурраи саҳифаи «Интегратсия» — 8 пурсиш, ҳама аз рӯи ``company``.

    Ҳар пурсиш ``for_company(company)`` дорад ва ҳеҷ яке бе он нест — тести
    ``test_overview_ignores_other_tenant`` рақами ширкати бегонаро месанҷад.
    """
    now = timezone.now()
    since = now - dt.timedelta(hours=WINDOW_HOURS)
    today = timezone.localdate(now)
    marks = _delivery_marks(company)
    return {
        "api_keys": _api_key_summary(company, now=now),
        "webhooks": _webhook_summary(company),
        "deliveries_24h": _delivery_window(company, since=since),
        "deliveries_7d": _delivery_series(company, today=today),
        "last_delivery_at": marks["last_delivery_at"],
        "last_failure_at": marks["last_failure_at"],
        "attention": _attention(company, now=now, since=since),
        "window_hours": WINDOW_HOURS,
        "generated_at": now,
    }


# =============================================================================
# 2. Ҳолати ВОҚЕИИ пайваст
# =============================================================================
def backing_state(company) -> dict[str, int]:
    """Шумораи объектҳои ФАЪОЛИ пуштибон — ЯК бор барои тамоми рӯйхат.

    Ду пурсиш, новобаста аз шумораи пайвастҳо. Дар ҳалқа гузоштани онҳо
    ``N+1``-и классикӣ медод ва буҷети дархости рӯйхатро ба шумораи provider
    мебаст.
    """
    now = timezone.now()
    live = models.Q(expires_at__isnull=True) | models.Q(expires_at__gt=now)
    return {
        ProviderKind.INBOUND_API_KEY: ApiKey.objects.for_company(company)
        .filter(models.Q(status=ApiKeyStatus.ACTIVE) & live)
        .count(),
        ProviderKind.OUTBOUND_WEBHOOK: WebhookEndpoint.objects.for_company(company)
        .filter(status=WebhookEndpointStatus.ACTIVE)
        .count(),
        # --- Phase 14: provider-и БЕРУНшавандаи паём ---------------------------
        # 【ЧАРО ҶАДВАЛИ ПУШТИБОН НЕСТ ВА ЧАРО ИН ДУРУСТ АСТ】
        # Барои ду навъи боло объекти пуштибон сатри БАЗА аст (калид, endpoint).
        # Барои канали паём чунин сатр вуҷуд надорад ва набояд бошад: «оё паём
        # воқеан меравад?» на аз ҷадвал, балки аз ТАНЗИМОТИ НАСБ вобаста аст
        # (``EMAIL_BACKEND``, ``SMS_ADAPTER``). Маҳз ҳамин чизро
        # ``notifications.channels.available_channels`` ҳисоб мекунад ва
        # такрори он ин ҷо реестри дуюм месохт.
        #
        # ``in_app`` аз ҳисоб БЕРУН мемонад: он ҳеҷ гоҳ ба ГИРАНДАИ БЕРУНӢ
        # намебарояд ва ҳамеша дастрас аст. Агар он ҳисоб мешуд, ҳар пайванди
        # ``outbound_message`` ҳамеша ``connected`` менамуд — ҳатто дар насбе,
        # ки ҳеҷ мактуб ва ҳеҷ SMS намефиристад.
        #
        # ``import``-и дарунӣ аст: ``apps.integrations`` набояд ҳангоми боркунӣ
        # ба аппи огоҳинома вобаста шавад (ҳамон қарори ``hooks.domain_of_event``).
        ProviderKind.OUTBOUND_MESSAGE: _outbound_message_backing(),
    }


def _outbound_message_backing() -> int:
    """Шумораи каналҳои ВОҚЕАН кории беруншаванда (``email``/``sms``).

    Ҳолати насб аст, на ҳолати ширкат — бинобар ин ``company`` қабул
    намекунад. Ин фарқи қасдан аст ва дар ҷавоб дурӯғ намедиҳад: агар почта
    дар ин насб хомӯш бошад, вай барои ҲАР ширкат хомӯш аст.
    """
    from apps.notifications.channels import ChannelCode, available_channels

    external = {ChannelCode.EMAIL, ChannelCode.SMS}
    return len(external & set(available_channels()))


def resolve_connection_state(connection: CompanyIntegration, backing: dict[str, int]) -> dict:
    """Ҳолати ВОҚЕИИ пайваст — маҳз ин ҷо ва ҳеҷ ҷои дигар.

    Қоида содда ва сахт аст: ``connected`` ТАНҲО он гоҳ, ки (а) одам пайвастро
    эълон кардааст ва (б) ҳадди ақал ЯК объекти пуштибони ФАЪОЛ вуҷуд дорад.
    Дар акси ҳол ``error`` бо сабаби ``no_active_backing``.

    ``error``, на ``disconnected``: ният боқӣ мондааст ва одам бояд бифаҳмад,
    ки чизе шикастааст. ``disconnected`` маънои «ман инро хомӯш кардам»-ро
    дорад ва хатои воқеиро пинҳон мекард — маҳз он ҳолате, ки соҳиб рӯзҳо
    интизори маълумот мешавад.

    Provider-и ношинос (сатри база пас аз ҳазфи provider аз реестр) ``error``
    бо сабаби ``unknown_provider`` мегирад, на истисно: рӯйхат набояд аз як
    сатри кӯҳна пурра афтад.
    """
    definition = get_provider(connection.provider_code)
    if definition is None:
        return {"status": CompanyIntegrationStatus.ERROR, "reason": "unknown_provider"}
    if connection.status != CompanyIntegrationStatus.CONNECTED:
        return {"status": connection.status, "reason": ""}
    if backing.get(definition.kind, 0) > 0:
        return {"status": CompanyIntegrationStatus.CONNECTED, "reason": ""}
    return {"status": CompanyIntegrationStatus.ERROR, "reason": "no_active_backing"}


# =============================================================================
# 3. Тасдиқи вуруд
# =============================================================================
def validate_provider_code(code: Any) -> str:
    """Коди provider аз РЕЕСТР — вагарна ``422``.

    ``422``, на ``400``: JSON комилан дуруст аст, вале қимат ба каталоги
    маҳсулот рост намеояд — ҳамон зинаи ``api_scope_unknown`` ва
    ``webhook_event_unknown``.
    """
    value = str(code or "").strip()
    if not value:
        raise err.BusinessRuleViolation(
            "Коди provider ҳатмист.",
            details={"field": "provider_code", "reason": "empty"},
        )
    if not is_known_provider(value):
        raise err.BusinessRuleViolation(
            "Чунин provider вуҷуд надорад.",
            details={
                "field": "provider_code",
                "reason": "unknown_provider",
                "known": list(PROVIDER_REGISTRY),
            },
        )
    return value


def validate_settings(value: Any) -> dict[str, Any]:
    """``settings`` бояд объект бошад ва ҲЕҶ калиди ба сирр монанд надошта бошад.

    Калиди шубҳанок РАД мешавад, на ниқоб карда мешавад. Ниқоб маънои онро
    дошт, ки сирр ҳамоно дар ҷадвал нишастааст ва танҳо аз ҷавоби API пинҳон
    аст — яъне ``dumpdata``, нусхаи захиравӣ ва хондани мустақими база онро
    ҳамоно мебароварданд. Ҷои сирр ``ApiKey.secret_hash`` ва
    ``WebhookEndpoint.secret_encrypted`` аст.
    """
    if value in (None, ""):
        return {}
    if not isinstance(value, dict):
        raise err.BusinessRuleViolation(
            "``settings`` бояд объект бошад.",
            details={"field": "settings", "reason": "not_an_object"},
        )
    if len(value) > _MAX_SETTINGS_KEYS:
        raise err.BusinessRuleViolation(
            "Танзимот аз ҳад зиёд калид дорад.",
            details={"field": "settings", "reason": "too_many", "max": _MAX_SETTINGS_KEYS},
        )
    forbidden = sorted(key for key in value if _SECRET_KEY_PATTERN.search(str(key)))
    if forbidden:
        raise err.BusinessRuleViolation(
            "Дар ``settings`` сирр нигоҳ дошта намешавад.",
            details={"field": "settings", "reason": "secret_like_key", "keys": forbidden},
        )
    return dict(value)


def validate_requested_status(raw: Any) -> str:
    """Танҳо ду ҳолати ДАСТӢ: ``connected`` ⇄ ``disconnected``.

    ``error`` хулосаи СИСТЕМА аст (ниг. ``resolve_connection_state``) ва
    гузоштани он аз API маънои онро медод, ки ҳолати хато тамғаи дилхоҳ аст —
    ҳамон қоидаи ``WebhookEndpointStatus.DISABLED_BY_FAILURES``.
    """
    value = str(raw or "")
    if value not in (CompanyIntegrationStatus.CONNECTED, CompanyIntegrationStatus.DISCONNECTED):
        raise err.BusinessRuleViolation(
            "Ин ҳолати пайваст дастӣ гузошта намешавад.",
            details={"field": "status", "allowed": ["connected", "disconnected"]},
        )
    return value


# =============================================================================
# 4. CRUD-и пайваст
# =============================================================================
def _audit_values(connection: CompanyIntegration) -> dict[str, Any]:
    """Танҳо майдонҳои БЕХАТАР — рӯйхати ОШКОР, на ``model_to_dict``.

    Ҳамон қарордоди ``services_webhook._audit_values``: майдони нав худ аз худ
    ба audit намеафтад. ``settings`` пурра меравад, зеро он бо
    ``validate_settings`` аллакай аз сирр тоза аст.
    """
    return {
        "provider_code": connection.provider_code,
        "status": connection.status,
        "settings": dict(connection.settings or {}),
        "is_demo": connection.is_demo,
        "connected_at": connection.connected_at.isoformat() if connection.connected_at else None,
    }


@transaction.atomic
def create_connection(
    company,
    *,
    provider_code: Any,
    settings: Any = None,
    is_demo: bool = False,
    actor=None,
    request=None,
) -> CompanyIntegration:
    """Пайванди нав. Такрори provider → ``409``.

    ``409``, на ``422``: дархост комилан дуруст аст ва танҳо бо ҲОЛАТИ ҷории
    система ихтилоф дорад — мизоҷ бояд сатри мавҷударо таҳрир кунад, на
    баданро. Санҷиш ба ``IntegrityError``-и БАЗА такя мекунад, на ба
    ``exists()``: ду дархости ҳамзамон санҷиши пешакиро ҳарду мегузаронданд.
    """
    code = validate_provider_code(provider_code)
    clean_settings = validate_settings(settings)
    now = timezone.now()
    try:
        with transaction.atomic():
            connection = CompanyIntegration.objects.create(
                company=company,
                provider_code=code,
                # Пайванди нав фавран ``connected`` эълон мешавад: сохтани он
                # маҳз амали «ман инро пайваст мекунам» аст. Ҳолати ВОҚЕӢ
                # ҳамоно дар хониш ҳисоб мешавад ва агар объекти пуштибон
                # набошад, ҷавоб ``error`` медиҳад — на ``connected``-и дурӯғ.
                status=CompanyIntegrationStatus.CONNECTED,
                connected_at=now,
                settings=clean_settings,
                is_demo=bool(is_demo),
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError as exc:
        raise err.Conflict(
            "Ин provider аллакай пайваст шудааст.",
            details={"field": "provider_code", "reason": "duplicate", "provider_code": code},
        ) from exc

    audit.record(
        "integration.connection.create",
        company=company,
        actor=actor,
        entity_type="CompanyIntegration",
        entity_id=connection.pk,
        entity_label=connection.provider_code,
        new_values=_audit_values(connection),
        category="integration",
        request=request,
    )
    return connection


@transaction.atomic
def update_connection(
    connection: CompanyIntegration,
    *,
    data: dict[str, Any],
    actor=None,
    request=None,
) -> CompanyIntegration:
    """``PATCH``. ``connection`` бояд АЛЛАКАЙ бо ``lock_and_check`` қулф шуда бошад.

    ``provider_code`` тағйир НАМЕЁБАД ва дар serializer умуман нест: иваз
    кардани он маънои пайванди ТАМОМАН дигарро дошт ва таърихи
    ``connected_at``-ро дурӯғ мекард. Роҳи дуруст — ҳазф ва сохтани нав.
    """
    old = _audit_values(connection)
    fields: list[str] = []

    if "status" in data:
        new_status = validate_requested_status(data["status"])
        if (
            new_status == CompanyIntegrationStatus.CONNECTED
            and connection.status != CompanyIntegrationStatus.CONNECTED
        ):
            connection.connected_at = timezone.now()
            fields.append("connected_at")
        connection.status = new_status
        fields.append("status")
    if "settings" in data:
        connection.settings = validate_settings(data["settings"])
        fields.append("settings")
    if "last_sync_at" in data:
        connection.last_sync_at = data["last_sync_at"]
        fields.append("last_sync_at")

    connection.bump_version()
    connection.updated_by = actor
    fields += ["row_version", "updated_by", "updated_at"]
    connection.save(update_fields=sorted(set(fields)))

    audit.record(
        "integration.connection.update",
        company=connection.company,
        actor=actor,
        entity_type="CompanyIntegration",
        entity_id=connection.pk,
        entity_label=connection.provider_code,
        old_values=old,
        new_values=_audit_values(connection),
        category="integration",
        request=request,
    )
    return connection


@transaction.atomic
def delete_connection(connection: CompanyIntegration, *, actor=None, request=None) -> None:
    """Soft-delete. Калид ва endpoint ДАСТ НАМЕХӮРАНД — қасдан.

    Ҳазфи пайванд эълони «ман дигар ин интегратсияро истифода намебарам» аст.
    Агар он якҷоя калидҳо ва endpoint-ҳоро мекушт, як клик метавонист чанд
    канали воқеиро (ки шояд системаи дигар ҳам истифода мебарад) хомӯш кунад.
    Куштани эътимоднома амали ОШКОРИ ҷудост: ``POST /api-keys/{id}/revoke/``.
    """
    old = _audit_values(connection)
    connection.soft_delete(by=actor)
    audit.record(
        "integration.connection.delete",
        company=connection.company,
        actor=actor,
        entity_type="CompanyIntegration",
        entity_id=connection.pk,
        entity_label=connection.provider_code,
        old_values=old,
        category="integration",
        severity="warning",
        request=request,
    )
