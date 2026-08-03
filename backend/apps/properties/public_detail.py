"""Саҳифаи тафсилоти оммавии як квартира (Phase 4.6).

Ин модул ЯГОНА ҷойест, ки payload-и ``GET /api/public/v1/apartments/{slug}/``
сохта мешавад. Ҳамаи қоидаҳои Phase 4.5 бе истисно амал мекунанд ва ин ҷо
такрор НАМЕШАВАНД, балки аз ҳамон манбаъ гирифта мешаванд:

* қоидаҳои волидайн (§5) — ``public_catalog._base_queryset``;
* mapping-и ҳолат (§3) — ``public_services.public_status_of``;
* сиёсати нарх (§4) — ``public_services.public_price_of``;
* preview (§6) — ``public_catalog.check_preview_token``;
* cache (§8) — ҳамон ду ҳисобкунаки generation, префикси ``detail``/``similar``.

Ду қарори меъмории худи 4.6:

1. **Slug-и каноникӣ ва redirect.** Slug пас аз нашр тағйирнопазир аст, вале
   профили ``unpublished`` метавонад номро иваз кунад ва боз нашр шавад. Дар он
   ҳолат slug-и кӯҳна дар ``UnitPublicSlugHistory`` мемонад ва ин ҷо ба
   квартираи ҳозира ҳал мешавад. Ҷавоб ҲАМЕША slug-и КАНОНИРО бармегардонад;
   HTTP-и 301 дар қабати саҳифаи Next иҷро мешавад (fetch-и SSR redirect-ро
   худаш пайгирӣ мекунад ва меҳмон ҳеҷ гоҳ 301-ро намедид).
2. **Галерея аз медиаи МАВҶУДА.** Модели нави галерея сохта НАШУД: ``UnitMedia``
   аллакай вуҷуд дорад, дар dashboard идора мешавад ва дар рӯйхати invalidation-и
   ``public_cache`` аллакай ҳаст. Ба сарҳади оммавӣ ТАНҲО файли ин ширкат, ғайри
   private, дар ҳолати READY/UPLOADED ва бо MIME-и тасвир мебарояд — ҳамон
   allowlist-и ``public_services.PUBLIC_IMAGE_MIME_TYPES``.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db.models import Q, QuerySet

from apps.common import exceptions as err
from apps.common.api.errors import ErrorCode
from apps.public_site.serializers_public import _public_file_url

from . import public_catalog, public_services
from .models import (
    BuildingPublicDocument,
    Unit,
    UnitMedia,
    UnitPublicProfile,
)

# --- Қарордоди сарҳад -------------------------------------------------------

#: ALLOWLIST-и ҚАТЪИИ калидҳои ҷавоби тафсилот. Тест маҷмӯи калидҳоро БАРОБАР
#: месанҷад (``==``, на ``issubset``), бинобар ин илова кардани майдон бе
#: навсозии ин рӯйхат ғайриимкон аст.
DETAIL_FIELDS: tuple[str, ...] = (
    "public_id",
    "slug",
    "title",
    "short_description",
    "description",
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
    "balcony_area",
    "terrace_area",
    "ceiling_height",
    "unit_type",
    "category",
    "finishing",
    "finishing_label",
    "orientation",
    "orientation_label",
    "view_type",
    "view_type_label",
    "is_furnished",
    "is_corner",
    "is_duplex",
    "is_accessible",
    "is_featured",
    "available_from",
    "project",
    "building",
    "floor",
    "gallery",
    "floor_plan",
    "brochure",
    "features",
    "breadcrumbs",
    "catalog_path",
    "seo",
    "cta",
    "similar",
    "updated_at",
)

#: Калидҳои як сурати галерея.
GALLERY_FIELDS: tuple[str, ...] = ("url", "alt", "caption", "kind")

#: Ҳадди суратҳои галерея. Саҳифа ҳамаашро lazy бор мекунад, вале ҳадди боло
#: барои он лозим аст, ки квартираи бо 400 сурат ҷавоби чандмегабайтӣ насозад.
GALLERY_MAX_ITEMS = 24

#: Навъҳои медиа, ки ба галереяи оммавӣ мебароянд. ``video`` ва ``other``
#: қасдан НЕСТАНД: онҳо тасвир нестанд ва lightbox онҳоро дуруст нишон дода
#: наметавонад; ``floorplan`` блоки ҷудогонаи худро дорад.
GALLERY_KINDS: tuple[str, ...] = (
    UnitMedia.Kind.PHOTO,
    UnitMedia.Kind.RENDER,
    UnitMedia.Kind.PANORAMA,
)

#: Чандто квартираи монанд нишон дода мешавад.
SIMILAR_LIMIT = 4

#: Доираи нархи «монанд» — ±35%. Диапазони васеътар ба рӯйхати тасодуфӣ
#: мебурд, тангтар бошад дар каталоги хурд ҳамеша холӣ мемонд.
SIMILAR_PRICE_RATIO = Decimal("0.35")

#: Навъи ҳуҷҷати бино, ки ҳамчун брошюраи квартира нишон дода мешавад.
BROCHURE_DOCUMENT_TYPE = "brochure"


def _not_found() -> err.NotFound:
    """Ҳам «нест», ҳам «нашр нашуда», ҳам «tenant-и бегона» — ЯК ҷавоб.

    Фарқи 403/404 худаш маълумот медод, ки объект вуҷуд дорад (қарордоди §6).
    """
    return err.NotFound(
        "Apartment not found.",
        code=ErrorCode.APARTMENT_NOT_PUBLIC,
        details={"reason": "APARTMENT_NOT_PUBLIC"},
    )


# --- Ҳалли slug ------------------------------------------------------------


def _detail_queryset(company, *, draft: bool) -> QuerySet[UnitPublicProfile]:
    return public_catalog._with_related(public_catalog._base_queryset(company, preview=draft))


def resolve_profile(company, slug: str, *, draft: bool) -> UnitPublicProfile:
    """Slug -> профили нашршуда, бо дастгирии таърихи redirect.

    Тартиб МУҲИМ аст: аввал профили ЗИНДА, баъд таърих. Агар акс мебуд, slug-и
    кӯҳнаи квартираи A метавонист квартираи нави B-ро пӯшонад.
    """
    normalized = " ".join(str(slug or "").split())
    if not normalized or len(normalized) > public_services.UNIT_SLUG_MAX_LENGTH:
        raise _not_found()
    profile = _detail_queryset(company, draft=draft).filter(public_slug__iexact=normalized).first()
    if profile is not None:
        return profile
    target = public_services.unit_slug_redirect_target(company, normalized)
    if target:
        profile = _detail_queryset(company, draft=draft).filter(public_slug__iexact=target).first()
        if profile is not None:
            return profile
    raise _not_found()


# --- Медиа -----------------------------------------------------------------


def _public_media(unit: Unit, company, kinds: tuple[str, ...]) -> list[UnitMedia]:
    """Медиаи объект, ки ба сарҳади оммавӣ баромада метавонад.

    Санҷиш дар ДУ сатҳ меравад: дар query (навъ, ширкат, зинда будан) ва боз
    дар ``_public_file_url`` (private, статус, мансубияти ширкат). Такрор
    қасдан аст — сатри дуюм ҳимояи охирини isolation аст.
    """
    rows = (
        UnitMedia.objects.filter(
            company=company,
            unit=unit,
            kind__in=kinds,
            deleted_at__isnull=True,
            file__is_private=False,
            file__content_type__in=public_services.PUBLIC_IMAGE_MIME_TYPES,
        )
        .select_related("file")
        .order_by("sort_order", "created_at", "pk")[: GALLERY_MAX_ITEMS + 1]
    )
    return list(rows)


def _gallery(profile: UnitPublicProfile, title: str) -> tuple[list[dict[str, Any]], str | None]:
    """Галереяи квартира: аввал cover-и профил, баъд медиаи объект.

    Cover ҳамеша аввал меистад — маҳз ҳамон сурат дар корти каталог буд ва
    меҳмон онро интизор аст. Такрори ҳамон файл партофта мешавад.

    ДУ қимат бармегардад: худи галерея (роҳҳои ORIGIN-НИСБӢ барои ``<img>``)
    ва суроғаи МУТЛАҚи расми АВВАЛ барои ``og:image``. Ҳарду аз ҲАМОН як
    гардиш меоянд — ҳеҷ дархости иловагӣ ба база намеравад.
    """
    company = profile.company
    items: list[dict[str, Any]] = []
    seen: set[str] = set()
    seo_url: str | None = None
    cover_url = _public_file_url(profile.cover_image, company)
    if cover_url:
        seen.add(str(profile.cover_image_id))
        seo_url = _public_file_url(profile.cover_image, company, absolute=True)
        items.append({"url": cover_url, "alt": title, "caption": "", "kind": "cover"})
    for media in _public_media(profile.unit, company, GALLERY_KINDS):
        if str(media.file_id) in seen:
            continue
        url = _public_file_url(media.file, company)
        if not url:
            continue
        seen.add(str(media.file_id))
        if seo_url is None:
            seo_url = _public_file_url(media.file, company, absolute=True)
        items.append(
            {
                "url": url,
                # ``title``-и медиа матни таҳриршавандаи dashboard аст; агар
                # набошад, сарлавҳаи худи квартира ҷои холиро намемонад —
                # ``alt``-и холӣ барои screen reader бадтар аз такрор аст.
                "alt": media.title or title,
                "caption": media.caption,
                "kind": media.kind,
            }
        )
        if len(items) >= GALLERY_MAX_ITEMS:
            break
    return [{key: row[key] for key in GALLERY_FIELDS} for row in items], seo_url


def _floor_plan(profile: UnitPublicProfile, title: str) -> dict[str, Any]:
    """Нақшаи ошёна: аввал файли профил, вагарна медиаи ``floorplan``."""
    company = profile.company
    url = _public_file_url(profile.floor_plan_image, company)
    alt = title
    if not url:
        for media in _public_media(profile.unit, company, (UnitMedia.Kind.FLOORPLAN,)):
            candidate = _public_file_url(media.file, company)
            if candidate:
                url = candidate
                alt = media.title or title
                break
    return {"url": url, "alt": alt, "available": bool(url)}


def _brochure(
    profile: UnitPublicProfile, locale: str, default_locale: str
) -> dict[str, Any] | None:
    """Брошюраи оммавии БИНО (модели ҳуҷҷати квартира вуҷуд надорад).

    Танҳо ``is_public=True`` ва танҳо вақте, ки худи профили бино намоиши
    ҳуҷҷатҳоро иҷозат медиҳад (``show_documents``) — вагарна квартира роҳи
    гардиши танзимоти биноро мекушод.
    """
    building_profile = getattr(profile.unit.building, "public_profile", None)
    if building_profile is None or not building_profile.show_documents:
        return None
    row = (
        BuildingPublicDocument.objects.filter(
            company=profile.company,
            profile=building_profile,
            document_type=BROCHURE_DOCUMENT_TYPE,
            is_public=True,
            deleted_at__isnull=True,
            file__is_private=False,
        )
        .select_related("file")
        .order_by("sort_order", "created_at", "pk")
        .first()
    )
    if row is None:
        return None
    url = _public_file_url(row.file, profile.company)
    if not url:
        return None
    title = (
        getattr(row, f"title_{locale}", "")
        or getattr(row, f"title_{default_locale}", "")
        or row.title_tg
    )
    return {
        "url": url,
        "title": title,
        "content_type": row.file.content_type,
        "size": row.file.size,
    }


# --- Волидайн ---------------------------------------------------------------


def _parent_blocks(
    profile: UnitPublicProfile,
    locale: str,
    default_locale: str,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, dict[str, Any] | None]:
    """Хулосаи лоиҳа, бино ва ошёна — ҳамон ``show_*``-и корти каталог.

    Матн ҲАМЕША аз ``published_snapshot``-и волид меояд: тарҷумаи зиндаи
    ҳанӯз нанашршудаи бино набояд аз саҳифаи квартира берун барояд.
    """
    unit = profile.unit
    project_profile = getattr(unit.project, "public_profile", None)
    building_profile = getattr(unit.building, "public_profile", None)
    floor_profile = getattr(unit.floor, "public_profile", None) if unit.floor_id else None

    project_block: dict[str, Any] | None = None
    if profile.show_project and project_profile is not None:
        slug = project_profile.public_slug
        project_block = {
            "slug": slug,
            "title": public_catalog._parent_label(
                project_profile.published_snapshot, "title", locale, default_locale
            ),
            "summary": public_catalog._parent_label(
                project_profile.published_snapshot, "short_description", locale, default_locale
            ),
            "detail_path": f"/{locale}/projects/{slug}" if slug else "",
        }

    building_block: dict[str, Any] | None = None
    if profile.show_building and building_profile is not None:
        slug = building_profile.public_slug
        project_slug = project_profile.public_slug if project_profile is not None else ""
        building_block = {
            "slug": slug,
            "title": public_catalog._parent_label(
                building_profile.published_snapshot, "title", locale, default_locale
            ),
            "summary": public_catalog._parent_label(
                building_profile.published_snapshot, "short_description", locale, default_locale
            ),
            # Роҳи бино танҳо дар доираи лоиҳа вуҷуд дорад (Phase 4.4); бе
            # slug-и лоиҳа истиноди шикаста мешуд, бинобар ин сатри холӣ.
            "detail_path": (
                f"/{locale}/projects/{project_slug}/buildings/{slug}"
                if slug and project_slug
                else ""
            ),
        }

    floor_block: dict[str, Any] | None = None
    if profile.show_floor and floor_profile is not None and unit.floor is not None:
        floor_block = {
            "identifier": floor_profile.public_identifier,
            "label": public_catalog._parent_label(
                floor_profile.published_snapshot, "public_label", locale, default_locale
            ),
            "number": unit.floor.number,
        }
    return project_block, building_block, floor_block


# --- Квартираҳои монанд -----------------------------------------------------


def similar_profiles(
    profile: UnitPublicProfile,
    *,
    limit: int = SIMILAR_LIMIT,
    draft: bool = False,
) -> list[UnitPublicProfile]:
    """Квартираҳои монанди ҲАМОН tenant — детерминистӣ ва маҳдуд.

    Меъёрҳо (ҳамаашон дар доираи ҳамон selector-и оммавӣ, яъне ҳамаи қоидаҳои
    волидайн амал мекунанд):

    * ҳамон лоиҳа ё ҳамон бино;
    * ҳамон миқдори ҳуҷра ЁЕ ҳамон навъи объект;
    * агар нархи худи квартира оммавӣ бошад — диапазони ±35%.

    Худи квартира ҳамеша хориҷ мешавад. Тартиб ҚАСДАН пурра детерминистӣ аст
    (``is_featured``, ``display_order``, ``public_id``): бе tie-breaker ҳар
    дархост рӯйхати дигар медод ва cache бемаъно мешуд.
    """
    unit = profile.unit
    queryset = public_catalog._with_related(
        public_catalog._base_queryset(profile.company, preview=draft)
    ).exclude(pk=profile.pk)

    scope = Q()
    if unit.building_id:
        scope |= Q(unit__building_id=unit.building_id)
    if unit.project_id:
        scope |= Q(unit__project_id=unit.project_id)
    if scope:
        queryset = queryset.filter(scope)

    shape = Q()
    if unit.rooms is not None:
        shape |= Q(unit__rooms=unit.rooms)
    if unit.unit_type_id:
        shape |= Q(unit__unit_type_id=unit.unit_type_id)
    if shape:
        queryset = queryset.filter(shape)

    price = public_services.resolve_unit_price(unit)
    if price is not None and profile.show_price:
        low = price * (Decimal("1") - SIMILAR_PRICE_RATIO)
        high = price * (Decimal("1") + SIMILAR_PRICE_RATIO)
        # Танҳо ба ``catalog_price``-и ОШКОРШАВАНДА (filter-what-you-show):
        # вагарна рӯйхати «монанд» худаш каналест, ки нархи пинҳонро то як
        # диапазони танг маҳдуд мекард.
        queryset = queryset.filter(
            Q(catalog_price__isnull=True) | Q(catalog_price__gte=low, catalog_price__lte=high)  # type: ignore[misc]
        )
        queryset = queryset.filter(unit__currency__iexact=unit.currency)

    rows = list(
        queryset.order_by(
            "-is_featured",
            "display_order",
            "public_id",
        )[:limit]
    )
    public_catalog._prefetch_cards(rows, company=profile.company, draft=draft)
    return rows


# --- Payload ----------------------------------------------------------------


def _description(translation: dict[str, Any], fallback: str) -> str:
    """Тавсифи муфассал.

    Модели тарҷума танҳо ``short_description`` дорад (қарордоди §2 онро ҳамин
    тавр маҳдуд кард). Саҳифаи тафсилот матни дарозтар мехоҳад, вале матни
    СОХТА ҳеҷ гоҳ насб намешавад: агар тавсиф набошад, майдон холӣ мемонад ва
    frontend блокро умуман render намекунад.
    """
    return str(translation.get("short_description") or fallback or "")


def _seo_block(
    *,
    title: str,
    description: str,
    image: str | None,
    canonical_path: str,
    draft: bool,
) -> dict[str, Any]:
    return {
        "title": title,
        "description": description,
        "image": image,
        "canonical_path": canonical_path,
        # Саҳифаи квартираи нашршуда сафҳаи мазмуни аслист — индекс мешавад.
        # Пешнамоиш ҳеҷ гоҳ: он матни тасдиқнашударо нишон медиҳад.
        "robots": "noindex,nofollow" if draft else "index,follow",
    }


def _detail_payload(
    profile: UnitPublicProfile,
    *,
    locale: str,
    default_locale: str,
    draft: bool,
    site,
) -> dict[str, Any]:
    unit = profile.unit
    translation = public_catalog._profile_translation(profile, locale, default_locale, draft=draft)
    title = str(
        translation.get("public_title") or public_catalog._fallback_title(profile, draft=draft)
    )
    price = public_services.public_price_of(unit, profile)
    reservation = getattr(profile, public_services.UNIT_RESERVATION_ANNOTATION, None)
    if reservation is not None:
        setattr(unit, public_services.UNIT_RESERVATION_ANNOTATION, bool(reservation))
    status = public_services.public_status_of(unit)

    project_block, building_block, floor_block = _parent_blocks(profile, locale, default_locale)
    gallery, seo_image = _gallery(profile, title)
    floor_plan = _floor_plan(profile, title)
    catalog_path = f"/{locale}/apartments"
    canonical_path = f"{catalog_path}/{profile.public_slug}"

    breadcrumbs: list[dict[str, str]] = [{"label": title, "path": canonical_path}]
    if building_block and building_block["detail_path"]:
        breadcrumbs.insert(
            0, {"label": building_block["title"], "path": building_block["detail_path"]}
        )
    if project_block and project_block["detail_path"]:
        breadcrumbs.insert(
            0, {"label": project_block["title"], "path": project_block["detail_path"]}
        )

    short_description = str(translation.get("short_description") or "")
    payload: dict[str, Any] = {
        "public_id": profile.public_id,
        "slug": profile.public_slug,
        "title": title,
        "short_description": short_description,
        "description": _description(translation, short_description),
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
        "total_area": public_catalog._decimal_out(unit.total_area) if profile.show_area else None,
        "living_area": public_catalog._decimal_out(unit.living_area) if profile.show_area else None,
        "kitchen_area": (
            public_catalog._decimal_out(unit.kitchen_area) if profile.show_area else None
        ),
        "balcony_area": (
            public_catalog._decimal_out(unit.balcony_area) if profile.show_area else None
        ),
        "terrace_area": (
            public_catalog._decimal_out(unit.terrace_area) if profile.show_area else None
        ),
        "ceiling_height": public_catalog._decimal_out(unit.ceiling_height),
        "unit_type": unit.unit_type.name if unit.unit_type_id and unit.unit_type else "",
        "category": unit.unit_type.category if unit.unit_type_id and unit.unit_type else "",
        "finishing": unit.finishing_type,
        # ЯГОНА манбаи барчасп — ҳамон функсияи каталог, такрори ҷадвал нест.
        "finishing_label": public_catalog.finishing_label(unit.finishing_type, locale),
        "orientation": unit.orientation,
        "orientation_label": public_catalog.orientation_label(unit.orientation, locale),
        # Ҳамон сабаби ду сатри боло: UI ин майдонро дар ҳамон `<dl>` render
        # мекунад, бинобар ин рамзи хом ба меҳмон намерасад.
        "view_type_label": public_catalog.view_type_label(unit.view_type, locale),
        "view_type": unit.view_type,
        "is_furnished": unit.is_furnished,
        "is_corner": unit.is_corner,
        "is_duplex": unit.is_duplex,
        "is_accessible": unit.is_accessible,
        "is_featured": profile.is_featured,
        "available_from": unit.availability_date,
        "project": project_block,
        "building": building_block,
        "floor": floor_block,
        "gallery": gallery,
        "floor_plan": floor_plan,
        "brochure": _brochure(profile, locale, default_locale),
        "features": public_catalog._feature_rows(unit) if profile.show_features else [],
        "breadcrumbs": breadcrumbs,
        "catalog_path": catalog_path,
        "seo": _seo_block(
            title=title,
            description=short_description or (site.seo_description or ""),
            # og:image → metadata-и Next.js → crawler берун аз саҳифа:
            # суроғаи МУТЛАҚи ҳамон расми аввали галерея (ниг. `_gallery`).
            image=seo_image,
            canonical_path=canonical_path,
            draft=draft,
        ),
        "cta": {
            "phone": site.contact_phone or None,
            "email": site.contact_email or None,
            "contact_path": f"/{locale}/contact",
        },
        "similar": [
            public_catalog.build_card(
                row, locale=locale, default_locale=default_locale, draft=draft
            )
            for row in similar_profiles(profile, draft=draft)
        ],
        "updated_at": profile.updated_at,
    }
    return {key: payload[key] for key in DETAIL_FIELDS}


def apartment_detail_payload(
    company,
    locale: str,
    *,
    slug: str,
    preview_token: str | None = None,
) -> dict[str, Any]:
    """``GET /api/public/v1/apartments/{slug}/``.

    Preview ҲЕҶ ГОҲ ба cache намеафтад ва аз он хонда намешавад (§8). Дар
    ҷавоби оммавӣ калиди ``slug`` ҳамеша slug-и КАНОНӢ аст — агар он бо slug-и
    дархостшуда фарқ кунад, қабати саҳифа redirect-и доимӣ мекунад.
    """
    draft = bool(preview_token)
    if draft:
        public_catalog.check_preview_token(preview_token or "", company)

    site = public_catalog._site_of(company)
    default_locale = str(site.default_locale)
    normalized = " ".join(str(slug or "").split()).lower()

    cache_key = public_catalog._cache_key(
        company,
        locale,
        {"slug": normalized},
        prefix="detail",
    )
    if not draft:
        from .public_cache import get_apartments_payload

        cached = get_apartments_payload(cache_key)
        if cached is not None:
            return cached

    profile = resolve_profile(company, normalized, draft=draft)
    # Хусусиятҳо (ва дар preview — тарҷумаҳо) ҳамон роҳи каталогро мегиранд:
    # бе ин ``_feature_rows`` рӯйхати ХОЛӢ медод, зеро он ба атрибути
    # prefetch-и ``public_features`` такя мекунад.
    public_catalog._prefetch_cards([profile], company=company, draft=draft)
    payload = _detail_payload(
        profile,
        locale=locale,
        default_locale=default_locale,
        draft=draft,
        site=site,
    )
    if not draft:
        from .public_cache import set_apartments_payload

        set_apartments_payload(cache_key, payload)
    return payload


def published_slugs(company) -> list[str]:
    """Slug-и ҳамаи квартираҳои дар каталог намоён — барои sitemap.

    Ҳамон selector-и каталог: агар квартира дар рӯйхат набошад, дар sitemap низ
    нест. Тартиб детерминистӣ, то файли sitemap байни дархостҳо ноустувор
    набошад.
    """
    return list(
        public_catalog._base_queryset(company)
        .order_by("display_order", "public_id")
        .values_list("public_slug", flat=True)
    )
