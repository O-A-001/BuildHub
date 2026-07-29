// Санҷиши РЕЕСТРи навигатсияи CRM ҳамчун ҳимоя аз пайванди шикаста.
//
// *** ЧАРО ФАЙЛҲОИ ВОҚЕӢ ХОНДА МЕШАВАНД ***
// Ҳар қимати `href` дар реестр ва ҳар роҳи `crmSubjectHref` дар охир ба
// `app/(protected)/crm/**/page.tsx` меафтад. Санҷиши бо сатр ба сатр муқоиса
// кардан ҳеҷ чизро исбот намекунад: он ҳамон хатои имлоро ду бор такрор
// мекунад. Барои ҳамин тест дарахти ВОҚЕИИ маршрутҳоро аз диск мехонад ва
// реестрро ба он мебандад. Ҳамин тавр:
//   * банди нави меню бе саҳифа тестро мешиканад;
//   * саҳифаи нав, ки касе онро ба меню илова накард, низ дида мешавад.
//
// Ин маҳз ҳамон камбудист, ки ҳангоми кори ПАРАЛЛЕЛИ якчанд агент пайдо
// мешавад: як агент саҳифа месозад, дигаре реестрро нигоҳ медорад, ва ҳеҷ кас
// нуқтаи васлро намебинад.

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { TimelineSubjectType } from "@buildhub/types";
import {
  CRM_HOME_HREF,
  CRM_NAV_ITEMS,
  CRM_ROOT_HREF,
  CRM_SETTINGS_PREFIX,
  crmSubjectHref,
} from "../navigation";

/**
 * Решаи дарахти маршрутҳои CRM.
 *
 * Аз `process.cwd()`, на аз `import.meta.url`: дар vitest+jsdom модул тавассути
 * сервери Vite бор мешавад ва `import.meta.url` схемаи `file:` надорад. Решаи
 * иҷро ҳамеша `apps/dashboard` аст — ҳамон ҷое, ки `vitest.config.ts` истодааст.
 */
const CRM_ROUTES_DIR = join(process.cwd(), "app", "(protected)", "crm");

/**
 * Ҳамаи роҳҳои ВОҚЕИИ CRM аз рӯи ҷойгиршавии `page.tsx`.
 *
 * Сегменти динамикӣ (`[leadId]`) ба `:param` табдил меёбад — тест ба НОМИ
 * параметр вобаста намемонад, вале шакли роҳро нигоҳ медорад.
 */
function collectRoutes(dir: string, prefix: string): string[] {
  const routes: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === "page.tsx") routes.push(prefix === "" ? "/" : prefix);
    if (!entry.isDirectory()) continue;
    // Папкаҳои хидматӣ маршрут намесозанд.
    if (entry.name === "__tests__" || entry.name.startsWith("_")) continue;
    const segment = entry.name.startsWith("[") ? ":param" : entry.name;
    routes.push(...collectRoutes(`${dir}/${entry.name}`, `${prefix}/${segment}`));
  }
  return routes;
}

const ACTUAL_ROUTES = new Set(collectRoutes(CRM_ROUTES_DIR, CRM_ROOT_HREF));

/** Роҳ бо ID-и воқеӣ -> шакли муқоисашавандаи `:param`. */
function routeShape(href: string): string {
  const path = href.split(/[?#]/, 1)[0] ?? href;
  return path
    .split("/")
    .map((segment) => (isIdSegment(segment) ? ":param" : segment))
    .join("/");
}

/** Сегменте, ки ID-и объект аст (тестҳо ID-и «хондашаванда» медиҳанд). */
function isIdSegment(segment: string): boolean {
  return /^(subject|lead|contact|deal|unit|hold)?-?\w*\d+$/.test(segment) && segment !== "";
}

describe("реестри навигатсия ва дарахти маршрутҳо", () => {
  it("дарахти маршрутҳо холӣ нест (тест худаш бемаъно нашавад)", () => {
    expect(ACTUAL_ROUTES.size).toBeGreaterThan(20);
    expect(ACTUAL_ROUTES.has(CRM_HOME_HREF)).toBe(true);
  });

  it("ҳар банди меню ба саҳифаи ВОҚЕӢ ишора мекунад", () => {
    const broken = CRM_NAV_ITEMS.filter((item) => !ACTUAL_ROUTES.has(item.href)).map(
      (item) => item.href
    );
    expect(broken).toEqual([]);
  });

  it("ҳар бахши воқеӣ дар меню ҳаст", () => {
    // Бахш = сегменти якуми баъди `/crm`. Саҳифаҳои дохилӣ (`/crm/leads/new`)
    // банди худро намехоҳанд, вале бахши БЕ банд аз меню умуман намоён
    // намешавад ва корбар ба он роҳ намеёбад.
    const sections = new Set<string>();
    for (const route of ACTUAL_ROUTES) {
      if (route === CRM_ROOT_HREF) continue;
      const parts = route.slice(CRM_ROOT_HREF.length + 1).split("/");
      const head = parts[0] ?? "";
      if (head === "") continue;
      // Танзимот сатҳи дуюм дорад: ҳар зербахш банди худро мегирад.
      sections.add(
        head === "settings" && parts[1] !== undefined
          ? `${CRM_SETTINGS_PREFIX}/${parts[1]}`
          : `${CRM_ROOT_HREF}/${head}`
      );
    }
    const registered = new Set(CRM_NAV_ITEMS.map((item) => item.href));
    const missing = [...sections].filter((href) => !registered.has(href)).sort();
    expect(missing).toEqual([]);
  });

  it("ҳеҷ банди меню такрор намешавад", () => {
    const hrefs = CRM_NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe("crmSubjectHref", () => {
  /** Ҳар навъи `TimelineSubjectType` — рӯйхати БАСТАи backend. */
  const TYPES: readonly TimelineSubjectType[] = [
    "contact",
    "lead",
    "opportunity",
    "unit_interest",
    "activity",
    "note",
    "showing",
    "reservation",
  ];

  /** Навъҳое, ки саҳифаи ХУДРО надоранд ва бояд `null` диҳанд. */
  const WITHOUT_PAGE: readonly TimelineSubjectType[] = ["note", "unit_interest"];

  it.each(TYPES)("навъи «%s» ё роҳи воқеӣ медиҳад, ё `null`", (type) => {
    const href = crmSubjectHref({ type, id: "subject-1" });
    if (WITHOUT_PAGE.includes(type)) {
      expect(href).toBeNull();
      return;
    }
    expect(href).not.toBeNull();
    expect(ACTUAL_ROUTES.has(routeShape(href ?? ""))).toBe(true);
  });
});
