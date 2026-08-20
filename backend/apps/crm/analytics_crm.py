"""Муҳаррики analytics-и CRM — функсияҳои холиси ҳисоб (танҳо хониш).

Ҳашт ҳисоб: summary, funnel, pipeline, sources, agents, activities, showings,
reservations. Ҳар кадом ``AnalyticsQuery``-ро мегирад ва ``dict``-и
JSON-бехатар бармегардонад — view танҳо иҷозат, параметрҳо ва render.

Қоидаҳои умумии модул
---------------------
* **Изолятсияи tenant.** Ҳар дархост ҳатман аз ``for_company(company)``
  мегузарад; ҳеҷ ҷо ``Model.objects.all()`` нест.
* **Permission scope.** Доираи маълумот аз баландтарин иҷозати мавҷуда
  ҳисоб мешавад (``resolve_scope``): ``crm_analytics.view_company`` — тамоми
  ширкат; ``crm_analytics.view_team`` — ҳамаи аъзоёни SalesTeam-ҳое, ки actor
  узв Ё manager аст (+ худи actor); ``crm_analytics.view`` — танҳо сатрҳои ба
  худи actor таъиншуда. Scope ба ҲАМАИ ҳашт endpoint татбиқ мешавад ва дар
  ҷавоб (майдони ``scope``) ошкор карда мешавад. Сатри БЕ масъул
  (``assigned_to IS NULL``) танҳо дар scope-и ``company`` намоён аст.
* **Давраи пешфарз.** Агар ``date_from``/``date_to`` дода нашавад — 90 рӯзи
  охир. Давраи амалкунанда ҳамеша дар ҷавоб (``date_from``/``date_to``)
  бармегардад, то клиент тахмин назанад.
* **Пул ҳамеша Decimal** ва дар ҷавоб ҳамчун САТР (мутобиқи
  ``COERCE_DECIMAL_TO_STRING``); ҳиссаҳо (``*_rate``, ``conversion_*``) низ
  сатри Decimal-и 0..1 бо 4 рақами баъди вергул; рӯз/соат — сатри Decimal бо
  2 рақам. Ҳеҷ ҷо тақсим ба сифр нест — ҳама махраҷҳо санҷида мешаванд.
* **Сабтҳои архивӣ/soft-deleted истисно мешаванд.** Manager-и пешфарз
  ``deleted_at IS NULL`` медиҳад; ҳангоми JOIN ба ҷадвали ҳамсоя ин филтр
  ошкоро такрор мешавад (``<path>__deleted_at__isnull=True``). Сатрҳои
  ``archived_at IS NOT NULL`` (lead/deal) низ ба ҳисоб намеоянд.
* **Шумораи query маҳдуд аст ва аз ҳаҷми маълумот вобаста нест.** Ҳама
  ҳисобҳо бо aggregate-и база (``Count``/``Sum``/``Avg`` бо ``filter=Q``)
  мераванд. Ягона истисно funnel аст: ҷуфткунии «аввалин расидан»-ҳо байни
  ҷадвалҳои ГУНОГУН дар SQL-и портативӣ ифода намешавад, бинобар ин ҳар қадам
  бо ЯК query-и гурӯҳбандишуда (``values(...).annotate(Min)``) хонда шуда,
  ҷуфткунӣ дар Python болои сатрҳои АЛЛАКАЙ гурӯҳбандишуда меравад — шумораи
  query собит мемонад.

Филтрҳои умумӣ (ҳама endpoint)
------------------------------
``date_from``, ``date_to``, ``project``, ``building``, ``sales_team``,
``assigned_to``, ``lead_source``, ``deal_stage``. Ҳар филтр ба субъект бо
роҳи ORM-и худи он татбиқ мешавад (масалан ``building`` барои намоиш —
``unit__building``). Филтре, ки субъект ИФОДА карда наметавонад (масалан
``building`` барои lead ё ``deal_stage`` барои lead), ба ҳамон субъект татбиқ
НАМЕШАВАД — ин дар ``_lead_q``/``_opportunity_q``/... ҳуҷҷатгузорӣ шудааст.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models import (
    Avg,
    Count,
    DateTimeField,
    DecimalField,
    DurationField,
    ExpressionWrapper,
    F,
    Min,
    Q,
    Sum,
    Value,
)
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.common import exceptions as err

from apps.crm import meta as crm_meta
from apps.crm.meta import LABEL_FALLBACK_LOCALE
from .models import (
    CRMActivity,
    DealStage,
    Lead,
    LeadSource,
    LeadStatusHistory,
    Opportunity,
    OpportunityStageHistory,
    PropertyShowing,
    SalesTeam,
    ShowingStatusHistory,
)
from .services_dictionaries import dictionary_queryset

# --- иҷозатҳо ва scope --------------------------------------------------------
VIEW_PERMISSION = "crm_analytics.view"
TEAM_PERMISSION = "crm_analytics.view_team"
COMPANY_PERMISSION = "crm_analytics.view_company"

#: Аз баланд ба паст — баландтарин иҷозати мавҷуда scope-ро муайян мекунад.
SCOPE_PERMISSIONS: tuple[str, ...] = (COMPANY_PERMISSION, TEAM_PERMISSION, VIEW_PERMISSION)

SCOPE_OWN = "own"
SCOPE_TEAM = "team"
SCOPE_COMPANY = "company"

#: Давраи пешфарз, рӯз — агар ``date_from``/``date_to`` дода нашавад.
DEFAULT_PERIOD_DAYS = 90

#: Ҳолатҳои КУШОДАи lead — барои snapshot-ҳои dashboard (unassigned/hot/overdue).
OPEN_LEAD_STATUSES: tuple[str, ...] = (
    Lead.Status.NEW,
    Lead.Status.ASSIGNED,
    Lead.Status.CONTACTED,
    Lead.Status.QUALIFIED,
)

#: Ҳолатҳои намоиш, ки ҳанӯз дар пеш истодаанд (барои ``upcoming_7_days``).
UPCOMING_SHOWING_STATUSES: tuple[str, ...] = (
    PropertyShowing.Status.SCHEDULED,
    PropertyShowing.Status.CONFIRMED,
    PropertyShowing.Status.RESCHEDULED,
)

_ZERO = Decimal("0")
_RATE_Q = Decimal("0.0001")
_UNIT_Q = Decimal("0.01")


# --- намунаҳои умумӣ ----------------------------------------------------------
def _money(value: Any) -> str:
    """Пул ҳамчун сатри 2-рақама; ``None`` -> ``"0.00"``.

    Квантизатсия ҳатмист: SQLite ҷамъро ҳамчун float бармегардонад ва бе он
    ``"120000.5"`` ва ``"120000.50"`` ду сатри гуногун мешуданд.
    """
    if value is None:
        return str(_ZERO.quantize(_UNIT_Q))
    return str(Decimal(str(value)).quantize(_UNIT_Q))


def _money_or_none(value: Any) -> str | None:
    """Пул ҳамчун сатр, вале набудани маълумот ``None`` мемонад (на 0)."""
    return None if value is None else _money(value)


def _rate(numerator: int, denominator: int) -> str:
    """Ҳиссаи 0..1 бо 4 рақам. Махраҷи 0 -> ``"0.0000"`` — БЕ тақсим ба сифр."""
    if not denominator:
        return str(_ZERO.quantize(_RATE_Q))
    return str((Decimal(numerator) / Decimal(denominator)).quantize(_RATE_Q))


def _duration_units(delta: timedelta | None, seconds_per_unit: int) -> str | None:
    """Timedelta -> сатри Decimal (рӯз ё соат); набудани маълумот -> ``None``."""
    if delta is None:
        return None
    seconds = Decimal(str(delta.total_seconds()))
    return str((seconds / Decimal(seconds_per_unit)).quantize(_UNIT_Q))


def _days(delta: timedelta | None) -> str | None:
    return _duration_units(delta, 86_400)


def _hours(delta: timedelta | None) -> str | None:
    return _duration_units(delta, 3_600)


def _stale_days() -> int:
    """Ҳадди «кӯҳна» будани deal — аз settings (env: ``CRM_STALE_DEAL_DAYS``)."""
    return int(getattr(settings, "CRM_STALE_DEAL_DAYS", 14))


def _weighted_expr() -> ExpressionWrapper:
    """``estimated_value * probability_percent / 100`` ҳамчун Decimal дар база."""
    return ExpressionWrapper(
        F("estimated_value") * F("probability_percent") / Value(Decimal("100")),
        output_field=DecimalField(max_digits=18, decimal_places=2),
    )


def _reservation_models() -> Any:
    """Import-и КАСАЛи ``apps.reservations`` — пешгирии вобастагии даврӣ.

    ``apps.reservations`` аз ``apps.crm`` вобаста аст (FK ба контакт/lead),
    бинобар ин import-и сатҳи модул дар ин ҷо давр месохт — ҳамон ҳиллаи
    ``timeline._reservation_history_model``.
    """
    from apps.reservations import models as reservation_models

    return reservation_models


# --- дархост ------------------------------------------------------------------
@dataclass(frozen=True)
class AnalyticsQuery:
    """Тамоми контексти як дархости analytics — тағйирнопазир.

    ``user_ids`` доираи permission scope аст: ``None`` — тамоми ширкат
    (scope=company); tuple — танҳо сатрҳои ба ҳамин корбарон таъиншуда.
    ``now`` лаҳзаи snapshot аст ва ошкоро дода мешавад, то ҳисобҳо дар тест
    детерминистӣ бошанд.
    """

    company: Any
    scope: str
    user_ids: tuple[Any, ...] | None
    date_from: datetime
    date_to: datetime
    now: datetime
    project_id: Any | None = None
    building_id: Any | None = None
    sales_team_id: Any | None = None
    assigned_to_id: Any | None = None
    lead_source_id: Any | None = None
    deal_stage_id: Any | None = None
    #: Локали НАМОИШ — танҳо ба матн таъсир дорад, на ба ҳисоб ва на ба филтр.
    #:
    #: Ба ``pipeline()`` лозим аст: он номи марҳиларо бармегардонад, ва номи
    #: марҳилаи СИСТЕМАВӢ дар пойгоҳ холист (ниг. ``ensure_system_deal_stages``).
    #: Бе ин майдон қубури analytics сатрҳои беном медод.
    locale: str = LABEL_FALLBACK_LOCALE


def resolve_scope(
    company: Any, actor: Any, *, has_permission
) -> tuple[str, tuple[Any, ...] | None]:
    """Scope-и амалкунандаро аз иҷозатҳои actor муайян мекунад.

    Баландтарин иҷозати мавҷуда ғолиб аст: ``view_company`` > ``view_team`` >
    ``view``. Барои ``team`` рӯйхати корбарон аз SalesTeam-ҳое ҷамъ мешавад,
    ки actor узв Ё manager-и онҳост (+ manager-ҳои ҳамон дастаҳо ва худи
    actor). Парчами ``is_active``-и даста қасдан санҷида НАМЕШАВАД: узвият
    доираи диданро медиҳад, на фаъол будани даста.

    Агар ҳеҷ яке аз се иҷозат набошад — ``PermissionDenied`` бо рӯйхати
    пурраи вариантҳо, то клиент донад кадомашро пурсад.
    """
    if has_permission(COMPANY_PERMISSION):
        return SCOPE_COMPANY, None
    if has_permission(TEAM_PERMISSION):
        team_rows = list(
            SalesTeam.objects.for_company(company)
            .filter(Q(members=actor) | Q(manager=actor))
            .values_list("id", "manager_id")
            .distinct()
        )
        team_ids = [team_id for team_id, _manager_id in team_rows]
        user_ids: set[Any] = {manager_id for _tid, manager_id in team_rows if manager_id}
        user_ids.update(
            SalesTeam.members.through.objects.filter(salesteam_id__in=team_ids).values_list(
                "user_id", flat=True
            )
        )
        user_ids.add(actor.pk)
        return SCOPE_TEAM, tuple(sorted(user_ids, key=str))
    if has_permission(VIEW_PERMISSION):
        return SCOPE_OWN, (actor.pk,)
    raise err.PermissionDenied(
        details={
            "required_permission": VIEW_PERMISSION,
            "required_any_of": list(SCOPE_PERMISSIONS),
        }
    )


def build_query(
    company: Any,
    *,
    scope: str,
    user_ids: tuple[Any, ...] | None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    now: datetime | None = None,
    project: Any = None,
    building: Any = None,
    sales_team: Any = None,
    assigned_to: Any = None,
    lead_source: Any = None,
    deal_stage: Any = None,
    locale: str = LABEL_FALLBACK_LOCALE,
) -> AnalyticsQuery:
    """``AnalyticsQuery`` месозад; давраи пешфарз — 90 рӯзи охир.

    ``date_to``-и надодашуда ба ``now`` ва ``date_from``-и надодашуда ба
    ``date_to - 90 рӯз`` баробар мешавад. Давраи амалкунанда дар ҷавоби ҳар
    endpoint ошкор мегардад.
    """
    moment = now or timezone.now()
    effective_to = date_to or moment
    effective_from = date_from or (effective_to - timedelta(days=DEFAULT_PERIOD_DAYS))
    return AnalyticsQuery(
        company=company,
        scope=scope,
        user_ids=user_ids,
        date_from=effective_from,
        date_to=effective_to,
        now=moment,
        project_id=getattr(project, "pk", project),
        building_id=getattr(building, "pk", building),
        sales_team_id=getattr(sales_team, "pk", sales_team),
        assigned_to_id=getattr(assigned_to, "pk", assigned_to),
        lead_source_id=getattr(lead_source, "pk", lead_source),
        deal_stage_id=getattr(deal_stage, "pk", deal_stage),
        locale=locale,
    )


def _envelope(query: AnalyticsQuery) -> dict[str, Any]:
    """Майдонҳои умумии ҷавоб: scope ва давраи амалкунанда."""
    return {
        "scope": query.scope,
        "date_from": query.date_from.isoformat(),
        "date_to": query.date_to.isoformat(),
    }


def _window(field: str, query: AnalyticsQuery) -> Q:
    """Тирезаи сана барои майдони додашуда — ҳарду марз ДОХИЛ (gte/lte)."""
    return Q(**{f"{field}__gte": query.date_from, f"{field}__lte": query.date_to})


# --- филтрҳои субъектҳо -------------------------------------------------------
def _scoped(query: AnalyticsQuery, field: str, prefix: str = "") -> Q:
    """Филтри permission scope + филтри ошкорои ``assigned_to`` барои субъект."""
    filters = Q()
    if query.user_ids is not None:
        filters &= Q(**{f"{prefix}{field}_id__in": list(query.user_ids)})
    if query.assigned_to_id is not None:
        filters &= Q(**{f"{prefix}{field}_id": query.assigned_to_id})
    return filters


def _joined_alive(prefix: str) -> Q:
    """Ҳангоми JOIN сатри soft-deleted-и ҷадвали ҳамсоя ошкоро истисно мешавад."""
    return Q(**{f"{prefix}deleted_at__isnull": True}) if prefix else Q()


def _lead_q(query: AnalyticsQuery, prefix: str = "") -> Q:
    """Филтрҳои lead. ``building``/``deal_stage`` барои lead ифоданашавандаанд."""
    filters = Q(**{f"{prefix}archived_at__isnull": True}) & _joined_alive(prefix)
    filters &= _scoped(query, "assigned_to", prefix)
    if query.project_id is not None:
        filters &= Q(**{f"{prefix}preferred_project_id": query.project_id})
    if query.sales_team_id is not None:
        filters &= Q(**{f"{prefix}team_id": query.sales_team_id})
    if query.lead_source_id is not None:
        filters &= Q(**{f"{prefix}source_id": query.lead_source_id})
    return filters


def _opportunity_q(query: AnalyticsQuery, prefix: str = "") -> Q:
    """Филтрҳои deal — ҳамаи ҳашт филтри умумӣ ифода мешаванд."""
    filters = Q(**{f"{prefix}archived_at__isnull": True}) & _joined_alive(prefix)
    filters &= _scoped(query, "assigned_to", prefix)
    if query.project_id is not None:
        filters &= Q(**{f"{prefix}primary_project_id": query.project_id})
    if query.building_id is not None:
        filters &= Q(**{f"{prefix}primary_unit__building_id": query.building_id})
    if query.sales_team_id is not None:
        filters &= Q(**{f"{prefix}sales_team_id": query.sales_team_id})
    if query.lead_source_id is not None:
        filters &= Q(**{f"{prefix}lead__source_id": query.lead_source_id})
    if query.deal_stage_id is not None:
        filters &= Q(**{f"{prefix}stage_id": query.deal_stage_id})
    return filters


def _activity_q(query: AnalyticsQuery) -> Q:
    """Филтрҳои фаъолият: филтрҳои лоиҳа/даста тавассути lead Ё deal-и пайваст."""
    filters = _scoped(query, "assigned_to")
    if query.project_id is not None:
        filters &= Q(opportunity__primary_project_id=query.project_id) | Q(
            lead__preferred_project_id=query.project_id
        )
    if query.building_id is not None:
        filters &= Q(opportunity__primary_unit__building_id=query.building_id)
    if query.sales_team_id is not None:
        filters &= Q(opportunity__sales_team_id=query.sales_team_id) | Q(
            lead__team_id=query.sales_team_id
        )
    if query.lead_source_id is not None:
        filters &= Q(lead__source_id=query.lead_source_id) | Q(
            opportunity__lead__source_id=query.lead_source_id
        )
    if query.deal_stage_id is not None:
        filters &= Q(opportunity__stage_id=query.deal_stage_id)
    return filters


def _showing_q(query: AnalyticsQuery, prefix: str = "") -> Q:
    """Филтрҳои намоиш: ``project``/``building`` тавассути объект (unit)."""
    filters = _joined_alive(prefix) & _scoped(query, "assigned_agent", prefix)
    if query.project_id is not None:
        filters &= Q(**{f"{prefix}unit__project_id": query.project_id})
    if query.building_id is not None:
        filters &= Q(**{f"{prefix}unit__building_id": query.building_id})
    if query.sales_team_id is not None:
        filters &= Q(**{f"{prefix}opportunity__sales_team_id": query.sales_team_id}) | Q(
            **{f"{prefix}lead__team_id": query.sales_team_id}
        )
    if query.lead_source_id is not None:
        filters &= Q(**{f"{prefix}lead__source_id": query.lead_source_id}) | Q(
            **{f"{prefix}opportunity__lead__source_id": query.lead_source_id}
        )
    if query.deal_stage_id is not None:
        filters &= Q(**{f"{prefix}opportunity__stage_id": query.deal_stage_id})
    return filters


def _reservation_q(query: AnalyticsQuery, prefix: str = "") -> Q:
    """Филтрҳои банд: ``project``/``building`` тавассути объект (unit)."""
    filters = _joined_alive(prefix) & _scoped(query, "assigned_to", prefix)
    if query.project_id is not None:
        filters &= Q(**{f"{prefix}unit__project_id": query.project_id})
    if query.building_id is not None:
        filters &= Q(**{f"{prefix}unit__building_id": query.building_id})
    if query.sales_team_id is not None:
        filters &= Q(**{f"{prefix}opportunity__sales_team_id": query.sales_team_id}) | Q(
            **{f"{prefix}lead__team_id": query.sales_team_id}
        )
    if query.lead_source_id is not None:
        filters &= Q(**{f"{prefix}lead__source_id": query.lead_source_id}) | Q(
            **{f"{prefix}opportunity__lead__source_id": query.lead_source_id}
        )
    if query.deal_stage_id is not None:
        filters &= Q(**{f"{prefix}opportunity__stage_id": query.deal_stage_id})
    return filters


# --- FUNNEL -------------------------------------------------------------------
#: Тартиби қадамҳои воронка — қарордоди устувори API.
FUNNEL_STEPS: tuple[str, ...] = (
    "lead_created",
    "contacted",
    "qualified",
    "opportunity_created",
    "showing",
    "reservation",
    "ready_for_contract",
    "won",
)


def _first_arrivals(queryset, key: str) -> dict[Any, datetime]:
    """{subject_id: аввалин расидан} — ЯК query-и гурӯҳбандишуда барои қадам."""
    return {
        row[key]: row["first_at"]
        for row in queryset.values(key).annotate(first_at=Min("created_at"))
    }


def _avg_days(pairs: list[timedelta]) -> str | None:
    """Миёнаи рӯзҳо аз рӯйхати фарқҳо; холӣ -> ``None`` (на 0)."""
    if not pairs:
        return None
    total = sum((delta.total_seconds() for delta in pairs), 0.0)
    return _days(timedelta(seconds=total / len(pairs)))


def funnel(query: AnalyticsQuery) -> dict[str, Any]:
    """Воронкаи фурӯш — ПУРРА аз ҷадвалҳои ТАЪРИХ, на аз ҳолати ҷорӣ.

    Қадамҳо: ``lead_created -> contacted -> qualified -> opportunity_created ->
    showing -> reservation -> ready_for_contract -> won``.

    Чаро аз таърих: lead-и ҳоло ``converted`` пештар аз ``contacted`` ва
    ``qualified`` гузаштааст ва бояд дар ҲАР қадами гузаштааш ҳисоб шавад —
    ҳолати ҷорӣ инро гум мекунад. Субъекте, ки таърихаш чанд бор аз як ҳолат
    гузаштааст (reopen), дар ҳамон қадам ЯК бор ҳисоб мешавад — гурӯҳбандӣ аз
    рӯи субъект (DISTINCT).

    Субъекти қадамҳо: се қадами аввал — lead (``LeadStatusHistory``); панҷ
    қадами охир — deal (``OpportunityStageHistory``, ``ShowingStatusHistory``
    ва ``ReservationStatusHistory`` тавассути deal-и пайвасташон; намоиш/банди
    БЕ deal ба воронка намеафтад, зеро занҷири қадамҳоро пайваст карда
    намешавад). Қадами ``reservation`` танҳо гузариш ба ҳолати банднигоҳдоранда
    (``pending``/``active``/``confirmed``)-ро мешуморад — ``draft`` банд нест.

    Барои ҳар қадам: ``count``, ``conversion_from_previous`` ва
    ``conversion_from_start`` (ҳиссаи 0..1, махраҷи 0 -> "0.0000"),
    ``drop_off`` (фарқи миқдорӣ аз қадами пешина) ва ``avg_transition_days`` —
    миёнаи фарқи АВВАЛИН расидан ба қадам аз аввалин расидан ба қадами пешина,
    танҳо аз рӯи субъектҳое, ки ҳарду қадамро ДАР ДАВРАИ филтр доранд
    (набудани ҷуфт -> ``None``).
    """
    reservations = _reservation_models()

    lead_history = (
        LeadStatusHistory.objects.for_company(query.company)
        .filter(_window("created_at", query))
        .filter(_lead_q(query, "lead__"))
    )
    opportunity_history = (
        OpportunityStageHistory.objects.for_company(query.company)
        .filter(_window("created_at", query))
        .filter(_opportunity_q(query, "opportunity__"))
    )

    lead_created = _first_arrivals(lead_history.filter(from_status=""), "lead_id")
    contacted = _first_arrivals(lead_history.filter(to_status=Lead.Status.CONTACTED), "lead_id")
    qualified = _first_arrivals(lead_history.filter(to_status=Lead.Status.QUALIFIED), "lead_id")

    # Сатри аввали таърихи deal (аз конверсия ё сохтани мустақим).
    opportunity_created: dict[Any, datetime] = {}
    opportunity_lead: dict[Any, Any] = {}
    creation_rows = (
        opportunity_history.filter(from_status="", from_stage__isnull=True)
        .values("opportunity_id", "opportunity__lead_id")
        .annotate(first_at=Min("created_at"))
    )
    for row in creation_rows:
        opportunity_created[row["opportunity_id"]] = row["first_at"]
        opportunity_lead[row["opportunity_id"]] = row["opportunity__lead_id"]

    showing = _first_arrivals(
        ShowingStatusHistory.objects.for_company(query.company)
        .filter(_window("created_at", query))
        .filter(showing__opportunity__isnull=False)
        .filter(_joined_alive("showing__"))
        .filter(_opportunity_q(query, "showing__opportunity__")),
        "showing__opportunity_id",
    )
    reservation = _first_arrivals(
        reservations.ReservationStatusHistory.objects.for_company(query.company)
        .filter(_window("created_at", query))
        .filter(to_status__in=reservations.ACTIVE_RESERVATION_STATUSES)
        .filter(reservation__opportunity__isnull=False)
        .filter(_joined_alive("reservation__"))
        .filter(_opportunity_q(query, "reservation__opportunity__")),
        "reservation__opportunity_id",
    )
    ready_for_contract = _first_arrivals(
        opportunity_history.filter(to_stage__code=DealStage.Code.READY_FOR_CONTRACT),
        "opportunity_id",
    )
    won = _first_arrivals(
        opportunity_history.filter(
            Q(to_status=Opportunity.Status.WON) | Q(to_stage__code=DealStage.Code.WON)
        ),
        "opportunity_id",
    )

    # (ном, аввалин расиданҳо, аввалин расиданҳои қадами пешина, харитаи калид)
    # ``key_map`` калиди субъекти қадами ҷориро ба калиди қадами пешина мегардонад
    # (танҳо дар марзи lead -> deal лозим аст).
    chain: list[tuple[str, dict[Any, datetime], dict[Any, datetime] | None, dict[Any, Any] | None]]
    chain = [
        ("lead_created", lead_created, None, None),
        ("contacted", contacted, lead_created, None),
        ("qualified", qualified, contacted, None),
        ("opportunity_created", opportunity_created, qualified, opportunity_lead),
        ("showing", showing, opportunity_created, None),
        ("reservation", reservation, showing, None),
        ("ready_for_contract", ready_for_contract, reservation, None),
        ("won", won, ready_for_contract, None),
    ]

    start_count = len(lead_created)
    steps: list[dict[str, Any]] = []
    previous_count = 0
    for name, arrivals, previous, key_map in chain:
        count = len(arrivals)
        if previous is None:
            conversion_prev = _rate(count, count)  # қадами аввал нисбат ба худ
            drop_off = 0
            avg_transition = None
        else:
            conversion_prev = _rate(count, previous_count)
            drop_off = previous_count - count
            deltas: list[timedelta] = []
            for subject_id, arrived_at in arrivals.items():
                prev_key = key_map.get(subject_id) if key_map is not None else subject_id
                prev_at = previous.get(prev_key) if prev_key is not None else None
                if prev_at is not None:
                    deltas.append(arrived_at - prev_at)
            avg_transition = _avg_days(deltas)
        steps.append(
            {
                "step": name,
                "count": count,
                "conversion_from_previous": conversion_prev,
                "conversion_from_start": _rate(count, start_count),
                "drop_off": drop_off,
                "avg_transition_days": avg_transition,
            }
        )
        previous_count = count

    return {**_envelope(query), "steps": steps}


# --- PIPELINE -----------------------------------------------------------------
def pipeline(query: AnalyticsQuery) -> dict[str, Any]:
    """Қубури фурӯш: барои ҳар марҳилаи ФАЪОЛи кушода — арзиш ва синну сол.

    Танҳо deal-ҳои OPEN (на архивӣ) ҳисоб мешаванд; марҳилаҳои хотимавӣ
    (``is_closed=True``) дар рӯйхат нестанд — deal-и кушода дар онҳо буда
    наметавонад.

    *** Таърифи STALE ***: deal-и OPEN, ки (``next_action_at < now``) Ё
    (``next_action_at IS NULL`` ВА ``updated_at < now - CRM_STALE_DEAL_DAYS``
    рӯз). Ҳадди рӯзҳо аз settings меояд (env: ``CRM_STALE_DEAL_DAYS``,
    пешфарз 14) ва таъриф дар ҷавоб (``stale_definition``) ошкор мешавад.

    ``weighted_value`` дар БАЗА ҳисоб мешавад:
    ``Sum(estimated_value * probability_percent / 100)`` бо DecimalField.
    ``expected_close_value`` — ҷамъи deal-ҳое, ки ``expected_close_date``
    дар давраи филтр аст.
    """
    stale_days = _stale_days()
    stale_cutoff = query.now - timedelta(days=stale_days)
    stale_q = Q(next_action_at__lt=query.now) | Q(
        next_action_at__isnull=True, updated_at__lt=stale_cutoff
    )
    close_window = Q(
        expected_close_date__gte=query.date_from.date(),
        expected_close_date__lte=query.date_to.date(),
    )
    age_expr = ExpressionWrapper(
        Value(query.now, output_field=DateTimeField()) - F("stage_entered_at"),
        output_field=DurationField(),
    )

    rows = (
        Opportunity.objects.for_company(query.company)
        .filter(status=Opportunity.Status.OPEN)
        .filter(_opportunity_q(query))
        .values("stage_id")
        .annotate(
            deal_count=Count("id"),
            total_value=Sum("estimated_value"),
            weighted_value=Sum(_weighted_expr()),
            average_value=Avg("estimated_value"),
            average_age=Avg(age_expr, filter=Q(stage_entered_at__isnull=False)),
            stale_count=Count("id", filter=stale_q),
            expected_close_value=Sum("estimated_value", filter=close_window),
        )
    )
    by_stage = {row["stage_id"]: row for row in rows}

    stages = [
        stage for stage in dictionary_queryset(DealStage, query.company) if not stage.is_closed
    ]

    stage_rows: list[dict[str, Any]] = []
    for stage in stages:
        row = by_stage.get(stage.pk, {})
        stage_rows.append(
            {
                "stage": {
                    "id": str(stage.pk),
                    "code": stage.code,
                    "name": crm_meta.deal_stage_name(stage, query.locale),
                },
                "deal_count": row.get("deal_count", 0),
                "total_value": _money(row.get("total_value")),
                "weighted_value": _money(row.get("weighted_value")),
                "average_value": _money_or_none(row.get("average_value")),
                "average_age_days": _days(row.get("average_age")),
                "stale_count": row.get("stale_count", 0),
                "expected_close_value": _money(row.get("expected_close_value")),
            }
        )

    return {
        **_envelope(query),
        "stale_days": stale_days,
        "stale_definition": (
            "Deal-и OPEN, ки (next_action_at < now) Ё (next_action_at IS NULL "
            f"ВА updated_at < now - {stale_days} рӯз)."
        ),
        "stages": stage_rows,
    }


# --- SOURCES ------------------------------------------------------------------
def sources(query: AnalyticsQuery) -> dict[str, Any]:
    """Самаранокии ҳар манбаи lead — когорта: lead-ҳои ДАР ДАВРА сохташуда.

    Ҳамаи метрикҳо аз як когорта ҳисоб мешаванд (lead-ҳое, ки ``created_at``
    дар давра аст), то «100 lead, 200 deal»-и бемаъно пайдо нашавад. Deal ва
    банд тавассути ``lead``-и худ ба манбаъ пайваст мешаванд; scope низ ба
    ЛИДи когорта татбиқ мешавад, то ҳисобҳо мувофиқ монанд.

    Се query-и ҷудогона (lead / deal / банд) ҚАСДАН: ҷамъи ду JOIN-и
    бисёрқимата дар як query сатрҳоро зарб мекард ва ``Sum`` дурӯғ мешуд.

    Lead-и БЕ манбаъ гум намешавад: он дар сатри
    ``{"source": null, "code": "unknown"}`` ҷамъ мешавад.
    ``conversion_rate`` = won/lead (ҳиссаи 0..1; lead=0 -> "0.0000").
    """
    cohort_window = _window("created_at", query)
    lead_rows = {
        row["source_id"]: row
        for row in Lead.objects.for_company(query.company)
        .filter(cohort_window)
        .filter(_lead_q(query))
        .values("source_id")
        .annotate(
            lead_count=Count("id"),
            qualified_count=Count("id", filter=Q(qualified_at__isnull=False)),
        )
    }

    cohort_lead_q = _window("lead__created_at", query) & _lead_q(query, "lead__")
    opportunity_qs = Opportunity.objects.for_company(query.company).filter(
        archived_at__isnull=True, lead__isnull=False
    )
    if query.deal_stage_id is not None:
        opportunity_qs = opportunity_qs.filter(stage_id=query.deal_stage_id)
    opportunity_rows = {
        row["lead__source_id"]: row
        for row in opportunity_qs.filter(cohort_lead_q)
        .values("lead__source_id")
        .annotate(
            opportunity_count=Count("id"),
            won_count=Count("id", filter=Q(status=Opportunity.Status.WON)),
            pipeline_value=Sum("estimated_value", filter=Q(status=Opportunity.Status.OPEN)),
            average_deal_value=Avg("estimated_value"),
        )
    }

    reservations = _reservation_models()
    reservation_rows = {
        row["lead__source_id"]: row
        for row in reservations.Reservation.objects.for_company(query.company)
        .filter(lead__isnull=False)
        .filter(cohort_lead_q)
        .values("lead__source_id")
        .annotate(reservation_count=Count("id"))
    }

    def _row(source_id: Any, code: str, name: str) -> dict[str, Any]:
        lead_row = lead_rows.get(source_id, {})
        opp_row = opportunity_rows.get(source_id, {})
        res_row = reservation_rows.get(source_id, {})
        lead_count = lead_row.get("lead_count", 0)
        won_count = opp_row.get("won_count", 0)
        return {
            "source": None if source_id is None else str(source_id),
            "code": code,
            "name": name,
            "lead_count": lead_count,
            "qualified_count": lead_row.get("qualified_count", 0),
            "opportunity_count": opp_row.get("opportunity_count", 0),
            "reservation_count": res_row.get("reservation_count", 0),
            "won_count": won_count,
            "conversion_rate": _rate(won_count, lead_count),
            "pipeline_value": _money(opp_row.get("pipeline_value")),
            "average_deal_value": _money_or_none(opp_row.get("average_deal_value")),
        }

    # Сатрҳои ғайрифаъол ҳам ба реестр меоянд: lead-ҳои кӯҳна ба онҳо истинод
    # мекунанд ва набудани сатр маълумотро «гум» мекард.
    registry = list(dictionary_queryset(LeadSource, query.company, include_inactive=True))
    rows = [_row(source.pk, source.code, source.name) for source in registry]
    rows.append(_row(None, "unknown", "Номаълум"))

    return {**_envelope(query), "sources": rows}


# --- AGENTS -------------------------------------------------------------------
def agents(query: AnalyticsQuery) -> dict[str, Any]:
    """Самаранокии ҳар agent — панҷ query-и гурӯҳбандишуда + ҳалли номҳо.

    Таърифҳо (ҳар кадом дар як aggregate):

    * ``assigned_leads`` — lead-ҳои дар ДАВРА сохташудаи ба agent таъиншуда;
      ``new_leads`` — қисми ҳоло дар ҳолати ``new``-и ҳамон когорта;
      ``qualified_leads`` — lead-ҳои agent бо ``qualified_at`` дар давра;
    * ``active_deals``/``pipeline_value``/``weighted_value`` — snapshot-и
      deal-ҳои OPEN (бе филтри сана);
    * ``activities_completed`` — ``completed_at`` дар давра;
      ``overdue_activities`` — snapshot: planned/in_progress, ки вақташон
      (``scheduled_end``, набошад — ``scheduled_start``) гузаштааст;
    * ``showings_completed`` — намоишҳои COMPLETED бо ``scheduled_start`` дар
      давра; ``reservations_created``/``reservations_confirmed`` — аз рӯи
      ``created_at``/``confirmed_at`` дар давра;
    * ``conversion_rate`` — deal-ҳои дар давра бурдашуда / assigned_leads
      (ҳиссаи 0..1, махраҷи 0 -> "0.0000");
    * ``avg_first_response_hours`` — миёнаи ``first_contact_at - created_at``
      барои когортаи lead-ҳо; агар маълумот набошад — ``null``, на 0.

    Рӯйхати agent-ҳо: дар scope-и own/team — маҳз корбарони scope (ҳатто бо
    сифрҳо); дар scope-и company — ҳамаи аъзоёни фаъоли ширкат + ҳар корбаре,
    ки дар маълумот вомехӯрад.
    """
    first_response_expr = ExpressionWrapper(
        F("first_contact_at") - F("created_at"), output_field=DurationField()
    )
    lead_rows = {
        row["assigned_to_id"]: row
        for row in Lead.objects.for_company(query.company)
        .filter(assigned_to__isnull=False)
        .filter(_lead_q(query))
        .values("assigned_to_id")
        .annotate(
            assigned_leads=Count("id", filter=_window("created_at", query)),
            new_leads=Count("id", filter=_window("created_at", query) & Q(status=Lead.Status.NEW)),
            qualified_leads=Count("id", filter=_window("qualified_at", query)),
            avg_first_response=Avg(
                first_response_expr,
                filter=_window("created_at", query) & Q(first_contact_at__isnull=False),
            ),
        )
    }

    opportunity_rows = {
        row["assigned_to_id"]: row
        for row in Opportunity.objects.for_company(query.company)
        .filter(assigned_to__isnull=False)
        .filter(_opportunity_q(query))
        .values("assigned_to_id")
        .annotate(
            active_deals=Count("id", filter=Q(status=Opportunity.Status.OPEN)),
            pipeline_value=Sum("estimated_value", filter=Q(status=Opportunity.Status.OPEN)),
            weighted_value=Sum(_weighted_expr(), filter=Q(status=Opportunity.Status.OPEN)),
            won_in_period=Count(
                "id",
                filter=Q(status=Opportunity.Status.WON) & _window("won_at", query),
            ),
        )
    }

    overdue_q = Q(status__in=(CRMActivity.Status.PLANNED, CRMActivity.Status.IN_PROGRESS)) & (
        Q(scheduled_end__lt=query.now)
        | Q(scheduled_end__isnull=True, scheduled_start__lt=query.now)
    )
    activity_rows = {
        row["assigned_to_id"]: row
        for row in CRMActivity.objects.for_company(query.company)
        .filter(assigned_to__isnull=False)
        .filter(_activity_q(query))
        .values("assigned_to_id")
        .annotate(
            activities_completed=Count(
                "id",
                filter=Q(status=CRMActivity.Status.COMPLETED) & _window("completed_at", query),
            ),
            overdue_activities=Count("id", filter=overdue_q),
        )
    }

    showing_rows = {
        row["assigned_agent_id"]: row
        for row in PropertyShowing.objects.for_company(query.company)
        .filter(assigned_agent__isnull=False)
        .filter(_showing_q(query))
        .values("assigned_agent_id")
        .annotate(
            showings_completed=Count(
                "id",
                filter=Q(status=PropertyShowing.Status.COMPLETED)
                & _window("scheduled_start", query),
            )
        )
    }

    reservations = _reservation_models()
    reservation_rows = {
        row["assigned_to_id"]: row
        for row in reservations.Reservation.objects.for_company(query.company)
        .filter(assigned_to__isnull=False)
        .filter(_reservation_q(query))
        .values("assigned_to_id")
        .annotate(
            reservations_created=Count("id", filter=_window("created_at", query)),
            reservations_confirmed=Count("id", filter=_window("confirmed_at", query)),
        )
    }

    if query.user_ids is not None:
        agent_ids: set[Any] = set(query.user_ids)
    else:
        from apps.memberships.models import Membership

        agent_ids = set(
            Membership.objects.for_company(query.company)
            .filter(status=Membership.Status.ACTIVE)
            .values_list("user_id", flat=True)
        )
        # Корбаре, ки дигар узв нест, вале дар маълумот ҳаст, гум намешавад.
        for grouped in (
            lead_rows,
            opportunity_rows,
            activity_rows,
            showing_rows,
            reservation_rows,
        ):
            agent_ids.update(key for key in grouped if key is not None)

    names = {
        str(pk): (f"{first} {last}".strip() or email)
        for pk, first, last, email in get_user_model()
        .objects.filter(pk__in=agent_ids)
        .values_list("id", "first_name", "last_name", "email")
    }

    agent_list: list[dict[str, Any]] = []
    for agent_id in agent_ids:
        lead_row = lead_rows.get(agent_id, {})
        opp_row = opportunity_rows.get(agent_id, {})
        act_row = activity_rows.get(agent_id, {})
        show_row = showing_rows.get(agent_id, {})
        res_row = reservation_rows.get(agent_id, {})
        assigned = lead_row.get("assigned_leads", 0)
        won = opp_row.get("won_in_period", 0)
        agent_list.append(
            {
                "agent": {
                    "id": str(agent_id),
                    "display_name": names.get(str(agent_id), str(agent_id)),
                },
                "assigned_leads": assigned,
                "new_leads": lead_row.get("new_leads", 0),
                "qualified_leads": lead_row.get("qualified_leads", 0),
                "active_deals": opp_row.get("active_deals", 0),
                "pipeline_value": _money(opp_row.get("pipeline_value")),
                "weighted_value": _money(opp_row.get("weighted_value")),
                "activities_completed": act_row.get("activities_completed", 0),
                "overdue_activities": act_row.get("overdue_activities", 0),
                "showings_completed": show_row.get("showings_completed", 0),
                "reservations_created": res_row.get("reservations_created", 0),
                "reservations_confirmed": res_row.get("reservations_confirmed", 0),
                "conversion_rate": _rate(won, assigned),
                "avg_first_response_hours": _hours(lead_row.get("avg_first_response")),
            }
        )
    # Тартиби детерминистӣ: ном, баъд ID — ду agent-и ҳамном ҷои худро
    # намеғалтонанд.
    agent_list.sort(key=lambda row: (row["agent"]["display_name"], row["agent"]["id"]))

    return {**_envelope(query), "agents": agent_list}


# --- ACTIVITIES ---------------------------------------------------------------
def activities(query: AnalyticsQuery) -> dict[str, Any]:
    """Фаъолият: тақсимот аз рӯи ҳолат, анҷомшуда ва мӯҳлатгузашта.

    * ``by_status`` — фаъолиятҳои дар ДАВРА сохташуда (``created_at``),
      гурӯҳбандӣ аз рӯи ҳолати ҷорӣ; ҳар панҷ ҳолат ҳамеша дар ҷавоб ҳаст
      (набошад — 0);
    * ``completed_in_period`` — ``completed_at`` дар давра;
    * ``overdue_now`` — SNAPSHOT (бе филтри сана): planned/in_progress, ки
      вақташон (``scheduled_end``, набошад — ``scheduled_start``) гузаштааст;
    * ``avg_completion_hours`` — миёнаи ``completed_at - created_at`` барои
      анҷомшудаҳои давра; набудани маълумот -> ``null``.
    """
    base = CRMActivity.objects.for_company(query.company).filter(_activity_q(query))

    by_status = {str(value): 0 for value in CRMActivity.Status.values}
    for row in base.filter(_window("created_at", query)).values("status").annotate(n=Count("id")):
        by_status[str(row["status"])] = row["n"]

    overdue_q = Q(status__in=(CRMActivity.Status.PLANNED, CRMActivity.Status.IN_PROGRESS)) & (
        Q(scheduled_end__lt=query.now)
        | Q(scheduled_end__isnull=True, scheduled_start__lt=query.now)
    )
    completion_expr = ExpressionWrapper(
        F("completed_at") - F("created_at"), output_field=DurationField()
    )
    completed_q = Q(status=CRMActivity.Status.COMPLETED) & _window("completed_at", query)
    aggregate = base.aggregate(
        completed_in_period=Count("id", filter=completed_q),
        overdue_now=Count("id", filter=overdue_q),
        avg_completion=Avg(completion_expr, filter=completed_q),
    )

    return {
        **_envelope(query),
        "by_status": by_status,
        "completed_in_period": aggregate["completed_in_period"] or 0,
        "overdue_now": aggregate["overdue_now"] or 0,
        "avg_completion_hours": _hours(aggregate["avg_completion"]),
    }


# --- SHOWINGS -----------------------------------------------------------------
def showings(query: AnalyticsQuery) -> dict[str, Any]:
    """Намоишҳо: тақсимот аз рӯи ҳолат, натиҷа ва ояндаи наздик.

    * ``by_status`` — намоишҳои бо ``scheduled_start`` дар давра, аз рӯи
      ҳолати ҷорӣ; ҳар шаш ҳолат ҳамеша дар ҷавоб ҳаст;
    * ``no_show_rate`` — no_show / ҳамаи намоишҳои давра (ҳиссаи 0..1,
      махраҷи 0 -> "0.0000");
    * ``completed_in_period`` — аз ҶАДВАЛИ ТАЪРИХ: намоишҳое, ки маҳз дар
      давра ба ``completed`` гузаштаанд (новобаста аз санаи таъиншуда);
    * ``upcoming_7_days`` — SNAPSHOT: scheduled/confirmed/rescheduled бо
      оғоз дар 7 рӯзи оянда.
    """
    base = PropertyShowing.objects.for_company(query.company).filter(_showing_q(query))

    by_status = {str(value): 0 for value in PropertyShowing.Status.values}
    for row in (
        base.filter(_window("scheduled_start", query)).values("status").annotate(n=Count("id"))
    ):
        by_status[str(row["status"])] = row["n"]
    total = sum(by_status.values())
    no_show = by_status[str(PropertyShowing.Status.NO_SHOW)]

    completed_in_period = (
        ShowingStatusHistory.objects.for_company(query.company)
        .filter(_window("created_at", query))
        .filter(to_status=PropertyShowing.Status.COMPLETED)
        .filter(_showing_q(query, "showing__"))
        .values("showing_id")
        .distinct()
        .count()
    )

    upcoming = base.filter(
        status__in=UPCOMING_SHOWING_STATUSES,
        scheduled_start__gte=query.now,
        scheduled_start__lt=query.now + timedelta(days=7),
    ).count()

    return {
        **_envelope(query),
        "by_status": by_status,
        "total_in_period": total,
        "no_show_rate": _rate(no_show, total),
        "completed_in_period": completed_in_period,
        "upcoming_7_days": upcoming,
    }


# --- RESERVATIONS -------------------------------------------------------------
def reservations(query: AnalyticsQuery) -> dict[str, Any]:
    """Бандҳо: snapshot-и ҶОРӢ ва метрикаи ТАЪРИХИИ давра — ҚАСДАН ҷудо.

    ``current`` (бе филтри сана — ҳолати ҳозира):

    * ``active_holds`` — бандҳо дар ҳолати банднигоҳдоранда
      (``pending``/``active``/``confirmed``);
    * ``expiring_soon`` — қисми онҳо, ки мӯҳлаташон дар 24 соати оянда;
    * ``reserved_inventory_value`` — ҷамъи ``final_price_snapshot``-и фаъолҳо.

    ``period`` (дар давраи филтр):

    * ``confirmed``/``expired``/``cancelled``/``released`` — аз рӯи
      timestamp-и дахлдор (``confirmed_at``/``expired_at``/...);
    * ``avg_hold_duration_hours`` — миёнаи (лаҳзаи хотима − ``hold_started_at``)
      барои бандҳое, ки дар давра хотима ёфтаанд; набудани маълумот -> ``null``;
    * ``confirmation_rate``/``expiry_rate`` — ҳисса аз ҳамаи хотимаҳои давра
      (махраҷи 0 -> "0.0000").

    Ҷудокунӣ ба ду гурӯҳ қасдан аст: snapshot бо метрикаи таърихӣ омехта
    намешавад — «3 банди фаъол» ва «5 банди дар давра тасдиқшуда» ҷавоби ду
    саволи гуногунанд.
    """
    reservation_models = _reservation_models()
    reservation_model = reservation_models.Reservation
    active_statuses = reservation_models.ACTIVE_RESERVATION_STATUSES

    base = reservation_model.objects.for_company(query.company).filter(_reservation_q(query))

    active_q = Q(status__in=active_statuses)
    current = base.aggregate(
        active_holds=Count("id", filter=active_q),
        expiring_soon=Count(
            "id",
            filter=active_q
            & Q(
                hold_expires_at__gte=query.now,
                hold_expires_at__lte=query.now + timedelta(hours=24),
            ),
        ),
        reserved_inventory_value=Sum("final_price_snapshot", filter=active_q),
    )

    confirmed_q = _window("confirmed_at", query)
    expired_q = _window("expired_at", query)
    cancelled_q = _window("cancelled_at", query)
    released_q = _window("released_at", query)
    ended_q = confirmed_q | expired_q | cancelled_q | released_q
    hold_expr = ExpressionWrapper(
        Coalesce(F("confirmed_at"), F("expired_at"), F("cancelled_at"), F("released_at"))
        - F("hold_started_at"),
        output_field=DurationField(),
    )
    period = base.aggregate(
        confirmed=Count("id", filter=confirmed_q),
        expired=Count("id", filter=expired_q),
        cancelled=Count("id", filter=cancelled_q),
        released=Count("id", filter=released_q),
        avg_hold=Avg(hold_expr, filter=ended_q & Q(hold_started_at__isnull=False)),
    )
    confirmed = period["confirmed"] or 0
    expired = period["expired"] or 0
    cancelled = period["cancelled"] or 0
    released = period["released"] or 0
    ended_total = confirmed + expired + cancelled + released

    return {
        **_envelope(query),
        "current": {
            "active_holds": current["active_holds"] or 0,
            "expiring_soon": current["expiring_soon"] or 0,
            "reserved_inventory_value": _money(current["reserved_inventory_value"]),
        },
        "period": {
            "confirmed": confirmed,
            "expired": expired,
            "cancelled": cancelled,
            "released": released,
            "avg_hold_duration_hours": _hours(period["avg_hold"]),
            "confirmation_rate": _rate(confirmed, ended_total),
            "expiry_rate": _rate(expired, ended_total),
        },
    }


# --- SUMMARY ------------------------------------------------------------------
def summary(query: AnalyticsQuery) -> dict[str, Any]:
    """Рақамҳои асосии dashboard — панҷ query-и aggregate.

    Метрикаи давра: ``new_leads`` (сохташуда дар давра), ``won_this_period``
    (``won_at`` дар давра), ``conversion_rate`` = won/new (0..1, махраҷи 0 ->
    "0.0000"). Боқӣ SNAPSHOT-и ҳозира: ``unassigned_leads``/``hot_leads``/
    ``overdue_followups`` танҳо lead-ҳои КУШОДА; ``today_*`` — оғоз дар рӯзи
    ҷории минтақаи вақти лоиҳа; ``active_holds``/``expiring_holds`` — ҳамон
    таърифи endpoint-и reservations; ``pipeline_value``/``weighted_pipeline_value``
    — deal-ҳои OPEN.
    """
    reservation_models = _reservation_models()
    active_statuses = reservation_models.ACTIVE_RESERVATION_STATUSES

    lead_agg = (
        Lead.objects.for_company(query.company)
        .filter(_lead_q(query))
        .aggregate(
            new_leads=Count("id", filter=_window("created_at", query)),
            unassigned_leads=Count(
                "id",
                filter=Q(assigned_to__isnull=True, status__in=OPEN_LEAD_STATUSES),
            ),
            hot_leads=Count(
                "id",
                filter=Q(temperature=Lead.Temperature.HOT, status__in=OPEN_LEAD_STATUSES),
            ),
            overdue_followups=Count(
                "id",
                filter=Q(next_follow_up_at__lt=query.now, status__in=OPEN_LEAD_STATUSES),
            ),
        )
    )

    opportunity_agg = (
        Opportunity.objects.for_company(query.company)
        .filter(_opportunity_q(query))
        .aggregate(
            pipeline_value=Sum("estimated_value", filter=Q(status=Opportunity.Status.OPEN)),
            weighted_pipeline_value=Sum(_weighted_expr(), filter=Q(status=Opportunity.Status.OPEN)),
            won_this_period=Count(
                "id",
                filter=Q(status=Opportunity.Status.WON) & _window("won_at", query),
            ),
        )
    )

    local_now = timezone.localtime(query.now)
    day_start = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end = day_start + timedelta(days=1)
    today_q = Q(scheduled_start__gte=day_start, scheduled_start__lt=day_end)

    today_activities = (
        CRMActivity.objects.for_company(query.company)
        .filter(_activity_q(query))
        .filter(today_q)
        .count()
    )
    today_showings = (
        PropertyShowing.objects.for_company(query.company)
        .filter(_showing_q(query))
        .filter(today_q)
        .count()
    )

    active_q = Q(status__in=active_statuses)
    reservation_agg = (
        reservation_models.Reservation.objects.for_company(query.company)
        .filter(_reservation_q(query))
        .aggregate(
            active_holds=Count("id", filter=active_q),
            expiring_holds=Count(
                "id",
                filter=active_q
                & Q(
                    hold_expires_at__gte=query.now,
                    hold_expires_at__lte=query.now + timedelta(hours=24),
                ),
            ),
        )
    )

    new_leads = lead_agg["new_leads"] or 0
    won_this_period = opportunity_agg["won_this_period"] or 0

    return {
        **_envelope(query),
        "new_leads": new_leads,
        "unassigned_leads": lead_agg["unassigned_leads"] or 0,
        "hot_leads": lead_agg["hot_leads"] or 0,
        "overdue_followups": lead_agg["overdue_followups"] or 0,
        "today_activities": today_activities,
        "today_showings": today_showings,
        "active_holds": reservation_agg["active_holds"] or 0,
        "expiring_holds": reservation_agg["expiring_holds"] or 0,
        "pipeline_value": _money(opportunity_agg["pipeline_value"]),
        "weighted_pipeline_value": _money(opportunity_agg["weighted_pipeline_value"]),
        "won_this_period": won_this_period,
        "conversion_rate": _rate(won_this_period, new_leads),
    }
