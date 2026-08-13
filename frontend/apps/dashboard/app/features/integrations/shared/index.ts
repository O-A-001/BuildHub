// Barrel-и қабати муштараки МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12).
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import {
//     IntegrationGuard,
//     IntegrationPageHeader,
//     useIntegrationList,
//     useIntegrationError,
//   } from "../../../features/integrations/shared";
//
// Сарҳад ҳамон сарҳади Phase 5–11 аст: ин қабат аз `features/workforce/shared`,
// `features/executive/shared` ва `features/saas/shared` ВОБАСТА НЕСТ —
// намунаҳо такрор мешаванд, вале луғат (`integrations.*`) ва синфҳои CSS
// (`bhin-`) аз они худи домен мебошанд.
//
// ЯГОНА истиснои ошкор дар `./guard.tsx` ҳуҷҷат шудааст: `useEntitlements`
// қабати БАРНОМА аст (провайдер як маротиба дар решаи app васл мешавад) ва
// нусхаи дуюм дархости дуюми `entitlements/` медод.

export * from "./constants";
export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./primitives";
export * from "./chrome";
export * from "./table";
export * from "./dialogs";
export * from "./secret";
export * from "./pickers";
export * from "./charts";
export * from "./guard";
export * from "./docs-data";
