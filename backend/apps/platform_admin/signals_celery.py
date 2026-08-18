"""Васли ВОҚЕИИ ``celery.signals.task_failure`` ба ``TaskFailure``.

*** ЧАРО ИН ФАЙЛ УМУМАН ҲАСТ ***

То ин мавҷ оператор ҳеҷ роҳи фаҳмидани он надошт, ки кадом вазифаи фонӣ
афтод: ``autoretry_for`` хатоҳоро мехӯрд, лог дар контейнер мемонд ва
панели платформа дар ин бора ХОМӮШ буд. Ҷадвали холии «вазифаҳои ноком» аз
набудани он бадтар мебуд — он «ҳеҷ хато нест»-и ДУРӮҒ мегуфт. Аз ин рӯ
модел ва васл дар ЯК мавҷ меоянд: сатр танҳо ва танҳо аз сигнали воқеии
Celery пайдо мешавад.

*** ЧАРО ``AppConfig.ready()``, НА ``config/celery.py`` ***

``config/celery.py`` файли муштарак аст ва дар ин мавҷ соҳиби агенти дигар.
Вале васл он ҷо умуман ЛОЗИМ нест: worker пеш аз ҳама Django-ро бор мекунад
ва ``ready()``-и ҳар апп иҷро мешавад — яъне сигнал дар ҳамон ҷараёни worker
васл мегардад. Дар ҷараёни web ҳамон сатр иҷро мешавад ва ҳеҷ зарар
надорад: ``task_failure`` он ҷо ҳеҷ гоҳ намезанад.

*** ЧАРО HANDLER ҲЕҶ ГОҲ ХАТО НАМЕПАРТОЯД ***

Он дар дохили worker пас аз афтидани вазифа кор мекунад. Агар худи он
меафтод (база дастрас нест, сатр дароз аст), Celery хатои дуюмро дар болои
хатои аввал мегузошт ва сабаби АСЛӢ дар лог гум мешуд. Бинобар ин ҳама чиз
дар ``try/except Exception`` аст ва нокомии сабт танҳо як сатри лог медиҳад.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import logging
import re
from typing import Any, Final

from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import F
from django.utils import timezone

from .models import TaskFailure

__all__ = [
    "DISPATCH_UID",
    "connect",
    "fingerprint_for",
    "is_connected",
    "on_task_failure",
    "record_failure",
    "scrub",
]

logger = logging.getLogger(__name__)

#: ``dispatch_uid`` — такрори ``ready()`` (autoreload, тестҳо) набояд ду нусхаи
#: handler-ро васл кунад, вагарна ҳар нокомӣ ду бор шумурда мешуд.
DISPATCH_UID: Final = "platform_admin.task_failure"

#: Ҳадди матни истисно дар база (``TaskFailure.exception_message``).
MESSAGE_LIMIT: Final = 500

#: Почта — ҳатто дар матни истисно набояд ба панели cross-tenant барояд.
_EMAIL_RE: Final = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")

#: Сатрҳои дарози бемаъно: токен, калиди API, hash, JWT. Ҳадди 24 қасдан
#: баланд аст — калимаи оддии забон ва номи вазифа ба он намерасад.
_TOKEN_RE: Final = re.compile(r"\b[A-Za-z0-9_\-]{24,}\b")

#: Калиди сирр дар шакли ``key=value`` / ``key: value``.
_SECRET_KV_RE: Final = re.compile(
    r"(?i)\b(secret|password|passwd|token|credential|private_key|api_key|apikey|authorization)"
    r"\s*[=:]\s*\S+"
)


def scrub(text: str | None) -> str:
    """Матни истиснoро барои панели cross-tenant тоза мекунад.

    Тартиб МУҲИМ аст: аввал ``key=value``-и сирр (он метавонад дарунаш почта
    дошта бошад), баъд почта, баъд токени дароз. Акси он токенро аз дохили
    ``password=…`` мебурд ва калимаи ``password`` бе ниқоб мемонд.
    """
    cleaned = (text or "").strip()
    if not cleaned:
        return ""
    cleaned = _SECRET_KV_RE.sub(lambda m: f"{m.group(1)}=[redacted]", cleaned)
    cleaned = _EMAIL_RE.sub("[email]", cleaned)
    cleaned = _TOKEN_RE.sub("[redacted]", cleaned)
    return cleaned[:MESSAGE_LIMIT]


def fingerprint_for(task_name: str, exception_class: str) -> str:
    """Калиди ҷамъбаст — ``sha256(task|exception)``.

    Матни истисно ба fingerprint ДОХИЛ НАМЕШАВАД: он одатан ID ё вақт дорад
    ва ҳар иҷро сатри нав месохт — маҳз он варами ҷадвал, ки модел мебандад.
    """
    material = f"{task_name}|{exception_class}"
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def record_failure(
    *,
    task_name: str,
    exception_class: str,
    message: str = "",
    task_id: str = "",
    queue: str = "",
    moment: dt.datetime | None = None,
) -> TaskFailure:
    """Як нокомиро сабт ё ба сатри мавҷуда ҷамъ мекунад.

    Сатри аллакай «ҳалшуда» дубора КУШОДА мешавад: хатои баргашта мушкили
    нав аст ва набояд дар зери қарори дирӯзаи оператор пинҳон монад.

    ``F("occurrences") + 1`` дар сатҳи база меравад, на дар Python: ду worker
    метавонанд ҳамзамон ҳамон хаторо сабт кунанд ва хондан-навиштани Python
    яке аз онҳоро гум мекард.
    """
    now = moment or timezone.now()
    fingerprint = fingerprint_for(task_name, exception_class)
    payload: dict[str, Any] = {
        "task_name": task_name[:255],
        "exception_class": exception_class[:255],
        "exception_message": scrub(message),
        "last_task_id": (task_id or "")[:255],
        "queue": (queue or "")[:64],
        "first_seen_at": now,
        "last_seen_at": now,
    }
    try:
        with transaction.atomic():
            row = TaskFailure.objects.create(fingerprint=fingerprint, **payload)
        return row
    except IntegrityError:
        pass

    updates: dict[str, Any] = {
        "occurrences": F("occurrences") + 1,
        "last_seen_at": now,
        "exception_message": payload["exception_message"],
        "last_task_id": payload["last_task_id"],
        "resolved_at": None,
        "resolved_by": None,
        "resolve_note": "",
        "updated_at": now,
    }
    if payload["queue"]:
        updates["queue"] = payload["queue"]
    TaskFailure.objects.filter(fingerprint=fingerprint).update(**updates)
    return TaskFailure.objects.get(fingerprint=fingerprint)


def on_task_failure(sender=None, task_id=None, exception=None, **kwargs) -> None:
    """Handler-и ``celery.signals.task_failure``. ҲЕҶ ГОҲ хато намепартояд.

    ``args``/``kwargs``-и вазифа қасдан НОДИДА гирифта мешаванд — сабаб дар
    docstring-и ``TaskFailure``.
    """
    try:
        task_name = getattr(sender, "name", "") or str(sender or "unknown")
        queue = getattr(sender, "queue", "") or ""
        record_failure(
            task_name=task_name,
            exception_class=type(exception).__name__ if exception is not None else "Unknown",
            message=str(exception) if exception is not None else "",
            task_id=str(task_id or ""),
            queue=str(queue),
        )
    except DatabaseError:
        logger.warning("TaskFailure сабт нашуд (база дастрас нест)", exc_info=True)
    except Exception:  # pragma: no cover — сатри охирини муҳофизат
        logger.exception("TaskFailure сабт нашуд")


def connect() -> None:
    """Васли сигнал. Аз ``PlatformAdminConfig.ready()`` даъват мешавад."""
    from celery.signals import task_failure

    task_failure.connect(on_task_failure, dispatch_uid=DISPATCH_UID, weak=False)


def is_connected() -> bool:
    """Оё handler воқеан васл шудааст — тест маҳз инро месанҷад.

    Бе ин санҷиш модел метавонист бе ҳеҷ манбаи маълумот бимонад ва панел
    «ҳеҷ хато нест»-и дурӯғ нишон медод.
    """
    from celery.signals import task_failure

    # Шакли калид дар dispatcher-и Celery ``(dispatch_uid, id(sender))`` аст —
    # унсури дуюм ба ҷараён вобаста аст ва санҷида намешавад.
    return any(
        (key[0] if isinstance(key, tuple) else key) == DISPATCH_UID
        for key, _receiver in task_failure.receivers
    )
