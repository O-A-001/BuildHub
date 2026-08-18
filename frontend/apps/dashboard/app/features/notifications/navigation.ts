// Реестри ЯГОНАИ навигатсияи МАРКАЗИ ОГОҲИНОМА (Phase 14).
//
// ЧАРО РЕЕСТР, НА РӮЙХАТИ ДАРУНИ LAYOUT. Ҳамон рӯйхат ба чор саволи гуногун
// ҷавоб медиҳад: «кадом бандҳо дар меню бошанд?», «оё корбар умуман ба ин бахш
// дастрасӣ дорад?», «оё ЗАНГӮЛА нишон дода шавад?» ва «сарлавҳаи ин саҳифа
// чист?». Агар ҳар яке нусхаи худро дошта бошад, зуд ё дер онҳо аз ҳам ҷудо
// мешаванд — ва маҳз зангӯла ҳамон ҷоест, ки ҷудошавӣ хатарнок аст: он дар
// қабати УМУМӢ меистад ва ҳар саҳифаи барномаро мебинад.
//
// ЯГОН МАТН ИН ҶО НЕСТ. Танҳо `labelKey` — калиди `@buildhub/i18n`
// (`notifications.nav.*`). Матни сахткодшуда дар ин файл МАМНӮЪ аст.
//
// *** ЯК ДАРВОЗА, НА ДУ ***
// Банди меню ва зангӯла ТАНҲО иҷозат талаб мекунанд:
//
//     visible: showNotificationsBell(hasPermission, hasFeature)
//
// Аргументи дуюм (`hasFeature`) қабул мешавад, вале НАДИДА гирифта мешавад —
// имзои ягона бо `showDocumentsNav`/`showIntegrationsNav` нигоҳ дошта мешавад,
// то `layout.tsx` ҳамаи бандҳоро якхела эълон кунад. Сабаби рад кардани гейти
// план дар `shared/guard.tsx` ҳуҷҷат шудааст.

import { NOTIFICATION_PERMISSIONS, notificationRoutes } from "./shared/constants";

export interface NotificationNavItem {
  /** Роҳи мутлақи саҳифа. */
  href: string;
  /** Калиди i18n; матн ҳеҷ гоҳ ин ҷо нест. */
  labelKey: string;
  /**
   * Коди иҷозати АСОСӢ.
   *
   * Ҳар банд коди ХУДРО дорад: `notification.view` рӯйхатро мекушояд ва
   * `notification.manage_preferences` танзимотро ТАҒЙИР медиҳад. Вале худи
   * саҳифаи танзимот бо `notification.view` кушода мешавад (сервер `GET`-ро
   * маҳз бо ҳамон код медиҳад) — тугмаи «Нигоҳ доштан» дар дохили саҳифа
   * ҷудо баста мешавад.
   */
  permission: string;
}

/** Саҳифаи асосии бахш — ҳадафи зангӯла. */
export const NOTIFICATIONS_HOME = notificationRoutes.list;

/**
 * Ҳамаи бахшҳо бо тартиби намоиш.
 *
 * Тартиб маънои корӣ дорад: аввал рӯйхат (кори ҳаррӯза), баъд танзимот — ба он
 * як бор мераванд ва баъд фаромӯш мекунанд.
 */
export const NOTIFICATION_NAV_ITEMS: readonly NotificationNavItem[] = [
  {
    href: notificationRoutes.list,
    labelKey: "notifications.nav.list",
    permission: NOTIFICATION_PERMISSIONS.view,
  },
  {
    href: notificationRoutes.settings,
    labelKey: "notifications.nav.settings",
    permission: NOTIFICATION_PERMISSIONS.view,
  },
  // *** ЭЪЛОН БА ХАРИДОРОН (Phase 16) — банди СЕЮМ бо иҷозати ДИГАР ***
  //
  // Ин ягона банди реестр аст, ки `notification.view`-ро ТАЛАБ НАМЕКУНАД: он
  // амали маркетолог аст, на «огоҳиномаҳои ман». Аз ин рӯ
  // `hasAnyNotificationPermission` акнун бо `message.send_bulk` низ `true`
  // мешавад — ва ин дуруст аст: корбари бе `notification.view`, вале бо
  // ҳуқуқи партия, бояд роҳи вуруд дошта бошад.
  //
  // ЗАНГӮЛА бошад ҳамоно танҳо ба `notification.view` ҷавоб медиҳад
  // (`showNotificationsBell`) — вагарна маркетолог дар ҳар саҳифаи барнома як
  // дархости 403-мегирифта мефиристод.
  {
    href: notificationRoutes.announcement,
    labelKey: "notifications.nav.announcement",
    permission: NOTIFICATION_PERMISSIONS.sendBulk,
  },
];

/** Функсияи санҷиши иҷозат (`useAuth().hasPermission`). */
export type NotificationPermissionCheck = (code: string) => boolean;

/** Функсияи санҷиши план (`useEntitlements().hasFeature`) — қабул, вале НАДИДА. */
export type NotificationFeatureCheck = (code: string) => boolean;

/** Ҳамаи кодҳое, ки ҳадди аққал як бахшро мекушоянд. */
export const NOTIFICATION_NAV_PERMISSIONS: readonly string[] = [
  ...new Set(NOTIFICATION_NAV_ITEMS.map((item) => item.permission)),
];

/** Оё корбар ҳадди аққал як иҷозати модулро дорад? */
export function hasAnyNotificationPermission(hasPermission: NotificationPermissionCheck): boolean {
  return NOTIFICATION_NAV_PERMISSIONS.some((code) => hasPermission(code));
}

/** Бандҳои НАМОЁН бо нигоҳ доштани тартиби реестр (танҳо иҷозат). */
export function visibleNotificationNavItems(
  hasPermission: NotificationPermissionCheck
): readonly NotificationNavItem[] {
  return NOTIFICATION_NAV_ITEMS.filter((item) => hasPermission(item.permission));
}

/**
 * Оё ЗАНГӮЛА дар қабати умумӣ намоён аст?
 *
 * Маҳз ҳамин функсия дар `(protected)/layout.tsx` даъват мешавад ва он на танҳо
 * намоишро, балки ДАРХОСТРО низ мебандад: бе `notification.view` зангӯла
 * умуман render намешавад ва ҳеҷ даъвати `unreadCount()` намеравад. Ин муҳим
 * аст — қабати умумӣ ҳар саҳифаи барномаро мебинад ва як дархости
 * 403-мегирифта дар он ҷо ба хатои доимии ҳар кушодани саҳифа табдил меёфт.
 *
 * *** ЧАРО АРГУМЕНТИ ДУЮМ ҲАСТ, ВАЛЕ ИСТИФОДА НАМЕШАВАД ***
 * `layout.tsx` ҳамаи бандҳоро бо як имзо эълон мекунад ва хонанда бояд ФАВРАН
 * бубинад, ки ин банд дарвозаи планро САНҶИДА НАМЕТАВОНАД, на ин ки касе онро
 * фаромӯш кардааст.
 */
export function showNotificationsBell(
  hasPermission: NotificationPermissionCheck,
  _hasFeature?: NotificationFeatureCheck
): boolean {
  return hasPermission(NOTIFICATION_PERMISSIONS.view);
}

/**
 * Оё саҳифаи ТАНЗИМОТ бандро дар менюи танзимот мегирад?
 *
 * Ҳамон код, вале функсияи ҶУДО: рӯзе, ки танзимот коди худро гирад
 * (`notification.manage_preferences` барои дидан ҳам), ин ҷо ЯК сатр иваз
 * мешавад, на ҳар даъватгоҳ.
 */
export function showNotificationSettings(hasPermission: NotificationPermissionCheck): boolean {
  return hasPermission(NOTIFICATION_PERMISSIONS.view);
}
