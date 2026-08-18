"""Task-ҳои даврии CRM: ёддиҳонӣ, тамғаи «мӯҳлат гузашт» ва тозакунии замимаҳо.

Чор кори даврӣ дар ин модул зиндагӣ мекунад:

* ``send_activity_reminders`` — ёддиҳонӣ дар бораи фаъолияти наздик (навбати
  ``notifications``, дар ``CELERY_BEAT_SCHEDULE`` ҳар 5 дақиқа);
* ``send_showing_reminders`` — ҳамон мантиқ барои намоиши объект
  (``notifications``, ҳар 5 дақиқа);
* ``mark_overdue_activities`` — тамғаи «мӯҳлати иҷро гузашт» (``maintenance``,
  ҳар 15 дақиқа);
* ``cleanup_orphan_uploads`` — тозакунии боркуниҳои ЯТИМи замимаҳои CRM
  (``maintenance``, ҳар соат).

**Идемпотентӣ.** Ҳар се task ба ҷои ҳисобкунаки дохилӣ ба МАЙДОНИ БАЗА такя
мекунанд: ``reminder_sent_at`` ва ``overdue_marked_at``. То он даме ки майдон
``NULL`` аст, сатр номзад аст; баъди навишта шудани он сатр аз рӯйхати
номзадҳо берун меафтад. Бинобар ин такрори иҷро — retry-и Celery, ду worker-и
ҳамзамон, ё ду beat-и тасодуфан фаъол — огоҳиномаи дуюм намесозад. Шарти
интихоб ДУ БОР санҷида мешавад: бори дуюм дар дохили қулфи сатр, зеро байни
сканкунӣ ва қулф корбар метавонист вақтро кӯчонад ё фаъолиятро бекор кунад.

**Чаро огоҳинома ва маркер дар ЯК transaction?** Агар маркер пеш аз огоҳинома
навишта мешуд, нокомии қабати огоҳинома ёддиҳониро ХОМӮШОНА нест мекард (сатр
дигар номзад набуд). Агар баръакс — як хатои баъдӣ огоҳиномаи такрорӣ медод.
Дар як transaction ҳарду ё якҷоя ҳастанд, ё умуман нестанд ва иҷрои навбатӣ
онро аз нав мегирад.

**Чаро ``row_version`` зиёд НАМЕШАВАД.** ``reminder_sent_at`` ва
``overdue_marked_at`` ҳолати домен нестанд — онҳо дафтари техникии худи job
ҳастанд. Агар кори фонӣ version-ро мебардошт, корбаре ки ҳамон лаҳза шакли
таҳрирро кушода буд, ``stale_version``-и бемаъно мегирифт. Ҳамон қоидаи
``_sync_unit_expiry``-и ``apps/reservations/services.py``.

**Ҳар сатр — transaction-и ҷудогона.** Як сатри мушкил тамоми батчро барбод
намедиҳад: хато сабт мешавад, ҳисобкунаки ``failed`` зиёд мешавад ва task ба
сатри навбатӣ мегузарад. ``select_for_update(skip_locked=True)`` сатрҳои
аллакай қулфшударо хомӯшона мегузарад, бинобар ин ду worker ба ҳам интизор
намешаванд ва як сатрро ду бор коркард намекунанд.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from celery import shared_task
from django.conf import settings
from django.db import OperationalError, transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

log = logging.getLogger("buildhub.crm")

#: Slug-и entity барои журнали audit (ҳамон қарордоди ``services_interests``).
ACTIVITY_ENTITY = "crm_activity"

#: Навъҳои огоҳиномае, ки ин модул месозад — фронт ҳамин сатрҳоро мешиносад.
ACTIVITY_REMINDER_EVENT = "crm_activity.reminder"
SHOWING_REMINDER_EVENT = "crm_showing.reminder"
ACTIVITY_OVERDUE_EVENT = "crm_activity.overdue"

#: Хатоҳои ГУЗАРОи база — маҳз инҳо retry-и худкорро сазоворанд. Хатои домен
#: ё маълумот такрор карда намешавад: он бо retry ислоҳ намешавад.
RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)


# --- Луғатҳои ҳолат ----------------------------------------------------------
# Ҳамон ҳиллаи ``apps/properties/services.py``: ҳолатҳо дар функсия эълон
# мешаванд, то модул моделҳоро дар вақти import накашад (task-ҳо метавонанд
# пеш аз тайёр шудани app registry import шаванд).
def remindable_activity_statuses() -> tuple[str, ...]:
    """Ҳолатҳое, ки фаъолият ҳанӯз пеш аст ва ёддиҳонӣ маъно дорад.

    ``completed``/``cancelled`` дар рӯйхат НЕСТАНД: кори анҷомёфта ё бекоршуда
    ёддиҳонӣ намехоҳад — чунин огоҳинома танҳо садои беҳуда мешавад ва
    эътимоди корбарро ба ёддиҳонӣ мекушад. ``missed`` низ нест: он аллакай
    натиҷаи қайдшуда аст.
    """
    from .models import CRMActivity

    return (CRMActivity.Status.PLANNED, CRMActivity.Status.IN_PROGRESS)


def remindable_showing_statuses() -> tuple[str, ...]:
    """Ҳолатҳое, ки намоиш ҳанӯз доир мешавад.

    ``rescheduled`` дохил намешавад: барои вақти нав сатри НАВ сохта мешавад ва
    ёддиҳонӣ ба он тааллуқ дорад, вагарна муштарӣ ду огоҳиномаи зиддиятнок
    мегирифт.
    """
    from .models import PropertyShowing

    return (PropertyShowing.Status.SCHEDULED, PropertyShowing.Status.CONFIRMED)


# --- Ёридиҳандаҳои дохилӣ ----------------------------------------------------
def resolve_moment(now: datetime | str | None = None) -> datetime:
    """Лаҳзаи корӣ — ҳамеша timezone-aware.

    ``None`` -> ҳозира. Сатр (ISO-8601) низ қабул мешавад, зеро Celery
    аргументҳоро ба JSON сериализатсия мекунад ва даъвати дастӣ аз shell/flower
    ``datetime`` фиристода наметавонад. Санаи naive ба минтақаи вақти лоиҳа
    оварда мешавад — муқоисаи naive ва aware дар Django хато мепартояд.
    """
    if now is None:
        return timezone.now()
    moment = parse_datetime(now) if isinstance(now, str) else now
    if moment is None:
        raise ValueError(f"Формати вақт нодуруст аст: {now!r}")
    if timezone.is_naive(moment):
        return timezone.make_aware(moment, timezone.get_current_timezone())
    return moment


def reminder_window(moment: datetime) -> tuple[datetime, datetime]:
    """Фосилаи ``[ҳозира, ҳозира + пешакӣ]``, ки ёддиҳонӣ мегирад.

    Дарозии фосила аз ``CRM_REMINDER_LEAD_MINUTES`` меояд — ин қоидаи бизнес
    аст, на константаи код: ширкатҳо вобаста ба тарзи кор онро танзим мекунанд.
    Танҳо ОЯНДА гирифта мешавад: барои вохӯрии аллакай гузашта ёддиҳонӣ маъно
    надорад ва ба ҷои он ``mark_overdue_activities`` кор мекунад.
    """
    lead = timedelta(minutes=int(settings.CRM_REMINDER_LEAD_MINUTES))
    return moment, moment + lead


def _activity_payload(activity) -> tuple[str, dict[str, Any]]:
    """Матни огоҳинома ва ``data``-и он барои фаъолият (JSON-бехатар)."""
    body = f"{activity.subject or 'Фаъолият'} — {timezone.localtime(activity.scheduled_start):%Y-%m-%d %H:%M}"
    return body, {
        "activity_id": str(activity.pk),
        "activity_type_id": str(activity.activity_type_id) if activity.activity_type_id else None,
        "status": activity.status,
        "priority": activity.priority,
        "scheduled_start": activity.scheduled_start.isoformat(),
        "lead_id": str(activity.lead_id) if activity.lead_id else None,
        "opportunity_id": str(activity.opportunity_id) if activity.opportunity_id else None,
        "contact_id": str(activity.contact_id) if activity.contact_id else None,
    }


def _showing_payload(showing) -> tuple[str, dict[str, Any]]:
    """Матни огоҳинома ва ``data``-и он барои намоиши объект."""
    when = timezone.localtime(showing.scheduled_start)
    body = f"Намоиши объект — {when:%Y-%m-%d %H:%M}"
    return body, {
        "showing_id": str(showing.pk),
        "unit_id": str(showing.unit_id),
        "status": showing.status,
        "scheduled_start": showing.scheduled_start.isoformat(),
        "contact_id": str(showing.contact_id),
        "lead_id": str(showing.lead_id) if showing.lead_id else None,
        "opportunity_id": str(showing.opportunity_id) if showing.opportunity_id else None,
    }


def _send_reminders(
    *,
    model,
    statuses: tuple[str, ...],
    assignee_field: str,
    event: str,
    title: str,
    payload,
    moment: datetime,
    batch_size: int,
) -> dict[str, int]:
    """Ҳастаи муштараки ҳар ду task-и ёддиҳонӣ.

    Ду модел (``CRMActivity`` ва ``PropertyShowing``) як қарордод доранд:
    ``status``, ``scheduled_start``, ``reminder_sent_at`` ва як майдони масъул.
    Барои ҳамин мантиқи идемпотентӣ як нусха аст — вагарна санҷиши
    ``reminder_sent_at IS NULL`` дар яке аз онҳо фаромӯш мешуд ва он ҷо
    огоҳиномаи такрорӣ пайдо мегашт.

    Бармегардонад: ``scanned`` (чанд номзад дида шуд), ``sent`` (чанд ёддиҳонӣ
    рафт), ``skipped`` (сатр дар дохили қулф дигар мувофиқ набуд) ва ``failed``.
    """
    from apps.notifications import services as notifications

    window_start, window_end = reminder_window(moment)
    #: Ҳамон филтр ду бор истифода мешавад — берун аз қулф (сканкунӣ) ва дар
    #: дохили қулф (санҷиши такрорӣ), бинобар ин як ҷо эълон мешавад.
    criteria: dict[str, Any] = {
        "status__in": statuses,
        "reminder_sent_at__isnull": True,
        "scheduled_start__gte": window_start,
        "scheduled_start__lte": window_end,
        f"{assignee_field}__isnull": False,
    }

    candidate_ids = list(
        model.objects.filter(**criteria)
        .order_by("scheduled_start")
        .values_list("pk", flat=True)[:batch_size]
    )

    sent = 0
    skipped = 0
    failed = 0
    for row_id in candidate_ids:
        try:
            with transaction.atomic():
                locked = (
                    model.objects.select_for_update(skip_locked=True)
                    .filter(pk=row_id, **criteria)
                    .first()
                )
                if locked is None:
                    # Дар байни сканкунӣ ва қулф чизе тағйир ёфт (вақт кӯчид,
                    # фаъолият бекор шуд, ё worker-и дигар онро гирифт).
                    skipped += 1
                    continue

                body, data = payload(locked)
                notifications.notify(
                    company=locked.company,
                    recipient=getattr(locked, assignee_field),
                    type=event,
                    title=title,
                    body=body,
                    data=data,
                )
                # Маркер МАҲЗ баъди огоҳинома ва дар ҳамон transaction — ниг.
                # docstring-и модул. ``row_version`` бо қасд даст нахӯрдааст.
                locked.reminder_sent_at = moment
                locked.save(update_fields=["reminder_sent_at", "updated_at"])
            sent += 1
        except Exception:  # як сатри мушкил тамоми батчро набандад
            failed += 1
            log.warning(
                "crm_reminder_failed",
                extra={"event": event, "row_id": str(row_id)},
                exc_info=True,
            )

    return {"scanned": len(candidate_ids), "sent": sent, "skipped": skipped, "failed": failed}


# --- A) ёддиҳонии фаъолият ---------------------------------------------------
@shared_task(
    bind=True,
    name="apps.crm.tasks.send_activity_reminders",
    queue="notifications",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def send_activity_reminders(
    self, *, now: datetime | str | None = None, batch_size: int | None = None
) -> dict[str, int]:
    """Ба масъули фаъолиятҳои наздик ёддиҳонӣ мефиристад.

    Номзад — фаъолияти ``planned``/``in_progress``, ки ``scheduled_start``-и он
    дар фосилаи ``[now, now + CRM_REMINDER_LEAD_MINUTES]`` аст,
    ``reminder_sent_at IS NULL`` дорад ва масъул (``assigned_to``) дорад.

    * фаъолияти ``completed``/``cancelled``/``missed`` ёддиҳонӣ НАМЕГИРАД;
    * фаъолияти бе масъул ёддиҳонӣ НАМЕГИРАД — фиристодан ба «ҳеҷ кас»
      имконнопазир аст ва фиристодан ба тамоми ширкат спам мешуд;
    * ``reminder_sent_at`` калиди ИДЕМПОТЕНТӢ аст: иҷрои дуюм ҳамон сатрро
      дигар намебинад.

    ``batch_size`` набошад, аз ``CRM_REMINDER_BATCH_SIZE`` гирифта мешавад
    (пешфарз 100): андозаи батч қоидаи муҳит аст, на константаи код.
    """
    from .models import CRMActivity

    moment = resolve_moment(now)
    size = int(batch_size or settings.CRM_REMINDER_BATCH_SIZE)
    result = _send_reminders(
        model=CRMActivity,
        statuses=remindable_activity_statuses(),
        assignee_field="assigned_to",
        event=ACTIVITY_REMINDER_EVENT,
        title="Ёддиҳонӣ: фаъолияти наздик",
        payload=_activity_payload,
        moment=moment,
        batch_size=size,
    )
    if result["sent"] or result["failed"]:
        log.info("crm_activity_reminders", extra={"event": "crm_activity_reminders", **result})
    return result


# --- B) ёддиҳонии намоиши объект ---------------------------------------------
@shared_task(
    bind=True,
    name="apps.crm.tasks.send_showing_reminders",
    queue="notifications",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def send_showing_reminders(
    self, *, now: datetime | str | None = None, batch_size: int | None = None
) -> dict[str, int]:
    """Ба агенти намоишҳои наздик ёддиҳонӣ мефиристад.

    Ҳамон мантиқи ``send_activity_reminders``, вале барои ``PropertyShowing``:
    ҳолатҳои ``scheduled``/``confirmed``, ``reminder_sent_at IS NULL`` ва
    масъул дар майдони ``assigned_agent`` (на ``assigned_to``).

    Намоиши ``cancelled``/``completed``/``no_show`` ёддиҳонӣ намегирад ва
    намоиши бе агент низ не — ниг. ``remindable_showing_statuses``.
    """
    from .models import PropertyShowing

    moment = resolve_moment(now)
    size = int(batch_size or settings.CRM_REMINDER_BATCH_SIZE)
    result = _send_reminders(
        model=PropertyShowing,
        statuses=remindable_showing_statuses(),
        assignee_field="assigned_agent",
        event=SHOWING_REMINDER_EVENT,
        title="Ёддиҳонӣ: намоиши объект",
        payload=_showing_payload,
        moment=moment,
        batch_size=size,
    )
    if result["sent"] or result["failed"]:
        log.info("crm_showing_reminders", extra={"event": "crm_showing_reminders", **result})
    return result


# --- C) тамғаи «мӯҳлат гузашт» -----------------------------------------------
@shared_task(
    bind=True,
    name="apps.crm.tasks.mark_overdue_activities",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def mark_overdue_activities(
    self, *, now: datetime | str | None = None, batch_size: int | None = None
) -> dict[str, int]:
    """Фаъолиятҳои мӯҳлаташон гузаштаро тамға мезанад — БЕ тағйири ``status``.

    Номзад — фаъолияти ``planned``/``in_progress``, ки ``scheduled_end < now``
    аст ва ``overdue_marked_at IS NULL`` дорад.

    *** Чаро ``status`` ТАҒЙИР НАМЕЁБАД. *** ``missed`` натиҷаи БИЗНЕС аст, на
    натиҷаи соат: занге, ки дер шуд, метавонад пас аз ним соат воқеан анҷом
    ёбад ва ``completed`` шавад. Агар job худаш ``missed`` мегузошт, он қарори
    инсонро аз ӯ мегирифт, оморро вайрон мекард ва корбар маҷбур мешуд ҳар рӯз
    ҳолатҳои «бардурӯғ»-ро дастӣ ислоҳ кунад. Барои ҳамин job танҳо ФАКТи
    гузаштани мӯҳлатро сабт мекунад (``overdue_marked_at`` + огоҳинома +
    audit), ва ҳолати ниҳоиро корбар мегузорад.

    ``overdue_marked_at`` калиди идемпотентӣ аст: иҷрои такрорӣ огоҳиномаи
    дуюм намесозад. Фаъолияти бе масъул ҳам тамға мешавад (факт факт аст) ва
    ҳам ба audit меафтад — танҳо огоҳинома фиристода намешавад, зеро гиранда
    нест.
    """
    from apps.audit import services as audit
    from apps.notifications import services as notifications

    from .models import CRMActivity

    moment = resolve_moment(now)
    size = int(batch_size or settings.CRM_OVERDUE_BATCH_SIZE)
    statuses = remindable_activity_statuses()
    criteria: dict[str, Any] = {
        "status__in": statuses,
        "scheduled_end__lt": moment,
        "overdue_marked_at__isnull": True,
    }

    candidate_ids = list(
        CRMActivity.objects.filter(**criteria)
        .order_by("scheduled_end")
        .values_list("pk", flat=True)[:size]
    )

    marked = 0
    notified = 0
    skipped = 0
    failed = 0
    for row_id in candidate_ids:
        try:
            with transaction.atomic():
                locked = (
                    CRMActivity.objects.select_for_update(skip_locked=True)
                    .filter(pk=row_id, **criteria)
                    .first()
                )
                if locked is None:
                    skipped += 1
                    continue

                # ``status`` даст намехӯрад ва ``row_version`` бардошта
                # намешавад — ниг. docstring.
                locked.overdue_marked_at = moment
                locked.save(update_fields=["overdue_marked_at", "updated_at"])

                has_recipient = locked.assigned_to_id is not None
                if has_recipient:
                    body, data = _activity_payload(locked)
                    notifications.notify(
                        company=locked.company,
                        recipient=locked.assigned_to,
                        type=ACTIVITY_OVERDUE_EVENT,
                        title="Мӯҳлати фаъолият гузашт",
                        body=body,
                        data={**data, "scheduled_end": locked.scheduled_end.isoformat()},
                    )
                audit.record(
                    f"{ACTIVITY_ENTITY}.overdue",
                    company=locked.company,
                    actor=None,
                    entity_type=ACTIVITY_ENTITY,
                    entity_id=locked.pk,
                    entity_label=str(locked)[:255],
                    old_values={"overdue_marked_at": None},
                    new_values={
                        "overdue_marked_at": moment.isoformat(),
                        # Ошкоро сабт мешавад, ки ҳолат даст нахӯрдааст.
                        "status": locked.status,
                        "notified": has_recipient,
                    },
                    reason="Мӯҳлати иҷрои фаъолият гузашт",
                    severity="warning",
                    source="system",
                )
            marked += 1
            notified += int(has_recipient)
        except Exception:  # як сатри мушкил тамоми батчро набандад
            failed += 1
            log.warning(
                "crm_overdue_mark_failed",
                extra={"event": ACTIVITY_OVERDUE_EVENT, "row_id": str(row_id)},
                exc_info=True,
            )

    result = {
        "scanned": len(candidate_ids),
        "marked": marked,
        "notified": notified,
        "skipped": skipped,
        "failed": failed,
    }
    if marked or failed:
        log.info("crm_activities_overdue", extra={"event": "crm_activities_overdue", **result})
    return result


# --- D) тозакунии боркуниҳои ятими замимаҳо ----------------------------------
@shared_task(
    bind=True,
    name="apps.crm.tasks.cleanup_orphan_uploads",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def cleanup_orphan_uploads(
    self, *, now: datetime | str | None = None, batch_size: int = 100
) -> dict[str, int]:
    """Замимаҳои бо файли ``pending``-и кӯҳнаро БО ФАЙЛАШОН нест мекунад.

    Номзад — ``CRMAttachment``, ки файли он то ҳол ``pending`` аст (клиент
    presign гирифт, вале ҳеҷ гоҳ ``complete`` накард) ва аз
    ``CRM_ATTACHMENT_PENDING_TTL_HOURS`` кӯҳнатар аст. Чунин сатр ҳеҷ гоҳ
    файли воқеӣ надорад (ё нопурра дорад), бинобар ин нигоҳ доштани он танҳо
    базаро мебандад ва рӯйхатҳоро ифлос мекунад.

    **Идемпотентӣ.** Калид ҳолати худи база аст: баъди коркард файл ``deleted``
    ва замима soft-delete мешавад, бинобар ин иҷрои дуюм (retry, ду worker)
    ҳамон сатрро дигар намебинад. ``select_for_update(skip_locked=True)``
    сатрҳои қулфшударо мегузарад; шарти интихоб дар дохили қулф ДУБОРА санҷида
    мешавад — байни сканкунӣ ва қулф клиент метавонист ``complete`` кунад.

    **Чаро ҳар сатр transaction-и ҷудогона.** Як сатри мушкил тамоми батчро
    барбод намедиҳад — ҳамон қоидаи task-ҳои дигари ин модул. Ҳазфи объекти
    storage тавассути ``files.services.delete_file`` меравад (task-и мавҷудаи
    ``delete_orphaned_object``) — системаи дуюм нест.
    """
    from apps.audit import services as audit
    from apps.files import services as file_services
    from apps.files.models import FileObject

    from .attachment_models import CRMAttachment

    moment = resolve_moment(now)
    cutoff = moment - timedelta(hours=int(settings.CRM_ATTACHMENT_PENDING_TTL_HOURS))
    size = int(batch_size or 100)
    criteria: dict[str, Any] = {
        "deleted_at__isnull": True,
        "file__status": FileObject.Status.PENDING,
        "created_at__lt": cutoff,
    }

    candidate_ids = list(
        CRMAttachment.all_objects.filter(**criteria)
        .order_by("created_at")
        .values_list("pk", flat=True)[:size]
    )

    deleted = 0
    skipped = 0
    failed = 0
    for row_id in candidate_ids:
        try:
            with transaction.atomic():
                locked = (
                    CRMAttachment.all_objects.select_for_update(skip_locked=True, of=("self",))
                    .filter(pk=row_id, **criteria)
                    .first()
                )
                if locked is None:
                    # Дар байни сканкунӣ ва қулф ``complete`` шуд ё worker-и
                    # дигар сатрро гирифт — коркард лозим нест.
                    skipped += 1
                    continue
                file_object = (
                    FileObject.all_objects.select_for_update().filter(pk=locked.file_id).first()
                )
                # Аввал замима, баъд файл: FK ``PROTECT`` танҳо ҳазфи сахтро
                # мебандад, soft-delete озод аст.
                locked.soft_delete()
                if file_object is not None and file_object.deleted_at is None:
                    # ``force=True``: замима ҳамин лаҳза soft-delete шуд,
                    # вале сатраш зинда аст ва FK-и ``PROTECT``-и он то
                    # ҳол ба файл ишора мекунад.
                    file_services.delete_file(file_object, force=True)
                audit.record(
                    "crm_attachment.orphan_cleaned",
                    company=locked.company,
                    actor=None,
                    entity_type="crm_attachment",
                    entity_id=locked.pk,
                    new_values={
                        "file_id": str(locked.file_id),
                        "created_at": locked.created_at.isoformat(),
                    },
                    reason="Боркунии нотамом аз TTL кӯҳнатар аст",
                    severity="notice",
                    source="system",
                )
            deleted += 1
        except Exception:  # як сатри мушкил тамоми батчро набандад
            failed += 1
            log.warning(
                "crm_attachment_orphan_cleanup_failed",
                extra={"event": "crm_attachment.orphan_cleanup", "row_id": str(row_id)},
                exc_info=True,
            )

    result = {
        "scanned": len(candidate_ids),
        "deleted": deleted,
        "skipped": skipped,
        "failed": failed,
    }
    if deleted or failed:
        log.info(
            "crm_attachment_orphan_cleanup",
            extra={"event": "crm_attachment.orphan_cleanup", **result},
        )
    return result


# --- сабти task-ҳои модулҳои иловагӣ -----------------------------------------
# Autodiscovery-и Celery танҳо `tasks.py`-ро дар ҳар app меёбад. Task-ҳои
# `tasks_imports.py` ва `tasks_exports.py` бе ин import-ҳо дар worker сабт
# НАМЕШАВАНД: web онҳоро `.delay()` карда метавонад (ном ба паём меравад),
# вале worker бо `KeyError` рад мекунад — ва ин танҳо дар runtime-и воқеӣ
# зоҳир мешавад, на дар тестҳо. Маҳз ҳамин ҳолат бо `process_crm_import` дар
# stack-и зинда рух дод.
from . import tasks_exports as _tasks_exports  # noqa: E402, F401
from . import tasks_imports as _tasks_imports  # noqa: E402, F401
