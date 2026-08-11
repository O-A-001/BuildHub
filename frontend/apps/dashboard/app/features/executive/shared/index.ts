// Barrel-и қабати муштараки МАРКАЗИ ИДОРАИ РОҲБАРӢ (Phase 10).
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import {
//     ExecutivePageHeader,
//     KPICard,
//     ChartWithTable,
//     useExecutiveList,
//     useExecutiveError,
//   } from "../../../features/executive/shared";
//
// Сарҳад ҳамон сарҳади Phase 7/8/9 аст: ин қабат аз
// `features/workforce/shared` ва `features/customers/shared` ВОБАСТА НЕСТ —
// намунаҳо такрор мешаванд, вале луғат (`executive.*`) ва синфҳои CSS
// (`bhx-`) аз они худи домен мебошанд. Ин қоидаи ошкори лоиҳа аст ва се бор
// (finance -> workforce -> customers) тасдиқ шудааст.
//
// *** ИН ҚАБАТРО ГУРӮҲҲОИ ДИГАРИ PHASE 10 НИЗ ИСТИФОДА МЕБАРАНД ***
// (company, portfolio, sales, financial, operations, workforce, customers,
// risks, alerts, targets, reports). Тағйири имзои ҳар export-и ин ҷо
// экранҳои онҳоро мешиканад — аввал ба нақшаи модул нигоҳ кунед, баъд
// тағйир диҳед.
//
// `labels.ts`-и маҳаллӣ ҚАСДАН НЕСТ: он kludge-и муваққатии Phase 9 буд.
// Ҳар матн аз `@buildhub/i18n` (`executive.*`) меояд ва parity-и худро дорад.

export * from "./constants";
export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./primitives";
export * from "./chrome";
export * from "./table";
export * from "./charts";
export * from "./guard";
