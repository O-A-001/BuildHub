"""Суратҳои ҳисоботии Маркази назорат (Phase 10.9 — §81, §82, §136).

*** ЧАРО ИН ҶАДВАЛ УМУМАН ЛОЗИМ АСТ ***

Тамоми Маркази назорат то ин ҷо ЗИНДА ҳисоб мекунад: ``project_kpi_rows``
ҳолати ҲОЗИРАи базаро мехонад. Ин барои саволи «мо ҳозир дар кадом ҳолатем»
дуруст аст ва барои саволи «мо моҳи гузашта дар кадом ҳолат будем» ТАМОМАН
нодуруст: буҷет аз нав тасдиқ мешавад, нуқс баста мешавад, лоиҳа ҳолати
худро иваз мекунад. Ҳисоби зиндаи дирӯз ҳеҷ гоҳ такрор намешавад.

Ҳамон далеле, ки ``construction.models_progress.ProgressSnapshot``-ро сохт.
Ин ҷо ҳамон қарор дар сатҳи ПОРТФЕЛ такрор мешавад.

*** ЧАРО РАҚАМҲО ДАР JSON ҲАМЧУН САТР МЕРАВАНД ***

``metrics`` луғати ``code -> value`` аст ва ҳар қимат САТР аст, на рақам.
``json.dumps(Decimal)`` умуман кор намекунад, ва ``float`` кардани он маҳз
ҳамон хатои ҷамъбастест, ки тамоми Phase 5–9 аз он худдорӣ кард: 0.1 + 0.2
дар ``float`` ба 0.3 баробар нест ва графики тренд рӯзе як тини «ғоибшуда»
нишон медод. Сатр ин масъаларо решакан мекунад — ``Decimal(str(value))``
ҳамеша ҳамон рақамро бармегардонад.

*** ДУ МАҲДУДИЯТИ ПАРТИАЛӢ, НА ЯК (дарси ``ProgressSnapshot``) ***

``project`` метавонад ``NULL`` бошад — ин сурати сатҳи ШИРКАТ аст. Дар
PostgreSQL ``NULL != NULL``, бинобар ин маҳдудияти ягонаи
``(company, project, snapshot_date)`` сатри сатҳи ширкатро УМУМАН ҳифз
намекард ва ҳар иҷрои вазифаи ҳаррӯза нусхаи нав мемонд. Ду маҳдудияти
партиалӣ бо шартҳои ``project IS NOT NULL`` / ``project IS NULL`` ин сӯрохро
мебанданд.

*** PII (§106) ***

Ин ҷо ҳеҷ ном, телефон, email ва суроға сабт намешавад. ``metrics`` танҳо
рақамҳои ҷамъбастӣ дорад — ҳатто «шумораи корманд», на рӯйхати кормандон.
"""

from __future__ import annotations

from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "ExecutiveSnapshot",
    "SnapshotSource",
]


class SnapshotSource(models.TextChoices):
    """Сатр аз куҷо пайдо шуд.

    Фарқи ``daily_task``/``manual`` барои ТАФТИШ аст: агар рӯзе рақами тренд
    аз ҳисоби зинда фарқ кунад, аввалин савол «ин сатрро кӣ навишт?» мешавад
    ва ҷавоб бояд дар худи сатр бошад, на дар лог.
    """

    DAILY_TASK = "daily_task", "Daily task"
    MANUAL = "manual", "Manual"


class ExecutiveSnapshot(InventoryModel):
    """Суратгирии рӯзонаи ченакҳои ҷамъбастӣ (§81).

    ``project IS NULL`` = сатри сатҳи ШИРКАТ (ҷамъи тамоми портфел). Сатри
    ширкат ЯКҶОЯ бо сатрҳои лоиҳа сабт мешавад ва аз ҷамъи ҳамон сатрҳо
    сохта мешавад — вагарна ду манбаи ҳақиқат пайдо мешуд ва графики
    «портфел» бо ҷамъи графикҳои лоиҳа рост намеомад.
    """

    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="executive_snapshots",
    )
    snapshot_date = models.DateField(db_index=True)
    #: ``code -> str``. Ниг. docstring-и модул: рақамҳо ҳамчун САТР.
    metrics = models.JSONField(default=dict, blank=True)
    source = models.CharField(
        max_length=16,
        choices=SnapshotSource.choices,
        default=SnapshotSource.DAILY_TASK,
    )

    class Meta:
        db_table = "executive_snapshot"
        ordering = ["-snapshot_date", "project_id"]
        constraints = [
            # Ду маҳдудияти ҶУДОГОНА — ниг. docstring-и модул (``NULL != NULL``).
            models.UniqueConstraint(
                fields=["company", "project", "snapshot_date"],
                condition=models.Q(deleted_at__isnull=True, project__isnull=False),
                name="uq_executive_snapshot_project_date",
            ),
            models.UniqueConstraint(
                fields=["company", "snapshot_date"],
                condition=models.Q(deleted_at__isnull=True, project__isnull=True),
                name="uq_executive_snapshot_company_date",
            ),
        ]
        indexes = [
            # Тиреза ҳамеша «аз сана то сана бо тартиби нузулӣ» хонда мешавад.
            models.Index(
                fields=["company", "project", "-snapshot_date"],
                name="ix_exec_snapshot_scope",
            ),
        ]

    def __str__(self) -> str:
        return f"executive-snapshot:{self.project_id or 'company'}:{self.snapshot_date}"
