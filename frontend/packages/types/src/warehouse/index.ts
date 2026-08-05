// Barrel-и типҳои модули анбор (Phase 6).
//
// Ҳамон қарордоди `construction/index.ts` ва `procurement/index.ts`:
// аз `./common` танҳо номҳои ДОМЕНӢ ошкоро содир мешаванд (дарси TS2303 —
// типҳои базавии аз нав содиршуда набояд боз ба реша бароянд); боқимонда
// бо тартиби алифбоӣ `export *`.

export type {
  WarehouseApiError,
  WarehouseAuditFields,
  WarehouseDomainErrorCode,
  WarehouseErrorCode,
  WarehouseErrorCodeLike,
  WarehouseListParams,
  WarehousePermission,
  WarehouseRowVersionFields,
  WarehouseTransportErrorCode,
  WarehouseVersionBody,
} from "./common";

// `./analytics` ОШКОРО содир мешавад (на `export *`): файл типҳои базавиро
// аз `./common` мехонад ва рӯйхати ошкоро кафолат медиҳад, ки ба реша танҳо
// номҳои ДОМЕНӢ мебароянд (ҳамон эҳтиёти TS2303).
export type {
  WarehouseAnalyticsAppliedFilters,
  WarehouseAnalyticsEnvelope,
  WarehouseAnalyticsQuery,
  WarehouseConsumptionAnalytics,
  WarehouseConsumptionMaterialRow,
  WarehouseConsumptionMonthRow,
  WarehouseConsumptionProjectRow,
  WarehouseMovementAnalytics,
  WarehouseMovementDayRow,
  WarehouseStockAnalytics,
} from "./analytics";
export * from "./catalog";
export * from "./issues";
export * from "./receiving";
export * from "./stock";
