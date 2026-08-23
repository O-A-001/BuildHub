// Ёварони муштараки тестҳои САҲИФАҲОИ платформаи SaaS (Phase 11).
//
// Фарқи асосӣ аз `shared/__tests__/_support.ts`: он ҷо дарзи HTTP-и хаёлӣ
// сохта мешуд, зеро домени `saas` дар `packages/api-client` ҳанӯз набуд.
// Ҳоло домен ВУҶУД ДОРАД, бинобар ин ин ҷо худи ШАКЛИ ҶАВОБИ `client.saas.*`
// дубл карда мешавад — саҳифаҳо маҳз ҳамон методҳоро даъват мекунанд, ки
// `createSaasApi` месозад, ва методи фаромӯшшуда хатои возеҳ медиҳад.

import type { AuthState } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import type {
  ApiError,
  BillingCheckout,
  BillingCheckoutBody,
  BillingInvoice,
  BillingInvoiceDetail,
  BillingPayment,
  BillingPaymentDeclareBody,
  BillingProfile,
  CompanyProfile,
  EntitlementSnapshot,
  Membership,
  OnboardingState,
  OnboardingStep,
  Paginated,
  Plan,
  PlanFeatureCatalog,
  RoleSummary,
  SaasPlanChangePreview,
  SaasUsage,
  Subscription,
} from "@buildhub/types";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";

// =============================================================================
// 1. Хато
// =============================================================================

export function apiError(
  status: number,
  code: string,
  options: { message?: string; requestId?: string; details?: ApiError["details"] } = {}
): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: options.message ?? code,
    details: options.details ?? null,
    request_id: options.requestId ?? "req-test-1",
  });
}

export function paginated<T>(results: T[]): Paginated<T> {
  return { count: results.length, next: null, previous: null, results };
}

// =============================================================================
// 2. Фабрикаҳо — ҳамаи майдонҳо аз serializer-и ВОҚЕӢ
// =============================================================================

export function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "plan-professional",
    code: "professional",
    name: "Professional",
    description: "",
    billing_period: "monthly",
    // Садяки ғайрисифр ҚАСДАН: `parseFloat("1250.10")` онро гум мекунад.
    monthly_price: "1250.10",
    annual_price: "13500.00",
    currency: "TJS",
    trial_days: 14,
    sort_order: 1,
    entitlements: { crm: true, construction: true, finance: false },
    limits: { users: 50, projects: 10, units: 500, storage_bytes: 1024, custom_domains: 0 },
    ...overrides,
  };
}

export function makeFeatureCatalog(): PlanFeatureCatalog {
  return {
    features: [
      { code: "crm", name_key: "saas.features.crm.name", module: "crm", description_key: "saas.features.crm.description" },
    ],
    limits: [
      { code: "users", name_key: "saas.limits.users.name", unit: "count", counter_backed: false },
      { code: "projects", name_key: "saas.limits.projects.name", unit: "count", counter_backed: false },
      { code: "units", name_key: "saas.limits.units.name", unit: "count", counter_backed: false },
      { code: "storage_bytes", name_key: "saas.limits.storage_bytes.name", unit: "bytes", counter_backed: false },
      { code: "api_requests_month", name_key: "saas.limits.api_requests_month.name", unit: "count", counter_backed: true },
      { code: "custom_domains", name_key: "saas.limits.custom_domains.name", unit: "count", counter_backed: false },
    ],
  };
}

export function makeSubscription(overrides: Partial<Subscription> = {}): Subscription {
  const plan = makePlan();
  return {
    id: "sub-1",
    plan,
    plan_code: plan.code,
    previous_plan_code: "",
    status: "active",
    starts_at: "2026-01-01T00:00:00Z",
    ends_at: null,
    trial_ends_at: null,
    current_period_start: "2026-08-01T00:00:00Z",
    current_period_end: "2026-09-01T00:00:00Z",
    cancel_at_period_end: false,
    cancelled_at: null,
    grace_until: null,
    changed_at: null,
    entitlements: {},
    limits: {},
    effective_entitlements: { crm: true, construction: true, finance: false },
    effective_limits: { users: 50, projects: 10, units: 500, storage_bytes: 1024, api_requests_month: null, custom_domains: 0 },
    usage: { users: 8, projects: 3, units: 12, storage_bytes: 512, api_requests_month: 900, custom_domains: 0 },
    is_active: true,
    is_trial: false,
    trial_days_left: null,
    created_at: "2026-01-01T00:00:00Z",
    // --- Phase 11.10 ---
    // `row_version` бе ин ҷавоб дастрас набуд, вале `change-plan/` онро
    // ҲАТМӢ талаб мекунад (`expected_version`).
    row_version: 7,
    over_limit_since: null,
    over_limit_resources: [],
    ...overrides,
  };
}

export function makeSnapshot(overrides: Partial<EntitlementSnapshot> = {}): EntitlementSnapshot {
  return {
    plan_code: "professional",
    status: "active",
    is_active: true,
    features: { crm: true },
    limits: {
      users: 10,
      projects: 4,
      units: 0,
      storage_bytes: 1024,
      // `null` = БЕМАҲДУДИЯТ — ва он аз `0` («тамоман манъ») ҶУДОСТ.
      api_requests_month: null,
      custom_domains: 2,
    },
    usage: {
      users: 10, // маҳз 100%
      projects: 2,
      units: 0,
      storage_bytes: 512,
      api_requests_month: 12345,
      custom_domains: 1,
    },
    ...overrides,
  };
}

export function makeUsageOverview(overrides: Partial<SaasUsage> = {}): SaasUsage {
  return {
    plan_code: "professional",
    status: "active",
    is_active: true,
    over_limit_since: null,
    over_limit_resources: [],
    metrics: [
      // 10 аз 10 -> маҳз 100%; фоиз аз СЕРВЕР меояд.
      { resource: "users", unit: "count", current: 10, limit: 10, percent: 100, over_limit: false },
      // Ҳудуд НЕСТ -> `percent` низ `null`: фоизи бемаҳдудият маъно надорад.
      { resource: "api_requests_month", unit: "count", current: 12345, limit: null, percent: null, over_limit: false },
      { resource: "storage_bytes", unit: "bytes", current: 512, limit: 1024, percent: 50, over_limit: false },
    ],
    ...overrides,
  };
}

/**
 * Ҳисобномаи КУШОДА бо қарзи боқимонда — ҳолати марказии саҳифаи пардохт.
 *
 * Садяки ғайрисифр ҚАСДАН аст, ҳамон сабаби `makePlan`: агар ягон ҷои роҳи
 * пардохт `parseFloat` кунад, `1490.10` онро гум мекунад ва маблағи эъломия
 * аз ҳисобнома фарқ мебарояд.
 */
export function makeInvoice(overrides: Partial<BillingInvoice> = {}): BillingInvoice {
  return {
    id: "inv-1",
    number: "INV-2026-0001",
    plan_code: "professional",
    period_start: "2026-08-01",
    period_end: "2026-09-01",
    subtotal: "1490.10",
    discount: "0.00",
    tax: "0.00",
    total: "1490.10",
    amount_paid: "0.00",
    amount_due: "1490.10",
    currency: "TJS",
    status: "open",
    issued_at: "2026-08-01T00:00:00Z",
    due_date: "2026-08-15",
    paid_at: null,
    void_reason: "",
    created_at: "2026-08-01T00:00:00Z",
    ...overrides,
  };
}

/**
 * Ҷавоби `checkout` барои provider-и ДАСТӢ.
 *
 * `checkout_url: null` ҳолати ПЕШФАРЗ аст, на истисно: боҷи бонкӣ саҳифаи
 * пардохт надорад ва UI бояд маҳз ҳамин ҳолатро дуруст нишон диҳад.
 */
export function makeCheckout(overrides: Partial<BillingCheckout> = {}): BillingCheckout {
  return {
    provider: "manual",
    is_demo: false,
    checkout_url: null,
    instructions: "Боҷро ба ҳисоби 20402972... гузаронед.",
    reference: "INV-2026-0001",
    amount: "1490.10",
    currency: "TJS",
    return_url: null,
    ...overrides,
  };
}

/** Эъломияи пардохт — ҳамеша `pending` (ниг. `services_billing.declare_payment`). */
export function makeDeclaredPayment(overrides: Partial<BillingPayment> = {}): BillingPayment {
  return {
    id: "pay-1",
    invoice: "inv-1",
    invoice_number: "INV-2026-0001",
    provider: "manual",
    external_id: "claim:INV-2026-0001:БП-77",
    amount: "1490.10",
    currency: "TJS",
    status: "pending",
    received_at: null,
    reference: "БП-77",
    failure_reason: "",
    refunded_at: null,
    refund_reason: "",
    created_at: "2026-08-10T00:00:00Z",
    ...overrides,
  };
}

/**
 * Реквизитҳои ҳисоббаробаркунӣ — `BillingProfileSerializer`.
 *
 * ЯК сатр ба ҳар ширкат ва он аз `Company` ҚАСДАН ҷудост: суроғаи ҳисобнома
 * метавонад аз суроғаи офис фарқ кунад ва ҳуҷҷат метавонад ба почтаи муҳосиб
 * равад, на ба почтаи соҳиб (ниг. `models_billing.BillingProfile`).
 */
export function makeBillingProfile(overrides: Partial<BillingProfile> = {}): BillingProfile {
  return {
    id: "bprof-1",
    legal_name: "ҶДММ BuildHub QA",
    billing_email: "billing@qa.buildhub.local",
    address: "х. Рӯдакӣ 12",
    city: "Душанбе",
    country: "TJ",
    // Реквизити ҳисобнома ҳуҷҷати молиявист ва `PUT` `expected_version`-ро
    // ҲАТМӢ талаб мекунад (§32) — пас нусхаи санҷишӣ низ версия дорад.
    row_version: 1,
    tax_id: "010012345",
    currency: "TJS",
    notes: "",
    created_at: "2026-08-01T00:00:00Z",
    updated_at: "2026-08-01T00:00:00Z",
    ...overrides,
  };
}

export function makeOnboardingStep(overrides: Partial<OnboardingStep> = {}): OnboardingStep {
  const code = overrides.code ?? "company_profile";
  return {
    code,
    title_key: `onboarding.steps.${code}.title`,
    description_key: `onboarding.steps.${code}.description`,
    order: 1,
    required: true,
    status: "pending",
    satisfied: false,
    ...overrides,
  };
}

export function makeOnboardingState(overrides: Partial<OnboardingState> = {}): OnboardingState {
  return {
    status: "in_progress",
    current_step: "company_profile",
    completed_count: 2,
    total: 8,
    progress_percent: 25,
    started_at: "2026-08-01T00:00:00Z",
    completed_at: null,
    steps: [
      makeOnboardingStep({ code: "company_profile", order: 1, status: "completed", satisfied: true }),
      makeOnboardingStep({ code: "branding", order: 2, status: "completed", satisfied: true }),
      makeOnboardingStep({ code: "regional", order: 3, satisfied: true }),
      makeOnboardingStep({ code: "invite_team", order: 4, satisfied: false }),
      makeOnboardingStep({ code: "first_project", order: 5, satisfied: false }),
      makeOnboardingStep({ code: "modules", order: 6, satisfied: true }),
      makeOnboardingStep({ code: "website", order: 7, required: false, satisfied: false }),
      makeOnboardingStep({ code: "finish", order: 8, satisfied: false }),
    ],
    ...overrides,
  };
}

export function makeCompany(overrides: Partial<CompanyProfile> = {}): CompanyProfile {
  return {
    id: "company-1",
    name: "Сохтмон",
    legal_name: "ҶДММ Сохтмон",
    slug: "sokhtmon",
    status: "active",
    default_language: "tg",
    timezone: "Asia/Dushanbe",
    base_currency: "TJS",
    registration_number: "",
    tax_number: "",
    phone: "",
    email: "",
    website: "",
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function makeMember(overrides: Partial<Membership> = {}): Membership {
  return {
    id: "mem-1",
    user: { id: "user-1", email: "owner@example.com", full_name: "Соҳиб" },
    branch: null,
    status: "active",
    job_title: "",
    roles: ["owner"],
    joined_at: "2026-01-01T00:00:00Z",
    suspended_at: null,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function makeRole(overrides: Partial<RoleSummary> = {}): RoleSummary {
  return {
    id: "role-1",
    code: "manager",
    name: "Менеҷер",
    description: "",
    is_system: true,
    is_custom: false,
    is_active: true,
    company: null,
    permissions: [],
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

// =============================================================================
// 3. `AuthState` бо домени `saas`
// =============================================================================

/** Танҳо ҳамон қисми `client.saas`, ки саҳифаҳо даъват мекунанд. */
export interface SaasClientStub {
  plans?: { list?: () => Promise<Plan[]>; features?: () => Promise<PlanFeatureCatalog> };
  signup?: {
    signup?: (body: unknown, key: string) => Promise<unknown>;
    verifyEmail?: (body: unknown) => Promise<unknown>;
    resendVerification?: (body?: unknown) => Promise<unknown>;
  };
  onboarding?: {
    state?: () => Promise<OnboardingState>;
    completeStep?: (code: string) => Promise<OnboardingState>;
    skipStep?: (code: string) => Promise<OnboardingState>;
    finish?: () => Promise<OnboardingState>;
  };
  subscription?: {
    current?: () => Promise<Subscription>;
    entitlements?: () => Promise<EntitlementSnapshot>;
    planChangePreview?: (planCode: string) => Promise<SaasPlanChangePreview>;
    changePlan?: (body: unknown, key?: string) => Promise<Subscription>;
    cancel?: (body?: unknown) => Promise<Subscription>;
    reactivate?: () => Promise<Subscription>;
  };
  billing?: {
    profile?: () => Promise<unknown>;
    updateProfile?: (body: unknown) => Promise<unknown>;
    invoices?: (params?: unknown) => Promise<Paginated<BillingInvoice>>;
    invoice?: (id: string) => Promise<BillingInvoiceDetail>;
    payments?: (params?: unknown) => Promise<Paginated<unknown>>;
    providers?: () => Promise<unknown[]>;
    /** Ду ЯГОНА сарҳади пули муштарӣ — ниг. `api-client/src/saas/billing.ts`. */
    checkout?: (id: string, body?: BillingCheckoutBody) => Promise<BillingCheckout>;
    declarePayment?: (
      id: string,
      body: BillingPaymentDeclareBody,
      idempotencyKey: string
    ) => Promise<BillingPayment>;
  };
  usage?: { overview?: () => Promise<SaasUsage> };
  company?: {
    current?: () => Promise<CompanyProfile>;
    update?: (body: unknown) => Promise<CompanyProfile>;
  };
  members?: {
    list?: (params?: unknown) => Promise<Paginated<Membership>>;
    roles?: (params?: unknown) => Promise<Paginated<RoleSummary>>;
    suspend?: (id: string) => Promise<Membership>;
    activate?: (id: string) => Promise<Membership>;
    revoke?: (id: string) => Promise<Membership>;
    assignRoles?: (id: string, body: unknown) => Promise<Membership>;
    invite?: (body: unknown) => Promise<unknown>;
  };
}

export interface SaasAuthOptions {
  permissions?: readonly string[];
  saas?: SaasClientStub;
  userId?: string;
  email?: string;
  selectCompany?: (id: string) => Promise<void>;
}

/**
 * `AuthState` бо `client.saas`-и дубл.
 *
 * `me` ҳамеша пур карда мешавад: саҳифаи аъзоён корбари ҶОРИРО бо
 * `me.user.id` мешиносад ва бе он ҳимояи «худро owner накун» санҷида
 * намешуд.
 */
export function makeSaasAuth(options: SaasAuthOptions = {}): AuthState {
  const { permissions = [], saas = {}, userId = "user-1", email = "owner@example.com" } = options;
  const base = makeAuthState({ permissions });
  return {
    ...base,
    me: {
      user: {
        id: userId,
        email,
        phone: "",
        first_name: "",
        last_name: "",
        full_name: "Соҳиб",
        preferred_language: "tg",
        timezone: "Asia/Dushanbe",
        is_active: true,
      },
      current_company_id: "company-1",
      permissions: [...permissions],
      companies: [],
    },
    adoptSession: () => {},
    selectCompany: options.selectCompany ?? (async () => undefined),
    client: { saas } as unknown as AuthState["client"],
  };
}
