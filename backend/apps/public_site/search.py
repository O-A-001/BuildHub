"""Ҷустуҷӯи ЯГОНАи оммавӣ (Phase 4.7) — лоиҳа, бино, квартира ва мазмуни CMS.

Ин модул ЯГОНА ҷойест, ки пурсиши ҷустуҷӯи оммавӣ сохта мешавад. View танҳо
HTTP-семантика мекунад ва serializer танҳо шакли ҷавобро тасдиқ менамояд.

Панҷ инварианти марказӣ:

1. **Ҳеҷ сарҳади нави publication.** Ҷустуҷӯ ҳеҷ дарвозаи нави нашр намесозад:
   квартираҳо аз ҲАМОН selector-и каталоги 4.5 (``public_catalog._base_queryset``)
   мегузаранд, ва матни ҳамаи навъҳо ТАНҲО аз ``published_snapshot`` хонда
   мешавад. Агар ҷустуҷӯ ба ҷадвали ЗИНДАи тарҷумаҳо мерафт, меҳмон бо ҷустуҷӯи
   дуӣ ҳарф ба ҳарф матни ҳанӯз нанашршудаи таҳриргарро барқарор карда
   метавонист — ҳамон камбудие, ки дар §4.5 барои каталог сабт шудааст.
2. **filter-what-you-can-honor.** Навъе, ки филтри додашударо иҷро карда
   наметавонад, аз натиҷа тамоман ХОРИҶ мешавад (на ин ки филтрро хомӯшона
   нодида гирад). Вагарна ``?rooms=3`` дар блоки «мазмун» сатрҳое медод, ки ба
   хости корбар зид буданд.
3. **Ҳеҷ SQL-и хом ва ҳеҷ regex аз корбар.** Ҳамаи муқоисаҳо тавассути ORM
   мераванд (``icontains``/``istartswith``/``iexact``); Django аломатҳои
   ``%``, ``_`` ва ``\\``-ро худаш escape мекунад, бинобар ин ``?q=%`` рӯйхати
   пурраро НАМЕДИҲАД.
4. **Портативӣ.** Муҳаррики муқоиса ҳамеша ``icontains`` аст — тестҳои лоиҳа дар
   SQLite мераванд. Дар PostgreSQL, агар extension-и ``pg_trgm`` мавҷуд бошад,
   ТАНҲО як tie-breaker-и иловагӣ (``similarity``) дар ДОХИЛИ ҳамон табақаи
   рейтинг илова мешавад — маҷмӯи натиҷа ва тартиби табақаҳо дар ҳар ду база
   БАЙНИ ҲАМ ЯКХЕЛА мемонад, бинобар ин тест ба база вобаста нест.
5. **Ҳеҷ матни хоми ҷустуҷӯ дар log.** Сабт танҳо дарозии пурсиш ва шумораи
   натиҷаро мегирад: пурсиши меҳмон метавонад маълумоти шахсӣ дошта бошад.
"""

from __future__ import annotations

import logging
import math
import unicodedata
from collections.abc import Callable
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import urlencode

from django.db.models import (
    Case,
    CharField,
    IntegerField,
    Q,
    QuerySet,
    Value,
    When,
)
from django.db.models.fields.json import KeyTextTransform, KeyTransform
from django.db.models.functions import Coalesce

from apps.common import exceptions as err
from apps.projects.models import Project, ProjectPublicProfile
from apps.properties import public_catalog, public_services
from apps.properties.models import Building, BuildingPublicProfile

from .models import LandingPage, PublicSiteSettings
from .serializers_public import _public_file_url

log = logging.getLogger("buildhub.public_search")

# --- Қарордоди сарҳад -------------------------------------------------------

#: Навъҳои натиҷа бо тартиби СОБИТИ намоиш. Тартиб қасдан собит аст: блокҳои
#: натиҷа набояд аз дархост ба дархост ҷои худро иваз кунанд.
SEARCH_TYPES: tuple[str, ...] = ("projects", "buildings", "apartments", "content")

#: Парчами feature-и сайт, ки навъро мекушояд (``None`` — ҳамеша дастрас).
TYPE_FEATURE: dict[str, str | None] = {
    "projects": "feature_projects",
    "buildings": "feature_projects",
    "apartments": "feature_apartments",
    "content": None,
}

#: Кадом навъ кадом филтрро ВОҚЕАН иҷро карда метавонад (инварианти №2).
TYPE_FILTERS: dict[str, frozenset[str]] = {
    "projects": frozenset({"project", "city"}),
    "buildings": frozenset({"project", "city"}),
    "apartments": frozenset(
        {
            "project",
            "city",
            "rooms",
            "min_price",
            "max_price",
            "currency",
            "min_area",
            "max_area",
            "status",
        }
    ),
    "content": frozenset(),
}

#: Ҳамаи параметрҳои эътирофшаванда. Ҳар калиди дигар (utm ва ғайра) ХОМӮШОНА
#: нодида гирифта мешавад — параметри трекинг набояд 400 диҳад.
QUERY_PARAMS: tuple[str, ...] = (
    "q",
    "types",
    "project",
    "city",
    "rooms",
    "min_price",
    "max_price",
    "currency",
    "min_area",
    "max_area",
    "status",
    "page",
    "page_size",
    "locale",
)

#: Филтрҳо (бе ``q``/pagination/locale) — маҳз онҳо ба блоки ``filters`` меафтанд.
FILTER_PARAMS: tuple[str, ...] = (
    "project",
    "city",
    "rooms",
    "min_price",
    "max_price",
    "currency",
    "min_area",
    "max_area",
    "status",
)

MIN_QUERY_LENGTH = 2
MAX_QUERY_LENGTH = 200
DEFAULT_PAGE_SIZE = 20
ALLOWED_PAGE_SIZES: tuple[int, ...] = (10, 20, 30, 50)
MAX_SUGGESTIONS = 8
MAX_MULTI_VALUES = 25
MAX_EXCERPT_LENGTH = 200
MAX_CITY_LENGTH = 128
MAX_SLUG_LENGTH = 120
MAX_ROOMS = 50

MAX_PRICE = Decimal("9999999999")
MAX_AREA = Decimal("100000")

#: Scope-и throttle. Қимати воқеӣ дар ``DEFAULT_THROTTLE_RATES`` муайян мешавад;
#: то он вақт ``BaseScopedRateThrottle`` танҳо огоҳӣ сабт мекунад ва дархостро
#: маҳдуд НАМЕКУНАД (нокомии мулоим — ниг. ``apps/common/throttling.py``).
THROTTLE_SCOPE = "public_search"

#: ALLOWLIST-и ҚАТЪИИ калидҳои ЯК натиҷа. Тест маҷмӯи калидҳоро БАРОБАР
#: месанҷад (``==``, на ``issubset``), бинобар ин илова кардани майдон бе
#: навсозии ин рӯйхат ғайриимкон аст.
RESULT_FIELDS: tuple[str, ...] = (
    "type",
    "public_id",
    "title",
    "subtitle",
    "url",
    "image",
    "meta",
)

#: Калидҳои ``meta`` барои ҳар навъ — низ БАРОБАР санҷида мешаванд. Ҳамаи
#: қиматҳо сатранд (пул — сатри Decimal, ҳеҷ гоҳ float).
META_FIELDS: dict[str, tuple[str, ...]] = {
    "projects": ("city", "status"),
    "buildings": ("project", "city"),
    "apartments": (
        "project",
        "building",
        "rooms",
        "area",
        "price",
        "currency",
        "price_display",
        "status",
    ),
    "content": ("section",),
}

_TEXT_FIELD: Any = CharField()


# --- Хатоҳо -----------------------------------------------------------------
#
# Кодҳо ҳамчун САТР дода мешаванд, на аз ``ErrorCode``: ``apps/common/api/
# errors.py`` файли муштараки чанд agent аст ва Phase 4.7 онро дахл намекунад.
# ``AppError`` коди дилхоҳро қабул мекунад ва HTTP-статуси синфро нигоҳ медорад
# (``ValidationError`` → 400, ``NotFound`` → 404).

ERROR_INVALID_QUERY = "public_search_invalid_query"
ERROR_INVALID_FILTER = "public_search_invalid_filter"
ERROR_PAGE_OUT_OF_RANGE = "public_search_page_out_of_range"


def _invalid_query(reason: str) -> err.ValidationError:
    return err.ValidationError(
        "Search query is invalid.",
        code=ERROR_INVALID_QUERY,
        details={"reason": reason, "field": "q"},
    )


def _invalid_filter(field: str, reason: str) -> err.ValidationError:
    return err.ValidationError(
        "Search filter is invalid.",
        code=ERROR_INVALID_FILTER,
        details={"reason": reason, "field": field},
    )


def _page_out_of_range(page: int, total_pages: int) -> err.NotFound:
    """Саҳифаи берун аз ҳудуд → 404, на рӯйхати холӣ.

    Рӯйхати холӣ crawler-ро водор мекунад ҳазорон саҳифаи нестро индекс кунад —
    ҳамон қарори §4.5.
    """
    return err.NotFound(
        "Search page is out of range.",
        code=ERROR_PAGE_OUT_OF_RANGE,
        details={
            "reason": "SEARCH_PAGE_OUT_OF_RANGE",
            "field": "page",
            "page": page,
            "total_pages": total_pages,
        },
    )


# --- Ёридиҳандаҳои вуруд ----------------------------------------------------


def _text(params: Any, name: str, *, limit: int) -> str:
    """Як параметри матнӣ: фазоҳо ба як норма, рамзҳои ғайричопӣ дур, буриш.

    Партофтани рамзҳои ғайричопӣ ҲАТМИСТ, на ороишӣ: байти ``NUL`` (``%00``) ба
    драйвери PostgreSQL мерасад ва тамоми endpoint-ро ба 500 мебарад.
    """
    raw = params.get(name)
    if raw is None:
        return ""
    normalized = " ".join(str(raw).split())
    return "".join(char for char in normalized if char.isprintable())[:limit]


def _is_number(text: str) -> bool:
    """Танҳо рақами ASCII — ``str.isdigit()`` барои ``²`` ҳам ``True`` медиҳад."""
    return bool(text) and text.isascii() and text.isdigit()


def _multi(params: Any, name: str, *, limit: int) -> tuple[str, ...]:
    """CSV → tuple-и муратабшуда ва бетакрор (``a,b`` ва ``b,a`` як дархостанд)."""
    raw = _text(params, name, limit=limit * MAX_MULTI_VALUES)
    if not raw:
        return ()
    values: list[str] = []
    for chunk in raw.split(","):
        token = chunk.strip()[:limit]
        if token and token not in values:
            values.append(token)
    if len(values) > MAX_MULTI_VALUES:
        raise _invalid_filter(name, "SEARCH_TOO_MANY_VALUES")
    return tuple(sorted(values))


def _decimal(params: Any, name: str, *, maximum: Decimal) -> Decimal | None:
    raw = _text(params, name, limit=32)
    if not raw:
        return None
    try:
        value = Decimal(raw)
    except (InvalidOperation, ValueError) as exc:
        raise _invalid_filter(name, "SEARCH_NOT_A_NUMBER") from exc
    if not value.is_finite():
        raise _invalid_filter(name, "SEARCH_NOT_A_NUMBER")
    if value < 0:
        raise _invalid_filter(name, "SEARCH_NEGATIVE_VALUE")
    if value > maximum:
        raise _invalid_filter(name, "SEARCH_VALUE_TOO_LARGE")
    return value


def _positive_int(params: Any, name: str, default: int) -> int:
    raw = _text(params, name, limit=12)
    if not raw:
        return default
    if not _is_number(raw):
        raise _invalid_filter(name, "SEARCH_NOT_A_NUMBER")
    value = int(raw)
    if value < 1:
        raise _invalid_filter(name, "SEARCH_NOT_A_NUMBER")
    return value


def _rooms(params: Any) -> tuple[tuple[str, int], ...]:
    """``2`` ё ``4+`` → (навъ, қимат); ``4+`` маънои «чор ва зиёда»."""
    parsed: list[tuple[str, int]] = []
    for token in _multi(params, "rooms", limit=8):
        exact = not token.endswith("+")
        digits = token if exact else token[:-1]
        if not _is_number(digits):
            raise _invalid_filter("rooms", "SEARCH_NOT_A_NUMBER")
        value = int(digits)
        if value > MAX_ROOMS:
            raise _invalid_filter("rooms", "SEARCH_VALUE_TOO_LARGE")
        parsed.append(("exact" if exact else "gte", value))
    return tuple(parsed)


def normalize_search_text(raw: Any) -> str:
    """Матни ҷустуҷӯро ба шакли каноникӣ меорад (БЕ санҷиши дарозӣ).

    ``NFKC`` барои он аст, ки шакли пурраи арабӣ/лотинии ҳамон ҳарф ба як
    навишт биояд; вагарна ду URL-и мантиқан якхела ду натиҷаи гуногун медоданд.
    """
    if raw is None:
        return ""
    text = unicodedata.normalize("NFKC", str(raw))
    text = " ".join(text.split())
    return "".join(char for char in text if char.isprintable())


def normalize_query(params: Any, *, company, site: PublicSiteSettings) -> dict[str, Any]:
    """Ҳамаи параметрҳоро месанҷад ва ба шакли каноникӣ меорад.

    Ҳар вуруди носолим ҳамин ҷо рад мешавад — поёнтар ба queryset ягон сатри
    беэътимод намеравад.
    """
    raw_q = normalize_search_text(params.get("q"))
    if len(raw_q) > MAX_QUERY_LENGTH:
        raise _invalid_query("SEARCH_QUERY_TOO_LONG")
    if len(raw_q) < MIN_QUERY_LENGTH:
        raise _invalid_query("SEARCH_QUERY_TOO_SHORT")

    requested_types = _multi(params, "types", limit=32)
    unknown = [value for value in requested_types if value not in SEARCH_TYPES]
    if unknown:
        raise _invalid_filter("types", "SEARCH_UNKNOWN_TYPE")

    min_price = _decimal(params, "min_price", maximum=MAX_PRICE)
    max_price = _decimal(params, "max_price", maximum=MAX_PRICE)
    if min_price is not None and max_price is not None and min_price > max_price:
        raise _invalid_filter("min_price", "SEARCH_RANGE_INVERTED")
    min_area = _decimal(params, "min_area", maximum=MAX_AREA)
    max_area = _decimal(params, "max_area", maximum=MAX_AREA)
    if min_area is not None and max_area is not None and min_area > max_area:
        raise _invalid_filter("min_area", "SEARCH_RANGE_INVERTED")

    # Ҳадди хониш ҚАСДАН аз 3 калонтар аст: бо буриши то 3 аломат қимати
    # нодурусти ``TJSX`` хомӯшона ба ``TJS``-и «дуруст» табдил меёфт ва
    # валидатсия ҳеҷ гоҳ кор намекард.
    currency = _text(params, "currency", limit=16).upper()
    if currency and (len(currency) != 3 or not currency.isalpha()):
        raise _invalid_filter("currency", "SEARCH_CURRENCY_INVALID")

    statuses = _multi(params, "status", limit=32)
    allowed_statuses = set(public_services.UNIT_PUBLIC_STATUSES)
    if [value for value in statuses if value not in allowed_statuses]:
        raise _invalid_filter("status", "SEARCH_UNKNOWN_VALUE")

    page = _positive_int(params, "page", 1)
    page_size = _positive_int(params, "page_size", DEFAULT_PAGE_SIZE)
    if page_size not in ALLOWED_PAGE_SIZES:
        raise _invalid_filter("page_size", "SEARCH_PAGE_SIZE_NOT_ALLOWED")

    filters: dict[str, Any] = {
        "project": _text(params, "project", limit=MAX_SLUG_LENGTH).lower(),
        "city": _text(params, "city", limit=MAX_CITY_LENGTH),
        "rooms": _rooms(params),
        "min_price": min_price,
        "max_price": max_price,
        "currency": currency,
        "min_area": min_area,
        "max_area": max_area,
        "status": statuses,
    }

    # Табдили валюта ҲЕҶ ГОҲ иҷро намешавад (қоидаи §4.5), бинобар ин
    # ``min_price=5000`` дар tenant-и дуволюта бемаъно аст. Пурсиши иловагӣ
    # ТАНҲО ҳангоми мавҷуд будани филтри нарх иҷро мешавад.
    if (
        (min_price is not None or max_price is not None)
        and not currency
        and len(public_catalog._catalog_currencies(company)) > 1
    ):
        raise _invalid_filter("currency", "SEARCH_CURRENCY_REQUIRED")

    return {
        "q": raw_q,
        "types": requested_types,
        "filters": filters,
        "page": page,
        "page_size": page_size,
        "site": site,
    }


def active_filters(filters: dict[str, Any]) -> frozenset[str]:
    """Кадом филтрҳо ВОҚЕАН гузошта шудаанд (барои қоидаи №2)."""
    active: set[str] = set()
    for key in FILTER_PARAMS:
        value = filters[key]
        if value in ("", (), None):
            continue
        active.add(key)
    return frozenset(active)


def effective_types(
    requested: tuple[str, ...], *, site: PublicSiteSettings, filters: dict[str, Any]
) -> tuple[str, ...]:
    """Навъҳои воқеан ҷустуҷӯшаванда — бо тартиби СОБИТИ ``SEARCH_TYPES``.

    Се дарвоза паси ҳам: дархости корбар → парчами feature-и сайт → қобилияти
    иҷрои филтрҳои додашуда (``filter-what-you-can-honor``).
    """
    wanted = set(requested) if requested else set(SEARCH_TYPES)
    given = active_filters(filters)
    result: list[str] = []
    for name in SEARCH_TYPES:
        if name not in wanted:
            continue
        feature = TYPE_FEATURE[name]
        if feature is not None and not getattr(site, feature, False):
            continue
        if not given.issubset(TYPE_FILTERS[name]):
            continue
        result.append(name)
    return tuple(result)


# --- Ифодаҳои муқоиса ва рейтинг --------------------------------------------


def _snapshot_text(field: str, *path: str) -> Any:
    """``published_snapshot`` → матни як калиди дохилӣ (портативӣ).

    Танҳо калиди ОХИРИН ``KeyTextTransform`` аст; калидҳои мобайнӣ бояд
    ``KeyTransform`` бошанд, вагарна дар PostgreSQL ба натиҷаи ``->>`` (матн)
    боз оператори JSON татбиқ мешуд ва пурсиш мешикаст. ``Coalesce`` набудани
    калидро ба сатри холӣ табдил медиҳад, на ба нокомии муқоиса.
    """
    expression: Any = field
    for key in path[:-1]:
        expression = KeyTransform(key, expression)
    return Coalesce(
        KeyTextTransform(path[-1], expression),
        Value(""),
        output_field=_TEXT_FIELD,
    )


def _rank_expression(aliases: tuple[str, ...], query: str) -> Any:
    """Табақаи рейтинг: 0 = мувофиқати аниқ, 1 = prefix, 2 = дохилӣ, 3 = дигар.

    Табақа ба МАЙДОНҲОИ САРЛАВҲА (``aliases``) нигоҳ мекунад. Сатре, ки танҳо
    дар тавсиф мувофиқ омад, ба табақаи 3 меафтад — вагарна тавсифи дароз
    сарлавҳаи дақиқро аз боло меронд.
    """
    whens: list[When] = []
    for alias in aliases:
        whens.append(When(**{f"{alias}__iexact": query}, then=Value(0)))
    for alias in aliases:
        whens.append(When(**{f"{alias}__istartswith": query}, then=Value(1)))
    for alias in aliases:
        whens.append(When(**{f"{alias}__icontains": query}, then=Value(2)))
    return Case(*whens, default=Value(3), output_field=IntegerField())


def _match_condition(aliases: tuple[str, ...], query: str) -> Q:
    condition = Q(pk__in=[])
    for alias in aliases:
        condition |= Q(**{f"{alias}__icontains": query})
    return condition


def trigram_available() -> bool:
    """Оё дар ин пайваст ``pg_trgm`` ҳаст (танҳо PostgreSQL)?

    Натиҷа барои ҳар пайваст як бор ҳисоб мешавад. Дар SQLite ҳамеша ``False``
    аст ва ҳеҷ пурсиши иловагӣ намеравад.
    """
    from django.db import connection

    if connection.vendor != "postgresql":
        return False
    cached = getattr(connection, "_buildhub_trigram", None)
    if cached is not None:
        return bool(cached)
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'")
            found = cursor.fetchone() is not None
    except Exception:  # pragma: no cover — база иҷозат надод; fallback хомӯшона
        found = False
    connection._buildhub_trigram = found  # type: ignore[attr-defined]
    return found


def _similarity_order(alias: str, query: str) -> tuple[Any, ...]:
    """Tie-breaker-и ``pg_trgm`` — ТАНҲО дар дохили ҳамон табақаи рейтинг.

    Маҷмӯи натиҷа аз ин тағйир НАМЕЁБАД (муқоиса ҳамеша ``icontains`` аст),
    бинобар ин рафтори SQLite ва PostgreSQL байни ҳам мувофиқ мемонад ва тест
    ба база вобаста намешавад.
    """
    if not trigram_available():
        return ()
    try:
        from django.contrib.postgres.search import TrigramSimilarity
    except ImportError:  # pragma: no cover — psycopg/postgres нест
        return ()
    return (TrigramSimilarity(alias, query).desc(),)


# --- Матни натиҷа -----------------------------------------------------------


def _localized(snapshot: Any, locale: str, default_locale: str) -> dict[str, Any]:
    rows = snapshot.get("translations", {}) if isinstance(snapshot, dict) else {}
    if not isinstance(rows, dict):
        return {}
    row = rows.get(locale) or rows.get(default_locale) or {}
    return dict(row) if isinstance(row, dict) else {}


def _excerpt(value: Any, *, limit: int = MAX_EXCERPT_LENGTH) -> str:
    """Порчаи кӯтоҳи матн — бе рамзи ғайричопӣ, бо буриши сахт."""
    text = normalize_search_text(value)
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


def _matches(text: str, query: str) -> int | None:
    """Табақаи рейтинг барои муқоисаи ПИТОНӢ (мазмуни CMS).

    ``casefold`` истифода мешавад, на ``lower``: он барои кириллӣ ва тоҷикӣ
    низ дуруст кор мекунад, дар ҳоле ки ``LIKE``-и SQLite танҳо ASCII-ро
    беэътиноӣ ба ҳарфи калон муқоиса мекунад.
    """
    haystack = text.casefold()
    needle = query.casefold()
    if not needle or needle not in haystack:
        return None
    if haystack == needle:
        return 0
    if haystack.startswith(needle):
        return 1
    return 2


# --- Блоки лоиҳаҳо ----------------------------------------------------------


def _projects_queryset(company) -> QuerySet[ProjectPublicProfile]:
    """Ҳамаи қоидаҳои нашри лоиҳа (4.3) ҳамчун як queryset."""
    return (
        ProjectPublicProfile.objects.filter(
            company=company,
            is_public=True,
            publication_status=ProjectPublicProfile.Status.PUBLISHED,
            project__company=company,
            project__is_active=True,
            project__deleted_at__isnull=True,
        )
        .exclude(project__status__in=(Project.Status.ARCHIVED, Project.Status.CANCELLED))
        .select_related("company", "project", "cover_image", "hero_image")
    )


def _projects_group(company, *, query: str, filters: dict[str, Any]) -> QuerySet[Any]:
    queryset = _projects_queryset(company)
    # Сарлавҳа дар ҲАР СЕ локал ҷустуҷӯ мешавад: меҳмон метавонад бо забони
    # дигар аз локали ҷории саҳифа нависад, ва натиҷа набояд гум шавад.
    aliases: list[str] = []
    description_aliases: list[str] = []
    for index, locale_code in enumerate(public_services.LOCALES):
        title_alias, description_alias = f"s_title_{index}", f"s_desc_{index}"
        queryset = queryset.annotate(
            **{
                title_alias: _snapshot_text(
                    "published_snapshot", "translations", locale_code, "title"
                ),
                description_alias: _snapshot_text(
                    "published_snapshot", "translations", locale_code, "short_description"
                ),
            }
        )
        aliases.append(title_alias)
        description_aliases.append(description_alias)

    title_aliases = tuple(aliases)
    condition = _match_condition(title_aliases + tuple(description_aliases), query)
    condition |= Q(project__city__icontains=query)
    queryset = queryset.filter(condition)

    if filters["project"]:
        queryset = queryset.filter(public_slug__iexact=filters["project"])
    if filters["city"]:
        queryset = queryset.filter(project__city__iexact=filters["city"])

    return queryset.annotate(search_rank=_rank_expression(title_aliases, query)).order_by(
        "search_rank",
        *_similarity_order(title_aliases[0], query),
        "display_order",
        "public_id",
    )


def _project_result(profile: ProjectPublicProfile, *, locale: str, default_locale: str) -> dict:
    snapshot = profile.published_snapshot
    row = _localized(snapshot, locale, default_locale)
    project = profile.project
    title = _excerpt(row.get("title")) or project.name
    return {
        "type": "projects",
        "public_id": str(profile.public_id),
        "title": title,
        "subtitle": _excerpt(row.get("short_description")),
        "url": f"/{locale}/projects/{profile.public_slug}",
        "image": _public_file_url(profile.cover_image or profile.hero_image, profile.company),
        "meta": {"city": project.city or "", "status": project.status or ""},
    }


# --- Блоки биноҳо -----------------------------------------------------------


def _buildings_queryset(company) -> QuerySet[BuildingPublicProfile]:
    """Қоидаҳои нашри бино (4.4) + ҳатмии нашри лоиҳаи волидайн."""
    return (
        BuildingPublicProfile.objects.filter(
            company=company,
            is_public=True,
            publication_status=BuildingPublicProfile.Status.PUBLISHED,
            building__company=company,
            building__is_active=True,
            building__deleted_at__isnull=True,
            building__project__company=company,
            building__project__is_active=True,
            building__project__deleted_at__isnull=True,
            building__project__public_profile__company=company,
            building__project__public_profile__is_public=True,
            building__project__public_profile__publication_status=(
                ProjectPublicProfile.Status.PUBLISHED
            ),
        )
        .exclude(building__status__in=(Building.Status.ARCHIVED, Building.Status.CANCELLED))
        .exclude(building__project__status__in=(Project.Status.ARCHIVED, Project.Status.CANCELLED))
        .select_related(
            "company",
            "building",
            "building__project",
            "building__project__public_profile",
            "cover_image",
            "hero_image",
        )
    )


def _buildings_group(company, *, query: str, filters: dict[str, Any]) -> QuerySet[Any]:
    queryset = _buildings_queryset(company)
    title_aliases: list[str] = []
    description_aliases: list[str] = []
    for index, locale_code in enumerate(public_services.LOCALES):
        title_alias, description_alias = f"s_title_{index}", f"s_desc_{index}"
        queryset = queryset.annotate(
            **{
                title_alias: _snapshot_text(
                    "published_snapshot", "translations", locale_code, "title"
                ),
                description_alias: _snapshot_text(
                    "published_snapshot", "translations", locale_code, "short_description"
                ),
            }
        )
        title_aliases.append(title_alias)
        description_aliases.append(description_alias)

    titles = tuple(title_aliases)
    queryset = queryset.filter(_match_condition(titles + tuple(description_aliases), query))

    if filters["project"]:
        queryset = queryset.filter(
            building__project__public_profile__public_slug__iexact=filters["project"]
        )
    if filters["city"]:
        queryset = queryset.filter(building__project__city__iexact=filters["city"])

    return queryset.annotate(search_rank=_rank_expression(titles, query)).order_by(
        "search_rank",
        *_similarity_order(titles[0], query),
        "display_order",
        "public_id",
    )


def _building_result(profile: BuildingPublicProfile, *, locale: str, default_locale: str) -> dict:
    row = _localized(profile.published_snapshot, locale, default_locale)
    building = profile.building
    project_profile = getattr(building.project, "public_profile", None)
    project_row = (
        _localized(project_profile.published_snapshot, locale, default_locale)
        if project_profile is not None
        else {}
    )
    project_slug = project_profile.public_slug if project_profile is not None else ""
    return {
        "type": "buildings",
        "public_id": str(profile.public_id),
        "title": _excerpt(row.get("title")) or building.name,
        "subtitle": _excerpt(row.get("short_description")),
        "url": f"/{locale}/projects/{project_slug}/buildings/{profile.public_slug}",
        "image": _public_file_url(profile.cover_image or profile.hero_image, profile.company),
        "meta": {
            "project": _excerpt(project_row.get("title"), limit=120),
            "city": building.project.city or "",
        },
    }


# --- Блоки квартираҳо -------------------------------------------------------


def _apartments_group(company, *, query: str, filters: dict[str, Any]) -> QuerySet[Any]:
    """Selector-и квартираҳо — маҳз ҳамон дарвозаи нашри каталоги 4.5.

    ``public_catalog._base_queryset`` ЯГОНА ҷойест, ки қоидаҳои волидайн
    (лоиҳа → бино → ошёна) ҷамъ шудаанд. Такрори он ин ҷо регрессияи амниятӣ
    мешуд: як шарти фаромӯшшуда квартираи нанашршударо ба ҷустуҷӯ мебаровард.
    """
    queryset = public_catalog._base_queryset(company)
    title_aliases: list[str] = []
    description_aliases: list[str] = []
    for index, locale_code in enumerate(public_services.LOCALES):
        title_alias, description_alias = f"s_title_{index}", f"s_desc_{index}"
        queryset = queryset.annotate(
            **{
                title_alias: _snapshot_text(
                    "published_snapshot", "translations", locale_code, "public_title"
                ),
                description_alias: _snapshot_text(
                    "published_snapshot", "translations", locale_code, "short_description"
                ),
            }
        )
        title_aliases.append(title_alias)
        description_aliases.append(description_alias)
    queryset = queryset.annotate(s_fallback=_snapshot_text("published_snapshot", "public_title"))
    titles = (*title_aliases, "s_fallback")

    condition = _match_condition((*titles, *description_aliases), query)
    # Рақами квартира ТАНҲО он вақт ҷустуҷӯ мешавад, ки худи профил нишон
    # доданашро иҷозат диҳад (filter-what-you-show): вагарна меҳмон рақами
    # пинҳонро бо ҷустуҷӯи дуӣ пайдо мекард.
    condition |= Q(show_unit_number=True, unit__number__icontains=query)
    queryset = queryset.filter(condition)

    if filters["project"]:
        queryset = queryset.filter(
            show_project=True,
            unit__project__public_profile__public_slug__iexact=filters["project"],
        )
    if filters["city"]:
        queryset = queryset.filter(unit__project__city__iexact=filters["city"])
    if filters["rooms"]:
        rooms_condition = Q(pk__in=[])
        for kind, value in filters["rooms"]:
            rooms_condition |= (
                Q(unit__rooms=value) if kind == "exact" else Q(unit__rooms__gte=value)
            )
        queryset = queryset.filter(rooms_condition)
    if filters["currency"]:
        queryset = queryset.filter(unit__currency__iexact=filters["currency"])
    # Нарх ва масоҳат ба annotation-и ОШКОРШАВАНДА мераванд, на ба майдони хом:
    # объекти нархпинҳон ба филтри нарх намеафтад ва ҳудуди нархи он бо
    # ҷустуҷӯи дуӣ ошкор намешавад.
    if filters["min_price"] is not None:
        queryset = queryset.filter(catalog_price__gte=filters["min_price"])  # type: ignore[misc]
    if filters["max_price"] is not None:
        queryset = queryset.filter(catalog_price__lte=filters["max_price"])  # type: ignore[misc]
    if filters["min_area"] is not None:
        queryset = queryset.filter(catalog_area__gte=filters["min_area"])  # type: ignore[misc]
    if filters["max_area"] is not None:
        queryset = queryset.filter(catalog_area__lte=filters["max_area"])  # type: ignore[misc]
    if filters["status"]:
        queryset = queryset.filter(show_status=True).filter(
            public_catalog._status_q(tuple(filters["status"]))
        )

    queryset = public_catalog._with_related(queryset)
    return queryset.annotate(search_rank=_rank_expression(titles, query)).order_by(
        "search_rank",
        *_similarity_order(titles[0], query),
        "display_order",
        "public_id",
    )


def _apartment_result(profile: Any, *, locale: str, default_locale: str) -> dict:
    """Корти квартира — аз ҲАМОН ``build_card``-и каталог, баъд буриш.

    Такрори мантиқи ``show_*``/нарх/ҳолат ин ҷо иҷозат дода намешавад: он ба
    ду сарҳади оммавии ба ҳам номувофиқ мебурд.
    """
    card = public_catalog.build_card(
        profile, locale=locale, default_locale=default_locale, draft=False
    )
    project = card["project"] or {}
    building = card["building"] or {}
    # URL ҳамеша ба route-и ВОҚЕАН мавҷуд ишора мекунад. Саҳифаи тафсилоти
    # квартира дар Phase 4.6 меояд (``APARTMENT_DETAIL_ROUTE_ENABLED=false``),
    # бинобар ин ҷустуҷӯ ба каталог мебарад ва онро то бинои ҳамон объект
    # маҳдуд мекунад — истиноди мурда ҳеҷ гоҳ дода намешавад.
    url = f"/{locale}/apartments"
    scope = {
        key: value
        for key, value in (("project", project.get("slug")), ("building", building.get("slug")))
        if value
    }
    if scope:
        url = f"{url}?{urlencode(sorted(scope.items()))}"
    return {
        "type": "apartments",
        "public_id": str(card["public_id"]),
        "title": card["title"],
        "subtitle": card["short_description"],
        "url": url,
        "image": card["image"],
        "meta": {
            "project": str(project.get("title") or ""),
            "building": str(building.get("title") or ""),
            "rooms": str(card["rooms"]) if card["rooms"] is not None else "",
            "area": card["total_area"] or "",
            "price": card["price"] or "",
            "currency": card["currency"] or "",
            "price_display": card["price_display"] or "",
            "status": card["status"] or "",
        },
    }


# --- Блоки мазмун (CMS-и 4.2) -----------------------------------------------


def _content_rows(company, *, locale: str, default_locale: str, query: str) -> list[dict[str, Any]]:
    """Мазмуни саҳифаи асосӣ — ТАНҲО аз ``published_snapshot``.

    Дар як tenant ҳамеша як саҳифаи асосӣ ҳаст (``uq_public_homepage_per_company``),
    бинобар ин ин ҷо ЯК пурсиш меравад ва муқоиса дар Python иҷро мешавад.
    Ин қасдан аст: мазмуни бахшҳо дар JSON нигоҳ дошта мешавад ва ҷустуҷӯи
    матнии он дар база ҳам нофорида ва ҳам ғайрипортативӣ мебуд, дар ҳоле ки
    муқоисаи Python ``casefold`` дорад — яъне кириллӣ ва тоҷикиро низ дуруст
    беэътиноӣ ба ҳарфи калон муқоиса мекунад.
    """
    page = (
        LandingPage.objects.for_company(company)
        .filter(is_homepage=True, status=LandingPage.Status.PUBLISHED)
        .first()
    )
    if page is None:
        return []
    snapshot = page.published_snapshot if isinstance(page.published_snapshot, dict) else {}
    locales = snapshot.get("locales")
    if not isinstance(locales, dict):
        return []
    payload = locales.get(locale) or locales.get(default_locale)
    if not isinstance(payload, dict):
        return []
    sections = payload.get("sections")
    if not isinstance(sections, list):
        return []

    rows: list[dict[str, Any]] = []
    for position, section in enumerate(sections):
        if not isinstance(section, dict):
            continue
        content = section.get("content")
        if not isinstance(content, dict):
            continue
        title = _excerpt(content.get("title"), limit=160)
        body = _excerpt(content.get("body"))
        subtitle = _excerpt(content.get("subtitle"))
        eyebrow = _excerpt(content.get("eyebrow"), limit=120)
        title_rank = _matches(title, query)
        other_rank = None
        for value in (subtitle, body, eyebrow):
            if _matches(value, query) is not None:
                other_rank = 3
                break
        if title_rank is None and other_rank is None:
            continue
        anchor = section.get("anchor")
        key = str(section.get("key") or f"section-{position}")
        url = f"/{locale}"
        if isinstance(anchor, str) and anchor:
            url = f"{url}#{anchor}"
        rows.append(
            {
                "rank": title_rank if title_rank is not None else 3,
                "position": position,
                "result": {
                    "type": "content",
                    "public_id": key,
                    "title": title,
                    "subtitle": subtitle or body,
                    "url": url,
                    "image": section.get("image")
                    if isinstance(section.get("image"), str)
                    else None,
                    "meta": {"section": str(section.get("type") or "")},
                },
            }
        )
    rows.sort(key=lambda row: (row["rank"], row["position"]))
    return rows


# --- Ҷамъбаст ---------------------------------------------------------------

#: ``навъ -> (сохтани queryset, сохтани натиҷа)``. Навъи ошкоро лозим аст:
#: бе он mypy калидҳои dict-и гетерогенро ба ``object`` меовард.
_GROUP_BUILDERS: dict[str, tuple[Callable[..., Any], Callable[..., Any]]] = {
    "projects": (_projects_group, _project_result),
    "buildings": (_buildings_group, _building_result),
    "apartments": (_apartments_group, _apartment_result),
}


def _shape(result: dict[str, Any]) -> dict[str, Any]:
    """Натиҷаро ба allowlist мебурад — ҳеҷ калиди ғайричашмдошт намегузарад."""
    kind = result["type"]
    meta_keys = META_FIELDS[kind]
    meta = {key: str(result["meta"].get(key) or "") for key in meta_keys}
    shaped = {key: result[key] for key in RESULT_FIELDS if key != "meta"}
    shaped["meta"] = meta
    return {key: shaped[key] for key in RESULT_FIELDS}


def _suggestions(groups: list[dict[str, Any]]) -> list[dict[str, str]]:
    """Пешниҳодҳо — сарлавҳаи ВОҚЕИИ натиҷаҳои оммавӣ, бе ҳеҷ пурсиши иловагӣ.

    Матни худи корбар ҳеҷ гоҳ ба пешниҳод барнамегардад: он метавонад
    маълумоти шахсӣ дошта бошад ва баргардонидани он канали XSS/reflection
    месохт.
    """
    suggestions: list[dict[str, str]] = []
    seen: set[str] = set()
    for group in groups:
        for row in group["results"]:
            title = str(row["title"]).strip()
            if not title:
                continue
            key = title.casefold()
            if key in seen:
                continue
            seen.add(key)
            suggestions.append({"text": title, "type": group["type"]})
            if len(suggestions) >= MAX_SUGGESTIONS:
                return suggestions
    return suggestions


def _public_filters(filters: dict[str, Any]) -> dict[str, Any]:
    """Филтрҳо ба шакли JSON-safe (пул ҳамеша сатри Decimal)."""
    payload: dict[str, Any] = {}
    for key in FILTER_PARAMS:
        value = filters[key]
        if key == "rooms":
            payload[key] = [
                str(number) if kind == "exact" else f"{number}+" for kind, number in value
            ]
        elif isinstance(value, Decimal):
            payload[key] = str(value)
        elif isinstance(value, tuple):
            payload[key] = list(value)
        else:
            payload[key] = value
    return payload


def search_payload(company, site: PublicSiteSettings, locale: str, params: Any) -> dict[str, Any]:
    """``GET /api/public/v1/search/`` — тамоми мантиқи ҷустуҷӯи ягона.

    Модели саҳифабандӣ: ҳамон ``page``/``page_size`` ба ҲАР блок татбиқ
    мешавад, ва ``total_pages`` аз блоки ДАРОЗТАРИН гирифта мешавад. Ин
    интихоби бошуурона аст — саҳифабандии умумии «ҳамаи навъҳо дар як рӯйхат»
    гурӯҳбандиро нест мекунад ва ҳар гузариши саҳифа тартиби блокҳоро вайрон
    мекард.
    """
    normalized = normalize_query(params, company=company, site=site)
    query: str = normalized["q"]
    filters: dict[str, Any] = normalized["filters"]
    page: int = normalized["page"]
    page_size: int = normalized["page_size"]
    default_locale = str(site.default_locale)
    types = effective_types(normalized["types"], site=site, filters=filters)

    counts: dict[str, int] = {}
    slices: dict[str, list[Any]] = {}
    start = (page - 1) * page_size

    for kind in types:
        if kind == "content":
            rows = _content_rows(company, locale=locale, default_locale=default_locale, query=query)
            counts[kind] = len(rows)
            slices[kind] = [row["result"] for row in rows[start : start + page_size]]
            continue
        builder, renderer = _GROUP_BUILDERS[kind]
        queryset = builder(company, query=query, filters=filters)
        counts[kind] = queryset.count()
        slices[kind] = [
            renderer(row, locale=locale, default_locale=default_locale)
            for row in queryset[start : start + page_size]
        ]

    total = sum(counts.values())
    total_pages = max(
        1,
        max((math.ceil(value / page_size) for value in counts.values()), default=1),
    )
    if page > total_pages:
        raise _page_out_of_range(page, total_pages)

    groups = [
        {
            "type": kind,
            "count": counts[kind],
            "results": [_shape(row) for row in slices[kind]],
        }
        for kind in types
    ]

    applied = _public_filters(filters)
    base_query: dict[str, Any] = {
        "q": query,
        **{k: v for k, v in applied.items() if v not in ("", [])},
    }
    if normalized["types"]:
        base_query["types"] = ",".join(normalized["types"])
    base_query["page_size"] = page_size

    payload = {
        "query": query,
        "types": list(types),
        "filters": applied,
        "counts": {kind: counts.get(kind, 0) for kind in SEARCH_TYPES},
        "count": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next": (
            f"?{urlencode({**base_query, 'page': page + 1}, doseq=True)}"
            if page < total_pages
            else None
        ),
        "previous": (
            f"?{urlencode({**base_query, 'page': page - 1}, doseq=True)}" if page > 1 else None
        ),
        "groups": groups,
        "suggestions": _suggestions(groups),
    }
    # Танҳо метрика — ҳеҷ гоҳ худи матни ҷустуҷӯ (метавонад PII дошта бошад).
    log.info(
        "public_search",
        extra={
            "event": "public_search",
            "query_length": len(query),
            "types": list(types),
            "result_count": total,
        },
    )
    return payload
