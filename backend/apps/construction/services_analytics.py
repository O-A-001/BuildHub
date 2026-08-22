"""Муҳаррики dashboard, analytics ва timeline-и сохтмон (Phase 5.9).

Ин модул ФУНКСИЯҲОИ ХОЛИСИ ҳисоб дорад: ҳар кадом ``AnalyticsQuery``-ро
мегирад ва ``dict``-и JSON-бехатар бармегардонад. View танҳо иҷозат, тафтиши
параметр, ҳалли истинодҳо ва render мекунад — ҳеҷ мантиқи ҳисоб дар қабати
намоиш нест.

*** ЧАРО ҲАМА ЧИЗ AGGREGATE АСТ, НА ДАВР АЗ РӮИ САТРҲО ***

Dashboard-и сохтмон болои ҳашт домен меистад ва ҳар доменаш даҳҳо ҳазор сатр
дорад. Ҳисоби «дар Python давр задан» ин ҷо на суст, балки НОМУМКИН аст:
саҳифаи dashboard бо 50 лоиҳа даҳҳо ҳазор пурсиш мезад. Бинобар ин ҳар
метрика бо ``Count``/``Sum``/``Avg`` ва ``filter=Q(...)`` дар ЯК пурсиш ҳисоб
мешавад ва БУҶЕТИ ПУРСИШИ ҳар endpoint СОБИТ аст — аз шумораи лоиҳа, гиреҳ,
вазифа ё нуқс вобаста НЕСТ. Буҷети ҳар функсия дар docstring-и он навишта
шудааст ва тестҳо онро бо ``django_assert_num_queries`` мустаҳкам мекунанд.

*** ЧАРО ЧАНД ПУРСИШ, НА ЯК ***

Ҷамъи ду ҷадвали фарзанд (масалан коргарон ва техника) дар ЯК пурсиш ҒАЛАТ
мешавад: ҳар JOIN сатрҳои тарафи дигарро такрор мекунад ва ``Sum`` чанд
баробар зиёд мешавад. Бинобар ин ҳар ҷадвали яктарафа пурсиши ҶУДОГОНАИ худро
мегирад — ин на «сарфи назар аз буҷет», балки шарти дурустии рақам аст.

*** ЧАРО ДАВРАИ ПЕШФАРЗ НЕСТ ***

Дар CRM давраи пешфарзи 90-рӯза мантиқӣ буд (lead ҳодисаи гузашта аст). Дар
сохтмон бошад нисфи маълумот дар ОЯНДА аст: ҷадвал, marra ва мӯҳлат. Давраи
пешфарзи «90 рӯзи охир» тамоми нақшаи ояндаро аз dashboard мебаровард ва
сарпараст холигии сохтаро ҳамчун «кор нест» мехонд. Бинобар ин ``date_from``/
``date_to`` ИХТИЁРӢ мебошанд ва набудани онҳо маънои «бе маҳдудияти сана»-ро
дорад. Ягона истисно ``missing_days``-и ҳисоботи рӯзона аст — «фаромӯшшуда»
бе давраи маҳдуд маъно надорад (ниг. ``daily_reports``).

*** ЧАРО ФИЛТР ДАР ҲАМА ҶО ТАТБИҚ НАМЕШАВАД ***

Филтрҳо (``project``, ``building``, ``phase``, ``work_package``, ``manager``,
``status``, ``severity``) ба ҳар субъект бо роҳи ORM-и ХУДИ он татбиқ
мешаванд. Агар субъект филтрро ИФОДА карда натавонад (масалан ``building``
барои marra, ки ҷойгиршавӣ надорад), филтр ба ҳамон субъект татбиқ
НАМЕШАВАД — ин дар ``_*_q`` ҳуҷҷатгузорӣ шудааст ва дар ҷавоб (``filters``)
ошкор мегардад. Пинҳон кардани ин ҳақиқат хатарноктар мебуд: филтри хомӯшона
ба ноль табдилшаванда саҳифаи «маълумот нест»-и дурӯғ медод.

*** БА КАДОМ САНА ТИРЕЗА ЧАСПИДААСТ ***

Ҳар домен санаи МАЪНОДОРИ худро дорад ва як майдони умумӣ («сохта шуд») барои
ҳама ғалат мебуд: нуқс дар майдон як ҳафта пеш аз воридкунӣ ошкор мешавад,
ҳисоботи рӯзона санаи РӮЗи худро дорад ва marra умуман дар оянда аст. Ҷадвал:

=====================  ==========================================
субъект                майдони тиреза
=====================  ==========================================
пешрафт (сурат)        ``snapshot_date``
сатри ҷадвал           ``planned_end``
marra                  ``planned_date``
вазифа                 БЕ тиреза (``*_in_period`` майдони худро дорад)
ҳисоботи рӯзона        ``report_date``
санҷиш                 ``created_at``
нуқс                   ``detected_at`` (лаҳзаи ОШКОРШАВӢ, на сабт)
ҳуҷҷат                 ``created_at``
timeline               ``occurred_at``
=====================  ==========================================

Вазифа қасдан берун аст: ``overdue``/``blocked`` саволи «ҲОЛО чӣ қадар кор
мемонад» мебошанд ва вазифаи соли гузашта кушода монда маҳз ҳамон рақамест,
ки dashboard бояд нишон диҳад. Метрикаҳои давраи вазифа алоҳида ва бо номи
ошкорои ``*_in_period`` оварда мешаванд.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from django.conf import settings as django_settings
from django.core.cache import cache
from django.db.models import (
    Avg,
    Count,
    DateField,
    DecimalField,
    DurationField,
    ExpressionWrapper,
    F,
    Max,
    Q,
    QuerySet,
    Sum,
    Value,
)
from django.utils import timezone

from apps.permissions.services import authz

from .models import ConstructionProjectSettings, ConstructionStatusHistory, WorkBreakdownNode
from .models_daily import (
    DailyReportEquipmentEntry,
    DailyReportIssue,
    DailyReportStatus,
    DailyReportWorkEntry,
    DailyReportWorkerEntry,
    DailySiteReport,
)
from .models_defect import ConstructionDefect, DefectCategory, DefectSeverity, DefectStatus
from .models_document import (
    ConstructionDocument,
    ConstructionDocumentApproval,
    ConstructionDocumentDistribution,
    ConstructionDocumentRevision,
    DocumentApprovalDecision,
    DocumentStatus,
)
from .models_inspection import (
    CertificateStatus,
    Inspection,
    InspectionItemResult,
    InspectionStatus,
    ItemResult,
    ItemSeverity,
    QualityCertificate,
)
from .models_progress import (
    EFFECTIVE_STATUSES,
    ProgressMeasurement,
    ProgressSnapshot,
    ProgressUpdate,
)
from .models_schedule import ConstructionMilestone, ScheduleEntry
from .models_task import ConstructionTask
from .services_document import CONFIDENTIALITY_PERMISSION
from .services_rollup import count_working_days, working_days_of

# --- Иҷозатҳо ----------------------------------------------------------------
#: Коди ЯГОНАИ вуруд ба тамоми analytics ва timeline. Кодҳои НАВ сохта
#: намешаванд (қарордоди Phase 5) — тангкунии иловагӣ дар дохили timeline бо
#: ҳамон се коди мавҷуда меравад (ниг. ``timeline_visibility_q``).
VIEW_PERMISSION = "construction.view"

# --- Ҳудудҳо -----------------------------------------------------------------
#: Ҳадди нуқтаҳои графики trend. Бе он лоиҳаи сесола 1000+ нуқта медод ва
#: ҷавоб аз худи саҳифа вазнинтар мешуд.
TREND_MAX_POINTS = 180

#: Давраи пешфарзи ҲИСОБИ «ҳисоботи фаромӯшшуда» (рӯз), вақте ки корбар давра
#: надодааст. Ниг. docstring-и модул: маҳз ин як метрика бе давра маъно надорад.
DEFAULT_MISSING_WINDOW_DAYS = 30

#: Сертификат «ба зудӣ мегузарад», агар то мӯҳлаташ камтар аз ин қадар рӯз монда
#: бошад. 30 рӯз вақти воқеии гирифтани сертификати нав аст.
CERTIFICATE_EXPIRY_SOON_DAYS = 30

#: TTL-и кэши ``summary`` (сония). Танҳо ҳамин як endpoint кэш мегирад: он дар
#: ҳар кушодани dashboard задаа мешавад ва даҳ пурсиши aggregate мебарад.
#: Кӯҳнагии ҳадди аксар ба ҳамин TTL баробар аст ва дар ҷавоб (``cached``)
#: ошкоро нишон дода мешавад.
SUMMARY_CACHE_TTL = int(getattr(django_settings, "CONSTRUCTION_ANALYTICS_CACHE_TTL", 60))

#: Версияи схемаи кэш. Ҳар тағйири шакли ҷавоби ``summary`` онро як воҳид зиёд
#: мекунад — вагарна пас аз deploy сатрҳои кӯҳнаи кэш бо шакли нав омехта
#: мешуданд ва serializer-и ҷавоб дар нисфи дархостҳо меафтод.
SUMMARY_CACHE_VERSION = 1

_ZERO = Decimal("0")
_RATE_Q = Decimal("0.0001")
_UNIT_Q = Decimal("0.01")

_HOUR_SECONDS = 3_600
_DAY_SECONDS = 86_400

# --- Луғати ҳолат ва шиддат ---------------------------------------------------
#: Ҳар домен луғати ҲОЛАТИ худро дорад ва онҳо ба ҳам мувофиқ нестанд
#: (``passed`` танҳо дар санҷиш ҳаст, ``issued`` танҳо дар ҳуҷҷат). Филтри
#: ``status`` ба субъекте, ки ин қимат дар луғаташ нест, ТАТБИҚ НАМЕШАВАД —
#: вагарна дархости ``?status=passed`` рӯйхати вазифаҳоро хомӯшона ба ноль
#: табдил медод. Худи қимат дар serializer бар зидди ИТТИҲОДИ ҳамаи луғатҳо
#: санҷида мешавад, бинобар ин хатои имло ҳамоно 400 мегирад.
STATUS_VOCABULARY: dict[str, frozenset[str]] = {
    "task": frozenset(ConstructionTask.Status.values),
    "milestone": frozenset(ConstructionMilestone.Status.values),
    "daily_report": frozenset(DailyReportStatus.values),
    "inspection": frozenset(InspectionStatus.values),
    "defect": frozenset(DefectStatus.values),
    "document": frozenset(DocumentStatus.values),
}

#: Ҳамон қоида барои шиддат: нуқс ва қайди рӯз ``low..critical`` доранд, банди
#: санҷиш бошад ``minor/major/critical``.
SEVERITY_VOCABULARY: dict[str, frozenset[str]] = {
    "defect": frozenset(DefectSeverity.values),
    "daily_issue": frozenset(DailyReportIssue.Severity.values),
    "inspection_item": frozenset(ItemSeverity.values),
}


def all_statuses() -> tuple[str, ...]:
    """Иттиҳоди ҳамаи ҳолатҳои домен — барои ``ChoiceField``-и филтр."""
    merged: set[str] = set()
    for values in STATUS_VOCABULARY.values():
        merged |= set(values)
    return tuple(sorted(merged))


def all_severities() -> tuple[str, ...]:
    """Иттиҳоди ҳамаи шиддатҳои домен — барои ``ChoiceField``-и филтр."""
    merged: set[str] = set()
    for values in SEVERITY_VOCABULARY.values():
        merged |= set(values)
    return tuple(sorted(merged))


# --- Ҳолатҳои маъноӣ ----------------------------------------------------------
#: Вазифаи «кушода» — кор ҳанӯз талаб мекунад.
OPEN_TASK_STATUSES: tuple[str, ...] = (
    ConstructionTask.Status.DRAFT,
    ConstructionTask.Status.PLANNED,
    ConstructionTask.Status.READY,
    ConstructionTask.Status.IN_PROGRESS,
    ConstructionTask.Status.BLOCKED,
    ConstructionTask.Status.ON_HOLD,
)

#: Нуқси «кушода» — ҳанӯз баста нашудааст (ниг. ``ConstructionDefect.is_closed``:
#: ин ҷо ҳамон таъриф аз тарафи муқобил навишта шудааст, то дар SQL ифода шавад).
OPEN_DEFECT_STATUSES: tuple[str, ...] = (
    DefectStatus.OPEN,
    DefectStatus.ASSIGNED,
    DefectStatus.IN_PROGRESS,
    DefectStatus.READY_FOR_REVIEW,
    DefectStatus.RESOLVED,
    DefectStatus.REOPENED,
)

#: Санҷишҳое, ки натиҷаи ҲАҚИҚӢ доранд — махраҷи ``pass_rate``. ``draft``,
#: ``scheduled`` ва ``cancelled`` натиҷа надоранд ва агар ба махраҷ медаромаданд,
#: ҳар санҷиши нақшашуда «foizи гузариш»-ро поин мебурд.
DECIDED_INSPECTION_STATUSES: tuple[str, ...] = (
    InspectionStatus.PASSED,
    InspectionStatus.FAILED,
    InspectionStatus.CONDITIONAL,
)

#: Навъҳои сатри timeline — ҳамаи ``entity_type``-ҳое, ки домени сохтмон ба
#: ``ConstructionStatusHistory`` менависад. Манбаъ: ``ENTITY*``-и ҳашт
#: ``services_*``. Рӯйхат ҳам барои ``ChoiceField``-и филтр ва ҳам барои
#: ҳуҷҷати OpenAPI лозим аст.
TIMELINE_ENTITY_TYPES: tuple[str, ...] = (
    "construction_baseline",
    "construction_defect",
    "construction_dependency",
    "construction_document",
    "construction_document_revision",
    "construction_inspection",
    "construction_inspection_evidence",
    "construction_inspection_template",
    "construction_milestone",
    "construction_quality_certificate",
    "construction_schedule",
    "construction_schedule_entry",
    "construction_task",
    "construction_transmittal",
    "construction_wbs_node",
    "daily_report",
    "progress_evidence",
    "progress_measurement",
    "progress_update",
)

DOCUMENT_ENTITY = "construction_document"
DOCUMENT_REVISION_ENTITY = "construction_document_revision"


# =============================================================================
# Форматкунӣ — ҳеҷ ҷо float нест
# =============================================================================
def _rate(numerator: int, denominator: int) -> str:
    """Ҳиссаи 0..1 бо чор рақам. Махраҷи 0 → ``"0.0000"``, БЕ тақсим ба сифр."""
    if not denominator:
        return str(_ZERO.quantize(_RATE_Q))
    return str((Decimal(numerator) / Decimal(denominator)).quantize(_RATE_Q))


def _amount(value: Any) -> str:
    """Рақами ченшаванда (фоиз, соат, дона) ҳамчун сатри Decimal-и 2-рақама.

    Квантизатсия ҳатмист: SQLite ``Sum``-и Decimal-ро ҳамчун float
    бармегардонад ва бе он ``"12.5"`` ва ``"12.50"`` ду сатри гуногун мешуданд —
    яъне ҳамон як рақам дар ду муҳит ду ҷавоби ҳархела медод.
    """
    if value is None:
        return str(_ZERO.quantize(_UNIT_Q))
    return str(Decimal(str(value)).quantize(_UNIT_Q))


def _duration_units(delta: dt.timedelta | None, seconds_per_unit: int) -> str | None:
    """``timedelta`` → сатри Decimal; набудани маълумот → ``None``."""
    if delta is None:
        return None
    seconds = Decimal(str(delta.total_seconds()))
    return str((seconds / Decimal(seconds_per_unit)).quantize(_UNIT_Q))


def _hours(delta: dt.timedelta | None) -> str | None:
    return _duration_units(delta, _HOUR_SECONDS)


def _days(delta: dt.timedelta | None) -> str | None:
    return _duration_units(delta, _DAY_SECONDS)


def _date_diff(later: Any, earlier: Any) -> ExpressionWrapper:
    """Фарқи ду сана ҳамчун ``DurationField``.

    Ҳам PostgreSQL ва ҳам SQLite ин ифодаро дастгирӣ мекунанд (Django онро ба
    ``interval``/``timestamp_diff`` табдил медиҳад), бинобар ин ҳисоби «чанд
    рӯз дер» дар база мемонад ва ба Python сатр намебарояд.
    """
    return ExpressionWrapper(later - earlier, output_field=DurationField())


def _today_value(day: dt.date) -> Value:
    """``today`` ҳамчун ифодаи базавӣ — барои фарқи «имрӯз − санаи нақшавӣ»."""
    return Value(day, output_field=DateField())


# =============================================================================
# Дархост
# =============================================================================
@dataclass(frozen=True)
class AnalyticsQuery:
    """Тамоми контексти як дархости analytics — тағйирнопазир.

    ``now``/``today`` ошкоро дода мешаванд, то ҳисобҳои «мӯҳлат гузашт» дар
    тест детерминистӣ бошанд. ``*_prefix`` префикси ``path``-и зердарахти
    гиреҳ аст — бо он филтри «ҳамаи наслҳо» ЯК шарти индексии ``startswith``
    мешавад, на рекурсия.
    """

    company: Any
    company_id: Any
    now: dt.datetime
    today: dt.date
    date_from: dt.date | None = None
    date_to: dt.date | None = None
    dt_from: dt.datetime | None = None
    dt_to: dt.datetime | None = None
    project_id: Any | None = None
    building_id: Any | None = None
    phase_id: Any | None = None
    phase_prefix: str = ""
    work_package_id: Any | None = None
    work_package_prefix: str = ""
    manager_id: Any | None = None
    status: str = ""
    severity: str = ""
    #: *** ``project_id`` ВА ``project_scope`` ДУ ЧИЗИ ГУНОГУНАНД ***
    #: ``project_id`` — ФИЛТРи ихтиёрии корбар (``?project=``).
    #: ``project_scope`` — ДОИРАи авторизатсия аз ``authz.project_scope_ids``:
    #: ``None`` = тамоми ширкат, ``tuple`` = маҳз ҳамин лоиҳаҳо, ``()`` = ҲЕҶ
    #: лоиҳа (ҷамъбандии СИФР, на «филтр нест»).
    project_scope: tuple[Any, ...] | None = None


def subtree_prefix(node: WorkBreakdownNode) -> str:
    """Префикси ``path``-и наслҳои гиреҳ (ҳамон таърифи ``services_rollup``)."""
    return f"{node.path}/{node.pk}"


def build_query(
    company: Any,
    *,
    now: dt.datetime | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    project: Any = None,
    building: Any = None,
    phase: WorkBreakdownNode | None = None,
    work_package: WorkBreakdownNode | None = None,
    manager: Any = None,
    status: str = "",
    severity: str = "",
    project_scope: tuple[Any, ...] | None = None,
) -> AnalyticsQuery:
    """``AnalyticsQuery`` месозад ва тирезаи вақтро як бор ҳисоб мекунад.

    Майдонҳои сана дар домен ду навъанд: ``DateField`` (``report_date``,
    ``due_date``) ва ``DateTimeField`` (``detected_at``, ``created_at``).
    Тирезаи ҳарду ин ҷо ЯК бор сохта мешавад — вагарна ҳар функсия онро аз нав
    месохт ва ду ҷои ҳисоб ду сарҳади каме гуногун медоданд (нимшаби маҳаллӣ
    бар зидди нимшаби UTC).
    """
    moment = now or timezone.now()
    dt_from = _start_of_day(date_from) if date_from is not None else None
    dt_to = _end_of_day(date_to) if date_to is not None else None
    return AnalyticsQuery(
        company=company,
        company_id=getattr(company, "pk", company),
        now=moment,
        today=timezone.localtime(moment).date(),
        date_from=date_from,
        date_to=date_to,
        dt_from=dt_from,
        dt_to=dt_to,
        project_id=getattr(project, "pk", project),
        building_id=getattr(building, "pk", building),
        phase_id=getattr(phase, "pk", None),
        phase_prefix=subtree_prefix(phase) if phase is not None else "",
        work_package_id=getattr(work_package, "pk", None),
        work_package_prefix=subtree_prefix(work_package) if work_package is not None else "",
        manager_id=getattr(manager, "pk", manager),
        status=status or "",
        severity=severity or "",
        project_scope=project_scope,
    )


def _start_of_day(day: dt.date) -> dt.datetime:
    return timezone.make_aware(dt.datetime.combine(day, dt.time.min))


def _end_of_day(day: dt.date) -> dt.datetime:
    return timezone.make_aware(dt.datetime.combine(day, dt.time.max))


def filters_echo(query: AnalyticsQuery) -> dict[str, Any]:
    """Филтрҳои амалкунанда — ҳамеша дар ҷавоб.

    Клиент набояд тахмин кунад, ки кадом филтр қабул шуд: филтри ба субъект
    ифоданашаванда ҳамоно ин ҷо дида мешавад ва саҳифа метавонад онро ошкоро
    нишон диҳад.
    """
    return {
        "project": str(query.project_id) if query.project_id else None,
        "building": str(query.building_id) if query.building_id else None,
        "phase": str(query.phase_id) if query.phase_id else None,
        "work_package": str(query.work_package_id) if query.work_package_id else None,
        "manager": str(query.manager_id) if query.manager_id else None,
        "status": query.status or None,
        "severity": query.severity or None,
    }


def _envelope(query: AnalyticsQuery) -> dict[str, Any]:
    """Майдонҳои умумии ҳар ҷавоб: давра, лаҳзаи ҳисоб ва филтрҳо."""
    return {
        "date_from": query.date_from,
        "date_to": query.date_to,
        "generated_at": query.now,
        "filters": filters_echo(query),
    }


# =============================================================================
# Блокҳои филтр
# =============================================================================
def _date_window(field: str, query: AnalyticsQuery) -> Q:
    """Тирезаи ``DateField`` — ҳарду марз ДОХИЛ. Бе давра → ``Q()``."""
    condition = Q()
    if query.date_from is not None:
        condition &= Q(**{f"{field}__gte": query.date_from})
    if query.date_to is not None:
        condition &= Q(**{f"{field}__lte": query.date_to})
    return condition


def _datetime_window(field: str, query: AnalyticsQuery) -> Q:
    """Тирезаи ``DateTimeField`` — аз нимшаби маҳаллӣ то охири рӯзи маҳаллӣ."""
    condition = Q()
    if query.dt_from is not None:
        condition &= Q(**{f"{field}__gte": query.dt_from})
    if query.dt_to is not None:
        condition &= Q(**{f"{field}__lte": query.dt_to})
    return condition


def _subtree(field: str, node_id: Any, prefix: str) -> Q:
    """Гиреҳ + ҳамаи наслҳои он — ЯК шарти индексии префиксӣ."""
    return Q(**{f"{field}_id": node_id}) | Q(**{f"{field}__path__startswith": prefix})


def _wbs_filters(query: AnalyticsQuery, field: str) -> Q:
    """Филтрҳои ``phase`` ва ``work_package`` барои субъекти дорои гиреҳи WBS.

    Ҳарду филтр ҲАМЗАМОН татбиқ мешаванд (``AND``): «дар марҳилаи X, дар
    бастаи корӣ Y» дархости муқаррарӣ аст ва он бояд буриши ҳарду бошад.
    """
    condition = Q()
    if query.phase_id is not None:
        condition &= _subtree(field, query.phase_id, query.phase_prefix)
    if query.work_package_id is not None:
        condition &= _subtree(field, query.work_package_id, query.work_package_prefix)
    return condition


def _status_filter(query: AnalyticsQuery, subject: str, field: str = "status") -> Q:
    """Филтри ``status`` — танҳо агар қимат дар луғати ҳамин субъект бошад."""
    if not query.status or query.status not in STATUS_VOCABULARY.get(subject, frozenset()):
        return Q()
    return Q(**{field: query.status})


def _severity_filter(query: AnalyticsQuery, subject: str, field: str = "severity") -> Q:
    """Филтри ``severity`` — танҳо агар қимат дар луғати ҳамин субъект бошад."""
    if not query.severity or query.severity not in SEVERITY_VOCABULARY.get(subject, frozenset()):
        return Q()
    return Q(**{field: query.severity})


def _project_filter(query: AnalyticsQuery, field: str = "project_id") -> Q:
    """Филтри ``?project=`` ВА доираи авторизатсия дар ЯК шарт.

    *** ЧАРО ҲАМАИ ПУРСИШҲО МАҲЗ АЗ ИН ҶО МЕГУЗАРАНД ***

    Ин ягона ҷоест, ки дар ин модул лоиҳа маҳдуд мешавад: ҳар ``_*_q`` (вазифа,
    marra, ҳисоботи рӯзона, санҷиш, нуқс, ҳуҷҷат, сурат, сертификат, timeline)
    онро даъват мекунад, ва ҳар ҷадвали ФАРЗАНД тавассути ``base.values("pk")``
    -и волиди аллакай филтршуда меравад. То даме ки ҳамин тавр аст, «FILTER
    FIRST → THEN AGGREGATE» на қоидаи иродавӣ, балки хосияти сохторист.

    ``project_scope``-и ``()`` ба ``field__in=[]`` мубаддал мешавад — сифр
    сатр. Ин ҚАСДАН ``Q()``-и холӣ НЕСТ (ниг. ``authz.project_scope_q``).
    """
    condition = Q(**{field: query.project_id}) if query.project_id is not None else Q()
    return condition & authz.project_scope_q(query.project_scope, field)


def _building_filter(query: AnalyticsQuery, field: str = "location__building_id") -> Q:
    return Q(**{field: query.building_id}) if query.building_id is not None else Q()


# --- Филтри субъектҳо ---------------------------------------------------------
def _task_q(query: AnalyticsQuery) -> Q:
    """Вазифа: ҳамаи ҳафт филтр ғайр аз ``severity`` (вазифа шиддат надорад)."""
    condition = _project_filter(query) & _building_filter(query) & _wbs_filters(query, "wbs_node")
    condition &= _status_filter(query, "task")
    if query.manager_id is not None:
        condition &= Q(responsible_user_id=query.manager_id)
    return condition


def _schedule_entry_q(query: AnalyticsQuery) -> Q:
    """Сатри ҷадвал: лоиҳа аз ``schedule__project``; ``building``/``manager``/
    ``status``/``severity`` дар ин модел вуҷуд надоранд."""
    # Сатри ҷадвал майдони ``project`` НАДОРАД — лоиҳа аз ``schedule`` меояд.
    # Бинобар ин доира низ бо ҳамон роҳ гузошта мешавад, вагарна ин ЯГОНА
    # субъекти домен буд, ки аз ``_project_filter`` намегузашт ва мудири як
    # лоиҳа ҷадвали тамоми ширкатро дар analytics мешумурд.
    condition = Q(schedule__deleted_at__isnull=True)
    condition &= _project_filter(query, "schedule__project_id")
    condition &= _wbs_filters(query, "node")
    return condition


def _milestone_q(query: AnalyticsQuery) -> Q:
    """Marra: ``building`` ва ``severity`` ифоданашавандаанд."""
    condition = _project_filter(query) & _wbs_filters(query, "node")
    condition &= _status_filter(query, "milestone")
    if query.manager_id is not None:
        condition &= Q(owner_id=query.manager_id)
    return condition


def _daily_report_q(query: AnalyticsQuery) -> Q:
    """Ҳисоботи рӯзона.

    ``building`` бо ЗЕРПУРСИШ меравад, на бо JOIN: ҳисобот метавонад чанд сатри
    кор дар як бино дошта бошад ва JOIN ҳар ``Count``-ро чанд баробар зиёд
    мекард. ``phase``/``work_package`` ҳамон қоидаро доранд.
    ``manager`` ҳам муаллиф ва ҳам сарпарастро мегирад — ҳарду «масъули
    ҳисобот» мебошанд.
    """
    condition = _project_filter(query) & _status_filter(query, "daily_report")
    condition &= _date_window("report_date", query)
    if query.manager_id is not None:
        condition &= Q(author_id=query.manager_id) | Q(supervisor_id=query.manager_id)
    entry_condition = Q()
    if query.building_id is not None:
        entry_condition &= Q(location__building_id=query.building_id)
    entry_condition &= _wbs_filters(query, "wbs_node")
    if entry_condition:
        entries = (
            DailyReportWorkEntry.objects.for_company(query.company_id)
            .filter(entry_condition)
            .values("report_id")
        )
        condition &= Q(id__in=entries)
    return condition


def _inspection_q(query: AnalyticsQuery) -> Q:
    """Санҷиш: гиреҳи WBS надорад, бинобар ин ``phase``/``work_package`` не."""
    condition = _project_filter(query) & _building_filter(query)
    condition &= _status_filter(query, "inspection")
    condition &= _datetime_window("created_at", query)
    if query.manager_id is not None:
        condition &= Q(inspector_id=query.manager_id)
    return condition


def _defect_q(query: AnalyticsQuery) -> Q:
    """Нуқс: тиреза аз рӯи ``detected_at`` (лаҳзаи ОШКОРШАВӢ, на сабт)."""
    condition = _project_filter(query) & _building_filter(query)
    condition &= _status_filter(query, "defect") & _severity_filter(query, "defect")
    condition &= _datetime_window("detected_at", query)
    if query.manager_id is not None:
        condition &= Q(assigned_to_id=query.manager_id)
    return condition


def _document_q(query: AnalyticsQuery) -> Q:
    """Ҳуҷҷат: ``manager`` ҳар се нақшро мегирад (муаллиф/муҳаррир/тасдиқкунанда)."""
    condition = _project_filter(query) & _building_filter(query)
    condition &= _status_filter(query, "document")
    condition &= _datetime_window("created_at", query)
    if query.manager_id is not None:
        condition &= (
            Q(author_id=query.manager_id)
            | Q(reviewer_id=query.manager_id)
            | Q(approver_id=query.manager_id)
        )
    return condition


def _snapshot_q(query: AnalyticsQuery) -> Q:
    """Сурати пешрафт: ``building``/``manager``/``status``/``severity`` надорад.

    Тақсимоти бино дар худи ҷавоб (``by_building``) ҳисоб мешавад — сурат ба
    гиреҳ баста аст, на ба бино (ниг. docstring-и ``apps/construction/models.py``).
    """
    return _project_filter(query) & _wbs_filters(query, "wbs_node")


def _certificate_q(query: AnalyticsQuery) -> Q:
    """Сертификати сифат — танҳо лоиҳа ифода мешавад."""
    return _project_filter(query)


# =============================================================================
# 1. Пешрафт
# =============================================================================
def _latest_snapshot_pairs(query: AnalyticsQuery) -> tuple[Q, int]:
    """Ҷуфтҳои «лоиҳа → санаи ОХИРИНИ сурат» — пурсиши №1.

    Чаро ҷуфт, на танҳо сана. Лоиҳаҳо дар як рӯз сурат намегиранд: яке имрӯз,
    дигаре се рӯз пеш баста шудааст. Гирифтани ЯК санаи максималии умумӣ
    лоиҳаҳои дертар навсозишударо аз ҳисобот мебаровард.

    Шарти холӣ ҳатман ``pk__in=[]`` мешавад, на ``Q()``: ``Q()``-и холӣ дар
    ``filter`` маънои «ҳама сатрҳо»-ро дорад ва набудани сурат ба ҷои ноль
    тамоми таърихро бармегардонд.
    """
    rows = list(
        ProgressSnapshot.objects.for_company(query.company_id)
        .filter(
            _snapshot_q(query) & Q(wbs_node__isnull=True) & _date_window("snapshot_date", query)
        )
        .values("project_id")
        .annotate(last_date=Max("snapshot_date"))
        .order_by()
    )
    if not rows:
        return Q(pk__in=[]), 0
    condition = Q()
    for row in rows:
        condition |= Q(project_id=row["project_id"], snapshot_date=row["last_date"])
    return condition, len(rows)


def progress(query: AnalyticsQuery) -> dict[str, Any]:
    """Нақша бар зидди воқеӣ: ҷамъ, trend, аз рӯи бино ва аз рӯи марҳила.

    Манбаъ ``ProgressSnapshot`` аст, на ҳисоби зиндаи дарахт. Сабаб: ҷамъбасти
    зинда (``services_rollup``) барои ҲАР лоиҳа шаш пурсиш мебарад — dashboard-и
    50 лоиҳа 300 пурсиш мегирифт. Сурат маҳз барои ҳамин ҳаст ва аллакай
    ``planned``/``actual``/``variance``-и ҳисобшударо нигоҳ медорад.

    БУҶЕТИ ПУРСИШ: 6 (ҷуфтҳо, ҷамъ, trend, гиреҳҳо, ду манбаи пайванди бино).
    """
    company_id = query.company_id
    latest, project_count = _latest_snapshot_pairs(query)
    base = ProgressSnapshot.objects.for_company(company_id).filter(_snapshot_q(query))

    totals = base.filter(Q(wbs_node__isnull=True) & latest).aggregate(  # пурсиши №2
        planned=Avg("planned_progress"),
        actual=Avg("actual_progress"),
        variance=Avg("variance"),
        delay=Avg("schedule_delay_days"),
        at_risk=Count("pk", filter=Q(at_risk=True)),
        stale=Count("pk", filter=Q(is_stale=True)),
    )

    trend_rows = list(  # пурсиши №3
        base.filter(Q(wbs_node__isnull=True) & _date_window("snapshot_date", query))
        .values("snapshot_date")
        .annotate(
            planned=Avg("planned_progress"),
            actual=Avg("actual_progress"),
            variance=Avg("variance"),
            projects=Count("project_id", distinct=True),
        )
        .order_by("-snapshot_date")[:TREND_MAX_POINTS]
    )
    trend = [
        {
            "date": row["snapshot_date"],
            "planned": _amount(row["planned"]),
            "actual": _amount(row["actual"]),
            "variance": _amount(row["variance"]),
            "projects": row["projects"],
        }
        for row in reversed(trend_rows)
    ]

    node_rows = list(  # пурсиши №4
        base.filter(Q(wbs_node__isnull=False) & latest)
        .values(
            "wbs_node_id",
            "wbs_node__code",
            "wbs_node__name",
            "wbs_node__node_type",
            "wbs_node__weight",
        )
        .annotate(
            planned=Avg("planned_progress"),
            actual=Avg("actual_progress"),
            variance=Avg("variance"),
        )
        .order_by()
    )

    return {
        **_envelope(query),
        "projects": project_count,
        "planned": _amount(totals["planned"]),
        "actual": _amount(totals["actual"]),
        "variance": _amount(totals["variance"]),
        "average_delay_days": _amount(totals["delay"]),
        "at_risk_projects": totals["at_risk"],
        "stale_projects": totals["stale"],
        "trend": trend,
        "by_phase": _progress_by_phase(node_rows),
        "by_building": _progress_by_building(query, node_rows),
    }


def _progress_by_phase(node_rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Тақсимот аз рӯи МАРҲИЛА — гиреҳҳои ``node_type=phase``.

    Гиреҳи марҳила аллакай ҷамъбасти зердарахти худро дар сурат дорад, бинобар
    ин ин ҷо ҳеҷ ҷамъи такрорӣ намеравад — танҳо интихоб ва тартиб.
    """
    phases = [
        row for row in node_rows if row["wbs_node__node_type"] == WorkBreakdownNode.NodeType.PHASE
    ]
    return [
        {
            "node_id": str(row["wbs_node_id"]),
            "code": row["wbs_node__code"],
            "name": row["wbs_node__name"],
            "planned": _amount(row["planned"]),
            "actual": _amount(row["actual"]),
            "variance": _amount(row["variance"]),
        }
        for row in sorted(phases, key=lambda item: str(item["wbs_node__code"]))
    ]


def _progress_by_building(
    query: AnalyticsQuery, node_rows: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    """Тақсимот аз рӯи БИНО — пурсишҳои №5 ва №6.

    Дарахти WBS ба ЛОИҲА баста аст, на ба бино: пайванди бино танҳо аз
    ``ConstructionLocation``-и сатрҳои пешрафт меояд (ҳамон таърифи
    ``services_rollup._fetch_building_links``). Ҳарду манбаъ гирифта мешавад,
    зеро бригада метавонад танҳо ченкунӣ фиристад ва эълон нафиристад.

    Миёна ВАЗНДОР аст (``WorkBreakdownNode.weight``), на оддӣ. Сабаб: гиреҳи
    «фундамент» ва гиреҳи «тозакунӣ» вазни баробар надоранд ва миёнаи оддӣ
    бинои қариб тайёрро ба 50% мебурд.
    """
    if not node_rows:
        return []
    by_node = {row["wbs_node_id"]: row for row in node_rows}
    base = {
        "wbs_node_id__in": list(by_node),
        "status__in": EFFECTIVE_STATUSES,
        "location__building_id__isnull": False,
    }
    building_filter = _building_filter(query)
    links: dict[Any, set[Any]] = {}
    for model in (ProgressUpdate, ProgressMeasurement):
        rows = (
            model.objects.for_company(query.company_id)
            .filter(**base)
            .filter(building_filter)
            .values_list("location__building_id", "wbs_node_id")
            .distinct()
        )
        for building_id, node_id in rows:
            links.setdefault(building_id, set()).add(node_id)

    result: list[dict[str, Any]] = []
    for building_id in sorted(links, key=str):
        group = [by_node[node_id] for node_id in links[building_id] if node_id in by_node]
        if not group:
            continue
        result.append(
            {
                "building_id": str(building_id),
                "node_count": len(group),
                "planned": _amount(_weighted(group, "planned")),
                "actual": _amount(_weighted(group, "actual")),
                "variance": _amount(_weighted(group, "variance")),
            }
        )
    return result


def _weighted(rows: list[dict[str, Any]], key: str) -> Decimal:
    """Миёнаи вазндор бо ``WorkBreakdownNode.weight``; вазни 0 → миёнаи оддӣ."""
    total_weight = _ZERO
    total_value = _ZERO
    for row in rows:
        weight = Decimal(str(row["wbs_node__weight"] or 0))
        value = Decimal(str(row[key] or 0))
        total_weight += weight
        total_value += value * weight
    if total_weight > _ZERO:
        return total_value / total_weight
    plain = sum((Decimal(str(row[key] or 0)) for row in rows), _ZERO)
    return plain / Decimal(len(rows)) if rows else _ZERO


# =============================================================================
# 2. Ҷадвал
# =============================================================================
def schedule(query: AnalyticsQuery) -> dict[str, Any]:
    """Дар вақт, дер, дар хатар, расидани marra ва таъхири миёна.

    ТАЪРИФҲО (ҳамаашон дар SQL ифода мешаванд, бе давр аз рӯи сатрҳо):

    * ``on_time`` — сатр тамом шуд ва ``actual_end <= planned_end``;
    * ``finished_late`` — тамом шуд, вале дертар аз нақша;
    * ``overdue`` — ҳанӯз тамом нашуд ва ``planned_end`` гузашт;
    * ``at_risk`` — ҳанӯз тамом нашуд, мӯҳлат нагузашт, вале ``forecast_end``
      аз ``planned_end`` дертар аст. Ин ҳолати ҲУШДОР аст: ҳоло ҳама чиз
      «дар вақт» менамояд, вале пешгӯӣ аллакай лағжидааст.
    * ``average_delay_days`` — миёнаи таъхир аз рӯи ҲАРДУ навъ: барои сатри
      тамомшуда ``actual_end − planned_end``, барои сатри кушода
      ``today − planned_end``. Ду рақами ҷудогона ба саволи «мо чанд рӯз дер
      мемонем» ҷавоб намедиҳанд — сарпараст ҳамеша ҳардуро якҷоя ҷамъ мекард.

    БУҶЕТИ ПУРСИШ: 2 (сатрҳои ҷадвал, marra).
    """
    company_id = query.company_id
    today = _today_value(query.today)

    open_row = Q(actual_end__isnull=True)
    done_row = Q(actual_end__isnull=False)
    late_finish = done_row & Q(planned_end__isnull=False) & Q(actual_end__gt=F("planned_end"))
    overdue = open_row & Q(planned_end__isnull=False) & Q(planned_end__lt=query.today)
    at_risk = (
        open_row
        & Q(planned_end__isnull=False)
        & Q(planned_end__gte=query.today)
        & Q(forecast_end__isnull=False)
        & Q(forecast_end__gt=F("planned_end"))
    )

    entries = (
        ScheduleEntry.objects.for_company(company_id)
        .filter(_schedule_entry_q(query) & _date_window("planned_end", query))
        .aggregate(
            total=Count("pk"),
            not_started=Count("pk", filter=Q(actual_start__isnull=True)),
            in_progress=Count("pk", filter=Q(actual_start__isnull=False) & open_row),
            completed=Count("pk", filter=done_row),
            on_time=Count(
                "pk",
                filter=done_row
                & (Q(planned_end__isnull=True) | Q(actual_end__lte=F("planned_end"))),
            ),
            finished_late=Count("pk", filter=late_finish),
            overdue=Count("pk", filter=overdue),
            at_risk=Count("pk", filter=at_risk),
            delay=Avg(
                _date_diff(F("actual_end"), F("planned_end")),
                filter=late_finish,
            ),
            open_delay=Avg(
                _date_diff(today, F("planned_end")),
                filter=overdue,
            ),
        )
    )

    milestone_late = Q(status=ConstructionMilestone.Status.ACHIEVED) & Q(
        actual_date__gt=F("planned_date")
    )
    milestones = (
        ConstructionMilestone.objects.for_company(company_id)
        .filter(_milestone_q(query) & _date_window("planned_date", query))
        .aggregate(
            total=Count("pk"),
            planned=Count("pk", filter=Q(status=ConstructionMilestone.Status.PLANNED)),
            at_risk=Count("pk", filter=Q(status=ConstructionMilestone.Status.AT_RISK)),
            achieved=Count("pk", filter=Q(status=ConstructionMilestone.Status.ACHIEVED)),
            missed=Count("pk", filter=Q(status=ConstructionMilestone.Status.MISSED)),
            cancelled=Count("pk", filter=Q(status=ConstructionMilestone.Status.CANCELLED)),
            critical_open=Count(
                "pk",
                filter=Q(is_critical=True)
                & Q(
                    status__in=(
                        ConstructionMilestone.Status.PLANNED,
                        ConstructionMilestone.Status.AT_RISK,
                    )
                ),
            ),
            achieved_on_time=Count(
                "pk",
                filter=Q(status=ConstructionMilestone.Status.ACHIEVED)
                & Q(actual_date__lte=F("planned_date")),
            ),
            delay=Avg(_date_diff(F("actual_date"), F("planned_date")), filter=milestone_late),
        )
    )
    decided = milestones["achieved"] + milestones["missed"]
    return {
        **_envelope(query),
        "entries": {
            "total": entries["total"],
            "not_started": entries["not_started"],
            "in_progress": entries["in_progress"],
            "completed": entries["completed"],
            "on_time": entries["on_time"],
            "finished_late": entries["finished_late"],
            "overdue": entries["overdue"],
            "at_risk": entries["at_risk"],
            "on_time_rate": _rate(entries["on_time"], entries["completed"]),
            "average_finish_delay_days": _days(entries["delay"]),
            "average_overdue_days": _days(entries["open_delay"]),
            "average_delay_days": _blended_days(
                (entries["delay"], entries["finished_late"]),
                (entries["open_delay"], entries["overdue"]),
            ),
        },
        "milestones": {
            "total": milestones["total"],
            "planned": milestones["planned"],
            "at_risk": milestones["at_risk"],
            "achieved": milestones["achieved"],
            "missed": milestones["missed"],
            "cancelled": milestones["cancelled"],
            "critical_open": milestones["critical_open"],
            "completion_rate": _rate(milestones["achieved"], decided),
            "on_time_rate": _rate(milestones["achieved_on_time"], milestones["achieved"]),
            "average_delay_days": _days(milestones["delay"]),
        },
    }


def _blended_days(*groups: tuple[dt.timedelta | None, int]) -> str | None:
    """Миёнаи вазндори чанд миёнаи ҷудогона (вазн = шумораи сатрҳои он).

    База ду шарти гуногунро дар ЯК ``Avg`` ҷамъ карда наметавонад (яке
    ``actual_end``, дигаре ``today`` мегирад), бинобар ин ду ``Avg``-и
    филтрдор гирифта мешавад ва ин ҷо БО ВАЗН якҷоя мегардад. Ҷамъи оддии ду
    миёна ғалат мебуд: як сатри 40-рӯза ва сад сатри 1-рӯза миёнаи 20.5
    намедиҳанд.
    """
    total_weight = 0
    total_seconds = Decimal("0")
    for delta, weight in groups:
        if delta is None or weight <= 0:
            continue
        total_weight += weight
        total_seconds += Decimal(str(delta.total_seconds())) * Decimal(weight)
    if not total_weight:
        return None
    seconds = total_seconds / Decimal(total_weight)
    return str((seconds / Decimal(_DAY_SECONDS)).quantize(_UNIT_Q))


# =============================================================================
# 3. Вазифаҳо
# =============================================================================
def tasks(query: AnalyticsQuery) -> dict[str, Any]:
    """Аз рӯи ҳолат, мӯҳлатгузашта, басташуда, foizи иҷро, вақти тасдиқ.

    ``overdue``/``blocked`` SNAPSHOT-и ҲОЗИРА мебошанд ва ба тирезаи сана
    итоат НАМЕКУНАНД — вазифаи соли гузашта кушода монда ҳамоно мӯҳлатгузашта
    аст ва пинҳон кардани он маҳз ҳамон рақамест, ки dashboard бояд нишон
    диҳад. Метрикаҳои ДАВРА алоҳида ва бо номи ошкоро (``*_in_period``)
    оварда мешаванд.

    БУҶЕТИ ПУРСИШ: 2 (snapshot, давра).
    """
    company_id = query.company_id
    base = ConstructionTask.objects.for_company(company_id).filter(_task_q(query))
    open_q = Q(status__in=OPEN_TASK_STATUSES)

    current = base.aggregate(
        total=Count("pk"),
        draft=Count("pk", filter=Q(status=ConstructionTask.Status.DRAFT)),
        planned=Count("pk", filter=Q(status=ConstructionTask.Status.PLANNED)),
        ready=Count("pk", filter=Q(status=ConstructionTask.Status.READY)),
        in_progress=Count("pk", filter=Q(status=ConstructionTask.Status.IN_PROGRESS)),
        blocked=Count("pk", filter=Q(status=ConstructionTask.Status.BLOCKED)),
        on_hold=Count("pk", filter=Q(status=ConstructionTask.Status.ON_HOLD)),
        completed=Count("pk", filter=Q(status=ConstructionTask.Status.COMPLETED)),
        verified=Count("pk", filter=Q(status=ConstructionTask.Status.VERIFIED)),
        cancelled=Count("pk", filter=Q(status=ConstructionTask.Status.CANCELLED)),
        overdue=Count(
            "pk",
            filter=open_q & Q(planned_end_date__isnull=False) & Q(planned_end_date__lt=query.today),
        ),
        unassigned=Count("pk", filter=open_q & Q(responsible_user__isnull=True)),
        verification=Avg(
            _date_diff(F("verified_at"), F("completed_at")),
            filter=Q(verified_at__isnull=False) & Q(completed_at__isnull=False),
        ),
        average_progress=Avg("progress_percent", filter=open_q),
    )

    # ``filter=Q()``-и холӣ дар Django «бе филтр» маъно дорад, бинобар ин
    # набудани давра ба ҳисоби пурраи субъект табдил меёбад — на ба ноль.
    period = base.aggregate(
        created=Count("pk", filter=_datetime_window("created_at", query)),
        completed=Count(
            "pk",
            filter=_datetime_window("completed_at", query) & Q(completed_at__isnull=False),
        ),
        verified=Count("pk", filter=Q(verified_at__isnull=False)),
    )

    finished = current["completed"] + current["verified"]
    countable = current["total"] - current["cancelled"]
    return {
        **_envelope(query),
        "total": current["total"],
        "by_status": {
            "draft": current["draft"],
            "planned": current["planned"],
            "ready": current["ready"],
            "in_progress": current["in_progress"],
            "blocked": current["blocked"],
            "on_hold": current["on_hold"],
            "completed": current["completed"],
            "verified": current["verified"],
            "cancelled": current["cancelled"],
        },
        "open": (
            current["draft"]
            + current["planned"]
            + current["ready"]
            + current["in_progress"]
            + current["blocked"]
            + current["on_hold"]
        ),
        "overdue": current["overdue"],
        "blocked": current["blocked"],
        "unassigned": current["unassigned"],
        "completion_rate": _rate(finished, countable),
        "average_open_progress": _amount(current["average_progress"]),
        "average_verification_hours": _hours(current["verification"]),
        "created_in_period": period["created"],
        "completed_in_period": period["completed"],
        "verified_total": period["verified"],
    }


# =============================================================================
# 4. Ҳисоботи рӯзона
# =============================================================================
def daily_reports(query: AnalyticsQuery) -> dict[str, Any]:
    """Пешниҳодшуда, фаромӯшшуда, тасдиқшуда, ҷамъи соати коргар ва техника.

    БУҶЕТИ ПУРСИШ: 6 (ҳисобот, коргар, техника, монеа, танзимот, рӯзҳои пур).
    Чор ҷадвали фарзанд ЯКҶОЯ ҷамъ карда намешаванд: ҳар JOIN сатрҳои ҷадвали
    дигарро такрор мекунад ва ``Sum``-и соат чанд баробар зиёд мешуд.
    """
    company_id = query.company_id
    report_q = _daily_report_q(query)
    base = DailySiteReport.objects.for_company(company_id).filter(report_q)

    header = base.aggregate(  # пурсиши №1
        total=Count("pk"),
        draft=Count("pk", filter=Q(status=DailyReportStatus.DRAFT)),
        submitted=Count("pk", filter=Q(status=DailyReportStatus.SUBMITTED)),
        approved=Count("pk", filter=Q(status=DailyReportStatus.APPROVED)),
        rejected=Count("pk", filter=Q(status=DailyReportStatus.REJECTED)),
        reopened=Count("pk", filter=Q(status=DailyReportStatus.REOPENED)),
        header_workers=Sum("worker_count"),
        approval=Avg(
            _date_diff(F("approved_at"), F("submitted_at")),
            filter=Q(approved_at__isnull=False) & Q(submitted_at__isnull=False),
        ),
    )

    report_ids = base.values("pk")
    workers = (  # пурсиши №2
        DailyReportWorkerEntry.objects.for_company(company_id)
        .filter(report_id__in=report_ids)
        .aggregate(
            headcount=Sum("count"),
            man_hours=Sum(
                ExpressionWrapper(
                    F("count") * F("hours"),
                    output_field=DecimalField(max_digits=18, decimal_places=2),
                )
            ),
        )
    )
    equipment = (  # пурсиши №3
        DailyReportEquipmentEntry.objects.for_company(company_id)
        .filter(report_id__in=report_ids)
        .aggregate(
            units=Count("pk"),
            hours=Sum("hours_used"),
            downtime=Sum("downtime_hours"),
        )
    )
    issue_severity = _severity_filter(query, "daily_issue")
    issues = (  # пурсиши №4
        DailyReportIssue.objects.for_company(company_id)
        .filter(Q(report_id__in=report_ids) & issue_severity)
        .aggregate(
            total=Count("pk"),
            unresolved=Count("pk", filter=Q(resolved=False)),
            critical=Count("pk", filter=Q(severity=DailyReportIssue.Severity.CRITICAL)),
        )
    )

    missing = _missing_daily_reports(query)  # пурсишҳои №5 ва №6
    submitted_total = header["submitted"] + header["approved"] + header["reopened"]
    return {
        **_envelope(query),
        "total": header["total"],
        "by_status": {
            "draft": header["draft"],
            "submitted": header["submitted"],
            "approved": header["approved"],
            "rejected": header["rejected"],
            "reopened": header["reopened"],
        },
        "submitted": submitted_total,
        "approved": header["approved"],
        "submission_rate": _rate(submitted_total, header["total"]),
        "approval_rate": _rate(header["approved"], submitted_total),
        "average_approval_hours": _hours(header["approval"]),
        "worker_count_reported": int(header["header_workers"] or 0),
        "worker_count_detailed": int(workers["headcount"] or 0),
        "worker_hours": _amount(workers["man_hours"]),
        "equipment_entries": equipment["units"],
        "equipment_hours": _amount(equipment["hours"]),
        "equipment_downtime_hours": _amount(equipment["downtime"]),
        "issues_total": issues["total"],
        "issues_unresolved": issues["unresolved"],
        "issues_critical": issues["critical"],
        **missing,
    }


def _missing_daily_reports(query: AnalyticsQuery) -> dict[str, Any]:
    """Рӯзҳои корие, ки барои онҳо ҳеҷ ҳисобот нест — пурсишҳои №5 ва №6.

    Танҳо лоиҳаҳое ҳисоб мешаванд, ки ``daily_report_required=True`` доранд:
    лоиҳаи бе ин талабот «фаромӯшшуда» надорад ва ҳисоб кардани он ҳар
    dashboard-ро бо огоҳии сохта пур мекард.

    Давра ба ``today`` бурида мешавад — рӯзи оянда ҳанӯз фаромӯш нашудааст.
    Агар корбар давра надода бошад, 30 рӯзи охир гирифта мешавад (ниг.
    ``DEFAULT_MISSING_WINDOW_DAYS``): бе марз «чанд ҳисобот намерасад» ба
    синну соли лоиҳа вобаста мешуд, на ба интизом.
    """
    end = min(query.date_to or query.today, query.today)
    start = query.date_from or (end - dt.timedelta(days=DEFAULT_MISSING_WINDOW_DAYS - 1))
    if start > end:
        return {
            "missing_window_from": start,
            "missing_window_to": end,
            "expected_report_days": 0,
            "reported_days": 0,
            "missing_days": 0,
            "missing_by_project": [],
        }

    settings_rows = list(  # пурсиши №5
        ConstructionProjectSettings.objects.for_company(query.company_id)
        .filter(Q(daily_report_required=True) & _project_filter(query))
        # ``company`` дар ``only()`` ҲАТМист, ҳарчанд ин ҷо хонда намешавад:
        # ``TenantOwnedModel.from_db`` ``company_id``-ро барои санҷиши
        # тағйирнопазирии tenant мегирад, ва майдони МАВҚУФГУЗОШТА маҳз дар
        # ҳамон лаҳза барои ҲАР САТР пурсиши иловагӣ мезад — N+1-и хомӯш, ки
        # танҳо тести буҷет онро ошкор кард.
        .only("project", "working_days", "company")
    )
    if not settings_rows:
        return {
            "missing_window_from": start,
            "missing_window_to": end,
            "expected_report_days": 0,
            "reported_days": 0,
            "missing_days": 0,
            "missing_by_project": [],
        }

    project_ids = [row.project_id for row in settings_rows]
    present_rows = (  # пурсиши №6
        DailySiteReport.objects.for_company(query.company_id)
        .filter(project_id__in=project_ids, report_date__gte=start, report_date__lte=end)
        .values("project_id")
        .annotate(days=Count("report_date", distinct=True))
        .order_by()
    )
    present = {row["project_id"]: row["days"] for row in present_rows}

    expected_total = 0
    reported_total = 0
    by_project: list[dict[str, Any]] = []
    for row in settings_rows:
        expected = count_working_days(start, end, working_days_of(row))
        reported = min(present.get(row.project_id, 0), expected)
        expected_total += expected
        reported_total += reported
        if expected - reported > 0:
            by_project.append(
                {
                    "project_id": str(row.project_id),
                    "expected_days": expected,
                    "reported_days": reported,
                    "missing_days": expected - reported,
                }
            )
    by_project.sort(key=lambda item: (-int(item["missing_days"]), str(item["project_id"])))
    return {
        "missing_window_from": start,
        "missing_window_to": end,
        "expected_report_days": expected_total,
        "reported_days": reported_total,
        "missing_days": expected_total - reported_total,
        "missing_by_project": by_project,
    }


# =============================================================================
# 5. Санҷишҳо
# =============================================================================
def inspections(query: AnalyticsQuery) -> dict[str, Any]:
    """Foizи гузариш/афтиш, такрор, афтиши КРИТИКӢ ва сертификатҳо.

    ``pass_rate`` махраҷи ХУДРО дорад: танҳо санҷишҳое, ки натиҷаи ҳақиқӣ
    гирифтаанд (``passed``/``failed``/``conditional``). Агар ``draft`` ва
    ``scheduled`` ба махраҷ медаромаданд, банақшагирии кори моҳи оянда
    «сифати кор»-ро поин мебурд — рақаме, ки ҳеҷ иртибот ба сифат надорад.

    БУҶЕТИ ПУРСИШ: 3 (санҷиш, бандҳои афтода, сертификат).
    """
    company_id = query.company_id
    base = Inspection.objects.for_company(company_id).filter(_inspection_q(query))

    header = base.aggregate(  # пурсиши №1
        total=Count("pk"),
        draft=Count("pk", filter=Q(status=InspectionStatus.DRAFT)),
        scheduled=Count("pk", filter=Q(status=InspectionStatus.SCHEDULED)),
        in_progress=Count("pk", filter=Q(status=InspectionStatus.IN_PROGRESS)),
        passed=Count("pk", filter=Q(status=InspectionStatus.PASSED)),
        failed=Count("pk", filter=Q(status=InspectionStatus.FAILED)),
        conditional=Count("pk", filter=Q(status=InspectionStatus.CONDITIONAL)),
        cancelled=Count("pk", filter=Q(status=InspectionStatus.CANCELLED)),
        repeated=Count("pk", filter=Q(reopened_count__gt=0)),
        average_reopened=Avg("reopened_count"),
        overdue_conditions=Count(
            "pk",
            filter=Q(status=InspectionStatus.CONDITIONAL)
            & Q(conditions_due_at__isnull=False)
            & Q(conditions_due_at__lt=query.now),
        ),
        duration=Avg(
            _date_diff(F("completed_at"), F("started_at")),
            filter=Q(completed_at__isnull=False) & Q(started_at__isnull=False),
        ),
    )

    item_severity = _severity_filter(query, "inspection_item")
    items = (  # пурсиши №2
        InspectionItemResult.objects.for_company(company_id)
        .filter(
            Q(inspection__in=base.values("pk"))
            & Q(inspection__deleted_at__isnull=True)
            & item_severity
        )
        .aggregate(
            checked=Count("pk", filter=~Q(result=ItemResult.NOT_CHECKED)),
            failed=Count("pk", filter=Q(result=ItemResult.FAIL)),
            critical_failed=Count("pk", filter=Q(result=ItemResult.FAIL) & Q(is_critical=True)),
            corrective=Count("pk", filter=Q(corrective_action_required=True)),
            inspections_with_critical=Count(
                "inspection_id",
                filter=Q(result=ItemResult.FAIL) & Q(is_critical=True),
                distinct=True,
            ),
        )
    )

    certificates = (  # пурсиши №3
        QualityCertificate.objects.for_company(company_id)
        .filter(_certificate_q(query))
        .aggregate(**_certificate_aggregates(query))
    )

    decided = header["passed"] + header["failed"] + header["conditional"]
    return {
        **_envelope(query),
        "total": header["total"],
        "by_status": {
            "draft": header["draft"],
            "scheduled": header["scheduled"],
            "in_progress": header["in_progress"],
            "passed": header["passed"],
            "failed": header["failed"],
            "conditional": header["conditional"],
            "cancelled": header["cancelled"],
        },
        "decided": decided,
        "pass_rate": _rate(header["passed"], decided),
        "fail_rate": _rate(header["failed"], decided),
        "conditional_rate": _rate(header["conditional"], decided),
        "repeat_count": header["repeated"],
        "repeat_rate": _rate(header["repeated"], header["total"]),
        "average_reopened": _amount(header["average_reopened"]),
        "overdue_conditions": header["overdue_conditions"],
        "average_duration_hours": _hours(header["duration"]),
        "items_checked": items["checked"],
        "items_failed": items["failed"],
        "item_fail_rate": _rate(items["failed"], items["checked"]),
        "critical_failures": items["critical_failed"],
        "inspections_with_critical_failure": items["inspections_with_critical"],
        "corrective_actions_required": items["corrective"],
        "certificates": certificates,
    }


def _certificate_aggregates(query: AnalyticsQuery) -> dict[str, Any]:
    """Ҷамъбасти сертификат — ҳамон таъриф дар ду endpoint.

    ``expired`` аз ``expires_at`` ҲИСОБ мешавад, на аз ҳолати сабтшуда: модел
    қасдан ҳолати ``expired`` надорад (ниг. ``CertificateStatus``), вагарна
    ҳисобот то кор кардани вазифаи фонӣ дурӯғ мегуфт.
    """
    soon = query.today + dt.timedelta(days=CERTIFICATE_EXPIRY_SOON_DAYS)
    issued = Q(status=CertificateStatus.ISSUED)
    return {
        "total": Count("pk"),
        "draft": Count("pk", filter=Q(status=CertificateStatus.DRAFT)),
        "issued": Count("pk", filter=issued),
        "revoked": Count("pk", filter=Q(status=CertificateStatus.REVOKED)),
        "expired": Count(
            "pk", filter=issued & Q(expires_at__isnull=False) & Q(expires_at__lt=query.today)
        ),
        "expiring_soon": Count(
            "pk",
            filter=issued
            & Q(expires_at__isnull=False)
            & Q(expires_at__gte=query.today)
            & Q(expires_at__lte=soon),
        ),
    }


# =============================================================================
# 6. Нуқсҳо
# =============================================================================
def defects(query: AnalyticsQuery) -> dict[str, Any]:
    """Кушода, мӯҳлатгузашта, критикӣ, вақти ҳал, reopen ва тақсимот.

    БУҶЕТИ ПУРСИШ: 3 (ҷамъ, аз рӯи категория, аз рӯи ҷойгиршавӣ).
    """
    company_id = query.company_id
    base = ConstructionDefect.objects.for_company(company_id).filter(_defect_q(query))
    open_q = Q(status__in=OPEN_DEFECT_STATUSES)

    header = base.aggregate(  # пурсиши №1
        total=Count("pk"),
        open=Count("pk", filter=open_q),
        overdue=Count(
            "pk", filter=open_q & Q(due_date__isnull=False) & Q(due_date__lt=query.today)
        ),
        critical_open=Count("pk", filter=open_q & Q(severity=DefectSeverity.CRITICAL)),
        resolved=Count("pk", filter=Q(status=DefectStatus.RESOLVED)),
        verified=Count("pk", filter=Q(status=DefectStatus.VERIFIED)),
        rejected=Count("pk", filter=Q(status=DefectStatus.REJECTED)),
        cancelled=Count("pk", filter=Q(status=DefectStatus.CANCELLED)),
        reopened=Count("pk", filter=Q(reopened_count__gt=0)),
        unassigned=Count("pk", filter=open_q & Q(assigned_to__isnull=True)),
        low=Count("pk", filter=Q(severity=DefectSeverity.LOW)),
        medium=Count("pk", filter=Q(severity=DefectSeverity.MEDIUM)),
        high=Count("pk", filter=Q(severity=DefectSeverity.HIGH)),
        critical=Count("pk", filter=Q(severity=DefectSeverity.CRITICAL)),
        resolution=Avg(
            _date_diff(F("resolved_at"), F("detected_at")), filter=Q(resolved_at__isnull=False)
        ),
        verification=Avg(
            _date_diff(F("verified_at"), F("resolved_at")),
            filter=Q(verified_at__isnull=False) & Q(resolved_at__isnull=False),
        ),
    )

    by_category = list(  # пурсиши №2
        base.values("category")
        .annotate(
            total=Count("pk"),
            open=Count("pk", filter=open_q),
            critical=Count("pk", filter=Q(severity=DefectSeverity.CRITICAL)),
        )
        .order_by()
    )
    by_location = list(  # пурсиши №3
        base.values("location_id", "location__label", "location__kind")
        .annotate(total=Count("pk"), open=Count("pk", filter=open_q))
        .order_by()
    )

    category_names = dict(DefectCategory.choices)
    closed = header["verified"] + header["rejected"] + header["cancelled"]
    return {
        **_envelope(query),
        "total": header["total"],
        "open": header["open"],
        "closed": closed,
        "overdue": header["overdue"],
        "critical_open": header["critical_open"],
        "unassigned": header["unassigned"],
        "by_status": {
            "resolved": header["resolved"],
            "verified": header["verified"],
            "rejected": header["rejected"],
            "cancelled": header["cancelled"],
        },
        "by_severity": {
            "low": header["low"],
            "medium": header["medium"],
            "high": header["high"],
            "critical": header["critical"],
        },
        "reopened_count": header["reopened"],
        "reopen_rate": _rate(header["reopened"], header["total"]),
        "average_resolution_hours": _hours(header["resolution"]),
        "average_verification_hours": _hours(header["verification"]),
        "by_category": [
            {
                "code": row["category"],
                "name": category_names.get(row["category"], row["category"]),
                "total": row["total"],
                "open": row["open"],
                "critical": row["critical"],
            }
            for row in sorted(by_category, key=lambda item: (-item["total"], item["category"]))
        ],
        "by_location": [
            {
                "location_id": str(row["location_id"]),
                "location_label": row["location__label"],
                "kind": row["location__kind"],
                "total": row["total"],
                "open": row["open"],
            }
            for row in sorted(
                by_location, key=lambda item: (-item["total"], str(item["location_id"]))
            )
        ],
    }


# =============================================================================
# 7. Ҳуҷҷатҳо
# =============================================================================
def documents(query: AnalyticsQuery) -> dict[str, Any]:
    """Дар интизори баррасӣ, мӯҳлатгузашта, ивазшуда ва тасдиқнашуда.

    Дар домени ҳуҷҷат худи ҳуҷҷат мӯҳлат надорад — мӯҳлат ду ҷо ҳаст: мӯҳлати
    ҶАВОБИ transmittal (``due_date``) ва мӯҳлати эътибори СЕРТИФИКАТ
    (``expires_at``). Ҳарду ин ҷо бо номи ошкоро оварда мешаванд, то «expired»
    ба ду маънои гуногун нарасад.

    БУҶЕТИ ПУРСИШ: 4 (ҳуҷҷат, тақсимот, тасдиқ, сертификат).
    """
    company_id = query.company_id
    base = ConstructionDocument.objects.for_company(company_id).filter(_document_q(query))

    header = base.aggregate(  # пурсиши №1
        total=Count("pk"),
        draft=Count("pk", filter=Q(status=DocumentStatus.DRAFT)),
        under_review=Count("pk", filter=Q(status=DocumentStatus.UNDER_REVIEW)),
        approved=Count("pk", filter=Q(status=DocumentStatus.APPROVED)),
        rejected=Count("pk", filter=Q(status=DocumentStatus.REJECTED)),
        issued=Count("pk", filter=Q(status=DocumentStatus.ISSUED)),
        superseded=Count("pk", filter=Q(status=DocumentStatus.SUPERSEDED)),
        archived=Count("pk", filter=Q(status=DocumentStatus.ARCHIVED)),
        without_revision=Count("pk", filter=Q(current_revision__isnull=True)),
    )

    document_ids = base.values("pk")
    distributions = (  # пурсиши №2
        ConstructionDocumentDistribution.objects.for_company(company_id)
        .filter(
            Q(document_id__in=document_ids)
            & Q(document__deleted_at__isnull=True)
            & Q(transmittal__deleted_at__isnull=True)
        )
        .aggregate(
            total=Count("pk"),
            issued=Count("pk", filter=Q(issued_at__isnull=False)),
            acknowledged=Count("pk", filter=Q(acknowledged_at__isnull=False)),
            unacknowledged=Count(
                "pk", filter=Q(issued_at__isnull=False) & Q(acknowledged_at__isnull=True)
            ),
            overdue=Count(
                "pk",
                filter=Q(issued_at__isnull=False)
                & Q(acknowledged_at__isnull=True)
                & Q(transmittal__due_date__isnull=False)
                & Q(transmittal__due_date__lt=query.today),
            ),
            turnaround=Avg(
                _date_diff(F("acknowledged_at"), F("issued_at")),
                filter=Q(acknowledged_at__isnull=False) & Q(issued_at__isnull=False),
            ),
        )
    )

    approvals = (  # пурсиши №3
        ConstructionDocumentApproval.objects.for_company(company_id)
        .filter(Q(document_id__in=document_ids) & Q(document__deleted_at__isnull=True))
        .aggregate(
            total=Count("pk"),
            pending=Count("pk", filter=Q(decision=DocumentApprovalDecision.PENDING)),
            approved=Count("pk", filter=Q(decision=DocumentApprovalDecision.APPROVED)),
            approved_with_comments=Count(
                "pk", filter=Q(decision=DocumentApprovalDecision.APPROVED_WITH_COMMENTS)
            ),
            rejected=Count("pk", filter=Q(decision=DocumentApprovalDecision.REJECTED)),
            decision_time=Avg(
                _date_diff(F("decided_at"), F("created_at")), filter=Q(decided_at__isnull=False)
            ),
        )
    )

    certificates = (  # пурсиши №4
        QualityCertificate.objects.for_company(company_id)
        .filter(_certificate_q(query))
        .aggregate(**_certificate_aggregates(query))
    )

    return {
        **_envelope(query),
        "total": header["total"],
        "by_status": {
            "draft": header["draft"],
            "under_review": header["under_review"],
            "approved": header["approved"],
            "rejected": header["rejected"],
            "issued": header["issued"],
            "superseded": header["superseded"],
            "archived": header["archived"],
        },
        "pending_review": header["under_review"],
        "superseded": header["superseded"],
        "without_revision": header["without_revision"],
        "approvals": {
            "total": approvals["total"],
            "pending": approvals["pending"],
            "approved": approvals["approved"] + approvals["approved_with_comments"],
            "rejected": approvals["rejected"],
            "average_decision_hours": _hours(approvals["decision_time"]),
        },
        "distributions": {
            "total": distributions["total"],
            "issued": distributions["issued"],
            "acknowledged": distributions["acknowledged"],
            "unacknowledged": distributions["unacknowledged"],
            "overdue_acknowledgement": distributions["overdue"],
            "acknowledgement_rate": _rate(distributions["acknowledged"], distributions["issued"]),
            "average_acknowledgement_hours": _hours(distributions["turnaround"]),
        },
        "certificates": certificates,
    }


# =============================================================================
# 8. Ҷамъбасти dashboard
# =============================================================================
def summary(query: AnalyticsQuery, *, use_cache: bool = False) -> dict[str, Any]:
    """Рақамҳои сарлавҳаи dashboard аз ҳашт домен.

    Ин функсия endpoint-ҳои домениро ДАЪВАТ НАМЕКУНАД: ҳар яке аз онҳо се то
    шаш пурсиш мебарад ва ҷамъи онҳо ба 25+ пурсиш мерасид. Ин ҷо ҳар домен
    ЯК aggregate-и танг дорад — маҳз ҳамон панҷ-шаш рақаме, ки ба сарлавҳа
    мебарояд.

    БУҶЕТИ ПУРСИШ: 10 (ду барои пешрафт, як барои ҳар домени боқимонда ва як
    барои тақсимоти ҳуҷҷат).
    """
    if use_cache:
        key = summary_cache_key(query)
        cached = cache.get(key)
        if cached is not None:
            return {**cached, "cached": True}
        payload = _summary_payload(query)
        cache.set(key, payload, SUMMARY_CACHE_TTL)
        return {**payload, "cached": False}
    return {**_summary_payload(query), "cached": False}


def summary_cache_key(query: AnalyticsQuery) -> str:
    """Калиди кэши TENANT-AWARE.

    ``company_id`` ҷузъи ЯКУМИ калид аст ва ҳеҷ гоҳ аз fingerprint-и филтрҳо
    ҳисоб намешавад: ду ширкат бо филтри якхела набояд ҳеҷ гоҳ ба як сатр
    расанд. ``now`` ба калид ДОХИЛ НАМЕШАВАД — вагарна ҳар дархост калиди нав
    месохт ва кэш 0% зарба медод; ба ҷои он TTL кӯтоҳ аст ва кӯҳнагӣ дар
    майдони ``cached`` ошкор мегардад. ``today`` бошад ҳатман дохил мешавад:
    рақамҳои «мӯҳлат гузашт» аз он вобастаанд ва нимишаб бояд калиди нав диҳад.
    """
    # *** ДОИРА ҲАТМАН ДАР КАЛИД АСТ ***
    # Бе он кэши портфели СОҲИБ ба мудири лоиҳа дода мешуд: ҳарду ҳамон
    # ``company_id`` ва ҳамон филтрҳо доранд ва фарқашон ТАНҲО доира аст.
    scope = (
        "all" if query.project_scope is None else ",".join(sorted(map(str, query.project_scope)))
    )
    fingerprint = json.dumps(
        {
            "version": SUMMARY_CACHE_VERSION,
            "today": query.today.isoformat(),
            "scope": scope,
            "date_from": query.date_from.isoformat() if query.date_from else None,
            "date_to": query.date_to.isoformat() if query.date_to else None,
            **filters_echo(query),
        },
        sort_keys=True,
    )
    digest = hashlib.sha256(fingerprint.encode("utf-8")).hexdigest()[:32]
    return f"construction:analytics:summary:{query.company_id}:{digest}"


def _summary_payload(query: AnalyticsQuery) -> dict[str, Any]:
    company_id = query.company_id
    today = query.today

    latest, project_count = _latest_snapshot_pairs(query)  # пурсиши №1
    snapshot = (  # пурсиши №2
        ProgressSnapshot.objects.for_company(company_id)
        .filter(_snapshot_q(query) & Q(wbs_node__isnull=True) & latest)
        .aggregate(
            planned=Avg("planned_progress"),
            actual=Avg("actual_progress"),
            variance=Avg("variance"),
            at_risk=Count("pk", filter=Q(at_risk=True)),
        )
    )

    open_task = Q(status__in=OPEN_TASK_STATUSES)
    task_row = (  # пурсиши №3
        ConstructionTask.objects.for_company(company_id)
        .filter(_task_q(query))
        .aggregate(
            total=Count("pk"),
            open=Count("pk", filter=open_task),
            overdue=Count(
                "pk",
                filter=open_task
                & Q(planned_end_date__isnull=False)
                & Q(planned_end_date__lt=today),
            ),
            blocked=Count("pk", filter=Q(status=ConstructionTask.Status.BLOCKED)),
            completed=Count(
                "pk",
                filter=Q(
                    status__in=(
                        ConstructionTask.Status.COMPLETED,
                        ConstructionTask.Status.VERIFIED,
                    )
                ),
            ),
            cancelled=Count("pk", filter=Q(status=ConstructionTask.Status.CANCELLED)),
        )
    )

    milestone_row = (  # пурсиши №4
        ConstructionMilestone.objects.for_company(company_id)
        .filter(_milestone_q(query) & _date_window("planned_date", query))
        .aggregate(
            total=Count("pk"),
            achieved=Count("pk", filter=Q(status=ConstructionMilestone.Status.ACHIEVED)),
            missed=Count("pk", filter=Q(status=ConstructionMilestone.Status.MISSED)),
            at_risk=Count("pk", filter=Q(status=ConstructionMilestone.Status.AT_RISK)),
        )
    )

    daily_row = (  # пурсиши №5
        DailySiteReport.objects.for_company(company_id)
        .filter(_daily_report_q(query))
        .aggregate(
            total=Count("pk"),
            submitted=Count("pk", filter=Q(status=DailyReportStatus.SUBMITTED)),
            approved=Count("pk", filter=Q(status=DailyReportStatus.APPROVED)),
            draft=Count("pk", filter=Q(status=DailyReportStatus.DRAFT)),
        )
    )

    inspection_row = (  # пурсиши №6
        Inspection.objects.for_company(company_id)
        .filter(_inspection_q(query))
        .aggregate(
            total=Count("pk"),
            passed=Count("pk", filter=Q(status=InspectionStatus.PASSED)),
            failed=Count("pk", filter=Q(status=InspectionStatus.FAILED)),
            decided=Count("pk", filter=Q(status__in=DECIDED_INSPECTION_STATUSES)),
        )
    )

    open_defect = Q(status__in=OPEN_DEFECT_STATUSES)
    defect_row = (  # пурсиши №7
        ConstructionDefect.objects.for_company(company_id)
        .filter(_defect_q(query))
        .aggregate(
            total=Count("pk"),
            open=Count("pk", filter=open_defect),
            overdue=Count(
                "pk", filter=open_defect & Q(due_date__isnull=False) & Q(due_date__lt=today)
            ),
            critical_open=Count("pk", filter=open_defect & Q(severity=DefectSeverity.CRITICAL)),
        )
    )

    document_base = ConstructionDocument.objects.for_company(company_id).filter(_document_q(query))
    document_row = document_base.aggregate(  # пурсиши №8
        total=Count("pk"),
        pending_review=Count("pk", filter=Q(status=DocumentStatus.UNDER_REVIEW)),
        superseded=Count("pk", filter=Q(status=DocumentStatus.SUPERSEDED)),
    )
    distribution_row = (  # пурсиши №9
        ConstructionDocumentDistribution.objects.for_company(company_id)
        .filter(
            Q(document_id__in=document_base.values("pk"))
            & Q(document__deleted_at__isnull=True)
            & Q(transmittal__deleted_at__isnull=True)
        )
        .aggregate(
            unacknowledged=Count(
                "pk", filter=Q(issued_at__isnull=False) & Q(acknowledged_at__isnull=True)
            )
        )
    )
    certificate_row = (  # пурсиши №10
        QualityCertificate.objects.for_company(company_id)
        .filter(_certificate_q(query))
        .aggregate(**_certificate_aggregates(query))
    )

    milestone_decided = milestone_row["achieved"] + milestone_row["missed"]
    return {
        **_envelope(query),
        "progress": {
            "projects": project_count,
            "planned": _amount(snapshot["planned"]),
            "actual": _amount(snapshot["actual"]),
            "variance": _amount(snapshot["variance"]),
            "at_risk_projects": snapshot["at_risk"],
        },
        "schedule": {
            "milestones_total": milestone_row["total"],
            "achieved": milestone_row["achieved"],
            "missed": milestone_row["missed"],
            "at_risk": milestone_row["at_risk"],
            "completion_rate": _rate(milestone_row["achieved"], milestone_decided),
        },
        "tasks": {
            "total": task_row["total"],
            "open": task_row["open"],
            "overdue": task_row["overdue"],
            "blocked": task_row["blocked"],
            "completed": task_row["completed"],
            "completion_rate": _rate(
                task_row["completed"], task_row["total"] - task_row["cancelled"]
            ),
        },
        "daily_reports": {
            "total": daily_row["total"],
            "submitted": daily_row["submitted"],
            "approved": daily_row["approved"],
            "draft": daily_row["draft"],
        },
        "inspections": {
            "total": inspection_row["total"],
            "passed": inspection_row["passed"],
            "failed": inspection_row["failed"],
            "pass_rate": _rate(inspection_row["passed"], inspection_row["decided"]),
        },
        "defects": {
            "total": defect_row["total"],
            "open": defect_row["open"],
            "overdue": defect_row["overdue"],
            "critical_open": defect_row["critical_open"],
        },
        "documents": {
            "total": document_row["total"],
            "pending_review": document_row["pending_review"],
            "superseded": document_row["superseded"],
            "unacknowledged": distribution_row["unacknowledged"],
            "expired_certificates": certificate_row["expired"],
            "expiring_certificates": certificate_row["expiring_soon"],
        },
    }


# =============================================================================
# 9. Timeline
# =============================================================================
def timeline_visibility_q(company: Any, *, has_permission: Any) -> Q:
    """Тангкунии timeline аз рӯи иҷозат — БЕ пурсиши иловагӣ.

    Timeline ҷадвали ЯГОНАИ ``ConstructionStatusHistory`` аст ва он ҳамаи ҳашт
    доменро дар бар мегирад. Аксари домен бо ``construction.view`` дида
    мешавад, вале ҳуҷҷат сатҳи МАХФИЯТ дорад ва он аллакай дар
    ``services_document.CONFIDENTIALITY_PERMISSION`` муайян шудааст. Такрори
    он қоида ин ҷо ду манбаи ҳақиқат месохт: ҳуҷҷат аз рӯйхат пинҳон мешуд,
    вале сатри таърихи он бо унвон ва сабаб дар timeline мемонд.

    Тангкунӣ бо ЗЕРПУРСИШ меравад (``entity_id__in=<subquery>``), на бо
    рӯйхати ID-ҳои дар Python хондашуда: рӯйхат бо ҳазор ҳуҷҷат дархостро
    мекушт ва ҳар саҳифаи timeline пурсиши иловагӣ мегирифт.
    """
    blocked_levels = [
        level for level, code in CONFIDENTIALITY_PERMISSION.items() if not has_permission(code)
    ]
    if not blocked_levels:
        return Q()
    blocked_documents = (
        ConstructionDocument.objects.for_company(company)
        .filter(confidentiality__in=blocked_levels)
        .values("pk")
    )
    blocked_revisions = (
        ConstructionDocumentRevision.objects.for_company(company)
        .filter(document__confidentiality__in=blocked_levels, document__deleted_at__isnull=True)
        .values("pk")
    )
    return ~(
        Q(entity_type=DOCUMENT_ENTITY, entity_id__in=blocked_documents)
        | Q(entity_type=DOCUMENT_REVISION_ENTITY, entity_id__in=blocked_revisions)
    )


def timeline_queryset(
    base: QuerySet[ConstructionStatusHistory],
    query: AnalyticsQuery,
    *,
    has_permission: Any,
    entity_type: str = "",
    entity_id: Any = None,
) -> QuerySet[ConstructionStatusHistory]:
    """Рӯйхати ягонаи рӯйдодҳо — филтр, тартиб ва ``select_related``.

    ``changed_by`` ҳатман ``select_related`` мешавад: бе он ҳар сатри саҳифа
    як пурсиши иловагӣ ба ҷадвали корбарон мезад (N+1-и классикӣ дар рӯйхати
    25-сатра = 26 пурсиш).
    """
    condition = _project_filter(query) & _datetime_window("occurred_at", query)
    if entity_type:
        condition &= Q(entity_type=entity_type)
    if entity_id is not None:
        condition &= Q(entity_id=entity_id)
    if query.manager_id is not None:
        condition &= Q(changed_by_id=query.manager_id)
    if query.status:
        condition &= Q(to_status=query.status)
    condition &= timeline_visibility_q(query.company, has_permission=has_permission)
    return base.filter(condition).select_related("changed_by").order_by("-occurred_at", "-id")
