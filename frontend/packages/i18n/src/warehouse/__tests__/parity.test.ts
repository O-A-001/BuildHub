import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import {
  mergeWarehouseNamespaces,
  status as statusNamespace,
  warehouseErrorMessage,
  warehouseMessages,
  warehouseNamespaces,
  warehouseStatusLabel,
} from "../index";
import type { WarehouseNamespace } from "../types";

// Рӯйхатҳо ДАСТӢ навишта шудаанд (дарси Phase 4.5) — сарчашма нишон дода
// шудааст. Тестҳои wiring-и глобалӣ қасдан нестанд (оркестратор сабт мекунад).

/**
 * 18 коди хатои домении warehouse.
 * Сарчашма: `backend/apps/common/api/errors.py`, блоки «Phase 6».
 */
const WAREHOUSE_ERROR_CODES = [
  "material_not_found",
  "material_unit_invalid",
  "unit_conversion_invalid",
  "warehouse_not_found",
  "warehouse_location_invalid",
  "stock_insufficient",
  "stock_negative_not_allowed",
  "stock_movement_already_posted",
  "stock_movement_reversal_invalid",
  "stock_transfer_invalid",
  "stock_count_already_posted",
  "goods_receipt_over_receipt",
  "goods_receipt_already_posted",
  "receiving_inspection_failed",
  "material_issue_insufficient_stock",
  "material_consumption_exceeds_issued",
  "material_return_invalid",
  "warehouse_wrong_tenant",
];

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
 * ҲАМАИ enum-ҳои warehouse: `гурӯҳ -> рамзҳо`.
 * Сарчашма: `backend/apps/warehouse/models_*.py` (TextChoices).
 */
const ENUM_GROUPS: Record<string, string[]> = {
  unitCategory: ["mass", "length", "area", "volume", "count", "other"],
  materialType: [
    "cement",
    "steel",
    "brick",
    "sand",
    "aggregate",
    "wood",
    "cable",
    "pipe",
    "paint",
    "tile",
    "glass",
    "insulation",
    "equipment_part",
    "consumable",
    "other",
  ],
  materialStatus: ["draft", "active", "archived"],
  barcodeType: ["ean13", "code128", "qr", "manual"],
  warehouseType: ["central", "project", "temporary", "site", "returns", "quarantine"],
  warehouseStatus: ["active", "inactive"],
  locationKind: ["zone", "aisle", "rack", "shelf", "bin"],
  movementType: [
    "receipt",
    "issue",
    "transfer_out",
    "transfer_in",
    "return_to_warehouse",
    "return_to_supplier",
    "adjustment_in",
    "adjustment_out",
    "reservation",
    "reservation_release",
    "consumption",
    "reversal",
  ],
  movementStatus: ["draft", "posted", "reversed", "cancelled"],
  reservationStatus: ["active", "released", "consumed", "expired"],
  countStatus: ["draft", "in_progress", "submitted", "approved", "posted", "cancelled"],
  receiptStatus: [
    "draft",
    "received",
    "inspection_pending",
    "accepted",
    "partially_accepted",
    "rejected",
    "posted",
    "reversed",
  ],
  receivingInspectionStatus: ["pending", "passed", "failed", "partial"],
  supplierReturnStatus: ["draft", "approved", "dispatched", "closed", "cancelled"],
  issueStatus: [
    "draft",
    "requested",
    "approved",
    "issued",
    "partially_returned",
    "closed",
    "cancelled",
  ],
  consumptionStatus: ["draft", "submitted", "approved"],
  returnStatus: ["draft", "approved", "received", "cancelled"],
  returnCondition: ["ok", "damaged"],
  wasteStatus: ["draft", "approved", "posted"],
  // Се enum-и `models_stock.py`/`models_receiving.py`, ки то ин ҷо берун аз
  // гейт монда буданд: `StockBatch.QualityStatus` (193), `StockSerial.Status`
  // (231) ва `GoodsReceiptAttachment.Kind` (239).
  batchQuality: ["ok", "quarantine", "rejected"],
  serialStatus: ["in_stock", "issued", "retired"],
  receiptAttachmentKind: ["goods", "damage", "document"],
};

/**
 * Гурӯҳҳое, ки матнашон метавонад лотинӣ монад: номи стандартҳои штрих-код
 * (EAN-13, Code 128) номи хосанд ва тарҷума намешаванд — ҳамон қоидаи
 * `measurementUnit`-и construction.
 */
const ASCII_ALLOWED_GROUPS = new Set(["barcodeType"]);

const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["warehouse.common."],
  status: Object.keys(ENUM_GROUPS).map((group) => `warehouse.${group}.`),
  errors: ["warehouse.errors."],
  catalog: ["warehouse.catalog."],
  stock: ["warehouse.stock."],
  receiving: ["warehouse.receiving."],
  issues: [
    "warehouse.issues.",
    "warehouse.consumptions.",
    "warehouse.returns.",
    "warehouse.wastes.",
  ],
};

const NAMESPACE_NAMES = ["common", "status", "errors", "catalog", "stock", "receiving", "issues"];

const keysOf = (locale: Locale): string[] => Object.keys(warehouseMessages[locale]).sort();

describe("warehouse i18n parity", () => {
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

  it("prefixes every key with `warehouse.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("warehouse.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("keeps every key inside a prefix its own namespace owns", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of warehouseNamespaces) {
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
      for (const [key, value] of Object.entries(warehouseMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(warehouseMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("never leaves an untranslated ASCII-only value in tg or ru", () => {
    const allowed = new Set<string>();
    for (const group of ASCII_ALLOWED_GROUPS) {
      for (const code of ENUM_GROUPS[group] ?? []) allowed.add(`warehouse.${group}.${code}`);
    }
    // `SKU` рамзи байналмилалист — дар tg низ ҳамин тавр мемонад.
    allowed.add("warehouse.catalog.field.sku");

    const suspicious: string[] = [];
    for (const locale of ["tg", "ru"] as Locale[]) {
      for (const [key, value] of Object.entries(warehouseMessages[locale])) {
        if (allowed.has(key)) continue;
        if (value.length > 3 && !/[Ѐ-ӿ]/.test(value)) {
          suspicious.push(`${locale}: ${key} = "${value}"`);
        }
      }
    }
    expect(suspicious).toEqual([]);
  });

  it("registers every namespace file exactly once", () => {
    const names = warehouseNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(NAMESPACE_NAMES);
  });

  it("throws when two namespaces define the same key", () => {
    const first: WarehouseNamespace = {
      tg: { "warehouse.a.title": "Як" },
      ru: { "warehouse.a.title": "Один" },
      en: { "warehouse.a.title": "One" },
    };
    const second: WarehouseNamespace = {
      tg: { "warehouse.a.title": "Ду" },
      ru: { "warehouse.a.title": "Два" },
      en: { "warehouse.a.title": "Two" },
    };
    expect(() =>
      mergeWarehouseNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/warehouse\.a\.title/);
  });
});

describe("warehouse error messages", () => {
  it("has a message for all 18 Phase-6 warehouse codes in every locale", () => {
    expect(WAREHOUSE_ERROR_CODES).toHaveLength(18);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of WAREHOUSE_ERROR_CODES) {
        if (warehouseMessages[locale][`warehouse.errors.${code}`] === undefined) {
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
        if (warehouseMessages[locale][`warehouse.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives each domain code its own message, not the generic fallback", () => {
    const generic = new Set(
      LOCALES.map((locale) => warehouseMessages[locale]["warehouse.errors.unknown"])
    );
    for (const locale of LOCALES) {
      for (const code of WAREHOUSE_ERROR_CODES) {
        expect(generic.has(warehouseErrorMessage(locale, code))).toBe(false);
      }
    }
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(warehouseErrorMessage("tg", "totally_unknown_code")).toBe(
      warehouseMessages.tg["warehouse.errors.unknown"]
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(warehouseErrorMessage("ru", "totally_unknown_code", "backend text")).toBe(
      "backend text"
    );
  });
});

describe("warehouse enum labels", () => {
  it("labels every backend enum code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (warehouseMessages[locale][`warehouse.${group}.${code}`] === undefined) {
            missing.push(`${locale}: warehouse.${group}.${code}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no enum key the backend does not have", () => {
    const known = new Set<string>();
    for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
      for (const code of codes) known.add(`warehouse.${group}.${code}`);
    }
    const unexpected = Object.keys(statusNamespace.tg).filter((key) => !known.has(key));
    expect(unexpected).toEqual([]);
  });

  it("never shows the raw backend code to the user", () => {
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        if (ASCII_ALLOWED_GROUPS.has(group)) continue;
        for (const code of codes) {
          if (warehouseStatusLabel(locale, group, code) === code) {
            raw.push(`${locale}: ${group}.${code}`);
          }
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it("falls back to the raw code for an unknown enum value", () => {
    expect(warehouseStatusLabel("tg", "movementType", "brand_new_type")).toBe("brand_new_type");
    expect(warehouseStatusLabel("en", "totallyUnknownGroup", "x")).toBe("x");
  });

  it("returns an empty string for an empty code", () => {
    for (const locale of LOCALES) {
      expect(warehouseStatusLabel(locale, "movementType", "")).toBe("");
    }
  });
});
