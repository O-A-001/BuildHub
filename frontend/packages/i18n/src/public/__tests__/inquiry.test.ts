// Санҷиши луғати формаҳои оммавӣ (`public.inquiry.*`, Phase 4.9).
//
// `parity.test.ts` танҳо namespace-ҳои ВАСЛШУДА-ро (аз `publicNamespaces`)
// месанҷад. Namespace-и `inquiry` ҳанӯз ба barrel васл нашудааст — васлкунӣ як
// сатр аст ва аз orchestrator дархост шудааст, зеро `./index.ts` файли
// муштарак мебошад. То он вақт ҳамон қоидаҳо МАҲЗ ин ҷо санҷида мешаванд, то
// луғат бе муҳофиз намонад:
//
//   1. як маҷмӯи калид дар се забон;
//   2. префикси `public.inquiry.`;
//   3. ҳеҷ қимати холӣ ва ҳеҷ placeholder-и интерполятсия;
//   4. чор калиде, ки худи BACKEND мефиристад, воқеан вуҷуд доранд —
//      онҳо қисми қарордоди API мебошанд, на танҳо матн;
//   5. матни ризоият ва огоҳии «ин ҳанӯз банд нест» дар ҳар се забон
//      ҳатмист ва ҳеҷ гоҳ ихтиёрӣ намешавад.
//
// Рӯйхатҳо ҚАСДАН дастӣ навишта шудаанд, на аз луғат сохта: аз луғат сохта
// шуда, тест ҳамеша сабз мебуд ва калиди фаромӯшшударо намегирифт.

import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import { inquiry } from "../inquiry";

/** Калидҳое, ки `serializers_inquiry.py` дар ҷавоб мефиристад. */
const BACKEND_CONTRACT_KEYS = [
  "public.inquiry.success.message",
  "public.inquiry.success.step.review",
  "public.inquiry.success.step.call",
  "public.inquiry.success.step.keepReference",
] as const;

/** Матнҳое, ки набудани онҳо хатари ҳуқуқӣ месозад. */
const MANDATORY_KEYS = [
  "public.inquiry.field.consent",
  "public.inquiry.field.consentText",
  "public.inquiry.reservation.notice",
] as const;

/** Allowlist-и қиматҳои интихоб — ҳамон қиматҳои моделҳои backend. */
const OPTION_GROUPS: Array<[string, readonly string[]]> = [
  ["topic", ["general", "apartment", "project", "callback", "viewing", "mortgage"]],
  ["financing", ["cash", "installment", "mortgage", "unknown"]],
  ["contactTime", ["any", "morning", "afternoon", "evening"]],
  ["language", ["tg", "ru", "en"]],
];

const keysOf = (locale: Locale): string[] => Object.keys(inquiry[locale]).sort();

describe("namespace-и public.inquiry", () => {
  it("дар се забон ЯК маҷмӯи калид дорад", () => {
    const reference = keysOf("tg");
    for (const locale of LOCALES) {
      expect(keysOf(locale)).toEqual(reference);
    }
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

  it("ҳеҷ қимати холӣ надорад", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(inquiry[locale])) {
        if (value.trim() === "") empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("ҳеҷ placeholder-и интерполятсия надорад", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(inquiry[locale])) {
        if (/\{[^}]+\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });
});

describe("қарордод бо backend", () => {
  it("ҳар калиди фиристодаи backend вуҷуд дорад", () => {
    for (const locale of LOCALES) {
      for (const key of BACKEND_CONTRACT_KEYS) {
        expect(inquiry[locale][key], `${locale}: ${key}`).toBeTruthy();
      }
    }
  });
});

describe("матнҳои ҳатмӣ", () => {
  it("ризоият ва огоҳии банд дар ҳар се забон ҳастанд", () => {
    for (const locale of LOCALES) {
      for (const key of MANDATORY_KEYS) {
        expect((inquiry[locale][key] ?? "").trim().length, `${locale}: ${key}`).toBeGreaterThan(
          10
        );
      }
    }
  });
});

describe("қиматҳои интихоб", () => {
  it("ҳар қимат номи тарҷумашуда дорад ва токени хом нест", () => {
    const problems: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, values] of OPTION_GROUPS) {
        for (const value of values) {
          const key = `public.inquiry.${group}.${value}`;
          const text = inquiry[locale][key];
          if (text === undefined) problems.push(`${locale}: ${key} нест`);
          else if (text === value) problems.push(`${locale}: ${key} токени хом аст`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
