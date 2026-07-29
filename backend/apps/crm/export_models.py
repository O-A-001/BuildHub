"""Модели ҷадвали содироти CRM (``CRMExportJob``).

Содирот ҳамеша ҲАМЧУН JOB иҷро мешавад, на ҳамчун ҷавоби synchronous:
рӯйхатҳои калон (даҳҳо ҳазор сатр) вақти зиёд мегиранд ва натиҷа бояд ҳамчун
файли ХУСУСӢ дар object storage монад, на дар response-и HTTP. Ҷараён:

1. ``POST /crm/exports/`` — сатри job бо ``status=pending`` сохта мешавад ва
   task-и Celery (``apps.crm.tasks_exports.run_export_job``, навбати ``files``)
   ба кор меафтад;
2. worker маълумотро мувофиқи иҷозатҳо ва филтрҳои ҲАМОН ЛАҲЗА ҷамъ карда,
   файлро тавассути қубури ягонаи ``files.FileObject`` нигоҳ медорад
   (``is_private=True`` — боркашӣ танҳо бо URL-и имзошудаи кӯтоҳумр);
3. ``POST /crm/exports/{id}/download-url/`` — имзои кӯтоҳумр; баъди
   ``expires_at`` дархост бо коди возеҳи ``export_expired`` (410) рад мешавад
   ва task-и даврии тозакунӣ файлро нест карда job-ро ``expired`` мекунад.

Метаданнҳои хом (``object_key``, ``bucket``, ``checksum``) ба ҳеҷ ҷавоб
намебароянд — ҳамон қоидаи ``CRMAttachment``.

ЭЗОҲ: барои он ки Django ин моделро бинад, модул бояд ҳангоми боркунии app
импорт шавад — сатри ``from .export_models import *`` дар охири
``apps/crm/models.py`` (ҳамон ҳиллаи ``attachment_models``).
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel, VersionedModel

__all__ = ["CRMExportJob"]


class CRMExportJob(TenantOwnedModel, VersionedModel):
    """Job-и содироти CRM: чӣ, бо кадом формат ва бо кадом филтрҳо.

    ``filters`` ҲАМОН калидҳои FilterSet-и рӯйхати домени дахлдорро мегирад
    (масалан ``{"status": "new"}`` барои ``target=leads``) — калиди номаълум
    ҳангоми сохтан рад мешавад, то хатои имло хомӯшона «ҳама сатрҳо»-ро содир
    накунад. Доираи маълумот (scope) дар ҶАДВАЛ нигоҳ дошта намешавад — он
    ҳангоми иҷро аз иҷозатҳои ҶОРИИ ``created_by`` ҳисоб мешавад, то иҷозати
    байни дархост ва иҷро бозпасгирифташуда риоя шавад.
    """

    class Target(models.TextChoices):
        """Кадом домени CRM содир мешавад."""

        CONTACTS = "contacts", "Contacts"
        LEADS = "leads", "Leads"
        OPPORTUNITIES = "opportunities", "Opportunities"
        ACTIVITIES = "activities", "Activities"
        SHOWINGS = "showings", "Showings"
        RESERVATIONS = "reservations", "Reservations"

    class Format(models.TextChoices):
        """Формати файли натиҷа."""

        CSV = "csv", "CSV"
        XLSX = "xlsx", "XLSX"

    class Status(models.TextChoices):
        """Давраи ҳаёти job — танҳо worker онро пеш мебарад."""

        PENDING = "pending", "Pending"
        PROCESSING = "processing", "Processing"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"
        EXPIRED = "expired", "Expired"

    target = models.CharField(max_length=20, choices=Target.choices)
    format = models.CharField(max_length=8, choices=Format.choices, default=Format.CSV)
    #: Филтрҳои рӯйхати домен (ҳамон калидҳои FilterSet-и ҳамон target).
    filters = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)

    #: Файли натиҷа — ХУСУСӢ, танҳо тавассути download-url бо имзо. ``PROTECT``:
    #: файли истифодашаванда тасодуфан ҳазфи сахт намешавад (нестшавӣ танҳо
    #: soft, тавассути ``files.services.delete_file`` дар task-и тозакунӣ).
    result_file = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    #: Шумораи сатрҳои маълумот дар файл (бе сарлавҳа).
    row_count = models.PositiveIntegerField(default=0)
    #: Баъди ин лаҳза download рад мешавад ва тозакунӣ файлро нест мекунад.
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Ёддошти кӯтоҳи УСТУВОРи хато (код, на ``str(exc)``) — ба клиент меравад.
    error_note = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "crm_export_job"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "created_by", "created_at"]),
            models.Index(fields=["company", "expires_at"]),
        ]

    def __str__(self) -> str:
        return f"export:{self.target}:{self.format}:{self.status}"
