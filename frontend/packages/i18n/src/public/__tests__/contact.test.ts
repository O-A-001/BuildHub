// Санҷиши луғати саҳифаҳои тамос/офисҳо/дар бораи мо (Phase 4.13).
//
// `parity.test.ts` танҳо namespace-ҳои РӮЙХАТШУДАро месанҷад. Ин ҷо луғат
// МУСТАҚИЛ санҷида мешавад — сабаб амалист: `src/public/index.ts` файли
// МУШТАРАКИ чанд агент аст ва дар ин фаза даст расонида намешавад; сатри
// бақайдгирӣ дар `needs_from_orchestrator` дархост шудааст. Тест бояд НАМЕ
// интизори он сатр шавад, вагарна луғати нав то васлкунӣ умуман санҷида
// намемонд.
//
// Илова бар parity ин ҷо ду чизи домен баста мешавад:
//   1. ҳамаи ҳафт рӯзи ҳафта ва ҳамаи навъҳои офиси BACKEND калид доранд;
//   2. ҳамаи мавзӯъҳои `PublicInquiry.Topic`-и backend калид доранд — вагарна
//      корбар дар select токени техникии `callback`-ро медид.

import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import { about, contact } from "../contact";
import type { PublicNamespace } from "../types";

/** `PublicOffice.OfficeType`-и backend — рӯйхати ДАСТӢ, на аз луғат сохта. */
const OFFICE_TYPES = ["head", "sales", "showroom", "service", "other"] as const;

/** `PublicInquiry.Topic`-и backend (`apps/public_site/models_inquiry.py`). */
const TOPICS = ["general", "apartment", "project", "callback", "viewing", "mortgage"] as const;

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

const NAMESPACES: ReadonlyArray<readonly [string, PublicNamespace]> = [
  ["contact", contact],
  ["about", about],
];

const keysOf = (namespace: PublicNamespace, locale: Locale): string[] =>
  Object.keys(namespace[locale]).sort();

describe("public.contact / public.about dictionaries", () => {
  it.each(NAMESPACES)("defines the same key set in tg, ru and en (%s)", (_name, namespace) => {
    const reference = new Set(keysOf(namespace, "tg"));
    const problems: string[] = [];

    for (const locale of LOCALES) {
      if (locale === "tg") continue;
      const current = new Set(keysOf(namespace, locale));
      for (const key of reference) {
        if (!current.has(key)) problems.push(`${locale}: "${key}" нест`);
      }
      for (const key of current) {
        if (!reference.has(key)) problems.push(`${locale}: "${key}" зиёдатӣ`);
      }
    }

    expect(problems).toEqual([]);
  });

  it.each(NAMESPACES)("prefixes every key with its own namespace (%s)", (name, namespace) => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of Object.keys(namespace[locale])) {
        if (!key.startsWith(`public.${name}.`)) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each(NAMESPACES)("never leaves an empty value (%s)", (_name, namespace) => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(namespace[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it.each(NAMESPACES)("leaves no interpolation placeholder (%s)", (_name, namespace) => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(namespace[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("uses no key that another public namespace already owns", () => {
    // Ҳарду namespace-и нав бояд фазои калидии худро дошта бошанд — вагарна
    // `mergeCrmNamespaces` ҳангоми бақайдгирӣ хато мепартояд ва сатри
    // васлкунӣ ба хатогии CI табдил меёфт.
    const contactKeys = new Set(keysOf(contact, "tg"));
    const aboutKeys = keysOf(about, "tg");
    expect(aboutKeys.filter((key) => contactKeys.has(key))).toEqual([]);
  });
});

describe("dictionary covers the backend enumerations", () => {
  it("has a label for every office type", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const type of OFFICE_TYPES) {
        if (!contact[locale][`public.contact.officeType.${type}`]) {
          missing.push(`${locale}: ${type}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("has a label for every enquiry topic", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const topic of TOPICS) {
        if (!contact[locale][`public.contact.topic.${topic}`]) missing.push(`${locale}: ${topic}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has a name for every weekday index used by working_hours", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const day of WEEKDAYS) {
        if (!contact[locale][`public.contact.weekday.${day}`]) missing.push(`${locale}: ${day}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("never shows a raw technical token to the user", () => {
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const token of [...OFFICE_TYPES, ...TOPICS]) {
        const type = contact[locale][`public.contact.officeType.${token}`];
        const topic = contact[locale][`public.contact.topic.${token}`];
        if (type === token || topic === token) raw.push(`${locale}: ${token}`);
      }
    }
    expect(raw).toEqual([]);
  });
});
