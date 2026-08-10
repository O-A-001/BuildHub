// Barrel-и қабати муштараки модули МОЛИЯ (Phase 7).
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import {
//     FinancePageHeader,
//     MoneyDisplay,
//     useFinanceList,
//     useFinanceError,
//   } from "../../../features/finance/shared";
//
// Сарҳад ҳамон сарҳади Phase 6 аст: ин қабат аз `features/procurement/shared`
// ВОБАСТА НЕСТ — намунаҳо такрор мешаванд, вале луғат (`finance.*`) ва синфҳои
// CSS (`bhf-`) аз они худи домен мебошанд.
//
// *** ИН ҚАБАТРО АГЕНТҲОИ ДИГАРИ PHASE 7 НИЗ ИСТИФОДА МЕБАРАНД ***
// Тағйири imzo-и ҳар export-и ин ҷо экранҳои шартнома/ҳисобнома/хароҷотро
// мешиканад — аввал ба нақшаи модул нигоҳ кунед, баъд тағйир диҳед.

export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./primitives";
export * from "./chrome";
export * from "./table";
export * from "./dialogs";
export * from "./guard";
