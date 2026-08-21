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
from .views_assignment import ConstructionRoleAssignmentViewSet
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
from .views_schedule import SCHEDULE_URLPATTERNS
from .views_task import ConstructionTaskViewSet
from .views_wbs import (
    ConstructionLocationViewSet,
    ConstructionProjectWbsViewSet,
    WbsNodeViewSet,
    WbsTemplateViewSet,
)

# ЭЗОҲ: аз `views_schedule` ТАНҲО `SCHEDULE_URLPATTERNS` ворид мешавад.
# ViewSet-ҳои ҷадвал қасдан ворид намешаванд — онҳо роҳҳои худро дар ҳамон
# рӯйхат эълон мекунанд (сабаби пурра дар банди 5.2-и поён).
router = DefaultRouter()

# --- 5.1 WBS, ҷойгиршавӣ ва шаблонҳо ---
router.register("wbs", WbsNodeViewSet, basename="construction-wbs")
router.register("locations", ConstructionLocationViewSet, basename="construction-location")
router.register("templates", WbsTemplateViewSet, basename="construction-template")

# --- 5.2 Ҷадвал, marra ва вобастагиҳо ---
#
# *** ЧАРО ИН ПАНҶ VIEWSET ДАР ROUTER САБТ НАМЕШАВАНД ***
#
# Пештар ин ҷо панҷ сатри `router.register(...)` буд — `schedules`,
# `schedule-entries`, `milestones`, `dependencies`, `baselines`. Ҳамаи онҳо
# `ProjectScopedMixin`-ро мерос мегиранд, ки лоиҳаро аз `kwargs["project_id"]`
# мегирад. Роҳи ҲАМВОРИ router ин kwarg-ро надорад, бинобар ин ҳар даъват
# `KeyError: 'project_id'` → **HTTP 500** медод — ҳам рӯйхат, ҳам detail бо
# UUID-и воқеӣ. Ин ~20 амалиёти нашршудаи OpenAPI буд, ки ҲЕҶ ГОҲ кор
# накардааст (аз commit-и аввали Phase 5).
#
# Қарор: роҳҳои ҳамворро ХОРИҶ кардан, на «ислоҳ» кардан. Сабаб:
#   1. Ҳар 20 амалиёт аллакай дар `SCHEDULE_URLPATTERNS` ҳамтои nested дорад
#      (`projects/{project_id}/…`), ки КОР МЕКУНАД ва ҳамон serializer-ҳоро
#      истифода мебарад — яъне ҳеҷ функсия гум намешавад.
#   2. Ин домен ба лоиҳа scoped аст: ҷадвал, marra ва граф берун аз лоиҳа
#      маъно надоранд. Рӯйхати ҳамвор бояд лоиҳаро аз `?project=` мегирифт —
#      ин ҳамон scope-ро дар ду ҷои гуногун такрор мекард ва дарвозаи дуюми
#      tenant-ро месохт, ки касе онро намесанҷид.
#   3. Ҳамворҳо ҳатто номи роҳро бо nested-ҳо ЯКХЕЛА месохтанд
#      (`construction-milestone-list` ва ғ.). `reverse` танҳо аз рӯи kwargs
#      онҳоро ҷудо мекард — доми хомӯш барои ҳар коде, ки бе `project_id`
#      `reverse` мекунад.
#
# Гейти регрессия: `tests/test_construction_schedule_routes.py` — он роҳҳоро
# ВОҚЕАН даъват мекунад (на схемаро месанҷад) ва талаб мекунад, ки ҳамвор 404
# диҳад ва nested 200.

# --- Таъиноти нақши лоиҳа (доираи лоиҳа барои ҲАМАИ доменҳо) ---
#
# *** ЧАРО ИН РОҲ ДАР ``construction`` АСТ, ГАРЧАНДЕ БА ҲАМА ТААЛЛУҚ ДОРАД ***
#
# Ҷадвали ``ConstructionRoleAssignment`` таърихан дар ин app зиндагӣ мекунад
# ва ``authz.assigned_project_ids`` маҳз онро мехонад. Кӯчонидани модел як
# миграцияи вазнин мешуд ва ҳеҷ чизро дар рафтор тағйир намедод, бинобар ин
# роҳ ҳам ҳамон ҷо монд. ЭЗОҲ: худи viewset ҚАСДАН ``RequiresFeature``
# надорад — сабаби пурра дар ``views_assignment.py``.
router.register(
    "role-assignments",
    ConstructionRoleAssignmentViewSet,
    basename="construction-role-assignment",
)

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
