import { describe, expect, it } from "vitest";

import { LOCALES, hasTranslation, localeKeys, translate, type Locale } from "../../index";
import {
  crmErrorMessage,
  crmMessages,
  crmNamespaces,
  crmTimelineEventLabel,
  mergeCrmNamespaces,
} from "../index";
import type { CrmNamespace } from "../types";

/**
 * Кодҳои хатои Phase 3 (CRM + бандҳо).
 *
 * Сарчашма: `backend/apps/common/api/errors.py` (бахшҳои «CRM ...» ва «банди
 * объект») ва кодҳои маҳаллии хидматҳо — `services_exports.py`
 * (`export_*`) ва `services_attachments.py` (`file_extension_mismatch`).
 *
 * Рӯйхат ҚАСДАН дастӣ навишта шудааст, на аз худи луғат гирифта: агар он аз
 * луғат сохта мешуд, тест ҳамеша сабз мешуд ва коди фаромӯшшударо ошкор
 * намекард.
 */
const CRM_ERROR_CODES = [
  // контактҳо
  "duplicate_contact",
  "contact_merge_conflict",
  // lead ва deal
  "invalid_lead_transition",
  "lead_already_converted",
  "invalid_deal_stage_transition",
  "missing_stage_requirements",
  "duplicate_unit_interest",
  // фаъолият ва ёддошт
  "invalid_activity_transition",
  "activity_schedule_conflict",
  "note_not_current",
  // банди объект
  "unit_not_available",
  "unit_already_reserved",
  "reservation_expired",
  "reservation_conflict",
  "reservation_not_active",
  "reservation_already_confirmed",
  "invalid_hold_duration",
  // содирот ва файл
  "export_not_ready",
  "export_failed",
  "export_expired",
  "file_extension_mismatch",
];

/** Кодҳои умумии транспорт, ки экранҳои CRM ҳар рӯз мебинанд. */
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
];

/** 14 бахши CRM + 5 зербахши танзимот. */
const NAVIGATION_KEYS = [
  "crm.navigation.dashboard",
  "crm.navigation.contacts",
  "crm.navigation.leads",
  "crm.navigation.opportunities",
  "crm.navigation.pipeline",
  "crm.navigation.matching",
  "crm.navigation.activities",
  "crm.navigation.calendar",
  "crm.navigation.showings",
  "crm.navigation.reservations",
  "crm.navigation.analytics",
  "crm.navigation.import",
  "crm.navigation.exports",
  "crm.navigation.settings",
  "crm.navigation.settings.sources",
  "crm.navigation.settings.stages",
  "crm.navigation.settings.lostReasons",
  "crm.navigation.settings.teams",
  "crm.navigation.settings.activityTypes",
];

/**
 * Навъҳои рӯйдоди timeline аз `backend/apps/crm/timeline.py`.
 *
 * Ду шакл: коди гузариши мушаххас (`lead.qualified`) ва коди захиравии
 * `<subject>.status_changed`, ки ҳангоми холӣ будани `to_status` дода мешавад.
 */
const TIMELINE_EVENT_TYPES = [
  "contact.created",
  "contact.updated",
  "lead.created",
  "lead.status_changed",
  "lead.new",
  "lead.assigned",
  "lead.contacted",
  "lead.qualified",
  "lead.unqualified",
  "lead.converted",
  "lead.lost",
  "lead.archived",
  "opportunity.created",
  "opportunity.stage_changed",
  "opportunity.open",
  "opportunity.won",
  "opportunity.lost",
  "opportunity.cancelled",
  "opportunity.archived",
  "unit_interest.created",
  "unit_interest.changed",
  "unit_interest.made_primary",
  "unit_interest.unset_primary",
  "unit_interest.viewed",
  "unit_interest.interested",
  "unit_interest.shortlisted",
  "unit_interest.preferred",
  "unit_interest.rejected",
  "activity.created",
  "activity.status_changed",
  "activity.planned",
  "activity.in_progress",
  "activity.completed",
  "activity.cancelled",
  "activity.missed",
  "note.created",
  "note.revised",
  "showing.created",
  "showing.status_changed",
  "showing.scheduled",
  "showing.confirmed",
  "showing.completed",
  "showing.cancelled",
  "showing.no_show",
  "showing.rescheduled",
  "reservation.created",
  "reservation.status_changed",
  "reservation.draft",
  "reservation.pending",
  "reservation.active",
  "reservation.confirmed",
  "reservation.expired",
  "reservation.cancelled",
  "reservation.released",
  "reservation.converted_to_contract",
];

/** Калидҳои як забон (тартиби устувор, то паёми фарқият доимӣ бошад). */
const keysOf = (locale: Locale): string[] => Object.keys(crmMessages[locale]).sort();

describe("crm i18n parity", () => {
  it("defines the same key set in tg, ru and en", () => {
    const reference = new Set(keysOf("tg"));

    // Фарқиятро ҶАМЪ мекунем ва ЯКҶОЯ нишон медиҳем: `expect`-и дохили ҳалқа
    // дар аввалин калиди камбуд меистод ва боқимондаро пинҳон мекард.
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

  it("prefixes every CRM key with `crm.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("crm.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("names every key after its own namespace", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of crmNamespaces) {
      for (const locale of LOCALES) {
        for (const key of Object.keys(namespace[locale])) {
          if (!key.startsWith(`crm.${name}.`)) wrong.push(`${name}/${locale}: ${key}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("never leaves an empty value", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(crmMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    // Пакет функсияи интерполятсия надорад — `{count}`-и боқимонда ба корбар
    // мерасид. Матнҳо бояд бе placeholder навишта шаванд.
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(crmMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });
});

describe("crm i18n merge", () => {
  it("throws when two namespaces define the same key", () => {
    const first: CrmNamespace = {
      tg: { "crm.a.title": "Як" },
      ru: { "crm.a.title": "Один" },
      en: { "crm.a.title": "One" },
    };
    const second: CrmNamespace = {
      tg: { "crm.a.title": "Ду" },
      ru: { "crm.a.title": "Два" },
      en: { "crm.a.title": "Two" },
    };

    expect(() =>
      mergeCrmNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/crm\.a\.title/);
  });

  it("keeps every namespace value in the merged dictionary", () => {
    for (const [, namespace] of crmNamespaces) {
      for (const locale of LOCALES) {
        for (const [key, value] of Object.entries(namespace[locale])) {
          expect(crmMessages[locale][key]).toBe(value);
        }
      }
    }
  });

  it("registers every namespace file exactly once", () => {
    const names = crmNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toHaveLength(20);
  });
});

describe("crm error messages", () => {
  it("has a message for every Phase-3 CRM error code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of CRM_ERROR_CODES) {
        if (!hasTranslation(locale, `crm.errors.${code}`)) missing.push(`${locale}: ${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has a message for the shared transport error codes too", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SHARED_ERROR_CODES) {
        if (!hasTranslation(locale, `crm.errors.${code}`)) missing.push(`${locale}: ${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has the generic error keys the UI needs", () => {
    for (const locale of LOCALES) {
      for (const key of [
        "crm.errors.unknown",
        "crm.errors.network",
        "crm.errors.forbidden",
        "crm.errors.notFound",
        "crm.errors.requestId",
      ]) {
        expect(hasTranslation(locale, key)).toBe(true);
      }
    }
  });

  it("gives each CRM code its own message, not the generic fallback", () => {
    for (const locale of LOCALES) {
      for (const code of CRM_ERROR_CODES) {
        expect(crmErrorMessage(locale, code)).not.toBe(translate(locale, "crm.errors.unknown"));
      }
    }
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(crmErrorMessage("tg", "totally_unknown_code")).toBe(
      translate("tg", "crm.errors.unknown")
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(crmErrorMessage("ru", "totally_unknown_code", "backend text")).toBe("backend text");
  });

  it("tells stale_version apart from the generic conflict message", () => {
    for (const locale of LOCALES) {
      expect(crmErrorMessage(locale, "stale_version")).not.toBe(
        translate(locale, "crm.errors.conflict")
      );
    }
  });
});

describe("crm navigation", () => {
  it("names all 14 CRM sections and the settings subsections", () => {
    for (const locale of LOCALES) {
      for (const key of NAVIGATION_KEYS) {
        expect(translate(locale, key)).not.toBe(key);
      }
    }
  });
});

describe("crm timeline", () => {
  it("labels every backend timeline event type in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const eventType of TIMELINE_EVENT_TYPES) {
        if (!hasTranslation(locale, `crm.timeline.event.${eventType}`)) {
          missing.push(`${locale}: ${eventType}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("falls back to a readable label for an unknown event type", () => {
    expect(crmTimelineEventLabel("tg", "totally.unknown")).toBe(
      translate("tg", "crm.timeline.unknownEvent")
    );
  });
});

describe("crm keys inside the package dictionary", () => {
  it("exposes every CRM key through translate()", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (translate(locale, key) !== crmMessages[locale][key]) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("overwrites no Phase-1/2 key", () => {
    // Ҳамаи калидҳои CRM префикси `crm.` доранд, ва ягон калиди кӯҳна бо он
    // сар намешавад — пас spread дар `DICTS` ҳеҷ чизро гум карда наметавонад.
    const crmKeys = new Set(keysOf("tg"));
    const legacy = localeKeys("tg").filter((key) => !key.startsWith("crm."));
    expect(legacy.filter((key) => crmKeys.has(key))).toEqual([]);
    expect(legacy.length).toBeGreaterThan(0);
  });
});
