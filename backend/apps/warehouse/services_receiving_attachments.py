"""Замимаҳои акси қабули мол (Phase 15 — BuildHub Field, §15.9).

*** ЧАРО ҚАБАТИ ФАЙЛ АЗ НАВ САХТА НАМЕШАВАД ***

Тамоми боркунӣ аз `apps.files.services` мегузарад — ҳамон дари ягона, ки
CRM, construction ва ҳуҷҷатҳои таҷҳизот истифода мебаранд: он ҳадди ҳаҷм
(413), рӯйхати навъҳои иҷозатдодашуда (415) ва лимити `storage_bytes`-и
обунаро ПЕШ аз presign месанҷад. Такрори ин мантиқ дар анбор маънои он
мешуд, ки сарҳади ҳаҷм ду ҷои гуногун дошта бошад ва яке аз онҳо кӯҳна
шавад.

*** ЧАРО PRESIGN ҚУЛФ ВА `expected_version` НАМЕГИРАД, ВАЛЕ COMPLETE МЕГИРАД ***

Presign ҳуҷҷати қабулро ТАҒЙИР НАМЕДИҲАД: он сатри фарзанд ва файли
`pending` месозад, `row_version`-и GRN бетағйир мемонад. Гирифтани version
аз мизоҷ дар ин ҷо кафолати нав намедод, вале ҳар боркунии саҳроиро баъд аз
ҳар амали ҳамкор рад мекард (дар майдон — маънои гум шудани акс).

`complete` бошад маҳз сатри ЗАМИМАро тағйир медиҳад (`captured_at`,
`row_version`), бинобар ин ҳамон занҷири ҳатмии лоиҳа мегузарад:
қулф → version → қоида → навишт.

*** ЧАРО ТАНҲО `reversed` БАСТА АСТ ***

Ҳуҷҷати сторношуда беэътибор аст — далели нав ба он васл кардан таърихро
дурӯғ мекунад. Ҳолати `posted` баръакс КУШОДА мемонад: баргардонӣ ба
таъминкунанда (`SupplierReturn`) маҳз пас аз пост сохта мешавад ва аксҳои
вайронӣ далели ҳамон баҳс мебошанд.
"""

from __future__ import annotations

from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.files import services as file_services
from apps.files.models import FileObject

from .models_receiving import GoodsReceipt, GoodsReceiptAttachment, GoodsReceiptLine

__all__ = [
    "AUDIT_ENTITY_ATTACHMENT",
    "attachment_download_url",
    "complete_attachment_upload",
    "request_attachment_upload",
]

AUDIT_ENTITY_ATTACHMENT = "goods_receipt_attachment"

#: Феҳристи объектҳои анбор — калид ҳамеша tenant-prefixed аст
#: (`files.storage.build_object_key`), ин танҳо папкаи мантиқист.
_FILE_CATEGORY = "warehouse/receiving"

AttachmentKind = GoodsReceiptAttachment.Kind


def request_attachment_upload(
    receipt: GoodsReceipt,
    *,
    actor,
    filename: str,
    content_type: str,
    size: int,
    attachment_kind: str = AttachmentKind.GOODS,
    line: GoodsReceiptLine | None = None,
    caption: str = "",
    request: Any = None,
) -> tuple[GoodsReceiptAttachment, dict]:
    """Боркунии замимаро оғоз мекунад: сатри `pending` + presigned PUT."""
    if receipt.status == GoodsReceipt.Status.REVERSED:
        raise err.ImmutableRecord(
            "Ба ҳуҷҷати сторношуда замима илова намешавад.",
            details={"entity": AUDIT_ENTITY_ATTACHMENT, "status": receipt.status},
        )
    if line is not None and line.receipt_id != receipt.pk:
        raise err.ValidationError(
            "Сатр ба ин ҳуҷҷати қабул тааллуқ надорад.",
            details={"field": "line", "line": str(line.pk)},
        )

    with transaction.atomic():
        file_object, presign = file_services.initiate_upload(
            company=receipt.company,
            uploaded_by=actor,
            filename=filename,
            content_type=content_type,
            size=int(size),
            category=_FILE_CATEGORY,
            is_private=True,
            request=request,
        )
        attachment = GoodsReceiptAttachment.objects.create(
            company=receipt.company,
            receipt=receipt,
            line=line,
            file=file_object,
            attachment_kind=attachment_kind,
            caption=str(caption or "")[:255],
            created_by=actor,
            updated_by=actor,
        )
        audit.record(
            f"{AUDIT_ENTITY_ATTACHMENT}.upload_requested",
            company=receipt.company,
            actor=actor,
            entity_type=AUDIT_ENTITY_ATTACHMENT,
            entity_id=attachment.pk,
            entity_label=file_object.original_filename,
            new_values={
                "receipt_id": str(receipt.pk),
                "line_id": str(line.pk) if line is not None else "",
                "attachment_kind": attachment_kind,
                "content_type": file_object.content_type,
                "size": file_object.size,
            },
            severity="notice",
            request=request,
        )
    return attachment, presign


def complete_attachment_upload(
    attachment: GoodsReceiptAttachment,
    *,
    actor,
    expected_version: int,
    checksum: str = "",
    request: Any = None,
) -> GoodsReceiptAttachment:
    """Боркуниро анҷом медиҳад — файл `ready` мешавад (idempotent).

    Такрори даъват сатри навро НАМЕСОЗАД: `files.complete_upload` файли
    аллакай `ready`-ро бетағйир бармегардонад ва ин ҷо низ ҳамон сатр
    бармегардад — ҳамон қарордоди `construction.complete_evidence_upload`.
    """
    with transaction.atomic():
        locked = lock_and_check(
            GoodsReceiptAttachment,
            pk=attachment.pk,
            company=attachment.company,
            expected_version=expected_version,
            entity_type=AUDIT_ENTITY_ATTACHMENT,
        )
        file_object = FileObject.objects.select_for_update().filter(pk=locked.file_id).first()
        if file_object is None:
            raise err.NotFound()
        if file_object.status == FileObject.Status.READY:
            return locked
        file_services.complete_upload(file_object, checksum=str(checksum or ""), request=request)
        locked.captured_at = timezone.now()
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["captured_at", "updated_by", "row_version", "updated_at"])
        audit.record(
            f"{AUDIT_ENTITY_ATTACHMENT}.upload_completed",
            company=locked.company,
            actor=actor,
            entity_type=AUDIT_ENTITY_ATTACHMENT,
            entity_id=locked.pk,
            entity_label=file_object.original_filename,
            new_values={"file_status": FileObject.Status.READY},
            severity="notice",
            request=request,
        )
    return locked


def attachment_download_url(
    attachment: GoodsReceiptAttachment, *, actor, request: Any = None
) -> tuple[str, int]:
    """URL-и имзошудаи кӯтоҳумр — ҳар боркашӣ бо контексти GRN audit мешавад."""
    url = file_services.download_url(attachment.file, actor=actor, request=request)
    audit.record(
        f"{AUDIT_ENTITY_ATTACHMENT}.downloaded",
        company=attachment.company,
        actor=actor,
        entity_type=AUDIT_ENTITY_ATTACHMENT,
        entity_id=attachment.pk,
        entity_label=attachment.file.original_filename,
        severity="notice",
        metadata={"receipt_id": str(attachment.receipt_id)},
        request=request,
    )
    return url, int(settings.FILE_SIGNED_URL_TTL)
