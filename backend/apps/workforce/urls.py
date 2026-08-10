"""Реестри router-и модули workforce (Phase 8).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди Phase 5–7: агентҳои домен viewset-ҳоро дар ``views_*.py``
эълон мекунанд ва оркестратор ин ҷо сабт мекунад.

ТАРТИБ: роҳҳои СОБИТ (``analytics/…``, ``reports/…``, ``attendance/check-in/``)
ҲАТМАН пеш аз ``router.urls`` меистанд (доми DefaultRouter-pk-и Phase 4/5).
"""

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views_analytics import ANALYTICS_URLPATTERNS
from .views_assignment import (
    ProjectRosterView,
    TeamAssignmentViewSet,
    WorkerAssignmentViewSet,
)
from .views_attendance import (
    AttendanceCheckInView,
    AttendanceCheckOutView,
    AttendanceRecordViewSet,
    AttendanceTodayView,
    DailyReportComparisonView,
    ShiftTemplateViewSet,
    SitePresenceView,
    WorkShiftViewSet,
)
from .views_org import (
    ContractorWorkerLinkViewSet,
    WorkforceContractorViewSet,
    WorkTeamMemberViewSet,
    WorkTeamViewSet,
)
from .views_qualification import (
    CertificationTypeViewSet,
    QualificationRequirementViewSet,
    SkillViewSet,
    TradeViewSet,
    WorkerCertificationViewSet,
    WorkerSkillViewSet,
)
from .views_reports import REPORT_URLPATTERNS
from .views_safety import (
    PPERequirementViewSet,
    SafetyInductionViewSet,
    SiteAccessEvaluateView,
    SiteAccessRuleViewSet,
    WorkerDocumentTypeViewSet,
    WorkerDocumentViewSet,
)
from .views_time import (
    LeaveRequestViewSet,
    LeaveTypeViewSet,
    OvertimeRequestViewSet,
    TimesheetEntryViewSet,
    TimesheetViewSet,
    WorkerAvailabilityView,
)
from .views_worker import (
    WorkerAddressViewSet,
    WorkerEmergencyContactViewSet,
    WorkerViewSet,
)

router = DefaultRouter()

# --- 8.1: Workers & People Directory -----------------------------------------
router.register("workers", WorkerViewSet, basename="workforce-workers")
router.register("worker-addresses", WorkerAddressViewSet, basename="workforce-worker-addresses")
router.register(
    "worker-emergency-contacts",
    WorkerEmergencyContactViewSet,
    basename="workforce-worker-emergency-contacts",
)

# --- 8.2: Trades, Skills & Certifications ------------------------------------
router.register("trades", TradeViewSet, basename="workforce-trades")
router.register("skills", SkillViewSet, basename="workforce-skills")
router.register("worker-skills", WorkerSkillViewSet, basename="workforce-worker-skills")
router.register(
    "certification-types",
    CertificationTypeViewSet,
    basename="workforce-certification-types",
)
router.register(
    "worker-certifications",
    WorkerCertificationViewSet,
    basename="workforce-worker-certifications",
)
router.register(
    "qualification-requirements",
    QualificationRequirementViewSet,
    basename="workforce-qualification-requirements",
)

# --- 8.3: Contractors, Teams & Brigades --------------------------------------
router.register("contractors", WorkforceContractorViewSet, basename="workforce-contractors")
router.register(
    "contractor-worker-links",
    ContractorWorkerLinkViewSet,
    basename="workforce-contractor-worker-links",
)
router.register("teams", WorkTeamViewSet, basename="workforce-teams")
router.register("team-members", WorkTeamMemberViewSet, basename="workforce-team-members")

# --- 8.4: Project/Site Assignments -------------------------------------------
router.register(
    "worker-assignments",
    WorkerAssignmentViewSet,
    basename="workforce-worker-assignments",
)
router.register(
    "team-assignments",
    TeamAssignmentViewSet,
    basename="workforce-team-assignments",
)

# --- 8.5: Shifts, Attendance & Site Presence ----------------------------------
router.register("shift-templates", ShiftTemplateViewSet, basename="workforce-shift-templates")
router.register("shifts", WorkShiftViewSet, basename="workforce-shifts")
router.register(
    "attendance-records",
    AttendanceRecordViewSet,
    basename="workforce-attendance-records",
)

# --- 8.6–8.7: Timesheets, Overtime, Leave & Availability -----------------------
router.register("timesheets", TimesheetViewSet, basename="workforce-timesheets")
router.register(
    "timesheet-entries",
    TimesheetEntryViewSet,
    basename="workforce-timesheet-entries",
)
router.register(
    "overtime-requests",
    OvertimeRequestViewSet,
    basename="workforce-overtime-requests",
)
router.register("leave-types", LeaveTypeViewSet, basename="workforce-leave-types")
router.register("leave-requests", LeaveRequestViewSet, basename="workforce-leave-requests")

# --- 8.8: Documents, Safety & Site Access -------------------------------------
router.register(
    "worker-document-types",
    WorkerDocumentTypeViewSet,
    basename="workforce-worker-document-types",
)
router.register(
    "worker-documents",
    WorkerDocumentViewSet,
    basename="workforce-worker-documents",
)
router.register(
    "safety-inductions",
    SafetyInductionViewSet,
    basename="workforce-safety-inductions",
)
router.register(
    "ppe-requirements",
    PPERequirementViewSet,
    basename="workforce-ppe-requirements",
)
router.register(
    "site-access-rules",
    SiteAccessRuleViewSet,
    basename="workforce-site-access-rules",
)

urlpatterns = [
    # Роҳҳои СОБИТ — ҲАТМАН пеш аз router.urls (доми DefaultRouter-pk).
    # 8.9: analytics/… ва reports/… (эълон дар views_analytics/views_reports).
    *ANALYTICS_URLPATTERNS,
    *REPORT_URLPATTERNS,
    path(
        "projects/<uuid:project_id>/roster/",
        ProjectRosterView.as_view(),
        name="workforce-project-roster",
    ),
    path(
        "availability/",
        WorkerAvailabilityView.as_view(),
        name="workforce-availability",
    ),
    path(
        "attendance/check-in/",
        AttendanceCheckInView.as_view(),
        name="workforce-attendance-check-in",
    ),
    path(
        "attendance/check-out/",
        AttendanceCheckOutView.as_view(),
        name="workforce-attendance-check-out",
    ),
    path(
        "attendance/today/",
        AttendanceTodayView.as_view(),
        name="workforce-attendance-today",
    ),
    path(
        "attendance/presence/",
        SitePresenceView.as_view(),
        name="workforce-attendance-presence",
    ),
    path(
        "attendance/daily-report-comparison/",
        DailyReportComparisonView.as_view(),
        name="workforce-attendance-daily-report-comparison",
    ),
    path(
        "access/evaluate/",
        SiteAccessEvaluateView.as_view(),
        name="workforce-access-evaluate",
    ),
    *router.urls,
]
