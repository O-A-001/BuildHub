// Луғати `public.inquiry.*`: пуррагӣ, се забон ва ҚАРОРДОД бо пакети i18n.
//
// Чор чиз баста мешавад:
//   1. ҲАР калиде, ки компонент истифода мебарад, дар ҳар се забон ҳаст —
//      калиди хом ҳеҷ гоҳ ба саҳифаи оммавӣ намебарояд;
//   2. нусхаи маҳаллӣ ва `packages/i18n/src/public/inquiry.ts` АЙНАН
//      баробаранд (муҳофизати drift — ҳамон намунаи `features/mortgage`);
//   3. калидҳое, ки худи BACKEND мефиристад (`message_key` ва се қадами
//      `next_steps`), воқеан вуҷуд доранд — вагарна саҳифаи муваффақият
//      калиди техникӣ нишон медод;
//   4. ҳар қимати allowlist (мавзӯъ, тарзи пардохт, вақти занг, забон, коди
//      хато) матни худро дорад ва ҳеҷ токени ХОМ дар UI намемонад.
//
// Файли пакет тавассути роҳи НИСБӢ ворид мешавад, на аз `@buildhub/i18n`:
// namespace ҳанӯз ба barrel васл нашудааст ва тест бояд маҳз ҲАМОН файлро
// бубинад.

import { describe, expect, it } from "vitest";
import { LOCALES, type Locale } from "@buildhub/i18n";

import { inquiry } from "../../../../../../packages/i18n/src/public/inquiry";
import {
  INQ,
  INQUIRY_MESSAGES,
  inquiryErrorKey,
  inquiryMessageKeys,
  inquiryOptionKey,
  inquiryServerErrorKey,
} from "../messages";
import { resolveInquiryMessage } from "../i18n";
import { CONTACT_TIMES, FINANCING_TYPES, INQUIRY_LANGUAGES, INQUIRY_TOPICS } from "../types";

/** Калидҳое, ки backend мефиристад — қисми қарордоди API, на танҳо матн. */
const BACKEND_KEYS = [
  "public.inquiry.success.message",
  "public.inquiry.success.step.review",
  "public.inquiry.success.step.call",
  "public.inquiry.success.step.keepReference",
] as const;

/** Кодҳои хатои валидатсия, ки `validation.ts` бармегардонад. */
const FIELD_ERROR_CODES = [
  "name.required",
  "name.tooShort",
  "phone.required",
  "phone.invalid",
  "email.invalid",
  "message.tooLong",
  "consent.required",
  "apartment.required",
] as const;

/** Кодҳои хатои сервер, ки `api.ts` бармегардонад. */
const SERVER_ERROR_CODES = [
  "generic",
  "network",
  "rateLimited",
  "notFound",
  "disabled",
] as const;

const keysOf = (locale: Locale): string[] => Object.keys(INQUIRY_MESSAGES[locale]).sort();

describe("луғати формаи оммавӣ", () => {
  it("дар се забон ЯК маҷмӯи калид дорад", () => {
    const reference = keysOf("tg");
    for (const locale of LOCALES) {
      expect(keysOf(locale)).toEqual(reference);
    }
    // худсанҷиши тест: луғат воқеан мазмун дорад
    expect(reference.length).toBeGreaterThan(60);
  });

  it("ҳар калидро бо `public.inquiry.` сар мекунад", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("public.inquiry.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("ҳеҷ қимати холӣ намемонад", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(INQUIRY_MESSAGES[locale])) {
        if (value.trim() === "") empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("ҳеҷ placeholder-и интерполятсия надорад", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(INQUIRY_MESSAGES[locale])) {
        if (/\{[^}]+\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });
});

describe("қарордод бо пакети i18n", () => {
  it("нусхаи маҳаллӣ ва файли пакет АЙНАН баробаранд", () => {
    for (const locale of LOCALES) {
      expect(INQUIRY_MESSAGES[locale]).toEqual(inquiry[locale]);
    }
  });
});

describe("қарордод бо backend", () => {
  it("ҳар калиди фиристодаи backend матн дорад", () => {
    for (const locale of LOCALES) {
      for (const key of BACKEND_KEYS) {
        expect(INQUIRY_MESSAGES[locale][key], `${locale}: ${key}`).toBeTruthy();
        // Матн бояд аз худи калид ФАРҚ кунад — вагарна калиди хом намоён мешуд.
        expect(resolveInquiryMessage(locale, key)).not.toBe(key);
      }
    }
  });
});

describe("пуррагии калидҳои истифодашаванда", () => {
  it("ҳар калиди `INQ` дар ҳар се забон ҳаст", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of inquiryMessageKeys()) {
        if (INQUIRY_MESSAGES[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
    expect(Object.keys(INQ).length).toBeGreaterThan(25);
  });

  it("ҳар коди хатои майдон матн дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of FIELD_ERROR_CODES) {
        if (INQUIRY_MESSAGES[locale][inquiryErrorKey(code)] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар коди хатои сервер матн дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SERVER_ERROR_CODES) {
        if (INQUIRY_MESSAGES[locale][inquiryServerErrorKey(code)] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар қимати allowlist номи тарҷумашуда дорад ва токени хом нест", () => {
    const groups: Array<[string, readonly string[]]> = [
      ["topic", INQUIRY_TOPICS],
      ["financing", FINANCING_TYPES],
      ["contactTime", CONTACT_TIMES],
      ["language", INQUIRY_LANGUAGES],
    ];
    const problems: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, values] of groups) {
        for (const value of values) {
          const key = inquiryOptionKey(group, value);
          const text = INQUIRY_MESSAGES[locale][key];
          if (text === undefined) problems.push(`${locale}: ${key} нест`);
          else if (text === value) problems.push(`${locale}: ${key} токени хом аст`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

describe("resolveInquiryMessage", () => {
  it("калиди номаълумро худаш бармегардонад", () => {
    expect(resolveInquiryMessage("tg", "public.inquiry.nope")).toBe("public.inquiry.nope");
  });

  it("матни забони дархостшударо медиҳад", () => {
    expect(resolveInquiryMessage("ru", INQ.submit)).toBe(INQUIRY_MESSAGES.ru[INQ.submit]);
    expect(resolveInquiryMessage("en", INQ.submit)).toBe(INQUIRY_MESSAGES.en[INQ.submit]);
  });
});
