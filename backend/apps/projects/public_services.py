"""Public project publishing, preview and read-model services.

The internal ``Project`` remains the source of inventory truth.  This module
only exposes an explicitly allow-listed public projection and never serializes
internal project, building or unit models directly.
"""

from __future__ import annotations

import math
from copy import deepcopy
from datetime import date
from decimal import Decimal
from typing import Any
from urllib.parse import urlencode

from django.core import signing
from django.db import IntegrityError, transaction
from django.db.models import Count, Min, Q
from django.db.models.functions import Coalesce
from django.utils import timezone
from django.utils.text import slugify

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import authz
from apps.properties import public_services as property_public
from apps.properties.models import Building, Unit
from apps.public_site.models import PublicSiteSettings
from apps.public_site.serializers_public import _public_file_url

from .models import (
    Project,
    ProjectAmenity,
    ProjectPublicDocument,
    ProjectPublicGalleryItem,
    ProjectPublicProfile,
    ProjectPublicTranslation,
)

PREVIEW_PERMISSION = "projects.public_preview"
PREVIEW_SALT = "buildhub.public-project.preview.v1"
PREVIEW_MAX_AGE_SECONDS = 15 * 60
ENTITY = "project_public_profile"
LOCALES = ("tg", "ru", "en")
RESERVED_SLUGS = {
    "admin",
    "api",
    "about",
    "contact",
    "dashboard",
    "login",
    "projects",
    "robots",
    "sitemap",
}
IMAGE_MIME_PREFIX = "image/"
DOCUMENT_MIME_TYPES = {
    "application/pdf",
    "application/vnd.ms-excel",
    "application/vnd.ms-powerpoint",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


def _clean(value: Any) -> str:
    return str(value or "").strip()


def _plain_text(value: Any, field: str) -> str:
    text = _clean(value)
    lowered = text.lower()
    if any(marker in lowered for marker in ("<script", "javascript:", "data:text/html")):
        raise err.ValidationError(
            "Unsafe public text.",
            details={"reason": "UNSAFE_PUBLIC_TEXT", "field": field},
        )
    return text


def _profile_queryset():
    return ProjectPublicProfile.objects.select_related(
        "project",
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
    )


def _unique_slug(project: Project) -> str:
    base = slugify(project.slug or project.name or project.code)[:100] or f"project-{project.pk}"
    if base in RESERVED_SLUGS:
        base = f"{base}-{slugify(project.code) or str(project.pk)[:8]}"
    candidate = base
    suffix = 2
    while ProjectPublicProfile.objects.filter(
        company=project.company, public_slug__iexact=candidate
    ).exists():
        candidate = f"{base[: max(1, 116 - len(str(suffix)))]}-{suffix}"
        suffix += 1
    return candidate


def ensure_profile(project: Project) -> ProjectPublicProfile:
    profile = ProjectPublicProfile.objects.filter(project=project).first()
    if profile is not None:
        return profile
    try:
        profile = ProjectPublicProfile.objects.create(
            company=project.company,
            project=project,
            public_slug=_unique_slug(project),
        )
    except IntegrityError:
        profile = ProjectPublicProfile.objects.get(project=project)
    return _profile_queryset().get(pk=profile.pk)


def _resolve_file(
    *,
    company,
    file_id,
    field: str,
    image: bool,
) -> FileObject | None:
    if file_id is None:
        return None
    file_object = FileObject.objects.filter(company=company, pk=file_id).first()
    valid_statuses = (FileObject.Status.READY, FileObject.Status.UPLOADED)
    valid_mime = file_object is not None and (
        file_object.content_type.startswith(IMAGE_MIME_PREFIX)
        if image
        else file_object.content_type in DOCUMENT_MIME_TYPES
    )
    if (
        file_object is None
        or file_object.status not in valid_statuses
        or file_object.is_private
        or not valid_mime
    ):
        raise err.ValidationError(
            "Public file is invalid.",
            details={
                "reason": ("PROJECT_MEDIA_NOT_PUBLIC" if image else "PROJECT_DOCUMENT_NOT_PUBLIC"),
                "field": field,
            },
        )
    return file_object


def _validate_slug(profile: ProjectPublicProfile, value: str) -> str:
    candidate = slugify(_clean(value))
    if not candidate or candidate != _clean(value).lower() or candidate in RESERVED_SLUGS:
        raise err.ValidationError(
            "Public slug is invalid.",
            details={"reason": "PROJECT_SLUG_INVALID", "field": "public_slug"},
        )
    if (
        profile.publication_status == ProjectPublicProfile.Status.PUBLISHED
        and candidate != profile.public_slug
    ):
        raise err.BusinessRuleViolation(
            "Published project slug is immutable.",
            details={"reason": "PROJECT_SLUG_IMMUTABLE"},
        )
    if (
        ProjectPublicProfile.objects.filter(company=profile.company, public_slug__iexact=candidate)
        .exclude(pk=profile.pk)
        .exists()
    ):
        raise err.Conflict(
            "Public slug already exists.",
            details={"reason": "PROJECT_SLUG_CONFLICT"},
        )
    return candidate


def _validate_nested(data: dict[str, Any]) -> None:
    translations = data.get("translations")
    if translations is not None:
        locales = [row["locale"] for row in translations]
        if len(locales) != len(set(locales)):
            raise err.ValidationError(
                "Translation locales must be unique.",
                details={"reason": "DUPLICATE_LOCALE"},
            )
        for index, row in enumerate(translations):
            for field, value in row.items():
                if field != "locale":
                    row[field] = _plain_text(value, f"translations.{index}.{field}")
    amenities = data.get("amenities")
    if amenities is not None:
        keys = [row["key"] for row in amenities]
        if len(keys) != len(set(keys)):
            raise err.ValidationError(
                "Amenity keys must be unique.",
                details={"reason": "DUPLICATE_AMENITY"},
            )
        for index, row in enumerate(amenities):
            for field, value in row.items():
                if field not in {"id", "sort_order", "is_visible"}:
                    row[field] = _plain_text(value, f"amenities.{index}.{field}")
    documents = data.get("documents")
    if documents is not None:
        file_ids = [str(row["file"]) for row in documents]
        if len(file_ids) != len(set(file_ids)):
            raise err.ValidationError(
                "Document files must be unique.",
                details={"reason": "DUPLICATE_DOCUMENT"},
            )
    gallery = data.get("gallery")
    if gallery is not None:
        file_ids = [str(row["file"]) for row in gallery]
        if len(file_ids) != len(set(file_ids)):
            raise err.ValidationError(
                "Gallery files must be unique.",
                details={"reason": "DUPLICATE_GALLERY_IMAGE"},
            )


def internal_payload(profile: ProjectPublicProfile) -> dict[str, Any]:
    return {
        "id": str(profile.pk),
        "project": str(profile.project_id),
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
        "starting_price_override": profile.starting_price_override,
        "show_starting_price": profile.show_starting_price,
        "show_available_units": profile.show_available_units,
        "show_progress": profile.show_progress,
        "show_completion_date": profile.show_completion_date,
        "show_location": profile.show_location,
        "show_buildings": profile.show_buildings,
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
                "location_label": row.location_label,
                "status_label": row.status_label,
                "hero_eyebrow": row.hero_eyebrow,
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
    }


def update_profile(
    profile: ProjectPublicProfile,
    data: dict[str, Any],
    *,
    actor,
    request=None,
) -> ProjectPublicProfile:
    _validate_nested(data)
    expected_version = data.pop("expected_version")
    with transaction.atomic():
        locked = _profile_queryset().select_for_update(of=("self",)).get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale public profile version.",
                details={"reason": "PROJECT_STALE_VERSION"},
            )
        old_values = internal_payload(locked)
        if "public_slug" in data:
            locked.public_slug = _validate_slug(locked, data["public_slug"])
        for field in (
            "is_featured",
            "display_order",
            "public_progress",
            "starting_price_override",
            "show_starting_price",
            "show_available_units",
            "show_progress",
            "show_completion_date",
            "show_location",
            "show_buildings",
            "show_documents",
            "show_amenities",
        ):
            if field in data:
                setattr(locked, field, data[field])
        for field in ("public_stage",):
            if field in data:
                setattr(locked, field, _plain_text(data[field], field))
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
            ProjectPublicTranslation.objects.bulk_create(
                [ProjectPublicTranslation(profile=locked, **row) for row in data["translations"]]
            )
        if "gallery" in data:
            locked.gallery.all().delete()
            rows = []
            for index, row in enumerate(data["gallery"]):
                values = {key: value for key, value in row.items() if key != "id"}
                values["file"] = _resolve_file(
                    company=locked.company,
                    file_id=values["file"],
                    field=f"gallery.{index}.file",
                    image=True,
                )
                rows.append(
                    ProjectPublicGalleryItem(company=locked.company, profile=locked, **values)
                )
            ProjectPublicGalleryItem.objects.bulk_create(rows)
        if "amenities" in data:
            locked.amenities.all().delete()
            ProjectAmenity.objects.bulk_create(
                [
                    ProjectAmenity(
                        company=locked.company,
                        profile=locked,
                        **{key: value for key, value in row.items() if key != "id"},
                    )
                    for row in data["amenities"]
                ]
            )
        if "documents" in data:
            locked.public_documents.all().delete()
            document_instances: list[ProjectPublicDocument] = []
            for index, row in enumerate(data["documents"]):
                values = {key: value for key, value in row.items() if key != "id"}
                values["file"] = _resolve_file(
                    company=locked.company,
                    file_id=values["file"],
                    field=f"documents.{index}.file",
                    image=False,
                )
                document_instances.append(
                    ProjectPublicDocument(company=locked.company, profile=locked, **values)
                )
            ProjectPublicDocument.objects.bulk_create(document_instances)
            # ``bulk_create`` ``post_save``-ро ЗАДА НАМЕТАВОНАД, бинобар ин
            # васли худкори индекси маркази ҳуҷҷат ин сатрҳоро НАМЕБИНАД ва
            # ҳуҷҷатҳои нави оммавӣ то reindex-и шабона дар ҷустуҷӯ намебуданд.
            # Даъвати ОШКОР ҳамон холигиро мебандад (ниг.
            # ``apps/documents/signals.py``, бахши «заифии (A)»). Ҳазфи болоии
            # ``public_documents.all().delete()`` ба ин ниёз НАДОРАД: он
            # ``post_delete``-ро ба ҳар сатр мезанад.
            from apps.documents.signals import schedule_reindex_many

            schedule_reindex_many("project_public_document", document_instances)
        locked.bump_version()
        locked.save()
        audit.record(
            "projects.public_profile_updated",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_slug,
            old_values=old_values,
            new_values=internal_payload(_profile_queryset().get(pk=locked.pk)),
            request=request,
        )
    from .public_cache import invalidate_company

    invalidate_company(locked.company_id)
    return _profile_queryset().get(pk=locked.pk)


def _translation_payload(row: ProjectPublicTranslation) -> dict[str, str]:
    return {
        "title": row.title,
        "short_description": row.short_description,
        "full_description": row.full_description,
        "location_label": row.location_label,
        "status_label": row.status_label,
        "hero_eyebrow": row.hero_eyebrow,
        "cta_label": row.cta_label,
        "seo_title": row.seo_title,
        "seo_description": row.seo_description,
        "image_alt": row.image_alt,
    }


def _snapshot(profile: ProjectPublicProfile) -> dict[str, Any]:
    return {
        "schema_version": 1,
        "public_slug": profile.public_slug,
        "translations": {
            row.locale: _translation_payload(row) for row in profile.translations.all()
        },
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
    }


def _publish_blockers(profile: ProjectPublicProfile, site: PublicSiteSettings) -> list[str]:
    blockers: list[str] = []
    project = profile.project
    if not site.is_public:
        blockers.append("site_not_published")
    if not site.feature_projects:
        blockers.append("projects_feature_disabled")
    if not project.is_active or project.deleted_at is not None:
        blockers.append("project_not_active")
    if project.status in (Project.Status.ARCHIVED, Project.Status.CANCELLED):
        blockers.append("project_status_not_public")
    try:
        _validate_slug(profile, profile.public_slug)
    except err.AppError:
        blockers.append("public_slug_invalid")
    translations = {row.locale: row for row in profile.translations.all()}
    default = translations.get(site.default_locale)
    if default is None or not default.title.strip():
        blockers.append(f"translation_required:{site.default_locale}")
    elif not default.short_description.strip():
        blockers.append(f"short_description_required:{site.default_locale}")
    for field in ("cover_image", "hero_image", "og_image"):
        file_object = getattr(profile, field)
        if file_object is not None and _public_file_url(file_object, profile.company) is None:
            blockers.append(f"{field}_not_public")
    if profile.progress_updated_at and profile.progress_updated_at > date.today():
        blockers.append("future_progress_date")
    start_date = project.actual_start_date or project.planned_start_date
    completion_date = project.actual_completion_date or project.planned_completion_date
    if start_date and completion_date and completion_date < start_date:
        blockers.append("completion_before_start")
    for gallery_item in profile.gallery.all():
        if _public_file_url(gallery_item.file, profile.company) is None:
            blockers.append("gallery_media_not_public")
    for document in profile.public_documents.all():
        if document.is_public and (
            document.file.is_private
            or document.file.status not in (FileObject.Status.READY, FileObject.Status.UPLOADED)
            or document.file.content_type not in DOCUMENT_MIME_TYPES
        ):
            blockers.append("document_not_public")
    return list(dict.fromkeys(blockers))


def publish_profile(
    profile: ProjectPublicProfile,
    *,
    expected_version: int,
    actor,
    request=None,
) -> ProjectPublicProfile:
    with transaction.atomic():
        locked = _profile_queryset().select_for_update(of=("self",)).get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale public profile version.",
                details={"reason": "PROJECT_STALE_VERSION"},
            )
        site = PublicSiteSettings.objects.select_for_update().get(company=locked.company)
        blockers = _publish_blockers(locked, site)
        if blockers:
            raise err.BusinessRuleViolation(
                "Project is not ready to publish.",
                details={
                    "reason": "PROJECT_PUBLISH_VALIDATION_FAILED",
                    "missing": blockers,
                },
            )
        locked.published_snapshot = _snapshot(locked)
        locked.publication_status = ProjectPublicProfile.Status.PUBLISHED
        locked.is_public = True
        locked.published_at = timezone.now()
        locked.published_by = actor
        locked.bump_version()
        locked.save()
        ProjectPublicDocument.objects.filter(profile=locked, is_public=True).update(
            published_at=timezone.now()
        )
        audit.record(
            "projects.public_profile_published",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_slug,
            severity="notice",
            request=request,
        )
    from .public_cache import invalidate_company

    invalidate_company(locked.company_id)
    return _profile_queryset().get(pk=locked.pk)


def unpublish_profile(
    profile: ProjectPublicProfile,
    *,
    expected_version: int,
    actor,
    request=None,
) -> ProjectPublicProfile:
    with transaction.atomic():
        locked = ProjectPublicProfile.objects.select_for_update().get(pk=profile.pk)
        if locked.row_version != expected_version:
            raise err.Conflict(
                "Stale public profile version.",
                details={"reason": "PROJECT_STALE_VERSION"},
            )
        locked.publication_status = ProjectPublicProfile.Status.DRAFT
        locked.is_public = False
        locked.bump_version()
        locked.save(update_fields=["publication_status", "is_public", "row_version", "updated_at"])
        audit.record(
            "projects.public_profile_unpublished",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=locked.public_slug,
            severity="notice",
            request=request,
        )
    from .public_cache import invalidate_company

    invalidate_company(locked.company_id)
    return _profile_queryset().get(pk=locked.pk)


def issue_preview_token(profile: ProjectPublicProfile, *, actor, request=None) -> tuple[str, int]:
    token = signing.dumps(
        {
            "company_id": str(profile.company_id),
            "profile_id": str(profile.pk),
            "actor_id": str(actor.pk),
            "version": profile.row_version,
        },
        salt=PREVIEW_SALT,
        compress=True,
    )
    audit.record(
        "projects.public_preview_token_issued",
        company=profile.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=profile.pk,
        entity_label=profile.public_slug,
        request=request,
    )
    return token, PREVIEW_MAX_AGE_SECONDS


def _load_preview(token: str, company) -> ProjectPublicProfile:
    try:
        data = signing.loads(token, salt=PREVIEW_SALT, max_age=PREVIEW_MAX_AGE_SECONDS)
    except signing.SignatureExpired as exc:
        raise err.InvalidCredentials(
            "Preview token expired.", details={"reason": "PROJECT_PREVIEW_EXPIRED"}
        ) from exc
    except signing.BadSignature as exc:
        raise err.InvalidCredentials(
            "Preview token invalid.", details={"reason": "PROJECT_PREVIEW_INVALID"}
        ) from exc
    if str(data.get("company_id")) != str(company.id):
        raise err.InvalidCredentials("Preview token invalid.")
    profile = _profile_queryset().filter(company=company, pk=data.get("profile_id")).first()
    if profile is None or profile.row_version != int(data.get("version", -1)):
        raise err.InvalidCredentials(
            "Preview token is stale.", details={"reason": "PROJECT_PREVIEW_INVALID"}
        )
    membership = (
        Membership.objects.for_company(company)
        .filter(user_id=data.get("actor_id"), status=Membership.Status.ACTIVE)
        .first()
    )
    if not authz.has_permission(membership, PREVIEW_PERMISSION):
        raise err.InvalidCredentials(
            "Preview permission is no longer active.",
            details={"reason": "PROJECT_PREVIEW_INVALID"},
        )
    return profile


def _translation(profile: ProjectPublicProfile, locale: str, *, draft: bool) -> dict[str, str]:
    site = PublicSiteSettings.objects.get(company=profile.company)
    if draft:
        rows = {row.locale: _translation_payload(row) for row in profile.translations.all()}
    else:
        snapshot = profile.published_snapshot or {}
        rows = snapshot.get("translations", {}) if isinstance(snapshot, dict) else {}
    return deepcopy(rows.get(locale) or rows.get(site.default_locale) or {})


def _public_units(project: Project):
    return (
        Unit.objects.for_company(project.company)
        .filter(
            project=project,
            is_public=True,
            is_active=True,
            deleted_at__isnull=True,
            building__is_active=True,
            building__deleted_at__isnull=True,
        )
        .exclude(
            status__in=(
                Unit.Status.DRAFT,
                Unit.Status.BLOCKED,
                Unit.Status.NOT_FOR_SALE,
                Unit.Status.CANCELLED,
                Unit.Status.ARCHIVED,
            )
        )
    )


def _visible_units(project: Project):
    return _public_units(project).filter(status=Unit.Status.AVAILABLE)


def _visible_buildings(project: Project):
    from apps.properties.models import BuildingPublicProfile

    return (
        Building.objects.for_company(project.company)
        .filter(
            project=project,
            is_active=True,
            deleted_at__isnull=True,
            public_profile__is_public=True,
            public_profile__publication_status=BuildingPublicProfile.Status.PUBLISHED,
        )
        .exclude(status__in=(Building.Status.ARCHIVED, Building.Status.CANCELLED))
    )


def _effective_price(profile: ProjectPublicProfile, units=None) -> Decimal | None:
    """«Нархи ибтидоӣ»-и лоиҳа — ТАНҲО аз объектҳои нархнамоён.

    *** ЧАРО ИН ҶО ЁРИДИҲАНДАИ МАРКАЗӢ ДАЪВАТ МЕШАВАД ***
    Пештар ин ҷо ``Min("final_price")``-и ХОМ буд, яъне парчами
    ``UnitPublicProfile.show_price`` (Phase 4.5) сарфи назар мешуд. Агар дар
    лоиҳа ягона квартираи дастраси нархпинҳон мебуд, ҳамин функсия айнан
    нархи ӯро ба корти лоиҳа, ба саҳифаи лоиҳа ва ба ``related_projects``
    мебаровард — пинҳонкунӣ бемаъно мешуд. Ҳамон камбудӣ дар бино/ошёна/
    маркери харита ислоҳ шуд; саҳифаи лоиҳа роҳи ЧОРУМи ҳамон ихроҷ буд.
    """
    if profile.starting_price_override is not None:
        return profile.starting_price_override
    units = units if units is not None else _visible_units(profile.project)
    return property_public.visible_starting_price(units)


def _card(profile: ProjectPublicProfile, locale: str, *, draft: bool = False) -> dict[str, Any]:
    project = profile.project
    trans = _translation(profile, locale, draft=draft)
    units = _visible_units(project)
    buildings = _visible_buildings(project)
    image = profile.cover_image or profile.hero_image or project.cover_image
    return {
        "public_id": str(profile.public_id),
        "slug": profile.public_slug,
        "title": trans.get("title") or project.name,
        "short_description": trans.get("short_description", ""),
        "location": trans.get("location_label") or project.city,
        "city": project.city,
        "status": trans.get("status_label") or project.status,
        "progress": profile.public_progress if profile.show_progress else None,
        "completion_date": (
            project.actual_completion_date or project.planned_completion_date
            if profile.show_completion_date
            else None
        ),
        "starting_price": (
            _effective_price(profile, units) if profile.show_starting_price else None
        ),
        "currency": project.currency,
        "available_units": units.count() if profile.show_available_units else 0,
        "buildings_count": buildings.count(),
        "is_featured": profile.is_featured,
        "image": _public_file_url(image, profile.company),
        "image_alt": trans.get("image_alt") or trans.get("title") or project.name,
        "detail_path": f"/{locale}/projects/{profile.public_slug}",
    }


def catalog_payload(company, locale: str, params) -> dict[str, Any]:
    from .public_cache import get_generation, get_payload, set_payload

    query = _clean(params.get("search") or params.get("q"))[:100]
    status = _clean(params.get("status"))
    city = _clean(params.get("city"))[:128]
    completion = _clean(params.get("completion"))
    featured = _clean(params.get("featured")).lower()
    sort = _clean(params.get("sort")) or "featured"
    try:
        page = max(1, int(params.get("page", 1)))
        page_size = min(24, max(1, int(params.get("page_size", 12))))
    except (TypeError, ValueError) as exc:
        raise err.ValidationError(
            "Pagination is invalid.", details={"reason": "PROJECT_FILTER_INVALID"}
        ) from exc
    allowed_sorts = {
        "featured": ("-is_featured", "display_order", "-published_at"),
        "newest": ("-published_at", "display_order"),
        "oldest": ("published_at", "display_order"),
        "progress": ("-public_progress", "display_order"),
        "completion": ("project__planned_completion_date", "display_order"),
        "price_asc": ("starting_price_override", "display_order"),
        "price_desc": ("-starting_price_override", "display_order"),
    }
    if sort not in allowed_sorts:
        raise err.ValidationError("Sort is invalid.", details={"reason": "PROJECT_FILTER_INVALID"})
    cache_parts = {
        "search": query,
        "status": status,
        "city": city,
        "completion": completion,
        "featured": featured,
        "sort": sort,
        "page": page,
        "page_size": page_size,
    }
    cache_key = (
        f"catalog:{company.pk}:{locale}:{get_generation(company.pk)}:{urlencode(cache_parts)}"
    )
    cached = get_payload(cache_key)
    if cached is not None:
        return cached
    profiles = (
        _profile_queryset()
        .filter(
            company=company,
            is_public=True,
            publication_status=ProjectPublicProfile.Status.PUBLISHED,
            project__is_active=True,
            project__deleted_at__isnull=True,
        )
        .exclude(project__status__in=(Project.Status.ARCHIVED, Project.Status.CANCELLED))
    )
    if query:
        site = PublicSiteSettings.objects.get(company=company)
        profiles = profiles.filter(
            Q(
                translations__locale__in=(locale, site.default_locale),
                translations__title__icontains=query,
            )
            | Q(
                translations__locale__in=(locale, site.default_locale),
                translations__short_description__icontains=query,
            )
            | Q(project__city__icontains=query)
        )
    if status:
        profiles = profiles.filter(project__status=status)
    if city:
        profiles = profiles.filter(project__city__iexact=city)
    if completion in {"completed", "upcoming"}:
        profiles = profiles.filter(
            project__status=Project.Status.COMPLETED
            if completion == "completed"
            else Project.Status.ACTIVE
        )
    if featured in {"1", "true", "yes"}:
        profiles = profiles.filter(is_featured=True)
    profiles = profiles.annotate(
        catalog_price=Coalesce(
            "starting_price_override",
            Min(
                "project__units__final_price",
                filter=Q(
                    project__units__status=Unit.Status.AVAILABLE,
                    project__units__is_public=True,
                    project__units__is_active=True,
                    project__units__deleted_at__isnull=True,
                    project__units__building__is_active=True,
                ),
            ),
        )
    )
    if sort == "price_asc":
        profiles = profiles.order_by("catalog_price", "display_order", "pk")
    elif sort == "price_desc":
        profiles = profiles.order_by("-catalog_price", "display_order", "pk")
    else:
        profiles = profiles.distinct().order_by(*allowed_sorts[sort], "pk")
    total = profiles.count()
    total_pages = max(1, math.ceil(total / page_size))
    page = min(page, total_pages)
    start = (page - 1) * page_size
    results = [_card(profile, locale) for profile in profiles[start : start + page_size]]
    base_filters = {key: value for key, value in cache_parts.items() if key not in {"page"}}
    all_profiles = ProjectPublicProfile.objects.filter(
        company=company,
        is_public=True,
        publication_status=ProjectPublicProfile.Status.PUBLISHED,
        project__is_active=True,
        project__deleted_at__isnull=True,
    )
    payload = {
        "count": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next": (
            f"?{urlencode({**base_filters, 'page': page + 1})}" if page < total_pages else None
        ),
        "previous": (f"?{urlencode({**base_filters, 'page': page - 1})}" if page > 1 else None),
        "applied_filters": cache_parts,
        "filter_options": {
            "statuses": sorted(
                value
                for value in all_profiles.values_list("project__status", flat=True).distinct()
                if value
            ),
            "cities": sorted(
                value
                for value in all_profiles.values_list("project__city", flat=True).distinct()
                if value
            ),
            "sorts": list(allowed_sorts),
        },
        "results": results,
    }
    set_payload(cache_key, payload)
    return payload


def _localized(row: dict[str, Any], field: str, locale: str, default_locale: str) -> str:
    return _clean(row.get(f"{field}_{locale}") or row.get(f"{field}_{default_locale}"))


def detail_payload(
    company,
    locale: str,
    *,
    slug: str | None = None,
    preview_token: str | None = None,
) -> dict[str, Any]:
    from .public_cache import get_generation, get_payload, set_payload

    draft = bool(preview_token)
    if preview_token:
        profile = _load_preview(preview_token, company)
        if slug and profile.public_slug.lower() != slug.lower():
            raise err.NotFound("Project not found.", details={"reason": "PROJECT_NOT_FOUND"})
    else:
        profile = (
            _profile_queryset()
            .filter(
                company=company,
                is_public=True,
                public_slug__iexact=slug,
                publication_status=ProjectPublicProfile.Status.PUBLISHED,
                project__is_active=True,
                project__deleted_at__isnull=True,
            )
            .exclude(project__status__in=(Project.Status.ARCHIVED, Project.Status.CANCELLED))
            .first()
        )
        if profile is None:
            raise err.NotFound("Project not found.", details={"reason": "PROJECT_NOT_FOUND"})
    cache_key = (
        f"detail:{company.pk}:{locale}:{profile.pk}:{profile.row_version}:"
        f"{get_generation(company.pk)}"
    )
    if not draft:
        cached = get_payload(cache_key)
        if cached is not None:
            return cached
    site = PublicSiteSettings.objects.get(company=company)
    trans = _translation(profile, locale, draft=draft)
    project = profile.project
    public_units = _public_units(project)
    units = public_units.filter(status=Unit.Status.AVAILABLE)
    buildings_qs = _visible_buildings(project).annotate(
        available_units=Count(
            "units",
            filter=Q(
                units__status=Unit.Status.AVAILABLE,
                units__is_public=True,
                units__is_active=True,
                units__deleted_at__isnull=True,
            ),
        )
    )
    snapshot = _snapshot(profile) if draft else deepcopy(profile.published_snapshot or {})
    gallery_rows = snapshot.get("gallery", [])
    document_rows = snapshot.get("documents", [])
    file_ids = [
        row.get("file_id")
        for row in [*gallery_rows, *document_rows]
        if isinstance(row, dict) and row.get("file_id")
    ]
    files = {
        str(row.pk): row for row in FileObject.objects.filter(company=company, pk__in=file_ids)
    }
    gallery = []
    for row in gallery_rows:
        file_object = files.get(str(row.get("file_id")))
        url = _public_file_url(file_object, company)
        if url:
            gallery.append(
                {
                    "url": url,
                    "caption": _localized(row, "caption", locale, site.default_locale),
                    "alt": _localized(row, "alt", locale, site.default_locale)
                    or trans.get("image_alt")
                    or trans.get("title"),
                }
            )
    amenities = []
    if profile.show_amenities:
        for row in snapshot.get("amenities", []):
            if row.get("is_visible"):
                amenities.append(
                    {
                        "key": row.get("key"),
                        "icon": row.get("icon"),
                        "category": row.get("category"),
                        "title": _localized(row, "title", locale, site.default_locale),
                        "description": _localized(row, "description", locale, site.default_locale),
                    }
                )
    documents = []
    if profile.show_documents:
        for row in document_rows:
            if not row.get("is_public") or row.get("locale") not in ("", locale):
                continue
            file_object = files.get(str(row.get("file_id")))
            url = _public_file_url(file_object, company)
            if url and file_object is not None:
                documents.append(
                    {
                        "type": row.get("document_type"),
                        "title": _localized(row, "title", locale, site.default_locale),
                        "url": url,
                        "content_type": file_object.content_type,
                        "size": file_object.size,
                    }
                )
    room_counts = list(public_units.values("rooms").annotate(count=Count("pk")).order_by("rooms"))
    # Ҳудуди масоҳат аз ҲАМОН маҷмӯае, ки корт нишон медиҳад: объекти
    # `show_area=False` набояд масоҳати худро тавассути min/max барқарор кунад
    # (агар дар лоиҳа як чунин объект бошад, min ва max айнан ҳамон рақаманд).
    area_stats = property_public.visible_area_bounds(public_units)
    unit_counts = public_units.aggregate(
        total=Count("pk"),
        available=Count("pk", filter=Q(status=Unit.Status.AVAILABLE)),
        reserved=Count("pk", filter=Q(status=Unit.Status.RESERVED)),
        sold=Count(
            "pk",
            filter=Q(status__in=(Unit.Status.BOOKED, Unit.Status.SOLD)),
        ),
    )
    buildings = []
    if profile.show_buildings:
        for row in buildings_qs.select_related(
            "cover_image",
            "public_profile",
            "public_profile__cover_image",
        ):
            building_profile = row.public_profile
            building_snapshot = building_profile.published_snapshot or {}
            building_translations = building_snapshot.get("translations", {})
            building_trans = (
                building_translations.get(locale)
                or building_translations.get(site.default_locale)
                or {}
            )
            buildings.append(
                {
                    "public_id": str(building_profile.public_id),
                    "slug": building_profile.public_slug,
                    "name": building_trans.get("title") or row.name,
                    "status": building_trans.get("status_label") or row.status,
                    "progress": (
                        building_profile.public_progress if building_profile.show_progress else None
                    ),
                    "floors": row.floors_above_ground,
                    "completion_date": (row.actual_completion_date or row.planned_completion_date),
                    "available_units": row.available_units,
                    "image": _public_file_url(
                        building_profile.cover_image or row.cover_image,
                        company,
                    ),
                    "detail_path": (
                        f"/{locale}/projects/{profile.public_slug}/buildings/"
                        f"{building_profile.public_slug}"
                    ),
                }
            )
    related = (
        _profile_queryset()
        .filter(
            company=company,
            is_public=True,
            publication_status=ProjectPublicProfile.Status.PUBLISHED,
            project__is_active=True,
            project__deleted_at__isnull=True,
        )
        .exclude(pk=profile.pk)
        .exclude(project__status__in=(Project.Status.ARCHIVED, Project.Status.CANCELLED))
        .order_by("-is_featured", "display_order")[:3]
    )
    hero = profile.hero_image or profile.cover_image or project.cover_image
    payload = {
        "public_id": str(profile.public_id),
        "slug": profile.public_slug,
        "title": trans.get("title") or project.name,
        "short_description": trans.get("short_description", ""),
        "full_description": trans.get("full_description", ""),
        "location": {
            "label": trans.get("location_label") or project.city,
            "country": project.country,
            "region": project.region,
            "city": project.city,
            "district": project.district,
            "latitude": project.latitude,
            "longitude": project.longitude,
        },
        "status": trans.get("status_label") or project.status,
        "progress": {
            "value": profile.public_progress if profile.show_progress else None,
            "stage": profile.public_stage if profile.show_progress else "",
            "updated_at": profile.progress_updated_at if profile.show_progress else None,
        },
        "completion_date": (
            project.actual_completion_date or project.planned_completion_date
            if profile.show_completion_date
            else None
        ),
        "starting_price": (
            _effective_price(profile, units) if profile.show_starting_price else None
        ),
        "currency": project.currency,
        "available_units": units.count() if profile.show_available_units else 0,
        "image": _public_file_url(hero, company),
        "image_alt": trans.get("image_alt") or trans.get("title") or project.name,
        "gallery": gallery,
        "statistics": {
            "buildings": buildings_qs.count(),
            "apartments": unit_counts["total"],
            "available_units": units.count(),
            "reserved_units": unit_counts["reserved"],
            "sold_units": unit_counts["sold"],
            "land_area": project.total_land_area,
            "building_area": project.total_building_area,
        },
        "buildings": buildings,
        "apartment_summary": {
            "total": unit_counts["total"],
            "available": unit_counts["available"],
            "reserved": unit_counts["reserved"],
            "sold": unit_counts["sold"],
            "by_rooms": room_counts,
            "minimum_area": area_stats["minimum_area"],
            "maximum_area": area_stats["maximum_area"],
            "starting_price": _effective_price(profile, units),
        },
        "amenities": amenities,
        "documents": documents,
        "related_projects": [_card(row, locale) for row in related],
        "seo": {
            "title": trans.get("seo_title") or trans.get("title") or project.name,
            "description": trans.get("seo_description")
            or trans.get("short_description")
            or site.seo_description,
            # og:image → metadata-и Next.js → crawler берун аз саҳифа:
            # суроғаи МУТЛАҚ, на роҳи origin-нисбӣ (ниг. `_public_file_url`).
            "image": _public_file_url(profile.og_image or hero, company, absolute=True),
            "canonical_path": f"/{locale}/projects/{profile.public_slug}",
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
