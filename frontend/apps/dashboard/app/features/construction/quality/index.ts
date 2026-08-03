// Barrel-и бахши «пешрафт, санҷиш ва нуқс» (Phase 5.5–5.7).
//
// Саҳифаҳо ЯК роҳи ворид доранд:
//
//   import { QualityGuard, useDefectList, qualityRoutes }
//     from "@/app/features/construction/quality";
//
// Дарун шаш модул ҷамъ мешаванд:
//   * `./constants`  — роҳҳо, иҷозатҳо, enum-ҳо, пешфарзи филтрҳо;
//   * `./contracts`  — adapter-ҳои сатри serializer -> шакли муштарак;
//   * `./hooks`      — хониш (рӯйхат ва тафсилот);
//   * `./components` — компонентҳои махсуси домен;
//   * `./styles`     — CSS-и бахш.
//
// Қабати МУШТАРАК (`../shared`) ин ҷо аз нав экспорт НАМЕШАВАД: саҳифа онро
// мустақиман ворид мекунад. Ду роҳи ворид барои як компонент маънои он дошт,
// ки `ConstructionDialog` ду маротиба ба bundle меафтад.

export * from "./constants";
export * from "./contracts";
export * from "./hooks";
export * from "./components";
export * from "./upload";
export { useQualityStyles } from "./styles";
