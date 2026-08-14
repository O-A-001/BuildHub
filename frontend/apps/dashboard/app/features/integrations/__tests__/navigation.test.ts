// Тестҳои реестри навигатсияи МАРКАЗИ ИНТЕГРАТСИЯ — функсияҳои СОФ.
//
// Реестр ба чор саволи гуногун ҷавоб медиҳад (меню, дастрасӣ, сарлавҳа,
// breadcrumb). Ин тестҳо ҳамаро аз ЯК сарчашма месанҷанд.
//
// *** МУҲИМТАРИН ДАВОИ ИН ФАЙЛ ***
// Банди меню бе `api_access` ПИНҲОН аст ва бо он НАМОЁН. Ин банди мурдаро
// мебандад: соҳиби ширкат ҳамаи иҷозатҳоро дорад, вале плани `starter`
// `api_access` надорад ва саҳифа 403 `feature_not_available` медод.

import { describe, expect, it } from "vitest";
import { hasTranslation, LOCALES } from "@buildhub/i18n";
import {
  INTEGRATIONS_FEATURE,
  INTEGRATIONS_HOME,
  INTEGRATION_NAV_ITEMS,
  INTEGRATION_NAV_PERMISSIONS,
  canSeeIntegrationNavItem,
  hasAnyIntegrationPermission,
  integrationNavTrail,
  showIntegrationsNav,
  visibleIntegrationNavItems,
} from "../navigation";
import {
  INTEGRATION_FEATURE_CODE,
  INTEGRATION_PERMISSIONS,
  deliveriesRoute,
  integrationRoutes,
} from "../shared/constants";

const all = (): ((code: string) => boolean) => () => true;
const none = (): ((code: string) => boolean) => () => false;
const only =
  (...codes: string[]): ((code: string) => boolean) =>
  (code) =>
    codes.includes(code);

describe("реестри навигатсия", () => {
  it("ҳеҷ матни сахткодшуда надорад — танҳо калиди i18n", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const item of INTEGRATION_NAV_ITEMS) {
        if (!hasTranslation(locale, item.labelKey)) missing.push(`${locale}: ${item.labelKey}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар роҳ аз `integrationRoutes` меояд, на сатри дастӣ", () => {
    const known = new Set<string>(Object.values(integrationRoutes));
    const foreign = INTEGRATION_NAV_ITEMS.filter((item) => !known.has(item.href)).map(
      (item) => item.href
    );
    expect(foreign).toEqual([]);
  });

  it("ҳеҷ роҳ такрор намешавад", () => {
    const hrefs = INTEGRATION_NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("ҳар иҷозат аз `INTEGRATION_PERMISSIONS` меояд", () => {
    const known = new Set<string>(Object.values(INTEGRATION_PERMISSIONS));
    expect(INTEGRATION_NAV_PERMISSIONS.filter((code) => !known.has(code))).toEqual([]);
  });

  it("бе ягон иҷозат ҳеҷ банд намоён нест", () => {
    expect(hasAnyIntegrationPermission(none())).toBe(false);
    expect(visibleIntegrationNavItems(none())).toEqual([]);
  });

  it("бо ҳамаи иҷозатҳо ҳамаи бандҳо намоён мешаванд", () => {
    expect(visibleIntegrationNavItems(all())).toHaveLength(INTEGRATION_NAV_ITEMS.length);
  });

  it("иҷозати `view_deliveries` танҳо бандҳои webhook ва ҳуҷҷатро мекушояд", () => {
    const check = only(INTEGRATION_PERMISSIONS.viewDeliveries);
    const hrefs = visibleIntegrationNavItems(check).map((item) => item.href);
    expect(hrefs).toEqual([integrationRoutes.webhooks]);
  });

  it("банди калидҳо маҳз `manage_api_keys`-ро талаб мекунад", () => {
    const item = INTEGRATION_NAV_ITEMS.find((entry) => entry.href === integrationRoutes.apiKeys);
    expect(item).toBeDefined();
    expect(canSeeIntegrationNavItem(item!, only(INTEGRATION_PERMISSIONS.view))).toBe(false);
    expect(canSeeIntegrationNavItem(item!, only(INTEGRATION_PERMISSIONS.manageApiKeys))).toBe(true);
  });
});

// =============================================================================
// Дарвозаи ПЛАН
// =============================================================================

describe("дарвозаи плани навигатсия", () => {
  it("коди имконият маҳз `api_access` аст", () => {
    expect(INTEGRATIONS_FEATURE).toBe("api_access");
    expect(INTEGRATION_FEATURE_CODE).toBe("api_access");
  });

  it("бе `api_access` банди меню ПИНҲОН аст, ҳатто бо ҳамаи иҷозатҳо", () => {
    expect(showIntegrationsNav(all(), () => false)).toBe(false);
    expect(showIntegrationsNav(all(), (code) => code !== "api_access")).toBe(false);
  });

  it("бо `api_access` ва иҷозати `integration.view` банд НАМОЁН аст", () => {
    expect(showIntegrationsNav(only(INTEGRATION_PERMISSIONS.view), () => true)).toBe(true);
  });

  it("бе иҷозат банд ҳатто бо план пинҳон мемонад", () => {
    expect(showIntegrationsNav(none(), () => true)).toBe(false);
  });
});

// =============================================================================
// Роҳи ноншикаста
// =============================================================================

describe("роҳи ноншикаста", () => {
  it("ҳамеша аз «Танзимот» ва «Интегратсия» оғоз мешавад", () => {
    const trail = integrationNavTrail(INTEGRATIONS_HOME);
    expect(trail.map((item) => item.href)).toEqual([
      integrationRoutes.settings,
      INTEGRATIONS_HOME,
    ]);
  });

  it("журнали таҳвил зинаи «Webhook-ҳо»-ро мегирад", () => {
    const trail = integrationNavTrail(deliveriesRoute("hook-1"));
    expect(trail.map((item) => item.labelKey)).toEqual([
      "saas.nav.settings",
      "integrations.nav.overview",
      "integrations.nav.webhooks",
      "integrations.nav.deliveries",
    ]);
    // Зинаи охирин истинод НАДОРАД — он худи саҳифаи ҷорист.
    expect(trail[trail.length - 1]?.href).toBeNull();
  });

  it("query ва slash-и охирин ба муқоиса халал намерасонанд", () => {
    const trail = integrationNavTrail(`${integrationRoutes.apiKeys}/?page=2`);
    expect(trail.map((item) => item.labelKey)).toContain("integrations.nav.apiKeys");
  });

  it("ҳар калиди зина тарҷума дорад", () => {
    const paths = [
      INTEGRATIONS_HOME,
      integrationRoutes.apiKeys,
      integrationRoutes.webhooks,
      integrationRoutes.docs,
      deliveriesRoute("hook-1"),
    ];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const path of paths) {
        for (const item of integrationNavTrail(path)) {
          if (!hasTranslation(locale, item.labelKey)) missing.push(`${locale}: ${item.labelKey}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
