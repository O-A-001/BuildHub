// Композитсияи API-и модули таъминот (Phase 6) — ҳамон нақшаи
// `construction/index.ts`: як seam-и `ProcurementHttp` ва калидҳо аз рӯи
// сохтори МЕНЮ.

import { createProcurementAnalyticsApi } from "./analytics";
import {
  createApprovalPoliciesApi,
  createProcurementSettingsApi,
} from "./foundation";
import {
  createDeliverySchedulesApi,
  createPurchaseOrderLinesApi,
  createPurchaseOrdersApi,
  createSupplierDeliveriesApi,
} from "./orders";
import {
  createMaterialRequirementsApi,
  createPurchaseRequestLinesApi,
  createPurchaseRequestsApi,
  createRfqsApi,
  createSupplierQuotationsApi,
} from "./requests";
import {
  createSupplierAddressesApi,
  createSupplierCategoriesApi,
  createSupplierContactsApi,
  createSupplierContractsApi,
  createSupplierDocumentsApi,
  createSupplierEvaluationsApi,
  createSuppliersApi,
} from "./suppliers";
import type { ProcurementHttp } from "./http";

export function createProcurementApi(http: ProcurementHttp) {
  return {
    // 6.1 — пойдевор
    settings: createProcurementSettingsApi(http),
    approvalPolicies: createApprovalPoliciesApi(http),

    // 6.2 — таъминкунандагон
    suppliers: createSuppliersApi(http),
    supplierCategories: createSupplierCategoriesApi(http),
    supplierContacts: createSupplierContactsApi(http),
    supplierAddresses: createSupplierAddressesApi(http),
    supplierDocuments: createSupplierDocumentsApi(http),
    supplierEvaluations: createSupplierEvaluationsApi(http),
    supplierContracts: createSupplierContractsApi(http),

    // 6.5 — талабот, PR, RFQ, нархномаҳо
    materialRequirements: createMaterialRequirementsApi(http),
    purchaseRequests: createPurchaseRequestsApi(http),
    purchaseRequestLines: createPurchaseRequestLinesApi(http),
    rfqs: createRfqsApi(http),
    supplierQuotations: createSupplierQuotationsApi(http),

    // 6.6 — PO ва интиқолҳо
    purchaseOrders: createPurchaseOrdersApi(http),
    purchaseOrderLines: createPurchaseOrderLinesApi(http),
    deliverySchedules: createDeliverySchedulesApi(http),
    supplierDeliveries: createSupplierDeliveriesApi(http),

    // 6.9 — analytics (роҳҳои собити ПЕШ аз router)
    analytics: createProcurementAnalyticsApi(http),
  };
}

export type ProcurementApi = ReturnType<typeof createProcurementApi>;

export type { ProcurementHttp } from "./http";
export { PROCUREMENT_ROOT } from "./http";

export * from "./analytics";
export * from "./foundation";
export * from "./orders";
export * from "./requests";
export * from "./suppliers";
