"""Модели риояи қонун: содироти маълумот ва дархости несткунии ҳисоб.

Ду ҷадвал дар ин ҷо зиндагӣ мекунад ва ҳарду ҳамон намунаи ``CRMExportJob``-ро
такрор мекунанд (``apps/crm/export_models.py``) — ҳеҷ меъмории нав ихтироъ
намешавад:

* ``DataExportJob`` — job-и содирот. Асинхронӣ, натиҷа ҳамчун ``FileObject``-и
  ХУСУСӢ бо ``expires_at``, боркашӣ танҳо бо URL-и имзошудаи кӯтоҳумр;
* ``AccountDeletionRequest`` — дархости несткунӣ бо давраи интизорӣ.

*** ЧАРО «НЕСТКУНӢ» ДАР АМАЛ АНОНИМИЗАТСИЯ АСТ ***

Дар BuildHub ҳазфи ВОҚЕИИ tenant вуҷуд надорад — ин на камбудӣ, балки қарори
сабтшуда аст (``apps/subscriptions/models_billing.py``: «Ҳазфи воқеии tenant
дар система вуҷуд надорад (soft delete), бинобар ин ҳуҷҷат гум намешавад»).
Се сабаби мустақил онро нигоҳ медорад:

1. **Ҳуҷҷати молиявӣ.** Ҳисобномаи обунаи BuildHub → ширкат ҳуҷҷати даромади
   МОст ва дар дафтари МО мемонад; ҳисобнома/пардохти дохилии ширкат бошад
   ҳуҷҷати андозии ХУДИ ӯст. Ҳазфи онҳо ҳам занҷири муҳосибиро мешиканад, ҳам
   қонунро.
2. **Журнали audit append-only аст.** ``AuditEvent.delete()`` истисно
   мепартояд ва ягона роҳи расмии тозакунӣ ``apps.audit.retention``-и
   мӯҳлатдор аст. Санади «кӣ, кай ва чиро нест кард» набояд якҷоя бо худи
   маълумот нест шавад.
3. **``PROTECT`` дар нимаи схема.** Ҳазфи каскадӣ ё сатрҳои бегонаро мекашид,
   ё дар нимаи роҳ бо ``ProtectedError`` меафтод ва базаро дар ҳолати нимкора
   мемонд.

Бинобар ин иҷрои дархост маънои зеринро дорад: **PII нест мешавад, сатри
молиявӣ/аудитӣ мемонад**. Ҳар ҷои қарордод (``effect``, serializer, паёми
хато) маҳз ҳаминро мегӯяд — ҳеҷ ваъдаи «маълумоти шумо пурра нест шуд».
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel, VersionedModel

__all__ = ["AccountDeletionRequest", "DataExportJob", "DeletionScope", "ExportScope"]


class ExportScope(models.TextChoices):
    """Доираи содирот — ду сарҳади тамоман ҷудо.

    ``COMPANY`` тамоми маълумоти tenant-ро мебарорад (иҷозати баланд, танҳо
    соҳиб/маъмур); ``USER`` бошад DSAR аст — танҳо маълумоти ШАХСИИ як корбар
    дар доираи ҳамин ширкат. Онҳо як майдон доранд, зеро давраи ҳаёт,
    нигоҳдорӣ ва тозакунии файл айнан якхела аст; фарқ танҳо дар реестри
    dataset-ҳо ва гейти иҷозат мебошад.
    """

    COMPANY = "company", "Company data export"
    USER = "user", "User personal data export (DSAR)"


class DeletionScope(models.TextChoices):
    """Доираи несткунӣ: тамоми ҳисоби ширкат ё ҳисоби як корбар."""

    COMPANY = "company", "Company account"
    USER = "user", "User account"


class DataExportJob(TenantOwnedModel, VersionedModel):
    """Job-и содироти маълумот — архиви ZIP бо CSV-и ҳар dataset + manifest.

    ``datasets`` натиҷаи ВОҚЕИи иҷроро нигоҳ медорад: барои ҳар dataset
    ``{"key", "rows", "total", "truncated"}``. Ин майдон қарордоди
    «шаффофият» аст — корбар бояд бидонад, ки дар архив маҳз чӣ ҳаст ва оё
    чизе бурида шуд. ``truncated`` такрори ҳамон маълумот дар шакли як
    парчам аст, то UI бе таҳлили JSON огоҳии намоён нишон диҳад.
    """

    class Status(models.TextChoices):
        """Давраи ҳаёти job — танҳо worker ва тозакунӣ онро пеш мебаранд."""

        PENDING = "pending", "Pending"
        PROCESSING = "processing", "Processing"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"
        EXPIRED = "expired", "Expired"

    scope = models.CharField(max_length=16, choices=ExportScope.choices)
    #: Соҳиби маълумот барои ``scope=user``; барои ``scope=company`` — NULL.
    #: ``SET_NULL``: ҳазфи корбар набояд таърихи содиротро бибарад.
    subject_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)

    #: Файли натиҷа — ХУСУСӢ, танҳо тавассути ``download-url`` бо имзо.
    #: ``PROTECT``: файли истифодашаванда тасодуфан ҳазфи сахт намешавад
    #: (нестшавӣ танҳо soft, тавассути ``files.services.delete_file``).
    result_file = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    #: Ҷамъи сатрҳои ҲАМАИ dataset-ҳо дар архив (бе сарлавҳа).
    row_count = models.PositiveIntegerField(default=0)
    #: Ҳисоботи dataset ба dataset — ниг. docstring-и синф.
    datasets = models.JSONField(default=list, blank=True)
    #: Ҳадди ақал як dataset ба ҳадди сатр расид ва бурида шуд.
    truncated = models.BooleanField(default=False)

    #: Баъди ин лаҳза download рад мешавад ва тозакунӣ файлро нест мекунад.
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Ёддошти кӯтоҳи УСТУВОРи хато (код, на ``str(exc)``) — ба клиент меравад.
    error_note = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "compliance_data_export_job"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "created_by", "created_at"]),
            models.Index(fields=["company", "expires_at"]),
        ]

    def __str__(self) -> str:
        return f"data-export:{self.scope}:{self.status}"


class AccountDeletionRequest(TenantOwnedModel, VersionedModel):
    """Дархости несткунии ҳисоб бо давраи интизорӣ.

    ``pending`` → (``cancelled`` | ``processing`` → ``completed``/``failed``).
    Дар ``pending`` то ``execute_after`` бекор кардан мумкин аст; пас аз оғози
    иҷро дигар не — қисми PII аллакай рафтааст ва «бекоркунӣ» ваъдаи дурӯғ
    мешуд.

    ``effect`` дар ҶАДВАЛ нигоҳ дошта мешавад, на танҳо дар ҳуҷҷат: агар рӯзе
    сиёсат тағйир ёбад, дархости КӮҲНА бояд нишон диҳад, ки маҳз бо кадом
    ваъда қабул шуда буд.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending (grace period)"
        CANCELLED = "cancelled", "Cancelled"
        PROCESSING = "processing", "Processing"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"

    class Effect(models.TextChoices):
        """Он чи ВОҚЕАН рӯй медиҳад — қарордоди ошкоро, на эвфемизм."""

        ANONYMIZE = "anonymize", "Personal data erased; financial/audit records retained"

    scope = models.CharField(max_length=16, choices=DeletionScope.choices)
    #: Соҳиби ҳисоб барои ``scope=user``; барои ``scope=company`` — NULL.
    subject_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    effect = models.CharField(max_length=16, choices=Effect.choices, default=Effect.ANONYMIZE)

    #: Пас аз ин лаҳза task-и даврӣ дархостро иҷро мекунад; то он — бекоршаванда.
    execute_after = models.DateTimeField(db_index=True)
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Сабаби дархост — матни ОЗОДи корбар. Ба журнал (log) ҳеҷ гоҳ намеравад.
    reason = models.CharField(max_length=500, blank=True, default="")

    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    completed_at = models.DateTimeField(null=True, blank=True)
    #: Ҳисоботи иҷро: ``{"<registry key>": <шумораи сатрҳои анонимшуда>}`` —
    #: далели он, ки чӣ воқеан даст хӯрд.
    result = models.JSONField(default=dict, blank=True)
    #: Ёддошти кӯтоҳи УСТУВОРи хато (код, на ``str(exc)``).
    error_note = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "compliance_account_deletion_request"
        ordering = ["-created_at"]
        constraints = [
            # Як ширкат наметавонад ду дархости КУШОДА дошта бошад: дуюмаш
            # ҳамон корро такрор мекард ва «кадомаш эътибор дорад?» саволи
            # беҷавоб мешуд. Барои ``scope=user`` калид бо корбар пурра мешавад
            # (``subject_user`` NULL аст, бинобар ин ду индекси ҷузъӣ).
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(
                    status__in=("pending", "processing"),
                    subject_user__isnull=True,
                    deleted_at__isnull=True,
                ),
                name="uq_deletion_open_company",
            ),
            models.UniqueConstraint(
                fields=["company", "subject_user"],
                condition=models.Q(
                    status__in=("pending", "processing"),
                    subject_user__isnull=False,
                    deleted_at__isnull=True,
                ),
                name="uq_deletion_open_user",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["status", "execute_after"]),
        ]

    def __str__(self) -> str:
        return f"deletion:{self.scope}:{self.status}"
