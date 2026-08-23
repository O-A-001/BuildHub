// Barrel-и қабати муштараки модули ҚУВВАИ КОРӢ (Phase 8).
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import {
//     WorkforcePageHeader,
//     MaskedField,
//     useWorkforceList,
//     useWorkforceError,
//   } from "../../../features/workforce/shared";
//
// Сарҳад ҳамон сарҳади Phase 6/7 аст: ин қабат аз `features/finance/shared`
// ВОБАСТА НЕСТ — намунаҳо такрор мешаванд, вале луғат (`workforce.*`) ва
// синфҳои CSS (`bhwf-`) аз они худи домен мебошанд.
//
// *** ИН ҚАБАТРО ГУРӮҲҲОИ ДИГАРИ PHASE 8 НИЗ ИСТИФОДА МЕБАРАНД ***
// (ҳозирӣ/корвақт/рухсатӣ/бехатарӣ/analytics). Тағйири imzo-и ҳар export-и ин
// ҷо экранҳои онҳоро мешиканад — аввал ба нақшаи модул нигоҳ кунед, баъд
// тағйир диҳед.

export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./primitives";
export * from "./chrome";
export * from "./table";
export * from "./dialogs";
export * from "./guard";
