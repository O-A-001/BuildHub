"""Медиа ва ҳуҷҷатҳои Лоиҳа (Project) ва Бино (Building).

Ин моделҳо айнан сохтори ``UnitMedia`` / ``UnitDocument``-ро такрор мекунанд,
вале ба сатҳи болотари иерархия (Project ва Building) пайваст мешаванд:

    Company -> Project -> Building -> ... -> Unit

Ҳар сатр ба як ``files.FileObject`` такя мекунад (файли воқеӣ дар object
storage аст). FK ба файл ``PROTECT`` аст, то файли истифодашаванда тасодуфан
нест нашавад; FK ба волид (Project/Building) ``CASCADE`` аст, зеро замима бе
волид маъно надорад.

ЭЗОҲ: барои он ки Django ин моделҳоро бинад, модул бояд ҳангоми боркунии
app импорт шавад — сатри зерин ба охири ``apps/properties/models.py`` илова
мешавад::

    from .attachment_models import *  # noqa: E402,F403
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel

from .models import Building

__all__ = [
    "AttachmentDocType",
    "AttachmentMediaKind",
    "BuildingDocument",
    "BuildingMedia",
    "ProjectDocument",
    "ProjectMedia",
]


class AttachmentMediaKind(models.TextChoices):
    """Навъи медиа барои лоиҳа/бино."""

    COVER = "cover", "Cover"
    GALLERY = "gallery", "Gallery"
    RENDERING = "rendering", "Rendering"
    FLOOR_PLAN = "floor_plan", "Floor plan"
    MASTER_PLAN = "master_plan", "Master plan"
    CONSTRUCTION_PHOTO = "construction_photo", "Construction photo"
    VIDEO = "video", "Video"
    PANORAMA = "panorama", "Panorama"
    OTHER = "other", "Other"


class AttachmentDocType(models.TextChoices):
    """Навъи ҳуҷҷат барои лоиҳа/бино."""

    PROJECT_PLAN = "project_plan", "Project plan"
    BUILDING_PERMIT = "building_permit", "Building permit"
    CADASTRAL = "cadastral", "Cadastral"
    TECHNICAL_PASSPORT = "technical_passport", "Technical passport"
    FLOOR_PLAN = "floor_plan", "Floor plan"
    CONTRACT_TEMPLATE = "contract_template", "Contract template"
    SALES_BROCHURE = "sales_brochure", "Sales brochure"
    CERTIFICATE = "certificate", "Certificate"
    LEGAL = "legal", "Legal"
    OTHER = "other", "Other"


class _AttachmentBase(TenantOwnedModel):
    """Майдонҳои муштараки ҳамаи замимаҳо (файл + боркунанда)."""

    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    title = models.CharField(max_length=255, blank=True, default="")
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        abstract = True


class _MediaBase(_AttachmentBase):
    """Майдонҳои муштараки медиа (сурат/рендер/нақша/видео)."""

    kind = models.CharField(
        max_length=20, choices=AttachmentMediaKind.choices, default=AttachmentMediaKind.GALLERY
    )
    caption = models.CharField(max_length=512, blank=True, default="")
    #: Танҳо як сатри ``is_cover=True`` барои як волид нигоҳ дошта мешавад
    #: (view ҳангоми сохтан бародаронро хомӯш мекунад).
    is_cover = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        abstract = True


class _DocumentBase(_AttachmentBase):
    """Майдонҳои муштараки ҳуҷҷат."""

    doc_type = models.CharField(
        max_length=20, choices=AttachmentDocType.choices, default=AttachmentDocType.OTHER
    )
    #: Ҳуҷҷати махфӣ бе ``*.view_confidential`` умуман дида намешавад (404).
    is_confidential = models.BooleanField(default=False)

    class Meta:
        abstract = True


class ProjectMedia(_MediaBase):
    """Сурат/рендер/мастер-плани лоиҳа, ки ба як FileObject такя мекунад."""

    Kind = AttachmentMediaKind

    project = models.ForeignKey("projects.Project", on_delete=models.CASCADE, related_name="media")

    class Meta:
        db_table = "properties_project_media"
        ordering = ["project", "sort_order", "created_at"]
        indexes = [
            models.Index(fields=["company", "project"]),
            models.Index(fields=["project", "is_cover"]),
            models.Index(fields=["project", "kind"]),
        ]

    def __str__(self) -> str:
        return f"project-media:{self.kind}@{self.project_id}"


class ProjectDocument(_DocumentBase):
    """Ҳуҷҷати ба лоиҳа замимашуда (иҷозатнома, нақша, шартнома ва ғ.)."""

    DocType = AttachmentDocType

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="documents"
    )

    class Meta:
        db_table = "properties_project_document"
        ordering = ["project", "-created_at"]
        indexes = [
            models.Index(fields=["company", "project"]),
            models.Index(fields=["project", "doc_type"]),
            models.Index(fields=["company", "is_confidential"]),
        ]

    def __str__(self) -> str:
        return f"project-doc:{self.doc_type}@{self.project_id}"


class BuildingMedia(_MediaBase):
    """Сурат/рендер/нақшаи ошёнаи бино, ки ба як FileObject такя мекунад."""

    Kind = AttachmentMediaKind

    building = models.ForeignKey(Building, on_delete=models.CASCADE, related_name="media")

    class Meta:
        db_table = "properties_building_media"
        ordering = ["building", "sort_order", "created_at"]
        indexes = [
            models.Index(fields=["company", "building"]),
            models.Index(fields=["building", "is_cover"]),
            models.Index(fields=["building", "kind"]),
        ]

    def __str__(self) -> str:
        return f"building-media:{self.kind}@{self.building_id}"


class BuildingDocument(_DocumentBase):
    """Ҳуҷҷати ба бино замимашуда (паспорти техникӣ, кадастр ва ғ.)."""

    DocType = AttachmentDocType

    building = models.ForeignKey(Building, on_delete=models.CASCADE, related_name="documents")

    class Meta:
        db_table = "properties_building_document"
        ordering = ["building", "-created_at"]
        indexes = [
            models.Index(fields=["company", "building"]),
            models.Index(fields=["building", "doc_type"]),
            models.Index(fields=["company", "is_confidential"]),
        ]

    def __str__(self) -> str:
        return f"building-doc:{self.doc_type}@{self.building_id}"
