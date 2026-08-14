// Parity-и луғати МАРКАЗИ ҲУҶҶАТ (Phase 13).
//
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва калиди фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
//
// Рӯйхати 25 навъ ин ҷо ТАКРОР НАМЕШАВАД: он аллакай дар `@buildhub/types`
// собити санҷидашуда дорад (`DOCUMENT_KIND_CODES`), ва тести қарордоди
// `packages/api-client/src/documents/__tests__/contract.test.ts` ҳамон собитро
// бо худи `registry.py` муқоиса мекунад. Такрори сеюм дар ин ҷо як манбаи
// ҳақиқати иловагӣ месохт.

import { describe, expect, it } from "vitest";

import {
  APPROVAL_INBOX_DECISIONS,
  APPROVAL_KIND_CODES,
  DELEGATION_INVALID_REASONS,
  DOCUMENT_ERROR_CODES,
  DOCUMENT_EXPORT_COLUMNS,
  DOCUMENT_KIND_CODES,
  DOCUMENT_MODULES,
} from "@buildhub/types";

import { DOMAIN_DICTIONARIES, LOCALES, translate, type Locale } from "../../index";
import {
  approvalKindName,
  delegationReasonMessage,
  documentKindName,
  documentModuleName,
  documentsErrorMessage,
  documentsMessages,
  documentsNamespaces,
  mergeDocumentsNamespaces,
} from "../index";
import type { DocumentsNamespace } from "../types";

/** Тартиби namespace-ҳо — тағйири он бояд ошкор бошад. */
const NAMESPACE_NAMES = [
  "common",
  "errors",
  "kinds",
  "registry",
  "search",
  "export",
  "approvals",
  "delegations",
];

/**
 * Кадом namespace кадом префиксро СОҲИБӢ мекунад.
 *
 * Ин ҷадвал сарҳади файлҳоро месозад: калиди нав ба ҷои «дилхоҳ» намеафтад ва
 * ду агент дар як префикс бархӯрд намекунанд.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["documents.common.", "documents.nav.", "documents.modules."],
  errors: ["documents.errors."],
  kinds: ["documents.kinds."],
  registry: ["documents.registry."],
  search: ["documents.search."],
  export: ["documents.export."],
  approvals: ["documents.approvals.", "documents.approvalDecision."],
  delegations: ["documents.delegations.", "documents.delegationReason."],
};

/** Кодҳои умумии транспорт, ки саҳифаҳои модул ҳар рӯз мебинанд. */
const SHARED_ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "business_rule_violation",
  "permission_denied",
  "not_found",
  "validation_error",
  "rate_limited",
  "unknown",
];

/**
 * Навъҳои реестри САБАД — `apps/documents/services_inbox.py`.
 *
 * Аз мавҷи W3-A он собити санҷидашуда дар `@buildhub/types` дорад
 * (`APPROVAL_KIND_CODES`) ва тести қарордоди `api-client` онро бо худи Python
 * муқоиса мекунад. Такрори дастии сеюм ин ҷо бардошта шуд — он манбаи
 * ҳақиқати иловагӣ месохт.
 *
 * Ҷудоии он аз `DOCUMENT_KIND_CODES` маҳз он чизест, ки тести поён ҳифз
 * мекунад: `purchase_request` ҳуҷҷати файлдор НЕСТ, ва шартномаи муштарӣ дар
 * феҳрист `customer_contract_document` ном дорад, дар сабад —
 * `customer_contract`.
 */
const INBOX_KIND_CODES: readonly string[] = APPROVAL_KIND_CODES;

// =============================================================================
// 1. Сохт
// =============================================================================

describe("луғати ҳуҷҷат · сохт", () => {
  it("тартиби namespace-ҳо тағйир наёфтааст", () => {
    expect(documentsNamespaces.map(([name]) => name)).toEqual(NAMESPACE_NAMES);
  });

  it("ҳар калид маҳз ба namespace-и соҳиби префикси худ тааллуқ дорад", () => {
    const foreign: string[] = [];
    for (const [name, namespace] of documentsNamespaces) {
      const prefixes = NAMESPACE_PREFIXES[name] ?? [];
      for (const key of Object.keys((namespace as DocumentsNamespace).tg)) {
        if (!prefixes.some((prefix) => key.startsWith(prefix))) foreign.push(`${name}: ${key}`);
      }
    }
    expect(foreign).toEqual([]);
  });

  it("ҳар се забон АЙНАН ҳамон калидҳоро доранд", () => {
    const tg = Object.keys(documentsMessages.tg).sort();
    expect(Object.keys(documentsMessages.ru).sort()).toEqual(tg);
    expect(Object.keys(documentsMessages.en).sort()).toEqual(tg);
  });

  it("ҳеҷ матн холӣ нест ва ҳеҷ placeholder надорад", () => {
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(documentsMessages[locale])) {
        if (value.trim() === "") bad.push(`${locale}: ${key} (холӣ)`);
        // Матнҳои таркибӣ аз ҶУЗЪҲО сохта мешаванд — шаблони `{name}` манъ аст.
        if (/\{[a-zA-Z_]+\}/.test(value)) bad.push(`${locale}: ${key} (placeholder)`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("бархӯрди калид байни namespace-ҳо `Error` мепартояд", () => {
    const first: DocumentsNamespace = {
      tg: { "documents.common.dup": "як" },
      ru: { "documents.common.dup": "один" },
      en: { "documents.common.dup": "one" },
    };
    const second: DocumentsNamespace = {
      tg: { "documents.common.dup": "ду" },
      ru: { "documents.common.dup": "два" },
      en: { "documents.common.dup": "two" },
    };
    expect(() =>
      mergeDocumentsNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/documents\.common\.dup/);
  });

  it("домен дар реестри умумӣ сабт шудааст ва аз `translate()` мегузарад", () => {
    expect(DOMAIN_DICTIONARIES.map(([name]) => name)).toContain("documents");
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(documentsMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });

  it("ҳеҷ калиди ин домен калиди `construction.*`-ро такрор намекунад", () => {
    // Маркази ҳуҷҷат саҳифаи ҳуҷҷати сохтмонро ИВАЗ НАМЕКУНАД. Агар калиди
    // ҳамном пайдо мешуд, як домен матни домени дигарро хомӯшона мепӯшонд —
    // `mergeDomains` охирин луғатро болои қаблӣ мегузорад.
    const foreign = Object.keys(documentsMessages.tg).filter(
      (key) => !key.startsWith("documents.")
    );
    expect(foreign).toEqual([]);
  });
});

// =============================================================================
// 2. Реестрҳои backend
// =============================================================================

describe("луғати ҳуҷҷат · реестрҳои backend", () => {
  it("ҳар яке аз 25 навъи ҳуҷҷат дар ҳар се забон ном дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of DOCUMENT_KIND_CODES) {
        // Fallback ХУДИ кодро бармегардонад — маҳз он ҳолатро мегирем.
        if (documentKindName(locale, code) === code) missing.push(`${locale}: ${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("номи ҳар навъ дар доираи як забон ЯГОНА аст", () => {
    // Ду навъи ҳамном дар феҳристи 25-навъа фарқи сатрҳоро аз байн мебурд:
    // корбар «Замима»-ро аз «Замима» ҷудо карда наметавонист.
    for (const locale of LOCALES) {
      const names = DOCUMENT_KIND_CODES.map((code) => documentKindName(locale, code));
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it("ҳар модули реестр ном дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const module of DOCUMENT_MODULES) {
        if (documentModuleName(locale, module) === module) missing.push(`${locale}: ${module}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар навъи САБАД ном дорад — рӯйхати он аз феҳрист ҶУДОСТ", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of INBOX_KIND_CODES) {
        if (approvalKindName(locale, code) === code) missing.push(`${locale}: ${code}`);
      }
    }
    expect(missing).toEqual([]);
    // Ҳафт навъи сабад дар феҳрист УМУМАН нестанд — ва ин дуруст аст.
    const registryCodes = new Set<string>(DOCUMENT_KIND_CODES);
    expect(INBOX_KIND_CODES.filter((code) => !registryCodes.has(code))).toEqual([
      "purchase_request",
      "purchase_order",
      "project_budget",
      "estimate",
      "vendor_invoice",
      "change_order",
      "customer_contract",
    ]);
  });

  it("ҳар қарори сабад матн дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const decision of APPROVAL_INBOX_DECISIONS) {
        if (documentsMessages[locale][`documents.approvalDecision.${decision}`] === undefined) {
          missing.push(`${locale}: ${decision}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

// =============================================================================
// 3. Хатоҳо ва сабабҳои делегатсия
// =============================================================================

describe("луғати ҳуҷҷат · хатоҳо", () => {
  it("ҳар ҳашт коди домен матни ҶУДО дорад", () => {
    for (const locale of LOCALES) {
      const seen = new Map<string, string>();
      for (const code of DOCUMENT_ERROR_CODES) {
        const message = documentsErrorMessage(locale, code);
        expect(message).not.toBe(documentsMessages[locale]["documents.errors.unknown"]);
        expect(seen.get(message)).toBeUndefined();
        seen.set(message, code);
      }
    }
  });

  it("кодҳои умумии транспорт низ матн доранд", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SHARED_ERROR_CODES) {
        if (documentsMessages[locale][`documents.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("коди ношинос ба паёми умумӣ меафтад, на ба худи код ва на ба сатри холӣ", () => {
    for (const locale of LOCALES) {
      const message = documentsErrorMessage(locale, "hech_kadom_code");
      expect(message).toBe(documentsMessages[locale]["documents.errors.unknown"]);
      expect(message).not.toBe("");
      expect(message).not.toBe("hech_kadom_code");
    }
  });

  it("сутунҳои CSV дар ҳар се забон номи намоишӣ доранд", () => {
    // Файл сарлавҳаи МОШИНХОН дорад (қарордоди `services_export`), вале саҳифа
    // бояд ба корбар бигӯяд, дар он чӣ мешавад. Сутуни бе матн ҷадвали
    // «пешнамоиш»-ро ба рӯйхати кодҳои хом табдил медод (§127).
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const column of DOCUMENT_EXPORT_COLUMNS) {
        if (documentsMessages[locale][`documents.export.columns.${column}`] === undefined) {
          missing.push(`${locale}: ${column}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар навъи САБАД аз реестри собит ном дорад", () => {
    // `APPROVAL_KIND_CODES` бо `GET /documents/approval-kinds/` як хел аст ва
    // тести қарордоди `api-client` онро бо худи Python муқоиса мекунад.
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of APPROVAL_KIND_CODES) {
        if (approvalKindName(locale, code) === code) missing.push(`${locale}: ${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар сабаби делегатсия паёми ҶУДО дар ҳар се забон дорад", () => {
    for (const locale of LOCALES as Locale[]) {
      const seen = new Map<string, string>();
      for (const reason of DELEGATION_INVALID_REASONS) {
        const message = delegationReasonMessage(locale, reason);
        expect(message).not.toBe("");
        expect(message).not.toBe(
          documentsMessages[locale]["documents.delegationReason.unknown"]
        );
        expect(seen.get(message)).toBeUndefined();
        seen.set(message, reason);
      }
    }
  });

  it("сабаби ношинос ба паёми умумии сабаб меафтад", () => {
    for (const locale of LOCALES) {
      expect(delegationReasonMessage(locale, "hech_chiz")).toBe(
        documentsMessages[locale]["documents.delegationReason.unknown"]
      );
    }
  });

  it("ду хатои МАХСУСи делегатсия матни ҷудо доранд", () => {
    // `approval_delegation_invalid` ва `approval_delegation_cycle` ду ҳодисаи
    // тамоман гуногунанд: якум маънои «маълумотро ислоҳ кун», дуюм — «ҷуфти
    // дигар интихоб кун».
    for (const locale of LOCALES) {
      const invalid = documentsErrorMessage(locale, "approval_delegation_invalid");
      const cycle = documentsErrorMessage(locale, "approval_delegation_cycle");
      expect(invalid).not.toBe(cycle);
    }
  });
});
