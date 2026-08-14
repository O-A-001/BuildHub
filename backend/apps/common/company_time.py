"""Вақти МАҲАЛЛИИ ширкат — хатари асосии Phase 11 (§33).

*** ЧАРО ИН МОДУЛ ДАР ``apps/common`` АСТ, НА ДАР ``apps/subscriptions`` ***

То Phase 14 ин файл дар модули БИЛЛИНГ (``apps/subscriptions/company_time.py``)
зиндагӣ мекард, зеро ягона истифодабарандаи он ``tasks_billing`` буд. Дар
Phase 14 «соатҳои хомӯшӣ»-и огоҳиномаҳо (``apps/notifications/services_gate.py``)
ба ҲАМОН савол ниёз пайдо карданд: «ҳозир дар минтақаи вақти ин ширкат соати
чанд аст?».

Ҳалли «нусхабардорӣ ба ``apps/notifications``» ҚАСДАН рад карда шуд. Ду нусхаи
мантиқи минтақаи вақт маънои ду рафтори гуногунро дорад: fallback-и нусхаи
дуюм метавонад ба ``UTC`` равад, дар ҳоле ки нусхаи аввал ба
``settings.TIME_ZONE`` меравад — ва он гоҳ биллинг ва огоҳинома дар як лаҳза ду
«имрӯз»-и гуногун мебинанд. Аз ин рӯ модул ба ``apps/common`` кӯчонида шуд
(модуле, ки ҳам биллинг ва ҳам огоҳинома аллакай ба он вобастагӣ доранд), ва
дар ``apps/subscriptions/company_time.py`` танҳо re-export монд, то ҳар
истифодабарандаи мавҷуда БЕ ТАҒЙИР кор кунад.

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
    "company_localtime",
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


def company_localtime(company, moment: dt.datetime | None = None) -> dt.datetime:
    """Ҳамон лаҳза, вале дар минтақаи вақти ШИРКАТ (``datetime``-и aware).

    ``company_localdate`` танҳо РӮЗро медиҳад; соатҳои хомӯшии огоҳинома
    (``apps/notifications/services_gate.py``) ба СОАТ ва ДАҚИҚА ниёз доранд.
    Ҳарду аз ҳамин як функсия сохта мешаванд, то «имрӯз»-и биллинг ва «ҳозир»-и
    огоҳинома ҳеҷ гоҳ аз ҳам ҷудо нашаванд.
    """
    instant = moment or timezone.now()
    if timezone.is_naive(instant):
        instant = timezone.make_aware(instant, timezone.get_current_timezone())
    return instant.astimezone(company_timezone(company))


def company_localdate(company, moment: dt.datetime | None = None) -> dt.date:
    """«Имрӯз»-и ин ШИРКАТ — на «имрӯз»-и сервер.

    ``moment`` ҳатман aware аст (аз ``resolve_moment`` меояд); naive ба
    минтақаи ҷории Django оварда мешавад, то муқоисаи naive/aware хато
    напартояд — ҳамон эҳтиёти ``tasks_maintenance.resolve_moment``.
    """
    return company_localtime(company, moment).date()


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
