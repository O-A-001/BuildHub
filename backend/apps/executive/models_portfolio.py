"""Моделҳои ПОРТФЕЛИ лоиҳаҳо (Phase 10.2) ва бекоркунии дастии саломатӣ (§138).

*** ЧАРО ПОРТФЕЛ ҶАДВАЛИ ҶУДО АСТ, НА МАЙДОН ДАР ``Project`` ***

Роҳи «арзон» ин мебуд, ки ба ``projects.Project`` майдони ``portfolio``-и
FK илова кунем. Он қасдан РАД шудааст:

1. **Як лоиҳа дар ЧАНД портфел мешавад (§18).** «Лоиҳаҳои шимол» ва
   «Лоиҳаҳои соли 2026» ҳамон як биноро дар бар мегиранд. FK-и якка ин
   ҳолати муқаррариро номумкин мекард ва одамон портфели такрорӣ месохтанд.
2. **Портфел объекти РОҲБАРИЯТ аст, на объекти лоиҳа.** Ҳар сатри узвият
   «кӣ ва кай илова кард»-ро нигоҳ медорад (``added_by``, ``note``) — ин
   маълумот дар майдони FK ҷой надошт.
3. **Модули ``projects`` набояд ба ``executive`` вобаста шавад.** Ҷадвали
   узвият вобастагиро дар як самт нигоҳ медорад: ``executive -> projects``.

*** ЯГОНАГИИ УЗВИЯТ ***

``(company, portfolio, project)`` барои сатрҳои ЗИНДА ягона аст
(``deleted_at IS NULL`` дар шарт). Бе ин шарт ҳазфи нарм (soft delete) ва
илова кардани такрорӣ ба хатои constraint мебурд: лоиҳаи хориҷшуда сатри
худро дар ҷадвал мегузорад ва илова кардани дубораи ҳамон лоиҳа ғайриимкон
мешуд.

*** ``ProjectHealthOverride`` ЧАРО ИН ҶО АСТ ***

Он ба портфел тааллуқ надорад, вале ҳамон табиатро дорад: ҷадвали ХУРДИ
танзимоти роҳбарият, ки натиҷаи ҳисобро ИВАЗ НАМЕКУНАД, балки дар паҳлӯи он
нишон дода мешавад. Ниг. docstring-и худи синф.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "PortfolioStatus",
    "ProjectHealthOverride",
    "ProjectPortfolio",
    "ProjectPortfolioMembership",
]


class PortfolioStatus(models.TextChoices):
    """Ҳолати портфел.

    ``archived`` аз ``completed`` ФАРҚ мекунад: «тамом шуд» натиҷаи корист
    ва портфел ҳанӯз дар ҳисобот мемонад; «бойгонӣ» қарори маъмурист ва
    портфелро аз рӯйхати пешфарз мебарорад.
    """

    ACTIVE = "active", "Active"
    PAUSED = "paused", "Paused"
    COMPLETED = "completed", "Completed"
    ARCHIVED = "archived", "Archived"


class ProjectPortfolio(InventoryModel):
    """Гурӯҳи номдори лоиҳаҳо — воҳиди ҷамъбасти Маркази назорат.

    ``code`` дар доираи ширкат ягона аст ва маҳз он дар URL, содирот ва
    намудҳои нигоҳдошташуда истифода мешавад: ``name`` матни намоишист ва
    озодона иваз мешавад, ``code`` бошад қарордоди устувор аст.

    ``manager`` ``SET_NULL`` аст, на ``CASCADE``: хориҷ шудани корманд аз
    система набояд портфели тамоми ширкатро нест кунад.
    """

    name = models.CharField(max_length=255)
    code = models.CharField(max_length=32)
    description = models.TextField(blank=True, default="")
    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="executive_portfolios",
    )
    status = models.CharField(
        max_length=16,
        choices=PortfolioStatus.choices,
        default=PortfolioStatus.ACTIVE,
        db_index=True,
    )
    #: Тартиби намоиш дар мизи корӣ. Ҳамеша бо ``code`` ҷуфт мешавад, то ду
    #: портфели дорои ҳамон ``sort_order`` тартиби ТАСОДУФӢ нагиранд —
    #: саҳифабандии бе тартиби устувор сатрҳоро такрор ё гум мекунад.
    sort_order = models.IntegerField(default=0)

    class Meta:
        db_table = "executive_project_portfolio"
        ordering = ["sort_order", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_executive_portfolio_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"], name="ix_exec_portfolio_status"),
        ]

    def __str__(self) -> str:
        return f"{self.code}:{self.name}"


class ProjectPortfolioMembership(InventoryModel):
    """Як лоиҳа дар як портфел.

    ``project`` ``CASCADE`` аст: нест шудани лоиҳа сатри узвиятро бемаъно
    мекунад ва нигоҳ доштани он ба «портфели дорои лоиҳаи арвоҳ» мебурд.

    ``added_by`` ``SET_NULL`` аст — таърихи «кӣ илова кард» бо рафтани
    корманд гум мешавад, вале худи узвият бояд бимонад.
    """

    portfolio = models.ForeignKey(
        ProjectPortfolio,
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    project = models.ForeignKey(
        "projects.Project",
        on_delete=models.CASCADE,
        related_name="executive_portfolio_memberships",
    )
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    note = models.TextField(blank=True, default="")

    class Meta:
        db_table = "executive_portfolio_membership"
        ordering = ["project__code", "project__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "portfolio", "project"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_executive_portfolio_member",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "portfolio"], name="ix_exec_pf_member_portfolio"),
            models.Index(fields=["company", "project"], name="ix_exec_pf_member_project"),
        ]

    def __str__(self) -> str:
        return f"{self.portfolio_id}:{self.project_id}"


class ProjectHealthOverride(InventoryModel):
    """Ҳолати саломатии ДАСТИИ як лоиҳа (§138).

    *** ҲОЛАТИ СИСТЕМАВӢ ҲЕҶ ГОҲ БОЗНАВИСӢ НАМЕШАВАД ***

    Ин ҷадвал ҳисобро ИВАЗ НАМЕКУНАД. ``services_health.project_health``
    ҳамеша ҳолати ҳисобшударо (``system_status``) бармегардонад ва сатри
    override дар паҳлӯи он (``override``) меояд. Сабаб оддист: агар
    бекоркунӣ рақами ҳисобшударо мепӯшонид, dashboard ба ҷои асбоби ошкор
    ба асбоби ПИНҲОН табдил меёфт — роҳбар «сабз»-и дастӣ мегузошт ва
    қафомонии воқеӣ аз ҳисобот нест мешуд.

    *** ЧАРО ``reason`` МАҶБУРИСТ (``CheckConstraint``) ***

    Бекоркунии бе сабаб пас аз ду ҳафта ҳеҷ маъно надорад: касе намедонад
    чаро лоиҳаи «сурх» дастӣ «сабз» шудааст. Маҳдудият дар БАЗА аст, на
    танҳо дар serializer — ҳар роҳи навиштан (ORM, migration, скрипт) аз он
    мегузарад.

    ``expires_at`` ``NULL`` буда метавонад (бекоркунии бемӯҳлат), вале
    ``services_health`` сатри мӯҳлатгузаштаро ҳамчун набуда мешуморад.
    """

    project = models.ForeignKey(
        "projects.Project",
        on_delete=models.CASCADE,
        related_name="executive_health_overrides",
    )
    #: Қиматҳо аз ``services_health.HEALTH_STATUSES`` меоянд. Ин ҷо
    #: ``choices`` ҚАСДАН нест: рӯйхат дар модули ҳисоб зиндагӣ мекунад ва
    #: такрори он дар модел ду манбаи ҳақиқат месохт. Валидатсия дар
    #: serializer ва сервис аз ҳамон рӯйхат меравад.
    manual_status = models.CharField(max_length=16)
    reason = models.TextField()
    expires_at = models.DateTimeField(null=True, blank=True)
    set_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "executive_project_health_override"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "project"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_executive_health_override_project",
            ),
            # Сабаб ҲАТМӢ — ниг. docstring. ``TRIM`` истифода намешавад,
            # зеро SQLite ва PostgreSQL онро дар ``CheckConstraint``
            # ҳар кадом бо синтаксиси худ тарҷума мекунанд; шарти дарозӣ
            # дар ҳар ду база як хел кор мекунад.
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_executive_health_override_reason",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.project_id}:{self.manual_status}"
