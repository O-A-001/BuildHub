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

import { describe, expect, it } from "vitest";
import { hasTranslation, LOCALES } from "@buildhub/i18n";

import {
  FIELD_HOME,
  FIELD_NAV_ITEMS,
  FIELD_NAV_PERMISSIONS,
  canSeeFieldNavItem,
  fieldNavTrail,
  hasAnyFieldPermission,
  isFieldNavItemActive,
  normalizePath,
  showFieldNav,
  visibleFieldNavItems,
} from "../navigation";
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
