"""Вақти МАҲАЛЛИИ ширкат — хатари асосии Phase 11 (§33).

*** МАСЪАЛА ***

Ҳар вазифаи даврии биллинг ба саволи «имрӯз кадом рӯз аст?» такя мекунад:
кай trial тамом мешавад, кай ҳисобномаи нав бароварда мешавад, кай мӯҳлат
гузашт. ``timezone.localdate()`` ба ин савол бо минтақаи вақти ГЛОБАЛИИ
сервер (``settings.TIME_ZONE``) ҷавоб медиҳад.

Дар SaaS-и бисёр-tenant ин ҷавоб ГАЛАТ аст. Ширкати ``Pacific/Auckland``
(UTC+13) ва ширкати ``America/Los_Angeles`` (UTC−8) 21 соат фарқ доранд:
вақте дар сервери ``Asia/Dushanbe`` (UTC+5) соати 02:00-и 5-ум аст, дар
Лос-Анҷелес ҳанӯз 13:00-и 4-ум. Задачаи «trial-ҳои имрӯз тамомшударо пӯш» бо
вақти сервер обунаи ширкати амрикоиро ЯК РӮЗ ПЕШ аз мӯҳлат мебаст — яъне
муштарӣ пули пардохтаашро намегирифт. Дар тарафи дигар ширкати зеландӣ як
рӯзи иловагии ройгон мегирифт.

``Company.timezone`` аз рӯзи аввали система вуҷуд дорад
(``companies.Company.timezone``, пешфарз ``Asia/Dushanbe``) ва маҳз он манбаи
ҳақиқати «имрӯз»-и ин ширкат аст.

*** ҚОИДА ***

Ҳар ҷои ин апп, ки «рӯз»-ро ҳисоб мекунад, аз ``company_localdate`` мегузарад.
``timezone.localdate()``-и хом дар ``tasks_billing`` ва ``services_*`` МАНЪ
аст. Тести ошкор (``test_saas_billing::test_trial_expiry_uses_company_local_day``)
маҳз ҳамин фарқро бо ду ширкати минтақаҳои гуногун исбот мекунад.

*** ЧАРО МИНТАҚАИ НОДУРУСТ ХАТО НАМЕПАРТОЯД ***

``Company.timezone`` як ``CharField``-и оддист ва метавонад бо маълумоти
мерос ё воридоти дастӣ қимати нодуруст гирад. Партофтани ``ZoneInfoNotFound``
дар задачаи даврӣ маънои он мебуд, ки ЯК сатри вайрон коркарди ҳамаи
ширкатҳои дигарро мебандад. Аз ин рӯ ин ҷо fallback ба ``settings.TIME_ZONE``
меравад — рафтори бадтарин ҳамон рафтори кӯҳна (вақти сервер) мешавад, на
хомӯшона гузаштани ширкат аз назар.
"""

from __future__ import annotations

import datetime as dt
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.conf import settings
from django.utils import timezone

__all__ = [
    "company_day_bounds",
    "company_localdate",
    "company_timezone",
]


def company_timezone(company) -> ZoneInfo:
    """``ZoneInfo``-и ширкат бо fallback-и бехатар (ниг. docstring-и модул)."""
    name = (getattr(company, "timezone", "") or "").strip()
    for candidate in (name, settings.TIME_ZONE, "UTC"):
        if not candidate:
            continue
        try:
            return ZoneInfo(candidate)
        except (ZoneInfoNotFoundError, ValueError, KeyError):
            continue
    return ZoneInfo("UTC")  # pragma: no cover — `UTC` ҳамеша мавҷуд аст


def company_localdate(company, moment: dt.datetime | None = None) -> dt.date:
    """«Имрӯз»-и ин ШИРКАТ — на «имрӯз»-и сервер.

    ``moment`` ҳатман aware аст (аз ``resolve_moment`` меояд); naive ба
    минтақаи ҷории Django оварда мешавад, то муқоисаи naive/aware хато
    напартояд — ҳамон эҳтиёти ``tasks_maintenance.resolve_moment``.
    """
    instant = moment or timezone.now()
    if timezone.is_naive(instant):
        instant = timezone.make_aware(instant, timezone.get_current_timezone())
    return instant.astimezone(company_timezone(company)).date()


def company_day_bounds(company, day: dt.date) -> tuple[dt.datetime, dt.datetime]:
    """Ҷуфти ``[оғози рӯз, оғози рӯзи оянда)`` дар минтақаи ШИРКАТ (UTC-aware).

    Фосила НИМКУШОДА аст (``>= start``, ``< end``) — ҳамон қарордоди ҳамаи
    дигар филтрҳои сана дар система. Фосилаи пӯшида лаҳзаи маҳз нимишабро ба
    ду рӯз мебурд.
    """
    zone = company_timezone(company)
    start = dt.datetime.combine(day, dt.time.min, tzinfo=zone)
    end = dt.datetime.combine(day + dt.timedelta(days=1), dt.time.min, tzinfo=zone)
    return start.astimezone(dt.UTC), end.astimezone(dt.UTC)
