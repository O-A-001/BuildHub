"""Barrel-и моделҳои app-и executive (Phase 10 — Маркази назорати роҳбарият).

Ҳамон қарордоди ``apps/portal/models.py`` ва ``apps/workforce/models.py``:
Django моделро танҳо вақте мебинад, ки модули он ҳангоми бор шудани app
import шавад. Ҳар мавҷи Phase 10 файли ``models_<домен>.py``-и худро месозад
ва сатри import-и худро МАҲЗ ҲАМИН ҶО илова мекунад — то ягон модел аз
``makemigrations`` берун намонад.

ДИҚҚАТ: реестри KPI дар ин ҷо НЕСТ ва набояд бошад — он ҷадвал нест, балки
модули коди ``kpi_registry.py`` аст (ниг. docstring-и он).
"""

from __future__ import annotations

from .models_alert import (
    AlertCategory,
    AlertOperator,
    AlertSeverity,
    AlertStatus,
    ExecutiveAlert,
    ExecutiveAlertAcknowledgement,
    ExecutiveAlertAssignment,
    ExecutiveAlertRule,
)
from .models_foundation import (
    ExecutiveDashboardPreference,
    ExecutiveDateRange,
    ExecutiveKPITarget,
    ExecutiveSavedView,
    SavedViewScope,
)
from .models_portfolio import (
    PortfolioStatus,
    ProjectHealthOverride,
    ProjectPortfolio,
    ProjectPortfolioMembership,
)
from .models_risk import (
    MitigationStatus,
    ProjectRisk,
    RiskAssessment,
    RiskCategory,
    RiskLevel,
    RiskMitigationAction,
    RiskReview,
    RiskSource,
    RiskStatus,
    RiskStatusHistory,
    RiskVisibility,
)
from .models_snapshot import (
    ExecutiveSnapshot,
    SnapshotSource,
)

__all__ = [
    "AlertCategory",
    "AlertOperator",
    "AlertSeverity",
    "AlertStatus",
    "ExecutiveAlert",
    "ExecutiveAlertAcknowledgement",
    "ExecutiveAlertAssignment",
    "ExecutiveAlertRule",
    "ExecutiveDashboardPreference",
    "ExecutiveDateRange",
    "ExecutiveKPITarget",
    "ExecutiveSavedView",
    "ExecutiveSnapshot",
    "MitigationStatus",
    "PortfolioStatus",
    "ProjectHealthOverride",
    "ProjectPortfolio",
    "ProjectPortfolioMembership",
    "ProjectRisk",
    "RiskAssessment",
    "RiskCategory",
    "RiskLevel",
    "RiskMitigationAction",
    "RiskReview",
    "RiskSource",
    "RiskStatus",
    "RiskStatusHistory",
    "RiskVisibility",
    "SavedViewScope",
    "SnapshotSource",
]
