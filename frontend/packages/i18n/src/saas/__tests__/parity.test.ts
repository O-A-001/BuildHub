import { describe, expect, it } from "vitest";

import { DOMAIN_DICTIONARIES, LOCALES, translate, type Locale } from "../../index";
import {
  mergeSaasNamespaces,
  saasErrorMessage,
  saasMessages,
  saasNamespaces,
  saasPlanName,
  saasStatusLabel,
} from "../index";
import type { SaasNamespace } from "../types";

// ============================================================================
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва рамзи фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
// ============================================================================

/** Тартиби файлҳо дар `saasNamespaces` — тағйири он бояд ошкор бошад. */
const NAMESPACE_NAMES = [
  "common",
  "errors",
  "plans",
  "subscription",
  "usage",
  "billing",
  "onboarding",
  // Phase 11.2 — саҳифаи бақайдгирӣ (берун аз ҳимоя).
  "signup",
  // Phase 11 — танзимоти ширкат, аъзоён ва амният.
  "company",
];

/**
 * Кадом namespace кадом префиксро СОҲИБӢ мекунад.
 *
 * Ин ҷадвал сарҳади файлҳоро месозад: калиди нав ба ҷои «дилхоҳ» намеафтад ва
 * ду агент дар як префикс бархӯрд намекунанд.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["saas.common.", "saas.nav.", "saas.group.", "saas.unit."],
  errors: ["saas.errors."],
  plans: ["saas.plan.", "saas.features.", "saas.billingPeriod."],
  subscription: ["saas.subscription.", "saas.subscriptionStatus.", "saas.trial."],
  usage: ["saas.usage.", "saas.limits."],
  billing: [
    "saas.billing.",
    "saas.invoiceStatus.",
    "saas.paymentStatus.",
    "saas.paymentMethod.",
  ],
  onboarding: ["saas.onboarding.", "saas.onboardingStep.", "saas.onboardingStatus."],
  signup: ["saas.signup."],
  company: ["saas.company.", "saas.members.", "saas.memberStatus.", "saas.security."],
};

/**
 * 12 коди хатои ДОМЕНИИ Phase 11 — АЙНАН бо ҳамон тартибе, ки блоки
 * «Phase 11: saas platform»-и `backend/apps/common/api/errors.py` онҳоро
 * эълон мекунад.
 */
const SAAS_ERROR_CODES = [
  "plan_not_found",
  "plan_limit_reached",
  "feature_not_available",
  "subscription_required",
  "subscription_expired",
  "subscription_not_found",
  "trial_expired",
  "invalid_plan_change",
  "downgrade_usage_exceeded",
  "usage_metric_unknown",
  "saas_wrong_tenant",
  "saas_stale_version",
];

/**
 * Кодҳои БИЛЛИНГ ва таърихи истифода, ки саҳифаҳои `settings/billing/*` ва
 * графики истифода ВОҚЕАН мегиранд.
 *
 * Сарчашма: `backend/apps/common/api/errors.py` — блокҳои «Phase 11.7–11.10»,
 * «Phase 11.18/11.32», «W2-C» ва «W2-D». Онҳо дар `SAAS_ERROR_CODES` нестанд,
 * зеро он рӯйхат АЙНАН 12 коди блоки «Phase 11: saas platform» аст ва тести
 * қарордоди `api-client` маҳз ҳамон 12-ро месанҷад.
 *
 * *** ЧАРО ИН РӮЙХАТ ЛОЗИМ АСТ ***
 * `saasErrorKey` (dashboard) калидро танҳо вақте мегирад, ки `hasTranslation`
 * рост бошад. Ҳар коди беярлыки ин ҷо дар экрани ПАРДОХТ ба «Хатои номаълум»
 * табдил меёфт.
 */
const SAAS_BILLING_ERROR_CODES = [
  "billing_profile_required",
  "billing_invoice_not_found",
  "billing_invoice_already_paid",
  "billing_invoice_not_payable",
  "billing_payment_already_processed",
  "billing_payment_provider_unknown",
  "billing_currency_mismatch",
  "billing_provider_unavailable",
  "billing_provider_rejected",
  "billing_provider_currency_unsupported",
  "subscription_unpaid_invoices",
  "subscription_payment_required",
  "usage_window_invalid",
  "billing_payment_not_refundable",
  // Блоки «Phase 11.2/11.3» — бақайдгирӣ ва онбординг. Саҳифаи
  // `(protected)/onboarding` ҳангоми набудани `details.reason`-и шинос маҳз
  // ба `saas.errors.<code>` меафтад.
  "email_verification_required",
  "onboarding_step_invalid",
  "onboarding_already_completed",
];

/** Кодҳои умумии транспорт, ки саҳифаи обуна ҳар рӯз мебинад. */
const SHARED_ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "invalid_expected_version",
  "conflict",
  "validation_error",
  "permission_denied",
  "not_found",
  "business_rule_violation",
  "cross_tenant_reference",
  "rate_limited",
  "rate_limit_exceeded",
  "internal_error",
  "unknown",
];

/**
 * ҲАМАИ enum-ҳои модул: `гурӯҳ -> рамзҳо`.
 *
 * Танҳо префиксҳои СОФИ enum ин ҷоянд — `saas.plan.` дохил нест, зеро он ҳам
 * рамзи план ва ҳам матни каталогро дорад (он ҷудо санҷида мешавад).
 */
const ENUM_GROUPS: Record<string, string[]> = {
  //: `Subscription.Status` — ҳафт ҳолат.
  subscriptionStatus: [
    "trial",
    "active",
    "past_due",
    "grace_period",
    "suspended",
    "cancelled",
    "expired",
  ],
  //: `BillingPeriod`
  billingPeriod: ["monthly", "annual"],
  invoiceStatus: ["draft", "open", "paid", "past_due", "void", "refunded"],
  paymentStatus: ["pending", "succeeded", "failed", "refunded"],
  /**
   * *** ЧАРО `stripe` ИН ҶО ИЛОВА ШУД ***
   * Ин рӯйхат «тарзи пардохт»-и НАЗАРИЯВӢ буд ва бо `BillingPayment.Provider`
   * рост намеомад. `manual` ва `demo` дар UI ба `invoice` харита мешаванд
   * (`paymentMethodKey`), вале `stripe` ба ҳеҷ ҷо намеравад — яъне сатри
   * пардохти воқеии Stripe коди ХОМИ `saas.paymentMethod.stripe`-ро дар
   * экран нишон медод. Ин рӯйхат акнун ҳамон се коди provider-и ВОҚЕИРО
   * пӯшонида метавонад.
   */
  paymentMethod: ["card", "bank_transfer", "cash", "invoice", "stripe"],
  /**
   * ҲАШТ қадами `apps/companies/onboarding_steps.py` (`ONBOARDING_STEPS`).
   *
   * *** ЧАРО ИН РӮЙХАТ ИВАЗ ШУД ***
   * Нусхаи аввал аз НАҚША гирифта шуда буд
   * (`branches`/`members`/`roles`/`projects`/`plan`/`billing`) ва бо ҳеҷ
   * рамзи реестри воқеӣ рост намеомад. Дар натиҷа саҳифаи онбординг барои
   * ҲАР ҲАШТ қадам коди хоми backend-ро нишон медод (§127). Ҳоло рӯйхат аз
   * КОД гирифта шудааст ва тести қарордоди
   * `api-client/src/saas/__tests__/contract.test.ts` онро бо худи Python
   * муқоиса мекунад.
   */
  onboardingStep: [
    "company_profile",
    "branding",
    "regional",
    "invite_team",
    "first_project",
    "modules",
    "website",
    "finish",
  ],
  /**
   * ДУ enum дар як префикс: ҳолати як ҚАДАМ
   * (`pending`/`completed`/`skipped` — `OnboardingStepSerializer`) ва ҳолати
   * ТАМОМИ роҳбалад (`not_started`/`in_progress`/`completed`/`skipped` —
   * `CompanyOnboarding.Status`). Маҷмӯи онҳо панҷ рамз медиҳад.
   */
  onboardingStatus: ["pending", "not_started", "in_progress", "completed", "skipped"],
  memberStatus: ["invited", "active", "suspended", "left", "revoked"],
};

/** Панҷ плани СТАНДАРТӢ — `saas.plan.<code>` барои ҳар яке ҳатмист. */
const PLAN_CODES = ["trial", "starter", "professional", "business", "enterprise"];

/**
 * 14 коди имконият — АЙНАН `feature_registry.FEATURE_CODES`-и backend, бо
 * ҳамон тартиб. Backend калидро аз рӯи ҚОИДА месозад:
 * `saas.features.<code>.name` ва `saas.features.<code>.description` — ва маҳз
 * ҳамин ҷадвал он қоидаро дар тарафи frontend мебандад.
 */
const FEATURE_CODES = [
  "crm",
  "construction",
  "procurement",
  "warehouse",
  "equipment",
  "finance",
  "workforce",
  "executive",
  "customer_portal",
  "public_website",
  "custom_domain",
  "api_access",
  "exports",
  "advanced_analytics",
];

/**
 * Шаш коди ҳудуд — АЙНАН `limit_registry.LIMIT_CODES`-и backend. Шакли калид
 * низ аз он ҷост: `saas.limits.<code>.name`.
 */
const LIMIT_CODES = [
  "users",
  "projects",
  "units",
  "storage_bytes",
  "api_requests_month",
  "custom_domains",
];

/** Бандҳои навигатсияи модул — ҳамон рӯйхати `features/saas/navigation.ts`. */
const NAV_KEYS = [
  "saas.nav.settings",
  "saas.nav.billing",
  "saas.nav.plans",
  "saas.nav.invoices",
  "saas.nav.usage",
  "saas.nav.company",
  "saas.nav.members",
  "saas.nav.security",
  "saas.nav.onboarding",
];

/** Гурӯҳҳои меню (`company | billing | access`). */
const GROUP_KEYS = ["saas.group.company", "saas.group.billing", "saas.group.access"];

/**
 * Калидҳое, ки БЕ онҳо ягон саҳифаи модул кор карда наметавонад — қабати
 * муштараки `features/saas/shared` маҳз инҳоро мехонад.
 */
const REQUIRED_CHROME = [
  "saas.common.moduleName",
  "saas.common.moduleSubtitle",
  "saas.common.loading",
  "saas.common.saving",
  "saas.common.empty",
  "saas.common.emptyHint",
  "saas.common.noResults",
  "saas.common.noResultsHint",
  "saas.common.error",
  "saas.common.errorHint",
  "saas.common.forbidden",
  "saas.common.forbiddenHint",
  "saas.common.notFound",
  "saas.common.notFoundHint",
  "saas.common.reportHint",
  "saas.common.requiredPermission",
  "saas.common.requestId",
  "saas.common.required",
  "saas.common.unknown",
  "saas.common.conflictTitle",
  "saas.common.conflictHint",
  "saas.common.unsavedChanges",
  "saas.common.confirmIrreversible",
  "saas.common.reason",
  "saas.common.reasonRequired",
  "saas.common.page",
  "saas.common.showing",
  "saas.common.of",
  "saas.common.previous",
  "saas.common.next",
  "saas.common.action.retry",
  "saas.common.action.cancel",
  "saas.common.action.confirm",
  "saas.common.action.upgrade",
  "saas.common.action.reload",
  "saas.common.action.stayOnPage",
  "saas.common.action.leaveWithoutSaving",
];

/**
 * Воҳидҳои ҳаҷм, ки `bytesText` онҳоро истифода мебарад, ва калиди
 * «бемаҳдудият», ки `UsageMeter` бе он навори холии бемаъно медод.
 */
const UNIT_KEYS = [
  "saas.unit.byte",
  "saas.unit.kb",
  "saas.unit.mb",
  "saas.unit.gb",
  "saas.unit.tb",
  "saas.unit.unlimited",
];

/** Калиди номи имконият/ҳудуд — ҲАМОН қоидае, ки backend месозад. */
const featureNameKey = (code: string): string => `saas.features.${code}.name`;
const featureDescriptionKey = (code: string): string => `saas.features.${code}.description`;
const limitNameKey = (code: string): string => `saas.limits.${code}.name`;

/** Ҷузъҳои матни «8 аз 10» ва ду огоҳии ҳисобкунак. */
const USAGE_COMPOSITION_KEYS = [
  "saas.usage.of",
  "saas.usage.used",
  "saas.usage.limit",
  "saas.usage.unlimited",
  // «Тамоман манъ» (`limit === 0`) ҳолати СЕЮМ аст ва бе калиди ХУДАШ вай
  // ба «бемаҳдудият» меафтод — ниг. `usagePercent`.
  "saas.usage.forbidden",
  "saas.usage.unknownMetric",
  "saas.usage.nearLimit",
  "saas.usage.overLimit",
];

const keysOf = (locale: Locale): string[] => Object.keys(saasMessages[locale]).sort();

const keysWithPrefix = (locale: Locale, prefix: string): string[] =>
  keysOf(locale).filter((key) => key.startsWith(prefix));

describe("saas i18n parity", () => {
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

  it("prefixes every key with `saas.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("saas.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("keeps every key inside a prefix its own namespace owns", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of saasNamespaces) {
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

  it("gives no two prefixes an overlapping range", () => {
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
      for (const [key, value] of Object.entries(saasMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    // Матни таркибӣ («8 аз 10») аз ҶУЗЪҲО сохта мешавад, на аз шаблон.
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(saasMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("never leaves an untranslated ASCII-only value in tg or ru", () => {
    const suspicious: string[] = [];
    for (const locale of ["tg", "ru"] as Locale[]) {
      for (const [key, value] of Object.entries(saasMessages[locale])) {
        if (value.length > 3 && !/[Ѐ-ӿ]/.test(value)) {
          suspicious.push(`${locale}: ${key} = "${value}"`);
        }
      }
    }
    expect(suspicious).toEqual([]);
  });

  it("registers every namespace file exactly once", () => {
    const names = saasNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(NAMESPACE_NAMES);
  });

  it("throws when two namespaces define the same key", () => {
    const first: SaasNamespace = {
      tg: { "saas.a.title": "Як" },
      ru: { "saas.a.title": "Один" },
      en: { "saas.a.title": "One" },
    };
    const second: SaasNamespace = {
      tg: { "saas.a.title": "Ду" },
      ru: { "saas.a.title": "Два" },
      en: { "saas.a.title": "Two" },
    };
    expect(() =>
      mergeSaasNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/saas\.a\.title/);
  });
});

// ============================================================================
// Васли ГЛОБАЛӢ — маҳз ин ҷо камбудии «луғат дар диск ҳаст, вале ба саҳифа
// намерасад» баста мешавад (дарси `publicContent`/`officeSettings`).
// ============================================================================
describe("saas dictionary wiring", () => {
  it("is registered in DOMAIN_DICTIONARIES exactly once", () => {
    const names = DOMAIN_DICTIONARIES.map(([name]) => name);
    expect(names.filter((name) => name === "saas")).toEqual(["saas"]);
  });

  it("routes every saas key through the global translate()", () => {
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(saasMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });

  it("shadows no key of another domain", () => {
    // `saas.` префикси ягона аст; агар домени дигар онро мегирифт, тарҷумаи
    // ин ҷо хомӯшона гум мешуд.
    const foreign: string[] = [];
    for (const [name, dictionary] of DOMAIN_DICTIONARIES) {
      if (name === "saas") continue;
      for (const key of Object.keys(dictionary.tg)) {
        if (key.startsWith("saas.")) foreign.push(`${name}: ${key}`);
      }
    }
    expect(foreign).toEqual([]);
  });
});

describe("saas module chrome", () => {
  it("has module name, navigation and every page state", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of [...REQUIRED_CHROME, ...NAV_KEYS, ...GROUP_KEYS]) {
        if (saasMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has the size units and the `unlimited` wording the meter composes", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of [...UNIT_KEYS, ...USAGE_COMPOSITION_KEYS]) {
        if (saasMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("saas error messages", () => {
  it("has a message for all 12 Phase-11 domain codes in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SAAS_ERROR_CODES) {
        if (saasMessages[locale][`saas.errors.${code}`] === undefined) {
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
        if (saasMessages[locale][`saas.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("has a message for every billing/usage code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SAAS_BILLING_ERROR_CODES) {
        if (saasMessages[locale][`saas.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives each domain code its own message, not the generic fallback", () => {
    const generic = saasMessages.tg["saas.errors.unknown"];
    const lazy = [...SAAS_ERROR_CODES, ...SAAS_BILLING_ERROR_CODES].filter(
      (code) => saasMessages.tg[`saas.errors.${code}`] === generic
    );
    expect(lazy).toEqual([]);
  });

  it("defines no error key outside the manual list", () => {
    const allowed = new Set([
      ...SAAS_ERROR_CODES,
      ...SAAS_BILLING_ERROR_CODES,
      ...SHARED_ERROR_CODES,
    ]);
    const extra: string[] = [];
    for (const key of keysWithPrefix("tg", "saas.errors.")) {
      const code = key.slice("saas.errors.".length);
      if (!allowed.has(code)) extra.push(code);
    }
    expect(extra).toEqual([]);
  });

  it("keeps `plan_limit_reached` actionable — it names the way out", () => {
    // Ягона хатои Phase 11, ки корбар онро ХУДАШ ҳал карда метавонад.
    expect(saasMessages.tg["saas.errors.plan_limit_reached"]).toContain("такмил");
    expect(saasMessages.ru["saas.errors.plan_limit_reached"]).toContain("план");
    expect(saasMessages.en["saas.errors.plan_limit_reached"]).toContain("Upgrade");
  });

  it("translates both stale-version codes the same way", () => {
    for (const locale of LOCALES) {
      expect(saasMessages[locale]["saas.errors.saas_stale_version"]).toBe(
        saasMessages[locale]["saas.errors.stale_version"]
      );
    }
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(saasErrorMessage("tg", "код_нест")).toBe(saasMessages.tg["saas.errors.unknown"]);
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(saasErrorMessage("tg", "код_нест", "Паёми сервер")).toBe("Паёми сервер");
  });
});

describe("saas enum labels (§127)", () => {
  it("labels every enum code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (saasMessages[locale][`saas.${group}.${code}`] === undefined) {
            missing.push(`${locale}: saas.${group}.${code}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no enum key outside the manual list", () => {
    const extra: string[] = [];
    for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
      const prefix = `saas.${group}.`;
      const allowed = new Set(codes);
      for (const key of keysWithPrefix("tg", prefix)) {
        const code = key.slice(prefix.length);
        if (!allowed.has(code)) extra.push(key);
      }
    }
    expect(extra).toEqual([]);
  });

  it("never shows the raw backend code to the user", () => {
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (saasStatusLabel(locale, group, code) === code) raw.push(`${locale}: ${group}.${code}`);
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it("falls back to the raw code for an unknown enum value", () => {
    expect(saasStatusLabel("tg", "subscriptionStatus", "код_нест")).toBe("код_нест");
  });

  it("returns an empty string for an empty code", () => {
    expect(saasStatusLabel("tg", "subscriptionStatus", "")).toBe("");
  });

  it("keeps the seven subscription statuses of `Subscription.Status`", () => {
    const codes = ENUM_GROUPS.subscriptionStatus ?? [];
    expect(codes).toHaveLength(7);
    // `cancelled` (қарори корбар) ва `expired` (вақт) ду матни ҶУДО доранд.
    for (const locale of LOCALES) {
      expect(saasMessages[locale]["saas.subscriptionStatus.cancelled"]).not.toBe(
        saasMessages[locale]["saas.subscriptionStatus.expired"]
      );
    }
  });

  it("explains every subscription status, not just names it", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of ENUM_GROUPS.subscriptionStatus ?? []) {
        if (saasMessages[locale][`saas.subscription.hint.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("hints every onboarding step", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of ENUM_GROUPS.onboardingStep ?? []) {
        if (saasMessages[locale][`saas.onboarding.hint.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("saas plan names", () => {
  it("names all five standard plans in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of PLAN_CODES) {
        if (saasMessages[locale][`saas.plan.${code}`] === undefined) missing.push(`${locale}: ${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("prefers the dictionary name for a standard plan", () => {
    expect(saasPlanName("tg", "professional", "Professional")).toBe(
      saasMessages.tg["saas.plan.professional"]
    );
  });

  it("falls back to the server name for an admin-made plan", () => {
    expect(saasPlanName("tg", "custom_2026", "Плани шартномавӣ")).toBe("Плани шартномавӣ");
  });

  it("falls back to the raw code when the server name is empty", () => {
    expect(saasPlanName("tg", "custom_2026")).toBe("custom_2026");
  });
});

// ============================================================================
// Қарордоди РЕЕСТРҲОИ backend (`feature_registry` / `limit_registry`).
//
// Backend калидро аз рӯи қоида месозад ва онро дар `name_key` мефиристад.
// Агар шакли ин ҷо фарқ мекард, `name_key` ба ҳеҷ тарҷума намерасид ва
// корбар коди хомро медид — камбудии §127, ки танҳо дар браузер ошкор мешуд.
// ============================================================================
describe("saas backend registries", () => {
  it("names and describes all 14 features of `FEATURE_CODES` in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of FEATURE_CODES) {
        for (const key of [featureNameKey(code), featureDescriptionKey(code)]) {
          if (saasMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no `saas.features.` key outside the registry", () => {
    const allowed = new Set(
      FEATURE_CODES.flatMap((code) => [featureNameKey(code), featureDescriptionKey(code)])
    );
    const extra = keysWithPrefix("tg", "saas.features.").filter((key) => !allowed.has(key));
    expect(extra).toEqual([]);
  });

  it("names all six limits of `LIMIT_CODES` in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of LIMIT_CODES) {
        if (saasMessages[locale][limitNameKey(code)] === undefined) {
          missing.push(`${locale}: ${limitNameKey(code)}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no `saas.limits.` key outside the registry", () => {
    const allowed = new Set(LIMIT_CODES.map((code) => limitNameKey(code)));
    const extra = keysWithPrefix("tg", "saas.limits.").filter((key) => !allowed.has(key));
    expect(extra).toEqual([]);
  });

  it("gives every feature and limit a name of its own", () => {
    // Ду имконияти ҳамном маънои онро дошт, ки корбар дар каталог ду сатри
    // якхела мебинад ва фарқи планҳоро намефаҳмад.
    const names = FEATURE_CODES.map((code) => saasMessages.tg[featureNameKey(code)]);
    expect(new Set(names).size).toBe(names.length);
    const limits = LIMIT_CODES.map((code) => saasMessages.tg[limitNameKey(code)]);
    expect(new Set(limits).size).toBe(limits.length);
  });

  it("never leaves a feature name equal to its raw code", () => {
    const raw = FEATURE_CODES.filter((code) => saasMessages.tg[featureNameKey(code)] === code);
    expect(raw).toEqual([]);
  });
});
