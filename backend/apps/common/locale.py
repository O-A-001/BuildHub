"""Забонҳои платформа ва ҳалли МАРКАЗИИ локали дархост.

*** ЧАРО ИН ФАЙЛ ПАЙДО ШУД ***

Дар backend ҳеҷ гоҳ ҷои ягонае набуд, ки ба саволи «ин дархост бо кадом забон
ҷавоб мегирад?» ҷавоб диҳад. Ҷустуҷӯи ``Accept-Language|get_language|
LocaleMiddleware|translation.activate`` дар тамоми ``apps/`` ва ``config/``
СИФР натиҷа медод: Django-и i18n умуман фаъол нест ва ҳеҷ кас онро фаъол карда
наметавонад, зеро матни BuildHub на дар ``.po``, балки дар ҷадвалҳои маълумот
(``crm.meta.LABELS``, ``properties.public_catalog.PUBLIC_*_LABELS``,
``public_site.ContentTranslation``) зиндагӣ мекунад.

Дар натиҷа ҳар домен қоидаи ХУДРО сохт ва ҳеҷ кадоме дигареро намедонист:

* ``crm.meta`` — занҷири захира бо fallback;
* ``public_site.resolution.select_locale`` — танҳо ``?locale=``, ва локали
  ношинос ХАТО;
* ``properties.public_catalog`` — ``locale`` + ``default_locale``-и додашуда.

Ва рӯйхати худи забонҳо ``("tg","ru","en")`` дар ШАШ файл дубора навишта шуда
буд (``public_site.validators``, ``projects.public_services``,
``properties.public_services``, ``properties.public_serializers``,
``properties.serializers``, ``crm.meta``). Забони чорум маънои шаш таҳрирро
дошт, ва фаромӯш кардани яке камбудии хомӯш медод.

Ин модул ду чизи ҷудогонаро эълон мекунад:

1. **Забонҳои МАҲСУЛОТ** (``LOCALES``) — BuildHub бо кадом забонҳо гап мезанад.
   Ин манбаи ҳақиқат аст, ки ``packages/i18n``-и frontend инъикос мекунад.
2. **Тартиби ҲАЛЛи локал** (``resolve_locale``) — сарҳади дохилии staff/API бо
   кадом тартиб забонро интихоб мекунад.

*** ЧАРО ``Accept-Language`` ДАР ЗАНҶИР НЕСТ ***

Дар мавҷи пешин ``crm.meta.resolve_locale`` ``Accept-Language``-ро БОЛОТАР аз
``user.preferred_language`` мегузошт. Дар стенди зинда ин чунин рафтор дод:

    корбар: preferred_language = "tg"
    GET /crm/meta/enums/  бо  Accept-Language: en-US,en;q=0.9
    -> "new": "New"

Яъне танзимоти БРАУЗЕР интихоби ОШКОРи корбарро дар профили ӯ бекор мекард.
Дар Тоҷикистон Windows ва Chrome аксаран бо ``en-US`` меоянд, бинобар ин ин
на ҳолати нодир, балки ҳолати МУҚАРРАРӢ мебуд: корбари тоҷик CRM-и англисӣ
мегирифт ва сабабашро ёфта наметавонист.

Гузоштани ``Accept-Language`` ба ПОЁНи ``preferred_language`` низ ҳал нест —
он ҷо сарлавҳа МУРДА мебуд: ``User.preferred_language`` ``NOT NULL`` бо
пешфарзи ``tg`` аст, яъне ҳамеша қимат дорад ва зинаи баъдӣ ҳеҷ гоҳ хонда
намешавад. Дархости беном (anonymous) бошад ба ин сарҳад умуман намерасад —
``/crm/meta/*`` ва ҳамаи endpoint-ҳои staff аутентификатсияро талаб мекунанд.

Пас сарлавҳа ё ЗАРАРОВАР аст (болотар аз корбар), ё БЕКОР (поёнтар аз корбар).
Ҳеҷ ҷои сеюм надорад — бинобар ин он тамоман бардошта шуд. Клиенте, ки забони
дигар мехоҳад, ``?locale=`` дорад: он ОШКОР, log-шаванда ва санҷидашаванда аст,
дар ҳоле ки сарлавҳа танзимоти ноаёни браузер аст.

*** ЧАРО ЛОКАЛИ НОШИНОС ХАТО НАМЕДИҲАД ***

Ин ҷо сарҳади ДОХИЛӢ аст. Ҷадвали тарҷума статикист ва барои ҳар локал ҷавоби
дуруст дорад; рад кардани дархост ба клиент ҳеҷ маълумоти нав намедиҳад ва
танҳо саҳифаи кориро вайрон мекунад. Барои ҳамин ``?locale=zz`` ба зинаи
навбатӣ мегузарад.

``public_site.resolution.select_locale`` ҚАСДАН баръакс рафтор мекунад ва
инро набояд яксон кард: он ҷо локал қисми қарордоди ОММАВӢ аст (``?locale=``-и
саҳифаи маркетингӣ), рӯйхати забонҳо ба ҳар ширкат ҶУДО аст
(``PublicSite.supported_locales``, на ``LOCALES``-и платформа), ва хомӯшона ба
тоҷикӣ баргаштани саҳифаи русӣ барои SEO ва барои муштарӣ камбудии ҷиддист.
Фарқ на тасодуф, балки ду сарҳади гуногун аст: дохилӣ **fallback** мекунад,
оммавӣ **рад** мекунад.
"""

from __future__ import annotations

from typing import Any

#: Забонҳое, ки маҳсулот дастгирӣ мекунад — манбаи ЯГОНАИ ҳақиқат дар backend.
#:
#: Инъикоси он дар frontend ``packages/i18n/src/index.ts``
#: (``LOCALES = ["tg","ru","en"]``) аст ва ``docs/ARCHITECTURE_TJ.md`` ҳамон
#: серо номбар мекунад. Тартиб маънодор аст: аввал забони давлатӣ.
LOCALES: tuple[str, ...] = ("tg", "ru", "en")

#: Забони пешфарз — ҳамон ``DEFAULT_LOCALE``-и ``packages/i18n``.
DEFAULT_LOCALE: str = "tg"


def normalize_locale(value: Any) -> str | None:
    """Рамзи локалро ба шакли канонӣ меорад ё ``None`` мегардонад.

    ``ru-RU`` -> ``ru`` ва ``EN`` -> ``en``: клиент метавонад тамғаи минтақавӣ
    ё ҳарфи калон фиристад, вале ҷадвалҳои тарҷума танҳо худи забонро доранд.

    Рамзи ношинос (``de``, ``klingon``, ``*``, сатри холӣ) ``None`` мешавад —
    на хато. Ин ҷо ҷои ҚАРОР аст, на ҷои валидатсия: ``None`` ба даъваткунанда
    мегӯяд «ин сигнал чизе намедиҳад, зинаи баъдиро бипурс». Даъваткунандае,
    ки маҳз хато мехоҳад (сарҳади оммавӣ), онро худаш дар ҷои худ мепартояд.
    """
    code = str(value or "").strip().lower()
    if not code:
        return None
    base = code.split("-", 1)[0]
    return base if base in LOCALES else None


def resolve_locale(request: Any) -> str:
    """Локали ҷавоб барои сарҳади ДОХИЛӢ (staff API) — ЯГОНА нуқтаи қарор.

    Тартиб, аз аниқтарин то умумитарин:

    1. ``?locale=`` — интихоби ОШКОР ва валидатсияшудаи клиент. Барои dashboard
       ин зина ҲАТМИСТ: забони интерфейс дар ``localStorage["bh.locale"]``
       зиндагӣ мекунад ва то ҳол ба профили корбар намерасад, бинобар ин ягона
       роҳи «ман ҳозир англисӣ мехоҳам» ҳамин параметр аст.
    2. ``user.preferred_language`` — забони ЭЪЛОНШУДАи корбари
       аутентификатсияшуда.
    3. ``company.default_language`` — забони пешфарзи ширкат; барои маълумоти
       муҳоҷиратшуда ё вайрон, ки зинаи 2-ро холӣ мегузорад.
    4. ``DEFAULT_LOCALE``.

    ``Accept-Language`` ҚАСДАН хонда намешавад — сабаб дар docstring-и модул.

    Функсия ҳеҷ гоҳ намепартояд ва ҳеҷ гоҳ ``None`` намедиҳад: ҷавоби ``/meta/*``
    аз рӯи сохт барои ҳар локал мавҷуд аст, ва сарҳади дохилӣ набояд аз сабаби
    рамзи бади забон 400 ё 500 диҳад.
    """
    query = getattr(request, "query_params", None)
    if query is None:
        query = getattr(request, "GET", {})

    user = getattr(request, "user", None)
    company = getattr(request, "company", None)

    candidates = (
        normalize_locale(query.get("locale")),
        normalize_locale(getattr(user, "preferred_language", None)),
        normalize_locale(getattr(company, "default_language", None)),
    )
    for candidate in candidates:
        if candidate is not None:
            return candidate
    return DEFAULT_LOCALE


def locale_for_recipient(
    *,
    user: Any = None,
    customer: Any = None,
    contact: Any = None,
    company: Any = None,
) -> str:
    """Локали ГИРАНДАИ паём — ҳамон занҷир, вале БЕ ``request``.

    *** ЧАРО ``resolve_locale`` ИН ҶО КОР НАМЕКУНАД ***

    ``resolve_locale`` сарҳади HTTP-ро хидмат мекунад ва зинаи АВВАЛаш
    ``?locale=`` аст. Таҳвили огоҳинома бошад дар Celery рух медиҳад: он ҷо
    ``request`` умуман вуҷуд надорад ва ҳеҷ гоҳ нахоҳад буд — мактуб дақиқаҳо
    (ё соатҳо, агар тирезаи хомӯшӣ фаъол бошад) пас аз дархост меравад.
    Сохтани ``request``-и қалбакӣ барои гузаштан аз ҳамон функсия имкон дошт,
    вале он зинаи ``?locale=``-ро ба сарҳади worker меовард — яъне параметри
    URL-и як корманд метавонист забони мактуби корбари ДИГАРро муайян кунад.

    Инҷо саволи ДИГАР ҷавоб дода мешавад: «ин ОДАМ бо кадом забон мехонад?».
    Ҷавоб танҳо аз сабтҳои ХУДИ гиранда меояд:

    1. ``user.preferred_language`` — интихоби ШАХСИИ соҳиби ҳисоб.
    2. ``customer.preferred_language`` (``portal.CustomerProfile``).
    3. ``contact.preferred_language`` (``crm.CRMContact``).
    4. ``company.default_language`` — забони ширкат.
    5. ``DEFAULT_LOCALE``.

    *** ЧАРО ``User`` БОЛОТАР АЗ ``CustomerProfile``/``CRMContact`` АСТ ***

    Ҳар се майдон ном ва ``choices``-и якхела доранд, вале сарчашмаи онҳо як
    нест. ``User.preferred_language``-ро ХУДИ одам дар профили худ мегузорад;
    ``CustomerProfile``/``CRMContact`` -ро бошад КОРМАНД ҳангоми сохтани
    карточка пур мекунад (аксаран пешфарзи ``tg``-ро даст нарасонда). Ҳамон
    далели ``resolve_locale``: интихоби ошкори худи одам аз тахмини шахси сеюм
    боло меистад.

    Ҳар аргумент метавонад ``None`` бошад ва ҳар майдони ношинос/бад ба зинаи
    навбатӣ мегузарад — ҳамон қарордоди ``normalize_locale``. Функсия ҳеҷ гоҳ
    ``None`` намедиҳад ва ҳеҷ гоҳ намепартояд: мактуби бо забони НОДУРУСТ аз
    мактуби НАФИРИСТОДА беҳтар аст.
    """
    candidates = (
        normalize_locale(getattr(user, "preferred_language", None)),
        normalize_locale(getattr(customer, "preferred_language", None)),
        normalize_locale(getattr(contact, "preferred_language", None)),
        normalize_locale(getattr(company, "default_language", None)),
    )
    for candidate in candidates:
        if candidate is not None:
            return candidate
    return DEFAULT_LOCALE
