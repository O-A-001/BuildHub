"""Огоҳиномаҳои дохилии модули сохтмон — рӯйи ``apps.notifications.services``.

*** ФАРҚИ ИН ФАЙЛ АЗ ``events.py`` ***

``events.py`` пахши ЯКБОРА ба гурӯҳи ширкат аст — паёми муваққатӣ барои нав
кардани экрани кушода; агар касе онлайн набошад, паём гум мешавад ва ин дуруст
аст. Ин ҷо баръакс: сатри УСТУВОР дар база сохта мешавад, ки корбар пагоҳ ҳам
мебинад. Ду механизми гуногун барои ду савол — «экранро нав кун» ва «ба ту кор
ҳаст» — қасдан омехта нашудаанд.

*** ЧАРО ИДЕМПОТЕНТӢ ***

Даъваткунандаҳо аксаран Celery-и дорои retry ҳастанд (``queue="maintenance"``)
ва як гузариши ҳолат метавонад ду бор коркард шавад: пас аз timeout-и Redis,
пас аз ``retry`` ё пас аз такрори webhook. Бе калиди такрорнашаванда прораб
барои ЯК вазифа ду-се паём мегирифт ва пас аз як ҳафта огоҳиномаҳоро тамоман
хомӯш мекард — яъне механизм худро мекушт.

Калид дар ``data[dedupe_key]`` нигоҳ дошта мешавад ва аз (рӯйдод, объект,
нишонаи гузариш) сохта мешавад. Нишона қасдан МӮҲРИ ГУЗАРИШ аст (масалан
``completed_at``), на ``row_version``: ``row_version`` аз ҳар сабти дигар ҳам
меафзояд ва retry-и дертар калиди наверо мегирифт.

*** ЧАРО PAYLOAD АЗ ``events.py`` ГИРИФТА МЕШАВАД ***

``data``-и огоҳинома ва payload-и пахши realtime бояд ЯК шакл дошта бошанд:
корбари онлайн ва корбари офлайн набояд ду маҷмӯи майдони гуногун бигиранд.
Бинобар ин созандаҳои payload (``events.task_payload`` ва ғайра) ва филтри
рӯйхати сафед (``events.scrub_payload``) ҷои ЯГОНА доранд — дар ``events.py``.

*** ЧАРО ``body`` ҲАМЕША ХОЛӢ АСТ ***

Огоҳинома ба ҳамаи гирандагони муайяншуда меравад, вале ҳуқуқи ҳар яки онҳо ба
МАЗМУНИ объект алоҳида санҷида мешавад. Агар матни дохилӣ (тавсиф, сабаби
бастан, сабаби рад, шарҳ) ба ``body`` мерафт, он аз назорати дастрасӣ мегузашт.
Бинобар ин ин ҷо ҲЕҶ параметри матни озод вуҷуд надорад: танҳо ``subject`` —
номи объект — ва ``data``-и филтршуда. Гиранда матни пурраро танҳо дар худи
объект мебинад, ки дарвозаи иҷозати худро дорад.

*** МАҲДУДИЯТИ МАЪЛУМ ***

Идемпотентӣ дар сатҳи БАЗА кафолат дода намешавад: модели ``Notification``
маҳдудияти ягонагӣ барои ``data[dedupe_key]`` надорад ва илова кардани он
migration мехоҳад (берун аз доираи ин бахш). Бинобар ин ду ҷараёни ДАҚИҚАН
ҳамзамон метавонанд ду сатр созанд. Дар ҳолати воқеӣ (retry-и пайдарпайи
Celery) ин ҳолат рӯй намедиҳад.
"""

from __future__ import annotations

import datetime
import logging
from collections.abc import Callable, Iterable, Mapping, Sequence
from typing import Any, Final

from django.contrib.auth import get_user_model

from apps.memberships.models import Membership
from apps.notifications import services as notification_services
from apps.notifications.models import Notification

from . import events
from .models import ConstructionRoleAssignment
from .models_defect import DefectSeverity

__all__ = [
    "DEDUPE_FIELD",
    "EVENT_LABELS",
    "TITLE_MAX_LENGTH",
    "daily_report_recipient_ids",
    "dedupe_key",
    "defect_recipient_ids",
    "document_recipient_ids",
    "emit_daily_report",
    "emit_defect",
    "emit_document",
    "emit_inspection",
    "emit_milestone",
    "emit_progress",
    "emit_task",
    "inspection_recipient_ids",
    "milestone_recipient_ids",
    "notify_construction",
    "notify_daily_report_event",
    "notify_defect_event",
    "notify_document_event",
    "notify_inspection_event",
    "notify_milestone_event",
    "notify_progress_event",
    "notify_task_event",
    "progress_recipient_ids",
    "resolve_users",
    "task_recipient_ids",
]

log = logging.getLogger("buildhub.construction")

#: Калиди идемпотентӣ дар ``Notification.data``.
DEDUPE_FIELD: Final = "dedupe_key"

#: ``Notification.title`` дар база ``max_length=255`` аст. Дар PostgreSQL сатри
#: дарозтар хатои иҷро медиҳад (SQLite онро хомӯш мебурад), бинобар ин сарлавҳа
#: ҳамеша ин ҷо бурида мешавад. Мутобиқат бо модел дар тест санҷида мешавад.
TITLE_MAX_LENGTH: Final = 255

#: Нақшҳои роҳбарии лоиҳа — гирандагони пешфарзи ҳодисаҳои сатҳи лоиҳа.
#: Рӯйхат қасдан кӯтоҳ аст: огоҳиномаи ба ҳама фиристодашуда хонда намешавад.
PROJECT_LEAD_ROLES: Final[tuple[str, ...]] = (
    ConstructionRoleAssignment.Role.PROJECT_MANAGER,
    ConstructionRoleAssignment.Role.SITE_MANAGER,
)
QUALITY_ROLES: Final[tuple[str, ...]] = (ConstructionRoleAssignment.Role.QUALITY_INSPECTOR,)
DOCUMENT_ROLES: Final[tuple[str, ...]] = (ConstructionRoleAssignment.Role.DOCUMENT_CONTROLLER,)

#: Сарлавҳаи кӯтоҳи ҳар рӯйдод. Ин ягона матни статикӣ аст — ҳар чизи дигар аз
#: объект танҳо ҳамчун НОМ гирифта мешавад.
EVENT_LABELS: Final[Mapping[str, str]] = {
    events.TASK_CREATED: "Вазифаи нав",
    events.TASK_ASSIGNED: "Вазифа таъин шуд",
    events.TASK_UPDATED: "Вазифа навсозӣ шуд",
    events.TASK_BLOCKED: "Вазифа баста шуд",
    events.TASK_COMPLETED: "Вазифа анҷом ёфт",
    events.TASK_VERIFIED: "Вазифа тасдиқ шуд",
    events.DAILY_REPORT_SUBMITTED: "Ҳисоботи рӯзона супорида шуд",
    events.DAILY_REPORT_APPROVED: "Ҳисоботи рӯзона тасдиқ шуд",
    events.DAILY_REPORT_REJECTED: "Ҳисоботи рӯзона рад шуд",
    events.PROGRESS_UPDATED: "Пешрафт эълон шуд",
    events.PROGRESS_APPROVED: "Пешрафт тасдиқ шуд",
    events.INSPECTION_SCHEDULED: "Санҷиш таъин шуд",
    events.INSPECTION_FAILED: "Санҷиш нагузашт",
    events.INSPECTION_PASSED: "Санҷиш гузашт",
    events.DEFECT_CREATED: "Нуқси нав",
    events.DEFECT_ASSIGNED: "Нуқс таъин шуд",
    events.DEFECT_RESOLVED: "Нуқс бартараф шуд",
    events.DEFECT_VERIFIED: "Нуқс тасдиқ шуд",
    events.DEFECT_REOPENED: "Нуқс дубора кушода шуд",
    events.DOCUMENT_REVIEW_REQUESTED: "Дархости баррасии ҳуҷҷат",
    events.DOCUMENT_APPROVED: "Ҳуҷҷат тасдиқ шуд",
    events.DOCUMENT_ISSUED: "Ҳуҷҷат содир шуд",
    events.MILESTONE_AT_RISK: "Марра дар хатар",
    events.MILESTONE_ACHIEVED: "Марра расид",
    events.MILESTONE_MISSED: "Марра аз даст рафт",
}


# =============================================================================
# Ёридиҳандаҳои дохилӣ
# =============================================================================
def _marker_text(value: Any) -> str:
    """Нишонаи гузаришро ба сатри устувор табдил медиҳад."""
    if value is None:
        # Нишонаи набуда набояд ба сатри холӣ табдил шавад: он гоҳ калиди
        # «рӯйдод:объект:» барои ҳама гузаришҳо як мешуд ва огоҳиномаи дуюм
        # ҳеҷ гоҳ намерасид.
        return "-"
    if isinstance(value, (datetime.datetime, datetime.date, datetime.time)):
        return value.isoformat()
    return str(value)


def dedupe_key(event: str, entity_id: Any, marker: Any = None) -> str:
    """Калиди такрорнашавандаи як ҳодиса."""
    return f"{event}:{entity_id}:{_marker_text(marker)}"


def _truncate(value: str) -> str:
    return value if len(value) <= TITLE_MAX_LENGTH else value[: TITLE_MAX_LENGTH - 1] + "…"


def _title(event: str, subject: str) -> str:
    label = EVENT_LABELS[event]
    return _truncate(f"{label}: {subject}") if subject else label


def _clean_ids(ids: Iterable[Any], actor: Any = None) -> set[Any]:
    """``None`` ва худи иҷрокунандаро мебарорад.

    Иҷрокунанда огоҳиномаи амали ХУДРО намегирад — «шумо худатон навиштед»
    танҳо садо аст ва одамонро ба хомӯш кардани огоҳиномаҳо мебарад.
    """
    actor_pk = getattr(actor, "pk", None)
    return {pk for pk in ids if pk is not None and pk != actor_pk}


def _role_user_ids(company: Any, project_id: Any, roles: Sequence[str]) -> set[Any]:
    """Корбарони дорои нақши лоиҳавӣ — ЯК пурсиш, новобаста аз шумораи нақшҳо."""
    return set(
        ConstructionRoleAssignment.objects.for_company(company)
        .filter(project_id=project_id, role__in=roles, archived_at__isnull=True)
        .values_list("user_id", flat=True)
    )


def resolve_users(company: Any, user_ids: Iterable[Any]) -> list[Any]:
    """Идентификаторҳоро ба корбарони ФАЪОЛИ ҲАМИН ширкат табдил медиҳад.

    Дарвозаи узвият ин ҷост, на дар даъваткунанда: майдонҳои ба монанди
    ``responsible_user`` дар сатҳи база ба tenant баста нестанд, бинобар ин
    сатри вайроншуда ё воридоти нодуруст метавонист огоҳиномаро ба корбари
    ширкати БЕГОНА расонад. Як ``JOIN`` ин роҳро мебандад.
    """
    ids = [pk for pk in user_ids if pk is not None]
    if not ids:
        return []
    user_model = get_user_model()
    return list(
        user_model.objects.filter(
            pk__in=ids,
            is_active=True,
            memberships__company=company,
            memberships__status=Membership.Status.ACTIVE,
            memberships__deleted_at__isnull=True,
        )
        .distinct()
        .order_by("pk")
    )


def _unique_recipients(recipients: Iterable[Any], *, actor: Any = None) -> list[Any]:
    actor_pk = getattr(actor, "pk", None)
    seen: dict[Any, Any] = {}
    for recipient in recipients or ():
        pk = getattr(recipient, "pk", None)
        if pk is None or pk == actor_pk or pk in seen:
            continue
        seen[pk] = recipient
    # Тартиби устувор — то натиҷа дар тест ва дар лог такроршаванда бошад.
    return [seen[pk] for pk in sorted(seen, key=str)]


def _default_marker(instance: Any, event: str, fields: Mapping[str, str]) -> Any:
    """Мӯҳри гузариш барои ин рӯйдод; агар набошад — ``row_version``."""
    field = fields.get(event)
    value = getattr(instance, field, None) if field else None
    return value if value is not None else getattr(instance, "row_version", None)


def _require_event(event: str, allowed: frozenset[str], domain: str) -> None:
    if event not in allowed:
        raise ValueError(f"event {event!r} does not belong to the {domain} domain")


# =============================================================================
# Ҳастаи умумӣ
# =============================================================================
def notify_construction(
    *,
    company: Any,
    event: str,
    entity_id: Any,
    recipients: Iterable[Any],
    subject: str = "",
    marker: Any = None,
    data: Mapping[str, Any] | None = None,
    actor: Any = None,
) -> list[Notification]:
    """Огоҳиномаи идемпотентиро барои як гурӯҳи гирандагон месозад.

    Барои гирандае, ки ҳамин ҳодисаро аллакай гирифтааст, чизе сохта намешавад.
    Санҷиш ЯК пурсиш аст барои ҳамаи гирандагон — на як пурсиш барои ҳар яке:
    вагарна ҳодисаи лоиҳавии дорои сӣ гиранда сӣ SELECT медод.
    """
    if event not in events.EVENTS:
        # Номи хатонавишт ҳеҷ гоҳ ба база наравад: сатри бо навъи нодуруст
        # сабтшуда абадӣ мемонад ва ҳеҷ экран онро намефаҳмад.
        raise ValueError(f"unknown construction event: {event!r}")
    targets = _unique_recipients(recipients, actor=actor)
    if not targets:
        return []

    key = dedupe_key(event, entity_id, marker)
    payload = events.scrub_payload(data)
    # Пас аз филтр гузошта мешаванд — то ҳеҷ даъваткунанда онҳоро иваз накунад.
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
    title = _title(event, subject)
    created: list[Notification] = []
    for recipient in targets:
        if recipient.pk in delivered:
            continue
        created.append(
            notification_services.notify(
                company=company,
                recipient=recipient,
                type=event,
                title=title,
                # ``body`` қасдан холӣ — ниг. docstring-и модул.
                body="",
                data=dict(payload),
            )
        )
    return created


# =============================================================================
# Вазифаҳо
# =============================================================================
_TASK_MARKER_FIELDS: Final[Mapping[str, str]] = {
    events.TASK_CREATED: "created_at",
    events.TASK_COMPLETED: "completed_at",
    events.TASK_VERIFIED: "verified_at",
}


def task_recipient_ids(task: Any, *, actor: Any = None) -> set[Any]:
    """Масъул + бригада + нозирон. Ду пурсиш, новобаста аз андозаи бригада."""
    ids: set[Any] = {task.responsible_user_id}
    ids.update(task.task_assignees.values_list("user_id", flat=True))
    ids.update(task.followers.values_list("user_id", flat=True))
    return _clean_ids(ids, actor)


def notify_task_event(
    task: Any,
    event: str,
    *,
    recipients: Iterable[Any] | None = None,
    actor: Any = None,
    marker: Any = None,
) -> list[Notification]:
    _require_event(event, events.TASK_EVENTS, "task")
    if recipients is None:
        recipients = resolve_users(task.company, task_recipient_ids(task, actor=actor))
    return notify_construction(
        company=task.company,
        event=event,
        entity_id=task.pk,
        recipients=recipients,
        subject=task.title,
        marker=marker if marker is not None else _default_marker(task, event, _TASK_MARKER_FIELDS),
        data=events.task_payload(task),
        actor=actor,
    )


# =============================================================================
# Ҳисоботи рӯзона
# =============================================================================
_DAILY_MARKER_FIELDS: Final[Mapping[str, str]] = {
    events.DAILY_REPORT_SUBMITTED: "submitted_at",
    events.DAILY_REPORT_APPROVED: "approved_at",
}


def daily_report_recipient_ids(report: Any, *, actor: Any = None) -> set[Any]:
    ids: set[Any] = {report.author_id, report.supervisor_id}
    ids.update(_role_user_ids(report.company, report.project_id, PROJECT_LEAD_ROLES))
    return _clean_ids(ids, actor)


def notify_daily_report_event(
    report: Any,
    event: str,
    *,
    recipients: Iterable[Any] | None = None,
    actor: Any = None,
    marker: Any = None,
) -> list[Notification]:
    _require_event(event, events.DAILY_REPORT_EVENTS, "daily report")
    if recipients is None:
        recipients = resolve_users(report.company, daily_report_recipient_ids(report, actor=actor))
    return notify_construction(
        company=report.company,
        event=event,
        entity_id=report.pk,
        recipients=recipients,
        # Ҳисобот ном надорад — сана ва баст ягона шиносаи хондашавандаи он аст.
        subject=f"{report.report_date.isoformat()} ({report.shift})",
        marker=marker
        if marker is not None
        else _default_marker(report, event, _DAILY_MARKER_FIELDS),
        data=events.daily_report_payload(report),
        actor=actor,
    )


# =============================================================================
# Пешрафт
# =============================================================================
_PROGRESS_MARKER_FIELDS: Final[Mapping[str, str]] = {
    events.PROGRESS_UPDATED: "reported_at",
    events.PROGRESS_APPROVED: "approved_at",
}


def progress_recipient_ids(update: Any, *, actor: Any = None) -> set[Any]:
    ids: set[Any] = {update.reported_by_id}
    ids.update(_role_user_ids(update.company, update.project_id, PROJECT_LEAD_ROLES))
    return _clean_ids(ids, actor)


def notify_progress_event(
    update: Any,
    event: str,
    *,
    recipients: Iterable[Any] | None = None,
    actor: Any = None,
    marker: Any = None,
) -> list[Notification]:
    _require_event(event, events.PROGRESS_EVENTS, "progress")
    if recipients is None:
        recipients = resolve_users(update.company, progress_recipient_ids(update, actor=actor))
    return notify_construction(
        company=update.company,
        event=event,
        entity_id=update.pk,
        recipients=recipients,
        # Фоиз бо ``Decimal`` мемонад — ``scrub_payload`` онро ба сатри дақиқ
        # табдил медиҳад, бинобар ин дар сарлавҳа ҳам хатои дуӣ нест.
        subject=f"{update.percent}%",
        marker=marker
        if marker is not None
        else _default_marker(update, event, _PROGRESS_MARKER_FIELDS),
        data=events.progress_payload(update),
        actor=actor,
    )


# =============================================================================
# Санҷишҳо
# =============================================================================
_INSPECTION_MARKER_FIELDS: Final[Mapping[str, str]] = {
    events.INSPECTION_SCHEDULED: "scheduled_at",
    events.INSPECTION_FAILED: "completed_at",
    events.INSPECTION_PASSED: "completed_at",
}


def inspection_recipient_ids(inspection: Any, *, actor: Any = None) -> set[Any]:
    ids: set[Any] = {inspection.inspector_id}
    ids.update(
        _role_user_ids(
            inspection.company, inspection.project_id, (*QUALITY_ROLES, *PROJECT_LEAD_ROLES)
        )
    )
    return _clean_ids(ids, actor)


def notify_inspection_event(
    inspection: Any,
    event: str,
    *,
    recipients: Iterable[Any] | None = None,
    actor: Any = None,
    marker: Any = None,
) -> list[Notification]:
    _require_event(event, events.INSPECTION_EVENTS, "inspection")
    if recipients is None:
        recipients = resolve_users(
            inspection.company, inspection_recipient_ids(inspection, actor=actor)
        )
    return notify_construction(
        company=inspection.company,
        event=event,
        entity_id=inspection.pk,
        recipients=recipients,
        subject=inspection.title,
        marker=marker
        if marker is not None
        # ``reopened_count`` ба нишона ҳамроҳ мешавад: санҷиши дубора
        # кушодашуда ва аз нав нагузашта бояд огоҳиномаи НАВ диҳад.
        else f"{_marker_text(_default_marker(inspection, event, _INSPECTION_MARKER_FIELDS))}"
        f"#{inspection.reopened_count}",
        data=events.inspection_payload(inspection),
        actor=actor,
    )


# =============================================================================
# Нуқсҳо
# =============================================================================
_DEFECT_MARKER_FIELDS: Final[Mapping[str, str]] = {
    events.DEFECT_CREATED: "detected_at",
    events.DEFECT_RESOLVED: "resolved_at",
    events.DEFECT_VERIFIED: "verified_at",
}


def defect_recipient_ids(defect: Any, *, actor: Any = None) -> set[Any]:
    """Иҷрокунанда; барои нуқси КРИТИКӢ — инчунин роҳбарият ва сифат."""
    ids: set[Any] = {defect.assigned_to_id}
    if defect.severity == DefectSeverity.CRITICAL:
        ids.update(
            _role_user_ids(defect.company, defect.project_id, (*PROJECT_LEAD_ROLES, *QUALITY_ROLES))
        )
    return _clean_ids(ids, actor)


def notify_defect_event(
    defect: Any,
    event: str,
    *,
    recipients: Iterable[Any] | None = None,
    actor: Any = None,
    marker: Any = None,
) -> list[Notification]:
    _require_event(event, events.DEFECT_EVENTS, "defect")
    if recipients is None:
        recipients = resolve_users(defect.company, defect_recipient_ids(defect, actor=actor))
    return notify_construction(
        company=defect.company,
        event=event,
        entity_id=defect.pk,
        recipients=recipients,
        subject=f"{defect.short_code} — {defect.title}",
        marker=marker
        if marker is not None
        # Бозкушоӣ мӯҳри худро надорад — шумораи бозкушоӣ нишонаи он аст.
        else f"{_marker_text(_default_marker(defect, event, _DEFECT_MARKER_FIELDS))}"
        f"#{defect.reopened_count}",
        data=events.defect_payload(defect),
        actor=actor,
    )


# =============================================================================
# Ҳуҷҷатҳо
# =============================================================================
def document_recipient_ids(document: Any, *, actor: Any = None) -> set[Any]:
    ids: set[Any] = {document.author_id, document.reviewer_id, document.approver_id}
    ids.update(_role_user_ids(document.company, document.project_id, DOCUMENT_ROLES))
    return _clean_ids(ids, actor)


def notify_document_event(
    document: Any,
    event: str,
    *,
    recipients: Iterable[Any] | None = None,
    extra_recipient_ids: Iterable[Any] | None = None,
    actor: Any = None,
    marker: Any = None,
) -> list[Notification]:
    """``extra_recipient_ids`` — гирандагони МАХСУСИ ҳамин гузариш.

    Рӯйхати пешфарз (муаллиф, ревизор, тасдиқкунанда, назоратчии ҳуҷҷат) аз
    майдонҳои ХУДИ ҳуҷҷат сохта мешавад, бинобар ин тасдиқкунандаи ДУЮМ ва
    минбаъдаи ``submit_review`` ба он намеафтад: ҳуҷҷат ҳамагӣ як ``reviewer``
    ва як ``approver`` дорад. Маҳз ҳамин холигӣ сабаби он буд, ки
    ``services_document.submit_review`` ба ҷои қубур роҳи ДУЮМи мустақимро низ
    медавонд — ва тасдиқкунандаи аввал ду огоҳинома бо ду мактуб мегирифт.

    Идентификаторҳо қабул мешаванд, на объектҳо: дарвозаи узвият бояд ЯГОНА
    бимонад (``resolve_users``), вагарна даъваткунанда метавонист огоҳиномаро
    ба корбари ширкати БЕГОНА расонад.
    """
    _require_event(event, events.DOCUMENT_EVENTS, "document")
    if recipients is None:
        ids = document_recipient_ids(document, actor=actor)
        if extra_recipient_ids:
            ids |= _clean_ids(extra_recipient_ids, actor)
        recipients = resolve_users(document.company, ids)
    return notify_construction(
        company=document.company,
        event=event,
        entity_id=document.pk,
        recipients=recipients,
        subject=f"{document.document_number} — {document.title}",
        # Ҳуҷҷат барои ин се гузариш мӯҳри ҷудогона надорад; ҳолат + ревизия
        # нишонаи дурусти «ин маҳз ҳамон гузариш аст» мебошад.
        marker=marker
        if marker is not None
        else f"{document.status}#{document.current_revision_id}",
        data=events.document_payload(document),
        actor=actor,
    )


# =============================================================================
# Маррагоҳҳо
# =============================================================================
_MILESTONE_MARKER_FIELDS: Final[Mapping[str, str]] = {
    events.MILESTONE_ACHIEVED: "actual_date",
}


def milestone_recipient_ids(milestone: Any, *, actor: Any = None) -> set[Any]:
    ids: set[Any] = {milestone.owner_id}
    ids.update(_role_user_ids(milestone.company, milestone.project_id, PROJECT_LEAD_ROLES))
    return _clean_ids(ids, actor)


def notify_milestone_event(
    milestone: Any,
    event: str,
    *,
    recipients: Iterable[Any] | None = None,
    actor: Any = None,
    marker: Any = None,
) -> list[Notification]:
    _require_event(event, events.MILESTONE_EVENTS, "milestone")
    if recipients is None:
        recipients = resolve_users(
            milestone.company, milestone_recipient_ids(milestone, actor=actor)
        )
    return notify_construction(
        company=milestone.company,
        event=event,
        entity_id=milestone.pk,
        recipients=recipients,
        subject=milestone.name,
        marker=marker
        if marker is not None
        else _default_marker(milestone, event, _MILESTONE_MARKER_FIELDS),
        data=events.milestone_payload(milestone),
        actor=actor,
    )


# =============================================================================
# Васлкунандаҳо (realtime + огоҳинома дар як даъват)
# =============================================================================
# Ин ҷо ду қабат (пахши realtime-и ``events`` ва сатри устувори огоҳинома) дар
# ЯК даъват якҷоя мешаванд — то service-ҳо ба ҷои ду сатр як сатри
# ``transaction.on_commit(...)`` нависанд ва ҳар домен ЯГОНА созандаи payload-и
# худро истифода барад.
#
# *** ЧАРО ҲАР ДУ BEST-EFFORT ***
#
# Даъвати ин функсияҳо ПАС АЗ commit-и mutation-и асосӣ (тавассути
# ``transaction.on_commit``) иҷро мешавад: то он лаҳза сабти домен аллакай
# устувор аст. ``broadcast_construction`` худ дохили ``try/except`` аст; сохтани
# огоҳинома низ ин ҷо фурӯ бурда мешавад, то афтидани қабати realtime ё пойгоҳи
# огоҳинома дар ``on_commit`` ба дархости корӣ баргашт нахӯрад.


def _emit(
    instance: Any,
    event: str,
    *,
    payload_builder: Callable[[Any], dict[str, Any]],
    notifier: Callable[..., Any],
    actor: Any,
    notifier_kwargs: Mapping[str, Any] | None = None,
    notify: bool = True,
) -> None:
    """Пахши realtime, огоҳинома ва webhook-и берунӣ — ҳамааш best-effort.

    Тартиб қасдан ҳамин аст: канали ДОХИЛӢ аввал. Агар қабати webhook сангин
    шавад, ҳамкори дохилӣ ҳамоно фавран мебинад, ки чӣ шуд.

    ``notify=False`` ТАНҲО қабати огоҳиномаро хомӯш мекунад — пахши realtime ва
    webhook мемонанд. Ин барои ҳолати ЯГОНА лозим аст: даъваткунанда барои
    ҲАМИН гузариш аллакай огоҳиномаи МАХСУСИ худро мефиристад ва сатри дуюм
    танҳо такрор мешуд (ниг. ``services_defect.notify_critical_defect``).
    Хомӯш кардани ҳарду қабат ҳеҷ гоҳ дуруст нест: экрани кушода бояд ҳамеша
    нав шавад.
    """
    payload = payload_builder(instance)
    events.broadcast_construction(instance.company_id, event, payload)
    if notify:
        try:
            # ``notifier_kwargs`` танҳо ба қабати ОГОҲИНОМА меравад: пахши
            # realtime ба ГУРӮҲИ ширкат аст ва гирандаи шахсӣ надорад, webhook
            # бошад умуман берун аз система кор мекунад.
            notifier(instance, event, actor=actor, **(notifier_kwargs or {}))
        except Exception:
            # Огоҳинома best-effort аст — ниг. шарҳи боло.
            log.debug("construction_notify_failed", extra={"construction_event": event})
    _publish_webhook(instance, event, payload)


def _publish_webhook(instance: Any, event: str, payload: Mapping[str, Any]) -> None:
    """Ҳамон рӯйдодро ба муҳаррики webhook мефиристад.

    Даъват МУСТАҚИМ аст (бе ``on_commit``-и дуюм): ҳамаи даъваткунандагони
    ``emit_*`` аллакай дар ``transaction.on_commit`` мебошанд (ниг. шарҳи
    боло), бинобар ин печонидани такрорӣ танҳо як қабати иловагӣ мешуд.

    ``publish_domain_event`` худаш ҳеҷ гоҳ истисно намепартояд; ``try`` ин ҷо
    барои ҳолати ноумедӣ (масалан нокомии import) аст — амали домен ва
    огоҳиномаи дохилӣ набояд аз қабати интегратсия вобаста бошанд.
    """
    try:
        from apps.integrations.hooks import publish_domain_event

        publish_domain_event(
            instance.company,
            event,
            payload,
            dedupe=(instance.pk, getattr(instance, "row_version", None)),
        )
    except Exception:
        log.warning("construction_webhook_failed", extra={"construction_event": event})


def emit_task(task: Any, event: str, *, actor: Any = None) -> None:
    _emit(task, event, payload_builder=events.task_payload, notifier=notify_task_event, actor=actor)


def emit_daily_report(report: Any, event: str, *, actor: Any = None) -> None:
    _emit(
        report,
        event,
        payload_builder=events.daily_report_payload,
        notifier=notify_daily_report_event,
        actor=actor,
    )


def emit_progress(update: Any, event: str, *, actor: Any = None) -> None:
    _emit(
        update,
        event,
        payload_builder=events.progress_payload,
        notifier=notify_progress_event,
        actor=actor,
    )


def emit_inspection(inspection: Any, event: str, *, actor: Any = None) -> None:
    _emit(
        inspection,
        event,
        payload_builder=events.inspection_payload,
        notifier=notify_inspection_event,
        actor=actor,
    )


def emit_defect(defect: Any, event: str, *, actor: Any = None, notify: bool = True) -> None:
    _emit(
        defect,
        event,
        payload_builder=events.defect_payload,
        notifier=notify_defect_event,
        actor=actor,
        notify=notify,
    )


def emit_document(
    document: Any,
    event: str,
    *,
    actor: Any = None,
    extra_recipient_ids: Iterable[Any] | None = None,
) -> None:
    _emit(
        document,
        event,
        payload_builder=events.document_payload,
        notifier=notify_document_event,
        actor=actor,
        notifier_kwargs={"extra_recipient_ids": extra_recipient_ids},
    )


def emit_milestone(milestone: Any, event: str, *, actor: Any = None) -> None:
    _emit(
        milestone,
        event,
        payload_builder=events.milestone_payload,
        notifier=notify_milestone_event,
        actor=actor,
    )
