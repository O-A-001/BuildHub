import { describe, expect, it } from "vitest";

import { DOMAIN_DICTIONARIES, LOCALES, translate, type Locale } from "../../index";
import {
  mergePlatformNamespaces,
  platformErrorMessage,
  platformMessages,
  platformNamespaces,
  platformRoleLabel,
  platformStatusLabel,
} from "../index";
import type { PlatformNamespace } from "../types";

// ============================================================================
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва рамзи фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
// ============================================================================

/** Тартиби файлҳо дар `platformNamespaces` — тағйири он бояд ошкор бошад. */
const NAMESPACE_NAMES = [
  "common",
  "errors",
  "auth",
  "dashboard",
  "companies",
  "plans",
  "billing",
  "usage",
  "analytics",
  "operations",
  "support",
  "team",
];

/**
 * Кадом namespace кадом префиксро СОҲИБӢ мекунад.
 *
 * Ин ҷадвал сарҳади файлҳоро месозад: калиди нав ба ҷои «дилхоҳ» намеафтад ва
 * ду агент дар як префикс бархӯрд намекунанд.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["platform.common.", "platform.nav.", "platform.unit."],
  errors: ["platform.errors."],
  auth: ["platform.auth."],
  dashboard: ["platform.dashboard."],
  companies: [
    "platform.companies.",
    "platform.company.",
    "platform.companyStatus.",
    "platform.subscriptionStatus.",
    "platform.suspensionAction.",
  ],
  // Каталоги планҳо: рӯйхат (`plans.`), муҳаррири як план (`plan.`) ва
  // enum-и давраи ҳисоб (`billingPeriod.`).
  plans: ["platform.plans.", "platform.plan.", "platform.billingPeriod."],
  // Чор рӯйхати биллинг + ҷамъбаст + се enum-и молиявӣ.
  billing: [
    "platform.billing.",
    "platform.subscriptions.",
    "platform.invoices.",
    "platform.payments.",
    "platform.invoiceStatus.",
    "platform.paymentStatus.",
    "platform.paymentProvider.",
  ],
  usage: ["platform.usage."],
  // Аналитика ЯК префикс дорад: ҳамаи enum-ҳои он (план, метрика) аз
  // namespace-ҳои мавҷуда меоянд ва такрор намешаванд.
  analytics: ["platform.analytics."],
  // Амалиёт: саҳифаи худ + панҷ enum-и backend, ки ҳеҷ ҷои дигар ном
  // надоранд (`AttentionSeverity`/`AttentionCode` дар `services_overview`,
  // `WebhookDeliveryStatus` дар `models_webhook`, `DeliveryAttempt.*` дар
  // `notifications/models` ва номи ченкуниҳои `health/checks`).
  operations: [
    "platform.operations.",
    "platform.attentionSeverity.",
    "platform.attentionCode.",
    "platform.webhookDeliveryStatus.",
    "platform.notificationAttemptStatus.",
    "platform.notificationChannel.",
    "platform.healthCheck.",
  ],
  support: ["platform.support."],
  team: ["platform.team.", "platform.audit.", "platform.auditSource.", "platform.auditSeverity."],
};

/**
 * Дувоздаҳ коди хатои ДОМЕНӢ — АЙНАН бо ҳамон тартибе, ки
 * `PLATFORM_ERROR_CLASSES`-и `backend/apps/platform_admin/errors_platform.py`
 * онҳоро эълон мекунад. Тести қарордоди `api-client` ҳамин рӯйхатро бо худи
 * Python муқоиса мекунад; ин ҷо мо танҳо талаб мекунем, ки ҳар кадом матн
 * дошта бошад.
 */
const PLATFORM_ERROR_CODES = [
  "platform_access_denied",
  "platform_role_invalid",
  "platform_mfa_required",
  "company_suspension_reason_required",
  "company_already_suspended",
  "company_not_suspended",
  "impersonation_not_allowed",
  "impersonation_session_expired",
  "impersonation_read_only",
  "support_session_restricted",
  "support_session_reason_required",
  "support_session_ttl_invalid",
];

/**
 * Кодҳои каталоги ПЛАНҲО.
 *
 * *** ЧАРО ОНҲО ДАР `PLATFORM_ERROR_CODES` НЕСТАНД ***
 * `PLATFORM_ERROR_CLASSES`-и `errors_platform.py` рӯйхати мавҷҳои 11.9/11.14/
 * 11.16/11.17 аст ва каталоги планҳо (11.18) ба он илова НАШУД: `PlanNotFound`
 * ва `PlanFeatureUnknown` дар `apps/common/exceptions.py` мезиянд ва домени
 * ОБУНА онҳоро низ мепартояд. Тести қарордоди `api-client` маҳз ҳамон
 * рӯйхати даҳтоиро бо Python муқоиса мекунад, бинобар ин илова кардани ин ду
 * ба он ҷо гейтро сурх мекард.
 *
 * Вале консол ҳарду кодро ВОҚЕАН мебинад (муҳаррири план ва саҳифаи
 * `plans/[planId]`), пас матни онҳо ҲАТМИСТ — вагарна оператор коди хоми
 * `plan_feature_unknown`-ро мехонд (§127).
 */
const PLAN_ERROR_CODES = ["plan_feature_unknown", "plan_not_found"];

/**
 * Кодҳои мутатсияи БИЛЛИНГ (Phase 17.2) — ҳамон сабаби `PLAN_ERROR_CODES`.
 *
 * Онҳо дар `apps/common/exceptions.py` мезиянд, на дар
 * `PLATFORM_ERROR_CLASSES`, зеро домени ОБУНА низ ҳамонҳоро мепартояд.
 * Консол ҳар чорро ВОҚЕАН мебинад: `saas_stale_version` ҳангоми рақобати ду
 * оператор, `downgrade_usage_exceeded` ҳангоми пасткунии план,
 * ва ду коди 409-и биллинг ҳангоми сабти пардохт ё бекор кардани ҳисобнома.
 */
const BILLING_ERROR_CODES = [
  "saas_stale_version",
  "downgrade_usage_exceeded",
  "billing_payment_already_processed",
  "billing_invoice_already_paid",
  // Phase 18: занҷири dunning сахттар шуд ва се РАДи нав пайдо кард. QA-и
  // зинда маҳз ин холигиро гирифт — `reactivate` рӯи обунаи боздошташуда
  // воқеан 409 `subscription_payment_required` бо матни возеҳ бармегардонд,
  // вале консол ба ҷои он «Хатогӣ рӯй дод»-и умумиро нишон медод, зеро калид
  // набуд ва `platformErrorKey()` ба `platform.common.error` мегузашт.
  "subscription_payment_required",
  "subscription_unpaid_invoices",
  "subscription_not_live",
  // Се РАДи `record_payment`, ки пардохти ДАСТИИ консол ба он меравад
  // (`platform_admin/services_billing_ops.record_manual_payment` →
  // `subscriptions/services_billing.record_payment`, сатрҳои 485–505).
  // Оператор ҳар серо ВОҚЕАН мебинад ҳангоми сабти варақаи бонкӣ.
  "billing_invoice_not_found",
  "billing_invoice_not_payable",
  "billing_currency_mismatch",
];

/** Кодҳои умумии транспорт, ки консол ҳар рӯз мебинад. */
const SHARED_ERROR_CODES = [
  "authentication_required",
  "invalid_credentials",
  "mfa_required",
  "otp_invalid",
  "otp_expired",
  "account_inactive",
  "permission_denied",
  "not_found",
  "validation_error",
  "conflict",
  "rate_limited",
  "rate_limit_exceeded",
  "network_error",
  "internal_error",
  "unknown",
];

/** `Company.Status` — `backend/apps/companies/models.py`. */
const COMPANY_STATUSES = ["pending", "active", "suspended", "archived"];

/** `Subscription.Status` — `backend/apps/subscriptions/models.py`. */
const SUBSCRIPTION_STATUSES = [
  "trial",
  "active",
  "past_due",
  "grace_period",
  "suspended",
  "cancelled",
  "expired",
];

/** `CompanySuspension.Action`. */
const SUSPENSION_ACTIONS = ["suspended", "reactivated"];

/** `PlatformMembership.Role` = `PlatformRole` -и `constants.py`. */
const PLATFORM_ROLES = ["super_admin", "support", "billing"];

/** `USAGE_METRICS` -и `services_companies.py`. */
const USAGE_METRICS = ["users", "projects", "units", "storage_bytes"];

/** `AuditEvent.Severity` — ҳамон чор дараҷаи луғати решагӣ. */
const AUDIT_SEVERITIES = ["info", "notice", "warning", "critical"];

/** `PlatformAuditView.PLATFORM_SOURCES`. */
const AUDIT_SOURCES = ["platform", "impersonation"];

/** `InvoiceStatus` — `backend/apps/subscriptions/models_billing.py`. */
const INVOICE_STATUSES = ["draft", "open", "paid", "past_due", "void", "refunded"];

/** `PaymentStatus` — ҳамон файл. */
const PAYMENT_STATUSES = ["pending", "succeeded", "failed", "refunded"];

/** Калидҳои `PROVIDERS`-и `billing_providers.py` (ҳозир танҳо як). */
const PAYMENT_PROVIDERS = ["manual"];

/** `BillingPeriod` — `backend/apps/subscriptions/models.py`. */
const BILLING_PERIODS = ["monthly", "annual"];

/** `AttentionSeverity` — `backend/apps/integrations/services_overview.py`. */
const ATTENTION_SEVERITIES = ["critical", "warning", "info"];

/** `AttentionCode` — ҳамон файл. */
const ATTENTION_CODES = [
  "webhook_disabled_by_failures",
  "delivery_exhausted",
  "api_key_expiring_soon",
];

/** `WebhookDeliveryStatus` — `backend/apps/integrations/models_webhook.py`. */
const WEBHOOK_DELIVERY_STATUSES = [
  "pending",
  "delivering",
  "succeeded",
  "failed",
  "exhausted",
  "dropped",
];

/** `DeliveryAttempt.Status` — `backend/apps/notifications/models.py`. */
const NOTIFICATION_ATTEMPT_STATUSES = ["pending", "deferred", "sent", "failed", "skipped_demo"];

/** `DeliveryAttempt.Channel` — ҳамон файл. */
const NOTIFICATION_CHANNELS = ["in_app", "email", "sms"];

/** Номи ченкуниҳои `deep_status()` — `backend/apps/health/checks.py`. */
const HEALTH_CHECKS = ["database", "cache", "broker", "storage", "celery_workers"];

/**
 * 14 коди `feature_registry.Feature` ва 6 коди `limit_registry.Limit`.
 *
 * *** ЧАРО ИН РӮЙХАТҲО ИН ҶО ҲАСТАНД, ВАЛЕ КАЛИДҲОИ `platform.` НЕ ***
 * Муҳаррири план номи ҳар имконият ва ҳудудро аз namespace-и `saas` мехонад
 * (`saas.features.<code>.name`, `saas.limits.<code>.name`) — маҳз ҳамон
 * калидҳое, ки `feature_registry.py`/`limit_registry.py` эълон мекунанд
 * (`name_key`). Нусхаи дуюм дар `platform.` маънои онро медошт, ки саҳифаи
 * нархномаи МУШТАРӢ ва муҳаррири ОПЕРАТОР як имкониятро ду хел меноманд.
 * Тест талаб мекунад, ки ҳар 20 калид аз консол ДАСТРАС бошанд.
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

const LIMIT_CODES = [
  "users",
  "projects",
  "units",
  "storage_bytes",
  "api_requests_month",
  "custom_domains",
];

/** Дувоздаҳ банди навигатсияи консол (ниг. `apps/super-admin/app/(platform)/navigation.ts`). */
const NAV_KEYS = [
  "dashboard",
  "companies",
  "plans",
  "subscriptions",
  "invoices",
  "payments",
  "usage",
  // Phase 17: аналитика (қарзи `analytics/`-и пӯшидашуда) ва амалиёт.
  "analytics",
  "operations",
  "supportSessions",
  "members",
  "audit",
];

/** Ҳафт табҳои саҳифаи тафсилоти ширкат. */
const COMPANY_TABS = [
  "overview",
  "subscription",
  "usage",
  "users",
  "security",
  "audit",
  "actions",
];

function keysWithPrefix(locale: Locale, prefix: string): string[] {
  return Object.keys(platformMessages[locale]).filter((key) => key.startsWith(prefix));
}

// ============================================================================
// 1. Сохти модул
// ============================================================================

describe("platform i18n module shape", () => {
  it("registers every namespace exactly once and in a fixed order", () => {
    expect(platformNamespaces.map(([name]) => name)).toEqual(NAMESPACE_NAMES);
    expect(new Set(NAMESPACE_NAMES).size).toBe(NAMESPACE_NAMES.length);
  });

  it("gives every namespace the same key set in all three locales", () => {
    const mismatched: string[] = [];
    for (const [name, namespace] of platformNamespaces) {
      const reference = Object.keys(namespace.tg).sort();
      for (const locale of ["ru", "en"] as Locale[]) {
        const actual = Object.keys(namespace[locale]).sort();
        if (JSON.stringify(actual) !== JSON.stringify(reference)) {
          const missing = reference.filter((key) => !(key in namespace[locale]));
          const extra = actual.filter((key) => !(key in namespace.tg));
          mismatched.push(`${name}/${locale}: -${missing.join(",")} +${extra.join(",")}`);
        }
      }
    }
    expect(mismatched).toEqual([]);
  });

  it("prefixes every key with `platform.`", () => {
    const stray: string[] = [];
    for (const locale of LOCALES) {
      for (const key of Object.keys(platformMessages[locale])) {
        if (!key.startsWith("platform.")) stray.push(`${locale}: ${key}`);
      }
    }
    expect(stray).toEqual([]);
  });

  it("keeps every key inside the prefix its namespace owns", () => {
    const trespassing: string[] = [];
    for (const [name, namespace] of platformNamespaces) {
      const allowed = NAMESPACE_PREFIXES[name] ?? [];
      for (const key of Object.keys(namespace.tg)) {
        if (!allowed.some((prefix) => key.startsWith(prefix))) {
          trespassing.push(`${name}: ${key}`);
        }
      }
    }
    expect(trespassing).toEqual([]);
  });

  it("throws a named error when two namespaces claim the same key", () => {
    // Бархӯрди калид дар `mergePlatformNamespaces` набояд хомӯшона гузарад:
    // намунаи Phase 4.12 нишон дод, ки чунин ҳолат танҳо дар браузер ошкор
    // мешавад — ва он ҷо матни НОДУРУСТ, на хатои техникӣ дида мешуд.
    const clash: PlatformNamespace = {
      tg: { "platform.common.loading": "x" },
      ru: { "platform.common.loading": "x" },
      en: { "platform.common.loading": "x" },
    };
    expect(() =>
      mergePlatformNamespaces([...platformNamespaces, ["clash", clash]], "tg")
    ).toThrow(/Калиди такрории i18n/);
  });

  it("never leaves an empty translation", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(platformMessages[locale])) {
        if (value.trim() === "") empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("uses no `{placeholder}` — composite text is built from parts", () => {
    // Ҳамон қоидаи домени `saas`: `translate()` интерполятсия надорад ва
    // `{count}`-и фаромӯшшуда рост ба экран мерафт.
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(platformMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });
});

// ============================================================================
// 2. Васл ба реестри глобалӣ
// ============================================================================

describe("platform i18n global wiring", () => {
  it("is registered in DOMAIN_DICTIONARIES exactly once", () => {
    const names = DOMAIN_DICTIONARIES.map(([name]) => name);
    expect(names.filter((name) => name === "platform")).toEqual(["platform"]);
  });

  it("routes every key through translate()", () => {
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(platformMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });

  it("collides with no key of another domain", () => {
    // Домени `saas` ҳамсоя аст ва мафҳумҳои монанд дорад
    // (`subscriptionStatus`, `nav`, `common`). Префикси `platform.` ягона
    // чизест, ки онҳоро ҷудо нигоҳ медорад.
    const ours = new Set(Object.keys(platformMessages.tg));
    const foreign: string[] = [];
    for (const [name, dictionary] of DOMAIN_DICTIONARIES) {
      if (name === "platform") continue;
      for (const key of Object.keys(dictionary.tg)) {
        if (ours.has(key)) foreign.push(`${name}: ${key}`);
      }
    }
    expect(foreign).toEqual([]);
  });
});

// ============================================================================
// 3. Кодҳои хато
// ============================================================================

describe("platform error messages", () => {
  it("translates all twelve domain error codes in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of PLATFORM_ERROR_CODES) {
        if (platformMessages[locale][`platform.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("translates the shared transport codes too", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SHARED_ERROR_CODES) {
        if (platformMessages[locale][`platform.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("translates the plan catalogue error codes", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of PLAN_ERROR_CODES) {
        if (platformMessages[locale][`platform.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("translates the billing mutation error codes", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of BILLING_ERROR_CODES) {
        if (platformMessages[locale][`platform.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("tells the operator what to DO about a stale version", () => {
    // 409 `saas_stale_version` ягона хатоест, ки амали дақиқ талаб мекунад
    // («саҳифаро нав кун»), на танҳо тавзеҳ. Матни умумии «низоъ» операторро
    // ба такрори ҳамон дархости ҳатман ноком мебурд.
    for (const locale of LOCALES) {
      expect(
        platformMessages[locale]["platform.errors.saas_stale_version"].length
      ).toBeGreaterThan(40);
      expect(platformMessages[locale]["platform.subscriptions.staleVersion"]).toBeTruthy();
    }
  });

  it("defines no `platform.errors.` key outside the four lists", () => {
    const allowed = new Set(
      [
        ...PLATFORM_ERROR_CODES,
        ...PLAN_ERROR_CODES,
        ...BILLING_ERROR_CODES,
        ...SHARED_ERROR_CODES,
      ].map((code) => `platform.errors.${code}`)
    );
    // Ду калиди ҳолати ДАРВОЗА (на коди backend) ошкоро иҷозат дода мешаванд.
    allowed.add("platform.errors.accessDenied404");
    allowed.add("platform.errors.sessionExpired");
    const extra = keysWithPrefix("tg", "platform.errors.").filter((key) => !allowed.has(key));
    expect(extra).toEqual([]);
  });

  it("falls back through code -> fallback -> unknown", () => {
    expect(platformErrorMessage("tg", "company_already_suspended")).toBe(
      platformMessages.tg["platform.errors.company_already_suspended"]
    );
    expect(platformErrorMessage("tg", "no_such_code", "запас")).toBe("запас");
    expect(platformErrorMessage("tg", "no_such_code")).toBe(
      platformMessages.tg["platform.errors.unknown"]
    );
  });

  it("keeps the two 409 conflicts textually distinct", () => {
    // Ҳарду 409-анд ва агар матни якхела медоштанд, оператор намефаҳмид,
    // ки кадом ҳолат рух дод ва саҳифаро бефоида нав мекард.
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.errors.company_already_suspended"]).not.toBe(
        platformMessages[locale]["platform.errors.company_not_suspended"]
      );
    }
  });

  it("explains `platform_mfa_required` as an action, not as a failure", () => {
    // Матн бояд «2FA-ро фаъол кун»-ро гӯяд, вагарна корбар фикр мекард, ки
    // консол вайрон аст (403 бе тавзеҳ).
    expect(platformMessages.tg["platform.errors.platform_mfa_required"]).toContain("2FA");
    expect(platformMessages.ru["platform.errors.platform_mfa_required"]).toContain("2FA");
    expect(platformMessages.en["platform.errors.platform_mfa_required"]).toContain("2FA");
  });
});

// ============================================================================
// 4. Enum-ҳо
// ============================================================================

describe("platform enum labels", () => {
  it.each([
    ["companyStatus", COMPANY_STATUSES],
    ["subscriptionStatus", SUBSCRIPTION_STATUSES],
    ["suspensionAction", SUSPENSION_ACTIONS],
    ["auditSeverity", AUDIT_SEVERITIES],
    ["auditSource", AUDIT_SOURCES],
    ["invoiceStatus", INVOICE_STATUSES],
    ["paymentStatus", PAYMENT_STATUSES],
    ["paymentProvider", PAYMENT_PROVIDERS],
    ["billingPeriod", BILLING_PERIODS],
    // Phase 17.6 — панҷ enum-и амалиёт. Ҳар кадоми онҳо коди ХОМи backend
    // мебошад ва бе тарҷума рост ба экран мебаромад (§127).
    ["attentionSeverity", ATTENTION_SEVERITIES],
    ["attentionCode", ATTENTION_CODES],
    ["webhookDeliveryStatus", WEBHOOK_DELIVERY_STATUSES],
    ["notificationAttemptStatus", NOTIFICATION_ATTEMPT_STATUSES],
    ["notificationChannel", NOTIFICATION_CHANNELS],
    ["healthCheck", HEALTH_CHECKS],
  ])("names every `%s` code in every locale", (group, codes) => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of codes) {
        if (platformMessages[locale][`platform.${group}.${code}`] === undefined) {
          missing.push(`${locale}: ${group}.${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it.each([
    ["companyStatus", COMPANY_STATUSES],
    ["subscriptionStatus", SUBSCRIPTION_STATUSES],
    ["suspensionAction", SUSPENSION_ACTIONS],
    ["invoiceStatus", INVOICE_STATUSES],
    ["paymentStatus", PAYMENT_STATUSES],
    ["billingPeriod", BILLING_PERIODS],
    ["attentionSeverity", ATTENTION_SEVERITIES],
    ["attentionCode", ATTENTION_CODES],
    ["webhookDeliveryStatus", WEBHOOK_DELIVERY_STATUSES],
    ["notificationAttemptStatus", NOTIFICATION_ATTEMPT_STATUSES],
    ["notificationChannel", NOTIFICATION_CHANNELS],
    ["healthCheck", HEALTH_CHECKS],
  ])("defines no `platform.%s.` key beyond the backend enum", (group, codes) => {
    const allowed = new Set(codes.map((code) => `platform.${group}.${code}`));
    const extra = keysWithPrefix("tg", `platform.${group}.`).filter((key) => !allowed.has(key));
    expect(extra).toEqual([]);
  });

  it("returns the raw code for an unknown enum value", () => {
    expect(platformStatusLabel("tg", "companyStatus", "brand_new")).toBe("brand_new");
    expect(platformStatusLabel("tg", "companyStatus", "")).toBe("");
    expect(platformStatusLabel("tg", "companyStatus", "active")).toBe(
      platformMessages.tg["platform.companyStatus.active"]
    );
  });

  it("names all three platform roles and falls back to `unknown`", () => {
    for (const locale of LOCALES) {
      for (const role of PLATFORM_ROLES) {
        expect(platformMessages[locale][`platform.auth.role.${role}`]).toBeTypeOf("string");
      }
    }
    expect(platformRoleLabel("tg", "root")).toBe(
      platformMessages.tg["platform.auth.role.unknown"]
    );
  });

  it("names every usage metric of `USAGE_METRICS`", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const metric of USAGE_METRICS) {
        if (platformMessages[locale][`platform.company.usage.${metric}`] === undefined) {
          missing.push(`${locale}: ${metric}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

// ============================================================================
// 5. Экранҳо
// ============================================================================

describe("platform screen coverage", () => {
  it("labels every navigation entry", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of NAV_KEYS) {
        if (platformMessages[locale][`platform.nav.${key}`] === undefined) {
          missing.push(`${locale}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("labels all seven company tabs", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const tab of COMPANY_TABS) {
        if (platformMessages[locale][`platform.company.tab.${tab}`] === undefined) {
          missing.push(`${locale}: ${tab}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("always provides the platform-mode banner", () => {
    // Ин banner ягона чизест, ки оператори платформаро аз омехта кардани
    // маълумоти cross-tenant бо мизи кории як ширкат нигоҳ медорад. Набудани
    // тарҷумаи он дар як забон маънои banner-и холӣ дошт.
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.common.modeBanner"]).toBeTruthy();
      expect(platformMessages[locale]["platform.common.modeBannerHint"]).toBeTruthy();
    }
  });

  it("states the support-session TTL bound in the hint text", () => {
    // 60 дақиқа ҳадди сахти backend аст; матни ёрирасон бояд онро БИГӮЯД,
    // вагарна оператор 120-ро менавишт ва 422 мегирифт.
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.support.form.ttlHint"]).toContain("60");
      expect(platformMessages[locale]["platform.errors.support_session_ttl_invalid"]).toContain(
        "60"
      );
    }
  });

  it("warns that a support session is recorded", () => {
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.support.notice"].length).toBeGreaterThan(30);
      expect(platformMessages[locale]["platform.support.readOnlyNotice"]).toBeTruthy();
    }
  });

  it("marks the suspension reason as mandatory in every locale", () => {
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.common.reasonRequired"]).toBeTruthy();
      expect(platformMessages[locale]["platform.common.reasonPlaceholder"]).toBeTruthy();
    }
  });

  it("reuses the saas registry names instead of duplicating them", () => {
    // Муҳаррири план ва саҳифаи истифода номи имконият/ҳудудро аз калидҳои
    // `saas.*` мехонанд — маҳз ҳамон `name_key`-и реестрҳои Python. Тест
    // ДУ чизро талаб мекунад: (1) ҳар 20 калид тавассути `translate()`
    // дастрас бошад; (2) дар namespace-и `platform` НУСХАИ онҳо набошад.
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of FEATURE_CODES) {
        const key = `saas.features.${code}.name`;
        if (translate(locale, key) === key) missing.push(`${locale}: ${key}`);
      }
      for (const code of LIMIT_CODES) {
        const key = `saas.limits.${code}.name`;
        if (translate(locale, key) === key) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);

    const duplicated = Object.keys(platformMessages.tg).filter(
      (key) => key.startsWith("platform.features.") || key.startsWith("platform.limits.")
    );
    expect(duplicated).toEqual([]);
  });

  it("separates «unlimited» from «limit unknown» on the usage screen", () => {
    // Саҳифаи истифода аз ДУ ҷавоб сохта мешавад ва ҳолати «плани ширкат
    // дар каталог нест» аз «ҳудуд бемаҳдуд аст» ҶУДОСТ. Як матн барои ҳарду
    // оператори платформаро ба хулосаи нодурусти фурӯш мебурд.
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.usage.unlimited"]).toBeTruthy();
      expect(platformMessages[locale]["platform.usage.unknownLimit"]).toBeTruthy();
      expect(platformMessages[locale]["platform.usage.unlimited"]).not.toBe(
        platformMessages[locale]["platform.usage.unknownLimit"]
      );
      // «Аз ҳад гузашт» матни ХУДРО дорад: ранг ягона ҳомили маъно нест.
      expect(platformMessages[locale]["platform.usage.overLimit"]).toBeTruthy();
      expect(platformMessages[locale]["platform.usage.storageUnavailable"]).toBeTruthy();
    }
  });

  it("warns that the billing actions are real, instead of claiming read-only", () => {
    // *** ЧАРО ИН ТЕСТ ИВАЗ ШУД (Phase 17.2) ***
    // Пештар ин ҷо талаб мешуд, ки калиди `platform.billing.readOnly`
    // ОШКОРО бигӯяд «ҳеҷ мутатсия нест». Он матн акнун дурӯғ мебуд:
    // `change-plan`, `cancel`, `reactivate`, `issue`, `void` ва сохтани
    // ҳисобнома/пардохт дар сарҳади платформа ҲАСТАНД. Калид бартараф шуд ва
    // ба ҷои он огоҳии ВОҚЕӢ талаб мешавад.
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.billing.readOnly"]).toBeUndefined();
      expect(
        platformMessages[locale]["platform.billing.mutationNotice"].length
      ).toBeGreaterThan(60);
      // «Сервер қарор мегирад» — матритсаи иҷозат дар frontend ТАХМИН
      // намешавад ва матн бояд ҳамонро бигӯяд.
      expect(platformMessages[locale]["platform.billing.serverDecides"]).toBeTruthy();
      expect(platformMessages[locale]["platform.billing.openCompany"]).toBeTruthy();
      // Бекоркунии ФАВРӢ ва «дар охири давра» ду чизи гуногунанд.
      expect(
        platformMessages[locale]["platform.subscriptions.field.atPeriodEndHint"].length
      ).toBeGreaterThan(30);
      // Сабаби бекор кардани ҳисобнома ҲАТМИСТ ва матн инро мегӯяд.
      expect(platformMessages[locale]["platform.invoices.voidReasonRequired"]).toBeTruthy();
    }
  });

  it("keeps every operations promise honest", () => {
    // *** СЕ ВАЪДАИ ХАТАРНОК ***
    // `worker_count === 0` != «Celery хомӯш», `storage.ok` != «анбор
    // санҷида шуд», ва феҳристи диққат БУРИДА мешавад. Ҳар се бояд матни
    // ошкор дошта бошанд — вагарна саҳифа ба оператор ҳақиқати нимкора
    // медод.
    for (const locale of LOCALES) {
      expect(
        platformMessages[locale]["platform.operations.health.workerZero"].length
      ).toBeGreaterThan(60);
      expect(
        platformMessages[locale]["platform.operations.health.detailMatters"].length
      ).toBeGreaterThan(40);
      expect(
        platformMessages[locale]["platform.operations.attention.truncated"].length
      ).toBeGreaterThan(60);
      expect(platformMessages[locale]["platform.operations.attention.noPaging"]).toBeTruthy();
      // Реестри нокомӣ хомӯшкунаки доимӣ нест ва traceback дар база нест.
      expect(platformMessages[locale]["platform.operations.tasks.resolveHint"]).toBeTruthy();
      expect(platformMessages[locale]["platform.operations.tasks.tracebackHint"]).toBeTruthy();
      // Мазмуни муштарӣ ҳеҷ гоҳ нишон дода намешавад — ин ошкоро гуфта мешавад.
      expect(platformMessages[locale]["platform.operations.webhooks.noPayload"]).toBeTruthy();
      expect(platformMessages[locale]["platform.operations.notifications.noContent"]).toBeTruthy();
    }
  });

  it("keeps the analytics chart-plus-table rule visible to the reader", () => {
    // Қоидаи лоиҳа: ҳеҷ китобхонаи диаграмма ва ҷадвали ҲАТМӢ дар паҳлӯи ҳар
    // диаграмма. Матн ҳамон қоидаро ба корбар мефаҳмонад — вагарна ҷадвали
    // «такрорӣ» ҳамчун камбудии тарҳ дида мешуд.
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.analytics.chartHint"].length).toBeGreaterThan(40);
      // «Ҳанӯз ҳеҷ trial набуд» ва «ҳеҷ trial табдил наёфт» ду матни ҶУДО.
      expect(platformMessages[locale]["platform.analytics.conversion.empty"]).not.toBe(
        platformMessages[locale]["platform.analytics.conversion.zero"]
      );
      // `overdue_invoices` ШУМОРА аст, на маблағ.
      expect(platformMessages[locale]["platform.analytics.revenue.overdueHint"]).toBeTruthy();
    }
  });

  it("warns that archiving a plan with live subscriptions is not a delete", () => {
    // `DELETE` барои план вуҷуд НАДОРАД ва матн «Ҳазф»-ро ваъда намедиҳад.
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.plans.archive.notice"]).toBeTruthy();
      expect(
        platformMessages[locale]["platform.plans.archive.subscriptionsWarning"].length
      ).toBeGreaterThan(30);
      // Код пас аз сохтан тағйирнопазир аст — муҳаррир бояд инро бигӯяд.
      expect(platformMessages[locale]["platform.plan.field.codeLocked"]).toBeTruthy();
      // Холӣ = бемаҳдудият, сифр = манъ.
      expect(platformMessages[locale]["platform.plan.section.limitsHint"]).toBeTruthy();
      expect(platformMessages[locale]["platform.plan.limit.unlimited"]).toBeTruthy();
    }
  });

  it("says MRR/ARR come from the server", () => {
    // Матн қарордоди техникиро ҳуҷҷат мекунад: ҳеҷ ҳисоби клиентӣ нест.
    for (const locale of LOCALES) {
      expect(platformMessages[locale]["platform.dashboard.revenue.serverComputed"]).toBeTruthy();
      expect(platformMessages[locale]["platform.dashboard.revenue.mrrHint"]).toContain("12");
    }
  });
});
