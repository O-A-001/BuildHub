import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import {
  mergeWorkforceNamespaces,
  workforceErrorMessage,
  workforceMessages,
  workforceNamespaces,
  workforceStatusLabel,
} from "../index";
import type { WorkforceNamespace } from "../types";

// ============================================================================
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва рамзи фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
//
// ЭЗОҲ: тестҳое, ки ба wiring-и глобалӣ (`DOMAIN_DICTIONARIES`/`translate`)
// такя мекунанд, ҚАСДАН ин ҷо нестанд — санҷиши он дар `i18n.test.ts`-и
// решагӣ аст.
// ============================================================================

/**
 * 32 коди хатои домении workforce.
 * Сарчашма: `backend/apps/common/api/errors.py`, блоки «Phase 8».
 * Ҳамин рӯйхат дар `api-client/src/workforce/__tests__/contract.test.ts` бо
 * худи Python дуҷониба муқоиса мешавад.
 */
const WORKFORCE_ERROR_CODES = [
  "worker_not_found",
  "worker_wrong_tenant",
  "worker_not_active",
  "worker_already_terminated",
  "worker_number_conflict",
  "trade_not_found",
  "skill_not_found",
  "certification_expired",
  "certification_required",
  "certification_invalid",
  "contractor_not_found",
  "contractor_blocked",
  "team_not_found",
  "team_member_duplicate",
  "assignment_invalid",
  "assignment_overlap",
  "assignment_capacity_exceeded",
  "assignment_qualification_missing",
  "shift_not_found",
  "shift_overlap",
  "attendance_already_checked_in",
  "attendance_not_checked_in",
  "attendance_already_checked_out",
  "attendance_time_invalid",
  "timesheet_not_found",
  "timesheet_already_locked",
  "timesheet_overlap",
  "overtime_invalid",
  "leave_overlap",
  "leave_transition_invalid",
  "worker_document_expired",
  "site_access_denied",
];

/** Кодҳои умумии транспорт, ки экранҳои workforce ҳар рӯз мебинанд. */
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
  "immutable_record",
];

/**
 * ҲАМАИ enum-ҳои workforce: `гурӯҳ -> рамзҳо`.
 * Сарчашма: `backend/apps/workforce/models_*.py` (TextChoices),
 * `services_time.AVAILABILITY_*`, `services_safety` (кодҳои блок/огоҳӣ),
 * `services_reports.REPORTS`.
 */
const ENUM_GROUPS: Record<string, string[]> = {
  workerStatus: ["draft", "active", "on_leave", "suspended", "inactive", "terminated", "archived"],
  employmentType: [
    "employee",
    "temporary_worker",
    "contract_worker",
    "subcontractor_worker",
    "consultant",
    "intern",
    "other",
  ],
  gender: ["male", "female", "unspecified"],
  skillLevel: ["beginner", "intermediate", "advanced", "expert"],
  certificationStatus: ["valid", "expiring_soon", "expired", "revoked", "pending_verification"],
  qualificationScope: [
    "trade",
    "task_type",
    "construction_task",
    "equipment_type",
    "project",
    "site",
  ],
  contractorStatus: ["draft", "approved", "active", "suspended", "blocked", "archived"],
  teamType: [
    "brigade",
    "crew",
    "engineering_team",
    "inspection_team",
    "maintenance_team",
    "other",
  ],
  teamStatus: ["active", "inactive", "archived"],
  teamRole: ["member", "leader", "deputy"],
  assignmentStatus: ["planned", "active", "paused", "completed", "cancelled"],
  shiftStatus: ["scheduled", "in_progress", "completed", "cancelled"],
  attendanceStatus: [
    "scheduled",
    "present",
    "late",
    "absent",
    "partial",
    "on_leave",
    "sick",
    "excused",
    "missing_checkout",
    "cancelled",
  ],
  attendanceSource: ["manual", "supervisor", "web", "import", "system"],
  timesheetStatus: ["draft", "submitted", "approved", "rejected", "reopened", "locked"],
  entrySource: ["attendance", "manual", "task", "daily_report"],
  overtimeStatus: ["draft", "submitted", "approved", "rejected", "cancelled"],
  availabilityStatus: [
    "available",
    "assigned",
    "on_leave",
    "unavailable",
    "certification_block",
    "suspended",
  ],
  leaveKind: ["annual", "sick", "unpaid", "emergency", "training", "other"],
  leaveStatus: ["draft", "submitted", "approved", "rejected", "cancelled"],
  documentStatus: ["expired", "expiring_soon", "pending", "valid", "rejected", "revoked"],
  inductionType: ["site_induction", "toolbox_talk", "height_work", "confined_space", "other"],
  ppeItem: [
    "helmet",
    "vest",
    "safety_shoes",
    "gloves",
    "harness",
    "eye_protection",
    "hearing_protection",
  ],
  accessBlock: [
    "worker_not_active",
    "contractor_blocked",
    "assignment_missing",
    "induction_missing",
    "induction_expired",
    "certification_missing_or_inactive",
    "document_missing_or_expired",
  ],
  accessWarning: ["certification_expiring_soon", "document_expiring_soon"],
  reportSlug: [
    "workers",
    "project_roster",
    "contractor_roster",
    "attendance",
    "timesheets",
    "overtime",
    "leave",
    "certification_expiry",
    "document_expiry",
    "project_labor_hours",
  ],
  reportFormat: ["csv", "xlsx"],
};

/** Кадом namespace соҳиби кадом гурӯҳи enum аст (барои санҷиши соҳибият). */
const ENUM_GROUP_OWNER: Record<string, string> = {
  workerStatus: "workers",
  employmentType: "workers",
  gender: "workers",
  skillLevel: "qualifications",
  certificationStatus: "qualifications",
  qualificationScope: "qualifications",
  contractorStatus: "org",
  teamType: "org",
  teamStatus: "org",
  teamRole: "org",
  assignmentStatus: "org",
  shiftStatus: "attendance",
  attendanceStatus: "attendance",
  attendanceSource: "attendance",
  timesheetStatus: "time",
  entrySource: "time",
  overtimeStatus: "time",
  availabilityStatus: "time",
  leaveKind: "leave",
  leaveStatus: "leave",
  documentStatus: "safety",
  inductionType: "safety",
  ppeItem: "safety",
  accessBlock: "safety",
  accessWarning: "safety",
  reportSlug: "analytics",
  reportFormat: "analytics",
};

/**
 * Соҳибии префикси калид (номи namespace -> префиксҳои он).
 *
 * Ҳеҷ ду префикс набояд яке дигареро дар бар гирад — тести алоҳида инро
 * месанҷад. Маҳз барои ҳамин ҳар префикс бо нуқта тамом мешавад.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["workforce.common."],
  errors: ["workforce.errors."],
  workers: ["workforce.workers.", "workforce.workerStatus.", "workforce.employmentType.", "workforce.gender."],
  qualifications: [
    "workforce.trades.",
    "workforce.skills.",
    "workforce.workerSkills.",
    "workforce.certificationTypes.",
    "workforce.certifications.",
    "workforce.requirements.",
    "workforce.skillLevel.",
    "workforce.certificationStatus.",
    "workforce.qualificationScope.",
  ],
  org: [
    "workforce.contractors.",
    "workforce.contractorLinks.",
    "workforce.teams.",
    "workforce.teamMembers.",
    "workforce.assignments.",
    "workforce.teamAssignments.",
    "workforce.roster.",
    "workforce.contractorStatus.",
    "workforce.teamType.",
    "workforce.teamStatus.",
    "workforce.teamRole.",
    "workforce.assignmentStatus.",
  ],
  attendance: [
    "workforce.shiftTemplates.",
    "workforce.shifts.",
    "workforce.attendance.",
    "workforce.presence.",
    "workforce.corrections.",
    "workforce.shiftStatus.",
    "workforce.attendanceStatus.",
    "workforce.attendanceSource.",
  ],
  time: [
    "workforce.timesheets.",
    "workforce.timesheetEntries.",
    "workforce.overtime.",
    "workforce.availability.",
    "workforce.timesheetStatus.",
    "workforce.entrySource.",
    "workforce.overtimeStatus.",
    "workforce.availabilityStatus.",
  ],
  leave: [
    "workforce.leaveTypes.",
    "workforce.leaveRequests.",
    "workforce.leaveKind.",
    "workforce.leaveStatus.",
  ],
  safety: [
    "workforce.documentTypes.",
    "workforce.documents.",
    "workforce.inductions.",
    "workforce.ppe.",
    "workforce.siteAccess.",
    "workforce.documentStatus.",
    "workforce.inductionType.",
    "workforce.ppeItem.",
    "workforce.accessBlock.",
    "workforce.accessWarning.",
  ],
  analytics: [
    "workforce.analytics.",
    "workforce.reports.",
    "workforce.reportSlug.",
    "workforce.reportFormat.",
  ],
};

const NAMESPACE_NAMES = [
  "common",
  "errors",
  "workers",
  "qualifications",
  "org",
  "attendance",
  "time",
  "leave",
  "safety",
  "analytics",
];

const keysOf = (locale: Locale): string[] => Object.keys(workforceMessages[locale]).sort();

describe("workforce i18n parity", () => {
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

  it("prefixes every key with `workforce.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("workforce.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("keeps every key inside a prefix its own namespace owns", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of workforceNamespaces) {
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
      for (const [key, value] of Object.entries(workforceMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(workforceMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("never leaves an untranslated ASCII-only value in tg or ru", () => {
    const suspicious: string[] = [];
    for (const locale of ["tg", "ru"] as Locale[]) {
      for (const [key, value] of Object.entries(workforceMessages[locale])) {
        if (value.length > 3 && !/[Ѐ-ӿ]/.test(value)) {
          suspicious.push(`${locale}: ${key} = "${value}"`);
        }
      }
    }
    expect(suspicious).toEqual([]);
  });

  it("registers every namespace file exactly once", () => {
    const names = workforceNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(NAMESPACE_NAMES);
  });

  it("throws when two namespaces define the same key", () => {
    const first: WorkforceNamespace = {
      tg: { "workforce.a.title": "Як" },
      ru: { "workforce.a.title": "Один" },
      en: { "workforce.a.title": "One" },
    };
    const second: WorkforceNamespace = {
      tg: { "workforce.a.title": "Ду" },
      ru: { "workforce.a.title": "Два" },
      en: { "workforce.a.title": "Two" },
    };
    expect(() =>
      mergeWorkforceNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/workforce\.a\.title/);
  });
});

describe("workforce module chrome", () => {
  /**
   * Калидҳое, ки саҳифаи workforce БЕ онҳо кор карда наметавонад — аз ҷумла
   * ҳолати хато бо request_id, диалоги 409 ва шарҳи PII-и маскшуда.
   */
  const REQUIRED_CHROME = [
    "workforce.common.moduleName",
    "workforce.common.moduleSubtitle",
    "workforce.common.loading",
    "workforce.common.empty",
    "workforce.common.emptyHint",
    "workforce.common.error",
    "workforce.common.errorHint",
    "workforce.common.requestId",
    "workforce.common.forbidden",
    "workforce.common.forbiddenHint",
    "workforce.common.notFound",
    "workforce.common.conflictTitle",
    "workforce.common.conflictHint",
    "workforce.common.masked",
    "workforce.common.maskedHint",
  ];

  it("has module name, page states, conflict dialog and PII hints", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of REQUIRED_CHROME) {
        if (workforceMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("labels every navigation entry of the module", () => {
    const NAV = [
      "workers",
      "qualifications",
      "contractors",
      "teams",
      "assignments",
      "shifts",
      "attendance",
      "timesheets",
      "leave",
      "safety",
      "analytics",
      "reports",
    ];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const item of NAV) {
        if (workforceMessages[locale][`workforce.common.nav.${item}`] === undefined) {
          missing.push(`${locale}: ${item}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("workforce error messages", () => {
  it("has a message for all 32 Phase-8 workforce codes in every locale", () => {
    expect(WORKFORCE_ERROR_CODES).toHaveLength(32);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of WORKFORCE_ERROR_CODES) {
        if (workforceMessages[locale][`workforce.errors.${code}`] === undefined) {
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
        if (workforceMessages[locale][`workforce.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives each domain code its own message, not the generic fallback", () => {
    const generic = new Set(
      LOCALES.map((locale) => workforceMessages[locale]["workforce.errors.unknown"])
    );
    for (const locale of LOCALES) {
      for (const code of WORKFORCE_ERROR_CODES) {
        expect(generic.has(workforceErrorMessage(locale, code))).toBe(false);
      }
    }
  });

  it("defines no error key the backend does not have", () => {
    const known = new Set(
      [...WORKFORCE_ERROR_CODES, ...SHARED_ERROR_CODES, "unknown"].map(
        (code) => `workforce.errors.${code}`
      )
    );
    const unexpected = Object.keys(workforceMessages.tg).filter(
      (key) => key.startsWith("workforce.errors.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(workforceErrorMessage("tg", "totally_unknown_code")).toBe(
      workforceMessages.tg["workforce.errors.unknown"]
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(workforceErrorMessage("ru", "totally_unknown_code", "backend text")).toBe(
      "backend text"
    );
  });
});

describe("workforce enum labels", () => {
  it("labels every backend enum code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (workforceMessages[locale][`workforce.${group}.${code}`] === undefined) {
            missing.push(`${locale}: workforce.${group}.${code}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no enum key the backend does not have", () => {
    const known = new Set<string>();
    for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
      for (const code of codes) known.add(`workforce.${group}.${code}`);
    }
    const enumPrefixes = Object.keys(ENUM_GROUPS).map((group) => `workforce.${group}.`);
    const unexpected = Object.keys(workforceMessages.tg).filter(
      (key) => enumPrefixes.some((prefix) => key.startsWith(prefix)) && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("keeps every enum group inside the namespace that owns it", () => {
    const owners = new Map(workforceNamespaces);
    const wrong: string[] = [];
    for (const [group, namespaceName] of Object.entries(ENUM_GROUP_OWNER)) {
      const namespace = owners.get(namespaceName);
      if (namespace === undefined) {
        wrong.push(`${group}: namespace «${namespaceName}» нест`);
        continue;
      }
      for (const code of ENUM_GROUPS[group] ?? []) {
        if (namespace.tg[`workforce.${group}.${code}`] === undefined) {
          wrong.push(`${namespaceName}: workforce.${group}.${code}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("never shows the raw backend code to the user", () => {
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (workforceStatusLabel(locale, group, code) === code) {
            raw.push(`${locale}: ${group}.${code}`);
          }
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it("falls back to the raw code for an unknown enum value", () => {
    expect(workforceStatusLabel("tg", "workerStatus", "brand_new_status")).toBe(
      "brand_new_status"
    );
    expect(workforceStatusLabel("en", "totallyUnknownGroup", "x")).toBe("x");
  });

  it("returns an empty string for an empty code", () => {
    for (const locale of LOCALES) {
      expect(workforceStatusLabel(locale, "workerStatus", "")).toBe("");
    }
  });
});
