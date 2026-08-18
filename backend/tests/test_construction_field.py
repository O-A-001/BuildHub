"""Phase 15 «BuildHub Field» — идемпотентӣ, филтрҳои саҳроӣ ва пайванди нуқс.

*** ЧАРО ФАЙЛИ ҶУДОГОНА ***

Тестҳои домени 5.3–5.7 аллакай мавҷуданд ва ҳар яке қоидаи домени ХУДРО
мебанданд. Ин файл сарҳади НАВРО месанҷад, ки ба ҳамаи он панҷ оила ЯКХЕЛА
дахл дорад: навбати офлайни телефон. Ҷудо нигоҳ доштани он ду фоида дорад —
ҳар кафолати Phase 15 дар як ҷо дида мешавад ва тағйири он ба файлҳои
доменӣ, ки агентҳои дигар низ мехонанд, даст намерасонад.

*** ЧАРО РОҲҲО БО ``reverse`` ГИРИФТА МЕШАВАНД ***

Ҳамон қоидаи ``tests/test_construction_tasks.py``: URLconf-и маҳаллӣ роҳҳои
сунъиро месанҷид ва endpoint-и 500-диҳандаро дар паҳлӯи тести сабз нигоҳ
медошт. Ин ҷо ҳама аз ``ROOT_URLCONF``-и ВОҚЕӢ меояд.

*** ЧАРО ТАКРОР БОЯД ҲАМОН ҶАВОБРО ДИҲАД, НА ХАТОРО ***

Дар сайт интернет ноустувор аст: телефон дархостро мефиристад, ҷавобро
намегирад ва онро аз навбат ТАКРОР мефиристад. Бе ``@idempotent`` дархости
дуюм ё сатри дуюм месохт (нуқси такрорӣ, эълони такрории пешрафт), ё
``stale_version`` (409) медод — яъне корбар барои дубора пахш кардани тугма
хатои сунъӣ мегирифт ва кори воқеан иҷрошударо «нашуда» мешумурд.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.common.models import IdempotencyRecord
from apps.construction import services_defect, services_inspection, services_task
from apps.construction.models import (
    ConstructionLocation,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
from apps.construction.models_defect import ConstructionDefect
from apps.construction.models_inspection import Inspection, InspectionStatus
from apps.construction.models_progress import ProgressUpdate
from apps.construction.models_task import (
    ConstructionTask,
    ConstructionTaskAttachment,
    ConstructionTaskChecklistItem,
    ConstructionTaskComment,
)
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

S = ConstructionTask.Status

TASKS_URL = reverse("construction-task-list")
DAILY_URL = reverse("construction-daily-report-list")
PROGRESS_URL = reverse("construction-progress-update-list")
INSPECTIONS_URL = reverse("construction-inspection-list")
DEFECTS_URL = reverse("construction-defect-list")

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"F{_SEQ['n']:04d}"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _route(basename: str, action: str, **kwargs) -> str:
    return reverse(f"{basename}-{action}", kwargs=kwargs)


def _member(company, user, role="engineer") -> Membership:
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company) -> Project:
    tag = _tag()
    return Project.objects.create(company=company, name=tag, code=tag)


def _location(company, project) -> ConstructionLocation:
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.PROJECT,
        label="Тамоми объект",
    )


def _node(company, project) -> WorkBreakdownNode:
    tag = _tag()
    return WorkBreakdownNode.objects.create(
        company=company, project=project, code=tag, name=tag, weight=Decimal("1")
    )


def _task(company, project, **extra) -> ConstructionTask:
    extra.setdefault("title", "Бетонрезии таҳкурсӣ")
    return ConstructionTask.objects.create(company=company, project=project, **extra)


def _force_status(task: ConstructionTask, status: str) -> ConstructionTask:
    """Ҳолатро БЕВОСИТА мегузорад — setup набояд ба матритса такя кунад."""
    ConstructionTask.objects.filter(pk=task.pk).update(status=status)
    task.refresh_from_db()
    return task


def _template(company, actor):
    """Шаблони бо банд — ``start`` санҷиши БЕ банд-ро рад мекунад."""
    tag = _tag()
    return services_inspection.create_template(
        company=company,
        actor=actor,
        data={"code": tag, "name": tag, "inspection_type": "structural", "is_active": True},
        items=[{"code": "A1", "title": "Армабандӣ", "is_critical": True, "sort_order": 1}],
    )


def _inspection(company, project, actor, *, template=None, **extra) -> Inspection:
    return services_inspection.create_inspection(
        company=company,
        actor=actor,
        project=project,
        template=template,
        title=extra.pop("title", "Санҷиши блоки A"),
        inspection_type=extra.pop("inspection_type", "structural"),
        **extra,
    )


def _scheduled_inspection(company, project, actor, *, when=None, template=None) -> Inspection:
    inspection = _inspection(company, project, actor, template=template)
    return services_inspection.schedule_inspection(
        inspection=inspection,
        actor=actor,
        scheduled_at=when or (timezone.now() + dt.timedelta(days=1)),
        inspector=actor,
        expected_version=inspection.row_version,
    )


def _error(response) -> dict:
    return response.json()["error"]


def _rows(response) -> list[dict]:
    body = response.json()
    if isinstance(body, dict) and "results" in body:
        return list(body["results"])
    return list(body)


def _ids(response) -> set[str]:
    return {str(row["id"]) for row in _rows(response)}


@pytest.fixture
def world(make_company):
    """Ширкат + соҳиб (иҷозати пурра) + лоиҳа + ҷойгиршавӣ."""
    company, owner, _membership = make_company("Acme LLC", slug=f"acme-{_tag().lower()}")
    project = _project(company)
    return company, owner, project


# =============================================================================
# 1. Идемпотентӣ — вазифа
# =============================================================================
def test_task_transition_replay_returns_the_same_response(world, auth_client):
    """Ҳамон калид → ҳамон ҷавоб ва ЯК сатри таърих, на ду."""
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)
    body = {"to_status": S.PLANNED, "expected_version": task.row_version}
    url = _route("construction-task", "transition", pk=str(task.pk))

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="task-1")
    second = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="task-1")

    assert first.status_code == 200, first.json()
    # Бе идемпотентӣ дархости дуюм `stale_version` (409) медод: version-и
    # аввал аллакай сарф шудааст.
    assert second.status_code == 200, second.json()
    assert second.json() == first.json()
    history = ConstructionStatusHistory.objects.filter(
        entity_type=services_task.ENTITY, entity_id=task.pk, to_status=S.PLANNED
    )
    assert history.count() == 1


def test_task_same_key_with_different_body_conflicts(world, auth_client):
    """Ҳамон калид + бадани ДИГАР → 409, на навишти дуюми хомӯшона."""
    company, owner, project = world
    client = auth_client(owner, company)
    task = _force_status(_task(company, project), S.READY)
    url = _route("construction-task", "transition", pk=str(task.pk))
    version = task.row_version

    ok = client.post(
        url,
        {"to_status": S.IN_PROGRESS, "expected_version": version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="task-2",
    )
    assert ok.status_code == 200, ok.json()

    clash = client.post(
        url,
        {"to_status": S.BLOCKED, "expected_version": version, "reason": "борон"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="task-2",
    )

    assert clash.status_code == 409, clash.json()
    assert _error(clash)["code"] == "idempotency_key_conflict"
    task.refresh_from_db()
    assert task.status == S.IN_PROGRESS


def test_task_mutation_without_a_key_still_works(world, auth_client):
    """``required=False``: мизоҷи кӯҳна бе сарлавҳа намешиканад."""
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)

    resp = client.post(
        _route("construction-task", "transition", pk=str(task.pk)),
        {"to_status": S.PLANNED, "expected_version": task.row_version},
        format="json",
    )

    assert resp.status_code == 200, resp.json()


def test_task_key_is_shared_by_the_whole_family(world, auth_client):
    """ЯК scope барои оила: ҳамон калид дар роҳи дигар ду навишт намесозад."""
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)

    ok = client.post(
        _route("construction-task", "transition", pk=str(task.pk)),
        {"to_status": S.PLANNED, "expected_version": task.row_version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="task-family",
    )
    assert ok.status_code == 200, ok.json()

    task.refresh_from_db()
    clash = client.post(
        _route("construction-task", "assign", pk=str(task.pk)),
        {"expected_version": task.row_version, "responsible_user": str(owner.id)},
        format="json",
        HTTP_IDEMPOTENCY_KEY="task-family",
    )

    assert clash.status_code == 409, clash.json()
    assert _error(clash)["code"] == "idempotency_key_conflict"
    task.refresh_from_db()
    assert task.responsible_user_id is None


# =============================================================================
# 1b. Идемпотентӣ — навиштҳое, ки то аудити Phase 18 БЕ декоратор монда буданд
# =============================================================================
#
# Аудит нишон дод: аз 10 навишти ``views_task.py`` танҳо 4-тоаш
# ``@idempotent`` дошт. Тестҳои зерин ҳар шаш роҳи кушодамондаро мебанданд.
# Онҳо ҚАСДАН шумораи САТРҲО-ро (на танҳо коди ҷавобро) месанҷанд: ҷавоби
# 201-и такрорӣ ҳам «дуруст» менамояд, вале сатри дуюм дар лента мемонад.


def test_task_comment_replay_creates_one_row(world, auth_client):
    """БАДТАРИН ҳолати аудит: шарҳ ``expected_version`` НАДОРАД.

    Яъне ин ягона mutation-и оила буд, ки НА қулфи optimistic ва НА идемпотентӣ
    дошт — ду дархости пайдарпай бо ҳамон калид ду сатри шарҳ месохтанд ва
    прораб як эзоҳро ду бор медид.
    """
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)
    url = _route("construction-task", "comments", pk=str(task.pk))
    body = {"body": "Бетон рехта шуд, қолиб дар ҷояш."}

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="comment-1")
    second = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="comment-1")

    assert first.status_code == 201, first.json()
    assert second.status_code == 201, second.json()
    assert second.json() == first.json()
    assert ConstructionTaskComment.objects.filter(task=task).count() == 1
    assert IdempotencyRecord.objects.filter(company=company, key="comment-1").count() == 1


def test_task_comment_read_is_not_captured_by_the_key(world, auth_client):
    """``GET`` бо ҳамон калид на сабт месозад, на ҷавоби кӯҳнаро кэш мекунад.

    ``comments`` як роҳ бо ДУ метод аст. Навбати офлайн калиди худро дар ҳар
    дархост мегузорад; агар ``@idempotent`` хониш-ро низ мегирифт, рӯйхати
    шарҳҳо то 24 соат ях мекард ва шарҳи нав дар экран ПАЙДО НАМЕШУД.
    """
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)
    url = _route("construction-task", "comments", pk=str(task.pk))

    empty = client.get(url, HTTP_IDEMPOTENCY_KEY="comment-read")
    assert empty.status_code == 200, empty.json()
    assert _rows(empty) == []
    assert IdempotencyRecord.objects.filter(key="comment-read").count() == 0

    client.post(url, {"body": "Эзоҳи нав"}, format="json")
    again = client.get(url, HTTP_IDEMPOTENCY_KEY="comment-read")

    # Ҷавоби кэшшуда ин ҷо холӣ мемонд — яъне шарҳ «гум» мешуд.
    assert len(_rows(again)) == 1


def test_task_partial_update_replay_returns_the_same_response(world, auth_client):
    """Такрори ``PATCH`` бояд replay бошад, на ``stale_version``.

    Ин камбудӣ аз ҳама зиёд ба чашми корбар мезад: навишти якум
    ``row_version``-ро сарф мекунад, пас такрори ДАҚИҚАН ҳамон дархост 409
    мегирифт ва ``task-detail-view.tsx`` banner-и хатарро бо талаби
    Reload/Discard нишон медод — барои коре, ки аллакай сабт шуда буд.
    """
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)
    url = reverse("construction-task-detail", kwargs={"pk": str(task.pk)})
    body = {"expected_version": task.row_version, "progress_percent": "40.00"}

    first = client.patch(url, body, format="json", HTTP_IDEMPOTENCY_KEY="patch-1")
    second = client.patch(url, body, format="json", HTTP_IDEMPOTENCY_KEY="patch-1")

    assert first.status_code == 200, first.json()
    assert second.status_code == 200, second.json()
    assert second.json() == first.json()
    task.refresh_from_db()
    # Як навишт, на ду: ``row_version`` ЯК қадам пеш рафт.
    assert task.row_version == first.json()["row_version"]
    assert task.progress_percent == Decimal("40.00")


def test_task_checklist_add_replay_creates_one_item(world, auth_client):
    """Такрори ``POST /checklist/`` банди ДУЮМ намесозад."""
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)
    url = _route("construction-task", "checklist", pk=str(task.pk))
    body = {"expected_version": task.row_version, "text": "Армабандиро санҷед"}

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="check-1")
    second = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="check-1")

    assert first.status_code == 201, first.json()
    assert second.status_code == 201, second.json()
    assert second.json() == first.json()
    assert ConstructionTaskChecklistItem.objects.filter(task=task).count() == 1


def test_task_attachment_request_replay_creates_one_row(world, auth_client):
    """Такрори оғози боркунӣ сатри ятими дуюм ва ``FileObject``-и дуюм намесозад."""
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)
    url = _route("construction-task", "attachments", pk=str(task.pk))
    body = {"kind": "photo", "filename": "armatura.jpg", "content_type": "image/jpeg", "size": 2048}

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="upload-1")
    second = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="upload-1")

    assert first.status_code == 201, first.json()
    assert second.status_code == 201, second.json()
    # Ҳамон замима ва ҳамон presign — на боркунии дуюми ним-корӣ.
    assert second.json()["attachment"]["id"] == first.json()["attachment"]["id"]
    assert ConstructionTaskAttachment.objects.filter(task=task).count() == 1


def test_task_archive_replay_returns_the_same_response(world, auth_client):
    """Такрори ``archive`` ҳамон ҷавобро медиҳад, на ``stale_version``."""
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)
    url = _route("construction-task", "archive", pk=str(task.pk))
    body = {"expected_version": task.row_version, "reason": "Лоиҳа бекор шуд"}

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="archive-1")
    second = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="archive-1")

    assert first.status_code == 200, first.json()
    assert second.status_code == 200, second.json()
    assert second.json() == first.json()


def test_task_restore_replay_returns_the_same_response(world, auth_client):
    """Такрори ``restore`` низ — ҳамон роҳ, ҳамон кафолат."""
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)
    archived = client.post(
        _route("construction-task", "archive", pk=str(task.pk)),
        {"expected_version": task.row_version},
        format="json",
    )
    assert archived.status_code == 200, archived.json()

    task.refresh_from_db()
    url = _route("construction-task", "restore", pk=str(task.pk))
    body = {"expected_version": task.row_version}

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="restore-1")
    second = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="restore-1")

    assert first.status_code == 200, first.json()
    assert second.status_code == 200, second.json()
    assert second.json() == first.json()


def test_task_create_replay_creates_one_task(world, auth_client):
    """Такрори сохтани вазифа вазифаи ДУЮМ намесозад."""
    company, owner, project = world
    client = auth_client(owner, company)
    body = {"project": str(project.id), "title": "Бетонрезии панели 12"}

    first = client.post(TASKS_URL, body, format="json", HTTP_IDEMPOTENCY_KEY="create-1")
    second = client.post(TASKS_URL, body, format="json", HTTP_IDEMPOTENCY_KEY="create-1")

    assert first.status_code == 201, first.json()
    assert second.status_code == 201, second.json()
    assert second.json()["id"] == first.json()["id"]
    assert ConstructionTask.objects.filter(project=project, title=body["title"]).count() == 1


def test_task_writes_without_a_key_still_work(world, auth_client):
    """``required=False`` барои навиштҳои НАВ низ — мизоҷи кӯҳна намешиканад."""
    company, owner, project = world
    client = auth_client(owner, company)
    task = _task(company, project)

    comment = client.post(
        _route("construction-task", "comments", pk=str(task.pk)),
        {"body": "Бе сарлавҳа"},
        format="json",
    )
    assert comment.status_code == 201, comment.json()

    patched = client.patch(
        reverse("construction-task-detail", kwargs={"pk": str(task.pk)}),
        {"expected_version": task.row_version, "progress_percent": "10.00"},
        format="json",
    )
    assert patched.status_code == 200, patched.json()


# =============================================================================
# 2. Идемпотентӣ — ҳисоботи рӯзона, пешрафт, санҷиш, нуқс
# =============================================================================
def test_daily_report_submit_replay_returns_the_same_response(world, auth_client):
    """Супоридани такрорӣ ҳамон ҷавобро медиҳад, на ``stale_version``."""
    company, owner, project = world
    client = auth_client(owner, company)
    created = client.post(
        DAILY_URL,
        {
            "project": str(project.id),
            "report_date": (timezone.localdate() - dt.timedelta(days=1)).isoformat(),
            "shift": "day",
            "worker_count": 8,
        },
        format="json",
    )
    assert created.status_code == 201, created.json()
    report = created.json()
    url = _route("construction-daily-report", "submit", pk=report["id"])
    body = {"expected_version": report["row_version"]}

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="daily-1")
    second = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="daily-1")

    assert first.status_code == 200, first.json()
    assert second.status_code == 200, second.json()
    assert second.json() == first.json()

    clash = client.post(
        url,
        {"expected_version": report["row_version"], "reason": "матни дигар"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="daily-1",
    )
    assert clash.status_code == 409, clash.json()
    assert _error(clash)["code"] == "idempotency_key_conflict"


def test_progress_update_create_replay_creates_one_row(world, auth_client):
    """Такрори ``create`` сатри ДУЮМИ пешрафтро намесозад."""
    company, owner, project = world
    client = auth_client(owner, company)
    node = _node(company, project)
    body = {"wbs_node": str(node.id), "method": "percent", "percent": "10.00"}

    first = client.post(PROGRESS_URL, body, format="json", HTTP_IDEMPOTENCY_KEY="progress-1")
    second = client.post(PROGRESS_URL, body, format="json", HTTP_IDEMPOTENCY_KEY="progress-1")

    assert first.status_code == 201, first.json()
    assert second.status_code == 201, second.json()
    assert second.json() == first.json()
    assert ProgressUpdate.objects.filter(wbs_node=node).count() == 1


def test_progress_update_same_key_with_different_body_conflicts(world, auth_client):
    """Ҳамон калид бо фоизи ДИГАР → 409, на ду эълони зидди ҳам."""
    company, owner, project = world
    client = auth_client(owner, company)
    node = _node(company, project)

    ok = client.post(
        PROGRESS_URL,
        {"wbs_node": str(node.id), "method": "percent", "percent": "10.00"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="progress-2",
    )
    assert ok.status_code == 201, ok.json()

    clash = client.post(
        PROGRESS_URL,
        {"wbs_node": str(node.id), "method": "percent", "percent": "80.00"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="progress-2",
    )

    assert clash.status_code == 409, clash.json()
    assert _error(clash)["code"] == "idempotency_key_conflict"
    assert ProgressUpdate.objects.filter(wbs_node=node).count() == 1


def test_inspection_start_replay_returns_the_same_response(world, auth_client):
    """``start``-и такрорӣ ҳамон санҷишро медиҳад ва ЯК сатри таърих месозад.

    Ин ҷо ``jsonable`` низ санҷида мешавад: бе он ``@idempotent`` ҳангоми
    навишти ``response_body`` бо ``UUID``-и хом 500 медод.
    """
    company, owner, project = world
    client = auth_client(owner, company)
    template = _template(company, owner)
    inspection = _scheduled_inspection(company, project, owner, template=template)
    url = _route("construction-inspection", "start", pk=str(inspection.pk))
    body = {"expected_version": inspection.row_version}

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="insp-1")
    second = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY="insp-1")

    assert first.status_code == 200, first.json()
    assert second.status_code == 200, second.json()
    assert second.json() == first.json()
    # ``safe_json``-и аудит калиди воқеии ``code``-и шаблонро ба ``***`` табдил
    # медод — ниг. ``apps/construction/api_json.py``. Ҷавоб бояд ТОЗА бошад.
    assert first.json()["template_snapshot"]["code"] == template.code
    history = ConstructionStatusHistory.objects.filter(
        entity_type=services_inspection.ENTITY_INSPECTION,
        entity_id=inspection.pk,
        to_status=InspectionStatus.IN_PROGRESS,
    )
    assert history.count() == 1


def test_inspection_same_key_with_different_body_conflicts(world, auth_client):
    """Ҳамон калид бо ``expected_version``-и дигар → 409."""
    company, owner, project = world
    client = auth_client(owner, company)
    inspection = _scheduled_inspection(company, project, owner, template=_template(company, owner))
    url = _route("construction-inspection", "start", pk=str(inspection.pk))

    ok = client.post(
        url,
        {"expected_version": inspection.row_version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="insp-2",
    )
    assert ok.status_code == 200, ok.json()

    clash = client.post(
        url,
        {"expected_version": inspection.row_version + 1},
        format="json",
        HTTP_IDEMPOTENCY_KEY="insp-2",
    )

    assert clash.status_code == 409, clash.json()
    assert _error(clash)["code"] == "idempotency_key_conflict"


def test_defect_create_replay_creates_one_defect(world, auth_client):
    """Такрори сохтани нуқс нуқси ДУЮМ намесозад (рамзи чопшуда ҳам як аст)."""
    company, owner, project = world
    client = auth_client(owner, company)
    location = _location(company, project)
    body = {
        "project": str(project.id),
        "location": str(location.id),
        "title": "Тарқиши девор",
    }

    first = client.post(DEFECTS_URL, body, format="json", HTTP_IDEMPOTENCY_KEY="defect-1")
    second = client.post(DEFECTS_URL, body, format="json", HTTP_IDEMPOTENCY_KEY="defect-1")

    assert first.status_code == 201, first.json()
    assert second.status_code == 201, second.json()
    assert second.json() == first.json()
    assert second.json()["short_code"] == first.json()["short_code"]
    assert ConstructionDefect.objects.filter(project=project).count() == 1


def test_defect_create_same_key_with_different_body_conflicts(world, auth_client):
    """Ҳамон калид бо сарлавҳаи дигар → 409, на ду нуқс."""
    company, owner, project = world
    client = auth_client(owner, company)
    location = _location(company, project)

    ok = client.post(
        DEFECTS_URL,
        {"project": str(project.id), "location": str(location.id), "title": "Тарқиш"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="defect-2",
    )
    assert ok.status_code == 201, ok.json()

    clash = client.post(
        DEFECTS_URL,
        {"project": str(project.id), "location": str(location.id), "title": "Дигар"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="defect-2",
    )

    assert clash.status_code == 409, clash.json()
    assert _error(clash)["code"] == "idempotency_key_conflict"
    assert ConstructionDefect.objects.filter(project=project).count() == 1


def test_defect_create_without_a_key_still_works(world, auth_client):
    """``required=False`` барои ``create`` низ — мизоҷи кӯҳна намешиканад."""
    company, owner, project = world
    client = auth_client(owner, company)
    location = _location(company, project)

    resp = client.post(
        DEFECTS_URL,
        {"project": str(project.id), "location": str(location.id), "title": "Тарқиш"},
        format="json",
    )

    assert resp.status_code == 201, resp.json()


# =============================================================================
# 3. Филтрҳои саҳроӣ — вазифа
# =============================================================================
def test_assigned_to_me_returns_my_tasks_and_my_brigade(world, auth_client, make_user):
    """«Аз они ман» = масъул МАН + бригадае, ки МАН дар он ҳастам."""
    company, owner, project = world
    client = auth_client(owner, company)
    other = make_user("other@example.com")
    _member(company, other)

    mine = _task(company, project, title="Масъул ман", responsible_user=owner)
    brigade = _task(company, project, title="Бригадаи ман")
    services_task.assign_task(
        task=brigade,
        expected_version=brigade.row_version,
        actor=owner,
        assignees=[owner],
        set_responsible=False,
    )
    foreign = _task(company, project, title="Кори каси дигар", responsible_user=other)

    resp = client.get(TASKS_URL, {"assigned_to_me": "true"})

    assert resp.status_code == 200, resp.json()
    assert _ids(resp) == {str(mine.pk), str(brigade.pk)}
    assert str(foreign.pk) not in _ids(resp)


def test_assignee_filter_matches_the_brigade_row(world, auth_client, make_user):
    """``?assignee=<id>`` бригадаи корманди мушаххасро медиҳад."""
    company, owner, project = world
    client = auth_client(owner, company)
    worker = make_user("worker@example.com")
    _member(company, worker)
    task = _task(company, project, title="Бригадаи корманд")
    services_task.assign_task(
        task=task,
        expected_version=task.row_version,
        actor=owner,
        assignees=[worker],
        set_responsible=False,
    )
    _task(company, project, title="Бе бригада")

    resp = client.get(TASKS_URL, {"assignee": str(worker.id)})

    assert resp.status_code == 200, resp.json()
    assert _ids(resp) == {str(task.pk)}


def test_assigned_to_me_never_crosses_the_tenant(world, auth_client, make_company):
    """Филтр ҷудокунии tenant-ро суст намекунад: сатри ширкати дигар намеояд."""
    company, owner, project = world
    other_company, other_owner, _ = make_company("Beta", slug=f"beta-{_tag().lower()}")
    other_project = _project(other_company)
    _task(other_company, other_project, title="Кори бегона", responsible_user=other_owner)
    mine = _task(company, project, title="Кори ман", responsible_user=owner)

    resp = auth_client(owner, company).get(TASKS_URL, {"assigned_to_me": "true"})

    assert resp.status_code == 200, resp.json()
    assert _ids(resp) == {str(mine.pk)}


def test_overdue_filter_skips_finished_work(world, auth_client):
    """Вазифаи ``completed`` бо мӯҳлати гузашта «дер монда» НЕСТ."""
    company, owner, project = world
    client = auth_client(owner, company)
    yesterday = timezone.localdate() - dt.timedelta(days=1)
    late = _task(company, project, title="Дер монд", planned_end_date=yesterday)
    _force_status(late, S.IN_PROGRESS)
    done = _task(company, project, title="Тамом шуд", planned_end_date=yesterday)
    _force_status(done, S.COMPLETED)
    _task(company, project, title="Мӯҳлат надорад")

    resp = client.get(TASKS_URL, {"overdue": "true"})

    assert resp.status_code == 200, resp.json()
    assert _ids(resp) == {str(late.pk)}


def test_planned_end_date_window_filters_both_edges(world, auth_client):
    """``planned_end_date__gte``/``__lte`` тирезаи «ҳафтаи ман»-ро медиҳанд."""
    company, owner, project = world
    client = auth_client(owner, company)
    today = timezone.localdate()
    inside = _task(company, project, title="Дарун", planned_end_date=today)
    _task(company, project, title="Пеш", planned_end_date=today - dt.timedelta(days=5))
    _task(company, project, title="Баъд", planned_end_date=today + dt.timedelta(days=5))

    resp = client.get(
        TASKS_URL,
        {
            "planned_end_date__gte": (today - dt.timedelta(days=1)).isoformat(),
            "planned_end_date__lte": (today + dt.timedelta(days=1)).isoformat(),
        },
    )

    assert resp.status_code == 200, resp.json()
    assert _ids(resp) == {str(inside.pk)}


def test_status_in_accepts_a_csv_list(world, auth_client):
    """``?status_in=ready,in_progress`` — як дархост ба ҷои ду."""
    company, owner, project = world
    client = auth_client(owner, company)
    ready = _force_status(_task(company, project, title="Тайёр"), S.READY)
    running = _force_status(_task(company, project, title="Дар ҷараён"), S.IN_PROGRESS)
    _force_status(_task(company, project, title="Лоиҳа"), S.DRAFT)

    resp = client.get(TASKS_URL, {"status_in": "ready,in_progress"})

    assert resp.status_code == 200, resp.json()
    assert _ids(resp) == {str(ready.pk), str(running.pk)}


# =============================================================================
# 4. Филтрҳои саҳроӣ — санҷиш, ҳисобот, пешрафт
# =============================================================================
def test_inspection_scheduled_window_finds_todays_work(world, auth_client):
    """«Санҷишҳои имрӯза» — тирезаи ``scheduled_at``."""
    company, owner, project = world
    client = auth_client(owner, company)
    now = timezone.now()
    today = _scheduled_inspection(company, project, owner, when=now + dt.timedelta(hours=2))
    _scheduled_inspection(company, project, owner, when=now + dt.timedelta(days=5))

    resp = client.get(
        INSPECTIONS_URL,
        {
            "scheduled_at__gte": (now - dt.timedelta(hours=1)).isoformat(),
            "scheduled_at__lte": (now + dt.timedelta(hours=12)).isoformat(),
        },
    )

    assert resp.status_code == 200, resp.json()
    assert _ids(resp) == {str(today.pk)}


def test_daily_report_date_window(world, auth_client):
    """``report_date__gte``/``__lte`` — ҳафтаи ҷории объект."""
    company, owner, project = world
    client = auth_client(owner, company)
    today = timezone.localdate()
    for offset in (0, -10):
        client.post(
            DAILY_URL,
            {
                "project": str(project.id),
                "report_date": (today + dt.timedelta(days=offset)).isoformat(),
                "shift": "day",
                "worker_count": 5,
            },
            format="json",
        )

    resp = client.get(
        DAILY_URL,
        {
            "report_date__gte": (today - dt.timedelta(days=2)).isoformat(),
            "report_date__lte": today.isoformat(),
        },
    )

    assert resp.status_code == 200, resp.json()
    rows = _rows(resp)
    assert len(rows) == 1
    assert rows[0]["report_date"] == today.isoformat()


def test_progress_filters_by_author_and_date(world, auth_client, make_user):
    """Пешрафт: филтри муаллиф + тирезаи ``reported_at``."""
    company, owner, project = world
    client = auth_client(owner, company)
    other = make_user("reporter@example.com")
    _member(company, other)
    node = _node(company, project)
    mine = ProgressUpdate.objects.create(
        company=company,
        project=project,
        wbs_node=node,
        percent=Decimal("10.00"),
        reported_by=owner,
        reported_at=timezone.now(),
    )
    ProgressUpdate.objects.create(
        company=company,
        project=project,
        wbs_node=node,
        percent=Decimal("20.00"),
        reported_by=other,
        reported_at=timezone.now(),
    )

    by_author = client.get(PROGRESS_URL, {"reported_by": str(owner.id)})
    assert by_author.status_code == 200, by_author.json()
    assert _ids(by_author) == {str(mine.pk)}

    window = client.get(
        PROGRESS_URL,
        {"reported_at__gte": (timezone.now() + dt.timedelta(days=1)).isoformat()},
    )
    assert window.status_code == 200, window.json()
    assert _rows(window) == []


@pytest.mark.parametrize(
    ("url", "params"),
    [
        (TASKS_URL, {"overdue": "maybe"}),
        (TASKS_URL, {"assigned_to_me": "ture"}),
        (TASKS_URL, {"planned_end_date__gte": "not-a-date"}),
        (TASKS_URL, {"status": "in_progres"}),
        (TASKS_URL, {"status_in": "ready,in_progres"}),
        (TASKS_URL, {"assignee": "not-a-uuid"}),
        (INSPECTIONS_URL, {"status_in": "draft,schedulled"}),
        (DAILY_URL, {"status_in": "draft,submited"}),
        (PROGRESS_URL, {"status_in": "draft,aproved"}),
        (INSPECTIONS_URL, {"scheduled_at__lte": "today"}),
        (DAILY_URL, {"report_date__gte": "yesterday"}),
        (PROGRESS_URL, {"reported_at__gte": "now"}),
    ],
)
def test_invalid_filter_value_is_rejected(world, auth_client, url, params):
    """Қимати нодуруст 400 мегирад, на рӯйхати ХОЛӢ.

    Рӯйхати холии «200» ҷавоби ДУРӮҒ аст: корбар онро «кор нест» мехонад ва
    ҷустуҷӯро бас мекунад — ҳамон доми Phase 13/14.
    """
    company, owner, _project_row = world
    resp = auth_client(owner, company).get(url, params)

    assert resp.status_code == 400, resp.json()


# =============================================================================
# 5. Нуқс аз санҷиш
# =============================================================================
def test_defect_can_be_created_from_an_inspection(world, auth_client):
    """Экрани санҷиш нуқси ба санҷиш ПАЙВАСТА месозад, на пайванди ``null``."""
    company, owner, project = world
    client = auth_client(owner, company)
    location = _location(company, project)
    inspection = _inspection(company, project, owner)
    task = _task(company, project)

    resp = client.post(
        DEFECTS_URL,
        {
            "project": str(project.id),
            "location": str(location.id),
            "title": "Банди санҷиш нагузашт",
            "source_inspection": str(inspection.pk),
            "source_task": str(task.pk),
        },
        format="json",
    )

    assert resp.status_code == 201, resp.json()
    assert resp.json()["source_inspection"] == str(inspection.pk)
    assert resp.json()["source_task"] == str(task.pk)
    defect = ConstructionDefect.objects.get(pk=resp.json()["id"])
    assert defect.source_inspection_id == inspection.pk
    assert defect.source_task_id == task.pk


def test_defect_source_from_another_company_is_not_found(world, auth_client, make_company):
    """Манбаи ширкати дигар → 404 ``construction_wrong_tenant``, на пайванди бегона."""
    company, owner, project = world
    client = auth_client(owner, company)
    location = _location(company, project)
    other_company, other_owner, _ = make_company("Gamma", slug=f"gamma-{_tag().lower()}")
    other_inspection = _inspection(other_company, _project(other_company), other_owner)

    resp = client.post(
        DEFECTS_URL,
        {
            "project": str(project.id),
            "location": str(location.id),
            "title": "Нуқси бегона",
            "source_inspection": str(other_inspection.pk),
        },
        format="json",
    )

    assert resp.status_code == 404, resp.json()
    assert _error(resp)["code"] == "construction_wrong_tenant"
    assert not ConstructionDefect.objects.filter(project=project).exists()


# =============================================================================
# 6. Баробарии ``allowed_actions``-и санҷиш
# =============================================================================
def test_inspection_exposes_the_full_allowed_action_contract(world, auth_client):
    """Ҳар амал бо ``requires_reason`` ва ``required_permission``-и худ меояд."""
    company, owner, project = world
    client = auth_client(owner, company)
    inspection = _inspection(company, project, owner)

    resp = client.get(_route("construction-inspection", "detail", pk=str(inspection.pk)))

    assert resp.status_code == 200, resp.json()
    assert resp.json()["allowed_actions"] == [
        {
            "action": "cancel",
            "to_status": "cancelled",
            "requires_reason": True,
            "required_permission": "construction.manage",
        },
        {
            "action": "schedule",
            "to_status": "scheduled",
            "requires_reason": False,
            "required_permission": "construction.assign",
        },
    ]


def test_inspection_keeps_the_old_flat_transition_list(world, auth_client):
    """Майдони кӯҳна ``list[str]`` мемонад — мизоҷони мавҷуда намешикананд."""
    company, owner, project = world
    client = auth_client(owner, company)
    inspection = _inspection(company, project, owner)

    resp = client.get(_route("construction-inspection", "detail", pk=str(inspection.pk)))

    assert resp.status_code == 200, resp.json()
    assert resp.json()["allowed_transitions"] == ["cancelled", "scheduled"]


def test_start_and_reopen_are_distinguishable_by_action(world, auth_client):
    """``in_progress`` аз ду роҳ меояд — ва талаботи онҳо ФАРҚ мекунад."""
    company, owner, project = world
    client = auth_client(owner, company)
    inspection = _scheduled_inspection(company, project, owner)
    url = _route("construction-inspection", "detail", pk=str(inspection.pk))

    scheduled = client.get(url).json()["allowed_actions"]
    start = next(row for row in scheduled if row["to_status"] == "in_progress")
    assert start == {
        "action": "start",
        "to_status": "in_progress",
        "requires_reason": False,
        "required_permission": "construction.manage",
    }

    Inspection.objects.filter(pk=inspection.pk).update(status=InspectionStatus.PASSED)
    passed = client.get(url).json()["allowed_actions"]
    assert passed == [
        {
            "action": "reopen",
            "to_status": "in_progress",
            "requires_reason": True,
            "required_permission": "construction.approve",
        }
    ]


def test_allowed_actions_cover_every_transition_of_the_matrix():
    """Ҳар ҷуфти матритса амали худро дорад — ``action``-и холӣ намемонад.

    Бе ин санҷиш илова кардани гузариши нав ба ``TRANSITIONS`` сатри
    ``{"action": ""}``-ро ба UI мебурд ва тугма ба ҳеҷ endpoint намерасид.
    """
    for current, targets in services_inspection.TRANSITIONS.items():
        rows = services_inspection.allowed_actions_detail(current)
        assert {row["to_status"] for row in rows} == set(targets)
        assert all(row["action"] for row in rows), current


def test_defect_and_inspection_action_rows_share_one_shape():
    """Шакли сатр дар ду домен ЯК аст — мизоҷ як коди хониш менависад."""
    inspection_row = services_inspection.allowed_actions_detail(InspectionStatus.DRAFT)[0]
    defect_keys = {"action", "to_status", "requires_reason", "required_permission"}

    assert set(inspection_row) == defect_keys
    # Манбаи қарордод — ҳамон serializer-и нуқс.
    from apps.construction.serializers_defect import DefectAllowedActionSerializer

    assert set(DefectAllowedActionSerializer().get_fields()) == defect_keys
    assert services_defect.ENTITY  # ``services_defect`` воқеан ҳамин домен аст
