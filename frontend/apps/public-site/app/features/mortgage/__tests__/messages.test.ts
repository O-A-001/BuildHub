// Луғати `public.mortgage.*`: пуррагӣ, се забон ва ҚАРОРДОД бо пакети i18n.
//
// Се чиз баста мешавад:
//   1. ҲАР калиде, ки компонент истифода мебарад, дар ҳар се забон ҳаст —
//      калиди хом ҳеҷ гоҳ ба саҳифаи оммавӣ намебарояд;
//   2. нусхаи маҳаллӣ ва `packages/i18n/src/public/mortgage.ts` АЙНАН
//      баробаранд (муҳофизати drift — ҳамон намунаи
//      `lib/__tests__/apartmentQueryContract.test.ts`);
//   3. огоҳии ҳатмии ҳуқуқӣ (§4-и супориш) дар ҳар се забон вуҷуд дорад ва
//      холӣ нест.
//
// Файли пакет тавассути роҳи НИСБӢ ворид мешавад, на аз `@buildhub/i18n`:
// namespace ҳанӯз ба barrel васл нашудааст ва тест бояд маҳз ҲАМОН файлро
// бубинад. Воридкунӣ дар `__tests__` аст, бинобар ин муҳофизати меъмории
// `noDashboardImport` (ки `__tests__`-ро сарфи назар мекунад) вайрон намешавад.

import { describe, expect, it } from "vitest";
import { LOCALES, type Locale } from "@buildhub/i18n";

import { mortgage } from "../../../../../../packages/i18n/src/public/mortgage";
import { MORTGAGE_ERROR_KEYS, MORTGAGE_MESSAGES, MTG, mortgageMessageKeys } from "../messages";
import { resolveMortgageMessage } from "../i18n";
import { MORTGAGE_ERROR_CODES } from "../types";

const keysOf = (locale: Locale): string[] => Object.keys(MORTGAGE_MESSAGES[locale]).sort();

describe("луғати калкулятор", () => {
  it("дар се забон ЯК маҷмӯи калид дорад", () => {
    const reference = keysOf("tg");
    for (const locale of LOCALES) {
      expect(keysOf(locale)).toEqual(reference);
    }
    // худсанҷиши тест: луғат воқеан мазмун дорад
    expect(reference.length).toBeGreaterThan(70);
  });

  it("ҳар калидро бо `public.mortgage.` сар мекунад", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("public.mortgage.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("ҳеҷ қимати холӣ намемонад", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(MORTGAGE_MESSAGES[locale])) {
        if (value.trim() === "") empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("ҳеҷ placeholder-и интерполятсия надорад", () => {
    // Ададҳо (маблағ, моҳ, фоиз) дар компонент ҷудо render мешаванд.
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(MORTGAGE_MESSAGES[locale])) {
        if (/[{}]/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("ҳеҷ токени техникии snake_case ба хонанда намебарорад", () => {
    const technical: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(MORTGAGE_MESSAGES[locale])) {
        if (value.includes("_")) technical.push(`${locale}: ${key} = "${value}"`);
      }
    }
    expect(technical).toEqual([]);
  });

  it("ҳар калиди истифодашаванда дар ҳар се забон матн дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of mortgageMessageKeys()) {
        if (MORTGAGE_MESSAGES[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳеҷ калиди зиёдатӣ надорад — луғат ва код аз ҳам ҷудо намешаванд", () => {
    const used = new Set(mortgageMessageKeys());
    expect(keysOf("tg").filter((key) => !used.has(key))).toEqual([]);
  });

  it("ҲАР коди хато калиди матн дорад", () => {
    expect(Object.keys(MORTGAGE_ERROR_KEYS).sort()).toEqual([...MORTGAGE_ERROR_CODES].sort());
  });

  it("огоҳии ҳатмӣ дар ҳар се забон ҳаст ва мазмун дорад", () => {
    for (const locale of LOCALES) {
      const text = MORTGAGE_MESSAGES[locale][MTG.disclaimerText] ?? "";
      expect(text.length).toBeGreaterThan(40);
      expect(MORTGAGE_MESSAGES[locale][MTG.disclaimerTitle] ?? "").not.toBe("");
    }
  });
});

describe("қарордод бо `packages/i18n/src/public/mortgage.ts`", () => {
  it("маҷмӯи калидҳо АЙНАН баробар аст", () => {
    for (const locale of LOCALES) {
      expect(Object.keys(mortgage[locale]).sort()).toEqual(keysOf(locale));
    }
  });

  it("ҳар қимат АЙНАН баробар аст", () => {
    const different: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(MORTGAGE_MESSAGES[locale])) {
        if (mortgage[locale][key] !== value) different.push(`${locale}: ${key}`);
      }
    }
    expect(different).toEqual([]);
  });
});

describe("resolveMortgageMessage", () => {
  it("матни забони дархостшударо медиҳад", () => {
    expect(resolveMortgageMessage("tg", MTG.pageTitle)).toBe(
      MORTGAGE_MESSAGES.tg[MTG.pageTitle],
    );
    expect(resolveMortgageMessage("en", MTG.pageTitle)).toBe(
      MORTGAGE_MESSAGES.en[MTG.pageTitle],
    );
  });

  it("калиди тамоман ношиносро худи калид бармегардонад", () => {
    expect(resolveMortgageMessage("tg", "public.mortgage.nope")).toBe("public.mortgage.nope");
  });

  it("калиди системавии пакетро низ мебинад", () => {
    // Тарҷумон ҳам луғати худӣ ва ҳам луғати умумиро мепӯшонад, бинобар ин
    // компонентҳо ду тарҷумони гуногун лозим надоранд.
    expect(resolveMortgageMessage("tg", "public.common.contactCta")).not.toBe(
      "public.common.contactCta",
    );
  });
});
