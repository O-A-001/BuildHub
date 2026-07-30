"""Generation-based cache isolation for public building and floor payloads."""

from __future__ import annotations

from django.core.cache import cache
from django.db.models.signals import post_delete, post_save

CACHE_TTL = 10 * 60


def _generation_key(company_id) -> str:
    return f"public-buildings:generation:{company_id}"


def get_generation(company_id) -> int:
    return int(cache.get(_generation_key(company_id), 1))


def invalidate_company(company_id) -> None:
    key = _generation_key(company_id)
    try:
        cache.incr(key)
    except ValueError:
        cache.set(key, 2, timeout=None)

    # Building state is embedded in project detail, landing cards and sitemap.
    from apps.projects.public_cache import invalidate_company as invalidate_projects

    invalidate_projects(company_id)


def get_payload(key: str):
    return cache.get(f"public-buildings:{key}")


def set_payload(key: str, payload) -> None:
    cache.set(f"public-buildings:{key}", payload, CACHE_TTL)


def _invalidate_instance(sender, instance, **kwargs) -> None:
    company_id = getattr(instance, "company_id", None)
    if company_id is not None:
        invalidate_company(company_id)


for _sender in (
    "properties.BuildingPublicProfile",
    "properties.BuildingPublicGalleryItem",
    "properties.BuildingAmenity",
    "properties.BuildingPublicDocument",
    "properties.FloorPublicProfile",
    "properties.Building",
    "properties.Floor",
    "properties.Unit",
    "projects.Project",
    "projects.ProjectPublicProfile",
    "public_site.PublicSiteSettings",
    "files.FileObject",
):
    post_save.connect(
        _invalidate_instance,
        sender=_sender,
        dispatch_uid=f"public_buildings_{_sender.replace('.', '_')}_saved",
    )
    post_delete.connect(
        _invalidate_instance,
        sender=_sender,
        dispatch_uid=f"public_buildings_{_sender.replace('.', '_')}_deleted",
    )


def _invalidate_translation(sender, instance, **kwargs) -> None:
    company_id = getattr(getattr(instance, "profile", None), "company_id", None)
    if company_id is not None:
        invalidate_company(company_id)


for _sender in (
    "properties.BuildingPublicTranslation",
    "properties.FloorPublicTranslation",
):
    post_save.connect(
        _invalidate_translation,
        sender=_sender,
        dispatch_uid=f"public_buildings_{_sender.replace('.', '_')}_saved",
    )
    post_delete.connect(
        _invalidate_translation,
        sender=_sender,
        dispatch_uid=f"public_buildings_{_sender.replace('.', '_')}_deleted",
    )
