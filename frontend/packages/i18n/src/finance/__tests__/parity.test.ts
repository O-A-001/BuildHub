import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import {
  financeErrorMessage,
  financeMessages,
  financeNamespaces,
  financeStatusLabel,
  mergeFinanceNamespaces,
  status as statusNamespace,
} from "../index";
import type { FinanceNamespace } from "../types";

// ============================================================================
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва рамзи фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
//
// ЭЗОҲ: тестҳое, ки ба wiring-и глобалӣ (`DOMAIN_DICTIONARIES`/`translate`)
// такя мекунанд, ҚАСДАН ин ҷо нестанд — сабтро оркестратор мекунад ва
// санҷиши он дар `i18n.test.ts`-и решагӣ аст.
// ============================================================================

/**
 * 31 коди хатои домении молия.
 * Сарчашма: `backend/apps/common/api/errors.py`, блоки «Phase 7».
 * Ҳамин рӯйхат дар `api-client/src/finance/__tests__/contract.test.ts` бо
 * худи Python дуҷониба муқоиса мешавад.
 */
const FINANCE_ERROR_CODES = [
  "finance_wrong_tenant",
  "cost_code_not_found",
  "cost_code_cycle",
  "budget_not_found",
  "budget_already_approved",
  "budget_version_conflict",
  "budget_total_invalid",
  "budget_approval_required",
  "estimate_not_found",
  "estimate_version_invalid",
  "contract_not_found",
  "contract_value_invalid",
  "contract_limit_exceeded",
  "commitment_duplicate",
  "commitment_invalid",
  "invoice_not_found",
  "invoice_duplicate",
  "invoice_total_invalid",
  "invoice_over_po",
  "invoice_match_failed",
  "invoice_already_paid",
  "payment_invalid",
  "payment_exceeds_outstanding",
  "payment_already_reversed",
  "cost_allocation_invalid",
  "cost_double_count",
  "cost_transfer_invalid",
  "forecast_invalid",
  "change_order_not_found",
  "change_order_already_applied",
  "finance_period_locked",
];

/** Кодҳои умумии транспорт, ки экранҳои молия ҳар рӯз мебинанд. */
const SHARED_ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "invalid_expected_version",
  "cross_tenant_reference",
  "invalid_state_transition",
  "business_rule_violation",
  "conflict",
  "validation_error",
  "permission_denied",
  "not_found",
  "internal_error",
  "rate_limited",
  "rate_limit_exceeded",
  "idempotency_in_progress",
];

/**
 * ҲАМАИ enum-ҳои молия: `гурӯҳ -> рамзҳо`.
 * Сарчашма: `backend/apps/finance/models_*.py` (TextChoices),
 * `services_analytics.ALERT_CODES`, `services_reports.REPORTS`.
 */
const ENUM_GROUPS: Record<string, string[]> = {
  costCategoryKind: [
    "material",
    "labor",
    "equipment",
    "subcontract",
    "professional_service",
    "permit",
    "overhead",
    "other",
  ],
  costCenterKind: [
    "project",
    "building",
    "block",
    "floor",
    "wbs",
    "task",
    "warehouse",
    "department",
  ],
  periodStatus: ["open", "closed", "locked"],
  budgetStatus: ["draft", "submitted", "approved", "superseded", "cancelled"],
  budgetLineSource: ["manual", "estimate", "boq", "contract", "import"],
  estimateStatus: ["draft", "submitted", "approved", "superseded", "cancelled"],
  estimateKind: ["estimate", "boq"],
  compareRowStatus: ["added", "removed", "changed", "same"],
  contractType: [
    "supplier",
    "subcontractor",
    "consultant",
    "service",
    "equipment_rental",
    "other",
  ],
  contractStatus: [
    "draft",
    "submitted",
    "approved",
    "active",
    "suspended",
    "completed",
    "terminated",
    "cancelled",
  ],
  milestoneStatus: ["pending", "achieved", "invoiced", "paid"],
  commitmentSource: ["purchase_order", "contract", "change_order", "manual"],
  commitmentStatus: ["active", "partially_released", "released", "cancelled"],
  invoiceStatus: [
    "draft",
    "submitted",
    "under_review",
    "approved",
    "partially_paid",
    "paid",
    "disputed",
    "rejected",
    "cancelled",
  ],
  matchStatus: ["not_required", "matched", "variance", "failed"],
  matchFlag: [
    "quantity_variance",
    "price_variance",
    "missing_receipt",
    "over_invoice",
    "duplicate_invoice",
    "missing_po",
  ],
  paymentMethod: ["bank_transfer", "cash", "card", "other"],
  paymentStatus: ["draft", "posted", "reversed", "cancelled"],
  costBasis: ["accrual", "actual", "cash"],
  costSourceType: [
    "goods_receipt",
    "vendor_invoice",
    "payment",
    "material_consumption",
    "equipment_usage",
    "manual",
  ],
  costStatus: ["pending", "posted", "reversed"],
  transferStatus: ["draft", "approved", "applied"],
  changeType: [
    "scope_change",
    "quantity_change",
    "price_change",
    "design_change",
    "client_change",
    "unforeseen_condition",
    "other",
  ],
  changeOrderStatus: [
    "draft",
    "submitted",
    "under_review",
    "approved",
    "rejected",
    "cancelled",
    "implemented",
  ],
  impactTarget: ["budget", "contract", "commitment"],
  etcMethod: ["manual", "remaining_commitment", "budget_remaining", "progress_based"],
  alertCode: [
    "budget_overrun",
    "high_variance",
    "overdue_invoice",
    "unapproved_invoice",
    "po_without_receipt",
    "invoice_without_po",
    "commitment_beyond_budget",
    "unallocated_cost",
    "contract_nearing_limit",
  ],
  alertSeverity: ["critical", "warning", "info"],
  reportSlug: [
    "project_budget",
    "budget_vs_actual",
    "commitment_register",
    "contract_register",
    "invoice_register",
    "payment_register",
    "cost_report",
    "change_order_log",
    "cash_flow_forecast",
    "cost_code_summary",
  ],
  reportFormat: ["csv", "xlsx"],
};

/**
 * Соҳибии префикси калид (номи namespace -> префиксҳои он).
 *
 * Ҳеҷ ду префикс набояд яке дигареро дар бар гирад — тести алоҳида инро
 * месанҷад. Маҳз барои ҳамин ҳар префикс бо нуқта тамом мешавад:
 * `finance.budgets.` ва `finance.budgetLines.` ду соҳиби ҶУДОянд.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["finance.common."],
  status: Object.keys(ENUM_GROUPS).map((group) => `finance.${group}.`),
  errors: ["finance.errors."],
  foundation: [
    "finance.settings.",
    "finance.costCategories.",
    "finance.costCodes.",
    "finance.costCenters.",
    "finance.periods.",
  ],
  planning: [
    "finance.budgets.",
    "finance.budgetLines.",
    "finance.estimates.",
    "finance.estimateSections.",
    "finance.estimateItems.",
  ],
  contracts: [
    "finance.contracts.",
    "finance.contractLines.",
    "finance.contractRevisions.",
    "finance.contractMilestones.",
    "finance.commitments.",
  ],
  payables: [
    "finance.invoices.",
    "finance.invoiceLines.",
    "finance.payments.",
    "finance.paymentAllocations.",
  ],
  costs: [
    "finance.costTransactions.",
    "finance.costAllocations.",
    "finance.costTransfers.",
    "finance.changeOrders.",
    "finance.changeOrderLines.",
    "finance.changeOrderImpacts.",
  ],
  insights: [
    "finance.forecast.",
    "finance.cashFlow.",
    "finance.analytics.",
    "finance.alerts.",
    "finance.reports.",
    // Хроми саҳифаҳои insights (рамзи дархост, диалоги ихтилофи версия ва ғ.).
    // Префикси ҶУДО қасдан аст: ҳамин калидҳо дар қабати муштараки молия низ
    // лозим мешаванд, вале то он даме, ки namespace-и `common` онҳоро эълон
    // накунад, ду таъриф ба хатои «калиди такрорӣ» меовард.
    "finance.insights.",
  ],
};

const NAMESPACE_NAMES = [
  "common",
  "status",
  "errors",
  "foundation",
  "planning",
  "contracts",
  "payables",
  "costs",
  "insights",
];

const keysOf = (locale: Locale): string[] => Object.keys(financeMessages[locale]).sort();

describe("finance i18n parity", () => {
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

  it("prefixes every key with `finance.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("finance.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("keeps every key inside a prefix its own namespace owns", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of financeNamespaces) {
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
      for (const [key, value] of Object.entries(financeMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(financeMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("never leaves an untranslated ASCII-only value in tg or ru", () => {
    const suspicious: string[] = [];
    for (const locale of ["tg", "ru"] as Locale[]) {
      for (const [key, value] of Object.entries(financeMessages[locale])) {
        if (value.length > 3 && !/[Ѐ-ӿ]/.test(value)) {
          suspicious.push(`${locale}: ${key} = "${value}"`);
        }
      }
    }
    expect(suspicious).toEqual([]);
  });

  it("registers every namespace file exactly once", () => {
    const names = financeNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(NAMESPACE_NAMES);
  });

  it("throws when two namespaces define the same key", () => {
    const first: FinanceNamespace = {
      tg: { "finance.a.title": "Як" },
      ru: { "finance.a.title": "Один" },
      en: { "finance.a.title": "One" },
    };
    const second: FinanceNamespace = {
      tg: { "finance.a.title": "Ду" },
      ru: { "finance.a.title": "Два" },
      en: { "finance.a.title": "Two" },
    };
    expect(() =>
      mergeFinanceNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/finance\.a\.title/);
  });
});

describe("finance module chrome", () => {
  /**
   * Калидҳое, ки саҳифаи молиявӣ БЕ онҳо кор карда наметавонад.
   *
   * Рӯйхат дастист: ҳамин ҷо ҳамон камбудии Phase 4.12 баста мешавад — файли
   * луғат вуҷуд дошт, вале саҳифа калиди холиро чоп мекард.
   */
  const REQUIRED_CHROME = [
    "finance.common.moduleName",
    "finance.common.moduleSubtitle",
    "finance.common.loading",
    "finance.common.empty",
    "finance.common.emptyHint",
    "finance.common.error",
    "finance.common.errorHint",
    "finance.common.forbidden",
    "finance.common.forbiddenHint",
    "finance.common.notFound",
  ];

  it("has module name, navigation and every page state", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of REQUIRED_CHROME) {
        if (financeMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("labels every navigation entry of the module", () => {
    const NAV = [
      "overview",
      "settings",
      "costCodes",
      "costCenters",
      "periods",
      "budgets",
      "estimates",
      "contracts",
      "commitments",
      "invoices",
      "payments",
      "costs",
      "transfers",
      "forecast",
      "cashFlow",
      "changeOrders",
      "analytics",
      "reports",
    ];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const item of NAV) {
        if (financeMessages[locale][`finance.common.nav.${item}`] === undefined) {
          missing.push(`${locale}: ${item}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("explains every financial term and never leaves a hint empty", () => {
    // ETC/EAC/VAC ва ченакҳо: ҳар яке ҳам НОМ, ҳам ШАРҲ дорад — вагарна
    // корбар рақамро мебинад ва маънои онро намедонад.
    const TERMS = [
      "budget",
      "originalBudget",
      "currentBudget",
      "contingency",
      "committed",
      "accrual",
      "actual",
      "cash",
      "invoiced",
      "outstanding",
      "retention",
      "etc",
      "eac",
      "vac",
      "variance",
      "unallocated",
      "atRisk",
    ];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const term of TERMS) {
        const label = financeMessages[locale][`finance.common.term.${term}`];
        const hint = financeMessages[locale][`finance.common.term.${term}Hint`];
        if (label === undefined) missing.push(`${locale}: term.${term}`);
        if (hint === undefined) missing.push(`${locale}: term.${term}Hint`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("warns that the four cost measures are never summed", () => {
    for (const locale of LOCALES) {
      expect(financeMessages[locale]["finance.common.term.noGrandTotal"]).toBeTruthy();
    }
  });
});

describe("finance error messages", () => {
  it("has a message for all 31 Phase-7 finance codes in every locale", () => {
    expect(FINANCE_ERROR_CODES).toHaveLength(31);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of FINANCE_ERROR_CODES) {
        if (financeMessages[locale][`finance.errors.${code}`] === undefined) {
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
        if (financeMessages[locale][`finance.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives each domain code its own message, not the generic fallback", () => {
    const generic = new Set(
      LOCALES.map((locale) => financeMessages[locale]["finance.errors.unknown"])
    );
    for (const locale of LOCALES) {
      for (const code of FINANCE_ERROR_CODES) {
        expect(generic.has(financeErrorMessage(locale, code))).toBe(false);
      }
    }
  });

  it("defines no error key the backend does not have", () => {
    const known = new Set(
      [...FINANCE_ERROR_CODES, ...SHARED_ERROR_CODES, "unknown"].map(
        (code) => `finance.errors.${code}`
      )
    );
    const unexpected = Object.keys(financeMessages.tg).filter(
      (key) => key.startsWith("finance.errors.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(financeErrorMessage("tg", "totally_unknown_code")).toBe(
      financeMessages.tg["finance.errors.unknown"]
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(financeErrorMessage("ru", "totally_unknown_code", "backend text")).toBe("backend text");
  });
});

describe("finance enum labels", () => {
  it("labels every backend enum code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (financeMessages[locale][`finance.${group}.${code}`] === undefined) {
            missing.push(`${locale}: finance.${group}.${code}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no enum key the backend does not have", () => {
    const known = new Set<string>();
    for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
      for (const code of codes) known.add(`finance.${group}.${code}`);
    }
    const unexpected = Object.keys(statusNamespace.tg).filter((key) => !known.has(key));
    expect(unexpected).toEqual([]);
  });

  it("never shows the raw backend code to the user", () => {
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (financeStatusLabel(locale, group, code) === code) {
            raw.push(`${locale}: ${group}.${code}`);
          }
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it("falls back to the raw code for an unknown enum value", () => {
    expect(financeStatusLabel("tg", "invoiceStatus", "brand_new_status")).toBe("brand_new_status");
    expect(financeStatusLabel("en", "totallyUnknownGroup", "x")).toBe("x");
  });

  it("returns an empty string for an empty code", () => {
    for (const locale of LOCALES) {
      expect(financeStatusLabel(locale, "invoiceStatus", "")).toBe("");
    }
  });
});
