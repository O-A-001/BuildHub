"""Фабрикаи dataset-и КАЛОНи модули сохтмон — НЕ тест (Phase 5).

Модул се чиз медиҳад:

1. :func:`build_construction_dataset` — барои ЯК ширкат занҷири пурраи модули
   сохтмонро месозад: лоиҳа → бино → ошёна → ҷойгиршавӣ, дарахти WBS, ҷадвал бо
   вобастагӣ ва marra, вазифа, ҳисоботи рӯзона, эълону ченкунии пешрафт, санҷиш,
   нуқс, ҳуҷҷат бо ревизия ва таърихи ҳолат. Андозаи пешфарз мувофиқи талаботи
   Phase 5: **4 лоиҳа / 20 бино / 200 локатсия / 2000 вазифа / 400 ҳисоботи
   рӯзона / 1000 ченкунӣ / 400 санҷиш / 1000 нуқс / 400 ҳуҷҷат-ревизия**;
   тестҳо онро барои ДУ ширкат даъват мекунанд.
2. :data:`CONSTRUCTION_QUERIES` — ҳашт шакли КАНОНИИ пурсиши модул. Тестҳои
   performance маҳз ҳаминҳоро чен мекунанд: буҷети query, вақт ва нақшаи иҷро.
3. Се сохтани payload-и ТАРКИБӢ (:func:`gantt_payload`,
   :func:`dashboard_summary`, :func:`critical_path_payload`), ки арзиши онҳо аз
   шумораи сатр вобаста НЕСТ ва тест маҳз ҳаминро исбот мекунад.

*** ЧАРО ШАКЛҲОИ КАНОНӢ ДАР ИН ҶО ТАЪРИФ МЕШАВАНД ***

Барои «payload-и Gantt» ва «summary-и dashboard» ҳанӯз endpoint вуҷуд надорад —
онҳо ба мавҷи оянда тааллуқ доранд. Гузоштани буҷет БАЪДИ навишта шудани
endpoint дер аст: то он вақт нақшаи пурсиш аллакай интихоб шудааст ва N+1 ба
қарордод табдил меёбад. Бинобар ин ин ҷо ҳамон қарори ``perf_apartments``
такрор мешавад: ШАКЛИ пурсиш (филтрҳо, тартиб, ҳудуди сатр) ҳамин ҷо сабт ва
чен мешавад, ва endpoint-и оянда метавонад майдони иловагӣ бигирад, вале НЕ
пурсиши иловагии ба-ҳар-сатр.

Қоидаҳои фабрика (ҳамон қоидаҳои ``tests/perf_apartments.py``):

* **Танҳо ``bulk_create``** — ҳеҷ ``save()``-и як-сатра дар ҳалқа. Даъвати
  service-и воқеӣ (``create_task``, ``report_defect``) ҳар кадом бо қулф,
  таърих ва аудит меомад ва фабрикаро ба даҳҳо дақиқа мекашид; дурустии ҳамон
  service-ҳо дар ``test_construction_*.py`` санҷида мешавад, ин ҷо танҳо
  ҲОЛАТИ НИҲОӢ лозим аст.
* **Детерминизм** — ҳамаи интихобҳо аз ``random.Random(seed)``-и собит.
* **Як transaction** барои тамоми сохтмон.
* **``ANALYZE`` дар охир.** Ин ихтиёрӣ НЕСТ: dataset дар дохили transaction-и
  тест сохта шуда, бо rollback нест мешавад, бинобар ин autovacuum-и PostgreSQL
  онро ҳеҷ гоҳ намебинад ва planner бо омори «ҷадвали холӣ» nested-loop-и
  фалокатбор интихоб мекунад. Дар Phase 4.5 маҳз ҳамин камбудӣ тести latency-ро
  аз 0.08s ба 11–14s кашола карда буд.
* **``Decimal`` барои фоиз ва миқдор** — ҳеҷ ҷо ``float``.
* **Ҳамаи маҳдудиятҳои база риоя мешаванд** — фабрика ҳеҷ гоҳ сатри
  ``CheckConstraint``-шикан намесозад (масалан ``verified`` бе ``verified_at``).
"""

from __future__ import annotations

import datetime as dt
import random
import uuid
from decimal import Decimal
from typing import Any

from django.db import connection, models, transaction
from django.utils import timezone

from apps.construction.models import (
    ConstructionLocation,
    ConstructionProjectSettings,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
from apps.construction.models_daily import (
    DailyReportShift,
    DailyReportStatus,
    DailyReportWorkEntry,
    DailyReportWorkerEntry,
    DailySiteReport,
    WeatherCondition,
)
from apps.construction.models_defect import (
    ConstructionDefect,
    DefectCategory,
    DefectPriority,
    DefectSeverity,
    DefectStatus,
)
from apps.construction.models_document import (
    ConstructionDocument,
    ConstructionDocumentRevision,
    DocumentConfidentiality,
    DocumentDiscipline,
    DocumentStatus,
    DocumentType,
)
from apps.construction.models_inspection import (
    Inspection,
    InspectionItemResult,
    InspectionStatus,
    InspectionType,
    ItemResult,
    ItemSeverity,
)
from apps.construction.models_progress import (
    MeasurementUnit,
    ProgressMeasurement,
    ProgressStatus,
    ProgressUpdate,
)
from apps.construction.models_schedule import (
    ConstructionMilestone,
    ConstructionSchedule,
    ScheduleEntry,
    TaskDependency,
    WorkingCalendar,
)
from apps.construction.models_task import ConstructionTask
from apps.files.models import FileObject
from apps.projects.models import Project
from apps.properties.models import Building, Floor

DEFAULT_SEED = 20260803

#: Ҳаҷми як порчаи ``bulk_create``. SQLite ҳадди параметр дорад
#: (``SQLITE_MAX_VARIABLE_NUMBER``), ва моделҳои Phase 5 то ~31 сутун доранд —
#: 400 × 31 ≈ 12 400 параметр, ки аз ҳадди 32 766-и SQLite 3.32+ хеле поин аст.
_BATCH = 400

#: Андозаи як саҳифаи рӯйхат (ҳамон пешфарзи pagination-и API).
PAGE_SIZE = 25

#: Андозаи КАЛОН — талаботи Phase 5.
#:
#: ``progress_updates`` дар талабот ошкоро набуд, вале ҷамъбасти пешрафт ДУ
#: манбаъ дорад (эълон ва ченкунӣ) ва бе эълонҳо нисфи роҳи ``services_rollup``
#: умуман иҷро намешуд — яъне буҷети пурсиш дурӯғ мебуд.
LARGE: dict[str, int] = {
    "projects": 4,
    "buildings_per_project": 5,
    "floors_per_building": 10,
    "locations": 200,
    "phases_per_project": 4,
    "categories_per_phase": 3,
    "packages_per_category": 4,
    "tasks": 2000,
    "daily_reports": 400,
    "progress_updates": 1000,
    "measurements": 1000,
    "inspections": 400,
    "defects": 1000,
    "documents": 400,
    "history_rows": 4000,
}

#: Андозаи ХУРД — ҳамон СОХТОР, тартибан камтар сатр. Барои исботи «шумораи
#: query аз ҳаҷм вобаста нест» ҳарду бояд ҳамон ШАКЛИ маълумотро дошта бошанд:
#: ҳамон умқи дарахт, ҳамон навъҳои ҷойгиршавӣ, ҳамон тақсимоти ҳолат.
SMALL: dict[str, int] = {
    "projects": 2,
    "buildings_per_project": 2,
    "floors_per_building": 3,
    "locations": 20,
    "phases_per_project": 2,
    "categories_per_phase": 2,
    "packages_per_category": 2,
    "tasks": 100,
    "daily_reports": 20,
    "progress_updates": 50,
    "measurements": 50,
    "inspections": 20,
    "defects": 50,
    "documents": 20,
    "history_rows": 200,
}

#: Тақсимоти ҳолати вазифа. ``cancelled``/``verified`` қасдан ҳастанд: рӯйхати
#: «кори кушода» бояд онҳоро партояд ва нақшаи пурсиш бояд инро дар назар гирад.
_TASK_STATUSES: tuple[tuple[str, float], ...] = (
    (ConstructionTask.Status.DRAFT, 0.06),
    (ConstructionTask.Status.PLANNED, 0.16),
    (ConstructionTask.Status.READY, 0.10),
    (ConstructionTask.Status.IN_PROGRESS, 0.24),
    (ConstructionTask.Status.BLOCKED, 0.05),
    (ConstructionTask.Status.ON_HOLD, 0.04),
    (ConstructionTask.Status.COMPLETED, 0.20),
    (ConstructionTask.Status.VERIFIED, 0.11),
    (ConstructionTask.Status.CANCELLED, 0.04),
)

#: Тақсимоти ҳолати нуқс — ~60% кушода, ҳамон таносуби объекти воқеӣ.
_DEFECT_STATUSES: tuple[tuple[str, float], ...] = (
    (DefectStatus.OPEN, 0.22),
    (DefectStatus.ASSIGNED, 0.14),
    (DefectStatus.IN_PROGRESS, 0.13),
    (DefectStatus.READY_FOR_REVIEW, 0.06),
    (DefectStatus.RESOLVED, 0.08),
    (DefectStatus.REOPENED, 0.03),
    (DefectStatus.VERIFIED, 0.26),
    (DefectStatus.REJECTED, 0.05),
    (DefectStatus.CANCELLED, 0.03),
)

_DEFECT_SEVERITIES = tuple(DefectSeverity.values)
_DEFECT_PRIORITIES = tuple(DefectPriority.values)
_DEFECT_CATEGORIES = tuple(DefectCategory.values)

_INSPECTION_STATUSES: tuple[tuple[str, float], ...] = (
    (InspectionStatus.DRAFT, 0.08),
    (InspectionStatus.SCHEDULED, 0.17),
    (InspectionStatus.IN_PROGRESS, 0.10),
    (InspectionStatus.PASSED, 0.40),
    (InspectionStatus.FAILED, 0.12),
    (InspectionStatus.CONDITIONAL, 0.09),
    (InspectionStatus.CANCELLED, 0.04),
)
_INSPECTION_TYPES = tuple(InspectionType.values)

_DOCUMENT_STATUSES: tuple[tuple[str, float], ...] = (
    (DocumentStatus.DRAFT, 0.14),
    (DocumentStatus.UNDER_REVIEW, 0.16),
    (DocumentStatus.APPROVED, 0.18),
    (DocumentStatus.REJECTED, 0.05),
    (DocumentStatus.ISSUED, 0.36),
    (DocumentStatus.SUPERSEDED, 0.08),
    (DocumentStatus.ARCHIVED, 0.03),
)
_DOCUMENT_TYPES = tuple(DocumentType.values)
_DOCUMENT_DISCIPLINES = tuple(DocumentDiscipline.values)
#: Махфият: ~80% дохилӣ. Сатҳҳои болотар ҳатман ҳастанд — ``restrict_visible``
#: маҳз онҳоро мебарорад ва бе онҳо филтри намоёнӣ ҳеҷ чизро тағйир намедод.
_CONFIDENTIALITY: tuple[tuple[str, float], ...] = (
    (DocumentConfidentiality.INTERNAL, 0.80),
    (DocumentConfidentiality.RESTRICTED, 0.15),
    (DocumentConfidentiality.CONFIDENTIAL, 0.05),
)

_WEATHER = tuple(WeatherCondition.values)
_TRADES = ("бетончӣ", "оҳангар", "барқчӣ", "сантехник", "сангчин", "рангмол")
_UNITS = (
    MeasurementUnit.CUBIC_METER,
    MeasurementUnit.SQUARE_METER,
    MeasurementUnit.TON,
    MeasurementUnit.PIECE,
    MeasurementUnit.LINEAR_METER,
)

#: Навъҳои сатри таърих — timeline-и лоиҳа маҳз аз ҳамин ҷадвали ЯГОНА меояд
#: (ниг. docstring-и ``ConstructionStatusHistory``).
_HISTORY_ENTITY_TYPES = (
    "construction_task",
    "construction_defect",
    "construction_daily_report",
    "construction_inspection",
    "construction_document",
)


def _pick(rng: random.Random, table: tuple[tuple[Any, float], ...]) -> Any:
    values = [value for value, _weight in table]
    weights = [weight for _value, weight in table]
    return rng.choices(values, weights=weights, k=1)[0]


def _quantity(rng: random.Random, lo: int, hi: int) -> Decimal:
    """Миқдори ченшуда ҳамчун ``Decimal`` бо чор рақами баъди вергул."""
    return (Decimal(rng.randrange(lo * 100, hi * 100)) / Decimal(100)).quantize(Decimal("0.0001"))


def _percent(rng: random.Random) -> Decimal:
    """Фоиз ҳамеша ``Decimal`` аст — ҳисоби ҷамъбаст бояд такроршаванда бошад."""
    return (Decimal(rng.randrange(0, 10_001)) / Decimal(100)).quantize(Decimal("0.01"))


def build_construction_dataset(
    company,
    *,
    projects: int = LARGE["projects"],
    buildings_per_project: int = LARGE["buildings_per_project"],
    floors_per_building: int = LARGE["floors_per_building"],
    locations: int = LARGE["locations"],
    phases_per_project: int = LARGE["phases_per_project"],
    categories_per_phase: int = LARGE["categories_per_phase"],
    packages_per_category: int = LARGE["packages_per_category"],
    tasks: int = LARGE["tasks"],
    daily_reports: int = LARGE["daily_reports"],
    progress_updates: int = LARGE["progress_updates"],
    measurements: int = LARGE["measurements"],
    inspections: int = LARGE["inspections"],
    defects: int = LARGE["defects"],
    documents: int = LARGE["documents"],
    history_rows: int = LARGE["history_rows"],
    seed: int = DEFAULT_SEED,
    analyze: bool = True,
) -> dict[str, Any]:
    """Модули пурраи сохтмонро барои ``company`` месозад.

    Бармегардонад ``dict`` бо объектҳои калидӣ ва ``counts`` — рақамҳои ДАҚИҚи
    аз худи сохтмон ҳисобшуда (на аз база), то тестҳо ба формулаи худи муҳаррик
    такя накунанд.
    """
    rng = random.Random(seed)
    now = timezone.now()
    today = timezone.localdate()
    tag = str(company.pk)[:8]
    counts: dict[str, int] = {}

    with transaction.atomic():
        # --- тақвими корӣ ---------------------------------------------------
        # Ҷадвал ва ҳисоби critical path тақвим талаб мекунанд; бе тақвими
        # пешфарзи ширкат ``resolve_calendar`` ба пешфарзи система мегузашт ва
        # роҳи ВОҚЕИИ иҷро (хондани рӯзҳои истисно) чен намешуд.
        calendar = WorkingCalendar.objects.create(
            company=company,
            code=f"perf-{tag}",
            name="Тақвими корӣ",
            working_days=[0, 1, 2, 3, 4, 5],
            is_default=True,
        )

        # --- лоиҳаҳо ---------------------------------------------------------
        project_objs = Project.objects.bulk_create(
            Project(
                company=company,
                name=f"Perf project {index}",
                code=f"CP-{tag}-{index}",
                slug=f"cp-{tag}-{index}",
                status=Project.Status.ACTIVE,
                is_active=True,
                city="Душанбе",
                currency="TJS",
                planned_start_date=today - dt.timedelta(days=240 + index * 30),
                planned_completion_date=today + dt.timedelta(days=240 - index * 30),
            )
            for index in range(projects)
        )
        ConstructionProjectSettings.objects.bulk_create(
            ConstructionProjectSettings(
                company=company,
                project=project,
                working_days=[0, 1, 2, 3, 4, 5],
                progress_method=(
                    ConstructionProjectSettings.ProgressMethod.WEIGHTED
                    if index % 2
                    else ConstructionProjectSettings.ProgressMethod.QUANTITY
                ),
                stale_progress_days=7,
            )
            for index, project in enumerate(project_objs)
        )

        # --- биноҳо ва ошёнаҳо ------------------------------------------------
        building_rows: list[Building] = []
        for project_index, project in enumerate(project_objs):
            for offset in range(buildings_per_project):
                building_rows.append(
                    Building(
                        company=company,
                        project=project,
                        name=f"Бинои {project_index}-{offset}",
                        code=f"CB-{tag}-{project_index}-{offset}",
                        status=Building.Status.UNDER_CONSTRUCTION,
                        floors_above_ground=floors_per_building,
                        is_active=True,
                    )
                )
        building_objs = Building.objects.bulk_create(building_rows, batch_size=_BATCH)
        floor_objs = Floor.objects.bulk_create(
            (
                Floor(
                    company=company,
                    building=building,
                    number=number,
                    label=f"Ошёнаи {number}",
                    floor_type=Floor.FloorType.RESIDENTIAL,
                    is_active=True,
                )
                for building in building_objs
                for number in range(1, floors_per_building + 1)
            ),
            batch_size=_BATCH,
        )

        # --- ҷойгиршавӣ -------------------------------------------------------
        # Се навъ қасдан: ``building`` ва ``floor`` барои ҷамъбасти пешрафт аз
        # рӯи БИНО (``services_rollup._fetch_building_links`` маҳз
        # ``location__building_id``-ро мехонад), ``zone`` барои он ки нақша
        # сатрҳои бе бино ҳам дошта бошад — вагарна планнер филтри «бино холӣ
        # нест»-ро ройгон мешумурд.
        building_locations = min(len(building_objs), max(1, locations // 10))
        floor_locations = min(len(floor_objs), (locations * 7) // 10)
        zone_locations = max(0, locations - building_locations - floor_locations)
        location_rows: list[ConstructionLocation] = [
            ConstructionLocation(
                company=company,
                project_id=building.project_id,
                kind=ConstructionLocation.Kind.BUILDING,
                building=building,
                label=f"{building.name}",
            )
            for building in building_objs[:building_locations]
        ]
        building_project = {building.pk: building.project_id for building in building_objs}
        for floor in floor_objs[:floor_locations]:
            location_rows.append(
                ConstructionLocation(
                    company=company,
                    project_id=building_project[floor.building_id],
                    kind=ConstructionLocation.Kind.FLOOR,
                    building_id=floor.building_id,
                    floor=floor,
                    label=f"{floor.label}",
                )
            )
        for index in range(zone_locations):
            project = project_objs[index % len(project_objs)]
            location_rows.append(
                ConstructionLocation(
                    company=company,
                    project=project,
                    kind=ConstructionLocation.Kind.ZONE,
                    zone=ConstructionLocation.Zone.FACADE
                    if index % 2
                    else ConstructionLocation.Zone.FOUNDATION,
                    label=f"Минтақаи {index}",
                )
            )
        location_objs = ConstructionLocation.objects.bulk_create(location_rows, batch_size=_BATCH)
        locations_by_project: dict[Any, list[ConstructionLocation]] = {
            project.pk: [] for project in project_objs
        }
        for location in location_objs:
            locations_by_project[location.project_id].append(location)

        # --- дарахти WBS ------------------------------------------------------
        # Се сатҳ (phase → category → work package). ``path``/``depth`` ҳамин ҷо
        # ДУРУСТ пур мешаванд: ``services_rollup`` зердарахтро бо ЯК пурсиши
        # префиксӣ мегирад, ва кэши вайрон онро хомӯшона ба натиҷаи холӣ мебурд.
        node_rows: list[WorkBreakdownNode] = []
        packages_by_project: dict[Any, list[WorkBreakdownNode]] = {}
        phases_by_project: dict[Any, list[WorkBreakdownNode]] = {}
        categories_by_project: dict[Any, list[WorkBreakdownNode]] = {}
        for project in project_objs:
            packages_by_project[project.pk] = []
            phases_by_project[project.pk] = []
            categories_by_project[project.pk] = []
            for phase_index in range(phases_per_project):
                phase = WorkBreakdownNode(
                    company=company,
                    project=project,
                    node_type=WorkBreakdownNode.NodeType.PHASE,
                    code=f"P{phase_index}",
                    name=f"Марҳилаи {phase_index}",
                    path="",
                    depth=0,
                    sort_order=phase_index,
                    status=WorkBreakdownNode.Status.ACTIVE,
                    weight=Decimal("1.0000") + Decimal(phase_index),
                )
                node_rows.append(phase)
                phases_by_project[project.pk].append(phase)
                for category_index in range(categories_per_phase):
                    category = WorkBreakdownNode(
                        company=company,
                        project=project,
                        parent=phase,
                        node_type=WorkBreakdownNode.NodeType.CATEGORY,
                        code=f"P{phase_index}.C{category_index}",
                        name=f"Гурӯҳи {phase_index}.{category_index}",
                        path=f"/{phase.pk}",
                        depth=1,
                        sort_order=category_index,
                        status=WorkBreakdownNode.Status.ACTIVE,
                        weight=Decimal("1.0000"),
                    )
                    node_rows.append(category)
                    categories_by_project[project.pk].append(category)
                    for package_index in range(packages_per_category):
                        package = WorkBreakdownNode(
                            company=company,
                            project=project,
                            parent=category,
                            node_type=WorkBreakdownNode.NodeType.WORK_PACKAGE,
                            code=f"P{phase_index}.C{category_index}.W{package_index}",
                            name=f"Бастаи {phase_index}.{category_index}.{package_index}",
                            path=f"/{phase.pk}/{category.pk}",
                            depth=2,
                            sort_order=package_index,
                            status=WorkBreakdownNode.Status.ACTIVE,
                            weight=Decimal("1.0000") + Decimal(package_index % 3),
                        )
                        node_rows.append(package)
                        packages_by_project[project.pk].append(package)
        node_objs = WorkBreakdownNode.objects.bulk_create(node_rows, batch_size=_BATCH)

        # --- ҷадвал, сатрҳо, вобастагиҳо ва marra ------------------------------
        schedule_objs = ConstructionSchedule.objects.bulk_create(
            ConstructionSchedule(
                company=company,
                project=project,
                name=f"{project.name} — ҷадвал",
                status=ConstructionSchedule.Status.ACTIVE,
                calendar=calendar,
                data_date=today,
            )
            for project in project_objs
        )
        schedule_by_project = {schedule.project_id: schedule for schedule in schedule_objs}

        entry_rows: list[ScheduleEntry] = []
        for node_index, node in enumerate(node_objs):
            start = today - dt.timedelta(days=200 - (node_index % 180))
            duration = 5 + (node_index % 20)
            actual_start = start if node_index % 3 else None
            entry_rows.append(
                ScheduleEntry(
                    company=company,
                    schedule=schedule_by_project[node.project_id],
                    node=node,
                    planned_start=start,
                    planned_end=start + dt.timedelta(days=duration),
                    actual_start=actual_start,
                    actual_end=(
                        actual_start + dt.timedelta(days=duration + 2)
                        if actual_start is not None and node_index % 6 == 0
                        else None
                    ),
                    forecast_end=start + dt.timedelta(days=duration + (node_index % 5)),
                    deadline=start + dt.timedelta(days=duration + 10),
                    duration_days=duration,
                )
            )
        ScheduleEntry.objects.bulk_create(entry_rows, batch_size=_BATCH)

        # Вобастагиҳо ТАНҲО пеш ба пеш (баста i → баста i+1 дар ҳамон гурӯҳ ва
        # марҳила j → марҳила j+1). Ин граф кафолати БЕДАВР дорад, вагарна
        # ``_topological_order`` истисно мепартофт ва тести Gantt ноустувор мешуд.
        dependency_rows: list[TaskDependency] = []
        for project in project_objs:
            phases = phases_by_project[project.pk]
            for index in range(len(phases) - 1):
                dependency_rows.append(
                    TaskDependency(
                        company=company,
                        project=project,
                        predecessor=phases[index],
                        successor=phases[index + 1],
                        dependency_type=TaskDependency.DependencyType.FINISH_TO_START,
                        lag_days=2,
                    )
                )
            packages = packages_by_project[project.pk]
            for index in range(0, len(packages) - 1):
                # Танҳо дар дохили ҳамон гурӯҳ (ҳар ``packages_per_category``
                # баста як гурӯҳ аст) — занҷири байнигурӯҳӣ давр намесозад,
                # вале графро ба як хатти дарози 48-гиреҳа табдил медод.
                if (index + 1) % packages_per_category == 0:
                    continue
                dependency_rows.append(
                    TaskDependency(
                        company=company,
                        project=project,
                        predecessor=packages[index],
                        successor=packages[index + 1],
                        dependency_type=TaskDependency.DependencyType.FINISH_TO_START,
                        lag_days=index % 3,
                    )
                )
        TaskDependency.objects.bulk_create(dependency_rows, batch_size=_BATCH)

        milestone_rows: list[ConstructionMilestone] = []
        for project_index, project in enumerate(project_objs):
            for index in range(10):
                achieved = index % 3 == 0
                planned_date = today - dt.timedelta(days=150 - index * 20)
                milestone_rows.append(
                    ConstructionMilestone(
                        company=company,
                        project=project,
                        schedule=schedule_by_project[project.pk],
                        node=packages_by_project[project.pk][
                            index % len(packages_by_project[project.pk])
                        ],
                        code=f"M-{project_index}-{index}",
                        name=f"Marra {project_index}.{index}",
                        planned_date=planned_date,
                        actual_date=planned_date + dt.timedelta(days=1) if achieved else None,
                        status=(
                            ConstructionMilestone.Status.ACHIEVED
                            if achieved
                            else ConstructionMilestone.Status.PLANNED
                        ),
                        is_critical=index % 4 == 0,
                    )
                )
        ConstructionMilestone.objects.bulk_create(milestone_rows, batch_size=_BATCH)
        counts["milestones"] = len(milestone_rows)
        counts["dependencies"] = len(dependency_rows)

        # --- вазифаҳо ---------------------------------------------------------
        task_rows: list[ConstructionTask] = []
        counts["tasks_open"] = 0
        counts["tasks_archived"] = 0
        for index in range(tasks):
            project = project_objs[index % len(project_objs)]
            packages = packages_by_project[project.pk]
            project_locations = locations_by_project[project.pk]
            status = _pick(rng, _TASK_STATUSES)
            planned_start = today - dt.timedelta(days=180 - (index % 170))
            # ~4%-и вазифаҳо бойгонӣ мешаванд: рӯйхат бояд ҳатман филтри
            # ``archived_at`` дошта бошад ва нақша онро дар назар гирад.
            archived = index % 25 == 0
            progress = (
                Decimal("100.00")
                if status in (ConstructionTask.Status.COMPLETED, ConstructionTask.Status.VERIFIED)
                else _percent(rng)
            )
            task_rows.append(
                ConstructionTask(
                    company=company,
                    project=project,
                    wbs_node=packages[index % len(packages)],
                    location=(
                        project_locations[index % len(project_locations)]
                        if project_locations
                        else None
                    ),
                    title=f"Кори {index:05d}",
                    description="Тавсифи кор барои санҷиши performance.",
                    status=status,
                    priority=ConstructionTask.Priority.values[index % 4],
                    planned_start_date=planned_start,
                    planned_end_date=planned_start + dt.timedelta(days=5 + (index % 15)),
                    progress_percent=progress,
                    estimated_hours=Decimal("8.00") + Decimal(index % 40),
                    archived_at=now - dt.timedelta(days=index % 30) if archived else None,
                )
            )
            if archived:
                counts["tasks_archived"] += 1
            elif status not in (
                ConstructionTask.Status.VERIFIED,
                ConstructionTask.Status.CANCELLED,
            ):
                counts["tasks_open"] += 1
        task_objs = ConstructionTask.objects.bulk_create(task_rows, batch_size=_BATCH)

        # --- ҳисоботи рӯзона ---------------------------------------------------
        report_rows: list[DailySiteReport] = []
        for index in range(daily_reports):
            project = project_objs[index % len(project_objs)]
            status = (
                DailyReportStatus.APPROVED
                if index % 4 != 3
                else (DailyReportStatus.SUBMITTED if index % 8 == 3 else DailyReportStatus.DRAFT)
            )
            approved = status == DailyReportStatus.APPROVED
            report_rows.append(
                DailySiteReport(
                    company=company,
                    project=project,
                    report_date=today - dt.timedelta(days=index // len(project_objs)),
                    shift=DailyReportShift.DAY,
                    status=status,
                    weather=_WEATHER[index % len(_WEATHER)],
                    temperature_c=Decimal("18.50") + Decimal(index % 15),
                    worker_count=12 + (index % 40),
                    submitted_at=now if status != DailyReportStatus.DRAFT else None,
                    approved_at=now if approved else None,
                )
            )
        report_objs = DailySiteReport.objects.bulk_create(report_rows, batch_size=_BATCH)
        DailyReportWorkEntry.objects.bulk_create(
            (
                DailyReportWorkEntry(
                    company=company,
                    report=report,
                    wbs_node=packages_by_project[report.project_id][
                        (index + offset) % len(packages_by_project[report.project_id])
                    ],
                    description="Кори иҷрошуда",
                    quantity=_quantity(rng, 5, 400),
                    unit_of_measure=_UNITS[(index + offset) % len(_UNITS)],
                    sort_order=offset,
                )
                for index, report in enumerate(report_objs)
                for offset in range(2)
            ),
            batch_size=_BATCH,
        )
        DailyReportWorkerEntry.objects.bulk_create(
            (
                DailyReportWorkerEntry(
                    company=company,
                    report=report,
                    trade=_TRADES[index % len(_TRADES)],
                    count=4 + (index % 12),
                    hours=Decimal("8.00"),
                    sort_order=0,
                )
                for index, report in enumerate(report_objs)
            ),
            batch_size=_BATCH,
        )

        # --- эълони пешрафт ва леджери ченкунӣ ---------------------------------
        update_rows: list[ProgressUpdate] = []
        for index in range(progress_updates):
            project = project_objs[index % len(project_objs)]
            packages = packages_by_project[project.pk]
            project_locations = locations_by_project[project.pk]
            # ~78% тасдиқшуда: ``services_rollup`` танҳо ``approved``-ро
            # мехонад, вале сатрҳои дигар бояд БОШАНД, вагарна филтри ҳолат дар
            # нақша ройгон менамуд.
            approved = index % 9 < 7
            percent = _percent(rng)
            update_rows.append(
                ProgressUpdate(
                    company=company,
                    project=project,
                    wbs_node=packages[index % len(packages)],
                    location=(
                        project_locations[index % len(project_locations)]
                        if project_locations
                        else None
                    ),
                    percent=percent,
                    previous_percent=Decimal("0.00"),
                    delta_percent=percent,
                    status=ProgressStatus.APPROVED if approved else ProgressStatus.SUBMITTED,
                    reported_at=now - dt.timedelta(hours=index),
                    approved_at=now - dt.timedelta(hours=index) if approved else None,
                )
            )
        ProgressUpdate.objects.bulk_create(update_rows, batch_size=_BATCH)

        measurement_rows: list[ProgressMeasurement] = []
        for index in range(measurements):
            project = project_objs[index % len(project_objs)]
            packages = packages_by_project[project.pk]
            project_locations = locations_by_project[project.pk]
            approved = index % 9 < 7
            planned = _quantity(rng, 100, 1200)
            completed = _quantity(rng, 10, 90)
            measurement_rows.append(
                ProgressMeasurement(
                    company=company,
                    project=project,
                    wbs_node=packages[index % len(packages)],
                    location=(
                        project_locations[index % len(project_locations)]
                        if project_locations
                        else None
                    ),
                    unit=_UNITS[index % len(_UNITS)],
                    planned_quantity=planned,
                    completed_quantity=completed,
                    previous_quantity=Decimal("0.0000"),
                    increment=completed,
                    cumulative=completed,
                    status=ProgressStatus.APPROVED if approved else ProgressStatus.SUBMITTED,
                    measured_at=now - dt.timedelta(hours=index),
                    approved_at=now - dt.timedelta(hours=index) if approved else None,
                )
            )
        ProgressMeasurement.objects.bulk_create(measurement_rows, batch_size=_BATCH)

        # --- санҷишҳо ----------------------------------------------------------
        inspection_rows: list[Inspection] = []
        for index in range(inspections):
            project = project_objs[index % len(project_objs)]
            project_locations = locations_by_project[project.pk]
            status = _pick(rng, _INSPECTION_STATUSES)
            started = now - dt.timedelta(days=index % 120)
            inspection_rows.append(
                Inspection(
                    company=company,
                    project=project,
                    location=(
                        project_locations[index % len(project_locations)]
                        if project_locations
                        else None
                    ),
                    title=f"Санҷиши {index:04d}",
                    inspection_type=_INSPECTION_TYPES[index % len(_INSPECTION_TYPES)],
                    status=status,
                    scheduled_at=started,
                    started_at=started,
                    completed_at=(
                        started + dt.timedelta(hours=3)
                        if status
                        in (
                            InspectionStatus.PASSED,
                            InspectionStatus.FAILED,
                            InspectionStatus.CONDITIONAL,
                        )
                        else None
                    ),
                    template_version=1,
                    template_snapshot={"schema_version": 1, "items": []},
                    result_summary={"pass": 2, "fail": 1},
                )
            )
        inspection_objs = Inspection.objects.bulk_create(inspection_rows, batch_size=_BATCH)
        InspectionItemResult.objects.bulk_create(
            (
                InspectionItemResult(
                    company=company,
                    inspection=inspection,
                    item_key=f"item-{offset}",
                    title=f"Банди {offset}",
                    is_critical=offset == 0,
                    requires_evidence=offset == 1,
                    sort_order=offset,
                    result=ItemResult.FAIL if (index + offset) % 7 == 0 else ItemResult.PASS,
                    # ``severity`` МАҲЗ ҳамроҳи ``fail`` — ду CheckConstraint-и
                    # ҷудогона ҳарду тарафи ин қоидаро мебанданд.
                    severity=(ItemSeverity.MAJOR if (index + offset) % 7 == 0 else ""),
                    corrective_action_required=(index + offset) % 7 == 0,
                )
                for index, inspection in enumerate(inspection_objs)
                for offset in range(3)
            ),
            batch_size=_BATCH,
        )

        # --- нуқсҳо ------------------------------------------------------------
        defect_rows: list[ConstructionDefect] = []
        counts["defects_open"] = 0
        for index in range(defects):
            project = project_objs[index % len(project_objs)]
            project_locations = locations_by_project[project.pk]
            status = _pick(rng, _DEFECT_STATUSES)
            detected = now - dt.timedelta(hours=index * 2)
            resolved = status in (
                DefectStatus.RESOLVED,
                DefectStatus.VERIFIED,
            )
            defect_rows.append(
                ConstructionDefect(
                    company=company,
                    project=project,
                    location=project_locations[index % len(project_locations)],
                    short_code=f"D-{tag}-{index:05d}",
                    title=f"Нуқси {index:05d}",
                    description="Тавсифи нуқс барои санҷиши performance.",
                    category=_DEFECT_CATEGORIES[index % len(_DEFECT_CATEGORIES)],
                    severity=_DEFECT_SEVERITIES[index % len(_DEFECT_SEVERITIES)],
                    priority=_DEFECT_PRIORITIES[index % len(_DEFECT_PRIORITIES)],
                    status=status,
                    due_date=today + dt.timedelta(days=(index % 60) - 30),
                    detected_at=detected,
                    resolved_at=detected + dt.timedelta(days=2) if resolved else None,
                    verified_at=(
                        detected + dt.timedelta(days=3) if status == DefectStatus.VERIFIED else None
                    ),
                    reopened_count=index % 3,
                )
            )
            if status not in (
                DefectStatus.VERIFIED,
                DefectStatus.REJECTED,
                DefectStatus.CANCELLED,
            ):
                counts["defects_open"] += 1
        ConstructionDefect.objects.bulk_create(defect_rows, batch_size=_BATCH)

        # --- ҳуҷҷатҳо ва ревизияҳо ---------------------------------------------
        file_objs = FileObject.objects.bulk_create(
            (
                FileObject(
                    company=company,
                    category="construction_document",
                    original_filename=f"drawing-{index:04d}.pdf",
                    object_key=f"perf/{tag}/doc/{uuid.uuid4()}",
                    bucket="buildhub",
                    content_type="application/pdf",
                    size=120_000 + index,
                    checksum=f"{index:032x}",
                    status=FileObject.Status.READY,
                    is_private=True,
                )
                for index in range(documents)
            ),
            batch_size=_BATCH,
        )
        document_rows: list[ConstructionDocument] = []
        for index in range(documents):
            project = project_objs[index % len(project_objs)]
            project_locations = locations_by_project[project.pk]
            document_rows.append(
                ConstructionDocument(
                    company=company,
                    project=project,
                    location=(
                        project_locations[index % len(project_locations)]
                        if project_locations
                        else None
                    ),
                    document_number=f"DOC-{index:05d}",
                    title=f"Нақшаи {index:05d}",
                    doc_type=_DOCUMENT_TYPES[index % len(_DOCUMENT_TYPES)],
                    discipline=_DOCUMENT_DISCIPLINES[index % len(_DOCUMENT_DISCIPLINES)],
                    status=_pick(rng, _DOCUMENT_STATUSES),
                    confidentiality=_pick(rng, _CONFIDENTIALITY),
                    effective_date=today - dt.timedelta(days=index % 200),
                    archived_at=now if index % 40 == 0 else None,
                )
            )
        document_objs = ConstructionDocument.objects.bulk_create(document_rows, batch_size=_BATCH)
        revision_objs = ConstructionDocumentRevision.objects.bulk_create(
            (
                ConstructionDocumentRevision(
                    company=company,
                    document=document,
                    revision_code=f"R{index % 5}",
                    file=file_objs[index],
                    checksum=f"{index:032x}",
                    file_size=120_000 + index,
                    content_type="application/pdf",
                    issued_at=now if document.status == DocumentStatus.ISSUED else None,
                    is_immutable=document.status == DocumentStatus.ISSUED,
                )
                for index, document in enumerate(document_objs)
            ),
            batch_size=_BATCH,
        )
        # `current_revision` танҳо баъди сохтани ревизияҳо пур мешавад — FK ба
        # сатре, ки ҳанӯз вуҷуд надорад, дар як `bulk_create` имконнопазир аст.
        # `bulk_update` `save()`-ро даъват НАМЕКУНАД, бинобар ин гейти
        # тағйирнопазирии ревизия ин ҷо ба роҳ намеистад.
        for document, revision in zip(document_objs, revision_objs):
            document.current_revision = revision
        ConstructionDocument.objects.bulk_update(
            document_objs, ["current_revision"], batch_size=_BATCH
        )
        counts["documents_archived"] = sum(
            1 for document in document_objs if document.archived_at is not None
        )
        counts["documents_confidential"] = sum(
            1
            for document in document_objs
            if document.confidentiality != DocumentConfidentiality.INTERNAL
        )

        # --- таърихи ҳолат (timeline) -------------------------------------------
        # ``occurred_at`` ``auto_now_add`` аст, бинобар ин ``bulk_create`` ҳамаи
        # сатрҳоро бо ЯК лаҳза мемӯҳр мезанад ва timeline-и аз рӯи вақт тартибдода
        # маънои худро гум мекард. ``bulk_update`` ``pre_save``-ро даъват
        # НАМЕКУНАД (ва ``save()``-и append-only-ро низ не), бинобар ин санаҳои
        # воқеӣ маҳз бо он гузошта мешаванд.
        history_rows_list: list[ConstructionStatusHistory] = []
        for index in range(history_rows):
            project = project_objs[index % len(project_objs)]
            entity_type = _HISTORY_ENTITY_TYPES[index % len(_HISTORY_ENTITY_TYPES)]
            source = task_objs[index % len(task_objs)]
            history_rows_list.append(
                ConstructionStatusHistory(
                    company=company,
                    entity_type=entity_type,
                    entity_id=source.pk,
                    project=project,
                    from_status="planned",
                    to_status="in_progress",
                    reason="",
                    metadata={"seq": index},
                )
            )
        ConstructionStatusHistory.objects.bulk_create(history_rows_list, batch_size=_BATCH)
        for index, row in enumerate(history_rows_list):
            row.occurred_at = now - dt.timedelta(minutes=index)
        ConstructionStatusHistory.objects.bulk_update(
            history_rows_list, ["occurred_at"], batch_size=_BATCH
        )

    # *** ЧАРО ANALYZE *** — ниг. docstring-и модул.
    if analyze:
        with connection.cursor() as cursor:
            cursor.execute("ANALYZE")

    focus = project_objs[0]
    counts.update(
        {
            "projects": len(project_objs),
            "buildings": len(building_objs),
            "floors": len(floor_objs),
            "locations": len(location_objs),
            "wbs_nodes": len(node_objs),
            "schedule_entries": len(entry_rows),
            "tasks": len(task_objs),
            "daily_reports": len(report_objs),
            "progress_updates": len(update_rows),
            "measurements": len(measurement_rows),
            "inspections": len(inspection_objs),
            "defects": len(defect_rows),
            "documents": len(document_objs),
            "revisions": len(revision_objs),
            "history": len(history_rows_list),
        }
    )
    return {
        "seed": seed,
        "now": now,
        "today": today,
        "company": company,
        "calendar": calendar,
        "projects": project_objs,
        #: Лоиҳаи КАНОНӢ — ҳамаи пурсишҳои scoped маҳз аз он мераванд, то ду
        #: даъвати ҳамон тест ҳамон нақшаро гиранд.
        "project": focus,
        "schedule": schedule_by_project[focus.pk],
        "schedules": schedule_objs,
        "buildings": building_objs,
        "floors": floor_objs,
        "locations": location_objs,
        "nodes": node_objs,
        "packages": packages_by_project[focus.pk],
        "tasks": task_objs,
        "documents": document_objs,
        "counts": counts,
    }


# =============================================================================
# Ҳашт шакли КАНОНИИ пурсиши модули сохтмон
#
# Ҳар яке МАҲЗ ЯК пурсиши SQL аст (``select_related``/``values`` — ҳеҷ
# ``prefetch``), бинобар ин тест метавонад ҳам буҷети query-ро БАРОБАР санҷад
# ва ҳам нақшаи иҷроро бе омехтани якчанд query хонад.
# =============================================================================


def q_task_list(world):
    """1) Саҳифаи аввали ҷадвали вазифаҳо — ҳамон шакли ``GET /tasks/``.

    ``archived_at__isnull=True`` қисми қарордоди рӯйхат аст (``views_task``), ва
    ``select_related`` барои ``ConstructionTaskListSerializer`` ҲАТМист: он номи
    лоиҳа, коди гиреҳ ва нишонаи ҷойгиршавиро мехонад.
    """
    return (
        ConstructionTask.objects.for_company(world["company"])
        .filter(archived_at__isnull=True)
        .select_related("project", "wbs_node", "location", "responsible_user")
        .order_by("-created_at")[:PAGE_SIZE]
    )


def q_schedule(world):
    """2) Сатрҳои ҷадвали лоиҳа — ҳамон тартиби ``ScheduleEntryViewSet``."""
    return (
        ScheduleEntry.objects.for_company(world["company"])
        .filter(schedule=world["schedule"])
        .select_related("node", "schedule")
        .order_by("node__code", "id")[: PAGE_SIZE * 2]
    )


def q_gantt(world):
    """3) Бандҳои диаграммаи Gantt — БЕ ``LIMIT``.

    Диаграмма ҳамаи бандҳои лоиҳаро якбора мекашад; саҳифабандӣ дар он маъно
    надорад. Маҳз барои ҳамин ин пурсиш аз ``q_schedule`` ҷудост: он ҳудуди
    сатр надорад ва аз рӯи сана тартиб дода мешавад, яъне нақшаи иҷрои
    ТАМОМАН дигар мегирад.
    """
    return (
        ScheduleEntry.objects.for_company(world["company"])
        .filter(schedule=world["schedule"])
        .select_related("node")
        .order_by("planned_start", "node__code")
    )


def q_dashboard(world):
    """4) Ҷамъбасти вазифаҳо аз рӯи ҳолат — ядрои summary-и dashboard.

    Ин ҷамъбаст аст, на рӯйхат: ҳатто дар лоиҳаи 500-вазифагӣ натиҷа 9 сатр
    мемонад. Агар касе онро ба ҳалқаи Python иваз кунад, ҳам вақт ва ҳам
    буҷети query фавран мешиканад.
    """
    return (
        ConstructionTask.objects.for_company(world["company"])
        .filter(project=world["project"], archived_at__isnull=True)
        .values("status")
        .annotate(total=models.Count("pk"))
        .order_by("status")
    )


def q_progress_rollup(world):
    """5) Гиреҳҳои WBS барои ҷамъбаст — маҳз пурсиши №2-и ``services_rollup``.

    Дарахт бо ЯК пурсиш хонда мешавад ва дар Python сохта мешавад; ҳар шакли
    рекурсивӣ ин ҷо садҳо пурсиш медод.
    """
    return (
        WorkBreakdownNode.objects.for_company(world["company"])
        .filter(project=world["project"], archived_at__isnull=True)
        .exclude(status=WorkBreakdownNode.Status.ARCHIVED)
        .order_by("depth", "sort_order", "code")
        .values("id", "parent_id", "code", "name", "node_type", "depth", "weight", "path")
    )


def q_defect_list(world):
    """6) Рӯйхати нуқсҳои КУШОДА — гармтарин филтри домени 5.7."""
    from apps.construction.services_defect import OPEN_STATUSES

    return (
        ConstructionDefect.objects.for_company(world["company"])
        .filter(
            project=world["project"],
            archived_at__isnull=True,
            status__in=sorted(OPEN_STATUSES),
        )
        .select_related("project", "location", "assigned_to")
        .order_by("-detected_at")[:PAGE_SIZE]
    )


def q_timeline(world):
    """7) Timeline-и лоиҳа — ҷадвали ЯГОНАИ таърих (ниг. ``models.py``)."""
    return (
        ConstructionStatusHistory.objects.for_company(world["company"])
        .filter(project=world["project"])
        .select_related("changed_by")
        .order_by("-occurred_at")[: PAGE_SIZE * 2]
    )


def q_document_registry(world):
    """8) Реестри ҳуҷҷат — бо ревизияи ҶОРӢ ва файли он.

    ``current_revision__file`` қасдан дар ``select_related`` аст: реестр
    андоза ва номи файли ревизияи ҷориро нишон медиҳад ва бе он ҳар сатри
    саҳифа ду дархости иловагӣ медод.
    """
    return (
        ConstructionDocument.objects.for_company(world["company"])
        .filter(project=world["project"], archived_at__isnull=True)
        .select_related("project", "location", "current_revision", "current_revision__file")
        .order_by("document_number")[:PAGE_SIZE]
    )


def construction_queries(world) -> dict[str, Any]:
    """Ҳашт пурсиши каноникӣ ҳамчун ``{ном: queryset}``."""
    return {
        "task_list": q_task_list(world),
        "schedule": q_schedule(world),
        "gantt": q_gantt(world),
        "dashboard": q_dashboard(world),
        "progress_rollup": q_progress_rollup(world),
        "defect_list": q_defect_list(world),
        "timeline": q_timeline(world),
        "document_registry": q_document_registry(world),
    }


#: Номҳои ҳашт пурсиш — барои ``parametrize``.
CONSTRUCTION_QUERIES: tuple[str, ...] = (
    "task_list",
    "schedule",
    "gantt",
    "dashboard",
    "progress_rollup",
    "defect_list",
    "timeline",
    "document_registry",
)


# =============================================================================
# Payload-ҳои ТАРКИБӢ — арзиши СОБИТ, аз шумораи сатр вобаста нест
# =============================================================================

#: Шумораи пурсиши ``gantt_payload``: бандҳо, вобастагиҳо, marra-ҳо.
GANTT_PAYLOAD_QUERIES = 3

#: Шумораи пурсиши ``dashboard_summary`` — ниг. docstring-и функсия.
DASHBOARD_SUMMARY_QUERIES = 6


def gantt_payload(world) -> dict[str, Any]:
    """Payload-и Gantt: бандҳо + вобастагиҳо + marra-ҳо — МАҲЗ СЕ пурсиш.

    Диаграмма се чиз мехоҳад ва ҳар кадом ЯК пурсиш аст. Хатари воқеӣ дар он
    аст, ки касе рӯйхати вобастагиро ба ҳалқаи «барои ҳар банд вобастагиҳояшро
    гир» иваз кунад — маҳз ҳамин шакл 300 банди лоиҳаро ба 301 пурсиш табдил
    медиҳад. Бинобар ин ҳар се пурсиш ин ҷо ошкоро сабт шудаанд ва тест
    рақами онҳоро БАРОБАР месанҷад, на «на бештар аз».
    """
    schedule = world["schedule"]
    company = world["company"]
    bars = [
        {
            "node_id": str(entry.node_id),
            "code": entry.node.code,
            "name": entry.node.name,
            "depth": entry.node.depth,
            "planned_start": entry.planned_start,
            "planned_end": entry.planned_end,
            "actual_start": entry.actual_start,
            "actual_end": entry.actual_end,
            "forecast_end": entry.forecast_end,
            "deadline": entry.deadline,
            "duration_days": entry.duration_days,
        }
        for entry in q_gantt(world)
    ]
    edges = list(
        TaskDependency.objects.for_company(company)
        .filter(project=schedule.project_id)
        .order_by("predecessor_id", "successor_id")
        .values("predecessor_id", "successor_id", "dependency_type", "lag_days")
    )
    milestones = list(
        ConstructionMilestone.objects.for_company(company)
        .filter(project=schedule.project_id)
        .order_by("planned_date", "name")
        .values("id", "code", "name", "planned_date", "actual_date", "status", "is_critical")
    )
    return {"bars": bars, "edges": edges, "milestones": milestones}


def dashboard_summary(world) -> dict[str, Any]:
    """Summary-и dashboard — ШАШ пурсиши ҶАМЪБАСТӢ, ҳеҷ як ба ҳар сатр.

    Шаш домен, шаш ``GROUP BY``/``aggregate``:

    1. вазифаҳо аз рӯи ҳолат;   4. ҳуҷҷатҳо аз рӯи ҳолат;
    2. нуқсҳо аз рӯи ҳолат;     5. ҳисоботи рӯзона (шумора);
    3. санҷишҳо аз рӯи ҳолат;   6. миқдори тасдиқшудаи ченкунӣ.

    Рақами шаш ҲАДДИ БОЛО нест, балки қарордод аст: ҳар домени НАВ бояд онро
    ошкоро зиёд кунад, ва ҳар пурсиши ТАСОДУФИИ иловагӣ (масалан
    ``select_related``-и фаромӯшшуда ё ҳалқа аз рӯи лоиҳаҳо) фавран сурх мешавад.
    """
    company = world["company"]
    project = world["project"]
    tasks_by_status = {
        row["status"]: row["total"]
        for row in ConstructionTask.objects.for_company(company)
        .filter(project=project, archived_at__isnull=True)
        .values("status")
        .annotate(total=models.Count("pk"))
        .order_by("status")
    }
    defects_by_status = {
        row["status"]: row["total"]
        for row in ConstructionDefect.objects.for_company(company)
        .filter(project=project, archived_at__isnull=True)
        .values("status")
        .annotate(total=models.Count("pk"))
        .order_by("status")
    }
    inspections_by_status = {
        row["status"]: row["total"]
        for row in Inspection.objects.for_company(company)
        .filter(project=project, archived_at__isnull=True)
        .values("status")
        .annotate(total=models.Count("pk"))
        .order_by("status")
    }
    documents_by_status = {
        row["status"]: row["total"]
        for row in ConstructionDocument.objects.for_company(company)
        .filter(project=project, archived_at__isnull=True)
        .values("status")
        .annotate(total=models.Count("pk"))
        .order_by("status")
    }
    daily_reports = (
        DailySiteReport.objects.for_company(company)
        .filter(project=project, archived_at__isnull=True)
        .count()
    )
    completed = ProgressMeasurement.objects.for_company(company).filter(
        project=project, status=ProgressStatus.APPROVED
    ).aggregate(total=models.Sum("increment"))["total"] or Decimal("0")
    return {
        "tasks": tasks_by_status,
        "defects": defects_by_status,
        "inspections": inspections_by_status,
        "documents": documents_by_status,
        "daily_reports": daily_reports,
        "completed_quantity": completed,
    }
