// Композитсияи API-и модули молия (Phase 7) — ҳамон нақшаи
// `procurement/index.ts`: як seam-и `FinanceHttp` ва калидҳо аз рӯи сохтори
// МЕНЮ (7.1 -> 7.9).

import { createFinanceAnalyticsApi, createFinanceReportsApi } from "./analytics";
import { createBudgetLinesApi, createProjectBudgetsApi } from "./budget";
import {
  createChangeOrderImpactsApi,
  createChangeOrderLinesApi,
  createChangeOrdersApi,
} from "./change-order";
import {
  createCommitmentsApi,
  createContractMilestonesApi,
  createContractRevisionsApi,
  createProjectContractLinesApi,
  createProjectContractsApi,
} from "./contract";
import {
  createCostAllocationsApi,
  createCostTransfersApi,
  createProjectCostTransactionsApi,
} from "./cost";
import {
  createEstimateItemsApi,
  createEstimateSectionsApi,
  createEstimatesApi,
} from "./estimate";
import { createFinanceForecastApi } from "./forecast";
import {
  createCostCategoriesApi,
  createCostCentersApi,
  createCostCodesApi,
  createFinanceSettingsApi,
  createFinancialPeriodsApi,
} from "./foundation";
import {
  createPaymentAllocationsApi,
  createPaymentRecordsApi,
  createVendorInvoiceLinesApi,
  createVendorInvoicesApi,
} from "./invoice";
import type { FinanceHttp } from "./http";

export function createFinanceApi(http: FinanceHttp) {
  return {
    // 7.1 — пойдевор
    settings: createFinanceSettingsApi(http),
    costCategories: createCostCategoriesApi(http),
    costCodes: createCostCodesApi(http),
    costCenters: createCostCentersApi(http),
    periods: createFinancialPeriodsApi(http),

    // 7.2 — буҷет
    budgets: createProjectBudgetsApi(http),
    budgetLines: createBudgetLinesApi(http),

    // 7.3 — смета ва BOQ
    estimates: createEstimatesApi(http),
    estimateSections: createEstimateSectionsApi(http),
    estimateItems: createEstimateItemsApi(http),

    // 7.4 — шартнома ва ledger-и ӯҳдадорӣ
    contracts: createProjectContractsApi(http),
    contractLines: createProjectContractLinesApi(http),
    contractRevisions: createContractRevisionsApi(http),
    contractMilestones: createContractMilestonesApi(http),
    commitments: createCommitmentsApi(http),

    // 7.5 — ҳисобнома ва пардохт
    invoices: createVendorInvoicesApi(http),
    invoiceLines: createVendorInvoiceLinesApi(http),
    payments: createPaymentRecordsApi(http),
    paymentAllocations: createPaymentAllocationsApi(http),

    // 7.6 — хароҷоти воқеӣ, тақсим ва интиқол
    costTransactions: createProjectCostTransactionsApi(http),
    costAllocations: createCostAllocationsApi(http),
    costTransfers: createCostTransfersApi(http),

    // 7.7 — пешбинӣ, snapshot ва ҷадвали пул (роҳҳои СОБИТ)
    forecast: createFinanceForecastApi(http),

    // 7.8 — фармоиши тағйирот
    changeOrders: createChangeOrdersApi(http),
    changeOrderLines: createChangeOrderLinesApi(http),
    changeOrderImpacts: createChangeOrderImpactsApi(http),

    // 7.9 — analytics ва ҳисоботҳо (роҳҳои СОБИТи ПЕШ аз router)
    analytics: createFinanceAnalyticsApi(http),
    reports: createFinanceReportsApi(http),
  };
}

export type FinanceApi = ReturnType<typeof createFinanceApi>;

export type { FinanceHttp } from "./http";
export { FINANCE_ROOT } from "./http";

export * from "./analytics";
export * from "./budget";
export * from "./change-order";
export * from "./contract";
export * from "./cost";
export * from "./estimate";
export * from "./forecast";
export * from "./foundation";
export * from "./invoice";
