"""Generation-based cache invalidation for public project payloads."""

from __future__ import annotations

from django.core.cache import cache
from django.db.models.signals import post_delete, post_save

CACHE_TTL = 10 * 60


def _generation_key(company_id) -> str:
    return f"public-projects:generation:{company_id}"


def get_generation(company_id) -> int:
    return int(cache.get(_generation_key(company_id), 1))


def invalidate_company(company_id) -> None:
    key = _generation_key(company_id)
    try:
        cache.incr(key)
    except ValueError:
        cache.set(key, 2, timeout=None)
    # Featured project cards are embedded in the published homepage payload.
    # Keep that cache in lockstep with project/media/inventory changes.
    from apps.public_site import cache as site_cache

    site_cache.invalidate_for_company(company_id)


def get_payload(key: str):
    return cache.get(f"public-projects:{key}")


def set_payload(key: str, payload) -> None:
    cache.set(f"public-projects:{key}", payload, CACHE_TTL)


def _invalidate_instance(sender, instance, **kwargs) -> None:
    company_id = getattr(instance, "company_id", None)
    if company_id is not None:
        invalidate_company(company_id)


for _sender in (
    "projects.ProjectPublicProfile",
    "projects.ProjectPublicGalleryItem",
    "projects.ProjectAmenity",
    "projects.ProjectPublicDocument",
    "projects.Project",
    "properties.Building",
    "properties.Unit",
    # Ҳамон сабаби `apps/properties/public_cache.py`: `starting_price` ва
    # ҳудуди масоҳати саҳифаи лоиҳа акнун ба парчами ҳар квартира вобастаанд.
    "properties.UnitPublicProfile",
    "public_site.PublicSiteSettings",
    "files.FileObject",
):
    post_save.connect(
        _invalidate_instance,
        sender=_sender,
        dispatch_uid=f"public_projects_{_sender.replace('.', '_')}_saved",
    )
    post_delete.connect(
        _invalidate_instance,
        sender=_sender,
        dispatch_uid=f"public_projects_{_sender.replace('.', '_')}_deleted",
    )


def _invalidate_translation(sender, instance, **kwargs) -> None:
    company_id = getattr(getattr(instance, "profile", None), "company_id", None)
    if company_id is not None:
        invalidate_company(company_id)


post_save.connect(
    _invalidate_translation,
    sender="projects.ProjectPublicTranslation",
    dispatch_uid="public_projects_translation_saved",
)
post_delete.connect(
    _invalidate_translation,
    sender="projects.ProjectPublicTranslation",
    dispatch_uid="public_projects_translation_deleted",
)
