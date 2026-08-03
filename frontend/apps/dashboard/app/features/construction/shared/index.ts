// Barrel-и УМУМИИ қабати муштараки модули сохтмон (Phase 5).
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import {
//     ConstructionPageHeader,
//     useConstructionList,
//     useConstructionError,
//   } from "@/app/features/construction/shared";
//
// Дарун панҷ модул ҷамъ мешаванд:
//   * `./components` — компонентҳои ПРЕЗЕНТАТСИОНӢ (маълумот аз prop);
//   * `./hooks`      — хониш, навишт, рӯйхат;
//   * `./errors`     — коркарди 25 коди хатои домен + hook;
//   * `./contracts`  — шаклҳои ВОҚЕИИ serializer-ҳо ва adapter-ҳои онҳо;
//   * `./styles`     — токенҳои оҳанг ва CSS-и муштарак.
//
// *** ЧАРО ҚАБАТИ САХТМОН АЗ ҚАБАТИ CRM ВОБАСТА НЕСТ ***
// `features/crm/shared` матни худро аз калидҳои `crm.*` мегирад ва ба домени
// CRM тааллуқ дорад. Вобастагӣ ба он маънои онро дошт, ки ҳар тағйири агенти
// CRM саҳифаҳои сохтмонро мешиканад ва луғати ду домен ба ҳам мепайвандад.
// Ин ҷо ҳамон НАМУНАҲО такрор мешаванд, вале сарҳад тоза аст.

export * from "./components";
export * from "./hooks";
export * from "./errors";
export * from "./contracts";
export * from "./styles";
