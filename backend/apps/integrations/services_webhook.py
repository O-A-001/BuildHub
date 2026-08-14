"""Давраи ҳаёти webhook: сабт, ротатсия, навбат, такрор (Phase 12, §W1-B).

*** ЧАРО ҲАМА ЧИЗ ДАР ҚАБАТИ СЕРВИС, НА ДАР SERIALIZER ***

Ба ``WebhookEndpoint`` се роҳ мерасад: view-и ``POST``, view-и ``PATCH`` ва
(дар мавҷи оянда) команда/сид. Агар дарвозаи SSRF ё санҷиши каталоги рӯйдодҳо
дар serializer мебуд, роҳи сеюм онро гум мекард — ва маҳз он роҳ бе назорати
одам иҷро мешавад. Аз ин рӯ ``validate_url``/``validate_events``/
``validate_headers`` ин ҷоянд ва view танҳо шакли JSON-ро месанҷад.

*** СИРР ЯК БОР — ҲАМОН ҚАРОРДОДИ ``services_api_key`` ***

``create_endpoint`` ва ``rotate_secret`` ҷуфти ``(объект, сатри ХОМ)``
бармегардонанд. Сатри хом дар ҳеҷ ҷо (log, audit, ``__str__``) намемонад;
``_audit_values`` ошкоро танҳо майдонҳои БЕХАТАРро мебарорад ва тести
``test_secret_never_leaks`` ҳамин рӯйхатро месанҷад.

*** ЧАРО ``enqueue_event`` ДАР ``on_commit`` ***

Рӯйдод ФАКТи анҷомёфтаро эълон мекунад. Агар task пеш аз commit партофта
шавад, worker метавонад пеш аз навишта шудани сатр онро гирад (навбат аз база
тезтар аст) — ва мизоҷ ``invoice.paid``-и рӯйдодеро мегирифт, ки транзаксияи он
баъд rollback шуд. Ҳамон қарордоди ``notify_after_commit``-и Phase 5–11.
"""

from __future__ import annotations

import base64
import hashlib
import logging
import uuid
from typing import Any

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils import generate_token, safe_json

from .event_catalog import is_known_event
from .models_webhook import (
    FORBIDDEN_EXTRA_HEADERS,
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from .ssrf import validate_webhook_url

log = logging.getLogger("buildhub.integrations.webhook")

__all__ = [
    "MAX_EXTRA_HEADERS",
    "SECRET_BYTES",
    "SECRET_PREFIX_LENGTH",
    "TEST_EVENT_CODE",
    "create_endpoint",
    "decrypt_secret",
    "delete_endpoint",
    "enqueue_event",
    "enqueue_test_event",
    "generate_secret",
    "replay_delivery",
    "rotate_secret",
    "update_endpoint",
    "validate_events",
    "validate_headers_extra",
]

#: 32 байт → 43 аломати urlsafe. Ҳамон буҷаи энтропияи ``ApiKey``.
SECRET_BYTES = 32
#: Чанд аломати сирр ОШКОР мемонад (танҳо барои шинохти визуалӣ).
SECRET_PREFIX_LENGTH = 4
#: Префикси инсонхон — мизоҷ дар ``.env`` фавран мефаҳмад, ки ин чист, ва
#: сканери сирри GitHub метавонад қоидаи худро ба ҳамин намуна бандад.
SECRET_LABEL = "whsec_"

#: Ҳадди ``headers_extra`` — сарлавҳаҳои бешумор дархостро варам мекунанд.
MAX_EXTRA_HEADERS = 10

#: Рӯйдоди САНҶИШӢ. Он дар ``EVENT_CATALOG`` НЕСТ ва набояд бошад: каталог
#: рӯйдодҳои ДОМЕНро мебарад, ва иҷозати обуна ба «ping» маънои онро дошт, ки
#: endpoint метавонад танҳо ба ping обуна шавад ва ҳеҷ гоҳ маълумоти воқеӣ
#: нагирад. ``POST /test/`` ҳамеша БЕЗ обуна мефиристад.
TEST_EVENT_CODE = "integration.ping"


# =============================================================================
# Рамзгузорӣ
# =============================================================================
def _fernet() -> Fernet:
    """Ҳамон намунаи ``apps/authentication/crypto.py``.

    Калид аз ``WEBHOOK_ENCRYPTION_KEY`` бо SHA-256 ҳосил мешавад, то ҳар сатри
    муҳит калиди дурусти 32-байтӣ диҳад. ``config/settings/production.py``
    пешфарзи dev-ро рад мекунад.
    """
    digest = hashlib.sha256(str(settings.WEBHOOK_ENCRYPTION_KEY).encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode("utf-8")).decode("ascii")


def decrypt_secret(token: str) -> str:
    """Сирри хом аз база. Хатои рамзкушоӣ ХОМӮШОНА нодида гирифта НАМЕШАВАД.

    Агар ``WEBHOOK_ENCRYPTION_KEY`` иваз шуда бошад, ҳамаи имзоҳо ғалат
    мешаванд. Беҳтар аст, ки таҳвил бо хатои ошкор афтад, назар ба он ки
    мизоҷ соатҳо имзои нодурустро рад кунад.
    """
    try:
        return _fernet().decrypt(str(token).encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError, TypeError) as exc:
        raise err.WebhookSecretRotationFailed(
            "Сирри webhook кушода нашуд — калиди рамзгузорӣ мувофиқат намекунад."
        ) from exc


def generate_secret() -> str:
    """``whsec_<43 аломат>``."""
    return f"{SECRET_LABEL}{generate_token(SECRET_BYTES)}"


def _prefix_of(secret: str) -> str:
    """Чор аломати аввали қисми ТАСОДУФӢ (бе тамғаи ``whsec_``)."""
    body = secret[len(SECRET_LABEL) :] if secret.startswith(SECRET_LABEL) else secret
    return body[:SECRET_PREFIX_LENGTH]


# =============================================================================
# Тасдиқи вуруд
# =============================================================================
def validate_events(events: Any) -> list[str]:
    """Кодҳоро месанҷад ва тартиби устувор (алифбоӣ, бе такрор) мебахшад.

    Тартиби воридшуда қасдан партофта мешавад — ҳамон сабаби
    ``services_api_key.validate_scopes``: диффи танзимот набояд фарқияти
    бардурӯғ нишон диҳад.
    """
    codes = [str(code).strip() for code in (events or ()) if str(code).strip()]
    if not codes:
        raise err.WebhookEventUnknown(
            "Рӯйхати рӯйдодҳо холӣ аст.",
            details={"field": "events", "reason": "empty"},
        )
    unknown = sorted({code for code in codes if not is_known_event(code)})
    if unknown:
        raise err.WebhookEventUnknown(details={"field": "events", "unknown": unknown})
    return sorted(set(codes))


def validate_headers_extra(headers: Any) -> dict[str, str]:
    """``headers_extra``-ро месанҷад — ниг. ``FORBIDDEN_EXTRA_HEADERS``.

    422 бармегардад, на 400: сохти JSON комилан дуруст аст, вале МАЗМУНи он
    қоидаи бехатариро вайрон мекунад.
    """
    if headers in (None, ""):
        return {}
    if not isinstance(headers, dict):
        raise err.BusinessRuleViolation(
            "``headers_extra`` бояд объект бошад.",
            details={"field": "headers_extra", "reason": "not_an_object"},
        )
    if len(headers) > MAX_EXTRA_HEADERS:
        raise err.BusinessRuleViolation(
            "Сарлавҳаҳои иловагӣ аз ҳад зиёданд.",
            details={"field": "headers_extra", "reason": "too_many", "max": MAX_EXTRA_HEADERS},
        )
    cleaned: dict[str, str] = {}
    for key, value in headers.items():
        name = str(key).strip()
        lowered = name.lower()
        if not name:
            continue
        if lowered in FORBIDDEN_EXTRA_HEADERS or lowered.startswith("x-buildhub-"):
            raise err.BusinessRuleViolation(
                "Ин сарлавҳа дар webhook манъ аст.",
                details={"field": "headers_extra", "reason": "forbidden_header", "header": name},
            )
        cleaned[name] = str(value)
    return cleaned


def validate_url(url: str) -> str:
    """Дарвозаи SSRF. Танҳо сатри тозашуда бармегардад — ҳадаф не.

    Суроғаҳои ҳалшуда (``ValidatedTarget.addresses``) ба даъваткунанда дода
    НАМЕШАВАНД: онҳо ба база/ҷавоб афтода метавонистанд ва харитаи DNS-и
    дохилиро ошкор мекарданд.
    """
    return validate_webhook_url(url).url


# =============================================================================
# Audit
# =============================================================================
def _audit_values(endpoint: WebhookEndpoint) -> dict[str, Any]:
    """Танҳо майдонҳои БЕХАТАР — рӯйхати ОШКОР, на ``model_to_dict``.

    ``model_to_dict`` доми классикӣ мебуд: майдони нави ``secret_*`` худ аз худ
    ба audit меафтод ва ҳеҷ кас пай намебурд. Ин ҷо рӯйхат дастӣ аст ва
    ``test_secret_never_leaks`` онро месанҷад.
    """
    return {
        "name": endpoint.name,
        "url": endpoint.url,
        "events": list(endpoint.events or ()),
        "status": endpoint.status,
        "description": endpoint.description,
        "headers_extra_keys": sorted((endpoint.headers_extra or {}).keys()),
        "secret_prefix": endpoint.secret_prefix,
    }


# =============================================================================
# CRUD
# =============================================================================
@transaction.atomic
def create_endpoint(
    company,
    *,
    name: str,
    url: str,
    events: Any,
    description: str = "",
    headers_extra: Any = None,
    actor=None,
    request=None,
) -> tuple[WebhookEndpoint, str]:
    """Endpoint-и нав + сирри ХОМ (як бор)."""
    clean_url = validate_url(url)
    clean_events = validate_events(events)
    clean_headers = validate_headers_extra(headers_extra)

    secret = generate_secret()
    endpoint = WebhookEndpoint.objects.create(
        company=company,
        name=name,
        url=clean_url,
        secret_encrypted=encrypt_secret(secret),
        secret_prefix=_prefix_of(secret),
        events=clean_events,
        description=description or "",
        headers_extra=clean_headers,
        status=WebhookEndpointStatus.ACTIVE,
        created_by=actor,
        updated_by=actor,
    )
    audit.record(
        "integration.webhook.create",
        company=company,
        actor=actor,
        entity_type="WebhookEndpoint",
        entity_id=endpoint.pk,
        entity_label=endpoint.name,
        new_values=_audit_values(endpoint),
        category="integration",
        request=request,
    )
    return endpoint, secret


@transaction.atomic
def update_endpoint(
    endpoint: WebhookEndpoint,
    *,
    data: dict[str, Any],
    actor=None,
    request=None,
) -> WebhookEndpoint:
    """``PATCH``. ``endpoint`` бояд АЛЛАКАЙ бо ``lock_and_check`` қулф шуда бошад."""
    old = _audit_values(endpoint)
    fields: list[str] = []

    if "name" in data:
        endpoint.name = data["name"]
        fields.append("name")
    if "description" in data:
        endpoint.description = data["description"] or ""
        fields.append("description")
    if "url" in data:
        endpoint.url = validate_url(data["url"])
        fields.append("url")
    if "events" in data:
        endpoint.events = validate_events(data["events"])
        fields.append("events")
    if "headers_extra" in data:
        endpoint.headers_extra = validate_headers_extra(data["headers_extra"])
        fields.append("headers_extra")
    if "status" in data:
        endpoint.status = _resolve_status_change(endpoint, data["status"])
        fields.append("status")
        if endpoint.status == WebhookEndpointStatus.ACTIVE:
            # Фаъолсозии дастӣ ҳисобкунакро сифр мекунад — вагарна endpoint-и
            # барқароршуда пас аз ЯК нокомӣ дубора хомӯш мешуд.
            endpoint.consecutive_failures = 0
            endpoint.disabled_at = None
            fields += ["consecutive_failures", "disabled_at"]

    endpoint.bump_version()
    endpoint.updated_by = actor
    fields += ["row_version", "updated_by", "updated_at"]
    endpoint.save(update_fields=sorted(set(fields)))

    audit.record(
        "integration.webhook.update",
        company=endpoint.company,
        actor=actor,
        entity_type="WebhookEndpoint",
        entity_id=endpoint.pk,
        entity_label=endpoint.name,
        old_values=old,
        new_values=_audit_values(endpoint),
        category="integration",
        request=request,
    )
    return endpoint


def _resolve_status_change(endpoint: WebhookEndpoint, raw: Any) -> str:
    """Танҳо ду гузариши ДАСТӢ иҷозат доранд: ``active`` ⇄ ``paused``.

    ``disabled_by_failures``-ро одам гузошта НАМЕТАВОНАД: он қарори СИСТЕМА
    аст ва иҷозати дастӣ маънои онро медод, ки ҳисобкунаки нокомӣ дурӯғ
    мегӯяд. Барқарорсозӣ ба ``active`` бошад иҷозат аст — маҳз ҳамин роҳи
    расмии «ман суроғаро ислоҳ кардам» мебошад.
    """
    value = str(raw or "")
    if value not in (WebhookEndpointStatus.ACTIVE, WebhookEndpointStatus.PAUSED):
        raise err.BusinessRuleViolation(
            "Ин ҳолати webhook дастӣ гузошта намешавад.",
            details={"field": "status", "allowed": ["active", "paused"]},
        )
    return value


@transaction.atomic
def rotate_secret(
    endpoint: WebhookEndpoint, *, actor=None, request=None
) -> tuple[WebhookEndpoint, str]:
    """Сирри нав (як бор). Сирри кӯҳна ФАВРАН эътибори худро гум мекунад.

    Бе «давраи имтиёзӣ» — ҳамон далели ``rotate_api_key``: ротатсия маҳз пас
    аз фошшавӣ иҷро мешавад ва ҳар дақиқаи иловагӣ дари кушода аст. Мизоҷе, ки
    гузариши нармтар мехоҳад, endpoint-и ДУЮМ месозад.
    """
    secret = generate_secret()
    endpoint.secret_encrypted = encrypt_secret(secret)
    endpoint.secret_prefix = _prefix_of(secret)
    endpoint.bump_version()
    endpoint.updated_by = actor
    endpoint.save(
        update_fields=[
            "secret_encrypted",
            "secret_prefix",
            "row_version",
            "updated_by",
            "updated_at",
        ]
    )
    audit.record(
        "integration.webhook.rotate_secret",
        company=endpoint.company,
        actor=actor,
        entity_type="WebhookEndpoint",
        entity_id=endpoint.pk,
        entity_label=endpoint.name,
        # ДИҚҚАТ: танҳо ПРЕФИКС. Сирри хом ин ҷо ҳеҷ гоҳ намеояд.
        new_values={"secret_prefix": endpoint.secret_prefix},
        category="integration",
        severity="warning",
        request=request,
    )
    return endpoint, secret


@transaction.atomic
def delete_endpoint(endpoint: WebhookEndpoint, *, actor=None, request=None) -> None:
    """Soft-delete + партофтани навбати нотамом.

    Таҳвилҳои ``pending`` ба ``dropped`` мераванд, на ба ``failed``: онҳо
    НОКОМ нашудаанд, балки бемаъно шуданд. Фарқ дар журнали дастгирӣ муҳим
    аст — ``failed`` соҳибро ба ҷустуҷӯи камбудии сервери худаш мефиристад.
    """
    old = _audit_values(endpoint)
    WebhookDelivery.objects.filter(
        endpoint=endpoint,
        status__in=[WebhookDeliveryStatus.PENDING, WebhookDeliveryStatus.DELIVERING],
    ).update(
        status=WebhookDeliveryStatus.DROPPED,
        completed_at=timezone.now(),
        next_attempt_at=None,
        updated_at=timezone.now(),
    )
    endpoint.soft_delete(by=actor)
    audit.record(
        "integration.webhook.delete",
        company=endpoint.company,
        actor=actor,
        entity_type="WebhookEndpoint",
        entity_id=endpoint.pk,
        entity_label=endpoint.name,
        old_values=old,
        category="integration",
        severity="warning",
        request=request,
    )


# =============================================================================
# Навбат
# =============================================================================
def _clean_payload(payload: Any) -> dict:
    """Payload пеш аз БАЗА тоза мешавад, на пеш аз фиристодан.

    ``safe_json`` ҳамон ниқобкунандаи audit аст (``password``, ``token``,
    ``secret``…). Тозакунӣ маҳз ин ҷо аст, зеро сатри ``WebhookDelivery`` дар
    UI-и «журнали таҳвил» намоён мешавад ва он ҷо иҷозати ``view_deliveries``
    (хатари ПАСТ) кофист — яъне назар ба худи маълумоти домен доираи васеътар.
    """
    cleaned = safe_json(payload if payload is not None else {})
    return cleaned if isinstance(cleaned, dict) else {"value": cleaned}


def _schedule(delivery_ids: list[Any]) -> None:
    """Task-ҳоро ПАС аз commit мепартояд — ниг. docstring-и модул."""

    def _fire() -> None:
        from .tasks_webhook import deliver_webhook

        for delivery_id in delivery_ids:
            try:
                deliver_webhook.delay(str(delivery_id))
            except Exception:  # pragma: no cover — брокер дастнорас
                # Сатр дар база ``pending`` мемонад ва ``sweep_webhook_retries``
                # онро мегирад. Маҳз барои ҳамин sweep вуҷуд дорад.
                log.warning("webhook_enqueue_failed", extra={"delivery_id": str(delivery_id)})

    transaction.on_commit(_fire)


def enqueue_event(
    company,
    event_code: str,
    payload: Any,
    *,
    event_id: Any = None,
) -> list[WebhookDelivery]:
    """Барои ҳар endpoint-и ФАЪОЛИ обуна як ``WebhookDelivery`` месозад.

    Рӯйдоди НОШИНОС хомӯшона партофта мешавад ва танҳо log мегирад: ин функсия
    аз қабати домен даъват мешавад ва истисно дар он ҷо метавонист транзаксияи
    тиҷоратиро (пардохт, шартнома) афтонад. Санҷиши қатъӣ дар ҷои ДИГАР аст —
    ҳангоми ОБУНА (``validate_events``), ва он ҷо 422 медиҳад.

    ``event_id`` идемпотентии тарафи ФИРИСТАНДА аст: даъвати такрорӣ бо ҳамон
    ``event_id`` сатри дуюм намесозад (``uq_webhook_delivery_endpoint_event``).
    """
    if not is_known_event(event_code) and event_code != TEST_EVENT_CODE:
        log.warning("webhook_unknown_event", extra={"event_code": event_code})
        return []

    endpoints = [
        endpoint
        for endpoint in WebhookEndpoint.objects.for_company(company).filter(
            status=WebhookEndpointStatus.ACTIVE
        )
        if endpoint.subscribes_to(event_code)
    ]
    if not endpoints:
        return []

    identifier = uuid.UUID(str(event_id)) if event_id else uuid.uuid4()
    clean = _clean_payload(payload)
    created: list[WebhookDelivery] = []
    for endpoint in endpoints:
        delivery = _create_delivery(endpoint, event_code, clean, identifier)
        if delivery is not None:
            created.append(delivery)

    _schedule([delivery.pk for delivery in created])
    return created


def _create_delivery(
    endpoint: WebhookEndpoint,
    event_code: str,
    payload: dict,
    event_id: uuid.UUID,
    *,
    replay_of: WebhookDelivery | None = None,
) -> WebhookDelivery | None:
    """Як сатри навбат. Такрори ``event_id`` → ``None`` (на истисно).

    ``IntegrityError`` дар ``atomic``-и ДОХИЛӢ гирифта мешавад: бе он тамоми
    транзаксияи беруна (масалан пардохти ҳисобнома) вайрон мешуд — рӯйдоди
    такрорӣ набояд амали тиҷоратиро афтонад.
    """
    try:
        with transaction.atomic():
            return WebhookDelivery.objects.create(
                company=endpoint.company,
                endpoint=endpoint,
                event_code=event_code,
                event_id=event_id,
                payload=payload,
                status=WebhookDeliveryStatus.PENDING,
                next_attempt_at=timezone.now(),
                replay_of=replay_of,
            )
    except IntegrityError:
        log.info(
            "webhook_delivery_duplicate",
            extra={"endpoint_id": str(endpoint.pk), "event_id": str(event_id)},
        )
        return None


def enqueue_test_event(endpoint: WebhookEndpoint, *, actor=None) -> WebhookDelivery:
    """``POST /webhooks/{id}/test/`` — таҳвили ВОҚЕӢ месозад.

    Ҳеҷ «фиристода шуд»-и бардурӯғ: сатри ``WebhookDelivery`` сохта мешавад ва
    ҳамон ``deliver_webhook``-и муқаррарӣ ба он мерасад. Обуна санҷида
    НАМЕШАВАД — ``integration.ping`` дар каталог нест ва ҳеҷ кас ба он обуна
    шуда наметавонад (ниг. ``TEST_EVENT_CODE``).
    """
    if endpoint.status != WebhookEndpointStatus.ACTIVE:
        raise err.WebhookDisabled(details={"status": endpoint.status})

    delivery = _create_delivery(
        endpoint,
        TEST_EVENT_CODE,
        {
            "endpoint_id": str(endpoint.pk),
            "company_id": str(endpoint.company_id),
            "sent_at": timezone.now().isoformat(),
            "actor_id": str(getattr(actor, "pk", "") or ""),
        },
        uuid.uuid4(),
    )
    if delivery is None:  # pragma: no cover — ``event_id``-и нав ҳамеша ягона
        raise err.Conflict("Таҳвили санҷишӣ сохта нашуд.")
    _schedule([delivery.pk])
    return delivery


def replay_delivery(delivery: WebhookDelivery, *, actor=None, request=None) -> WebhookDelivery:
    """Таҳвили НАВ месозад; сатри кӯҳна ДАСТ НАМЕХӮРАД.

    Тағйир додани сатри кӯҳна (сифр кардани ``attempt_count``) содатар мебуд,
    вале таърихро нест мекард: пас аз ҳодиса маълум намешуд, ки кӯшиши аввал
    кай ва бо кадом ҷавоб афтод. ``replay_of`` занҷирро нигоҳ медорад.
    """
    endpoint = delivery.endpoint
    if endpoint.deleted_at is not None or endpoint.status != WebhookEndpointStatus.ACTIVE:
        raise err.WebhookReplayNotAllowed(details={"reason": "endpoint_disabled"})
    if delivery.status in (WebhookDeliveryStatus.PENDING, WebhookDeliveryStatus.DELIVERING):
        # Такрори сатре, ки ҳанӯз дар навбат аст, ду таҳвили ҳамзамон медод.
        raise err.WebhookReplayNotAllowed(details={"reason": delivery.status})

    replay = _create_delivery(
        endpoint,
        delivery.event_code,
        delivery.payload or {},
        uuid.uuid4(),
        replay_of=delivery,
    )
    if replay is None:  # pragma: no cover — ``event_id``-и нав ҳамеша ягона
        raise err.Conflict("Такрори таҳвил сохта нашуд.")
    audit.record(
        "integration.webhook.replay",
        company=endpoint.company,
        actor=actor,
        entity_type="WebhookDelivery",
        entity_id=replay.pk,
        entity_label=delivery.event_code,
        new_values={"replay_of": str(delivery.pk), "endpoint": str(endpoint.pk)},
        category="integration",
        request=request,
    )
    _schedule([replay.pk])
    return replay
