"""Кафолат ва дархостҳои кафолатӣ (Phase 9.8).

*** ЧАРО МУҲАРРИКИ ТАФСИРИ ҲУҚУҚӢ НЕСТ ***

Васваса ин буд: «мӯҳлати кафолатро аз қонун ҳисоб кунем» — навъи бино, санаи
қабули комиссия, банди шартнома, истиснои «фарсудашавии табиӣ». Ин рад шуд.
Қоидаи кафолат дар ҳар кишвар ва ҳар шартнома фарқ мекунад ва як татбиқи
нодуруст ҷавоби ҲУҚУҚИИ ғалат ба муштарӣ медиҳад, ки ширкат баъдан дар суд
ҷавобгар мешавад.

Бинобар ин модел содда ва ОШКОР аст: корманд давраи кафолатро бо санаи оғоз,
санаи анҷом ва матни шартҳо ДАСТӢ мегузорад. Система танҳо як кори механикӣ
мекунад — мегӯяд, ки санаи имрӯза дар ин фосила ҳаст ё не.

*** ЧАРО ДАРХОСТИ БАЪДИ МӮҲЛАТ РАД МЕШАВАД ***

Варианти дигар «қабул бо огоҳӣ» буд: дархостро сабт кунем ва дар он нависем,
ки кафолат гузаштааст. Он рад шуд, зеро огоҳии ҳамроҳи 201 ба муштарӣ
«қабул шуд» мегӯяд, вале ширкат ӯҳдадорӣ надорад — яъне мо интизориро
месозем, ки худамон иҷро карда наметавонем.

Ҳалли қабулшуда: рад бо коди РАВШАН ``WARRANTY_EXPIRED`` (422) ва дар
``details`` санаи анҷоми кафолат. UI онро ба «мӯҳлат гузашт — муроҷиати
пулакӣ кунед» табдил медиҳад ва муштарӣ метавонад ``CustomerRequest``-и
оддӣ созад. Роҳи қабули ОШКОР ҳамоно ҳаст: корманд аз мизи кории худ
дархост месозад (``services_warranty.create_request(..., allow_expired=True)``)
ва ин қарори БОШУУРИ ширкат мешавад, на рафтори пинҳонии система.

*** ЧАРО ДАРХОСТ ТАНҲО БАРОИ ОБЪЕКТИ СУПОРИДАШУДА ***

То супоридан объект дар дасти сохтмон аст ва ҳар камбудӣ нуқси ОДДИИ Phase 5
мебошад, на ҳолати кафолатӣ. Ду роҳи мувозӣ маънои ду ҳисоботи «чанд нуқс
дорем»-ро дошт.
"""

from __future__ import annotations

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models

from apps.common.domain import InventoryModel

from .models_customer import CustomerProfile
from .models_property import CustomerProperty

#: Псевдоними декоратори стандартии ``property`` — ниг. ``models_handover``.
python_property = property

__all__ = [
    "CLOSED_WARRANTY_STATUSES",
    "OPEN_WARRANTY_STATUSES",
    "WarrantyPeriod",
    "WarrantyRequest",
    "WarrantyRequestCategory",
    "WarrantyRequestEvidence",
    "WarrantyRequestStatus",
    "WarrantyStatusHistory",
    "WarrantyType",
]


class WarrantyType(models.TextChoices):
    """Навъи фарогирии кафолат.

    Луғати БАСТА: ҳисоботи «кадом навъи кафолат бештар даъво меорад» танҳо бо
    луғати баста маъно дорад.
    """

    STRUCTURE = "structure", "Structure"
    FINISHING = "finishing", "Finishing"
    ENGINEERING = "engineering", "Engineering systems"
    EQUIPMENT = "equipment", "Equipment"
    OTHER = "other", "Other"


class WarrantyRequestCategory(models.TextChoices):
    """Мавзӯи даъвои муштарӣ.

    Аз ``WarrantyType`` ҶУДОст: он фарогирии ҲУҚУҚист (кӣ ҷавобгар аст), ин
    бошад ТАСНИФОТи техникии масъала (чӣ шикастааст) ва маршрути таъиноти
    бригадаро месозад.
    """

    PLUMBING = "plumbing", "Plumbing"
    ELECTRICAL = "electrical", "Electrical"
    HEATING = "heating", "Heating / HVAC"
    WATERPROOFING = "waterproofing", "Waterproofing"
    FINISHING = "finishing", "Finishing"
    JOINERY = "joinery", "Windows and doors"
    FACADE = "facade", "Facade"
    STRUCTURAL = "structural", "Structural"
    EQUIPMENT = "equipment", "Equipment"
    OTHER = "other", "Other"


class WarrantyRequestStatus(models.TextChoices):
    """Ҳолати дархости кафолатӣ.

    ``accepted`` ва ``scheduled`` ҶУДОанд: якум «мо ӯҳдадорем» аст, дуюм «сана
    таъин шуд». Байни онҳо метавонад ҳафтаҳо гузарад ва маҳз ҳамин фосила
    сифати хидматро нишон медиҳад.
    """

    SUBMITTED = "submitted", "Submitted"
    UNDER_REVIEW = "under_review", "Under review"
    ACCEPTED = "accepted", "Accepted"
    REJECTED = "rejected", "Rejected"
    SCHEDULED = "scheduled", "Scheduled"
    IN_PROGRESS = "in_progress", "In progress"
    RESOLVED = "resolved", "Resolved"
    CLOSED = "closed", "Closed"


#: Ҳолатҳое, ки дархост ҳанӯз КОР талаб мекунад.
OPEN_WARRANTY_STATUSES: frozenset[str] = frozenset(
    {
        WarrantyRequestStatus.SUBMITTED,
        WarrantyRequestStatus.UNDER_REVIEW,
        WarrantyRequestStatus.ACCEPTED,
        WarrantyRequestStatus.SCHEDULED,
        WarrantyRequestStatus.IN_PROGRESS,
    }
)

#: Ҳолатҳои ХОТИМА.
CLOSED_WARRANTY_STATUSES: frozenset[str] = frozenset(
    {
        WarrantyRequestStatus.REJECTED,
        WarrantyRequestStatus.RESOLVED,
        WarrantyRequestStatus.CLOSED,
    }
)


class WarrantyPeriod(InventoryModel):
    """Давраи кафолат — ДАСТӢ гузошта мешавад (ниг. docstring-и модул).

    Се доираи имконпазир: як объекти муштарӣ (``property``), як квартира
    (``unit``) ё тамоми лоиҳа (``project``). Ҳадди ақал яке ҳатмист —
    кафолати «ба ҳеҷ чиз» маъно надорад.
    """

    Type = WarrantyType

    property = models.ForeignKey(
        CustomerProperty,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="warranty_periods",
    )
    unit = models.ForeignKey(
        "properties.Unit",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="warranty_periods",
    )
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="warranty_periods",
    )
    warranty_type = models.CharField(
        max_length=16, choices=WarrantyType.choices, default=WarrantyType.OTHER
    )
    starts_at = models.DateField()
    ends_at = models.DateField()
    #: Матни шартҳо — АЙНАН он чи дар шартнома навишта шудааст.
    terms = models.TextField(blank=True, default="")

    class Meta:
        db_table = "portal_warranty_period"
        ordering = ["-ends_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(property__isnull=False)
                | models.Q(unit__isnull=False)
                | models.Q(project__isnull=False),
                name="ck_warranty_period_scope_required",
            ),
            models.CheckConstraint(
                condition=models.Q(ends_at__gte=models.F("starts_at")),
                name="ck_warranty_period_dates",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "warranty_type"]),
            models.Index(fields=["company", "property"]),
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        return f"warranty-period:{self.warranty_type}:{self.ends_at.isoformat()}"


class WarrantyRequest(InventoryModel):
    """Даъвои кафолатии муштарӣ."""

    Category = WarrantyRequestCategory
    Status = WarrantyRequestStatus

    customer = models.ForeignKey(
        CustomerProfile, on_delete=models.CASCADE, related_name="warranty_requests"
    )
    #: ``PROTECT``: даъво ҳамеша ба объекти мушаххас баста аст.
    property = models.ForeignKey(
        CustomerProperty, on_delete=models.PROTECT, related_name="warranty_requests"
    )
    request_number = models.CharField(max_length=32)
    category = models.CharField(
        max_length=20,
        choices=WarrantyRequestCategory.choices,
        default=WarrantyRequestCategory.OTHER,
        db_index=True,
    )
    description = models.TextField(blank=True, default="")
    #: «Дар ошхона, зери раковина» — матни озоди муштарӣ, тозашуда.
    location_note = models.CharField(max_length=255, blank=True, default="")
    preferred_contact = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(
        max_length=16,
        choices=WarrantyRequestStatus.choices,
        default=WarrantyRequestStatus.SUBMITTED,
        db_index=True,
    )
    reject_reason = models.CharField(max_length=500, blank=True, default="")
    scheduled_at = models.DateTimeField(null=True, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    #: Нуқси ДОХИЛӢ (Phase 5), ки аз ин даъво сохта шуд. Муштарӣ мазмуни онро
    #: НАМЕБИНАД — ҳамон қоидаи ``HandoverDefect``.
    construction_defect = models.ForeignKey(
        "construction.ConstructionDefect",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="warranty_requests",
    )
    #: Давраи кафолат, ки дар лаҳзаи қабул амал мекард — далели «чаро қабул
    #: шуд». Агар корманд баъдан давраро таҳрир кунад, қарори кӯҳна ҳамоно
    #: асоснок мемонад.
    warranty_period = models.ForeignKey(
        WarrantyPeriod,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="requests",
    )
    #: Оё дархост БО ОГОҲӢ (баъди мӯҳлат, қарори ошкори корманд) сохта шуд.
    accepted_after_expiry = models.BooleanField(default=False)

    class Meta:
        db_table = "portal_warranty_request"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "request_number"],
                name="uq_warranty_request_number",
            ),
            models.CheckConstraint(
                condition=~models.Q(status=WarrantyRequestStatus.REJECTED)
                | ~models.Q(reject_reason=""),
                name="ck_warranty_request_reject_reason",
            ),
            models.CheckConstraint(
                condition=~models.Q(status=WarrantyRequestStatus.RESOLVED)
                | models.Q(resolved_at__isnull=False),
                name="ck_warranty_request_resolved_needs_at",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status", "-created_at"]),
            models.Index(fields=["customer", "status"]),
            models.Index(fields=["company", "property"]),
        ]

    @python_property
    def is_open(self) -> bool:
        return self.status in OPEN_WARRANTY_STATUSES and not self.is_deleted

    def __str__(self) -> str:
        # БЕ матни муаллиф.
        return self.request_number


class WarrantyRequestEvidence(InventoryModel):
    """Аксу ҳуҷҷати ҳамроҳи даъво.

    ``PROTECT``: далеле, ки корманд аллакай дидааст, бо нест кардани сатри
    ``FileObject`` ба пайванди шикаста табдил намеёбад.
    """

    request = models.ForeignKey(WarrantyRequest, on_delete=models.CASCADE, related_name="evidence")
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    caption = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "portal_warranty_request_evidence"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["request", "file"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_warranty_evidence_file",
            ),
        ]
        indexes = [models.Index(fields=["company", "request"])]

    def __str__(self) -> str:
        # БЕ ``object_key`` ва БЕ номи файл.
        return f"warranty-evidence:{self.request_id}:{self.pk}"


class WarrantyStatusHistory(InventoryModel):
    """Таърихи ҳолати даъво — APPEND-ONLY.

    Ҳамон қарордоди ``CustomerRequestStatusHistory``: гузариши ислоҳшуда
    гузариши ДУЮМ аст, на таҳрири якум. Ҳимоя дар сатҳи Python, то ҳатто коди
    дохилӣ тасодуфан таърихро тағйир надиҳад.
    """

    request = models.ForeignKey(
        WarrantyRequest, on_delete=models.CASCADE, related_name="status_history"
    )
    from_status = models.CharField(max_length=16, blank=True, default="")
    to_status = models.CharField(max_length=16, choices=WarrantyRequestStatus.choices)
    reason = models.CharField(max_length=255, blank=True, default="")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "portal_warranty_status_history"
        ordering = ["request", "created_at"]
        indexes = [models.Index(fields=["company", "request"])]

    def save(self, *args, **kwargs) -> None:
        if not self._state.adding:
            raise DjangoValidationError("Таърихи ҳолати кафолат тағйирнопазир аст.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):  # pragma: no cover — роҳи муҳофизатшуда
        raise DjangoValidationError("Таърихи ҳолати кафолат нест карда намешавад.")

    def __str__(self) -> str:
        return f"warranty-status:{self.request_id}:{self.to_status}"
