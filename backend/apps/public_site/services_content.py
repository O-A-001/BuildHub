"""Мантиқи домени CMS-и мазмуни оммавӣ (Phase 4.12).

Ин модул ЯГОНА ҷойест, ки давраи ҳаёти мазмунро медонад. View ҳеҷ қоидаи
доменро такрор намекунад (ҳамон қоидаи `landing_services`).

ТАРҲИ АСОСӢ (такрори бошууронаи намунаи Phase 4.2/4.5)
------------------------------------------------------
1. **Draft → preview → publish → unpublish.** ``publish_page`` ягона ҷойест,
   ки ``published_snapshot``-ро менависад; ҳам publish-и дастӣ, ҳам publish-и
   ҷадвалбандӣшуда аз ҳамон функсия мегузаранд ва ҲАМОН қоидаҳои валидатсияро
   мегиранд. Агар ҷадвал роҳи алоҳида медошт, саҳифаи нотайёр бо ҷадвал ба
   омма мебаромад.
2. **Мазмуни оммавӣ ҳамеша аз snapshot.** Ҷадвали зиндаи тарҷумаҳо ба сарҳади
   оммавӣ ҳеҷ гоҳ намерасад (ба ҷуз preview-и имзошуда) — вагарна меҳмон
   метавонист матни ҳанӯз нанашршударо барқарор кунад.
3. **Ҳеҷ ID-и дохилӣ дар омма.** Сарҳад бо ``public_id`` ва ``slug`` кор мекунад.
4. **Sanitize дар қабати модел.** ``PublicContentTranslation.clean`` ҳамеша
   ``sanitize_html``-ро иҷро мекунад, бинобар ин ҳар роҳи навишт ҳимоя дорад.
   Ин ҷо танҳо ``full_clean()`` даъват мешавад.

ИҶОЗАТҲО
--------
CMS-и мазмун иҷозатҳои ҶУДОГОНА эълон НАМЕКУНАД ва ҳамон рӯйхати
``public_site.*``-ро истифода мебарад (``view``/``manage``/``preview``/
``publish``). Сабаб: ин маҳз мазмуни ҳамон сайти оммавӣ аст ва зинанизоми
``VIEW → MANAGE → FULL`` аллакай маҳз ҳамин хатарҳоро тақсим мекунад; коди
нави иҷозат ҳам migration-и нақшҳо мехост, ҳам ба соҳиб ду калиди амалан
якхеларо медод.
"""

from __future__ import annotations

import logging
from copy import deepcopy
from typing import Any

from django.core import signing
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import Case, Q, QuerySet, When
from django.db.models.signals import post_delete, post_save
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from . import cache as site_cache
from .models import PublicSiteSettings
from .models_content import (
    FEATURE_BY_TYPE,
    RESERVED_PAGE_SLUGS,
    PublicContentCategory,
    PublicContentPage,
    PublicContentTranslation,
)
from .sanitizer import excerpt, html_to_text
from .serializers_public import _public_file_url
from .services import _resolve_file, ensure_site_settings

log = logging.getLogger("buildhub.public_site")

VIEW_PERMISSION = "public_site.view"
MANAGE_PERMISSION = "public_site.manage"
PREVIEW_PERMISSION = "public_site.preview"
PUBLISH_PERMISSION = "public_site.publish"

PAGE_ENTITY = "public_site_content_page"
CATEGORY_ENTITY = "public_site_content_category"

PREVIEW_SALT = "buildhub.public-content.preview.v1"
PREVIEW_MAX_AGE_SECONDS = 900

#: Ҳадди сатрҳои як навъ дар як tenant. Рақами калон аст, вале ҳадди СОБИТ
#: лозим аст: бе он як import-и вайрон метавонист миллион сатр созад ва
#: ``filter-options``/sitemap-ро ба зону занад.
MAX_PAGES_PER_TYPE = 5000
MAX_LIST_PAGE_SIZE = 48
DEFAULT_LIST_PAGE_SIZE = 12

#: Тартибҳои иҷозатдодашудаи рӯйхати оммавӣ.
SORT_CHOICES: tuple[str, ...] = ("newest", "oldest", "order", "featured")

CONTENT_TYPES: tuple[str, ...] = tuple(PublicContentPage.ContentType.values)


# =============================================================================
# Cache
# =============================================================================
_GENERATION_KEY = "pubcontent:gen:{company_id}"
_PAYLOAD_KEY = "pubcontent:{prefix}:{company_id}:{generation}:{locale}:{digest}"
_CACHE_TTL = 600


def get_generation(company_id: Any) -> int:
    """Ҳисобкунаки насли cache-и мазмуни ЯК tenant.

    Бекоркунӣ ҳеҷ калидро нест намекунад — насл зиёд мешавад ва ҷавобҳои кӯҳна
    дигар ёфт намешаванд (ҳамон намунаи Phase 4.5). Ин ягона роҳест, ки бе
    сканкунии Redis кор мекунад ва бо ҳар backend-и cache мувофиқ аст.
    """
    from django.core.cache import cache as django_cache

    key = _GENERATION_KEY.format(company_id=company_id)
    try:
        value = django_cache.get(key)
    except Exception:  # pragma: no cover - Redis дастнорас
        return 0
    return int(value or 0)


def bump_generation(company_id: Any) -> None:
    from django.core.cache import cache as django_cache

    key = _GENERATION_KEY.format(company_id=company_id)
    try:
        try:
            django_cache.incr(key)
        except ValueError:
            django_cache.set(key, 1, timeout=None)
    except Exception:  # pragma: no cover - Redis дастнорас
        log.warning("public_content_cache_bump_failed", extra={"event": "cache_bump_failed"})


def _cache_get(key: str) -> Any | None:
    from django.core.cache import cache as django_cache

    try:
        return django_cache.get(key)
    except Exception:  # pragma: no cover
        return None


def _cache_set(key: str, value: Any) -> None:
    from django.core.cache import cache as django_cache

    try:
        django_cache.set(key, value, timeout=_CACHE_TTL)
    except Exception:  # pragma: no cover
        pass


def _payload_key(prefix: str, company_id: Any, locale: str, parts: dict[str, Any]) -> str:
    import hashlib
    import json

    canonical = json.dumps(parts, sort_keys=True, separators=(",", ":"), default=str)
    digest = hashlib.sha1(canonical.encode(), usedforsecurity=False).hexdigest()
    return _PAYLOAD_KEY.format(
        prefix=prefix,
        company_id=company_id,
        generation=get_generation(company_id),
        locale=locale,
        digest=digest,
    )


def _invalidate(instance: Any, **_kwargs: Any) -> None:
    company_id = getattr(instance, "company_id", None)
    if company_id is not None:
        bump_generation(str(company_id))
        site_cache.invalidate_for_company(str(company_id))


def _signal_invalidate(sender: Any, instance: Any, **kwargs: Any) -> None:
    _invalidate(instance)


for _model in (PublicContentPage, PublicContentTranslation, PublicContentCategory):
    post_save.connect(
        _signal_invalidate,
        sender=_model,
        dispatch_uid=f"pubcontent_{_model.__name__.lower()}_saved",
    )
    post_delete.connect(
        _signal_invalidate,
        sender=_model,
        dispatch_uid=f"pubcontent_{_model.__name__.lower()}_deleted",
    )


# =============================================================================
# Дастрасӣ ба feature
# =============================================================================
def feature_enabled(site: PublicSiteSettings, content_type: str) -> bool:
    """Оё навъи мазмун дар ҳамин сайт фаъол аст."""
    feature = FEATURE_BY_TYPE.get(content_type)
    if feature is None:
        return True
    return bool(getattr(site, f"feature_{feature}", False))


def require_feature(site: PublicSiteSettings, content_type: str) -> None:
    if not feature_enabled(site, content_type):
        raise err.NotFound(
            "Ин бахши сайт фаъол нест.",
            details={"reason": "CONTENT_FEATURE_DISABLED", "content_type": content_type},
        )


# =============================================================================
# CRUD-и категория
# =============================================================================
def create_category(company, data: dict[str, Any], *, actor=None, request=None):
    payload = _clean_category(data)
    _guard_slug(PublicContentCategory, company, payload["content_type"], payload["slug"])
    try:
        with transaction.atomic():
            row = PublicContentCategory(company=company, **payload)
            row.full_clean()
            row.save()
    except IntegrityError as exc:
        raise err.Conflict(
            "Категория бо ҳамин slug аллакай вуҷуд дорад.",
            details={"reason": "CONTENT_CATEGORY_SLUG_TAKEN", "slug": payload["slug"]},
        ) from exc
    audit.record(
        "public_site.content_category_created",
        company=company,
        actor=actor,
        entity_type=CATEGORY_ENTITY,
        entity_id=row.pk,
        entity_label=f"{row.content_type}:{row.slug}",
        request=request,
    )
    _invalidate(row)
    return row


def update_category(row, data: dict[str, Any], *, actor=None, request=None):
    expected = data.pop("expected_version", None)
    payload = _clean_category(data, partial=True)
    with transaction.atomic():
        locked = PublicContentCategory.objects.select_for_update().get(pk=row.pk)
        _check_version(expected, locked.row_version)
        if "slug" in payload:
            _guard_slug(
                PublicContentCategory,
                locked.company,
                locked.content_type,
                payload["slug"],
                exclude_pk=locked.pk,
            )
        for field, value in payload.items():
            setattr(locked, field, value)
        locked.bump_version()
        try:
            locked.full_clean()
            locked.save()
        except IntegrityError as exc:
            raise err.Conflict(
                "Категория бо ҳамин slug аллакай вуҷуд дорад.",
                details={"reason": "CONTENT_CATEGORY_SLUG_TAKEN"},
            ) from exc
    audit.record(
        "public_site.content_category_updated",
        company=locked.company,
        actor=actor,
        entity_type=CATEGORY_ENTITY,
        entity_id=locked.pk,
        entity_label=f"{locked.content_type}:{locked.slug}",
        new_values={"fields": sorted(payload)},
        request=request,
    )
    _invalidate(locked)
    return locked


def delete_category(row, *, actor=None, request=None) -> None:
    with transaction.atomic():
        locked = PublicContentCategory.objects.select_for_update().get(pk=row.pk)
        # Саҳифаҳо НЕСТ намешаванд — танҳо аз категория ҷудо мешаванд. Нест
        # кардани мазмуни нашршуда ҳангоми тозакунии рубрика оқибати
        # ғайриинтизор мебуд ва пайванди зиндаро мешикаст.
        PublicContentPage.objects.filter(category=locked).update(category=None)
        locked.soft_delete(by=actor)
    audit.record(
        "public_site.content_category_archived",
        company=locked.company,
        actor=actor,
        entity_type=CATEGORY_ENTITY,
        entity_id=locked.pk,
        entity_label=f"{locked.content_type}:{locked.slug}",
        request=request,
    )
    _invalidate(locked)


def _clean_category(data: dict[str, Any], *, partial: bool = False) -> dict[str, Any]:
    allowed = {"content_type", "slug", "name_tg", "name_ru", "name_en", "order", "is_active"}
    unknown = sorted(set(data) - allowed)
    if unknown:
        raise err.ValidationError(
            "Майдони номаълуми категория.",
            details=[{"field": key, "code": "unknown_field"} for key in unknown],
        )
    payload = {key: value for key, value in data.items() if key in allowed}
    if "slug" in payload:
        payload["slug"] = str(payload["slug"] or "").strip().lower()
    if not partial:
        if not payload.get("content_type"):
            raise err.ValidationError(
                "Навъи мазмун ҳатмист.",
                details=[{"field": "content_type", "code": "required"}],
            )
        if not payload.get("slug"):
            raise err.ValidationError(
                "Slug ҳатмист.", details=[{"field": "slug", "code": "required"}]
            )
    return payload


# =============================================================================
# CRUD-и саҳифа
# =============================================================================
PAGE_FIELDS = {
    "content_type",
    "slug",
    "category",
    "display_order",
    "is_featured",
    "cover_image",
    "og_image",
    "publish_at",
    "unpublish_at",
    "promo_starts_at",
    "promo_ends_at",
    "promo_badge",
    "banner_placement",
    "banner_link_url",
}

TRANSLATION_FIELDS = (
    "title",
    "summary",
    "body_html",
    "seo_title",
    "seo_description",
    "cta_label",
    "cta_url",
    "image_alt",
)


def _check_version(expected: Any, actual: int) -> None:
    if expected is None:
        return
    if int(expected) != int(actual):
        raise err.Conflict(
            "Версияи сатр кӯҳна шудааст.", details={"reason": "CONTENT_STALE_VERSION"}
        )


def _guard_slug(model, company, content_type: str, slug: str, *, exclude_pk=None) -> None:
    """Бархӯрди slug-ро ПЕШ аз навиштан бо 409-и фаҳмо рад мекунад.

    Бе ин санҷиш ``full_clean()`` худаш ``UniqueConstraint``-и ифодавиро
    месанҷад ва **400** медиҳад — яъне «бархӯрд» аз «маълумоти нодуруст» фарқ
    намекард ва интерфейс наметавонист варианти slug пешниҳод кунад.
    Constraint-и база ҳимояи ОХИРИН мемонад (ду transaction-и ҳамзамон).
    """
    if not slug:
        return
    queryset = model.objects.for_company(company).filter(
        content_type=content_type, slug__iexact=slug
    )
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    if queryset.exists():
        raise err.Conflict(
            "Slug аллакай банд аст.",
            details={
                "reason": (
                    "CONTENT_SLUG_TAKEN"
                    if model is PublicContentPage
                    else "CONTENT_CATEGORY_SLUG_TAKEN"
                ),
                "slug": slug,
                "content_type": content_type,
            },
        )


def _resolve_category(company, value: Any, content_type: str):
    if value in (None, ""):
        return None
    row = PublicContentCategory.objects.for_company(company).filter(pk=value).first()
    if row is None:
        raise err.ValidationError(
            "Категория ёфт нашуд.",
            details=[{"field": "category", "code": "CONTENT_CATEGORY_NOT_FOUND"}],
        )
    if row.content_type != content_type:
        raise err.ValidationError(
            "Категория ба навъи дигари мазмун тааллуқ дорад.",
            details=[{"field": "category", "code": "CONTENT_CATEGORY_TYPE_MISMATCH"}],
        )
    return row


def _apply_page_fields(page: PublicContentPage, company, data: dict[str, Any]) -> None:
    for field in ("cover_image", "og_image"):
        if field in data:
            setattr(
                page,
                field,
                _resolve_file(company, data[field], field=field) if data[field] else None,
            )
    if "category" in data:
        page.category = _resolve_category(company, data["category"], page.content_type)
    for field in PAGE_FIELDS - {"cover_image", "og_image", "category", "content_type"}:
        if field in data:
            setattr(page, field, data[field] if data[field] is not None else _blank_for(field))


def _blank_for(field: str) -> Any:
    if field in ("promo_badge", "banner_placement", "banner_link_url"):
        return ""
    if field in ("display_order",):
        return 0
    if field in ("is_featured",):
        return False
    return None


def _replace_translations(page: PublicContentPage, rows: list[dict[str, Any]]) -> None:
    """Тарҷумаҳоро бо маҷмӯи додашуда иваз мекунад (locale-и набуда нест мешавад)."""
    locales: set[str] = set()
    for raw in rows:
        locale = str(raw.get("locale") or "").strip().lower()
        if locale not in ("tg", "ru", "en"):
            raise err.ValidationError(
                "Локали дастгиринашаванда.",
                details=[{"field": "translations", "code": "invalid_locale"}],
            )
        if locale in locales:
            raise err.ValidationError(
                "Локал такрор шудааст.",
                details=[{"field": "translations", "code": "duplicate_locale"}],
            )
        locales.add(locale)
        unknown = sorted(set(raw) - {"locale", *TRANSLATION_FIELDS})
        if unknown:
            raise err.ValidationError(
                "Майдони номаълуми тарҷума.",
                details=[{"field": key, "code": "unknown_field"} for key in unknown],
            )
        defaults = {field: raw.get(field, "") or "" for field in TRANSLATION_FIELDS}
        row, _created = PublicContentTranslation.objects.update_or_create(
            company=page.company, page=page, locale=locale, defaults=defaults
        )
        # ``full_clean`` sanitize мекунад ва натиҷаро ба худи объект менависад,
        # бинобар ин ҳатман БОЗ save лозим аст — вагарна матни хом дар база мемонд.
        row.full_clean()
        row.save()
    PublicContentTranslation.objects.filter(page=page).exclude(locale__in=locales).delete()


def create_page(company, data: dict[str, Any], *, actor=None, request=None) -> PublicContentPage:
    data = dict(data)
    translations = list(data.pop("translations", []))
    content_type = data.get("content_type")
    if content_type not in CONTENT_TYPES:
        raise err.ValidationError(
            "Навъи мазмун дастгирӣ намешавад.",
            details=[{"field": "content_type", "code": "CONTENT_TYPE_INVALID"}],
        )
    unknown = sorted(set(data) - PAGE_FIELDS)
    if unknown:
        raise err.ValidationError(
            "Майдони номаълуми саҳифа.",
            details=[{"field": key, "code": "unknown_field"} for key in unknown],
        )
    site = ensure_site_settings(company)
    existing = PublicContentPage.objects.for_company(company).filter(content_type=content_type)
    if existing.count() >= MAX_PAGES_PER_TYPE:
        raise err.ValidationError(
            "Ҳадди сатрҳои ин навъи мазмун пур шудааст.",
            details=[{"field": "content_type", "code": "max_items"}],
        )
    _guard_slug(
        PublicContentPage, company, content_type, str(data.get("slug") or "").strip().lower()
    )
    try:
        with transaction.atomic():
            page = PublicContentPage(company=company, site=site, content_type=content_type)
            _apply_page_fields(page, company, data)
            page.slug = str(data.get("slug") or "").strip().lower()
            page.full_clean()
            page.save()
            _replace_translations(page, translations)
    except IntegrityError as exc:
        raise err.Conflict(
            "Саҳифа бо ҳамин slug аллакай вуҷуд дорад.",
            details={"reason": "CONTENT_SLUG_TAKEN", "slug": data.get("slug")},
        ) from exc
    audit.record(
        "public_site.content_page_created",
        company=company,
        actor=actor,
        entity_type=PAGE_ENTITY,
        entity_id=page.pk,
        entity_label=f"{page.content_type}:{page.slug}",
        request=request,
    )
    _invalidate(page)
    return page


def update_page(
    page: PublicContentPage, data: dict[str, Any], *, actor=None, request=None
) -> PublicContentPage:
    data = dict(data)
    expected = data.pop("expected_version", None)
    translations = data.pop("translations", None)
    data.pop("content_type", None)  # навъ пас аз сохтан тағйирнопазир аст
    unknown = sorted(set(data) - PAGE_FIELDS)
    if unknown:
        raise err.ValidationError(
            "Майдони номаълуми саҳифа.",
            details=[{"field": key, "code": "unknown_field"} for key in unknown],
        )
    try:
        with transaction.atomic():
            locked = PublicContentPage.objects.select_for_update().get(pk=page.pk)
            _check_version(expected, locked.row_version)
            if locked.status == PublicContentPage.Status.PUBLISHED and "slug" in data:
                # Slug пас аз нашр ТАҒЙИРНОПАЗИР аст: URL-и нашршуда метавонад
                # аллакай дар индекс, паём ва реклама бошад, ва таърихи
                # redirect дар ин фаза вуҷуд надорад.
                new_slug = str(data["slug"] or "").strip().lower()
                if new_slug != locked.slug:
                    raise err.Conflict(
                        "Slug-и саҳифаи нашршуда иваз намешавад.",
                        details={"reason": "CONTENT_SLUG_IMMUTABLE"},
                    )
            _apply_page_fields(locked, locked.company, data)
            if "slug" in data:
                locked.slug = str(data["slug"] or "").strip().lower()
                _guard_slug(
                    PublicContentPage,
                    locked.company,
                    locked.content_type,
                    locked.slug,
                    exclude_pk=locked.pk,
                )
            locked.bump_version()
            locked.full_clean()
            locked.save()
            if translations is not None:
                _replace_translations(locked, list(translations))
    except IntegrityError as exc:
        raise err.Conflict(
            "Саҳифа бо ҳамин slug аллакай вуҷуд дорад.",
            details={"reason": "CONTENT_SLUG_TAKEN"},
        ) from exc
    audit.record(
        "public_site.content_page_updated",
        company=locked.company,
        actor=actor,
        entity_type=PAGE_ENTITY,
        entity_id=locked.pk,
        entity_label=f"{locked.content_type}:{locked.slug}",
        new_values={"fields": sorted(data)},
        request=request,
    )
    _invalidate(locked)
    return locked


def delete_page(page: PublicContentPage, *, actor=None, request=None) -> None:
    with transaction.atomic():
        locked = PublicContentPage.objects.select_for_update().get(pk=page.pk)
        locked.soft_delete(by=actor)
    audit.record(
        "public_site.content_page_archived",
        company=locked.company,
        actor=actor,
        entity_type=PAGE_ENTITY,
        entity_id=locked.pk,
        entity_label=f"{locked.content_type}:{locked.slug}",
        severity="notice",
        request=request,
    )
    _invalidate(locked)


def reorder_pages(
    company, content_type: str, ordered_ids: list[Any], *, actor=None, request=None
) -> list[PublicContentPage]:
    ids = [str(value) for value in ordered_ids]
    if len(ids) != len(set(ids)):
        raise err.ValidationError(
            "Тартиб такрор дорад.",
            details=[{"field": "page_ids", "code": "CONTENT_ORDER_INVALID"}],
        )
    with transaction.atomic():
        rows = list(
            PublicContentPage.objects.for_company(company)
            .select_for_update()
            .filter(content_type=content_type)
            .order_by("display_order", "created_at")
        )
        by_id = {str(row.pk): row for row in rows}
        if set(ids) != set(by_id):
            raise err.ValidationError(
                "Тартиб бояд ҳамаи саҳифаҳои ҳамин навъро маҳз як бор дар бар гирад.",
                details=[{"field": "page_ids", "code": "CONTENT_ORDER_INVALID"}],
            )
        ordered = [by_id[value] for value in ids]
        # Ду гузариш: аввал ба диапазони «холӣ», баъд ба тартиби ниҳоӣ —
        # вагарна ҳангоми мавҷудияти unique-и оянда дар ``display_order``
        # бархӯрди муваққатӣ рух медод.
        PublicContentPage.objects.filter(pk__in=[row.pk for row in ordered]).update(
            display_order=Case(
                *[When(pk=row.pk, then=100_000 + index) for index, row in enumerate(ordered)]
            )
        )
        for index, row in enumerate(ordered):
            row.display_order = index
        PublicContentPage.objects.bulk_update(ordered, ["display_order"])
    audit.record(
        "public_site.content_pages_reordered",
        company=company,
        actor=actor,
        entity_type=PAGE_ENTITY,
        entity_id="",
        entity_label=content_type,
        new_values={"count": len(ids)},
        request=request,
    )
    bump_generation(str(company.id))
    site_cache.invalidate_for_company(str(company.id))
    return ordered


# =============================================================================
# Нашр
# =============================================================================
def publish_blockers(page: PublicContentPage) -> list[str]:
    """ЯГОНА ҷое, ки медонад «чаро ин саҳифа нашр намешавад».

    Ҳам ``publish_page``, ҳам task-и ҷадвал ва ҳам dashboard аз ҳамин рӯйхат
    истифода мебаранд — ду нусхаи қоида ҳатман аз ҳам дур мешуданд.
    """
    blockers: list[str] = []
    site = page.site
    company = page.company
    if getattr(company, "deleted_at", None) is not None or company.status != "active":
        blockers.append("company_not_active")
    if not site.is_enabled or site.status != PublicSiteSettings.Status.PUBLISHED:
        blockers.append("site_not_published")
    if not feature_enabled(site, page.content_type):
        blockers.append("feature_disabled")
    if page.content_type == PublicContentPage.ContentType.PAGE and page.slug in (
        RESERVED_PAGE_SLUGS
    ):
        blockers.append("slug_reserved")

    default_locale = site.default_locale
    translations = {row.locale: row for row in page.translations.all()}
    default_translation = translations.get(default_locale)
    if default_translation is None:
        blockers.append("default_translation_required")
    else:
        if not default_translation.title.strip():
            blockers.append("title_required")
        needs_body = page.content_type in (
            PublicContentPage.ContentType.NEWS,
            PublicContentPage.ContentType.BLOG,
            PublicContentPage.ContentType.FAQ,
            PublicContentPage.ContentType.PAGE,
        )
        if needs_body and not html_to_text(default_translation.body_html):
            blockers.append("body_required")

    if page.content_type == PublicContentPage.ContentType.BANNER:
        if not page.banner_placement:
            blockers.append("banner_placement_required")
        if page.cover_image_id is None:
            blockers.append("banner_image_required")

    for field in ("cover_image", "og_image"):
        file_object = getattr(page, field, None)
        if file_object is None:
            continue
        if str(file_object.company_id) != str(company.id):
            blockers.append(f"{field}_wrong_tenant")
        elif file_object.is_private:
            blockers.append(f"{field}_not_public")
    return list(dict.fromkeys(blockers))


def _translation_payload(row: PublicContentTranslation, page: PublicContentPage) -> dict[str, Any]:
    summary = row.summary.strip() or excerpt(row.body_html, limit=200)
    return {
        "locale": row.locale,
        "title": row.title,
        "summary": summary,
        "body_html": row.body_html,
        "seo_title": row.seo_title or row.title,
        "seo_description": row.seo_description or summary,
        "cta_label": row.cta_label,
        "cta_url": row.cta_url,
        "image_alt": row.image_alt,
    }


def build_snapshot(page: PublicContentPage) -> dict[str, Any]:
    """Snapshot-и атомарии саҳифа барои ҳамаи локалҳои сайт.

    Танҳо мазмуни ТАҲРИРШАВАНДА ях мешавад. Медиа ҚАСДАН ҳамчун ID нигоҳ дошта
    мешавад, на URL: URL-и presigned мӯҳлат дорад ва snapshot-и «ях» пас аз як
    соат пайванди мурда медод.
    """
    translations = {row.locale: row for row in page.translations.all()}
    default_locale = page.site.default_locale
    locales: dict[str, Any] = {}
    for locale in page.site.supported_locales or [default_locale]:
        row = translations.get(locale) or translations.get(default_locale)
        if row is None:
            continue
        locales[locale] = _translation_payload(row, page)
    return {
        "schema_version": 1,
        "locales": locales,
        "category": (
            {
                "slug": page.category.slug,
                "labels": {
                    locale: page.category.label(locale)
                    for locale in (page.site.supported_locales or [default_locale])
                },
            }
            if page.category is not None
            else None
        ),
    }


def publish_page(
    page: PublicContentPage,
    *,
    expected_version: int | None = None,
    actor=None,
    request=None,
    scheduled: bool = False,
) -> PublicContentPage:
    """Саҳифаро ба омма мебарорад ва snapshot-ро атомарӣ менависад."""
    with transaction.atomic():
        locked = (
            PublicContentPage.objects.select_for_update(of=("self",))
            .select_related("site", "company", "category", "cover_image", "og_image")
            .get(pk=page.pk)
        )
        _check_version(expected_version, locked.row_version)
        blockers = publish_blockers(locked)
        if blockers:
            raise err.BusinessRuleViolation(
                "Саҳифа барои нашр тайёр нест.",
                details={"reason": "CONTENT_PUBLISH_VALIDATION_FAILED", "missing": blockers},
            )
        now = timezone.now()
        locked.published_snapshot = build_snapshot(locked)
        locked.status = PublicContentPage.Status.PUBLISHED
        locked.published_at = now
        locked.published_by = actor
        # Ҷадвали publish-и иҷрошуда пок мешавад — вагарна task онро ҳар давр
        # аз нав «нашр» мекард ва ``published_at`` беохир навсозӣ мешуд.
        locked.publish_at = None
        locked.bump_version()
        locked.full_clean()
        locked.save()
        audit.record(
            "public_site.content_page_published",
            company=locked.company,
            actor=actor,
            entity_type=PAGE_ENTITY,
            entity_id=locked.pk,
            entity_label=f"{locked.content_type}:{locked.slug}",
            severity="notice",
            source="scheduler" if scheduled else "api",
            request=request,
        )
    _invalidate(locked)
    return locked


def unpublish_page(
    page: PublicContentPage,
    *,
    expected_version: int | None = None,
    actor=None,
    request=None,
    scheduled: bool = False,
) -> PublicContentPage:
    with transaction.atomic():
        locked = PublicContentPage.objects.select_for_update().get(pk=page.pk)
        _check_version(expected_version, locked.row_version)
        locked.status = PublicContentPage.Status.UNPUBLISHED
        locked.unpublish_at = None
        locked.bump_version()
        locked.save(update_fields=["status", "unpublish_at", "row_version", "updated_at"])
        audit.record(
            "public_site.content_page_unpublished",
            company=locked.company,
            actor=actor,
            entity_type=PAGE_ENTITY,
            entity_id=locked.pk,
            entity_label=f"{locked.content_type}:{locked.slug}",
            severity="notice",
            source="scheduler" if scheduled else "api",
            request=request,
        )
    _invalidate(locked)
    return locked


def run_scheduled_transitions(*, now=None, limit: int = 500) -> dict[str, Any]:
    """Гузаришҳои ҷадвалбандӣшуда — маҳз ҳамон қоидаҳои publish/unpublish.

    Идемпотент аст: ``publish_at``/``unpublish_at`` пас аз иҷро пок мешаванд,
    бинобар ин иҷрои такрорӣ (ё ду worker-и ҳамзамон) ҳамон сатрро ду бор
    коркард намекунад — сатр бо ``select_for_update`` қулф мешавад ва дуюмаш
    аллакай ҳолати нав мебинад.

    Саҳифае, ки бо сабаби волидайн (сайт нанашршуда, feature хомӯш) нашр
    намешавад, ҲОЛАТИ ХУДРО НИГОҲ МЕДОРАД ва ҷадвалаш пок НАМЕШАВАД: он
    ҳамин ки монеа бартараф шавад, дар давраи навбатӣ нашр мешавад. Сабтҳои
    ноком дар лог бо шумора меафтанд, вале як саҳифаи вайрон тамоми давраро
    нашикананд.
    """
    moment = now or timezone.now()
    published = 0
    unpublished = 0
    skipped: list[str] = []

    due_publish = (
        PublicContentPage.objects.filter(
            publish_at__isnull=False,
            publish_at__lte=moment,
            status__in=(PublicContentPage.Status.DRAFT, PublicContentPage.Status.UNPUBLISHED),
        )
        .select_related("site", "company")
        .order_by("publish_at")[:limit]
    )
    for row in list(due_publish):
        try:
            publish_page(row, actor=None, scheduled=True)
            published += 1
        except err.AppError:
            skipped.append(str(row.public_id))
        except DjangoValidationError:
            skipped.append(str(row.public_id))

    due_unpublish = (
        PublicContentPage.objects.filter(
            unpublish_at__isnull=False,
            unpublish_at__lte=moment,
            status=PublicContentPage.Status.PUBLISHED,
        )
        .select_related("site", "company")
        .order_by("unpublish_at")[:limit]
    )
    for row in list(due_unpublish):
        unpublish_page(row, actor=None, scheduled=True)
        unpublished += 1

    if skipped:
        log.warning(
            "public_content_schedule_skipped",
            extra={"event": "content_schedule_skipped", "count": len(skipped)},
        )
    return {"published": published, "unpublished": unpublished, "skipped": len(skipped)}


# =============================================================================
# Preview
# =============================================================================
def issue_preview_token(page: PublicContentPage, *, actor, request=None) -> tuple[str, int]:
    """Токени кӯтоҳмуддати пешнамоиш, ки ба tenant ВА actor баста аст.

    Худи токен ҳеҷ маълумоти домен надорад. Ҳангоми истифода ҳам узвияти
    ФАЪОЛ ва ҳам иҷозати ``public_site.preview`` аз нав санҷида мешаванд —
    гирифтани иҷозат токенро ФАВРАН мекушад.
    """
    token = signing.dumps(
        {
            "company_id": str(page.company_id),
            "page_id": str(page.pk),
            "actor_id": str(actor.pk),
        },
        salt=PREVIEW_SALT,
        compress=True,
    )
    audit.record(
        "public_site.content_preview_token_issued",
        company=page.company,
        actor=actor,
        entity_type=PAGE_ENTITY,
        entity_id=page.pk,
        entity_label=f"{page.content_type}:{page.slug}",
        request=request,
    )
    return token, PREVIEW_MAX_AGE_SECONDS


def preview_payload(token: str, *, company, locale: str) -> dict[str, Any]:
    """Мазмуни ЗИНДАи draft барои токени эътибордор.

    Ҳар нокомии ғайримӯҳлатӣ ЯК ХАТОи якхела медиҳад — фарқи «токен нодуруст»
    ва «саҳифа нест» худаш маълумот медод.
    """
    invalid = err.InvalidCredentials(
        "Токени пешнамоиш эътибор надорад.", details={"reason": "CONTENT_PREVIEW_INVALID"}
    )
    try:
        data = signing.loads(token, salt=PREVIEW_SALT, max_age=PREVIEW_MAX_AGE_SECONDS)
    except signing.SignatureExpired as exc:
        raise err.InvalidCredentials(
            "Мӯҳлати токени пешнамоиш гузашт.",
            details={"reason": "CONTENT_PREVIEW_EXPIRED"},
        ) from exc
    except signing.BadSignature as exc:
        raise invalid from exc
    if str(data.get("company_id")) != str(company.id):
        raise invalid
    page = (
        PublicContentPage.objects.for_company(company)
        .select_related("site", "company", "category", "cover_image", "og_image")
        .prefetch_related("translations")
        .filter(pk=data.get("page_id"))
        .first()
    )
    if page is None:
        raise invalid

    from apps.memberships.models import Membership
    from apps.permissions.services import authz

    membership = (
        Membership.objects.for_company(company)
        .filter(user_id=data.get("actor_id"), status=Membership.Status.ACTIVE)
        .first()
    )
    if not authz.has_permission(membership, PREVIEW_PERMISSION):
        raise invalid
    return _detail_payload_from_live(page, locale)


# =============================================================================
# Сарҳади оммавӣ
# =============================================================================
def published_queryset(company, content_type: str) -> QuerySet[PublicContentPage]:
    """ЯГОНА селектори мазмуни оммавӣ. Ҳар рӯйхат аз ҳамин мегузарад."""
    return (
        PublicContentPage.objects.for_company(company)
        .filter(content_type=content_type, status=PublicContentPage.Status.PUBLISHED)
        .select_related("category", "cover_image", "og_image")
    )


def _active_promotion_filter(moment) -> Q:
    """Аксия танҳо дар тирезаи худ намоён аст.

    Тиреза ихтиёрист: аксияи бе сана ҳамеша фаъол аст. Вале аксияи гузашта
    ҲЕҶ ГОҲ намоён намемонад — вагарна муштарӣ шартҳои беэътиборро мехонд.
    """
    return (Q(promo_starts_at__isnull=True) | Q(promo_starts_at__lte=moment)) & (
        Q(promo_ends_at__isnull=True) | Q(promo_ends_at__gt=moment)
    )


def _snapshot_locales(page: PublicContentPage) -> dict[str, dict[str, Any]]:
    """Блоки ``locales``-и snapshot ҳамчун dict-и кафолатнок.

    Snapshot майдони JSON аст ва метавонад аз миграцияи қадимӣ ё аз дасти
    беэҳтиёт шакли дигар гирад; ҳар хонанда ба ҷои се санҷиши такрорӣ ҳамин
    як функсияро истифода мебарад.
    """
    snapshot = page.published_snapshot
    if not isinstance(snapshot, dict):
        return {}
    locales = snapshot.get("locales")
    if not isinstance(locales, dict):
        return {}
    return {key: value for key, value in locales.items() if isinstance(value, dict)}


def _snapshot_category(page: PublicContentPage) -> dict[str, Any] | None:
    snapshot = page.published_snapshot
    if not isinstance(snapshot, dict):
        return None
    category = snapshot.get("category")
    return category if isinstance(category, dict) else None


def _card_payload(page: PublicContentPage, locale: str, company) -> dict[str, Any]:
    """Корти рӯйхат — allowlist-и ОШКОРО, ҳеҷ ID-и дохилӣ."""
    locales = _snapshot_locales(page)
    default_locale = page.site.default_locale
    content: dict[str, Any] = locales.get(locale) or locales.get(default_locale) or {}
    category = _snapshot_category(page)
    return {
        "public_id": str(page.public_id),
        "slug": page.slug,
        "content_type": page.content_type,
        "title": content.get("title", ""),
        "summary": content.get("summary", ""),
        "image": _public_file_url(page.cover_image, company),
        "image_alt": content.get("image_alt", ""),
        "published_at": page.published_at.isoformat() if page.published_at else None,
        "is_featured": bool(page.is_featured),
        "category": (
            {
                "slug": category.get("slug", ""),
                "label": (category.get("labels") or {}).get(locale)
                or (category.get("labels") or {}).get(default_locale)
                or "",
            }
            if category
            else None
        ),
        "detail_path": _detail_path(page, locale),
        "promo": (
            {
                "badge": page.promo_badge or "",
                "starts_at": page.promo_starts_at.isoformat() if page.promo_starts_at else None,
                "ends_at": page.promo_ends_at.isoformat() if page.promo_ends_at else None,
            }
            if page.content_type == PublicContentPage.ContentType.PROMOTION
            else None
        ),
        "banner": (
            {
                "placement": page.banner_placement,
                "link_url": page.banner_link_url or None,
            }
            if page.content_type == PublicContentPage.ContentType.BANNER
            else None
        ),
        "cta": (
            {"label": content.get("cta_label", ""), "url": content.get("cta_url", "")}
            if content.get("cta_label") and content.get("cta_url")
            else None
        ),
    }


#: Навъ → сегменти роҳи frontend. ``faq``/``banner`` саҳифаи ҷудогона
#: НАДОРАНД — онҳо дар рӯйхати худ пурра нишон дода мешаванд, бинобар ин
#: ``detail_path``-и онҳо ``None`` аст ва корт пайванди мурда намесозад.
DETAIL_ROUTE_BY_TYPE: dict[str, str | None] = {
    "news": "news",
    "blog": "blog",
    "faq": None,
    "promotion": "promotions",
    "banner": None,
    "page": "",
}


def _detail_path(page: PublicContentPage, locale: str) -> str | None:
    segment = DETAIL_ROUTE_BY_TYPE.get(page.content_type)
    if segment is None:
        return None
    if segment == "":
        return f"/{locale}/{page.slug}"
    return f"/{locale}/{segment}/{page.slug}"


def _detail_payload(page: PublicContentPage, locale: str) -> dict[str, Any]:
    """Тафсилот аз SNAPSHOT (роҳи оммавӣ)."""
    locales = _snapshot_locales(page)
    default_locale = page.site.default_locale
    content: dict[str, Any] = locales.get(locale) or locales.get(default_locale) or {}
    card = _card_payload(page, locale, page.company)
    card.update(
        {
            "body_html": content.get("body_html", ""),
            "seo": {
                "title": content.get("seo_title", "") or content.get("title", ""),
                "description": content.get("seo_description", "") or content.get("summary", ""),
                # og:image → metadata-и Next.js → crawler берун аз саҳифа:
                # суроғаи МУТЛАҚ, на роҳи origin-нисбӣ (ниг. `_public_file_url`).
                "og_image": _public_file_url(page.og_image, page.company, absolute=True)
                or _public_file_url(page.cover_image, page.company, absolute=True),
            },
            "locale": locale,
            "available_locales": sorted(locales),
        }
    )
    return card


def _detail_payload_from_live(page: PublicContentPage, locale: str) -> dict[str, Any]:
    """Тафсилот аз ҷадвали ЗИНДА — ТАНҲО барои preview-и имзошуда.

    Маънои худи пешнамоиш ҳамин аст: муаллиф draft-и худро мебинад. Ин роҳ
    ҳеҷ гоҳ ба cache намеафтад ва ҳеҷ гоҳ аз endpoint-и оммавии бе токен
    дастрас намешавад.
    """
    frozen = deepcopy(page.published_snapshot)
    try:
        page.published_snapshot = build_snapshot(page)
        return _detail_payload(page, locale)
    finally:
        page.published_snapshot = frozen


def list_payload(
    site: PublicSiteSettings,
    *,
    content_type: str,
    locale: str,
    page_number: int = 1,
    page_size: int = DEFAULT_LIST_PAGE_SIZE,
    category: str | None = None,
    sort: str = "newest",
    featured_only: bool = False,
) -> dict[str, Any]:
    """Рӯйхати оммавии як навъи мазмун (бо cache)."""
    require_feature(site, content_type)
    if content_type not in CONTENT_TYPES:
        raise err.NotFound("Навъи мазмун ёфт нашуд.", details={"reason": "CONTENT_TYPE_INVALID"})
    if sort not in SORT_CHOICES:
        raise err.ValidationError(
            "Тартиби дастгиринашаванда.",
            details=[{"field": "sort", "code": "CONTENT_SORT_INVALID"}],
        )
    if page_size not in (12, 24, 36, 48):
        raise err.ValidationError(
            "Андозаи саҳифаи дастгиринашаванда.",
            details=[{"field": "page_size", "code": "CONTENT_PAGE_SIZE_INVALID"}],
        )
    company = site.company
    key = _payload_key(
        f"list:{content_type}",
        company.id,
        locale,
        {
            "page": page_number,
            "page_size": page_size,
            "category": category or "",
            "sort": sort,
            "featured": featured_only,
        },
    )
    cached = _cache_get(key)
    if isinstance(cached, dict):
        return cached

    queryset = published_queryset(company, content_type)
    if category:
        queryset = queryset.filter(category__slug__iexact=category, category__is_active=True)
    if featured_only:
        queryset = queryset.filter(is_featured=True)
    if content_type == PublicContentPage.ContentType.PROMOTION:
        queryset = queryset.filter(_active_promotion_filter(timezone.now()))

    # Tie-breaker-и ҲАТМӢ дар ҳар тартиб: бе он як сатр метавонист дар ду
    # саҳифа пайдо шавад (ҳамон камбудии Phase 4.5).
    orderings = {
        "newest": ("-published_at", "display_order", "public_id"),
        "oldest": ("published_at", "display_order", "public_id"),
        "order": ("display_order", "-published_at", "public_id"),
        "featured": ("-is_featured", "display_order", "-published_at", "public_id"),
    }
    queryset = queryset.order_by(*orderings[sort])

    total = queryset.count()
    total_pages = max(1, (total + page_size - 1) // page_size)
    if page_number < 1 or (total > 0 and page_number > total_pages):
        raise err.NotFound(
            "Саҳифа берун аз ҳудуд аст.",
            details={"reason": "CONTENT_PAGE_OUT_OF_RANGE", "total_pages": total_pages},
        )
    offset = (page_number - 1) * page_size
    rows = list(queryset[offset : offset + page_size])
    payload = {
        "content_type": content_type,
        "locale": locale,
        "count": total,
        "page": page_number,
        "page_size": page_size,
        "total_pages": total_pages,
        "results": [_card_payload(row, locale, company) for row in rows],
        "categories": category_options(company, content_type, locale),
    }
    _cache_set(key, payload)
    return payload


def category_options(company, content_type: str, locale: str) -> list[dict[str, Any]]:
    """Категорияҳое, ки ВОҚЕАН мазмуни нашршуда доранд.

    Категорияи холӣ ба филтр намебарояд — вагарна меҳмон рубрикаеро мезад, ки
    ҳамеша натиҷаи холӣ медод.
    """
    used = set(
        published_queryset(company, content_type)
        .exclude(category__isnull=True)
        .values_list("category_id", flat=True)
    )
    if not used:
        return []
    rows = (
        PublicContentCategory.objects.for_company(company)
        .filter(pk__in=used, content_type=content_type, is_active=True)
        .order_by("order", "slug")
    )
    return [{"slug": row.slug, "label": row.label(locale)} for row in rows]


def detail_payload(site: PublicSiteSettings, *, content_type: str, slug: str, locale: str):
    """Тафсилоти як воҳиди мазмуни нашршуда.

    «Ёфт нашуд» ва «нашр нашуд» ҚАСДАН як ҷавоб медиҳанд: фарқи онҳо худаш
    мавҷудияти draft-ро ошкор мекард.
    """
    require_feature(site, content_type)
    company = site.company
    key = _payload_key(f"detail:{content_type}", company.id, locale, {"slug": slug.lower()})
    cached = _cache_get(key)
    if isinstance(cached, dict):
        return cached
    page = (
        published_queryset(company, content_type)
        .select_related("site")
        .filter(slug__iexact=slug)
        .first()
    )
    if page is None:
        raise err.NotFound("Саҳифа ёфт нашуд.", details={"reason": "CONTENT_NOT_FOUND"})
    payload = _detail_payload(page, locale)
    _cache_set(key, payload)
    return payload


def banners_payload(site: PublicSiteSettings, *, locale: str, placement: str | None = None):
    """Баннерҳои фаъоли ҷойгиршавии додашуда (ё ҳамааш)."""
    company = site.company
    queryset = published_queryset(company, PublicContentPage.ContentType.BANNER)
    if placement:
        if placement not in PublicContentPage.BannerPlacement.values:
            raise err.ValidationError(
                "Ҷойгиршавии дастгиринашаванда.",
                details=[{"field": "placement", "code": "BANNER_PLACEMENT_INVALID"}],
            )
        queryset = queryset.filter(banner_placement=placement)
    rows = queryset.order_by("display_order", "-published_at", "public_id")[:20]
    return {"results": [_card_payload(row, locale, company) for row in rows]}


def sitemap_entries(site: PublicSiteSettings) -> list[dict[str, Any]]:
    """Сабтҳои sitemap-и мазмун — ТАНҲО он чи воқеан саҳифаи худро дорад.

    ``faq``/``banner`` route-и тафсилот надоранд, бинобар ин ба sitemap
    намеафтанд; рӯйхатҳо (``/news``, ``/blog``, ``/faq``, ``/promotions``)
    танҳо вақте меафтанд, ки феатура фаъол ва ақаллан як сатри нашршуда бошад
    — sitemap-и «саҳифаи холӣ» бюҷети crawl-ро беҳуда мехӯрад.
    """
    locales = [loc for loc in (site.supported_locales or []) if loc]
    entries: list[dict[str, Any]] = []

    def _add(route: str, suffix: str, lastmod: Any) -> None:
        for locale in locales:
            entries.append(
                {
                    "route": route,
                    "locale": locale,
                    "path": f"/{locale}{suffix}",
                    "alternates": [{"locale": alt, "path": f"/{alt}{suffix}"} for alt in locales],
                    "lastmod": lastmod,
                }
            )

    company = site.company
    for content_type, segment in (
        ("news", "/news"),
        ("blog", "/blog"),
        ("faq", "/faq"),
        ("promotion", "/promotions"),
    ):
        if not feature_enabled(site, content_type):
            continue
        rows = published_queryset(company, content_type)
        if not rows.exists():
            continue
        _add(f"content_{content_type}_list", segment, site.updated_at)
        if DETAIL_ROUTE_BY_TYPE.get(content_type) is None:
            continue
        for row in rows.order_by("display_order", "public_id"):
            _add(f"content_{content_type}_detail", f"{segment}/{row.slug}", row.updated_at)

    for row in published_queryset(company, "page").order_by("display_order", "public_id"):
        _add("content_page", f"/{row.slug}", row.updated_at)
    return entries


# =============================================================================
# Payload-и дохилӣ (dashboard)
# =============================================================================
def internal_page_payload(page: PublicContentPage) -> dict[str, Any]:
    return {
        "id": str(page.pk),
        "public_id": str(page.public_id),
        "content_type": page.content_type,
        "slug": page.slug,
        "status": page.status,
        "category": str(page.category_id) if page.category_id else None,
        "display_order": page.display_order,
        "is_featured": page.is_featured,
        "cover_image": str(page.cover_image_id) if page.cover_image_id else None,
        "og_image": str(page.og_image_id) if page.og_image_id else None,
        "publish_at": page.publish_at,
        "unpublish_at": page.unpublish_at,
        "published_at": page.published_at,
        "promo_starts_at": page.promo_starts_at,
        "promo_ends_at": page.promo_ends_at,
        "promo_badge": page.promo_badge,
        "banner_placement": page.banner_placement,
        "banner_link_url": page.banner_link_url,
        "row_version": page.row_version,
        "publish_blockers": publish_blockers(page),
        "translations": [
            {
                "locale": row.locale,
                **{field: getattr(row, field) for field in TRANSLATION_FIELDS},
                "row_version": row.row_version,
            }
            for row in sorted(page.translations.all(), key=lambda item: item.locale)
        ],
    }


def internal_category_payload(row: PublicContentCategory) -> dict[str, Any]:
    return {
        "id": str(row.pk),
        "content_type": row.content_type,
        "slug": row.slug,
        "name_tg": row.name_tg,
        "name_ru": row.name_ru,
        "name_en": row.name_en,
        "order": row.order,
        "is_active": row.is_active,
        "row_version": row.row_version,
    }
