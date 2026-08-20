// ТЕСТИ ҚАРОРДОД: типҳо, роҳҳо ва enum-ҳои ПЛАТФОРМАИ SaaS бо BACKEND як хел
// мебошанд (Phase 11).
//
// Ҳамон услуби `executive/__tests__/contract.test.ts`: ҳар рӯйхат ЛИТЕРАЛИ
// МУСТАҚИЛ аст ва ду бор муқоиса мешавад —
//   1. литерал == майдонҳои serializer-и ВОҚЕИИ Python (backend drift);
//   2. литерал == калидҳои интерфейси TypeScript (frontend drift).
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро, бе Python).
//
// *** ГЕЙТИ ХОСИ ИН ДОМЕН: ЧОР РЕША, НА ЯК ***
// Phase 11 дар `urls_v1.py` ягон префикси ягона надорад: `signup/`,
// `onboarding/` ва ду блоки бе префикс (`apps.subscriptions`,
// `apps.companies`). Аз ин рӯ блоки «роҳҳо»-и поён ҳар решаро ҶУДО бо файли
// `urls*.py`-и худаш муқоиса мекунад — маҳз ҳамин ҷо доми «роҳи зебо, вале
// 404» зиндагӣ мекард.

import { describe, expect, it } from "vitest";

import {
  actionSegments,
  clientFile,
  commonApiFile,
  companiesFile,
  declaredPaths,
  interfaceKeys,
  membershipsFile,
  modelSerializerFields,
  nestedRouterPrefixes,
  onboardingStepDefinitions,
  permissionsFile,
  pythonClassConstantMap,
  pythonCodeValues,
  pythonModuleConstants,
  pythonTuple,
  registryFeatureCodes,
  registryLimitCodes,
  routerPrefixes,
  serializerFields,
  subscriptionsFile,
  textChoices,
  tsConstArray,
  typesFile,
  withoutPythonComments,
} from "./backendSource";

// =============================================================================
// Манбаъҳо
// =============================================================================

/**
 * `Membership` дар файли МУШТАРАКИ `types/src/index.ts` зиндагӣ мекунад, на
 * дар `types/src/saas/` — вай аз Phase 1 меояд ва даҳҳо истеъмолкунанда
 * дорад. Вале ЯГОНА саҳифае, ки ҳамаи майдонҳои онро мехонад,
 * `/settings/company/members` аст, бинобар ин муқоисаи қарордод маҳз ин ҷост.
 */
const SHARED_TYPES = typesFile("../index.ts");

const TYPE_FILES = [
  "common.ts",
  "plan.ts",
  "subscription.ts",
  "billing.ts",
  "signup.ts",
  "onboarding.ts",
  "company.ts",
] as const;
const ALL_TYPES = [...TYPE_FILES.map((name) => typesFile(name)), SHARED_TYPES].join("\n");

const CLIENT_FILES = [
  "http.ts",
  "plans.ts",
  "signup.ts",
  "onboarding.ts",
  "subscription.ts",
  "usage.ts",
  "billing.ts",
  "company.ts",
  "index.ts",
] as const;
const ALL_CLIENT = CLIENT_FILES.map((name) => clientFile(name)).join("\n");

// --- Python ---
const SUB_MODELS = subscriptionsFile("models.py");
const SUB_SERIALIZERS = withoutPythonComments(subscriptionsFile("serializers.py"));
const SUB_URLS = subscriptionsFile("urls.py");
const BILLING_MODELS = subscriptionsFile("models_billing.py");
const BILLING_SERIALIZERS = withoutPythonComments(subscriptionsFile("serializers_billing.py"));
/** Аналитикаи ШИРКАТ (11.32) — `usage/history/` ва `billing/summary/`. */
const ANALYTICS_SERIALIZERS = withoutPythonComments(subscriptionsFile("serializers_analytics.py"));
const ANALYTICS_SERVICES = subscriptionsFile("services_analytics.py");
const BILLING_VIEWS = subscriptionsFile("views_billing.py");
const LIFECYCLE_VIEWS = subscriptionsFile("views_subscription.py");
const FEATURE_REGISTRY = subscriptionsFile("feature_registry.py");
const LIMIT_REGISTRY = subscriptionsFile("limit_registry.py");
const SEED_PLANS = subscriptionsFile("management/commands/seed_plans.py");

const SIGNUP_SERIALIZERS = withoutPythonComments(companiesFile("serializers_signup.py"));
const SIGNUP_URLS = companiesFile("urls_signup.py");
const ONBOARDING_SERIALIZERS = withoutPythonComments(companiesFile("serializers_onboarding.py"));
const ONBOARDING_URLS = companiesFile("urls_onboarding.py");
const ONBOARDING_STEPS = companiesFile("onboarding_steps.py");
const COMPANY_SERIALIZERS = withoutPythonComments(companiesFile("serializers.py"));
const COMPANY_URLS = companiesFile("urls.py");

const MEMBERSHIP_MODELS = membershipsFile("models.py");
const MEMBERSHIP_SERIALIZERS = withoutPythonComments(membershipsFile("serializers.py"));
const MEMBERSHIP_URLS = membershipsFile("urls.py");

const ROLE_SERIALIZERS = withoutPythonComments(permissionsFile("serializers.py"));
const PERMISSION_URLS = permissionsFile("urls.py");

const URLS_V1 = commonApiFile("urls_v1.py");
const ERRORS = commonApiFile("errors.py");

// =============================================================================
// 1. Роҳҳо
// =============================================================================
//
// `SAAS_ROOT` қасдан САТРИ ХОЛӢ аст ва ҳар реша сатри пурраи худро дорад
// (ниг. `saas/http.ts`). Ин ҷо ҳар реша бо файли `urls*.py`-и мувофиқ
// муқоиса мешавад.

/** Роҳи мизоҷ -> шакли муқоисашаванда: `${code}` -> `*`, реша бурида мешавад. */
function relative(path: string, root: string): string {
  const inner = path.startsWith(root) ? path.slice(root.length) : path;
  return inner.replace(/\$\{[^}]+\}/g, "*");
}

/** Роҳи Django -> ҳамон шакл: `<slug:code>` -> `*`. */
function djangoPath(path: string): string {
  return path.replace(/<[^>]+>/g, "*");
}

/**
 * Манбаи TypeScript БЕ шарҳҳо.
 *
 * *** ЧАРО ИН ЛОЗИМ АСТ ***
 * Санҷишҳои «ин калима дар код НЕСТ» (`parseFloat`, `randomUUID`,
 * `subscriptions/usage/`) айнан ҳамон калимаҳоро дар шарҳҳои ТАВЗЕҲӢ мебинанд
 * — ва маҳз он шарҳҳо мегӯянд, ки ЧАРО ин калима набояд бошад. Бе буридани
 * шарҳ тест ҳуҷҷати худро ҷазо медод ва муаллифро ба нест кардани беҳтарин
 * эзоҳ маҷбур мекард.
 */
function codeOnly(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("//") && !line.trimStart().startsWith("*"))
    .join("\n");
}

describe("saas · роҳҳо бо `urls*.py` мувофиқанд", () => {
  it("решаҳои `http.ts` ҳамон префиксҳои `urls_v1.py`-ро доранд", () => {
    const declared = declaredPaths(URLS_V1);
    expect(declared).toContain("signup/");
    expect(declared).toContain("onboarding/");

    const http = clientFile("http.ts");
    // `SAAS_ROOT` холист — вагарна ҳар роҳ префикси ихтироъшуда мегирифт ва
    // 404 медод (`urls_v1.py` ҳеҷ `saas/` надорад).
    expect(http).toContain('export const SAAS_ROOT = ""');
    expect(http).toContain("`${SAAS_ROOT}/signup/`");
    expect(http).toContain("`${SAAS_ROOT}/onboarding/`");
  });

  it("`apps/subscriptions/urls.py` МАҲЗ ҳамин роҳҳоро эълон мекунад", () => {
    // Рӯйхати ПУРРА, на `toContain` — ва он аллакай ДУ бор кор кард:
    //   * нусхаи аввал ЧОР роҳро талаб мекард ва мавҷи биллингро гирифт
    //     (`change-plan/`, `billing/…`, `usage/`);
    //   * нусхаи дуюм мавҷи аналитикаро гирифт (`billing/summary/`,
    //     `usage/history/` — Phase 11.32).
    // Ҳар ду бор ислоҳ ЯК хел буд: роҳро ба мизоҷ ВАСЛ кун, баъд рӯйхатро
    // навсозӣ кун. Заиф кардани тест то «зермаҷмӯа» маънои онро медошт, ки
    // роҳи нави фаромӯшшуда дигар ҳеҷ гоҳ дида намешавад.
    expect(declaredPaths(SUB_URLS).map(djangoPath)).toEqual([
      "plans/features/",
      "plans/",
      "billing/webhooks/*/",
      "billing/summary/",
      "billing/profile/",
      "subscriptions/current/",
      "subscriptions/entitlements/",
      "subscriptions/plan-change-preview/",
      "subscriptions/change-plan/",
      "subscriptions/cancel/",
      "subscriptions/reactivate/",
      "usage/history/",
      "usage/",
      "",
    ]);
    // Ду router-и биллинг.
    expect(nestedRouterPrefixes(SUB_URLS)).toEqual(["billing/invoices", "billing/payments"]);
  });

  it("ҳар роҳи аналитикаи 11.32 ба мизоҷ ВАСЛ шудааст", () => {
    // Ду роҳи охирини мавҷ: бе ин санҷиш онҳо метавонистанд дар рӯйхати
    // боло «эътироф» шаванд, вале дар `api-client` ҳеҷ метод надошта бошанд
    // — яъне тест сабз мешуд ва UI ҳамоно ба онҳо расида наметавонист.
    expect(clientFile("billing.ts")).toContain("`${SAAS_BILLING_ROOT}summary/`");
    expect(clientFile("http.ts")).toContain(
      "SAAS_USAGE_HISTORY_ROOT = `${SAAS_USAGE_ROOT}history/`"
    );
    expect(clientFile("usage.ts")).toContain("http.get<SaasUsageHistory>(SAAS_USAGE_HISTORY_ROOT");
    // Ҳарду дар `createSaasApi` дастрасанд (гурӯҳи `billing` ва `usage`).
    expect(clientFile("billing.ts")).toContain("summary: ()");
    expect(clientFile("usage.ts")).toContain("history: (");
  });

  it("роҳҳои биллинг ва давраи ҳаёт ҳамон сатрҳоянд", () => {
    const billing = clientFile("billing.ts");
    expect(billing).toContain("`${SAAS_BILLING_ROOT}profile/`");
    expect(billing).toContain("`${SAAS_BILLING_ROOT}invoices/`");
    expect(billing).toContain("`${SAAS_BILLING_ROOT}invoices/${id}/`");
    expect(billing).toContain("`${SAAS_BILLING_ROOT}invoices/${id}/download/`");
    expect(billing).toContain("`${SAAS_BILLING_ROOT}payments/`");
    expect(billing).toContain("`${SAAS_BILLING_ROOT}payments/providers/`");
    // *** ДУ ЯГОНА САРҲАДИ ПУЛИ МУШТАРӢ (P0-1) ***
    // Ин ду сатр аз ҳама муҳиманд ва сабаби ошкор доранд: `checkout` ва
    // `declare-payment` дар backend аз аввал кор мекарданд, вале дар тамоми
    // frontend ҳатто як ишора ба онҳо набуд — яъне муштарӣ ҳисобномаи
    // худро пардохт карда НАМЕТАВОНИСТ. `actionSegments`-и поён
    // `arrayContaining` аст ва танҳо ҳамин ду сатр набудани методро мегирад.
    expect(billing).toContain("`${SAAS_BILLING_ROOT}invoices/${id}/checkout/`");
    expect(billing).toContain("`${SAAS_BILLING_ROOT}invoices/${id}/declare-payment/`");
    // Калиди идемпотентӣ ҳатмист: view `@idempotent(scope="billing_declare_payment")`
    // дорад ва бе он такрори шабакавӣ ду эъломияи ҳамон боҷ месохт.
    expect(billing).toContain("declarePayment: (id: UUID, body: BillingPaymentDeclareBody");
    // Чор `@action`-и ВОҚЕИИ backend дар `BillingInvoiceViewSet`.
    expect(actionSegments(BILLING_VIEWS)).toEqual(
      expect.arrayContaining(["download", "providers", "checkout", "declare-payment"])
    );

    const subscription = clientFile("subscription.ts");
    expect(subscription).toContain("`${SAAS_SUBSCRIPTIONS_ROOT}plan-change-preview/`");
    expect(subscription).toContain("`${SAAS_SUBSCRIPTIONS_ROOT}change-plan/`");
    expect(subscription).toContain("`${SAAS_SUBSCRIPTIONS_ROOT}cancel/`");
    expect(subscription).toContain("`${SAAS_SUBSCRIPTIONS_ROOT}reactivate/`");
  });

  it("`usage/` дар решаи БОЛО аст, на дар `subscriptions/`", () => {
    // Доми ошкор: «мантиқан он бояд дар паҳлӯи `current/` бошад» ҳар
    // дархостро 404 мекард.
    expect(declaredPaths(SUB_URLS)).toContain("usage/");
    expect(declaredPaths(SUB_URLS)).not.toContain("subscriptions/usage/");
    expect(clientFile("http.ts")).toContain("`${SAAS_ROOT}/usage/`");
  });

  it("`billing/profile/` ТАНҲО `PUT` дорад, на `PATCH`", () => {
    expect(BILLING_VIEWS).toContain("def put(self, request):");
    expect(BILLING_VIEWS).not.toContain("def patch(self, request):");
    expect(clientFile("billing.ts")).toContain("http.put<BillingProfile>");
  });

  it("роҳҳои каталог ва обуна ҳамон сатрҳоянд", () => {
    const plans = clientFile("plans.ts");
    const subscription = clientFile("subscription.ts");

    expect(plans).toContain("`${SAAS_PLANS_ROOT}features/`");
    expect(plans).toContain("http.getPublic<PlanCatalog>(SAAS_PLANS_ROOT)");
    expect(subscription).toContain("`${SAAS_SUBSCRIPTIONS_ROOT}current/`");
    expect(subscription).toContain("`${SAAS_SUBSCRIPTIONS_ROOT}entitlements/`");
  });

  it("роҳҳои бақайдгирӣ ба `urls_signup.py` мувофиқанд", () => {
    const declared = declaredPaths(SIGNUP_URLS).map(djangoPath);
    expect(declared).toEqual(["", "verify-email/", "resend-verification/"]);

    const signup = clientFile("signup.ts");
    const used = Array.from(signup.matchAll(/SAAS_SIGNUP_ROOT\}([^`]*)`/g)).map(
      (match) => match[1] ?? ""
    );
    // `signup` худи решаро бе дум истифода мебарад (`""`).
    expect([...used, ""].sort()).toEqual([...declared].sort());
    expect(signup).toContain("http.postPublic<SignupResponse>(SAAS_SIGNUP_ROOT");
  });

  it("роҳҳои онбординг ба `urls_onboarding.py` мувофиқанд", () => {
    const declared = declaredPaths(ONBOARDING_URLS).map(djangoPath);
    expect(declared).toEqual(["", "finish/", "steps/*/complete/", "steps/*/skip/"]);

    const onboarding = clientFile("onboarding.ts");
    const used = Array.from(onboarding.matchAll(/SAAS_ONBOARDING_ROOT\}([^`]*)`/g))
      .map((match) => relative(match[1] ?? "", ""))
      .sort();
    expect([...used, ""].sort()).toEqual([...declared].sort());
  });

  it("роҳҳои танзимоти ширкат ба захираҳои кӯҳна мувофиқанд", () => {
    // `companies/current/` — `apps/companies/urls.py`.
    expect(declaredPaths(COMPANY_URLS)).toContain("companies/current/");
    expect(clientFile("company.ts")).toContain("`${SAAS_COMPANY_ROOT}current/`");

    // `invitations/` — `apps/memberships/urls.py`; `memberships` — router.
    expect(declaredPaths(MEMBERSHIP_URLS)).toContain("invitations/");
    expect(routerPrefixes(MEMBERSHIP_URLS)).toContain("memberships");

    // `roles` — router-и `apps/permissions/urls.py`.
    expect(routerPrefixes(PERMISSION_URLS)).toContain("roles");

    const http = clientFile("http.ts");
    expect(http).toContain("`${SAAS_ROOT}/companies/`");
    expect(http).toContain("`${SAAS_ROOT}/memberships/`");
    expect(http).toContain("`${SAAS_ROOT}/invitations/`");
    expect(http).toContain("`${SAAS_ROOT}/roles/`");
  });

  it("чор амали узвият ҳамон номи `@action`-и backend-ро доранд", () => {
    const views = membershipsFile("views.py");
    for (const name of ["suspend", "activate", "revoke", "roles"]) {
      expect(views).toContain(`def ${name}(self, request, pk=None):`);
      expect(clientFile("company.ts")).toContain(`${name}/\``);
    }
  });

  it("ҳар роҳи мизоҷ бо `/` тамом мешавад (`APPEND_SLASH`)", () => {
    const bad = Array.from(ALL_CLIENT.matchAll(/`\$\{SAAS_[A-Z_]+\}([^`]*)`/g))
      .map((match) => match[0])
      .filter((literal) => !literal.endsWith("/`"));
    expect(bad).toEqual([]);
  });
});

// =============================================================================
// 2. Enum-ҳо ва реестрҳо
// =============================================================================

describe("saas · enum-ҳо бо Python як хеланд", () => {
  it("`SAAS_USAGE_WINDOWS` == калидҳои `USAGE_WINDOWS`-и Python", () => {
    // Реестри тиреза дар КОД аст (ҳарду тараф). Сатри озоди мизоҷ
    // `usage_window_invalid` (422) мегирифт — яъне дархости кафолатан нодуруст.
    const anchor = ANALYTICS_SERVICES.indexOf("USAGE_WINDOWS: dict[str, int] = {");
    expect(anchor).toBeGreaterThan(-1);
    const body = ANALYTICS_SERVICES.slice(anchor, ANALYTICS_SERVICES.indexOf("\n}", anchor));
    const python = Array.from(body.matchAll(/"([0-9a-z]+)":/g)).map((match) => match[1] ?? "");
    expect(python).toEqual(["30d", "90d", "12m"]);
    expect(tsConstArray(typesFile("billing.ts"), "SAAS_USAGE_WINDOWS")).toEqual(python);
  });

  it("ҳафт ҳолати обуна", () => {
    const python = textChoices(SUB_MODELS, "Subscription.Status");
    expect(python).toEqual([
      "trial",
      "active",
      "past_due",
      "grace_period",
      "suspended",
      "cancelled",
      "expired",
    ]);
    expect(tsConstArray(typesFile("common.ts"), "SUBSCRIPTION_STATUSES")).toEqual(python);
  });

  it("ҳолатҳои «зинда» ба `LIVE_STATUSES` мувофиқанд", () => {
    // `LIVE_STATUSES = (Status.TRIAL, Status.ACTIVE, Status.GRACE_PERIOD)` —
    // истинод аст, на сатр, бинобар ин номҳо аз матн гирифта мешаванд.
    const anchor = SUB_MODELS.indexOf("LIVE_STATUSES = (");
    expect(anchor).toBeGreaterThan(-1);
    const body = SUB_MODELS.slice(anchor, SUB_MODELS.indexOf(")", anchor));
    const names = Array.from(body.matchAll(/Status\.([A-Z_]+)/g)).map((m) => m[1] ?? "");
    const lookup: Record<string, string> = {
      TRIAL: "trial",
      ACTIVE: "active",
      GRACE_PERIOD: "grace_period",
    };
    expect(names.map((name) => lookup[name])).toEqual(
      tsConstArray(typesFile("common.ts"), "SUBSCRIPTION_LIVE_STATUSES")
    );
  });

  it("ду давраи ҳисоб", () => {
    const python = textChoices(SUB_MODELS, "BillingPeriod");
    expect(python).toEqual(["monthly", "annual"]);
    expect(tsConstArray(typesFile("common.ts"), "BILLING_PERIODS")).toEqual(python);
  });

  it("14 коди имконият бо тартиби `FEATURE_REGISTRY`", () => {
    const lookup = pythonClassConstantMap(FEATURE_REGISTRY, "Feature");
    const python = registryFeatureCodes(FEATURE_REGISTRY, lookup);
    expect(python).toHaveLength(14);
    expect(tsConstArray(typesFile("common.ts"), "FEATURE_CODES")).toEqual(python);
  });

  it("шаш коди ҳудуд бо тартиби `LIMIT_REGISTRY`", () => {
    const lookup = pythonClassConstantMap(LIMIT_REGISTRY, "Limit");
    const python = registryLimitCodes(LIMIT_REGISTRY, lookup);
    expect(python).toHaveLength(6);
    expect(tsConstArray(typesFile("common.ts"), "LIMIT_CODES")).toEqual(python);
  });

  it("воҳидҳои ҳудуд танҳо `count`/`bytes`-анд", () => {
    const units = new Set(
      Array.from(LIMIT_REGISTRY.matchAll(/unit="([a-z_]+)"/g)).map((m) => m[1] ?? "")
    );
    expect([...units].sort()).toEqual(tsConstArray(typesFile("common.ts"), "LIMIT_UNITS").sort());
  });

  it("панҷ коди плани каталог", () => {
    const python = pythonCodeValues(SEED_PLANS, "PLAN_DEFINITIONS", "class Command");
    expect(python).toEqual(["trial", "starter", "professional", "business", "enterprise"]);
    expect(tsConstArray(typesFile("common.ts"), "PLAN_CODES")).toEqual(python);
  });

  it("ҳашт қадами онбординг бо тартиб ва байрақи `required`", () => {
    const constants = pythonModuleConstants(ONBOARDING_STEPS);
    const python = onboardingStepDefinitions(ONBOARDING_STEPS, constants);

    expect(python.map((step) => step.code)).toEqual(
      tsConstArray(typesFile("onboarding.ts"), "ONBOARDING_STEP_CODES")
    );
    // Танҳо `website` ғайриҳатмист — ҳамон қарори маҳсулот.
    expect(python.filter((step) => !step.required).map((step) => step.code)).toEqual([
      "website",
    ]);
    // `finish` дар рӯйхати «ҳатмиҳо» НЕСТ: шарти он даврӣ мешуд.
    expect(
      python
        .filter((step) => step.required && step.code !== "finish")
        .map((step) => step.code)
    ).toEqual(tsConstArray(typesFile("onboarding.ts"), "ONBOARDING_REQUIRED_STEP_CODES"));
  });

  it("се ҳолати қадам ва се ҳолати роҳбалад", () => {
    // `status = serializers.ChoiceField(choices=["pending", "completed", "skipped"])`
    const choices = /choices=\[([^\]]*)\]/.exec(ONBOARDING_SERIALIZERS);
    expect(choices).not.toBeNull();
    const stepStatuses = Array.from((choices?.[1] ?? "").matchAll(/"([a-z_]+)"/g)).map(
      (m) => m[1] ?? ""
    );
    expect(tsConstArray(typesFile("onboarding.ts"), "ONBOARDING_STEP_STATUSES")).toEqual(
      stepStatuses
    );

    // ЧОР ҳолат, на се: `skipped` дар сатҳи ТАМОМИ онбординг вуҷуд дорад
    // (ширкати мероси ё ширкате, ки роҳбаладро намехоҳад).
    const python = textChoices(companiesFile("models_onboarding.py"), "CompanyOnboarding.Status");
    expect(python).toEqual(["not_started", "in_progress", "completed", "skipped"]);
    expect(tsConstArray(typesFile("onboarding.ts"), "ONBOARDING_STATUSES")).toEqual(python);
  });

  it("шаш ҳолати ҳисобнома ва чор ҳолати пардохт", () => {
    expect(textChoices(BILLING_MODELS, "InvoiceStatus")).toEqual(
      tsConstArray(typesFile("billing.ts"), "BILLING_INVOICE_STATUSES")
    );
    expect(textChoices(BILLING_MODELS, "PaymentStatus")).toEqual(
      tsConstArray(typesFile("billing.ts"), "BILLING_PAYMENT_STATUSES")
    );
  });

  it("панҷ ҳолати узвият", () => {
    const python = textChoices(MEMBERSHIP_MODELS, "Membership.Status");
    expect(python).toEqual(["invited", "active", "suspended", "left", "revoked"]);
    expect(tsConstArray(typesFile("company.ts"), "MEMBERSHIP_STATUSES")).toEqual(python);
  });

  it("коди нақши соҳиб ва қоидаи ҳимояи охирин соҳиб", () => {
    const constants = permissionsFile("constants.py");
    expect(constants).toContain('OWNER_ROLE_CODE = "owner"');
    expect(typesFile("company.ts")).toContain('export const OWNER_ROLE_CODE = "owner"');

    // `protect_last_owner` маҳз ҳамин `rule`-ро мефиристад.
    expect(permissionsFile("services/authz.py")).toContain(
      '"rule": "membership.last_owner_protected"'
    );
    expect(typesFile("company.ts")).toContain(
      'export const LAST_OWNER_PROTECTED_RULE = "membership.last_owner_protected"'
    );
  });
});

// =============================================================================
// 3. Кодҳои хатои блоки `# --- Phase 11: saas platform`
// =============================================================================

describe("saas · кодҳои хато бо `errors.py` як хеланд", () => {
  /** Кодҳои `ErrorCode` дар байни ду анкер. */
  function codesBetween(startAnchor: string, endAnchor: string): string[] {
    const start = ERRORS.indexOf(startAnchor);
    expect(start).toBeGreaterThan(-1);
    const end = ERRORS.indexOf(endAnchor, start + startAnchor.length);
    expect(end).toBeGreaterThan(-1);
    return Array.from(
      ERRORS.slice(start, end).matchAll(/^ {4}[A-Z][A-Z_0-9]*\s*=\s*"([a-z_]+)"/gm)
    ).map((match) => match[1] ?? "");
  }

  it("12 коди домении SaaS айнан ҳамонанд, ки `shared/errors.ts` мешиносад", () => {
    const codes = codesBetween(
      "# --- Phase 11: saas platform ---",
      "# --- Phase 11.2–11.3:"
    );
    expect(codes).toEqual([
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
    ]);
  });

  it("кодҳои бақайдгирӣ ва онбординг дар типҳо ҳастанд", () => {
    const codes = codesBetween(
      "# --- Phase 11.2–11.3:",
      "# --- Phase 11.4–11.6:"
    );
    expect(codes).toEqual([
      "signup_email_taken",
      "signup_slug_taken",
      "signup_plan_invalid",
      "email_verification_required",
      "email_verification_invalid",
      "email_verification_expired",
      "onboarding_step_invalid",
      "onboarding_already_completed",
    ]);

    const signupTypes = typesFile("signup.ts");
    expect(tsConstArray(signupTypes, "SIGNUP_ERROR_CODES")).toEqual(codes.slice(0, 3));
    expect(tsConstArray(signupTypes, "EMAIL_VERIFICATION_ERROR_CODES")).toEqual(
      codes.slice(3, 6)
    );
  });

  it("ҳар се сабаби мошинии 422-и онбординг дар сервис ҳаст", () => {
    const service = companiesFile("services_onboarding.py");
    for (const reason of tsConstArray(
      typesFile("onboarding.ts"),
      "ONBOARDING_INVALID_REASONS"
    )) {
      expect(service).toContain(`"reason": "${reason}"`);
    }
  });

  it("статуси HTTP-и се хатои бақайдгирӣ ҳамон аст, ки UI интизор дорад", () => {
    // 409/409/422 — форма маҳз аз рӯи инҳо қадами дурустро мекушояд.
    expect(ERRORS).toContain("ErrorCode.SIGNUP_EMAIL_TAKEN: 409");
    expect(ERRORS).toContain("ErrorCode.SIGNUP_SLUG_TAKEN: 409");
    expect(ERRORS).toContain("ErrorCode.SIGNUP_PLAN_INVALID: 422");
  });
});

// =============================================================================
// 4. Майдонҳои serializer <-> типҳо
// =============================================================================

type FieldCase = readonly [
  label: string,
  python: string[],
  tsInterface: string,
  fields: readonly string[],
];

/** `ModelSerializer`-ҳо — майдонҳо аз `Meta.fields`. */
const MODEL_CASES: readonly FieldCase[] = [
  [
    "PlanSerializer",
    modelSerializerFields(SUB_SERIALIZERS, "PlanSerializer"),
    "Plan",
    ["id","code","name","description","billing_period","monthly_price","annual_price","currency","trial_days","sort_order","entitlements","limits"],
  ],
  [
    "SubscriptionSerializer",
    modelSerializerFields(SUB_SERIALIZERS, "SubscriptionSerializer"),
    "Subscription",
    ["id","plan","plan_code","previous_plan_code","status","starts_at","ends_at","trial_ends_at","current_period_start","current_period_end","cancel_at_period_end","cancelled_at","grace_until","changed_at","entitlements","limits","effective_entitlements","effective_limits","usage","is_active","is_trial","trial_days_left","created_at","row_version","over_limit_since","over_limit_resources"],
  ],
  [
    "BillingProfileSerializer",
    modelSerializerFields(BILLING_SERIALIZERS, "BillingProfileSerializer"),
    "BillingProfile",
    // `row_version` илова шуд: реквизити ҳисобнома ҳуҷҷати МОЛИЯВИСТ ва
    // `PUT` акнун `expected_version`-и ҳатмӣ мехоҳад (§32) — бе он ду маъмури
    // ҳамзамон хомӯшона аз болои ҳам менавиштанд. Мизоҷ версияро маҳз аз
    // ҳамин ҷавоб мегирад.
    ["id","legal_name","billing_email","address","city","country","tax_id","currency","notes","row_version","created_at","updated_at"],
  ],
  [
    "BillingInvoiceLineSerializer",
    modelSerializerFields(BILLING_SERIALIZERS, "BillingInvoiceLineSerializer"),
    "BillingInvoiceLine",
    ["id","description","quantity","unit_price","amount","sort_order"],
  ],
  [
    "BillingInvoiceSerializer",
    modelSerializerFields(BILLING_SERIALIZERS, "BillingInvoiceSerializer"),
    "BillingInvoice",
    ["id","number","plan_code","period_start","period_end","subtotal","discount","tax","total","amount_paid","amount_due","currency","status","issued_at","due_date","paid_at","void_reason","created_at"],
  ],
  [
    "BillingInvoiceDetailSerializer",
    modelSerializerFields(BILLING_SERIALIZERS, "BillingInvoiceDetailSerializer"),
    "BillingInvoiceDetail",
    ["id","number","plan_code","period_start","period_end","subtotal","discount","tax","total","amount_paid","amount_due","currency","status","issued_at","due_date","paid_at","void_reason","created_at","lines","payments"],
  ],
  [
    "BillingPaymentSerializer",
    modelSerializerFields(BILLING_SERIALIZERS, "BillingPaymentSerializer"),
    "BillingPayment",
    // `refunded_at`/`refund_reason` — Phase 17.1. Баргардонидан ҲАМЕША пурра
    // аст, бинобар ин `amount` тағйир намеёбад ва факт бо ин ду майдон сабт
    // мешавад; вагарна сатр рақамеро нишон медод, ки дар дафтари бонк нест.
    ["id","invoice","invoice_number","provider","external_id","amount","currency","status","received_at","reference","failure_reason","refunded_at","refund_reason","created_at"],
  ],
  [
    "CompanySerializer",
    modelSerializerFields(COMPANY_SERIALIZERS, "CompanySerializer"),
    "CompanyProfile",
    ["id","name","legal_name","slug","status","default_language","timezone","base_currency","registration_number","tax_number","phone","email","website","created_at"],
  ],
  [
    "CompanyUpdateSerializer",
    modelSerializerFields(COMPANY_SERIALIZERS, "CompanyUpdateSerializer"),
    "CompanyUpdateBody",
    ["name","legal_name","default_language","timezone","base_currency","registration_number","tax_number","phone","email","website"],
  ],
  [
    "MembershipSerializer",
    modelSerializerFields(MEMBERSHIP_SERIALIZERS, "MembershipSerializer"),
    "Membership",
    ["id","user","branch","status","job_title","roles","joined_at","suspended_at","created_at"],
  ],
  [
    "InvitationSerializer",
    modelSerializerFields(MEMBERSHIP_SERIALIZERS, "InvitationSerializer"),
    "Invitation",
    ["id","channel","email","phone","status","intended_roles","expires_at","accepted_at","created_at"],
  ],
  [
    "RoleSerializer",
    modelSerializerFields(ROLE_SERIALIZERS, "RoleSerializer"),
    "RoleSummary",
    ["id","code","name","description","is_system","is_custom","is_active","company","permissions","created_at"],
  ],
];

/** `serializers.Serializer`-ҳои оддӣ. */
const PLAIN_CASES: readonly FieldCase[] = [
  [
    "FeatureDefinitionSerializer",
    serializerFields(SUB_SERIALIZERS, "FeatureDefinitionSerializer"),
    "PlanFeatureDefinition",
    ["code","name_key","module","description_key"],
  ],
  [
    "LimitDefinitionSerializer",
    serializerFields(SUB_SERIALIZERS, "LimitDefinitionSerializer"),
    "PlanLimitDefinition",
    ["code","name_key","unit","counter_backed"],
  ],
  [
    "EntitlementSnapshotSerializer",
    serializerFields(SUB_SERIALIZERS, "EntitlementSnapshotSerializer"),
    "EntitlementSnapshot",
    ["plan_code","status","is_active","features","limits","usage"],
  ],
  [
    "SubscriptionEventSerializer",
    serializerFields(SUB_SERIALIZERS, "SubscriptionEventSerializer"),
    "SubscriptionEvent",
    ["id","event_type","from_status","to_status","from_plan_code","to_plan_code","reason","metadata","created_at"],
  ],
  [
    "BillingProfileWriteSerializer",
    serializerFields(BILLING_SERIALIZERS, "BillingProfileWriteSerializer"),
    "BillingProfileWriteBody",
    // `expected_version` ҲАТМӢ шуд (§32): `0` = «профил ҳанӯз НЕСТ», пас
    // сохтан ва навсозӣ ЯК қарордод доранд.
    ["expected_version","legal_name","billing_email","address","city","country","tax_id","currency","notes"],
  ],
  [
    "BillingProviderSerializer",
    serializerFields(BILLING_SERIALIZERS, "BillingProviderSerializer"),
    "BillingProviderInfo",
    ["code","is_demo","display_name"],
  ],
  [
    "SaasOverLimitSerializer",
    serializerFields(BILLING_SERIALIZERS, "SaasOverLimitSerializer"),
    "SaasOverLimit",
    ["resource","current","limit"],
  ],
  [
    "SaasPlanChangePreviewSerializer",
    serializerFields(BILLING_SERIALIZERS, "SaasPlanChangePreviewSerializer"),
    "SaasPlanChangePreview",
    ["current_plan_code","new_plan_code","direction","blocked","over_limits","proration","effective"],
  ],
  [
    "SaasPlanChangeRequestSerializer",
    serializerFields(BILLING_SERIALIZERS, "SaasPlanChangeRequestSerializer"),
    "SaasPlanChangeBody",
    ["plan_code","expected_version","force","reason"],
  ],
  [
    "SaasCancelRequestSerializer",
    serializerFields(BILLING_SERIALIZERS, "SaasCancelRequestSerializer"),
    "SaasCancelBody",
    ["at_period_end","reason"],
  ],
  [
    "SaasUsageMetricSerializer",
    serializerFields(BILLING_SERIALIZERS, "SaasUsageMetricSerializer"),
    "SaasUsageMetric",
    ["resource","unit","current","limit","percent","over_limit"],
  ],
  [
    "SaasUsageSerializer",
    serializerFields(BILLING_SERIALIZERS, "SaasUsageSerializer"),
    "SaasUsage",
    ["plan_code","status","is_active","over_limit_since","over_limit_resources","metrics"],
  ],
  [
    "SaasUsagePointSerializer",
    serializerFields(ANALYTICS_SERIALIZERS, "SaasUsagePointSerializer"),
    "SaasUsagePoint",
    ["date","value"],
  ],
  [
    "SaasUsageHistorySerializer",
    serializerFields(ANALYTICS_SERIALIZERS, "SaasUsageHistorySerializer"),
    "SaasUsageHistory",
    ["metric","unit","window","points","limit","source"],
  ],
  [
    "SaasBillingSubscriptionSerializer",
    serializerFields(ANALYTICS_SERIALIZERS, "SaasBillingSubscriptionSerializer"),
    "SaasBillingSubscriptionInfo",
    ["plan_code","plan_name","status","is_active","current_period_end","cancel_at_period_end","trial_ends_at"],
  ],
  [
    "SaasBillingTotalsSerializer",
    serializerFields(ANALYTICS_SERIALIZERS, "SaasBillingTotalsSerializer"),
    "SaasBillingTotals",
    ["invoiced","paid","outstanding"],
  ],
  [
    "SaasBillingBucketSerializer",
    serializerFields(ANALYTICS_SERIALIZERS, "SaasBillingBucketSerializer"),
    "SaasBillingBucket",
    ["count","amount"],
  ],
  [
    "SaasBillingInvoiceRowSerializer",
    serializerFields(ANALYTICS_SERIALIZERS, "SaasBillingInvoiceRowSerializer"),
    "SaasBillingSummaryInvoice",
    ["id","number","plan_code","period_start","period_end","total","amount_paid","amount_due","currency","status","issued_at","due_date","paid_at"],
  ],
  [
    "SaasBillingSummarySerializer",
    serializerFields(ANALYTICS_SERIALIZERS, "SaasBillingSummarySerializer"),
    "SaasBillingSummary",
    ["currency","subscription","totals","open_invoices","overdue_invoices","last_payment_at","invoices","generated_at"],
  ],
  [
    "SignupAccountSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "SignupAccountSerializer"),
    "SignupAccountInput",
    ["first_name","last_name","email","password"],
  ],
  [
    "SignupCompanySerializer",
    serializerFields(SIGNUP_SERIALIZERS, "SignupCompanySerializer"),
    "SignupCompanyInput",
    ["name","legal_name","country","city","timezone","preferred_language","currency"],
  ],
  [
    "SignupWorkspaceSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "SignupWorkspaceSerializer"),
    "SignupWorkspaceInput",
    ["slug","logo_file_id"],
  ],
  [
    "SignupSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "SignupSerializer"),
    "SignupBody",
    ["account","company","workspace","plan_code"],
  ],
  [
    "SignupCompanyOutSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "SignupCompanyOutSerializer"),
    "SignupCompanyOut",
    ["id","name","slug"],
  ],
  [
    "SignupSubscriptionOutSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "SignupSubscriptionOutSerializer"),
    "SignupSubscriptionOut",
    ["plan_code","status","trial_ends_at"],
  ],
  [
    "SignupOnboardingOutSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "SignupOnboardingOutSerializer"),
    "SignupOnboardingOut",
    ["status","current_step","total"],
  ],
  [
    "SignupResponseSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "SignupResponseSerializer"),
    "SignupResponse",
    ["access","csrf_token","user","company","subscription","onboarding","email_verification_sent","debug_code"],
  ],
  [
    "VerifyEmailSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "VerifyEmailSerializer"),
    "VerifyEmailBody",
    ["email","token","code"],
  ],
  [
    "ResendVerificationSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "ResendVerificationSerializer"),
    "ResendVerificationBody",
    ["email"],
  ],
  [
    "DetailSerializer",
    serializerFields(SIGNUP_SERIALIZERS, "DetailSerializer"),
    "SignupDetailResponse",
    ["detail","debug_code"],
  ],
  [
    "OnboardingStepSerializer",
    serializerFields(ONBOARDING_SERIALIZERS, "OnboardingStepSerializer"),
    "OnboardingStep",
    ["code","title_key","description_key","order","required","status","satisfied"],
  ],
  [
    "OnboardingStateSerializer",
    serializerFields(ONBOARDING_SERIALIZERS, "OnboardingStateSerializer"),
    "OnboardingState",
    ["status","current_step","completed_count","total","progress_percent","started_at","completed_at","steps"],
  ],
  [
    "InvitationCreateSerializer",
    serializerFields(MEMBERSHIP_SERIALIZERS, "InvitationCreateSerializer"),
    "InvitationCreateBody",
    ["channel","email","phone","roles","ttl_hours"],
  ],
  [
    "AssignRolesSerializer",
    serializerFields(MEMBERSHIP_SERIALIZERS, "AssignRolesSerializer"),
    "AssignRolesBody",
    ["roles"],
  ],
];

describe("saas · майдонҳои serializer == майдонҳои Python", () => {
  for (const [label, python, , fields] of [...MODEL_CASES, ...PLAIN_CASES]) {
    it(label, () => {
      expect([...python].sort()).toEqual([...fields].sort());
    });
  }
});

describe("saas · майдонҳои serializer == калидҳои TypeScript", () => {
  for (const [label, , tsInterface, fields] of [...MODEL_CASES, ...PLAIN_CASES]) {
    it(`${label} -> ${tsInterface}`, () => {
      expect(interfaceKeys(ALL_TYPES, tsInterface).sort()).toEqual([...fields].sort());
    });
  }
});

// =============================================================================
// 5. Қоидаҳои ҲАЁТИИ домен
// =============================================================================

describe("saas · қоидаҳои домен дар мизоҷ вайрон нашудаанд", () => {
  it("`signup` сарлавҳаи `Idempotency-Key`-и ҲАТМӢ мефиристад", () => {
    // Дар backend `@idempotent("saas_signup")` бе `required=False` аст —
    // дархости бе сарлавҳа рад мешавад.
    expect(companiesFile("views_signup.py")).toContain('@idempotent("saas_signup")');

    const signup = clientFile("signup.ts");
    expect(signup).toContain("[IDEMPOTENCY_HEADER]: idempotencyKey");
    // Аргумент ҲАТМИСТ (бе `?`) — вагарна даъваткунандаи фаромӯшкор
    // дархости бе сарлавҳа мефиристод.
    expect(signup).toMatch(/signup:\s*\(body: SignupBody, idempotencyKey: string\)/);
    // Ва мизоҷ калидро ХУДАШ намесозад: `randomUUID` дар ҳар retry калиди нав
    // медод ва маънои идемпотентӣ пурра гум мешуд.
    expect(codeOnly(signup)).not.toContain("randomUUID");
  });

  it("ҳар роҳи ОММАВӢ маҳз `getPublic`/`postPublic`-ро истифода мебарад", () => {
    // `authentication_classes = []` дар ҳарду view-и каталог ва дар signup.
    expect(subscriptionsFile("views.py")).toContain("authentication_classes: list = []");
    expect(companiesFile("views_signup.py")).toContain("authentication_classes: list = []");

    expect(codeOnly(clientFile("plans.ts"))).not.toMatch(/\bhttp\.get</);
    expect(codeOnly(clientFile("signup.ts"))).not.toMatch(/\bhttp\.post</);
  });

  it("ҳеҷ ҷои домен пулро ба `number` табдил намедиҳад", () => {
    const offenders: string[] = [];
    for (const name of [...TYPE_FILES]) {
      if (/parseFloat|parseInt|Number\(/.test(codeOnly(typesFile(name)))) {
        offenders.push(`types/${name}`);
      }
    }
    for (const name of [...CLIENT_FILES]) {
      if (/parseFloat|parseInt/.test(codeOnly(clientFile(name)))) {
        offenders.push(`client/${name}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("нархҳо `DecimalString`-анд, на `number`", () => {
    const plan = typesFile("plan.ts");
    expect(plan).toMatch(/monthly_price: DecimalString;/);
    expect(plan).toMatch(/annual_price: DecimalString;/);
  });

  it("`null`-и ҳудуд ҳамчун «бемаҳдудият» ҳуҷҷатнок аст, на ҳамчун сифр", () => {
    // Backend ҳамин фарқро ошкоро эълон мекунад.
    expect(subscriptionsFile("services_entitlements.py")).toContain(
      "``None`` = БЕМАҲДУДИЯТ"
    );
    expect(typesFile("common.ts")).toContain("`null` = БЕМАҲДУДИЯТ");
  });

  it("фоизи истифода аз СЕРВЕР меояд — мизоҷ онро аз нав намешуморад", () => {
    // `UsageView` фоизи БУТУНРО худаш ҳисоб мекунад ва барои ҳудуди `None`
    // онро `None` мемонад. Ҳисоби такрорӣ ду рақами гуногун медод.
    expect(LIFECYCLE_VIEWS).toContain("current * 100 // limit");
    const usage = codeOnly(clientFile("usage.ts"));
    expect(usage).not.toContain("/ limit");
    expect(usage).not.toContain("* 100");
  });

  it("`change-plan/` `expected_version`-и ҲАТМӢ мегирад", () => {
    // §32: бе он ду дархости ҳамзамон ҳарду мегузаштанд ва ширкат ду бор
    // ҳисоб мегирифт. `row_version` маҳз аз ҳамон ҷавоби `current/` меояд.
    expect(BILLING_SERIALIZERS).toContain("expected_version = serializers.IntegerField(min_value=0)");
    expect(typesFile("billing.ts")).toContain("expected_version: number;");
    expect(typesFile("subscription.ts")).toContain("row_version: number;");
  });

  it("`change-plan/` идемпотент аст ва мизоҷ калидро гузаронда метавонад", () => {
    expect(LIFECYCLE_VIEWS).toContain('@idempotent(scope="saas_change_plan")');
    expect(clientFile("subscription.ts")).toContain("idempotencyKey?: string");
  });

  it("қарзи пардохт ПӮШИДА шуд — рӯйхат холист", () => {
    const billing = clientFile("billing.ts");
    // Файл акнун factory-и ВОҚЕӢ дорад (мавҷи биллинг фаромад)…
    expect(billing).toContain("export function createSaasBillingApi");
    // …ва рӯйхати қарз холӣ мемонад ҳамчун ҷои МУАЙЯНИ қарзи оянда.
    expect(billing).toContain("PENDING_SAAS_ENDPOINTS: readonly string[] = []");
  });

  it("`is_demo` ҳамеша дар каталоги provider-ҳо ҳаст (§11.9)", () => {
    // Бе он муштарӣ фикр мекард, ки пули ҳақиқӣ гузашт.
    expect(BILLING_SERIALIZERS).toContain("is_demo = serializers.BooleanField(read_only=True)");
    expect(typesFile("billing.ts")).toContain("is_demo: boolean;");
  });

  it("`amount_due` аз сервер меояд, на аз ҳисоби клиент", () => {
    // Ҳисоби `total - amount_paid` дар frontend бо баргардонидан
    // (`refunded`) аз асл дур мешуд.
    expect(BILLING_SERIALIZERS).toContain("amount_due = serializers.DecimalField");
    expect(codeOnly(typesFile("billing.ts"))).toContain("amount_due: DecimalString;");
  });

  it("`entitlement_snapshot` ҳамаи кодҳоро пур мекунад — тип `Record`-и пурра аст", () => {
    expect(subscriptionsFile("services_entitlements.py")).toContain("for code in FEATURE_CODES");
    expect(subscriptionsFile("services_entitlements.py")).toContain("for key in LIMIT_CODES");
  });

  it("`FEATURE_CODES`/`LIMIT_CODES` ҳамчун `tuple(REGISTRY)` эълон шудаанд", () => {
    // Ин кафолати «реестр манбаи ЯГОНА»-ро месозад: рӯйхати дастии дуюм
    // метавонист хомӯшона аз реестр ҷудо шавад ва `seed_plans` калиди
    // мавҷуднабударо менавишт.
    expect(FEATURE_REGISTRY).toContain(
      "FEATURE_CODES: Final[tuple[str, ...]] = tuple(FEATURE_REGISTRY)"
    );
    expect(LIMIT_REGISTRY).toContain(
      "LIMIT_CODES: Final[tuple[str, ...]] = tuple(LIMIT_REGISTRY)"
    );
    // `pythonTuple` барои чунин собит кор НАМЕКУНАД (он `= (` -и сатрҳоро
    // мехоҳад) — маҳз барои ҳамин тестҳои боло реестрро мехонанд.
    expect(() => pythonTuple(FEATURE_REGISTRY, "FEATURE_CODES")).toThrow();
  });
});
