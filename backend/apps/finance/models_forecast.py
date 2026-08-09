"""Пешбинии хароҷот, тафовут ва ҷараёни пул (Phase 7.7).

*** САВОЛЕ, КИ ИН МАВҶ ҶАВОБ МЕДИҲАД ***

Мавҷҳои пешин ба саволи «то ИМРӮЗ чӣ шуд?» ҷавоб медиҳанд: буҷет чанд буд,
чӣ қадар ваъда додаем, чӣ қадар хароҷот шуд, чӣ қадар пул баромад. Ин мавҷ
ба саволи ДИГАР ҷавоб медиҳад — «дар ОХИР чӣ мешавад?». Ҷавоб се рақам аст:

===============  ==========================================================
``ETC``          Estimate To Complete — «то анҷом боз чанд лозим аст»
``EAC``          Estimate At Completion — ``actual + ETC``
``VAC``          Variance At Completion — ``current_budget − EAC``
===============  ==========================================================

``VAC``-и МАНФӢ маънои «аз буҷет мегузарем»-ро дорад ва ягона рақамест, ки
роҳбар пеш аз фалокат мебинад.

*** ЧАРО СЕ МОДЕЛ, НА ЯК ***

``ProjectForecast``          — ТАНЗИМ: «чӣ тавр ETC-ро ҳисоб кунем». Як сатр
                               барои як лоиҳа, зинда ва таҳриршаванда.
``ProjectForecastSnapshot``  — ДАЛЕЛ: «дар 2026-08 рақамҳо маҳз ҳамин буданд».
                               ТАҒЙИРНОПАЗИР, як сатр барои як давра.
``ProjectCashFlowEntry``     — ҶАДВАЛИ ПУЛ аз рӯи моҳ: нақша, воқеият, пешбинӣ.

Омехтани танзим ва далел маънои онро дошт, ки иваз кардани усули ETC таърихи
пешбиниҳоро аз нав менавишт — ва саволи «мо моҳи гузашта чиро интизор
будем?» ҷавоб надошт. Маҳз барои ҳамин snapshot рақамҳоро ҲАМЧУН СУТУН нигоҳ
медорад, на ҳамчун истиноди ҳисобшаванда.

*** ҲИСОБИ ДУКАРАТА (ҳамон дарси ``models_cost``) ***

``committed`` ва ``actual`` ДУ ЧЕНАКИ ҶУДОянд ва ҳеҷ гоҳ ҷамъ намешаванд;
``accrual`` умуман ба ``EAC`` дохил намешавад. Агар snapshot сутуни «ҷамъи
умумӣ» медошт, ҳамон хатои классикӣ (як хариди 10 000 ду-се бор ҳисоб шуда)
ба ҳисоботи расмии моҳ мерафт ва дигар ҳеҷ гоҳ ислоҳ намешуд. Барои ҳамин
ҳар ченак сутуни НОМДОРИ худро дорад ва ``services_forecast`` ягона ҷоест,
ки онҳоро мехонад.

*** ПУЛ ***

Ҳар маблағ ``DecimalField(16, 2)``. ``float`` ҳеҷ ҷо.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db import models

from apps.common import exceptions as err
from apps.common.domain import InventoryModel

__all__ = [
    "OPEN_COMMITMENT_STATUSES",
    "PERIOD_LENGTH",
    "ProjectCashFlowEntry",
    "ProjectForecast",
    "ProjectForecastSnapshot",
]

_ZERO = Decimal("0.00")
_MONEY: dict[str, Any] = {"max_digits": 16, "decimal_places": 2}

#: Дарозии калиди давра — ``YYYY-MM`` (7 аломат). Формат дар
#: ``services_forecast.normalize_period`` санҷида мешавад: SQLite (тестҳо) ва
#: PostgreSQL (production) маҳдудияти ``REGEXP``-ро якхела намефаҳманд ва
#: ``CheckConstraint``-и regex дар migration ба ду рафтори гуногун мебурд.
PERIOD_LENGTH = 7

#: Ӯҳдадории КУШОДА — маҳз ҳамин ду ҳолат ба ``committed`` дохил мешаванд.
#:
#: 【ЧАРО ``released`` ВА ``cancelled`` НЕСТАНД】 ``released`` маънои «ваъда
#: пурра ба ҳисобнома табдил ёфт» дорад — пули он аллакай дар ``actual`` аст ва
#: дуюмбора ҳисоб кардани он маҳз ҳисоби дукарата мебуд. ``cancelled`` умуман
#: ҳеҷ гоҳ пул намешавад.
OPEN_COMMITMENT_STATUSES: tuple[str, ...] = ("active", "partially_released")

#: Майдонҳое, ки пас аз сохтани snapshot ҳанӯз навишта мешаванд — танҳо
#: soft-delete-и техникӣ, на мазмуни snapshot (ҳамон қарордоди
#: ``BudgetSnapshot`` ва ``AuditEvent``).
_SNAPSHOT_MUTABLE_FIELDS = frozenset({"deleted_at", "deleted_by", "updated_at"})


class ProjectForecast(InventoryModel):
    """Танзими пешбинии як лоиҳа — «ETC-ро чӣ тавр ҳисоб кунем».

    【ЧАРО ЯК САТР БАРОИ ЯК ЛОИҲА】 ``uq_project_forecast_company_project`` дар
    сатҳи БАЗА кафолат медиҳад, ки лоиҳа маҳз ЯК пешбинии фаъол дорад. Ду сатр
    маънои ду ҷавоби гуногун ба ҳамон савол мебуд ва ҳар ҳисобот метавонист
    «дигараш»-ро гирад — камбудие, ки танҳо баъд аз баҳси роҳбарият ошкор
    мешавад. Таърих дар ``ProjectForecastSnapshot`` мемонад, на дар сатри дуюм.

    【ЧАРО ЧОР УСУЛИ ETC】 ҳар як ба лаҳзаи дигари ҳаёти лоиҳа мувофиқ аст:

    ``budget_remaining``       оғоз: ғайр аз буҷет ҳанӯз ҳеҷ маълумот нест.
    ``remaining_commitment``   миёна: шартномаҳо баста шуданд, ваъда рақам дорад.
    ``progress_based``         иҷро: пешрафти воқеӣ аз apps/construction меояд.
    ``manual``                 истисно: роҳбар рақами худро мегузорад.

    【ЧАРО ``manual`` САБАБ ТАЛАБ МЕКУНАД】 се усули дигар аз маълумоти система
    меоянд ва ҳар кас метавонад онҳоро аз нав ҳисоб кунад. ``manual`` рақами
    ЗЕҲНИИ як одам аст: бе сабаб он пас аз як моҳ танҳо як адади номафҳум
    мемонад ва ҳеҷ кас намедонад, ки онро бовар кардан мумкин аст ё не. Талаб
    дар сатҳи БАЗА аст (``ck_project_forecast_manual_reason``), на танҳо дар
    serializer — воридот ва коди хидматӣ ҳамон қоидаро мегиранд.

    ``updated_by`` ва ``row_version`` аз ``InventoryModel`` меоянд — сутуни
    нав эълон намешавад, вагарна ду майдони ҳамном пайдо мешуд.
    """

    class EtcMethod(models.TextChoices):
        #: Рақами дастии роҳбар — ``etc_amount`` + сабаби ҲАТМӢ.
        MANUAL = "manual", "Manual"
        #: Ӯҳдадории кушодаи боқимонда.
        REMAINING_COMMITMENT = "remaining_commitment", "Remaining commitment"
        #: ``current_budget − actual`` (на камтар аз сифр).
        BUDGET_REMAINING = "budget_remaining", "Budget remaining"
        #: Аз пешрафти воқеии сохтмон.
        PROGRESS_BASED = "progress_based", "Progress based"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="finance_forecasts"
    )
    currency = models.CharField(max_length=3, default="TJS")
    etc_method = models.CharField(
        max_length=24, choices=EtcMethod.choices, default=EtcMethod.BUDGET_REMAINING
    )
    #: Танҳо барои ``manual`` маъно дорад; дар усулҳои дигар сервер онро
    #: ҳамчун натиҷаи охирини ҳисоб НАМЕНАВИСАД — вагарна ду ҳақиқат мешуд
    #: (сутуни кэш ва формула) ва фарқи онҳо ноаён мемонд.
    etc_amount = models.DecimalField(**_MONEY, default=_ZERO)
    manual_reason = models.TextField(blank=True, default="")
    #: Лаҳзаи охирини даъвати ``services_forecast.calculate`` — ба клиент
    #: мегӯяд, ки рақамҳо чӣ қадар тозаанд.
    last_calculated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "finance_project_forecast"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "project"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_project_forecast_company_project",
            ),
            # Усули дастӣ бе сабаб — ниг. docstring-и синф.
            models.CheckConstraint(
                condition=~models.Q(etc_method="manual") | ~models.Q(manual_reason=""),
                name="ck_project_forecast_manual_reason",
            ),
            # ETC-и манфӣ маънои «пул бармегардад»-ро медод — чунин чиз дар
            # хароҷоти лоиҳа вуҷуд надорад; камкунӣ тавассути ChangeOrder
            # меравад.
            models.CheckConstraint(
                condition=models.Q(etc_amount__gte=0),
                name="ck_project_forecast_etc_amount_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project"]),
            models.Index(fields=["company", "etc_method"]),
        ]

    def __str__(self) -> str:
        return f"forecast({self.project_id}) {self.etc_method}"

    @property
    def requires_manual_reason(self) -> bool:
        """Ягона ҷавоби дурусти «оё ин сатр сабаб талаб мекунад»."""
        return self.etc_method == self.EtcMethod.MANUAL


class ProjectForecastSnapshot(InventoryModel):
    """Рақамҳои ЯХЗАДАи як давра — далели таърихӣ, на ҳисоби такрорӣ.

    【ЧАРО СУТУНҲО, НА ФАҚАТ JSON】 ``payload`` тафсилот (тақсимот, манбаъҳо,
    версияи формула) мебарад, вале нӯҳ рақами асосӣ СУТУНИ ҳақиқӣ доранд:
    ҳисоботи «динамикаи VAC дар шаш моҳ» бидуни онҳо маҷбур мешуд ҳар сатрро
    дар Python кушояд ва JSON-ро таҳлил кунад. Сутун индекс мегирад, JSON не.

    【ЧАРО ТАҒЙИРНОПАЗИР】 snapshot ҳуҷҷатест, ки ба ҷаласаи роҳбарият рафтааст.
    Агар коди хидматии оянда тасодуфан ``snapshot.eac = …; save()`` мекард,
    гузашта бесадо аз нав навишта мешуд ва ҳеҷ нишонае намемонд. Ҳамон
    қарордоди ``AuditEvent`` ва ``BudgetSnapshot``: навишти такрорӣ хатои
    ОШКОРО медиҳад; танҳо soft-delete иҷозат аст.

    【ЧАРО ``uq (company, project, period)``】 ``take_snapshot`` идемпотентӣ
    аст: даъвати такрорӣ дар ҳамон моҳ бояд ҲАМОН сатрро баргардонад, на
    сатри дуюми каме фарқкунанда. Ду snapshot-и як моҳ маънои ду ҳақиқат
    мебуд ва ҳисобот метавонист ҳар кадомашро гирад.
    """

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="finance_forecast_snapshots"
    )
    taken_at = models.DateTimeField(db_index=True)
    #: Калиди давра ``YYYY-MM`` — ниг. ``PERIOD_LENGTH``.
    period = models.CharField(max_length=PERIOD_LENGTH)

    #: Буҷети АСЛӢ — фармоиши тағйирот ба он даст намезанад.
    original_budget = models.DecimalField(**_MONEY, default=_ZERO)
    #: Аслӣ + ҷамъи фармоишҳои тағйироти ТАТБИҚШУДА.
    current_budget = models.DecimalField(**_MONEY, default=_ZERO)
    #: Ӯҳдадории КУШОДА — ЧЕНАКИ ҶУДО, ба ``actual`` ҷамъ НАМЕШАВАД.
    committed = models.DecimalField(**_MONEY, default=_ZERO)
    #: Хароҷоти ВОҚЕӢ (``basis=actual``). ``accrual`` ин ҷо НЕСТ ва ҳеҷ гоҳ
    #: нахоҳад буд — ниг. docstring-и модул.
    actual = models.DecimalField(**_MONEY, default=_ZERO)
    #: Ҳаракати ПУЛ (``basis=cash``) — ченаки сеюми ҷудо.
    paid = models.DecimalField(**_MONEY, default=_ZERO)
    remaining_commitment = models.DecimalField(**_MONEY, default=_ZERO)
    etc = models.DecimalField(**_MONEY, default=_ZERO)
    eac = models.DecimalField(**_MONEY, default=_ZERO)
    #: МЕТАВОНАД МАНФӢ БОШАД — маҳз он «аз буҷет гузаштем» аст.
    vac = models.DecimalField(**_MONEY, default=_ZERO)
    payload = models.JSONField(default=dict)

    class Meta:
        db_table = "finance_project_forecast_snapshot"
        ordering = ["-period", "-taken_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "project", "period"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_forecast_snapshot_company_project_period",
            ),
            models.CheckConstraint(
                condition=models.Q(etc__gte=0),
                name="ck_forecast_snapshot_etc_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(remaining_commitment__gte=0),
                name="ck_forecast_snapshot_remaining_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "-period"]),
        ]

    def __str__(self) -> str:
        return f"forecast-snapshot({self.project_id}) {self.period}"

    def save(self, *args: Any, **kwargs: Any) -> None:
        """Навишти такрорӣ хато мепартояд — ниг. docstring-и синф."""
        if not self._state.adding:
            touched = set(kwargs.get("update_fields") or ())
            if not touched or not touched <= _SNAPSHOT_MUTABLE_FIELDS:
                raise err.BusinessRuleViolation(
                    "Snapshot-и пешбинӣ тағйирнопазир аст.",
                    details={"reason": "forecast_snapshot_immutable", "snapshot_id": str(self.pk)},
                )
        super().save(*args, **kwargs)


class ProjectCashFlowEntry(InventoryModel):
    """Як МОҲи ҷадвали ҷараёни пули лоиҳа.

    Се рақами ҶУДО, ки ҳеҷ гоҳ ҷамъ намешаванд (ҳамон қоидаи ``models_cost``):

    ``planned_outgoing``   аз ҳуҷҷат: марҳилаҳои шартнома + мӯҳлати ҳисобномаҳо.
    ``actual_paid``        аз ledger: пардохтҳои ``basis=cash`` -и постшуда.
    ``forecast_outgoing``  аз модел: ӯҳдадории боқимонда, ба моҳҳо тақсимшуда.

    【ЧАРО ҶАДВАЛ, НА ҲИСОБИ ЛАҲЗАГӢ】 ҳисоб ҳар дафъа ҳашт aggregate мебарад ва
    dashboard-и роҳбар онро дар ҳар кушодан талаб мекунад. Муҳимтараш:
    ``notes`` ҷои ЯГОНАИ шарҳи одамист («аз таъминкунанда таъхир интизорем») —
    ҳисоби соф ҷои чунин дониш надорад. Навишт ТАНҲО тавассути
    ``services_forecast.refresh_cash_flow`` меравад.

    【ЧАРО ``uq (company, project, period)``】 ``refresh_cash_flow`` идемпотентӣ
    аст ва моҳро НАВСОЗӢ мекунад, на такрор. Ду сатри як моҳ ҷамъи солро дар
    ҳисобот дучанд мекард.
    """

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="finance_cash_flow_entries"
    )
    #: Калиди давра ``YYYY-MM`` — ниг. ``PERIOD_LENGTH``.
    period = models.CharField(max_length=PERIOD_LENGTH)
    planned_outgoing = models.DecimalField(**_MONEY, default=_ZERO)
    actual_paid = models.DecimalField(**_MONEY, default=_ZERO)
    forecast_outgoing = models.DecimalField(**_MONEY, default=_ZERO)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "finance_project_cash_flow_entry"
        ordering = ["period"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "project", "period"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_cash_flow_entry_company_project_period",
            ),
            # НАҚША ва ПЕШБИНӢ ҳеҷ гоҳ манфӣ намешаванд: «моҳи оянда пул ба мо
            # бармегардад» нақшаи пардохт нест.
            #
            # 【ЧАРО ``actual_paid`` АЗ ИН МАҲДУДИЯТ БЕРУН АСТ】 сторнои пардохт
            # сатри НАВи манфӣ дар ledger месозад (ниг. ``models_cost``). Агар
            # пардохти моҳи март дар апрел сторно шавад, ҷамъи СОФИ апрел
            # воқеан манфист. Маҷбур кардани сифр ин ҳақиқатро пинҳон мекард ва
            # ҷамъи сол дигар ба ledger намехонд.
            models.CheckConstraint(
                condition=models.Q(planned_outgoing__gte=0, forecast_outgoing__gte=0),
                name="ck_cash_flow_entry_plan_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "period"]),
        ]

    def __str__(self) -> str:
        return f"cash-flow({self.project_id}) {self.period}"
