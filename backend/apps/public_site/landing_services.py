"""Domain services for the tenant landing-page CMS and public snapshot."""

from __future__ import annotations

import logging
import re
from copy import deepcopy
from typing import Any

from django.core import signing
from django.db import IntegrityError, transaction
from django.db.models import Case, Count, Min, Prefetch, Q, When
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.files.models import FileObject
from apps.projects.models import Project, ProjectPublicProfile
from apps.properties import public_catalog, public_services
from apps.properties.models import Building, Unit

from . import cache as site_cache
from .landing_schemas import (
    SECTION_TYPES,
    validate_plain_text,
    validate_settings,
    validate_translation_items,
)
from .models import (
    LandingPage,
    LandingPageSection,
    LandingPageSectionTranslation,
    LandingPageTranslation,
    Partner,
    Testimonial,
)
from .serializers_public import _public_file_url
from .services import _resolve_file, ensure_site_settings

log = logging.getLogger("buildhub.public_site")

VIEW_PERMISSION = "public_site.view"
MANAGE_PERMISSION = "public_site.manage"
TRANSLATE_PERMISSION = "public_site.manage"
FEATURED_PERMISSION = "public_site.manage"
PREVIEW_PERMISSION = "public_site.preview"
PUBLISH_PERMISSION = "public_site.publish"
PAGE_ENTITY = "public_site_landing_page"
SECTION_ENTITY = "public_site_landing_section"
PREVIEW_SALT = "buildhub.public-site.homepage-preview.v1"
PREVIEW_MAX_AGE_SECONDS = 900
MAX_SECTIONS = 30


def ensure_landing_page(company) -> LandingPage:
    existing = LandingPage.objects.for_company(company).filter(is_homepage=True).first()
    if existing is not None:
        return existing
    site = ensure_site_settings(company)
    try:
        with transaction.atomic():
            return LandingPage.objects.create(
                company=company,
                site=site,
                title=site.site_name or company.name,
                seo_title=site.seo_title,
                seo_description=site.seo_description,
            )
    except IntegrityError:
        return LandingPage.objects.for_company(company).get(is_homepage=True)


def _clean_translation(section_type: str, raw: dict[str, Any]) -> dict[str, Any]:
    locale = str(raw.get("locale") or "").strip().lower()
    if locale not in ("tg", "ru", "en"):
        raise err.ValidationError(
            "Locale is unsupported.", details=[{"field": "locale", "code": "invalid_locale"}]
        )
    return {
        "locale": locale,
        "eyebrow": validate_plain_text(raw.get("eyebrow", ""), field="eyebrow", maximum=120),
        "title": validate_plain_text(raw.get("title", ""), field="title", maximum=255),
        "subtitle": validate_plain_text(raw.get("subtitle", ""), field="subtitle", maximum=320),
        "body": validate_plain_text(raw.get("body", ""), field="body", maximum=4000),
        "primary_cta_label": validate_plain_text(
            raw.get("primary_cta_label", ""), field="primary_cta_label", maximum=100
        ),
        "secondary_cta_label": validate_plain_text(
            raw.get("secondary_cta_label", ""), field="secondary_cta_label", maximum=100
        ),
        "image_alt": validate_plain_text(raw.get("image_alt", ""), field="image_alt", maximum=255),
        "items": validate_translation_items(section_type, raw.get("items", [])),
    }


def _replace_translations(section: LandingPageSection, rows: list[dict[str, Any]]) -> None:
    locales: set[str] = set()
    for raw in rows:
        clean = _clean_translation(section.section_type, raw)
        locale = clean.pop("locale")
        if locale in locales:
            raise err.ValidationError(
                "Locale is duplicated.",
                details=[{"field": "translations", "code": "duplicate_locale"}],
            )
        locales.add(locale)
        row, _created = LandingPageSectionTranslation.objects.update_or_create(
            company=section.company,
            section=section,
            locale=locale,
            defaults=clean,
        )
        row.full_clean()
    LandingPageSectionTranslation.objects.filter(section=section).exclude(
        locale__in=locales
    ).delete()


def _set_featured(section: LandingPageSection, data: dict[str, Any]) -> None:
    mappings = (
        ("featured_project_ids", "featured_projects", Project),
        ("featured_unit_ids", "featured_units", Unit),
        ("testimonial_ids", "testimonials", Testimonial),
        ("partner_ids", "partners", Partner),
    )
    for input_name, relation_name, model in mappings:
        if input_name not in data:
            continue
        values = list(dict.fromkeys(data[input_name] or []))
        rows = list(model.objects.for_company(section.company).filter(pk__in=values))
        if len(rows) != len(values):
            raise err.ValidationError(
                "Selected item is not owned by this tenant.",
                details=[{"field": input_name, "code": "FEATURED_ITEM_WRONG_TENANT"}],
            )
        getattr(section, relation_name).set(rows)


def _next_position(page: LandingPage) -> int:
    current = page.sections.aggregate(value=Min("position"))
    if current["value"] is None:
        return 0
    last = page.sections.order_by("-position").values_list("position", flat=True).first()
    return int(last or 0) + 1


def create_section(
    page: LandingPage, data: dict[str, Any], *, actor=None, request=None
) -> LandingPageSection:
    if page.sections.count() >= MAX_SECTIONS:
        raise err.ValidationError(
            "Homepage has reached its section limit.",
            details=[{"field": "sections", "code": "max_items"}],
        )
    section_type = data.get("section_type")
    if section_type not in SECTION_TYPES:
        raise err.ValidationError(
            "Unsupported section type.",
            details=[{"field": "section_type", "code": "SECTION_TYPE_INVALID"}],
        )
    translations = list(data.pop("translations", []))
    featured = {key: data.pop(key) for key in list(data) if key.endswith("_ids")}
    allowed = {
        "section_type",
        "is_enabled",
        "layout_variant",
        "background_variant",
        "anchor_id",
        "settings",
        "image",
    }
    unknown = sorted(set(data) - allowed)
    if unknown:
        raise err.ValidationError(
            "Unknown section field.",
            details=[{"field": key, "code": "unknown_field"} for key in unknown],
        )
    with transaction.atomic():
        locked_page = LandingPage.objects.select_for_update().get(pk=page.pk)
        if locked_page.sections.count() >= MAX_SECTIONS:
            raise err.ValidationError(
                "Homepage has reached its section limit.",
                details=[{"field": "sections", "code": "max_items"}],
            )
        image = (
            _resolve_file(locked_page.company, data.get("image"), field="image")
            if data.get("image")
            else None
        )
        section = LandingPageSection(
            company=locked_page.company,
            landing_page=locked_page,
            section_type=section_type,
            position=_next_position(locked_page),
            is_enabled=bool(data.get("is_enabled", True)),
            layout_variant=data.get("layout_variant", ""),
            background_variant=data.get("background_variant", "default"),
            anchor_id=str(data.get("anchor_id", "")).strip(),
            settings=validate_settings(section_type, data.get("settings", {})),
            image=image,
        )
        section.full_clean()
        section.save()
        _replace_translations(section, translations)
        _set_featured(section, featured)
        locked_page.bump_version()
        locked_page.save(update_fields=["row_version", "updated_at"])
        audit.record(
            "public_site.section_created",
            company=locked_page.company,
            actor=actor,
            entity_type=SECTION_ENTITY,
            entity_id=section.pk,
            entity_label=section.section_type,
            request=request,
        )
    site_cache.invalidate_for_company(locked_page.company)
    return section


def update_section(
    section: LandingPageSection, data: dict[str, Any], *, actor=None, request=None
) -> LandingPageSection:
    expected = data.pop("expected_version", None)
    if expected is not None and int(expected) != section.row_version:
        raise err.Conflict("Stale section version.", details={"reason": "STALE_VERSION"})
    translations = data.pop("translations", None)
    featured = {key: data.pop(key) for key in list(data) if key.endswith("_ids")}
    allowed = {
        "is_enabled",
        "layout_variant",
        "background_variant",
        "anchor_id",
        "settings",
        "image",
    }
    unknown = sorted(set(data) - allowed)
    if unknown:
        raise err.ValidationError(
            "Unknown section field.",
            details=[{"field": key, "code": "unknown_field"} for key in unknown],
        )
    with transaction.atomic():
        locked_page = LandingPage.objects.select_for_update().get(pk=section.landing_page_id)
        locked = LandingPageSection.objects.select_for_update().get(
            pk=section.pk, landing_page=locked_page
        )
        if expected is not None and int(expected) != locked.row_version:
            raise err.Conflict("Stale section version.", details={"reason": "STALE_VERSION"})
        for field in ("is_enabled", "layout_variant", "background_variant", "anchor_id"):
            if field in data:
                setattr(locked, field, data[field])
        if "settings" in data:
            locked.settings = validate_settings(locked.section_type, data["settings"])
        if "image" in data:
            locked.image = (
                _resolve_file(locked.company, data["image"], field="image")
                if data["image"]
                else None
            )
        locked.status = LandingPageSection.Status.DRAFT
        locked.bump_version()
        locked.full_clean()
        locked.save()
        if translations is not None:
            _replace_translations(locked, list(translations))
        _set_featured(locked, featured)
        locked_page.bump_version()
        locked_page.save(update_fields=["row_version", "updated_at"])
        audit.record(
            "public_site.section_updated",
            company=locked.company,
            actor=actor,
            entity_type=SECTION_ENTITY,
            entity_id=locked.pk,
            entity_label=locked.section_type,
            new_values={"fields": sorted([*data, *featured])},
            request=request,
        )
    site_cache.invalidate_for_company(locked.company)
    return locked


def delete_section(section: LandingPageSection, *, actor=None, request=None) -> None:
    company = section.company
    page = section.landing_page
    with transaction.atomic():
        locked_page = LandingPage.objects.select_for_update().get(pk=page.pk)
        locked_section = LandingPageSection.objects.select_for_update().get(
            pk=section.pk, landing_page=locked_page
        )
        locked_section.soft_delete(by=actor)
        remaining = list(locked_page.sections.order_by("position", "created_at"))
        _write_positions(remaining)
        locked_page.bump_version()
        locked_page.save(update_fields=["row_version", "updated_at"])
        audit.record(
            "public_site.section_archived",
            company=company,
            actor=actor,
            entity_type=SECTION_ENTITY,
            entity_id=locked_section.pk,
            entity_label=locked_section.section_type,
            request=request,
        )
    site_cache.invalidate_for_company(company)


def duplicate_section(
    section: LandingPageSection, *, actor=None, request=None
) -> LandingPageSection:
    payload = {
        "section_type": section.section_type,
        "is_enabled": False,
        "layout_variant": section.layout_variant,
        "background_variant": section.background_variant,
        "settings": deepcopy(section.settings),
        "image": section.image_id,
        "translations": [
            {
                "locale": row.locale,
                "eyebrow": row.eyebrow,
                "title": row.title,
                "subtitle": row.subtitle,
                "body": row.body,
                "primary_cta_label": row.primary_cta_label,
                "secondary_cta_label": row.secondary_cta_label,
                "image_alt": row.image_alt,
                "items": deepcopy(row.items),
            }
            for row in section.translations.all()
        ],
        "featured_project_ids": list(section.featured_projects.values_list("pk", flat=True)),
        "featured_unit_ids": list(section.featured_units.values_list("pk", flat=True)),
        "testimonial_ids": list(section.testimonials.values_list("pk", flat=True)),
        "partner_ids": list(section.partners.values_list("pk", flat=True)),
    }
    return create_section(section.landing_page, payload, actor=actor, request=request)


def _write_positions(rows: list[LandingPageSection]) -> None:
    if not rows:
        return
    LandingPageSection.objects.filter(pk__in=[row.pk for row in rows]).update(
        position=Case(*[When(pk=row.pk, then=1000 + index) for index, row in enumerate(rows)])
    )
    for index, row in enumerate(rows):
        row.position = index
    LandingPageSection.objects.bulk_update(rows, ["position"])


def reorder_sections(
    page: LandingPage,
    ordered_ids: list[Any],
    *,
    expected_version: int | None = None,
    actor=None,
    request=None,
) -> LandingPage:
    ids = [str(value) for value in ordered_ids]
    if len(ids) != len(set(ids)):
        raise err.ValidationError(
            "Section order contains duplicates.",
            details=[{"field": "section_ids", "code": "SECTION_ORDER_INVALID"}],
        )
    with transaction.atomic():
        locked_page = LandingPage.objects.select_for_update().get(pk=page.pk)
        if expected_version is not None and int(expected_version) != locked_page.row_version:
            raise err.Conflict("Stale page version.", details={"reason": "STALE_VERSION"})
        rows = list(
            LandingPageSection.objects.select_for_update()
            .filter(landing_page=locked_page)
            .order_by("position")
        )
        by_id = {str(row.pk): row for row in rows}
        if set(ids) != set(by_id):
            raise err.ValidationError(
                "Order must contain every section from this homepage exactly once.",
                details=[{"field": "section_ids", "code": "SECTION_ORDER_INVALID"}],
            )
        _write_positions([by_id[value] for value in ids])
        locked_page.bump_version()
        locked_page.save(update_fields=["row_version", "updated_at"])
        audit.record(
            "public_site.sections_reordered",
            company=locked_page.company,
            actor=actor,
            entity_type=PAGE_ENTITY,
            entity_id=locked_page.pk,
            entity_label="homepage",
            new_values={"section_count": len(ids)},
            request=request,
        )
    site_cache.invalidate_for_company(locked_page.company)
    return locked_page


def update_page(
    page: LandingPage, data: dict[str, Any], *, actor=None, request=None
) -> LandingPage:
    expected = data.pop("expected_version", None)
    translations = data.pop("translations", None)
    allowed = {"title", "seo_title", "seo_description", "og_image"}
    unknown = sorted(set(data) - allowed)
    if unknown:
        raise err.ValidationError(
            "Unknown page field.",
            details=[{"field": key, "code": "unknown_field"} for key in unknown],
        )
    with transaction.atomic():
        locked = LandingPage.objects.select_for_update().get(pk=page.pk)
        if expected is not None and int(expected) != locked.row_version:
            raise err.Conflict("Stale page version.", details={"reason": "STALE_VERSION"})
        for field in ("title", "seo_title", "seo_description"):
            if field in data:
                maximum = 320 if field == "seo_description" else 255
                setattr(
                    locked, field, validate_plain_text(data[field], field=field, maximum=maximum)
                )
        if "og_image" in data:
            locked.og_image = (
                _resolve_file(locked.company, data["og_image"], field="og_image")
                if data["og_image"]
                else None
            )
        if translations is not None:
            locales: set[str] = set()
            for raw in translations:
                locale = str(raw.get("locale") or "")
                if locale not in ("tg", "ru", "en") or locale in locales:
                    raise err.ValidationError(
                        "Page locale is invalid or duplicated.",
                        details=[{"field": "translations", "code": "invalid_locale"}],
                    )
                locales.add(locale)
                LandingPageTranslation.objects.update_or_create(
                    company=locked.company,
                    landing_page=locked,
                    locale=locale,
                    defaults={
                        "title": validate_plain_text(
                            raw.get("title", ""), field="title", maximum=255
                        ),
                        "seo_title": validate_plain_text(
                            raw.get("seo_title", ""), field="seo_title", maximum=255
                        ),
                        "seo_description": validate_plain_text(
                            raw.get("seo_description", ""),
                            field="seo_description",
                            maximum=320,
                        ),
                    },
                )
            LandingPageTranslation.objects.filter(landing_page=locked).exclude(
                locale__in=locales
            ).delete()
        locked.bump_version()
        locked.full_clean()
        locked.save()
        audit.record(
            "public_site.homepage_updated",
            company=locked.company,
            actor=actor,
            entity_type=PAGE_ENTITY,
            entity_id=locked.pk,
            entity_label="homepage",
            new_values={"fields": sorted(data)},
            request=request,
        )
    return locked


def _visible_projects_for(
    company, settings: dict[str, Any], manual_ids: list[Any] | None = None
) -> list[Project]:
    base = (
        Project.objects.for_company(company)
        .filter(
            is_active=True,
            status__in=(Project.Status.ACTIVE, Project.Status.COMPLETED),
        )
        .select_related(
            "cover_image",
            "public_profile",
            "public_profile__cover_image",
            "public_profile__hero_image",
        )
        .annotate(
            available_count=Count(
                "units",
                filter=Q(
                    units__status=Unit.Status.AVAILABLE,
                    units__deleted_at__isnull=True,
                    units__building__is_active=True,
                ),
            ),
            # Гейти «filter-what-you-show»: нархи квартираи ``show_price=False``
            # набояд ба ҷамъбаст афтад, вагарна нархи пинҳон аз ҳамин ҷо
            # барқарор мешуд (ниг. ``public_services.unit_price_visible_q``).
            starting_price=Min(
                "units__final_price",
                filter=Q(
                    units__status=Unit.Status.AVAILABLE,
                    units__deleted_at__isnull=True,
                    units__final_price__isnull=False,
                )
                & public_services.unit_price_visible_q("units__"),
            ),
        )
    )
    if settings.get("mode") == "manual":
        ids = list(manual_ids or [])
        if not ids:
            return []
        base = base.filter(pk__in=ids).order_by(
            Case(*[When(pk=value, then=index) for index, value in enumerate(ids)])
        )
    elif settings.get("sort") == "name":
        base = base.order_by("name")
    else:
        base = base.order_by("-created_at", "name")
    return list(base[: int(settings.get("limit", 6))])


def _visible_projects(section: LandingPageSection) -> list[Project]:
    ids = list(section.featured_projects.values_list("pk", flat=True))
    return _visible_projects_for(section.company, section.settings, ids)


def _visible_units_for(
    company, settings: dict[str, Any], manual_ids: list[Any] | None = None
) -> list[Unit]:
    """Квартираҳои блоки «Featured» дар саҳифаи асосӣ.

    Қарордоди Phase 4.5 §5/§111: квартира дар сарҳади оммавӣ ТАНҲО вақте
    пайдо мешавад, ки ``UnitPublicProfile``-и он нашршуда бошад, ва ҳангоми
    ``unpublish`` он ФАВРАН ҳам аз каталог, ҳам аз блоки «Featured» меравад.
    Пеш аз ин ин ҷо танҳо ҳолати ИНВЕНТАРӢ санҷида мешуд — квартираи
    нашрнашуда (ё дастӣ unpublish-шуда) дар саҳифаи асосӣ мемонд ва нарх,
    масоҳат ва расми худро нишон медод. Ҳамон селектори каталог истифода
    мешавад, то ду сарҳад ҳеҷ гоҳ аз ҳам дур нашаванд.
    """
    published_ids = set(
        public_catalog.published_queryset(company).values_list("unit_id", flat=True)
    )
    if not published_ids:
        return []
    base = (
        Unit.objects.for_company(company)
        .filter(
            pk__in=published_ids,
            is_active=True,
            status=Unit.Status.AVAILABLE,
            project__is_active=True,
            project__status__in=(Project.Status.ACTIVE, Project.Status.COMPLETED),
            building__is_active=True,
            building__status__in=(
                Building.Status.PLANNED,
                Building.Status.UNDER_CONSTRUCTION,
                Building.Status.COMPLETED,
                Building.Status.COMMISSIONED,
            ),
        )
        .select_related("project", "building", "cover_image", "public_profile")
    )
    if settings.get("mode") == "manual":
        ids = list(manual_ids or [])
        if not ids:
            return []
        base = base.filter(pk__in=ids).order_by(
            Case(*[When(pk=value, then=index) for index, value in enumerate(ids)])
        )
    elif settings.get("sort") == "price_asc":
        base = base.order_by("final_price", "created_at")
    else:
        base = base.order_by("-created_at")
    return list(base[: int(settings.get("limit", 6))])


def _visible_units(section: LandingPageSection) -> list[Unit]:
    ids = list(section.featured_units.values_list("pk", flat=True))
    return _visible_units_for(section.company, section.settings, ids)


def _project_cards(projects: list[Project], company, locale: str = "tg") -> list[dict[str, Any]]:
    cards = []
    default_locale = getattr(getattr(company, "public_site", None), "default_locale", "tg")
    for project in projects:
        try:
            profile = project.public_profile
        except ProjectPublicProfile.DoesNotExist:
            profile = None
        published = bool(
            profile
            and profile.is_public
            and profile.publication_status == ProjectPublicProfile.Status.PUBLISHED
        )
        public_profile = profile if published else None
        snapshot = (
            public_profile.published_snapshot
            if public_profile is not None and isinstance(public_profile.published_snapshot, dict)
            else {}
        )
        translations = snapshot.get("translations", {})
        translation = translations.get(locale) or translations.get(default_locale) or {}
        image = (
            (public_profile.cover_image or public_profile.hero_image)
            if public_profile is not None
            else None
        ) or project.cover_image
        if public_profile is not None:
            public_units = Unit.objects.for_company(company).filter(
                project=project,
                status=Unit.Status.AVAILABLE,
                is_public=True,
                is_active=True,
                deleted_at__isnull=True,
                building__is_active=True,
                building__deleted_at__isnull=True,
            )
            available_count = public_units.count()
            starting_price = (
                public_profile.starting_price_override
                if public_profile.starting_price_override is not None
                # ЯГОН гейт ин ҷо набуд: ``Min("final_price")``-и ХОМ нархи
                # квартираи ``show_price=False``-ро мебаровард. Агар дар лоиҳа
                # ЯГОНА квартираи дастраси нархпинҳон бошад, ``starting_price``
                # айнан нархи ӯ мешуд.
                else public_units.filter(public_services.unit_price_visible_q()).aggregate(
                    value=Min("final_price")
                )["value"]
            )
        else:
            available_count = int(getattr(project, "available_count", 0) or 0)
            starting_price = getattr(project, "starting_price", None)
        cards.append(
            {
                "slug": (
                    public_profile.public_slug
                    if public_profile is not None
                    else (project.slug or None)
                ),
                "title": translation.get("title") or project.name,
                "location": ", ".join(
                    value for value in (project.city, project.district, project.address) if value
                ),
                "status": translation.get("status_label") or project.status,
                "image": _public_file_url(image, company),
                "starting_price": (str(starting_price) if starting_price is not None else None),
                "currency": project.currency,
                "available_units": available_count,
                "clickable": published,
                "detail_path": (
                    f"/{locale}/projects/{public_profile.public_slug}"
                    if public_profile is not None
                    else None
                ),
            }
        )
    return cards


def _apartment_cards(
    units: list[Unit], company, settings: dict[str, Any] | None = None
) -> list[dict[str, Any]]:
    """Кортҳои блоки «Featured» дар саҳифаи асосӣ.

    Ду сатҳи намоён будан ҷамъ карда мешаванд, ҳарду бо «ва»:

    1. парчамҳои БЛОК (``settings.show_price|show_area|show_status``) — онҳо дар
       муҳаррири саҳифа аллакай мавҷуд буданд, вале ба payload ҳеҷ гоҳ татбиқ
       намешуданд, яъне хомӯш кардани онҳо ҳеҷ таъсире надошт;
    2. парчамҳои ``show_*``-и ``UnitPublicProfile`` — ҳамон маънои каталог
       (қарордоди §4): агар соҳиб нархи як квартираро пинҳон карда бошад, он
       набояд аз тирезаи дигари ҳамон сайт намоён шавад.

    Нарх маҳз тавассути ``public_services.public_price_of`` ҳисоб мешавад —
    ҳамон манбаи ягонаи ҳақиқат, ки каталог истифода мебарад (``final_price``
    → ``current_price`` → ``base_price``, ҳамеша сатр, ҳеҷ гоҳ float).
    """
    block = settings or {}
    block_price = bool(block.get("show_price", True))
    block_area = bool(block.get("show_area", True))
    block_status = bool(block.get("show_status", True))
    cards: list[dict[str, Any]] = []
    for unit in units:
        profile = getattr(unit, "public_profile", None)
        price = public_services.public_price_of(unit, profile) if profile is not None else None
        show_area = block_area and (profile is None or profile.show_area)
        show_floor = profile is None or profile.show_floor
        image = (profile.cover_image if profile is not None else None) or unit.cover_image
        exposed_price = price["price"] if (price is not None and block_price) else None
        cards.append(
            {
                "key": (
                    str(profile.public_slug)
                    if profile is not None and profile.public_slug
                    else f"{unit.project.slug or 'project'}-{unit.pk}"
                ),
                "rooms": unit.rooms,
                "area": (
                    str(unit.total_area) if show_area and unit.total_area is not None else None
                ),
                "floor": unit.floor_number if show_floor else None,
                "project": unit.project.name,
                "building": unit.building.name,
                "price": exposed_price,
                "currency": (unit.currency or "") if exposed_price is not None else "",
                "status": unit.status if block_status else "",
                "image": _public_file_url(image, company),
                "clickable": False,
            }
        )
    return cards


def _action(action: Any, site, features: dict[str, bool]) -> dict[str, Any] | None:
    if not isinstance(action, dict):
        return None
    kind = action.get("type")
    value = action.get("value")
    if kind == "route":
        if value in ("projects", "apartments") and not features.get(value, False):
            return None
        return {"type": "route", "value": value, "new_tab": False}
    if kind == "anchor":
        return {"type": "anchor", "value": f"#{str(value).lstrip('#')}", "new_tab": False}
    if kind == "external":
        return {"type": "external", "value": value, "new_tab": bool(action.get("new_tab"))}
    if value != "settings":
        return None
    if kind == "phone":
        raw = re.sub(r"[^0-9+]", "", site.contact_phone or "")
        return {"type": "external", "value": f"tel:{raw}", "new_tab": False} if raw else None
    if kind == "email":
        return (
            {"type": "external", "value": f"mailto:{site.contact_email}", "new_tab": False}
            if site.contact_email
            else None
        )
    if kind == "whatsapp":
        digits = re.sub(r"\D", "", site.whatsapp or "")
        return (
            {"type": "external", "value": f"https://wa.me/{digits}", "new_tab": True}
            if digits
            else None
        )
    if kind == "telegram":
        username = (site.telegram or "").strip().lstrip("@")
        return (
            {"type": "external", "value": f"https://t.me/{username}", "new_tab": True}
            if re.fullmatch(r"[A-Za-z0-9_]{5,32}", username)
            else None
        )
    return None


def _translation(section: LandingPageSection, locale: str, default_locale: str):
    rows = {row.locale: row for row in section.translations.all()}
    return rows.get(locale) or rows.get(default_locale)


def _section_payload(
    section: LandingPageSection,
    *,
    locale: str,
    default_locale: str,
    site,
    company,
    features: dict[str, bool],
) -> dict[str, Any] | None:
    if section.section_type not in SECTION_TYPES:
        log.warning(
            "unknown_landing_section",
            extra={"event": "unknown_landing_section", "section_type": section.section_type},
        )
        return None
    translation = _translation(section, locale, default_locale)
    if translation is None:
        return None
    content = {
        "eyebrow": translation.eyebrow,
        "title": translation.title,
        "subtitle": translation.subtitle,
        "body": translation.body,
        "primary_cta_label": translation.primary_cta_label,
        "secondary_cta_label": translation.secondary_cta_label,
        "image_alt": translation.image_alt,
        "items": deepcopy(translation.items),
    }
    if section.section_type == "company_intro" and not content["body"]:
        content["body"] = site.description or ""
    settings = deepcopy(section.settings)
    settings["primary_action"] = _action(settings.get("primary_action"), site, features)
    settings["secondary_action"] = _action(settings.get("secondary_action"), site, features)
    payload: dict[str, Any] = {
        "key": section.anchor_id or f"{section.section_type}-{section.position}",
        "type": section.section_type,
        "position": section.position,
        "layout": section.layout_variant or "",
        "background": section.background_variant,
        "anchor": section.anchor_id or None,
        "content": content,
        "settings": settings,
        "image": _public_file_url(section.image, company),
    }
    if section.section_type == "featured_projects":
        payload["projects"] = _project_cards(_visible_projects(section), company, locale)
    elif section.section_type == "featured_apartments":
        payload["apartments"] = _apartment_cards(_visible_units(section), company, settings)
    elif section.section_type == "statistics" and settings.get("mode") == "derived":
        stats = site_cache.compute_company_stats(company)
        labels = {item.get("key"): item.get("label", "") for item in translation.items}
        payload["statistics"] = [
            {"key": key, "value": value, "label": labels.get(key, "")}
            for key, value in stats.items()
            if value > 0
        ]
    elif section.section_type == "testimonials":
        selected = section.testimonials.filter(
            status=Testimonial.Status.PUBLISHED, locale__in=(locale, default_locale)
        ).select_related("avatar")
        payload["testimonials"] = [
            {
                "author": row.author_name,
                "role": row.author_role,
                "quote": row.quote,
                "rating": row.rating,
                "avatar": _public_file_url(row.avatar, company),
            }
            for row in selected[:12]
        ]
    elif section.section_type == "partners":
        payload["partners"] = [
            {
                "name": row.name,
                "logo": _public_file_url(row.logo, company),
                "url": row.public_url or None,
                "alt": getattr(row, f"alt_{locale}", "") or row.name,
            }
            for row in section.partners.filter(status=Partner.Status.PUBLISHED).select_related(
                "logo"
            )[:20]
        ]
    elif section.section_type == "contact_preview":
        payload["contact"] = {
            "phone": site.contact_phone or None,
            "email": site.contact_email or None,
            "address": site.address or None,
            "whatsapp": bool(site.whatsapp),
            "telegram": bool(site.telegram),
        }
    return payload


def build_draft_payload(page: LandingPage, locale: str) -> dict[str, Any]:
    site = page.site
    supported = list(site.supported_locales or [])
    if locale not in supported:
        raise err.ValidationError(
            "Locale is unsupported.",
            details=[{"field": "locale", "code": "locale_not_supported"}],
        )
    page_translations = {row.locale: row for row in page.translations.all()}
    page_translation = page_translations.get(locale) or page_translations.get(site.default_locale)
    sections = list(
        page.sections.filter(is_enabled=True)
        .select_related("image")
        .prefetch_related(
            "translations",
            "featured_projects",
            "featured_units",
            Prefetch("testimonials", queryset=Testimonial.objects.order_by("order")),
            Prefetch("partners", queryset=Partner.objects.order_by("order")),
        )
        .order_by("position", "created_at")
    )
    features = site.features
    rendered = [
        _section_payload(
            section,
            locale=locale,
            default_locale=site.default_locale,
            site=site,
            company=page.company,
            features=features,
        )
        for section in sections
    ]
    rendered_sections = [item for item in rendered if item is not None]
    resolved_title = (page_translation.title if page_translation else "") or page.title
    hero_content: dict[str, Any] = next(
        (
            item["content"]
            for item in rendered_sections
            if item["type"] == LandingPageSection.SectionType.HERO
        ),
        {},
    )
    resolved_seo_description = (
        (page_translation.seo_description if page_translation else "")
        or page.seo_description
        or site.seo_description
        or site.description
        or hero_content.get("subtitle", "")
        or hero_content.get("body", "")
        or resolved_title
    )
    return {
        "page": {
            "title": resolved_title,
            "seo_title": (
                (page_translation.seo_title if page_translation else "")
                or page.seo_title
                or resolved_title
            ),
            "seo_description": resolved_seo_description[:320],
            # og:image → metadata-и Next.js → crawler берун аз саҳифа:
            # суроғаи МУТЛАҚ, на роҳи origin-нисбӣ (ниг. `_public_file_url`).
            "og_image": _public_file_url(page.og_image, page.company, absolute=True),
            "locale": locale,
            "published_at": page.published_at.isoformat() if page.published_at else None,
        },
        "sections": rendered_sections,
    }


def _is_public_media(file_object: FileObject | None, company) -> bool:
    if file_object is None:
        return True
    return (
        str(file_object.company_id) == str(company.id)
        and not file_object.is_private
        and file_object.status in (FileObject.Status.READY, FileObject.Status.UPLOADED)
    )


def publish_page(
    page: LandingPage,
    *,
    expected_version: int | None = None,
    actor=None,
    request=None,
) -> LandingPage:
    if expected_version is not None and int(expected_version) != page.row_version:
        raise err.Conflict("Stale page version.", details={"reason": "STALE_VERSION"})
    with transaction.atomic():
        locked = (
            LandingPage.objects.select_for_update(of=("self",))
            .select_related("site", "company", "og_image")
            .get(pk=page.pk)
        )
        if expected_version is not None and int(expected_version) != locked.row_version:
            raise err.Conflict("Stale page version.", details={"reason": "STALE_VERSION"})
        site = locked.site
        enabled = list(
            LandingPageSection.objects.select_for_update(of=("self",))
            .filter(landing_page=locked, is_enabled=True)
            .select_related("image")
            .prefetch_related(
                "translations",
                "featured_projects",
                "featured_units",
                "testimonials__avatar",
                "partners__logo",
            )
            .order_by("position", "created_at")
        )
        list(
            LandingPageSectionTranslation.objects.select_for_update()
            .filter(section__landing_page=locked)
            .values_list("pk", flat=True)
        )
        blockers: list[str] = []
        if not site.is_public:
            blockers.append("site_not_published")
        if not enabled:
            blockers.append("enabled_section_required")
        hero_sections = [row for row in enabled if row.section_type == "hero"]
        if not hero_sections and not locked.title.strip():
            blockers.append("hero_or_title_required")
        if len(hero_sections) > 1:
            blockers.append("single_hero_required")
        positions = [row.position for row in enabled]
        if positions != sorted(set(positions)):
            blockers.append("invalid_ordering")
        anchors = [row.anchor_id for row in enabled if row.anchor_id]
        if len(anchors) != len(set(anchors)):
            blockers.append("duplicate_anchor")
        if not _is_public_media(locked.og_image, locked.company):
            blockers.append("page_media_not_public")

        page_translations = {
            row.locale: row
            for row in LandingPageTranslation.objects.select_for_update().filter(
                landing_page=locked
            )
        }
        default_page_translation = page_translations.get(site.default_locale)
        resolved_title = (
            default_page_translation.title if default_page_translation else ""
        ) or locked.title
        resolved_seo_title = (
            (default_page_translation.seo_title if default_page_translation else "")
            or locked.seo_title
            or resolved_title
        )
        resolved_seo_description = (
            (default_page_translation.seo_description if default_page_translation else "")
            or locked.seo_description
            or site.seo_description
            or site.description
            or resolved_title
        )
        if not resolved_seo_title.strip():
            blockers.append("seo_title_required")
        if not resolved_seo_description.strip():
            blockers.append("seo_description_required")

        for section in enabled:
            if section.section_type not in SECTION_TYPES:
                blockers.append(f"unsupported_section:{section.section_type}")
                continue
            try:
                validate_settings(section.section_type, section.settings)
            except err.AppError:
                blockers.append(f"section_invalid:{section.section_type}")
            translation = next(
                (row for row in section.translations.all() if row.locale == site.default_locale),
                None,
            )
            if translation is None:
                blockers.append(f"translation_required:{section.section_type}")
            elif section.section_type == "hero" and not translation.title.strip():
                blockers.append("hero_title_required")
            if not _is_public_media(section.image, locked.company):
                blockers.append(f"section_media_not_public:{section.section_type}")

            if (
                section.section_type == "featured_projects"
                and section.settings.get("mode") == "manual"
            ):
                selected_ids = set(section.featured_projects.values_list("pk", flat=True))
                public_ids = set(
                    Project.objects.for_company(locked.company)
                    .filter(
                        pk__in=selected_ids,
                        is_active=True,
                        status__in=(
                            Project.Status.ACTIVE,
                            Project.Status.COMPLETED,
                        ),
                    )
                    .values_list("pk", flat=True)
                )
                if selected_ids != public_ids:
                    blockers.append("featured_project_not_public")
            elif (
                section.section_type == "featured_apartments"
                and section.settings.get("mode") == "manual"
            ):
                selected_ids = set(section.featured_units.values_list("pk", flat=True))
                public_ids = set(
                    Unit.objects.for_company(locked.company)
                    .filter(
                        pk__in=selected_ids,
                        is_active=True,
                        status=Unit.Status.AVAILABLE,
                        project__is_active=True,
                        project__status__in=(
                            Project.Status.ACTIVE,
                            Project.Status.COMPLETED,
                        ),
                        building__is_active=True,
                    )
                    .values_list("pk", flat=True)
                )
                if selected_ids != public_ids:
                    blockers.append("featured_apartment_not_public")
            elif section.section_type == "testimonials":
                for testimonial in section.testimonials.all():
                    if testimonial.status != Testimonial.Status.PUBLISHED:
                        blockers.append("testimonial_not_public")
                    if not _is_public_media(testimonial.avatar, locked.company):
                        blockers.append("testimonial_media_not_public")
            elif section.section_type == "partners":
                for partner in section.partners.all():
                    if partner.status != Partner.Status.PUBLISHED:
                        blockers.append("partner_not_public")
                    if not _is_public_media(partner.logo, locked.company):
                        blockers.append("partner_media_not_public")

        if blockers:
            raise err.BusinessRuleViolation(
                "Homepage is not ready to publish.",
                details={
                    "reason": "PUBLISH_VALIDATION_FAILED",
                    "missing": list(dict.fromkeys(blockers)),
                },
            )
        snapshots = {
            locale: build_draft_payload(locked, locale) for locale in site.supported_locales
        }
        dynamic_sources = [
            {
                "key": section.anchor_id or f"{section.section_type}-{section.position}",
                "type": section.section_type,
                "settings": deepcopy(section.settings),
                "featured_project_ids": [
                    str(value) for value in section.featured_projects.values_list("pk", flat=True)
                ],
                "featured_unit_ids": [
                    str(value) for value in section.featured_units.values_list("pk", flat=True)
                ],
                "testimonial_ids": [
                    str(value) for value in section.testimonials.values_list("pk", flat=True)
                ],
                "partner_ids": [
                    str(value) for value in section.partners.values_list("pk", flat=True)
                ],
            }
            for section in enabled
            if section.section_type
            in {
                "featured_projects",
                "featured_apartments",
                "statistics",
                "testimonials",
                "partners",
                "contact_preview",
            }
        ]
        now = timezone.now()
        locked.published_snapshot = {
            "schema_version": 1,
            "locales": snapshots,
            "dynamic_sources": dynamic_sources,
        }
        locked.status = LandingPage.Status.PUBLISHED
        locked.published_at = now
        locked.published_by = actor
        locked.bump_version()
        locked.save()
        LandingPageSection.objects.filter(landing_page=locked, is_enabled=True).update(
            status=LandingPageSection.Status.PUBLISHED, published_at=now
        )
        audit.record(
            "public_site.homepage_published",
            company=locked.company,
            actor=actor,
            entity_type=PAGE_ENTITY,
            entity_id=locked.pk,
            entity_label="homepage",
            severity="notice",
            request=request,
        )
    site_cache.invalidate_for_company(locked.company)
    return locked


def unpublish_page(
    page: LandingPage,
    *,
    expected_version: int | None = None,
    actor=None,
    request=None,
) -> LandingPage:
    with transaction.atomic():
        locked = LandingPage.objects.select_for_update().get(pk=page.pk)
        if expected_version is not None and int(expected_version) != locked.row_version:
            raise err.Conflict("Stale page version.", details={"reason": "STALE_VERSION"})
        locked.status = LandingPage.Status.UNPUBLISHED
        locked.bump_version()
        locked.save(update_fields=["status", "row_version", "updated_at"])
        audit.record(
            "public_site.homepage_unpublished",
            company=locked.company,
            actor=actor,
            entity_type=PAGE_ENTITY,
            entity_id=locked.pk,
            entity_label="homepage",
            severity="notice",
            request=request,
        )
    site_cache.invalidate_for_company(locked.company)
    return locked


def _refresh_published_dynamic(
    page: LandingPage,
    payload: dict[str, Any],
    sources: list[dict[str, Any]],
    locale: str,
) -> None:
    sections = {
        section.get("key"): section
        for section in payload.get("sections", [])
        if isinstance(section, dict) and section.get("key")
    }
    for source in sources:
        if not isinstance(source, dict):
            continue
        section = sections.get(source.get("key"))
        if section is None:
            continue
        section_type = source.get("type")
        settings = source.get("settings")
        if not isinstance(settings, dict):
            settings = {}
        if section_type == "featured_projects":
            projects = _visible_projects_for(
                page.company,
                settings,
                list(source.get("featured_project_ids") or []),
            )
            section["projects"] = _project_cards(projects, page.company, locale)
        elif section_type == "featured_apartments":
            units = _visible_units_for(
                page.company,
                settings,
                list(source.get("featured_unit_ids") or []),
            )
            section["apartments"] = _apartment_cards(units, page.company, settings)
        elif section_type == "statistics" and settings.get("mode") == "derived":
            labels = {
                item.get("key"): item.get("label", "")
                for item in section.get("content", {}).get("items", [])
                if isinstance(item, dict)
            }
            section["statistics"] = [
                {"key": key, "value": value, "label": labels.get(key, "")}
                for key, value in site_cache.compute_company_stats(page.company).items()
                if value > 0
            ]
        elif section_type == "testimonials":
            testimonial_ids = list(source.get("testimonial_ids") or [])
            rows = (
                Testimonial.objects.for_company(page.company)
                .filter(
                    pk__in=testimonial_ids,
                    status=Testimonial.Status.PUBLISHED,
                    locale__in=(locale, page.site.default_locale),
                )
                .select_related("avatar")
                .order_by("order", "created_at")
            )
            section["testimonials"] = [
                {
                    "author": row.author_name,
                    "role": row.author_role,
                    "quote": row.quote,
                    "rating": row.rating,
                    "avatar": _public_file_url(row.avatar, page.company),
                }
                for row in rows[:12]
            ]
        elif section_type == "partners":
            partner_ids = list(source.get("partner_ids") or [])
            rows = (
                Partner.objects.for_company(page.company)
                .filter(pk__in=partner_ids, status=Partner.Status.PUBLISHED)
                .select_related("logo")
                .order_by("order", "name")
            )
            section["partners"] = [
                {
                    "name": row.name,
                    "logo": _public_file_url(row.logo, page.company),
                    "url": row.public_url or None,
                    "alt": getattr(row, f"alt_{locale}", "") or row.name,
                }
                for row in rows[:20]
            ]
        elif section_type == "contact_preview":
            site = page.site
            section["contact"] = {
                "phone": site.contact_phone or None,
                "email": site.contact_email or None,
                "address": site.address or None,
                "whatsapp": bool(site.whatsapp),
                "telegram": bool(site.telegram),
            }


def published_payload(page: LandingPage, locale: str) -> dict[str, Any] | None:
    if page.status != LandingPage.Status.PUBLISHED:
        return None
    snapshot = page.published_snapshot if isinstance(page.published_snapshot, dict) else {}
    locales = snapshot.get("locales", {})
    if not isinstance(locales, dict):
        return None
    data = locales.get(locale) or locales.get(page.site.default_locale)
    if not isinstance(data, dict):
        return None
    payload = deepcopy(data)
    sources = snapshot.get("dynamic_sources", [])
    if isinstance(sources, list):
        _refresh_published_dynamic(page, payload, sources, locale)
    return payload


def issue_preview_token(page: LandingPage, *, actor, request=None) -> tuple[str, int]:
    payload = {
        "company_id": str(page.company_id),
        "page_id": str(page.pk),
        "actor_id": str(actor.pk),
        "version": page.row_version,
    }
    token = signing.dumps(payload, salt=PREVIEW_SALT, compress=True)
    audit.record(
        "public_site.preview_token_issued",
        company=page.company,
        actor=actor,
        entity_type=PAGE_ENTITY,
        entity_id=page.pk,
        entity_label="homepage",
        request=request,
    )
    return token, PREVIEW_MAX_AGE_SECONDS


def preview_payload(token: str, *, company, locale: str) -> dict[str, Any]:
    try:
        data = signing.loads(token, salt=PREVIEW_SALT, max_age=PREVIEW_MAX_AGE_SECONDS)
    except signing.SignatureExpired as exc:
        raise err.InvalidCredentials(
            "Preview token expired.", details={"reason": "PREVIEW_TOKEN_EXPIRED"}
        ) from exc
    except signing.BadSignature as exc:
        raise err.InvalidCredentials(
            "Preview token is invalid.", details={"reason": "PREVIEW_TOKEN_INVALID"}
        ) from exc
    if str(data.get("company_id")) != str(company.id):
        raise err.InvalidCredentials(
            "Preview token is invalid.", details={"reason": "PREVIEW_TOKEN_INVALID"}
        )
    page = (
        LandingPage.objects.for_company(company)
        .select_related("site", "company", "og_image")
        .filter(pk=data.get("page_id"))
        .first()
    )
    if page is None:
        raise err.NotFound("Homepage not found.", details={"reason": "LANDING_PAGE_NOT_FOUND"})
    if int(data.get("version", -1)) != page.row_version:
        raise err.InvalidCredentials(
            "Preview token is stale.", details={"reason": "PREVIEW_TOKEN_INVALID"}
        )
    from apps.memberships.models import Membership
    from apps.permissions.services import authz

    membership = (
        Membership.objects.for_company(company)
        .filter(user_id=data.get("actor_id"), status=Membership.Status.ACTIVE)
        .first()
    )
    if not authz.has_permission(membership, PREVIEW_PERMISSION):
        raise err.InvalidCredentials(
            "Preview permission is no longer active.",
            details={"reason": "PREVIEW_TOKEN_INVALID"},
        )
    return build_draft_payload(page, locale)


def internal_page_payload(page: LandingPage) -> dict[str, Any]:
    sections = (
        page.sections.select_related("image")
        .prefetch_related(
            "translations", "featured_projects", "featured_units", "testimonials", "partners"
        )
        .order_by("position")
    )
    return {
        "id": str(page.pk),
        "status": page.status,
        "title": page.title,
        "seo_title": page.seo_title,
        "seo_description": page.seo_description,
        "og_image": str(page.og_image_id) if page.og_image_id else None,
        "row_version": page.row_version,
        "published_at": page.published_at,
        "translations": [
            {
                "locale": row.locale,
                "title": row.title,
                "seo_title": row.seo_title,
                "seo_description": row.seo_description,
                "row_version": row.row_version,
            }
            for row in page.translations.all()
        ],
        "sections": [internal_section_payload(section) for section in sections],
    }


def internal_section_payload(section: LandingPageSection) -> dict[str, Any]:
    return {
        "id": str(section.pk),
        "section_type": section.section_type,
        "position": section.position,
        "is_enabled": section.is_enabled,
        "status": section.status,
        "layout_variant": section.layout_variant,
        "background_variant": section.background_variant,
        "anchor_id": section.anchor_id,
        "settings": deepcopy(section.settings),
        "image": str(section.image_id) if section.image_id else None,
        "featured_project_ids": [
            str(value) for value in section.featured_projects.values_list("pk", flat=True)
        ],
        "featured_unit_ids": [
            str(value) for value in section.featured_units.values_list("pk", flat=True)
        ],
        "testimonial_ids": [
            str(value) for value in section.testimonials.values_list("pk", flat=True)
        ],
        "partner_ids": [str(value) for value in section.partners.values_list("pk", flat=True)],
        "row_version": section.row_version,
        "translations": [
            {
                "locale": row.locale,
                "eyebrow": row.eyebrow,
                "title": row.title,
                "subtitle": row.subtitle,
                "body": row.body,
                "primary_cta_label": row.primary_cta_label,
                "secondary_cta_label": row.secondary_cta_label,
                "image_alt": row.image_alt,
                "items": deepcopy(row.items),
                "row_version": row.row_version,
            }
            for row in section.translations.all()
        ],
    }
