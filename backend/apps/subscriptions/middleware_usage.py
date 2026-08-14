"""Ҳисобкунаки дархостҳои API — метрикаи ``api_requests_month`` (Phase 11.23, §25).

*** МАСЪАЛА ***

``limit_registry`` аз рӯзи W0 метрикаи ``api_requests_month``-ро дорад ва он
ЯГОНА метрикаи ``counter_backed`` аст: ҳақиқати он дар ҳеҷ ҷадвали домен
нест, зеро он ҳодисаи HTTP аст, на объект. То ин мавҷ ҳеҷ кас онро зиёд
намекард — яъне ҳадди план ҳамеша ``0``-и ҳамешагиро мебинад ва плане, ки
«100 000 дархост дар моҳ» мефурӯшад, ҳеҷ чизро чен намекунад.

*** РОҲИ ИНТИХОБШУДА ВА ЧАРО МАҲЗ ҲАМИН ***

Се роҳ баррасӣ шуд:

1. **Сигнали DRF / декоратори view.** Рад шуд: он ба ҳар view васл кардан
   мехост ва ҳар view-и нави фаромӯшшуда аз ҳисоб берун мемонд — маҳз ҳамон
   доми «дарвозаи фаромӯшшуда», ки тамоми ин фаза бо он мубориза мебарад.
2. **Redis counter бо flush-и даврӣ.** Аз ҳама сабуктарин дар навиштан, вале
   он ҳақиқатро ба ҷои ДУЮМ (cache) мебарад: cache муваққатист, пас аз
   restart сифр мешавад ва ҳисоби ҳудуди ФУРӮХТАШУДА ба ҷое такя мекунад, ки
   кафолати давомнокӣ надорад. Ғайр аз ин flush-и даврӣ рӯйхати калидҳоро
   талаб мекунад (боз як сохтори нав) ва байни flush-ҳо ҳисоб кӯҳна мемонад.
3. **Як ``UPDATE … SET value = value + 1`` дар middleware** — интихобшуда.

Хосияти калидии роҳи сеюм: дар роҳи муқаррарӣ ``SELECT``-и иловагӣ ВУҶУД
НАДОРАД. ``QuerySet.update()`` рост ба ``UPDATE`` табдил мешавад ва
шумораи сатрҳои тағйирёфтаро бармегардонад; агар он ``0`` бошад (сатр ҳанӯз
нест ё моҳи он кӯҳна аст) — танҳо он гоҳ роҳи сусттари ``update_or_create``
кор мекунад, яъне як маротиба ба ҳар ширкат дар як МОҲ.

*** ЧАРО ҲИСОБ ДАР ФАЗАИ ҶАВОБ АСТ ***

Дар фазаи ДАРХОСТ ҳанӯз маълум нест, ки дархост ба кадом ширкат тааллуқ
дорад: аутентификатсияи JWT дар қабати DRF (пас аз ҳамаи middleware) иҷро
мешавад ва ``request.company``-ро маҳз дарвозаи ``HasActiveCompany``
мегузорад. Аз ин рӯ ҳисоб ПАС аз ``get_response`` меравад.

Ва маҳз аз ҳамин сабаб tenant аз ``apps.common.context`` гирифта мешавад, на
аз ``request.company``: DRF ``Request``-и худро дар атрофи ``HttpRequest``
мепечонад ва ``request.company = …`` ба ОБЁРТКА менависад — ``HttpRequest``-и
middleware онро ҳеҷ гоҳ намебинад. ``resolve_request_tenant`` бошад ҳамон
лаҳза ``set_current_context(ctx)`` мекунад ва contextvar то охири занҷир
зинда мемонад (``TenantMiddleware`` онро дар ``finally``-и ХУДАШ пок
мекунад — яъне пас аз ин middleware, ки дар рӯйхат ПОЁНТАР меистад).

*** ЧАРО МЕТРИКА ХУДАШ МОҲОНА СИФР МЕШАВАД ***

Ном ``api_requests_month`` аст ва он бояд ҳар моҳ аз нав сар шавад. Ба ҷои
задачаи нави даврӣ (боз як сатри ``beat``, боз як роҳи нокомии хомӯш) марзи
моҳ ба ХУДИ ``UPDATE`` дохил карда шуд: шарти ``computed_at >= оғози моҳ``.
Дар рӯзи аввали моҳ ``UPDATE`` сифр сатр мегирад ва роҳи фолбэк қиматро аз
нав месозад (``value = n``). Ҳеҷ задача, ҳеҷ ҷадвали нав, ҳеҷ ҳолати
«counter-и моҳи гузашта фаромӯш шуд».

Марз дар минтақаи вақти СЕРВЕР ҳисоб мешавад, на дар минтақаи ширкат (§33).
Ин истиснои ошкор аст ва сабаб дорад: ``company_localdate`` як ``SELECT``-и
иловагӣ ба ``Company`` дар ҲАР дархост мехост — маҳз он чи ин модул пешгирӣ
мекунад. Хатои эҳтимолӣ ҳадди аксар чанд соат дар марзи моҳ аст ва ба
ҳисоби ҳудуди «дархост дар моҳ» таъсири амалӣ надорад.

*** ТАСҲEҲИ PHASE 12: ЧӢ ЧИЗ ВОҚЕАН «ДАРХОСТИ API» АСТ ***

Дар Phase 11 ин ҳисобкунак ба ``/api/v1/`` — яъне ба трафики МИЗИ КОРӢ —
васл буд, зеро сарҳади дигаре вуҷуд надошт. Ду оқибати он ҳоло ошкор шуд:

1. **Семантика нодуруст буд.** Плане, ки «100 000 дархости API дар моҳ»
   мефурӯшад, ваъдаи интегратсия медиҳад, на ваъдаи «чанд бор саҳифаро
   кушоӣ». Ҳар кушодани рӯйхати CRM ҳудуди ФУРӮХТАШУДАи мизоҷро мехӯрд ва
   ширкати серкор метавонист танҳо аз кори муқаррарии кормандонаш ба ҳадди
   API бирасад.
2. **Нархи он дар роҳи ГАРМ буд.** Ҳар дархости ҳар корманд як навиштани
   база (ва дар транзаксия — ``SAVEPOINT``/``RELEASE``-и иловагӣ) мешуд ва
   ҳамаи корманди як ширкат ба ЯК сатр менавиштанд — нуқтаи рақобати қулф.
   Ин дар буҷети дархости тестҳои CRM ҳамчун +3…+6 дархост дида мешуд.

Аз Phase 12 сарҳади воқеии API вуҷуд дорад — ``/api/ext/v1/`` бо калиди API.
Аз ин рӯ ҳисоб МАҲЗ ба он маҳдуд шуд. Мизи корӣ дигар ҳисоб намешавад:
``/api/v1/`` тамоман аз ин ҳисобкунак берун аст.
"""

from __future__ import annotations

import contextlib
import datetime as dt
import logging

from django.db import DatabaseError, connection, transaction
from django.db.models import F
from django.utils import timezone

from apps.common.context import get_current_company_id

from .limit_registry import Limit

__all__ = [
    "API_PREFIXES",
    "ApiUsageMiddleware",
    "current_month_start",
    "increment_api_usage",
]

log = logging.getLogger("buildhub.subscriptions")

#: Сарҳади ДОХИЛИИ мизи корӣ. Ин ҷо барои ҲУҶҶАТ мемонад ва қасдан ҳисоб
#: НАМЕШАВАД — ниг. «ТАСҲEҲИ PHASE 12» дар docstring-и модул.
API_PREFIX = "/api/v1/"

#: Сарҳади БЕРУНИИ интегратсияҳо — ЯГОНА чизе, ки ҳисоб мешавад.
#:
#: 【ЧАРО МАҲЗ ВА ТАНҲО ҲАМИН】Метрикаи ``api_requests_month`` маҳз ҳамин
#: сарҳадро мефурӯшад: дастрасии барномавӣ бо калиди API. Ҳар роҳи дигар ё
#: ваъдаро иваз мекунад (мизи корӣ ҳудуди интегратсияро мехӯрад), ё нархи
#: навиштанро ба роҳи гарми ҳар корманд мегузорад.
API_EXT_PREFIX = "/api/ext/v1/"

#: Сарҳадҳои ҳисобшаванда. Ҳоло як дона аст ва ҳамчун tuple мемонад, то
#: илова кардани сарҳади дуюм (масалан ``/api/ext/v2/``) як сатр бошад.
API_PREFIXES: tuple[str, ...] = (API_EXT_PREFIX,)

#: Роҳҳое, ки ҳатто дар доираи сарҳади берунӣ ҳисоб НАМЕШАВАНД.
#:
#: Танҳо ``health/`` — санҷиши зиндагии инфрасохтори МО, на истифодаи муштарӣ.
#:
#: 【ЧАРО ``/auth/`` ИН ҶО НЕСТ】Дар сарҳади берунӣ вуруд умуман вуҷуд надорад
#: — калид сессия намекушояд. Вале агар рӯзе ресурси номаш ``…/auth/…`` пайдо
#: мешуд (масалан ``/api/ext/v1/workforce/site-auth/``), истиснои «мерос
#: гирифташуда» онро хомӯшона аз ҳисоб мебаровард — яъне мизоҷ метавонист
#: ҳадди фурӯхташударо бо як номи мувофиқи роҳ дур занад.
EXT_EXEMPT_MARKERS: tuple[str, ...] = ("/health/",)


def current_month_start(moment: dt.datetime | None = None) -> dt.datetime:
    """Оғози моҳи ҷорӣ — марзи худсифоркунии counter (ниг. docstring-и модул)."""
    now = moment or timezone.now()
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def increment_api_usage(company_id, *, amount: int = 1, moment: dt.datetime | None = None) -> None:
    """Counter-и ``api_requests_month``-и ин ширкатро зиёд мекунад.

    Роҳи муқаррарӣ — ЯК ``UPDATE`` бе ҳеҷ ``SELECT``. Роҳи фолбэк танҳо дар
    ду ҳолат кор мекунад: сатр ҳанӯз вуҷуд надорад (як маротиба дар умри
    ширкат) ё сатр аз моҳи ГУЗАШТА аст (як маротиба дар як моҳ).

    Функсия ҳеҷ гоҳ хато намепартояд: ҳисобкунаки телеметрӣ набояд дархости
    муваффақи муштариро ба 500 табдил диҳад. Нокомӣ ба log меравад.

    *** ЧАРО ``atomic()`` ТАНҲО ДАР РОҲИ ФОЛБЭК ***

    ``UPDATE``-и ягона худаш атомист — барои он транзаксия лозим нест. Вале
    агар мо ҳамеша ``atomic()`` мекушодем, дар ҳар дархост дар дохили
    транзаксияи берунӣ як ҷуфти ``SAVEPOINT``/``RELEASE``-и иловагӣ пайдо
    мешуд, яъне ду дархости зиёдатӣ ба ҳар як дархости муштарӣ.

    Ягона сабабе, ки ``atomic()`` умуман лозим аст — ``except DatabaseError``:
    агар мо АЛЛАКАЙ дар транзаксияи берунӣ бошем ва хато фурӯ бурда шавад,
    транзаксияи берунӣ шикаста мемонад ва амалиёти асосии муштарӣ меафтад.
    Аз ин рӯ savepoint маҳз он ҷое гузошта мешавад, ки лозим аст — ва танҳо
    вақте ки транзаксияи берунӣ воқеан вуҷуд дорад.
    """
    from .models_usage import CompanyUsage

    now = moment or timezone.now()
    month_start = current_month_start(now)
    try:
        with _guard():
            updated = CompanyUsage.objects.filter(
                company_id=company_id,
                metric=Limit.API_REQUESTS_MONTH,
                computed_at__gte=month_start,
            ).update(value=F("value") + amount, computed_at=now)
        if updated:
            return
        # Сатр нест ё моҳи он кӯҳна аст — қимат аз НАВ сар мешавад. Ин ҷо
        # ``atomic()`` ҲАМЕША лозим аст: ду коргар метавонанд ҳамзамон сатри
        # аввали моҳро созанд ва бархӯрди беназирӣ бояд бехатар пӯшида шавад.
        with transaction.atomic():
            CompanyUsage.objects.update_or_create(
                company_id=company_id,
                metric=Limit.API_REQUESTS_MONTH,
                defaults={"value": amount, "computed_at": now},
            )
    except DatabaseError:  # pragma: no cover — роҳи муҳофизатӣ
        log.warning("api_usage_increment_failed", extra={"company_id": str(company_id)})


def _guard():
    """``atomic()`` танҳо агар транзаксияи берунӣ бошад, вагарна контексти холӣ."""
    if connection.in_atomic_block:
        return transaction.atomic()
    return contextlib.nullcontext()


class ApiUsageMiddleware:
    """Метрикаи ``api_requests_month``-ро дар фазаи ҶАВОБ зиёд мекунад.

    Се шарт барои ҳисоб (ҳамаашон ҳатмӣ):

    1. роҳ бо ``/api/ext/v1/`` сар мешавад ва дар ``EXT_EXEMPT_MARKERS`` нест
       — трафики мизи корӣ (``/api/v1/``) қасдан ҳисоб НАМЕШАВАД, ниг.
       «ТАСҲEҲИ PHASE 12» дар docstring-и модул;
    2. дархост ба ШИРКАТИ мушаххас ҳал шудааст — яъне он аутентификатсия
       шудааст (дархости беном ҳеҷ tenant надорад ва ҳисоб НАМЕШАВАД);
    3. ҷавоб хатои сервер нест (``5xx``): дархосте, ки мо худамон иҷро карда
       натавонистем, аз ҳисоби муштарӣ хориҷ мешавад.

    Ҷойгиршавӣ дар ``MIDDLEWARE`` муҳим аст: ин синф бояд ПОЁНТАР аз
    ``TenantMiddleware`` бошад. ``TenantMiddleware`` контексти tenant-ро дар
    ``finally``-и худ пок мекунад ва он ``finally`` пас аз ``__call__``-и
    ҳамаи middleware-ҳои дохилӣ иҷро мешавад — яъне дар ин ҷо контекст ҳанӯз
    зинда аст.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        try:
            if self._should_count(request, response):
                company_id = get_current_company_id()
                if company_id:
                    increment_api_usage(company_id)
        except Exception:  # pragma: no cover — телеметрия ҳеҷ гоҳ ҷавобро намешиканад
            log.warning("api_usage_middleware_failed", exc_info=True)
        return response

    @staticmethod
    def _should_count(request, response) -> bool:
        path = request.path or ""
        markers = _exempt_markers_for(path)
        if markers is None:
            return False
        if any(marker in path for marker in markers):
            return False
        return int(getattr(response, "status_code", 500)) < 500


def _exempt_markers_for(path: str) -> tuple[str, ...] | None:
    """Рӯйхати истиснои ҳамин сарҳад, ё ``None`` агар роҳ ҳисоб нашавад.

    ``/api/v1/`` қасдан ``None`` мегирад: мизи корӣ ҳудуди интегратсияро
    намехӯрад (ниг. «ТАСҲEҲИ PHASE 12» дар docstring-и модул).
    """
    for prefix in API_PREFIXES:
        if path.startswith(prefix):
            return EXT_EXEMPT_MARKERS
    return None
