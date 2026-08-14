"""«Рӯзи ман» — ҷамъбасти сатҳи КОРБАР барои PWA-и объект (Phase 15).

*** ЧАРО ИН МОДУЛ УМУМАН ВУҶУД ДОРАД ***

Дар система аллакай даҳҳо ҷамъбаст ҳаст: ``construction/analytics/summary/``,
``executive/dashboard/``, ``workforce/attendance/today/``. Ҳамаи онҳо ба ЯК
савол ҷавоб медиҳанд — «дар ин ЛОИҲА/ШИРКАТ чӣ ҳол аст?». Ҳеҷ яке ба саволи
дигар ҷавоб намедиҳад: «ба МАН имрӯз чӣ кор аст?».

Ин фарқи мавзӯӣ нест, фарқи ДАРВОЗА низ ҳаст: ``executive.*`` иҷозати
``executive.view``-ро талаб мекунад, ки ба ``foreman``/``engineer`` ҲЕҶ ГОҲ
дода намешавад (ниг. ``ROLE_TEMPLATES``). Яъне прораб мизи кории роҳбариятро
кушода наметавонад ва экрани ``/field/today``-и бе ин endpoint маҷбур мешуд
8–10 дархости алоҳида фиристад — рӯи шабакаи мобилии объект ин на «сусттар»,
балки «кор намекунад» аст.

*** ҚОИДАИ ЯГОНАИ АМНИЯТӢ: БАХШИ БЕИҶОЗАТ НЕСТ, НА 403 ***

Ҷавоб як луғати бахшҳост ва бахше, ки корбар ҳаққи дидан надорад, дар ҷавоб
УМУМАН ВУҶУД НАДОРАД. Ин ҳамон қарори ``apps/documents/views.py::_allowed_kinds``
аст ва сабабаш дақиқ аст: ``403`` барои як бахш тамоми ҷавобро мекушт, ва
«бахши холӣ» дурӯғи хатарнок мебуд — прораб «нуқс надорам» мехонд, дар ҳоле
ки ӯ танҳо ҳаққи дидани нуқсро надорад. Набудани калид ягона ҷавоби ростест.

Ду дарвоза ҳамзамон кор мекунанд ва ҳарду бояд «ҳа» гӯянд:

    иҷозати RBAC   → «оё ИН КОРБАР ҳақ дорад?»   (``authz.permission_codes``)
    имконияти план → «оё ИН ШИРКАТ харидааст?»  (``Subscription.has_feature``)

*** БУҶЕТИ ДАРХОСТ ***

Буҷет аз ҲАҶМИ маълумот вобаста НЕСТ: 3 вазифа ва 30 вазифа ҳамон шумораи
пурсишро медиҳанд. Ҳар бахш маҳдудияти сахти худро дорад:

* иҷозатҳо — ЯК маротиба бо ``authz.permission_codes`` (намунаи
  ``executive.services_engine._membership_permissions``; даъвати
  ``has_permission`` барои ҳар код ҳашт пурсиши беҳуда медод);
* обуна — ЯК маротиба бо ``entitlements.get_subscription``; ҳамаи чор санҷиши
  имконият аз ҳамон як сатр ҷавоб мегиранд;
* ҳар бахш — ЯК пурсиши ҳисоб (``aggregate``) ва ЯК пурсиши пешнамоиш бо
  ``[:PREVIEW_LIMIT]``.

Ҳеҷ ҷо ``len(queryset)`` нест ва ҳеҷ ҷо ҳалқа рӯи сатрҳо пурсиши нав
намесозад — маҳз ҳаминро ``test_field_today.py::test_query_budget_is_flat``
бо 3 ва 30 объект месанҷад.

*** ЧАРО МАНТИҚИ ДОМЕН ИН ҶО ТАКРОР НАМЕШАВАД ***

Таърифи «кушода» аз ХУДИ домен меояд:
``services_analytics.OPEN_TASK_STATUSES`` ва ``services_defect.OPEN_STATUSES``.
Нусхабардории ин рӯйхатҳо маънои онро дошт, ки рӯзи илова шудани ҳолати нав
экрани объект хомӯшона аз ҳақиқат ҷудо мешавад.
"""

from __future__ import annotations

import dataclasses
import datetime as dt
from collections.abc import Callable
from typing import Any, Final

from django.db.models import Count, F, Q, QuerySet
from django.utils import timezone

from apps.common.company_time import company_day_bounds, company_localdate, company_timezone
from apps.permissions.services import authz
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.feature_registry import Feature

__all__ = [
    "PREVIEW_LIMIT",
    "SECTIONS",
    "SECTION_CODES",
    "FieldContext",
    "FieldSection",
    "build_today",
    "feature_allowed",
]

#: Чанд сатри аввали ҳар бахш ба ҷавоб меафтад.
#:
#: 【ЧАРО РАҚАМИ СОБИТ ВА НА ПАРАМЕТРИ ``?limit=``】Ин endpoint ҷамъбаст аст,
#: на феҳрист. Параметри маҳдудият онро ба феҳристи бе пагинатсия табдил медод
#: (``?limit=10000``) ва буҷети собити дархостро ба буҷети собити ПУРСИШ, вале
#: озоди ҲАҶМ мубаддал мекард. Кӣ рӯйхати пурраро мехоҳад, ба endpoint-и
#: домении ҳамон бахш меравад — ``count`` маҳз барои ҳамин дар ҷавоб ҳаст.
PREVIEW_LIMIT: Final = 5

#: Коди «ҳеҷ имконият лозим нест» — бахши ҳастаи маҳсул (огоҳинома, тасдиқ).
#: Ниг. рӯйхати истиснои ``apps/subscriptions/permissions_saas.py``.
_CORE: Final = ""


# =============================================================================
# 1. Контексти дархост — ҳамаи маълумоти МУШТАРАКи бахшҳо
# =============================================================================
@dataclasses.dataclass(frozen=True)
class FieldContext:
    """Ҳамаи он чи ҳар бахш лозим дорад — ҷамъоваришуда ЯК маротиба.

    ``_cache`` барои қиматҳои КАМЁФТ аст: доираи лоиҳа танҳо ба як бахш
    (расониданиҳо) лозим аст ва ҳисоби эҳтиётии он барои ҳар дархост як
    пурсиши беҳуда мешуд.
    """

    company: Any
    user: Any
    membership: Any
    permissions: frozenset[str]
    subscription: Any
    now: dt.datetime
    today: dt.date
    _cache: dict[str, Any] = dataclasses.field(default_factory=dict, repr=False, compare=False)

    def day_bounds(self) -> tuple[dt.datetime, dt.datetime]:
        """``[оғози имрӯз, оғози фардо)`` дар минтақаи вақти ШИРКАТ."""
        if "day_bounds" not in self._cache:
            self._cache["day_bounds"] = company_day_bounds(self.company, self.today)
        return self._cache["day_bounds"]

    def project_ids(self) -> tuple[Any, ...]:
        """Лоиҳаҳое, ки ин корбар дар онҳо нақши сохтмонӣ дорад.

        *** ҲОЛАТИ ХОЛӢ МАЪНОИ «ҲАМА» НЕСТ ***

        Дарси ``authz.accessible_project_ids``: як ``if not ids:``-и бепарво
        тамоми ширкатро ба корбари бе ягон таъинот мекушояд. Ин ҷо натиҷаи
        холӣ ҳамеша «ҳеҷ лоиҳа» маъно дорад ва ҳамчун филтри ошкор ба
        ``Q(project_id__in=[])`` мегузарад.
        """
        if "project_ids" not in self._cache:
            from apps.construction.models import ConstructionRoleAssignment

            rows = (
                ConstructionRoleAssignment.objects.for_company(self.company)
                .filter(user=self.user, project__deleted_at__isnull=True)
                .values_list("project_id", flat=True)
            )
            # ``key=str``: SQLite сатр медиҳад, PostgreSQL ``UUID`` — тартиб
            # бояд дар ҳар ду база як хел бошад (ҳамон эҳтиёти ``authz``).
            self._cache["project_ids"] = tuple(sorted(set(rows), key=str))
        return self._cache["project_ids"]

    def worker(self) -> Any:
        """Профили корманди ҲАМИН корбар дар ҲАМИН ширкат (ё ``None``).

        ``WorkerProfile.user`` ихтиёрист: одами дар система ҳисоб дошта
        метавонад профили кадрӣ надошта бошад. Дар он ҳолат бахши баст
        ҳамоно ВУҶУД ДОРАД (иҷозат ҳаст), вале холӣ аст — «ҳуқуқ надорам» ва
        «маълумот нест» ду ҷавоби гуногунанд ва набояд омехта шаванд.
        """
        if "worker" not in self._cache:
            from apps.workforce.models_worker import WorkerProfile

            self._cache["worker"] = (
                WorkerProfile.objects.for_company(self.company)
                .filter(user=self.user)
                .order_by("created_at", "pk")
                .first()
            )
        return self._cache["worker"]


# =============================================================================
# 2. Дарвозаи имконияти план — ҲАМОН қоидаи ``RequiresFeature``, вале нарм
# =============================================================================
def feature_allowed(subscription: Any, feature: str) -> bool:
    """Оё бахши ин имконият дар ҷавоб бошад.

    *** ЧАРО ИН ҶО ``entitlements.gate_feature`` ДАЪВАТ НАМЕШАВАД ***

    Худи қоида ҳамон қоидаест ва ин ҷо тағйир НАМЕЁБАД:

        манбаи entitlement нест (``plan`` холӣ + override холӣ) → fail-OPEN;
        вагарна → обунаи ФАЪОЛ, ки ин имконият дорад.

    Фарқ танҳо дар ДУ чиз аст:

    1. ``gate_feature`` истисно мепартояд (403). Ин ҷо 403 ҷавоби нодуруст
       мебуд — бахши бе план бояд НАБОШАД, на тамоми ҷамъбастро кушад;
    2. ``gate_feature`` ``company`` мегирад ва ҳар даъват як ``SELECT``-и нав
       месозад. Ин ҷо чор имконият санҷида мешавад ва он чор пурсиши беҳуда
       мешуд — маҳз ҳамон камбудие, ки docstring-и худи ``gate_feature`` онро
       шарҳ медиҳад. Обуна ЯК бор гирифта мешавад ва ҳар чор савол аз ҳамон
       сатр ҷавоб мегирад.

    Такрори қоида қарзи ошкор аст, бинобар ин тести
    ``test_field_feature_gate_matches_requires_feature`` баробарии рафтори ин
    функсия ва ``gate_feature``-ро дар ҳар ду натиҷа талаб мекунад.
    """
    if not feature:
        return True
    if subscription is None or not (subscription.plan_id or subscription.entitlements):
        return True
    return bool(subscription.is_active and subscription.has_feature(feature))


# =============================================================================
# 3. Бахшҳо
# =============================================================================
@dataclasses.dataclass(frozen=True)
class FieldSection:
    """Як бахши ҷавоб: код + ду дарвоза + созанда.

    Дарвозаҳо ДОДА мешаванд, на дар дохили созанда навишта — вагарна бахши
    нав метавонист дарвозаро «фаромӯш» кунад ва ҳеҷ кас инро дар review
    намедид. Реестр ягона ҷои ҳақиқат аст.
    """

    code: str
    permission: str
    feature: str
    build: Callable[[FieldContext], dict[str, Any]]


def _preview(queryset: QuerySet, row: Callable[[Any], dict[str, Any]]) -> list[dict[str, Any]]:
    """Аввалин ``PREVIEW_LIMIT`` сатр ҳамчун луғат — ЯК пурсиш, ҳамеша.

    Буриш дар БАЗА меравад (``[:PREVIEW_LIMIT]`` → ``LIMIT``), на дар Python:
    ин ягона фарқи «як пурсиши сабук» ва «кашидани тамоми ҷадвал» аст.
    """
    return [row(obj) for obj in queryset[:PREVIEW_LIMIT]]


def _project_ref(obj: Any) -> dict[str, Any]:
    """Лоиҳа ҳамчун се майдони устувор — бе PII ва бе рақами молиявӣ."""
    project = obj.project
    return {
        "project_id": str(project.pk),
        "project_code": project.code,
        "project_name": project.name,
    }


# --- 3.1 Баст ва check-in ------------------------------------------------------
def _build_shift(ctx: FieldContext) -> dict[str, Any]:
    """Басти имрӯза ва ҳолати воқеии ҳозирии ҳамин корбар."""
    from apps.workforce.models_attendance import (
        AttendanceRecord,
        AttendanceStatus,
        WorkShift,
        WorkShiftStatus,
    )

    worker = ctx.worker()
    if worker is None:
        return {"worker_id": None, "shift": None, "attendance": None, "checked_in": False}

    shift = (
        WorkShift.objects.for_company(ctx.company)
        .filter(worker=worker, date=ctx.today)
        .exclude(status=WorkShiftStatus.CANCELLED)
        .select_related("template", "project")
        .order_by("planned_start", "pk")
        .first()
    )
    record = (
        AttendanceRecord.objects.for_company(ctx.company)
        .filter(worker=worker, date=ctx.today)
        .select_related("project")
        .order_by("-created_at", "-pk")
        .first()
    )
    return {
        "worker_id": str(worker.pk),
        "shift": None
        if shift is None
        else {
            "id": str(shift.pk),
            "status": shift.status,
            "planned_start": shift.planned_start,
            "planned_end": shift.planned_end,
            "template_name": shift.template.name if shift.template_id else "",
            **_project_ref(shift),
        },
        "attendance": None
        if record is None
        else {
            "id": str(record.pk),
            "status": record.status,
            "check_in": record.check_in,
            "check_out": record.check_out,
            "late_minutes": record.late_minutes,
            "worked_minutes": record.worked_minutes,
            **_project_ref(record),
        },
        # «Дар объект ҳастам» = check-in шуд ва check-out ҳанӯз нашуд. Ҳолати
        # ``missing_checkout`` қасдан ``False`` НЕСТ: одам воқеан дар объект
        # монд ва экран бояд тугмаи «баромадан»-ро нишон диҳад.
        "checked_in": bool(
            record is not None
            and record.check_in is not None
            and record.check_out is None
            and record.status != AttendanceStatus.CANCELLED
        ),
    }


# --- 3.2 Вазифаҳои ман ---------------------------------------------------------
def _my_tasks(ctx: FieldContext) -> QuerySet:
    """Вазифаҳои КУШОДАи ба ин корбар вобаста.

    *** ЧАРО ДУ МАНБАЪ ВА ЧАРО ``distinct`` ***

    Дар домен ду роҳи вобастагӣ вуҷуд дорад ва ҳарду воқеӣ ҳастанд:
    ``responsible_user`` (як масъул) ва ҷадвали ``ConstructionTaskAssignee``
    (иҷрокунандагон). Экрани объект бояд ҳардуро якҷоя нишон диҳад, вагарна
    иҷрокунандаи оддӣ рӯйхати холӣ мебинад.

    ``OR`` рӯи ҷадвали фарзанд ``JOIN`` месозад ва як вазифа бо ду
    иҷрокунанда ду сатр медод — ``distinct()`` ҳатмист. Ҳамин сабаб дар
    ҳисоб низ ``Count(distinct=True)`` истифода мешавад.

    *** ЧАРО ``task_assignees__deleted_at`` ОШКОРО САНҶИДА МЕШАВАД ***

    ``ConstructionTaskAssignee`` soft-delete дорад, вале ``JOIN`` аз manager-и
    модел НАМЕГУЗАРАД: бе ин шарт корманди аз бригада БАРОВАРДАШУДА вазифаро
    боз медид ва «рӯзи ман»-и ӯ бо кори бегона пур мешуд.

    *** ФИЛТРИ ОМОДАИ ДОМЕН ҲАНӮЗ ВАСЛ НЕСТ ***

    То Phase 15 ``ConstructionTaskViewSet.filterset_fields`` танҳо
    ``responsible_user`` дошт. Ҳамзамон бо ин мавҷ дар
    ``apps/construction/filters_field.py`` филтри ``?assigned_to_me=`` пайдо
    мешавад ва ҳамин ``Q``-ро дорад — вале он ҳоло методи ЗАКРИТИ (``_mine``)
    як ``FilterSet`` аст ва аз берун даъватшаванда нест. Аз ин рӯ queryset ин
    ҷо ОШКОРО сохта мешавад: ``getattr``-и мулоим рӯи филтри эҳтимолии оянда
    хомӯшона ба «ҳамаи вазифаҳои ширкат» табдил меёфт. Талаби ошкори
    баровардани ``assigned_to_me_q(user)`` ба сатҳи модул дар ҳисоботи мавҷ
    сабт шудааст — соҳиби он ``apps/construction``, на ин апп.
    """
    from apps.construction.models_task import ConstructionTask
    from apps.construction.services_analytics import OPEN_TASK_STATUSES

    mine = Q(responsible_user=ctx.user) | Q(
        task_assignees__user=ctx.user, task_assignees__deleted_at__isnull=True
    )
    return (
        ConstructionTask.objects.for_company(ctx.company)
        .filter(mine, status__in=OPEN_TASK_STATUSES)
        .distinct()
    )


def _build_tasks(ctx: FieldContext) -> dict[str, Any]:
    base = _my_tasks(ctx)
    overdue = Q(planned_end_date__isnull=False, planned_end_date__lt=ctx.today)
    totals = base.aggregate(
        total=Count("pk", distinct=True),
        overdue=Count("pk", filter=overdue, distinct=True),
    )
    rows = base.select_related("project").order_by(
        F("planned_end_date").asc(nulls_last=True), "created_at", "pk"
    )
    return {
        "total": totals["total"],
        "overdue": totals["overdue"],
        "items": _preview(
            rows,
            lambda task: {
                "id": str(task.pk),
                "title": task.title,
                "status": task.status,
                "priority": task.priority,
                "planned_end_date": task.planned_end_date,
                "progress_percent": task.progress_percent,
                "is_overdue": bool(
                    task.planned_end_date is not None and task.planned_end_date < ctx.today
                ),
                **_project_ref(task),
            },
        ),
    }


# --- 3.3 Санҷишҳои имрӯза ------------------------------------------------------
def _build_inspections(ctx: FieldContext) -> dict[str, Any]:
    """Санҷишҳое, ки ба ИМРӮЗ таъин шудаанд ва инспектори онҳо ҳамин корбар аст.

    Марзи рӯз аз ``company_day_bounds`` меояд, на аз ``timezone.localdate()``:
    ``scheduled_at`` ``DateTimeField`` аст ва «имрӯз»-и сервер бо «имрӯз»-и
    объект дар ширкати минтақаи дигар як рӯз фарқ мекард — санҷиши соати 23:00
    ба фардо мекӯчид.
    """
    from apps.construction.models_inspection import Inspection, InspectionStatus

    start, end = ctx.day_bounds()
    base = (
        Inspection.objects.for_company(ctx.company)
        .filter(inspector=ctx.user, scheduled_at__gte=start, scheduled_at__lt=end)
        .exclude(status=InspectionStatus.CANCELLED)
    )
    rows = base.select_related("project").order_by("scheduled_at", "pk")
    return {
        "total": base.count(),
        "items": _preview(
            rows,
            lambda inspection: {
                "id": str(inspection.pk),
                "title": inspection.title,
                "inspection_type": inspection.inspection_type,
                "status": inspection.status,
                "scheduled_at": inspection.scheduled_at,
                **_project_ref(inspection),
            },
        ),
    }


# --- 3.4 Нуқсҳои ман -----------------------------------------------------------
def _build_defects(ctx: FieldContext) -> dict[str, Any]:
    """Нуқсҳои КУШОДАи ба ин корбар таъиншуда + шумораи мӯҳлатгузашта.

    ``assigned_to`` майдони масъули ҶОРӢ аст; ``DefectAssignment`` таърих аст
    ва барои ҷамъбасти «ҳозир ба ман чӣ вобаста аст» манбаи нодуруст мебуд.

    Шарти «мӯҳлат гузашт» айнан ҳамон шартест, ки
    ``ConstructionDefectFilterSet.filter_overdue`` истифода мебарад: мӯҳлат
    ҳаст, аз имрӯз кӯҳна аст ВА нуқс ҳанӯз кушода аст.
    """
    from apps.construction.models_defect import ConstructionDefect
    from apps.construction.services_defect import OPEN_STATUSES

    base = ConstructionDefect.objects.for_company(ctx.company).filter(
        assigned_to=ctx.user, status__in=sorted(OPEN_STATUSES)
    )
    overdue = Q(due_date__isnull=False, due_date__lt=ctx.today)
    totals = base.aggregate(total=Count("pk"), overdue=Count("pk", filter=overdue))
    rows = base.select_related("project").order_by(
        F("due_date").asc(nulls_last=True), "detected_at", "pk"
    )
    return {
        "total": totals["total"],
        "overdue": totals["overdue"],
        "items": _preview(
            rows,
            lambda defect: {
                "id": str(defect.pk),
                "short_code": defect.short_code,
                "title": defect.title,
                "status": defect.status,
                "severity": defect.severity,
                "priority": defect.priority,
                "due_date": defect.due_date,
                "is_overdue": bool(defect.due_date is not None and defect.due_date < ctx.today),
                **_project_ref(defect),
            },
        ),
    }


# --- 3.5 Расониданиҳои интизорӣ ------------------------------------------------
def _build_deliveries(ctx: FieldContext) -> dict[str, Any]:
    """Додани маводи ҲАНӮЗ НАРАСИДА — ба лоиҳаҳои ман ё бо дархости ман.

    *** ЧАРО ДУ ШАРТ БО ``OR`` ***

    Прораб аксаран моделро худаш дархост НАМЕкунад (инро таъминот мекунад),
    вале маҳз ӯ бояд бидонад, ки имрӯз ба объекташ чӣ меояд — аз ин рӯ
    доираи ЛОИҲА. Дар тарафи дигар, менеҷери таъминот лоиҳа надорад, вале
    дархости ХУДАШро бояд бинад. Танҳо яке аз ду шарт як гурӯҳро кӯр мекард.

    Доираи лоиҳа ҳеҷ гоҳ ба «ҳама» намеафтад: ниг. ``FieldContext.project_ids``.
    """
    from apps.warehouse.models_issues import MaterialIssue

    pending = (MaterialIssue.Status.REQUESTED, MaterialIssue.Status.APPROVED)
    scope = Q(requested_by=ctx.user) | Q(project_id__in=list(ctx.project_ids()))
    base = MaterialIssue.objects.for_company(ctx.company).filter(scope, status__in=pending)
    rows = base.select_related("project", "warehouse").order_by("created_at", "pk")
    return {
        "total": base.count(),
        "items": _preview(
            rows,
            lambda issue: {
                "id": str(issue.pk),
                "number": issue.number,
                "status": issue.status,
                "warehouse_id": str(issue.warehouse_id),
                "warehouse_name": issue.warehouse.name,
                **_project_ref(issue),
            },
        ),
    }


# --- 3.6 Техникаи ман ----------------------------------------------------------
def _build_equipment(ctx: FieldContext) -> dict[str, Any]:
    """Таъминоти техникӣ, ки ҲОЗИР дар дасти ин корбар аст.

    ``overdue`` ҳолати ҶУДОи худи домен аст (``EquipmentAssignment.Status``),
    на ҳисоби ин ҷо: техникаи бармегардонданашуда бо вазифаи даврӣ ба ҳамон
    ҳолат мегузарад ва ду таърифи мувозӣ маънои ду рақами гуногунро дар як
    экран медошт.
    """
    from apps.equipment.models_equipment import EquipmentAssignment

    live = (EquipmentAssignment.Status.ACTIVE, EquipmentAssignment.Status.OVERDUE)
    base = EquipmentAssignment.objects.for_company(ctx.company).filter(
        responsible=ctx.user, status__in=live
    )
    totals = base.aggregate(
        total=Count("pk"),
        overdue=Count("pk", filter=Q(status=EquipmentAssignment.Status.OVERDUE)),
    )
    rows = base.select_related("equipment", "project").order_by("started_at", "pk")
    return {
        "total": totals["total"],
        "overdue": totals["overdue"],
        "items": _preview(
            rows,
            lambda assignment: {
                "id": str(assignment.pk),
                "status": assignment.status,
                "equipment_id": str(assignment.equipment_id),
                "equipment_code": assignment.equipment.code,
                "equipment_name": assignment.equipment.name,
                "expected_return_at": assignment.expected_return_at,
                **_project_ref(assignment),
            },
        ),
    }


# --- 3.7 Огоҳиномаҳои нохонда --------------------------------------------------
def _build_notifications(ctx: FieldContext) -> dict[str, Any]:
    """ЯК ``COUNT`` — ҳамон филтри ``NotificationViewSet.unread_count``.

    Ҳеҷ сатр кашида намешавад: экрани объект аз ин бахш танҳо рақами зангӯла
    мехоҳад ва матни огоҳинома дар ``/api/v1/notifications/`` мемонад.
    """
    from apps.notifications.models import Notification

    unread = (
        Notification.objects.for_company(ctx.company)
        .filter(recipient=ctx.user, status=Notification.Status.UNREAD)
        .count()
    )
    return {"unread": unread}


# --- 3.8 Тасдиқҳои интизори ман ------------------------------------------------
def _build_approvals(ctx: FieldContext) -> dict[str, Any]:
    """Ҳуҷҷатҳое, ки маҳз ҚАРОРИ ҳамин корбарро интизоранд.

    *** ЧАРО ИН БАХШ АРЗОН АСТ ***

    ``services_inbox.inbox_items`` буҷети СОБИТ дорад ва худи он инро кафолат
    медиҳад (ниг. docstring-и ҳамон функсия): пурсишҳо аз рӯи НАВЪ ҳисоб
    мешаванд, на аз рӯи банд. Илова бар ин ``has_permission`` ин ҷо ба маҷмӯи
    аллакай кэшшудаи иҷозатҳо мезанад, бинобар ин даъвати он дар дохили сабад
    ҳеҷ пурсиши нав намесозад.

    Такрори мантиқи сабад ин ҷо СОХТА НАМЕШАВАД — федератсияи нӯҳ навъ дар
    ``apps/documents`` зиндагӣ мекунад ва ҳамон ҷо мемонад.
    """
    from apps.documents import services_inbox

    items = services_inbox.inbox_items(
        ctx.company,
        membership=ctx.membership,
        has_permission=lambda code: code in ctx.permissions,
        now=ctx.now,
    )
    return {
        "total": len(items),
        "overdue": sum(1 for item in items if item.get("overdue")),
        "items": [
            {
                "kind": item["kind"],
                "module": item["module"],
                "document_id": item["document_id"],
                "title": item["title"],
                "requested_at": item["requested_at"],
                "overdue": item["overdue"],
                "can_decide": item["can_decide"],
                "url": item["url"],
            }
            for item in items[:PREVIEW_LIMIT]
        ],
    }


#: Реестри бахшҳо — ЯГОНА ҷои дарвозаҳо.
#:
#: 【ЧАРО ТАҶҲИЗОТ ИҶОЗАТИ ``warehouse.view`` ДОРАД】Ин хатои имло нест:
#: модули таҷҳизот коди ``equipment.*`` УМУМАН надорад ва аз рӯзи Phase 6.8
#: ошкоро ба ``warehouse.*`` такя мекунад (ниг. docstring-и
#: ``apps/equipment/views.py``). Имконияти план бошад ҶУДОст (``equipment``),
#: бинобар ин ду дарвоза ду ҷавоби гуногун медиҳанд — маҳз тавре ки бояд.
SECTIONS: Final[tuple[FieldSection, ...]] = (
    FieldSection("shift", "workforce.view_attendance", Feature.WORKFORCE, _build_shift),
    FieldSection("tasks", "construction.view", Feature.CONSTRUCTION, _build_tasks),
    FieldSection("inspections", "construction.view", Feature.CONSTRUCTION, _build_inspections),
    FieldSection("defects", "construction.view", Feature.CONSTRUCTION, _build_defects),
    FieldSection("deliveries", "warehouse.view", Feature.WAREHOUSE, _build_deliveries),
    FieldSection("equipment", "warehouse.view", Feature.EQUIPMENT, _build_equipment),
    FieldSection("notifications", "notification.view", _CORE, _build_notifications),
    FieldSection("approvals", "approval.inbox_view", _CORE, _build_approvals),
)

#: Кодҳои бахшҳо бо тартиби намоиш — тест ва frontend аз ҳамин ҷо мехонанд.
SECTION_CODES: Final[tuple[str, ...]] = tuple(section.code for section in SECTIONS)


# =============================================================================
# 4. Ҷамъбаст
# =============================================================================
def build_today(
    company: Any,
    *,
    user: Any,
    membership: Any,
    now: dt.datetime | None = None,
) -> dict[str, Any]:
    """Ҷамъбасти «рӯзи ман» — танҳо бахшҳое, ки ин корбар воқеан дида метавонад.

    ``now`` ошкоро дода мешавад (ҳамон қарордоди ``executive.build_query``):
    тест лаҳзаи собитро медиҳад ва натиҷа дар нимашаб намелағжад.
    """
    moment = now or timezone.now()
    ctx = FieldContext(
        company=company,
        user=user,
        membership=membership,
        # ЯК пурсиш ба ҷои ҳашт — ниг. банди «буҷети дархост» дар боло.
        permissions=frozenset(authz.permission_codes(membership)),
        subscription=entitlements.get_subscription(company),
        now=moment,
        today=company_localdate(company, moment),
    )

    payload: dict[str, Any] = {
        "date": ctx.today,
        "generated_at": ctx.now,
        # Минтақаи вақт ошкоро дода мешавад: экрани мобилӣ соати худи телефонро
        # дорад ва бе ин майдон «имрӯз»-и сервер ва «имрӯз»-и корбар хомӯшона
        # фарқ мекарданд.
        "timezone": company_timezone(company).key,
        "sections": [],
    }
    present: list[str] = []
    for section in SECTIONS:
        if section.permission not in ctx.permissions:
            continue
        if not feature_allowed(ctx.subscription, section.feature):
            continue
        payload[section.code] = section.build(ctx)
        present.append(section.code)
    payload["sections"] = present
    return payload
