"""Замимаҳои CRM (``CRMAttachment``) — болои инфрасохтори МАВҶУДАИ файл.

Файли воқеӣ дар object storage аст ва бо ``files.FileObject`` ифода мешавад;
ин ҷадвал танҳо пайванди доменӣ месозад: «ин файл ба КАДОМ сабти CRM тааллуқ
дорад ва ЧӢ гуна ҳуҷҷат аст». Ҳеҷ системаи дуюми upload сохта намешавад —
боркунӣ/боркашӣ пурра аз ``apps.files.services`` мегузарад.

Қоидаҳои асосӣ:

* FK ба файл ``PROTECT`` аст — файли истифодашаванда тасодуфан нест намешавад;
* аз шаш пайванди имконпазир (contact, lead, opportunity, activity, showing,
  reservation) МАҲЗ ЯКТО пур мешавад — дар сатҳи база бо ``CheckConstraint``
  баста шудааст, на танҳо дар Python;
* ``reservation_id`` UUID-и БЕ FK аст: ``apps.reservations`` худ аз ``apps.crm``
  вобаста аст, бинобар ин FK-и муқобил вобастагии даврӣ месохт (ҳамон қарори
  ``CRMActivity.reservation_id``); мавҷудияти reservation дар қабати service
  санҷида мешавад;
* ``is_confidential`` бе иҷозати ``crm_attachment.view_confidential`` сатрро
  ТАМОМАН пинҳон мекунад (404, на ниқоб);
* ҳазфи API вуҷуд надорад — танҳо ``archived_at`` (бойгонии барқароршаванда).

ЭЗОҲ: барои он ки Django ин моделро бинад, модул бояд ҳангоми боркунии app
импорт шавад — сатри ``from .attachment_models import *`` дар охири
``apps/crm/models.py`` (ҳамон ҳиллаи ``apps/properties/models.py``).
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel, VersionedModel

from .models import CRMActivity, CRMContact, Lead, Opportunity, PropertyShowing

__all__ = [
    "ATTACHMENT_LINK_FIELDS",
    "CRMAttachment",
    "CRMAttachmentType",
]


class CRMAttachmentType(models.TextChoices):
    """Навъи замимаи CRM — барои ҳисобот ва қоидаҳои MIME."""

    IDENTITY_REFERENCE = "identity_reference", "Identity reference"
    CUSTOMER_DOCUMENT = "customer_document", "Customer document"
    APPLICATION = "application", "Application"
    PROPOSAL = "proposal", "Proposal"
    PRICE_OFFER = "price_offer", "Price offer"
    RESERVATION_FORM = "reservation_form", "Reservation form"
    PHOTO = "photo", "Photo"
    CALL_RECORDING_REFERENCE = "call_recording_reference", "Call recording reference"
    OTHER = "other", "Other"


#: Номи майдонҳои пайванд — маҳз ЯКЕ аз онҳо бояд пур бошад (на кам, на зиёд).
ATTACHMENT_LINK_FIELDS: tuple[str, ...] = (
    "contact",
    "lead",
    "opportunity",
    "activity",
    "showing",
    "reservation_id",
)


def _exactly_one_link() -> models.Q:
    """Шарти «маҳз як пайванд не-NULL» барои ``CheckConstraint``.

    OR-и шаш ҳолат: ҳар ҳолат як майдонро пур ва панҷи дигарро холӣ талаб
    мекунад. Ҳам PostgreSQL ҳам SQLite инро якхела иҷро мекунанд.
    """
    condition = models.Q()
    for target in ATTACHMENT_LINK_FIELDS:
        term = models.Q(**{f"{target}__isnull": False})
        for other in ATTACHMENT_LINK_FIELDS:
            if other != target:
                term &= models.Q(**{f"{other}__isnull": True})
        condition |= term
    return condition


class CRMAttachment(TenantOwnedModel, VersionedModel):
    """Замимаи CRM: файл + навъ + маҳз як пайванд ба сабти CRM.

    Метаданнҳои файл (ном, MIME, андоза, ҳолат) дар ``files.FileObject``
    мемонанд; ``object_key``/``bucket``/``checksum`` ба ҷавобҳои API ҲЕҶ ГОҲ
    намебароянд — боркашӣ танҳо тавассути URL-и имзошудаи кӯтоҳумр.
    """

    Type = CRMAttachmentType

    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    attachment_type = models.CharField(
        max_length=32, choices=CRMAttachmentType.choices, default=CRMAttachmentType.OTHER
    )
    #: Замимаи махфӣ бе ``crm_attachment.view_confidential`` умуман дида намешавад.
    is_confidential = models.BooleanField(default=False)
    title = models.CharField(max_length=255, blank=True, default="")
    note = models.CharField(max_length=512, blank=True, default="")

    # --- пайвандҳо: маҳз ЯКТО пур мешавад (ниг. constraint) ---
    contact = models.ForeignKey(
        CRMContact, null=True, blank=True, on_delete=models.CASCADE, related_name="attachments"
    )
    lead = models.ForeignKey(
        Lead, null=True, blank=True, on_delete=models.CASCADE, related_name="attachments"
    )
    opportunity = models.ForeignKey(
        Opportunity, null=True, blank=True, on_delete=models.CASCADE, related_name="attachments"
    )
    activity = models.ForeignKey(
        CRMActivity, null=True, blank=True, on_delete=models.CASCADE, related_name="attachments"
    )
    showing = models.ForeignKey(
        PropertyShowing, null=True, blank=True, on_delete=models.CASCADE, related_name="attachments"
    )
    #: Истиноди reservation бе FK — сарҳади app (ҳамон қарори ``CRMActivity``);
    #: мавҷудияти он дар ҳамон company дар қабати service санҷида мешавад.
    reservation_id = models.UUIDField(null=True, blank=True, db_index=True)

    archived_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "crm_attachment"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=_exactly_one_link(),
                name="ck_crm_attachment_exactly_one_link",
            )
        ]
        indexes = [
            models.Index(fields=["company", "contact"]),
            models.Index(fields=["company", "lead"]),
            models.Index(fields=["company", "opportunity"]),
            models.Index(fields=["company", "attachment_type"]),
        ]

    def __str__(self) -> str:
        return f"attachment:{self.attachment_type}:{self.id}"

    @property
    def is_archived(self) -> bool:
        return self.archived_at is not None

    @property
    def linked_entity(self) -> tuple[str, str]:
        """(навъи entity, ID) — барои калиди объект, audit ва ҷавобҳо."""
        for field in ATTACHMENT_LINK_FIELDS:
            value = getattr(self, field if field == "reservation_id" else f"{field}_id")
            if value is not None:
                kind = "reservation" if field == "reservation_id" else field
                return kind, str(value)
        return "", ""  # бо constraint имконнопазир; барои mypy/сафҳаи ҳимоя
