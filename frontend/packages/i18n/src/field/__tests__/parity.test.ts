// Parity-и луғати BUILDHUB FIELD (Phase 15).
//
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва калиди фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.

import { describe, expect, it } from "vitest";

import { DOMAIN_DICTIONARIES, LOCALES, translate } from "../../index";
import {
  fieldErrorMessage,
  fieldMessages,
  fieldNamespaces,
  mergeFieldNamespaces,
} from "../index";
import type { FieldNamespace } from "../types";

/** Тартиби namespace-ҳо — тағйири он бояд ошкор бошад. */
const NAMESPACE_NAMES = ["common", "errors", "shell", "pages", "reporting"];

/**
 * Кадом namespace кадом префиксро СОҲИБӢ мекунад.
 *
 * Ин ҷадвал сарҳади файлҳоро месозад: калиди нав ба ҷои «дилхоҳ» намеафтад ва
 * ду агент дар як префикс бархӯрд намекунанд. Вақте экрани ба маълумот
 * расида аз `pages` ба файли худ ҷудо мешавад, ҳамин ҷадвал ҳамон рӯз ошкоро
 * тағйир меёбад — ва `git diff` онро нишон медиҳад.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["field.common.", "field.nav."],
  errors: ["field.errors."],
  shell: ["field.shell."],
  pages: [
    "field.today.",
    "field.tasks.",
    "field.attendance.",
    "field.notifications.",
    "field.more.",
    "field.login.",
    // Мавҷи дуюм — қабати АМАЛИЁТӢ (мавод, техника, ҳуҷҷат). Онҳо дар ҳамин
    // файл монданд, зеро `field.attendance.` ва `field.notifications.` аллакай
    // ин ҷоянд ва ҳамон се экран бо онҳо як маҷмӯаи кориро месозанд; ҷудо
    // кардани се префикс ба файли нав калидҳои як экранро ба ду ҷо мебурд.
    "field.materials.",
    "field.equipment.",
    "field.documents.",
  ],
  // Экранҳои ба API ВАСЛШУДА. Ҳар яке даҳҳо калид дорад (номи ҳолат, номи
  // майдон, матни диалог) — маҳз аз ин рӯ онҳо файли худро гирифтанд, на сатри
  // нав дар `pages.ts`.
  reporting: [
    "field.reporting.",
    "field.dailyReport.",
    "field.progress.",
    "field.inspection.",
    "field.defect.",
  ],
};

/**
 * Кодҳои умумии транспорт, ки экрани майдонӣ ҳар рӯз мебинад.
 *
 * Сарчашма — блоки якуми `backend/apps/common/api/errors.py`. Ин домен коди
 * ХУДРО надорад: `/field` сарҳади нав намесозад, балки ҳамон API-ро даъват
 * мекунад.
 */
const SHARED_ERROR_CODES = [
  "network_error",
  "permission_denied",
  "not_found",
  "validation_error",
  "stale_version",
  "expected_version_required",
  "business_rule_violation",
  "rate_limited",
  "service_unavailable",
  "unknown",
];

/** Панҷ банди навигатсияи поёнӣ — ҳамон рӯйхати `features/field/navigation.ts`. */
const NAV_KEYS = [
  "field.nav.today",
  "field.nav.tasks",
  "field.nav.attendance",
  "field.nav.notifications",
  "field.nav.more",
];

/**
 * Ҳар экрани РӮЙХАТӢ — сарлавҳа ва ҷуфти матни ҳолати холӣ дорад.
 *
 * Чор экрани охирин ба API-и сохтмон васл шудаанд, вале талабот ҳамон аст:
 * прораб бояд бидонад, ки дар ин экран УМУМАН чӣ пайдо мешавад.
 */
const SCREEN_PREFIXES = [
  "field.today",
  "field.tasks",
  "field.attendance",
  "field.notifications",
  "field.dailyReport",
  "field.progress",
  "field.inspection",
  "field.defect",
  "field.materials",
  "field.equipment",
  "field.documents",
];

// =============================================================================
// 1. Сохт
// =============================================================================

describe("луғати майдонӣ · сохт", () => {
  it("тартиби namespace-ҳо тағйир наёфтааст", () => {
    expect(fieldNamespaces.map(([name]) => name)).toEqual(NAMESPACE_NAMES);
  });

  it("ҳар калид маҳз ба namespace-и соҳиби префикси худ тааллуқ дорад", () => {
    const foreign: string[] = [];
    for (const [name, namespace] of fieldNamespaces) {
      const prefixes = NAMESPACE_PREFIXES[name] ?? [];
      for (const key of Object.keys((namespace as FieldNamespace).tg)) {
        if (!prefixes.some((prefix) => key.startsWith(prefix))) foreign.push(`${name}: ${key}`);
      }
    }
    expect(foreign).toEqual([]);
  });

  it("ҳар се забон АЙНАН ҳамон калидҳоро доранд", () => {
    const tg = Object.keys(fieldMessages.tg).sort();
    expect(Object.keys(fieldMessages.ru).sort()).toEqual(tg);
    expect(Object.keys(fieldMessages.en).sort()).toEqual(tg);
  });

  it("ҳеҷ матн холӣ нест ва ҳеҷ placeholder надорад", () => {
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(fieldMessages[locale])) {
        if (value.trim() === "") bad.push(`${locale}: ${key} (холӣ)`);
        // Матнҳои таркибӣ аз ҶУЗЪҲО сохта мешаванд — шаблони `{name}` манъ аст.
        if (/\{[a-zA-Z_]+\}/.test(value)) bad.push(`${locale}: ${key} (placeholder)`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("бархӯрди калид байни namespace-ҳо `Error` мепартояд", () => {
    const first: FieldNamespace = {
      tg: { "field.common.dup": "як" },
      ru: { "field.common.dup": "один" },
      en: { "field.common.dup": "one" },
    };
    const second: FieldNamespace = {
      tg: { "field.common.dup": "ду" },
      ru: { "field.common.dup": "два" },
      en: { "field.common.dup": "two" },
    };
    expect(() =>
      mergeFieldNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/field\.common\.dup/);
  });

  it("домен дар реестри умумӣ сабт шудааст ва аз `translate()` мегузарад", () => {
    // Бе сатр дар `DOMAIN_DICTIONARIES` модул дар диск мебуд, тестҳои худаш
    // сабз мемонданд, вале `translate()` калиди ХОМро бармегардонд — маҳз он
    // чизе, ки `publicContent` ва `officeSettings` як бор аз сар гузарониданд.
    expect(DOMAIN_DICTIONARIES.map(([name]) => name)).toContain("field");

    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(fieldMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });

  it("ҳеҷ калид аз домени дигар такрор намешавад", () => {
    // `/field` матни ХУДРО дорад ва матни `construction.*`/`workforce.*`-ро
    // НАМЕПӮШОНАД. Агар калиди ҳамном пайдо мешуд, `mergeDomains` луғати
    // охиринро болои қаблӣ мегузошт — ва домени майдонӣ, ки ОХИРИН сабт
    // шудааст, хомӯшона матни домени кориро иваз мекард.
    const foreign = Object.keys(fieldMessages.tg).filter((key) => !key.startsWith("field."));
    expect(foreign).toEqual([]);
  });
});

// =============================================================================
// 2. Навигатсия ва экранҳо
// =============================================================================

describe("луғати майдонӣ · навигатсия", () => {
  it("ҳар панҷ банди навигатсияи поёнӣ дар ҳар се забон ном дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of NAV_KEYS) {
        if (fieldMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("номи банд дар доираи як забон ЯГОНА аст", () => {
    // Ду банди ҳамном дар навигатсияи поёнӣ фарқи онҳоро аз байн мебурд:
    // корбар «Ҳозирӣ»-ро аз «Ҳозирӣ» ҷудо карда наметавонист.
    for (const locale of LOCALES) {
      const names = NAV_KEYS.map((key) => fieldMessages[locale][key]);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it("номи банд барои экрани 360px КӮТОҲ аст", () => {
    // Панҷ банд паҳнои экранро тақсим мекунанд: дар 360px ба ҳар банд ~64px
    // мерасад. Номи дарозтар аз 16 аломат дар он ҷо бурида мешуд ва корбар се
    // банди якхелаи «Ҳо…»-ро медид. Ин ҳадди ВОҚЕИИ экран аст, на сабк.
    const tooLong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of NAV_KEYS) {
        const value = fieldMessages[locale][key] ?? "";
        if (value.length > 16) tooLong.push(`${locale}: ${key} (${value.length})`);
      }
    }
    expect(tooLong).toEqual([]);
  });

  it("ҳар экран сарлавҳа ва ҶУФТИ пурраи матни ҳолати холӣ дорад", () => {
    // Ҳолати холии бе `hint` ба корбар мегӯяд «чизе нест», вале намегӯяд, ки
    // дар ин экран УМУМАН чӣ пайдо мешавад — ва прораб намедонад, интизор
    // шавад ё ба админ занг занад.
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const prefix of SCREEN_PREFIXES) {
        for (const suffix of ["title", "empty", "emptyHint"]) {
          const key = `${prefix}.${suffix}`;
          if (fieldMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("матни ҳолати холӣ дар бораи РЕЖАИ РУШД гап намезанад", () => {
    // «Дар ин мавҷ ҳанӯз нест» ба прораб ҳеҷ маъное надорад ва рӯзи васл шудани
    // маълумот ба матни дурӯғ табдил меёфт. Ин тест ҳамон луғати дохилиро
    // ошкоро манъ мекунад.
    const forbidden = /мавҷ|фаза|phase|coming soon|скоро|в разработке|TODO/i;
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(fieldMessages[locale])) {
        if (forbidden.test(value)) bad.push(`${locale}: ${key}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

// =============================================================================
// 3. Хатоҳо
// =============================================================================

describe("луғати майдонӣ · хатоҳо", () => {
  it("ҳар коди умумии транспорт матн дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SHARED_ERROR_CODES) {
        if (fieldMessages[locale][`field.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("коди ношинос ба паёми умумӣ меафтад, на ба худи код ва на ба сатри холӣ", () => {
    for (const locale of LOCALES) {
      const message = fieldErrorMessage(locale, "hech_kadom_code");
      expect(message).toBe(fieldMessages[locale]["field.errors.unknown"]);
      expect(message).not.toBe("");
      expect(message).not.toBe("hech_kadom_code");
    }
  });

  it("`fallback`-и додашуда аз паёми умумӣ болотар аст", () => {
    for (const locale of LOCALES) {
      expect(fieldErrorMessage(locale, "hech_kadom_code", "матни сервер")).toBe("матни сервер");
      // …вале коди ШИНОХТА ҳамоно матни ХУДРО медиҳад: тарҷумаи мо аз матни
      // хоми сервер беҳтар аст ва забони корбарро медонад.
      expect(fieldErrorMessage(locale, "not_found", "матни сервер")).toBe(
        fieldMessages[locale]["field.errors.not_found"]
      );
    }
  });

  it("ҳар коди транспорт паёми ҶУДО дорад", () => {
    for (const locale of LOCALES) {
      const seen = new Map<string, string>();
      for (const code of SHARED_ERROR_CODES) {
        if (code === "unknown") continue;
        const message = fieldErrorMessage(locale, code);
        expect(message).not.toBe(fieldMessages[locale]["field.errors.unknown"]);
        expect(seen.get(message)).toBeUndefined();
        seen.set(message, code);
      }
    }
  });
});

// =============================================================================
// 4. Ростқавлии матни ОФЛАЙН — муҳимтарин тести ин файл
// =============================================================================

describe("луғати майдонӣ · ростқавлии офлайн", () => {
  it("матни офлайн ҳеҷ гоҳ намегӯяд, ки корбар аз система баромад", () => {
    // *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
    // `access` танҳо дар хотираи модул аст ва ҳар боркунӣ `refreshSession()`-и
    // шабакавӣ мехоҳад. Дар офлайн ин дархост намеравад ва `me` `null` мемонад
    // — яъне ҳолати офлайн аз ҳолати «сессия тамом шуд» дар КОД фарқ намекунад.
    // Танҳо матн онҳоро ҷудо мекунад. Агар касе рӯзе матни осонтари «Шумо
    // баромадед»-ро гузорад, корбар дар майдон паролро меҷӯяд ва ба админ занг
    // мезанад — ва ҳеҷ кадоме кӯмак намекунад, зеро мушкил шабака аст.
    //
    // *** ЧАРО ШАКЛИ ИНКОРӢ ИҶОЗАТ АСТ ***
    // Манъ ба ДАЪВО тааллуқ дорад («шумо баромадед»), на ба ИНКОР («шумо
    // набаромадаед»). Инкор маҳз ҳамон чизест, ки мо мехоҳем: он тарси
    // корбарро пеш аз пайдо шуданаш мебандад. Аз ин рӯ ҳар намуна посбони
    // инкори худро дорад — вагарна тест матни ДУРУСТро сурх мекард (маҳз
    // ҳамин ҳангоми навиштани ин файл рӯй дод).
    const forbidden = [
      /(?<!на)баромадед/i,
      /(?<!не )вышли/i,
      /(?<!not )signed out/i,
      /(?<!not )logged out/i,
      /сессия тамом/i,
      /сессия истекла/i,
    ];
    const offlineKeys = [
      "field.shell.offline",
      "field.shell.offlineHint",
      "field.shell.offlineLocked",
      "field.shell.offlineLockedHint",
      "field.shell.offlineLockedAction",
      "field.login.offline",
      "field.login.offlineHint",
    ];
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const key of offlineKeys) {
        const value = fieldMessages[locale][key];
        expect(value).toBeDefined();
        if (forbidden.some((pattern) => pattern.test(value ?? ""))) bad.push(`${locale}: ${key}`);
      }
    }
    expect(bad).toEqual([]);

    // Посбони худи ПОСБОН. Пас аз илова кардани lookbehind намунаҳо метавонанд
    // ҳеҷ гоҳ наафтанд — он гоҳ тест ҳамеша сабз мемонад ва ҳеҷ чизро ҳифз
    // намекунад. Ин ҷо ошкоро исбот мешавад, ки шакли ДАЪВОГӢ ҳамоно гирифта
    // мешавад.
    const claims = ["Шумо аз система баромадед", "Вы вышли из системы", "You are signed out"];
    for (const claim of claims) {
      expect(forbidden.some((pattern) => pattern.test(claim))).toBe(true);
    }
  });

  it("матни офлайни сессия ошкоро мегӯяд, ки корбар НАбаромадааст", () => {
    // Инкори ошкор лозим аст: экрани холии бе шарҳ худаш «маро бароварданд»-ро
    // мефаҳмонад. Матни тоҷикӣ ва русӣ ҳарду ҳамон инкорро доранд.
    expect(fieldMessages.tg["field.shell.offlineLockedHint"]).toMatch(/набаромадаед/);
    expect(fieldMessages.ru["field.shell.offlineLockedHint"]).toMatch(/не вышли/);
    expect(fieldMessages.en["field.shell.offlineLockedHint"]).toMatch(/not signed out/);
  });
});
