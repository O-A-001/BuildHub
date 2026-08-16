"""File services: initiate upload (presign), complete, download URL, delete."""

from __future__ import annotations

from django.conf import settings
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.limit_registry import Limit

from .models import FileObject
from .storage import build_object_key, get_storage


def initiate_upload(
    *,
    company,
    uploaded_by,
    filename: str,
    content_type: str,
    size: int,
    category: str = "general",
    is_private: bool = True,
    request=None,
) -> tuple[FileObject, dict]:
    if size and size > settings.FILE_MAX_UPLOAD_BYTES:
        raise err.AppError(
            "Файл аз ҳад калон аст.",
            code="file_too_large",
            http_status=413,
            details={"max_bytes": settings.FILE_MAX_UPLOAD_BYTES},
        )
    if content_type not in settings.FILE_ALLOWED_CONTENT_TYPES:
        raise err.AppError(
            "Навъи файл иҷозат дода нашуд.",
            code="file_type_not_allowed",
            http_status=415,
            details={"allowed": settings.FILE_ALLOWED_CONTENT_TYPES},
        )
    # 【ЧАРО ҲАД ПЕШ АЗ PRESIGN САНҶИДА МЕШАВАД】Пас аз presign мизоҷ URL-и
    # мустақими анбор дорад ва байтро БЕ иштироки backend менависад — дар он
    # лаҳза ҳеҷ дарвозаи мо намемонад. Ягона ҷои воқеии манъ ҳамин ҷост.
    #
    # ``require_capacity``, на ``consume_slot``: ҳақиқати ``storage_bytes``
    # ҷамъи ҳаҷми файлҳои READY/UPLOADED аст (``limit_registry``), сатри
    # ``pending`` ҳанӯз ягон байт нест. Қулф гирифтан ин ҷо ҳеҷ чизро кафолат
    # намедод — байт метавонад пас аз соатҳо (ё ҳеҷ гоҳ) навишта шавад,
    # бинобар ин ҳамон санҷиши мулоим бо ``amount=size`` дуруст аст.
    entitlements.require_capacity(company, Limit.STORAGE_BYTES, amount=int(size or 0))

    key = build_object_key(company.pk, category)
    file_object = FileObject.objects.create(
        company=company,
        uploaded_by=uploaded_by,
        category=category,
        original_filename=filename[:255],
        object_key=key,
        bucket=settings.AWS_STORAGE_BUCKET_NAME,
        content_type=content_type,
        size=size or 0,
        is_private=is_private,
        status=FileObject.Status.PENDING,
    )
    presign = get_storage().presign_upload(key, content_type)
    audit.record(
        "file.upload_initiated",
        company=company,
        actor=uploaded_by,
        entity_type="file",
        entity_id=file_object.pk,
        entity_label=file_object.original_filename,
        request=request,
    )
    return file_object, presign


def complete_upload(file_object: FileObject, *, checksum: str = "", request=None) -> FileObject:
    if file_object.status == FileObject.Status.READY:
        return file_object  # idempotent

    # *** ЧАРО АНБОР ПУРСИДА МЕШАВАД (Phase 18.7) ***
    #
    # `complete-upload` танҳо ДАЪВОи мизоҷ аст. Мизоҷ байтро РОСТ ба анбор
    # менависад ва дар он лаҳза backend дар байн нест — яъне то ин пурсиш ҳеҷ
    # чиз тасдиқ намекард, ки объект воқеан вуҷуд дорад.
    #
    # Probe-и зинда инро исбот кард: `presign(size=0)` сипас `complete` бе ягон
    # байт сатрро `ready` кард ва `checksum: "deadbeef"`-и худсохтро қабул
    # намуд. Ду оқибат: файли АРВОҲ (сатри `ready`, ки боркуниаш ҳеҷ гоҳ
    # намеояд ва корбар хатои шикастаро мебинад) ва гузаштан аз КВОТА — даъвои
    # `size=0` ҳангоми presign санҷида мешавад, вале байти воқеӣ не.
    #
    # `head_object` ягона ҷоест, ки ҳақиқат дида мешавад.
    storage = get_storage()
    if storage.verifies_uploads:
        actual_size = storage.stat(file_object.object_key)
        if actual_size is None:
            raise err.AppError(
                "Файл ба анбор бор карда нашудааст.",
                code="file_object_missing",
                http_status=409,
            )
        # Ҳаҷми ВОҚЕӢ сабт мешавад, на даъвои presign — вагарна `storage_bytes`
        # -и `limit_registry` рақами дурӯғро ҷамъ мекард ва квота бе ҳеҷ
        # ҳиллаи мураккаб дур зада мешуд.
        if actual_size != file_object.size:
            file_object.size = actual_size

    file_object.status = FileObject.Status.READY
    file_object.completed_at = timezone.now()
    if checksum:
        file_object.checksum = checksum
    file_object.save(update_fields=["status", "completed_at", "checksum", "size", "updated_at"])
    audit.record(
        "file.upload_completed",
        company=file_object.company,
        actor=file_object.uploaded_by,
        entity_type="file",
        entity_id=file_object.pk,
        request=request,
    )
    return file_object


def download_url(file_object: FileObject, *, actor=None, request=None) -> str:
    """Caller MUST have already checked tenant scope + file.view permission."""
    if file_object.status not in (FileObject.Status.READY, FileObject.Status.UPLOADED):
        raise err.AppError("Файл дастрас нест.", code="file_not_found", http_status=404)
    url = get_storage().presign_download(file_object.object_key)
    audit.record(
        "file.downloaded",
        company=file_object.company,
        actor=actor,
        entity_type="file",
        entity_id=file_object.pk,
        entity_label=file_object.original_filename,
        severity="notice",
        request=request,
    )
    return url


def delete_file(file_object: FileObject, *, by=None, request=None) -> None:
    file_object.status = FileObject.Status.DELETED
    file_object.save(update_fields=["status", "updated_at"])
    file_object.soft_delete(by=by)
    from .tasks import delete_orphaned_object

    delete_orphaned_object.delay(file_object.object_key)
    audit.record(
        "file.deleted",
        company=file_object.company,
        actor=by,
        entity_type="file",
        entity_id=file_object.pk,
        severity="warning",
        request=request,
    )
