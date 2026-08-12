"""Моделҳои пойдевории Маркази назорати роҳбарият (Phase 10 W0).

Дар ин мавҷ ТАНҲО се ҷадвал сохта мешавад ва ҳар се ба ТАНЗИМОТ тааллуқ
доранд, на ба маълумоти ҳисоботӣ:

* ``ExecutiveKPITarget`` — ҳадафи як KPI (маҳз ҳамин чизест, ки корбар
  танзим мекунад; ТАЪРИФИ KPI дар код аст — ниг. ``kpi_registry``);
* ``ExecutiveDashboardPreference`` — чиниши мизи кории як корбар;
* ``ExecutiveSavedView`` — филтри нигоҳдошташудаи як корбар.

*** ЧАРО ``ExecutiveKPIDefinition`` НЕСТ ***

Ниг. docstring-и ``apps/executive/kpi_registry.py``: реестри KPI дар КОД аст.
Ҷадвали таърифҳо ногузир ба майдони ``formula`` мебурд, ки §112 онро ошкоро
манъ мекунад.

*** ЧАРО ҲИСОБОТ (snapshot/risk/alert) ИН ҶО НЕСТ ***

Онҳо ба мавҷҳои баъдии Phase 10 тааллуқ доранд. Кодҳои хатои онҳо
(``RISK_NOT_FOUND``, ``ALERT_NOT_FOUND``, ``EXECUTIVE_SNAPSHOT_NOT_FOUND``)
дар ин мавҷ реестр карда мешаванд, то реестри хато ЯК бор ва пурра кушода
шавад — вале ҷадвал бе endpoint сохта намешавад.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .kpi_registry import KPI_REGISTRY, KPIDirection

__all__ = [
    "ExecutiveDashboardPreference",
    "ExecutiveDateRange",
    "ExecutiveKPITarget",
    "ExecutiveSavedView",
    "SavedViewScope",
]


class ExecutiveDateRange(models.TextChoices):
    """Давраи пешфарзи мизи корӣ.

    Давра ҳамчун КОД нигоҳ дошта мешавад, на ду сана: корбар «30 рӯзи охир»-ро
    интихоб мекунад ва фардо ҳамон чизро мебинад, на давраи яхкардаи дирӯза.
    ``CUSTOM`` ҷои санаҳои ошкорро мегирад — онҳо дар худи дархост меоянд ва
    дар танзимот сабт намешаванд.
    """

    LAST_7_DAYS = "last_7_days", "Last 7 days"
    LAST_30_DAYS = "last_30_days", "Last 30 days"
    LAST_90_DAYS = "last_90_days", "Last 90 days"
    MONTH_TO_DATE = "month_to_date", "Month to date"
    QUARTER_TO_DATE = "quarter_to_date", "Quarter to date"
    YEAR_TO_DATE = "year_to_date", "Year to date"
    CUSTOM = "custom", "Custom"


class SavedViewScope(models.TextChoices):
    """Кӣ намуди нигоҳдошташударо мебинад.

    ``PRIVATE`` — танҳо соҳиб; ``COMPANY`` — ҳар кӣ ба Маркази назорат роҳ
    дорад. Зинаи сеюм («даста») ҚАСДАН нест: дар ин система ҷадвали «дастаи
    роҳбарият» вуҷуд надорад ва сохтани он барои як филтр асоснок нест.
    """

    PRIVATE = "private", "Private"
    COMPANY = "company", "Company"


class ExecutiveKPITarget(InventoryModel):
    """Ҳадафи як KPI дар доираи ширкат ё як лоиҳа.

    *** ЗИНАНИЗОМИ ҲАЛ ***
    Ҳадафи ЛОИҲА аз ҳадафи ШИРКАТ болотар аст (``services_kpi.resolve_target``).
    Ҳадафи бе лоиҳа (``project IS NULL``) ҳадафи пешфарзи тамоми ширкат аст.

    *** ЧАРО ҳамаи се ҳадди Decimal(18,4) ***
    KPI ҳам маблағ буда метавонад (``cash.inflow``), ҳам фоиз
    (``sales.win_rate``), ҳам рӯз. Як навъи ягона барои ҳар се ҳадд маънои
    онро дорад, ки ҳисоби ``target_status`` ҳеҷ гоҳ навъро тахмин намезанад.

    *** ``portfolio`` — АЗ ``UUIDField`` БА ``ForeignKey`` (Phase 10.2) ***
    Дар мавҷи W0 ин сутун ``UUIDField``-и оддӣ буд, зеро ҷадвали портфел
    ҳанӯз вуҷуд надошт. Ҳоло ``ProjectPortfolio`` мавҷуд аст ва майдон бо
    миграцияи ``AlterField`` ба FK табдил ёфт — вагарна ҳадафи портфел ба
    сатри нестшуда ишора карда метавонист ва ҳеҷ кас инро намедид.
    ``CASCADE``: нест шудани портфел ҳадафҳои маҳз ҳамон портфелро низ
    бемаъно мекунад.
    """

    kpi_code = models.CharField(max_length=64, db_index=True)
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="executive_kpi_targets",
    )
    portfolio = models.ForeignKey(
        "executive.ProjectPortfolio",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="kpi_targets",
    )

    target_value = models.DecimalField(max_digits=18, decimal_places=4, null=True, blank=True)
    warning_threshold = models.DecimalField(max_digits=18, decimal_places=4, null=True, blank=True)
    critical_threshold = models.DecimalField(max_digits=18, decimal_places=4, null=True, blank=True)

    effective_from = models.DateField()
    #: ``NULL`` = ҳадафи ФАЪОЛ (бе санаи хотима). Маҳз ҳамин шарт дар
    #: constraint-и ягонагӣ истифода мешавад.
    effective_to = models.DateField(null=True, blank=True)
    note = models.TextField(blank=True, default="")

    class Meta:
        db_table = "executive_kpi_target"
        ordering = ["kpi_code", "-effective_from"]
        constraints = [
            # ДУ constraint, на як: дар SQLite (ва дар Postgres бе
            # ``nulls_distinct=False``) ``NULL`` дар индекси ягона нусхаи
            # дигари ``NULL``-ро бо ҳам муқоиса НАМЕКУНАД, бинобар ин як
            # constraint-и ``(company, kpi_code, project)`` ду ҳадафи фаъоли
            # ширкатро (project=NULL) иҷозат медод. Тақсим ба ду шарт ин
            # сӯрохро мебандад ва дар ҳар ду база як хел кор мекунад.
            models.UniqueConstraint(
                fields=["company", "kpi_code", "project"],
                condition=models.Q(
                    effective_to__isnull=True,
                    deleted_at__isnull=True,
                    project__isnull=False,
                ),
                name="uq_executive_target_active_project",
            ),
            models.UniqueConstraint(
                fields=["company", "kpi_code"],
                condition=models.Q(
                    effective_to__isnull=True,
                    deleted_at__isnull=True,
                    project__isnull=True,
                ),
                name="uq_executive_target_active_company",
            ),
        ]
        indexes = [
            models.Index(
                fields=["company", "kpi_code", "effective_from"],
                name="ix_exec_target_lookup",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.kpi_code}@{self.project_id or 'company'}"

    # --- инвариантҳои домен ---------------------------------------------------
    @property
    def definition(self):
        """Таърифи реестр ё ``None``, агар код бегона бошад."""
        return KPI_REGISTRY.get(self.kpi_code)

    @property
    def accepts_target(self) -> bool:
        """Оё ба ин KPI умуман ҳадаф гузоштан мумкин аст.

        KPI-и ``informational`` ҳадаф қабул НАМЕКУНАД: рақами маълумотӣ
        «хуб/бад» надорад ва ранг додан ба он хонандаро гумроҳ мекунад.
        """
        definition = self.definition
        return definition is not None and definition.direction != KPIDirection.INFORMATIONAL


class ExecutiveDashboardPreference(InventoryModel):
    """Чиниши мизи кории як корбар дар доираи як ширкат.

    Як сатр ба ҳар ҷуфти ``(company, user)`` — корбари душиркатӣ дар ҳар
    ширкат мизи кории худро дорад.

    ``card_order``/``hidden_widgets`` рӯйхати JSON-и калидҳои виҷет мебошанд.
    Онҳо ба реестри KPI баста НЕСТАНД: виҷет метавонад диаграмма ё блоки
    матнӣ бошад. Валидатсияи мазмун дар serializer меравад (навъ ва дарозӣ),
    на дар база — калиди виҷет ба frontend тааллуқ дорад ва миграцияи база
    барои иваз кардани номи як карт асоснок нест.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="executive_dashboard_preferences",
    )
    card_order = models.JSONField(default=list, blank=True)
    hidden_widgets = models.JSONField(default=list, blank=True)
    default_project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    #: FK аз Phase 10.2 (ҳамон қарори ``ExecutiveKPITarget.portfolio``).
    #: ``SET_NULL``, на ``CASCADE``: нест шудани портфел набояд ТАНЗИМОТИ
    #: корбарро (тартиби кортҳо, давра) нест кунад — танҳо интихоби
    #: пешфарзи ӯ холӣ мешавад.
    default_portfolio = models.ForeignKey(
        "executive.ProjectPortfolio",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    date_range_code = models.CharField(
        max_length=32,
        choices=ExecutiveDateRange.choices,
        default=ExecutiveDateRange.LAST_30_DAYS,
    )
    compact = models.BooleanField(default=False)

    class Meta:
        db_table = "executive_dashboard_preference"
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "user"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_executive_preference_user",
            ),
        ]

    def __str__(self) -> str:
        return f"prefs:{self.company_id}:{self.user_id}"


class ExecutiveSavedView(InventoryModel):
    """Филтри нигоҳдошташудаи Маркази назорат.

    *** СОҲИБӢ ***
    Корбар намудҳои ХУДРО мебинад ва намудҳои ``scope="company"``-и ҳамаи
    корбарони ҳамон ширкатро. Намуди ``private``-и каси дигар барои ӯ умуман
    вуҷуд надорад (404, на 403 — ниг. ``EXECUTIVE_SAVED_VIEW_NOT_FOUND``).

    *** ЧАРО ``slug`` ЯГОНАГИИ ХУД АСТ ***
    Ягонагӣ бо ``(company, user, slug)`` меравад, на бо ``(company, slug)``:
    ду корбар мустақилона метавонанд намуди «Лоиҳаҳои ман»-и худро дошта
    бошанд ва ҳеҷ кадоме набояд номи дигареро банд кунад.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="executive_saved_views",
    )
    name = models.CharField(max_length=255)
    slug = models.SlugField(max_length=80)
    scope = models.CharField(
        max_length=16,
        choices=SavedViewScope.choices,
        default=SavedViewScope.PRIVATE,
        db_index=True,
    )
    filters = models.JSONField(default=dict, blank=True)
    #: Роҳи frontend, ки намуд ба он бармегардад (масалан ``/executive/portfolio``).
    route = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "executive_saved_view"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "user", "slug"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_executive_saved_view_slug",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "scope"], name="ix_exec_saved_view_scope"),
        ]

    def __str__(self) -> str:
        return f"{self.slug}:{self.scope}"
