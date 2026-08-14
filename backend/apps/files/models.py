"""FileObject — metadata for objects stored in S3/MinIO (or local dev storage).

Binary lives in object storage; only metadata lives here. The object key never
contains the original filename and is always tenant-prefixed
(companies/<company_uuid>/<category>/<uuid>) — 04-architecture/file-storage.md.

*** ДАВРАИ ҲАЁТ (W2-A) ***

    pending ──complete──> ready ──delete_file──> deleted + deleted_at
       │                                              │
       │ TTL гузашт ва ҳеҷ кас ишора намекунад        │ FILE_RETENTION_DAYS
       ▼                                              ▼
    cleanup_pending_uploads: САТР + БАЙТ мераванд   purge_deleted_files:
                                                    БАЙТ меравад, САТР мемонад
                                                    (``purged_at`` гузошта мешавад)

``QUARANTINED`` ҶОИ ОМОДАИ антивирус аст ва ҳоло ҲЕҶ ҶО гузошта намешавад —
дар лоиҳа сканери вирус нест. Онро дар оянда task-и скани анбор (пас аз
``complete_upload``) мегузошт; то он вақт ҳолат танҳо дар қарордоди API
мемонад. Провайдери қалбакӣ қасдан сохта НАШУД: сканери «ҳамеша тоза»
эътимоди бардурӯғ медиҳад ва бадтар аз набудани скан аст.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel


class FileObject(TenantOwnedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        UPLOADED = "uploaded", "Uploaded"
        READY = "ready", "Ready"
        QUARANTINED = "quarantined", "Quarantined"
        FAILED = "failed", "Failed"
        DELETED = "deleted", "Deleted"

    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    category = models.CharField(max_length=50, default="general")
    original_filename = models.CharField(max_length=255)
    object_key = models.CharField(max_length=512, unique=True)
    bucket = models.CharField(max_length=100)
    content_type = models.CharField(max_length=120)
    size = models.PositiveBigIntegerField(default=0)
    checksum = models.CharField(max_length=128, blank=True, default="")
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PENDING)
    is_private = models.BooleanField(default=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    #: Кай объекти анбор ВОҚЕАН нест карда шуд (``purge_deleted_files``).
    #:
    #: 【ЧАРО МАЙДОНИ ҶУДОГОНА, НА ҲОЛАТ】``deleted_at`` мегӯяд «корбар файлро
    #: нест кард», вале байтҳо метавонанд то ҳол дар анбор бошанд:
    #: ``delete_orphaned_object`` хатои анборро ФУРӮ МЕБАРАД ва ``"failed"``
    #: бармегардонад — байт беэътибор мемонад ва ҳеҷ кас дар ин бора намедонад.
    #: ``purged_at`` маҳз ин фарқро сабт мекунад ва дар айни ҳол калиди
    #: ИДЕМПОТЕНТИИ retention аст: сатри тамғазада дигар номзад нест, бинобар
    #: ин иҷрои такрорӣ ҳамон рӯйхатро абадӣ аз нав сканкунӣ намекунад.
    #: Сутуни nullable дар PostgreSQL танҳо метаданна аст (бе бознависии
    #: ҷадвал) — ниг. қарори ``row_version`` дар ҳисоботи W2-A.
    purged_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "files_file_object"
        indexes = [
            models.Index(fields=["company", "category", "status"]),
            # Номзадҳои ``cleanup_pending_uploads``: сканкунии пурраи ҷадвали
            # файлҳо дар ҳар соат қиматтарин пурсиши task мешуд.
            models.Index(fields=["status", "created_at"], name="ix_file_status_created"),
            # Номзадҳои ``purge_deleted_files``.
            models.Index(fields=["purged_at", "deleted_at"], name="ix_file_purge_pending"),
        ]

    def __str__(self) -> str:
        return f"{self.original_filename} ({self.status})"
