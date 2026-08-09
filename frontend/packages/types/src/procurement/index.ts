// Barrel-и типҳои модули таъминот (Phase 6).
//
// `./common` аввал меояд, зеро ҳамаи файлҳои домен аз он вобастаанд; боқимонда
// бо тартиби алифбоӣ — ҳамон қарордоди `construction/index.ts`.
//
// *** ЧАРО `export *` БАРОИ `./common` НЕСТ (дарси TS2303-и Phase 5) ***
// `./common` типҳои БАЗАВИИ `packages/types/src/index.ts`-ро аз нав содир
// мекунад. Агар barrel онҳоро БОЗ ба реша барорад, реша alias-и худро аз нав
// содир мекунад ва TypeScript `TS2303: Circular definition of import alias`
// медиҳад. Барои ҳамин аз `./common` танҳо номҳои ДОМЕНӢ ошкоро содир
// мешаванд.

export type {
  ProcurementApiError,
  ProcurementAuditFields,
  ProcurementDomainErrorCode,
  ProcurementErrorCode,
  ProcurementErrorCodeLike,
  ProcurementListParams,
  ProcurementPermission,
  ProcurementTransitionBody,
  ProcurementTransportErrorCode,
  ProcurementVersionBody,
} from "./common";

// `./analytics` ОШКОРО содир мешавад (на `export *`): файл типҳои базавиро
// аз `./common` мехонад ва рӯйхати ошкоро кафолат медиҳад, ки ба реша танҳо
// номҳои ДОМЕНӢ мебароянд (ҳамон эҳтиёти TS2303).
export type {
  ProcurementAnalyticsAppliedFilters,
  ProcurementAnalyticsEnvelope,
  ProcurementAnalyticsQuery,
  ProcurementOrderAnalytics,
  ProcurementOrderMonthRow,
  ProcurementSummary,
  ProcurementSupplierAnalytics,
  ProcurementSupplierRow,
} from "./analytics";
export * from "./foundation";
export * from "./orders";
export * from "./requests";
export * from "./suppliers";
