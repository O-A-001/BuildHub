"""Қабати service-и 8.4: қоидаҳои таъинот, иқтидор, тахассус ва sync.

*** ҲАМГИРОӢ БО ``ConstructionTaskAssignee`` (манбаъҳои ҳақиқат) ***

Барои WORKFORCE манбаи ҳақиқат — ``WorkerAssignment``; барои UI-и
construction — ҳамон ``ConstructionTaskAssignee``-и Phase 5. Пул яктарафа
аст:

* фаъолсозии таъиноти дорои ``task`` барои worker-и user-дор сатри
  ``ConstructionTaskAssignee``-ро месозад, агар сатри зинда набошад
  (идемпотентӣ — таъини дастии пешина такрор намешавад);
* ``completed``/``cancelled`` сатри мувофиқро soft-delete мекунад, вале
  танҳо агар таъиноти дигари фаъоли ҳамин worker барои ҳамин task намонда
  бошад;
* worker-и БЕ user танҳо дар workforce мемонад — construction UI танҳо бо
  user кор мекунад.

*** ИҚТИДОР (CAPACITY) ***

Ҷамъи ``allocation_percent``-и таъиноти ФАЪОЛИ worker дар давраи
ҳамдигарафтода <= 100. Таъиноти ``allocation_percent IS NULL`` (соатбайъ)
дар ҳисоб намеояд. Ҳатман дар дохили ``transaction.atomic()`` даъват шавад.

Дарвозаи ҳамзамонӣ — қулфи сатри ВОЛИДАЙНи ``WorkerProfile``
(``_lock_worker_for_capacity``), на қулфи сатрҳои таъиноти ҳамсоя. Кӯшиши
пешин маҳз сатрҳои ҳамсояро қулф мекард ва ду камбудӣ дошт:

* барои корманди БЕ таъиноти фаъол қулф ба ҲЕҶ сатр намеафтод — ду
  фаъолсозии ҳамзамони 60% ҳарду ҷамъи 0 медиданд ва натиҷа 120% мешуд;
* view пеш аз он аллакай сатри ХУДИ таъинотро қулф мекард, бинобар ин ду
  PATCH-и ҳамзамон ба ду таъиноти фаъоли як корманд ҳамдигарро мебастанд —
  deadlock-и тартиби қулф.

Дарвозаи волидайн ҳарду камбудиро якбора мебандад ва пас аз он хониши ОДДӢ
басанда аст (``READ COMMITTED``: snapshot пас аз гирифтани қулф гирифта
мешавад).

*** ТАХАССУС ***

Талаботҳои се лангар ҷамъ мешаванд: ``construction_task`` (агар task дошта
бошад), ``project`` ва ``trade``-и таъинот. Санҷиш — ҳамон
``evaluate_worker_qualifications``-и 8.2; норасоӣ 422
``assignment_qualification_missing`` бо рӯйхати пурраи камбудӣ дар details.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from django.db import models, transaction

from apps.audit import services as audit
from apps.common import exceptions as err

from .models_assignment import AssignmentStatus, TeamAssignment, WorkerAssignment
from .models_org import ContractorWorkerLink, WorkTeamMember
from .models_qualification import WorkforceQualificationRequirement
from .models_worker import WorkerProfile
from .services_org import ensure_contractor_usable
from .services_qualification import evaluate_worker_qualifications

if TYPE_CHECKING:
    import datetime as dt

#: Slug-ҳои audit.
WORKER_ASSIGNMENT_ENTITY = "worker_assignment"
TEAM_ASSIGNMENT_ENTITY = "team_assignment"

#: Матритсаи гузариши таъиноти корманд — нуқтаи ЯГОНАи ҳақиқат.
ASSIGNMENT_TRANSITIONS: dict[str, set[str]] = {
    AssignmentStatus.PLANNED: {AssignmentStatus.ACTIVE, AssignmentStatus.CANCELLED},
    AssignmentStatus.ACTIVE: {
        AssignmentStatus.PAUSED,
        AssignmentStatus.COMPLETED,
        AssignmentStatus.CANCELLED,
    },
    AssignmentStatus.PAUSED: {
        AssignmentStatus.ACTIVE,
        AssignmentStatus.COMPLETED,
        AssignmentStatus.CANCELLED,
    },
    AssignmentStatus.COMPLETED: set(),
    AssignmentStatus.CANCELLED: set(),
}

#: Матритсаи таъиноти даста — pause надорад (API танҳо activate/complete/cancel).
TEAM_ASSIGNMENT_TRANSITIONS: dict[str, set[str]] = {
    AssignmentStatus.PLANNED: {AssignmentStatus.ACTIVE, AssignmentStatus.CANCELLED},
    AssignmentStatus.ACTIVE: {AssignmentStatus.COMPLETED, AssignmentStatus.CANCELLED},
    AssignmentStatus.PAUSED: set(),
    AssignmentStatus.COMPLETED: set(),
    AssignmentStatus.CANCELLED: set(),
}

#: Ҳадди иқтидори worker дар давраи ҳамдигарафтода.
CAPACITY_LIMIT = 100

#: Ҳолатҳое, ки sync-и assignee-ро зинда нигоҳ медоранд (pause хориҷ намекунад).
_SYNC_ALIVE_STATUSES = (AssignmentStatus.ACTIVE, AssignmentStatus.PAUSED)


# =============================================================================
# Қоидаҳои атомӣ
# =============================================================================
def ensure_worker_assignable(worker: WorkerProfile) -> None:
    """Танҳо worker-и ФАЪОЛ таъинот мегирад (on_leave ҳам не) -> 422."""
    if worker.status != WorkerProfile.Status.ACTIVE:
        raise err.WorkerNotActive(details={"worker_id": str(worker.pk), "status": worker.status})


def ensure_worker_contractors_usable(worker: WorkerProfile) -> None:
    """Пудратчии worker (пайванди фаъол) бояд usable бошад.

    Дарвоза ҳамон ``ensure_contractor_usable``-и 8.3 аст — қоидаи «blocked
    таъинот намегирад» дар ЯК ҷо зиндагӣ мекунад (blocked -> 422,
    archived -> 404).
    """
    links = (
        ContractorWorkerLink.objects.for_company(worker.company)
        .filter(worker=worker, ended_at__isnull=True)
        .select_related("contractor")
        .order_by("pk")
    )
    for link in links:
        ensure_contractor_usable(link.contractor)


def ensure_targets_same_project(
    project,
    *,
    building=None,
    wbs_node=None,
    task=None,
    location=None,
) -> None:
    """Ҳамаи ҳадафҳои ихтиёрӣ бояд ба ҲАМОН лоиҳа тааллуқ дошта бошанд -> 422."""
    mismatched = [
        field
        for field, target in (
            ("building", building),
            ("wbs_node", wbs_node),
            ("task", task),
            ("location", location),
        )
        if target is not None and target.project_id != project.pk
    ]
    if mismatched:
        raise err.AssignmentInvalid(
            "Ҳадафҳои таъинот ба лоиҳаи дигар тааллуқ доранд.",
            details={
                "reason": "cross_project",
                "project_id": str(project.pk),
                "fields": mismatched,
            },
        )


def ensure_dates_valid(start_date: dt.date, end_date: dt.date | None) -> None:
    if end_date is not None and end_date < start_date:
        raise err.ValidationError(
            "Санаи анҷом аз санаи оғоз пештар буда наметавонад.",
            details={"field": "end_date"},
        )


def _lock_worker_for_capacity(worker: WorkerProfile) -> None:
    """Сатри worker-ро қулф мекунад — дарвозаи ЯГОНАи ҳисоби иқтидор.

    Чаро ``select_for_update``-и сатрҳои ҳозирӣ дар поён КИФОЯ НЕСТ: он сатри
    ҳанӯз НАБУДАРО қулф карда наметавонад. Агар корманд ягон таъиноти ФАЪОЛ
    надошта бошад, ``SELECT ... FOR UPDATE`` ба ҲЕҶ сатр намеафтод — ду
    фаъолсозии ҳамзамони 60% ҳарду ҷамъи 0 медиданд ва ҳарду мегузаштанд:
    натиҷа 120%. Ягон constraint-и DB низ инро намегирифт, зеро ҳадди иқтидор
    ҷамъи сатрҳост, на ягонагии як сатр.

    Ин ҲАМОН намунаи ``_lock_worker_for_attendance``-и
    ``services_attendance.py`` аст: сатри ВОЛИДАЙН қулф мешавад, бинобар ин
    дархостҳо пай дар пай мешаванд ва дуюмаш кори якумро МЕБИНАД.

    Дар SQLite ``select_for_update`` no-op аст (қарордоди
    ``apps/common/versioning.py``), дар PostgreSQL қулфи воқеии сатр.
    """
    WorkerProfile.objects.select_for_update().filter(pk=worker.pk).first()


def check_capacity(
    worker: WorkerProfile,
    *,
    start_date: dt.date,
    end_date: dt.date | None,
    allocation_percent: int | None,
    exclude_pk=None,
) -> None:
    """Ҷамъи иқтидори давраҳои ҳамдигарафтода <= 100 -> 422.

    Танҳо таъиноти ФАЪОЛ бо ``allocation_percent IS NOT NULL`` ҳисоб мешавад.
    Дар дохили ``transaction.atomic()`` даъват шавад.

    Таъиноти соатбайъ (``allocation_percent IS NULL``) иқтидор намехӯрад,
    бинобар ин барои он ҳатто қулф лозим нест — бозгашти барвақт.
    """
    if allocation_percent is None:
        return
    # Аввал ДАРВОЗА, баъд хондан: тартиб ҳалкунанда аст.
    _lock_worker_for_capacity(worker)
    overlapping = (
        WorkerAssignment.objects.for_company(worker.company)
        .filter(
            worker=worker,
            status=AssignmentStatus.ACTIVE,
            allocation_percent__isnull=False,
        )
        .filter(models.Q(end_date__isnull=True) | models.Q(end_date__gte=start_date))
    )
    if end_date is not None:
        overlapping = overlapping.filter(start_date__lte=end_date)
    if exclude_pk is not None:
        overlapping = overlapping.exclude(pk=exclude_pk)
    # Ин ҷо ҚАСДАН ``select_for_update`` НЕСТ. Дарвозаи боло ҳамаи ҳисобҳои
    # иқтидори ҳамин корманд(ро) пай дар пай кард, бинобар ин хониши оддӣ
    # аллакай кори ғолиби пешинро мебинад (READ COMMITTED: snapshot-и SELECT
    # пас аз гирифтани қулф гирифта мешавад).
    #
    # Илова бар ин, қулфи сатрҳои ҳамсоя ин ҷо ФАЪОЛОНА ЗАРАРНОК буд: view
    # аввал сатри ХУДИ таъинотро қулф мекунад (``locked_instance``), баъд ин ҷо
    # сатри таъиноти ДИГАР қулф мешуд. Ду PATCH-и ҳамзамон ба ду таъиноти
    # фаъоли як корманд ҳамдигарро мебастанд — deadlock-и тартиби қулф.
    rows = list(overlapping.order_by("pk"))
    total = sum(row.allocation_percent for row in rows if row.allocation_percent)
    if total + allocation_percent > CAPACITY_LIMIT:
        raise err.AssignmentCapacityExceeded(
            details={
                "worker_id": str(worker.pk),
                "active_total": total,
                "requested": allocation_percent,
                "limit": CAPACITY_LIMIT,
            }
        )


def gather_requirements(
    company,
    *,
    task=None,
    project=None,
    trade=None,
) -> list[WorkforceQualificationRequirement]:
    """Талаботи тахассусии се лангари таъинот (task/project/trade)."""
    scope = WorkforceQualificationRequirement.Scope
    query = models.Q()
    if task is not None:
        query |= models.Q(scope=scope.CONSTRUCTION_TASK, construction_task=task)
    if project is not None:
        query |= models.Q(scope=scope.PROJECT, project=project)
    if trade is not None:
        query |= models.Q(scope=scope.TRADE, trade=trade)
    if not query:
        return []
    return list(
        WorkforceQualificationRequirement.objects.for_company(company)
        .filter(query)
        .select_related("required_trade", "required_certification_type", "required_skill")
        .order_by("pk")
    )


def ensure_qualified(worker: WorkerProfile, *, task=None, project=None, trade=None) -> None:
    """Талаботи ҷамъшуда бояд қонеъ бошад -> 422 бо рӯйхати камбудӣ."""
    requirements = gather_requirements(worker.company, task=task, project=project, trade=trade)
    if not requirements:
        return
    result = evaluate_worker_qualifications(worker, requirements)
    if not result["satisfied"]:
        raise err.AssignmentQualificationMissing(
            details={"worker_id": str(worker.pk), "missing": result["missing"]}
        )


def validate_assignment(
    *,
    worker: WorkerProfile,
    project,
    building=None,
    wbs_node=None,
    task=None,
    location=None,
    trade=None,
    start_date: dt.date,
    end_date: dt.date | None = None,
    allocation_percent: int | None = None,
    exclude_pk=None,
) -> None:
    """Тамоми қоидаҳои таъинот дар як дарвоза (create ВА activate).

    Дар дохили ``transaction.atomic()`` даъват шавад — санҷиши иқтидор
    сатрҳоро қулф мекунад.
    """
    ensure_worker_assignable(worker)
    ensure_worker_contractors_usable(worker)
    ensure_targets_same_project(
        project, building=building, wbs_node=wbs_node, task=task, location=location
    )
    ensure_dates_valid(start_date, end_date)
    check_capacity(
        worker,
        start_date=start_date,
        end_date=end_date,
        allocation_percent=allocation_percent,
        exclude_pk=exclude_pk,
    )
    ensure_qualified(worker, task=task, project=project, trade=trade)


# =============================================================================
# Sync бо ConstructionTaskAssignee
# =============================================================================
def sync_task_assignee(assignment: WorkerAssignment, *, actor) -> None:
    """Ҳангоми фаъолсозӣ сатри assignee-ро месозад (агар набошад) — идемпотентӣ."""
    if assignment.task_id is None:
        return
    user_id = assignment.worker.user_id
    if user_id is None:
        return  # worker-и бе user танҳо дар workforce мемонад
    # Lazy import: workforce набояд ҳангоми бор шудани модул ба construction
    # часпад (ҳамон услуби lazy import-ҳои permissions).
    from apps.construction.models_task import ConstructionTaskAssignee

    exists = (
        ConstructionTaskAssignee.objects.for_company(assignment.company)
        .filter(task_id=assignment.task_id, user_id=user_id)
        .exists()
    )
    if not exists:
        ConstructionTaskAssignee.objects.create(
            company=assignment.company,
            task_id=assignment.task_id,
            user_id=user_id,
            assigned_by=actor,
            note="workforce:worker-assignment",
        )


def unsync_task_assignee(assignment: WorkerAssignment, *, actor) -> None:
    """Ҳангоми completed/cancelled сатри assignee-ро soft-delete мекунад.

    Агар таъиноти дигари зиндаи ҳамин worker барои ҳамин task бошад, сатр
    мемонад — хориҷкунӣ танҳо вақте ки пайванди охирин баста шуд.
    """
    if assignment.task_id is None:
        return
    user_id = assignment.worker.user_id
    if user_id is None:
        return
    still_assigned = (
        WorkerAssignment.objects.for_company(assignment.company)
        .filter(
            task_id=assignment.task_id,
            worker_id=assignment.worker_id,
            status__in=_SYNC_ALIVE_STATUSES,
        )
        .exclude(pk=assignment.pk)
        .exists()
    )
    if still_assigned:
        return
    from apps.construction.models_task import ConstructionTaskAssignee

    row = (
        ConstructionTaskAssignee.objects.for_company(assignment.company)
        .filter(task_id=assignment.task_id, user_id=user_id)
        .first()
    )
    if row is not None:
        row.soft_delete(by=actor)


# =============================================================================
# Таъиноти корманд: сохтан ва гузаришҳо
# =============================================================================
def create_worker_assignment(
    company,
    *,
    membership,
    request: Any = None,
    **data: Any,
) -> WorkerAssignment:
    """Таъиноти нав (planned) — тамоми қоидаҳо ҳангоми сохтан ҳам месанҷанд.

    Иқтидор дар ин ҷо ҳам санҷида мешавад (бозгашти барвақти 422 ба UI);
    санҷиши ҲАЛКУНАНДА ҳангоми фаъолсозӣ такрор мешавад — ҳолат метавонист
    дар байн тағйир ёбад.
    """
    worker = data["worker"]
    project = data["project"]
    if worker.company_id != company.pk or project.company_id != company.pk:
        raise err.CrossTenantReference(
            details={"worker_id": str(worker.pk), "project_id": str(project.pk)}
        )
    with transaction.atomic():
        validate_assignment(
            worker=worker,
            project=project,
            building=data.get("building"),
            wbs_node=data.get("wbs_node"),
            task=data.get("task"),
            location=data.get("location"),
            trade=data.get("trade"),
            start_date=data["start_date"],
            end_date=data.get("end_date"),
            allocation_percent=data.get("allocation_percent"),
        )
        assignment = WorkerAssignment.objects.create(
            company=company,
            status=AssignmentStatus.PLANNED,
            created_by=membership.user,
            updated_by=membership.user,
            **data,
        )
    audit.record(
        f"{WORKER_ASSIGNMENT_ENTITY}.created",
        company=company,
        actor=membership.user,
        membership=membership,
        entity_type=WORKER_ASSIGNMENT_ENTITY,
        entity_id=assignment.pk,
        entity_label=str(assignment)[:255],
        new_values={
            "worker": str(worker.pk),
            "project": str(project.pk),
            "task": str(assignment.task_id) if assignment.task_id else None,
            "start_date": assignment.start_date.isoformat(),
            "allocation_percent": assignment.allocation_percent,
        },
        severity="notice",
        request=request,
    )
    return assignment


def revalidate_assignment_update(assignment: WorkerAssignment) -> None:
    """Пас аз PATCH қоидаҳои таъинотро аз нав месанҷад (сатр зери қулф).

    Барои таъиноти ФАЪОЛ иқтидор бо истиснои худи сатр ҳисоб мешавад;
    барои planned/paused иқтидор ҳангоми (аз нав) фаъолсозӣ месанҷад.
    """
    check_capacity_now = assignment.status == AssignmentStatus.ACTIVE
    ensure_targets_same_project(
        assignment.project,
        building=assignment.building,
        wbs_node=assignment.wbs_node,
        task=assignment.task,
        location=assignment.location,
    )
    ensure_dates_valid(assignment.start_date, assignment.end_date)
    if check_capacity_now:
        check_capacity(
            assignment.worker,
            start_date=assignment.start_date,
            end_date=assignment.end_date,
            allocation_percent=assignment.allocation_percent,
            exclude_pk=assignment.pk,
        )


def worker_assignment_transition(
    assignment: WorkerAssignment,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request: Any = None,
) -> WorkerAssignment:
    """Гузариши ягона: матритса + ре-валидатсия ҳангоми фаъолсозӣ + sync.

    ``assignment`` бояд аллакай зери қулф бошад (``locked_instance`` дар
    view) — ин ҷо танҳо мантиқи домен аст, на қулф.
    """
    old_status = assignment.status
    allowed = ASSIGNMENT_TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": WORKER_ASSIGNMENT_ENTITY,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    if new_status == AssignmentStatus.ACTIVE:
        # Ре-валидатсияи пурра: ҳолати worker/пудратчӣ/иқтидор метавонист аз
        # лаҳзаи сохтан тағйир ёбад — фаъолсозӣ санҷиши ҳалкунанда аст.
        validate_assignment(
            worker=assignment.worker,
            project=assignment.project,
            building=assignment.building,
            wbs_node=assignment.wbs_node,
            task=assignment.task,
            location=assignment.location,
            trade=assignment.trade,
            start_date=assignment.start_date,
            end_date=assignment.end_date,
            allocation_percent=assignment.allocation_percent,
            exclude_pk=assignment.pk,
        )

    assignment.status = new_status
    assignment.updated_by = membership.user
    assignment.bump_version()
    assignment.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

    if new_status == AssignmentStatus.ACTIVE:
        sync_task_assignee(assignment, actor=membership.user)
    elif new_status in {AssignmentStatus.COMPLETED, AssignmentStatus.CANCELLED}:
        unsync_task_assignee(assignment, actor=membership.user)

    # Realtime + огоҳинома — ҳамеша пас аз commit (ниг. notifications.py).
    from . import events, notifications

    if new_status == AssignmentStatus.ACTIVE:
        notifications.emit_assignment(assignment, events.WORKER_ASSIGNED, actor=membership.user)
    elif new_status in {AssignmentStatus.COMPLETED, AssignmentStatus.CANCELLED}:
        notifications.emit_assignment(
            assignment, events.WORKER_ASSIGNMENT_ENDED, actor=membership.user
        )

    audit.record(
        f"{WORKER_ASSIGNMENT_ENTITY}.{new_status}",
        company=assignment.company,
        actor=membership.user,
        membership=membership,
        entity_type=WORKER_ASSIGNMENT_ENTITY,
        entity_id=assignment.pk,
        entity_label=str(assignment)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return assignment


# =============================================================================
# Таъиноти даста
# =============================================================================
def create_team_assignment(
    company,
    *,
    membership,
    request: Any = None,
    **data: Any,
) -> TeamAssignment:
    """Таъиноти нави даста (planned): ҳадафҳо ҳамон лоиҳа + санаҳо."""
    team = data["team"]
    project = data["project"]
    if team.company_id != company.pk or project.company_id != company.pk:
        raise err.CrossTenantReference(
            details={"team_id": str(team.pk), "project_id": str(project.pk)}
        )
    ensure_targets_same_project(
        project,
        building=data.get("building"),
        wbs_node=data.get("wbs_node"),
        task=data.get("task"),
    )
    ensure_dates_valid(data["start_date"], data.get("end_date"))
    assignment = TeamAssignment.objects.create(
        company=company,
        status=AssignmentStatus.PLANNED,
        created_by=membership.user,
        updated_by=membership.user,
        **data,
    )
    audit.record(
        f"{TEAM_ASSIGNMENT_ENTITY}.created",
        company=company,
        actor=membership.user,
        membership=membership,
        entity_type=TEAM_ASSIGNMENT_ENTITY,
        entity_id=assignment.pk,
        entity_label=str(assignment)[:255],
        new_values={
            "team": str(team.pk),
            "project": str(project.pk),
            "start_date": assignment.start_date.isoformat(),
        },
        severity="notice",
        request=request,
    )
    return assignment


def _team_transition_guard(assignment: TeamAssignment, new_status: str) -> None:
    allowed = TEAM_ASSIGNMENT_TRANSITIONS.get(assignment.status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": TEAM_ASSIGNMENT_ENTITY,
                "from": assignment.status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )


def activate_team_assignment(
    assignment: TeamAssignment,
    *,
    membership,
    request: Any = None,
) -> TeamAssignment:
    """Фаъолсозӣ: snapshot + WorkerAssignment-и ФАЪОЛ барои ҳар узви фаъол.

    Идемпотентӣ: узве, ки аллакай таъиноти зинда (planned/active/paused) бо
    ҲАМОН ҳадафҳо ва санаи оғоз дорад, такроран таъин намешавад. Узви
    worker-аш ғайрифаъол (suspended/on_leave/...) хомӯшона гузаронда мешавад
    — фаъолсозии даста амали bulk аст ва набояд аз як узв биафтад; рӯйхати
    гузаронидашуда дар audit сабт мешавад. Таъиноти узвҳо БЕ
    ``allocation_percent`` (соатбайъ) сохта мешавад — дар ҳисоби иқтидор
    намеоянд. ``assignment`` бояд зери қулф бошад (view).
    """
    _team_transition_guard(assignment, AssignmentStatus.ACTIVE)
    members = (
        WorkTeamMember.objects.for_company(assignment.company)
        .filter(team=assignment.team, left_at__isnull=True)
        .select_related("worker")
        .order_by("pk")
    )
    snapshot: list[str] = []
    created_ids: list[str] = []
    skipped: list[str] = []
    for member in members:
        worker = member.worker
        snapshot.append(str(worker.pk))
        if worker.status != WorkerProfile.Status.ACTIVE:
            skipped.append(str(worker.pk))
            continue
        already = (
            WorkerAssignment.objects.for_company(assignment.company)
            .filter(
                worker=worker,
                project=assignment.project,
                building=assignment.building,
                wbs_node=assignment.wbs_node,
                task=assignment.task,
                start_date=assignment.start_date,
                status__in=[
                    AssignmentStatus.PLANNED,
                    AssignmentStatus.ACTIVE,
                    AssignmentStatus.PAUSED,
                ],
            )
            .exists()
        )
        if already:
            continue  # идемпотентӣ — таъини мавҷуда такрор намешавад
        worker_assignment = WorkerAssignment.objects.create(
            company=assignment.company,
            worker=worker,
            project=assignment.project,
            building=assignment.building,
            wbs_node=assignment.wbs_node,
            task=assignment.task,
            start_date=assignment.start_date,
            end_date=assignment.end_date,
            status=AssignmentStatus.ACTIVE,
            allocation_percent=None,
            created_by=membership.user,
            updated_by=membership.user,
        )
        sync_task_assignee(worker_assignment, actor=membership.user)
        created_ids.append(str(worker_assignment.pk))

    old_status = assignment.status
    assignment.status = AssignmentStatus.ACTIVE
    assignment.members_snapshot = snapshot
    assignment.updated_by = membership.user
    assignment.bump_version()
    assignment.save(
        update_fields=["status", "members_snapshot", "updated_by", "row_version", "updated_at"]
    )
    from . import notifications

    notifications.emit_team_assignment(assignment, actor=membership.user)
    audit.record(
        f"{TEAM_ASSIGNMENT_ENTITY}.active",
        company=assignment.company,
        actor=membership.user,
        membership=membership,
        entity_type=TEAM_ASSIGNMENT_ENTITY,
        entity_id=assignment.pk,
        entity_label=str(assignment)[:255],
        old_values={"status": old_status},
        new_values={
            "status": assignment.status,
            "members_snapshot": snapshot,
            "created_assignments": created_ids,
            "skipped_workers": skipped,
        },
        severity="notice",
        request=request,
    )
    return assignment


def team_assignment_transition(
    assignment: TeamAssignment,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request: Any = None,
) -> TeamAssignment:
    """Гузариши complete/cancel-и даста (activate — функсияи ҷудогона).

    ҚАСДАН ба таъиноти узвҳо даст намезанад: онҳо давраи ҳаётии худро доранд
    ва метавонанд аз таъиноти дастӣ ҳам омада бошанд — supervisor онҳоро
    алоҳида мебандад.
    """
    _team_transition_guard(assignment, new_status)
    old_status = assignment.status
    assignment.status = new_status
    assignment.updated_by = membership.user
    assignment.bump_version()
    assignment.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    from . import notifications

    notifications.emit_team_assignment(assignment, actor=membership.user)
    audit.record(
        f"{TEAM_ASSIGNMENT_ENTITY}.{new_status}",
        company=assignment.company,
        actor=membership.user,
        membership=membership,
        entity_type=TEAM_ASSIGNMENT_ENTITY,
        entity_id=assignment.pk,
        entity_label=str(assignment)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return assignment
