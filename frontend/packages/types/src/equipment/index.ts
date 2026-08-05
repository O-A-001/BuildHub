// Barrel-и типҳои модули таҷҳизот (Phase 6.8).
//
// Ҳамон қарордоди `construction/index.ts`: аз `./common` танҳо номҳои
// ДОМЕНӢ ошкоро содир мешаванд (дарси TS2303 — типҳои базавии аз нав
// содиршуда набояд боз ба реша бароянд); боқимонда `export *`.

export type {
  EquipmentApiError,
  EquipmentAuditFields,
  EquipmentDomainErrorCode,
  EquipmentErrorCode,
  EquipmentErrorCodeLike,
  EquipmentListParams,
  EquipmentRowVersionFields,
  EquipmentTransportErrorCode,
  EquipmentVersionBody,
} from "./common";

// `./analytics` ОШКОРО содир мешавад (на `export *`): файл типҳои базавиро
// аз `./common` мехонад ва рӯйхати ошкоро кафолат медиҳад, ки ба реша танҳо
// номҳои ДОМЕНӢ мебароянд (ҳамон эҳтиёти TS2303).
export type {
  EquipmentAnalytics,
  EquipmentAnalyticsAppliedFilters,
  EquipmentAnalyticsQuery,
} from "./analytics";
export * from "./equipment";
export * from "./maintenance";
