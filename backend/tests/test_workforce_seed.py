"""Гейти ``seed_workforce`` — намоиши Phase 8 дар базаи ТОЗА кор кунад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

Сиди намоишӣ ягона ҷоест, ки сервисҳои Phase 8-ро дар ЯК занҷир пай дар пай
даъват мекунад: корманд -> сертификат -> пудратчӣ -> бригада -> таъинот ->
баст -> ҳозирӣ -> рухсатӣ -> varaqa -> дастрасӣ. Агар ягон дарвоза (иқтидор,
тахассус, худ-тасдиқ, blocked contractor) вайрон шавад, маҳз ин ҷо аввал
маълум мешавад — на дар браузери демонстратсия.

Кафолатҳои мушаххас:

1. иҷрои ДУЮМ чизи нав НАМЕСОЗАД («гузашт»);
2. 30 корманд дар ҳолатҳои ГУНОГУН (active/suspended/on_leave/draft) ва
   ҳадди ақал се навъи шуғл;
3. сертификати EXPIRED (кранчӣ) ва EXPIRING_SOON воқеан мавҷуданд —
   статуси деривативӣ, на сутуни база;
4. пудратчии BLOCKED пайвандҳои фаъоли корманд дорад;
5. ҳозирии 7 рӯз ҳамаи ҳолатҳои калидиро дорад (аз ҷумла ислоҳи расмӣ);
6. арзёбии дастрасӣ ба объект ҳам ALLOWED ва ҳам BLOCKED медиҳад.
"""

from __future__ import annotations

from io import StringIO

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.companies.models import Company
from apps.projects.models import Project
from apps.workforce import services_safety
from apps.workforce.models_attendance import AttendanceCorrection, AttendanceRecord, WorkShift
from apps.workforce.models_org import ContractorWorkerLink, WorkforceContractor, WorkTeam
from apps.workforce.models_qualification import (
    CertificationStatus,
    WorkerCertification,
)
from apps.workforce.models_safety import SiteAccessRule, WorkerDocument, WorkerDocumentStatus
from apps.workforce.models_time import LeaveRequest, LeaveStatus, Timesheet, TimesheetStatus
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

DEMO_SLUG = "demo"


def _seed_foundation() -> None:
    call_command("seed_foundation", "--demo", stdout=StringIO(), stderr=StringIO())


def _seed_workforce() -> str:
    out = StringIO()
    call_command("seed_workforce", "--demo", stdout=out, stderr=StringIO())
    return out.getvalue()


@pytest.fixture
def seeded():
    """Базаи тоза -> пойдевор -> workforce. Ҳамаи тестҳо аз ҳамин нуқта."""
    _seed_foundation()
    _seed_workforce()
    return Company.objects.get(slug=DEMO_SLUG)


def _counts(company) -> dict[str, int]:
    """Аксбардории шумораи сатрҳо — асоси санҷиши идемпотентӣ."""
    return {
        "workers": WorkerProfile.objects.for_company(company).count(),
        "certifications": WorkerCertification.objects.for_company(company).count(),
        "contractors": WorkforceContractor.objects.for_company(company).count(),
        "teams": WorkTeam.objects.for_company(company).count(),
        "shifts": WorkShift.objects.for_company(company).count(),
        "attendance": AttendanceRecord.objects.for_company(company).count(),
        "corrections": AttendanceCorrection.objects.for_company(company).count(),
        "timesheets": Timesheet.objects.for_company(company).count(),
        "leaves": LeaveRequest.objects.for_company(company).count(),
        "documents": WorkerDocument.objects.for_company(company).count(),
        "access_rules": SiteAccessRule.objects.for_company(company).count(),
    }


def test_second_run_creates_nothing_new(seeded) -> None:
    before = _counts(seeded)
    output = _seed_workforce()

    assert "гузашт" in output, "иҷрои дуюм бояд ошкоро «гузашт» гӯяд"
    assert _counts(seeded) == before


def test_workers_created_in_various_states(seeded) -> None:
    workers = WorkerProfile.objects.for_company(seeded)
    assert workers.count() == 30

    statuses = set(workers.values_list("status", flat=True))
    # on_leave маҳз аз рухсатии ТАСДИҚШУДА меояд, на аз transition-и дастӣ.
    assert {
        WorkerProfile.Status.ACTIVE,
        WorkerProfile.Status.SUSPENDED,
        WorkerProfile.Status.ON_LEAVE,
        WorkerProfile.Status.DRAFT,
    } <= statuses

    employment_types = set(workers.values_list("employment_type", flat=True))
    assert {
        WorkerProfile.EmploymentType.EMPLOYEE,
        WorkerProfile.EmploymentType.CONTRACT_WORKER,
        WorkerProfile.EmploymentType.SUBCONTRACTOR_WORKER,
    } <= employment_types

    # Рақамгузории autogen-и service: WRK-000001..WRK-000030.
    assert workers.filter(worker_number="WRK-000001").exists()
    assert workers.filter(worker_number="WRK-000030").exists()

    on_leave = workers.get(status=WorkerProfile.Status.ON_LEAVE)
    today = timezone.localdate()
    assert (
        LeaveRequest.objects.for_company(seeded)
        .filter(
            worker=on_leave,
            status=LeaveStatus.APPROVED,
            start_date__lte=today,
            end_date__gte=today,
        )
        .exists()
    ), "worker-и on_leave бояд рухсатии тасдиқшудаи фарогиранда дошта бошад"


def test_expired_and_expiring_certifications_exist(seeded) -> None:
    certifications = WorkerCertification.objects.for_company(seeded).select_related(
        "certification_type", "worker"
    )
    assert certifications.count() == 20

    statuses = {certification.status for certification in certifications}
    assert CertificationStatus.EXPIRED in statuses
    assert CertificationStatus.EXPIRING_SOON in statuses
    assert CertificationStatus.VALID in statuses
    assert CertificationStatus.PENDING_VERIFICATION in statuses

    expired = [
        certification
        for certification in certifications
        if certification.status == CertificationStatus.EXPIRED
    ]
    assert len(expired) == 1
    # Маҳз кранчӣ бо литсензияи гузашта — сенарияи §99.
    assert expired[0].certification_type.code == "crane_license"
    assert expired[0].worker.primary_trade is not None
    assert expired[0].worker.primary_trade.code == "crane_operator"


def test_blocked_contractor_has_active_links(seeded) -> None:
    contractors = WorkforceContractor.objects.for_company(seeded)
    assert contractors.count() == 3

    blocked = contractors.get(status=WorkforceContractor.Status.BLOCKED)
    links = ContractorWorkerLink.objects.for_company(seeded).filter(
        contractor=blocked, ended_at__isnull=True
    )
    assert links.count() == 2, "пудратчии blocked бояд пайвандҳои фаъол дошта бошад"
    # Дигар пудратчиён кор карда метавонанд.
    assert (
        contractors.filter(
            status__in=[WorkforceContractor.Status.ACTIVE, WorkforceContractor.Status.APPROVED]
        ).count()
        == 2
    )


def test_attendance_covers_all_key_states(seeded) -> None:
    records = AttendanceRecord.objects.for_company(seeded)
    statuses = set(records.values_list("status", flat=True))
    assert {
        AttendanceRecord.Status.PRESENT,
        AttendanceRecord.Status.LATE,
        AttendanceRecord.Status.ABSENT,
        AttendanceRecord.Status.ON_LEAVE,
        AttendanceRecord.Status.MISSING_CHECKOUT,
        AttendanceRecord.Status.PARTIAL,
    } <= statuses

    # missing_checkout танҳо аз ислоҳи расмӣ меояд — сатри correction ҳатмист.
    missing = records.get(status=AttendanceRecord.Status.MISSING_CHECKOUT)
    assert AttendanceCorrection.objects.for_company(seeded).filter(record=missing).exists()

    # Басти шабона: check-out фардо, вале санаи сабт санаи ОҒОЗи баст аст.
    night = [
        row
        for row in records.filter(check_in__isnull=False, check_out__isnull=False)
        if timezone.localdate(row.check_out) > timezone.localdate(row.check_in)
    ]
    assert night, "сабти басти аз нимашаб гузаранда бояд мавҷуд бошад"
    assert all(timezone.localdate(row.check_in) == row.date for row in night)

    statuses_ts = set(Timesheet.objects.for_company(seeded).values_list("status", flat=True))
    assert {
        TimesheetStatus.DRAFT,
        TimesheetStatus.SUBMITTED,
        TimesheetStatus.APPROVED,
    } <= statuses_ts


def test_expired_document_exists(seeded) -> None:
    documents = WorkerDocument.objects.for_company(seeded)
    derived = {document.derived_status for document in documents}
    assert WorkerDocumentStatus.EXPIRED in derived
    assert WorkerDocumentStatus.VALID in derived


def test_site_access_evaluation_allows_and_blocks(seeded) -> None:
    project = Project.objects.for_company(seeded).get(code="PRJ-DEMO")
    assert SiteAccessRule.objects.for_company(seeded).filter(project=project).exists()

    # W0 (WRK-000001): таъинот + induction + сертификат + ҳуҷҷатҳо -> ALLOWED.
    foreman = WorkerProfile.objects.for_company(seeded).get(worker_number="WRK-000001")
    allowed = services_safety.evaluate_site_access(foreman, project)
    assert allowed["allowed"] is True, allowed["blocked"]

    # Кранчии литсензияаш гузашта (бе таъинот/induction) -> BLOCKED бо сабабҳо.
    expired_cert = WorkerCertification.objects.for_company(seeded).get(
        certification_type__code="crane_license", expiry_date__lt=timezone.localdate()
    )
    blocked = services_safety.evaluate_site_access(expired_cert.worker, project)
    assert blocked["allowed"] is False
    codes = {row["code"] for row in blocked["blocked"]}
    assert "assignment_missing" in codes


def test_without_demo_flag_is_noop() -> None:
    out = StringIO()
    call_command("seed_workforce", stdout=out, stderr=StringIO())
    assert not WorkerProfile.objects.exists()
