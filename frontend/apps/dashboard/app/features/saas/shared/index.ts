// Barrel-и қабати муштараки ПЛАТФОРМАИ SaaS (Phase 11).
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import {
//     SaasPageHeader,
//     UsageMeter,
//     useSaasList,
//     useSaasError,
//   } from "../../../features/saas/shared";
//
// Сарҳад ҳамон сарҳади Phase 6–10 аст: ин қабат аз `features/workforce/shared`,
// `features/executive/shared` ва ғайра ВОБАСТА НЕСТ — намунаҳо такрор
// мешаванд, вале луғат (`saas.*`) ва синфҳои CSS (`bhsa-`) аз они худи домен
// мебошанд.
//
// *** ИН ҚАБАТРО ГУРӮҲҲОИ ДИГАРИ PHASE 11 НИЗ ИСТИФОДА МЕБАРАНД ***
// (обуна/ҳисоббаробаркунӣ/истифода/танзимоти ширкат/оғози кор). Тағйири имзои
// ҳар export-и ин ҷо экранҳои онҳоро мешиканад — аввал ба нақшаи модул нигоҳ
// кунед, баъд тағйир диҳед.

export * from "./constants";
export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./primitives";
export * from "./chrome";
export * from "./table";
export * from "./dialogs";
export * from "./guard";
export * from "./entitlements";
export * from "./feature-locked";
