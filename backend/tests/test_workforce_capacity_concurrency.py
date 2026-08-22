"""Phase 8.4 — рақобати иқтидори таъинот, ҳамдигарафтодани табел ва рухсатӣ.

*** ЧАРО ИН ФАЙЛ ҶУДОГОНА АСТ ***

``test_workforce_assignments.py`` бо ``django_db``-и оддӣ меравад — ҳар тест
дар transaction-и барнагардонда. Рақобати воқеӣ бошад commit-и ҲАҚИҚӢ ва ду
пайвасти ҷудогона мехоҳад, яъне ``django_db(transaction=True)``. Омехтани ин
ду реҷа дар як файл тестҳои мавҷударо суст мекунад, барои ҳамин файли алоҳида
(ҳамон қарори ``test_warehouse_stock_concurrency.py``).

*** УСЛУБИ ИҶРО ***

Ҳамон ёридиҳандаи ``test_warehouse_stock_concurrency._run_workers``: дар
PostgreSQL worker-ҳо дар thread-ҳои ҳақиқӣ мераванд (қулфи воқеии сатр), дар
SQLite бошад пай дар пай — ``select_for_update`` дар SQLite no-op аст
(қарордоди ``apps/common/versioning.py``). Фарқи ин ҷо: барои ҲАТМАН ба доми
рақобат афтодан thread-ҳо пеш аз даъвати service дар ``Barrier`` вомехӯранд —
бе он ғолиби якум метавонад пеш аз оғози дуюм commit кунад ва тест «сабзи
бардурӯғ» диҳад.
"""

from __future__ import annotations

import datetime as dt
import threading

import pytest
from django.db import connection, connections, transaction

from apps.common import exceptions as err
from apps.projects.models import Project
from apps.workforce import services_assignment, services_time, services_worker
from apps.workforce.models_assignment import AssignmentStatus, WorkerAssignment
from apps.workforce.models_time import LeaveRequest, LeaveStatus, LeaveType, Timesheet
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db(transaction=True)]

START_DATE = dt.date(2026, 8, 1)
END_DATE = dt.date(2026, 8, 31)

#: Рухсатии ОЯНДА — қасдан аз имрӯз дур. Агар давра ИМРӮЗро дар бар гирад,
#: ``approve_leave`` ба ҳар ҳол ``_locked_worker``-ро даъват мекунад ва тест
#: холигии дарвозаро НАМЕБИНАД (сабзи бардурӯғ).
FUTURE_START = dt.date.today() + dt.timedelta(days=180)
FUTURE_END = FUTURE_START + dt.timedelta(days=10)

_seq = {"n": 0}


def _tag(prefix: str) -> str:
    _seq["n"] += 1
    return f"{prefix}-{_seq['n']:03d}"


def _project(company) -> Project:
    tag = _tag("P")
    return Project.objects.create(company=company, name=tag, code=tag)


def _worker(company) -> WorkerProfile:
    """Корманди ФАЪОЛ — ҳамон ёридиҳандаи ``test_workforce_assignments._worker``.

    ``create_worker`` кормандро дар ҳолати ибтидоӣ месозад; таъинот бошад
    танҳо ба корманди ``active`` дода мешавад.
    """
    worker = services_worker.create_worker(
        company, actor=None, first_name="Фаррух", last_name="Раҳимов"
    )
    if worker.status != WorkerProfile.Status.ACTIVE:
        worker.status = WorkerProfile.Status.ACTIVE
        worker.save(update_fields=["status", "updated_at"])
    return worker


def _run_racing(workers) -> list[Exception]:
    """Ду амалро ҳамзамон мегузаронад; рӯйхати хатоҳоро бармегардонад.

    Дар PostgreSQL — thread-ҳои воқеӣ бо вохӯрии ``Barrier``; дар SQLite —
    пай дар пай БЕ barrier (вагарна barrier то абад мунтазир мемонад).
    """
    errors: list[Exception] = []
    guard = threading.Lock()

    if connection.vendor != "postgresql":
        for func in workers:
            try:
                func(lambda: None)
            except Exception as exc:
                errors.append(exc)
        return errors

    barrier = threading.Barrier(len(workers))

    def wrap(func):
        def runner():
            try:
                func(barrier.wait)
            except Exception as exc:
                with guard:
                    errors.append(exc)
            finally:
                connections.close_all()

        return runner

    threads = [threading.Thread(target=wrap(func)) for func in workers]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=30)
    return errors


# =============================================================================
# P0-2 — иқтидори таъинот
# =============================================================================
def test_concurrent_activation_cannot_exceed_capacity(make_company):
    """Ду фаъолсозии ҲАМЗАМОНи 60% набояд 120% диҳад.

    Ин маҳз доми қулф аст: ``check_capacity`` танҳо сатрҳои МАВҶУДи
    ``status=ACTIVE``-ро қулф мекард. Вақте worker ягон таъиноти фаъол
    надорад, ``SELECT ... FOR UPDATE`` ба ҲЕҶ сатр намеафтад — ҳарду
    transaction ҷамъи 0 медиданд ва ҳар яке 60%-ро мегузаронд.
    """
    company, _owner, membership = make_company()
    worker = _worker(company)

    first = services_assignment.create_worker_assignment(
        company,
        membership=membership,
        worker=worker,
        project=_project(company),
        start_date=START_DATE,
        end_date=END_DATE,
        allocation_percent=60,
    )
    second = services_assignment.create_worker_assignment(
        company,
        membership=membership,
        worker=worker,
        project=_project(company),
        start_date=START_DATE,
        end_date=END_DATE,
        allocation_percent=60,
    )

    def activate(assignment_pk):
        def run(rendezvous):
            with transaction.atomic():
                # Ҳамон тартиби view: аввал сатри худи таъинот қулф мешавад.
                fresh = WorkerAssignment.objects.select_for_update().get(pk=assignment_pk)
                rendezvous()
                services_assignment.worker_assignment_transition(
                    fresh, AssignmentStatus.ACTIVE, membership=membership
                )

        return run

    errors = _run_racing([activate(first.pk), activate(second.pk)])

    active_total = sum(
        row.allocation_percent or 0
        for row in WorkerAssignment.objects.filter(worker=worker, status=AssignmentStatus.ACTIVE)
    )
    assert active_total <= 100, (
        f"иқтидор аз ҳад гузашт: {active_total}% фаъол "
        f"(хатоҳо: {[type(e).__name__ for e in errors]})"
    )
    assert len(errors) == 1, f"бояд МАҲЗ яке рад шавад, шуд: {errors}"
    assert isinstance(errors[0], err.AssignmentCapacityExceeded)


# =============================================================================
# P1 — ҳамон реша: табел ва рухсатӣ
# =============================================================================
def test_concurrent_timesheet_creation_cannot_overlap(make_company):
    """Ду табели ҳамзамон барои ЯК давра — танҳо яке.

    ``check_timesheet_overlap`` ҳам танҳо сатрҳои мавҷударо қулф мекард:
    барои worker-и БЕ табел қулф ба ҳеҷ чиз намеафтод.
    """
    company, _owner, membership = make_company()
    worker = _worker(company)

    def create(rendezvous):
        with transaction.atomic():
            rendezvous()
            services_time.create_timesheet(
                company,
                membership=membership,
                worker=worker,
                period_start=START_DATE,
                period_end=END_DATE,
            )

    errors = _run_racing([create, create])

    count = Timesheet.objects.filter(worker=worker).count()
    assert count == 1, f"бояд МАҲЗ як табел бошад, шуд: {count}"
    assert len(errors) == 1
    assert isinstance(errors[0], err.TimesheetOverlap)


def test_concurrent_future_leave_approval_cannot_overlap(make_company):
    """Ду рухсатии ОЯНДАи ҳамдигарафтода — танҳо яке тасдиқ мешавад.

    Маҳз рухсатии ОЯНДА дарвоза надошт: ``_locked_worker`` танҳо вақте
    даъват мешуд, ки давра ИМРӮЗро дар бар гирад.
    """
    company, _owner, membership = make_company()
    worker = _worker(company)

    leave_type = LeaveType.objects.create(company=company, code=_tag("LT"), name="Рухсатии меҳнатӣ")

    def _submitted() -> LeaveRequest:
        leave = services_time.create_leave_request(
            company,
            membership=membership,
            worker=worker,
            leave_type=leave_type,
            start_date=FUTURE_START,
            end_date=FUTURE_END,
        )
        return services_time.leave_transition(leave, LeaveStatus.SUBMITTED, membership=membership)

    first = _submitted()
    second = _submitted()

    def approve(leave_pk):
        def run(rendezvous):
            with transaction.atomic():
                fresh = LeaveRequest.objects.select_for_update().get(pk=leave_pk)
                rendezvous()
                services_time.approve_leave(fresh, membership=membership)

        return run

    errors = _run_racing([approve(first.pk), approve(second.pk)])

    approved = LeaveRequest.objects.filter(worker=worker, status=LeaveStatus.APPROVED).count()
    assert approved == 1, f"бояд МАҲЗ як рухсатии тасдиқшуда бошад, шуд: {approved}"
    assert len(errors) == 1
    assert isinstance(errors[0], err.LeaveOverlap)
