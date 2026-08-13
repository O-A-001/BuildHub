// Ёварони render барои тестҳои компонентии консоли платформа.
//
// Ҳар экрани консол матни худро аз `useLocale()` ва ҳолати сессияро аз
// `usePlatformAuth()` мегирад, бинобар ин ҳар render бояд дар ҲАРДУ провайдер
// печонида шавад — маҳз ҳамон дарахте, ки `app/providers.tsx` дар маҳсулот
// месозад. Забон аз `localStorage` хонда мешавад (баъди hydration), пас тест
// низ ҳамон роҳро истифода мебарад.

import React from "react";
import { render, type RenderOptions, type RenderResult } from "@testing-library/react";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";
import type {
  PlatformAuditEvent,
  PlatformBillingSummary,
  PlatformCompanyDetail,
  PlatformCompanyRow,
  PlatformDashboard,
  PlatformInvoiceRow,
  PlatformMembership,
  PlatformPaymentRow,
  PlatformPlan,
  PlatformSubscriptionRow,
  SupportSession,
} from "@buildhub/types";
import { PlatformAuthProvider } from "../../../auth";
import { LocaleProvider, LOCALE_STORAGE_KEY } from "../../../locale";

export { LOCALE_STORAGE_KEY };

export interface RenderPlatformOptions extends Omit<RenderOptions, "wrapper"> {
  locale?: Locale;
}

/** Компонентро бо провайдерҳои воқеӣ ва забони додашуда render мекунад. */
export function renderPlatform(
  ui: React.ReactElement,
  options: RenderPlatformOptions = {}
): RenderResult {
  const { locale = DEFAULT_LOCALE, ...rest } = options;
  window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  return render(
    <LocaleProvider>
      <PlatformAuthProvider>{ui}</PlatformAuthProvider>
    </LocaleProvider>,
    rest
  );
}

export const FAKE_COMPANY_ID = "aaaaaaaa-1111-2222-3333-444444444444";
export const FAKE_USER_ID = "bbbbbbbb-1111-2222-3333-444444444444";
export const FAKE_SESSION_ID = "cccccccc-1111-2222-3333-444444444444";
export const FAKE_MEMBERSHIP_ID = "dddddddd-1111-2222-3333-444444444444";
export const FAKE_AUDIT_ID = "eeeeeeee-1111-2222-3333-444444444444";
export const FAKE_PLAN_ID = "11111111-aaaa-bbbb-cccc-222222222222";
export const FAKE_INVOICE_ID = "22222222-aaaa-bbbb-cccc-333333333333";
export const FAKE_PAYMENT_ID = "33333333-aaaa-bbbb-cccc-444444444444";
export const FAKE_SUBSCRIPTION_ID = "44444444-aaaa-bbbb-cccc-555555555555";

/**
 * Снапшоти dashboard.
 *
 * `mrr`/`arr` ҚАСДАН қиматҳои «нохуш»-и Decimal доранд: `41250.10` дар
 * `parseFloat` `41250.099999999999` мешавад ва `× 12` натиҷаи нодуруст
 * медиҳад. Агар саҳифа рӯзе рақамро ҳисоб кунад, тест фавран сурх мешавад.
 */
export function fakeDashboard(overrides: Partial<PlatformDashboard> = {}): PlatformDashboard {
  return {
    companies: { total: 128, active: 96, suspended: 7, pending: 12, archived: 13 },
    subscriptions: {
      total: 120,
      active: 84,
      trial: 18,
      past_due: 6,
      grace_period: 4,
      cancelled: 5,
      expired: 3,
    },
    mrr: "41250.10",
    arr: "495001.20",
    currency: "TJS",
    new_companies_30d: 9,
    active_users: 742,
    storage_bytes: 3_221_225_472,
    generated_at: "2026-08-12T09:30:00Z",
    ...overrides,
  };
}

export function fakeCompanyRow(overrides: Partial<PlatformCompanyRow> = {}): PlatformCompanyRow {
  return {
    id: FAKE_COMPANY_ID,
    name: "Сохтмони Наврӯз",
    slug: "navruz",
    status: "active",
    owner_id: FAKE_USER_ID,
    owner_email: "owner@navruz.tj",
    plan_code: "professional",
    subscription_status: "active",
    trial_ends_at: null,
    user_count: 24,
    project_count: 5,
    created_at: "2026-01-15T10:00:00Z",
    last_activity_at: "2026-08-11T14:20:00Z",
    ...overrides,
  };
}

export function fakeCompanyDetail(
  overrides: Partial<PlatformCompanyDetail> = {}
): PlatformCompanyDetail {
  return {
    overview: {
      id: FAKE_COMPANY_ID,
      name: "Сохтмони Наврӯз",
      legal_name: 'ҶДММ "Наврӯз"',
      slug: "navruz",
      status: "active",
      email: "info@navruz.tj",
      phone: "+992900000000",
      country: "TJ",
      base_currency: "TJS",
      timezone: "Asia/Dushanbe",
      created_at: "2026-01-15T10:00:00Z",
    },
    subscription: {
      plan_code: "professional",
      plan_name: "Professional",
      status: "active",
      starts_at: "2026-01-15T10:00:00Z",
      ends_at: null,
      trial_ends_at: null,
      cancel_at_period_end: false,
    },
    usage: { users: 24, projects: 5, units: 310, storage_bytes: 1_073_741_824 },
    users: [
      {
        id: FAKE_USER_ID,
        email: "owner@navruz.tj",
        status: "active",
        member_type: "employee",
        job_title: "Директор",
        joined_at: "2026-01-15T10:00:00Z",
      },
    ],
    security: {
      members_total: 24,
      mfa_enabled_users: 11,
      active_sessions: 6,
      suspension_history: [],
    },
    audit: [
      {
        action: "company.updated",
        severity: "info",
        actor_id: FAKE_USER_ID,
        entity_type: "company",
        occurred_at: "2026-08-10T08:00:00Z",
      },
    ],
    ...overrides,
  };
}

/**
 * Плани каталог.
 *
 * `limits` ҚАСДАН ҳар се ҳолатро дорад: рақами оддӣ (`users`), `null`
 * (`units` — БЕМАҲДУДИЯТ) ва калиди умуман набуда (`custom_domains`). Ҳар се
 * дар UI матни ҶУДО мегиранд ва тест маҳз ҳамин фарқро мебандад.
 *
 * Нархҳо сатрҳои «нохуш»-и `Decimal` мебошанд: `149.90` дар `parseFloat`
 * `149.90000000000001` мешавад ва ҳар табдили клиентӣ фавран дида мешавад.
 */
export function fakePlan(overrides: Partial<PlatformPlan> = {}): PlatformPlan {
  return {
    id: FAKE_PLAN_ID,
    code: "professional",
    name: "Professional",
    description: "Плани асосии ширкатҳои миёна",
    billing_period: "monthly",
    monthly_price: "149.90",
    annual_price: "1499.00",
    currency: "TJS",
    trial_days: 14,
    is_public: true,
    is_active: true,
    sort_order: 1,
    entitlements: { crm: true, construction: true, finance: false },
    limits: { users: 50, projects: 20, units: null, storage_bytes: 107374182400 },
    archived_at: null,
    is_archived: false,
    active_subscriptions: 0,
    created_at: "2026-01-10T08:00:00Z",
    updated_at: "2026-06-01T08:00:00Z",
    ...overrides,
  };
}

export function fakeSubscriptionRow(
  overrides: Partial<PlatformSubscriptionRow> = {}
): PlatformSubscriptionRow {
  return {
    id: FAKE_SUBSCRIPTION_ID,
    company_id: FAKE_COMPANY_ID,
    company_name: "Сохтмони Наврӯз",
    company_slug: "navruz",
    plan_code: "professional",
    plan_name: "Professional",
    billing_period: "monthly",
    // `past_due` ҚАСДАН: тест талаб мекунад, ки коди ХОМ дар DOM набошад.
    status: "past_due",
    is_trial: false,
    trial_ends_at: null,
    current_period_end: "2026-09-01T00:00:00Z",
    cancel_at_period_end: false,
    grace_until: "2026-09-08T00:00:00Z",
    mrr: "149.90",
    created_at: "2026-01-15T10:00:00Z",
    ...overrides,
  };
}

export function fakeInvoiceRow(overrides: Partial<PlatformInvoiceRow> = {}): PlatformInvoiceRow {
  return {
    id: FAKE_INVOICE_ID,
    number: "BINV-2026-000042",
    company_id: FAKE_COMPANY_ID,
    company_name: "Сохтмони Наврӯз",
    plan_code: "professional",
    period_start: "2026-08-01T00:00:00Z",
    period_end: "2026-09-01T00:00:00Z",
    subtotal: "149.90",
    discount: "0.00",
    tax: "26.98",
    total: "176.88",
    amount_paid: "0.00",
    amount_due: "176.88",
    currency: "TJS",
    // `void` ҚАСДАН: коди хом набояд дар DOM бошад.
    status: "void",
    issued_at: "2026-08-01T09:00:00Z",
    due_date: "2026-08-15",
    paid_at: null,
    created_at: "2026-08-01T09:00:00Z",
    ...overrides,
  };
}

export function fakePaymentRow(overrides: Partial<PlatformPaymentRow> = {}): PlatformPaymentRow {
  return {
    id: FAKE_PAYMENT_ID,
    company_id: FAKE_COMPANY_ID,
    company_name: "Сохтмони Наврӯз",
    invoice_id: FAKE_INVOICE_ID,
    invoice_number: "BINV-2026-000042",
    provider: "manual",
    // Дароз ва «шинос»: тест талаб мекунад, ки он ПУРРА дар DOM набошад.
    external_id: "pay_9f8e7d6c5b4a3210",
    amount: "176.88",
    currency: "TJS",
    // `succeeded` ҚАСДАН: коди хом набояд дар DOM бошад.
    status: "succeeded",
    received_at: "2026-08-05T12:30:00Z",
    reference: "TICKET-4821",
    failure_reason: "",
    created_at: "2026-08-05T12:30:00Z",
    ...overrides,
  };
}

export function fakeBillingSummary(
  overrides: Partial<PlatformBillingSummary> = {}
): PlatformBillingSummary {
  return {
    mrr: "41250.10",
    arr: "495001.20",
    currency: "TJS",
    active_subscriptions: 84,
    trials_ending: 5,
    trials_ending_window_days: 7,
    overdue_invoices: { count: 3, amount: "530.64" },
    paid_this_month: { count: 61, amount: "10788.36" },
    churn_count: 2,
    plan_distribution: [
      { plan_code: "professional", plan_name: "Professional", count: 40, mrr: "5996.00" },
    ],
    period_start: "2026-08-01T00:00:00Z",
    period_end: "2026-09-01T00:00:00Z",
    generated_at: "2026-08-12T09:30:00Z",
    ...overrides,
  };
}

export function fakeSupportSession(overrides: Partial<SupportSession> = {}): SupportSession {
  return {
    id: FAKE_SESSION_ID,
    actor_id: "ffffffff-1111-2222-3333-444444444444",
    target_user_id: FAKE_USER_ID,
    company_id: FAKE_COMPANY_ID,
    reason: "TICKET-4821",
    consent_ref: "mail-2026-08-11",
    read_only: true,
    expires_at: "2026-08-12T10:00:00Z",
    revoked_at: null,
    ended_reason: "",
    is_live: true,
    created_at: "2026-08-12T09:30:00Z",
    ...overrides,
  };
}

export function fakeMembership(
  overrides: Partial<PlatformMembership> = {}
): PlatformMembership {
  return {
    id: FAKE_MEMBERSHIP_ID,
    user_id: FAKE_USER_ID,
    user_email: "ops@buildhub.tj",
    role: "support",
    is_active: true,
    granted_by_id: null,
    granted_at: "2026-05-01T08:00:00Z",
    revoked_at: null,
    revoke_reason: "",
    note: "смена дастгирӣ",
    ...overrides,
  };
}

export function fakeAuditEvent(
  overrides: Partial<PlatformAuditEvent> = {}
): PlatformAuditEvent {
  return {
    id: FAKE_AUDIT_ID,
    action: "platform.company_suspended",
    category: "platform",
    severity: "warning",
    source: "platform",
    company_id: FAKE_COMPANY_ID,
    actor_id: FAKE_USER_ID,
    entity_type: "company",
    entity_id: FAKE_COMPANY_ID,
    entity_label: "Сохтмони Наврӯз",
    reason: "қарзи пардохт",
    metadata: {},
    occurred_at: "2026-08-11T12:00:00Z",
    ...overrides,
  };
}
