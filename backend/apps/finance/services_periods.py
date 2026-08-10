"""Тақвими молиявӣ — дарвозаи ягонаи «ин сана ҳанӯз қабули сабт мекунад?».

*** ЧАРО ``ensure_open`` ФУНКСИЯИ АЛОҲИДА АСТ ***

Ҳар сервиси молиявии мавҷҳои баъдӣ (буҷет, ҳисобнома, пардохт, хароҷоти
воқеӣ) пеш аз навишт ҳамин як даъватро мекунад. Агар санҷиш дар ҳар сервис
такрор мешуд, кофӣ буд якеашон онро фаромӯш кунад — ва моҳи басташуда пас
аз ҳисоботи расмӣ хомӯшона тағйир меёфт. Ин ҷо як ҷои ҳақиқат аст.

*** ЧАРО ``closed`` ҲАМ РАД МЕШАВАД ***

``closed`` маънои «моҳ ҷамъбаст шуд» дорад. Агар сабти нав ба он медаромад,
ҷамъбасти аллакай додашуда бе ҳеҷ нишона нодуруст мешуд. Роҳи дуруст:
``reopen`` -> ислоҳ -> ``close`` аз нав, то дар audit ду гузариши ошкоро монад.
Барои ҳисобҳои танҳо-хониш (ҳисобот, аналитика) ``allow_closed=True`` ҳаст.

*** ЧАРО НАБУДАНИ САТР = КУШОДА ***

Ширкати нав тақвим надорад. Агар набудани давра «баста» маънидод мешуд, ҳеҷ
ҳуҷҷати аввалин сохта намешуд ва танзими молия ба шарти пинҳонии оғози кор
мубаддал мегашт.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from .models_foundation import FinancialPeriod

#: Slug-и ягона барои audit.
ENTITY_TYPE = "finance_period"

_STATUS = FinancialPeriod.Status

#: Гузаришҳои иҷозатдодашуда. ``locked`` қасдан бе баромадгоҳ аст — ниг.
#: docstring-и ``FinancialPeriod``.
STATUS_TRANSITIONS: dict[str, set[str]] = {
    _STATUS.OPEN: {_STATUS.CLOSED, _STATUS.LOCKED},
    _STATUS.CLOSED: {_STATUS.OPEN, _STATUS.LOCKED},
    _STATUS.LOCKED: set(),
}


def _as_date(value: Any) -> dt.date:
    """Ҳар шакли санаро ба ``date`` меорад — ``datetime`` низ қабул мешавад."""
    if isinstance(value, dt.datetime):
        return timezone.localdate(value) if timezone.is_aware(value) else value.date()
    if isinstance(value, dt.date):
        return value
    raise err.ValidationError("Сана нодуруст аст.", details={"field": "date"})


def period_for(company, date: Any) -> FinancialPeriod | None:
    """Давраи сатри ин сана; ``None`` агар ширкат онро эълон накарда бошад."""
    day = _as_date(date)
    return (
        FinancialPeriod.objects.for_company(company).filter(year=day.year, month=day.month).first()
    )


def ensure_open(company, date: Any, *, allow_closed: bool = False) -> FinancialPeriod | None:
    """Месанҷад, ки давраи ин сана сабти навро қабул мекунад.

    Бармегардонад худи давраро (ё ``None``, агар эълон нашуда бошад), то
    даъваткунанда бе пурсиши дуюм ба он дастрасӣ дошта бошад.
    """
    period = period_for(company, date)
    if period is None:
        return None
    if period.status == _STATUS.LOCKED:
        raise err.FinancePeriodLocked(
            details={
                "reason": "period_locked",
                "year": period.year,
                "month": period.month,
                "status": period.status,
            }
        )
    if period.status == _STATUS.CLOSED and not allow_closed:
        raise err.FinancePeriodLocked(
            "Давраи молиявӣ баста аст — аввал онро аз нав кушоед.",
            details={
                "reason": "period_closed",
                "year": period.year,
                "month": period.month,
                "status": period.status,
            },
        )
    return period


def get_or_create_period(company, *, year: int, month: int, actor=None) -> FinancialPeriod:
    """Давраро меёбад ё бо ҳолати ``open`` месозад — идемпотентӣ.

    Ду дархости ҳамзамон ба ``uq_finance_period_company_year_month`` мерасанд;
    бозанда бояд ҳамон сатрро гирад, на 500.
    """
    if not 1 <= int(month) <= 12:
        raise err.ValidationError("Моҳ бояд аз 1 то 12 бошад.", details={"field": "month"})
    existing = FinancialPeriod.objects.for_company(company).filter(year=year, month=month).first()
    if existing is not None:
        return existing
    try:
        with transaction.atomic():
            return FinancialPeriod.objects.create(
                company=company,
                year=int(year),
                month=int(month),
                status=_STATUS.OPEN,
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError:
        winner = FinancialPeriod.objects.for_company(company).filter(year=year, month=month).first()
        if winner is None:  # pragma: no cover — танҳо ҳангоми хатои дигари база
            raise
        return winner


def _audit(
    action: str,
    period: FinancialPeriod,
    *,
    actor=None,
    membership=None,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "notice",
    request=None,
) -> None:
    audit.record(
        f"{ENTITY_TYPE}.{action}",
        company=period.company,
        actor=actor,
        membership=membership,
        entity_type=ENTITY_TYPE,
        entity_id=period.pk,
        entity_label=str(period)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


def change_status(
    period: FinancialPeriod,
    *,
    to_status: str,
    expected_version: int,
    actor=None,
    membership=None,
    reason: str = "",
    request=None,
) -> FinancialPeriod:
    """Ҳолати давраро бо матритса, қулфи сатр ва санҷиши version иваз мекунад.

    Тартиб: қулф -> version -> матритса -> навишт -> audit. Санҷиши version
    маҳз дар ҳамон транзаксияест, ки менависад — байни санҷиш ва навишт race
    вуҷуд надорад.
    """
    if to_status not in FinancialPeriod.Status.values:
        raise err.ValidationError("Ҳолат нодуруст аст.", details={"field": "to_status"})

    with transaction.atomic():
        locked = lock_and_check(
            FinancialPeriod,
            pk=period.pk,
            company=period.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        current = locked.status
        if current == to_status:
            # Идемпотент: такрори ҳамон дархост версияро беҳуда намебардорад.
            return locked
        if to_status not in STATUS_TRANSITIONS.get(current, set()):
            raise err.InvalidStatusTransition(
                details={
                    "from": current,
                    "to": to_status,
                    "allowed": sorted(STATUS_TRANSITIONS.get(current, set())),
                }
            )

        now = timezone.now()
        locked.status = to_status
        if to_status == _STATUS.CLOSED:
            locked.closed_at = now
            locked.locked_at = None
        elif to_status == _STATUS.LOCKED:
            locked.closed_at = locked.closed_at or now
            locked.locked_at = now
        else:  # open
            locked.closed_at = None
            locked.locked_at = None
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "closed_at",
                "locked_at",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )

    _audit(
        "status_changed",
        locked,
        actor=actor,
        membership=membership,
        old={"status": current},
        new={"status": to_status},
        reason=reason,
        severity="warning" if to_status == _STATUS.LOCKED else "notice",
        request=request,
    )
    return locked


def close_period(period: FinancialPeriod, **kwargs) -> FinancialPeriod:
    return change_status(period, to_status=_STATUS.CLOSED, **kwargs)


def reopen_period(period: FinancialPeriod, **kwargs) -> FinancialPeriod:
    return change_status(period, to_status=_STATUS.OPEN, **kwargs)


def lock_period(period: FinancialPeriod, **kwargs) -> FinancialPeriod:
    return change_status(period, to_status=_STATUS.LOCKED, **kwargs)
