"""Реестри router-и модули молия (Phase 7).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди Phase 5/6: агентҳои домен viewset-ҳояшонро дар ``views_*.py``
эълон мекунанд ва оркестратор ин ҷо сабт мекунад — то бархӯрди route дар ЯК
ҷо ошкор шавад, на дар runtime.

ТАРТИБ: роҳҳои СОБИТ (``projects/…``, ``analytics/…``, ``reports/…``) ҲАТМАН
пеш аз ``router.urls`` меистанд — вагарна ``DefaultRouter`` калимаи аввали
роҳро ҳамчун ``pk`` мегирад (доми Phase 4/5).
"""

from rest_framework.routers import DefaultRouter

from apps.finance.views_analytics import ANALYTICS_URLPATTERNS
from apps.finance.views_budget import (
    BudgetLineViewSet,
    ProjectBudgetViewSet,
)
from apps.finance.views_change_order import (
    ChangeOrderImpactViewSet,
    ChangeOrderLineViewSet,
    ChangeOrderViewSet,
)
from apps.finance.views_contract import (
    CommitmentViewSet,
    ContractMilestoneViewSet,
    ContractRevisionViewSet,
    ProjectContractLineViewSet,
    ProjectContractViewSet,
)
from apps.finance.views_cost import (
    CostAllocationViewSet,
    CostTransferViewSet,
    ProjectCostTransactionViewSet,
)
from apps.finance.views_estimate import (
    EstimateItemViewSet,
    EstimateSectionViewSet,
    EstimateViewSet,
)
from apps.finance.views_forecast import FORECAST_URLPATTERNS
from apps.finance.views_foundation import (
    CostCategoryViewSet,
    CostCenterViewSet,
    CostCodeViewSet,
    FinanceSettingsViewSet,
    FinancialPeriodViewSet,
)
from apps.finance.views_invoice import (
    PaymentAllocationViewSet,
    PaymentRecordViewSet,
    VendorInvoiceLineViewSet,
    VendorInvoiceViewSet,
)
from apps.finance.views_reports import REPORT_URLPATTERNS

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

# --- W5 (7.5): ҳисобнома, мутобиқати сеҷониба ва пардохт ---
# Тақсим (``payment-allocations``) реестри ҶУДО ва ТАНҲО-ХОНДАН аст: сатри он
# фақат аз худи пардохт таваллуд мешавад — ниг. ``PaymentAllocationViewSet``.
router.register(r"invoices", VendorInvoiceViewSet, basename="finance-invoices")
router.register(r"invoice-lines", VendorInvoiceLineViewSet, basename="finance-invoice-lines")
router.register(r"payments", PaymentRecordViewSet, basename="finance-payments")
router.register(
    r"payment-allocations", PaymentAllocationViewSet, basename="finance-payment-allocations"
)

# --- W6 (7.6): хароҷоти воқеӣ, тақсим ва интиқол ---
# Се ченаки ҶУДО (accrual/actual/cash) дар ЯК реестр зиндагӣ мекунанд ва бо
# филтри ``?basis=`` ҷудо мешаванд — ниг. ``models_cost``.
router.register(
    r"cost-transactions", ProjectCostTransactionViewSet, basename="finance-cost-transactions"
)
router.register(r"cost-allocations", CostAllocationViewSet, basename="finance-cost-allocations")
router.register(r"cost-transfers", CostTransferViewSet, basename="finance-cost-transfers")

# --- W8 (7.8): фармоиши тағйирот ва ислоҳи буҷет ---
router.register(r"change-orders", ChangeOrderViewSet, basename="finance-change-orders")
router.register(
    r"change-order-lines", ChangeOrderLineViewSet, basename="finance-change-order-lines"
)
router.register(
    r"change-order-impacts", ChangeOrderImpactViewSet, basename="finance-change-order-impacts"
)

urlpatterns = [
    # --- W7 (7.7): пешбинӣ, тафовут ва ҷараёни пул ---
    # Роҳҳои СОБИТи ба лоиҳа басташуда. ҲАТМАН ПЕШ аз ``router.urls``: вагарна
    # ``DefaultRouter`` калимаи ``projects``-ро ҳамчун ``pk`` мегирад.
    *FORECAST_URLPATTERNS,
    # --- W9 (7.9): analytics, ҳисобот ва огоҳиҳо ---
    # Ҳамон сабаб: ``analytics``/``reports`` калимаҳои СОБИТанд ва набояд ба
    # ``DefaultRouter`` ҳамчун ``pk``-и захира афтанд.
    *ANALYTICS_URLPATTERNS,
    *REPORT_URLPATTERNS,
    *router.urls,
]
