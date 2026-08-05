// Композитсияи API-и модули анбор (Phase 6) — ҳамон нақшаи
// `construction/index.ts`: як seam-и `WarehouseHttp`, калидҳо аз рӯи МЕНЮ.

import { createWarehouseAnalyticsApi } from "./analytics";
import {
  createMaterialBarcodesApi,
  createMaterialCategoriesApi,
  createMaterialsApi,
  createUnitConversionsApi,
  createWarehouseUnitsApi,
} from "./catalog";
import {
  createMaterialConsumptionsApi,
  createMaterialIssuesApi,
  createMaterialReturnsApi,
  createMaterialWastesApi,
} from "./issues";
import {
  createGoodsReceiptsApi,
  createReceivingInspectionsApi,
  createSupplierReturnsApi,
} from "./receiving";
import {
  createStockCountsApi,
  createStockItemsApi,
  createStockMovementsApi,
  createStockReservationsApi,
  createStockTransfersApi,
  createWarehouseLocationsApi,
  createWarehousesApi,
} from "./stock";
import type { WarehouseHttp } from "./http";

export function createWarehouseApi(http: WarehouseHttp) {
  return {
    // 6.3 — феҳристи мавод
    units: createWarehouseUnitsApi(http),
    unitConversions: createUnitConversionsApi(http),
    materialCategories: createMaterialCategoriesApi(http),
    materials: createMaterialsApi(http),
    materialBarcodes: createMaterialBarcodesApi(http),

    // 6.4 — ядрои захира
    warehouses: createWarehousesApi(http),
    locations: createWarehouseLocationsApi(http),
    stockItems: createStockItemsApi(http),
    movements: createStockMovementsApi(http),
    transfers: createStockTransfersApi(http),
    reservations: createStockReservationsApi(http),
    stockCounts: createStockCountsApi(http),

    // 6.6 — қабули мол
    goodsReceipts: createGoodsReceiptsApi(http),
    receivingInspections: createReceivingInspectionsApi(http),
    supplierReturns: createSupplierReturnsApi(http),

    // 6.7 — додан/истеъмол/баргардонӣ/партов
    materialIssues: createMaterialIssuesApi(http),
    materialConsumptions: createMaterialConsumptionsApi(http),
    materialReturns: createMaterialReturnsApi(http),
    materialWastes: createMaterialWastesApi(http),

    // 6.9 — analytics (роҳҳои собити ПЕШ аз router)
    analytics: createWarehouseAnalyticsApi(http),
  };
}

export type WarehouseApi = ReturnType<typeof createWarehouseApi>;

export type { WarehouseHttp } from "./http";
export { WAREHOUSE_ROOT } from "./http";

export * from "./analytics";
export * from "./catalog";
export * from "./issues";
export * from "./receiving";
export * from "./stock";
