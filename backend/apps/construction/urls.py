"""Реестри роҳҳои модули сохтмон (Phase 5).

*** ЧАРО ИН ФАЙЛ ТАНҲО БА ОРКЕСТРАТОР ТААЛЛУҚ ДОРАД ***

Дар Phase 4 маҳз файли монанди ин (``urls_public.py``) нуқтаи бархӯрди ҳамаи
агентҳо буд: ҳар кас роҳи худро илова мекард ва тартиб ноаён вайрон мешуд —
``filter-options`` ҳамчун slug гирифта мешуд ва саҳифаи филтрҳо 404 медод.
Ин ҷо ҳамон қоида амал мекунад: агентҳо ViewSet менависанд, вале сабти роҳ
ЯК ҷо мемонад.

ТАРТИБ МУҲИМ АСТ: роҳҳои СОБИТ (``SCHEDULE_URLPATTERNS``) ПЕШ аз router
меистанд, вагарна ``DefaultRouter`` сегменти собитро ҳамчун ``pk`` мегирад.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views_analytics import ANALYTICS_URLPATTERNS
from .views_daily import DailySiteReportViewSet
from .views_defect import ConstructionDefectViewSet
from .views_document import ConstructionDocumentViewSet, DocumentTransmittalViewSet
from .views_inspection import (
    InspectionTemplateViewSet,
    InspectionViewSet,
    QualityCertificateViewSet,
)
from .views_progress import (
    ProgressEvidenceViewSet,
    ProgressMeasurementViewSet,
    ProgressUpdateViewSet,
    ProjectProgressViewSet,
)
from .views_schedule import (
    SCHEDULE_URLPATTERNS,
    ConstructionMilestoneViewSet,
    ProjectScheduleViewSet,
    ScheduleBaselineViewSet,
    ScheduleEntryViewSet,
    TaskDependencyViewSet,
)
from .views_task import ConstructionTaskViewSet
from .views_wbs import (
    ConstructionLocationViewSet,
    ConstructionProjectWbsViewSet,
    WbsNodeViewSet,
    WbsTemplateViewSet,
)

router = DefaultRouter()

# --- 5.1 WBS, ҷойгиршавӣ ва шаблонҳо ---
router.register("wbs", WbsNodeViewSet, basename="construction-wbs")
router.register("locations", ConstructionLocationViewSet, basename="construction-location")
router.register("templates", WbsTemplateViewSet, basename="construction-template")

# --- 5.2 Ҷадвал, marra ва вобастагиҳо ---
router.register("schedules", ProjectScheduleViewSet, basename="construction-schedule")
router.register("schedule-entries", ScheduleEntryViewSet, basename="construction-schedule-entry")
router.register("milestones", ConstructionMilestoneViewSet, basename="construction-milestone")
router.register("dependencies", TaskDependencyViewSet, basename="construction-dependency")
router.register("baselines", ScheduleBaselineViewSet, basename="construction-baseline")

# --- 5.3 Вазифаҳо ---
router.register("tasks", ConstructionTaskViewSet, basename="construction-task")

# --- 5.4 Ҳисоботи рӯзона ---
router.register("daily-reports", DailySiteReportViewSet, basename="construction-daily-report")

# --- 5.5 Пешрафт ---
router.register("progress-updates", ProgressUpdateViewSet, basename="construction-progress-update")
router.register("measurements", ProgressMeasurementViewSet, basename="construction-measurement")
router.register(
    "progress-evidence", ProgressEvidenceViewSet, basename="construction-progress-evidence"
)

# --- 5.6 Санҷиш ва сифат ---
router.register(
    "inspection-templates", InspectionTemplateViewSet, basename="construction-inspection-template"
)
router.register("inspections", InspectionViewSet, basename="construction-inspection")
router.register("certificates", QualityCertificateViewSet, basename="construction-certificate")

# --- 5.7 Нуқсҳо ---
router.register("defects", ConstructionDefectViewSet, basename="construction-defect")

# --- 5.8 Ҳуҷҷатҳо ---
router.register("documents", ConstructionDocumentViewSet, basename="construction-document")
router.register("transmittals", DocumentTransmittalViewSet, basename="construction-transmittal")

#: Роҳҳои лоиҳа-scoped, ки бо ``projects/<uuid>/…`` мераванд. Онҳо низ ПЕШ аз
#: router меистанд: ``projects`` сегменти собит аст ва набояд ҳамчун ``pk``-и
#: ягон router гирифта шавад.
_PROJECT_SCOPED = [
    path(
        "projects/<uuid:project_id>/wbs/",
        ConstructionProjectWbsViewSet.as_view({"get": "list", "post": "create"}),
        name="construction-project-wbs",
    ),
    path(
        "projects/<uuid:project_id>/wbs/reorder/",
        ConstructionProjectWbsViewSet.as_view({"post": "reorder"}),
        name="construction-project-wbs-reorder",
    ),
    # ЭЗОҲ: `ProjectProgressViewSet` қасдан `retrieve` НАДОРАД — рӯйхати
    # лоиҳаҳо дар `apps.projects` аст ва такрори он ду манбаи ҳақиқат медод.
    # Номи action бояд АЙНАН бо методи viewset мувофиқ бошад, вагарна
    # `manage.py spectacular` бо `AttributeError` меафтад (маҳз ҳамин рӯй дод).
    path(
        "projects/<uuid:project_id>/progress/",
        ProjectProgressViewSet.as_view({"get": "progress"}),
        name="construction-project-progress",
    ),
    path(
        "projects/<uuid:project_id>/progress/snapshots/",
        ProjectProgressViewSet.as_view({"get": "snapshots", "post": "capture_snapshot"}),
        name="construction-project-progress-snapshots",
    ),
]

urlpatterns: list = [
    # Analytics ва timeline — роҳҳои СОБИТ, бинобар ин пеш аз router.
    *ANALYTICS_URLPATTERNS,
    *SCHEDULE_URLPATTERNS,
    *_PROJECT_SCOPED,
    path("", include(router.urls)),
]
