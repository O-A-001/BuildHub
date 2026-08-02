/// <reference types="vite/client" />
// Санҷиши parity-и луғати сайти оммавӣ (namespace-и `public.*`).
//
// Ҳамон қоидаҳои тести CRM, вале барои луғати ҶУДОГОНАи public — тести
// parity-и CRM қасдан васеъ карда нашудааст (қарордоди Phase 4.1, §7):
// ҳар домен тести худро дорад, то agent-ҳо дар як файл бархӯрд накунанд.

import { describe, expect, it } from "vitest";

import { LOCALES, hasTranslation, localeKeys, translate, type Locale } from "../../index";
import { publicMessages, publicNamespaces } from "../index";

/**
 * Калидҳое, ки компонентҳои қабати системавӣ ҲАТМАН истифода мебаранд.
 *
 * Рӯйхат ҚАСДАН дастӣ навишта шудааст, на аз луғат гирифта: агар аз луғат
 * сохта мешуд, тест ҳамеша сабз мебуд ва калиди фаромӯшшударо ошкор намекард.
 */
const REQUIRED_KEYS = [
  // skip-link ва интихобкунандаи забон
  "public.common.skipToContent",
  "public.common.language",
  "public.common.locale.tg",
  "public.common.locale.ru",
  "public.common.locale.en",
  "public.common.contactCta",
  // менюи пешфарз — айнан ROUTE_ALLOWLIST-и backend
  "public.navigation.home",
  "public.navigation.projects",
  "public.navigation.apartments",
  "public.navigation.about",
  "public.navigation.contact",
  "public.navigation.openMenu",
  "public.navigation.closeMenu",
  // ҳолатҳои система
  "public.errors.unavailable.title",
  "public.errors.unavailable.text",
  "public.errors.notFound.title",
  "public.errors.notFound.text",
  "public.errors.notFound.backHome",
  "public.errors.error.title",
  "public.errors.error.retry",
];

const keysOf = (locale: Locale): string[] => Object.keys(publicMessages[locale]).sort();

describe("public i18n parity", () => {
  it("defines the same key set in tg, ru and en", () => {
    const reference = new Set(keysOf("tg"));
    const missing: string[] = [];
    const extra: string[] = [];

    for (const locale of LOCALES) {
      if (locale === "tg") continue;
      const current = new Set(keysOf(locale));
      for (const key of reference) {
        if (!current.has(key)) missing.push(`${locale}: "${key}" нест (дар tg ҳаст)`);
      }
      for (const key of current) {
        if (!reference.has(key)) extra.push(`${locale}: "${key}" зиёдатӣ (дар tg нест)`);
      }
    }

    expect([...missing, ...extra]).toEqual([]);
  });

  it("prefixes every key with `public.` and its own namespace", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of publicNamespaces) {
      for (const locale of LOCALES) {
        for (const key of Object.keys(namespace[locale])) {
          if (!key.startsWith(`public.${name}.`)) wrong.push(`${name}/${locale}: ${key}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("registers every namespace file exactly once", () => {
    const names = publicNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  // *** ЧАРО ИН ТЕСТ АЗ ФАЙЛҲО МЕХОНАД, НА АЗ РАҚАМИ ДАСТӢ ***
  //
  // Пештар ин ҷо `expect(names).toHaveLength(9)` меистод. Чунин санҷиш ҳамон
  // рӯйхатеро месанҷад, ки худи `index.ts` эълон мекунад: файли нави
  // namespace сохта мешавад, ба `publicNamespaces` илова НАМЕШАВАД, рақами
  // дастӣ бетағйир мемонад — ва тест сабз мемонад. Маҳз ҳамин рӯй дод:
  // `content`, `contact`, `about` ва `inquiry` пурра навишта шуда буданд,
  // вале ҳеҷ ҷо ба barrel васл нашуда буданд, бинобар ин саҳифаҳои
  // news/blog/faq/promotions ба ҷои матн КАЛИДИ ХОМ нишон медоданд ва ҳамон
  // калид ба `<title>`-и саҳифа мерафт.
  //
  // Акнун манбаи интизорӣ худи ДИСК аст: ҳар модули `src/public/*.ts`, ки
  // объекти шакли `PublicNamespace` содир мекунад, бояд ё дар
  // `publicNamespaces` бошад, ё дар `MERGED_INTO_ANOTHER` бо сабаб.
  it("leaves no namespace file unregistered", () => {
    const modules = import.meta.glob("../*.ts", { eager: true }) as Record<
      string,
      Record<string, unknown>
    >;

    // `apartmentDetail` қасдан ҷудо нест: `apartments.ts` онро ба namespace-и
    // худ ҳамроҳ мекунад, то калидҳои саҳифаи тафсилот ҳамон префикси
    // `public.apartments.`-ро дошта бошанд.
    const MERGED_INTO_ANOTHER = new Set(["apartmentDetail"]);
    const NOT_NAMESPACE_MODULES = new Set(["index.ts", "types.ts"]);

    const isNamespace = (value: unknown): boolean => {
      if (typeof value !== "object" || value === null) return false;
      const candidate = value as Record<string, unknown>;
      return LOCALES.every((locale) => {
        const bucket = candidate[locale];
        if (typeof bucket !== "object" || bucket === null) return false;
        return Object.values(bucket as Record<string, unknown>).every(
          (entry) => typeof entry === "string"
        );
      });
    };

    const onDisk: string[] = [];
    for (const [path, module] of Object.entries(modules)) {
      const fileName = path.split("/").pop() ?? path;
      if (NOT_NAMESPACE_MODULES.has(fileName)) continue;
      for (const [exportName, value] of Object.entries(module)) {
        if (!isNamespace(value)) continue;
        if (MERGED_INTO_ANOTHER.has(exportName)) continue;
        onDisk.push(exportName);
      }
    }

    const registered = publicNamespaces.map(([name]) => name);
    expect(onDisk.length).toBeGreaterThan(0);
    expect([...onDisk].sort()).toEqual([...registered].sort());
  });

  it("never leaves an empty value", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(publicMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(publicMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("has every required system key in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of REQUIRED_KEYS) {
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("public keys inside the package dictionary", () => {
  it("exposes every public key through translate()", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (translate(locale, key) !== publicMessages[locale][key]) {
          missing.push(`${locale}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("overwrites no existing key of another domain", () => {
    // Ҳамаи калидҳои public префикси `public.` доранд ва ягон калиди дигар
    // бо он сар намешавад — пас spread дар `DICTS` ҳеҷ чизро гум намекунад.
    const publicKeys = new Set(keysOf("tg"));
    const others = localeKeys("tg").filter((key) => !key.startsWith("public."));
    expect(others.filter((key) => publicKeys.has(key))).toEqual([]);
    expect(others.length).toBeGreaterThan(0);
  });
});
