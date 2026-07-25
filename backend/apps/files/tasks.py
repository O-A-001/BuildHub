"""File maintenance tasks."""

from __future__ import annotations

from celery import shared_task


@shared_task(name="apps.files.tasks.delete_orphaned_object", queue="files", max_retries=3)
def delete_orphaned_object(object_key: str) -> str:
    """Remove the underlying object from storage for a soft-deleted file."""
    from .storage import get_storage

    try:
        get_storage().delete(object_key)
    except Exception:  # pragma: no cover - best effort cleanup
        return "failed"
    return "deleted"
