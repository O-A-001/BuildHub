"""Publication, preview and public read models for buildings and floors."""

from __future__ import annotations

from collections import Counter
from copy import deepcopy
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from django.core import signing
from django.db import IntegrityError, transaction
from django.db.models import Max, Min, Q
from django.utils import timezone
from django.utils.text import slugify

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import authz
from apps.projects.models import Project, ProjectPublicProfile
from apps.public_site.models import PublicSiteSettings
from apps.public_site.serializers_public import _public_file_url

from .models import (
    Building,
    BuildingAmenity,
    BuildingPublicDocument,
    BuildingPublicGalleryItem,
    BuildingPublicProfile,
    BuildingPublicTranslation,
    Floor,
    FloorPublicProfile,
    FloorPublicTranslation,
    Unit,
    UnitPublicProfile,
    UnitPublicSlugHistory,
    UnitPublicTranslation,
)

LOCALES = ("tg", "ru", "en")
#: Версияи МАЪНОИ payload-и оммавии бино/ошёна (ҳамон қарори каталоги 4.5).
#: Ҳар дафъае, ки маънои як майдон иваз мешавад (на танҳо номи он), ин рақам
#: бардошта мешавад: вагарна ҷавоби кэшшудаи шакли кӯҳна то охири TTL ҳамон
#: камбудиро такрор мекард. v2 — гейти намоён будани нарх/масоҳат дар
#: ``statistics`` ва дар ``starting_price``-и корти бино.
PAYLOAD_SHAPE_VERSION = 2
BUILDING_PREVIEW_PERMISSION = "buildings.public_preview"
BUILDING_PREVIEW_SALT = "buildhub.public-building.preview.v1"
FLOOR_PREVIEW_SALT = "buildhub.public-floor.preview.v1"
PREVIEW_MAX_AGE_SECONDS = 15 * 60
ENTITY = "building_public_profile"
FLOOR_ENTITY = "floor_public_profile"
RESERVED_SLUGS = {
    "admin",
    "api",
    "about",
    "contact",
    "dashboard",
    "floors",
    "login",
    "projects",
    "robots",
    "sitemap",
}
PUBLIC_IMAGE_MIME_TYPES = {
    "image/avif",
    "image/gif",
    "image/jpeg",
    "image/png",
    "image/webp",
}
PUBLIC_DOCUMENT_MIME_TYPES = {
    "application/pdf",
    "application/msword",
    "application/vnd.ms-excel",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
EXCLUDED_UNIT_STATUSES = (Unit.Status.DRAFT, Unit.Status.CANCELLED, Unit.Status.ARCHIVED)
PUBLIC_STATUS_LABELS = {
    "tg": {
        "available": "Дастрас",
        "reserved": "Бандшуда",
        "sold": "Фурӯхташуда",
        "not_available": "Дастнорас",
    },
    "ru": {
        "available": "Доступно",
        "reserved": "Забронировано",
        "sold": "Продано",
        "not_available": "Недоступно",
    },
    "en": {
        "available": "Available",
        "reserved": "Reserved",
        "sold": "Sold",
        "not_available": "Not available",
    },
}


def _clean(value: Any) -> str:
    return str(value or "").strip()


def _plain_text(value: Any, field: str) -> str:
    text = _clean(value)
    lowered = text.lower()
    if any(
        marker in lowered
        for marker in (
            "<script",
            "<iframe",
            "javascript:",
            "data:text/html",
            "onerror=",
            "onload=",
        )
    ):
        raise err.ValidationError(
            "Unsafe public text.",
            details={"reason": "UNSAFE_PUBLIC_TEXT", "field": field},
        )
    return text


def _profile_queryset():
    return BuildingPublicProfile.objects.select_related(
        "building",
        "building__project",
        "building__project__public_profile",
        "company",
        "cover_image",
        "hero_image",
        "og_image",
        "published_by",
    ).prefetch_related(
        "translations",
        "gallery__file",
        "amenities",
        "public_documents__file",
        "floor_profiles__floor",
        "floor_profiles__plan_image",
        "floor_profiles__translations",
    )


def _floor_profile_queryset():
    return FloorPublicProfile.objects.select_related(
        "floor",
        "floor__building",
        "floor__building__project",
        "building_profile",
        "company",
        "plan_image",
        "published_by",
    ).prefetch_related("translations")


def _unique_building_slug(building: Building) -> str:
    base = slugify(building.code or building.name)[:100] or f"building-{str(building.pk)[:8]}"
    if base in RESERVED_SLUGS:
        base = f"{base}-{str(building.pk)[:8]}"
    candidate = base
    suffix = 2
    while BuildingPublicProfile.objects.filter(
        company=building.company, public_slug__iexact=candidate
    ).exists():
        candidate = f"{base[: max(1, 116 - len(str(suffix)))]}-{suffix}"
        suffix += 1
    return candidate


def _floor_identifier(floor: Floor) -> str:
    if floor.number < 0:
        base = f"basement-{abs(floor.number)}"
    elif floor.number == 0:
        base = "ground"
    else:
        base = f"floor-{floor.number}"
    candidate = base
    suffix = 2
    building_profile = ensure_profile(floor.building)
    while FloorPublicProfile.objects.filter(
        building_profile=building_profile,
        public_identifier__iexact=candidate,
    ).exists():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


def ensure_profile(building: Building) -> BuildingPublicProfile:
    profile = BuildingPublicProfile.objects.filter(building=building).first()
    if profile is None:
        try:
            profile = BuildingPublicProfile.objects.create(
                company=building.company,
                building=building,
                public_slug=_unique_building_slug(building),
                display_order=building.sort_order,
            )
        except IntegrityError:
            profile = BuildingPublicProfile.objects.get(building=building)
    return _profile_queryset().get(pk=profile.pk)


def ensure_floor_profile(floor: Floor) -> FloorPublicProfile:
    profile = FloorPublicProfile.objects.filter(floor=floor).first()
    if profile is None:
        building_profile = ensure_profile(floor.building)
        try:
            profile = FloorPublicProfile.objects.create(
                company=floor.company,
                floor=floor,
                building_profile=building_profile,
                public_identifier=_floor_identifier(floor),
                display_order=floor.number,
            )
        except IntegrityError:
            profile = FloorPublicProfile.objects.get(floor=floor)
    return _floor_profile_queryset().get(pk=profile.pk)


def ensure_floor_profiles(building: Building) -> list[FloorPublicProfile]:
    for floor in (
        Floor.objects.for_company(building.company)
        .filter(building=building, is_active=True, deleted_at__isnull=True)
        .order_by("number", "pk")
    ):
        ensure_floor_profile(floor)
    return list(
        _floor_profile_queryset()
        .filter(building_profile__building=building)
        .order_by("display_order", "floor__number", "public_id")
    )


def _resolve_file(*, company, file_id, field: str, image: bool) -> FileObject | None:
    if file_id is None:
        return None
    file_object = FileObject.objects.filter(company=company, pk=file_id).first()
    allowed_types = PUBLIC_IMAGE_MIME_TYPES if image else PUBLIC_DOCUMENT_MIME_TYPES
    valid_statuses = (FileObject.Status.READY, FileObject.Status.UPLOADED)
    if (
        file_object is None
        or file_object.status not in valid_statuses
        or file_object.is_private
        or file_object.content_type not in allowed_types
    ):
        raise err.ValidationError(
            "Public file is invalid.",
            details={
                "reason": "BUILDING_MEDIA_NOT_PUBLIC" if image else "BUILDING_DOCUMENT_NOT_PUBLIC",
                "field": field,
            },
        )
    return file_object


def _validate_slug(profile: BuildingPublicProfile, value: str) -> str:
    raw = _clean(value).lower()
    candidate = slugify(raw)
    if not candidate or candidate != raw or candidate in RESERVED_SLUGS:
        raise err.ValidationError(
            "Building slug is invalid.",
            details={"reason": "BUILDING_SLUG_INVALID", "field": "public_slug"},
        )
    if (
        profile.publication_status == BuildingPublicProfile.Status.PUBLISHED
        and candidate != profile.public_slug
    ):
        raise err.BusinessRuleViolation(
            "Published building slug is immutable.",
            details={"reason": "BUILDING_SLUG_IMMUTABLE"},
        )
    if (
        BuildingPublicProfile.objects.filter(company=profile.company, public_slug__iexact=candidate)
        .exclude(pk=profile.pk)
        .exists()
    ):
        raise err.Conflict(
            "Building slug already exists.",
            details={"reason": "BUILDING_SLUG_CONFLICT"},
        )
    return candidate


def _validate_floor_identifier(profile: FloorPublicProfile, value: str) -> str:
    raw = _clean(value).lower()
    candidate = slugify(raw)
    if not candidate or candidate != raw or candidate in RESERVED_SLUGS:
        raise err.ValidationError(
            "Floor identifier is invalid.",
            details={"reason": "FLOOR_ORDER_INVALID", "field": "public_identifier"},
        )
    if (
        profile.publication_status == FloorPublicProfile.Status.PUBLISHED
        and candidate != profile.public_identifier
    ):
        raise err.BusinessRuleViolation(
            "Published floor identifier is immutable.",
            details={"reason": "FLOOR_IDENTIFIER_IMMUTABLE"},
        )
    if (
        FloorPublicProfile.objects.filter(
            building_profile=profile.building_profile,
            public_identifier__iexact=candidate,
        )
        .exclude(pk=profile.pk)
        .exists()
    ):
        raise err.Conflict(
            "Floor identifier already exists.",
            details={"reason": "FLOOR_ORDER_INVALID"},
        )
    return candidate


def _validate_unique_rows(rows, key: str, reason: str) -> None:
    values = [str(row[key]).lower() for row in rows]
    if len(values) != len(set(values)):
        raise err.ValidationError(
            "Nested values must be unique.",
            details={"reason": reason, "field": key},
        )


def _sanitize_translations(rows: list[dict[str, Any]], prefix: str) -> None:
    _validate_unique_rows(rows, "locale", "DUPLICATE_LOCALE")
    for index, row in enumerate(rows):
        for field, value in row.items():
            if field != "locale":
                row[field] = _plain_text(value, f"{prefix}.{index}.{field}")


def _floor_internal_payload(profile: FloorPublicProfile) -> dict[str, Any]:
    return {
        "id": str(profile.pk),
        "floor": str(profile.floor_id),
        "building": str(profile.floor.building_id),
        "public_id": str(profile.public_id),
        "public_identifier": profile.public_identifier,
        "number": profile.floor.number,
        "floor_type": profile.floor.floor_type,
        "is_visible": profile.is_visible,
        "display_order": profile.display_order,
        "plan_image": str(profile.plan_image_id) if profile.plan_image_id else None,
        "show_unit_numbers": profile.show_unit_numbers,
        "show_prices": profile.show_prices,
        "show_statuses": profile.show_statuses,
        "show_areas": profile.show_areas,
        "publication_status": profile.publication_status,
        "published_at": profile.published_at,
        "row_version": profile.row_version,
        "translations": [
            {
                "locale": row.locale,
                "public_label": row.public_label,
                "plan_alt": row.plan_alt,
                "seo_title": row.seo_title,
                "seo_description": row.seo_description,
            }
            for row in profile.translations.all()
        ],
    }


def internal_payload(profile: BuildingPublicProfile) -> dict[str, Any]:
    floors = ensure_floor_profiles(profile.building)
    return {
        "id": str(profile.pk),
        "building": str(profile.building_id),
        "project": str(profile.building.project_id),
        "public_id": str(profile.public_id),
        "public_slug": profile.public_slug,
        "publication_status": profile.publication_status,
        "is_public": profile.is_public,
        "is_featured": profile.is_featured,
        "display_order": profile.display_order,
        "cover_image": str(profile.cover_image_id) if profile.cover_image_id else None,
        "hero_image": str(profile.hero_image_id) if profile.hero_image_id else None,
        "og_image": str(profile.og_image_id) if profile.og_image_id else None,
        "public_progress": profile.public_progress,
        "public_stage": profile.public_stage,
        "progress_updated_at": profile.progress_updated_at,
        "show_progress": profile.show_progress,
        "show_completion_date": profile.show_completion_date,
        "show_floors": profile.show_floors,
        "show_available_units": profile.show_available_units,
        "show_prices": profile.show_prices,
        "show_documents": profile.show_documents,
        "show_amenities": profile.show_amenities,
        "published_at": profile.published_at,
        "published_by": str(profile.published_by_id) if profile.published_by_id else None,
        "row_version": profile.row_version,
        "translations": [
            {
                "locale": row.locale,
                "title": row.title,
                "short_description": row.short_description,
                "full_description": row.full_description,
                "public_location": row.public_location,
                "stage_label": row.stage_label,
                "status_label": row.status_label,
                "cta_label": row.cta_label,
                "seo_title": row.seo_title,
                "seo_description": row.seo_description,
                "image_alt": row.image_alt,
            }
            for row in profile.translations.all()
        ],
        "gallery": [
            {
                "id": str(row.pk),
                "file": str(row.file_id),
                "filename": row.file.original_filename,
                "sort_order": row.sort_order,
                "caption_tg": row.caption_tg,
                "caption_ru": row.caption_ru,
                "caption_en": row.caption_en,
                "alt_tg": row.alt_tg,
                "alt_ru": row.alt_ru,
                "alt_en": row.alt_en,
            }
            for row in profile.gallery.all()
        ],
        "amenities": [
            {
                "id": str(row.pk),
                "key": row.key,
                "icon": row.icon,
                "category": row.category,
                "title_tg": row.title_tg,
                "title_ru": row.title_ru,
                "title_en": row.title_en,
                "description_tg": row.description_tg,
                "description_ru": row.description_ru,
                "description_en": row.description_en,
                "sort_order": row.sort_order,
                "is_visible": row.is_visible,
            }
            for row in profile.amenities.all()
        ],
        "documents": [
            {
                "id": str(row.pk),
                "file": str(row.file_id),
                "filename": row.file.original_filename,
                "document_type": row.document_type,
                "locale": row.locale,
                "title_tg": row.title_tg,
                "title_ru": row.title_ru,
                "title_en": row.title_en,
                "sort_order": row.sort_order,
                "is_public": row.is_public,
            }
            for row in profile.public_documents.all()
        ],
        "floors": [_floor_internal_payload(row) for row in floors],
    }


def _apply_floor_values(
    locked: FloorPublicProfile,
    data: dict[str, Any],
    *,
    require_expected: bool,
) -> None:
    expected = data.pop("expected_version", None)
    if require_expected and expected is None:
        raise err.ValidationError(
            "Expected floor version is required.",
            details={"reason": "FLOOR_STALE_VERSION"},
        )
    if expected is not None and locked.row_version != expected:
        raise err.Conflict(
            "Stale floor public profile version.",
            details={"reason": "FLOOR_STALE_VERSION"},
        )
    if "public_identifier" in data:
        locked.public_identifier = _validate_floor_identifier(locked, data["public_identifier"])
    for field in (
        "is_visible",
        "display_order",
        "show_unit_numbers",
        "show_prices",
        "show_statuses",
        "show_areas",
    ):
        if field in data:
            setattr(locked, field, data[field])
    if "plan_image" in data:
        locked.plan_image = _resolve_file(
            company=locked.company,
            file_id=data["plan_image"],
            field="plan_image",
            image=True,
        )
    if "translations" in data:
        rows = data["translations"]
        _sanitize_translations(rows, "translations")
        locked.translations.all().delete()
        FloorPublicTranslation.objects.bulk_create(
            [FloorPublicTranslation(profile=locked, **row) for row in rows]
        )
    locked.bump_version()
    locked.save()


def update_floor_profile(
    profile: FloorPublicProfile,
    data: dict[str, Any],
    *,
    actor,
    request=None,
) -> FloorPublicProfile:
    with transaction.atomic():
        locked = _floor_profile_queryset().select_for_update(of=("self",)).get(pk=profile.pk)
        old_values = _floor_internal_payload(locked)
        _apply_floor_values(locked, dict(data), require_expected=True)
        audit.record(
            "floors.public_profile_updated",
            company=locked.company,
            actor=actor,
            entity_type=FLOOR_ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_identifier,
            old_values=old_values,
            new_values=_floor_internal_payload(_floor_profile_queryset().get(pk=locked.pk)),
            request=request,
        )
    invalidate_company(locked.company_id)
    return _floor_profile_queryset().get(pk=locked.pk)


def update_profile(
    profile: BuildingPublicProfile,
    data: dict[str, Any],
    *,
    actor,
    request=None,
) -> BuildingPublicProfile:
    data = deepcopy(data)
    expected_version = data.pop("expected_version")
    for key in ("translations",):
        if key in data:
            _sanitize_translations(data[key], key)
    for key, reason in (
        ("gallery", "DUPLICATE_GALLERY_IMAGE"),
        ("documents", "DUPLICATE_DOCUMENT"),
        ("amenities", "DUPLICATE_AMENITY"),
        ("floors", "DUPLICATE_FLOOR"),
    ):
        if key in data:
            identity = "file" if key in {"gallery", "documents"} else "key"
            if key == "floors":
                identity = "floor"
            _validate_unique_rows(data[key], identity, reason)
    for index, row in enumerate(data.get("amenities", [])):
        for field, value in row.items():
            if field not in {"id", "sort_order", "is_visible"}:
                row[field] = _plain_text(value, f"amenities.{index}.{field}")
    with transaction.atomic():
        locked = _profile_queryset().select_for_update(of=("self",)).get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale building public profile version.",
                details={"reason": "BUILDING_STALE_VERSION"},
            )
        old_values = internal_payload(locked)
        if "public_slug" in data:
            locked.public_slug = _validate_slug(locked, data["public_slug"])
        for field in (
            "is_featured",
            "display_order",
            "public_progress",
            "show_progress",
            "show_completion_date",
            "show_floors",
            "show_available_units",
            "show_prices",
            "show_documents",
            "show_amenities",
        ):
            if field in data:
                setattr(locked, field, data[field])
        if "public_stage" in data:
            locked.public_stage = _plain_text(data["public_stage"], "public_stage")
        if "progress_updated_at" in data:
            if data["progress_updated_at"] and data["progress_updated_at"] > date.today():
                raise err.ValidationError(
                    "Progress date cannot be in the future.",
                    details={"reason": "FUTURE_PROGRESS_DATE"},
                )
            locked.progress_updated_at = data["progress_updated_at"]
        for field in ("cover_image", "hero_image", "og_image"):
            if field in data:
                setattr(
                    locked,
                    field,
                    _resolve_file(
                        company=locked.company,
                        file_id=data[field],
                        field=field,
                        image=True,
                    ),
                )
        if "translations" in data:
            locked.translations.all().delete()
            BuildingPublicTranslation.objects.bulk_create(
                [BuildingPublicTranslation(profile=locked, **row) for row in data["translations"]]
            )
        if "gallery" in data:
            locked.gallery.all().delete()
            gallery_rows: list[BuildingPublicGalleryItem] = []
            for index, row in enumerate(data["gallery"]):
                values = {key: value for key, value in row.items() if key != "id"}
                values["file"] = _resolve_file(
                    company=locked.company,
                    file_id=values["file"],
                    field=f"gallery.{index}.file",
                    image=True,
                )
                for field in (
                    "caption_tg",
                    "caption_ru",
                    "caption_en",
                    "alt_tg",
                    "alt_ru",
                    "alt_en",
                ):
                    values[field] = _plain_text(values.get(field), f"gallery.{index}.{field}")
                gallery_rows.append(
                    BuildingPublicGalleryItem(company=locked.company, profile=locked, **values)
                )
            BuildingPublicGalleryItem.objects.bulk_create(gallery_rows)
        if "amenities" in data:
            locked.amenities.all().delete()
            BuildingAmenity.objects.bulk_create(
                [
                    BuildingAmenity(
                        company=locked.company,
                        profile=locked,
                        **{key: value for key, value in row.items() if key != "id"},
                    )
                    for row in data["amenities"]
                ]
            )
        if "documents" in data:
            locked.public_documents.all().delete()
            document_rows: list[BuildingPublicDocument] = []
            for index, row in enumerate(data["documents"]):
                values = {key: value for key, value in row.items() if key != "id"}
                values["file"] = _resolve_file(
                    company=locked.company,
                    file_id=values["file"],
                    field=f"documents.{index}.file",
                    image=False,
                )
                for field in ("title_tg", "title_ru", "title_en"):
                    values[field] = _plain_text(values.get(field), f"documents.{index}.{field}")
                document_rows.append(
                    BuildingPublicDocument(company=locked.company, profile=locked, **values)
                )
            BuildingPublicDocument.objects.bulk_create(document_rows)
            # Ҳамон сабаби ``projects/public_services.py``: ``bulk_create``
            # ``post_save`` намезанад ва васли худкори индекс ин сатрҳоро
            # намебинад. Ҳазфи болоӣ (``public_documents.all().delete()``) ба
            # даъвати ошкор ниёз надорад — ``post_delete`` кор мекунад.
            from apps.documents.signals import schedule_reindex_many

            schedule_reindex_many("building_public_document", document_rows)
        if "floors" in data:
            for floor_data in data["floors"]:
                floor = (
                    Floor.objects.for_company(locked.company)
                    .filter(
                        pk=floor_data["floor"],
                        building=locked.building,
                        is_active=True,
                        deleted_at__isnull=True,
                    )
                    .first()
                )
                if floor is None:
                    raise err.NotFound(
                        "Floor not found.",
                        details={"reason": "FLOOR_WRONG_BUILDING"},
                    )
                floor_profile = ensure_floor_profile(floor)
                floor_locked = (
                    _floor_profile_queryset()
                    .select_for_update(of=("self",))
                    .get(pk=floor_profile.pk)
                )
                values = {key: value for key, value in floor_data.items() if key != "floor"}
                _apply_floor_values(floor_locked, values, require_expected=False)
        locked.bump_version()
        locked.save()
        audit.record(
            "buildings.public_profile_updated",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_slug,
            old_values=old_values,
            new_values=internal_payload(_profile_queryset().get(pk=locked.pk)),
            request=request,
        )
    invalidate_company(locked.company_id)
    return _profile_queryset().get(pk=locked.pk)


def _translation_row(row: BuildingPublicTranslation) -> dict[str, str]:
    return {
        "title": row.title,
        "short_description": row.short_description,
        "full_description": row.full_description,
        "public_location": row.public_location,
        "stage_label": row.stage_label,
        "status_label": row.status_label,
        "cta_label": row.cta_label,
        "seo_title": row.seo_title,
        "seo_description": row.seo_description,
        "image_alt": row.image_alt,
    }


def _floor_translation_row(row: FloorPublicTranslation) -> dict[str, str]:
    return {
        "public_label": row.public_label,
        "plan_alt": row.plan_alt,
        "seo_title": row.seo_title,
        "seo_description": row.seo_description,
    }


def _snapshot(profile: BuildingPublicProfile) -> dict[str, Any]:
    return {
        "schema_version": 1,
        "public_slug": profile.public_slug,
        "translations": {row.locale: _translation_row(row) for row in profile.translations.all()},
        "gallery": [
            {
                "file_id": str(row.file_id),
                "sort_order": row.sort_order,
                "caption_tg": row.caption_tg,
                "caption_ru": row.caption_ru,
                "caption_en": row.caption_en,
                "alt_tg": row.alt_tg,
                "alt_ru": row.alt_ru,
                "alt_en": row.alt_en,
            }
            for row in profile.gallery.all()
        ],
        "amenities": [
            {
                "key": row.key,
                "icon": row.icon,
                "category": row.category,
                "title_tg": row.title_tg,
                "title_ru": row.title_ru,
                "title_en": row.title_en,
                "description_tg": row.description_tg,
                "description_ru": row.description_ru,
                "description_en": row.description_en,
                "sort_order": row.sort_order,
                "is_visible": row.is_visible,
            }
            for row in profile.amenities.all()
        ],
        "documents": [
            {
                "file_id": str(row.file_id),
                "document_type": row.document_type,
                "locale": row.locale,
                "title_tg": row.title_tg,
                "title_ru": row.title_ru,
                "title_en": row.title_en,
                "sort_order": row.sort_order,
                "is_public": row.is_public,
            }
            for row in profile.public_documents.all()
        ],
        "public_stage": profile.public_stage,
    }


def _floor_snapshot(profile: FloorPublicProfile) -> dict[str, Any]:
    return {
        "schema_version": 1,
        "public_identifier": profile.public_identifier,
        "plan_image_id": str(profile.plan_image_id) if profile.plan_image_id else None,
        "show_unit_numbers": profile.show_unit_numbers,
        "show_prices": profile.show_prices,
        "show_statuses": profile.show_statuses,
        "show_areas": profile.show_areas,
        "translations": {
            row.locale: _floor_translation_row(row) for row in profile.translations.all()
        },
    }


def _site_for(profile: BuildingPublicProfile) -> PublicSiteSettings:
    return PublicSiteSettings.objects.get(company=profile.company)


def _validate_building_publish(profile: BuildingPublicProfile) -> list[str]:
    blockers: list[str] = []
    site = _site_for(profile)
    project_profile = ProjectPublicProfile.objects.filter(
        project=profile.building.project,
        company=profile.company,
        is_public=True,
        publication_status=ProjectPublicProfile.Status.PUBLISHED,
    ).first()
    if project_profile is None:
        blockers.append("parent_project_not_published")
    if (
        not profile.building.project.is_active
        or profile.building.project.deleted_at is not None
        or profile.building.project.status in (Project.Status.ARCHIVED, Project.Status.CANCELLED)
    ):
        blockers.append("parent_project_not_published")
    if not profile.company.is_active:
        blockers.append("company_inactive")
    if not site.is_enabled or site.status != PublicSiteSettings.Status.PUBLISHED:
        blockers.append("site_not_published")
    if not profile.public_slug or profile.public_slug in RESERVED_SLUGS:
        blockers.append("public_slug")
    translations = {row.locale: row for row in profile.translations.all()}
    default = translations.get(site.default_locale)
    if default is None or not _clean(default.title):
        blockers.append("default_locale_title")
    if default is None or not _clean(default.short_description):
        blockers.append("default_locale_short_description")
    hero = profile.hero_image or profile.cover_image or profile.building.cover_image
    if hero is None or hero.is_private or hero.content_type not in PUBLIC_IMAGE_MIME_TYPES:
        blockers.append("public_hero")
    if profile.progress_updated_at and profile.progress_updated_at > date.today():
        blockers.append("progress_updated_at")
    return blockers


def publish_profile(
    profile: BuildingPublicProfile,
    *,
    expected_version: int,
    actor,
    request=None,
) -> BuildingPublicProfile:
    with transaction.atomic():
        locked = _profile_queryset().select_for_update(of=("self",)).get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale building public profile version.",
                details={"reason": "BUILDING_STALE_VERSION"},
            )
        blockers = _validate_building_publish(locked)
        if blockers:
            raise err.ValidationError(
                "Building cannot be published.",
                details={
                    "reason": "BUILDING_PUBLISH_VALIDATION_FAILED",
                    "missing": blockers,
                },
            )
        locked.published_snapshot = _snapshot(locked)
        locked.publication_status = BuildingPublicProfile.Status.PUBLISHED
        locked.is_public = True
        locked.published_at = timezone.now()
        locked.published_by = actor
        locked.bump_version()
        locked.save()
        BuildingPublicDocument.objects.filter(profile=locked, is_public=True).update(
            published_at=timezone.now()
        )
        audit.record(
            "buildings.public_profile_published",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_slug,
            severity="notice",
            request=request,
        )
    invalidate_company(locked.company_id)
    return _profile_queryset().get(pk=locked.pk)


def unpublish_profile(
    profile: BuildingPublicProfile,
    *,
    expected_version: int,
    actor,
    request=None,
) -> BuildingPublicProfile:
    with transaction.atomic():
        locked = BuildingPublicProfile.objects.select_for_update().get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale building public profile version.",
                details={"reason": "BUILDING_STALE_VERSION"},
            )
        locked.publication_status = BuildingPublicProfile.Status.DRAFT
        locked.is_public = False
        locked.bump_version()
        locked.save(update_fields=["publication_status", "is_public", "row_version", "updated_at"])
        audit.record(
            "buildings.public_profile_unpublished",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_slug,
            severity="notice",
            request=request,
        )
    invalidate_company(locked.company_id)
    return _profile_queryset().get(pk=locked.pk)


def publish_floor_profile(
    profile: FloorPublicProfile,
    *,
    expected_version: int,
    actor,
    request=None,
) -> FloorPublicProfile:
    with transaction.atomic():
        locked = _floor_profile_queryset().select_for_update(of=("self",)).get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale floor public profile version.",
                details={"reason": "FLOOR_STALE_VERSION"},
            )
        building_profile = locked.building_profile
        site = PublicSiteSettings.objects.get(company=locked.company)
        translations = {row.locale: row for row in locked.translations.all()}
        blockers = []
        if (
            not building_profile.is_public
            or building_profile.publication_status != BuildingPublicProfile.Status.PUBLISHED
        ):
            blockers.append("parent_building_not_published")
        if not locked.is_visible:
            blockers.append("floor_hidden")
        if not _clean(locked.public_identifier):
            blockers.append("public_identifier")
        default = translations.get(site.default_locale)
        if default is None or not _clean(default.public_label):
            blockers.append("default_locale_label")
        if locked.plan_image and (
            locked.plan_image.is_private
            or locked.plan_image.content_type not in PUBLIC_IMAGE_MIME_TYPES
        ):
            blockers.append("floor_plan")
        if blockers:
            raise err.ValidationError(
                "Floor cannot be published.",
                details={"reason": "FLOOR_PUBLISH_VALIDATION_FAILED", "missing": blockers},
            )
        locked.published_snapshot = _floor_snapshot(locked)
        locked.publication_status = FloorPublicProfile.Status.PUBLISHED
        locked.published_at = timezone.now()
        locked.published_by = actor
        locked.bump_version()
        locked.save()
        audit.record(
            "floors.public_profile_published",
            company=locked.company,
            actor=actor,
            entity_type=FLOOR_ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_identifier,
            severity="notice",
            request=request,
        )
    invalidate_company(locked.company_id)
    return _floor_profile_queryset().get(pk=locked.pk)


def unpublish_floor_profile(
    profile: FloorPublicProfile,
    *,
    expected_version: int,
    actor,
    request=None,
) -> FloorPublicProfile:
    with transaction.atomic():
        locked = FloorPublicProfile.objects.select_for_update().get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale floor public profile version.",
                details={"reason": "FLOOR_STALE_VERSION"},
            )
        locked.publication_status = FloorPublicProfile.Status.DRAFT
        locked.bump_version()
        locked.save(update_fields=["publication_status", "row_version", "updated_at"])
        audit.record(
            "floors.public_profile_unpublished",
            company=locked.company,
            actor=actor,
            entity_type=FLOOR_ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_identifier,
            severity="notice",
            request=request,
        )
    invalidate_company(locked.company_id)
    return _floor_profile_queryset().get(pk=locked.pk)


def reorder_floors(
    building_profile: BuildingPublicProfile,
    items: list[dict[str, Any]],
    *,
    actor,
    request=None,
) -> list[FloorPublicProfile]:
    floor_ids = [row["floor"] for row in items]
    if len(floor_ids) != len(set(floor_ids)):
        raise err.ValidationError(
            "Floor reorder contains duplicates.",
            details={"reason": "FLOOR_ORDER_INVALID"},
        )
    with transaction.atomic():
        profiles = {
            row.floor_id: row
            for row in FloorPublicProfile.objects.select_for_update()
            .filter(
                company=building_profile.company,
                building_profile=building_profile,
                floor_id__in=floor_ids,
            )
            .select_related("floor")
        }
        if len(profiles) != len(items):
            raise err.NotFound(
                "Floor not found.",
                details={"reason": "FLOOR_WRONG_BUILDING"},
            )
        for item in items:
            profile = profiles[item["floor"]]
            if profile.row_version != item["expected_version"]:
                raise err.Conflict(
                    "Stale floor public profile version.",
                    details={"reason": "FLOOR_STALE_VERSION"},
                )
            profile.display_order = item["display_order"]
            profile.bump_version()
            profile.save(update_fields=["display_order", "row_version", "updated_at"])
        audit.record(
            "floors.public_profiles_reordered",
            company=building_profile.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=building_profile.pk,
            entity_label=building_profile.public_slug,
            new_values={
                "floors": [
                    {"floor": str(row["floor"]), "display_order": row["display_order"]}
                    for row in items
                ]
            },
            request=request,
        )
    invalidate_company(building_profile.company_id)
    return list(
        _floor_profile_queryset()
        .filter(building_profile=building_profile)
        .order_by("display_order", "floor__number", "public_id")
    )


def bulk_update_floors(
    building_profile: BuildingPublicProfile,
    *,
    action: str,
    items: list[dict[str, Any]],
    actor,
    request=None,
) -> list[FloorPublicProfile]:
    floor_ids = [row["floor"] for row in items]
    if len(floor_ids) != len(set(floor_ids)):
        raise err.ValidationError(
            "Floor bulk operation contains duplicates.",
            details={"reason": "FLOOR_ORDER_INVALID"},
        )
    with transaction.atomic():
        profiles = {
            row.floor_id: row
            for row in _floor_profile_queryset()
            .select_for_update(of=("self",))
            .filter(
                company=building_profile.company,
                building_profile=building_profile,
                floor_id__in=floor_ids,
            )
        }
        if len(profiles) != len(items):
            raise err.NotFound(
                "Floor not found.",
                details={"reason": "FLOOR_WRONG_BUILDING"},
            )
        for item in items:
            profile = profiles[item["floor"]]
            if profile.row_version != item["expected_version"]:
                raise err.Conflict(
                    "Stale floor public profile version.",
                    details={"reason": "FLOOR_STALE_VERSION"},
                )
        if action == "publish":
            for item in items:
                publish_floor_profile(
                    profiles[item["floor"]],
                    expected_version=item["expected_version"],
                    actor=actor,
                    request=request,
                )
        else:
            for item in items:
                profile = profiles[item["floor"]]
                profile.is_visible = False
                profile.bump_version()
                profile.save(update_fields=["is_visible", "row_version", "updated_at"])
            audit.record(
                "floors.public_profiles_hidden",
                company=building_profile.company,
                actor=actor,
                entity_type=ENTITY,
                entity_id=building_profile.pk,
                entity_label=building_profile.public_slug,
                new_values={"floors": [str(value) for value in floor_ids]},
                request=request,
            )
    invalidate_company(building_profile.company_id)
    return list(
        _floor_profile_queryset()
        .filter(building_profile=building_profile)
        .order_by("display_order", "floor__number", "public_id")
    )


def issue_preview_token(
    profile: BuildingPublicProfile,
    *,
    actor,
    request=None,
) -> tuple[str, int]:
    token = signing.dumps(
        {
            "company_id": str(profile.company_id),
            "project_id": str(profile.building.project_id),
            "profile_id": str(profile.pk),
            "actor_id": str(actor.pk),
            "version": profile.row_version,
        },
        salt=BUILDING_PREVIEW_SALT,
        compress=True,
    )
    audit.record(
        "buildings.public_preview_token_issued",
        company=profile.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=profile.pk,
        entity_label=profile.public_slug,
        request=request,
    )
    return token, PREVIEW_MAX_AGE_SECONDS


def issue_floor_preview_token(
    profile: FloorPublicProfile,
    *,
    actor,
    request=None,
) -> tuple[str, int]:
    token = signing.dumps(
        {
            "company_id": str(profile.company_id),
            "building_profile_id": str(profile.building_profile_id),
            "floor_profile_id": str(profile.pk),
            "actor_id": str(actor.pk),
            "building_version": profile.building_profile.row_version,
            "floor_version": profile.row_version,
        },
        salt=FLOOR_PREVIEW_SALT,
        compress=True,
    )
    audit.record(
        "floors.public_preview_token_issued",
        company=profile.company,
        actor=actor,
        entity_type=FLOOR_ENTITY,
        entity_id=profile.pk,
        entity_label=profile.public_identifier,
        request=request,
    )
    return token, PREVIEW_MAX_AGE_SECONDS


def _active_preview_membership(company, actor_id) -> Membership | None:
    return (
        Membership.objects.for_company(company)
        .filter(user_id=actor_id, status=Membership.Status.ACTIVE)
        .first()
    )


def _load_building_preview(token: str, company) -> BuildingPublicProfile:
    try:
        data = signing.loads(
            token,
            salt=BUILDING_PREVIEW_SALT,
            max_age=PREVIEW_MAX_AGE_SECONDS,
        )
    except signing.SignatureExpired as exc:
        raise err.InvalidCredentials(
            "Building preview token expired.",
            details={"reason": "BUILDING_PREVIEW_EXPIRED"},
        ) from exc
    except signing.BadSignature as exc:
        raise err.InvalidCredentials(
            "Building preview token invalid.",
            details={"reason": "BUILDING_PREVIEW_INVALID"},
        ) from exc
    profile = (
        _profile_queryset()
        .filter(
            company=company,
            pk=data.get("profile_id"),
            building__project_id=data.get("project_id"),
        )
        .first()
    )
    if (
        str(data.get("company_id")) != str(company.pk)
        or profile is None
        or profile.row_version != int(data.get("version", -1))
    ):
        raise err.InvalidCredentials(
            "Building preview token invalid.",
            details={"reason": "BUILDING_PREVIEW_INVALID"},
        )
    membership = _active_preview_membership(company, data.get("actor_id"))
    if not authz.has_permission(membership, BUILDING_PREVIEW_PERMISSION):
        raise err.InvalidCredentials(
            "Building preview permission is no longer active.",
            details={"reason": "BUILDING_PREVIEW_INVALID"},
        )
    return profile


def _load_floor_preview(token: str, company) -> FloorPublicProfile:
    try:
        data = signing.loads(
            token,
            salt=FLOOR_PREVIEW_SALT,
            max_age=PREVIEW_MAX_AGE_SECONDS,
        )
    except signing.SignatureExpired as exc:
        raise err.InvalidCredentials(
            "Floor preview token expired.",
            details={"reason": "BUILDING_PREVIEW_EXPIRED"},
        ) from exc
    except signing.BadSignature as exc:
        raise err.InvalidCredentials(
            "Floor preview token invalid.",
            details={"reason": "BUILDING_PREVIEW_INVALID"},
        ) from exc
    profile = (
        _floor_profile_queryset()
        .filter(
            company=company,
            pk=data.get("floor_profile_id"),
            building_profile_id=data.get("building_profile_id"),
        )
        .first()
    )
    if (
        str(data.get("company_id")) != str(company.pk)
        or profile is None
        or profile.row_version != int(data.get("floor_version", -1))
        or profile.building_profile.row_version != int(data.get("building_version", -1))
    ):
        raise err.InvalidCredentials(
            "Floor preview token invalid.",
            details={"reason": "BUILDING_PREVIEW_INVALID"},
        )
    membership = _active_preview_membership(company, data.get("actor_id"))
    if not authz.has_permission(membership, BUILDING_PREVIEW_PERMISSION):
        raise err.InvalidCredentials(
            "Floor preview permission is no longer active.",
            details={"reason": "BUILDING_PREVIEW_INVALID"},
        )
    return profile


def map_public_unit_status(status: str) -> str:
    if status == Unit.Status.AVAILABLE:
        return "available"
    if status in (Unit.Status.RESERVED, Unit.Status.BOOKED):
        return "reserved"
    if status == Unit.Status.SOLD:
        return "sold"
    return "not_available"


def _public_units(building: Building):
    return (
        Unit.objects.for_company(building.company)
        .filter(
            building=building,
            project=building.project,
            is_public=True,
            is_active=True,
            deleted_at__isnull=True,
        )
        .exclude(status__in=EXCLUDED_UNIT_STATUSES)
    )


# --- Инварианти «filter-what-you-show» ---------------------------------------
#
# ҚОИДА: ҳар ҷамъбаст (``Min``/``Max``/``aggregate``) бояд аз ҲАМОН маҷмӯае
# ҳисоб шавад, ки корт нишон медиҳад. Вагарна ҷамъбаст маҳз ҳамон қиматеро
# бармегардонад, ки соҳиб пинҳон кардааст: агар дар ошёна ЯГОНА квартираи
# нархпинҳони дастрас бошад, ``statistics.starting_price`` айнан нархи ӯст ва
# пинҳонкунӣ бемаъно мешавад. Ҳамин ҳолат барои ``minimum_area``/``maximum_area``.
#
# Пеш аз ин ҳар ҷои ҷамъбаст қоидаро аз нав менавишт ва ЧОР ҷой сатҳи
# ``UnitPublicProfile``-ро тамоман фаромӯш карда буд. Барои он ки ин камбудӣ
# дигар такрор нашавад, ҳарду рӯи ЯК қоида ҳамин ҷо паҳлӯи ҳам мемонанд:
#
# * ``unit_price_visible_q``/``unit_area_visible_q`` — барои ҷамъбасти SQL
#   (саҳифа ва корти бино, корти лоиҳа, маркери харита);
# * ``unit_shows_price``/``unit_shows_area`` ва ``visible_unit_price``/
#   ``visible_unit_area`` — барои сатри аллакай хондашуда (саҳифаи ошёна
#   ҳамаи объектҳоро ба хотира мегирад ва корт ҳаминҳоро истифода мебарад).
#
# Набудани ``UnitPublicProfile`` рафтори Phase 4.4-ро нигоҳ медорад: ҳеҷ қарори
# 4.5 барои он объект гирифта нашудааст, бинобар ин танҳо парчами волидайн
# қарор мегирад.


def unit_price_visible_q(prefix: str = "") -> Q:
    """«Нархи ин объект ба меҳмон намоён аст» — барои ``filter``/``aggregate``.

    ``prefix`` роҳи муносибат то ``Unit`` аст, бо ``__`` дар охир (мас.
    ``"project__units__"`` ҳангоми ҷамъбаст аз ``Project``).
    """
    field = f"{prefix}public_profile"
    return Q(**{f"{field}__isnull": True}) | Q(**{f"{field}__show_price": True})


def unit_area_visible_q(prefix: str = "") -> Q:
    """Ҳамон қоида барои МАСОҲАТ (``show_area``)."""
    field = f"{prefix}public_profile"
    return Q(**{f"{field}__isnull": True}) | Q(**{f"{field}__show_area": True})


def unit_shows_price(unit: Unit, *, parent_shows_prices: bool = True) -> bool:
    """Ду сатҳи парчами нарх бо «ва»: волидайн (4.4) ва худи объект (4.5)."""
    profile = getattr(unit, "public_profile", None)
    return parent_shows_prices and (profile is None or profile.show_price)


def unit_shows_area(unit: Unit, *, parent_shows_areas: bool = True) -> bool:
    """Ҳамон ҷамъи ду сатҳ барои масоҳат."""
    profile = getattr(unit, "public_profile", None)
    return parent_shows_areas and (profile is None or profile.show_area)


def visible_unit_price(unit: Unit, *, parent_shows_prices: bool = True) -> Decimal | None:
    """Нархи намоёни як объекти аллакай хондашуда (ё ``None``)."""
    if not unit_shows_price(unit, parent_shows_prices=parent_shows_prices):
        return None
    return unit.final_price or unit.current_price


def visible_unit_area(unit: Unit, *, parent_shows_areas: bool = True) -> Decimal | None:
    """Масоҳати намоёни як объекти аллакай хондашуда (ё ``None``)."""
    if not unit_shows_area(unit, parent_shows_areas=parent_shows_areas):
        return None
    return unit.total_area


def visible_starting_price(units, *, show_prices: bool = True) -> Decimal | None:
    """«Нархи ибтидоӣ» аз ҲАМОН маҷмӯае, ки корт нишон медиҳад.

    ``final_price`` бартарӣ дорад ва танҳо агар дар тамоми маҷмӯа ҳеҷ як
    набошад, ``current_price`` гирифта мешавад — ҳамон семантикаи пештара,
    вале дар ЯК пурсиш ва бо гейти намоён будан.
    """
    if not show_prices:
        return None
    rows = units.filter(status=Unit.Status.AVAILABLE).filter(unit_price_visible_q())
    bounds = rows.aggregate(final=Min("final_price"), current=Min("current_price"))
    return bounds["final"] if bounds["final"] is not None else bounds["current"]


def visible_area_bounds(units, *, show_areas: bool = True) -> dict[str, Decimal | None]:
    """Ҳудуди масоҳат аз ҲАМОН маҷмӯае, ки корт нишон медиҳад."""
    if not show_areas:
        return {"minimum_area": None, "maximum_area": None}
    rows = units.filter(unit_area_visible_q())
    return rows.aggregate(minimum_area=Min("total_area"), maximum_area=Max("total_area"))


def _published_project_profile(building: Building) -> ProjectPublicProfile | None:
    return ProjectPublicProfile.objects.filter(
        company=building.company,
        project=building.project,
        is_public=True,
        publication_status=ProjectPublicProfile.Status.PUBLISHED,
        project__is_active=True,
        project__deleted_at__isnull=True,
    ).first()


def _translation(
    profile: BuildingPublicProfile,
    locale: str,
    *,
    draft: bool,
) -> dict[str, str]:
    site = PublicSiteSettings.objects.get(company=profile.company)
    if draft:
        rows = {row.locale: _translation_row(row) for row in profile.translations.all()}
    else:
        snapshot = profile.published_snapshot or {}
        rows = snapshot.get("translations", {}) if isinstance(snapshot, dict) else {}
    return deepcopy(rows.get(locale) or rows.get(site.default_locale) or {})


def _floor_translation(
    profile: FloorPublicProfile,
    locale: str,
    *,
    draft: bool,
) -> dict[str, str]:
    site = PublicSiteSettings.objects.get(company=profile.company)
    if draft:
        rows = {row.locale: _floor_translation_row(row) for row in profile.translations.all()}
    else:
        snapshot = profile.published_snapshot or {}
        rows = snapshot.get("translations", {}) if isinstance(snapshot, dict) else {}
    return deepcopy(rows.get(locale) or rows.get(site.default_locale) or {})


def _localized(row: dict[str, Any], field: str, locale: str, default_locale: str) -> str:
    return _clean(row.get(f"{field}_{locale}") or row.get(f"{field}_{default_locale}"))


def _visible_floor_profiles(profile: BuildingPublicProfile):
    return (
        _floor_profile_queryset()
        .filter(
            company=profile.company,
            building_profile=profile,
            is_visible=True,
            publication_status=FloorPublicProfile.Status.PUBLISHED,
            floor__is_active=True,
            floor__deleted_at__isnull=True,
        )
        .order_by("display_order", "floor__number", "public_id")
    )


def _project_public_slug(building: Building) -> str:
    project_profile = _published_project_profile(building)
    if project_profile is None:
        return ""
    return project_profile.public_slug


def _building_card(
    profile: BuildingPublicProfile,
    locale: str,
    *,
    draft: bool = False,
) -> dict[str, Any]:
    building = profile.building
    trans = _translation(profile, locale, draft=draft)
    project_slug = _project_public_slug(building)
    units = _public_units(building)
    available = units.filter(status=Unit.Status.AVAILABLE)
    floors_count = _visible_floor_profiles(profile).count()
    image = profile.cover_image or profile.hero_image or building.cover_image
    # Нарх аз ёридиҳандаи МАРКАЗӢ: пеш аз ин ин ҷо ``Min("final_price")``-и ХОМ
    # буд ва парчами ``UnitPublicProfile.show_price``-и ҳар квартираро сарфи
    # назар мекард (ниг. эзоҳи «filter-what-you-show» дар боло).
    minimum = visible_starting_price(units, show_prices=profile.show_prices)
    return {
        "public_id": str(profile.public_id),
        "slug": profile.public_slug,
        "project_slug": project_slug,
        "title": trans.get("title") or building.name,
        "code": building.code,
        "status": trans.get("status_label") or building.status,
        "progress": profile.public_progress if profile.show_progress else None,
        "completion_date": (
            building.actual_completion_date or building.planned_completion_date
            if profile.show_completion_date
            else None
        ),
        "floors_count": floors_count,
        "apartments_count": units.count(),
        "available_units": available.count() if profile.show_available_units else 0,
        "starting_price": minimum,
        "currency": building.project.currency,
        "image": _public_file_url(image, profile.company),
        "image_alt": trans.get("image_alt") or trans.get("title") or building.name,
        "detail_path": (
            f"/{locale}/projects/{project_slug}/buildings/{profile.public_slug}"
            if project_slug
            else ""
        ),
    }


def building_list_payload(company, locale: str, *, project_slug: str) -> dict[str, Any]:
    from .public_cache import get_generation, get_payload, set_payload

    cache_key = (
        f"list:v{PAYLOAD_SHAPE_VERSION}:{company.pk}:{locale}:{project_slug.lower()}:"
        f"{get_generation(company.pk)}"
    )
    cached = get_payload(cache_key)
    if cached is not None:
        return cached
    project_profile = (
        ProjectPublicProfile.objects.select_related("project")
        .filter(
            company=company,
            public_slug__iexact=project_slug,
            is_public=True,
            publication_status=ProjectPublicProfile.Status.PUBLISHED,
            project__is_active=True,
            project__deleted_at__isnull=True,
        )
        .first()
    )
    if project_profile is None:
        raise err.NotFound(
            "Project not found.",
            details={"reason": "BUILDING_NOT_FOUND"},
        )
    profiles = (
        _profile_queryset()
        .filter(
            company=company,
            building__project=project_profile.project,
            building__is_active=True,
            building__deleted_at__isnull=True,
            is_public=True,
            publication_status=BuildingPublicProfile.Status.PUBLISHED,
        )
        .exclude(building__status__in=(Building.Status.ARCHIVED, Building.Status.CANCELLED))
        .order_by("-is_featured", "display_order", "public_id")
    )
    payload = {
        "count": profiles.count(),
        "results": [_building_card(profile, locale) for profile in profiles],
    }
    set_payload(cache_key, payload)
    return payload


def _resolve_building_profile(
    company,
    *,
    project_slug: str,
    building_slug: str,
    preview_token: str | None,
) -> tuple[BuildingPublicProfile, bool]:
    if preview_token:
        profile = _load_building_preview(preview_token, company)
        project_profile = ProjectPublicProfile.objects.filter(
            company=company,
            project=profile.building.project,
            public_slug__iexact=project_slug,
        ).first()
        if project_profile is None or profile.public_slug.lower() != building_slug.lower():
            raise err.NotFound(
                "Building not found.",
                details={"reason": "BUILDING_NOT_FOUND"},
            )
        return profile, True
    profile = (
        _profile_queryset()
        .filter(
            company=company,
            public_slug__iexact=building_slug,
            is_public=True,
            publication_status=BuildingPublicProfile.Status.PUBLISHED,
            building__is_active=True,
            building__deleted_at__isnull=True,
            building__project__public_profile__public_slug__iexact=project_slug,
            building__project__public_profile__is_public=True,
            building__project__public_profile__publication_status=ProjectPublicProfile.Status.PUBLISHED,
            building__project__is_active=True,
            building__project__deleted_at__isnull=True,
        )
        .exclude(building__status__in=(Building.Status.ARCHIVED, Building.Status.CANCELLED))
        .first()
    )
    if profile is None:
        raise err.NotFound(
            "Building not found.",
            details={"reason": "BUILDING_NOT_FOUND"},
        )
    return profile, False


def _floor_summary(
    profile: FloorPublicProfile,
    locale: str,
    *,
    project_slug: str,
    building_slug: str,
) -> dict[str, Any]:
    trans = _floor_translation(profile, locale, draft=False)
    units = _public_units(profile.floor.building).filter(floor=profile.floor)
    return {
        "public_id": str(profile.public_id),
        "identifier": profile.public_identifier,
        "label": trans.get("public_label") or profile.floor.label or str(profile.floor.number),
        "number": profile.floor.number,
        "floor_type": profile.floor.floor_type,
        "display_order": profile.display_order,
        "units_count": units.count(),
        "available_units": units.filter(status=Unit.Status.AVAILABLE).count(),
        "detail_path": (
            f"/{locale}/projects/{project_slug}/buildings/{building_slug}"
            f"/floors/{profile.public_identifier}"
        ),
    }


def _snapshot_media(
    profile: BuildingPublicProfile,
    locale: str,
    *,
    draft: bool,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    site = PublicSiteSettings.objects.get(company=profile.company)
    snapshot = _snapshot(profile) if draft else deepcopy(profile.published_snapshot or {})
    gallery_rows = snapshot.get("gallery", [])
    document_rows = snapshot.get("documents", [])
    file_ids = [
        row.get("file_id")
        for row in [*gallery_rows, *document_rows]
        if isinstance(row, dict) and row.get("file_id")
    ]
    files = {
        str(row.pk): row
        for row in FileObject.objects.filter(
            company=profile.company,
            pk__in=file_ids,
            is_private=False,
            content_type__in=PUBLIC_IMAGE_MIME_TYPES | PUBLIC_DOCUMENT_MIME_TYPES,
        )
    }
    gallery: list[dict[str, Any]] = []
    for row in gallery_rows:
        file_object = files.get(str(row.get("file_id")))
        if file_object is None or file_object.content_type not in PUBLIC_IMAGE_MIME_TYPES:
            continue
        url = _public_file_url(file_object, profile.company)
        if url:
            gallery.append(
                {
                    "url": url,
                    "caption": _localized(row, "caption", locale, site.default_locale),
                    "alt": _localized(row, "alt", locale, site.default_locale),
                }
            )
    amenities = [
        {
            "key": row.get("key"),
            "icon": row.get("icon"),
            "category": row.get("category"),
            "title": _localized(row, "title", locale, site.default_locale),
            "description": _localized(row, "description", locale, site.default_locale),
        }
        for row in snapshot.get("amenities", [])
        if row.get("is_visible")
    ]
    documents: list[dict[str, Any]] = []
    for row in document_rows:
        if not row.get("is_public") or row.get("locale") not in ("", locale):
            continue
        file_object = files.get(str(row.get("file_id")))
        if file_object is None or file_object.content_type not in PUBLIC_DOCUMENT_MIME_TYPES:
            continue
        url = _public_file_url(file_object, profile.company)
        if url:
            documents.append(
                {
                    "type": row.get("document_type"),
                    "title": _localized(row, "title", locale, site.default_locale),
                    "url": url,
                    "content_type": file_object.content_type,
                    "size": file_object.size,
                }
            )
    return gallery, amenities, documents


def building_detail_payload(
    company,
    locale: str,
    *,
    project_slug: str,
    building_slug: str,
    preview_token: str | None = None,
) -> dict[str, Any]:
    from .public_cache import get_generation, get_payload, set_payload

    profile, draft = _resolve_building_profile(
        company,
        project_slug=project_slug,
        building_slug=building_slug,
        preview_token=preview_token,
    )
    cache_key = (
        f"detail:v{PAYLOAD_SHAPE_VERSION}:{company.pk}:{locale}:{profile.pk}:"
        f"{profile.row_version}:{get_generation(company.pk)}"
    )
    if not draft:
        cached = get_payload(cache_key)
        if cached is not None:
            return cached
    site = PublicSiteSettings.objects.get(company=company)
    trans = _translation(profile, locale, draft=draft)
    building = profile.building
    units = _public_units(building)
    available = units.filter(status=Unit.Status.AVAILABLE)
    counts = Counter(
        map_public_unit_status(status) for status in units.values_list("status", flat=True)
    )
    # Ҳарду ҷамъбаст аз ёридиҳандаи МАРКАЗӢ мераванд: масоҳат гейти
    # ``UnitPublicProfile.show_area``-ро мегирад ва нарх — ҳам ``show_prices``-и
    # бино, ҳам ``show_price``-и ҳар квартираро. Пеш аз ин ҳарду ҷамъбасти ХОМ
    # буданд ва ``statistics`` масоҳат ва нархи дақиқи квартираи пинҳонро
    # ошкор мекард.
    area_bounds = visible_area_bounds(units)
    starting_price = visible_starting_price(units, show_prices=profile.show_prices)
    floor_profiles = (
        list(_visible_floor_profiles(profile)) if profile.show_floors and not draft else []
    )
    if draft and profile.show_floors:
        floor_profiles = list(
            _floor_profile_queryset()
            .filter(
                building_profile=profile,
                is_visible=True,
                floor__is_active=True,
                floor__deleted_at__isnull=True,
            )
            .order_by("display_order", "floor__number", "public_id")
        )
    gallery, amenities, documents = _snapshot_media(profile, locale, draft=draft)
    related = (
        _profile_queryset()
        .filter(
            company=company,
            building__project=building.project,
            building__is_active=True,
            building__deleted_at__isnull=True,
            is_public=True,
            publication_status=BuildingPublicProfile.Status.PUBLISHED,
        )
        .exclude(pk=profile.pk)
        .exclude(building__status__in=(Building.Status.ARCHIVED, Building.Status.CANCELLED))
        .order_by("-is_featured", "display_order", "public_id")[:3]
    )
    hero = profile.hero_image or profile.cover_image or building.cover_image
    project_profile = ProjectPublicProfile.objects.get(project=building.project)
    project_snapshot = project_profile.published_snapshot or {}
    project_translations = project_snapshot.get("translations", {})
    project_trans = (
        project_translations.get(locale) or project_translations.get(site.default_locale) or {}
    )
    payload = {
        "public_id": str(profile.public_id),
        "slug": profile.public_slug,
        "project": {
            "public_id": str(project_profile.public_id),
            "slug": project_profile.public_slug,
            "title": project_trans.get("title") or building.project.name,
            "detail_path": f"/{locale}/projects/{project_profile.public_slug}",
        },
        "title": trans.get("title") or building.name,
        "short_description": trans.get("short_description", ""),
        "full_description": trans.get("full_description", ""),
        "location": trans.get("public_location") or building.address,
        "status": trans.get("status_label") or building.status,
        "progress": {
            "value": profile.public_progress if profile.show_progress else None,
            "stage": (
                trans.get("stage_label") or profile.public_stage if profile.show_progress else ""
            ),
            "updated_at": profile.progress_updated_at if profile.show_progress else None,
        },
        "completion_date": (
            building.actual_completion_date or building.planned_completion_date
            if profile.show_completion_date
            else None
        ),
        "starting_price": starting_price,
        "currency": building.project.currency,
        "available_units": available.count() if profile.show_available_units else 0,
        "image": _public_file_url(hero, company),
        "image_alt": trans.get("image_alt") or trans.get("title") or building.name,
        "gallery": gallery,
        "statistics": {
            "floors": len(floor_profiles),
            "apartments": units.count(),
            "available_units": counts["available"],
            "reserved_units": counts["reserved"],
            "sold_units": counts["sold"],
            "not_available_units": counts["not_available"],
            "minimum_area": area_bounds["minimum_area"],
            "maximum_area": area_bounds["maximum_area"],
            # ҲАМОН қимат, ки дар боло дода мешавад — як манбаъ, як гейт.
            # Пеш аз ин ин калид ``show_prices``-ро тамоман намепурсид, дар
            # ҳоле ки саҳифа тамоми ``statistics``-ро ҳамчун ``<dl>`` бо
            # барчаспи «Нархи ибтидоӣ» render мекунад — яъне хомӯш кардани
            # парчам ҳеҷ таъсире надошт.
            "starting_price": starting_price,
        },
        "floors": [
            _floor_summary(
                row,
                locale,
                project_slug=project_profile.public_slug,
                building_slug=profile.public_slug,
            )
            for row in floor_profiles
        ],
        "amenities": amenities if profile.show_amenities else [],
        "documents": documents if profile.show_documents else [],
        "related_buildings": [_building_card(row, locale) for row in related],
        "seo": {
            "title": trans.get("seo_title") or trans.get("title") or building.name,
            "description": (
                trans.get("seo_description")
                or trans.get("short_description")
                or site.seo_description
            ),
            # og:image → metadata-и Next.js → crawler берун аз саҳифа:
            # суроғаи МУТЛАҚ, на роҳи origin-нисбӣ (ниг. `_public_file_url`).
            "image": _public_file_url(profile.og_image or hero, company, absolute=True),
            "canonical_path": (
                f"/{locale}/projects/{project_profile.public_slug}"
                f"/buildings/{profile.public_slug}"
            ),
            "robots": "noindex,nofollow" if draft else "index,follow",
        },
        "cta": {
            "label": trans.get("cta_label") or "Contact us",
            "phone": site.contact_phone or None,
            "email": site.contact_email or None,
        },
        "updated_at": profile.updated_at,
    }
    if not draft:
        set_payload(cache_key, payload)
    return payload


def floor_list_payload(
    company,
    locale: str,
    *,
    project_slug: str,
    building_slug: str,
) -> dict[str, Any]:
    building_payload = building_detail_payload(
        company,
        locale,
        project_slug=project_slug,
        building_slug=building_slug,
    )
    return {"count": len(building_payload["floors"]), "results": building_payload["floors"]}


def _unit_preview(
    unit: Unit,
    profile: FloorPublicProfile,
    locale: str,
    index: int,
) -> dict[str, Any]:
    """Як корти пешнамоиши квартира дар саҳифаи ошёна (Phase 4.4).

    Ду сатҳи намоён будан бо «ва» ҷамъ мешаванд:

    * парчамҳои ОШЁНА (``show_unit_numbers|show_areas|show_prices|
      show_statuses``) — қарори 4.4 барои тамоми ошёна;
    * парчамҳои худи КВАРТИРА (``UnitPublicProfile.show_*``) — қарори 4.5
      барои як объект.

    Сатҳи дуюм пеш аз ин ин ҷо тамоман хонда намешуд: соҳиб нархи як
    квартираро дар муҳаррири 4.5 пинҳон мекард, вале саҳифаи ошёна ҳамон
    нархро ҳамчунон нишон медод. Квартираи БЕ профили оммавӣ рафтори 4.4-ро
    нигоҳ медорад (ҳеҷ қарори 4.5 барои он гирифта нашудааст).
    """
    unit_profile = getattr(unit, "public_profile", None)
    show_numbers = profile.show_unit_numbers and (
        unit_profile is None or unit_profile.show_unit_number
    )
    # Масоҳат ва нарх ҲАМОН ёридиҳандаро мепурсанд, ки ҷамъбасти ``statistics``
    # мепурсад — вагарна корт ва ҷамъбаст боз аз ҳам дур мешуданд.
    show_areas = unit_shows_area(unit, parent_shows_areas=profile.show_areas)
    show_prices = unit_shows_price(unit, parent_shows_prices=profile.show_prices)
    show_statuses = profile.show_statuses and (unit_profile is None or unit_profile.show_status)

    status = map_public_unit_status(unit.status)
    label_locale = locale if locale in PUBLIC_STATUS_LABELS else "tg"
    image = unit.cover_image
    return {
        "public_identifier": unit.number if show_numbers else f"unit-{index + 1}",
        "number": unit.number if show_numbers else None,
        "rooms": unit.rooms,
        "total_area": unit.total_area if show_areas else None,
        "living_area": unit.living_area if show_areas else None,
        "status": status if show_statuses else "not_available",
        "status_label": (
            PUBLIC_STATUS_LABELS[label_locale][status]
            if show_statuses
            else PUBLIC_STATUS_LABELS[label_locale]["not_available"]
        ),
        "price": (
            unit.final_price or unit.current_price
            if show_prices and status == "available"
            else None
        ),
        "currency": unit.currency,
        "layout": unit.unit_type.name if unit.unit_type else unit.label,
        "orientation": unit.orientation,
        "image": _public_file_url(image, profile.company),
    }


def floor_detail_payload(
    company,
    locale: str,
    *,
    project_slug: str,
    building_slug: str,
    floor_identifier: str,
    preview_token: str | None = None,
) -> dict[str, Any]:
    from .public_cache import get_generation, get_payload, set_payload

    draft = bool(preview_token)
    if preview_token:
        profile = _load_floor_preview(preview_token, company)
        if (
            profile.public_identifier.lower() != floor_identifier.lower()
            or profile.building_profile.public_slug.lower() != building_slug.lower()
            or _project_public_slug(profile.floor.building).lower() != project_slug.lower()
        ):
            raise err.NotFound(
                "Floor not found.",
                details={"reason": "FLOOR_NOT_FOUND"},
            )
    else:
        profile = (
            _floor_profile_queryset()
            .filter(
                company=company,
                public_identifier__iexact=floor_identifier,
                is_visible=True,
                publication_status=FloorPublicProfile.Status.PUBLISHED,
                building_profile__public_slug__iexact=building_slug,
                building_profile__is_public=True,
                building_profile__publication_status=BuildingPublicProfile.Status.PUBLISHED,
                floor__building__project__public_profile__public_slug__iexact=project_slug,
                floor__building__project__public_profile__is_public=True,
                floor__building__project__public_profile__publication_status=ProjectPublicProfile.Status.PUBLISHED,
                floor__is_active=True,
                floor__deleted_at__isnull=True,
                floor__building__is_active=True,
                floor__building__deleted_at__isnull=True,
            )
            .first()
        )
        if profile is None:
            raise err.NotFound(
                "Floor not found.",
                details={"reason": "FLOOR_NOT_FOUND"},
            )
    cache_key = (
        f"floor:v{PAYLOAD_SHAPE_VERSION}:{company.pk}:{locale}:{profile.pk}:"
        f"{profile.row_version}:{get_generation(company.pk)}"
    )
    if not draft:
        cached = get_payload(cache_key)
        if cached is not None:
            return cached
    trans = _floor_translation(profile, locale, draft=draft)
    building = profile.floor.building
    building_profile = profile.building_profile
    units_qs = (
        _public_units(building)
        .filter(floor=profile.floor)
        .select_related("unit_type", "cover_image", "public_profile")
        .order_by("position", "number", "pk")[:120]
    )
    units = list(units_qs)
    previews = [_unit_preview(unit, profile, locale, index) for index, unit in enumerate(units)]
    status_counts = Counter(row["status"] for row in previews)
    # Ҳарду рӯйхат маҳз аз ҳамон ду ёридиҳандае ҷамъ мешаванд, ки корти боло
    # истифода мебарад. Пеш аз ин ин ҷо ``unit.total_area``/``unit.final_price``-и
    # ХОМ хонда мешуд: агар дар ошёна ЯГОНА квартираи нархпинҳони дастрас
    # мебуд, ``statistics.starting_price`` айнан нархи ӯро медод.
    areas: list[Decimal] = []
    prices: list[Decimal] = []
    for unit in units:
        area = visible_unit_area(unit, parent_shows_areas=profile.show_areas)
        if area is not None:
            areas.append(area)
        if unit.status != Unit.Status.AVAILABLE:
            continue
        price = visible_unit_price(unit, parent_shows_prices=profile.show_prices)
        if price is not None:
            prices.append(price)
    rooms = Counter(unit.rooms for unit in units)
    project_public_slug = _project_public_slug(building)
    plan_image = profile.plan_image
    if not draft:
        plan_id = (profile.published_snapshot or {}).get("plan_image_id")
        if plan_id:
            plan_image = FileObject.objects.filter(
                company=company,
                pk=plan_id,
                is_private=False,
                content_type__in=PUBLIC_IMAGE_MIME_TYPES,
            ).first()
        elif profile.published_snapshot:
            plan_image = None
    plan_url = _public_file_url(plan_image, company)
    label = trans.get("public_label") or profile.floor.label or str(profile.floor.number)
    building_trans = _translation(building_profile, locale, draft=False)
    label_locale = locale if locale in PUBLIC_STATUS_LABELS else "tg"
    legend = [
        {
            "status": status,
            "label": PUBLIC_STATUS_LABELS[label_locale][status],
            "count": status_counts[status],
        }
        for status in ("available", "reserved", "sold", "not_available")
    ]
    payload = {
        "public_id": str(profile.public_id),
        "identifier": profile.public_identifier,
        "label": label,
        "number": profile.floor.number,
        "floor_type": profile.floor.floor_type,
        "building": {
            "public_id": str(building_profile.public_id),
            "slug": building_profile.public_slug,
            "title": building_trans.get("title") or building.name,
            "detail_path": (
                f"/{locale}/projects/{project_public_slug}/buildings/{building_profile.public_slug}"
            ),
        },
        "plan": {
            "url": plan_url,
            "alt": trans.get("plan_alt") or label,
            "available": bool(plan_url),
        },
        "statistics": {
            "units": len(units),
            "available_units": status_counts["available"],
            "reserved_units": status_counts["reserved"],
            "sold_units": status_counts["sold"],
            "not_available_units": status_counts["not_available"],
            "by_rooms": [
                {"rooms": room_count, "count": count} for room_count, count in sorted(rooms.items())
            ],
            "minimum_area": min(areas) if areas else None,
            "maximum_area": max(areas) if areas else None,
            # Гейти ``show_prices`` аллакай дар ``visible_unit_price`` аст.
            "starting_price": min(prices) if prices else None,
        },
        "units": previews,
        "legend": legend,
        "seo": {
            "title": trans.get("seo_title")
            or f"{label} — {building_trans.get('title') or building.name}",
            "description": trans.get("seo_description")
            or building_trans.get("short_description", ""),
            "canonical_path": (
                f"/{locale}/projects/{project_public_slug}/buildings/{building_profile.public_slug}"
                f"/floors/{profile.public_identifier}"
            ),
            # Floor pages are intentionally noindex: content is a thin inventory
            # projection and canonical building pages carry the durable SEO value.
            "robots": "noindex,nofollow" if draft else "noindex,follow",
        },
        "updated_at": profile.updated_at,
    }
    if not draft:
        set_payload(cache_key, payload)
    return payload


def invalidate_company(company_id) -> None:
    from .public_cache import invalidate_company as invalidate

    invalidate(company_id)


# ---------------------------------------------------------------------------
# Phase 4.5 — домени publication-и КВАРТИРА (Unit)
#
# Ҳамаи функсияҳои поён ТАНҲО ба ``UnitPublicProfile`` дахл доранд ва ҳеҷ
# рафтори мавҷудаи бино/ошёнаро тағйир намедиҳанд. ``map_public_unit_status``-и
# кӯҳна барои сафҳаи ошёна дар ҷои худ мемонад (он ҳолати draft/archived-ро ба
# ``not_available`` мепартояд, зеро дар нақшаи ошёна ҳар чорхона бояд ранг
# дошта бошад). Каталоги квартираҳо мантиқи дигар мехоҳад — чунин объект бояд
# УМУМАН нишон дода нашавад, бинобар ин ``public_status_of`` ҷудо аст.
# ---------------------------------------------------------------------------

UNIT_ENTITY = "unit_public_profile"

#: Ҳолати оммавӣ, ки маънои «ин объект ба каталог намедарояд»-ро дорад.
PUBLIC_STATUS_EXCLUDED = "excluded"

#: Ҳолатҳои оммавии дар каталог нишондодашаванда (тартиби legend).
UNIT_PUBLIC_STATUSES: tuple[str, ...] = ("available", "reserved", "sold", "not_available")

#: MAPPING-и ЯГОНАИ ҳолати дохилӣ -> ҳолати оммавӣ (қарордоди §3).
#:
#: Ин dict ҚАСДАН ``.get()``-и бе fallback истифода мешавад: агар ба
#: ``Unit.Status`` ҳолати нав илова шавад ва ин ҷо фаромӯш шавад, функсия
#: ошкоро хато медиҳад, на ин ки объектро хомӯшона «дастнорас» кунад.
UNIT_PUBLIC_STATUS_MAP: dict[str, str] = {
    Unit.Status.AVAILABLE: "available",
    Unit.Status.RESERVED: "reserved",
    Unit.Status.BOOKED: "reserved",
    Unit.Status.SOLD: "sold",
    Unit.Status.BLOCKED: "not_available",
    Unit.Status.NOT_FOR_SALE: "not_available",
    Unit.Status.DRAFT: PUBLIC_STATUS_EXCLUDED,
    Unit.Status.CANCELLED: PUBLIC_STATUS_EXCLUDED,
    Unit.Status.ARCHIVED: PUBLIC_STATUS_EXCLUDED,
}

#: Номи annotation-и ихтиёрӣ, ки селектори каталог (A2) метавонад ба
#: ``Unit`` часпонад, то ``public_status_of`` барои ҳар сатр пурсиши алоҳида
#: накунад (N+1). Агар набошад, функсия худаш як ``EXISTS`` иҷро мекунад.
UNIT_RESERVATION_ANNOTATION = "has_active_reservation"

#: Калидҳои i18n барои нарх. Backend ҲЕҶ ГОҲ матни тайёр намедиҳад — танҳо
#: калид ё ``null``; матнро frontend мегузорад.
UNIT_PRICE_HIDDEN_KEY = "public.apartments.price.hidden"
UNIT_PRICE_ON_REQUEST_KEY = "public.apartments.price.on_request"

_UNIT_SHOW_FIELDS: tuple[str, ...] = (
    "show_unit_number",
    "show_price",
    "show_price_per_m2",
    "show_status",
    "show_area",
    "show_floor",
    "show_project",
    "show_building",
    "show_features",
)


def _unit_profile_queryset():
    return UnitPublicProfile.objects.select_related(
        "unit",
        "unit__building",
        "unit__project",
        "unit__floor",
        "unit__unit_type",
        "company",
        "cover_image",
        "floor_plan_image",
        "published_by",
    ).prefetch_related("translations")


#: Калимаҳои манъшуда барои slug-и КВАРТИРА (Phase 4.6).
#:
#: ``RESERVED_SLUGS``-и умумӣ роҳҳои сатҳи болоро мебандад; ин ҷо роҳҳои худи
#: каталоги квартираҳо илова мешаванд. Маҳз ``filter-options`` ҳатмист: дар
#: ``urls_public.py`` роҳи ``apartments/filter-options/`` ва
#: ``apartments/<slug>/`` ҳамсоя мебошанд ва квартираи бо ҳамин slug endpoint-и
#: метадодаи филтрҳоро мепӯшонд (ё баръакс — вобаста ба тартиби роҳҳо).
UNIT_RESERVED_SLUGS: frozenset[str] = frozenset(
    RESERVED_SLUGS
    | {
        "apartment",
        "apartments",
        "buildings",
        "compare",
        "detail",
        "favorites",
        "filter-options",
        "filters",
        "floor",
        "new",
        "search",
        "similar",
        "unit",
        "units",
    }
)

#: Дарозии ``UnitPublicProfile.public_slug`` (ҳамон қимати модел).
UNIT_SLUG_MAX_LENGTH = 120

#: Чандто вариант пеш аз гузаштан ба суффикси кафолатан ягона санҷида шавад.
_UNIT_SLUG_ATTEMPTS = 12


def _unit_slug_taken(company, candidates: list[str]) -> set[str]:
    """Кадоме аз номзадҳо аллакай банд аст (профили зинда Ё таърихи redirect).

    Ду пурсиш ҳамагӣ, новобаста аз шумораи номзад. Шакли кӯҳна («як
    ``exists()`` ба ҳар номзад дар ҳалқаи ``while``») дар tenant-и калон, ки
    даҳҳо квартираи ҳамномра дорад, даҳҳо query месохт.

    Таърихи slug низ банд ҳисоб мешавад: агар slug-и кӯҳнаро квартираи НАВ
    гирад, redirect-и доимии квартираи кӯҳна ба ҳадафи бегона мебурд.
    """
    lowered = [value.lower() for value in candidates]
    taken = {
        value.lower()
        for value in UnitPublicProfile.objects.filter(
            company=company, public_slug__in=lowered
        ).values_list("public_slug", flat=True)
    }
    taken.update(
        value.lower()
        for value in UnitPublicSlugHistory.objects.filter(
            company=company, slug__in=lowered, deleted_at__isnull=True
        ).values_list("slug", flat=True)
    )
    return taken


def build_unit_slug(unit: Unit, *, source: str = "") -> str:
    """Slug-и ягона дар доираи як ширкат (роҳи ``/{locale}/apartments/<slug>``).

    Манбаъ: ``source`` (одатан ``public_title``), вагарна ҷуфти «коди бино +
    рақами квартира». Ҳарду метавонанд бо ҳам бархӯранд (ду бинои як лоиҳа
    ҳарду квартираи ``12``), бинобар ин суффикси рақамӣ илова мешавад, ва агар
    он ҳам нарасад — идентификатори худи объект, ки кафолатан ягона аст.
    """
    building_code = unit.building.code if unit.building_id else ""
    # ``public_slug`` як ``SlugField``-и ASCII аст, ва ``slugify`` ҳарфҳои
    # ғайрилотиниро ПАРТОФТА мефиристад: сарлавҳаи «Квартираи Люкс 5» ба «5»
    # табдил меёфт — роҳи оммавии бемаънӣ ва қариб ҳатман бархӯранда. Бинобар
    # ин натиҷаи хеле кӯтоҳ рад мешавад ва ҷуфти «коди бино + рақам» (ки
    # ҳамеша лотинист) ба кор меравад.
    candidate_base = slugify(source)[:100] if source else ""
    base = candidate_base if len(candidate_base) >= 3 else ""
    if not base:
        base = slugify(f"{building_code}-{unit.number}")[:100]
    if not base:
        base = f"unit-{str(unit.pk)[:8]}"
    if base in UNIT_RESERVED_SLUGS:
        base = f"{base}-{str(unit.pk)[:8]}"
    candidates = [base]
    for suffix in range(2, _UNIT_SLUG_ATTEMPTS):
        head = base[: max(1, UNIT_SLUG_MAX_LENGTH - 1 - len(str(suffix)))]
        candidates.append(f"{head}-{suffix}")
    taken = _unit_slug_taken(unit.company, candidates)
    for candidate in candidates:
        if candidate.lower() not in taken:
            return candidate
    return f"unit-{unit.pk}"[:UNIT_SLUG_MAX_LENGTH]


def _unique_unit_slug(unit: Unit) -> str:
    """Slug-и ягона дар доираи як ширкат (барои сафҳаи алоҳидаи 4.6)."""
    return build_unit_slug(unit)


def record_unit_slug_change(profile: UnitPublicProfile, previous_slug: str) -> None:
    """Slug-и кӯҳнаро ба таърихи redirect мегузорад.

    Танҳо барои профиле, ки ВОҚЕАН боре нашр шуда буд (``published_at``): slug-и
    ҳеҷ гоҳ нашрнашуда дар берун вуҷуд надошт ва redirect намехоҳад — сабти он
    ҷадвалро бо номҳои таҳриргари дудила пур мекард.
    """
    previous = _clean(previous_slug).lower()
    if not previous or profile.published_at is None or previous == profile.public_slug.lower():
        return
    UnitPublicSlugHistory.all_objects.update_or_create(
        company=profile.company,
        slug=previous,
        defaults={"profile": profile, "deleted_at": None, "deleted_by": None},
    )


def unit_slug_redirect_target(company, slug: str) -> str | None:
    """Slug-и кӯҳна -> slug-и ҷории ҳамон квартира, ё ``None``.

    Профили ЗИНДА ҳамеша авлавият дорад: агар slug-и дархостшуда ҳоло ба ягон
    профил тааллуқ дошта бошад, ин функсия умуман даъват намешавад (ниг.
    ``public_detail``). Ҳамин тартиб ягона роҳи бехатари ҳамзистии таърих ва
    slug-и нав аст.
    """
    row = (
        UnitPublicSlugHistory.objects.select_related("profile")
        .filter(company=company, slug__iexact=_clean(slug))
        .order_by("-created_at")
        .first()
    )
    if row is None:
        return None
    target = _clean(row.profile.public_slug)
    if not target or target.lower() == _clean(slug).lower():
        return None
    return target


def ensure_unit_profile(unit: Unit) -> UnitPublicProfile:
    """Профили оммавии объектро lazy месозад.

    Ин функсия ҲЕҶ ГОҲ объектро нашр намекунад: сатри нав ҳамеша бо
    ``publication_status=draft`` ва ``is_public=False`` сохта мешавад. Танҳо
    ``publish_unit`` метавонад ҳолати нашрро тағйир диҳад.
    """
    profile = UnitPublicProfile.objects.filter(unit=unit).first()
    if profile is None:
        try:
            profile = UnitPublicProfile.objects.create(
                company=unit.company,
                unit=unit,
                public_slug=_unique_unit_slug(unit),
                display_order=unit.sort_order,
            )
        except IntegrityError:
            profile = UnitPublicProfile.objects.get(unit=unit)
    return _unit_profile_queryset().get(pk=profile.pk)


def _unit_has_active_reservation(unit: Unit) -> bool:
    """Оё объект банди фаъол дорад? (қарордоди §3)."""
    cached = getattr(unit, UNIT_RESERVATION_ANNOTATION, None)
    if cached is not None:
        return bool(cached)
    from apps.reservations.models import ACTIVE_RESERVATION_STATUSES, Reservation

    return Reservation.objects.filter(
        company_id=unit.company_id,
        unit_id=unit.pk,
        status__in=ACTIVE_RESERVATION_STATUSES,
        deleted_at__isnull=True,
    ).exists()


def public_status_of(unit: Unit) -> str:
    """Ҳолати оммавии объект — манбаи ЯГОНАИ ҳақиқат барои каталог.

    Бармегардонад яке аз ``UNIT_PUBLIC_STATUSES`` ё
    ``PUBLIC_STATUS_EXCLUDED``. Ҳеҷ гоҳ маълумоти дохилӣ (муштарӣ, мӯҳлати
    банд, агент, сабаби бастан) намедиҳад — танҳо як сатри кӯтоҳ.
    """
    if unit.deleted_at is not None or not unit.is_active:
        return PUBLIC_STATUS_EXCLUDED
    raw = Unit.LEGACY_STATUS_ALIASES.get(unit.status, unit.status)
    mapped = UNIT_PUBLIC_STATUS_MAP.get(raw)
    if mapped is None:
        raise err.BusinessRuleViolation(
            "Unit status has no public mapping.",
            details={"reason": "UNIT_STATUS_NOT_MAPPED", "field": "status"},
        )
    if mapped == "available" and _unit_has_active_reservation(unit):
        return "reserved"
    return mapped


def _money_string(value: Decimal | None) -> str | None:
    """Пул ҳамеша ҳамчун сатри Decimal — ҲЕҶ ГОҲ float."""
    if value is None:
        return None
    return str(Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _raw_unit_price(unit: Unit) -> Decimal | None:
    """Нархи хоми объект: ``final_price`` -> ``current_price`` -> ``base_price``."""
    if unit.final_price is not None:
        return unit.final_price
    if unit.current_price is not None:
        return unit.current_price
    return unit.base_price


def resolve_unit_price(unit: Unit) -> Decimal | None:
    """Нархи ВАЛИДИ оммавӣ ё ``None``.

    Нархи сифр ё манфӣ нарх нест: он дар каталог «0 сомонӣ» месохт ва дар
    тартиби ``price_asc`` аввал меистод, бинобар ин ҳамчун «нарх нест»
    ҳисоб мешавад (ва publish-ро мебандад — ниг. ``unit_publish_blockers``).
    """
    value = _raw_unit_price(unit)
    if value is None or value <= 0:
        return None
    return value


def public_price_of(unit: Unit, profile: UnitPublicProfile) -> dict[str, Any]:
    """Сиёсати нархи оммавӣ (қарордоди §4).

    ``show_price=False`` -> ``price=None`` ва ``price_display``-и калиди i18n.
    ``price_per_m2`` ҳам ба ``show_price`` вобаста аст: вагарна нархи «пинҳон»
    аз ``price_per_m2 × total_area`` барқарор мешуд — яъне пинҳонкунӣ бемаънӣ
    мебуд. Валюта ҲЕҶ ГОҲ табдил дода намешавад.
    """
    price = resolve_unit_price(unit)
    per_m2 = unit.price_per_m2 if (unit.price_per_m2 or 0) > 0 else None
    exposed_price = price if profile.show_price else None
    exposed_per_m2 = per_m2 if (profile.show_price and profile.show_price_per_m2) else None
    if not profile.show_price:
        display = UNIT_PRICE_HIDDEN_KEY
    elif exposed_price is None:
        display = UNIT_PRICE_ON_REQUEST_KEY
    else:
        display = None
    exposes_money = exposed_price is not None or exposed_per_m2 is not None
    return {
        "price": _money_string(exposed_price),
        "price_per_m2": _money_string(exposed_per_m2),
        "currency": unit.currency if exposes_money else None,
        "price_display": display,
    }


def _unit_price_blockers(unit: Unit, profile: UnitPublicProfile) -> list[str]:
    blockers: list[str] = []
    raw = _raw_unit_price(unit)
    if raw is not None and raw <= 0:
        blockers.append("price_invalid")
    elif profile.show_price and raw is None:
        blockers.append("price_missing")
    if profile.show_price and len(_clean(unit.currency)) != 3:
        blockers.append("currency_invalid")
    return blockers


def _unit_media_blockers(profile: UnitPublicProfile) -> list[str]:
    """Медиа танҳо аз ҳамин ширкат, ғайри-private ва формати тасвир."""
    valid_statuses = (FileObject.Status.READY, FileObject.Status.UPLOADED)
    blockers: list[str] = []
    for field in ("cover_image", "floor_plan_image"):
        file_object = getattr(profile, field)
        if file_object is None:
            continue
        if (
            str(file_object.company_id) != str(profile.company_id)
            or file_object.is_private
            or file_object.status not in valid_statuses
            or file_object.content_type not in PUBLIC_IMAGE_MIME_TYPES
        ):
            blockers.append(f"{field}_not_public")
    return blockers


def _unit_default_locale(profile: UnitPublicProfile) -> str:
    site = PublicSiteSettings.objects.filter(company=profile.company).first()
    return site.default_locale if site is not None else LOCALES[0]


def unit_publish_blockers(profile: UnitPublicProfile) -> list[str]:
    """Ҳамаи сабабҳои нашр нашудани объект (қарордоди §5).

    Рӯйхати холӣ = объект нашр шуда метавонад. Ҳамаи шаш шарти волидайн
    (ширкат, сайт, лоиҳа, бино, ошёна, худи объект) ва ҳамчунин нарх, медиа
    ва матни локали пешфарз санҷида мешаванд. Ин ЯГОНА функсияест, ки
    қоидаҳои волидайнро медонад — publish, bulk ва селектори каталог ҳама аз
    ҳамин ҷо истифода мебаранд.
    """
    unit = profile.unit
    blockers: list[str] = []

    # 1) Ширкат фаъол.
    if not profile.company.is_active:
        blockers.append("company_inactive")

    # 2) Сайти оммавӣ фаъол ва нашршуда.
    site = PublicSiteSettings.objects.filter(company=profile.company).first()
    if site is None or not site.is_enabled or site.status != PublicSiteSettings.Status.PUBLISHED:
        blockers.append("site_not_published")

    # 3) Лоиҳа нашршуда ва зинда.
    project = unit.project
    project_published = ProjectPublicProfile.objects.filter(
        company=profile.company,
        project=project,
        is_public=True,
        publication_status=ProjectPublicProfile.Status.PUBLISHED,
    ).exists()
    if (
        not project_published
        or not project.is_active
        or project.deleted_at is not None
        or project.status in (Project.Status.ARCHIVED, Project.Status.CANCELLED)
    ):
        blockers.append("parent_project_not_published")

    # 4) Бино нашршуда ва зинда.
    building = unit.building
    building_published = BuildingPublicProfile.objects.filter(
        company=profile.company,
        building=building,
        is_public=True,
        publication_status=BuildingPublicProfile.Status.PUBLISHED,
    ).exists()
    if (
        not building_published
        or not building.is_active
        or building.deleted_at is not None
        or building.status in (Building.Status.ARCHIVED, Building.Status.CANCELLED)
    ):
        blockers.append("parent_building_not_published")

    # 5) Ошёна нашршуда ва намоён. ``floor`` дар домен ихтиёрӣ аст (гараж,
    #    анбор ва ғ. метавонанд ошёна надошта бошанд) — дар он ҳолат ин қоида
    #    татбиқ намешавад, вагарна чунин объект ҳеҷ гоҳ нашр намешуд.
    floor = unit.floor
    if floor is not None:
        floor_published = FloorPublicProfile.objects.filter(
            company=profile.company,
            floor=floor,
            is_visible=True,
            publication_status=FloorPublicProfile.Status.PUBLISHED,
        ).exists()
        if not floor_published or not floor.is_active or floor.deleted_at is not None:
            blockers.append("parent_floor_not_published")

    # 6) Худи объект: draft/cancelled/archived/deleted/ғайрифаъол нашр намешавад.
    if public_status_of(unit) == PUBLIC_STATUS_EXCLUDED:
        blockers.append("unit_not_publishable")

    blockers.extend(_unit_price_blockers(unit, profile))
    blockers.extend(_unit_media_blockers(profile))

    default_locale = _unit_default_locale(profile)
    titles = {row.locale: _clean(row.public_title) for row in profile.translations.all()}
    if not titles.get(default_locale) and not _clean(profile.public_title):
        blockers.append("default_locale_title")
    return blockers


def _unit_translation_row(row: UnitPublicTranslation) -> dict[str, str]:
    return {
        "public_title": row.public_title,
        "short_description": row.short_description,
    }


def _unit_snapshot(profile: UnitPublicProfile) -> dict[str, Any]:
    """Snapshot-и лаҳзаи нашр.

    Дар snapshot ТАНҲО мазмуни таҳририӣ ва парчамҳои намоиш меафтанд. Нарх ва
    ҳолат ҚАСДАН дохил намешаванд: агар онҳо ях мекарданд, квартираи
    фурӯхташуда то нашри дубора «дастрас» менамуд ва нархи кӯҳна ба муштарӣ
    нишон дода мешуд. Онҳо ҳамеша аз ``Unit``-и зинда хонда мешаванд.
    """
    snapshot: dict[str, Any] = {
        "schema_version": 1,
        "public_slug": profile.public_slug,
        "public_title": profile.public_title,
        "cover_image_id": str(profile.cover_image_id) if profile.cover_image_id else None,
        "floor_plan_image_id": (
            str(profile.floor_plan_image_id) if profile.floor_plan_image_id else None
        ),
        "translations": {
            row.locale: _unit_translation_row(row) for row in profile.translations.all()
        },
    }
    snapshot["visibility"] = {field: getattr(profile, field) for field in _UNIT_SHOW_FIELDS}
    return snapshot


def unit_internal_payload(profile: UnitPublicProfile) -> dict[str, Any]:
    """Намояндагии дохилӣ (dashboard + audit). Ба сайти оммавӣ НАМЕРАВАД."""
    payload: dict[str, Any] = {
        "id": str(profile.pk),
        "unit": str(profile.unit_id),
        "building": str(profile.unit.building_id),
        "project": str(profile.unit.project_id),
        "floor": str(profile.unit.floor_id) if profile.unit.floor_id else None,
        "public_id": str(profile.public_id),
        "public_slug": profile.public_slug,
        "publication_status": profile.publication_status,
        "is_public": profile.is_public,
        "is_featured": profile.is_featured,
        "display_order": profile.display_order,
        "public_title": profile.public_title,
        "cover_image": str(profile.cover_image_id) if profile.cover_image_id else None,
        "floor_plan_image": (
            str(profile.floor_plan_image_id) if profile.floor_plan_image_id else None
        ),
        "published_at": profile.published_at,
        "published_by": str(profile.published_by_id) if profile.published_by_id else None,
        "row_version": profile.row_version,
        "public_status": public_status_of(profile.unit),
        "translations": [
            {
                "locale": row.locale,
                "public_title": row.public_title,
                "short_description": row.short_description,
            }
            for row in profile.translations.all()
        ],
    }
    for field in _UNIT_SHOW_FIELDS:
        payload[field] = getattr(profile, field)
    return payload


def _validate_unit_slug(profile: UnitPublicProfile, value: str) -> str:
    raw = _clean(value).lower()
    candidate = slugify(raw)
    if not candidate or candidate != raw or candidate in UNIT_RESERVED_SLUGS:
        raise err.ValidationError(
            "Unit slug is invalid.",
            details={"reason": "UNIT_SLUG_INVALID", "field": "public_slug"},
        )
    if (
        profile.publication_status == UnitPublicProfile.Status.PUBLISHED
        and candidate != profile.public_slug
    ):
        raise err.BusinessRuleViolation(
            "Published unit slug is immutable.",
            details={"reason": "UNIT_SLUG_IMMUTABLE"},
        )
    if (
        UnitPublicProfile.objects.filter(company=profile.company, public_slug__iexact=candidate)
        .exclude(pk=profile.pk)
        .exists()
    ):
        raise err.Conflict(
            "Unit slug already exists.",
            details={"reason": "UNIT_SLUG_CONFLICT"},
        )
    # Slug-и кӯҳнаи квартираи ДИГАР қабул намешавад: вагарна redirect-и доимии
    # он ба саҳифаи бегона мебурд ва меҳмон бе ягон нишона объекти нодурустро
    # мегирифт.
    if (
        UnitPublicSlugHistory.objects.filter(company=profile.company, slug__iexact=candidate)
        .exclude(profile=profile)
        .exists()
    ):
        raise err.Conflict(
            "Unit slug already exists.",
            details={"reason": "UNIT_SLUG_CONFLICT"},
        )
    return candidate


def update_unit_profile(
    profile: UnitPublicProfile,
    data: dict[str, Any],
    *,
    actor,
    request=None,
) -> UnitPublicProfile:
    """Танзимоти оммавии объектро тағйир медиҳад (бе нашр).

    Ҳамаи мантиқ ҳамин ҷост — қабати view/serializer танҳо шакли вуруд
    (schema) месанҷад.
    """
    data = deepcopy(data)
    expected_version = data.pop("expected_version", None)
    if expected_version is None:
        raise err.ValidationError(
            "Expected unit version is required.",
            details={"reason": "UNIT_STALE_VERSION"},
        )
    if "translations" in data:
        rows = data["translations"]
        _sanitize_translations(rows, "translations")
        for index, row in enumerate(rows):
            if row.get("locale") not in LOCALES:
                raise err.ValidationError(
                    "Unsupported public locale.",
                    details={"reason": "UNIT_LOCALE_INVALID", "field": f"translations.{index}"},
                )
    with transaction.atomic():
        locked = _unit_profile_queryset().select_for_update(of=("self",)).get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale unit public profile version.",
                details={"reason": "UNIT_STALE_VERSION"},
            )
        old_values = unit_internal_payload(locked)
        if "public_slug" in data:
            previous_slug = locked.public_slug
            locked.public_slug = _validate_unit_slug(locked, data["public_slug"])
            # Таърихи redirect (Phase 4.6): танҳо ҳангоми ВОҚЕАН тағйир ёфтани
            # slug-и профили боре нашршуда — вагарна ҳеҷ query-и иловагӣ нест.
            record_unit_slug_change(locked, previous_slug)
        if "public_title" in data:
            locked.public_title = _plain_text(data["public_title"], "public_title")
        for field in ("is_featured", "display_order", *_UNIT_SHOW_FIELDS):
            if field in data:
                setattr(locked, field, data[field])
        for field in ("cover_image", "floor_plan_image"):
            if field in data:
                setattr(
                    locked,
                    field,
                    _resolve_file(
                        company=locked.company,
                        file_id=data[field],
                        field=field,
                        image=True,
                    ),
                )
        if "translations" in data:
            locked.translations.all().delete()
            UnitPublicTranslation.objects.bulk_create(
                [UnitPublicTranslation(profile=locked, **row) for row in data["translations"]]
            )
        locked.bump_version()
        locked.save()
        audit.record(
            "units.public_profile_updated",
            company=locked.company,
            actor=actor,
            entity_type=UNIT_ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_slug,
            old_values=old_values,
            new_values=unit_internal_payload(_unit_profile_queryset().get(pk=locked.pk)),
            request=request,
        )
    invalidate_company(locked.company_id)
    return _unit_profile_queryset().get(pk=locked.pk)


def publish_unit(
    profile: UnitPublicProfile,
    *,
    expected_version: int,
    actor,
    request=None,
) -> UnitPublicProfile:
    """Объектро ба каталоги оммавӣ мебарорад — transactional ва бо snapshot."""
    with transaction.atomic():
        locked = _unit_profile_queryset().select_for_update(of=("self",)).get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale unit public profile version.",
                details={"reason": "UNIT_STALE_VERSION"},
            )
        blockers = unit_publish_blockers(locked)
        if blockers:
            raise err.ValidationError(
                "Unit cannot be published.",
                details={
                    "reason": "UNIT_PUBLISH_VALIDATION_FAILED",
                    "missing": blockers,
                },
            )
        locked.published_snapshot = _unit_snapshot(locked)
        locked.publication_status = UnitPublicProfile.Status.PUBLISHED
        locked.is_public = True
        locked.published_at = timezone.now()
        locked.published_by = actor
        locked.bump_version()
        locked.save()
        audit.record(
            "units.public_profile_published",
            company=locked.company,
            actor=actor,
            entity_type=UNIT_ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_slug,
            severity="notice",
            request=request,
        )
    invalidate_company(locked.company_id)
    return _unit_profile_queryset().get(pk=locked.pk)


def unpublish_unit(
    profile: UnitPublicProfile,
    *,
    expected_version: int,
    actor,
    request=None,
) -> UnitPublicProfile:
    """Объектро аз каталог мегирад.

    ``is_featured`` низ тоза мешавад: объекти ғайриоммавӣ дар блоки
    «Тавсияшуда» мондан наметавонад. ``published_snapshot`` нигоҳ дошта
    мешавад — он таърихи он чизест, ки воқеан нашр шуда буд.
    """
    with transaction.atomic():
        locked = UnitPublicProfile.objects.select_for_update().get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale unit public profile version.",
                details={"reason": "UNIT_STALE_VERSION"},
            )
        locked.publication_status = UnitPublicProfile.Status.UNPUBLISHED
        locked.is_public = False
        locked.is_featured = False
        locked.bump_version()
        locked.save(
            update_fields=[
                "publication_status",
                "is_public",
                "is_featured",
                "row_version",
                "updated_at",
            ]
        )
        audit.record(
            "units.public_profile_unpublished",
            company=locked.company,
            actor=actor,
            entity_type=UNIT_ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_slug,
            severity="notice",
            request=request,
        )
    invalidate_company(locked.company_id)
    return _unit_profile_queryset().get(pk=locked.pk)
