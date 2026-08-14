"""Феҳристи кормандон (Phase 8.1 — Workers & People Directory).

*** ЧАРО ``user`` FK АСТ, НА OneToOne ***

Корманде, ки аз кор рафта, баъд аз нав кироя мешавад, профили НАВ мегирад;
профили кӯҳна soft-delete шуда таърихи худро нигоҳ медорад. OneToOne ин
сенарияро мебаст. Кафолати «як worker-и зинда ба як user» constraint-и
шартии ``uq_worker_company_user_alive`` медиҳад (шарти ``deleted_at``).

*** PII ***

``personal_phone`` / ``personal_email`` / ``date_of_birth`` ва ТАМОМИ
майдонҳои ``WorkerAddress`` / ``WorkerEmergencyContact`` маълумоти шахсианд:
дар serializer-и оддӣ маск мешаванд (ниг. ``serializers_worker``), дар audit
танҳо номи майдон меравад, на қимат, ва ``__str__``-и ҳеҷ модел PII надорад
— маҳз ҳамин сатр ба ``entity_label``-и audit ва ба log-ҳо меравад.

*** worker_number ***

Autogen ``WRK-000001`` бо ҳисобкунаки худии tenant-scoped (услуби
``supplier_code``-и procurement — scan-и max+1 зери ``select_for_update``,
ниг. ``services_worker.next_worker_number``). Пас аз сохтан IMMUTABLE:
``save()`` иваз кардани онро рад мекунад.

ДИҚҚАТ: ``primary_trade`` ҚАСДАН ин ҷо нест — онро мавҷи 8.2 бо модели
``Trade`` якҷоя меорад, то мигратсияи 0001 ба модели ҳанӯз мавҷуднабуда
такя накунад.
"""

from __future__ import annotations

from django.db import models

from apps.common import exceptions as err
from apps.common.domain import InventoryModel

__all__ = [
    "WorkerAddress",
    "WorkerEmergencyContact",
    "WorkerProfile",
]


class WorkerProfile(InventoryModel):
    """Профили корманд — решаи агрегати феҳристи одамон."""

    class EmploymentType(models.TextChoices):
        EMPLOYEE = "employee", "Employee"
        TEMPORARY_WORKER = "temporary_worker", "Temporary worker"
        CONTRACT_WORKER = "contract_worker", "Contract worker"
        SUBCONTRACTOR_WORKER = "subcontractor_worker", "Subcontractor worker"
        CONSULTANT = "consultant", "Consultant"
        INTERN = "intern", "Intern"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ACTIVE = "active", "Active"
        ON_LEAVE = "on_leave", "On leave"
        SUSPENDED = "suspended", "Suspended"
        INACTIVE = "inactive", "Inactive"
        TERMINATED = "terminated", "Terminated"
        ARCHIVED = "archived", "Archived"

    class Gender(models.TextChoices):
        MALE = "male", "Male"
        FEMALE = "female", "Female"
        UNSPECIFIED = "unspecified", "Unspecified"

    #: Пайванди ихтиёрӣ ба аккаунти воридшаванда; ниг. шарҳи модул.
    user = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="worker_profiles",
    )
    worker_number = models.CharField(max_length=32)
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    middle_name = models.CharField(max_length=150, blank=True, default="")
    #: Агар холӣ монад, ``save()`` онро аз ном/насаб месозад.
    display_name = models.CharField(max_length=255, blank=True, default="")
    photo = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    work_phone = models.CharField(max_length=32, blank=True, default="")
    personal_phone = models.CharField(max_length=32, blank=True, default="")  # PII
    work_email = models.EmailField(blank=True, default="")
    personal_email = models.EmailField(blank=True, default="")  # PII
    date_of_birth = models.DateField(null=True, blank=True)  # PII
    gender = models.CharField(max_length=20, choices=Gender.choices, default=Gender.UNSPECIFIED)
    employment_type = models.CharField(
        max_length=30, choices=EmploymentType.choices, default=EmploymentType.EMPLOYEE
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    hire_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    primary_branch = models.ForeignKey(
        "companies.Branch",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="workers",
    )
    #: Касби асосӣ — мавҷи 8.2 овардааст (ниг. шарҳи модул).
    primary_trade = models.ForeignKey(
        "workforce.Trade",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="primary_workers",
    )
    notes = models.TextField(blank=True, default="")

    #: ``worker_number``-и аз база хондашуда — барои санҷиши тағйирнопазирӣ.
    _loaded_worker_number: str | None = None

    class Meta:
        db_table = "workforce_worker"
        ordering = ["worker_number"]
        constraints = [
            # Рақам ҳеҷ гоҳ такроран бахшида намешавад — шарти deleted надорад
            # (ҳамон мантиқи uq_supplier_company_code).
            models.UniqueConstraint(
                fields=["company", "worker_number"],
                name="uq_worker_company_number",
            ),
            # Як user -> як профили ЗИНДА дар доираи ширкат.
            models.UniqueConstraint(
                fields=["company", "user"],
                condition=models.Q(deleted_at__isnull=True, user__isnull=False),
                name="uq_worker_company_user_alive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "employment_type"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/workforce/employees/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            models.Index(fields=["company", "updated_at"], name="idx_worker_company_updated"),
        ]

    def __str__(self) -> str:
        # Бе PII: рақам + display_name (ин сатр ба entity_label-и audit меравад).
        return f"{self.worker_number} {self.display_name}".strip()

    @classmethod
    def from_db(cls, db, field_names, values):
        instance = super().from_db(db, field_names, values)
        instance._loaded_worker_number = getattr(instance, "worker_number", None)
        return instance

    def save(self, *args, **kwargs) -> None:
        loaded = self._loaded_worker_number
        if not self._state.adding and loaded is not None and self.worker_number != loaded:
            raise err.ImmutableRecord(
                "worker_number пас аз сохтан тағйир намеёбад.",
                details={"worker_id": str(self.pk), "worker_number": loaded},
            )
        if not self.display_name:
            self.display_name = " ".join(
                part for part in (self.first_name, self.last_name) if part
            ).strip()
        super().save(*args, **kwargs)
        self._loaded_worker_number = self.worker_number


class WorkerAddress(InventoryModel):
    """Суроғаи корманд — ҲАМАИ майдонҳо PII, танҳо бо view_sensitive хонда мешавад."""

    worker = models.ForeignKey(WorkerProfile, on_delete=models.CASCADE, related_name="addresses")
    country = models.CharField(max_length=2, default="TJ")
    region = models.CharField(max_length=150, blank=True, default="")
    city = models.CharField(max_length=150, blank=True, default="")
    district = models.CharField(max_length=150, blank=True, default="")
    address_line = models.CharField(max_length=512, blank=True, default="")

    class Meta:
        db_table = "workforce_worker_address"
        ordering = ["-created_at"]
        verbose_name_plural = "Worker addresses"

    def __str__(self) -> str:
        # Бе PII — танҳо ID-ҳо.
        return f"address:{self.pk}"


class WorkerEmergencyContact(InventoryModel):
    """Шахси тамос дар ҳолати фавқулодда — PII."""

    worker = models.ForeignKey(
        WorkerProfile, on_delete=models.CASCADE, related_name="emergency_contacts"
    )
    name = models.CharField(max_length=255)
    relation = models.CharField(max_length=64, blank=True, default="")
    phone = models.CharField(max_length=32)

    class Meta:
        db_table = "workforce_worker_emergency_contact"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        # Бе PII — танҳо ID-ҳо.
        return f"emergency-contact:{self.pk}"
