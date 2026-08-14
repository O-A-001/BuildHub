"""Аксҳои шикасти техника (Phase 15 — BuildHub Field, §15.10).

Ҳамон қарордоди `warehouse.services_receiving_attachments`: боркунӣ аз дари
ягонаи `apps.files.services` мегузарад (ҳад, навъи файл, лимити анбор),
presign сатри волидро тағйир намедиҳад ва бинобар ин version намегирад, ва
`complete` — ки маҳз сатри ЗАМИМАро мебарад — зери қулф бо `expected_version`
меравад.

*** ЧАРО ИН ФАЙЛ АЗ ФАЙЛИ АНБОР ҶУДО АСТ ***

Ҳарду ҳамон қубурро истифода мебаранд, вале дарвозаҳои домениашон гуногунанд
(ҳолати ҳуҷҷати қабул ва тааллуқи сатр — ин ҷо нест). Ёридиҳандаи МУШТАРАК
ҷои худро дар `apps/common` дорад, на дар яке аз ду модули домен: анбор ба
таҷҳизот ва таҷҳизот ба анбор «хизмати замима» додан — вобастагии бемаънӣ
мебуд. Ин қарз дар ҳисоботи мавҷ ошкор қайд шудааст.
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

from .models_equipment import EquipmentDowntime, EquipmentDowntimeAttachment

__all__ = [
    "ENTITY_DOWNTIME_ATTACHMENT",
    "attachment_download_url",
    "complete_attachment_upload",
    "request_attachment_upload",
]

ENTITY_DOWNTIME_ATTACHMENT = "equipment_downtime_attachment"

_FILE_CATEGORY = "equipment/downtime"

AttachmentKind = EquipmentDowntimeAttachment.Kind


def request_attachment_upload(
    downtime: EquipmentDowntime,
    *,
    actor,
    filename: str,
    content_type: str,
    size: int,
    photo_kind: str = AttachmentKind.BREAKDOWN,
    caption: str = "",
    request: Any = None,
) -> tuple[EquipmentDowntimeAttachment, dict]:
    """Боркунии акси шикастро оғоз мекунад: сатри `pending` + presigned PUT."""
    with transaction.atomic():
        file_object, presign = file_services.initiate_upload(
            company=downtime.company,
            uploaded_by=actor,
            filename=filename,
            content_type=content_type,
            size=int(size),
            category=_FILE_CATEGORY,
            is_private=True,
            request=request,
        )
        attachment = EquipmentDowntimeAttachment.objects.create(
            company=downtime.company,
            downtime=downtime,
            file=file_object,
            photo_kind=photo_kind,
            caption=str(caption or "")[:255],
            created_by=actor,
            updated_by=actor,
        )
        audit.record(
            f"{ENTITY_DOWNTIME_ATTACHMENT}.upload_requested",
            company=downtime.company,
            actor=actor,
            entity_type=ENTITY_DOWNTIME_ATTACHMENT,
            entity_id=attachment.pk,
            entity_label=file_object.original_filename,
            new_values={
                "downtime_id": str(downtime.pk),
                "equipment_id": str(downtime.equipment_id),
                "photo_kind": photo_kind,
                "content_type": file_object.content_type,
                "size": file_object.size,
            },
            severity="notice",
            request=request,
        )
    return attachment, presign


def complete_attachment_upload(
    attachment: EquipmentDowntimeAttachment,
    *,
    actor,
    expected_version: int,
    checksum: str = "",
    request: Any = None,
) -> EquipmentDowntimeAttachment:
    """Боркуниро анҷом медиҳад — файл `ready` мешавад (idempotent)."""
    with transaction.atomic():
        locked = lock_and_check(
            EquipmentDowntimeAttachment,
            pk=attachment.pk,
            company=attachment.company,
            expected_version=expected_version,
            entity_type=ENTITY_DOWNTIME_ATTACHMENT,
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
            f"{ENTITY_DOWNTIME_ATTACHMENT}.upload_completed",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_DOWNTIME_ATTACHMENT,
            entity_id=locked.pk,
            entity_label=file_object.original_filename,
            new_values={"file_status": FileObject.Status.READY},
            severity="notice",
            request=request,
        )
    return locked


def attachment_download_url(
    attachment: EquipmentDowntimeAttachment, *, actor, request: Any = None
) -> tuple[str, int]:
    """URL-и имзошудаи кӯтоҳумр — ҳар боркашӣ бо контексти шикаст audit мешавад."""
    url = file_services.download_url(attachment.file, actor=actor, request=request)
    audit.record(
        f"{ENTITY_DOWNTIME_ATTACHMENT}.downloaded",
        company=attachment.company,
        actor=actor,
        entity_type=ENTITY_DOWNTIME_ATTACHMENT,
        entity_id=attachment.pk,
        entity_label=attachment.file.original_filename,
        severity="notice",
        metadata={"downtime_id": str(attachment.downtime_id)},
        request=request,
    )
    return url, int(settings.FILE_SIGNED_URL_TTL)
