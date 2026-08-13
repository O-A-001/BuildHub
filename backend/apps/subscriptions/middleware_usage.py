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
"""

from __future__ import annotations

import datetime as dt
import logging

from django.db import DatabaseError, transaction
from django.db.models import F
from django.utils import timezone

from apps.common.context import get_current_company_id

from .limit_registry import Limit

__all__ = ["ApiUsageMiddleware", "current_month_start", "increment_api_usage"]

log = logging.getLogger("buildhub.subscriptions")

#: Танҳо дархостҳои API ҳисоб мешаванд. Панели admin, health-check ва
#: файлҳои статикӣ ҳеҷ рабте ба ҳудуди «дархости API» надоранд.
API_PREFIX = "/api/v1/"

#: Роҳҳое, ки ҳатто дар доираи API ҳисоб НАМЕШАВАНД.
#:
#: ``health/`` — санҷиши зиндагии инфрасохтори МО, на истифодаи муштарӣ;
#: ``auth/``   — вуруд/навсозии токен; ҳисоб кардани он ширкатеро, ки
#:               корбаронаш зуд-зуд ворид мешаванд, ҷарима мекард;
#: ``platform/`` — панели ХУДИ мо, ки умуман tenant надорад.
EXEMPT_MARKERS: tuple[str, ...] = ("/health/", "/auth/", "/platform/")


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
    """
    from .models_usage import CompanyUsage

    now = moment or timezone.now()
    month_start = current_month_start(now)
    try:
        with transaction.atomic():
            updated = CompanyUsage.objects.filter(
                company_id=company_id,
                metric=Limit.API_REQUESTS_MONTH,
                computed_at__gte=month_start,
            ).update(value=F("value") + amount, computed_at=now)
            if updated:
                return
            # Сатр нест ё моҳи он кӯҳна аст — қимат аз НАВ сар мешавад.
            CompanyUsage.objects.update_or_create(
                company_id=company_id,
                metric=Limit.API_REQUESTS_MONTH,
                defaults={"value": amount, "computed_at": now},
            )
    except DatabaseError:  # pragma: no cover — роҳи муҳофизатӣ
        log.warning("api_usage_increment_failed", extra={"company_id": str(company_id)})


class ApiUsageMiddleware:
    """Метрикаи ``api_requests_month``-ро дар фазаи ҶАВОБ зиёд мекунад.

    Се шарт барои ҳисоб (ҳамаашон ҳатмӣ):

    1. роҳ бо ``/api/v1/`` сар мешавад ва дар ``EXEMPT_MARKERS`` нест;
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
        if not path.startswith(API_PREFIX):
            return False
        if any(marker in path for marker in EXEMPT_MARKERS):
            return False
        return int(getattr(response, "status_code", 500)) < 500
