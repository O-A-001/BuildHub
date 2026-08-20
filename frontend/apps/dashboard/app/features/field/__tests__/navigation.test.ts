// Тестҳои реестри навигатсияи BUILDHUB FIELD — функсияҳои СОФ.
//
// Реестр ба чор саволи гуногун ҷавоб медиҳад (навори поёнӣ, дастрасӣ, сарлавҳа,
// роҳи бозгашт). Ин тестҳо ҳамаро аз ЯК сарчашма месанҷанд.
//
// *** ДУ ДАВОИ МУҲИМТАРИНИ ИН ФАЙЛ ***
//   1. Ду банди ШАХСӢ («Имрӯз», «Бештар») ҳатто бе ҳеҷ иҷозат намоён мемонанд —
//      вагарна корбари воридшуда навори холӣ мегирифт ва ҳатто роҳи баромадан
//      надошт.
//   2. Ҳар роҳ дар доираи PWA (`/field/`) мемонад. Роҳи берун аз доира дар
//      режими `standalone` браузерро мекушояд ва корбарро аз барномаи худ
//      берун мебарорад.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import { hasTranslation, LOCALES } from "@buildhub/i18n";

import {
  FIELD_HOME,
  FIELD_MORE_ITEMS,
  FIELD_NAV_ITEMS,
  FIELD_NAV_PERMISSIONS,
  canSeeFieldNavItem,
  fieldNavTrail,
  hasAnyFieldPermission,
  isFieldNavItemActive,
  normalizePath,
  showFieldNav,
  visibleFieldMoreItems,
  visibleFieldNavItems,
} from "../navigation";
import { FIELD_TODAY_SECTION_DEFS } from "../views/today-view";
import { FIELD_PERMISSIONS, FIELD_PWA_SCOPE, fieldRoutes, isFieldPath } from "../shared/constants";

const all = (): ((code: string) => boolean) => () => true;
const none = (): ((code: string) => boolean) => () => false;
const only =
  (...codes: string[]): ((code: string) => boolean) =>
  (code) =>
    codes.includes(code);

/** Бандҳои шахсӣ — онҳо ҳеҷ гоҳ пинҳон намешаванд. */
const PERSONAL_HREFS = [fieldRoutes.today, fieldRoutes.more];

describe("реестри навигатсияи майдонӣ · сохт", () => {
  it("ҳеҷ матни сахткодшуда надорад — танҳо калиди i18n", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const item of FIELD_NAV_ITEMS) {
        if (!hasTranslation(locale, item.labelKey)) missing.push(`${locale}: ${item.labelKey}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("маҳз ПАНҶ банд дорад", () => {
    // Панҷ банд дар 360px ба ҳар кадом ~72px медиҳад — болотар аз ҳадди ламси
    // 48px. Банди шашум ин ҳисобро вайрон мекард; банди нав бояд ба «Бештар»
    // дарояд, на ба навор.
    expect(FIELD_NAV_ITEMS).toHaveLength(5);
  });

  it("ҳар роҳ аз `fieldRoutes` меояд, на сатри дастӣ", () => {
    const known = new Set<string>(Object.values(fieldRoutes));
    expect(FIELD_NAV_ITEMS.filter((item) => !known.has(item.href)).map((i) => i.href)).toEqual([]);
  });

  it("ҳеҷ роҳ такрор намешавад", () => {
    const hrefs = FIELD_NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("ҳар иҷозат аз `FIELD_PERMISSIONS` меояд", () => {
    const known = new Set<string>(Object.values(FIELD_PERMISSIONS));
    expect(FIELD_NAV_PERMISSIONS.filter((code) => !known.has(code))).toEqual([]);
  });

  it("ҳар банди навор дар доираи PWA мемонад", () => {
    // *** ЧАРО ИН ТЕСТ МУҲИМ АСТ ***
    // Доира `/field/` аст. Банде, ки ба `/dashboard` ё `/login` мебарад, дар
    // режими `standalone` барномаро тарк мекунад: Chrome панели браузерро
    // мекушояд ва корбар аз барномаи худ ба tab-и оддӣ меафтад.
    const outside = FIELD_NAV_ITEMS.filter((item) => !item.href.startsWith(FIELD_PWA_SCOPE));
    expect(outside.map((item) => item.href)).toEqual([]);
  });

  it("экрани асосӣ `/field/today` аст, на `/field`", () => {
    // `/field` ба доираи `/field/` ДОХИЛ НЕСТ (муқоиса префикси сатрист).
    // Агар экрани асосӣ он мебуд, саҳифаи марказии барнома ҳамеша берун аз
    // доираи худ меистод.
    expect(FIELD_HOME).toBe(fieldRoutes.today);
    expect(FIELD_HOME.startsWith(FIELD_PWA_SCOPE)).toBe(true);
    expect(fieldRoutes.root.startsWith(FIELD_PWA_SCOPE)).toBe(false);
  });
});

describe("реестри навигатсияи майдонӣ · иҷозат", () => {
  it("бе ягон иҷозат ду банди ШАХСӢ намоён мемонанд", () => {
    // Навори холӣ корбари воридшударо бе ҳеҷ роҳ мемонд — ҳатто бе тугмаи
    // «Баромадан», ки дар «Бештар» аст.
    const visible = visibleFieldNavItems(none()).map((item) => item.href);
    expect(visible).toEqual(PERSONAL_HREFS);
  });

  it("бо ҳамаи иҷозатҳо ҳамаи панҷ банд намоён мешаванд", () => {
    expect(visibleFieldNavItems(all())).toHaveLength(FIELD_NAV_ITEMS.length);
  });

  it("`workforce.view_attendance` ТАНҲО банди ҳозириро илова мекунад", () => {
    const hrefs = visibleFieldNavItems(only(FIELD_PERMISSIONS.attendance)).map((i) => i.href);
    expect(hrefs).toEqual([fieldRoutes.today, fieldRoutes.attendance, fieldRoutes.more]);
  });

  it("банди бе иҷозат ПИНҲОН аст", () => {
    const item = FIELD_NAV_ITEMS.find((entry) => entry.href === fieldRoutes.tasks);
    expect(item).toBeDefined();
    expect(canSeeFieldNavItem(item!, none())).toBe(false);
    expect(canSeeFieldNavItem(item!, only(FIELD_PERMISSIONS.tasks))).toBe(true);
  });

  it("`hasAnyFieldPermission` бандҳои шахсиро ҲИСОБ НАМЕКУНАД", () => {
    // Вагарна ҷавоб ҳамеша `true` мебуд ва савол маъно намедошт.
    expect(hasAnyFieldPermission(none())).toBe(false);
    expect(hasAnyFieldPermission(only(FIELD_PERMISSIONS.notifications))).toBe(true);
  });

  it("`showFieldNav` гейти ПЛАН надорад", () => {
    // Ин қарори МЕЪМОРИСТ: `/field` сарҳади нав намесозад ва план дар ҳамон
    // модуле мемонад, ки маълумотро медиҳад. Тест онро сабт мекунад, то касе
    // онро «фаромӯшӣ» набинад ва гейти дуюм илова накунад.
    expect(showFieldNav(all(), () => false)).toBe(true);
    expect(showFieldNav(none(), () => true)).toBe(false);
  });
});

describe("реестри навигатсияи майдонӣ · роҳ ва ҳолати фаъол", () => {
  it("`normalizePath` query, hash ва slash-и охиринро мебардорад", () => {
    expect(normalizePath("/field/tasks/")).toBe("/field/tasks");
    expect(normalizePath("/field/tasks?a=1")).toBe("/field/tasks");
    expect(normalizePath("/field/tasks#top")).toBe("/field/tasks");
    expect(normalizePath("/")).toBe("/");
  });

  it("`/field`-и каноникӣ банди «Имрӯз»-ро фаъол мекунад", () => {
    // Корбар ҳамон экранро мебинад; навори бе банди фаъол ӯро гум мекард.
    const today = FIELD_NAV_ITEMS[0];
    expect(today).toBeDefined();
    expect(isFieldNavItemActive(today!, fieldRoutes.root)).toBe(true);
    expect(isFieldNavItemActive(today!, fieldRoutes.today)).toBe(true);
    expect(isFieldNavItemActive(today!, fieldRoutes.tasks)).toBe(false);
  });

  it("роҳи бозгашт барои экрани асосӣ ЯК зина дорад ва он истинод надорад", () => {
    const trail = fieldNavTrail(fieldRoutes.today);
    expect(trail).toHaveLength(1);
    expect(trail[0]?.href).toBeNull();
    // `/field`-и каноникӣ ҳамон як зинаро медиҳад — ду зинаи гуногун барои як
    // мазмун корбарро ба иштибоҳ мебурд.
    expect(fieldNavTrail(fieldRoutes.root)).toEqual(trail);
  });

  it("роҳи бозгашт барои экрани дарунӣ аз «Имрӯз» оғоз мешавад", () => {
    const trail = fieldNavTrail(fieldRoutes.tasks);
    expect(trail.map((step) => step.key)).toEqual([FIELD_HOME, fieldRoutes.tasks]);
    expect(trail[0]?.href).toBe(FIELD_HOME);
    expect(trail[1]?.href).toBeNull();
  });

  it("`isFieldPath` бо префикси шабеҳ фиреб намехӯрад", () => {
    // Маҳз ҳамон хатои префикси сатрӣ, ки доираи PWA-ро низ таҳдид мекунад.
    expect(isFieldPath("/field")).toBe(true);
    expect(isFieldPath("/field/tasks")).toBe(true);
    expect(isFieldPath("/fieldwork")).toBe(false);
    expect(isFieldPath("/dashboard")).toBe(false);
  });
});

// =============================================================================
// РӮЙХАТИ «БЕШТАР» — ДАРВОЗАИ ЭКРАНҲОИ БЕРУН АЗ НАВОР
// =============================================================================
//
// *** ЧАРО ИН БЛОК ВУҶУД ДОРАД ***
// Санҷиши ЗИНДА ошкор кард, ки се экрани корӣ (`/field/daily-report`,
// `/field/progress`, `/field/documents`) дар ТАМОМИ барнома ягон истиноди
// даромад надоштанд. Онҳо мавҷуд буданд, бор мешуданд ва маълумоти воқеӣ
// нишон медоданд — вале ба онҳо расидан танҳо бо навиштани ДАСТИИ суроға
// имконпазир буд.
//
// Тести зерин рӯйхати экранҳоро аз СИСТЕМАИ ФАЙЛҲО мегирад, на аз рӯйхати
// дастӣ. Маҳз ин фарқи ҳалкунанда аст: экрани НАВ, ки касе фардо илова
// мекунад ва дар ҳеҷ реестр қайд намекунад, ҳамин тестро МЕШИКАНАД. Рӯйхати
// дастӣ дар ин ҷо ҳамон холигоҳро такрор мекард, ки ошкор шудааст.

/** Ҳамаи роҳҳои `app/(field)/field/*` — манбаи ҲАҚИҚИИ экранҳо. */
function screenRoutesOnDisk(): string[] {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(here, "..", "..", "..", "(field)", "field");
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    // Сегменти динамикӣ (`[id]`) экрани мустақил нест — ба он аз рӯйхати
    // волидайн мераванд, на аз меню.
    .filter((entry) => !entry.name.startsWith("["))
    .map((entry) => `/field/${entry.name}`)
    .sort();
}

/** Ҳар роҳе, ки корбар бо ЛАМС расида метавонад. */
function reachableRoutes(): Set<string> {
  const reachable = new Set<string>();
  for (const item of FIELD_NAV_ITEMS) reachable.add(item.href);
  for (const item of FIELD_MORE_ITEMS) reachable.add(item.href);
  for (const section of FIELD_TODAY_SECTION_DEFS) {
    if (section.route !== null) reachable.add(section.route);
  }
  return reachable;
}

describe("реестри навигатсияи майдонӣ · рӯйхати «Бештар»", () => {
  it("ҲАР экрани дискӣ ҳадди аққал ЯК роҳи ламсӣ дорад", () => {
    const reachable = reachableRoutes();
    // `/field/login` истисно аст ва ин ҳолати ВОҚЕӢ мебошад, на фаромӯшӣ:
    // ба он корбари БЕ сессия аз ҷониби `FieldShell` бурда мешавад, ва
    // корбари воридшуда ҳеҷ гоҳ набояд банди «Вуруд»-ро бинад.
    const orphans = screenRoutesOnDisk().filter(
      (route) => route !== "/field/login" && !reachable.has(route)
    );
    expect(orphans).toEqual([]);
  });

  it("бандҳои «Бештар» бо навори поёнӣ такрор намешаванд", () => {
    // Такрор корбарро ба шубҳа мебурд: як экран дар ду ҷои гуногуни як саҳифа.
    const navHrefs = new Set(FIELD_NAV_ITEMS.map((item) => item.href));
    const duplicates = FIELD_MORE_ITEMS.filter((item) => navHrefs.has(item.href));
    expect(duplicates).toEqual([]);
  });

  it("ҳеҷ матни сахткодшуда надорад — танҳо калиди i18n дар ҳар се забон", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const item of FIELD_MORE_ITEMS) {
        if (!hasTranslation(locale, item.labelKey)) missing.push(`${locale}: ${item.labelKey}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар банд иҷозат талаб мекунад ва бе он пинҳон мешавад", () => {
    // Дар «Бештар» банди ШАХСӢ нест: ҳар сатр маълумоти ШИРКАТро мекушояд.
    expect(FIELD_MORE_ITEMS.every((item) => item.permission !== undefined)).toBe(true);
    expect(visibleFieldMoreItems(none())).toEqual([]);
    expect(visibleFieldMoreItems(all())).toEqual(FIELD_MORE_ITEMS);
  });

  it("иҷозати як домен экранҳои домени ДИГАРро намекушояд", () => {
    const construction = visibleFieldMoreItems(only(FIELD_PERMISSIONS.tasks));
    expect(construction.map((item) => item.href)).toEqual([
      "/field/daily-report",
      "/field/progress",
      "/field/inspections",
      "/field/defects",
      "/field/documents",
    ]);

    const warehouse = visibleFieldMoreItems(only(FIELD_PERMISSIONS.warehouse));
    expect(warehouse.map((item) => item.href)).toEqual(["/field/materials", "/field/equipment"]);
  });

  it("ҳар роҳ дар доираи PWA мемонад", () => {
    // Роҳи берун аз `/field/` дар режими `standalone` браузерро мекушояд ва
    // корбарро аз барномаи худ берун мебарорад.
    for (const item of FIELD_MORE_ITEMS) {
      expect(item.href.startsWith(FIELD_PWA_SCOPE)).toBe(true);
      expect(isFieldPath(item.href)).toBe(true);
    }
  });
});
