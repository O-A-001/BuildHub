"""Қабати хидматии замимаҳои CRM (``CRMAttachment``).

Ин модул ЯГОНА манбаи ҳақиқат барои замимаҳо аст: view танҳо payload месанҷад
ва ба ин ҷо медиҳад. Боркунӣ/боркашӣ пурра аз ``apps.files.services`` мегузарад
— системаи дуюми upload вуҷуд надорад.

Ҷараёни муқаррарӣ:

1. ``request_upload`` — санҷиши пайванд (маҳз як, ҳамон company), санҷиши
   ном/MIME/extension/андоза, ``files.initiate_upload`` (presigned PUT) ва
   сохтани сатри ``CRMAttachment`` бо файли ``pending``;
2. клиент файлро мустақиман ба storage мебардорад;
3. ``complete_upload`` — файл ``ready`` мешавад (idempotent);
4. ``issue_download_url`` — URL-и имзошудаи КӮТОҲУМР + audit-и боркашӣ.

**Дар бораи magic bytes.** Абстраксияи storage-и мавҷуда
(``apps.files.storage.FileStorage``) танҳо presign/delete медиҳад — хондани
сарлавҳаи объект (head/range) вуҷуд надорад, бинобар ин имзои аввали файлро
(JPEG/PNG/PDF) дар сервер санҷидан имконнопазир аст. Ба ивази он ҷадвали
MIME<->extension ҚАТЪӢ санҷида мешавад (номувофиқат -> рад) ва ҳар боркунӣ
бо иҷозат, audit ва TTL-и presign маҳдуд аст. Ин қарор бошуурона аст ва бо
тестҳо мустаҳкам шудааст.
"""

from __future__ import annotations

import re
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.files import services as file_services
from apps.files.models import FileObject

from .attachment_models import CRMAttachment, CRMAttachmentType
from .models import CRMActivity, CRMContact, Lead, Opportunity, PropertyShowing

#: Slug-и entity барои audit ва ``lock_and_check``.
ENTITY = "crm_attachment"

#: Кодҳои иҷозат — манбаъ: ``apps/permissions/constants.py``.
VIEW_PERMISSION = "crm_attachment.view"
UPLOAD_PERMISSION = "crm_attachment.upload"
DOWNLOAD_PERMISSION = "crm_attachment.download"
ARCHIVE_PERMISSION = "crm_attachment.archive"
DELETE_PERMISSION = "crm_attachment.delete"
CONFIDENTIAL_PERMISSION = "crm_attachment.view_confidential"

# --- Ҷадвали иҷозатдодашудаи MIME<->extension --------------------------------
#: Расмҳо — барои ``photo`` ва ҳамчун қисми маҷмӯи пешфарз.
IMAGE_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
    "image/webp": (".webp",),
}
#: Ҳуҷҷатҳо — PDF ва office.
DOCUMENT_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "application/pdf": (".pdf",),
    "application/msword": (".doc",),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (".docx",),
    "application/vnd.ms-excel": (".xls",),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": (".xlsx",),
}
#: Аудио — ТАНҲО барои ``call_recording_reference``.
AUDIO_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "audio/mpeg": (".mp3",),
    "audio/wav": (".wav",),
    "audio/ogg": (".ogg",),
}
#: Маҷмӯи пешфарз барои ҳуҷҷатҳои одии CRM (расм + PDF/office).
DEFAULT_ALLOWED_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    **IMAGE_CONTENT_TYPES,
    **DOCUMENT_CONTENT_TYPES,
}
#: Қоидаҳои махсус барои навъҳои мушаххас; навъи набуда -> маҷмӯи пешфарз.
ALLOWED_BY_ATTACHMENT_TYPE: dict[str, dict[str, tuple[str, ...]]] = {
    CRMAttachmentType.PHOTO: IMAGE_CONTENT_TYPES,
    CRMAttachmentType.CALL_RECORDING_REFERENCE: AUDIO_CONTENT_TYPES,
}

#: Дарозии ниҳоии номи файл баъди sanitize (extension нигоҳ дошта мешавад).
MAX_FILENAME_LENGTH = 128

#: Моделҳои пайванди мустақим (бо FK); reservation ҷудо коркард мешавад.
LINKABLE_ENTITIES: dict[str, type] = {
    "contact": CRMContact,
    "lead": Lead,
    "opportunity": Opportunity,
    "activity": CRMActivity,
    "showing": PropertyShowing,
}

_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")
#: Checksum ҳамчун hex (MD5..SHA-512) қабул мешавад — формати дигар рад.
_CHECKSUM_RE = re.compile(r"^[0-9a-fA-F]{32,128}$")


# --- Ёридиҳандаҳои санҷиш ----------------------------------------------------
def sanitize_filename(filename: str) -> str:
    """Номи файлро безарар мекунад: бе роҳ, бе аломатҳои идоракунӣ, кӯтоҳ.

    Танҳо санҷиши базавӣ (қарордоди вазифа): ҷузъҳои роҳ ҷудо мешаванд
    (``../``, ``..\\``), аломатҳои идоракунӣ нест мешаванд ва дарозӣ то
    ``MAX_FILENAME_LENGTH`` бо нигоҳ доштани extension бурида мешавад.
    """
    name = (filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = _CONTROL_CHARS.sub("", name).strip()
    # «..» дар аввал маънои ном надорад — танҳо боқимондаи роҳи нопурра аст.
    name = name.lstrip(".")
    if not name:
        raise err.ValidationError("Номи файл нодуруст аст.", details={"field": "filename"})
    if len(name) > MAX_FILENAME_LENGTH:
        stem, dot, ext = name.rpartition(".")
        suffix = f".{ext}" if dot and len(ext) <= 16 else ""
        keep = MAX_FILENAME_LENGTH - len(suffix)
        name = (stem if suffix else name)[:keep] + suffix
    return name


def _extension(filename: str) -> str:
    """Extension-и хурдкардашуда бо нуқта (``".pdf"``) ё сатри холӣ."""
    stem, dot, ext = filename.rpartition(".")
    if not dot or not stem:
        return ""
    return f".{ext.lower()}"


def allowed_content_types(attachment_type: str) -> dict[str, tuple[str, ...]]:
    """Ҷадвали MIME<->extension барои навъи додашудаи замима."""
    return ALLOWED_BY_ATTACHMENT_TYPE.get(attachment_type, DEFAULT_ALLOWED_CONTENT_TYPES)


def validate_file_meta(
    *, attachment_type: str, filename: str, content_type: str, size: int
) -> tuple[str, str]:
    """Ном, MIME, extension ва андозаро месанҷад.

    Бармегардонад: ``(номи безараршуда, MIME-и нормализатсияшуда)``.
    Ҳар номувофиқат — рад бо коди устувор (415/413), на қабули хомӯшона.
    """
    clean_name = sanitize_filename(filename)
    normalized_ct = (content_type or "").split(";")[0].strip().lower()
    allowed = allowed_content_types(attachment_type)
    if normalized_ct not in allowed:
        raise err.AppError(
            "Навъи файл барои ин замима иҷозат дода нашудааст.",
            code="file_type_not_allowed",
            http_status=415,
            details={"attachment_type": attachment_type, "allowed": sorted(allowed)},
        )
    ext = _extension(clean_name)
    if ext not in allowed[normalized_ct]:
        # Extension spoofing: MIME рост, extension дурӯғ (ё баръакс) -> рад.
        raise err.AppError(
            "Extension-и файл ба MIME-и эълоншуда мувофиқ нест.",
            code="file_extension_mismatch",
            http_status=415,
            details={
                "content_type": normalized_ct,
                "extension": ext,
                "allowed_extensions": list(allowed[normalized_ct]),
            },
        )
    max_bytes = int(settings.CRM_ATTACHMENT_MAX_MB) * 1024 * 1024
    try:
        size_value = int(size)
    except (TypeError, ValueError) as exc:
        raise err.ValidationError("Андозаи файл нодуруст аст.", details={"field": "size"}) from exc
    if size_value <= 0:
        raise err.ValidationError("Андозаи файл ҳатмист.", details={"field": "size"})
    if size_value > max_bytes:
        raise err.AppError(
            "Файл аз ҳад калон аст.",
            code="file_too_large",
            http_status=413,
            details={"max_bytes": max_bytes, "max_mb": int(settings.CRM_ATTACHMENT_MAX_MB)},
        )
    return clean_name, normalized_ct


def resolve_entity_link(
    *, company, entity_kwargs: dict[str, Any]
) -> tuple[dict[str, Any], str, str]:
    """Пайванди entity-ро месанҷад: маҳз ЯК пайванд ва ҳатман аз ҲАМОН company.

    ``entity_kwargs`` метавонад instance-ҳои модел (contact/lead/opportunity/
    activity/showing) ё ``reservation_id`` (UUID) дошта бошад. Бармегардонад:
    ``(kwargs-и тайёр барои create, навъи entity, ID-и entity)``.

    Reservation бе FK аст (сарҳади app), бинобар ин мавҷудияти он МАҲЗ ин ҷо,
    дар доираи ҳамон company санҷида мешавад; UUID-и берун аз company (ё
    умуман вуҷуднадошта) ҳамон коди ``cross_tenant_reference``-ро мегирад, то
    мавҷудияти сатри ширкати дигар ошкор нашавад.
    """
    provided = {key: value for key, value in (entity_kwargs or {}).items() if value is not None}
    unknown = sorted(set(provided) - set(LINKABLE_ENTITIES) - {"reservation_id"})
    if unknown:
        raise err.ValidationError(
            "Пайванди номаълум.", details={"field": "entity", "unknown": unknown}
        )
    if len(provided) != 1:
        raise err.ValidationError(
            "Маҳз ЯК пайванд лозим аст: contact, lead, opportunity, activity, "
            "showing ё reservation_id.",
            details={"provided": sorted(provided), "expected": "exactly_one"},
        )
    key, value = next(iter(provided.items()))
    if key == "reservation_id":
        from apps.reservations.models import Reservation

        reservation = Reservation.objects.for_company(company).filter(pk=value).first()
        if reservation is None:
            raise err.CrossTenantReference(
                details={"entity": "reservation", "entity_id": str(value)}
            )
        return {"reservation_id": reservation.pk}, "reservation", str(reservation.pk)
    if getattr(value, "company_id", None) != company.id:
        raise err.CrossTenantReference(
            details={"entity": key, "entity_id": str(getattr(value, "pk", ""))}
        )
    return {key: value}, key, str(value.pk)


def visible_attachments(*, company, can_view_confidential: bool, include_archived: bool = False):
    """Queryset-и замимаҳое, ки корбар дида метавонад.

    Сатрҳои махфӣ барои корбари БЕ ``crm_attachment.view_confidential`` ТАМОМАН
    намебароянд (на ниқоб — набуда). ``select_related`` ҳатмист: serializer
    ном/андоза/MIME-и файлро мехонад ва бе он ҳар сатр дархости иловагӣ медод.
    """
    queryset = CRMAttachment.objects.for_company(company).select_related(
        "file", "contact", "lead", "opportunity", "activity", "showing"
    )
    if not can_view_confidential:
        queryset = queryset.filter(is_confidential=False)
    if not include_archived:
        queryset = queryset.filter(archived_at__isnull=True)
    return queryset


# --- Ҷараёни боркунӣ ---------------------------------------------------------
def request_upload(
    *,
    company,
    actor,
    entity_kwargs: dict[str, Any],
    attachment_type: str,
    filename: str,
    content_type: str,
    size: int,
    is_confidential: bool = False,
    title: str = "",
    note: str = "",
    request=None,
) -> tuple[CRMAttachment, dict]:
    """Боркуниро оғоз мекунад: санҷишҳо + presigned PUT + сатри pending.

    ``files.initiate_upload`` истифода мешавад (системаи дуюм нест); category-и
    калиди объект аз навъи entity сохта мешавад, ва ``build_object_key`` худ
    онро бо ``companies/<company_id>/`` префикс мекунад.
    """
    if attachment_type not in CRMAttachmentType.values:
        raise err.ValidationError(
            "Навъи замима нодуруст аст.",
            details={"field": "attachment_type", "allowed": list(CRMAttachmentType.values)},
        )
    links, entity_kind, entity_id = resolve_entity_link(
        company=company, entity_kwargs=entity_kwargs
    )
    clean_name, normalized_ct = validate_file_meta(
        attachment_type=attachment_type,
        filename=filename,
        content_type=content_type,
        size=size,
    )
    with transaction.atomic():
        file_object, presign = file_services.initiate_upload(
            company=company,
            uploaded_by=actor,
            filename=clean_name,
            content_type=normalized_ct,
            size=int(size),
            category=f"crm/{entity_kind}",
            is_private=True,
            request=request,
        )
        attachment = CRMAttachment.objects.create(
            company=company,
            file=file_object,
            attachment_type=attachment_type,
            is_confidential=bool(is_confidential),
            title=(title or "")[:255],
            note=(note or "")[:512],
            created_by=actor,
            **links,
        )
        audit.record(
            f"{ENTITY}.upload_requested",
            company=company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=attachment.pk,
            entity_label=clean_name,
            new_values={
                "attachment_type": attachment_type,
                "entity_kind": entity_kind,
                "entity_id": entity_id,
                "is_confidential": bool(is_confidential),
                "file_id": str(file_object.pk),
                "content_type": normalized_ct,
                "size": int(size),
            },
            request=request,
        )
    return attachment, presign


def complete_upload(
    *,
    attachment: CRMAttachment,
    actor,
    checksum: str = "",
    expected_version: int,
    request=None,
) -> CRMAttachment:
    """Боркуниро анҷом медиҳад — файл ``ready`` мешавад.

    Қарорҳо (ҳуҷҷатӣ, бо тест мустаҳкам):

    * ``complete``-и такрорӣ IDEMPOTENT аст (ҳамон қарордоди
      ``files.complete_upload``) — вале агар checksum-и ФАРҚКУНАНДА фиристода
      шавад, хатои возеҳи 409 бармегардад: ду манбаъ як файлро бо ду checksum
      «тасдиқ» карда наметавонанд;
    * storage-и мавҷуда head/stat намедиҳад, бинобар ин андоза/checksum-и
      воқеии объектро аз worker пурсидан имконнопазир аст — санҷиш бо формати
      checksum ва муқоисаи такрорӣ маҳдуд мешавад (ниг. docstring-и модул).
    """
    cleaned_checksum = (checksum or "").strip()
    if cleaned_checksum and not _CHECKSUM_RE.match(cleaned_checksum):
        raise err.ValidationError(
            "Формати checksum нодуруст аст (hex, 32..128 аломат).",
            details={"field": "checksum"},
        )
    with transaction.atomic():
        locked = lock_and_check(
            CRMAttachment,
            pk=attachment.pk,
            company=attachment.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        file_object = FileObject.objects.select_for_update().filter(pk=locked.file_id).first()
        if file_object is None:
            raise err.NotFound()
        if file_object.status == FileObject.Status.READY:
            if (
                cleaned_checksum
                and file_object.checksum
                and cleaned_checksum.lower() != file_object.checksum.lower()
            ):
                raise err.Conflict(
                    "Checksum ба файли аллакай тасдиқшуда мувофиқ нест.",
                    details={"reason": "checksum_mismatch"},
                )
            return locked  # idempotent
        if file_object.status not in (FileObject.Status.PENDING, FileObject.Status.UPLOADED):
            raise err.Conflict(
                "Файл дар ҳолати анҷомшаванда нест.",
                details={"reason": "file_not_completable", "file_status": file_object.status},
            )
        file_services.complete_upload(file_object, checksum=cleaned_checksum, request=request)
        locked.row_version += 1
        locked.save(update_fields=["row_version", "updated_at"])
        audit.record(
            f"{ENTITY}.upload_completed",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=file_object.original_filename,
            new_values={"file_id": str(file_object.pk), "file_status": FileObject.Status.READY},
            request=request,
        )
    return locked


# --- Боркашӣ -----------------------------------------------------------------
def issue_download_url(
    *,
    attachment: CRMAttachment,
    actor,
    has_permission=None,
    expected_version: int | None = None,
    request=None,
) -> tuple[str, int]:
    """URL-и имзошудаи КӮТОҲУМР медиҳад ва боркаширо audit мекунад.

    * замимаи махфӣ иҷозати ``crm_attachment.view_confidential`` мехоҳад;
      набудани иҷозат 404 медиҳад (на 403), то мавҷудият ошкор нашавад —
      ҳамон қарори ҳуҷҷатҳои махфии Phase 2;
    * замимаи бойгонишуда боркашӣ намешавад (409) — аввал ``restore``;
    * TTL аз ``FILE_SIGNED_URL_TTL``-и мавҷуда меояд;
    * audit БЕ роҳи хоми MinIO: танҳо ID ва номи аслӣ.
    """
    if expected_version is not None and attachment.row_version != expected_version:
        raise err.StaleVersion(
            entity_type=ENTITY,
            entity_id=attachment.pk,
            expected=expected_version,
            current=attachment.row_version,
        )
    if attachment.is_confidential:
        allowed = bool(has_permission and has_permission(CONFIDENTIAL_PERMISSION))
        if not allowed:
            raise err.NotFound()
    if attachment.archived_at is not None:
        raise err.Conflict(
            "Замима дар бойгонӣ аст — аввал барқарор кунед.",
            details={"reason": "archived", "attachment_id": str(attachment.pk)},
        )
    url = file_services.download_url(attachment.file, actor=actor, request=request)
    audit.record(
        f"{ENTITY}.downloaded",
        company=attachment.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=attachment.pk,
        entity_label=attachment.file.original_filename,
        severity="notice",
        metadata={
            "file_id": str(attachment.file_id),
            "attachment_type": attachment.attachment_type,
            "is_confidential": attachment.is_confidential,
        },
        request=request,
    )
    return url, int(settings.FILE_SIGNED_URL_TTL)


# --- Бойгонӣ / барқарор ------------------------------------------------------
def archive_attachment(
    *,
    attachment: CRMAttachment,
    actor,
    expected_version: int,
    reason: str = "",
    request=None,
) -> CRMAttachment:
    """Замимаро ба бойгонӣ мебарад (барқароршаванда) — ҳазфи API вуҷуд надорад."""
    with transaction.atomic():
        locked = lock_and_check(
            CRMAttachment,
            pk=attachment.pk,
            company=attachment.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.archived_at is not None:
            raise err.Conflict(
                "Замима аллакай дар бойгонӣ аст.",
                details={"reason": "already_archived", "attachment_id": str(locked.pk)},
            )
        locked.archived_at = timezone.now()
        locked.row_version += 1
        locked.save(update_fields=["archived_at", "row_version", "updated_at"])
        audit.record(
            f"{ENTITY}.archived",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=locked.file.original_filename,
            reason=(reason or "")[:255],
            severity="warning",
            request=request,
        )
    return locked


def restore_attachment(
    *,
    attachment: CRMAttachment,
    actor,
    expected_version: int,
    reason: str = "",
    request=None,
) -> CRMAttachment:
    """Замимаи бойгонишударо бармегардонад — бо ҳамон қоидаи қулф ва version."""
    with transaction.atomic():
        locked = lock_and_check(
            CRMAttachment,
            pk=attachment.pk,
            company=attachment.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.archived_at is None:
            raise err.Conflict(
                "Танҳо замимаи бойгонишударо барқарор кардан мумкин аст.",
                details={"reason": "not_archived", "attachment_id": str(locked.pk)},
            )
        locked.archived_at = None
        locked.row_version += 1
        locked.save(update_fields=["archived_at", "row_version", "updated_at"])
        audit.record(
            f"{ENTITY}.restored",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=locked.file.original_filename,
            reason=(reason or "")[:255],
            request=request,
        )
    return locked
