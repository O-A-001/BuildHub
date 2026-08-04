// Barrel-и типҳои модули сохтмон (Phase 5).
//
// `./common` аввал меояд, зеро ҳамаи файлҳои домен аз он вобастаанд; боқимонда
// бо тартиби алифбоӣ, то ҳангоми илова кардани файли нав ҷои он бешубҳа бошад
// ва ду agent дар як сатр бархӯрд накунанд.
//
// ЭЗОҲ БАРОИ AGENT-ҳои ДОМЕН: типи муштаракро дар файли домени худ такрор
// НАСОЗЕД — онро аз `./common` гиред. Ду эълони як ном дар ду файл ба хатои
// «has already exported a member» дар ҳамин barrel меорад.
//
// ЭЗОҲИ ДУЮМ: ин barrel аз `packages/types/src/index.ts` бо `export *` берун
// меравад, бинобар ин ҳар ном бояд дар ТАМОМИ пакет ягона бошад. Барои ҳамин
// типҳои домен префикси возеҳ доранд (`Construction*`, `Wbs*`, `Defect*`, …):
// `Project`, `Building`, `Floor`, `DownloadUrl` ва `ConstructionType` аллакай
// дар Phase 1-2 банд шудаанд.

// *** ЧАРО `export *` НЕСТ ***
// `./common` типҳои БАЗАВИИ `packages/types/src/index.ts`-ро аз нав содир
// мекунад, то модулҳои ҳамсояи ҳамин папка онҳоро аз як ҷо гиранд. Агар
// barrel онҳоро БОЗ ба реша барорад, реша alias-и худро аз нав содир мекунад
// ва TypeScript `TS2303: Circular definition of import alias` медиҳад — ҳамон
// ҳолат ҳангоми илова шудани домени ДУЮМ (`./crm` аллакай ҳамин корро
// мекард) пайдо шуд.
export type {
  ConstructionApiError,
  ConstructionDownloadUrl,
  ConstructionErrorCode,
  ConstructionErrorCodeLike,
  ConstructionHistoryCore,
  ConstructionListParams,
  ConstructionPermission,
  ConstructionPresignedUpload,
  ConstructionVersionBody,
} from "./common";

export * from "./analytics";
export * from "./daily-reports";
export * from "./defects";
export * from "./documents";
export * from "./inspections";
export * from "./progress";
export * from "./schedule";
export * from "./tasks";
export * from "./wbs";
