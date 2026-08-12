// Реестри ЯГОНАИ навигатсияи платформаи SaaS (Phase 11).
//
// ЧАРО РЕЕСТР, НА РӮЙХАТИ ДАРУНИ LAYOUT. Ҳамон рӯйхат ба чор саволи гуногун
// ҷавоб медиҳад: «кадом бандҳо дар меню бошанд?», «оё корбар умуман ба
// танзимот дастрасӣ дорад?», «сарлавҳаи ин саҳифа чист?» ва «breadcrumb чӣ
// гуна аст?». Агар ҳар яке нусхаи худро дошта бошад, зуд ё дер онҳо аз ҳам
// ҷудо мешаванд — маҳз ҳамон камбудӣ, ки банди нав ба меню меафтад, вале
// сарлавҳаи саҳифа холӣ мемонад. Ин ҷо ЯК сарчашма ҳаст.
//
// ЯГОН МАТН ИН ҶО НЕСТ. Танҳо `labelKey` — калиди `@buildhub/i18n`
// (`saas.nav.*`). Матни сахткодшуда дар ин файл МАМНӮЪ аст.
//
// ЯГОН ИҶОЗАТ ИН ҶО ИХТИРОЪ НАШУДААСТ — ҳама аз `shared/constants.ts`
// (`SAAS_PERMISSIONS`) меоянд, ки худи он аз қарордоди backend гирифта
// шудааст.
//
// ЭЗОҲ ДАР БОРАИ МАРШРУТҲО. Дар лаҳзаи навиштани ин файл қисми зиёди
// саҳифаҳо ҳанӯз сохта нашудаанд — онҳоро agent-ҳои мавҷи баъдӣ месозанд. Ин
// ҳолати ИНТИЗОРШАВАНДА аст: реестр қарордоди маршрут аст ва саҳифаҳо ба он
// мутобиқ карда мешаванд, на баръакс.

import { SAAS_PERMISSIONS, saasRoutes } from "./shared/constants";

/** Гурӯҳи меню — танҳо барои гурӯҳбандии визуалӣ. */
export type SaasNavGroup = "company" | "billing" | "access";

export interface SaasNavItem {
  /** Роҳи мутлақи саҳифа. */
  href: string;
  /** Калиди i18n; матн ҳеҷ гоҳ ин ҷо нест. */
  labelKey: string;
  /**
   * Коди иҷозати АСОСӢ.
   *
   * `null` = «ҳар касе, ки умуман ба танзимот дастрасӣ дорад». Танҳо саҳифаи
   * реша чунин аст: он рӯйхати ҷамъбастӣ мебошад. Ҳимояи воқеӣ дар худи
   * endpoint-ҳост.
   */
  permission: string | null;
  /**
   * Кодҳои ИЛОВАГӢ — ҳар яке ба танҳоӣ кифоя аст.
   *
   * Барои бахшҳое лозим аст, ки backend онҳоро бо чанд иҷозати гуногун
   * мекушояд (пардохт: хондан Ё идора кардан).
   */
  anyOf?: readonly string[];
  group: SaasNavGroup;
}

/** Саҳифаи асосии бахши танзимот — ҳадафи redirect-и решаи модул. */
export const SAAS_SETTINGS_HOME = saasRoutes.settings;

/** Префикси зербахшҳои пардохт (барои breadcrumb-и дусатҳа). */
export const SAAS_BILLING_PREFIX = saasRoutes.billing;

/** Префикси зербахшҳои ширкат. */
export const SAAS_COMPANY_PREFIX = saasRoutes.company;

/** Гурӯҳҳо бо тартиби намоиш. */
export const SAAS_NAV_GROUPS: readonly { group: SaasNavGroup; labelKey: string }[] = [
  { group: "company", labelKey: "saas.group.company" },
  { group: "billing", labelKey: "saas.group.billing" },
  { group: "access", labelKey: "saas.group.access" },
];

/**
 * Ҳамаи бахшҳои модул бо тартиби намоиш.
 *
 * Тартиб маънои корӣ дорад: аввал он чизе, ки маъмури ширкат ҳар рӯз мекушояд
 * (танзимот -> ширкат), баъд пул (обуна -> планҳо -> ҳисобномаҳо -> истифода)
 * ва дар охир дастрасӣ (аъзоён, амният).
 */
export const SAAS_NAV_ITEMS: readonly SaasNavItem[] = [
  // --- ширкат ---
  {
    href: saasRoutes.settings,
    labelKey: "saas.nav.settings",
    permission: null,
    group: "company",
  },
  {
    href: saasRoutes.company,
    labelKey: "saas.nav.company",
    permission: SAAS_PERMISSIONS.companyManage,
    group: "company",
  },
  {
    href: saasRoutes.onboarding,
    labelKey: "saas.nav.onboarding",
    permission: SAAS_PERMISSIONS.companyManage,
    group: "company",
  },

  // --- обуна ва пардохт ---
  {
    href: saasRoutes.billing,
    labelKey: "saas.nav.billing",
    // Саҳифа бо ҳар ЯКЕ аз ду иҷозати пардохт кушода мешавад — хондан кофист.
    permission: SAAS_PERMISSIONS.billingView,
    anyOf: [SAAS_PERMISSIONS.billingManage],
    group: "billing",
  },
  {
    href: saasRoutes.plans,
    labelKey: "saas.nav.plans",
    permission: SAAS_PERMISSIONS.view,
    anyOf: [SAAS_PERMISSIONS.changePlan],
    group: "billing",
  },
  {
    href: saasRoutes.invoices,
    labelKey: "saas.nav.invoices",
    permission: SAAS_PERMISSIONS.billingView,
    group: "billing",
  },
  {
    href: saasRoutes.usage,
    labelKey: "saas.nav.usage",
    permission: SAAS_PERMISSIONS.usageView,
    group: "billing",
  },

  // --- дастрасӣ ---
  {
    href: saasRoutes.members,
    labelKey: "saas.nav.members",
    permission: SAAS_PERMISSIONS.companyManage,
    group: "access",
  },
  {
    href: saasRoutes.security,
    labelKey: "saas.nav.security",
    permission: SAAS_PERMISSIONS.companyManage,
    group: "access",
  },
];

/** Функсияи санҷиши иҷозат (`useAuth().hasPermission`). */
export type SaasPermissionCheck = (code: string) => boolean;

/** Ҳамаи кодҳои иҷозати як банд (асосӣ + иловагӣ). */
export function saasNavItemPermissions(item: SaasNavItem): readonly string[] {
  const codes: string[] = [];
  if (item.permission !== null) codes.push(item.permission);
  for (const code of item.anyOf ?? []) codes.push(code);
  return codes;
}

/**
 * Ҳамаи кодҳои иҷозати модул, ки ҳадди аққал як бахшро мекушоянд.
 *
 * Маҳз ҳамин рӯйхат ба саволи «оё корбар умуман ба танзимот дастрасӣ дорад?»
 * ҷавоб медиҳад — вагарна қабати танзимот саҳифаи холӣ нишон медод.
 */
export const SAAS_NAV_PERMISSIONS: readonly string[] = [
  ...new Set(SAAS_NAV_ITEMS.flatMap((item) => saasNavItemPermissions(item))),
];

/** Оё корбар ҳадди аққал як иҷозати модулро дорад? */
export function hasAnySaasPermission(hasPermission: SaasPermissionCheck): boolean {
  return SAAS_NAV_PERMISSIONS.some((code) => hasPermission(code));
}

/** Оё корбар ин бандро дида метавонад? */
export function canSeeSaasNavItem(
  item: SaasNavItem,
  hasPermission: SaasPermissionCheck
): boolean {
  const codes = saasNavItemPermissions(item);
  // Банди бе иҷозат (саҳифаи реша) ба ҳар касе, ки ба модул дастрасӣ дорад.
  if (codes.length === 0) return hasAnySaasPermission(hasPermission);
  return codes.some((code) => hasPermission(code));
}

/** Бандҳои НАМОЁН бо нигоҳ доштани тартиби реестр. */
export function visibleSaasNavItems(
  hasPermission: SaasPermissionCheck
): readonly SaasNavItem[] {
  return SAAS_NAV_ITEMS.filter((item) => canSeeSaasNavItem(item, hasPermission));
}

/**
 * Банди реестр аз рӯи роҳи ҷорӣ.
 *
 * Мутобиқати ДАРОЗТАРИН ғолиб меояд: `/settings/billing/plans` бояд ба банди
 * планҳо афтад, на ба банди пардохт. Муқоиса ба ҷузъҳои роҳ такя мекунад
 * (`/settings/billings` набояд ба `/settings/billing` афтад), ва query/hash
 * пеш аз муқоиса бурида мешаванд.
 */
export function findSaasNavItem(pathname: string): SaasNavItem | null {
  const path = normalizePath(pathname);
  let best: SaasNavItem | null = null;
  for (const item of SAAS_NAV_ITEMS) {
    if (path !== item.href && !path.startsWith(`${item.href}/`)) continue;
    if (best === null || item.href.length > best.href.length) best = item;
  }
  return best;
}

/** Як зинаи роҳи ноншикаста. */
export interface SaasNavTrailItem {
  key: string;
  labelKey: string;
  /** `null` = зинаи бе саҳифа. */
  href: string | null;
}

/**
 * Роҳи ноншикаста барои роҳи ҷорӣ.
 *
 * Ҳамеша аз «Танзимот» оғоз мешавад, то корбар аз ҳар умқ ба саҳифаи асосӣ
 * баргашта тавонад. `/onboarding` истиснои қасдист: он БЕРУН аз дарахти
 * `/settings` зиндагӣ мекунад (ширкати нав ҳанӯз ба танзимот намеравад), ва
 * зинаи волиди сохта ба саҳифаи бегона мебурд.
 */
export function saasNavTrail(pathname: string): readonly SaasNavTrailItem[] {
  const item = findSaasNavItem(pathname);
  if (item !== null && item.href === saasRoutes.onboarding) {
    return [{ key: item.href, labelKey: item.labelKey, href: item.href }];
  }

  const trail: SaasNavTrailItem[] = [
    { key: SAAS_SETTINGS_HOME, labelKey: "saas.nav.settings", href: SAAS_SETTINGS_HOME },
  ];
  if (item === null || item.href === SAAS_SETTINGS_HOME) return trail;

  if (item.href.startsWith(`${SAAS_BILLING_PREFIX}/`)) {
    trail.push({ key: SAAS_BILLING_PREFIX, labelKey: "saas.nav.billing", href: SAAS_BILLING_PREFIX });
  } else if (item.href.startsWith(`${SAAS_COMPANY_PREFIX}/`)) {
    trail.push({ key: SAAS_COMPANY_PREFIX, labelKey: "saas.nav.company", href: SAAS_COMPANY_PREFIX });
  }

  trail.push({ key: item.href, labelKey: item.labelKey, href: item.href });
  return trail;
}

/**
 * Роҳро ба шакли муқоисашаванда меорад.
 *
 * `usePathname` query ва hash-ро намедиҳад, вале ин функсия ҳамчун ёрдамчии
 * соф аз ҷойҳои дигар низ даъват мешавад, бинобар ин буридан ин ҷо иҷро
 * мешавад. Slash-и охирин низ бардошта мешавад.
 */
function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? pathname;
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) return withoutQuery.slice(0, -1);
  return withoutQuery;
}
