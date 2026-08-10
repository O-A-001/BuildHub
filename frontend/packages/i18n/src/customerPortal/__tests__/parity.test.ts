import { describe, expect, it } from "vitest";

import { DOMAIN_DICTIONARIES, LOCALES, translate, type Locale } from "../../index";
import {
  customerPortalErrorMessage,
  customerPortalMessages,
  customerPortalNamespaces,
  mergeCustomerPortalNamespaces,
} from "../index";
import type { CustomerPortalNamespace } from "../types";

// ============================================================================
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва калиди фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
// ============================================================================

/**
 * 32 коди хатои домении портали муштарӣ.
 * Сарчашма: `backend/apps/common/api/errors.py`, блоки
 * «Phase 9: customer portal» — ТАРТИБ ҳамон тартиби Python аст.
 * Ҳамин рӯйхат дар `api-client/src/customerPortal/__tests__/contract.test.ts`
 * бо худи Python дуҷониба муқоиса мешавад.
 */
const PORTAL_ERROR_CODES = [
  "customer_not_found",
  "customer_portal_disabled",
  "customer_invitation_invalid",
  "customer_invitation_expired",
  "customer_property_not_found",
  "customer_property_access_denied",
  "customer_contract_not_found",
  "customer_contract_not_available",
  "installment_plan_not_found",
  "installment_schedule_invalid",
  "installment_already_paid",
  "installment_overpayment",
  "customer_payment_not_found",
  "customer_payment_invalid",
  "customer_payment_already_reversed",
  "payment_proof_invalid",
  "customer_document_not_found",
  "customer_request_not_found",
  "customer_request_transition_invalid",
  "handover_not_ready",
  "handover_not_found",
  "handover_transition_invalid",
  "warranty_expired",
  "warranty_request_invalid",
  "customer_wrong_tenant",
  "customer_stale_version",
  "customer_access_denied",
  "customer_already_active",
  "customer_plan_not_editable",
  "customer_progress_not_published",
  "customer_handover_already_accepted",
  "customer_request_rate_limited",
];

/** Кодҳои умумии транспорт, ки ҳар экрани портал мебинад. */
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
  "unknown",
];

/**
 * Калидҳои namespace-и `common` (сарчашма: `../common.ts`).
 * Се префикс дорад — ниг. эзоҳи «НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД».
 */
const COMMON_KEYS = [
  "customerPortal.common.appName",
  "customerPortal.common.appSubtitle",
  "customerPortal.common.action.retry",
  "customerPortal.common.action.refresh",
  "customerPortal.common.action.back",
  "customerPortal.common.action.close",
  "customerPortal.common.action.logout",
  "customerPortal.common.action.save",
  "customerPortal.common.action.details",
  "customerPortal.common.state.loading",
  "customerPortal.common.state.empty",
  "customerPortal.common.state.error",
  "customerPortal.common.state.comingSoon",
  "customerPortal.common.value.none",
  "customerPortal.common.value.squareMeters",
  "customerPortal.common.language.label",
  "customerPortal.common.language.tg",
  "customerPortal.common.language.ru",
  "customerPortal.common.language.en",
  "customerPortal.common.help.title",
  "customerPortal.common.help.text",
  // навигатсияи мобилӣ — 9 бахши қарордоди Phase 9 + номи худи меню
  "customerPortal.nav.label",
  "customerPortal.nav.dashboard",
  "customerPortal.nav.units",
  "customerPortal.nav.contracts",
  "customerPortal.nav.payments",
  "customerPortal.nav.progress",
  "customerPortal.nav.documents",
  "customerPortal.nav.requests",
  "customerPortal.nav.acceptance",
  "customerPortal.nav.profile",
  // саҳифаи «Асосӣ» (ҳоло placeholder)
  "customerPortal.dashboard.title",
  "customerPortal.dashboard.greeting",
  "customerPortal.dashboard.subtitle",
  "customerPortal.dashboard.card.units",
  "customerPortal.dashboard.card.contracts",
  "customerPortal.dashboard.card.payments",
  "customerPortal.dashboard.card.progress",
  "customerPortal.dashboard.card.requests",
  "customerPortal.dashboard.card.acceptance",
  "customerPortal.dashboard.placeholder",
  "customerPortal.dashboard.units.count",
  "customerPortal.dashboard.units.empty",
  "customerPortal.dashboard.units.link",
];

/**
 * Калидҳои namespace-и `properties` (сарчашма: `../properties.ts`).
 *
 * Ҳолатҳо ва нақшҳо ЯК ба ЯК ба `PropertyLinkStatus`/`PropertyRole`-и
 * `backend/apps/portal/models_property.py` мувофиқанд. Ҳамон рӯйхат дар
 * `api-client/src/customerPortal/__tests__/contract.test.ts` бо худи Python
 * муқоиса мешавад — агар backend ҳолати нав илова кунад, он тест сурх
 * мешавад ва ҳамин ҷо низ бояд матни нав пайдо шавад.
 */
const PROPERTIES_KEYS = [
  "customerPortal.properties.title",
  "customerPortal.properties.subtitle",
  "customerPortal.properties.empty",
  "customerPortal.properties.error",
  "customerPortal.properties.open",
  "customerPortal.properties.field.project",
  "customerPortal.properties.field.building",
  "customerPortal.properties.field.address",
  "customerPortal.properties.field.floor",
  "customerPortal.properties.field.unit",
  "customerPortal.properties.field.rooms",
  "customerPortal.properties.field.totalArea",
  "customerPortal.properties.field.livingArea",
  "customerPortal.properties.field.finishing",
  "customerPortal.properties.field.role",
  "customerPortal.properties.field.share",
  "customerPortal.properties.field.status",
  "customerPortal.properties.field.startedAt",
  "customerPortal.properties.plan.title",
  "customerPortal.properties.plan.alt",
  "customerPortal.properties.plan.missing",
  "customerPortal.properties.detail.title",
  "customerPortal.properties.detail.error",
  "customerPortal.properties.section.contract",
  "customerPortal.properties.section.finance",
  "customerPortal.properties.section.progress",
  "customerPortal.properties.section.handover",
  "customerPortal.properties.section.pending",
  // 7 ҳолати `PropertyLinkStatus`
  "customerPortal.properties.status.reserved",
  "customerPortal.properties.status.contract_pending",
  "customerPortal.properties.status.contracted",
  "customerPortal.properties.status.active",
  "customerPortal.properties.status.handover_pending",
  "customerPortal.properties.status.handed_over",
  "customerPortal.properties.status.cancelled",
  // 4 нақши `PropertyRole`
  "customerPortal.properties.role.buyer",
  "customerPortal.properties.role.co_buyer",
  "customerPortal.properties.role.authorized_person",
  "customerPortal.properties.role.future_owner",
];

/** Калидҳои namespace-и `profile` (сарчашма: `../profile.ts`). */
const PROFILE_KEYS = [
  "customerPortal.profile.title",
  "customerPortal.profile.subtitle",
  "customerPortal.profile.customerNumber",
  "customerPortal.profile.name",
  "customerPortal.profile.properties",
  "customerPortal.profile.language",
  "customerPortal.profile.languageHint",
  "customerPortal.profile.notifications.title",
  "customerPortal.profile.notifications.hint",
  "customerPortal.profile.notifications.inApp",
  "customerPortal.profile.notifications.email",
  "customerPortal.profile.notifications.sms",
  "customerPortal.profile.save",
  "customerPortal.profile.saving",
  "customerPortal.profile.saved",
  "customerPortal.profile.error",
  "customerPortal.settings.title",
  "customerPortal.settings.subtitle",
];

/** Калидҳои namespace-и `auth` (сарчашма: `../auth.ts`). */
const AUTH_KEYS = [
  "customerPortal.auth.login.title",
  "customerPortal.auth.login.subtitle",
  "customerPortal.auth.login.identifier",
  "customerPortal.auth.login.identifierHint",
  "customerPortal.auth.login.password",
  "customerPortal.auth.login.submit",
  "customerPortal.auth.login.submitting",
  "customerPortal.auth.login.error.required",
  "customerPortal.auth.login.error.failed",
  "customerPortal.auth.activate.title",
  "customerPortal.auth.activate.subtitle",
  "customerPortal.auth.activate.password",
  "customerPortal.auth.activate.passwordConfirm",
  "customerPortal.auth.activate.submit",
  "customerPortal.auth.activate.submitting",
  "customerPortal.auth.activate.error.missingToken",
  "customerPortal.auth.activate.error.required",
  "customerPortal.auth.activate.error.mismatch",
  "customerPortal.auth.activate.error.failed",
  "customerPortal.auth.activate.success",
  "customerPortal.auth.session.restoring",
  "customerPortal.auth.session.expired",
  "customerPortal.auth.logout.action",
];

/** Ҳамаи калидҳои интизоршаванда (common + auth + properties + profile + errors). */
const ALL_EXPECTED_KEYS = [
  ...COMMON_KEYS,
  ...AUTH_KEYS,
  ...PROPERTIES_KEYS,
  ...PROFILE_KEYS,
  ...[...PORTAL_ERROR_CODES, ...SHARED_ERROR_CODES].map(
    (code) => `customerPortal.errors.${code}`
  ),
];

/** Кадом namespace кадом префиксро дорад — санҷиши «дар ҷои худ будан». */
const NAMESPACE_PREFIXES: Record<string, readonly string[]> = {
  common: ["customerPortal.common.", "customerPortal.nav.", "customerPortal.dashboard."],
  auth: ["customerPortal.auth."],
  properties: ["customerPortal.properties."],
  profile: ["customerPortal.profile.", "customerPortal.settings."],
  errors: ["customerPortal.errors."],
};

describe("customer portal dictionary parity", () => {
  it("has exactly 32 domain error codes", () => {
    expect(PORTAL_ERROR_CODES).toHaveLength(32);
    expect(new Set(PORTAL_ERROR_CODES).size).toBe(32);
  });

  it("defines every expected key in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of ALL_EXPECTED_KEYS) {
        if (customerPortalMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no key beyond the expected list", () => {
    const known = new Set(ALL_EXPECTED_KEYS);
    const unexpected: string[] = [];
    for (const locale of LOCALES) {
      for (const key of Object.keys(customerPortalMessages[locale])) {
        if (!known.has(key)) unexpected.push(`${locale}: ${key}`);
      }
    }
    expect(unexpected).toEqual([]);
  });

  it("keeps tg/ru/en key sets identical", () => {
    const tgKeys = Object.keys(customerPortalMessages.tg).sort();
    for (const locale of ["ru", "en"] as Locale[]) {
      expect(Object.keys(customerPortalMessages[locale]).sort()).toEqual(tgKeys);
    }
  });

  it("prefixes every key with customerPortal.", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of Object.keys(customerPortalMessages[locale])) {
        if (!key.startsWith("customerPortal.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("leaves no message empty in any locale", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(customerPortalMessages[locale])) {
        if (value.trim() === "") empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("keeps every key inside the namespace that owns it", () => {
    const owners = new Map(customerPortalNamespaces);
    const wrong: string[] = [];
    for (const [name, prefixes] of Object.entries(NAMESPACE_PREFIXES)) {
      const namespace = owners.get(name);
      if (namespace === undefined) {
        wrong.push(`namespace «${name}» нест`);
        continue;
      }
      for (const key of Object.keys(namespace.tg)) {
        if (!prefixes.some((prefix) => key.startsWith(prefix))) wrong.push(`${name}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("customer portal namespace merge", () => {
  it("throws on a duplicate key instead of silently overwriting", () => {
    const clashing: CustomerPortalNamespace = {
      tg: { "customerPortal.common.appName": "дубл" },
      ru: { "customerPortal.common.appName": "дубль" },
      en: { "customerPortal.common.appName": "dup" },
    };
    expect(() =>
      mergeCustomerPortalNamespaces([...customerPortalNamespaces, ["clash", clashing]], "tg")
    ).toThrow(/customerPortal\.common\.appName/);
  });
});

describe("customer portal error messages", () => {
  it("gives every code its own message in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of [...PORTAL_ERROR_CODES, ...SHARED_ERROR_CODES]) {
        if (customerPortalMessages[locale][`customerPortal.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("never reuses the unknown message for a known code", () => {
    const generic: string[] = [];
    for (const locale of LOCALES) {
      const unknown = customerPortalMessages[locale]["customerPortal.errors.unknown"];
      for (const code of PORTAL_ERROR_CODES) {
        if (customerPortalErrorMessage(locale, code) === unknown) generic.push(`${locale}: ${code}`);
      }
    }
    expect(generic).toEqual([]);
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(customerPortalErrorMessage("tg", "totally_unknown_code")).toBe(
      customerPortalMessages.tg["customerPortal.errors.unknown"]
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(customerPortalErrorMessage("ru", "totally_unknown_code", "backend text")).toBe(
      "backend text"
    );
  });
});

describe("customer portal wiring", () => {
  // Бе ин сатр `translate()` калиди хомро бармегардонд ва ҳар матни портал
  // ба корбар ҳамчун `customerPortal.nav.units` намоён мешуд — маҳз ҳамин
  // тавр `publicContent` ва `officeSettings` як бор берун монданд.
  it("registers customerPortal in DOMAIN_DICTIONARIES", () => {
    expect(DOMAIN_DICTIONARIES.map(([name]) => name)).toContain("customerPortal");
  });

  it("routes every portal key through translate()", () => {
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(customerPortalMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });
});
