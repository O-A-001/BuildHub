"""Огоҳиномаҳои дохилии Маркази назорат (Phase 10.6).

Ҳамон қарордоди ``apps/workforce/notifications.py`` (Phase 8) ва
``apps/finance/notifications.py`` (Phase 7):

* ``events.py`` пахши ЯКБОРАи realtime аст; ин ҷо сатри УСТУВОР сохта
  мешавад — роҳбари офлайн пагоҳ ҳам мебинад;
* ИДЕМПОТЕНТӢ бо ``data["dedupe_key"]``: retry-и Celery, иҷрои такрории
  ``evaluate_rules`` ва такрори дархост огоҳиномаи дуюм намесозанд;
* ``body`` ҲАМЕША холист ва ``data`` аз ҳамон филтри ``events.scrub_payload``
  мегузарад — корбари онлайн ва офлайн як шаклро мебинанд ва ҳарду БЕ PII;
* гиранда ҳамеша аз ``resolve_users`` мегузарад — танҳо узви ФАЪОЛИ ҳамин
  ширкат.

*** ЧАРО ТАНҲО ``critical`` ***

Огоҳиномаи in-app захираи маҳдуд аст: агар ҳар ``warning`` онро мегирифт,
роҳбар пас аз як ҳафта тамоми каналро хомӯш мекард ва ``critical`` низ гум
мешуд. Сатҳҳои поинтар дар inbox (``GET /executive/inbox/``) мемонанд —
он ҷо онҳо шумурда мешаванд, вале зангӯла намезананд.

*** ЧАРО ГИРАНДА АЗ ``executive.manage_alerts`` МЕОЯД ***

Соҳиби ``executive.view`` метавонад даҳҳо нафар бошад (ҳар прораб). Огоҳии
критикӣ ба касе меравад, ки ВАКОЛАТИ бастани онро дорад — вагарна огоҳинома
ба одамоне мерафт, ки бо он ҳеҷ кор карда наметавонанд.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable, Mapping
from typing import Any, Final

from django.db import transaction

from apps.notifications.models import Notification
from apps.procurement.notifications import permission_holder_ids, resolve_users

from . import events

log = logging.getLogger("buildhub.executive")

#: Калиди идемпотентӣ дар ``Notification.data``.
DEDUPE_FIELD: Final = "dedupe_key"

#: ``Notification.title`` дар база ``max_length=255`` аст (ниг. Phase 5).
TITLE_MAX_LENGTH: Final = 255

#: Иҷозати гирандаи пешфарз — ниг. docstring-и модул.
MANAGE_ALERTS_PERMISSION: Final = "executive.manage_alerts"
MANAGE_RISKS_PERMISSION: Final = "executive.manage_risks"

#: Сарлавҳаи кӯтоҳи ҳар рӯйдод — матни СТАТИКӢ, бе ҳеҷ маълумоти объект.
EVENT_LABELS: Final[Mapping[str, str]] = {
    events.ALERT_CREATED: "Огоҳии критикии Маркази назорат",
    events.ALERT_RESOLVED: "Огоҳии Маркази назорат ҳал шуд",
    events.RISK_CREATED: "Хатари нав дар феҳрист",
}


def dedupe_key(event: str, entity_id: Any, marker: Any = None) -> str:
    """Калиди такрорнашавандаи як ҳодиса."""
    return f"{event}:{entity_id}:{'-' if marker is None else marker}"


def _truncate(value: str) -> str:
    return value if len(value) <= TITLE_MAX_LENGTH else value[: TITLE_MAX_LENGTH - 1] + "…"


def notify_executive(
    *,
    company: Any,
    event: str,
    entity_id: Any,
    recipients: Iterable[Any],
    marker: Any = None,
    data: Mapping[str, Any] | None = None,
    actor: Any = None,
) -> list[Notification]:
    """Огоҳиномаи ИДЕМПОТЕНТИРО барои як гурӯҳи гирандагон месозад.

    Санҷиши такрор ЯК пурсиш барои ҳамаи гирандагон аст — на пурсиш ба ҳар
    нафар (ҳамон қарори ``notify_workforce``).
    """
    if event not in events.EVENTS:
        raise ValueError(f"unknown executive event: {event!r}")
    actor_pk = getattr(actor, "pk", None)
    targets = []
    seen: set[Any] = set()
    for recipient in recipients or ():
        pk = getattr(recipient, "pk", None)
        if pk is None or pk == actor_pk or pk in seen:
            continue
        seen.add(pk)
        targets.append(recipient)
    if not targets:
        return []

    from apps.notifications import services as notification_services

    key = dedupe_key(event, entity_id, marker)
    payload = events.scrub_payload(data)
    payload[DEDUPE_FIELD] = key
    payload["event"] = event

    delivered = set(
        Notification.objects.filter(
            company=company,
            type=event,
            recipient__in=targets,
            **{f"data__{DEDUPE_FIELD}": key},
        ).values_list("recipient_id", flat=True)
    )
    title = _truncate(EVENT_LABELS.get(event, "Маркази назорат"))
    created: list[Notification] = []
    for recipient in sorted(targets, key=lambda item: str(item.pk)):
        if recipient.pk in delivered:
            continue
        created.append(
            notification_services.notify(
                company=company,
                recipient=recipient,
                type=event,
                title=title,
                body="",  # қасдан холӣ — матни огоҳӣ аз назорати дастрасӣ намегузарад
                data=dict(payload),
            )
        )
    return created


def emit_critical_alert(alert: Any, *, actor: Any = None) -> None:
    """Огоҳиномаи in-app барои огоҳии КРИТИКӢ — ҳамеша ПАС аз commit.

    Пас аз commit, зеро огоҳинома ФАКТи анҷомёфтаро эълон мекунад: rollback-и
    баъдӣ сатри огоҳиномаро бекор мекард, вале зангӯла аллакай задагӣ буд
    (ҳамон қарори Phase 5–9).
    """
    company_id = alert.company_id
    recipient_ids = sorted(
        set(permission_holder_ids(company_id, MANAGE_ALERTS_PERMISSION)), key=str
    )
    if not recipient_ids:
        return
    payload = {
        "alert_id": str(alert.pk),
        "project_id": str(alert.project_id) if alert.project_id else None,
        "severity": alert.severity,
        "category": alert.category,
        "status": alert.status,
    }

    def _emit() -> None:
        try:
            notify_executive(
                company=alert.company,
                event=events.ALERT_CREATED,
                entity_id=alert.pk,
                recipients=resolve_users(alert.company, recipient_ids),
                # Нишонаи гузариш = ШИДДАТ: як огоҳӣ бо ҳамон шиддат як
                # огоҳинома мегирад, ҳар қадар ки такрор шавад (§64).
                marker=alert.severity,
                data=payload,
                actor=actor,
            )
        except Exception:
            log.debug("executive_notify_failed", extra={"executive_event": events.ALERT_CREATED})

    transaction.on_commit(_emit)


def publish_webhook(company_id: Any, event: str, payload: Mapping[str, Any]) -> None:
    """Рӯйдоди executive-ро ба муҳаррики webhook мефиристад — пас аз commit.

    *** ЧАРО НА ДАР ``emit_critical_alert`` ***

    ``emit_critical_alert`` танҳо барои огоҳии КРИТИКӢ даъват мешавад ва танҳо
    як коди ``alert.created``-ро мебарад. Рӯйдодҳои ``alert.resolved`` ва
    ``risk.*`` умуман аз он ҷо намегузаранд — онҳо мустақим ба
    ``events.broadcast_executive`` мераванд. Аз ин рӯ ин ҷо функсияи ҶУДО аст
    ва ``services_alert``/``services_risk`` онро дар паҳлӯи ҳар пахш даъват
    мекунанд: обунаи webhook набояд аз шиддати огоҳӣ вобаста бошад.

    Варианти ``after_commit``: ``services_alert``/``services_risk`` ҳангоми
    пахш ҳанӯз дар ``@transaction.atomic`` мебошанд.
    """
    try:
        from apps.integrations.hooks import publish_domain_event_after_commit

        publish_domain_event_after_commit(company_id, event, payload)
    except Exception:
        log.warning("executive_webhook_failed", extra={"executive_event": event})


__all__ = [
    "DEDUPE_FIELD",
    "EVENT_LABELS",
    "MANAGE_ALERTS_PERMISSION",
    "MANAGE_RISKS_PERMISSION",
    "dedupe_key",
    "emit_critical_alert",
    "notify_executive",
    "permission_holder_ids",
    "publish_webhook",
    "resolve_users",
]
