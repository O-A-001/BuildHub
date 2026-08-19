import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import {
  equipmentErrorMessage,
  equipmentMessages,
  equipmentNamespaces,
  equipmentStatusLabel,
  mergeEquipmentNamespaces,
  status as statusNamespace,
} from "../index";
import type { EquipmentNamespace } from "../types";

// Рӯйхатҳо ДАСТӢ навишта шудаанд (дарси Phase 4.5) — сарчашма нишон дода
// шудааст. Тестҳои wiring-и глобалӣ қасдан нестанд (оркестратор сабт мекунад).

/**
 * 3 коди хатои домении equipment.
 * Сарчашма: `backend/apps/common/api/errors.py`, блоки «Phase 6».
 */
const EQUIPMENT_ERROR_CODES = [
  "equipment_not_available",
  "equipment_already_assigned",
  "equipment_maintenance_due",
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
 * ҲАМАИ enum-ҳои equipment: `гурӯҳ -> рамзҳо`.
 * Сарчашма: `backend/apps/equipment/models_equipment.py` (TextChoices).
 */
const ENUM_GROUPS: Record<string, string[]> = {
  status: ["available", "assigned", "in_use", "maintenance", "out_of_service", "retired"],
  ownership: ["owned", "rented", "leased"],
  meterType: ["none", "hours", "km"],
  assignmentStatus: ["active", "returned", "overdue"],
  maintenanceKind: ["preventive", "corrective", "inspection", "calibration"],
  maintenanceStatus: ["planned", "scheduled", "in_progress", "completed", "cancelled"],
  downtimeSeverity: ["low", "medium", "high"],
  downtimeStatus: ["open", "resolved"],
  documentKind: [
    "registration",
    "certificate",
    "manual",
    "inspection",
    "insurance",
    "service_report",
  ],
  // Ду enum-и `models_equipment.py`, ки то ин ҷо берун аз гейт монда буданд:
  // `EquipmentDowntimeAttachment.Kind` (399) ва `EquipmentMeterReading.Source`
  // (458).
  downtimeAttachmentKind: ["breakdown", "repair"],
  meterSource: ["manual", "usage_log"],
};

const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["equipment.common."],
  status: Object.keys(ENUM_GROUPS).map((group) => `equipment.${group}.`),
  errors: ["equipment.errors."],
  items: ["equipment.items.", "equipment.assignments.", "equipment.usage."],
  maintenance: ["equipment.maintenance.", "equipment.downtimes.", "equipment.documents."],
};

const NAMESPACE_NAMES = ["common", "status", "errors", "items", "maintenance"];

const keysOf = (locale: Locale): string[] => Object.keys(equipmentMessages[locale]).sort();

describe("equipment i18n parity", () => {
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

  it("prefixes every key with `equipment.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("equipment.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("keeps every key inside a prefix its own namespace owns", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of equipmentNamespaces) {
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
      for (const [key, value] of Object.entries(equipmentMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(equipmentMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("never leaves an untranslated ASCII-only value in tg or ru", () => {
    const suspicious: string[] = [];
    for (const locale of ["tg", "ru"] as Locale[]) {
      for (const [key, value] of Object.entries(equipmentMessages[locale])) {
        if (value.length > 3 && !/[Ѐ-ӿ]/.test(value)) {
          suspicious.push(`${locale}: ${key} = "${value}"`);
        }
      }
    }
    expect(suspicious).toEqual([]);
  });

  it("registers every namespace file exactly once", () => {
    const names = equipmentNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(NAMESPACE_NAMES);
  });

  it("throws when two namespaces define the same key", () => {
    const first: EquipmentNamespace = {
      tg: { "equipment.a.title": "Як" },
      ru: { "equipment.a.title": "Один" },
      en: { "equipment.a.title": "One" },
    };
    const second: EquipmentNamespace = {
      tg: { "equipment.a.title": "Ду" },
      ru: { "equipment.a.title": "Два" },
      en: { "equipment.a.title": "Two" },
    };
    expect(() =>
      mergeEquipmentNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/equipment\.a\.title/);
  });
});

describe("equipment error messages", () => {
  it("has a message for all 3 Phase-6 equipment codes in every locale", () => {
    expect(EQUIPMENT_ERROR_CODES).toHaveLength(3);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of EQUIPMENT_ERROR_CODES) {
        if (equipmentMessages[locale][`equipment.errors.${code}`] === undefined) {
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
        if (equipmentMessages[locale][`equipment.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives each domain code its own message, not the generic fallback", () => {
    const generic = new Set(
      LOCALES.map((locale) => equipmentMessages[locale]["equipment.errors.unknown"])
    );
    for (const locale of LOCALES) {
      for (const code of EQUIPMENT_ERROR_CODES) {
        expect(generic.has(equipmentErrorMessage(locale, code))).toBe(false);
      }
    }
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(equipmentErrorMessage("tg", "totally_unknown_code")).toBe(
      equipmentMessages.tg["equipment.errors.unknown"]
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(equipmentErrorMessage("ru", "totally_unknown_code", "backend text")).toBe(
      "backend text"
    );
  });
});

describe("equipment enum labels", () => {
  it("labels every backend enum code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (equipmentMessages[locale][`equipment.${group}.${code}`] === undefined) {
            missing.push(`${locale}: equipment.${group}.${code}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no enum key the backend does not have", () => {
    const known = new Set<string>();
    for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
      for (const code of codes) known.add(`equipment.${group}.${code}`);
    }
    const unexpected = Object.keys(statusNamespace.tg).filter((key) => !known.has(key));
    expect(unexpected).toEqual([]);
  });

  it("never shows the raw backend code to the user", () => {
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (equipmentStatusLabel(locale, group, code) === code) {
            raw.push(`${locale}: ${group}.${code}`);
          }
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it("falls back to the raw code for an unknown enum value", () => {
    expect(equipmentStatusLabel("tg", "status", "brand_new_status")).toBe("brand_new_status");
    expect(equipmentStatusLabel("en", "totallyUnknownGroup", "x")).toBe("x");
  });

  it("returns an empty string for an empty code", () => {
    for (const locale of LOCALES) {
      expect(equipmentStatusLabel(locale, "status", "")).toBe("");
    }
  });
});
