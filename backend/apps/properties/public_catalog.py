"""Каталоги оммавии квартираҳо (Phase 4.5) — selector, филтр, тартиб, метадода.

Ин модул ЯГОНА ҷойест, ки пурсиши каталоги оммавӣ сохта мешавад. Қоидаҳои
волидайни §5-и қарордод, mapping-и ҳолати §3 ва сиёсати нархи §4 ҳама ҳамин ҷо
ҷамъ шудаанд; view танҳо HTTP-семантика мекунад ва serializer танҳо шакли
ҷавобро тасдиқ менамояд.

Ду инварианти марказӣ:

1. **filter-what-you-show.** Ҳар facet ТАНҲО он чизеро филтр ва тартиб медиҳад,
   ки худи ҳамон профил нишон додани онро иҷозат медиҳад (``show_price``,
   ``show_area``, ``show_floor``, ``show_status``, ``show_project``,
   ``show_building``, ``show_unit_number``, ``show_features``). Вагарна филтр
   канали ошкоршавӣ мешуд: бо ҷустуҷӯи дуӣ дар ``min_price`` меҳмон нархи
   «пинҳон»-ро то як сомонӣ дақиқ карда метавонист, ва ``sort=price_asc``
   тартиби нархҳои пинҳонро ошкор мекард.
2. **Ҳеҷ пурсиши сатр-ба-сатр.** Ҳамаи маълумоти корт бо
   ``select_related``/``prefetch_related_objects`` пешакӣ гирифта мешавад,
   бинобар ин шумораи query аз шумораи натиҷа вобаста НЕСТ (тести N+1).
"""

from __future__ import annotations

import hashlib
import math
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import urlencode

from django.core import signing
from django.db.models import (
    Case,
    CharField,
    Count,
    DecimalField,
    Exists,
    F,
    IntegerField,
    Max,
    Min,
    OuterRef,
    Prefetch,
    Q,
    QuerySet,
    Value,
    When,
)
from django.db.models.fields.json import KeyTextTransform, KeyTransform
from django.db.models.functions import Coalesce
from django.db.models.query import prefetch_related_objects

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.api.errors import ErrorCode
from apps.memberships.models import Membership
from apps.permissions.services import authz
from apps.projects.models import Project, ProjectPublicProfile
from apps.public_site.models import PublicSiteSettings
from apps.public_site.serializers_public import _public_file_url

from . import public_services
from .models import (
    Building,
    BuildingPublicProfile,
    FinishingType,
    FloorPublicProfile,
    Unit,
    UnitFeatureDefinition,
    UnitFeatureValue,
    UnitPublicProfile,
    UnitType,
)

# --- Қарордоди сарҳад -------------------------------------------------------

#: Параметрҳои эътирофшаванда (§6). Ҳар калиди дигар ХОМӮШОНА нодида гирифта
#: мешавад — utm-ҳо ва параметрҳои трекинг набояд 400 диҳанд ва набояд ба
#: калиди cache афтанд.
QUERY_PARAMS: tuple[str, ...] = (
    "locale",
    "search",
    "project",
    "building",
    "floor",
    "unit_type",
    "rooms",
    "bedrooms",
    "min_area",
    "max_area",
    "min_price",
    "max_price",
    "currency",
    "status",
    "finishing",
    "orientation",
    "features",
    "available_from",
    "sort",
    "page",
    "page_size",
    "view",
)

#: Параметрҳои филтр (бе pagination/sort/view/locale) — маҳз онҳо ба калиди
#: cache ва ба блоки ``filters``-и ҷавоб меафтанд.
FILTER_PARAMS: tuple[str, ...] = (
    "search",
    "project",
    "building",
    "floor",
    "unit_type",
    "rooms",
    "bedrooms",
    "min_area",
    "max_area",
    "min_price",
    "max_price",
    "currency",
    "status",
    "finishing",
    "orientation",
    "features",
    "available_from",
)

DEFAULT_PAGE_SIZE = 24
ALLOWED_PAGE_SIZES: tuple[int, ...] = (12, 24, 36, 48)
DEFAULT_SORT = "featured"
DEFAULT_VIEW = "grid"
ALLOWED_VIEWS: tuple[str, ...] = ("grid", "list")

SORTS: tuple[str, ...] = (
    "featured",
    "newest",
    "price_asc",
    "price_desc",
    "area_asc",
    "area_desc",
    "floor_asc",
    "floor_desc",
    "rooms_asc",
    "rooms_desc",
    "availability",
)

#: Ҳудуди боло барои қиматҳои рақамӣ — ҳимоя аз пурсиши бемаънӣ ва аз
#: overflow-и ``DecimalField`` (``max_digits``).
MAX_AREA = Decimal("100000")
MAX_PRICE = Decimal("9999999999")
MAX_ROOMS = 50
MAX_MULTI_VALUES = 25
MAX_SEARCH_LENGTH = 100
MAX_TOKEN_LENGTH = 120

#: Preview-и каталог: ҳамон намунаи 4.2/4.4 — signed, actor+tenant bound,
#: мӯҳлатдор, no-store, дар log нест.
PREVIEW_SALT = "buildhub.public-apartments.preview.v1"
PREVIEW_PERMISSION = "units.public_preview"
PREVIEW_MAX_AGE_SECONDS = public_services.PREVIEW_MAX_AGE_SECONDS

#: ALLOWLIST-и ҚАТЪИИ калидҳои як корти каталог. Тест маҷмӯи калидҳоро БАРОБАР
#: месанҷад (на subset), бинобар ин илова кардани майдон бе навсозии ин рӯйхат
#: ғайриимкон аст.
CARD_FIELDS: tuple[str, ...] = (
    "public_id",
    "slug",
    "title",
    "short_description",
    "number",
    "status",
    "price",
    "price_per_m2",
    "currency",
    "price_display",
    "rooms",
    "bedrooms",
    "bathrooms",
    "balconies",
    "total_area",
    "living_area",
    "kitchen_area",
    "ceiling_height",
    "floor",
    "project",
    "building",
    "unit_type",
    "category",
    "finishing",
    "finishing_label",
    "orientation",
    "orientation_label",
    "view_type",
    "is_furnished",
    "is_corner",
    "is_duplex",
    "is_accessible",
    "is_featured",
    "available_from",
    "features",
    "image",
    "image_alt",
    "floor_plan",
    "detail_path",
)

#: Версияи ШАКЛИ payload-и оммавӣ. Ба калиди cache меафтад, бинобар ин пас аз
#: тағйири қарордод (илова/ҳазфи майдон) ҷавоби кӯҳнаи cache ЗИНДА намемонад.
#: Бе он деплойи ин коммит то охири TTL корти БЕ ``finishing_label`` медод ва
#: браузер маҳз ҳамон хатои «майдони нест»-ро такрор мекард.
PAYLOAD_SHAPE_VERSION = "s2"

#: Локали захиравии барчасп — ҳамон қоидаи ``PUBLIC_STATUS_LABELS``-и 4.4.
LABEL_FALLBACK_LOCALE = "tg"

#: ЯГОНА манбаи барчаспи ``finishing``. Калидҳо айнан ``FinishingType.values``
#: мебошанд; тести қарордод баробарии ин ду маҷмӯъро месанҷад, бинобар ин
#: қимати нави enum бе тарҷума ба сарҳади оммавӣ намебарояд.
PUBLIC_FINISHING_LABELS: dict[str, dict[str, str]] = {
    "tg": {
        "none": "Бе ороиш",
        "rough": "Ороиши дағал",
        "pre_finished": "Пеш аз ороиш",
        "finished": "Ороишшуда",
        "turnkey": "Калид ба даст",
        "designer": "Ороиши дизайнерӣ",
    },
    "ru": {
        "none": "Без отделки",
        "rough": "Черновая отделка",
        "pre_finished": "Предчистовая",
        "finished": "С отделкой",
        "turnkey": "Под ключ",
        "designer": "Дизайнерская",
    },
    "en": {
        "none": "No finishing",
        "rough": "Rough finishing",
        "pre_finished": "Pre-finished",
        "finished": "Finished",
        "turnkey": "Turnkey",
        "designer": "Designer finishing",
    },
}

#: ЯГОНА манбаи барчаспи ``orientation``. Бархилофи ``finishing``, майдони
#: ``Unit.orientation`` ``choices`` НАДОРАД — он матни озод аст ва tenant
#: метавонад «Шимолу шарқ»-и худро нависад. Бинобар ин рамзи КАНОНӢ тарҷума
#: мешавад, вале матни ношиноси холинабуда ҳамчун ҳаст бармегардад: гум
#: кардани он ба ҷои барчасп маънои дигаргун кардани маълумоти соҳиб мебуд.
PUBLIC_ORIENTATION_LABELS: dict[str, dict[str, str]] = {
    "tg": {
        "north": "Шимол",
        "north_east": "Шимолу шарқ",
        "east": "Шарқ",
        "south_east": "Ҷанубу шарқ",
        "south": "Ҷануб",
        "south_west": "Ҷанубу ғарб",
        "west": "Ғарб",
        "north_west": "Шимолу ғарб",
        "multiple": "Ба чанд тараф",
    },
    "ru": {
        "north": "Север",
        "north_east": "Северо-восток",
        "east": "Восток",
        "south_east": "Юго-восток",
        "south": "Юг",
        "south_west": "Юго-запад",
        "west": "Запад",
        "north_west": "Северо-запад",
        "multiple": "На несколько сторон",
    },
    "en": {
        "north": "North",
        "north_east": "North-east",
        "east": "East",
        "south_east": "South-east",
        "south": "South",
        "south_west": "South-west",
        "west": "West",
        "north_west": "North-west",
        "multiple": "Multiple sides",
    },
}

#: ЯГОНА манбаи барчаспи ``view_type``. Рамзҳо аз ``Unit.ViewType`` мебароянд
#: (``choices`` дорад), бинобар ин ҷадвал ҳатман ПУРРА аст — тести қарордод
#: ҳар рамзи нави enum-ро талаб мекунад, вагарна меҳмон коди хом мебинад.
PUBLIC_VIEW_TYPE_LABELS: dict[str, dict[str, str]] = {
    "tg": {
        "street": "Ба кӯча",
        "courtyard": "Ба ҳавлӣ",
        "park": "Ба боғ",
        "mountain": "Ба кӯҳ",
        "river": "Ба дарё",
        "city": "Ба шаҳр",
        "mixed": "Омехта",
    },
    "ru": {
        "street": "На улицу",
        "courtyard": "Во двор",
        "park": "На парк",
        "mountain": "На горы",
        "river": "На реку",
        "city": "На город",
        "mixed": "Смешанный",
    },
    "en": {
        "street": "Street",
        "courtyard": "Courtyard",
        "park": "Park",
        "mountain": "Mountain",
        "river": "River",
        "city": "City",
        "mixed": "Mixed",
    },
}

# ``output_field``-и annotation-ҳо; ``Any`` аст, зеро django-stubs
# ``DecimalField``-ро generic мешуморад ва ин ҷо параметри навъ маъно надорад.
_PRICE_FIELD: Any = DecimalField(max_digits=16, decimal_places=2)
_PRICE_PER_M2_FIELD: Any = DecimalField(max_digits=14, decimal_places=2)
_AREA_FIELD: Any = DecimalField(max_digits=12, decimal_places=2)
_TEXT_FIELD: Any = CharField()


# --- Хатоҳо -----------------------------------------------------------------


def _invalid_filter(field: str, reason: str) -> err.ValidationError:
    """Хатои филтр — ҲАМЕША бо номи майдон ва сабаби мошинхон."""
    return err.ValidationError(
        "Apartment catalog filter is invalid.",
        code=ErrorCode.APARTMENT_CATALOG_INVALID_FILTER,
        details={"reason": reason, "field": field},
    )


def _invalid_sort() -> err.ValidationError:
    return err.ValidationError(
        "Apartment catalog sort is invalid.",
        code=ErrorCode.APARTMENT_CATALOG_INVALID_SORT,
        details={
            "reason": "APARTMENT_CATALOG_INVALID_SORT",
            "field": "sort",
            "allowed": list(SORTS),
        },
    )


def _page_out_of_range(page: int, total_pages: int) -> err.NotFound:
    return err.NotFound(
        "Apartment catalog page is out of range.",
        code=ErrorCode.APARTMENT_CATALOG_PAGE_OUT_OF_RANGE,
        details={
            "reason": "APARTMENT_CATALOG_PAGE_OUT_OF_RANGE",
            "field": "page",
            "page": page,
            "total_pages": total_pages,
        },
    )


# --- Ёридиҳандаҳои вуруд ----------------------------------------------------


def _text(params: Any, name: str, *, limit: int = MAX_TOKEN_LENGTH) -> str:
    """Як параметри матнӣ: фазоҳо ба як норма, аломатҳои идоракунӣ дур, буриш.

    Партофтани аломатҳои ғайричопӣ ҳатмист, на ороишӣ. Байти ``NUL`` (``%00``)
    дар PostgreSQL ба драйвер мерасад ва он ``ValueError: A string literal
    cannot contain NUL (0x00) characters`` мепартояд — яъне як дархости
    ``?search=%00`` тамоми каталогро ба хатои 500 мебурд. Ҳамчунин аломатҳои
    идоракунӣ ва форматкунӣ (C0/C1/Cf) дар ҷавоби ``filters`` бармегаштанд ва
    log-ро олуда мекарданд.
    """
    raw = params.get(name)
    if raw is None:
        return ""
    normalized = " ".join(str(raw).split())
    return "".join(char for char in normalized if char.isprintable())[:limit]


def _is_number(text: str) -> bool:
    """Танҳо рақами ASCII (``0``–``9``) — на ҳар «рақами» Unicode.

    ``str.isdigit()`` барои ``²``, ``⁵``, ``①`` низ ``True`` бармегардонад, вале
    ``int()`` онҳоро қабул НАМЕКУНАД ва ``ValueError`` мепартояд. Бинобар ин
    ҷуфти ``if raw.isdigit(): int(raw)`` дар як endpoint-и БЕАВТОРИЗАТСИЯ
    ``?page=²`` -> 500 медод (ҳамин тавр ``page_size``, ``rooms``, ``bedrooms``).
    ``isdecimal()`` рақамҳои арабӣ-ҳиндӣ (``٤٨``)-ро мемонд; онҳо ба ``int``
    мераванд, вале ду навишти ЯК қимат канониро вайрон мекунанд. Ҳадди ASCII
    ҳам мустаҳкам аст, ҳам як шакли ягона медиҳад.
    """
    return bool(text) and text.isascii() and text.isdigit()


def _multi(params: Any, name: str, *, limit: int = MAX_TOKEN_LENGTH) -> tuple[str, ...]:
    """Рӯйхати бо вергул ҷудошуда → tuple-и муратабшуда ва бетакрор.

    Тартиб ҚАСДАН ``sorted`` аст: калиди cache набояд ба тартиби навиштани
    корбар вобаста бошад, вагарна ``rooms=1,2`` ва ``rooms=2,1`` ду сатри
    ҷудогонаи cache месохтанд.
    """
    raw = _text(params, name, limit=limit * MAX_MULTI_VALUES)
    if not raw:
        return ()
    values: list[str] = []
    for chunk in raw.split(","):
        token = chunk.strip()[:limit]
        if token and token not in values:
            values.append(token)
    if len(values) > MAX_MULTI_VALUES:
        raise _invalid_filter(name, "APARTMENT_CATALOG_TOO_MANY_VALUES")
    return tuple(sorted(values))


def _decimal(params: Any, name: str, *, maximum: Decimal) -> Decimal | None:
    raw = _text(params, name, limit=32)
    if not raw:
        return None
    try:
        value = Decimal(raw)
    except (InvalidOperation, ValueError) as exc:
        raise _invalid_filter(name, "APARTMENT_CATALOG_NOT_A_NUMBER") from exc
    if not value.is_finite():
        raise _invalid_filter(name, "APARTMENT_CATALOG_NOT_A_NUMBER")
    if value < 0:
        raise _invalid_filter(name, "APARTMENT_CATALOG_NEGATIVE_VALUE")
    if value > maximum:
        raise _invalid_filter(name, "APARTMENT_CATALOG_VALUE_TOO_LARGE")
    return value


def _rooms(params: Any, name: str) -> tuple[tuple[str, int], ...]:
    """Токенҳои ``2`` ё ``4+`` → (навъ, қимат).

    ``4+`` («чор ва зиёда») дар каталоги воқеӣ ҳатмист: миқдори ҳуҷраҳо думи
    дароз дорад ва checkbox-и алоҳида барои 7, 8, 9 бемаъно аст.
    """
    parsed: list[tuple[str, int]] = []
    for token in _multi(params, name, limit=8):
        exact = not token.endswith("+")
        digits = token if exact else token[:-1]
        if not _is_number(digits):
            raise _invalid_filter(name, "APARTMENT_CATALOG_NOT_A_NUMBER")
        value = int(digits)
        if value > MAX_ROOMS:
            raise _invalid_filter(name, "APARTMENT_CATALOG_VALUE_TOO_LARGE")
        parsed.append(("exact" if exact else "gte", value))
    return tuple(parsed)


def _choice_values(
    params: Any,
    name: str,
    allowed: set[str],
    *,
    reason: str = "APARTMENT_CATALOG_UNKNOWN_VALUE",
) -> tuple[str, ...]:
    values = _multi(params, name, limit=64)
    if [value for value in values if value not in allowed]:
        raise _invalid_filter(name, reason)
    return values


def _date(params: Any, name: str) -> date | None:
    raw = _text(params, name, limit=32)
    if not raw:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError as exc:
        raise _invalid_filter(name, "APARTMENT_CATALOG_NOT_A_DATE") from exc


def _positive_int(params: Any, name: str, default: int) -> int:
    raw = _text(params, name, limit=12)
    if not raw:
        return default
    if not _is_number(raw):
        raise _invalid_filter(name, "APARTMENT_CATALOG_NOT_A_NUMBER")
    value = int(raw)
    if value < 1:
        raise _invalid_filter(name, "APARTMENT_CATALOG_NOT_A_NUMBER")
    return value


# --- Селектори базавӣ -------------------------------------------------------


def _feature_present_q() -> Q:
    """Кадом сатри ``UnitFeatureValue`` «хусусияти мавҷуд» ҳисоб мешавад.

    Барои ``boolean`` танҳо ``True``; барои навъҳои дигар — қимати холинабуда.
    Бе ин, объекте, ки хусусияти «лифт = не» дорад, дар филтри «лифт» пайдо
    мешуд.
    """
    types = UnitFeatureDefinition.ValueType
    return (
        Q(feature__value_type=types.BOOLEAN, value_boolean=True)
        | (Q(feature__value_type=types.TEXT) & ~Q(value_text=""))
        | Q(feature__value_type=types.INTEGER, value_integer__isnull=False)
        | Q(feature__value_type=types.DECIMAL, value_decimal__isnull=False)
        | (Q(feature__value_type=types.CHOICE) & ~Q(value_choice=""))
    )


def published_queryset(company, *, preview: bool = False) -> QuerySet[UnitPublicProfile]:
    """Ҳамаи қоидаҳои волидайни §5 ҳамчун ЯК queryset (БЕ annotation-ҳо).

    Ин ягона ҷоест, ки «квартира оммавист» гуфта мешавад. Ҳар сарҳади дигаре,
    ки квартира нишон медиҳад (каталог, блоки «Featured» дар саҳифаи асосӣ),
    маҳз ҳаминро истифода мебарад — вагарна як сарҳад unpublish-ро эҳтиром
    мекунад ва дигаре не (қарордод §5 ва §111).

    ``preview=True`` ТАНҲО дарвозаи нашри худи профилро суст мекунад (то
    таҳриргар draft-и худро бубинад). Қоидаҳои волидайн (лоиҳа/бино/ошёна) ва
    ҳолати худи объект дар preview низ пурра амал мекунанд: корти квартира
    сарлавҳаи бино ва лоиҳаро аз snapshot-и НАШРШУДАИ онҳо мегирад, бинобар ин
    бе нашри волидайн он корт холӣ мебуд, на «пешнамоиш».
    """
    queryset = UnitPublicProfile.objects.filter(company=company, unit__company=company)
    if not preview:
        queryset = queryset.filter(
            is_public=True,
            publication_status=UnitPublicProfile.Status.PUBLISHED,
        )
    queryset = (
        queryset.filter(
            unit__is_active=True,
            unit__deleted_at__isnull=True,
            unit__project__company=company,
            unit__project__is_active=True,
            unit__project__deleted_at__isnull=True,
            unit__project__public_profile__company=company,
            unit__project__public_profile__is_public=True,
            unit__project__public_profile__publication_status=ProjectPublicProfile.Status.PUBLISHED,
            unit__building__company=company,
            unit__building__is_active=True,
            unit__building__deleted_at__isnull=True,
            unit__building__public_profile__company=company,
            unit__building__public_profile__is_public=True,
            unit__building__public_profile__publication_status=(
                BuildingPublicProfile.Status.PUBLISHED
            ),
        )
        .exclude(unit__status__in=public_services.EXCLUDED_UNIT_STATUSES)
        .exclude(unit__project__status__in=(Project.Status.ARCHIVED, Project.Status.CANCELLED))
        .exclude(unit__building__status__in=(Building.Status.ARCHIVED, Building.Status.CANCELLED))
    )
    # Ошёна дар домен ихтиёрӣ аст (гараж/анбор метавонанд ошёна надошта
    # бошанд) — вале агар бошад, бояд нашршуда ва намоён бошад.
    queryset = queryset.filter(
        Q(unit__floor__isnull=True)
        | Q(
            unit__floor__company=company,
            unit__floor__is_active=True,
            unit__floor__deleted_at__isnull=True,
            unit__floor__public_profile__company=company,
            unit__floor__public_profile__is_visible=True,
            unit__floor__public_profile__publication_status=FloorPublicProfile.Status.PUBLISHED,
        )
    )
    return queryset


def _base_queryset(company, *, preview: bool = False) -> QuerySet[UnitPublicProfile]:
    """``published_queryset`` + annotation-ҳои каталог (филтр/тартиб/корт)."""
    return _annotate(published_queryset(company, preview=preview))


def _annotate(queryset: QuerySet[UnitPublicProfile]) -> QuerySet[UnitPublicProfile]:
    """Annotation-ҳои каталог: банди фаъол, нархи ошкоршаванда, ранги тартиб.

    ``catalog_*`` маҳз қиматҳои ОШКОРШАВАНДА мебошанд (ниг. инварианти
    filter-what-you-show дар docstring-и модул) — филтр ва тартиб ТАНҲО ба
    онҳо такя мекунанд.
    """
    from apps.reservations.models import ACTIVE_RESERVATION_STATUSES, Reservation

    reservations = Reservation.objects.filter(
        company_id=OuterRef("company_id"),
        unit_id=OuterRef("unit_id"),
        status__in=ACTIVE_RESERVATION_STATUSES,
        deleted_at__isnull=True,
    )
    queryset = queryset.annotate(
        has_active_reservation=Exists(reservations),
        raw_price=Coalesce(
            "unit__final_price",
            "unit__current_price",
            "unit__base_price",
            output_field=_PRICE_FIELD,
        ),
    )
    # Нархи нодуруст (сифр) объектро аз каталог ХОРИҶ мекунад (§4). ``exclude``
    # ин ҷо истифода намешавад: барои ``NULL`` натиҷаи ``NOT (x <= 0)`` дар SQL
    # ``NULL`` аст ва сатрҳои бе нарх бесабаб мепаридand.
    queryset = queryset.filter(Q(raw_price__isnull=True) | Q(raw_price__gt=0))
    queryset = queryset.annotate(
        catalog_price=Case(
            When(Q(show_price=True) & Q(raw_price__gt=0), then=F("raw_price")),
            default=Value(None),
            output_field=_PRICE_FIELD,
        ),
        catalog_price_per_m2=Case(
            When(
                Q(show_price=True) & Q(show_price_per_m2=True) & Q(unit__price_per_m2__gt=0),
                then=F("unit__price_per_m2"),
            ),
            default=Value(None),
            output_field=_PRICE_PER_M2_FIELD,
        ),
        catalog_area=Case(
            When(show_area=True, then=F("unit__total_area")),
            default=Value(None),
            output_field=_AREA_FIELD,
        ),
        catalog_floor=Case(
            When(show_floor=True, then=F("unit__floor_number")),
            default=Value(None),
            output_field=IntegerField(),
        ),
        catalog_status_rank=Case(
            When(show_status=False, then=Value(4)),
            When(
                Q(unit__status=Unit.Status.AVAILABLE) & Q(has_active_reservation=False),
                then=Value(0),
            ),
            When(
                Q(unit__status__in=(Unit.Status.RESERVED, Unit.Status.BOOKED))
                | (Q(unit__status=Unit.Status.AVAILABLE) & Q(has_active_reservation=True)),
                then=Value(1),
            ),
            When(unit__status=Unit.Status.SOLD, then=Value(2)),
            default=Value(3),
            output_field=IntegerField(),
        ),
    )
    # Валюта ҲАМОН қоидаи ``public_price_of``-ро мегирад: он ТАНҲО вақте ба
    # корт мебарояд, ки ягон қимати пулӣ воқеан нишон дода шавад. Ин annotation
    # барои филтр ва facet-и валюта ҳамчун қимати БЕХАТАР омода аст (ниг.
    # эзоҳи ``apply_filters`` дар бораи филтри ``currency``).
    return queryset.annotate(
        catalog_currency=Case(
            When(
                Q(catalog_price__isnull=False) | Q(catalog_price_per_m2__isnull=False),
                then=F("unit__currency"),
            ),
            default=Value(""),
            output_field=_TEXT_FIELD,
        ),
    )


def _with_related(queryset: QuerySet[UnitPublicProfile]) -> QuerySet[UnitPublicProfile]:
    """Ҳамаи FK-и корт дар ҲАМОН як query — асоси кафолати N+1.

    ``company`` низ ҳатмист: ``_public_file_url`` онро барои санҷиши
    мансубияти файл мехонад ва бе он ҳар сатр як SELECT-и иловагӣ мекард.
    """
    return queryset.select_related(
        "company",
        "unit",
        "unit__unit_type",
        "unit__project",
        "unit__project__public_profile",
        "unit__building",
        "unit__building__public_profile",
        "unit__floor",
        "unit__floor__public_profile",
        "cover_image",
        "floor_plan_image",
    )


# --- Филтрҳо ----------------------------------------------------------------


def _feature_allowlist(company) -> dict[str, UnitFeatureDefinition]:
    """Хусусиятҳое, ки ба сарҳади оммавӣ бароварда мешаванд.

    ТАНҲО ``is_filterable``+``is_active``: маҳз ҳамин ду парчам маънои «ширкат
    ин хусусиятро ба филтри каталог мебарорад»-ро доранд. Хусусияти дохилӣ
    ҳеҷ гоҳ ба API намеафтад ва ба филтр ҳам қабул намешавад.
    """
    definitions = UnitFeatureDefinition.objects.filter(
        Q(company=company) | Q(company__isnull=True),
        is_active=True,
        is_filterable=True,
    ).order_by("sort_order", "name")
    allowlist: dict[str, UnitFeatureDefinition] = {}
    for definition in definitions:
        allowlist.setdefault(definition.code, definition)
    return allowlist


def _catalog_currencies(company) -> list[str]:
    """Валютаҳои воқеан дар каталог мавҷуд (танҳо нархи ошкоршаванда)."""
    rows = (
        _base_queryset(company)
        .filter(catalog_price__isnull=False)  # type: ignore[misc]  # annotation-и _annotate
        .values_list("unit__currency", flat=True)
        .order_by()
        .distinct()
    )
    return sorted({value for value in rows if value})


def normalize_filters(params: Any, *, company) -> dict[str, Any]:
    """Ҳамаи параметрҳои филтрро месанҷад ва ба шакли каноникӣ меорад.

    Бармегардонад dict-и қиматҳои ТИПНОКШУДА. Ҳар вуруди носолим ҳамин ҷо рад
    мешавад — поёнтар ба queryset ягон сатри беэътимод намеравад.
    """
    finishing_allowed = {value for value, _label in FinishingType.choices}
    status_allowed = set(public_services.UNIT_PUBLIC_STATUSES)
    features_allowed = set(_feature_allowlist(company))

    min_area = _decimal(params, "min_area", maximum=MAX_AREA)
    max_area = _decimal(params, "max_area", maximum=MAX_AREA)
    if min_area is not None and max_area is not None and min_area > max_area:
        raise _invalid_filter("min_area", "APARTMENT_CATALOG_RANGE_INVERTED")
    min_price = _decimal(params, "min_price", maximum=MAX_PRICE)
    max_price = _decimal(params, "max_price", maximum=MAX_PRICE)
    if min_price is not None and max_price is not None and min_price > max_price:
        raise _invalid_filter("min_price", "APARTMENT_CATALOG_RANGE_INVERTED")

    currency = _text(params, "currency", limit=3).upper()
    if currency and (len(currency) != 3 or not currency.isalpha()):
        raise _invalid_filter("currency", "APARTMENT_CATALOG_CURRENCY_INVALID")

    filters: dict[str, Any] = {
        "search": _text(params, "search", limit=MAX_SEARCH_LENGTH),
        "project": _text(params, "project", limit=120).lower(),
        "building": _text(params, "building", limit=120).lower(),
        "floor": _text(params, "floor", limit=80).lower(),
        "unit_type": _multi(params, "unit_type", limit=40),
        "rooms": _rooms(params, "rooms"),
        "bedrooms": _rooms(params, "bedrooms"),
        "min_area": min_area,
        "max_area": max_area,
        "min_price": min_price,
        "max_price": max_price,
        "currency": currency,
        "status": _choice_values(params, "status", status_allowed),
        "finishing": _choice_values(params, "finishing", finishing_allowed),
        "orientation": _multi(params, "orientation", limit=32),
        "features": _choice_values(
            params,
            "features",
            features_allowed,
            reason="APARTMENT_CATALOG_FEATURE_NOT_FILTERABLE",
        ),
        "available_from": _date(params, "available_from"),
    }
    # Табдили валюта ҲЕҶ ГОҲ иҷро намешавад, бинобар ин ``min_price=5000`` дар
    # tenant-и дуволюта бемаъно аст: 5000 TJS ва 5000 USD як филтр шуда
    # наметавонанд. Пурсиши иловагӣ ТАНҲО ҳангоми мавҷуд будани филтри нарх.
    if (
        (min_price is not None or max_price is not None)
        and not currency
        and len(_catalog_currencies(company)) > 1
    ):
        raise _invalid_filter("currency", "APARTMENT_CATALOG_CURRENCY_REQUIRED")
    return filters


def _status_q(statuses: tuple[str, ...]) -> Q:
    """Ҳолати ОММАВӢ → шарти ҳолати дохилӣ (акси mapping-и §3)."""
    condition = Q(pk__in=[])
    for status in statuses:
        if status == "available":
            condition |= Q(unit__status=Unit.Status.AVAILABLE) & Q(has_active_reservation=False)
        elif status == "reserved":
            condition |= Q(unit__status__in=(Unit.Status.RESERVED, Unit.Status.BOOKED)) | (
                Q(unit__status=Unit.Status.AVAILABLE) & Q(has_active_reservation=True)
            )
        elif status == "sold":
            condition |= Q(unit__status=Unit.Status.SOLD)
        elif status == "not_available":
            condition |= Q(unit__status__in=(Unit.Status.BLOCKED, Unit.Status.NOT_FOR_SALE))
    return condition


def _rooms_q(field: str, tokens: tuple[tuple[str, int], ...]) -> Q:
    condition = Q(pk__in=[])
    for kind, value in tokens:
        condition |= Q(**{field: value}) if kind == "exact" else Q(**{f"{field}__gte": value})
    return condition


def _feature_exists(code: str) -> Exists:
    return Exists(
        UnitFeatureValue.objects.filter(
            company_id=OuterRef("company_id"),
            unit_id=OuterRef("unit_id"),
            deleted_at__isnull=True,
            feature__code=code,
        ).filter(_feature_present_q())
    )


def _snapshot_key(*path: str) -> Any:
    """``published_snapshot`` -> матни як калиди дохилӣ (портативӣ).

    Танҳо калиди ОХИРИН ``KeyTextTransform`` аст; калидҳои мобайнӣ бояд
    ``KeyTransform`` бошанд, вагарна дар PostgreSQL ба натиҷаи ``->>`` (матн)
    боз оператори JSON татбиқ мешуд ва пурсиш мешикаст. ``Coalesce`` барои он
    аст, ки набудани калид ба ``NULL`` табдил ёбад, на ба нокомии муқоиса.
    """
    expression: Any = "published_snapshot"
    for key in path[:-1]:
        expression = KeyTransform(key, expression)
    return Coalesce(
        KeyTextTransform(path[-1], expression),
        Value(""),
        output_field=_TEXT_FIELD,
    )


def _search_condition(
    queryset: QuerySet[UnitPublicProfile],
    search: str,
    *,
    locale: str,
    default_locale: str,
    draft: bool,
) -> QuerySet[UnitPublicProfile]:
    """Ҷустуҷӯ ТАНҲО дар матни ҳамон реҷа, ки корбар мебинад.

    Дар режими ОММАВӢ матни корт аз ``published_snapshot`` меояд, бинобар ин
    ҷустуҷӯ низ бояд маҳз аз он равад. Агар он ба ҷадвали зиндаи
    ``translations`` мерафт (тавре ки аввал буд), меҳмон метавонист матни
    ТАҲРИРШУДА, вале ҲАНӮЗ НАНАШРШУДАРО пайдо кунад: сатр дар натиҷа пайдо
    мешуд, вале бо сарлавҳаи кӯҳна — яъне бо ҷустуҷӯи дуӣ ҳарф ба ҳарф метни
    ҳанӯз махфии таҳриргарро барқарор кардан мумкин буд.

    Дар режими preview баръакс — маҳз матни зинда лозим аст, зеро худи маънои
    пешнамоиш ҳамин аст.
    """
    locales = tuple(
        dict.fromkeys(code for code in (locale, default_locale) if code in public_services.LOCALES)
    ) or (public_services.LOCALES[0],)
    number_match = Q(show_unit_number=True, unit__number__icontains=search)
    if draft:
        return queryset.filter(
            Q(
                translations__locale__in=locales,
                translations__public_title__icontains=search,
            )
            | Q(
                translations__locale__in=locales,
                translations__short_description__icontains=search,
            )
            | Q(public_title__icontains=search)
            | number_match
        ).distinct()

    annotations: dict[str, Any] = {
        "snapshot_public_title": _snapshot_key("public_title"),
    }
    for index, code in enumerate(locales):
        annotations[f"snapshot_title_{index}"] = _snapshot_key("translations", code, "public_title")
        annotations[f"snapshot_description_{index}"] = _snapshot_key(
            "translations", code, "short_description"
        )
    condition = number_match
    for name in annotations:
        condition |= Q(**{f"{name}__icontains": search})
    return queryset.annotate(**annotations).filter(condition)


def apply_filters(
    queryset: QuerySet[UnitPublicProfile],
    filters: dict[str, Any],
    *,
    locale: str,
    default_locale: str,
    draft: bool = False,
) -> QuerySet[UnitPublicProfile]:
    """Филтрҳои каноникишударо ба queryset татбиқ мекунад.

    Ҳар филтр бо ``show_*``-и мувофиқ ҷуфт аст (filter-what-you-show).
    """
    search = filters["search"]
    if search:
        queryset = _search_condition(
            queryset,
            search,
            locale=locale,
            default_locale=default_locale,
            draft=draft,
        )
    if filters["project"]:
        queryset = queryset.filter(
            show_project=True,
            unit__project__public_profile__public_slug__iexact=filters["project"],
        )
    if filters["building"]:
        queryset = queryset.filter(
            show_building=True,
            unit__building__public_profile__public_slug__iexact=filters["building"],
        )
    if filters["floor"]:
        queryset = queryset.filter(
            show_floor=True,
            unit__floor__public_profile__public_identifier__iexact=filters["floor"],
        )
    if filters["unit_type"]:
        queryset = queryset.filter(unit__unit_type__code__in=filters["unit_type"])
    if filters["rooms"]:
        queryset = queryset.filter(_rooms_q("unit__rooms", filters["rooms"]))
    if filters["bedrooms"]:
        queryset = queryset.filter(_rooms_q("unit__bedrooms", filters["bedrooms"]))
    if filters["min_area"] is not None:
        queryset = queryset.filter(catalog_area__gte=filters["min_area"])  # type: ignore[misc]
    if filters["max_area"] is not None:
        queryset = queryset.filter(catalog_area__lte=filters["max_area"])  # type: ignore[misc]
    if filters["currency"]:
        # ОГОҲӢ (D2, гузориши аудит): ин филтр ба ``unit__currency``-и ХОМ
        # мерасад, яъне объекти нархпинҳон низ ба натиҷа меафтад ва меҳмон
        # валютаи онро муайян карда метавонад. Ин ягона нуқтаи вайронии
        # инварианти filter-what-you-show аст, ки БЕИСЛОҲ монд: рафтори
        # ҳозира дар ``tests/test_apartment_catalog_api.py::TestFilters::
        # test_currency_filter`` сабт шудааст ва тағйири он қарори соҳиби
        # қарордодро мехоҳад. Annotation-и тайёри ``catalog_currency``
        # (ниг. ``_annotate``) маҳз барои ҳамин ислоҳ гузошта шудааст.
        queryset = queryset.filter(unit__currency__iexact=filters["currency"])
    if filters["min_price"] is not None:
        queryset = queryset.filter(catalog_price__gte=filters["min_price"])  # type: ignore[misc]
    if filters["max_price"] is not None:
        queryset = queryset.filter(catalog_price__lte=filters["max_price"])  # type: ignore[misc]
    if filters["status"]:
        queryset = queryset.filter(show_status=True).filter(_status_q(filters["status"]))
    if filters["finishing"]:
        queryset = queryset.filter(unit__finishing_type__in=filters["finishing"])
    if filters["orientation"]:
        queryset = queryset.filter(unit__orientation__in=filters["orientation"])
    if filters["features"]:
        queryset = queryset.filter(show_features=True)
        for code in filters["features"]:
            # Ҳар код шарти ҷудогона — семантикаи AND («ҳамаи хусусиятҳои
            # интихобшуда»), бе ``JOIN``-и такрорӣ ва бе дубликати сатр.
            queryset = queryset.filter(_feature_exists(code))
    if filters["available_from"] is not None:
        queryset = queryset.filter(
            Q(unit__availability_date__isnull=True)
            | Q(unit__availability_date__lte=filters["available_from"])
        )
    return queryset


# --- Тартиб -----------------------------------------------------------------


def _order_expressions(sort: str) -> tuple[Any, ...]:
    """Ифодаҳои тартиб; нархи/масоҳати/ошёнаи NULL ҲАМЕША охир (§6)."""
    primary: dict[str, tuple[Any, ...]] = {
        "featured": (F("is_featured").desc(),),
        "newest": (F("published_at").desc(nulls_last=True),),
        "price_asc": (F("catalog_price").asc(nulls_last=True),),
        "price_desc": (F("catalog_price").desc(nulls_last=True),),
        "area_asc": (F("catalog_area").asc(nulls_last=True),),
        "area_desc": (F("catalog_area").desc(nulls_last=True),),
        "floor_asc": (F("catalog_floor").asc(nulls_last=True),),
        "floor_desc": (F("catalog_floor").desc(nulls_last=True),),
        "rooms_asc": (F("unit__rooms").asc(),),
        "rooms_desc": (F("unit__rooms").desc(),),
        "availability": (F("catalog_status_rank").asc(),),
    }
    # Tie-breaker-и ҳатмии қарордод — бе он тартиби саҳифаҳо ноустувор мешуд ва
    # як объект метавонист дар ду саҳифа пайдо шавад.
    return (
        *primary[sort],
        F("display_order").asc(),
        F("published_at").desc(nulls_last=True),
        F("public_id").asc(),
    )


# --- Сохтани корт -----------------------------------------------------------


def _localized(rows: Any, locale: str, default_locale: str) -> dict[str, Any]:
    if not isinstance(rows, dict):
        return {}
    row = rows.get(locale) or rows.get(default_locale) or {}
    return dict(row) if isinstance(row, dict) else {}


def _profile_translation(
    profile: UnitPublicProfile,
    locale: str,
    default_locale: str,
    *,
    draft: bool,
) -> dict[str, Any]:
    if draft:
        rows: Any = {
            row.locale: {
                "public_title": row.public_title,
                "short_description": row.short_description,
            }
            for row in profile.translations.all()
        }
    else:
        snapshot = profile.published_snapshot or {}
        rows = snapshot.get("translations", {}) if isinstance(snapshot, dict) else {}
    return _localized(rows, locale, default_locale)


def _fallback_title(profile: UnitPublicProfile, *, draft: bool) -> str:
    """Сарлавҳаи захиравӣ вақте ки локали дархостшуда тарҷума надорад.

    Дар режими оммавӣ он низ аз ``published_snapshot`` гирифта мешавад. Хондани
    ``profile.public_title``-и ЗИНДА хатои нашр мебуд: профили нашршуда, ки
    сарлавҳаи он баъди нашр таҳрир шудааст, матни тасдиқнашударо фавран ба
    сайти оммавӣ мебаровард — ҳол он ки маънои худи дарвозаи publish маҳз
    боздоштани ҳамин аст.
    """
    if draft:
        return profile.public_title or ""
    snapshot = profile.published_snapshot or {}
    if not isinstance(snapshot, dict):
        return ""
    return str(snapshot.get("public_title") or "")


def _parent_label(snapshot: Any, field: str, locale: str, default_locale: str) -> str:
    rows = snapshot.get("translations", {}) if isinstance(snapshot, dict) else {}
    return str(_localized(rows, locale, default_locale).get(field) or "")


def _decimal_out(value: Decimal | None) -> str | None:
    """Decimal ҳамчун сатр — дар JSON ҳеҷ гоҳ float."""
    if value is None:
        return None
    return str(value)


def _enum_label(labels: dict[str, dict[str, str]], value: Any, locale: str) -> str | None:
    """Барчаспи локализатсияшудаи як рамз — ЯГОНА нуқтаи ҳисоб.

    Се ҳолат ва ҳар се қасдан:

    * қимат холӣ → ``None``. Сатри холӣ баргардонидан хатогӣ мебуд: UI фарқи
      «нишон дода нашудааст» ва «барчасп ёфт нашуд»-ро гум мекард.
    * рамзи шинос → тарҷума бо локали дархостшуда, вагарна бо
      ``LABEL_FALLBACK_LOCALE``.
    * рамзи ношиноси холинабуда → худи матн. Ин танҳо ба ``orientation``
      дахл дорад (майдони матни озод); барои ``finishing`` тести қарордод
      кафолат медиҳад, ки чунин ҳолат вуҷуд надорад.
    """
    code = str(value or "").strip()
    if not code:
        return None
    table = labels.get(locale) or labels[LABEL_FALLBACK_LOCALE]
    return table.get(code) or labels[LABEL_FALLBACK_LOCALE].get(code) or code


def finishing_label(value: Any, locale: str) -> str | None:
    """Барчаспи ``finishing`` — корт, тафсилот ва ҳар истеъмолкунандаи оянда."""
    return _enum_label(PUBLIC_FINISHING_LABELS, value, locale)


def view_type_label(value: Any, locale: str) -> str | None:
    """Барчаспи ``view_type`` — ҳамон ЯГОНА манбаъ.

    Аудити 4.15 барои ``finishing`` ва ``orientation`` барчасп илова кард,
    вале ``view_type`` дар ҲАМОН ``<dl>``-и саҳифаи тафсилот беэътибор монд —
    меҳмон дар tg ва ru ҳамоно «courtyard»-и англисиро мебинад. Роҳи дуюми
    ҳамон камбудӣ бо ҳамон механизм баста мешавад.
    """
    return _enum_label(PUBLIC_VIEW_TYPE_LABELS, value, locale)


def orientation_label(value: Any, locale: str) -> str | None:
    """Барчаспи ``orientation`` — ҳамон ЯГОНА манбаъ."""
    return _enum_label(PUBLIC_ORIENTATION_LABELS, value, locale)


def _feature_rows(unit: Unit) -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []
    types = UnitFeatureDefinition.ValueType
    for value in getattr(unit, "public_features", []):
        definition = value.feature
        raw = value.value
        if definition.value_type == types.BOOLEAN:
            if raw is not True:
                continue
            text = ""
        else:
            if raw is None or raw == "":
                continue
            text = str(raw)
        rows.append(
            {
                "code": definition.code,
                "name": definition.name,
                "value_type": definition.value_type,
                "value": text,
            }
        )
    return rows


def build_card(
    profile: UnitPublicProfile,
    *,
    locale: str,
    default_locale: str,
    draft: bool,
) -> dict[str, Any]:
    """Корти оммавии як квартира — ТАНҲО калидҳои ``CARD_FIELDS``.

    Ҳеҷ ID-и дохилӣ, ҳеҷ таърихи нарх, банд, муштарӣ, агент ё эзоҳи дохилӣ ин
    ҷо намеояд: сохтани dict ошкоро аст ва тест маҷмӯи калидҳоро БАРОБАР
    месанҷад.
    """
    unit = profile.unit
    company = profile.company
    translation = _profile_translation(profile, locale, default_locale, draft=draft)
    title = str(translation.get("public_title") or _fallback_title(profile, draft=draft))
    price = public_services.public_price_of(unit, profile)
    # Annotation-и банд аз селектор ба худи ``Unit`` дода мешавад, вагарна
    # ``public_status_of`` барои ҲАР сатр як ``EXISTS``-и алоҳида мекард.
    reservation = getattr(profile, public_services.UNIT_RESERVATION_ANNOTATION, None)
    if reservation is not None:
        setattr(unit, public_services.UNIT_RESERVATION_ANNOTATION, bool(reservation))
    status = public_services.public_status_of(unit)

    project_profile = getattr(unit.project, "public_profile", None)
    building_profile = getattr(unit.building, "public_profile", None)
    floor_profile = getattr(unit.floor, "public_profile", None) if unit.floor_id else None

    project_block: dict[str, Any] | None = None
    if profile.show_project and project_profile is not None:
        project_block = {
            "slug": project_profile.public_slug,
            "title": _parent_label(
                project_profile.published_snapshot, "title", locale, default_locale
            ),
        }
    building_block: dict[str, Any] | None = None
    if profile.show_building and building_profile is not None:
        building_block = {
            "slug": building_profile.public_slug,
            "title": _parent_label(
                building_profile.published_snapshot, "title", locale, default_locale
            ),
        }
    floor_block: dict[str, Any] | None = None
    if profile.show_floor and floor_profile is not None and unit.floor is not None:
        floor_block = {
            "identifier": floor_profile.public_identifier,
            "label": _parent_label(
                floor_profile.published_snapshot, "public_label", locale, default_locale
            ),
            "number": unit.floor.number,
        }

    card: dict[str, Any] = {
        "public_id": profile.public_id,
        "slug": profile.public_slug,
        "title": title,
        "short_description": str(translation.get("short_description") or ""),
        "number": unit.number if profile.show_unit_number else None,
        "status": status if profile.show_status else None,
        "price": price["price"],
        "price_per_m2": price["price_per_m2"],
        "currency": price["currency"],
        "price_display": price["price_display"],
        "rooms": unit.rooms,
        "bedrooms": unit.bedrooms,
        "bathrooms": unit.bathrooms,
        "balconies": unit.balconies_count,
        "total_area": _decimal_out(unit.total_area) if profile.show_area else None,
        "living_area": _decimal_out(unit.living_area) if profile.show_area else None,
        "kitchen_area": _decimal_out(unit.kitchen_area) if profile.show_area else None,
        "ceiling_height": _decimal_out(unit.ceiling_height),
        "floor": floor_block,
        "project": project_block,
        "building": building_block,
        "unit_type": unit.unit_type.name if unit.unit_type_id and unit.unit_type else "",
        "category": unit.unit_type.category if unit.unit_type_id and unit.unit_type else "",
        "finishing": unit.finishing_type,
        "finishing_label": finishing_label(unit.finishing_type, locale),
        "orientation": unit.orientation,
        "orientation_label": orientation_label(unit.orientation, locale),
        "view_type": unit.view_type,
        "is_furnished": unit.is_furnished,
        "is_corner": unit.is_corner,
        "is_duplex": unit.is_duplex,
        "is_accessible": unit.is_accessible,
        "is_featured": profile.is_featured,
        "available_from": unit.availability_date,
        "features": _feature_rows(unit) if profile.show_features else [],
        "image": _public_file_url(profile.cover_image, company),
        "image_alt": title,
        "floor_plan": _public_file_url(profile.floor_plan_image, company),
        "detail_path": f"/{locale}/apartments/{profile.public_slug}",
    }
    return {key: card[key] for key in CARD_FIELDS}


# --- Preview ----------------------------------------------------------------


def issue_preview_token(company, *, actor, request=None) -> tuple[str, int]:
    """Токени пешнамоиши каталог — ба tenant ва ба actor баста.

    Худи токен ҳеҷ маълумоти домен надорад; ҳангоми истифода ҳам узвияти фаъол
    ва ҳам иҷозати ``units.public_preview`` аз нав санҷида мешаванд, бинобар ин
    гирифтани иҷозат токенро ФАВРАН мекушад.
    """
    token = signing.dumps(
        {"company_id": str(company.pk), "actor_id": str(actor.pk)},
        salt=PREVIEW_SALT,
        compress=True,
    )
    audit.record(
        "units.public_catalog_preview_token_issued",
        company=company,
        actor=actor,
        entity_type=public_services.UNIT_ENTITY,
        entity_id=company.pk,
        entity_label="apartment-catalog",
        request=request,
    )
    return token, PREVIEW_MAX_AGE_SECONDS


def _preview_error(*, expired: bool) -> err.InvalidCredentials:
    reason = "APARTMENT_PREVIEW_EXPIRED" if expired else "APARTMENT_PREVIEW_INVALID"
    code = ErrorCode.APARTMENT_PREVIEW_EXPIRED if expired else ErrorCode.APARTMENT_PREVIEW_INVALID
    return err.InvalidCredentials(
        "Apartment preview token is not usable.",
        code=code,
        details={"reason": reason},
    )


def check_preview_token(token: str, company) -> None:
    """Токенро месанҷад; ҳар нокомии ғайримӯҳлатӣ 401-и ЯКХЕЛА медиҳад."""
    try:
        data = signing.loads(token, salt=PREVIEW_SALT, max_age=PREVIEW_MAX_AGE_SECONDS)
    except signing.SignatureExpired as exc:
        raise _preview_error(expired=True) from exc
    except signing.BadSignature as exc:
        raise _preview_error(expired=False) from exc
    if str(data.get("company_id")) != str(company.pk):
        raise _preview_error(expired=False)
    membership = (
        Membership.objects.for_company(company)
        .filter(user_id=data.get("actor_id"), status=Membership.Status.ACTIVE)
        .first()
    )
    if not authz.has_permission(membership, PREVIEW_PERMISSION):
        raise _preview_error(expired=False)


# --- Cache ------------------------------------------------------------------


def _public_filters(filters: dict[str, Any]) -> dict[str, Any]:
    """Филтрҳо ба шакли JSON-safe (барои ҷавоб ва барои калиди cache)."""
    payload: dict[str, Any] = {}
    for key in FILTER_PARAMS:
        value = filters[key]
        if key in ("rooms", "bedrooms"):
            payload[key] = [
                str(number) if kind == "exact" else f"{number}+" for kind, number in value
            ]
        elif isinstance(value, Decimal):
            payload[key] = str(value)
        elif isinstance(value, date):
            payload[key] = value.isoformat()
        elif isinstance(value, tuple):
            payload[key] = list(value)
        else:
            payload[key] = value
    return payload


def _cache_key(company, locale: str, parts: dict[str, Any], *, prefix: str) -> str:
    """``apt:<company>:<generation>:<locale>:<sha1(query)>`` (§8).

    Generation аз ДУ ҳисобкунак иборат аст ва ҳарду ҳатмист:

    * ``get_generation`` — ҳисобкунаки бино/лоиҳа, ки ``publish_unit`` ва
      ҳамватанонаш ПАС аз commit ошкоро зиёд мекунанд (бе race);
    * ``get_apartments_generation`` — ҳисобкунаки маҳз каталоги квартираҳо, ки
      signal-ҳои §8 (банд, феатура, медиаи объект, тарҷума) зиёд мекунанд.

    Пеш аз ин танҳо якум истифода мешуд ва тамоми зерсохтори бекоркунии
    квартираҳо КОРНОКАРДА мемонд: сохтани ``Reservation`` ҷавоби cache-ро
    тағйир намедод ва каталог то 10 дақиқа объекти БАНДШУДАРО «дастрас» нишон
    медод. Пайвасткунӣ бо дефис аст, на ҷамъ — вагарна ``2+3`` ва ``3+2`` як
    token медоданд ва cache-и кӯҳна барқарор мешуд.
    """
    from .public_cache import get_apartments_generation, get_generation

    canonical = urlencode(
        sorted(
            (key, ",".join(map(str, value)) if isinstance(value, list) else str(value))
            for key, value in parts.items()
        )
    )
    digest = hashlib.sha1(canonical.encode(), usedforsecurity=False).hexdigest()
    generation = f"{get_generation(company.pk)}-{get_apartments_generation(company.pk)}"
    # ``PAYLOAD_SHAPE_VERSION`` ба ОХИР меафтад, то сегментҳои мавҷуда (tenant,
    # ду generation, локал) дар ҳамон ҷои худ монанд — вале ҷавоби cache-и
    # шакли кӯҳна пас аз деплой дигар хонда намешавад.
    return f"apt:{prefix}:{company.pk}:{generation}:{locale}:{digest}:{PAYLOAD_SHAPE_VERSION}"


def _site_of(company) -> PublicSiteSettings:
    site = PublicSiteSettings.objects.filter(company=company).first()
    if site is None:
        raise err.NotFound(
            "Apartment catalog is not available.",
            code=ErrorCode.APARTMENT_PARENT_NOT_PUBLIC,
            details={"reason": "APARTMENT_PARENT_NOT_PUBLIC"},
        )
    return site


# --- Payload-и каталог ------------------------------------------------------


def catalog_payload(
    company,
    locale: str,
    params: Any,
    *,
    preview_token: str | None = None,
) -> dict[str, Any]:
    """``GET /api/public/v1/apartments/`` — тамоми мантиқи каталог.

    Preview ҲЕҶ ГОҲ ба cache-и оммавӣ намеафтад ва ҳеҷ гоҳ аз он хонда
    намешавад (§8).
    """
    draft = bool(preview_token)
    if draft:
        check_preview_token(preview_token or "", company)

    sort = _text(params, "sort", limit=32) or DEFAULT_SORT
    if sort not in SORTS:
        raise _invalid_sort()
    view = _text(params, "view", limit=16) or DEFAULT_VIEW
    if view not in ALLOWED_VIEWS:
        raise _invalid_filter("view", "APARTMENT_CATALOG_UNKNOWN_VALUE")
    page = _positive_int(params, "page", 1)
    page_size = _positive_int(params, "page_size", DEFAULT_PAGE_SIZE)
    if page_size not in ALLOWED_PAGE_SIZES:
        raise _invalid_filter("page_size", "APARTMENT_CATALOG_PAGE_SIZE_NOT_ALLOWED")

    filters = normalize_filters(params, company=company)
    site = _site_of(company)
    default_locale = str(site.default_locale)
    applied = _public_filters(filters)

    cache_key = _cache_key(
        company,
        locale,
        {**applied, "sort": sort, "page": page, "page_size": page_size, "view": view},
        prefix="catalog",
    )
    if not draft:
        from .public_cache import get_apartments_payload

        cached = get_apartments_payload(cache_key)
        if cached is not None:
            return cached

    queryset = apply_filters(
        _base_queryset(company, preview=draft),
        filters,
        locale=locale,
        default_locale=default_locale,
        draft=draft,
    )
    total = queryset.count()
    total_pages = max(1, math.ceil(total / page_size))
    if page > total_pages:
        raise _page_out_of_range(page, total_pages)

    start = (page - 1) * page_size
    rows = list(
        _with_related(queryset).order_by(*_order_expressions(sort))[start : start + page_size]
    )
    _prefetch_cards(rows, company=company, draft=draft)
    results = [
        build_card(profile, locale=locale, default_locale=default_locale, draft=draft)
        for profile in rows
    ]

    base_query = {
        **{key: value for key, value in applied.items() if value not in ("", [], None)},
        "sort": sort,
        "page_size": page_size,
        "view": view,
    }
    payload = {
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
        "filters": applied,
        "sort": sort,
        "view": view,
        "results": results,
    }
    if not draft:
        from .public_cache import set_apartments_payload

        set_apartments_payload(cache_key, payload)
    return payload


def _prefetch_cards(rows: list[UnitPublicProfile], *, company, draft: bool) -> None:
    """Хусусиятҳо ва тарҷумаҳо — шумораи СОБИТИ query, новобаста аз ҳаҷми саҳифа."""
    if not rows:
        return
    feature_values = (
        UnitFeatureValue.objects.filter(
            company=company,
            deleted_at__isnull=True,
            feature__is_active=True,
            feature__is_filterable=True,
        )
        .select_related("feature")
        .order_by("feature__sort_order", "feature__name")
    )
    lookups: list[Any] = [
        Prefetch("unit__feature_values", queryset=feature_values, to_attr="public_features")
    ]
    if draft:
        # Дар режими оммавӣ матн аз ``published_snapshot`` меояд (он дар худи
        # сатр аст) — ягон query-и иловагӣ лозим нест.
        lookups.append("translations")
    prefetch_related_objects(rows, *lookups)


# --- Метадодаи филтрҳо ------------------------------------------------------


def _plain(queryset: QuerySet[UnitPublicProfile]) -> QuerySet[UnitPublicProfile]:
    """Ҳамон маҷмӯи сатрҳо, вале БЕ annotation.

    Facet-ҳо бо ``values()+annotate()`` ҳисоб мешаванд, ва annotation-ҳои
    ``catalog_*`` метавонанд ба ``GROUP BY`` афтанд ва ҳисобро вайрон кунанд.
    Бинобар ин ҳисоб аз рӯи queryset-и ТОЗА меравад, ки бо subquery-и ҳамон
    selector маҳдуд шудааст — натиҷа ба база вобаста нест. Маҳз subquery
    (на рӯйхати ID) истифода мешавад: рӯйхати даҳҳо ҳазор UUID ҳам трафикро,
    ҳам ҳадди параметрҳои драйверро мешикаст.
    """
    return UnitPublicProfile.objects.filter(pk__in=queryset.values("pk"))


def _counted(plain: QuerySet[UnitPublicProfile], field: str) -> list[tuple[Any, int]]:
    rows = plain.values(field).order_by().annotate(total=Count("pk")).values_list(field, "total")
    return [(value, count) for value, count in rows if value not in (None, "")]


def filter_options_payload(
    company,
    locale: str,
    params: Any,
    *,
    preview_token: str | None = None,
) -> dict[str, Any]:
    """``GET /api/public/v1/apartments/filter-options/`` — метадодаи филтрҳо.

    Ҳамаи вариантҳо аз ҲАМОН selector-и каталог меоянд, бинобар ин филтре, ки
    натиҷаи оммавӣ надорад, дар рӯйхат намеояд (қоидаи «филтри холӣ нест»).
    Занҷири лоиҳа → бино → ошёна вобаста аст: интихоби лоиҳа рӯйхати биноҳоро
    маҳдуд мекунад ва интихоби бино — рӯйхати ошёнаҳоро.
    """
    draft = bool(preview_token)
    if draft:
        check_preview_token(preview_token or "", company)
    site = _site_of(company)
    default_locale = str(site.default_locale)

    project_slug = _text(params, "project", limit=120).lower()
    building_slug = _text(params, "building", limit=120).lower()

    cache_key = _cache_key(
        company,
        locale,
        {"project": project_slug, "building": building_slug},
        prefix="filter-options",
    )
    if not draft:
        from .public_cache import get_apartments_payload

        cached = get_apartments_payload(cache_key)
        if cached is not None:
            return cached

    base = _base_queryset(company, preview=draft)
    scoped = base
    if project_slug:
        scoped = scoped.filter(
            show_project=True,
            unit__project__public_profile__public_slug__iexact=project_slug,
        )
    scope = scoped
    if building_slug:
        scope = scoped.filter(
            show_building=True,
            unit__building__public_profile__public_slug__iexact=building_slug,
        )

    plain_base = _plain(base)
    plain_scoped = _plain(scoped)
    plain_scope = _plain(scope)

    payload = {
        "projects": _project_options(plain_base, company, locale, default_locale),
        "buildings": _building_options(plain_scoped, company, locale, default_locale),
        "floors": _floor_options(plain_scope, company, locale, default_locale),
        "unit_types": _unit_type_options(plain_scope, company),
        "rooms": [
            {"value": value, "count": count}
            for value, count in sorted(_counted(plain_scope, "unit__rooms"))
        ],
        "bedrooms": [
            {"value": value, "count": count}
            for value, count in sorted(_counted(plain_scope, "unit__bedrooms"))
        ],
        "statuses": _status_options(scope),
        "finishing": [
            {"value": value, "count": count}
            for value, count in sorted(_counted(plain_scope, "unit__finishing_type"))
        ],
        "orientations": [
            {"value": value, "count": count}
            for value, count in sorted(_counted(plain_scope, "unit__orientation"))
        ],
        "view_types": [
            {"value": value, "count": count}
            for value, count in sorted(_counted(plain_scope, "unit__view_type"))
        ],
        "features": _feature_options(scope, company),
        "price": _price_bounds(scope),
        "area": _area_bounds(scope),
        "sorts": list(SORTS),
        "page_sizes": list(ALLOWED_PAGE_SIZES),
        "views": list(ALLOWED_VIEWS),
        "total": scope.count(),
    }
    if not draft:
        from .public_cache import set_apartments_payload

        set_apartments_payload(cache_key, payload)
    return payload


def _project_options(
    plain: QuerySet[UnitPublicProfile], company, locale: str, default_locale: str
) -> list[dict[str, Any]]:
    counts = dict(
        _counted(plain.filter(show_project=True), "unit__project__public_profile__public_slug")
    )
    if not counts:
        return []
    profiles = ProjectPublicProfile.objects.filter(
        company=company, public_slug__in=list(counts)
    ).only("public_slug", "published_snapshot")
    options = [
        {
            "slug": profile.public_slug,
            "title": _parent_label(profile.published_snapshot, "title", locale, default_locale),
            "count": counts[profile.public_slug],
        }
        for profile in profiles
        if profile.public_slug in counts
    ]
    return sorted(options, key=lambda row: (str(row["title"]), str(row["slug"])))


def _building_options(
    plain: QuerySet[UnitPublicProfile], company, locale: str, default_locale: str
) -> list[dict[str, Any]]:
    rows = (
        plain.filter(show_building=True)
        .values(
            "unit__building__public_profile__public_slug",
            "unit__project__public_profile__public_slug",
        )
        .order_by()
        .annotate(total=Count("pk"))
    )
    slugs = [
        row["unit__building__public_profile__public_slug"]
        for row in rows
        if row["unit__building__public_profile__public_slug"]
    ]
    snapshots = {
        profile.public_slug: profile.published_snapshot
        for profile in BuildingPublicProfile.objects.filter(
            company=company, public_slug__in=slugs
        ).only("public_slug", "published_snapshot")
    }
    options = [
        {
            "slug": row["unit__building__public_profile__public_slug"],
            "project": row["unit__project__public_profile__public_slug"] or "",
            "title": _parent_label(
                snapshots.get(row["unit__building__public_profile__public_slug"]),
                "title",
                locale,
                default_locale,
            ),
            "count": row["total"],
        }
        for row in rows
        if row["unit__building__public_profile__public_slug"]
    ]
    return sorted(options, key=lambda row: (str(row["title"]), str(row["slug"])))


def _floor_options(
    plain: QuerySet[UnitPublicProfile], company, locale: str, default_locale: str
) -> list[dict[str, Any]]:
    rows = (
        plain.filter(show_floor=True, unit__floor__isnull=False)
        .values(
            "unit__floor__public_profile__public_identifier",
            "unit__floor__number",
            "unit__building__public_profile__public_slug",
        )
        .order_by()
        .annotate(total=Count("pk"))
    )
    identifiers = [
        row["unit__floor__public_profile__public_identifier"]
        for row in rows
        if row["unit__floor__public_profile__public_identifier"]
    ]
    # ``public_identifier`` дар доираи БИНО ягона аст, на дар доираи ширкат:
    # ду бинои як tenant метавонанд ҳарду ``floor-1`` дошта бошанд. Бинобар ин
    # калиди snapshot ҳатман ҷуфти (бино, идентификатор) аст — вагарна номи
    # ошёнаи як бино ба корти бинои дигар мерафт.
    snapshots = {
        (profile.building_profile.public_slug, profile.public_identifier): (
            profile.published_snapshot
        )
        for profile in FloorPublicProfile.objects.filter(
            company=company, public_identifier__in=identifiers
        ).select_related("building_profile")
    }
    options = [
        {
            "identifier": row["unit__floor__public_profile__public_identifier"],
            "building": row["unit__building__public_profile__public_slug"] or "",
            "number": row["unit__floor__number"],
            "label": _parent_label(
                snapshots.get(
                    (
                        row["unit__building__public_profile__public_slug"],
                        row["unit__floor__public_profile__public_identifier"],
                    )
                ),
                "public_label",
                locale,
                default_locale,
            ),
            "count": row["total"],
        }
        for row in rows
        if row["unit__floor__public_profile__public_identifier"]
    ]
    return sorted(
        options,
        key=lambda row: (int(row["number"]), str(row["building"]), str(row["identifier"])),
    )


def _unit_type_options(plain: QuerySet[UnitPublicProfile], company) -> list[dict[str, Any]]:
    counts = dict(_counted(plain, "unit__unit_type__code"))
    if not counts:
        return []
    types = UnitType.objects.filter(
        Q(company=company) | Q(company__isnull=True), code__in=list(counts)
    ).order_by("sort_order", "name")
    seen: set[str] = set()
    options: list[dict[str, Any]] = []
    for unit_type in types:
        if unit_type.code in seen:
            continue
        seen.add(unit_type.code)
        options.append(
            {
                "code": unit_type.code,
                "name": unit_type.name,
                "category": unit_type.category,
                "count": counts[unit_type.code],
            }
        )
    return options


def _status_options(queryset: QuerySet[UnitPublicProfile]) -> list[dict[str, Any]]:
    """Ҳолати оммавӣ ҳамчун facet — маҳз ҳамон ``_status_q``-и филтр.

    Ҳисоб бо чор ``count()``-и ошкоро меравад, на бо ``values()+annotate()``:
    ин кафолат медиҳад, ки рақами facet ва шумораи натиҷаи худи филтр ҲАМЕША
    як хел мебошанд.
    """
    visible = queryset.filter(show_status=True)
    options: list[dict[str, Any]] = []
    for status in public_services.UNIT_PUBLIC_STATUSES:
        count = visible.filter(_status_q((status,))).count()
        if count:
            options.append({"value": status, "count": count})
    return options


def _feature_options(queryset: QuerySet[UnitPublicProfile], company) -> list[dict[str, Any]]:
    allowlist = _feature_allowlist(company)
    if not allowlist:
        return []
    rows = (
        UnitFeatureValue.objects.filter(
            company=company,
            deleted_at__isnull=True,
            feature__code__in=list(allowlist),
            unit_id__in=queryset.filter(show_features=True).values("unit_id"),
        )
        .filter(_feature_present_q())
        .values("feature__code")
        .order_by()
        .annotate(total=Count("unit_id", distinct=True))
    )
    counts = {row["feature__code"]: row["total"] for row in rows}
    return [
        {
            "code": code,
            "name": definition.name,
            "value_type": definition.value_type,
            "count": counts[code],
        }
        for code, definition in allowlist.items()
        if counts.get(code)
    ]


def _price_bounds(queryset: QuerySet[UnitPublicProfile]) -> dict[str, Any]:
    priced = queryset.filter(catalog_price__isnull=False)  # type: ignore[misc]
    bounds = priced.aggregate(low=Min("catalog_price"), high=Max("catalog_price"))
    currencies = sorted(
        {
            value
            for value in priced.values_list("unit__currency", flat=True).order_by().distinct()
            if value
        }
    )
    return {
        "min": public_services._money_string(bounds["low"]),
        "max": public_services._money_string(bounds["high"]),
        "currencies": currencies,
        "currency_required": len(currencies) > 1,
    }


def _area_bounds(queryset: QuerySet[UnitPublicProfile]) -> dict[str, Any]:
    bounds = queryset.filter(catalog_area__isnull=False).aggregate(  # type: ignore[misc]
        low=Min("catalog_area"), high=Max("catalog_area")
    )
    # ``Min``/``Max`` дар SQLite миқёси Decimal-ро гум мекунад (``40`` ба ҷои
    # ``40.00``). Ҳудуд ва масоҳати корт бояд ЯК формат дошта бошанд, вагарна
    # slider-и frontend ҳангоми муқоисаи сатрҳо ғалат мекард.
    return {"min": _area_string(bounds["low"]), "max": _area_string(bounds["high"])}


def _area_string(value: Decimal | None) -> str | None:
    if value is None:
        return None
    return str(Decimal(value).quantize(Decimal("0.01")))
