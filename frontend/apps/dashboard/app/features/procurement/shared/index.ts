// Barrel-и қабати муштараки модули таъминот (Phase 6).
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import {
//     ProcurementPageHeader,
//     useProcurementList,
//     useProcurementError,
//   } from "../../../features/procurement/shared";
//
// Сарҳад ҳамон сарҳади Phase 5 аст: ин қабат аз `features/construction/shared`
// ВОБАСТА НЕСТ — намунаҳо такрор мешаванд, вале луғат (`procurement.*`) ва
// синфҳои CSS (`bhp-`) аз они худи домен мебошанд.

export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./primitives";
export * from "./chrome";
export * from "./table";
export * from "./dialogs";
export * from "./guard";
