// Бандҳои subnav-и бахшҳои аналитикӣ ва решаи истиноди БОРКАШӢ.
//
// *** ЧАРО ИН ФАЙЛ АЗ `../overview` ҲЕҶ ЧИЗ ВОРИД НАМЕКУНАД ***
// `overview/chrome.tsx` маҳз ҳамин рӯйхатро мехонад, то навори §122 пурра
// шавад. Вобастагии баръакс ҳалқаи модулҳо месохт, бинобар ин ин ҷо ТАНҲО
// `../shared` ҳаст — ҳеҷ компонент ва ҳеҷ hook.

import { EXECUTIVE_PERMISSIONS, executiveRoutes } from "../shared";

export interface ExecutiveNavItem {
  href: string;
  labelKey: string;
  /** Иҷозате, ки бандро НАМОЁН мекунад (гейти ниҳоӣ дар сервер аст). */
  permission: string;
}

/**
 * Бандҳои §122, ки мавҷи 10.7–10.9 месозад.
 *
 * *** ЧАРО БАНДИ БЕ ИҶОЗАТ УМУМАН РЕНДЕР НАМЕШАВАД ***
 * Ҳамон қоидаи `ExecutiveSubnav`: банди ғайрифаъоли «ба зудӣ» ба screen
 * reader ҳамчун истиноди воқеӣ мерасид ва ба роҳбар ваъдаи дурӯғ медод.
 *
 * Тартиб тартиби §122 аст: аввал фурӯш ва молия (саволи «чӣ қадар пул»),
 * баъд иҷро (сохтмон → таъминот → анбор → сифат), баъд одамон, баъд
 * абзорҳои таҳлилӣ (тамоюл, баррасӣ, ҳисобот).
 */
export const ANALYTICS_NAV_ITEMS: readonly ExecutiveNavItem[] = [
  {
    href: executiveRoutes.sales,
    labelKey: "executive.nav.sales",
    permission: EXECUTIVE_PERMISSIONS.viewSales,
  },
  {
    href: executiveRoutes.finance,
    labelKey: "executive.nav.finance",
    permission: EXECUTIVE_PERMISSIONS.viewFinancial,
  },
  {
    href: executiveRoutes.construction,
    labelKey: "executive.nav.construction",
    permission: EXECUTIVE_PERMISSIONS.viewOperations,
  },
  {
    href: executiveRoutes.procurement,
    labelKey: "executive.nav.procurement",
    permission: EXECUTIVE_PERMISSIONS.viewOperations,
  },
  {
    href: executiveRoutes.warehouse,
    labelKey: "executive.nav.warehouse",
    permission: EXECUTIVE_PERMISSIONS.viewOperations,
  },
  {
    href: executiveRoutes.quality,
    labelKey: "executive.nav.quality",
    permission: EXECUTIVE_PERMISSIONS.viewOperations,
  },
  {
    href: executiveRoutes.workforce,
    labelKey: "executive.nav.workforce",
    permission: EXECUTIVE_PERMISSIONS.viewWorkforce,
  },
  {
    href: executiveRoutes.customers,
    labelKey: "executive.nav.customers",
    permission: EXECUTIVE_PERMISSIONS.viewCustomers,
  },
  {
    href: executiveRoutes.trends,
    labelKey: "executive.nav.trends",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  {
    href: executiveRoutes.review,
    labelKey: "executive.nav.review",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  {
    href: executiveRoutes.reports,
    labelKey: "executive.nav.reports",
    permission: EXECUTIVE_PERMISSIONS.export,
  },
];

/**
 * Реша-и API барои истиноди БОРКАШӢ.
 *
 * `client.executive.reports.downloadPath()` роҳи НИСБӢ бармегардонад (ҷавоб
 * файл аст, на JSON — ниг. шарҳи худи метод), бинобар ин UI бояд решаро
 * худаш гузорад. Ин `fetch`-и хом НЕСТ: ягон дархост ин ҷо фиристода
 * намешавад, танҳо `href` сохта мешавад.
 */
const API_ROOT =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE_URL) ||
  "http://localhost:8000/api/v1";

/** `href`-и мутлақи боркашӣ аз роҳи нисбии api-client. */
export function executiveDownloadHref(relativePath: string): string {
  return `${API_ROOT}${relativePath}`;
}
