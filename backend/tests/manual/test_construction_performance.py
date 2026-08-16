"""Performance-и модули сохтмон дар dataset-и КАЛОН (Phase 5).

Панҷ гурӯҳи кафолат — ҳамон сохтори ``test_apartments_performance.py``:

1. **Набудани N+1.** Шумораи query бо dataset-и хурд ва калон МАҲЗ БАРОБАР аст,
   ва ҳар яке аз ҳашт пурсиши каноникӣ МАҲЗ ЯК SQL мехӯрад. Ҳудуди «на бештар
   аз N» N+1-и сустро пинҳон карда метавонад, баробарӣ — не.
2. **Буҷети СОБИТи payload-и таркибӣ.** Gantt (3), summary-и dashboard (6),
   rollup-и пешрафт (6) ва critical path (3) — рақамҳо БАРОБАР санҷида
   мешаванд, на «камтар аз»: ҳар пурсиши НАВи ба-ҳар-сатр фавран сурх мешавад.
3. **Муҳофиз аз таназзули фалокатбор.** Вақти ҳар пурсиш ва ҳар payload зери
   буҷет мемонад. Ин benchmark НЕСТ — дарвозае, ки регрессияи тартибан-сустарро
   дошта мегирад.
4. **Нақшаи иҷро ва индексҳо.** ``EXPLAIN (ANALYZE, BUFFERS)``-и ҳашт пурсиш дар
   PostgreSQL сабт ва санҷида мешавад; рӯйхати ВОҚЕИИ индексҳои ҳашт ҷадвали
   гарм бо рӯйхати эълоншуда муқоиса мегардад — на камтар (индекс гум нашудааст)
   ва на бештар (индекси ҳуҷҷатнашуда насохтаем).
5. **Изолятсия ва иҷозат дар ҲАҶМ.** Ду ширкат ҳамеша сохта мешавад: ҳар тест
   бояд собит кунад, ки натиҷа ва нақшаи query аз ҳаҷми ширкати ДИГАР вобаста
   нест, ва корбари бе ``construction.view`` ҳатто дар dataset-и калон ҳеҷ сатр
   намебинад.

*** ЧАРО dataset ЯК БОР сохта мешавад ***

Сохтмони пурраи ҳашт домен (~16 000 сатр) чанд сония мегирад. Фикстураи
функсионалӣ онро барои ҲАР яке аз ~90 тест такрор месохт — даҳҳо дақиқа танҳо
барои фикстура. Бинобар ин фикстура ``scope="module"`` аст ва dataset дар як
transaction-и берунӣ сохта шуда, дар охири модул rollback мешавад. Ин бехатар
аст, зеро ҲАМАИ тестҳое, ки онро мегиранд, танҳо МЕХОНАНД (queryset, ``GET``-и
API, ``EXPLAIN``, ``pg_indexes``).

*** ЧАРО ҲЕҶ ``skipif`` НЕСТ ***

``EXPLAIN (ANALYZE, BUFFERS)`` ва инвентари ``pg_indexes`` танҳо дар PostgreSQL
маъно доранд, вале маҷмӯаи маҳаллӣ дар SQLite меравад. ``pytest.mark.skipif``
дарвозаро дар як муҳит хомӯш мекард ва «сабз»-и дурӯғин медод. Ба ҷои он ҲАР
чунин тест дар ДАРУНИ худ вендорро месанҷад ва барои SQLite шакли САБУКТАРИ
ҳамон саволро мепурсад (``EXPLAIN QUERY PLAN``, ``sqlite_master``) — яъне ҳарду
муҳит воқеан чизе месанҷанд.
"""

from __future__ import annotations

import os
import re
import time
from typing import Any

import pytest
from django.db import connection, transaction
from django.test.utils import CaptureQueriesContext

from apps.accounts.models import User
from apps.companies.services import provision_company
from apps.construction import services_rollup as rollup
from apps.construction import services_schedule as schedule_services
from apps.construction.models import (
    ConstructionLocation,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
from apps.construction.models_daily import DailySiteReport
from apps.construction.models_defect import ConstructionDefect
from apps.construction.models_document import ConstructionDocument
from apps.construction.models_inspection import Inspection
from apps.construction.models_progress import ProgressMeasurement, ProgressUpdate
from apps.construction.models_schedule import ConstructionSchedule, ScheduleEntry
from apps.construction.models_task import ConstructionTask
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from tests.perf_construction import (
    CONSTRUCTION_QUERIES,
    DASHBOARD_SUMMARY_QUERIES,
    GANTT_PAYLOAD_QUERIES,
    LARGE,
    PAGE_SIZE,
    SMALL,
    build_construction_dataset,
    construction_queries,
    dashboard_summary,
    gantt_payload,
)

pytestmark = [pytest.mark.django_db, pytest.mark.slow, pytest.mark.perf]

TASKS_URL = "/api/v1/construction/tasks/"
DEFECTS_URL = "/api/v1/construction/defects/"
DOCUMENTS_URL = "/api/v1/construction/documents/"
DAILY_REPORTS_URL = "/api/v1/construction/daily-reports/"
INSPECTIONS_URL = "/api/v1/construction/inspections/"
MEASUREMENTS_URL = "/api/v1/construction/measurements/"

#: Буҷети вақти як пурсиш дар dataset-и калон (сония).
#:
#: Ҳамон намунаи Phase 3/4.5: runner-и дуядрагии CI ҳамон корро сусттар мекунад,
#: бинобар ин ҳадди CI баландтар аст. Ҳадди маҳаллӣ регрессияи воқеиро (сония ба
#: ҷои миллисония) фавран мегирад.
LATENCY_BUDGET_SECONDS = 30.0 if os.environ.get("CI") else 5.0

#: Буҷети як payload-и таркибӣ (Gantt, dashboard, rollup, critical path).
PAYLOAD_BUDGET_SECONDS = 30.0 if os.environ.get("CI") else 5.0

#: Буҷети як дархости пурраи API (auth + иҷозат + саҳифа + serialization).
ENDPOINT_BUDGET_SECONDS = 30.0 if os.environ.get("CI") else 5.0

#: Буҷети сохтмони dataset-и калон (сония).
FACTORY_BUDGET_SECONDS = 180.0 if os.environ.get("CI") else 90.0

#: Буҷети вақти иҷро аз рӯи ХУДИ ``EXPLAIN ANALYZE`` (миллисония).
#:
#: Ин аз ``LATENCY_BUDGET_SECONDS`` тезтар мегирад: он вақти Python-ро низ дар
#: бар мегирад (сохтани queryset, ORM, тарҷумаи сатрҳо), дар ҳоле ки ин ҷо маҳз
#: кори БАЗА чен мешавад. Регрессияи нақша (гум шудани индекс, nested loop-и бад)
#: дар ҳамин рақам аввал пайдо мешавад.
PLAN_EXECUTION_BUDGET_MS = 8000.0 if os.environ.get("CI") else 2000.0

#: Ҳадди сахти query барои ЯК пурсиши каноникӣ. Ҳар яке бо ``select_related``/
#: ``values`` сохта шудааст — яъне МАҲЗ як SQL.
SINGLE_QUERY_BUDGET = 1

#: Буҷети пурсиши ``services_rollup.rollup_project`` — ниг. docstring-и он
#: модул: танзимот, гиреҳҳо, эълонҳо, ченкуниҳо ва ДУ пурсиши пайванди бино.
ROLLUP_QUERY_BUDGET = 6

#: Буҷети пурсиши ``services_schedule.critical_path``.
#:
#: Се пурсиши КОРӢ: рӯзҳои истиснои тақвим, сатрҳои ҷадвал ва вобастагиҳо.
#: Худи CPM (гузашти пеш, гузашти қафо, захираи вақт) дар Python меравад ва ба
#: база барнамегардад — маҳз ҳамин чизест, ки ин рақам муҳофизат мекунад.
#:
#: *** МАСЪАЛАИ КУШОД — пурсиши ЧОРУМ ***
#:
#: Пурсиши чорум ``SELECT … FROM companies_company`` аст. Сабаб:
#: ``ProjectScopedMixin.get_schedule`` (``apps/construction/views_schedule.py``)
#: ``select_related("project", "calendar")`` мекунад, вале ``company``-ро дар
#: бар намегирад, дар ҳоле ки ``critical_path`` бо
#: ``ScheduleEntry.objects.for_company(schedule.company)`` сар мешавад — ва
#: ``schedule.company`` объекти LAZY аст. Илова кардани ``"company"`` ба ҳамон
#: ``select_related`` онро нест мекунад. Ин файли ин агент НЕСТ, бинобар ин ин
#: ҷо танҳо ЧЕН ва САБТ мешавад.
#:
#: Рақам БАРОБАР санҷида мешавад, на ҳамчун ҳадди боло. Ду фоида: (1) ҳар
#: пурсиши НАВи иловагӣ фавран сурх мешавад; (2) пас аз ислоҳи ``select_related``
#: худи ҳамин тест сурх мешавад ва маҷбур мекунад, ки буҷет ба 3 фароварда
#: шавад — яъне камбудӣ фаромӯш намешавад.
CRITICAL_PATH_QUERY_BUDGET = 4

#: Арзиши ИЛОВАГИИ филтри ``?project=<uuid>`` дар рӯйхатҳо.
#:
#: ``django-filter`` барои ``ModelChoiceFilter`` як ``SELECT``-и тасдиқкунанда
#: мезанад («оё чунин лоиҳа ҳаст»). Ин ``O(1)`` аст ва аз шумораи сатр вобаста
#: нест, вале ройгон низ нест — бинобар ин рақам ошкоро сабт мешавад, то
#: филтри НАВе, ки ду-се пурсиши тасдиқ меорад, дида шавад.
FILTER_VALIDATION_QUERIES = 1

#: Пурсишҳое, ки саҳифабандӣ доранд — ``LIMIT`` бояд ба SQL расад, на дар Python
#: пас аз хондани ҳамаи сатрҳо татбиқ шавад.
PAGED_QUERIES: tuple[str, ...] = (
    "task_list",
    "schedule",
    "defect_list",
    "timeline",
    "document_registry",
)

#: Ҷадвалҳои ГАРМи модул: модел -> номи ҷадвал. Маҳз онҳо дар ҳашт пурсиши
#: каноникӣ хонда мешаванд ва маҳз онҳо навишти зиёд мегиранд.
HOT_MODELS: dict[str, Any] = {
    "construction_task": ConstructionTask,
    "construction_defect": ConstructionDefect,
    "construction_status_history": ConstructionStatusHistory,
    "construction_document": ConstructionDocument,
    "construction_schedule_entry": ScheduleEntry,
    "construction_wbs_node": WorkBreakdownNode,
    "construction_progress_measurement": ProgressMeasurement,
    "construction_daily_report": DailySiteReport,
}

#: Индексҳои ЭЪЛОНШУДАИ ҳар ҷадвали гарм — маҳз ҳамин маҷмӯа ва на бештар.
#:
#: Қарордод бо МАЙДОНҲО навишта шудааст, на бо ном: Django номро аз hash-и
#: майдонҳо месозад (``constructio_company_0f98e0_idx``) ва ҳар тағйири тартиб
#: номро низ иваз мекунад — тести ба ном басташуда фавран ноаён вайрон мешуд.
#: Тартиби майдонҳо ДОХИЛИ ҳар кортеж муҳим аст: ``(company, project, status)``
#: барои филтри лоиҳа кор мекунад, вале ``(status, company, project)`` — не.
DECLARED_INDEX_FIELDS: dict[str, frozenset[tuple[str, ...]]] = {
    "construction_task": frozenset(
        {
            ("company", "project", "status"),
            ("company", "responsible_user", "status"),
            ("project", "wbs_node"),
            ("company", "status", "planned_end_date"),
            # Phase 12 §W2-D — синхронизатсияи инкременталии `/api/ext/v1/`.
            #
            # 【ЧАРО ИН САТР ДЕРТАР ИЛОВА ШУД】Индекс дар мигратсияи
            # `0003_ext_sync_updated_at_index` пас аз навишта шудани ин
            # қарордод пайдо шуд: сарҳади берунӣ пагинатсияи курсорӣ бо
            # `(-updated_at, -id)` ва филтри `?updated_since=` дорад, ва бе
            # ин индекс ҳар кашиши мизоҷ ба `Seq Scan` + `Sort` мерафт.
            # Индекс ҚАСДАН аст, бинобар ин қарордод ба он расонида шуд — на
            # худи санҷиш суст карда шуд. Маҳз ҳамин талаби БАРОБАРӢ буд, ки
            # тағйири схемаро ба қарори ОШКОРО табдил дод.
            #
            # `ProgressUpdate` (`construction_progress_update`) ҳамон индексро
            # аз ҳамон мигратсия гирифт, вале он ҷадвал дар `HOT_MODELS` нест —
            # он ҷо `ProgressMeasurement` аст, бинобар ин танҳо ҳамин як сатр.
            ("company", "updated_at"),
        }
    ),
    "construction_defect": frozenset(
        {
            ("company", "project", "status"),
            ("company", "severity", "status"),
            ("company", "due_date"),
            ("company", "assigned_to", "status"),
            ("location", "status"),
        }
    ),
    "construction_status_history": frozenset(
        {
            ("company", "entity_type", "entity_id"),
            ("project", "-occurred_at"),
        }
    ),
    "construction_document": frozenset(
        {
            ("company", "project", "status"),
            ("company", "doc_type", "discipline"),
            ("project", "confidentiality"),
        }
    ),
    "construction_schedule_entry": frozenset(
        {
            ("company", "schedule"),
            ("schedule", "planned_end"),
            ("node",),
        }
    ),
    "construction_wbs_node": frozenset(
        {
            ("company", "project", "status"),
            ("project", "parent", "sort_order"),
        }
    ),
    "construction_progress_measurement": frozenset(
        {
            ("company", "project", "status"),
            ("wbs_node", "status", "-measured_at"),
            ("project", "-measured_at"),
        }
    ),
    "construction_daily_report": frozenset(
        {
            ("company", "project", "-report_date"),
            ("company", "status", "-report_date"),
        }
    ),
}


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================


def _evaluate(name: str, world) -> int:
    """Пурсиши каноникиро иҷро мекунад ва шумораи SQL-и воқеиро бармегардонад."""
    queryset = construction_queries(world)[name]
    with CaptureQueriesContext(connection) as captured:
        list(queryset)
    return len(captured)


def _timed(callable_) -> tuple[float, Any]:
    started = time.perf_counter()
    result = callable_()
    return time.perf_counter() - started, result


def _reloaded_schedule(world) -> ConstructionSchedule:
    """Ҷадвалро МАҲЗ ҳамон тавре мегирад, ки ``ProjectScopedMixin`` мегирад.

    Объекти аз фабрика омада истинодҳои алоқамандашро кэш карда истодааст;
    ҳисоби ``critical_path`` дар маҳсулот бошад аз сатри ТОЗАИ база мегузарад.
    Бе ин азнавхонӣ буҷети пурсиш аз тарзи сохтани фикстура вобаста мешуд, на аз
    худи код.
    """
    schedule = (
        ConstructionSchedule.objects.for_company(world["company"])
        .filter(project=world["project"])
        .select_related("project", "calendar")
        .first()
    )
    assert schedule is not None
    return schedule


def _index_definitions(table: str) -> dict[str, str]:
    """``{ном: таърифи SQL}`` барои як ҷадвал — дар ҳар ду вендор."""
    if connection.vendor == "postgresql":
        sql = "SELECT indexname, indexdef FROM pg_indexes WHERE tablename = %s"
    else:
        sql = (
            "SELECT name, COALESCE(sql, '') FROM sqlite_master "
            "WHERE type = 'index' AND tbl_name = %s"
        )
    with connection.cursor() as cursor:
        cursor.execute(sql, [table])
        return {name: definition or "" for name, definition in cursor.fetchall()}


def _index_columns(definition: str) -> tuple[str, ...]:
    """Сутунҳои индекс аз таърифи SQL (``DESC``/``COLLATE`` партофта мешаванд)."""
    inside = definition[definition.index("(") + 1 : definition.rindex(")")]
    return tuple(part.strip().split()[0].strip('"') for part in inside.split(","))


def _columns_of(model, fields: tuple[str, ...]) -> tuple[str, ...]:
    """Номи майдон -> номи сутуни база (``project`` -> ``project_id``)."""
    return tuple(model._meta.get_field(name.lstrip("-")).column for name in fields)


def _explain(queryset) -> str:
    """Нақшаи иҷроро ҳамчун матн мегирад.

    PostgreSQL ``EXPLAIN ANALYZE``-и воқеиро иҷро мекунад (нақшаи ВОҚЕАН
    интихобшуда бо вақти воқеӣ), SQLite ``EXPLAIN QUERY PLAN``-ро — он ягона
    шакли дастрас аст ва ҳамон саволро ҷавоб медиҳад: индекс истифода шуд ё не.
    """
    sql, params = queryset.query.sql_with_params()
    prefix = (
        "EXPLAIN (ANALYZE, BUFFERS)" if connection.vendor == "postgresql" else "EXPLAIN QUERY PLAN"
    )
    with connection.cursor() as cursor:
        cursor.execute(f"{prefix} {sql}", params)
        rows = cursor.fetchall()
    if connection.vendor == "postgresql":
        # ``EXPLAIN`` як сутун бармегардонад — худи сатри нақша.
        return "\n".join(str(row[0]) for row in rows)
    # SQLite чор сутун медиҳад ``(id, parent, notused, detail)``; маҳз ``detail``
    # матни нақша аст. Гирифтани ``row[0]`` рӯйхати рақамҳо медод ва ҳар санҷиши
    # нақша бемаъно мешуд.
    return "\n".join(str(row[-1]) for row in rows)


def _execution_ms(plan: str) -> float:
    """``Execution Time: 171.431 ms`` -> ``171.431``."""
    match = re.search(r"Execution Time: ([0-9.]+) ms", plan)
    assert match, f"EXPLAIN ANALYZE вақти иҷроро надод:\n{plan}"
    return float(match.group(1))


def _member(company, user, role: str) -> Membership:
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _ids(response) -> set[str]:
    return {str(row["id"]) for row in response.json()["results"]}


# =============================================================================
# Фикстура: ду ширкат, ЯК БОР барои тамоми модул
# =============================================================================


def _provision(name: str, slug: str, email: str):
    owner = User.objects.create_user(email=email, password="Str0ng-Passw0rd!")
    company, _membership, _ = provision_company(name=name, owner_user=owner, slug=slug)
    return company, owner


@pytest.fixture(scope="module")
def construction_world(django_db_setup, django_db_blocker):
    """Ду ширкат бо dataset-и калон ва хурд — сохта як бор, rollback дар охир.

    ``ANALYZE`` пас аз сохтани ҲАР ДУ dataset як бор иҷро мешавад. Ин ихтиёрӣ
    НЕСТ: dataset дар дохили transaction зиндагӣ мекунад, autovacuum онро ҳеҷ
    гоҳ намебинад, ва бе омори тоза planner бо фарзияи «ҷадвали холӣ»
    nested-loop-и фалокатбор интихоб мекунад — дар Phase 4.5 маҳз ҳамин камбудӣ
    тести latency-ро аз 0.08s ба 11–14s кашола карда буд.
    """
    with django_db_blocker.unblock(), transaction.atomic():
        alpha, alpha_owner = _provision("Perf Con Alpha", "perf-con-alpha", "con-alpha@example.com")
        beta, beta_owner = _provision("Perf Con Beta", "perf-con-beta", "con-beta@example.com")
        large = build_construction_dataset(alpha, **LARGE, analyze=False)
        small = build_construction_dataset(beta, **SMALL, seed=777, analyze=False)
        large["owner"] = alpha_owner
        small["owner"] = beta_owner
        with connection.cursor() as cursor:
            cursor.execute("ANALYZE")
        try:
            yield large, small
        finally:
            transaction.set_rollback(True)


@pytest.fixture
def two_tenants(construction_world):
    return construction_world


# =============================================================================
# 0) Худи фабрика
# =============================================================================


def test_factory_builds_the_contracted_shape(make_company):
    """4 лоиҳа / 20 бино / 200 локатсия / 2000 вазифа / … — маҳз ҳамин.

    Рақамҳо аз худи талаботи Phase 5 гирифта шудаанд. Агар касе фабрикаро
    «барои тезӣ» кӯчак кунад, тамоми маҷмӯа сабз мемонд ва буҷетҳо маънои
    худро хомӯшона гум мекарданд — маҳз ҳамин тест инро манъ мекунад.
    """
    company, _owner, _ = make_company("Perf Shape", slug="perf-con-shape")
    started = time.perf_counter()
    world = build_construction_dataset(company, **LARGE)
    elapsed = time.perf_counter() - started

    counts = world["counts"]
    assert counts["projects"] == 4
    assert counts["buildings"] == 20
    assert counts["locations"] == 200
    assert counts["tasks"] == 2000
    assert counts["daily_reports"] == 400
    assert counts["measurements"] == 1000
    assert counts["inspections"] == 400
    assert counts["defects"] == 1000
    assert counts["documents"] == 400
    assert counts["revisions"] == 400
    assert elapsed < FACTORY_BUDGET_SECONDS, f"фабрика {elapsed:.1f}s кор кард"


def test_factory_state_matches_the_database(make_company):
    """Ҳисобкунакҳои фабрика бо худи база мувофиқанд (на бо формулаи худаш)."""
    company, _owner, _ = make_company("Perf Counts", slug="perf-con-counts")
    world = build_construction_dataset(company, **SMALL)
    counts = world["counts"]

    assert ConstructionTask.objects.for_company(company).count() == counts["tasks"]
    assert ConstructionDefect.objects.for_company(company).count() == counts["defects"]
    assert ConstructionDocument.objects.for_company(company).count() == counts["documents"]
    assert Inspection.objects.for_company(company).count() == counts["inspections"]
    assert DailySiteReport.objects.for_company(company).count() == counts["daily_reports"]
    assert ProgressUpdate.objects.for_company(company).count() == counts["progress_updates"]
    assert ProgressMeasurement.objects.for_company(company).count() == counts["measurements"]
    assert ConstructionLocation.objects.for_company(company).count() == counts["locations"]
    assert ConstructionStatusHistory.objects.for_company(company).count() == counts["history"]


def test_factory_builds_a_real_wbs_tree(make_company):
    """``path``/``depth`` кэши ДУРУСТ доранд — вагарна ҷамъбаст холӣ мешуд.

    ``services_rollup`` зердарахтро бо ЯК пурсиши префиксӣ аз рӯи ``path``
    мегирад. Агар фабрика кэши бардурӯғ месохт, буҷети пурсиш сабз менамуд, вале
    дар нақша ҳеҷ гиреҳ намемонд — яъне тест ҳеҷ чизро чен намекард.
    """
    company, _owner, _ = make_company("Perf Tree", slug="perf-con-tree")
    world = build_construction_dataset(company, **SMALL)
    nodes = {node.pk: node for node in world["nodes"]}
    for node in world["nodes"]:
        ancestors = node.ancestor_ids
        assert len(ancestors) == node.depth, f"{node.code}: path ва depth номувофиқанд"
        if node.parent_id is None:
            assert node.depth == 0
            continue
        assert str(node.parent_id) == ancestors[-1], f"{node.code}: волиди path нодуруст"
        assert nodes[node.parent_id].depth == node.depth - 1

    root = next(node for node in world["nodes"] if node.depth == 0)
    prefix = rollup.subtree_prefix(root)
    descendants = WorkBreakdownNode.objects.for_company(company).filter(path__startswith=prefix)
    assert descendants.count() > 0, "пурсиши префиксӣ бояд наслҳоро ёбад"


# =============================================================================
# 1) Буҷети query: хурд == калон (набудани N+1)
# =============================================================================


@pytest.mark.parametrize("name", CONSTRUCTION_QUERIES)
def test_query_count_is_independent_of_dataset_size(name, two_tenants):
    """Агар дар ягон ҷо ба ҳар сатр query мезад, dataset-и калон фавран аз
    dataset-и хурд зиёдтар query медод."""
    large, small = two_tenants
    assert _evaluate(name, large) == _evaluate(name, small)


@pytest.mark.parametrize("name", CONSTRUCTION_QUERIES)
def test_one_page_costs_one_query(name, two_tenants):
    """Ҳар пурсиши каноникӣ МАҲЗ ЯК SQL аст — ``select_related`` кор мекунад."""
    large, _small = two_tenants
    assert _evaluate(name, large) == SINGLE_QUERY_BUDGET


@pytest.mark.parametrize("name", CONSTRUCTION_QUERIES)
def test_every_canonical_query_returns_rows(name, two_tenants):
    """Пурсиши ХОЛӢ ҳеҷ чизро намесанҷад — на N+1 ва на нақшаро.

    Бе ин муҳофиз як тағйири фабрика (масалан ҳамаи нуқсҳо баста шаванд)
    метавонист ҳафт тести дигарро ба тавтология табдил диҳад ва ҳеҷ кас
    намефаҳмид. Барои пурсишҳои саҳифадор саҳифа бояд ПУР бошад: саҳифаи
    нопурра маънои онро дошт, ки dataset барои санҷиши ҳудуди сатр хурд аст.
    """
    large, _small = two_tenants
    rows = list(construction_queries(large)[name])
    assert len(rows) > 0
    if name in PAGED_QUERIES:
        expected = PAGE_SIZE * 2 if name in ("schedule", "timeline") else PAGE_SIZE
        assert len(rows) == expected, f"{name}: саҳифа пур нест ({len(rows)} аз {expected})"


def test_reading_the_task_page_does_not_touch_related_rows_one_by_one(two_tenants):
    """Дастрасӣ ба лоиҳа/гиреҳ/ҷойгиршавии ҳар сатр query-и иловагӣ намедиҳад.

    Маҳз ин чор майдонро ``ConstructionTaskListSerializer`` мехонад.
    """
    large, _small = two_tenants
    page = list(construction_queries(large)["task_list"])
    assert page, "саҳифа набояд холӣ бошад"
    with CaptureQueriesContext(connection) as captured:
        for row in page:
            _ = (
                row.project.name,
                row.wbs_node.code if row.wbs_node_id else None,
                row.location.label if row.location_id else None,
                row.responsible_user.email if row.responsible_user_id else None,
            )
    assert len(captured) == 0


def test_reading_the_document_registry_does_not_touch_revisions_one_by_one(two_tenants):
    """Реестр ревизияи ҷорӣ ва ФАЙЛИ онро бе дархости иловагӣ мехонад.

    ``current_revision__file`` осонтарин ҷойест, ки касе аз ``select_related``
    мебарорад: рӯйхат бе он ҳам кор мекунад — вале бо ду query ба ҳар сатр.
    """
    large, _small = two_tenants
    page = list(construction_queries(large)["document_registry"])
    assert page, "реестр набояд холӣ бошад"
    with CaptureQueriesContext(connection) as captured:
        for row in page:
            _ = (
                row.project.name,
                row.location.label if row.location_id else None,
                row.current_revision.revision_code if row.current_revision_id else None,
                row.current_revision.file.original_filename if row.current_revision_id else None,
            )
    assert len(captured) == 0


def test_reading_the_gantt_bars_does_not_touch_nodes_one_by_one(two_tenants):
    """Ҳар банди Gantt коди гиреҳро мехонад — ва он бояд ройгон бошад."""
    large, _small = two_tenants
    bars = list(construction_queries(large)["gantt"])
    assert bars, "диаграмма набояд холӣ бошад"
    with CaptureQueriesContext(connection) as captured:
        for row in bars:
            _ = (row.node.code, row.node.name, row.node.depth)
    assert len(captured) == 0


# =============================================================================
# 1b) Payload-ҳои таркибӣ: буҷети СОБИТ
# =============================================================================


def _payload_queries(builder, *args) -> tuple[int, Any]:
    with CaptureQueriesContext(connection) as captured:
        payload = builder(*args)
    return len(captured), payload


def test_gantt_payload_costs_exactly_three_queries_at_any_size(two_tenants):
    """Бандҳо + вобастагиҳо + marra — се пурсиш, новобаста аз ҳаҷми лоиҳа.

    Рақам БАРОБАР санҷида мешавад: ҳалқаи «барои ҳар банд вобастагиҳояшро гир»
    маҳз ҳамин ҷо пайдо мешавад ва бо ҳадди «на бештар аз» пинҳон мемонд.
    """
    large, small = two_tenants
    large_count, large_payload = _payload_queries(gantt_payload, large)
    small_count, small_payload = _payload_queries(gantt_payload, small)

    assert len(large_payload["bars"]) > len(small_payload["bars"]) > 0
    assert large_payload["edges"] and small_payload["edges"]
    assert large_payload["milestones"] and small_payload["milestones"]
    assert large_count == small_count == GANTT_PAYLOAD_QUERIES


def test_dashboard_summary_costs_exactly_six_queries_at_any_size(two_tenants):
    """Шаш домен — шаш ҷамъбаст. Ҳеҷ пурсиши ба-ҳар-лоиҳа ё ба-ҳар-сатр."""
    large, small = two_tenants
    large_count, large_payload = _payload_queries(dashboard_summary, large)
    small_count, small_payload = _payload_queries(dashboard_summary, small)

    assert sum(large_payload["tasks"].values()) > sum(small_payload["tasks"].values()) > 0
    assert large_count == small_count == DASHBOARD_SUMMARY_QUERIES


def test_dashboard_summary_matches_the_database(two_tenants):
    """Ҷамъбаст бо худи база мувофиқ аст — ҷамъ дар ҳаҷм маълумот гум намекунад."""
    large, _small = two_tenants
    payload = dashboard_summary(large)
    company, project = large["company"], large["project"]

    assert sum(payload["tasks"].values()) == (
        ConstructionTask.objects.for_company(company)
        .filter(project=project, archived_at__isnull=True)
        .count()
    )
    assert sum(payload["defects"].values()) == (
        ConstructionDefect.objects.for_company(company)
        .filter(project=project, archived_at__isnull=True)
        .count()
    )
    assert payload["daily_reports"] == (
        DailySiteReport.objects.for_company(company)
        .filter(project=project, archived_at__isnull=True)
        .count()
    )
    assert payload["completed_quantity"] > 0


def test_progress_rollup_query_budget_is_independent_of_the_tree_size(two_tenants):
    """Ҷамъбасти пешрафт ҳамеша ШАШ пурсиш аст — ҳам барои 64 гиреҳ, ҳам барои 14.

    Ин муҳофизи мустақими рекурсия аст: ҳар шакли «фарзандони ин гиреҳро гир»
    дарахти 64-гиреҳаро ба 64+ пурсиш табдил медиҳад.
    """
    large, small = two_tenants
    large_count, large_report = _payload_queries(rollup.project_progress_report, large["project"])
    small_count, small_report = _payload_queries(rollup.project_progress_report, small["project"])

    assert len(large_report["nodes"]) > len(small_report["nodes"]) > 0
    assert large_count == small_count == ROLLUP_QUERY_BUDGET


def test_progress_rollup_returns_a_decimal_percent(two_tenants):
    """Фоиз ҳамеша ``Decimal`` аст — ҳисоботи пудратчӣ float-ро қабул намекунад."""
    from decimal import Decimal

    large, _small = two_tenants
    report = rollup.project_progress_report(large["project"])
    assert isinstance(report["percent"], Decimal)
    assert Decimal("0") <= report["percent"] <= Decimal("100")
    assert report["buildings"], "ҷамъбаст бояд пайванди бино дошта бошад"
    for node in report["nodes"]:
        assert isinstance(node["percent"], Decimal)


def test_critical_path_query_budget_is_constant(two_tenants):
    """CPM буҷети СОБИТ дорад ва ҳисоби худро дар Python мебарад.

    Агар касе барои ҳар гиреҳ вобастагиҳояшро аз база пурсад, лоиҳаи 64-гиреҳа
    ба 60+ пурсиши иловагӣ мерасид — маҳз ҳамин рақам онро мебандад.
    Тақсимоти рақам ва масъалаи кушоди пурсиши чорум — ниг.
    ``CRITICAL_PATH_QUERY_BUDGET``.
    """
    large, small = two_tenants
    large_schedule = _reloaded_schedule(large)
    small_schedule = _reloaded_schedule(small)

    large_count, large_result = _payload_queries(schedule_services.critical_path, large_schedule)
    small_count, small_result = _payload_queries(schedule_services.critical_path, small_schedule)

    assert len(large_result.nodes) > len(small_result.nodes) > 0
    assert large_result.critical_path, "роҳи критикӣ набояд холӣ бошад"
    assert large_count == small_count == CRITICAL_PATH_QUERY_BUDGET


# =============================================================================
# 1c) Endpoint-и ВОҚЕИИ API
# =============================================================================


@pytest.fixture
def tenant_clients(two_tenants, auth_client):
    """Ду client-и гармшуда (кэши иҷозат/схема аллакай пур аст).

    Гармкунӣ ҲАТМист: дархости АВВАЛ иҷозат ва схемаро бор мекунад ва
    рақами он ба ҳаҷми ширкат ҳеҷ иртибот надорад — вале муқоисаи «калон бо
    хурд»-ро ноустувор мекард.
    """
    large, small = two_tenants
    large_client = auth_client(large["owner"], large["company"])
    small_client = auth_client(small["owner"], small["company"])
    for client, url in ((large_client, TASKS_URL), (small_client, TASKS_URL)):
        assert client.get(url).status_code == 200
    for client in (large_client, small_client):
        client.get(DEFECTS_URL)
        client.get(DOCUMENTS_URL)
    return large_client, small_client


@pytest.mark.parametrize("url", (TASKS_URL, DEFECTS_URL, DOCUMENTS_URL))
def test_list_endpoint_cost_does_not_grow_with_the_tenant(url, two_tenants, tenant_clients):
    """Саҳифаи аввал дар ширкати калон ҳамон қадар query мехӯрад, ки дар хурд."""
    large_client, small_client = tenant_clients
    with CaptureQueriesContext(connection) as captured_large:
        large_response = large_client.get(url)
    with CaptureQueriesContext(connection) as captured_small:
        small_response = small_client.get(url)

    assert large_response.status_code == small_response.status_code == 200
    assert large_response.json()["count"] > small_response.json()["count"] > 0
    assert len(captured_large) == len(captured_small), (
        f"{url}: ширкати калон {len(captured_large)} query мехӯрад, "
        f"хурд {len(captured_small)} — арзиш ба ҳаҷми ширкат вобаста шудааст"
    )


@pytest.mark.parametrize("url", (TASKS_URL, DEFECTS_URL, DOCUMENTS_URL))
def test_list_endpoint_query_count_does_not_grow_with_the_number_of_rows(
    url, two_tenants, tenant_clients
):
    """Саҳифаи 5-сатра ва 100-сатра ҲАМОН қадар query мехӯранд.

    Ин муҳофизи мустақими N+1 аст: ҳар query-и ба-ҳар-сатр фарқи 95-ро фавран
    нишон медиҳад. Барои ҳолати «5 сатр» ҳамон буҷет талаб карда мешавад —
    саҳифаи кӯтоҳ набояд арзонтар БОШАД (вагарна кор ба ҷои дигар кӯчидааст).
    """
    large_client, _small_client = tenant_clients
    with CaptureQueriesContext(connection) as captured_narrow:
        narrow = large_client.get(url, {"page_size": 5})
    with CaptureQueriesContext(connection) as captured_wide:
        wide = large_client.get(url, {"page_size": 100})

    assert len(narrow.json()["results"]) == 5
    assert len(wide.json()["results"]) == 100
    assert len(captured_narrow) == len(captured_wide), (
        f"{url}: 5 сатр -> {len(captured_narrow)} query, "
        f"100 сатр -> {len(captured_wide)} query: N+1"
    )


@pytest.mark.parametrize("url", (TASKS_URL, DEFECTS_URL, DOCUMENTS_URL))
def test_list_endpoint_latency_on_the_large_dataset_is_bounded(
    url, two_tenants, tenant_clients, capsys
):
    """Вақти ВОҚЕИИ як дархости пурраи API (auth + иҷозат + serialization)."""
    large_client, _small_client = tenant_clients
    elapsed, response = _timed(lambda: large_client.get(url, {"page_size": 100}))
    assert response.status_code == 200
    with capsys.disabled():
        print(f"[latency] GET {url}: {elapsed * 1000:.1f} ms, count={response.json()['count']}")
    assert elapsed < ENDPOINT_BUDGET_SECONDS, f"{url}: {elapsed:.2f}s >= {ENDPOINT_BUDGET_SECONDS}s"


#: Ҳамаи рӯйхатҳои модул, ки dataset барояшон сатр месозад.
#:
#: ``daily-reports`` қасдан ин ҷост, гарчанде он дар ҳашт сенарияи каноникӣ
#: нест: талаботи dataset 400 ҳисоботи рӯзонаро ошкоро талаб мекунад, ва
#: рӯйхати онҳо ҳамон қадар «гарм» аст, ки рӯйхати вазифа. Endpoint-и
#: сабтНАШУДА арзиши беохир дорад, на арзиши хуб — бинобар ин он ҷузъи
#: ҳамин дарвоза аст.
ALL_LIST_URLS: tuple[str, ...] = (
    TASKS_URL,
    DEFECTS_URL,
    DOCUMENTS_URL,
    DAILY_REPORTS_URL,
    INSPECTIONS_URL,
    MEASUREMENTS_URL,
)


@pytest.mark.parametrize("url", ALL_LIST_URLS)
def test_every_construction_list_endpoint_is_actually_routed(url, two_tenants, auth_client):
    """Ҳар рӯйхати модул дар router САБТ шудааст ва 200 медиҳад.

    Ин дарвозаи арзонтарин ва аз ҳама зудшикананда аст: ``apps/construction/
    urls.py`` файли МУШТАРАК аст ва сабти як ViewSet метавонад ҳангоми ҳалли
    ихтилоф хомӯшона гум шавад. Он гоҳ ҳеҷ тести домен сурх намешавад (онҳо
    URLconf-и худро доранд), ҳеҷ тести performance сурх намешавад (queryset
    кор мекунад) — вале endpoint дар маҳсулот 404 медиҳад.

    Тест бо клиенти ВОҚЕӢ меравад, на бо ``reverse()``: сабти router ва
    дастрасии ҳақиқии роҳ ду чизи гуногунанд.
    """
    large, _small = two_tenants
    client = auth_client(large["owner"], large["company"])
    response = client.get(url)
    assert response.status_code == 200, (
        f"{url} -> {response.status_code}: endpoint дар "
        "``apps/construction/urls.py`` сабт нашудааст"
    )
    assert response.json()["count"] > 0, f"{url}: dataset барои ин домен сатр надорад"


def test_the_project_filter_costs_one_validation_lookup_and_nothing_more(
    two_tenants, tenant_clients
):
    """``?project=…&status=…`` МАҲЗ як пурсиши тасдиқкунанда илова мекунад.

    Филтр набояд роҳи хондани саҳифаро иваз кунад — танҳо ``WHERE``-и дигар
    диҳад. Ягона хароҷоти иловагӣ санҷиши мавҷудияти лоиҳа аз ҷониби
    ``django-filter`` аст (``FILTER_VALIDATION_QUERIES``). Рақам дар ҳар ду
    ширкат ЯКХЕЛА мемонад — вагарна филтр ба ҳаҷми маълумот вобаста шудааст.
    """
    large, small = two_tenants
    large_client, small_client = tenant_clients

    def _cost(client, params) -> int:
        with CaptureQueriesContext(connection) as captured:
            response = client.get(TASKS_URL, params)
        assert response.status_code == 200
        return len(captured)

    plain = _cost(large_client, {})
    filtered = _cost(large_client, {"project": str(large["project"].pk), "status": "in_progress"})
    assert filtered == plain + FILTER_VALIDATION_QUERIES, (
        f"филтри лоиҳа {filtered - plain} пурсиши иловагӣ мехӯрад, "
        f"интизор {FILTER_VALIDATION_QUERIES}"
    )

    small_filtered = _cost(
        small_client, {"project": str(small["project"].pk), "status": "in_progress"}
    )
    assert (
        filtered == small_filtered
    ), f"филтр дар ширкати калон {filtered} query мехӯрад, дар хурд {small_filtered}"


# =============================================================================
# 2) Вақти ҷавоб
# =============================================================================


@pytest.mark.parametrize("name", CONSTRUCTION_QUERIES)
def test_latency_on_the_large_dataset_is_bounded(name, two_tenants, capsys):
    """Иҷрои аввал queryset-ро «гарм» мекунад, вақт дар иҷрои дуюм чен мешавад."""
    large, _small = two_tenants
    _evaluate(name, large)
    elapsed, _ = _timed(lambda: _evaluate(name, large))
    with capsys.disabled():
        print(f"[latency] {name}: {elapsed * 1000:.1f} ms")
    assert (
        elapsed < LATENCY_BUDGET_SECONDS
    ), f"{name}: {elapsed:.2f}s >= {LATENCY_BUDGET_SECONDS}s дар dataset-и калон"


@pytest.mark.parametrize("label", ("gantt", "dashboard", "rollup", "critical_path"))
def test_payload_latency_on_the_large_dataset_is_bounded(label, two_tenants, capsys):
    """Вақти ВОҚЕИИ чор payload-и таркибӣ."""
    large, _small = two_tenants
    builders = {
        "gantt": lambda: gantt_payload(large),
        "dashboard": lambda: dashboard_summary(large),
        "rollup": lambda: rollup.project_progress_report(large["project"]),
        "critical_path": lambda: schedule_services.critical_path(_reloaded_schedule(large)),
    }
    builders[label]()  # гармкунӣ
    elapsed, _ = _timed(builders[label])
    with capsys.disabled():
        print(f"[latency] payload/{label}: {elapsed * 1000:.1f} ms")
    assert elapsed < PAYLOAD_BUDGET_SECONDS, f"{label}: {elapsed:.2f}s >= {PAYLOAD_BUDGET_SECONDS}s"


# =============================================================================
# 3) Нақшаи иҷро (EXPLAIN)
# =============================================================================


@pytest.mark.parametrize("name", CONSTRUCTION_QUERIES)
def test_the_query_plan_is_healthy(name, two_tenants, capsys):
    """Нақшаи ҳар пурсиш солим аст — дар ҳарду вендор, БЕ ``skip``.

    PostgreSQL вақти ВОҚЕИИ иҷроро медиҳад (``EXPLAIN ANALYZE``) ва он зери
    буҷет санҷида мешавад. SQLite вақт намедиҳад, вале ``EXPLAIN QUERY PLAN``
    мегӯяд, ки ҳар ҷадвал чӣ тавр хонда мешавад; он ҷо талаб ин аст, ки ҳадди
    ақал як ҷадвал бо ``USING INDEX`` гирифта шавад — яъне нақша ба ҳосили
    декартии full-scan-ҳо табдил наёфтааст.
    """
    large, _small = two_tenants
    plan = _explain(construction_queries(large)[name])
    if connection.vendor != "postgresql":
        assert (
            "USING INDEX" in plan.upper()
        ), f"{name}: SQLite ҳеҷ индексро истифода намебарад\n{plan}"
        return
    elapsed_ms = _execution_ms(plan)
    with capsys.disabled():
        print(f"[explain] {name}: {elapsed_ms:.1f} ms")
    assert elapsed_ms < PLAN_EXECUTION_BUDGET_MS, f"{name}: {elapsed_ms:.1f} ms\n{plan}"


@pytest.mark.parametrize("name", PAGED_QUERIES)
def test_the_paged_queries_push_the_limit_into_sql(name, two_tenants):
    """``LIMIT`` ба SQL мерасад — саҳифа дар Python бурида НАМЕШАВАД.

    Ин муҳофизи алоҳида лозим аст, зеро буриши Python (``list(qs)[:25]``) ҳамон
    натиҷаро медиҳад ва ҳам буҷети query (як SQL), ҳам serializer-ро қонеъ
    мекунад — вале ҳамаи 2000 сатрро аз база мекашад. Дар нақша он фавран дида
    мешавад: ``Limit``-и PostgreSQL ё ``LIMIT``-и худи SQL нест мешавад.
    """
    large, _small = two_tenants
    queryset = construction_queries(large)[name]
    sql, _params = queryset.query.sql_with_params()
    assert "LIMIT" in sql.upper(), f"{name}: дар SQL ``LIMIT`` нест — саҳифа дар Python бурида шуд"
    if connection.vendor == "postgresql":
        assert "Limit" in _explain(queryset), f"{name}: нақша гиреҳи ``Limit`` надорад"


def test_the_timeline_never_full_scans_the_history_table(two_tenants):
    """Timeline аз индекси ``(project, -occurred_at)`` меравад, на аз full scan.

    ``construction_status_history`` ҷадвали ЯГОНАИ таърихи тамоми модул аст —
    он аз ҳамаи ҷадвалҳои дигар тезтар меафзояд, ва саҳифаи «таърихи лоиҳа»
    ҳамеша 50 сатри охиринро мехоҳад. Маҳз барои ҳамин индекси таркибии
    ``(project, -occurred_at)`` эълон шудааст: он ҳам филтр ва ҳам ТАРТИБро
    медиҳад, яъне база на скан мекунад ва на sort. Агар planner ба ``Seq Scan``
    гузарад, маънои он аст, ки индекс гум шуд ё сутунҳояш ҷой иваз карданд.
    """
    large, _small = two_tenants
    plan = _explain(construction_queries(large)["timeline"])
    if connection.vendor != "postgresql":
        assert (
            "construction_status_history USING INDEX" in plan
        ), f"SQLite барои timeline индекс истифода намебарад\n{plan}"
        return
    assert (
        "Seq Scan on construction_status_history" not in plan
    ), f"timeline тамоми ҷадвали таърихро сканер мекунад\n{plan}"


def test_explain_output_is_available_for_review(two_tenants, capsys):
    """Нақшаҳо ба log-и тест мебароянд — бе ин «EXPLAIN сабз аст» маъно надорад.

    Матн бо ``capsys.disabled()`` чоп мешавад: вагарна pytest онро фурӯ мебурд
    ва «ҳисоботи нақша» танҳо номи тест мемонд, бе ягон маълумот.
    """
    large, _small = two_tenants
    queries = construction_queries(large)
    report = "\n".join(
        f"\n=== EXPLAIN [{connection.vendor}] {name} ===\n{_explain(queries[name])}"
        for name in CONSTRUCTION_QUERIES
    )
    with capsys.disabled():
        print(report)
    for name in CONSTRUCTION_QUERIES:
        assert f"{name} ===" in report
    if connection.vendor == "postgresql":
        # Ҳар ҳашт нақша бояд вақти ВОҚЕИИ иҷроро дошта бошад — вагарна
        # ``EXPLAIN`` бе ``ANALYZE`` рафтааст ва ҳисобот танҳо тахмин аст.
        assert report.count("Execution Time:") == len(CONSTRUCTION_QUERIES)


# =============================================================================
# 3b) Индексҳо: на камтар ва на бештар
# =============================================================================


@pytest.mark.parametrize("table", sorted(DECLARED_INDEX_FIELDS))
def test_hot_table_declares_exactly_the_contracted_indexes(table):
    """``Meta.indexes`` маҳз ҳамон маҷмӯаро дорад, ки қарордод талаб мекунад.

    Индекси зиёдатӣ хароҷоти ройгон нест: ҳар ``INSERT``/``UPDATE`` онро низ
    навсозӣ мекунад, ва ҳисоботи рӯзонаи 400-сатра маҳз ҳамон роҳро мегузарад.
    Бинобар ин маҷмӯа БАРОБАР санҷида мешавад, на ҳамчун зермаҷмӯа.
    """
    model = HOT_MODELS[table]
    declared = {tuple(index.fields) for index in model._meta.indexes}
    assert declared == set(DECLARED_INDEX_FIELDS[table]), (
        f"{table}: индексҳои эълоншуда {sorted(declared)}, "
        f"интизор {sorted(DECLARED_INDEX_FIELDS[table])}"
    )


@pytest.mark.parametrize("table", sorted(DECLARED_INDEX_FIELDS))
def test_every_declared_index_exists_in_the_database(table):
    """Ҳар индекси ``Meta.indexes`` ВОҚЕАН дар база ҳаст — ва бо ҳамон сутунҳо.

    Ин дарвозаи migration-drift аст: модел метавонад индексро эълон кунад, вале
    ``AddIndex`` дар migration наафтад — ва он гоҳ ҳама чиз сабз менамояд, дар
    ҳоле ки маҳсулот бе индекс кор мекунад. Тартиби сутунҳо низ санҷида мешавад:
    ``(company, project, status)`` барои филтри лоиҳа кор мекунад,
    ``(status, company, project)`` — не.
    """
    model = HOT_MODELS[table]
    definitions = _index_definitions(table)
    for index in model._meta.indexes:
        assert index.name in definitions, (
            f"{table}: индекси эълоншудаи {index.name} ({index.fields}) дар база нест — "
            "migration аз модел қафо мондааст"
        )
        actual = _index_columns(definitions[index.name])
        expected = _columns_of(model, tuple(index.fields))
        assert actual == expected, f"{table}.{index.name}: сутунҳо {actual}, интизор {expected}"


def _implicit_index_names(model) -> set[str]:
    """Номи индексҳое, ки ХУДИ Django барои ``ForeignKey``/``db_index`` месозад.

    Номҳо бо ҳамон функсияи Django ҳисоб мешаванд, ки онҳоро дар migration
    месозад (``_create_index_name``), на бо намунаи (regex) тахминӣ. Ду сабаб:

    1. намунаи ``<ҷадвал>_<сутун>_<hash>`` дар ҳолати номи ДАРОЗ вайрон мешавад
       — Django он гоҳ ҳам номи ҷадвал ва ҳам номи сутунро МЕБУРАД, ва ҳар
       санҷиши префиксӣ сатрҳои комилан қонуниро «ҳуҷҷатнашуда» эълон мекард;
    2. муқоисаи ДАҚИҚ санҷишро сахттар мекунад: индекси дастии тасодуфан
       ҳамшакл (``my_index_deadbeef``) аз намуна мегузашт, вале аз ин рӯйхат не.

    ``_like`` варианти ``varchar_pattern_ops``-и PostgreSQL аст (танҳо барои
    сутунҳои матнӣ сохта мешавад, вале иловаи он ба рӯйхат безарар аст).
    """
    editor = connection.SchemaEditorClass(connection, collect_sql=True, atomic=False)
    table = model._meta.db_table
    names: set[str] = set()
    for field in model._meta.local_fields:
        if not field.db_index or field.unique or field.primary_key:
            continue
        base = editor._create_index_name(table, [field.column], suffix="")
        names.add(base)
        names.add(f"{base}_like")
    return names


@pytest.mark.parametrize("table", sorted(DECLARED_INDEX_FIELDS))
def test_the_hot_table_has_no_undocumented_index_in_postgresql(table):
    """Дар PostgreSQL ҳар индекси ҷадвали гарм бояд ШАРҲшаванда бошад.

    Чор манбаи қонунӣ вуҷуд дорад: ``Meta.indexes``, ``Meta.constraints``
    (unique), калиди асосӣ ва индекси ХУДКОРи Django (FK/``db_index``/``unique``).
    Ҳар номи дигар маънои индекси бо даст сохташударо дорад — масалан дар
    migration-и дастӣ ё дар скрипти маъмурӣ. Чунин индекс дар модел ноаён аст:
    ҳеҷ кас намедонад, ки чаро ҳаст ва оё онро нест кардан мумкин.
    """
    if connection.vendor != "postgresql":
        # SQLite unique-ро дар худи ``CREATE TABLE`` месозад ва номи
        # ``_like``/``_key`` надорад; инвентари дақиқ он ҷо маънои муқоиса
        # надорад. Дарвозаи воқеӣ (``backend-tests-postgres``) PostgreSQL аст, ва
        # ду тести боло дар ҳарду вендор кор мекунанд.
        return
    model = HOT_MODELS[table]
    explained = (
        {index.name for index in model._meta.indexes}
        | {constraint.name for constraint in model._meta.constraints}
        | _implicit_index_names(model)
        | {f"{table}_pkey"}
    )
    unexplained = [
        name
        for name in _index_definitions(table)
        if name not in explained
        # ``<ҷадвал>_<сутун>_key`` — индекси пуштибони ``unique=True``.
        and not re.fullmatch(rf"{re.escape(table)}_[a-z0-9_]+_key", name)
    ]
    assert not unexplained, f"{table}: индекси ҲУҶҶАТНАШУДА дар база: {sorted(unexplained)}"


# =============================================================================
# 4) Изолятсия ва иҷозат дар ҳаҷм
# =============================================================================


@pytest.mark.parametrize("name", CONSTRUCTION_QUERIES)
def test_the_queries_of_one_tenant_never_return_another_tenants_rows(name, two_tenants):
    """Ҳар яке аз ҳашт пурсиш дар ҳудуди ширкати худ мемонад.

    ``dashboard`` ва ``progress_rollup`` ``values()`` бармегардонанд (бе объект),
    бинобар ин муқоиса аз рӯи ``id``-и сатр меравад — ҳамон санҷиш, вале барои
    ҳар ду шакли натиҷа.
    """
    large, small = two_tenants
    large_rows = list(construction_queries(large)[name])
    small_rows = list(construction_queries(small)[name])
    assert large_rows and small_rows

    def _keys(rows) -> set[str]:
        # Маҳз ``id`` гирифта мешавад, на ҳамаи қиматҳои сатр: майдонҳои
        # маъмулӣ (``code``, ``path``-и реша, ``depth``) дар ҳар ду ширкат
        # якхелаанд ва муқоисаи онҳо тестро БЕ САБАБ сурх мекард — дар ҳоле ки
        # савол танҳо ин аст: оё сатри ширкати бегона омад?
        return {str(row["id"]) if isinstance(row, dict) else str(row.pk) for row in rows}

    if name in ("dashboard",):
        # Ҷамъбасти ҳолат ба ҳарду ширкат ҳамон калидҳоро медиҳад; муқоисаи
        # калидӣ он ҷо маъно надорад — таносуби шумора санҷида мешавад.
        assert sum(row["total"] for row in large_rows) > sum(row["total"] for row in small_rows)
        return
    assert _keys(large_rows).isdisjoint(_keys(small_rows)), f"{name}: сатри ширкати бегона"


def test_every_row_of_the_large_tenant_carries_its_own_company(two_tenants):
    """Ҳамаи ҷадвалҳои гарм танҳо сатри ҳамон ширкатро доранд."""
    large, small = two_tenants
    for model in HOT_MODELS.values():
        companies = set(
            model.objects.for_company(large["company"]).values_list("company_id", flat=True)[:500]
        )
        assert companies == {large["company"].pk}, f"{model.__name__}: сатри ширкати бегона"
        assert small["company"].pk not in companies


def test_dashboard_summary_never_counts_the_other_tenant(two_tenants):
    """Ҷамъбасти ширкати хурд аз ҳаҷми ширкати калон вобаста нест."""
    large, small = two_tenants
    small_payload = dashboard_summary(small)
    project_tasks = (
        ConstructionTask.objects.for_company(small["company"])
        .filter(project=small["project"], archived_at__isnull=True)
        .count()
    )
    assert sum(small_payload["tasks"].values()) == project_tasks
    assert project_tasks < sum(dashboard_summary(large)["tasks"].values())


def test_progress_rollup_never_mixes_tenants(two_tenants):
    """Гиреҳҳои ҷамъбаст ҳамаашон ба лоиҳаи ҳамон ширкат тааллуқ доранд."""
    large, small = two_tenants
    small_report = rollup.project_progress_report(small["project"])
    node_ids = {node["id"] for node in small_report["nodes"]}
    own_ids = set(
        WorkBreakdownNode.objects.for_company(small["company"])
        .filter(project=small["project"])
        .values_list("id", flat=True)
    )
    assert node_ids <= {str(value) for value in own_ids}
    large_ids = {
        str(value)
        for value in WorkBreakdownNode.objects.for_company(large["company"]).values_list(
            "id", flat=True
        )
    }
    assert node_ids.isdisjoint(large_ids)


@pytest.mark.parametrize("url", (TASKS_URL, DEFECTS_URL, DOCUMENTS_URL))
def test_the_list_endpoint_never_leaks_the_other_tenant(url, two_tenants, tenant_clients):
    """``GET``-и ширкати хурд ҳеҷ сатри ширкати калонро намебинад."""
    large_client, small_client = tenant_clients
    large_ids = _ids(large_client.get(url, {"page_size": 100}))
    small_ids = _ids(small_client.get(url, {"page_size": 100}))
    assert large_ids and small_ids
    assert large_ids.isdisjoint(small_ids)


@pytest.mark.parametrize("url", (TASKS_URL, DEFECTS_URL, DOCUMENTS_URL))
def test_a_cross_tenant_detail_read_is_a_404_not_a_403(url, two_tenants, tenant_clients):
    """Объекти ширкати бегона 404 медиҳад — 403 худи мавҷудиятро тасдиқ мекард."""
    large_client, small_client = tenant_clients
    stranger_id = next(iter(_ids(large_client.get(url, {"page_size": 5}))))
    response = small_client.get(f"{url}{stranger_id}/")
    assert response.status_code == 404


@pytest.mark.parametrize("url", (TASKS_URL, DEFECTS_URL, DOCUMENTS_URL))
def test_a_member_without_the_view_permission_is_refused(url, two_tenants, make_user, auth_client):
    """Корбари бе ``construction.view`` ҳатто дар dataset-и калон ҳеҷ чиз намебинад.

    Гейт бо роли ВОҚЕИИ система санҷида мешавад (``sales_agent`` иҷозати
    сохтмон надорад), на бо иҷозати дастӣ хомӯшкардашуда: агар касе рӯзе
    ``construction.view``-ро ба ин рол илова кунад, тест фавран сурх мешавад ва
    он қарор дидаву дониста мешавад, на тасодуфӣ.
    """
    large, _small = two_tenants
    outsider = make_user(email=f"perf-con-outsider-{url.strip('/').replace('/', '-')}@example.com")
    _member(large["company"], outsider, "sales_agent")
    response = auth_client(outsider, large["company"]).get(url)
    assert response.status_code == 403


def test_a_viewer_role_can_read_the_lists_without_write_permissions(
    two_tenants, make_user, auth_client
):
    """Пудратчӣ (``contractor``) рӯйхатро мебинад, вале навишта наметавонад.

    Ин тарафи ДУЮМИ ҳамон гейт аст: тести танҳо-рад метавонад бо иҷозати
    аз ҳад сахт сабз бошад ва дастрасии қонуниро хомӯшона бишканад.
    """
    large, _small = two_tenants
    viewer = make_user(email="perf-con-viewer@example.com")
    _member(large["company"], viewer, "contractor")
    client = auth_client(viewer, large["company"])

    assert client.get(TASKS_URL).status_code == 200
    assert client.get(DEFECTS_URL).status_code == 200
    # ``construction.manage`` надорад — сохтани вазифа рад мешавад.
    assert client.post(TASKS_URL, {"title": "x"}, format="json").status_code == 403


def test_the_confidential_documents_are_filtered_out_for_a_viewer(
    two_tenants, make_user, auth_client
):
    """Реестр барои корбари камиҷозат КӮТОҲтар мешавад — ва арзиши он намеафзояд.

    ``restrict_visible`` сатрҳои болои сатҳи иҷозатро ХОРИҶ мекунад (ниг.
    ``services_document``). Ин тест ду чизро якҷоя мебандад: филтр воқеан кор
    мекунад ва он ҳеҷ query-и иловагӣ намеорад.
    """
    large, _small = two_tenants
    viewer = make_user(email="perf-con-doc-viewer@example.com")
    _member(large["company"], viewer, "contractor")
    client = auth_client(viewer, large["company"])
    client.get(DOCUMENTS_URL)  # гармкунӣ

    with CaptureQueriesContext(connection) as captured_viewer:
        viewer_response = client.get(DOCUMENTS_URL, {"page_size": 100})
    owner_client = auth_client(large["owner"], large["company"])
    owner_client.get(DOCUMENTS_URL)  # гармкунӣ
    with CaptureQueriesContext(connection) as captured_owner:
        owner_response = owner_client.get(DOCUMENTS_URL, {"page_size": 100})

    assert viewer_response.status_code == owner_response.status_code == 200
    assert viewer_response.json()["count"] < owner_response.json()["count"]
    assert large["counts"]["documents_confidential"] > 0, "dataset бояд ҳуҷҷати махфӣ дошта бошад"
    assert len(captured_viewer) == len(captured_owner)
