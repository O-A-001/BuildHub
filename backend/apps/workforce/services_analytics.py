"""Муҳаррики analytics-и модули workforce (Phase 8.9).

Ҳамон қарордоди ``apps/finance/services_analytics.py`` (Phase 7):

* ФУНКСИЯҲОИ ХОЛИСИ ҳисоб — ҳар кадом ``AnalyticsQuery`` мегирад ва
  ``dict``-и JSON-бехатар бармегардонад; view танҳо иҷозат ва render;
* ҳама чиз AGGREGATE аст, на давр аз рӯи сатрҳо — буҷети пурсиши ҳар
  endpoint СОБИТ аст ва дар docstring-и функсия навишта шудааст;
* вақт: дақиқаҳо ададҳои БУТУН мемонанд (сарчашмаашон ҳамин тавр аст);
  ҳар касри ҳосилшуда (масалан ``labor_minutes_per_unit``) САТРИ Decimal-и
  квантизатсияшуда аст — ``float`` ҳеҷ ҷо нест (ҳамон дарси Phase 5/6/7);
* КЭШ: танҳо ``summary`` кэш мегирад; TTL ҳамон
  ``CONSTRUCTION_ANALYTICS_CACHE_TTL``-и муштарак (setting-и нав нест).

*** PII ***

Ҳеҷ endpoint-и analytics сатри инфиродии корманд бо PII намедиҳад — танҳо
ҷамъҳо ва буришҳо (аз рӯи навъи шуғл, касб, лоиҳа, пудратчӣ). Рейтинги
инфиродии маҳсулнокӣ ҚАСДАН вуҷуд надорад (қарори §80) — ``productivity``
танҳо сатҳи ЛОИҲА дорад.

*** ВОБАСТАГИИ 8.8 (models_safety) ***

8.8 ҳамзамон сохта мешавад: блоки ҳуҷҷатҳои корманд дар ``compliance`` бо
try-import кор мекунад ва бе ``models_safety`` ҳам ҷавоби пурраи сертификатҳо
медиҳад (``documents_available=False``).
"""

from __future__ import annotations

import datetime as dt
import hashlib
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from django.conf import settings as django_settings
from django.core.cache import cache
from django.db.models import Count, Q, Sum
from django.utils import timezone

from apps.permissions.services import authz
from apps.projects.models import Project

from .models_assignment import AssignmentStatus, WorkerAssignment
from .models_attendance import AttendanceRecord, AttendanceStatus, WorkShift
from .models_org import ContractorWorkerLink, WorkforceContractor, WorkTeam
from .models_qualification import Trade, WorkerCertification
from .models_time import (
    LeaveRequest,
    LeaveStatus,
    TimesheetEntry,
    TimesheetStatus,
)
from .models_worker import WorkerProfile
from .services_qualification import annotate_certification_status

#: Коди ЯГОНАИ вуруд ба analytics — коди нав сохта намешавад.
VIEW_PERMISSION = "workforce.view_analytics"

#: TTL-и кэш — АЙНАН ҳамон setting-и Phase 5 reuse мешавад.
CACHE_TTL = int(getattr(django_settings, "CONSTRUCTION_ANALYTICS_CACHE_TTL", 60))

#: Версияи схемаи кэш — ҳар тағйири шакли ҷавоб онро як воҳид зиёд мекунад.
CACHE_VERSION = 1

#: Тирезаи пешфарзи ҳисобҳои соатӣ (рӯз) — агар date_from/date_to наомада бошад.
DEFAULT_HOURS_WINDOW_DAYS = 30

_RATE_Q = Decimal("0.0001")
_ZERO = Decimal("0")

#: Ҳолатҳои attendance, ки «дар ҷои кор буд» ҳисоб мешаванд.
PRESENT_STATUSES: tuple[str, ...] = (
    AttendanceStatus.PRESENT,
    AttendanceStatus.LATE,
    AttendanceStatus.PARTIAL,
    AttendanceStatus.MISSING_CHECKOUT,
)

#: Ҳолатҳои varaqa, ки соаташон РАСМӢ ҳисоб мешавад (тасдиқшуда ё қулфшуда).
OFFICIAL_TIMESHEET_STATUSES: tuple[str, ...] = (
    TimesheetStatus.APPROVED,
    TimesheetStatus.LOCKED,
)

#: Пудратчиёне, ки «амалкунанда» ҳисоб мешаванд.
ACTIVE_CONTRACTOR_STATUSES: tuple[str, ...] = (
    WorkforceContractor.Status.APPROVED,
    WorkforceContractor.Status.ACTIVE,
)


# =============================================================================
# Дархост
# =============================================================================
@dataclass(frozen=True)
class AnalyticsQuery:
    """Тамоми контексти як дархости analytics — тағйирнопазир.

    ``now``/``today`` ошкоро дода мешаванд, то ҳисобҳои санавӣ дар тест
    детерминистӣ бошанд (дарси марзи нимашаби Phase 5).
    """

    company_id: Any
    now: dt.datetime
    today: dt.date
    date_from: dt.date | None = None
    date_to: dt.date | None = None
    project_id: Any | None = None
    #: *** ``project_id`` ВА ``project_scope`` ДУ ЧИЗИ ГУНОГУНАНД ***
    #: ``project_id`` — ФИЛТРи ихтиёрии корбар (``?project=``).
    #: ``project_scope`` — ДОИРАи авторизатсия аз ``authz.project_scope_ids``:
    #: ``None`` = тамоми ширкат, ``tuple`` = маҳз ҳамин лоиҳаҳо, ``()`` = ҲЕҶ
    #: лоиҳа (ҷамъбандии СИФР, на «филтр нест»).
    project_scope: tuple[Any, ...] | None = None


def build_query(
    company: Any,
    *,
    now: dt.datetime | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    project: Any = None,
    project_scope: tuple[Any, ...] | None = None,
) -> AnalyticsQuery:
    moment = now or timezone.now()
    return AnalyticsQuery(
        company_id=getattr(company, "pk", company),
        now=moment,
        today=timezone.localdate(moment),
        date_from=date_from,
        date_to=date_to,
        project_id=getattr(project, "pk", project),
        project_scope=project_scope,
    )


def _envelope(query: AnalyticsQuery) -> dict[str, Any]:
    return {
        "date_from": query.date_from,
        "date_to": query.date_to,
        "generated_at": query.now,
        "filters": {"project": str(query.project_id) if query.project_id else None},
    }


def _project_q(query: AnalyticsQuery, field: str = "project_id") -> Q:
    """Филтри ``?project=`` ВА доираи авторизатсия дар ЯК шарт.

    Ҳар субъекти дорои ``project`` маҳз аз ин ҷо мегузарад — то даме ки ҳамин
    тавр аст, «FILTER FIRST → THEN AGGREGATE» хосияти сохторист, на қоидаи
    иродавӣ.
    """
    condition = Q(**{field: query.project_id}) if query.project_id is not None else Q()
    return condition & authz.project_scope_q(query.project_scope, field)


#: *** КАДОМ ҶАМЪҲО ДОИРА НАМЕГИРАНД ВА ЧАРО ***
#: ``workers_by_status``, ``by_trade``, ``compliance`` ва ``leave`` аз болои
#: ПАРВАНДАИ КАДРӢ ҳисоб мешаванд (``WorkerProfile``, сертификат, ҳуҷҷат,
#: рухсатӣ) — ин ҷадвалҳо ``project`` надоранд ва феҳристи умумиширкатианд
#: (сабаби пурра дар ``views_worker.py``). Ҳама чизи дигар — ҳозирӣ, баст,
#: табел, таъинот, маҳсулнокӣ — аз ``_project_q`` мегузарад ва доира дорад.


def _hours_window(query: AnalyticsQuery) -> tuple[dt.date, dt.date]:
    """(аз, то) — ҳарду марз дохил; пешфарз 30 рӯзи охир то ``today``."""
    end = query.date_to or query.today
    start = query.date_from or (end - dt.timedelta(days=DEFAULT_HOURS_WINDOW_DAYS - 1))
    return start, end


def _rate(numerator: Any, denominator: Any) -> str | None:
    """Каср ҳамчун сатри Decimal (0.1234); махраҷи 0 -> None, на тақсим."""
    den = Decimal(str(denominator or 0))
    if den == _ZERO:
        return None
    return str((Decimal(str(numerator or 0)) / den).quantize(_RATE_Q))


def _project_names(query: AnalyticsQuery, project_ids: list[Any]) -> dict[Any, dict[str, str]]:
    """``project_id -> {name, code}`` — ЯК пурсиш барои тамоми рӯйхат."""
    ids = [pk for pk in project_ids if pk is not None]
    if not ids:
        return {}
    return {
        row["pk"]: {"name": row["name"], "code": row["code"]}
        for row in Project.objects.for_company_id(query.company_id)
        .filter(pk__in=ids)
        .values("pk", "name", "code")
    }


# =============================================================================
# Кэш (танҳо summary — ҳамон қарори Phase 5/6/7)
# =============================================================================
def summary_cache_key(query: AnalyticsQuery) -> str:
    # *** ДОИРА ҲАТМАН ДАР КАЛИД АСТ ***
    # Бе он кэши СОҲИБ (тамоми ширкат) ба мудири як лоиҳа дода мешуд: ҳарду
    # ҳамон ``company_id`` ва ҳамон ``project_id``-и холӣ доранд ва фарқашон
    # ТАНҲО доира аст.
    scope = (
        "all" if query.project_scope is None else ",".join(sorted(map(str, query.project_scope)))
    )
    raw = "|".join(
        (
            "workforce-summary",
            str(CACHE_VERSION),
            str(query.company_id),
            str(query.project_id),
            scope,
        )
    )
    return f"workforce:analytics:{hashlib.sha256(raw.encode()).hexdigest()}"


# =============================================================================
# 1. Ҷамъбаст
# =============================================================================
def summary(query: AnalyticsQuery, *, use_cache: bool = False) -> dict[str, Any]:
    """``GET /workforce/analytics/summary/`` — тасвири умумии қувваи корӣ.

    БУҶЕТИ ПУРСИШ: 5 — новобаста ба шумораи корманд:
    №1 ҳисобҳо аз рӯи навъи шуғл (танҳо кормандони ФАЪОЛ), №2 ҷамъи умумӣ
    аз рӯи ҳолат, №3 дастаҳои фаъол, №4 пудратчиёни амалкунанда,
    №5 «ҳозир дар объект» = сабтҳои кушодаи ҳозирӣ (check-in ҳаст, check-out
    нест) — ҳамон таърифи ``services_attendance.site_presence``.
    """
    if use_cache:
        hit = cache.get(summary_cache_key(query))
        if hit is not None:
            return {**hit, "cached": True}

    workers = WorkerProfile.objects.for_company_id(query.company_id)
    by_type = list(  # №1
        workers.filter(status=WorkerProfile.Status.ACTIVE)
        .values("employment_type")
        .annotate(count=Count("pk"))
        .order_by("employment_type")
    )
    by_status = {  # №2
        row["status"]: row["count"]
        for row in workers.values("status").annotate(count=Count("pk")).order_by()
    }
    # ``WorkTeam.project`` ихтиёрист: дастаи бе лоиҳа резерви умумиширкатист
    # ва аз доира берун намемонад (ҳамон қоидаи ``WorkTeamViewSet``).
    #
    # *** ДОМИ ``Q()`` ДАР `OR` ***
    # Барои соҳиб ``project_scope_q`` ``Q()``-и ХОЛӢ медиҳад. Дар `AND` он
    # безарар аст («бе филтр»), вале дар `OR` НЕ: Django-и `Q() | Q(x)`-ро
    # ба ``Q(x)`` соддагӣ мекунад. Яъне сатри ЯГОНАи
    # ``project_scope_q(...) | Q(project__isnull=True)`` барои соҳиб ба
    # «танҳо дастаҳои БЕ лоиҳа» табдил меёфт — рӯйхат 3 даста нишон медод ва
    # ҳамон лаҳза summary 1. Бинобар ин филтр танҳо ҳангоми ВОҚЕАН будани
    # маҳдудият зада мешавад.
    teams_queryset = WorkTeam.objects.for_company_id(query.company_id).filter(
        status=WorkTeam.Status.ACTIVE
    )
    if query.project_scope is not None:
        teams_queryset = teams_queryset.filter(
            authz.project_scope_q(query.project_scope, "project_id") | Q(project__isnull=True)
        )
    teams = teams_queryset.count()  # №3
    contractors = (  # №4
        WorkforceContractor.objects.for_company_id(query.company_id)
        .filter(status__in=ACTIVE_CONTRACTOR_STATUSES)
        .count()
    )
    on_site = (  # №5
        AttendanceRecord.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & Q(check_in__isnull=False, check_out__isnull=True))
        .values("worker_id")
        .distinct()
        .count()
    )
    data = {
        **_envelope(query),
        "active_workers": by_status.get(WorkerProfile.Status.ACTIVE, 0),
        "workers_by_status": by_status,
        "workers_by_employment_type": [
            {"employment_type": row["employment_type"], "count": row["count"]} for row in by_type
        ],
        "active_teams": teams,
        "active_contractors": contractors,
        "on_site_now": on_site,
    }
    if use_cache:
        cache.set(summary_cache_key(query), data, CACHE_TTL)
    return {**data, "cached": False}


# =============================================================================
# 2. Ҳозирии рӯз
# =============================================================================
def attendance_summary(query: AnalyticsQuery, on_date: dt.date | None = None) -> dict[str, Any]:
    """``GET /workforce/analytics/attendance/?date=`` — тасвири як рӯз.

    ``scheduled`` аз бастҳои нақшавӣ меояд (кормандони фарқкунанда);
    боқӣ аз ``AttendanceRecord`` аз рӯи ҳолат. Марзи нимашаб: ҳарду ҷадвал
    санаи ОҒОЗи бастро нигоҳ медоранд, бинобар ин рӯзи дархостшуда якхела
    маънидод мешавад. БУҶЕТИ ПУРСИШ: 2.
    """
    day = on_date or query.today
    scheduled = (  # №1
        WorkShift.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & Q(date=day, worker__isnull=False))
        .exclude(status=WorkShift.Status.CANCELLED)
        .values("worker_id")
        .distinct()
        .count()
    )
    by_status = {  # №2
        row["status"]: row["count"]
        for row in AttendanceRecord.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & Q(date=day))
        .values("status")
        .annotate(count=Count("pk"))
        .order_by()
    }
    present = sum(by_status.get(status, 0) for status in PRESENT_STATUSES)
    on_leave = by_status.get(AttendanceStatus.ON_LEAVE, 0) + by_status.get(AttendanceStatus.SICK, 0)
    return {
        **_envelope(query),
        "date": day,
        "scheduled": scheduled,
        "present": present,
        "late": by_status.get(AttendanceStatus.LATE, 0),
        "absent": by_status.get(AttendanceStatus.ABSENT, 0),
        "on_leave": on_leave,
        "excused": by_status.get(AttendanceStatus.EXCUSED, 0),
        "missing_checkout": by_status.get(AttendanceStatus.MISSING_CHECKOUT, 0),
        "by_status": by_status,
    }


# =============================================================================
# 3. Соатҳо
# =============================================================================
def hours_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /workforce/analytics/hours/`` — дақиқаҳои оддӣ/изофа (30 рӯз).

    Ду манбаи ҶУДО, ки ҲЕҶ ГОҲ ҷамъ намешаванд (ҳисоби дукарата мебуд):

    * ``attendance`` — далели рӯзонаи 8.5 (``worked/overtime_minutes``);
    * ``timesheets`` — сатрҳои varaqaи ТАСДИҚШУДА/ҚУЛФШУДА (расмӣ).

    БУҶЕТИ ПУРСИШ: 6 (ҷамъ + лоиҳа + касб барои ҳар манбаъ ба ҳам 5,
    + номҳои лоиҳа 1).
    """
    start, end = _hours_window(query)
    att_base = AttendanceRecord.objects.for_company_id(query.company_id).filter(
        _project_q(query) & Q(date__gte=start, date__lte=end)
    )
    att_totals = att_base.aggregate(  # №1
        worked=Sum("worked_minutes"), overtime=Sum("overtime_minutes")
    )
    att_by_project = list(  # №2
        att_base.values("project_id")
        .annotate(worked=Sum("worked_minutes"), overtime=Sum("overtime_minutes"))
        .order_by()
    )
    att_by_trade = list(  # №3
        att_base.values("worker__primary_trade_id", "worker__primary_trade__code")
        .annotate(worked=Sum("worked_minutes"), overtime=Sum("overtime_minutes"))
        .order_by()
    )
    ts_base = TimesheetEntry.objects.for_company_id(query.company_id).filter(
        _project_q(query)
        & Q(date__gte=start, date__lte=end)
        & Q(timesheet__status__in=OFFICIAL_TIMESHEET_STATUSES)
    )
    ts_totals = ts_base.aggregate(  # №4
        regular=Sum("regular_minutes"), overtime=Sum("overtime_minutes")
    )
    ts_by_project = list(  # №5
        ts_base.values("project_id")
        .annotate(regular=Sum("regular_minutes"), overtime=Sum("overtime_minutes"))
        .order_by()
    )
    names = _project_names(  # №6
        query,
        [row["project_id"] for row in att_by_project]
        + [row["project_id"] for row in ts_by_project],
    )

    def _project_row(row: dict[str, Any], keys: tuple[str, str]) -> dict[str, Any]:
        info = names.get(row["project_id"], {})
        return {
            "project_id": str(row["project_id"]),
            "project_code": info.get("code", ""),
            "project_name": info.get("name", ""),
            keys[0]: row[keys[0]] or 0,
            "overtime_minutes": row["overtime"] or 0,
        }

    return {
        **_envelope(query),
        "window": {"date_from": start, "date_to": end},
        "attendance": {
            "worked_minutes": att_totals["worked"] or 0,
            "overtime_minutes": att_totals["overtime"] or 0,
            "by_project": [
                {
                    "project_id": str(row["project_id"]),
                    "project_code": names.get(row["project_id"], {}).get("code", ""),
                    "project_name": names.get(row["project_id"], {}).get("name", ""),
                    "worked_minutes": row["worked"] or 0,
                    "overtime_minutes": row["overtime"] or 0,
                }
                for row in sorted(att_by_project, key=lambda r: str(r["project_id"]))
            ],
            "by_trade": [
                {
                    "trade_id": str(row["worker__primary_trade_id"])
                    if row["worker__primary_trade_id"]
                    else None,
                    "trade_code": row["worker__primary_trade__code"] or "",
                    "worked_minutes": row["worked"] or 0,
                    "overtime_minutes": row["overtime"] or 0,
                }
                for row in sorted(att_by_trade, key=lambda r: str(r["worker__primary_trade_id"]))
            ],
        },
        "timesheets": {
            "regular_minutes": ts_totals["regular"] or 0,
            "overtime_minutes": ts_totals["overtime"] or 0,
            "by_project": [
                {
                    "project_id": str(row["project_id"]),
                    "project_code": names.get(row["project_id"], {}).get("code", ""),
                    "project_name": names.get(row["project_id"], {}).get("name", ""),
                    "regular_minutes": row["regular"] or 0,
                    "overtime_minutes": row["overtime"] or 0,
                }
                for row in sorted(ts_by_project, key=lambda r: str(r["project_id"]))
            ],
        },
    }


# =============================================================================
# 4. Лоиҳаҳо
# =============================================================================
def projects_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /workforce/analytics/projects/`` — рӯйхати лоиҳаҳо бо ченакҳо.

    ``roster`` = таъиноти ФАЪОЛ (манбаи ҳақиқати 8.4); ``present_today`` аз
    ҳозирии имрӯз; соатҳо аз тирезаи 30-рӯза. БУҶЕТИ ПУРСИШ: 4.
    """
    start, end = _hours_window(query)
    roster_rows = {  # №1
        row["project_id"]: row["count"]
        for row in WorkerAssignment.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & Q(status=AssignmentStatus.ACTIVE))
        .values("project_id")
        .annotate(count=Count("worker_id", distinct=True))
        .order_by()
    }
    present_rows = {  # №2
        row["project_id"]: row["count"]
        for row in AttendanceRecord.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & Q(date=query.today, status__in=PRESENT_STATUSES))
        .values("project_id")
        .annotate(count=Count("worker_id", distinct=True))
        .order_by()
    }
    hour_rows = {  # №3
        row["project_id"]: row
        for row in AttendanceRecord.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & Q(date__gte=start, date__lte=end))
        .values("project_id")
        .annotate(worked=Sum("worked_minutes"), overtime=Sum("overtime_minutes"))
        .order_by()
    }
    project_ids = sorted(set(roster_rows) | set(present_rows) | set(hour_rows), key=str)
    names = _project_names(query, project_ids)  # №4
    return {
        **_envelope(query),
        "window": {"date_from": start, "date_to": end},
        "projects": [
            {
                "project_id": str(pk),
                "project_code": names.get(pk, {}).get("code", ""),
                "project_name": names.get(pk, {}).get("name", ""),
                "roster": roster_rows.get(pk, 0),
                "present_today": present_rows.get(pk, 0),
                "worked_minutes": (hour_rows.get(pk) or {}).get("worked") or 0,
                "overtime_minutes": (hour_rows.get(pk) or {}).get("overtime") or 0,
            }
            for pk in project_ids
        ],
    }


# =============================================================================
# 5. Касбҳо
# =============================================================================
def trades_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /workforce/analytics/trades/`` — тақсимот аз рӯи касб.

    БУҶЕТИ ПУРСИШ: 3 (кормандон аз рӯи касб, таъиноти фаъол аз рӯи касб,
    номи касбҳо).
    """
    worker_rows = {  # №1
        row["primary_trade_id"]: row["count"]
        for row in WorkerProfile.objects.for_company_id(query.company_id)
        .filter(status=WorkerProfile.Status.ACTIVE)
        .values("primary_trade_id")
        .annotate(count=Count("pk"))
        .order_by()
    }
    assignment_rows = {  # №2
        row["trade_id"]: row["count"]
        for row in WorkerAssignment.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & Q(status=AssignmentStatus.ACTIVE))
        .values("trade_id")
        .annotate(count=Count("pk"))
        .order_by()
    }
    trade_ids = [pk for pk in set(worker_rows) | set(assignment_rows) if pk is not None]
    names = {  # №3
        row["pk"]: row
        for row in Trade.objects.for_company_id(query.company_id)
        .filter(pk__in=trade_ids)
        .values("pk", "code", "name")
    }
    keys = sorted(set(worker_rows) | set(assignment_rows), key=lambda pk: (pk is None, str(pk)))
    return {
        **_envelope(query),
        "trades": [
            {
                "trade_id": str(pk) if pk else None,
                "code": names.get(pk, {}).get("code", ""),
                "name": names.get(pk, {}).get("name", ""),
                "active_workers": worker_rows.get(pk, 0),
                "active_assignments": assignment_rows.get(pk, 0),
            }
            for pk in keys
        ],
    }


# =============================================================================
# 6. Пудратчиён
# =============================================================================
def contractors_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /workforce/analytics/contractors/`` — ҳайат ва ҳозирии имрӯз.

    ``workers`` = пайвандҳои ФАЪОЛ (ended_at NULL); ``present_today`` —
    ҳозирии имрӯзи кормандони пайванддор (ҳар корманд як бор ба ҳар
    пудратчӣ). БУҶЕТИ ПУРСИШ: 3.
    """
    link_rows = {  # №1
        row["contractor_id"]: row["count"]
        for row in ContractorWorkerLink.objects.for_company_id(query.company_id)
        .filter(ended_at__isnull=True)
        .values("contractor_id")
        .annotate(count=Count("worker_id", distinct=True))
        .order_by()
    }
    present_rows = {  # №2 — JOIN аз ҳозирӣ ба пайванди фаъол, як group-by.
        row["worker__contractor_links__contractor_id"]: row["count"]
        for row in AttendanceRecord.objects.for_company_id(query.company_id)
        .filter(
            _project_q(query)
            & Q(date=query.today, status__in=PRESENT_STATUSES)
            & Q(worker__contractor_links__ended_at__isnull=True)
            & Q(worker__contractor_links__deleted_at__isnull=True)
        )
        .values("worker__contractor_links__contractor_id")
        .annotate(count=Count("worker_id", distinct=True))
        .order_by()
    }
    contractors = list(  # №3
        WorkforceContractor.objects.for_company_id(query.company_id)
        .values("pk", "code", "name", "status")
        .order_by("code")
    )
    return {
        **_envelope(query),
        "contractors": [
            {
                "contractor_id": str(row["pk"]),
                "code": row["code"],
                "name": row["name"],
                "status": row["status"],
                "workers": link_rows.get(row["pk"], 0),
                "present_today": present_rows.get(row["pk"], 0),
            }
            for row in contractors
        ],
    }


# =============================================================================
# 7. Мутобиқат (сертификат/ҳуҷҷат)
# =============================================================================
def compliance_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /workforce/analytics/compliance/`` — valid/expiring/expired.

    Сертификатҳо: ҲАМОН ``annotate_certification_status``-и 8.2 (ду татбиқи
    статуси деривативӣ набояд аз ҳам ҷудо шаванд). Ҳуҷҷатҳои корманд аз
    ``models_safety``-и 8.8 бо try-import меоянд — бе он ҷавоб пурра мемонад
    (``documents_available=False``). БУҶЕТИ ПУРСИШ: 1 (+1 агар ҳуҷҷатҳо
    дастрас бошанд).
    """
    annotated = annotate_certification_status(
        WorkerCertification.objects.for_company_id(query.company_id), today=query.today
    )
    cert_rows = {  # №1
        row["derived_status"]: row["count"]
        # ``derived_status`` annotate аст, на майдон — django-stubs онро
        # дар ``values()`` намебинад.
        for row in annotated.values("derived_status")  # type: ignore[misc]
        .annotate(count=Count("pk"))
        .order_by()
    }
    data: dict[str, Any] = {
        **_envelope(query),
        "certifications": {
            "total": sum(cert_rows.values()),
            "by_status": cert_rows,
        },
        "documents_available": False,
        "documents": None,
    }
    try:  # 8.8 ҳамзамон сохта мешавад — вобастагии сахт МАНЪ аст.
        from .models_safety import WorkerDocument  # type: ignore[attr-defined]
    except Exception:  # pragma: no cover — то расидани 8.8
        return data
    try:
        soon = query.today + dt.timedelta(days=30)
        doc_base = WorkerDocument.objects.for_company_id(query.company_id)
        totals = doc_base.aggregate(
            total=Count("pk"),
            expired=Count("pk", filter=Q(expiry_date__isnull=False, expiry_date__lt=query.today)),
            expiring=Count(
                "pk",
                filter=Q(
                    expiry_date__isnull=False,
                    expiry_date__gte=query.today,
                    expiry_date__lte=soon,
                ),
            ),
        )
        data["documents_available"] = True
        data["documents"] = {
            "total": totals["total"],
            "expired": totals["expired"],
            "expiring": totals["expiring"],
            "valid": totals["total"] - totals["expired"] - totals["expiring"],
        }
    except Exception:  # pragma: no cover — схемаи 8.8 ҳанӯз метавонад фарқ кунад
        pass
    return data


# =============================================================================
# 8. Маҳсулнокӣ (танҳо сатҳи лоиҳа — ҲЕҶ рейтинги фардӣ)
# =============================================================================
def productivity_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /workforce/analytics/productivity/`` — соатҳо ба лоиҳа.

    Агар лоиҳа дар тиреза ченкуниҳои пешрафти Phase 5 дошта бошад ва ҲАМАи
    онҳо ЯК воҳид дошта бошанд, ``labor_minutes_per_unit`` ҳисоб мешавад
    (дақиқа/воҳид, сатри Decimal). Воҳидҳои омехта -> ``None`` бо сабаби
    ошкоро — рақами «миёнаи m² ва m³» дурӯғ мебуд. Рейтинги ФАРДӢ ҚАСДАН
    вуҷуд надорад. БУҶЕТИ ПУРСИШ: 3.
    """
    start, end = _hours_window(query)
    hour_rows = {  # №1
        row["project_id"]: row
        for row in AttendanceRecord.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & Q(date__gte=start, date__lte=end))
        .values("project_id")
        .annotate(worked=Sum("worked_minutes"), overtime=Sum("overtime_minutes"))
        .order_by()
    }
    quantity_rows: dict[Any, list[dict[str, Any]]] = {}
    try:
        from apps.construction.models_progress import ProgressMeasurement

        rows = (  # №2 — group-by (лоиҳа, воҳид)
            ProgressMeasurement.objects.for_company_id(query.company_id)
            .filter(_project_q(query) & Q(measured_at__date__gte=start, measured_at__date__lte=end))
            .values("project_id", "unit")
            .annotate(quantity=Sum("increment"))
            .order_by()
        )
        for row in rows:
            quantity_rows.setdefault(row["project_id"], []).append(row)
    except Exception:  # pragma: no cover — Phase 5 ҳамеша ҳаст, дарвозаи эҳтиёт
        quantity_rows = {}

    project_ids = sorted(set(hour_rows) | set(quantity_rows), key=str)
    names = _project_names(query, project_ids)  # №3
    projects: list[dict[str, Any]] = []
    for pk in project_ids:
        hours = hour_rows.get(pk) or {}
        total_minutes = (hours.get("worked") or 0) + (hours.get("overtime") or 0)
        units = quantity_rows.get(pk, [])
        entry: dict[str, Any] = {
            "project_id": str(pk),
            "project_code": names.get(pk, {}).get("code", ""),
            "project_name": names.get(pk, {}).get("name", ""),
            "worked_minutes": hours.get("worked") or 0,
            "overtime_minutes": hours.get("overtime") or 0,
            "unit": None,
            "completed_quantity": None,
            "labor_minutes_per_unit": None,
        }
        if len(units) == 1:
            unit_row = units[0]
            quantity = Decimal(str(unit_row["quantity"] or 0))
            entry["unit"] = unit_row["unit"]
            entry["completed_quantity"] = str(quantity)
            if quantity > _ZERO and total_minutes > 0:
                entry["labor_minutes_per_unit"] = _rate(total_minutes, quantity)
        elif len(units) > 1:
            entry["labor_minutes_per_unit_reason"] = "mixed_units"
        projects.append(entry)
    return {
        **_envelope(query),
        "window": {"date_from": start, "date_to": end},
        "projects": projects,
    }


# =============================================================================
# 9. Рухсатӣ
# =============================================================================
def leave_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /workforce/analytics/leave/`` — фаъол/пешистода/интизори тасдиқ.

    ``active`` = тасдиқшудаи фарогири ИМРӮЗ; ``upcoming`` = тасдиқшудаи
    оянда; ``pending`` = пешниҳодшуда. БУҶЕТИ ПУРСИШ: 2 (ҷамъ + буриши навъ).
    """
    base = LeaveRequest.objects.for_company_id(query.company_id)
    active = Q(status=LeaveStatus.APPROVED, start_date__lte=query.today, end_date__gte=query.today)
    upcoming = Q(status=LeaveStatus.APPROVED, start_date__gt=query.today)
    pending = Q(status=LeaveStatus.SUBMITTED)
    totals = base.aggregate(  # №1
        active=Count("pk", filter=active),
        upcoming=Count("pk", filter=upcoming),
        pending=Count("pk", filter=pending),
    )
    by_kind = list(  # №2
        base.filter(active | upcoming)
        .values("leave_type__kind")
        .annotate(count=Count("pk"))
        .order_by("leave_type__kind")
    )
    return {
        **_envelope(query),
        "active": totals["active"],
        "upcoming": totals["upcoming"],
        "pending": totals["pending"],
        "by_kind": [
            {"kind": row["leave_type__kind"] or "", "count": row["count"]} for row in by_kind
        ],
    }


__all__ = [
    "ACTIVE_CONTRACTOR_STATUSES",
    "CACHE_TTL",
    "CACHE_VERSION",
    "DEFAULT_HOURS_WINDOW_DAYS",
    "OFFICIAL_TIMESHEET_STATUSES",
    "PRESENT_STATUSES",
    "VIEW_PERMISSION",
    "AnalyticsQuery",
    "attendance_summary",
    "build_query",
    "compliance_analytics",
    "contractors_analytics",
    "hours_analytics",
    "leave_analytics",
    "productivity_analytics",
    "projects_analytics",
    "summary",
    "summary_cache_key",
    "trades_analytics",
]
