/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  DOMAIN_DICTIONARIES,
  errorMessage,
  formatDate,
  formatDateTime,
  formatDecimal,
  formatMoney,
  hasTranslation,
  localeKeys,
  LOCALES,
  statusLabel,
  translate,
  type Locale,
} from "./index";

/** Фосилаи ҷудонашаванда (NBSP) -> фосилаи оддӣ, то тест ба ICU вобаста набошад. */
const normalize = (value: string): string => value.replace(/[\u00A0\u202F]/g, " ");

const UNIT_STATUSES = [
  "draft",
  "available",
  "reserved",
  "booked",
  "sold",
  "blocked",
  "not_for_sale",
  "cancelled",
  "archived",
];

/** Ҳамаи рамзҳои хатое, ки backend бармегардонад, бояд тарҷума дошта бошанд. */
const ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "invalid_expected_version",
  "invalid_status_transition",
  "duplicate_unit",
  "hierarchy_mismatch",
  "invalid_price",
  "discount_out_of_range",
  "bulk_limit_exceeded",
  "import_invalid_file",
  "import_invalid_headers",
  "import_not_ready",
  "import_already_confirmed",
  // *** ЧАРО `rate_limit_exceeded` ИН ҶО НЕСТ ***
  // Backend чунин кодро НАМЕФИРИСТАД: реестри `ErrorCode` танҳо `rate_limited`
  // (429-и умумӣ) ва `api_rate_limit_exceeded` (ҳадди моҳонаи план) дорад.
  // Калиди решагии `error.rate_limit_exceeded` ҳеҷ гоҳ хонда намешуд ва
  // гейтро васеътар аз воқеият нишон медод. Вариантҳои ДОМЕНИИ
  // `<домен>.errors.rate_limit_exceeded` бошад ЗИНДАанд — онҳоро худи
  // resolver-и dashboard барои 429-и бе код МЕСОЗАД (`shared/errors.ts`),
  // бинобар ин онҳо ҷои худро нигоҳ медоранд.
  "rate_limited",
  "permission_denied",
  "not_found",
  "validation_error",
  "conflict",
  "internal_error",
  // 406 — қабати транспорт; `errorMessage` бе он ба «Хатои дохилӣ» мегузашт.
  "not_acceptable",
  // 409 аз `DELETE /files/{id}/` — ҳолати муқаррарии барқароршаванда.
  "file_in_use",
];

describe("domain dictionary registry", () => {
  // *** ЧАРО ИН ТЕСТ АЗ ДИСК МЕХОНАД ***
  //
  // Ҳар домени нав як файли `src/<домен>.ts` бо содироти `<домен>Messages`
  // аст. Пештар васли он се сатри дастии spread буд, ва фаромӯш кардани он
  // ҲЕҶ гейтро сурх намекард: модул компилятсия мешуд, тестҳои худи домен
  // сабз буданд, вале `translate()` калиди хомро бармегардонд. Маҳз ҳамин
  // тавр `publicContent` ва `officeSettings` берун монданд.
  //
  // Ин ҷо интизорӣ аз ФАЙЛҲО меояд, на аз рӯйхати `index.ts` — вагарна тест
  // ҳамон рӯйхатро бо худаш муқоиса мекард ва ҳамеша сабз мемонд.
  it("registers every dictionary module that exists on disk", () => {
    const modules = import.meta.glob("./*.ts", { eager: true }) as Record<
      string,
      Record<string, unknown>
    >;

    const onDisk: string[] = [];
    for (const [path, module] of Object.entries(modules)) {
      const fileName = path.split("/").pop() ?? path;
      if (fileName === "index.ts" || fileName.endsWith(".test.ts")) continue;
      for (const exportName of Object.keys(module)) {
        if (!exportName.endsWith("Messages")) continue;
        onDisk.push(exportName.slice(0, -"Messages".length));
      }
    }

    const registered = DOMAIN_DICTIONARIES.map(([name]) => name);
    expect(onDisk.length).toBeGreaterThan(0);
    // `crm` ва `public` папкаанд, на файли решагӣ — онҳо дар glob намеафтанд,
    // бинобар ин интизорӣ зермаҷмӯаи реестр аст, на баробарии он.
    expect(registered).toEqual(expect.arrayContaining(onDisk));
  });

  it("routes every registered dictionary key through translate()", () => {
    const unreachable: string[] = [];
    for (const [name, dictionary] of DOMAIN_DICTIONARIES) {
      for (const locale of LOCALES) {
        for (const [key, value] of Object.entries(dictionary[locale])) {
          if (translate(locale, key) !== value) unreachable.push(`${name}/${locale}: ${key}`);
        }
      }
    }
    expect(unreachable).toEqual([]);
  });
});

describe("i18n locales", () => {
  it("has tg as the default locale and tg/ru/en available", () => {
    expect(DEFAULT_LOCALE).toBe("tg");
    expect(LOCALES).toEqual(["tg", "ru", "en"]);
  });

  it("resolves every key tg defines in ru and en too", () => {
    const missing: string[] = [];
    for (const key of localeKeys("tg")) {
      for (const locale of ["ru", "en"] as Locale[]) {
        if (!hasTranslation(locale, key)) missing.push(`${locale}:${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has no extra keys in ru or en that tg does not define", () => {
    const tgKeys = new Set(localeKeys("tg"));
    for (const locale of ["ru", "en"] as Locale[]) {
      expect(localeKeys(locale).filter((key) => !tgKeys.has(key))).toEqual([]);
    }
  });

  it("never leaves an empty translation", () => {
    for (const locale of LOCALES) {
      for (const key of localeKeys(locale)) {
        expect(translate(locale, key).length).toBeGreaterThan(0);
      }
    }
  });

  it("translates known keys per locale", () => {
    expect(translate("tg", "auth.login")).toBe("Ворид шудан");
    expect(translate("ru", "auth.login")).toBe("Войти");
    expect(translate("en", "auth.login")).toBe("Sign in");
  });

  it("falls back to the key when missing", () => {
    expect(translate("tg", "does.not.exist")).toBe("does.not.exist");
  });

  it("has the Phase-2 inventory nav keys in every locale", () => {
    for (const locale of LOCALES) {
      for (const key of ["nav.projects", "nav.inventory", "nav.buildings", "nav.imports"]) {
        expect(translate(locale, key)).not.toBe(key);
      }
    }
  });
});

describe("error messages", () => {
  it("maps backend error codes to localized messages", () => {
    expect(errorMessage("tg", "invalid_credentials")).toContain("нодуруст");
    expect(errorMessage("ru", "permission_denied")).toContain("Доступ");
    expect(errorMessage("en", "permission_denied")).toContain("Permission");
  });

  it("has a real message for every backend error code in every locale", () => {
    for (const locale of LOCALES) {
      for (const code of ERROR_CODES) {
        expect(hasTranslation(locale, `error.${code}`)).toBe(true);
      }
    }
  });

  it("distinguishes stale_version from the internal_error fallback", () => {
    for (const locale of LOCALES) {
      expect(errorMessage(locale, "stale_version")).not.toBe(
        translate(locale, "error.internal_error")
      );
    }
  });

  it("uses internal_error fallback for unknown codes", () => {
    expect(errorMessage("tg", "totally_unknown_code")).toBe(translate("tg", "error.internal_error"));
  });

  it("prefers an explicit fallback over the generic message", () => {
    expect(errorMessage("tg", "totally_unknown_code", "custom")).toBe("custom");
  });
});

describe("statusLabel", () => {
  it("labels every unit status in every locale", () => {
    for (const locale of LOCALES) {
      for (const status of UNIT_STATUSES) {
        const label = statusLabel(locale, status);
        expect(label).not.toBe(`status.${status}`);
        expect(label).not.toBe(status);
      }
    }
  });

  it("maps the legacy `unavailable` status onto not_for_sale", () => {
    expect(statusLabel("ru", "unavailable")).toBe(translate("ru", "status.not_for_sale"));
  });

  it("returns the raw code for an unknown status", () => {
    expect(statusLabel("tg", "totally_unknown")).toBe("totally_unknown");
  });
});

describe("formatMoney", () => {
  it("keeps two decimals and groups thousands", () => {
    expect(normalize(formatMoney("en", "1234567.89", "TJS"))).toBe("1,234,567.89 TJS");
    expect(normalize(formatMoney("ru", "1234567.89", "TJS"))).toBe("1 234 567,89 TJS");
    expect(normalize(formatMoney("tg", "1234567.89", "TJS"))).toBe("1 234 567,89 TJS");
  });

  it("pads a missing fraction to two digits", () => {
    expect(normalize(formatMoney("en", "1000", "USD"))).toBe("1,000.00 USD");
    expect(normalize(formatMoney("en", "0.5", "USD"))).toBe("0.50 USD");
  });

  it("does not lose precision on large amounts (no float round-trip)", () => {
    const formatted = formatMoney("en", "12345678901234.56", "TJS");
    expect(formatted.replace(/\D/g, "")).toBe("1234567890123456");
  });

  it("rounds half up on the third decimal", () => {
    expect(normalize(formatMoney("en", "1.005", "USD"))).toBe("1.01 USD");
    expect(normalize(formatMoney("en", "0.999", "USD"))).toBe("1.00 USD");
    expect(normalize(formatMoney("en", "2.344", "USD"))).toBe("2.34 USD");
  });

  it("keeps the sign for negative amounts but not for a signed zero", () => {
    expect(normalize(formatMoney("en", "-1500.5", "USD"))).toBe("-1,500.50 USD");
    expect(normalize(formatMoney("en", "-0.001", "USD"))).toBe("0.00 USD");
  });

  it("returns an empty string for a missing amount", () => {
    expect(formatMoney("tg", null, "TJS")).toBe("");
    expect(formatMoney("tg", undefined, "TJS")).toBe("");
    expect(formatMoney("tg", "", "TJS")).toBe("");
  });

  it("returns the raw value when it is not a decimal string", () => {
    expect(formatMoney("tg", "abc", "TJS")).toBe("abc");
  });

  it("formats areas through formatDecimal without a currency", () => {
    expect(normalize(formatDecimal("en", "76.5"))).toBe("76.50");
    expect(formatDecimal("en", null)).toBe("");
  });
});

describe("formatDate", () => {
  it("formats an ISO timestamp for display", () => {
    expect(formatDate("ru", "2026-07-25T09:30:00Z")).toContain("2026");
    expect(formatDate("en", "2026-07-25T09:30:00Z")).toContain("2026");
    expect(formatDateTime("en", "2026-07-25T09:30:00Z")).toContain("2026");
  });

  it("returns an empty string for a missing date", () => {
    expect(formatDate("tg", null)).toBe("");
    expect(formatDateTime("tg", undefined)).toBe("");
  });

  it("returns the raw value for an unparsable date", () => {
    expect(formatDate("tg", "not-a-date")).toBe("not-a-date");
  });
});
