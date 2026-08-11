// Barrel-и гурӯҳи ХАВФ (Phase 10.5).
//
// Гурӯҳ аз `features/executive/inbox` ҶУДО аст ва баръакс: онҳо ду домени
// мустақил доранд (феҳрист бо баҳогузорӣ ва матритса — дар як тараф, огоҳӣ
// ва қуттии корӣ — дар тарафи дигар). Ягона нуқтаи муштарак қабати
// `features/executive/shared` мебошад.
//
// Саҳифаҳои `app/(protected)/executive/*` ТУНУКанд: танҳо `default export`,
// `ExecutiveGuard` ва як компоненти ин ҷо.

export {
  impactCode,
  impactFromCode,
  isOpenRisk,
  likelihoodCode,
  previewExposure,
  probabilityFromCode,
  reasonRequired,
  toMatrixCells,
} from "./format";
export { ExecutiveRiskCreateView } from "./risk-new-view";
export { ExecutiveRiskDetailView } from "./risk-detail-view";
export { ExecutiveRiskMatrixView } from "./risk-matrix-view";
export { ExecutiveRisksView } from "./risks-view";
