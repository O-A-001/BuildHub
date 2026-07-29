"""Модели воридоти оммавии CRM (contacts / leads) аз CSV/XLSX.

``CRMImportJob`` тамоми давраи ҳаёти як воридотро нигоҳ медорад:

1. ``uploaded`` — файл қабул ва хатти муҳофизҳо гузашт (андоза, шумораи сатр/
   сутун, XLSM/macro рад, zip-bomb); сатрҳои таҳлилшуда дар ``source_rows``
   нигоҳ дошта мешаванд, зеро абстраксияи storage-и мавҷуда хондани объектро
   аз сервер намедиҳад (танҳо presign) — ҳамон қарори ``properties.ImportJob``,
   ки ``row_results``-ро дар база мемонад.
2. ``validating`` -> ``ready`` — preview: 10 сатри аввал, таҳлили дубликат
   (аз рӯи телефон/email-и НОРМАЛИЗАТСИЯшуда) ва пешниҳоди mapping.
3. ``processing`` — Celery task сатрҳоро дар batch-ҳо коркард мекунад; ҳар
   batch atomic аст ва ``processed_rows`` checkpoint-и идемпотентист: retry-и
   task сатрҳои аллакай коркардшударо ТАКРОР намекунад.
4. ``completed`` / ``completed_with_errors`` / ``failed`` — хотима; сатрҳои
   ноком дар ``row_errors`` ва дар файли CSV-и ``errors_file`` сабт мешаванд.
5. ``cancelled`` (танҳо то оғози коркард) ва ``expired`` (job-и партофташуда,
   ки task-и даврӣ онро мепӯшад).

Пул ҳамеша ``Decimal`` (дар қабати service таҳлил мешавад); ҳамаи вақтҳо
timezone-aware.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel, VersionedModel


class CRMImportTarget(models.TextChoices):
    """Ҳадафи воридот — кадом субъекти CRM сохта мешавад."""

    CONTACTS = "contacts", "Contacts"
    LEADS = "leads", "Leads"


class CRMImportDuplicateStrategy(models.TextChoices):
    """Рафтор ҳангоми дучор шудан ба контакти АЛЛАКАЙ мавҷуда.

    ``create_duplicate``-и пешфарз ҚАСДАН вуҷуд надорад: воридоти оммавӣ
    набояд битавонад пойгоҳи муштариёнро бо нусхаҳо ифлос кунад — маҳз барои
    ҳамин ҳам ҷустуҷӯи дубликат ва ҳам constraint-и база бо шакли
    нормализатсияшуда кор мекунанд.
    """

    SKIP = "skip", "Skip"
    UPDATE_EXISTING = "update_existing", "Update existing"
    MERGE = "merge", "Merge"
    ERROR = "error", "Error"


class CRMImportJob(TenantOwnedModel, VersionedModel):
    """Як воридоти CSV/XLSX-и контактҳо ё lead-ҳо — бо ҳолат, checkpoint ва ҳисобот."""

    Target = CRMImportTarget
    DuplicateStrategy = CRMImportDuplicateStrategy

    class Status(models.TextChoices):
        UPLOADED = "uploaded", "Uploaded"
        VALIDATING = "validating", "Validating"
        READY = "ready", "Ready"
        PROCESSING = "processing", "Processing"
        COMPLETED = "completed", "Completed"
        COMPLETED_WITH_ERRORS = "completed_with_errors", "Completed with errors"
        FAILED = "failed", "Failed"
        CANCELLED = "cancelled", "Cancelled"
        EXPIRED = "expired", "Expired"

    target = models.CharField(max_length=16, choices=CRMImportTarget.choices)
    #: Файли аслии боркардашуда. ``PROTECT`` — то job зинда аст, файл ҳазфи
    #: сахт намешавад (ҳисобот бояд ба манбаи худ ишора карда тавонад).
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    status = models.CharField(max_length=32, choices=Status.choices, default=Status.UPLOADED)

    #: Mapping-и тасдиқшуда: ``{"columns": {сарлавҳа: майдон}, "overwrite": [майдон]}``.
    #: ``overwrite`` танҳо барои стратегияи ``update_existing`` маъно дорад —
    #: рӯйхати майдонҳое, ки ҳатто қимати ПУРи мавҷударо иваз мекунанд.
    column_mapping = models.JSONField(default=dict, blank=True)
    duplicate_strategy = models.CharField(
        max_length=20,
        choices=CRMImportDuplicateStrategy.choices,
        default=CRMImportDuplicateStrategy.SKIP,
    )

    # --- ҳисобкунакҳо (totals) ---
    total_rows = models.PositiveIntegerField(default=0)
    created = models.PositiveIntegerField(default=0)
    updated = models.PositiveIntegerField(default=0)
    skipped = models.PositiveIntegerField(default=0)
    failed = models.PositiveIntegerField(default=0)

    #: Preview: 10 сатри аввал, headers, пешниҳоди mapping ва таҳлили дубликат.
    preview = models.JSONField(default=dict, blank=True)
    #: Файли CSV бо сатрҳои ноком (row, field, message) — баъди хотима.
    errors_file = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    #: Пешравии коркард, 0..100 (бо CheckConstraint маҳкам).
    progress = models.PositiveSmallIntegerField(default=0)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Тавзеҳи кӯтоҳи нокомии умумӣ (на сатр-ба-сатр) — барои корбар.
    error_note = models.CharField(max_length=512, blank=True, default="")

    # --- ҳолати дохилӣ (дар API namoish намешавад) ---
    #: Сарлавҳаҳои файл бо тартиби аслӣ (lowercased).
    source_headers = models.JSONField(default=list, blank=True)
    #: Сатрҳои таҳлилшуда — манбаи коркард; storage хондани серверӣ надорад,
    #: бинобар ин маълумот маҳз ин ҷо зиндагӣ мекунад (ниг. docstring-и модул).
    source_rows = models.JSONField(default=list, blank=True)
    #: Checkpoint-и идемпотентӣ: то кадом индекси сатр коркард АНҶОМ ёфтааст.
    processed_rows = models.PositiveIntegerField(default=0)
    #: Хатоҳои сатр-ба-сатр: ``[{"row": N, "errors": {майдон: паём}}]``.
    row_errors = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = "crm_import_job"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(progress__gte=0) & models.Q(progress__lte=100),
                name="ck_crm_import_progress_range",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "target"]),
            models.Index(fields=["company", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"crm-import:{self.target}:{self.status}:{self.id}"
