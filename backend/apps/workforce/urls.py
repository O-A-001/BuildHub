"""Реестри router-и модули workforce (Phase 8).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди Phase 5–7: агентҳои домен viewset-ҳоро дар ``views_*.py``
эълон мекунанд ва оркестратор ин ҷо сабт мекунад.

ТАРТИБ: роҳҳои СОБИТ (``analytics/…``, ``reports/…``, ``attendance/check-in/``)
ҲАТМАН пеш аз ``router.urls`` меистанд (доми DefaultRouter-pk-и Phase 4/5).
"""

from rest_framework.routers import DefaultRouter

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

urlpatterns = [
    *router.urls,
]
