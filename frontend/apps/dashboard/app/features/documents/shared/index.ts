// Barrel-и қабати муштараки МАРКАЗИ ҲУҶҶАТ (Phase 13).
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import {
//     DocumentGuard,
//     DocumentPageHeader,
//     useDocumentList,
//     useDocumentError,
//   } from "../../../features/documents/shared";
//
// Сарҳад ҳамон сарҳади Phase 5–12 аст: ин қабат аз `features/construction/shared`,
// `features/integrations/shared` ва `features/saas/shared` ВОБАСТА НЕСТ —
// намунаҳо такрор мешаванд, вале луғат (`documents.*`) ва синфҳои CSS (`bhd-`)
// аз они худи домен мебошанд.
//
// Дар ин домен ҲЕҶ истиснои байнидоменӣ нест: фарқ аз Phase 12, ки
// `useEntitlements`-ро мегирифт, маркази ҳуҷҷат гейти план НАДОРАД ва ба
// `features/saas` ҳеҷ ниёз надорад.

export * from "./constants";
export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./primitives";
export * from "./chrome";
export * from "./table";
export * from "./filters";
export * from "./dialogs";
export * from "./guard";
