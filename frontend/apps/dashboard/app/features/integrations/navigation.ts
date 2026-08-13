// Реестри ЯГОНАИ навигатсияи МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12).
//
// ЧАРО РЕЕСТР, НА РӮЙХАТИ ДАРУНИ LAYOUT. Ҳамон рӯйхат ба чор саволи гуногун
// ҷавоб медиҳад: «кадом бандҳо дар меню бошанд?», «оё корбар умуман ба ин
// бахш дастрасӣ дорад?», «сарлавҳаи ин саҳифа чист?» ва «breadcrumb чӣ гуна
// аст?». Агар ҳар яке нусхаи худро дошта бошад, зуд ё дер онҳо аз ҳам ҷудо
// мешаванд.
//
// ЯГОН МАТН ИН ҶО НЕСТ. Танҳо `labelKey` — калиди `@buildhub/i18n`
// (`integrations.nav.*`). Матни сахткодшуда дар ин файл МАМНӮЪ аст.
//
// *** ДУ ДАРВОЗАИ ҶУДО ***
// Банди меню ҳам иҷозат ва ҳам ПЛАНро талаб мекунад:
//
//     visible: hasPermission("integration.view") && hasFeature("api_access")
//
// Онҳо ду саволи ГУНОГУН доранд (ниг. `shared/guard.tsx`) ва аз ин рӯ ин ҷо
// низ ду функсияи ҷудо ҳаст. Омехтани онҳо ба банди МУРДА мебурд: корбар
// бандро мебинад, ба он мезанад ва 403 `feature_not_available` мегирад — маҳз
// он камбудӣ, ки `SaasEntitlementProvider` барои бастани он сохта шудааст.

import { INTEGRATION_FEATURE_CODE, INTEGRATION_PERMISSIONS, integrationRoutes } from "./shared/constants";

export interface IntegrationNavItem {
  /** Роҳи мутлақи саҳифа. */
  href: string;
  /** Калиди i18n; матн ҳеҷ гоҳ ин ҷо нест. */
  labelKey: string;
  /**
   * Коди иҷозати АСОСӢ.
   *
   * Ҳеҷ банд `null` надорад: тамоми модул зери `integration.view` аст ва
   * саҳифаи ҷамъбаст низ каталогҳоро мехонад.
   */
  permission: string;
  /**
   * Кодҳои ИЛОВАГӢ — ҳар яке ба танҳоӣ кифоя аст.
   *
   * Барои саҳифаи журнали таҳвил лозим аст: онро ҳам маъмури webhook ва ҳам
   * корманди дастгирӣ бо `integration.view_deliveries` мекушояд.
   */
  anyOf?: readonly string[];
}

/** Саҳифаи асосии бахш — ҳадафи банди меню. */
export const INTEGRATIONS_HOME = integrationRoutes.overview;

/** Коди имконияти план, ки тамоми бахшро мекушояд. */
export const INTEGRATIONS_FEATURE = INTEGRATION_FEATURE_CODE;

/**
 * Ҳамаи бахшҳо бо тартиби намоиш.
 *
 * Тартиб маънои корӣ дорад: аввал ҷамъбаст (ҳолати умумӣ), баъд ду захираи
 * корӣ (калид ва webhook) ва дар охир ҳуҷҷат — ба он камтар мераванд, вале он
 * ҳамеша дар ҷои худ мемонад.
 */
export const INTEGRATION_NAV_ITEMS: readonly IntegrationNavItem[] = [
  {
    href: integrationRoutes.overview,
    labelKey: "integrations.nav.overview",
    permission: INTEGRATION_PERMISSIONS.view,
  },
  {
    href: integrationRoutes.apiKeys,
    labelKey: "integrations.nav.apiKeys",
    permission: INTEGRATION_PERMISSIONS.manageApiKeys,
  },
  {
    href: integrationRoutes.webhooks,
    labelKey: "integrations.nav.webhooks",
    permission: INTEGRATION_PERMISSIONS.manageWebhooks,
    anyOf: [INTEGRATION_PERMISSIONS.viewDeliveries],
  },
  {
    href: integrationRoutes.docs,
    labelKey: "integrations.nav.docs",
    permission: INTEGRATION_PERMISSIONS.view,
  },
];

/** Функсияи санҷиши иҷозат (`useAuth().hasPermission`). */
export type IntegrationPermissionCheck = (code: string) => boolean;

/** Функсияи санҷиши план (`useEntitlements().hasFeature`). */
export type IntegrationFeatureCheck = (code: string) => boolean;

/** Ҳамаи кодҳои иҷозати як банд (асосӣ + иловагӣ). */
export function integrationNavItemPermissions(item: IntegrationNavItem): readonly string[] {
  return [item.permission, ...(item.anyOf ?? [])];
}

/** Ҳамаи кодҳое, ки ҳадди аққал як бахшро мекушоянд. */
export const INTEGRATION_NAV_PERMISSIONS: readonly string[] = [
  ...new Set(INTEGRATION_NAV_ITEMS.flatMap((item) => integrationNavItemPermissions(item))),
];

/**
 * Оё корбар ҳадди аққал як иҷозати модулро дорад?
 *
 * Ин ба ПЛАН вобаста НЕСТ — қасдан: функсия ба саволи «одам ҳуқуқ дорад?»
 * ҷавоб медиҳад ва даъваткунанда худаш дарвозаи планро ҳамроҳ мекунад. Як
 * функсияи «ҳамааш якҷоя» ҳангоми ислоҳи хато фарқи ду сабабро пинҳон мекард.
 */
export function hasAnyIntegrationPermission(hasPermission: IntegrationPermissionCheck): boolean {
  return INTEGRATION_NAV_PERMISSIONS.some((code) => hasPermission(code));
}

/** Оё корбар ин бандро дида метавонад (танҳо иҷозат)? */
export function canSeeIntegrationNavItem(
  item: IntegrationNavItem,
  hasPermission: IntegrationPermissionCheck
): boolean {
  return integrationNavItemPermissions(item).some((code) => hasPermission(code));
}

/** Бандҳои НАМОЁН бо нигоҳ доштани тартиби реестр (танҳо иҷозат). */
export function visibleIntegrationNavItems(
  hasPermission: IntegrationPermissionCheck
): readonly IntegrationNavItem[] {
  return INTEGRATION_NAV_ITEMS.filter((item) => canSeeIntegrationNavItem(item, hasPermission));
}

/**
 * Оё банди «Интегратсия» дар менюи асосӣ намоён аст?
 *
 * Маҳз ҳамин функсия дар `(protected)/layout.tsx` даъват мешавад ва ҲАР ДУ
 * дарвозаро якҷоя месанҷад — ин ягона ҷоест, ки онҳо бо ҳам меоянд.
 */
export function showIntegrationsNav(
  hasPermission: IntegrationPermissionCheck,
  hasFeature: IntegrationFeatureCheck
): boolean {
  return hasPermission(INTEGRATION_PERMISSIONS.view) && hasFeature(INTEGRATION_FEATURE_CODE);
}

/** Як зинаи роҳи ноншикаста. */
export interface IntegrationNavTrailItem {
  key: string;
  labelKey: string;
  /** `null` = зинаи бе саҳифа. */
  href: string | null;
}

/**
 * Роҳи ноншикаста барои роҳи ҷорӣ.
 *
 * Ҳамеша аз «Танзимот» оғоз мешавад ва баъд «Интегратсия», то корбар аз ҳар
 * умқ ба саҳифаи асосӣ баргашта тавонад. Журнали таҳвил зинаи иловагии
 * «Webhook-ҳо»-ро мегирад: он фарзанди endpoint аст, на бахши мустақил.
 */
export function integrationNavTrail(pathname: string): readonly IntegrationNavTrailItem[] {
  const path = normalizePath(pathname);

  const trail: IntegrationNavTrailItem[] = [
    { key: integrationRoutes.settings, labelKey: "saas.nav.settings", href: integrationRoutes.settings },
    { key: INTEGRATIONS_HOME, labelKey: "integrations.nav.overview", href: INTEGRATIONS_HOME },
  ];

  if (path === INTEGRATIONS_HOME) return trail;

  if (path.startsWith(`${integrationRoutes.webhooks}/`) || path === integrationRoutes.webhooks) {
    trail.push({
      key: integrationRoutes.webhooks,
      labelKey: "integrations.nav.webhooks",
      href: integrationRoutes.webhooks,
    });
    if (path.endsWith("/deliveries")) {
      trail.push({ key: path, labelKey: "integrations.nav.deliveries", href: null });
    }
    return trail;
  }

  const item = INTEGRATION_NAV_ITEMS.find((entry) => entry.href === path);
  if (item !== undefined) trail.push({ key: item.href, labelKey: item.labelKey, href: item.href });
  return trail;
}

/**
 * Роҳро ба шакли муқоисашаванда меорад.
 *
 * `usePathname` query ва hash-ро намедиҳад, вале ин функсия ҳамчун ёрдамчии
 * соф аз ҷойҳои дигар низ даъват мешавад. Slash-и охирин низ бардошта мешавад.
 */
function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? pathname;
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) return withoutQuery.slice(0, -1);
  return withoutQuery;
}
