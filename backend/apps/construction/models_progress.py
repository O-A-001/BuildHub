"""Моделҳои пешрафт, ченкунӣ ва далели сохтмон (Phase 5.5).

*** ЧАРО ДУ ҶАДВАЛИ ҶУДОГОНА: ЭЪЛОН ВА ЧЕНКУНӢ ***

Дар майдон ду навъи ҳақиқат вуҷуд дорад ва онҳо сифати гуногун доранд:

* ЭЪЛОН (``ProgressUpdate``) — прораб мегӯяд «девор 60% тайёр». Ин баҳо аст;
* ЧЕНКУНӢ (``ProgressMeasurement``) — «имрӯз 240 м³ бетон рехта шуд». Ин
  бо ҳуҷҷат ва бо воҳиди ченак сабтшаванда аст.

Агар ҳарду дар ЯК ҷадвал мебуданд, ҷамъбасти пешрафт маҷбур мешуд байни
«фоизи эълоншуда» ва «миқдори ченшуда» дар ҳар пурсиш интихоб кунад — ва ҳар
истеъмолкунанда ин интихобро худаш мекард. Ҳоло қоида ЯК ҷост
(``services_rollup.own_percent_of``): ҷои миқдори нақшавӣ ҳаст → ченкунӣ
ҳукмфармост, вагарна эълони охирини тасдиқшуда.

*** ЧАРО ЛЕДЖЕРИ БОЗГАРДОНӢ (REVERSAL), НА ТАҲРИР ***

Ченкунии тасдиқшуда ҳуҷҷати расмист: ба он ҳаҷми иҷрошуда, ҳисоббаробаркунии
пудратчӣ ва ҳисоботи мизоҷ такя мекунад. Таҳрири хомӯшонаи чунин сатр таърихро
аз нав менависад ва фарқияти «чӣ буд / чӣ шуд»-ро нест мекунад. Бинобар ин
``completed_quantity`` ҳамеша МУСБАТ аст (санҷиши база), ва ислоҳ бо сатри
НАВИ бозгардонӣ иҷро мешавад, ки ``increment``-и МАНФӢ дорад. Ҷамъи
``increment``-ҳо ҳамеша ҳолати ҷориро медиҳад — бе ҳеҷ филтри махсус.

*** ЧАРО ``task_id`` FK НЕСТ ***

``ConstructionTask`` ба мавҷи дигари ҳамин фаза тааллуқ дорад ва дар вақти
навиштани ин модул ҳанӯз вуҷуд надошт. FK-и сахт migration-и ин доменро ба
тартиби омодашавии мавҷи дигар мебаст. Ҳамон қарордоди
``ConstructionStatusHistory.entity_id`` (UUID бе FK) такрор мешавад — истиноди
мулоим бо санҷиши доираи лоиҳа дар қабати service.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel
from apps.common.models import TenantOwnedModel

#: Истинодҳо ба моделҳои муштарак ҳамчун САТР дода мешаванд, на бо import.
#: Сабаб: ``apps/construction/models.py`` барреле мешавад, ки ин модулро ворид
#: мекунад; import-и мутақобил вобаста ба ҶОИ он сатр дар баррел кор мекард ё
#: намекард. Бо истиноди сатрӣ тартиби import умуман аҳамият надорад.
WBS_NODE = "construction.WorkBreakdownNode"
LOCATION = "construction.ConstructionLocation"

#: Ҳадди болоии фоиз — ҳам барои санҷиши база ва ҳам барои clamp-и ҷамъбаст.
MAX_PERCENT = Decimal("100.00")
#: Аниқии ягонаи фоиз дар тамоми домен (2 рақами баъди вергул).
PERCENT_QUANT = Decimal("0.01")
#: Аниқии ягонаи миқдор. Чор рақам барои м³/тонна кофист ва аз хатои
#: ҷамъшавандаи ҳисоб эмин аст.
QUANTITY_QUANT = Decimal("0.0001")


class MeasurementUnit(models.TextChoices):
    """Воҳидҳои ченаки корҳои сохтмонӣ.

    Рӯйхати ПӮШИДА қасдан аст: воҳиди озоди матнӣ маънои онро дошт, ки «м3»,
    «м³» ва «куб» се воҳиди гуногун мешаванд ва ҷамъбасти миқдор дурӯғ медиҳад.
    """

    METER = "m", "Метр"
    SQUARE_METER = "m2", "Метри мураббаъ"
    CUBIC_METER = "m3", "Метри мукааб"
    KILOGRAM = "kg", "Килограмм"
    TON = "ton", "Тонна"
    PIECE = "piece", "Дона"
    SET = "set", "Комплект"
    LINEAR_METER = "lm", "Метри хаттӣ"
    HOUR = "hour", "Соат"
    SHIFT = "shift", "Баст"


class ProgressStatus(models.TextChoices):
    """Матритсаи ЯГОНАИ ҳолат барои эълон ва ченкунӣ.

    Ҳарду объект ҳамон роҳи ҳаётро мегузаранд (сабт → пешниҳод → тасдиқ), ва ду
    рӯйхати алоҳида фақат имкони фарқ кардани онҳоро медод — масалан, ``approve``
    барои яке кор мекард ва барои дигаре не.
    """

    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    #: Сатри тасдиқшуда бо сатри бозгардонӣ ботил карда шуд.
    REVERSED = "reversed", "Reversed"


#: Ҳолатҳое, ки сатр воқеан ба ҶАМЪ таъсир мерасонад.
#:
#: ``REVERSED`` ҳатман ДОХИЛ мешавад ва ин нуқтаи асосии леджер аст: сатри
#: бозгардонидашуда «нест» намешавад — он бо сатри МАНФИИ ҷуфти худ ботил
#: мегардад. Агар онро аз ҷамъ мебаровардем, танҳо сатри манфӣ мемонд ва ҷамъ
#: ба ``-20`` мерасид, на ба сифр. Ҳарду сатр ҳамеша дар ЯК transaction сохта
#: ва навсозӣ мешаванд, бинобар ин ҷуфт ҳеҷ гоҳ нопурра намемонад.
#:
#: Ин ҷо, дар паҳлӯи худи enum, мемонад, то ҳам қабати service ва ҳам қабати
#: ҷамъбаст ЯК таърифро истифода баранд — ду нусхаи ин рӯйхат маҳз ҳамон
#: хатогии «-20 ба ҷои 0»-ро дар як ҷо ислоҳ ва дар ҷои дигар нигоҳ медошт.
EFFECTIVE_STATUSES: tuple[str, ...] = (ProgressStatus.APPROVED, ProgressStatus.REVERSED)


class ProgressMethod(models.TextChoices):
    """Аз куҷо фоизи ин эълон меояд."""

    #: Баҳои мустақими иҷрокунанда.
    PERCENT = "percent", "Declared percent"
    #: Аз ченкунии миқдор ҳисоб шудааст.
    QUANTITY = "quantity", "Derived from quantity"
    #: Танҳо 0 ё 100 — кор ё шуд, ё нашуд.
    MILESTONE = "milestone", "Milestone"


class ProgressUpdate(InventoryModel):
    """Як воқеаи эълони пешрафт барои гиреҳи WBS (ва ихтиёран вазифа).

    Сатр ҳодиса аст, на ҳолати ҷорӣ: ҳолати ҷорӣ эълони ОХИРИНИ тасдиқшуда
    мебошад. Бо ҳамин таърих пурра нигоҳ дошта мешавад ва «кӣ кай чӣ гуфт»
    ҷавоб дорад.
    """

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="progress_updates"
    )
    #: PROTECT: гиреҳи WBS бо таърихи пешрафт нест карда намешавад — он бойгонӣ
    #: мешавад. Вагарна ҳисоботи солонаи иҷро сатрҳояшро гум мекард.
    wbs_node = models.ForeignKey(
        WBS_NODE, on_delete=models.PROTECT, related_name="progress_updates"
    )
    #: Истиноди мулоим ба ``ConstructionTask`` — ниг. docstring-и модул.
    task_id = models.UUIDField(null=True, blank=True, db_index=True)
    #: Дар куҷо иҷро шуд. Ин ягона роҳи ҷамъбасти пешрафт аз рӯи БИНО аст:
    #: дарахти WBS ба лоиҳа баста аст, на ба бино (ниг. docstring-и
    #: ``apps/construction/models.py``).
    location = models.ForeignKey(
        LOCATION, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    method = models.CharField(
        max_length=20, choices=ProgressMethod.choices, default=ProgressMethod.PERCENT
    )
    percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    #: Фоизи амалкунанда ПЕШ аз ин эълон — то дельта баъдан аз нав ҳисоб нашавад
    #: (ва то ҳисоботи «дар як ҳафта чанд фоиз» як пурсиш бошад).
    previous_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    #: Дельтаи ИМЗОДОР: барои сатри бозгардонӣ манфӣ мешавад.
    delta_percent = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))

    note = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=20, choices=ProgressStatus.choices, default=ProgressStatus.DRAFT
    )

    reported_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    reported_at = models.DateTimeField(db_index=True)
    approved_at = models.DateTimeField(null=True, blank=True, db_index=True)

    #: Сатри бозгардонӣ ба эълони аслӣ ишора мекунад. PROTECT: занҷири ислоҳ
    #: набояд канда шавад.
    reversal_of = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="reversals"
    )

    class Meta:
        db_table = "construction_progress_update"
        ordering = ["-reported_at", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(percent__gte=0) & models.Q(percent__lte=100),
                name="ck_progress_update_percent_range",
            ),
            models.CheckConstraint(
                condition=models.Q(previous_percent__gte=0) & models.Q(previous_percent__lte=100),
                name="ck_progress_update_prev_range",
            ),
            models.CheckConstraint(
                condition=models.Q(delta_percent__gte=-100) & models.Q(delta_percent__lte=100),
                name="ck_progress_update_delta_range",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["wbs_node", "status", "-reported_at"]),
            models.Index(fields=["project", "-reported_at"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/construction/progress/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            # ``reported_at``-и боло инро иваз намекунад — тасдиқи баъдӣ танҳо
            # ``updated_at``-ро мехезонад ва мизоҷ бояд ҳамон сатрро дубора гирад.
            models.Index(fields=["company", "updated_at"], name="idx_progress_company_updated"),
        ]

    def __str__(self) -> str:
        return f"{self.wbs_node_id}:{self.percent}%"


class ProgressMeasurement(InventoryModel):
    """Леджери миқдори иҷрошуда — append-only бо бозгардонӣ.

    ``completed_quantity`` вуруди ХОМИ корбар аст ва ҳамеша мусбат; ``increment``
    таъсири ИМЗОДОРИ сатр аст (манфӣ танҳо дар сатри бозгардонӣ). Ҷамъи
    ``increment``-ҳои тасдиқшуда = миқдори воқеан иҷрошуда.
    """

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="progress_measurements"
    )
    wbs_node = models.ForeignKey(
        WBS_NODE, on_delete=models.PROTECT, related_name="progress_measurements"
    )
    task_id = models.UUIDField(null=True, blank=True, db_index=True)
    location = models.ForeignKey(
        LOCATION, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Эълоне, ки ин ченкунӣ онро асоснок мекунад (агар service онро сохта бошад).
    progress_update = models.ForeignKey(
        ProgressUpdate,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="measurements",
    )

    unit = models.CharField(max_length=10, choices=MeasurementUnit.choices)
    planned_quantity = models.DecimalField(max_digits=16, decimal_places=4)
    #: Вуруди корбар — ҳамеша мусбат (ниг. docstring-и модул).
    completed_quantity = models.DecimalField(max_digits=16, decimal_places=4)
    #: Ҷамъи тасдиқшуда ПЕШ аз ин сатр.
    previous_quantity = models.DecimalField(max_digits=16, decimal_places=4, default=Decimal("0"))
    #: Таъсири имзодори ин сатр: ``+completed_quantity`` ё манфӣ дар бозгардонӣ.
    increment = models.DecimalField(max_digits=16, decimal_places=4)
    #: ``previous_quantity + increment`` — кэш барои он ки ҳисоботи як сатр
    #: ҷамъбасти тамоми леджерро талаб накунад.
    cumulative = models.DecimalField(max_digits=16, decimal_places=4)

    note = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=20, choices=ProgressStatus.choices, default=ProgressStatus.DRAFT
    )

    measured_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    measured_at = models.DateTimeField(db_index=True)
    approved_at = models.DateTimeField(null=True, blank=True, db_index=True)

    reversal_of = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="reversals"
    )
    #: Калиди идемпотентӣ: дастгоҳи майдон офлайн кор мекунад ва ҳамон
    #: ченкуниро баъди барқарорсозии алоқа такрор мефиристад.
    idempotency_key = models.CharField(max_length=128, blank=True, default="")

    class Meta:
        db_table = "construction_progress_measurement"
        ordering = ["-measured_at", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(planned_quantity__gte=0),
                name="ck_progress_meas_planned_nonneg",
            ),
            # Маҳз ин сатр «миқдори манфӣ манъ»-ро дар БАЗА мустаҳкам мекунад:
            # ҳатто миграцияи дастӣ ё скрипт наметавонад онро вайрон кунад.
            models.CheckConstraint(
                condition=models.Q(completed_quantity__gte=0),
                name="ck_progress_meas_completed_nonneg",
            ),
            models.CheckConstraint(
                condition=models.Q(previous_quantity__gte=0),
                name="ck_progress_meas_prev_nonneg",
            ),
            models.CheckConstraint(
                condition=models.Q(cumulative__gte=0),
                name="ck_progress_meas_cumulative_nonneg",
            ),
            # Идемпотентӣ дар доираи ГИРЕҲ: ҳамон калид барои ду гиреҳи гуногун
            # ду ченкунии мустақил аст, на такрор.
            models.UniqueConstraint(
                fields=["company", "wbs_node", "idempotency_key"],
                condition=models.Q(deleted_at__isnull=True) & ~models.Q(idempotency_key=""),
                name="uq_progress_meas_idem_key",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["wbs_node", "status", "-measured_at"]),
            models.Index(fields=["project", "-measured_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.wbs_node_id}:{self.increment}{self.unit}"


class ProgressEvidence(InventoryModel):
    """Далели пешрафт — акс/ҳуҷҷат бо истиноди ҳатмии PRIVATE.

    Далел ё ба эълон, ё ба ченкунӣ баста мешавад — МАҲЗ ба яке. Ҳамон намунаи
    ``ck_location_kind_target``: бе ин маҳдудият сатри «ба ҳеҷ чиз набаста» ё
    «ба ҳарду баста» имконпазир буд ва ҳар истеъмолкунанда мебоист худаш
    интихоб мекард, ки кадомаш ҳақиқат аст.
    """

    class Kind(models.TextChoices):
        PHOTO = "photo", "Photo"
        DOCUMENT = "document", "Document"
        MEASUREMENT_SHEET = "measurement_sheet", "Measurement sheet"
        OTHER = "other", "Other"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="progress_evidence"
    )
    progress_update = models.ForeignKey(
        ProgressUpdate, null=True, blank=True, on_delete=models.CASCADE, related_name="evidence"
    )
    measurement = models.ForeignKey(
        ProgressMeasurement,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="evidence",
    )
    #: PROTECT: файли далел бо ҳазфи оддии сатри файл нест намешавад — далел
    #: пас аз тасдиқи ҳаҷм ҳуҷҷати молиявист.
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    kind = models.CharField(max_length=24, choices=Kind.choices, default=Kind.PHOTO)
    caption = models.CharField(max_length=255, blank=True, default="")
    #: Кай СУРАТ гирифта шуд (на кай бор карда шуд) — барои ҳисоботи рӯзона
    #: маҳз ҳамин сана муҳим аст.
    captured_at = models.DateTimeField(null=True, blank=True, db_index=True)
    location = models.ForeignKey(
        LOCATION, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "construction_progress_evidence"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(progress_update__isnull=False, measurement__isnull=True)
                    | models.Q(progress_update__isnull=True, measurement__isnull=False)
                ),
                name="ck_progress_evidence_one_target",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project"]),
            models.Index(fields=["progress_update"]),
            models.Index(fields=["measurement"]),
        ]

    def __str__(self) -> str:
        return f"evidence:{self.kind}:{self.pk}"


class ProgressApproval(TenantOwnedModel):
    """Қарори тасдиқ/рад — append-only.

    Ҷадвали ҷудогона аз ``ConstructionStatusHistory``, зеро ин ҷо на танҳо
    гузариш, балки САНАДИ ҳуқуқӣ сабт мешавад: кӣ кадом фоиз/миқдорро қабул
    кард. Ҳангоми баҳс маҳз ин сатр далел аст, бинобар ин он ҳеҷ гоҳ таҳрир
    намешавад.
    """

    class Decision(models.TextChoices):
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="progress_approvals"
    )
    progress_update = models.ForeignKey(
        ProgressUpdate, null=True, blank=True, on_delete=models.CASCADE, related_name="approvals"
    )
    measurement = models.ForeignKey(
        ProgressMeasurement,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="approvals",
    )
    decision = models.CharField(max_length=16, choices=Decision.choices)
    note = models.TextField(blank=True, default="")
    #: Фоиз/миқдоре, ки МАҲЗ ҳамин лаҳза қабул шуд — то тағйири баъдии сатри
    #: асосӣ санадро дигар накунад.
    approved_percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    approved_quantity = models.DecimalField(max_digits=16, decimal_places=4, null=True, blank=True)
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    decided_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "construction_progress_approval"
        ordering = ["-decided_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(progress_update__isnull=False, measurement__isnull=True)
                    | models.Q(progress_update__isnull=True, measurement__isnull=False)
                ),
                name="ck_progress_approval_one_target",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "-decided_at"]),
        ]

    def save(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        if not self._state.adding:
            raise ValueError("ProgressApproval append-only аст — update манъ.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        raise ValueError("ProgressApproval append-only аст — delete манъ.")

    def __str__(self) -> str:
        return f"{self.decision}:{self.progress_update_id or self.measurement_id}"


class ProgressSnapshot(InventoryModel):
    """Ҷамъбасти яхкардашудаи як сана — «нақша бар зидди воқеӣ».

    Ҷамъбаст (rollup) ҳамеша аз рӯи ҳолати ҶОРИИ база ҳисоб мешавад, бинобар ин
    саволи «моҳи гузашта мо аз ҷадвал чанд рӯз қафо будем?» бе ин ҷадвал ҷавоб
    надошт: сатрҳои пешрафт баъдан тасдиқ/бозгардонида мешаванд ва ҷамъбасти
    таърихӣ дигар такрор намешавад.
    """

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="progress_snapshots"
    )
    #: ``NULL`` = ҷамъбасти сатҳи ЛОИҲА; вагарна ҷамъбасти зердарахти гиреҳ.
    wbs_node = models.ForeignKey(
        WBS_NODE,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="progress_snapshots",
    )
    snapshot_date = models.DateField(db_index=True)
    method = models.CharField(max_length=20)

    planned_progress = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    actual_progress = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    #: ``actual - planned``: манфӣ = қафомонӣ.
    variance = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    #: Қафомонӣ дар рӯзҳои КОРӢ (тақвими лоиҳа), на тақвимӣ.
    schedule_delay_days = models.IntegerField(default=0)
    forecast_completion = models.DateField(null=True, blank=True)
    at_risk = models.BooleanField(default=False)
    is_stale = models.BooleanField(default=False)
    last_progress_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "construction_progress_snapshot"
        ordering = ["-snapshot_date"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(planned_progress__gte=0) & models.Q(planned_progress__lte=100),
                name="ck_progress_snap_planned_range",
            ),
            models.CheckConstraint(
                condition=models.Q(actual_progress__gte=0) & models.Q(actual_progress__lte=100),
                name="ck_progress_snap_actual_range",
            ),
            models.CheckConstraint(
                condition=models.Q(variance__gte=-100) & models.Q(variance__lte=100),
                name="ck_progress_snap_variance_range",
            ),
            # Ду маҳдудияти ҶУДОГОНА, зеро дар PostgreSQL ``NULL`` ба ``NULL``
            # баробар нест — маҳдудияти ягона сатҳи лоиҳаро (wbs_node=NULL)
            # умуман ҳифз намекард ва ҳар давр нусхаи нав мемонд.
            models.UniqueConstraint(
                fields=["company", "project", "wbs_node", "snapshot_date"],
                condition=models.Q(deleted_at__isnull=True, wbs_node__isnull=False),
                name="uq_progress_snap_node_date",
            ),
            models.UniqueConstraint(
                fields=["company", "project", "snapshot_date"],
                condition=models.Q(deleted_at__isnull=True, wbs_node__isnull=True),
                name="uq_progress_snap_project_date",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "-snapshot_date"]),
        ]

    def __str__(self) -> str:
        return f"snapshot:{self.project_id}:{self.snapshot_date}"
