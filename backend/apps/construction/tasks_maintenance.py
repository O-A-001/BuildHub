"""Корҳои даврии модули сохтмон (Phase 5, §20).

Нӯҳ вазифаи даврӣ дар ин модул зиндагӣ мекунад. Ҳамаашон ба навбати
``maintenance`` мераванд ва ҳамаашон як қарордоди ягона доранд: сканкунӣ →
батчи tenant → коркарди сатр дар transaction-и ҷудогона → ҳисобкунакҳо.

*** ЧАРО МОДУЛИ ҶУДОГОНА ВА ЧАРО ИН ХАТАРНОК АСТ ***

``Celery.autodiscover_tasks()`` танҳо ``tasks.py``-и ҳар app-ро import мекунад.
Task-и дар ``tasks_maintenance.py`` эълоншуда бе import-и ОШКОРО дар
``apps/construction/tasks.py`` ба registry-и worker НАМЕРАСАД: web онро
``.delay()`` карда метавонад (ном ба паём меравад), вале worker бо ``KeyError``
рад мекунад ва job абадӣ дар навбат мемонад. Маҳз ҳамин камбудӣ бо
``process_crm_import`` дар stack-и зинда рух дод, ва маҳз барои ҳамин
``backend/tests/test_celery_task_registry.py`` вуҷуд дорад. Сатри import ва
сабтҳои ``CELERY_BEAT_SCHEDULE`` ба ОРКЕСТРАТОР тааллуқ доранд — ниг.
``needs_from_orchestrator``.

*** ИДЕМПОТЕНТӢ БЕ СУТУНИ НАВ ***

Дар CRM ҳар task сутуни худро дошт (``reminder_sent_at``, ``overdue_marked_at``).
Ин ҷо моделҳо қулфанд (migration манъ аст), бинобар ин калиди идемпотентӣ дар
дафтарҳои МАВҶУДА нигоҳ дошта мешавад. Се навъи дафтар — вобаста ба он ки
худи вазифа чӣ кор мекунад:

* ``mark_*`` / ``find_*`` — дафтар ``AuditEvent``: калид дар
  ``metadata["dedup_key"]``. Маҳз audit интихоб шуд, зеро ФАКТ бояд сабт шавад
  ҳатто вақте ки гиранда нест (вазифаи бе масъул, лоиҳаи бе прораб). Агар
  дафтар огоҳинома мебуд, чунин объект ҳар иҷро аз нав коркард мешуд;
* ``notify_*`` — дафтар худи ``Notification``: калид дар
  ``data["dedup_key"]``. Объекти бе гиранда ҳеҷ чиз наменависад, бинобар ин
  такрори сканкунии он ҳеҷ асар намегузорад ва audit беҳуда дам намезанад;
* ``mark_missed_milestones`` ва ``refresh_construction_analytics_cache`` умуман
  дафтар намехоҳанд: якум ҳолати доменро иваз мекунад (сатри ``missed`` дигар
  номзад нест), дуюм upsert-и детерминистӣ аст (``ProgressSnapshot`` барои як
  сана як сатр дорад).

Калид ҳамеша сатри детерминистӣ аст ва ду шакл дорад — вобаста ба он ки
ёддиҳонӣ бояд ЯК бор ояд ё ҲАР РӮЗ:

* ЯКБОРА — ``<action>:<object_id>``, тирезаи дафтар = тирезаи сканкунӣ.
  Ба «мӯҳлат наздик аст» ва «тамғаи мӯҳлатгузашт» тааллуқ дорад: такрори
  ҳаррӯзаи он танҳо садо мебуд ва корбарро ба хомӯш кардани огоҳиномаҳо мебурд;
* ҲАРРӮЗА — ``<event>:<object_id>:<сана>``, тирезаи дафтар = ҳамон рӯз. Ба
  «кор дер шуд» тааллуқ дорад (``notify_overdue_defects``,
  ``notify_pending_inspections``, ``notify_pending_document_reviews``): маҳз
  такрор кор мекунад, вагарна нуқси кушода абадӣ дар рӯйхат мемонад.

Истиснои ягона ``find_missing_daily_reports`` аст: он ба ҷои сатр ҶУФТи
(лоиҳа, сана)-ро коркард мекунад, бинобар ин калидаш ҳамеша санаро дар бар
мегирад.

*** ЧАРО КАЛИД ВА ИСТИСНОИ SQL БОЯД ЯК ЧИЗРО ГӮЯНД ***

Батч маҳдуд аст (``batch_size``), бинобар ин объектҳои аллакай коркардшуда
бояд дар САТҲИ SQL аз номзадӣ бароварда шаванд — вагарна дар ширкати калон
ҳамон сатрҳои кӯҳна ҳар бор тамоми батчро мехӯрданд ва объекти НАВ ҳеҷ гоҳ
навбат намегирифт. Истиснои SQL аз рӯи ``entity_id``/``object_id`` меравад,
бинобар ин калид низ бояд маҳз ҳамон гранулярнокӣ дошта бошад: барои
ёддиҳонии ЯКБОРА — бе сана (тиреза худаш давр аст), барои ҲАРРӮЗА — бо сана
(дафтар танҳо ҳамон рӯзро мегирад). Агар калид аз истиснои SQL нозуктар мешуд,
объекти бо санаи нав ҳеҷ гоҳ ба батч намерасид ва санҷиши калид беэътибор
мемонд.

Натиҷаи амалӣ, ки бояд донист: агар мӯҳлати вазифа кӯчонида шаваду боз дар
ҲАМОН тиреза гузарад, тамғаи дуюм намеравад. Ин қасдан аст — муҳофизат аз
спам аз тамғаи дуюм дар як тиреза муҳимтар аст.

*** ТИРЕЗАИ СКАНКУНӢ ***

Ҳар вазифа тирезаи маҳдуди вақт дорад (``*_LOOKBACK_DAYS``). Ду сабаб: (1)
пурсиш аз рӯи индекс маҳдуд мемонад ва бо калон шудани таърих суст намешавад;
(2) пурсиши дафтар ҲАМОН тирезаро мегирад, бинобар ин «як бор тамға зада шуд»
ва «дар тиреза ҳаст» ҳамеша ҳамоҳанганд. Тиреза аз даври иҷро чандин маротиба
калонтар аст, то таваққуфи хидматӣ (нигоҳдорӣ, кӯчонидан) ба тамғаи такрорӣ
наорад.

*** ЧАРО ҲАР САТР TRANSACTION-И ҶУДОГОНА ***

Як сатри мушкил тамоми батчро барбод намедиҳад: хато сабт мешавад,
ҳисобкунаки ``failed`` зиёд мешавад ва вазифа ба сатри навбатӣ мегузарад.
``select_for_update(skip_locked=True, of=("self",))`` сатрҳои аллакай
қулфшударо хомӯшона мегузарад, бинобар ин ду worker ба ҳам интизор намешаванд
ва як сатрро ду бор коркард намекунанд. ``of=("self",)`` ҳатмист: филтр
метавонад ба ҷадвали ҳамсоя пайваст шавад (``document__status``) ва бе он
Postgres сатри бегонаро низ қулф мекард.

Огоҳинома ва сабти дафтар ҲАМЕША дар ЯК transaction ҳастанд. Агар дафтар
пештар навишта мешуд, нокомии қабати огоҳинома ёддиҳониро ХОМӮШОНА нест
мекард; агар баръакс — хатои баъдӣ огоҳиномаи такрорӣ медод.

*** ЧАРО ҲОЛАТИ ВАЗИФА ИВАЗ НАМЕШАВАД ***

``mark_overdue_construction_tasks`` ба ``ConstructionTask.status`` ДАСТ
НАМЕЗАНАД. «Дер шуд» натиҷаи СОАТ аст, на қарори бизнес: кори дирӯз
мӯҳлатгузашта метавонад имрӯз ``completed`` шавад. Агар job ҳолатро иваз
мекард, он қарори инсонро аз ӯ мегирифт ва ҳар рӯз ислоҳи дастӣ талаб мешуд.
Бинобар ин танҳо ФАКТ сабт мешавад (audit + огоҳинома), ва ҳолати ниҳоиро
корбар мегузорад. ``ConstructionStatusHistory`` низ сатр намегирад: таърихи
гузариш бе гузариши воқеӣ дурӯғ мебуд. Бо ҳамин сабаб ``row_version``
бардошта намешавад — вагарна корбаре, ки ҳамон лаҳза шакли таҳрирро кушода
буд, ``stale_version``-и бемаъно мегирифт.

Истиснои қасдан — ``mark_missed_milestones``: ``ConstructionMilestone.Status``
ҳолати ``missed``-ро ДОРАД ва он маҳз санаи гузашта маъно дорад, бинобар ин
гузариш аз ҳамон дари хидматии одам
(``services_schedule.change_milestone_status``) мегузарад: матритса, сабаби
ҳатмӣ, ``ConstructionStatusHistory`` ва audit ҳама як нусха мемонанд.

*** N+1 ***

Фазаи СКАНКУНӢ ҳеҷ гоҳ пурсиши сатрӣ надорад: ширкат, гирандагони нақшҳо,
корбарон, бригада ва дафтар ҳар кадом ЯК пурсиш барои тамоми батч мегиранд.
Сатри қулфшуда бо ``select_related`` меояд, то дастрасӣ ба
``document``/``project`` пурсиши нав насозад. Фазаи НАВИШТ бо қасд сатрӣ аст
(ҳар сатр қулфи худ ва transaction-и худро дорад) — ин нархи бехатарӣ аст, на
N+1.

*** ЛОГ БЕ PII ***

Дар лог танҳо идентификатор ва ҳисобкунак меравад. Ном, почта, телефон, унвони
вазифа ва матни нуқс ҳеҷ гоҳ ба лог намераванд — журнали хидматӣ аксар вақт ба
системаи беруна интиқол дода мешавад.
"""

from __future__ import annotations

import datetime as dt
import logging
from collections.abc import Callable, Iterable, Sequence
from typing import Any

from celery import shared_task
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import OperationalError, transaction
from django.db.models import F
from django.utils import timezone
from django.utils.dateparse import parse_datetime

log = logging.getLogger("buildhub.construction")

#: Хатоҳои ГУЗАРОи база — маҳз инҳо retry-и худкорро сазоворанд. Хатои домен ё
#: маълумот такрор карда намешавад: он бо retry ислоҳ намешавад.
RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

# --- Навъҳои огоҳинома (фронт маҳз ҳамин сатрҳоро мешиносад) -----------------
NOTIFY_TASK_OVERDUE = "construction.task.overdue"
NOTIFY_TASK_DUE = "construction.task.due_soon"
NOTIFY_MILESTONE_UPCOMING = "construction.milestone.upcoming"
NOTIFY_MILESTONE_MISSED = "construction.milestone.missed"
NOTIFY_DAILY_REPORT_MISSING = "construction.daily_report.missing"
NOTIFY_DEFECT_OVERDUE = "construction.defect.overdue"
NOTIFY_INSPECTION_PENDING = "construction.inspection.pending"
NOTIFY_DOCUMENT_REVIEW_PENDING = "construction.document.review_pending"

# --- Action-ҳои audit (дафтари тамға) ----------------------------------------
AUDIT_TASK_OVERDUE = "construction_task.overdue"
AUDIT_DAILY_REPORT_MISSING = "construction_daily_report.missing"

#: Slug-и entity — ҳамон қиматҳое, ки қабати service истифода мебарад, то
#: ҷустуҷӯи таърих сатрҳои як доменро ба ду ном тақсим накунад.
TASK_ENTITY = "construction_task"
DAILY_REPORT_ENTITY = "construction_daily_report"

# --- Пешфарзҳо ---------------------------------------------------------------
# Ҳамаашон аз ``settings`` хонда мешаванд, агар он ҷо бошанд. ``getattr`` бо
# пешфарз қасдан аст: ``config/**`` ба оркестратор тааллуқ дорад ва модул бояд
# ҳам ТО ва ҳам БАЪДИ илова шудани танзимот якхела кор кунад.
DEFAULT_TENANT_BATCH = 100
DEFAULT_ROW_BATCH = 200
DEFAULT_PROJECT_BATCH = 100
DEFAULT_TASK_DUE_LEAD_DAYS = 3
DEFAULT_MILESTONE_LEAD_DAYS = 7
DEFAULT_OVERDUE_LOOKBACK_DAYS = 30
DEFAULT_DAILY_REPORT_LOOKBACK_DAYS = 7
DEFAULT_INSPECTION_LEAD_HOURS = 24
#: Тирезаи дафтар барои калиди ҲАРРӮЗА. Ду рӯз, на як: марзи рӯз дар минтақаи
#: вақти лоиҳа ва минтақаи вақти сервер метавонад чанд соат фарқ кунад.
DAILY_LEDGER_WINDOW_DAYS = 2


def _setting(name: str, default: int) -> int:
    """Танзимоти ададӣ бо пешфарзи маҳаллӣ (ниг. эзоҳи «Пешфарзҳо»)."""
    return int(getattr(settings, name, default))


def _row_batch(batch_size: int | None) -> int:
    return int(batch_size or _setting("CONSTRUCTION_MAINTENANCE_BATCH_SIZE", DEFAULT_ROW_BATCH))


def _project_batch(batch_size: int | None) -> int:
    return int(batch_size or _setting("CONSTRUCTION_PROJECT_BATCH_SIZE", DEFAULT_PROJECT_BATCH))


def _tenant_batch(tenant_limit: int | None) -> int:
    return int(tenant_limit or _setting("CONSTRUCTION_TENANT_BATCH_SIZE", DEFAULT_TENANT_BATCH))


# =============================================================================
# Ёридиҳандаҳои муштарак
# =============================================================================
def resolve_moment(now: dt.datetime | str | None = None) -> dt.datetime:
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


def day_start(moment: dt.datetime) -> dt.datetime:
    """Нимишабии рӯзи маҳаллии ҳамон лаҳза — сарҳади тирезаи дафтар."""
    naive = dt.datetime.combine(timezone.localdate(moment), dt.time.min)
    return timezone.make_aware(naive, timezone.get_current_timezone())


def tenant_ids(queryset: Any, *, limit: int) -> list[Any]:
    """Рӯйхати ширкатҳое, ки дар ин иҷро номзад доранд.

    ``order_by("company_id")`` ҳатмист: бе тартиб ``DISTINCT`` + буриш аз
    нақшаи иҷрои база вобаста мешуд ва ҳамон ширкатҳо метавонистанд ҳамеша
    берун монанд (гуруснагии tenant).
    """
    return list(
        queryset.values_list("company_id", flat=True).order_by("company_id").distinct()[:limit]
    )


def company_of(company_id: Any) -> Any:
    """Объекти ширкат — ЯК бор барои тамоми батч.

    ``notify`` ва ``audit.record`` объекти ``Company`` мехоҳанд. Гирифтани он
    аз ҳар сатр (``row.company``) як пурсиши иловагӣ барои ҲАР сатр медод —
    маҳз ҳамон N+1, ки манъ аст.
    """
    from apps.companies.models import Company

    return Company.objects.filter(pk=company_id).first()


# --- Дафтари audit -----------------------------------------------------------
def audit_ledger(*, company_id: Any, action: str, since: dt.datetime) -> tuple[set[str], set[str]]:
    """Дафтари тамғаҳои ҳамон ширкат дар тиреза.

    Ду маҷмӯа бармегардонад: идентификаторҳои объект (барои истиснои SQL, то
    батч ба сатрҳои аллакай тамғадор беҳуда сарф нашавад) ва калидҳои пурра
    (барои санҷиши дақиқ дар дохили қулф).
    """
    from apps.audit.models import AuditEvent

    ids: set[str] = set()
    keys: set[str] = set()
    rows = AuditEvent.objects.filter(
        company_id=company_id, action=action, occurred_at__gte=since
    ).values_list("entity_id", "metadata")
    for entity_id, metadata in rows:
        if entity_id:
            ids.add(str(entity_id))
        key = (metadata or {}).get("dedup_key")
        if key:
            keys.add(str(key))
    return ids, keys


def audit_key_exists(*, company_id: Any, action: str, since: dt.datetime, key: str) -> bool:
    """Санҷиши такрории дафтар — маҳз дар дохили қулфи сатр.

    Маҷмӯаи ``audit_ledger`` ПЕШ аз ҳалқа гирифта мешавад ва метавонад кӯҳна
    шавад: worker-и дуюм, ки ҳамон лаҳза кор мекард, аллакай навишта бошад.
    Қулф ин ҳолатро барои сатрҳои ҲАМЗАМОН мебандад, ин пурсиш бошад — барои
    иҷроҳои ПАИҲАМ.
    """
    from apps.audit.models import AuditEvent

    return AuditEvent.objects.filter(
        company_id=company_id,
        action=action,
        occurred_at__gte=since,
        metadata__dedup_key=key,
    ).exists()


# --- Дафтари огоҳинома -------------------------------------------------------
def notification_ledger(
    *, company_id: Any, event: str, since: dt.datetime
) -> tuple[set[str], set[str]]:
    """Ҳамон қарордоди ``audit_ledger``, вале аз рӯи ``Notification``.

    ``all_objects`` қасдан аст: огоҳиномаи нестшуда (soft-delete) бояд боз ҳам
    такрорро бандад — «нест кардам» маънои «дубора фирист»-ро надорад.
    """
    from apps.notifications.models import Notification
    from apps.notifications.services import dedupe_value

    ids: set[str] = set()
    keys: set[str] = set()
    rows = Notification.all_objects.filter(
        company_id=company_id, type=event, created_at__gte=since
    ).values_list("data", flat=True)
    for data in rows:
        payload = data or {}
        object_id = payload.get("object_id")
        if object_id:
            ids.add(str(object_id))
        # 【ЧАРО ``dedupe_value``, НА ``payload.get("dedup_key")``】
        # Дафтар ду имлои калидро мебинад. Сатрҳои ин вазифаҳо ``dedup_key``
        # менависанд, вале ҳамон рӯйдод метавонад аз ``*/notifications.py``-и
        # домен ояд ва он ҳамеша имлои КАНОНИИ ``dedupe_key``-ро менависад
        # (ниг. ``apps/notifications/services.py``). Хониши танҳо-як-имло
        # маънои онро дошт, ки дафтар сатри аллакай фиристодаро НАМЕДИД ва
        # огоҳинома ҳар иҷро аз нав мерафт — маҳз он такроре, ки калид бояд
        # пешгирӣ кунад.
        key = dedupe_value(payload)
        if key:
            keys.add(key)
    return ids, keys


def notification_key_exists(*, company_id: Any, event: str, since: dt.datetime, key: str) -> bool:
    """Санҷиши такрории огоҳинома дар дохили қулф — ниг. ``audit_key_exists``."""
    from apps.notifications.models import Notification
    from apps.notifications.services import dedupe_lookup

    # ``dedupe_lookup`` ҳарду имлоро дар як ``Q`` мегирад — ниг. эзоҳи
    # ``notification_ledger``.
    return (
        Notification.all_objects.filter(
            company_id=company_id,
            type=event,
            created_at__gte=since,
        )
        .filter(dedupe_lookup(key))
        .exists()
    )


# --- Гирандагон --------------------------------------------------------------
def project_role_users(
    *, company_id: Any, project_ids: Iterable[Any], roles: Sequence[str]
) -> dict[Any, set[Any]]:
    """Харитаи ``project_id -> {user_id}`` барои нақшҳои додашуда.

    ЯК пурсиш барои тамоми батч — вагарна ҳар сатр як пурсиши нақш медод.
    """
    from .models import ConstructionRoleAssignment

    mapping: dict[Any, set[Any]] = {}
    ids = [pid for pid in project_ids if pid is not None]
    if not ids or not roles:
        return mapping
    rows = ConstructionRoleAssignment.objects.filter(
        company_id=company_id,
        project_id__in=ids,
        role__in=list(roles),
        archived_at__isnull=True,
    ).values_list("project_id", "user_id")
    for project_id, user_id in rows:
        mapping.setdefault(project_id, set()).add(user_id)
    return mapping


def recipients_by_id(*, company_id: Any, user_ids: Iterable[Any]) -> dict[Any, Any]:
    """Корбарони воқеан ҳуқуқдор — ду пурсиш барои тамоми батч.

    *** ЧАРО АЗ ``Membership`` МЕГУЗАРАД ***

    ``ConstructionRoleAssignment`` ва ``responsible_user`` метавонанд ба
    корманде ишора кунанд, ки аллакай аз ширкат рафтааст (нақши лоиҳавӣ ҳангоми
    хориҷшавӣ худ ба худ пок намешавад). Фиристодани огоҳинома ба чунин корбар
    ихроҷи маълумот аз tenant мебуд — бинобар ин ҳар гиранда бояд узви ФАЪОЛИ
    ҲАМОН ширкат бошад ва худи ҳисоб низ фаъол бошад.
    """
    from apps.memberships.models import Membership

    ids = {uid for uid in user_ids if uid is not None}
    if not ids:
        return {}
    allowed = set(
        Membership.objects.filter(
            company_id=company_id, user_id__in=ids, status=Membership.Status.ACTIVE
        ).values_list("user_id", flat=True)
    )
    if not allowed:
        return {}
    user_model = get_user_model()
    return {user.pk: user for user in user_model.objects.filter(pk__in=allowed, is_active=True)}


def pick_recipients(candidate_ids: Iterable[Any], users: dict[Any, Any]) -> list[Any]:
    """Аз идентификаторҳо корбарони ҳуқуқдорро бо тартиби УСТУВОР мегирад.

    Тартиб аз рӯи сатри UUID собит аст, то ду иҷро ҳамон пайдарпайиро диҳанд ва
    тест ба тартиби тасодуфии маҷмӯа вобаста набошад.
    """
    unique = sorted({cid for cid in candidate_ids if cid is not None}, key=str)
    return [users[uid] for uid in unique if uid in users]


def send_notifications(
    *,
    company: Any,
    recipients: Iterable[Any],
    event: str,
    title: str,
    body: str,
    data: dict[str, Any],
) -> int:
    """Огоҳиномаро ба ҳар гиранда мефиристад ва шумораи фиристодаро медиҳад.

    *** ЧАРО WEBHOOK МАҲЗ ИН ҶО ***

    Ин функсия ҳастаи МУШТАРАКИ ҳамаи вазифаҳои даврии шаш апп аст
    (``finance``, ``procurement``, ``warehouse``, ``workforce``, ``equipment``
    ва худи ``construction``). Рӯйдодҳои «мӯҳлат гузашт», «захира кам шуд»,
    «сертификат тамом мешавад» ҲАМАГӢ аз ҳамин ҷо мегузаранд ва ба
    ``notifications.py``-и домен намерасанд. Васл кардани webhook дар 21 ҷои
    даъват маънои 21 нусхаи қоида дошт; ин ҷо як сатр кофист.

    Ду ҷузъиёти муҳим:

    * ``publish_domain_event_after_commit`` — ``run_batch`` ҳар сатрро дар
      ``transaction.atomic``-и худ коркард мекунад ва мо ҳанӯз ДАРУНИ он
      ҳастем; рӯйдод бояд танҳо пас аз commit-и ҳамон сатр равад.
    * ``is_known_event`` — ин ҳаста барои огоҳиномаи ДОХИЛӢ низ истифода
      мешавад ва навъҳое дорад, ки рӯйдоди домен НЕСТАНД
      (``construction.task.overdue`` ва ғ. — онҳо дар ``events.py`` эълон
      нашудаанд ва дар ``EVENT_CATALOG`` намебошанд). Бе ин дарвоза ҳар
      иҷрои шабона log-и огоҳиро бо кодҳои дуруст пур мекард.
    * ``dedup_key`` (калиди ҲАРРӮЗАИ дафтари Phase 5) ҳамчун калиди
      идемпотентии webhook гирифта мешавад — ду иҷрои ҳамон рӯз таҳвили дуюм
      намесозад, вале иҷрои фардо мекунад.

    *** §W1-A: ҲАЛҚА → ``bulk_create`` (рафтор БЕТАҒЙИР) ***

    То ин мавҷ ин ҷо ҳалқаи оддӣ буд: ҳар гиранда як ``INSERT``-и ҷудогона ва
    як даъвати ``get_channel_layer()``. Дар ширкате, ки як ёддиҳонӣ ба сад
    корманд меравад, як сатри домен сад рафтуомади база медод — ва ин ҷо
    ҳастаи МУШТАРАКИ шаш апп аст, яъне зарар зарб мешавад.

    Кор ба ``services.notify_many`` (``bulk_create`` + пахши гурӯҳӣ) кӯчид.
    Имзо, тартиби гирандагон ва қимати бозгашт ҚАСДАН даст нахӯрданд: 21 ҷои
    даъват дар шаш апп ба ҳамин қарордод такя мекунанд ва тести регрессия маҳз
    ҳаминро мебандад.
    """
    from apps.notifications import services as notifications

    _publish_maintenance_webhook(company=company, event=event, data=data)
    created = notifications.notify_many(
        company=company,
        recipients=list(recipients),
        type=event,
        title=title,
        body=body,
        data=data,
    )
    return len(created)


def _publish_maintenance_webhook(*, company: Any, event: str, data: dict[str, Any]) -> None:
    """Рӯйдоди вазифаи даврӣ → муҳаррики webhook (ниг. ``send_notifications``)."""
    try:
        from apps.integrations.event_catalog import is_known_event
        from apps.integrations.hooks import publish_domain_event_after_commit

        if not is_known_event(event):
            return
        publish_domain_event_after_commit(
            company, event, data, dedupe=(data.get("dedup_key") or data.get("object_id") or "",)
        )
    except Exception:
        log.warning("maintenance_webhook_failed", extra={"maintenance_event": event})


def _empty_stats() -> dict[str, int]:
    return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}


def _merge(total: dict[str, int], part: dict[str, int]) -> dict[str, int]:
    for key, value in part.items():
        total[key] = total.get(key, 0) + value
    return total


def run_batch(
    *,
    model: Any,
    company_id: Any,
    criteria: dict[str, Any],
    row_ids: Sequence[Any],
    handle: Callable[[Any], int | None],
    event: str,
    select_related: Sequence[str] = (),
) -> dict[str, int]:
    """Ҳастаи муштараки ҳамаи вазифаҳои сатрӣ.

    ``row_ids`` дар фазаи сканкунӣ ҳисоб мешавад (он ҷо харитаҳои дастаҷамъӣ
    низ сохта мешаванд), бинобар ин ин ҷо пурсиши дуюми ҷустуҷӯ нест. Ҳар
    ``pk`` дар transaction-и худ бо қулфи ``skip_locked`` аз нав хонда мешавад
    ва ҲАМОН шарт дубора санҷида мешавад — байни сканкунӣ ва қулф корбар
    метавонист вазифаро анҷом диҳад, санаро кӯчонад ё сатрро нест кунад.

    ``handle`` шумораи огоҳиномаро бармегардонад ё ``None``, агар сатр дигар
    номзад набошад (масалан калид дар дафтар пайдо шуд ё гиранда нест).
    """
    stats = _empty_stats()
    stats["scanned"] = len(row_ids)
    for row_id in row_ids:
        try:
            with transaction.atomic():
                locked_qs = model.objects.filter(pk=row_id, company_id=company_id, **criteria)
                if select_related:
                    locked_qs = locked_qs.select_related(*select_related)
                locked = locked_qs.select_for_update(skip_locked=True, of=("self",)).first()
                if locked is None:
                    stats["skipped"] += 1
                    continue
                outcome = handle(locked)
                if outcome is None:
                    stats["skipped"] += 1
                    continue
                stats["processed"] += 1
                stats["notified"] += outcome
        except Exception:  # як сатри мушкил тамоми батчро набандад
            stats["failed"] += 1
            log.warning(
                "construction_maintenance_row_failed",
                extra={"event": event, "row_id": str(row_id), "company_id": str(company_id)},
                exc_info=True,
            )
    return stats


def run_for_tenants(
    *, scope: Any, tenant_limit: int, process: Callable[[Any], dict[str, int]], event: str
) -> dict[str, int]:
    """Ҳалқаи батчи tenant — коркарди ҳар ширкат ҷудо ва хатои он маҳдуд.

    Нокомии як ширкат набояд ширкатҳои дигарро аз ёддиҳонӣ маҳрум кунад:
    ҳамон қоидаи «як сатр тамоми батчро набандад», вале як зина болотар.
    """
    total = _empty_stats()
    for company_id in tenant_ids(scope, limit=tenant_limit):
        try:
            _merge(total, process(company_id))
        except Exception:
            total["failed"] += 1
            log.warning(
                "construction_maintenance_tenant_failed",
                extra={"event": event, "company_id": str(company_id)},
                exc_info=True,
            )
    return total


def _log_result(event: str, result: dict[str, int]) -> None:
    """Лог танҳо вақте, ки коре шуд ё хато буд — вагарна журнал шовқин мешавад."""
    if result.get("processed") or result.get("failed"):
        log.info(event, extra={"event": event, **result})


# =============================================================================
# Луғатҳои ҳолат ва нақш
#
# Ҳамаашон ФУНКСИЯанд, на константаи модул: ҳамон ҳиллаи ``apps/crm/tasks.py``
# — модул набояд моделҳоро дар вақти import кашад, зеро task-ҳо метавонанд
# пеш аз тайёр шудани реестри app бор шаванд.
# =============================================================================
def overdue_task_statuses() -> tuple[str, ...]:
    """Ҳолатҳое, ки барои онҳо «мӯҳлат» маъно дорад.

    ``draft`` нест: вазифаи ҳанӯз ба нақша дохилнашуда мӯҳлати ҳақиқӣ надорад.
    ``completed``/``verified``/``cancelled`` низ нестанд — кор аллакай тамом
    шудааст ва ёддиҳонӣ танҳо шовқин мебуд.
    """
    from .models_task import ConstructionTask

    return (
        ConstructionTask.Status.PLANNED,
        ConstructionTask.Status.READY,
        ConstructionTask.Status.IN_PROGRESS,
        ConstructionTask.Status.BLOCKED,
        ConstructionTask.Status.ON_HOLD,
    )


def open_milestone_statuses() -> tuple[str, ...]:
    """Marra ҳанӯз пеш аст — танҳо ин ду ҳолат ёддиҳонӣ мехоҳанд."""
    from .models_schedule import ConstructionMilestone

    return (ConstructionMilestone.Status.PLANNED, ConstructionMilestone.Status.AT_RISK)


def open_defect_statuses() -> tuple[str, ...]:
    """Нуқсҳое, ки ҳанӯз КОРи ислоҳро талаб мекунанд.

    ``ready_for_review``/``resolved`` дар рӯйхат НЕСТАНД: он ҷо тӯб дар дасти
    қабулкунанда аст ва ёддиҳонӣ ба ислоҳкунанда ноодилона мебуд. Дери қабул
    ченаки дигар аст ва ҳисоботи худро дорад.
    """
    from .models_defect import DefectStatus

    return (
        DefectStatus.OPEN,
        DefectStatus.ASSIGNED,
        DefectStatus.IN_PROGRESS,
        DefectStatus.REOPENED,
    )


def milestone_watch_roles() -> tuple[str, ...]:
    """Кӣ ба ғайр аз соҳиби marra бояд хабар гирад."""
    from .models import ConstructionRoleAssignment

    return (
        ConstructionRoleAssignment.Role.PROJECT_MANAGER,
        ConstructionRoleAssignment.Role.SITE_MANAGER,
    )


def daily_report_roles() -> tuple[str, ...]:
    """Кӣ барои ҳисоботи рӯзона ҷавобгар аст."""
    from .models import ConstructionRoleAssignment

    return (
        ConstructionRoleAssignment.Role.SITE_MANAGER,
        ConstructionRoleAssignment.Role.FOREMAN,
    )


def quality_watch_roles() -> tuple[str, ...]:
    """Гирандаи захиравии нуқс ва санҷиш, агар масъули шахсӣ набошад."""
    from .models import ConstructionRoleAssignment

    return (
        ConstructionRoleAssignment.Role.QUALITY_INSPECTOR,
        ConstructionRoleAssignment.Role.SITE_MANAGER,
    )


def analytics_project_statuses() -> tuple[str, ...]:
    """Кадом лоиҳаҳо сурати ҳаррӯза мегиранд.

    ``draft``/``planned`` ҳанӯз кор надоранд ва сурати онҳо сатри холии
    такрорӣ мебуд; ``completed``/``archived``/``cancelled`` дигар тағйир
    намеёбанд. ``paused`` дар рӯйхат аст ва ин қасдан: маҳз дар таваққуф
    қафомонӣ ҳар рӯз калон мешавад ва графики он лозим мешавад.
    """
    from apps.projects.models import Project

    return (Project.Status.ACTIVE, Project.Status.PAUSED)


# =============================================================================
# 1) Вазифаҳои мӯҳлатгузашта — ТАМҒА, бе тағйири ҳолат
# =============================================================================
@shared_task(
    bind=True,
    name="apps.construction.tasks_maintenance.mark_overdue_construction_tasks",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def mark_overdue_construction_tasks(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Вазифаҳои мӯҳлатгузаштаро тамға мезанад — БЕ тағйири ``status``.

    Номзад — вазифаи фаъол (ниг. ``overdue_task_statuses``), ки
    ``planned_end_date``-и он дар тирезаи ``[имрӯз - lookback, дирӯз]`` аст ва
    ``actual_end_date`` надорад.

    Тамға = сатри ``AuditEvent`` бо ``source="system"`` ва
    ``severity="warning"`` + огоҳинома ба масъул (агар бошад), ҳарду дар ЯК
    transaction. Ҳолат даст намехӯрад — ниг. docstring-и модул.

    Калид ``<action>:<task_id>`` аст ва тирезаи дафтар маҳз ҳамон тирезаи
    сканкунӣ мебошад: як вазифа дар як тиреза як тамға мегирад. Худи санаи
    мӯҳлат дар ``new_values`` сабт мешавад, бинобар ин таърих пурра мемонад.
    """
    from apps.audit import services as audit

    from .models_task import ConstructionTask

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    lookback = _setting("CONSTRUCTION_OVERDUE_LOOKBACK_DAYS", DEFAULT_OVERDUE_LOOKBACK_DAYS)
    since = day_start(moment) - dt.timedelta(days=lookback)
    size = _row_batch(batch_size)

    criteria: dict[str, Any] = {
        "status__in": overdue_task_statuses(),
        "planned_end_date__lt": today,
        "planned_end_date__gte": today - dt.timedelta(days=lookback),
        "actual_end_date__isnull": True,
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty_stats()
        marked_ids, marked_keys = audit_ledger(
            company_id=company_id, action=AUDIT_TASK_OVERDUE, since=since
        )
        rows = list(
            ConstructionTask.objects.filter(company_id=company_id, **criteria)
            .exclude(pk__in=marked_ids)
            .order_by("planned_end_date", "pk")
            .values_list("pk", "responsible_user_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        users = recipients_by_id(company_id=company_id, user_ids=[row[1] for row in rows])

        def handle(task: Any) -> int | None:
            key = f"{AUDIT_TASK_OVERDUE}:{task.pk}"
            if key in marked_keys or audit_key_exists(
                company_id=company_id, action=AUDIT_TASK_OVERDUE, since=since, key=key
            ):
                return None
            days_overdue = (today - task.planned_end_date).days
            sent = send_notifications(
                company=company,
                recipients=pick_recipients([task.responsible_user_id], users),
                event=NOTIFY_TASK_OVERDUE,
                title="Мӯҳлати вазифа гузашт",
                body=f"{task.title} — {task.planned_end_date.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(task.pk),
                    "task_id": str(task.pk),
                    "project_id": str(task.project_id),
                    "status": task.status,
                    "priority": task.priority,
                    "planned_end_date": task.planned_end_date.isoformat(),
                    "days_overdue": days_overdue,
                },
            )
            audit.record(
                AUDIT_TASK_OVERDUE,
                company=company,
                actor=None,
                entity_type=TASK_ENTITY,
                entity_id=task.pk,
                entity_label=str(task)[:255],
                new_values={
                    "planned_end_date": task.planned_end_date.isoformat(),
                    "days_overdue": days_overdue,
                    # Ошкоро сабт мешавад, ки ҳолат ДАСТ НАХӮРДААСТ.
                    "status": task.status,
                    "notified": bool(sent),
                },
                reason="Мӯҳлати иҷрои вазифа гузашт",
                severity="warning",
                source="system",
                metadata={"dedup_key": key},
            )
            marked_keys.add(key)
            return sent

        return run_batch(
            model=ConstructionTask,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=AUDIT_TASK_OVERDUE,
        )

    result = run_for_tenants(
        scope=ConstructionTask.objects.filter(**criteria),
        tenant_limit=_tenant_batch(tenant_limit),
        process=process,
        event=AUDIT_TASK_OVERDUE,
    )
    _log_result("construction_tasks_overdue", result)
    return result


# =============================================================================
# 2) Ёддиҳонии вазифаҳои наздик — ЯКБОРА барои ҳар мӯҳлат
# =============================================================================
@shared_task(
    bind=True,
    name="apps.construction.tasks_maintenance.notify_due_tasks",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_due_tasks(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Ба масъул ва бригадаи вазифаҳои наздик ёддиҳонӣ мефиристад.

    Номзад — вазифаи фаъол бо ``planned_end_date`` дар фосилаи
    ``[имрӯз, имрӯз + lead]``. Гирандагон: масъул (``responsible_user``) ва
    иҷрокунандагони зинда (``ConstructionTaskAssignee``) — ҳарду бо ЯК пурсиш
    барои тамоми батч гирифта мешаванд.

    Калид ``<event>:<task_id>``: ёддиҳонӣ ЯК бор дар тирезаи ``lead + 1`` рӯз
    меравад. Мӯҳлате, ки берун аз тиреза кӯчонида мешавад, ёддиҳонии навро
    мегирад — вазифа аз тиреза мебарояд ва баъд дубора ба он медарояд.
    """
    from .models_task import ConstructionTask, ConstructionTaskAssignee

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    lead = _setting("CONSTRUCTION_TASK_DUE_LEAD_DAYS", DEFAULT_TASK_DUE_LEAD_DAYS)
    since = day_start(moment) - dt.timedelta(days=lead + 1)
    size = _row_batch(batch_size)

    criteria: dict[str, Any] = {
        "status__in": overdue_task_statuses(),
        "planned_end_date__gte": today,
        "planned_end_date__lte": today + dt.timedelta(days=lead),
        "actual_end_date__isnull": True,
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty_stats()
        sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_TASK_DUE, since=since
        )
        rows = list(
            ConstructionTask.objects.filter(company_id=company_id, **criteria)
            .exclude(pk__in=sent_ids)
            .order_by("planned_end_date", "pk")
            .values_list("pk", "responsible_user_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        crew: dict[Any, set[Any]] = {}
        for task_id, user_id in ConstructionTaskAssignee.objects.filter(
            company_id=company_id, task_id__in=row_ids
        ).values_list("task_id", "user_id"):
            crew.setdefault(task_id, set()).add(user_id)
        wanted: set[Any] = {row[1] for row in rows if row[1] is not None}
        for members in crew.values():
            wanted |= members
        users = recipients_by_id(company_id=company_id, user_ids=wanted)

        def handle(task: Any) -> int | None:
            key = f"{NOTIFY_TASK_DUE}:{task.pk}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_TASK_DUE, since=since, key=key
            ):
                return None
            candidates = set(crew.get(task.pk, set()))
            candidates.add(task.responsible_user_id)
            recipients = pick_recipients(candidates, users)
            if not recipients:
                # Ҳеҷ гиранда нест: чизе навишта намешавад, бинобар ин иҷрои
                # оянда ҳамон сатрро аз нав мебинад — ва ин ДУРУСТ аст, зеро
                # ҳамин ки масъул таъин шавад, ёддиҳонӣ меравад.
                return None
            return send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_TASK_DUE,
                title="Мӯҳлати вазифа наздик аст",
                body=f"{task.title} — {task.planned_end_date.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(task.pk),
                    "task_id": str(task.pk),
                    "project_id": str(task.project_id),
                    "status": task.status,
                    "priority": task.priority,
                    "planned_end_date": task.planned_end_date.isoformat(),
                    "days_left": (task.planned_end_date - today).days,
                },
            )

        return run_batch(
            model=ConstructionTask,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_TASK_DUE,
        )

    result = run_for_tenants(
        scope=ConstructionTask.objects.filter(**criteria),
        tenant_limit=_tenant_batch(tenant_limit),
        process=process,
        event=NOTIFY_TASK_DUE,
    )
    _log_result("construction_tasks_due", result)
    return result


# =============================================================================
# 3) Marra-ҳои наздик — ЯКБОРА барои ҳар санаи нақшавӣ
# =============================================================================
@shared_task(
    bind=True,
    name="apps.construction.tasks_maintenance.notify_upcoming_milestones",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_upcoming_milestones(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Дар бораи marra-ҳои наздик ба соҳиб ва роҳбарони лоиҳа хабар медиҳад.

    Номзад — marra-и ``planned``/``at_risk`` бе санаи воқеӣ, ки
    ``planned_date``-и он дар фосилаи ``[имрӯз, имрӯз + lead]`` аст.

    Калид ``<event>:<milestone_id>`` — ЯК огоҳинома дар тирезаи ``lead + 1``
    рӯз. Такрори ҳаррӯза дар ҳафтаи пеш аз marra танҳо садо мебуд.
    """
    from .models_schedule import ConstructionMilestone

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    lead = _setting("CONSTRUCTION_MILESTONE_LEAD_DAYS", DEFAULT_MILESTONE_LEAD_DAYS)
    since = day_start(moment) - dt.timedelta(days=lead + 1)
    size = _row_batch(batch_size)

    criteria: dict[str, Any] = {
        "status__in": open_milestone_statuses(),
        "actual_date__isnull": True,
        "planned_date__gte": today,
        "planned_date__lte": today + dt.timedelta(days=lead),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty_stats()
        sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_MILESTONE_UPCOMING, since=since
        )
        rows = list(
            ConstructionMilestone.objects.filter(company_id=company_id, **criteria)
            .exclude(pk__in=sent_ids)
            .order_by("planned_date", "pk")
            .values_list("pk", "project_id", "owner_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        roles = project_role_users(
            company_id=company_id,
            project_ids={row[1] for row in rows},
            roles=milestone_watch_roles(),
        )
        wanted: set[Any] = {row[2] for row in rows if row[2] is not None}
        for members in roles.values():
            wanted |= members
        users = recipients_by_id(company_id=company_id, user_ids=wanted)

        def handle(milestone: Any) -> int | None:
            key = f"{NOTIFY_MILESTONE_UPCOMING}:{milestone.pk}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_MILESTONE_UPCOMING, since=since, key=key
            ):
                return None
            candidates = set(roles.get(milestone.project_id, set()))
            candidates.add(milestone.owner_id)
            recipients = pick_recipients(candidates, users)
            if not recipients:
                return None
            return send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_MILESTONE_UPCOMING,
                title="Marraи наздик",
                body=f"{milestone.name} — {milestone.planned_date.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(milestone.pk),
                    "milestone_id": str(milestone.pk),
                    "project_id": str(milestone.project_id),
                    "status": milestone.status,
                    "is_critical": milestone.is_critical,
                    "planned_date": milestone.planned_date.isoformat(),
                    "days_left": (milestone.planned_date - today).days,
                },
            )

        return run_batch(
            model=ConstructionMilestone,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_MILESTONE_UPCOMING,
        )

    result = run_for_tenants(
        scope=ConstructionMilestone.objects.filter(**criteria),
        tenant_limit=_tenant_batch(tenant_limit),
        process=process,
        event=NOTIFY_MILESTONE_UPCOMING,
    )
    _log_result("construction_milestones_upcoming", result)
    return result


# =============================================================================
# 4) Marra-ҳои гузашта — ГУЗАРИШИ ВОҚЕИИ ҲОЛАТ
# =============================================================================
@shared_task(
    bind=True,
    name="apps.construction.tasks_maintenance.mark_missed_milestones",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def mark_missed_milestones(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Marra-и санааш гузаштаро ба ``missed`` мебарорад.

    Номзад — marra-и ``planned``/``at_risk`` бе ``actual_date``, ки
    ``planned_date < имрӯз``.

    *** ЧАРО ИН ҶО ҲОЛАТ ИВАЗ МЕШАВАД, ВАЛЕ ДАР ВАЗИФА НЕ ***

    ``ConstructionMilestone.Status.MISSED`` ҳолати РАСМИИ модел аст ва маънои
    он маҳз «санаи нақшавӣ гузашт, факт нест» мебошад — ҳеҷ маълумоти иловагӣ
    аз инсон лозим нест. Вазифа бошад ҳолати ``overdue`` надорад ва ҳар
    интихоби мавҷуда (``blocked``, ``on_hold``) маънои ДИГАР дорад.

    Гузариш аз ҳамон дари хидматии одам (``change_milestone_status``)
    мегузарад: матритса, сабаби ҳатмӣ, ``ConstructionStatusHistory`` ва audit
    ҳама як нусха мемонанд. Идемпотентӣ аз ХУДИ ҲОЛАТ меояд — сатри ``missed``
    дигар номзад нест, бинобар ин ҳеҷ дафтари иловагӣ лозим нест.
    """
    from . import services_schedule
    from .models_schedule import ConstructionMilestone

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    size = _row_batch(batch_size)

    criteria: dict[str, Any] = {
        "status__in": open_milestone_statuses(),
        "actual_date__isnull": True,
        "planned_date__lt": today,
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty_stats()
        rows = list(
            ConstructionMilestone.objects.filter(company_id=company_id, **criteria)
            .order_by("planned_date", "pk")
            .values_list("pk", "project_id", "owner_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        roles = project_role_users(
            company_id=company_id,
            project_ids={row[1] for row in rows},
            roles=milestone_watch_roles(),
        )
        wanted: set[Any] = {row[2] for row in rows if row[2] is not None}
        for members in roles.values():
            wanted |= members
        users = recipients_by_id(company_id=company_id, user_ids=wanted)

        def handle(milestone: Any) -> int | None:
            days_late = (today - milestone.planned_date).days
            services_schedule.change_milestone_status(
                milestone,
                to_status=ConstructionMilestone.Status.MISSED,
                expected_version=milestone.row_version,
                actor=None,
                reason=f"Санаи нақшавии marra гузашт ва санаи воқеӣ сабт нашуд ({days_late} рӯз).",
            )
            candidates = set(roles.get(milestone.project_id, set()))
            candidates.add(milestone.owner_id)
            key = f"{NOTIFY_MILESTONE_MISSED}:{milestone.pk}"
            return send_notifications(
                company=company,
                recipients=pick_recipients(candidates, users),
                event=NOTIFY_MILESTONE_MISSED,
                title="Marra аз даст рафт",
                body=f"{milestone.name} — {milestone.planned_date.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(milestone.pk),
                    "milestone_id": str(milestone.pk),
                    "project_id": str(milestone.project_id),
                    "status": ConstructionMilestone.Status.MISSED.value,
                    "is_critical": milestone.is_critical,
                    "planned_date": milestone.planned_date.isoformat(),
                    "days_late": days_late,
                },
            )

        return run_batch(
            model=ConstructionMilestone,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_MILESTONE_MISSED,
            # ``change_milestone_status`` ба ``company`` ва ``project``-и сатр
            # даст мерасонад — бе ин ду пурсиши иловагӣ барои ҲАР сатр мешуд.
            select_related=("company", "project"),
        )

    result = run_for_tenants(
        scope=ConstructionMilestone.objects.filter(**criteria),
        tenant_limit=_tenant_batch(tenant_limit),
        process=process,
        event=NOTIFY_MILESTONE_MISSED,
    )
    _log_result("construction_milestones_missed", result)
    return result


# =============================================================================
# 5) Ҳисоботи рӯзонаи гумшуда
# =============================================================================
@shared_task(
    bind=True,
    name="apps.construction.tasks_maintenance.find_missing_daily_reports",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def find_missing_daily_reports(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Рӯзҳои кориро бе ҳисоботи рӯзона меёбад ва тамға мезанад.

    Барои ҳар лоиҳае, ки ``daily_report_required=True`` дорад, рӯзҳои тирезаи
    ГУЗАШТА (бе имрӯз) санҷида мешаванд. Рӯз танҳо он вақт «гумшуда» аст, ки
    (1) аз рӯи ТАҚВИМИ ЛОИҲА корӣ бошад ва (2) барои он ягон сатри
    ``DailySiteReport`` (ҳар баст, ҳар ҳолат) вуҷуд надошта бошад.

    *** ЧАРО ТАҚВИМ, НА ФАҚАТ РӮЗҲОИ ҲАФТА ***

    Бе рӯзҳои идона ҳар Наврӯз даҳҳо огоҳиномаи бардурӯғ месохт ва прораб
    боварро ба ин ёддиҳонӣ гум мекард. ``services_calendar.resolve_calendar``
    ҳам override-и лоиҳа, ҳам тақвими ширкат ва ҳам истиснои санаҳоро мебинад.
    Он барои ҳар ЛОИҲА ЯК бор ҳал мешавад (лоиҳа воҳиди коркард аст), на барои
    ҳар рӯз ва на барои ҳар сатр.

    *** ЧАРО ҲАТТО ``draft`` «ҳаст» ҳисоб мешавад ***

    Вазифаи ин job «рӯзи фаромӯшшуда»-ро ёфтан аст, на назорати сифати
    ҳисобот. Ҳисоботи кушода, вале супоридашуда — мушкили ДИГАР аст ва
    омехтани ду сигнал ҳардуро беэътибор мекард.

    Тамға дар ``AuditEvent`` мемонад (калид ``<action>:<project_id>:<сана>``),
    бинобар ин лоиҳаи бе прораб низ ду бор коркард намешавад. Қулф ба сатри
    ``ConstructionProjectSettings`` гузошта мешавад: маҳз он «сиёсати ҳисоботи
    рӯзонаи ин лоиҳа» аст ва ду worker набояд онро ҳамзамон коркард кунанд.
    """
    from apps.audit import services as audit

    from . import services_calendar as cal
    from .models import ConstructionProjectSettings
    from .models_daily import DailySiteReport

    moment = resolve_moment(now)
    lookback = _setting(
        "CONSTRUCTION_DAILY_REPORT_LOOKBACK_DAYS", DEFAULT_DAILY_REPORT_LOOKBACK_DAYS
    )
    since = day_start(moment) - dt.timedelta(days=lookback + 1)
    size = _project_batch(batch_size)

    criteria: dict[str, Any] = {"daily_report_required": True}

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty_stats()
        _marked_ids, marked_keys = audit_ledger(
            company_id=company_id, action=AUDIT_DAILY_REPORT_MISSING, since=since
        )
        rows = list(
            ConstructionProjectSettings.objects.filter(company_id=company_id, **criteria)
            .order_by("pk")
            .values_list("pk", "project_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        project_ids = {row[1] for row in rows}
        roles = project_role_users(
            company_id=company_id, project_ids=project_ids, roles=daily_report_roles()
        )
        wanted: set[Any] = set()
        for members in roles.values():
            wanted |= members
        users = recipients_by_id(company_id=company_id, user_ids=wanted)

        # ЯК пурсиш барои ҳамаи ҳисоботҳои тирезаи ҳамаи лоиҳаҳои батч. Тиреза
        # аз ҳар ду тараф як рӯз васеътар аст: «имрӯз»-и тақвими лоиҳа
        # метавонад аз «имрӯз»-и сервер як рӯз фарқ кунад.
        server_today = timezone.localdate(moment)
        covered: set[tuple[Any, dt.date]] = set(
            DailySiteReport.objects.filter(
                company_id=company_id,
                project_id__in=project_ids,
                report_date__gte=server_today - dt.timedelta(days=lookback + 1),
                report_date__lte=server_today + dt.timedelta(days=1),
            ).values_list("project_id", "report_date")
        )
        counters = {"missing_days": 0}

        def handle(row: Any) -> int | None:
            spec = cal.resolve_calendar(company, row.project)
            # `moment` ҳатмист: бе он «имрӯз»-и тақвим аз вақти ВОҚЕӢ мерафт
            # ва бо `server_today`-и аз `moment` ҳисобшуда носозгор мешуд
            # (ниг. docstring-и `services_calendar.today`).
            local_today = cal.today(spec, moment)
            sent = 0
            found = 0
            for offset in range(1, lookback + 1):
                day = local_today - dt.timedelta(days=offset)
                if not cal.is_working_day(spec, day):
                    continue
                if (row.project_id, day) in covered:
                    continue
                key = f"{AUDIT_DAILY_REPORT_MISSING}:{row.project_id}:{day.isoformat()}"
                if key in marked_keys or audit_key_exists(
                    company_id=company_id,
                    action=AUDIT_DAILY_REPORT_MISSING,
                    since=since,
                    key=key,
                ):
                    continue
                found += 1
                recipients = pick_recipients(roles.get(row.project_id, set()), users)
                sent += send_notifications(
                    company=company,
                    recipients=recipients,
                    event=NOTIFY_DAILY_REPORT_MISSING,
                    title="Ҳисоботи рӯзона нест",
                    body=f"{row.project.name} — {day.isoformat()}",
                    data={
                        "dedup_key": key,
                        "object_id": str(row.project_id),
                        "project_id": str(row.project_id),
                        "missing_date": day.isoformat(),
                    },
                )
                audit.record(
                    AUDIT_DAILY_REPORT_MISSING,
                    company=company,
                    actor=None,
                    entity_type=DAILY_REPORT_ENTITY,
                    entity_id=row.project_id,
                    entity_label=str(row.project)[:255],
                    new_values={
                        "project_id": str(row.project_id),
                        "missing_date": day.isoformat(),
                        "notified": bool(recipients),
                    },
                    reason="Рӯзи корӣ бе ҳисоботи рӯзона монд",
                    severity="warning",
                    source="system",
                    metadata={"dedup_key": key},
                )
                marked_keys.add(key)
            if not found:
                return None
            counters["missing_days"] += found
            return sent

        stats = run_batch(
            model=ConstructionProjectSettings,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=AUDIT_DAILY_REPORT_MISSING,
            select_related=("project",),
        )
        stats["missing_days"] = counters["missing_days"]
        return stats

    result = run_for_tenants(
        scope=ConstructionProjectSettings.objects.filter(**criteria),
        tenant_limit=_tenant_batch(tenant_limit),
        process=process,
        event=AUDIT_DAILY_REPORT_MISSING,
    )
    result.setdefault("missing_days", 0)
    _log_result("construction_daily_reports_missing", result)
    return result


# =============================================================================
# 6) Нуқсҳои мӯҳлатгузашта — ёддиҳонии ҲАРРӮЗА
# =============================================================================
@shared_task(
    bind=True,
    name="apps.construction.tasks_maintenance.notify_overdue_defects",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_overdue_defects(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Ҳар рӯз дар бораи нуқсҳои мӯҳлатгузашта ёддиҳонӣ мефиристад.

    Номзад — нуқси кушода (ниг. ``open_defect_statuses``) бо ``due_date``-и
    гузашта. Гиранда — масъул (``assigned_to``); агар набошад, назоратчии
    сифат ва сардори объекти ҳамон лоиҳа.

    Калид ``<event>:<defect_id>:<сана>`` — ЯК огоҳинома дар як рӯз. Ин ҷо
    такрор МАҚСАД аст: рӯйхати нуқс бояд то таҳвил баста шавад ва як
    огоҳиномаи фаромӯшшуда онро абадӣ кушода мемонад.
    """
    from .models_defect import ConstructionDefect

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = _row_batch(batch_size)

    criteria: dict[str, Any] = {
        "status__in": open_defect_statuses(),
        "due_date__isnull": False,
        "due_date__lt": today,
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty_stats()
        # Истиснои SQL аз рӯи огоҳиномаҳои ҲАМИН рӯз (на тирезаи пурра),
        # вагарна нуқси дирӯз огоҳшуда имрӯз аз батч берун мемонд.
        sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_DEFECT_OVERDUE, since=day_start(moment)
        )
        rows = list(
            ConstructionDefect.objects.filter(company_id=company_id, **criteria)
            .exclude(pk__in=sent_ids)
            .order_by("due_date", "pk")
            .values_list("pk", "project_id", "assigned_to_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        roles = project_role_users(
            company_id=company_id,
            project_ids={row[1] for row in rows},
            roles=quality_watch_roles(),
        )
        wanted: set[Any] = {row[2] for row in rows if row[2] is not None}
        for members in roles.values():
            wanted |= members
        users = recipients_by_id(company_id=company_id, user_ids=wanted)

        def handle(defect: Any) -> int | None:
            key = f"{NOTIFY_DEFECT_OVERDUE}:{defect.pk}:{today.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_DEFECT_OVERDUE, since=since, key=key
            ):
                return None
            recipients = pick_recipients([defect.assigned_to_id], users)
            if not recipients:
                recipients = pick_recipients(roles.get(defect.project_id, set()), users)
            if not recipients:
                return None
            return send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_DEFECT_OVERDUE,
                title="Мӯҳлати нуқс гузашт",
                body=f"{defect.short_code} — {defect.title}",
                data={
                    "dedup_key": key,
                    "object_id": str(defect.pk),
                    "defect_id": str(defect.pk),
                    "short_code": defect.short_code,
                    "project_id": str(defect.project_id),
                    "location_id": str(defect.location_id),
                    "status": defect.status,
                    "severity": defect.severity,
                    "priority": defect.priority,
                    "due_date": defect.due_date.isoformat(),
                    "days_overdue": (today - defect.due_date).days,
                },
            )

        return run_batch(
            model=ConstructionDefect,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_DEFECT_OVERDUE,
        )

    result = run_for_tenants(
        scope=ConstructionDefect.objects.filter(**criteria),
        tenant_limit=_tenant_batch(tenant_limit),
        process=process,
        event=NOTIFY_DEFECT_OVERDUE,
    )
    _log_result("construction_defects_overdue", result)
    return result


# =============================================================================
# 7) Санҷишҳои интизор — ёддиҳонии ҲАРРӮЗА
# =============================================================================
@shared_task(
    bind=True,
    name="apps.construction.tasks_maintenance.notify_pending_inspections",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_pending_inspections(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Санҷишҳои ба нақша гирифташуда, ки вақташон расид ё гузашт.

    Номзад — санҷиши ``scheduled`` бо ``scheduled_at <= ҳозира + lead``.
    Ҳамон як пурсиш ҳам «имрӯз бояд шавад» ва ҳам «дирӯз мешуд, вале нашуд»-ро
    мегирад: барои нозир ҳарду як кор аст ва ду огоҳиномаи ҷудогона танҳо
    рӯйхатро дароз мекард.

    Калид ``<event>:<inspection_id>:<сана>`` — ЯК огоҳинома дар як рӯз, то
    санҷиши фаромӯшшуда ҳар рӯз ба чашм расад.
    """
    from .models_inspection import Inspection, InspectionStatus

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    lead_hours = _setting("CONSTRUCTION_INSPECTION_LEAD_HOURS", DEFAULT_INSPECTION_LEAD_HOURS)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = _row_batch(batch_size)

    criteria: dict[str, Any] = {
        "status": InspectionStatus.SCHEDULED,
        "scheduled_at__isnull": False,
        "scheduled_at__lte": moment + dt.timedelta(hours=lead_hours),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty_stats()
        sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_INSPECTION_PENDING, since=day_start(moment)
        )
        rows = list(
            Inspection.objects.filter(company_id=company_id, **criteria)
            .exclude(pk__in=sent_ids)
            .order_by("scheduled_at", "pk")
            .values_list("pk", "project_id", "inspector_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        roles = project_role_users(
            company_id=company_id,
            project_ids={row[1] for row in rows},
            roles=quality_watch_roles(),
        )
        wanted: set[Any] = {row[2] for row in rows if row[2] is not None}
        for members in roles.values():
            wanted |= members
        users = recipients_by_id(company_id=company_id, user_ids=wanted)

        def handle(inspection: Any) -> int | None:
            key = f"{NOTIFY_INSPECTION_PENDING}:{inspection.pk}:{today.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_INSPECTION_PENDING, since=since, key=key
            ):
                return None
            recipients = pick_recipients([inspection.inspector_id], users)
            if not recipients:
                recipients = pick_recipients(roles.get(inspection.project_id, set()), users)
            if not recipients:
                return None
            scheduled_at = inspection.scheduled_at
            return send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_INSPECTION_PENDING,
                title="Санҷиши интизор",
                body=f"{inspection.title} — {timezone.localtime(scheduled_at):%Y-%m-%d %H:%M}",
                data={
                    "dedup_key": key,
                    "object_id": str(inspection.pk),
                    "inspection_id": str(inspection.pk),
                    "project_id": str(inspection.project_id),
                    "location_id": (
                        str(inspection.location_id) if inspection.location_id else None
                    ),
                    "inspection_type": inspection.inspection_type,
                    "status": inspection.status,
                    "scheduled_at": scheduled_at.isoformat(),
                    "is_late": scheduled_at < moment,
                },
            )

        return run_batch(
            model=Inspection,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_INSPECTION_PENDING,
        )

    result = run_for_tenants(
        scope=Inspection.objects.filter(**criteria),
        tenant_limit=_tenant_batch(tenant_limit),
        process=process,
        event=NOTIFY_INSPECTION_PENDING,
    )
    _log_result("construction_inspections_pending", result)
    return result


# =============================================================================
# 8) Тасдиқи ҳуҷҷат дар интизор — ёддиҳонии ҲАРРӮЗА
# =============================================================================
@shared_task(
    bind=True,
    name="apps.construction.tasks_maintenance.notify_pending_document_reviews",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_pending_document_reviews(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Ба тасдиқкунандагони ҳуҷҷат ҳар рӯз ёддиҳонӣ мефиристад.

    Номзад — сатри ``ConstructionDocumentApproval`` бо ``decision=pending``,
    ки ҳуҷҷаташ ``under_review`` аст ва ревизияи он маҳз ревизияи ҶОРИИ ҳуҷҷат
    мебошад.

    *** ЧАРО ``revision == document.current_revision`` ***

    Пас аз бор кардани ревизияи нав сатрҳои тасдиқи ревизияи кӯҳна дар
    ``pending`` мемонанд. Ёддиҳонӣ дар бораи онҳо тасдиқкунандаро ба хондани
    нусхаи кӯҳна мебурд — маҳз ҳамон хатое, ки дар сохтмон ба иҷрои нақшаи
    бекоршуда меорад. Муқоиса бо ``F()`` дар САТҲИ SQL меравад, бинобар ин
    ҳеҷ пурсиши иловагӣ барои ҳар сатр лозим нест.
    """
    from .models_document import (
        ConstructionDocumentApproval,
        DocumentApprovalDecision,
        DocumentStatus,
    )

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = _row_batch(batch_size)

    criteria: dict[str, Any] = {
        "decision": DocumentApprovalDecision.PENDING,
        "document__status": DocumentStatus.UNDER_REVIEW,
        "document__deleted_at__isnull": True,
        "revision": F("document__current_revision"),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty_stats()
        sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_DOCUMENT_REVIEW_PENDING, since=day_start(moment)
        )
        rows = list(
            ConstructionDocumentApproval.objects.filter(company_id=company_id, **criteria)
            .exclude(pk__in=sent_ids)
            .order_by("sequence", "pk")
            .values_list("pk", "approver_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        users = recipients_by_id(company_id=company_id, user_ids=[row[1] for row in rows])

        def handle(approval: Any) -> int | None:
            key = f"{NOTIFY_DOCUMENT_REVIEW_PENDING}:{approval.pk}:{today.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id,
                event=NOTIFY_DOCUMENT_REVIEW_PENDING,
                since=since,
                key=key,
            ):
                return None
            recipients = pick_recipients([approval.approver_id], users)
            if not recipients:
                return None
            document = approval.document
            return send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_DOCUMENT_REVIEW_PENDING,
                title="Ҳуҷҷат тасдиқро интизор аст",
                body=f"{document.document_number} — {document.title}",
                data={
                    "dedup_key": key,
                    "object_id": str(approval.pk),
                    "approval_id": str(approval.pk),
                    "document_id": str(approval.document_id),
                    "revision_id": str(approval.revision_id),
                    "project_id": str(document.project_id),
                    "document_number": document.document_number,
                    "sequence": approval.sequence,
                    "pending_days": (today - timezone.localdate(approval.created_at)).days,
                },
            )

        return run_batch(
            model=ConstructionDocumentApproval,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_DOCUMENT_REVIEW_PENDING,
            select_related=("document",),
        )

    result = run_for_tenants(
        scope=ConstructionDocumentApproval.objects.filter(**criteria),
        tenant_limit=_tenant_batch(tenant_limit),
        process=process,
        event=NOTIFY_DOCUMENT_REVIEW_PENDING,
    )
    _log_result("construction_document_reviews_pending", result)
    return result


# =============================================================================
# 9) Навсозии кэши таҳлилӣ
# =============================================================================
@shared_task(
    bind=True,
    name="apps.construction.tasks_maintenance.refresh_construction_analytics_cache",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def refresh_construction_analytics_cache(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
    include_nodes: bool = False,
) -> dict[str, int]:
    """Сурати таҳлилии рӯзро барои ҳар лоиҳаи фаъол аз нав ҳисоб мекунад.

    *** ЧАРО ``ProgressSnapshot``, НА ``django.core.cache`` ***

    Ҷамъбасти пешрафт ҳамеша аз ҳолати ҶОРИИ база ҳисоб мешавад, бинобар ин
    саволи «моҳи гузашта чанд рӯз қафо будем» бе сатри устувор ҷавоб надорад:
    эълонҳо баъдтар тасдиқ ё бозгардонида мешаванд ва ҳисоби кӯҳна дигар
    такрор намешавад. ``ProgressSnapshot`` маҳз ҳамин кэши устувор аст ва
    endpoint-и ``GET /construction/projects/{id}/snapshots/`` онро мехонад.
    Кэши хотиравӣ пас аз аввалин рестарти worker нопадид мешуд ва ҳеҷ саволи
    таърихиро ҷавоб намедод.

    **Идемпотентӣ.** ``capture_snapshots`` барои ҳар (лоиҳа, гиреҳ, сана) як
    сатр нигоҳ медорад: сурати ҲАМИН рӯз аз нав навишта мешавад (он ҳолати
    кории ҷорист), сурати рӯзи ГУЗАШТА дастнорас мемонад. Бинобар ин ду иҷрои
    паиҳам ҳамон натиҷаро медиҳанд ва ҳисоботи бастаи моҳи гузашта аз иҷрои
    имрӯза тағйир намеёбад.

    ``include_nodes`` пешфарз ``False`` аст: сатҳи лоиҳа графики ҳаррӯзаро
    медиҳад, дарахти пурраи WBS бошад дар лоиҳаи калон ҳазорҳо сатр дар як рӯз
    месохт. Гирифтани сурати гиреҳҳо амали ОШКОРО мемонад (endpoint-и
    ``capture-snapshot`` ё даъвати дастӣ бо ``include_nodes=True``).
    """
    from apps.projects.models import Project

    from . import services_rollup as rollup
    from .models import WorkBreakdownNode

    moment = resolve_moment(now)
    as_of = timezone.localdate(moment)
    size = _project_batch(batch_size)
    event = "construction_analytics_refresh"

    criteria: dict[str, Any] = {"status__in": analytics_project_statuses()}

    def process(company_id: Any) -> dict[str, int]:
        # Танҳо лоиҳаҳое, ки воқеан дарахти WBS доранд: бе гиреҳ ҷамъбаст
        # ҳамеша холӣ аст ва сурат сатри бемаъно мешуд.
        row_ids = list(
            Project.objects.filter(company_id=company_id, **criteria)
            .filter(
                pk__in=WorkBreakdownNode.objects.filter(company_id=company_id).values("project_id")
            )
            .order_by("pk")
            .values_list("pk", flat=True)[:size]
        )
        counters = {"snapshots": 0}

        def handle(project: Any) -> int | None:
            rows = rollup.capture_snapshots(
                project, as_of=as_of, actor=None, include_nodes=include_nodes
            )
            counters["snapshots"] += len(rows)
            return 0

        stats = run_batch(
            model=Project,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=event,
        )
        stats["snapshots"] = counters["snapshots"]
        return stats

    result = run_for_tenants(
        scope=Project.objects.filter(**criteria),
        tenant_limit=_tenant_batch(tenant_limit),
        process=process,
        event=event,
    )
    result.setdefault("snapshots", 0)
    _log_result("construction_analytics_refreshed", result)
    return result
