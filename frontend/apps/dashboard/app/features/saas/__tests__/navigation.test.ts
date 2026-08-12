// Тестҳои реестри навигатсияи платформаи SaaS — функсияҳои СОФ.
//
// Реестр ба чор саволи гуногун ҷавоб медиҳад (меню, дастрасӣ, сарлавҳа,
// breadcrumb). Ин тестҳо ҳамаи чорро аз ЯК сарчашма месанҷанд.

import { describe, expect, it } from "vitest";
import { hasTranslation, LOCALES } from "@buildhub/i18n";
import {
  SAAS_NAV_GROUPS,
  SAAS_NAV_ITEMS,
  SAAS_NAV_PERMISSIONS,
  SAAS_SETTINGS_HOME,
  canSeeSaasNavItem,
  findSaasNavItem,
  hasAnySaasPermission,
  saasNavTrail,
  visibleSaasNavItems,
} from "../navigation";
import { SAAS_PERMISSIONS, saasRoutes } from "../shared/constants";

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
      for (const item of SAAS_NAV_ITEMS) {
        if (!hasTranslation(locale, item.labelKey)) missing.push(`${locale}: ${item.labelKey}`);
      }
      for (const group of SAAS_NAV_GROUPS) {
        if (!hasTranslation(locale, group.labelKey)) missing.push(`${locale}: ${group.labelKey}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар роҳ аз `saasRoutes` меояд, на сатри дастӣ", () => {
    const known = new Set<string>(Object.values(saasRoutes));
    const foreign = SAAS_NAV_ITEMS.filter((item) => !known.has(item.href)).map((item) => item.href);
    expect(foreign).toEqual([]);
  });

  it("ҳеҷ роҳ такрор намешавад", () => {
    const hrefs = SAAS_NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("ҳар иҷозат аз `SAAS_PERMISSIONS` меояд", () => {
    const known = new Set<string>(Object.values(SAAS_PERMISSIONS));
    const foreign = SAAS_NAV_PERMISSIONS.filter((code) => !known.has(code));
    expect(foreign).toEqual([]);
  });

  it("ҳар банд ба гурӯҳи эълоншуда тааллуқ дорад", () => {
    const groups = new Set(SAAS_NAV_GROUPS.map((group) => group.group));
    const foreign = SAAS_NAV_ITEMS.filter((item) => !groups.has(item.group)).map((item) => item.href);
    expect(foreign).toEqual([]);
  });
});

describe("дастрасӣ", () => {
  it("бе ҳеҷ иҷозат ҳеҷ банд дида намешавад", () => {
    expect(visibleSaasNavItems(none())).toHaveLength(0);
    expect(hasAnySaasPermission(none())).toBe(false);
  });

  it("бо ҳама иҷозат ҳамаи бандҳо бо тартиби реестр мемонанд", () => {
    expect(visibleSaasNavItems(all())).toEqual(SAAS_NAV_ITEMS);
  });

  it("банди бе иҷозат (реша) ба соҳиби ҳар иҷозати модул кушода мешавад", () => {
    const home = SAAS_NAV_ITEMS.find((item) => item.href === SAAS_SETTINGS_HOME);
    expect(home?.permission).toBeNull();
    expect(canSeeSaasNavItem(home!, only(SAAS_PERMISSIONS.usageView))).toBe(true);
    expect(canSeeSaasNavItem(home!, none())).toBe(false);
  });

  it("`anyOf` ба танҳоӣ кифоя аст", () => {
    const billing = SAAS_NAV_ITEMS.find((item) => item.href === saasRoutes.billing);
    expect(billing?.anyOf).toContain(SAAS_PERMISSIONS.billingManage);
    // Танҳо иҷозати ИДОРА — саҳифа ба ҳар ҳол кушода мешавад.
    expect(canSeeSaasNavItem(billing!, only(SAAS_PERMISSIONS.billingManage))).toBe(true);
  });

  it("иҷозати як бахш бахши дигарро намекушояд", () => {
    const visible = visibleSaasNavItems(only(SAAS_PERMISSIONS.usageView)).map((item) => item.href);
    expect(visible).toContain(saasRoutes.usage);
    expect(visible).not.toContain(saasRoutes.invoices);
    expect(visible).not.toContain(saasRoutes.members);
  });
});

describe("findSaasNavItem", () => {
  it("мутобиқати ДАРОЗТАРИН ғолиб меояд", () => {
    expect(findSaasNavItem(saasRoutes.plans)?.href).toBe(saasRoutes.plans);
    expect(findSaasNavItem(saasRoutes.members)?.href).toBe(saasRoutes.members);
  });

  it("зерсаҳифа ба банди волиди худ меафтад", () => {
    expect(findSaasNavItem("/settings/billing/invoices/inv-1")?.href).toBe(saasRoutes.invoices);
  });

  it("роҳи шабеҳ ба банди дигар НАМЕАФТАД", () => {
    // `/settings/billings` ҷузъи дигар аст, на зерсаҳифаи `/settings/billing`.
    expect(findSaasNavItem("/settings/billings")?.href).toBe(SAAS_SETTINGS_HOME);
  });

  it("query ва slash-и охирин ба муқоиса халал намерасонанд", () => {
    expect(findSaasNavItem("/settings/usage/?page=2")?.href).toBe(saasRoutes.usage);
    expect(findSaasNavItem("/settings/usage#top")?.href).toBe(saasRoutes.usage);
  });

  it("роҳи бегона `null` медиҳад", () => {
    expect(findSaasNavItem("/crm/leads")).toBeNull();
  });
});

describe("saasNavTrail", () => {
  it("ҳамеша аз саҳифаи танзимот сар мешавад", () => {
    expect(saasNavTrail(saasRoutes.usage)[0]?.href).toBe(SAAS_SETTINGS_HOME);
  });

  it("зербахши пардохт зинаи мобайнӣ мегирад", () => {
    const trail = saasNavTrail(saasRoutes.plans).map((item) => item.href);
    expect(trail).toEqual([SAAS_SETTINGS_HOME, saasRoutes.billing, saasRoutes.plans]);
  });

  it("зербахши ширкат зинаи мобайнии ХУДРО мегирад", () => {
    const trail = saasNavTrail(saasRoutes.members).map((item) => item.href);
    expect(trail).toEqual([SAAS_SETTINGS_HOME, saasRoutes.company, saasRoutes.members]);
  });

  it("`/onboarding` зинаи волиди сохта НАМЕГИРАД", () => {
    // Ширкати нав ҳанӯз ба танзимот намеравад — зинаи волид ба саҳифаи
    // бегона мебурд.
    const trail = saasNavTrail(saasRoutes.onboarding).map((item) => item.href);
    expect(trail).toEqual([saasRoutes.onboarding]);
  });

  it("саҳифаи реша як зина дорад", () => {
    expect(saasNavTrail(SAAS_SETTINGS_HOME)).toHaveLength(1);
  });
});
