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

__all__ = [
    "ExecutiveDashboardPreference",
    "ExecutiveDateRange",
    "ExecutiveKPITarget",
    "ExecutiveSavedView",
    "PortfolioStatus",
    "ProjectHealthOverride",
    "ProjectPortfolio",
    "ProjectPortfolioMembership",
    "SavedViewScope",
]
