// Barrel-и қабати муштараки МАРКАЗИ ОГОҲИНОМА (Phase 14).
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import {
//     NotificationGuard,
//     NotificationPageHeader,
//     useNotificationList,
//     useNotificationError,
//   } from "../../../features/notifications/shared";
//
// Сарҳад ҳамон сарҳади Phase 5–13 аст: ин қабат аз `features/documents/shared`,
// `features/crm/shared` ва `features/saas/shared` ВОБАСТА НЕСТ — намунаҳо
// такрор мешаванд, вале луғат (`notifications.*`) ва синфҳои CSS (`bhm-`) аз
// они худи домен мебошанд.
//
// Дар ин домен ҲЕҶ истиснои байнидоменӣ нест: маркази огоҳинома гейти план
// НАДОРАД ва ба `features/saas` ҳеҷ ниёз надорад.

export * from "./constants";
export * from "./bulk";
export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./ui";
export * from "./guard";
export * from "./unreadStore";
