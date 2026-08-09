"""Реестри router-и модули молия (Phase 7).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди Phase 5/6: агентҳои домен viewset-ҳояшонро дар ``views_*.py``
эълон мекунанд ва оркестратор ин ҷо сабт мекунад — то бархӯрди route дар ЯК
ҷо ошкор шавад, на дар runtime.

ТАРТИБ: роҳҳои СОБИТ (``analytics/…``, ``reports/…``) ҲАТМАН пеш аз
``router.urls`` меистанд — вагарна ``DefaultRouter`` калимаи ``analytics``-ро
ҳамчун ``pk`` мегирад (доми Phase 4/5).
"""

from rest_framework.routers import DefaultRouter

from apps.finance.views_budget import (
    BudgetLineViewSet,
    ProjectBudgetViewSet,
)
from apps.finance.views_contract import (
    CommitmentViewSet,
    ContractMilestoneViewSet,
    ContractRevisionViewSet,
    ProjectContractLineViewSet,
    ProjectContractViewSet,
)
from apps.finance.views_estimate import (
    EstimateItemViewSet,
    EstimateSectionViewSet,
    EstimateViewSet,
)
from apps.finance.views_foundation import (
    CostCategoryViewSet,
    CostCenterViewSet,
    CostCodeViewSet,
    FinanceSettingsViewSet,
    FinancialPeriodViewSet,
)

router = DefaultRouter()

# --- W1 (7.1): пойдевор ва кодҳои хароҷот ---
router.register(r"settings", FinanceSettingsViewSet, basename="finance-settings")
router.register(r"cost-categories", CostCategoryViewSet, basename="finance-cost-categories")
router.register(r"cost-codes", CostCodeViewSet, basename="finance-cost-codes")
router.register(r"cost-centers", CostCenterViewSet, basename="finance-cost-centers")
router.register(r"periods", FinancialPeriodViewSet, basename="finance-periods")

# --- W2 (7.2): буҷети лоиҳа ---
router.register(r"budgets", ProjectBudgetViewSet, basename="finance-budgets")
router.register(r"budget-lines", BudgetLineViewSet, basename="finance-budget-lines")

# --- W3 (7.3): смета ва BOQ (як меъморӣ, фарқ дар ``kind``) ---
router.register(r"estimates", EstimateViewSet, basename="finance-estimates")
router.register(r"estimate-sections", EstimateSectionViewSet, basename="finance-estimate-sections")
router.register(r"estimate-items", EstimateItemViewSet, basename="finance-estimate-items")

# --- W4 (7.4): шартномаҳои лоиҳа ва ledger-и ӯҳдадорӣ ---
router.register(r"contracts", ProjectContractViewSet, basename="finance-contracts")
router.register(r"contract-lines", ProjectContractLineViewSet, basename="finance-contract-lines")
router.register(
    r"contract-revisions", ContractRevisionViewSet, basename="finance-contract-revisions"
)
router.register(
    r"contract-milestones", ContractMilestoneViewSet, basename="finance-contract-milestones"
)
router.register(r"commitments", CommitmentViewSet, basename="finance-commitments")

urlpatterns = [
    *router.urls,
]
