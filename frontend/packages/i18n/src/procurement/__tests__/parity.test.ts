import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import {
  procurementErrorMessage,
  procurementMessages,
  procurementNamespaces,
  procurementStatusLabel,
  mergeProcurementNamespaces,
  status as statusNamespace,
} from "../index";
import type { ProcurementNamespace } from "../types";

// ============================================================================
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва рамзи фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
//
// ЭЗОҲ: тестҳое, ки ба wiring-и глобалӣ (`DOMAIN_DICTIONARIES`/`translate`)
// такя мекунанд, ҚАСДАН ин ҷо нестанд — сабтро оркестратор мекунад ва
// санҷиши он дар i18n.test.ts-и решагӣ хоҳад буд.
// ============================================================================

/**
 * 11 коди хатои домении procurement.
 * Сарчашма: `backend/apps/common/api/errors.py`, блоки «Phase 6».
 */
const PROCUREMENT_ERROR_CODES = [
  "supplier_not_found",
  "supplier_blocked",
  "supplier_duplicate",
  "purchase_request_transition_invalid",
  "purchase_request_approval_required",
  "rfq_transition_invalid",
  "quotation_invalid",
  "quotation_award_invalid",
  "purchase_order_transition_invalid",
  "purchase_order_total_mismatch",
  "procurement_wrong_tenant",
];

/** Кодҳои умумии транспорт, ки экранҳои таъминот ҳар рӯз мебинанд. */
const SHARED_ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "invalid_expected_version",
  "conflict",
  "validation_error",
  "permission_denied",
  "not_found",
  "internal_error",
  "rate_limited",
  "rate_limit_exceeded",
];

/**
 * ҲАМАИ enum-ҳои procurement: `гурӯҳ -> рамзҳо`.
 * Сарчашма: `backend/apps/procurement/models_*.py` (TextChoices).
 */
const ENUM_GROUPS: Record<string, string[]> = {
  supplierStatus: ["draft", "pending_review", "approved", "suspended", "blocked", "archived"],
  riskStatus: ["normal", "watch", "high"],
  addressKind: ["legal", "physical", "warehouse"],
  supplierDocumentKind: ["registration", "tax", "quality", "contract", "license", "other"],
  contractStatus: ["draft", "active", "expired", "terminated"],
  priority: ["low", "normal", "high", "urgent"],
  requirementSource: ["manual", "construction_task", "low_stock"],
  requirementStatus: ["open", "in_request", "sourced", "cancelled"],
  requestStatus: [
    "draft",
    "submitted",
    "in_review",
    "approved",
    "partially_sourced",
    "fully_sourced",
    "rejected",
    "cancelled",
    "closed",
  ],
  rfqStatus: [
    "draft",
    "issued",
    "responses_pending",
    "responses_received",
    "evaluating",
    "awarded",
    "closed",
    "cancelled",
  ],
  quotationStatus: ["draft", "submitted", "selected", "rejected", "expired"],
  orderStatus: [
    "draft",
    "submitted",
    "approved",
    "issued",
    "partially_delivered",
    "delivered",
    "closed",
    "cancelled",
  ],
  // 22 коди `ApprovalDocumentType` — АЙНАН аз
  // `backend/apps/procurement/models_foundation.py`: 7 навъи таъминот +
  // SUPPLIER + 6 навъи Phase 7 (молия) + 8 навъи Phase 9 (портали муштарӣ).
  // Экрани сиёсати тасдиқ ҲАР 22-ро дар select нишон медиҳад, бинобар ин
  // ҳамаашон ярлык мехоҳанд — на танҳо ҳафттои таъминот.
  documentType: [
    "PR",
    "RFQ",
    "PO",
    "GRN",
    "ISS",
    "TRF",
    "ADJ",
    "SUPPLIER",
    "BUD",
    "EST",
    "CON",
    "INV",
    "PAY",
    "CO",
    "CUS",
    "CSC",
    "INS",
    "CPAY",
    "RCP",
    "REQ",
    "HND",
    "WRQ",
  ],
  decision: ["approved", "rejected", "returned"],
};

/**
 * Соҳибии префикси калид (номи namespace -> префиксҳои он).
 * `requests` ЧОР префикси як флоу дорад, `orders`/`foundation` — дутоӣ.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["procurement.common."],
  status: Object.keys(ENUM_GROUPS).map((group) => `procurement.${group}.`),
  errors: ["procurement.errors."],
  foundation: ["procurement.settings.", "procurement.approvalPolicies."],
  suppliers: ["procurement.suppliers."],
  requests: [
    "procurement.requirements.",
    "procurement.requests.",
    "procurement.rfq.",
    "procurement.quotations.",
  ],
  orders: ["procurement.orders.", "procurement.deliveries."],
};

const NAMESPACE_NAMES = [
  "common",
  "status",
  "errors",
  "foundation",
  "suppliers",
  "requests",
  "orders",
];

const keysOf = (locale: Locale): string[] => Object.keys(procurementMessages[locale]).sort();

describe("procurement i18n parity", () => {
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

  it("prefixes every key with `procurement.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("procurement.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("keeps every key inside a prefix its own namespace owns", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of procurementNamespaces) {
      const prefixes = NAMESPACE_PREFIXES[name] ?? [];
      for (const locale of LOCALES) {
        for (const key of Object.keys(namespace[locale])) {
          if (!prefixes.some((prefix) => key.startsWith(prefix))) {
            wrong.push(`${name}/${locale}: ${key}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("gives no two namespaces an overlapping prefix", () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const [name, prefixes] of Object.entries(NAMESPACE_PREFIXES)) {
      for (const prefix of prefixes) {
        for (const [other, otherName] of seen) {
          if (prefix.startsWith(other) || other.startsWith(prefix)) {
            clashes.push(`${name}:${prefix} <-> ${otherName}:${other}`);
          }
        }
        seen.set(prefix, name);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("never leaves an empty value", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(procurementMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(procurementMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("never leaves an untranslated ASCII-only value in tg or ru", () => {
    const suspicious: string[] = [];
    for (const locale of ["tg", "ru"] as Locale[]) {
      for (const [key, value] of Object.entries(procurementMessages[locale])) {
        if (value.length > 3 && !/[Ѐ-ӿ]/.test(value)) {
          suspicious.push(`${locale}: ${key} = "${value}"`);
        }
      }
    }
    expect(suspicious).toEqual([]);
  });

  it("registers every namespace file exactly once", () => {
    const names = procurementNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(NAMESPACE_NAMES);
  });

  it("throws when two namespaces define the same key", () => {
    const first: ProcurementNamespace = {
      tg: { "procurement.a.title": "Як" },
      ru: { "procurement.a.title": "Один" },
      en: { "procurement.a.title": "One" },
    };
    const second: ProcurementNamespace = {
      tg: { "procurement.a.title": "Ду" },
      ru: { "procurement.a.title": "Два" },
      en: { "procurement.a.title": "Two" },
    };
    expect(() =>
      mergeProcurementNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/procurement\.a\.title/);
  });
});

describe("procurement error messages", () => {
  it("has a message for all 11 Phase-6 procurement codes in every locale", () => {
    expect(PROCUREMENT_ERROR_CODES).toHaveLength(11);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of PROCUREMENT_ERROR_CODES) {
        if (procurementMessages[locale][`procurement.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("has a message for the shared transport error codes too", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SHARED_ERROR_CODES) {
        if (procurementMessages[locale][`procurement.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives each domain code its own message, not the generic fallback", () => {
    const generic = new Set(
      LOCALES.map((locale) => procurementMessages[locale]["procurement.errors.unknown"])
    );
    for (const locale of LOCALES) {
      for (const code of PROCUREMENT_ERROR_CODES) {
        expect(generic.has(procurementErrorMessage(locale, code))).toBe(false);
      }
    }
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(procurementErrorMessage("tg", "totally_unknown_code")).toBe(
      procurementMessages.tg["procurement.errors.unknown"]
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(procurementErrorMessage("ru", "totally_unknown_code", "backend text")).toBe(
      "backend text"
    );
  });
});

describe("procurement enum labels", () => {
  it("labels every backend enum code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (procurementMessages[locale][`procurement.${group}.${code}`] === undefined) {
            missing.push(`${locale}: procurement.${group}.${code}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no enum key the backend does not have", () => {
    const known = new Set<string>();
    for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
      for (const code of codes) known.add(`procurement.${group}.${code}`);
    }
    const unexpected = Object.keys(statusNamespace.tg).filter((key) => !known.has(key));
    expect(unexpected).toEqual([]);
  });

  it("never shows the raw backend code to the user", () => {
    // Кодҳои documentType (PR/RFQ/…) низ матни пурраи худро доранд.
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (procurementStatusLabel(locale, group, code) === code) {
            raw.push(`${locale}: ${group}.${code}`);
          }
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it("falls back to the raw code for an unknown enum value", () => {
    expect(procurementStatusLabel("tg", "orderStatus", "brand_new_status")).toBe(
      "brand_new_status"
    );
    expect(procurementStatusLabel("en", "totallyUnknownGroup", "x")).toBe("x");
  });

  it("returns an empty string for an empty code", () => {
    for (const locale of LOCALES) {
      expect(procurementStatusLabel(locale, "orderStatus", "")).toBe("");
    }
  });
});
