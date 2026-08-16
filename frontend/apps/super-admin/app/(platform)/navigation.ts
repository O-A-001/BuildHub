// Реестри навигатсияи КОНСОЛИ ПЛАТФОРМА — ЯГОНА рӯйхати бахшҳо.
//
// *** ЧАРО РЕЕСТРИ ҶУДО, НА МАССИВ ДАР `layout.tsx` ***
// Ҳамон қарори `apps/dashboard/app/features/crm/navigation.ts`: меню ҳоло
// даҳ банд дорад ва ҳар банд иҷозати ХУДРО. То он даме, ки рӯйхат дар дохили
// компонент буд, ҳар саҳифаи нав як сатрро дар байни JSX илова мекард ва
// ҳеҷ тест наметавонист онро бе render хонад. Реестри ҷудо ҳарду мушкилро
// мебандад: `platformNavigation.test.tsx` онро ҳамчун МАЪЛУМОТ месанҷад
// (банди такрорӣ, роҳи такрорӣ, иҷозати фаромӯшшуда).
//
// *** ЧАРО `permissions` МАССИВ АСТ, НА ЯК КОД ***
// Дарвозаи каталоги планҳо дар backend ДУ кодро қабул мекунад:
// `_PlanBaseView.READ_CODES = (PLAN_MANAGE, COMPANY_VIEW)` — оператори
// дастгирӣ бояд бифаҳмад, ки плани муштарӣ чӣ дар бар мегирад, вале
// нархномаро иваз карда наметавонад. Як коди ягона дар меню маънои онро
// медошт, ки нақши `support` банди «Планҳо»-ро НАМЕБИНАД, гарчанде сервер
// ба ӯ `GET`-ро медиҳад. Массив «ягонтоаш кофист»-ро ифода мекунад — ҳамон
// мантиқи `get_required_platform_permission`.
//
// *** МЕНЮ ДАРВОЗА НЕСТ ***
// Он танҳо бандҳои ҳатман 403-диҳандаро пинҳон мекунад. Дарвозаи ҲАҚИҚӢ
// `HasPlatformPermission`-и сервер аст ва ҳар саҳифа ҳолати «дастрасӣ нест»-и
// худро дорад.

import type { PlatformPermissionCode } from "@buildhub/types";

export interface PlatformNavItem {
  /** Роҳ БЕ префикси `/platform` — `basePath`-и `next.config.js` онро мегузорад. */
  href: string;
  labelKey: string;
  /** Ягонтои ин кодҳо кофист (ҳамон мантиқи дарвозаи backend). */
  permissions: readonly PlatformPermissionCode[];
}

/**
 * Бахшҳои консол бо тартиби меню.
 *
 * Тартиб гардиши кории оператор аст: аз снапшоти умумӣ (Асосӣ) ба муштариён
 * (Ширкатҳо), баъд ба пул (планҳо → обунаҳо → ҳисобномаҳо → пардохтҳо →
 * истифода), баъд ба амалиёти дастгирӣ ва дар охир ба худи платформа
 * (даста, аудит).
 */
export const PLATFORM_NAV_ITEMS: readonly PlatformNavItem[] = [
  {
    href: "/dashboard",
    labelKey: "platform.nav.dashboard",
    permissions: ["platform.access"],
  },
  {
    href: "/companies",
    labelKey: "platform.nav.companies",
    permissions: ["platform.company_view"],
  },
  {
    href: "/plans",
    labelKey: "platform.nav.plans",
    // `GET /platform/plans/` ҳарду кодро мепазирад — ниг. docstring-и модул.
    permissions: ["platform.plan_manage", "platform.company_view"],
  },
  {
    href: "/subscriptions",
    labelKey: "platform.nav.subscriptions",
    permissions: ["platform.billing_manage"],
  },
  {
    href: "/invoices",
    labelKey: "platform.nav.invoices",
    permissions: ["platform.billing_manage"],
  },
  {
    href: "/payments",
    labelKey: "platform.nav.payments",
    permissions: ["platform.billing_manage"],
  },
  {
    href: "/usage",
    labelKey: "platform.nav.usage",
    // Саҳифа аз `companies/` + `plans/` сохта мешавад ва ҳеҷ endpoint-и
    // `usage/` вуҷуд надорад; коди ҳалкунанда маҳз `company_view` аст.
    permissions: ["platform.company_view"],
  },
  {
    href: "/analytics",
    labelKey: "platform.nav.analytics",
    // `PlatformAnalyticsView` ҳамон коди `usage_view`-ро талаб мекунад:
    // саҳифа саволи МАҲСУЛОТ мепурсад («тамоюли рушд чӣ гуна аст?»), на
    // саволи муҳосибӣ — ҳар се нақш онро мебинанд.
    permissions: ["platform.usage_view"],
  },
  {
    href: "/operations",
    labelKey: "platform.nav.operations",
    // Коди ҶУДО аз `usage_view`: он дар бораи ХУДИ система мепурсад. Ҳар се
    // нақш онро доранд — оператори дастгирӣ маҳз ҳамон касест, ки бояд
    // бубинад webhook-и муштарӣ мурдааст.
    permissions: ["platform.operations_view"],
  },
  {
    href: "/support-sessions",
    labelKey: "platform.nav.supportSessions",
    permissions: ["platform.impersonate"],
  },
  {
    href: "/members",
    labelKey: "platform.nav.members",
    permissions: ["platform.company_manage"],
  },
  {
    href: "/audit",
    labelKey: "platform.nav.audit",
    permissions: ["platform.audit_view"],
  },
];

/**
 * Бандҳое, ки ин оператор ВОҚЕАН мебинад.
 *
 * `has` маҳз `usePlatformAuth().hasPlatformPermission` аст ва ҳамчун
 * параметр меояд, то функсия ба контексти React вобаста набошад ва дар тест
 * бе render даъват шавад.
 */
export function visiblePlatformNavItems(
  has: (code: PlatformPermissionCode) => boolean
): PlatformNavItem[] {
  return PLATFORM_NAV_ITEMS.filter((item) => item.permissions.some((code) => has(code)));
}
