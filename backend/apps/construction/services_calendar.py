"""Ҳисоби санаҳо аз рӯи тақвими корӣ (Phase 5.2).

*** ЧАРО ҲАМАИ ҲИСОБҲО АЗ ИН ҶО МЕГУЗАРАНД ***

`end - start` дар сохтмон ҷавоби ХАТО медиҳад: истироҳат, ид ва «шанбеи корӣ»
ҳамаро мелағжонанд. Агар ҳар домен худаш ҳисоб мекард, ҷадвал, ҳисоботи рӯзона
ва KPI-и лағжиш се рақами гуногун нишон медоданд. Бинобар ин ин ҷо ЯГОНА
манбаи ҳисоби рӯзи корӣ аст ва он аввал тақвимро ба `CalendarSpec`-и
тағйирнопазир табдил медиҳад — яъне ҳисоб ба ҳолати база дар ВАҚТИ ҲИСОБ
вобаста намемонад ва натиҷа детерминистӣ мешавад.

*** СЕМАНТИКАИ ҚАБУЛШУДА (муҳим аст, зеро дар ду ҷо фарқ мекунад) ***

* `working_days_between(a, b)` — шумораи рӯзҳои корӣ дар фосилаи ФАРОГИР
  `[a, b]`. Яъне барои як рӯзи корӣ 1 медиҳад, на 0.
* `add_working_days(day, n)` — санае, ки `n` рӯзи корӣ пас аз `day` меояд.
  `n = 0` худи `day`-ро бармегардонад (бе «часпондан» ба рӯзи корӣ).

Аз ин ду таъриф ҷуфти мувофиқ ҳосил мешавад:
`end = add_working_days(start, duration - 1)` ва
`duration = working_days_between(start, end)`.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.conf import settings
from django.utils import timezone

from apps.common import exceptions as err

from .models_schedule import DEFAULT_WORKING_DAYS, NonWorkingDay, WorkingCalendar

#: Ҳудуди сканкунӣ ҳангоми ҷустуҷӯи рӯзи корӣ. Агар тақвим тасодуфан ҳамаи ҳафт
#: рӯзро ғайрикорӣ эълон кунад, сикл беохир мешуд — ин ҷо ба ҷои осмондарёи
#: сервер хатои фаҳмо мебарояд.
MAX_SCAN_DAYS = 3660

_WEEKDAY_RANGE = range(7)


@dataclass(frozen=True)
class CalendarSpec:
    """Тақвими ҳалшуда — snapshot-и тағйирнопазир барои як ҳисоб."""

    working_weekdays: frozenset[int]
    #: Санаҳое, ки ғайрикорӣ эълон шудаанд (ид, боришот, таъмир).
    holidays: frozenset[date]
    #: Санаҳое, ки корӣ эълон шудаанд, ҳатто агар рӯзи ҳафта ғайрикорӣ бошад.
    extra_working: frozenset[date]
    timezone_name: str
    calendar_id: UUID | None = None

    @property
    def tzinfo(self) -> ZoneInfo:
        return _zone(self.timezone_name)


def _zone(name: str) -> ZoneInfo:
    """Минтақаи вақт бо fallback — номи нодуруст набояд запросро афтонад."""
    try:
        return ZoneInfo(name or settings.TIME_ZONE)
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo(settings.TIME_ZONE)


def normalize_working_days(raw: Any) -> frozenset[int]:
    """Ниқоби рӯзҳои ҳафтаро месанҷад ва ба маҷмӯаи тағйирнопазир табдил медиҳад.

    Рӯйхати холӣ ё нодуруст хомӯшона ба пешфарз намеравад: тақвиме, ки ягон
    рӯзи кориаш нест, ҳар ҳисоби давомнокиро ба сикли беохир мебарад.
    """
    if raw is None or raw == "":
        return frozenset(DEFAULT_WORKING_DAYS)
    if not isinstance(raw, (list, tuple, set, frozenset)):
        raise err.ScheduleDateInvalid(
            "Рӯзҳои корӣ бояд рӯйхати рақамҳо бошанд.",
            details={"field": "working_days", "received": str(raw)},
        )
    days: set[int] = set()
    for item in raw:
        if isinstance(item, bool) or not isinstance(item, int):
            raise err.ScheduleDateInvalid(
                "Рӯзи ҳафта бояд адади бутуни 0..6 бошад.",
                details={"field": "working_days", "received": str(item)},
            )
        if item not in _WEEKDAY_RANGE:
            raise err.ScheduleDateInvalid(
                "Рӯзи ҳафта бояд дар ҳудуди 0..6 бошад (0=душанбе).",
                details={"field": "working_days", "received": item},
            )
        days.add(item)
    if not days:
        raise err.ScheduleDateInvalid(
            "Тақвим бояд ҳадди ақал як рӯзи корӣ дошта бошад.",
            details={"field": "working_days", "reason": "empty"},
        )
    return frozenset(days)


def _exception_days(calendar: WorkingCalendar) -> tuple[frozenset[date], frozenset[date]]:
    holidays: set[date] = set()
    extra: set[date] = set()
    rows = NonWorkingDay.objects.filter(calendar=calendar).values_list("day", "is_working")
    for day, is_working in rows:
        if is_working:
            extra.add(day)
        else:
            holidays.add(day)
    # Ҳамон сана ҳам «ид» ва ҳам «корӣ» шуда наметавонад — constraint-и ягонагӣ
    # инро дар як тақвим манъ мекунад, бинобар ин ин ҷо ихтилоф нест.
    return frozenset(holidays), frozenset(extra)


def spec_from_calendar(calendar: WorkingCalendar) -> CalendarSpec:
    """`WorkingCalendar`-ро ба snapshot-и ҳисобӣ табдил медиҳад."""
    holidays, extra = _exception_days(calendar)
    return CalendarSpec(
        working_weekdays=normalize_working_days(calendar.working_days),
        holidays=holidays,
        extra_working=extra,
        timezone_name=calendar.timezone or settings.TIME_ZONE,
        calendar_id=calendar.pk,
    )


def default_spec(*, working_days: Any = None, tz_name: str = "") -> CalendarSpec:
    """Тақвими бе сатрҳои база — танҳо ниқоби рӯзҳои ҳафта."""
    return CalendarSpec(
        working_weekdays=normalize_working_days(working_days),
        holidays=frozenset(),
        extra_working=frozenset(),
        timezone_name=tz_name or settings.TIME_ZONE,
        calendar_id=None,
    )


def resolve_calendar(company: Any, project: Any = None) -> CalendarSpec:
    """Тақвими амалкунандаро барои лоиҳа муайян мекунад.

    Тартиби афзалият қасдан аз «мушаххас» ба «умумӣ» меравад:

    1. `WorkingCalendar`-и худи лоиҳа (override) — ҷавоби ниҳоӣ;
    2. тақвими пешфарзи ширкат, вале ниқоби рӯзҳо аз
       `ConstructionProjectSettings.working_days` гирифта мешавад, агар он пур
       бошад — зеро танзимоти лоиҳа аз танзимоти ширкат мушаххастар аст;
    3. танҳо танзимоти лоиҳа;
    4. пешфарзи система (душанбе–ҷумъа).
    """
    from .models import ConstructionProjectSettings

    project_settings = None
    if project is not None:
        project_settings = (
            ConstructionProjectSettings.objects.for_company(company).filter(project=project).first()
        )
        override = WorkingCalendar.objects.for_company(company).filter(project=project).first()
        if override is not None:
            return spec_from_calendar(override)

    company_default = (
        WorkingCalendar.objects.for_company(company)
        .filter(project__isnull=True, is_default=True)
        .first()
    )
    settings_days = getattr(project_settings, "working_days", None) or None
    settings_tz = getattr(project_settings, "timezone", "") or ""

    if company_default is not None:
        spec = spec_from_calendar(company_default)
        if settings_days is None and not settings_tz:
            return spec
        return CalendarSpec(
            working_weekdays=(
                normalize_working_days(settings_days)
                if settings_days is not None
                else spec.working_weekdays
            ),
            holidays=spec.holidays,
            extra_working=spec.extra_working,
            timezone_name=settings_tz or spec.timezone_name,
            calendar_id=spec.calendar_id,
        )
    return default_spec(working_days=settings_days, tz_name=settings_tz)


def is_working_day(spec: CalendarSpec, day: date) -> bool:
    """Оё ин сана рӯзи корист (истисноҳо аз ниқоби ҳафта болотаранд)."""
    if day in spec.extra_working:
        return True
    if day in spec.holidays:
        return False
    return day.weekday() in spec.working_weekdays


def next_working_day(spec: CalendarSpec, day: date) -> date:
    """Худи `day`, агар корӣ бошад; вагарна рӯзи кории навбатӣ."""
    return _scan(spec, day, step=1)


def previous_working_day(spec: CalendarSpec, day: date) -> date:
    """Худи `day`, агар корӣ бошад; вагарна рӯзи кории пешин."""
    return _scan(spec, day, step=-1)


def _scan(spec: CalendarSpec, day: date, *, step: int) -> date:
    cursor = day
    for _ in range(MAX_SCAN_DAYS):
        if is_working_day(spec, cursor):
            return cursor
        cursor += timedelta(days=step)
    raise err.ScheduleDateInvalid(
        "Дар тақвим рӯзи корӣ ёфт нашуд.",
        details={"reason": "no_working_day", "from": day.isoformat()},
    )


def add_working_days(spec: CalendarSpec, day: date, n: int) -> date:
    """Санаи `n` рӯзи корӣ пас аз (ё пеш аз, ҳангоми `n < 0`) `day`.

    `n = 0` худи `day`-ро бармегардонад — «часпондан» ба рӯзи корӣ амали
    ҷудогона (`next_working_day`) аст, то даъваткунанда қасдан интихоб кунад.
    """
    if n == 0:
        return day
    step = 1 if n > 0 else -1
    remaining = abs(n)
    cursor = day
    for _ in range(MAX_SCAN_DAYS):
        cursor += timedelta(days=step)
        if is_working_day(spec, cursor):
            remaining -= 1
            if remaining == 0:
                return cursor
    raise err.ScheduleDateInvalid(
        "Ҳисоби рӯзҳои корӣ аз ҳудуди тақвим гузашт.",
        details={"reason": "scan_limit", "from": day.isoformat(), "days": n},
    )


def working_days_between(spec: CalendarSpec, start: date, end: date) -> int:
    """Шумораи рӯзҳои корӣ дар фосилаи фарогири `[start, end]`.

    Агар `end < start` бошад, 0 бармегардад — ин ҷо тартиб санҷида намешавад,
    зеро санҷиши тартиби санаҳо вазифаи `services_schedule` аст.
    """
    if end < start:
        return 0
    if (end - start).days > MAX_SCAN_DAYS:
        raise err.ScheduleDateInvalid(
            "Фосилаи санаҳо аз ҳудуди иҷозатдодашуда берун аст.",
            details={
                "reason": "range_too_large",
                "start": start.isoformat(),
                "end": end.isoformat(),
            },
        )
    count = 0
    cursor = start
    while cursor <= end:
        if is_working_day(spec, cursor):
            count += 1
        cursor += timedelta(days=1)
    return count


def signed_working_days(spec: CalendarSpec, origin: date, target: date) -> int:
    """Чанд рӯзи корӣ бояд ба `origin` илова кард, то ба `target` расид.

    Аломат маънои калидӣ дорад: `+` = дертар аз нақша (лағжиш), `-` = барвақттар.
    Маҳз ҳамин функсия варианси baseline ва захираи вақт (float)-ро месозад,
    бинобар ин таърифаш бо `add_working_days` мувофиқ аст:
    `add_working_days(a, signed_working_days(a, b)) == b` барои санаҳои корӣ.
    """
    if origin == target:
        return 0
    if target > origin:
        return working_days_between(spec, origin, target) - 1
    return -(working_days_between(spec, target, origin) - 1)


def duration_from_dates(spec: CalendarSpec, start: date | None, end: date | None) -> int:
    """Давомнокӣ дар рӯзҳои корӣ; агар яке аз санаҳо набошад — 0."""
    if start is None or end is None:
        return 0
    return working_days_between(spec, start, end)


def today(spec: CalendarSpec, moment: datetime | None = None) -> date:
    """«Имрӯз» аз нигоҳи объекти сохтмон, на аз нигоҳи сервер.

    ``moment`` қарордоди ``now``-и task-ҳоро пурра мекунад: агар даъваткунанда
    лаҳзаи симулятсияшуда дошта бошад (тест, backfill-и дастӣ), «имрӯз» БОЯД
    аз ҳамон лаҳза ҳисоб шавад. Пештар ин функсия ҳамеша ``timezone.now()``-и
    воқеиро мегирифт ва ``find_missing_daily_reports`` дар дохили як иҷро ду
    «имрӯз»-и гуногун дошт: ``server_today`` аз ``moment`` ва ``local_today``
    аз вақти воқеӣ. Фарқ танҳо дар тирезаи 19:00–00:00 UTC (нимашаби Душанбе)
    зоҳир мешуд — CI маҳз дар ҳамон тиреза афтод, иҷроҳои маҳаллӣ не.
    """
    return timezone.localtime(moment or timezone.now(), spec.tzinfo).date()
