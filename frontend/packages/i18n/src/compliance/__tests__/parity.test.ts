// Parity-и луғати МАРКАЗИ РИОЯИ ҚОНУН (Phase 17).
//
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва калиди фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
//
// Ҳафт коди хатои домен ин ҷо ТАКРОР НАМЕШАВАД: онҳо аллакай дар
// `@buildhub/types` собити `COMPLIANCE_ERROR_CODES`-ро доранд, ки нусхаи
// дастии `grep 'code="' backend/apps/compliance/*.py` мебошад. Такрори сеюм
// як манбаи ҳақиқати иловагӣ месохт.

import { describe, expect, it } from "vitest";

import {
  COMPLIANCE_ERROR_CODES,
  DATA_EXPORT_STATUSES,
  DELETION_EFFECTS,
  DELETION_REQUEST_STATUSES,
  DELETION_SCOPES,
  EXPORT_SCOPES,
} from "@buildhub/types";

import { DOMAIN_DICTIONARIES, LOCALES, translate } from "../../index";
import {
  complianceErrorMessage,
  complianceMessages,
  complianceNamespaces,
  complianceScopeLabel,
  deletionEffectLabel,
  deletionStatusLabel,
  exportStatusLabel,
  mergeComplianceNamespaces,
} from "../index";
import type { ComplianceNamespace } from "../types";

/** Тартиби namespace-ҳо — тағйири он бояд ошкор бошад. */
const NAMESPACE_NAMES = ["common", "errors", "exports", "deletion"];

/**
 * Кадом namespace кадом префиксро СОҲИБӢ мекунад.
 *
 * Ин ҷадвал сарҳади файлҳоро месозад: калиди нав ба ҷои «дилхоҳ» намеафтад ва
 * ду агент дар як префикс бархӯрд намекунанд.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["compliance.common.", "compliance.nav.", "compliance.scope."],
  errors: ["compliance.errors."],
  exports: ["compliance.exports.", "compliance.exportStatus."],
  deletion: [
    "compliance.deletion.",
    "compliance.deletionStatus.",
    "compliance.deletionEffect.",
  ],
};

/** Кодҳои умумии транспорт, ки саҳифаи модул ҳар рӯз мебинад. */
const SHARED_ERROR_CODES = [
  "permission_denied",
  "not_found",
  "validation_error",
  "rate_limited",
  "stale_version",
  "expected_version_required",
  "idempotency_key_missing",
  "unknown",
];

/**
 * Калидҳое, ки САҲИФА бевосита даъват мекунад.
 *
 * Рӯйхати дастӣ: ҳар яке аз `(protected)/settings/company/compliance/` ва
 * `features/compliance/` гирифта шудааст. Тағйири ном дар як тараф ин ҷо сурх
 * мешавад — вагарна саҳифа калиди ХОМро дар экран нишон медод (§127).
 */
const PAGE_KEYS = [
  "compliance.common.title",
  "compliance.common.subtitle",
  "compliance.common.loading",
  "compliance.common.error",
  "compliance.common.retry",
  "compliance.common.refresh",
  "compliance.common.forbidden",
  "compliance.common.requiredPermission",
  "compliance.common.cancel",
  "compliance.common.requestId",
  "compliance.nav.settings",
  "compliance.nav.company",
  "compliance.nav.compliance",
  "compliance.scope.self",
  "compliance.exports.title",
  "compliance.exports.description",
  "compliance.exports.onlyOwn",
  "compliance.exports.create",
  "compliance.exports.creating",
  "compliance.exports.empty",
  "compliance.exports.emptyHint",
  "compliance.exports.download",
  "compliance.exports.downloading",
  "compliance.exports.inFlight",
  "compliance.exports.notReady",
  "compliance.exports.truncated",
  "compliance.exports.errorNote",
  "compliance.exports.column.created",
  "compliance.exports.column.scope",
  "compliance.exports.column.status",
  "compliance.exports.column.rows",
  "compliance.exports.column.expires",
  "compliance.exports.column.actions",
  "compliance.deletion.title",
  "compliance.deletion.description",
  "compliance.deletion.request",
  "compliance.deletion.requesting",
  "compliance.deletion.empty",
  "compliance.deletion.emptyHint",
  "compliance.deletion.confirmTitle",
  "compliance.deletion.confirmIntro",
  "compliance.deletion.retainedTitle",
  "compliance.deletion.graceLabel",
  "compliance.deletion.acknowledge",
  "compliance.deletion.reasonLabel",
  "compliance.deletion.reasonOptional",
  "compliance.deletion.submit",
  "compliance.deletion.abort",
  "compliance.deletion.disclosureUnavailable",
  "compliance.deletion.unavailable",
  "compliance.deletion.unavailableHint",
  "compliance.deletion.cancelRequest",
  "compliance.deletion.cancelling",
  "compliance.deletion.notCancellable",
  "compliance.deletion.plannedLabel",
  "compliance.deletion.plannedHint",
  "compliance.deletion.notExecutedYet",
  "compliance.deletion.executionUnproven",
  "compliance.deletion.executionProven",
  "compliance.deletion.column.created",
  "compliance.deletion.column.scope",
  "compliance.deletion.column.status",
  "compliance.deletion.column.planned",
  "compliance.deletion.column.actions",
];

// =============================================================================
// 1. Сохт
// =============================================================================

describe("луғати риояи қонун · сохт", () => {
  it("тартиби namespace-ҳо тағйир наёфтааст", () => {
    expect(complianceNamespaces.map(([name]) => name)).toEqual(NAMESPACE_NAMES);
  });

  it("ҳар калид маҳз ба namespace-и соҳиби префикси худ тааллуқ дорад", () => {
    const foreign: string[] = [];
    for (const [name, namespace] of complianceNamespaces) {
      const prefixes = NAMESPACE_PREFIXES[name] ?? [];
      for (const key of Object.keys((namespace as ComplianceNamespace).tg)) {
        if (!prefixes.some((prefix) => key.startsWith(prefix))) foreign.push(`${name}: ${key}`);
      }
    }
    expect(foreign).toEqual([]);
  });

  it("ҳар се забон АЙНАН ҳамон калидҳоро доранд", () => {
    const tg = Object.keys(complianceMessages.tg).sort();
    expect(Object.keys(complianceMessages.ru).sort()).toEqual(tg);
    expect(Object.keys(complianceMessages.en).sort()).toEqual(tg);
  });

  it("ҳеҷ матн холӣ нест ва ҳеҷ placeholder надорад", () => {
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(complianceMessages[locale])) {
        if (value.trim() === "") bad.push(`${locale}: ${key} (холӣ)`);
        // Матнҳои таркибӣ аз ҶУЗЪҲО сохта мешаванд — шаблони `{name}` манъ аст.
        if (/\{[a-zA-Z_]+\}/.test(value)) bad.push(`${locale}: ${key} (placeholder)`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("бархӯрди калид байни namespace-ҳо `Error` мепартояд", () => {
    const first: ComplianceNamespace = {
      tg: { "compliance.common.dup": "як" },
      ru: { "compliance.common.dup": "один" },
      en: { "compliance.common.dup": "one" },
    };
    const second: ComplianceNamespace = {
      tg: { "compliance.common.dup": "ду" },
      ru: { "compliance.common.dup": "два" },
      en: { "compliance.common.dup": "two" },
    };
    expect(() =>
      mergeComplianceNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/compliance\.common\.dup/);
  });

  it("домен дар реестри умумӣ сабт шудааст ва аз `translate()` мегузарад", () => {
    expect(DOMAIN_DICTIONARIES.map(([name]) => name)).toContain("compliance");
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(complianceMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });
});

// =============================================================================
// 2. Реестрҳои backend
// =============================================================================

describe("луғати риояи қонун · реестрҳои backend", () => {
  it("ҳар ҳолати job-и содирот дар ҳар се забон ном дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const status of DATA_EXPORT_STATUSES) {
        // Fallback ХУДИ кодро бармегардонад — маҳз он ҳолатро мегирем.
        if (exportStatusLabel(locale, status) === status) missing.push(`${locale}: ${status}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар ҳолати дархости несткунӣ дар ҳар се забон ном дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const status of DELETION_REQUEST_STATUSES) {
        if (deletionStatusLabel(locale, status) === status) missing.push(`${locale}: ${status}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар доираи содирот ва несткунӣ ном ва тавзеҳ дорад", () => {
    const missing: string[] = [];
    const scopes = new Set<string>([...EXPORT_SCOPES, ...DELETION_SCOPES]);
    for (const locale of LOCALES) {
      for (const scope of scopes) {
        if (complianceScopeLabel(locale, scope) === scope) missing.push(`${locale}: ${scope}`);
        const hintKey = `compliance.scope.${scope}Hint`;
        if (complianceMessages[locale][hintKey] === undefined) missing.push(`${locale}: ${hintKey}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар оқибати несткунӣ матни ҶУДО дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const effect of DELETION_EFFECTS) {
        if (deletionEffectLabel(locale, effect) === effect) missing.push(`${locale}: ${effect}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳолати НОШИНОС ба худи код меафтад, на ба матни холӣ", () => {
    for (const locale of LOCALES) {
      expect(exportStatusLabel(locale, "hech_holat")).toBe("hech_holat");
      expect(deletionStatusLabel(locale, "hech_holat")).toBe("hech_holat");
      expect(complianceScopeLabel(locale, "hech_doira")).toBe("hech_doira");
    }
  });
});

// =============================================================================
// 3. Хатоҳо
// =============================================================================

describe("луғати риояи қонун · хатоҳо", () => {
  it("ҳар коди домен матни ҶУДО дорад", () => {
    for (const locale of LOCALES) {
      const seen = new Map<string, string>();
      for (const code of COMPLIANCE_ERROR_CODES) {
        const message = complianceErrorMessage(locale, code);
        expect(message).not.toBe(complianceMessages[locale]["compliance.errors.unknown"]);
        expect(seen.get(message)).toBeUndefined();
        seen.set(message, code);
      }
    }
  });

  it("кодҳои умумии транспорт низ матн доранд", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SHARED_ERROR_CODES) {
        if (complianceMessages[locale][`compliance.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("коди ношинос ба паёми умумӣ меафтад, на ба худи код", () => {
    for (const locale of LOCALES) {
      expect(complianceErrorMessage(locale, "hech_kadom_code")).toBe(
        complianceMessages[locale]["compliance.errors.unknown"]
      );
    }
  });
});

// =============================================================================
// 4. Қарордоди САҲИФА
// =============================================================================

describe("луғати риояи қонун · қарордоди саҳифа", () => {
  it("ҳар калиде, ки саҳифа даъват мекунад, дар ҳар се забон ҳаст", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of PAGE_KEYS) {
        if (complianceMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("`translate()` барои ҳеҷ калиди саҳифа ХУДИ калидро намедиҳад", () => {
    // Ин маҳз ҳамон камбудии §127 аст: калиди хом дар экран.
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const key of PAGE_KEYS) {
        if (translate(locale, key) === key) raw.push(`${locale}: ${key}`);
      }
    }
    expect(raw).toEqual([]);
  });

  // ===========================================================================
  // ГЕЙТИ ҲАҚИҚАТ — муҳимтарин тести ин файл
  // ===========================================================================
  //
  // Backend дархостро бо `execute_after = now + 30 рӯз` қабул мекунад, вале
  // иҷрокунандаи он пушти `COMPLIANCE_DELETION_ENABLED` меистад, ки ПЕШФАРЗ
  // ХОМӮШ аст. Яъне матни «маълумоти шумо нест карда мешавад» дар ҳолати
  // `pending` ваъдаи ДУРӮҒ мебуд. Ин ду тест ҳамон ваъдаро дар сатҳи ЛУҒАТ
  // мебанданд — то он даме ки backend иҷроро кафолат надиҳад.
  it("матни ҳолати `pending` ошкоро мегӯяд, ки ҳанӯз ҳеҷ чиз тағйир наёфтааст", () => {
    for (const locale of LOCALES) {
      const text = complianceMessages[locale]["compliance.deletion.notExecutedYet"];
      expect(text).toBeDefined();
      // Ҳар се забон бояд калимаи инкорро дошта бошад — матни «қабул шуд»-и
      // холӣ кофӣ нест.
      expect(text.length).toBeGreaterThan(20);
    }
    expect(complianceMessages.tg["compliance.deletion.notExecutedYet"]).toMatch(/НАЁФТААСТ/);
    expect(complianceMessages.ru["compliance.deletion.notExecutedYet"]).toMatch(/НЕ ИЗМЕНЕНЫ/);
    expect(complianceMessages.en["compliance.deletion.notExecutedYet"]).toMatch(/NOTHING/);
  });

  it("матни санаи нақшавӣ онро КАФОЛАТ намешуморад", () => {
    expect(complianceMessages.tg["compliance.deletion.plannedHint"]).toMatch(/НАҚША/);
    expect(complianceMessages.ru["compliance.deletion.plannedHint"]).toMatch(/ПЛАН/);
    expect(complianceMessages.en["compliance.deletion.plannedHint"]).toMatch(/PLAN/);
  });
});
