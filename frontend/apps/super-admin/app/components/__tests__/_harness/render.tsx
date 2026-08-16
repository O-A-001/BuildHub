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
  PlatformAnalytics,
  PlatformAttentionFeed,
  PlatformAuditEvent,
  PlatformBillingSummary,
  PlatformCompanyDetail,
  PlatformCompanyRow,
  PlatformDashboard,
  PlatformHealth,
  PlatformInvoiceRow,
  PlatformMembership,
  PlatformNotificationDeliveryRow,
  PlatformOperationsSummary,
  PlatformPaymentRow,
  PlatformPlan,
  PlatformSubscriptionRow,
  PlatformTaskFailureRow,
  PlatformWebhookDeliveryRow,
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
    // Phase 17: майдон ҳоло дар сатри рӯйхат ҲАСТ. Қимат «нохуш» аст
    // (1 ГБ + 512 МБ), то `formatBytes` реҷаи касрии худро нишон диҳад.
    storage_bytes: 1_610_612_736,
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
    // Версия ҚАСДАН на `1`: тест талаб мекунад, ки маҳз ҲАМИН рақам ба
    // `change-plan/` равад, на қимати пешфарзи хаёлии мизоҷ.
    row_version: 7,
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

// =============================================================================
// Fixture-ҳои Phase 17 — амалиёт ва аналитика
// =============================================================================

export const FAKE_TASK_FAILURE_ID = "55555555-aaaa-bbbb-cccc-666666666666";
export const FAKE_DELIVERY_ID = "66666666-aaaa-bbbb-cccc-777777777777";
export const FAKE_ATTEMPT_ID = "77777777-aaaa-bbbb-cccc-888888888888";
export const FAKE_ENDPOINT_ID = "88888888-aaaa-bbbb-cccc-999999999999";

/**
 * Ҷамъбасти саҳифаи «Амалиёт».
 *
 * Ҳамаи рақамҳо ҚАСДАН ҷудоянд (ҳеҷ ду майдон як қимат надоранд): агар
 * саҳифа рӯзе ду хонаро омехта мекард, тест фавран онро мебинад.
 */
export function fakeOperationsSummary(
  overrides: Partial<PlatformOperationsSummary> = {}
): PlatformOperationsSummary {
  return {
    window_hours: 24,
    webhook_endpoints_total: 31,
    webhook_endpoints_disabled: 4,
    webhook_endpoints_paused: 2,
    webhook_deliveries_total: 1408,
    webhook_deliveries_succeeded: 1355,
    webhook_deliveries_failed: 53,
    webhook_deliveries_exhausted: 17,
    notification_attempts_total: 902,
    notification_attempts_sent: 871,
    notification_attempts_failed: 19,
    notification_attempts_deferred: 12,
    task_failures_open: 6,
    task_failures_resolved: 41,
    api_keys_expiring_soon: 3,
    api_key_expiry_window_days: 14,
    generated_at: "2026-08-12T09:30:00Z",
    ...overrides,
  };
}

/**
 * Феҳристи «диққат талаб мекунад».
 *
 * `row_limit_per_code` ҚАСДАН `2` аст ва ду сатри ҳамон код дода мешавад —
 * маҳз ҳамин ҳолати БУРИШ мебошад ва тест огоҳии ошкорро талаб мекунад.
 */
export function fakeAttentionFeed(
  overrides: Partial<PlatformAttentionFeed> = {}
): PlatformAttentionFeed {
  return {
    items: [
      {
        code: "webhook_disabled_by_failures",
        severity: "critical",
        object_type: "WebhookEndpoint",
        object_id: FAKE_ENDPOINT_ID,
        object_label: "ERP-и муштарӣ",
        context: { consecutive_failures: 20 },
        company_id: FAKE_COMPANY_ID,
        company_name: "Сохтмони Наврӯз",
      },
      {
        code: "webhook_disabled_by_failures",
        severity: "critical",
        object_type: "WebhookEndpoint",
        object_id: "99999999-aaaa-bbbb-cccc-000000000000",
        object_label: "1C-и муштарӣ",
        context: { consecutive_failures: 22 },
        company_id: FAKE_COMPANY_ID,
        company_name: "Пойтахт Строй",
      },
    ],
    total: 2,
    by_severity: { critical: 2 },
    window_hours: 24,
    row_limit_per_code: 2,
    generated_at: "2026-08-12T09:30:00Z",
    ...overrides,
  };
}

export function fakeWebhookDeliveryRow(
  overrides: Partial<PlatformWebhookDeliveryRow> = {}
): PlatformWebhookDeliveryRow {
  return {
    id: FAKE_DELIVERY_ID,
    company_id: FAKE_COMPANY_ID,
    company_name: "Сохтмони Наврӯз",
    endpoint_id: FAKE_ENDPOINT_ID,
    // Номи ҶУДО аз fixture-и феҳристи диққат: ҳарду дар ЯК саҳифа render
    // мешаванд ва матни якхела ҷустуҷӯи тестро норӯшан мекард.
    endpoint_name: "Складина-и муштарӣ",
    event_code: "invoice.issued",
    // `exhausted` ҚАСДАН: коди хом набояд дар DOM бошад.
    status: "exhausted",
    attempt_count: 8,
    // `null` = «ҷавоб УМУМАН наомад» — ин аз «коди 0» ҶУДОСТ.
    response_status: null,
    error_message: "ConnectTimeout",
    duration_ms: 30000,
    next_attempt_at: null,
    completed_at: "2026-08-12T09:00:00Z",
    created_at: "2026-08-12T08:00:00Z",
    ...overrides,
  };
}

export function fakeNotificationDeliveryRow(
  overrides: Partial<PlatformNotificationDeliveryRow> = {}
): PlatformNotificationDeliveryRow {
  return {
    id: FAKE_ATTEMPT_ID,
    company_id: FAKE_COMPANY_ID,
    company_name: "Сохтмони Наврӯз",
    notification_id: "aaaabbbb-1111-2222-3333-444444444444",
    notification_type: "invoice_issued",
    recipient_id: FAKE_USER_ID,
    channel: "email",
    provider: "smtp",
    status: "failed",
    attempt: 3,
    error_code: "smtp_550",
    scheduled_for: null,
    sent_at: null,
    failed_at: "2026-08-12T08:30:00Z",
    created_at: "2026-08-12T08:29:00Z",
    ...overrides,
  };
}

export function fakeTaskFailureRow(
  overrides: Partial<PlatformTaskFailureRow> = {}
): PlatformTaskFailureRow {
  return {
    id: FAKE_TASK_FAILURE_ID,
    task_name: "apps.subscriptions.tasks.expire_trials",
    queue: "periodic",
    exception_class: "OperationalError",
    exception_message: "connection reset by peer",
    last_task_id: "3f2a91c4-0b8e-4a11-9e2d-7c6b5a4d3e2f",
    occurrences: 12,
    first_seen_at: "2026-08-10T02:00:00Z",
    last_seen_at: "2026-08-12T02:00:00Z",
    resolved_at: null,
    resolved_by_id: null,
    resolve_note: "",
    ...overrides,
  };
}

/**
 * Ҷавоби саломатӣ.
 *
 * ДУ доми ошкор дар як fixture: `storage.ok === true` бо `detail`-и
 * «ченкунии шабакавӣ иҷро нашуд», ва `celery_workers.worker_count === 0`.
 * Ҳарду бояд дар UI матни ОШКОР гиранд, на нишонаи сабз/сурхи содда.
 */
export function fakeHealth(overrides: Partial<PlatformHealth> = {}): PlatformHealth {
  return {
    status: "degraded",
    checks: {
      database: { ok: true, detail: "SELECT 1 иҷро шуд", latency_ms: 1.2 },
      cache: { ok: true, detail: "навишт-хонӣ иҷро шуд", latency_ms: 0.8 },
      broker: { ok: true, detail: "пайваст ба broker кушода шуд", latency_ms: 12.4 },
      storage: {
        ok: true,
        detail: "backend=local (ченкунии шабакавӣ иҷро нашуд)",
        latency_ms: 0.01,
      },
      celery_workers: {
        ok: false,
        detail: "0 worker ҷавоб дод",
        latency_ms: 2001.5,
        worker_count: 0,
        workers: [],
        timeout_seconds: 2,
      },
    },
    degraded: ["celery_workers"],
    checked_at: "2026-08-12T09:31:00Z",
    ...overrides,
  };
}

/**
 * Снапшоти аналитика.
 *
 * `trial_conversion.rate` ҚАСДАН `null` НЕСТ ин ҷо (`33.3`), то тести
 * «когортаи холӣ» онро ошкоро бо `overrides` иваз кунад — ду ҳолати
 * гуногун набояд аз як fixture ояд.
 */
export function fakeAnalytics(overrides: Partial<PlatformAnalytics> = {}): PlatformAnalytics {
  return {
    window_months: 12,
    companies_by_month: [
      { month: "2026-07", count: 4 },
      { month: "2026-08", count: 9 },
    ],
    subscriptions_by_month: [
      { month: "2026-07", count: 3 },
      { month: "2026-08", count: 7 },
    ],
    trial_conversion: {
      cohort: 18,
      converted: 6,
      rate: 33.3,
      window_months: 12,
      window_start: "2025-09-01T00:00:00Z",
    },
    active_subscriptions: 84,
    mrr: "41250.10",
    arr: "495001.20",
    currency: "TJS",
    churn_by_month: [
      { month: "2026-07", count: 1 },
      { month: "2026-08", count: 2 },
    ],
    plan_distribution: [
      { plan_code: "professional", plan_name: "Professional", count: 40, mrr: "5996.00" },
    ],
    overdue_invoices: 3,
    usage_distribution: [
      { metric: "users", companies: 96, total: 2304, average: 24 },
      { metric: "projects", companies: 96, total: 480, average: 5 },
    ],
    generated_at: "2026-08-12T09:30:00Z",
    ...overrides,
  };
}
