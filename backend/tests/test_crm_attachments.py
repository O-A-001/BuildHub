"""Phase 3E1 — замимаҳои CRM (``CRMAttachment``) болои инфрасохтори файл.

**Дар бораи URL.** Endpoint-ҳои замима ҳанӯз ба ``apps/crm/urls.py`` васл
нашудаанд (васлкунӣ қадами ҷудогона аст ва он файл даст намехӯрад), бинобар ин
тестҳо қабати SERVICE (``apps.crm.services_attachments``)-ро мустақим месанҷанд
— маҳз ҳамон функсияҳое, ки ``views_attachments`` даъват мекунад. Маҷмӯа
router-и худро ҳамроҳ НАМЕКУНАД, то набудани васл дар URLconf-и воқеӣ ноаён
намонад (то васл дархостҳои HTTP 404 медиҳанд — ин ҳолати интизоршуда аст).

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад: ҷараёни пурраи
request/complete/download барои ҳар шаш навъи entity, ҷудокунии tenant,
ҷадвали қатъии MIME<->extension (spoofing рад мешавад), ҳадди андоза,
sanitize-и ном, махфият (сатр ТАМОМАН пинҳон), бойгонӣ, тозакунии боркуниҳои
ятим ва он ки роҳи хоми MinIO ба ҳеҷ ҷавоб ва audit намебарояд.
"""

from __future__ import annotations

import json
import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from django.conf import settings
from django.db import IntegrityError, transaction
from django.test import override_settings
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.crm import services_attachments as services
from apps.crm.attachment_models import CRMAttachment, CRMAttachmentType
from apps.crm.models import (
    ActivityType,
    CRMActivity,
    CRMContact,
    DealStage,
    Lead,
    Opportunity,
    PropertyShowing,
)
from apps.crm.serializers_attachments import CRMAttachmentSerializer
from apps.crm.services_opportunities import ensure_system_deal_stages
from apps.crm.tasks import cleanup_orphan_uploads
from apps.files.models import FileObject
from apps.reservations.models import Reservation

pytestmark = pytest.mark.django_db

#: Checksum-и намунавии hex (md5-и дарозиаш 32) — формати дуруст.
CHECKSUM = "d41d8cd98f00b204e9800998ecf8427e"
CHECKSUM_OTHER = "9e107d9d372bb6826bd81d3542a419d6"

#: Рақамҳои ягона барои constraint-ҳои unique (телефон, объект, рақами банд).
_SEQ = {"phone": 0, "unit": 0, "res": 0}


# --- ёридиҳандаҳо ------------------------------------------------------------
def _contact(company, **extra) -> CRMContact:
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        display_name=extra.pop("display_name", f"Контакт {_SEQ['phone']}"),
        primary_phone=f"99290022{_SEQ['phone']:04d}",
        **extra,
    )


def _lead(company, contact=None, **extra) -> Lead:
    return Lead.objects.create(company=company, contact=contact or _contact(company), **extra)


def _opportunity(company, **extra) -> Opportunity:
    lead = extra.pop("lead", None) or _lead(company)
    ensure_system_deal_stages(company)
    return Opportunity.objects.create(
        company=company,
        lead=lead,
        contact=lead.contact,
        stage=DealStage.objects.get(company=company, code=DealStage.Code.NEW),
        **extra,
    )


def _activity_type(company) -> ActivityType:
    row = ActivityType.objects.filter(company=company, code=ActivityType.Code.CALL).first()
    return row or ActivityType.objects.create(
        company=company, code=ActivityType.Code.CALL, name="Занг"
    )


def _activity(company, **extra) -> CRMActivity:
    return CRMActivity.objects.create(
        company=company,
        activity_type=_activity_type(company),
        contact=extra.pop("contact", None) or _contact(company),
        **extra,
    )


def _unit(company):
    from apps.projects.models import Project
    from apps.properties.models import Building, Unit

    _SEQ["unit"] += 1
    tag = f"AT{_SEQ['unit']}"
    project = Project.objects.create(company=company, name=tag, code=tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=tag,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _showing(company, **extra) -> PropertyShowing:
    start = extra.pop("start", None) or timezone.now()
    return PropertyShowing.objects.create(
        company=company,
        contact=extra.pop("contact", None) or _contact(company),
        unit=extra.pop("unit", None) or _unit(company),
        scheduled_start=start,
        scheduled_end=start + timedelta(hours=1),
        **extra,
    )


def _reservation(company, **extra) -> Reservation:
    _SEQ["res"] += 1
    return Reservation.objects.create(
        company=company,
        contact=extra.pop("contact", None) or _contact(company),
        unit=extra.pop("unit", None) or _unit(company),
        reservation_number=f"AT-{_SEQ['res']:05d}",
        **extra,
    )


def _entity_kwargs(company, kind: str) -> dict:
    """kwargs-и пайванд барои навъи додашудаи entity."""
    if kind == "contact":
        return {"contact": _contact(company)}
    if kind == "lead":
        return {"lead": _lead(company)}
    if kind == "opportunity":
        return {"opportunity": _opportunity(company)}
    if kind == "activity":
        return {"activity": _activity(company)}
    if kind == "showing":
        return {"showing": _showing(company)}
    if kind == "reservation":
        return {"reservation_id": _reservation(company).pk}
    raise AssertionError(kind)


def _request(company, actor=None, *, entity=None, **overrides):
    """Даъвати кӯтоҳи ``request_upload`` бо қиматҳои дурусти пешфарз."""
    params = {
        "attachment_type": CRMAttachmentType.CUSTOMER_DOCUMENT,
        "filename": "doc.pdf",
        "content_type": "application/pdf",
        "size": 1024,
    }
    params.update(overrides)
    if entity is None:
        entity = {"contact": _contact(company)}
    return services.request_upload(company=company, actor=actor, entity_kwargs=entity, **params)


ALL_ENTITY_KINDS = ["contact", "lead", "opportunity", "activity", "showing", "reservation"]


# --- ҷараёни пурра барои ҳар навъи entity ------------------------------------
@pytest.mark.parametrize("kind", ALL_ENTITY_KINDS)
def test_request_complete_download_flow(make_company, kind):
    company, owner, _ = make_company("Acme", slug=f"acme-{kind}")
    attachment, presign = services.request_upload(
        company=company,
        actor=owner,
        entity_kwargs=_entity_kwargs(company, kind),
        attachment_type=CRMAttachmentType.CUSTOMER_DOCUMENT,
        filename="dogovor.pdf",
        content_type="application/pdf",
        size=2048,
    )
    # Сатр бо файли pending сохта шуд ва presigned PUT дода шуд.
    assert attachment.file.status == FileObject.Status.PENDING
    assert attachment.row_version == 1
    assert presign["method"] == "PUT"
    assert presign["url"]
    expected_kind = "reservation" if kind == "reservation" else kind
    assert attachment.linked_entity[0] == expected_kind

    completed = services.complete_upload(
        attachment=attachment, actor=owner, checksum=CHECKSUM, expected_version=1
    )
    completed.file.refresh_from_db()
    assert completed.file.status == FileObject.Status.READY
    assert completed.file.checksum == CHECKSUM
    assert completed.row_version == 2

    url, expires_in = services.issue_download_url(
        attachment=completed, actor=owner, has_permission=lambda code: True
    )
    assert url
    assert expires_in == settings.FILE_SIGNED_URL_TTL


def test_object_key_category_contains_company_and_entity_kind(make_company):
    company, owner, _ = make_company("Acme", slug="acme-key")
    attachment, _ = _request(company, owner)
    assert attachment.file.object_key.startswith(f"companies/{company.id}/crm/contact/")


def test_object_key_category_for_reservation(make_company):
    company, owner, _ = make_company("Acme", slug="acme-key-res")
    attachment, _ = _request(company, owner, entity={"reservation_id": _reservation(company).pk})
    assert attachment.file.object_key.startswith(f"companies/{company.id}/crm/reservation/")


def test_object_key_never_contains_original_filename(make_company):
    company, owner, _ = make_company("Acme", slug="acme-keyname")
    attachment, _ = _request(company, owner, filename="махфӣ-шартнома.pdf")
    assert "шартнома" not in attachment.file.object_key


# --- пайвандҳо: маҳз ЯК, ҳамон company ---------------------------------------
@pytest.mark.parametrize("kind", ALL_ENTITY_KINDS)
def test_cross_tenant_entity_rejected(make_company, kind):
    company_a, owner_a, _ = make_company("Alpha", slug=f"alpha-{kind}")
    company_b, _, _ = make_company("Beta", slug=f"beta-{kind}")
    with pytest.raises(err.CrossTenantReference):
        services.request_upload(
            company=company_a,
            actor=owner_a,
            entity_kwargs=_entity_kwargs(company_b, kind),
            attachment_type=CRMAttachmentType.CUSTOMER_DOCUMENT,
            filename="doc.pdf",
            content_type="application/pdf",
            size=1024,
        )
    assert CRMAttachment.all_objects.count() == 0
    assert FileObject.all_objects.count() == 0


def test_nonexistent_reservation_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-nores")
    with pytest.raises(err.CrossTenantReference):
        _request(company, owner, entity={"reservation_id": uuid.uuid4()})


def test_zero_links_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-zero")
    with pytest.raises(err.ValidationError):
        _request(company, owner, entity={})


def test_two_links_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-two")
    contact = _contact(company)
    lead = _lead(company, contact=contact)
    with pytest.raises(err.ValidationError):
        _request(company, owner, entity={"contact": contact, "lead": lead})
    assert CRMAttachment.all_objects.count() == 0


def test_unknown_link_key_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-unknown")
    with pytest.raises(err.ValidationError):
        _request(company, owner, entity={"unit": _unit(company)})


def _ready_file(company):
    return FileObject.objects.create(
        company=company,
        category="crm/contact",
        original_filename="x.pdf",
        object_key=f"companies/{company.id}/crm/contact/{uuid.uuid4()}",
        bucket="buildhub",
        content_type="application/pdf",
        size=10,
        status=FileObject.Status.READY,
    )


def test_db_constraint_rejects_two_links(make_company):
    """Ҳимояи охирин дар САТҲИ БАЗА аст, на танҳо дар Python."""
    company, _, _ = make_company("Acme", slug="acme-ck2")
    contact = _contact(company)
    lead = _lead(company, contact=contact)
    with pytest.raises(IntegrityError), transaction.atomic():
        CRMAttachment.objects.create(
            company=company, file=_ready_file(company), contact=contact, lead=lead
        )


def test_db_constraint_rejects_zero_links(make_company):
    company, _, _ = make_company("Acme", slug="acme-ck0")
    with pytest.raises(IntegrityError), transaction.atomic():
        CRMAttachment.objects.create(company=company, file=_ready_file(company))


# --- MIME / extension / андоза ------------------------------------------------
def test_banned_mime_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-mime")
    with pytest.raises(err.AppError) as exc_info:
        _request(company, owner, filename="doc.txt", content_type="text/plain")
    assert exc_info.value.code == "file_type_not_allowed"
    assert exc_info.value.http_status == 415


def test_extension_spoofing_wrong_extension_rejected(make_company):
    """MIME рост (pdf), extension дурӯғ (.jpg) -> рад."""
    company, owner, _ = make_company("Acme", slug="acme-spoof1")
    with pytest.raises(err.AppError) as exc_info:
        _request(company, owner, filename="report.jpg", content_type="application/pdf")
    assert exc_info.value.code == "file_extension_mismatch"


def test_extension_spoofing_wrong_mime_rejected(make_company):
    """Extension рост (.pdf), MIME дурӯғ (image/jpeg) -> рад."""
    company, owner, _ = make_company("Acme", slug="acme-spoof2")
    with pytest.raises(err.AppError) as exc_info:
        _request(company, owner, filename="report.pdf", content_type="image/jpeg")
    assert exc_info.value.code == "file_extension_mismatch"


def test_missing_extension_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-noext")
    with pytest.raises(err.AppError) as exc_info:
        _request(company, owner, filename="report", content_type="application/pdf")
    assert exc_info.value.code == "file_extension_mismatch"


def test_photo_type_rejects_pdf(make_company):
    company, owner, _ = make_company("Acme", slug="acme-photo")
    with pytest.raises(err.AppError) as exc_info:
        _request(
            company,
            owner,
            attachment_type=CRMAttachmentType.PHOTO,
            filename="doc.pdf",
            content_type="application/pdf",
        )
    assert exc_info.value.code == "file_type_not_allowed"


def test_call_recording_rejects_image(make_company):
    company, owner, _ = make_company("Acme", slug="acme-call1")
    with pytest.raises(err.AppError) as exc_info:
        _request(
            company,
            owner,
            attachment_type=CRMAttachmentType.CALL_RECORDING_REFERENCE,
            filename="photo.jpg",
            content_type="image/jpeg",
        )
    assert exc_info.value.code == "file_type_not_allowed"


def test_call_recording_accepts_audio(make_company):
    company, owner, _ = make_company("Acme", slug="acme-call2")
    attachment, _ = _request(
        company,
        owner,
        attachment_type=CRMAttachmentType.CALL_RECORDING_REFERENCE,
        filename="call.mp3",
        content_type="audio/mpeg",
    )
    assert attachment.file.content_type == "audio/mpeg"


def test_content_type_parameters_normalized(make_company):
    """``application/pdf; charset=binary`` ба MIME-и тоза оварда мешавад."""
    company, owner, _ = make_company("Acme", slug="acme-params")
    attachment, _ = _request(company, owner, content_type="Application/PDF; charset=binary")
    assert attachment.file.content_type == "application/pdf"


def test_oversize_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-size")
    too_big = settings.CRM_ATTACHMENT_MAX_MB * 1024 * 1024 + 1
    with pytest.raises(err.AppError) as exc_info:
        _request(company, owner, size=too_big)
    assert exc_info.value.code == "file_too_large"
    assert exc_info.value.http_status == 413


@override_settings(CRM_ATTACHMENT_MAX_MB=1)
def test_max_size_setting_is_respected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-size-env")
    with pytest.raises(err.AppError) as exc_info:
        _request(company, owner, size=2 * 1024 * 1024)
    assert exc_info.value.code == "file_too_large"
    attachment, _ = _request(company, owner, size=512 * 1024)
    assert attachment.pk


def test_zero_size_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-size0")
    with pytest.raises(err.ValidationError):
        _request(company, owner, size=0)


# --- sanitize-и номи файл ------------------------------------------------------
def test_filename_windows_path_stripped(make_company):
    company, owner, _ = make_company("Acme", slug="acme-fn1")
    attachment, _ = _request(company, owner, filename="..\\..\\secret\\passport.pdf")
    assert attachment.file.original_filename == "passport.pdf"


def test_filename_posix_path_stripped(make_company):
    company, owner, _ = make_company("Acme", slug="acme-fn2")
    attachment, _ = _request(company, owner, filename="/etc/uploads/passwd.pdf")
    assert attachment.file.original_filename == "passwd.pdf"


def test_filename_control_chars_removed(make_company):
    company, owner, _ = make_company("Acme", slug="acme-fn3")
    attachment, _ = _request(company, owner, filename="inv\x01oice\x02.pdf")
    assert attachment.file.original_filename == "invoice.pdf"


def test_filename_length_limited_keeps_extension(make_company):
    company, owner, _ = make_company("Acme", slug="acme-fn4")
    attachment, _ = _request(company, owner, filename="a" * 300 + ".pdf")
    name = attachment.file.original_filename
    assert len(name) <= services.MAX_FILENAME_LENGTH
    assert name.endswith(".pdf")


def test_filename_empty_after_sanitize_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-fn5")
    with pytest.raises(err.ValidationError):
        _request(company, owner, filename="..\\..\\")


# --- complete: idempotent, checksum, version ----------------------------------
def test_complete_is_idempotent(make_company):
    company, owner, _ = make_company("Acme", slug="acme-idem")
    attachment, _ = _request(company, owner)
    services.complete_upload(
        attachment=attachment, actor=owner, checksum=CHECKSUM, expected_version=1
    )
    attachment.refresh_from_db()
    # Такрор бо ҳамон checksum ва version-и ҷорӣ — бе хато, бе тағйири ҳолат.
    again = services.complete_upload(
        attachment=attachment, actor=owner, checksum=CHECKSUM, expected_version=2
    )
    again.file.refresh_from_db()
    assert again.file.status == FileObject.Status.READY
    assert again.row_version == 2


def test_complete_repeat_with_different_checksum_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-cksum1")
    attachment, _ = _request(company, owner)
    services.complete_upload(
        attachment=attachment, actor=owner, checksum=CHECKSUM, expected_version=1
    )
    attachment.refresh_from_db()
    with pytest.raises(err.Conflict) as exc_info:
        services.complete_upload(
            attachment=attachment, actor=owner, checksum=CHECKSUM_OTHER, expected_version=2
        )
    assert exc_info.value.details["reason"] == "checksum_mismatch"


def test_complete_invalid_checksum_format_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-cksum2")
    attachment, _ = _request(company, owner)
    with pytest.raises(err.ValidationError):
        services.complete_upload(
            attachment=attachment, actor=owner, checksum="not-a-hex!", expected_version=1
        )


def test_complete_stale_version_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-stale")
    attachment, _ = _request(company, owner)
    with pytest.raises(err.StaleVersion):
        services.complete_upload(
            attachment=attachment, actor=owner, checksum=CHECKSUM, expected_version=7
        )
    attachment.file.refresh_from_db()
    assert attachment.file.status == FileObject.Status.PENDING


def test_download_of_pending_file_rejected(make_company):
    """То ``complete`` файл дастрас нест — 404-и қабати файл."""
    company, owner, _ = make_company("Acme", slug="acme-pending")
    attachment, _ = _request(company, owner)
    with pytest.raises(err.AppError) as exc_info:
        services.issue_download_url(
            attachment=attachment, actor=owner, has_permission=lambda code: True
        )
    assert exc_info.value.http_status == 404


# --- махфият -------------------------------------------------------------------
def _confidential_attachment(company, owner):
    attachment, _ = _request(company, owner, is_confidential=True)
    return services.complete_upload(
        attachment=attachment, actor=owner, checksum=CHECKSUM, expected_version=1
    )


def test_confidential_download_denied_without_permission(make_company):
    company, owner, _ = make_company("Acme", slug="acme-conf1")
    attachment = _confidential_attachment(company, owner)
    # 404, на 403 — мавҷудияти замимаи махфӣ ошкор намешавад.
    with pytest.raises(err.NotFound):
        services.issue_download_url(
            attachment=attachment, actor=owner, has_permission=lambda code: False
        )


def test_confidential_download_allowed_with_permission(make_company):
    company, owner, _ = make_company("Acme", slug="acme-conf2")
    attachment = _confidential_attachment(company, owner)
    url, _ = services.issue_download_url(
        attachment=attachment,
        actor=owner,
        has_permission=lambda code: code == services.CONFIDENTIAL_PERMISSION,
    )
    assert url


def test_confidential_rows_hidden_from_visible_queryset(make_company):
    """Бе иҷозат сатри махфӣ ТАМОМАН нест — на ниқоб."""
    company, owner, _ = make_company("Acme", slug="acme-conf3")
    public, _ = _request(company, owner)
    secret = _confidential_attachment(company, owner)
    visible = services.visible_attachments(company=company, can_view_confidential=False)
    ids = {row.pk for row in visible}
    assert public.pk in ids
    assert secret.pk not in ids


def test_confidential_rows_visible_with_permission(make_company):
    company, owner, _ = make_company("Acme", slug="acme-conf4")
    secret = _confidential_attachment(company, owner)
    visible = services.visible_attachments(company=company, can_view_confidential=True)
    assert secret.pk in {row.pk for row in visible}


# --- бойгонӣ / барқарор --------------------------------------------------------
def _ready_attachment(company, owner, **overrides):
    attachment, _ = _request(company, owner, **overrides)
    return services.complete_upload(
        attachment=attachment, actor=owner, checksum=CHECKSUM, expected_version=1
    )


def test_archive_sets_marker_and_bumps_version(make_company):
    company, owner, _ = make_company("Acme", slug="acme-arch1")
    attachment = _ready_attachment(company, owner)
    archived = services.archive_attachment(
        attachment=attachment, actor=owner, expected_version=2, reason="кӯҳна"
    )
    assert archived.archived_at is not None
    assert archived.row_version == 3
    assert AuditEvent.objects.filter(
        company=company, action="crm_attachment.archived", entity_id=str(attachment.pk)
    ).exists()


def test_archived_download_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-arch2")
    attachment = _ready_attachment(company, owner)
    services.archive_attachment(attachment=attachment, actor=owner, expected_version=2)
    attachment.refresh_from_db()
    with pytest.raises(err.Conflict) as exc_info:
        services.issue_download_url(
            attachment=attachment, actor=owner, has_permission=lambda code: True
        )
    assert exc_info.value.details["reason"] == "archived"


def test_archive_twice_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-arch3")
    attachment = _ready_attachment(company, owner)
    services.archive_attachment(attachment=attachment, actor=owner, expected_version=2)
    attachment.refresh_from_db()
    with pytest.raises(err.Conflict):
        services.archive_attachment(attachment=attachment, actor=owner, expected_version=3)


def test_restore_reopens_download(make_company):
    company, owner, _ = make_company("Acme", slug="acme-rest1")
    attachment = _ready_attachment(company, owner)
    services.archive_attachment(attachment=attachment, actor=owner, expected_version=2)
    attachment.refresh_from_db()
    restored = services.restore_attachment(attachment=attachment, actor=owner, expected_version=3)
    assert restored.archived_at is None
    url, _ = services.issue_download_url(
        attachment=restored, actor=owner, has_permission=lambda code: True
    )
    assert url
    assert AuditEvent.objects.filter(
        company=company, action="crm_attachment.restored", entity_id=str(attachment.pk)
    ).exists()


def test_restore_not_archived_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-rest2")
    attachment = _ready_attachment(company, owner)
    with pytest.raises(err.Conflict):
        services.restore_attachment(attachment=attachment, actor=owner, expected_version=2)


def test_archive_stale_version_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-arch4")
    attachment = _ready_attachment(company, owner)
    with pytest.raises(err.StaleVersion):
        services.archive_attachment(attachment=attachment, actor=owner, expected_version=1)


def test_visible_queryset_hides_archived_by_default(make_company):
    company, owner, _ = make_company("Acme", slug="acme-arch5")
    attachment = _ready_attachment(company, owner)
    services.archive_attachment(attachment=attachment, actor=owner, expected_version=2)
    default = services.visible_attachments(company=company, can_view_confidential=True)
    assert attachment.pk not in {row.pk for row in default}
    included = services.visible_attachments(
        company=company, can_view_confidential=True, include_archived=True
    )
    assert attachment.pk in {row.pk for row in included}


# --- тозакунии боркуниҳои ятим -------------------------------------------------
def _make_old(attachment, *, hours=None):
    """created_at-и назоратшаванда — сатрро аз TTL кӯҳнатар мекунад."""
    hours = hours or (settings.CRM_ATTACHMENT_PENDING_TTL_HOURS + 1)
    CRMAttachment.all_objects.filter(pk=attachment.pk).update(
        created_at=timezone.now() - timedelta(hours=hours)
    )


def test_orphan_cleanup_deletes_only_old_pending(make_company):
    company, owner, _ = make_company("Acme", slug="acme-orph1")
    old_pending, _ = _request(company, owner)
    _make_old(old_pending)
    fresh_pending, _ = _request(company, owner)
    old_ready = _ready_attachment(company, owner)
    _make_old(old_ready)

    result = cleanup_orphan_uploads()
    assert result["deleted"] == 1

    # Сатри кӯҳнаи pending бо файлаш нест шуд (soft) ...
    old_pending.refresh_from_db()
    assert old_pending.deleted_at is not None
    old_pending.file.refresh_from_db()
    assert old_pending.file.status == FileObject.Status.DELETED
    # ... вале сатри нав ва сатри анҷомёфта даст нахӯрданд.
    fresh_pending.refresh_from_db()
    assert fresh_pending.deleted_at is None
    old_ready.refresh_from_db()
    assert old_ready.deleted_at is None
    old_ready.file.refresh_from_db()
    assert old_ready.file.status == FileObject.Status.READY
    assert AuditEvent.objects.filter(
        company=company, action="crm_attachment.orphan_cleaned", entity_id=str(old_pending.pk)
    ).exists()


def test_orphan_cleanup_second_run_is_noop(make_company):
    company, owner, _ = make_company("Acme", slug="acme-orph2")
    old_pending, _ = _request(company, owner)
    _make_old(old_pending)
    assert cleanup_orphan_uploads()["deleted"] == 1
    second = cleanup_orphan_uploads()
    assert second["deleted"] == 0
    assert second["scanned"] == 0


def test_orphan_cleanup_respects_batch_size(make_company):
    company, owner, _ = make_company("Acme", slug="acme-orph3")
    for _index in range(3):
        attachment, _ = _request(company, owner)
        _make_old(attachment)
    assert cleanup_orphan_uploads(batch_size=2)["deleted"] == 2
    assert cleanup_orphan_uploads(batch_size=2)["deleted"] == 1


def test_orphan_cleanup_ttl_setting_respected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-orph4")
    attachment, _ = _request(company, owner)
    # 2 соат кӯҳна: бо TTL-и пешфарз (24с) намезад, бо TTL=1с мезанад.
    _make_old(attachment, hours=2)
    assert cleanup_orphan_uploads()["deleted"] == 0
    with override_settings(CRM_ATTACHMENT_PENDING_TTL_HOURS=1):
        assert cleanup_orphan_uploads()["deleted"] == 1


def test_beat_schedule_contains_orphan_cleanup():
    entry = settings.CELERY_BEAT_SCHEDULE["crm-attachments-cleanup-orphans"]
    assert entry["task"] == "apps.crm.tasks.cleanup_orphan_uploads"
    assert entry["options"]["queue"] == "maintenance"


# --- ҷудокунии tenant ----------------------------------------------------------
def test_company_a_does_not_see_company_b_attachments(make_company):
    """Ҳаммонанди 404-и API: сатри ширкати дигар дар queryset умуман нест."""
    company_a, _, _ = make_company("Alpha", slug="alpha-iso")
    company_b, owner_b, _ = make_company("Beta", slug="beta-iso")
    foreign = _ready_attachment(company_b, owner_b)
    visible = services.visible_attachments(
        company=company_a, can_view_confidential=True, include_archived=True
    )
    assert foreign.pk not in {row.pk for row in visible}
    assert visible.count() == 0


# --- ифшо нашудани роҳи хом ----------------------------------------------------
def test_serializer_never_exposes_raw_storage_metadata(make_company):
    company, owner, _ = make_company("Acme", slug="acme-leak1")
    attachment = _ready_attachment(company, owner)
    data = CRMAttachmentSerializer(attachment).data
    for banned in ("object_key", "bucket", "checksum"):
        assert banned not in data
    # Худи қимати калиди объект низ дар ҳеҷ майдон нест.
    assert attachment.file.object_key not in json.dumps(dict(data), default=str)
    assert data["original_filename"] == "doc.pdf"
    assert data["file_status"] == FileObject.Status.READY


def test_download_audit_has_no_raw_object_key(make_company):
    company, owner, _ = make_company("Acme", slug="acme-leak2")
    attachment = _ready_attachment(company, owner)
    services.issue_download_url(
        attachment=attachment, actor=owner, has_permission=lambda code: True
    )
    events = AuditEvent.objects.filter(
        company=company,
        action__in=["crm_attachment.downloaded", "file.downloaded"],
    )
    assert events.count() == 2
    for event in events:
        blob = json.dumps(
            {
                "metadata": event.metadata,
                "label": event.entity_label,
                "new": event.new_values,
                "old": event.old_values,
            },
            default=str,
        )
        assert attachment.file.object_key not in blob


def test_request_upload_writes_audit_chain(make_company):
    company, owner, _ = make_company("Acme", slug="acme-audit1")
    attachment, _ = _request(company, owner)
    assert AuditEvent.objects.filter(
        company=company, action="crm_attachment.upload_requested", entity_id=str(attachment.pk)
    ).exists()
    assert AuditEvent.objects.filter(company=company, action="file.upload_initiated").exists()


def test_complete_upload_writes_audit(make_company):
    company, owner, _ = make_company("Acme", slug="acme-audit2")
    attachment, _ = _request(company, owner)
    services.complete_upload(
        attachment=attachment, actor=owner, checksum=CHECKSUM, expected_version=1
    )
    assert AuditEvent.objects.filter(
        company=company, action="crm_attachment.upload_completed", entity_id=str(attachment.pk)
    ).exists()
    assert AuditEvent.objects.filter(company=company, action="file.upload_completed").exists()


# --- ҳудуди дархостҳо барои рӯйхат ---------------------------------------------
def test_list_serialization_has_no_n_plus_one(make_company, django_assert_num_queries):
    """Queryset-и view бо ``select_related`` аст — 1 дархост барои тамоми рӯйхат."""
    company, owner, _ = make_company("Acme", slug="acme-nplus1")
    contact = _contact(company)
    for _index in range(5):
        services.request_upload(
            company=company,
            actor=owner,
            entity_kwargs={"contact": contact},
            attachment_type=CRMAttachmentType.CUSTOMER_DOCUMENT,
            filename="doc.pdf",
            content_type="application/pdf",
            size=1024,
        )
    queryset = services.visible_attachments(
        company=company, can_view_confidential=True, include_archived=True
    )
    with django_assert_num_queries(1):
        rows = CRMAttachmentSerializer(queryset, many=True).data
        assert len(rows) == 5


# --- иҷозатҳо -------------------------------------------------------------------
def test_attachment_permission_codes_registered():
    from apps.permissions.constants import ALL_CODES

    for code in (
        "crm_attachment.view",
        "crm_attachment.upload",
        "crm_attachment.download",
        "crm_attachment.archive",
        "crm_attachment.delete",
        "crm_attachment.view_confidential",
    ):
        assert code in ALL_CODES, code


def test_role_templates_grant_attachment_codes_by_tier():
    from apps.permissions.constants import ROLE_TEMPLATES

    agent = set(ROLE_TEMPLATES["sales_agent"][1])
    manager = set(ROLE_TEMPLATES["sales_manager"][1])
    director = set(ROLE_TEMPLATES["director"][1])
    # Агент: дидан, боркунӣ, боркашӣ — вале на бойгонӣ, на ҳазф, на махфӣ.
    assert {"crm_attachment.view", "crm_attachment.upload", "crm_attachment.download"} <= agent
    assert "crm_attachment.archive" not in agent
    assert "crm_attachment.delete" not in agent
    assert "crm_attachment.view_confidential" not in agent
    # Идоракунанда: + бойгонӣ; ҳазф ва махфӣ то ҳол не.
    assert "crm_attachment.archive" in manager
    assert "crm_attachment.delete" not in manager
    # Зинаи FULL (director): ҳама, аз ҷумла махфӣ.
    assert {"crm_attachment.delete", "crm_attachment.view_confidential"} <= director


def test_invalid_attachment_type_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme-type")
    with pytest.raises(err.ValidationError):
        _request(company, owner, attachment_type="nonexistent_type")


def test_title_and_note_are_persisted_and_truncated(make_company):
    company, owner, _ = make_company("Acme", slug="acme-meta")
    attachment, _ = _request(company, owner, title="Т" * 300, note="Э" * 600)
    assert len(attachment.title) == 255
    assert len(attachment.note) == 512


def test_model_is_tenant_owned_and_soft_deletable(make_company):
    company, owner, _ = make_company("Acme", slug="acme-model")
    attachment = _ready_attachment(company, owner)
    assert CRMAttachment.objects.for_company(company).count() == 1
    attachment.soft_delete(by=owner)
    assert CRMAttachment.objects.for_company(company).count() == 0
    assert CRMAttachment.all_objects.for_company(company).count() == 1


# --- васли ВОҚЕИИ router (қабати HTTP) ---------------------------------------
# Ин тестҳо маҳз дастрасии endpoint-ро дар URLconf-и лоиҳа месанҷанд. Бе онҳо
# баровардани `*attachment_urls` аз `apps/crm/urls.py` ҳеҷ тестро намеафтонд —
# ҳамон камбудие, ки як бор бо showings рух дода буд.
API = "/api/v1/crm/attachments/"


def _api_env(make_company, auth_client, slug):
    company, owner, _membership = make_company(f"API {slug}", slug=slug)
    return company, owner, auth_client(owner, company)


def test_api_request_upload_and_complete(make_company, auth_client):
    """Ҷараёни пурраи HTTP: request-upload -> complete -> download-url."""
    company, owner, client = _api_env(make_company, auth_client, "api-flow")
    contact = _contact(company)

    resp = client.post(
        API + "request-upload/",
        {
            "contact": str(contact.id),
            "attachment_type": "photo",
            "filename": "rasm.jpg",
            "content_type": "image/jpeg",
            "size": 1024,
        },
        format="json",
    )
    assert resp.status_code == 201, resp.content
    body = resp.json()
    attachment_id = body["attachment"]["id"]
    # Роҳи хоми MinIO дар қисми attachment набарояд (дар `upload` presign
    # ҳатмист — клиент бе он ҷои боркуниро намедонад).
    assert "object_key" not in str(body["attachment"])

    resp = client.post(
        f"{API}{attachment_id}/complete/",
        {"checksum": CHECKSUM, "expected_version": body["attachment"]["row_version"]},
        format="json",
    )
    assert resp.status_code == 200, resp.content

    resp = client.post(f"{API}{attachment_id}/download-url/", {}, format="json")
    assert resp.status_code == 200, resp.content
    assert "url" in resp.json()


def test_api_cross_tenant_attachment_is_404(make_company, auth_client):
    """Замимаи ширкати дигар тавассути API 404 мегирад, на 403."""
    company_a, owner_a, client_a = _api_env(make_company, auth_client, "api-xt-a")
    contact_a = _contact(company_a)
    attachment, _presign = services.request_upload(
        company=company_a,
        actor=owner_a,
        entity_kwargs={"contact": contact_a},
        attachment_type="photo",
        filename="a.jpg",
        content_type="image/jpeg",
        size=100,
    )

    _company_b, _owner_b, client_b = _api_env(make_company, auth_client, "api-xt-b")
    resp = client_b.get(f"{API}{attachment.id}/")
    assert resp.status_code == 404, resp.content


def test_api_delete_is_not_allowed(make_company, auth_client):
    """DELETE баста аст — танҳо archive-и мулоим."""
    company, owner, client = _api_env(make_company, auth_client, "api-del")
    contact = _contact(company)
    attachment, _presign = services.request_upload(
        company=company,
        actor=owner,
        entity_kwargs={"contact": contact},
        attachment_type="photo",
        filename="b.jpg",
        content_type="image/jpeg",
        size=100,
    )
    resp = client.delete(f"{API}{attachment.id}/")
    assert resp.status_code == 405
