// ТЕСТИ ҚАРОРДОД: типҳо, роҳҳо, нақшҳо ва кодҳои хатои КОНСОЛИ ПЛАТФОРМА бо
// BACKEND як хел мебошанд (Phase 11 — `/api/v1/platform/**`).
//
// Ҳамон услуби `executive`/`saas`: ҳар рӯйхат ЛИТЕРАЛИ МУСТАҚИЛ аст ва ду бор
// муқоиса мешавад —
//   1. литерал == майдонҳои serializer-и ВОҚЕИИ Python (backend drift);
//   2. литерал == калидҳои интерфейси TypeScript (frontend drift).
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро, бе Python).
//
// *** ГЕЙТИ ХОСИ ИН ДОМЕН: ҶАДВАЛИ ИҶОЗАТ ***
// `PLATFORM_ROLE_PERMISSIONS` дар `packages/types/src/platform/common.ts`
// ОЙИНАИ `PLATFORM_PERMISSIONS`-и Python аст ва он на барои зебоӣ, балки
// барои КОР лозим аст: backend ҳеҷ endpoint-и `platform/me/` надорад ва
// консол нақшро аз рӯи дастрасии endpoint-ҳо мешиносад, баъд иҷозатҳоро аз
// ҳамин ҷадвал мебарорад. Ҷадвали кӯҳнашуда маънои тугмаи «мурда»-ро дошт —
// бинобар ин ҳар се сатр ин ҷо сатр ба сатр санҷида мешавад.

import { describe, expect, it } from "vitest";

import {
  actionSegments,
  clientFile,
  commonApiFile,
  declaredPaths,
  errorCodeConstants,
  exceptionCodeByClass,
  interfaceKeys,
  platformErrorCodes,
  platformFile,
  platformPermissionCodes,
  platformRolePermissions,
  pythonClassConstantMap,
  pythonTuple,
  readSource,
  serializerFields,
  subscriptionsFile,
  textChoices,
  tsConstArray,
  typesFile,
  withMoneyFieldsExpanded,
  withoutPythonComments,
} from "./backendSource";
import { join } from "node:path";
import { REPO_ROOT } from "../../construction/__tests__/backendSource";

// =============================================================================
// Манбаъҳо
// =============================================================================

const CONSTANTS = platformFile("constants.py");
const SERIALIZERS = withoutPythonComments(platformFile("serializers_platform.py"));
/** Сарҳади сессияи консол (11.W4-A) — файли ҷудо, ниг. docstring-и он. */
const AUTH_SERIALIZERS = withoutPythonComments(platformFile("serializers_platform_auth.py"));
const MODELS = platformFile("models.py");
const URLS = platformFile("urls.py");
const VIEWS = platformFile("views_platform.py");
const VIEWS_SUPPORT = platformFile("views_support.py");
const ERRORS_PLATFORM = platformFile("errors_platform.py");
const COOKIES = platformFile("cookies_platform.py");
const SERVICES_COMPANIES = platformFile("services_companies.py");
const SERVICES_DASHBOARD = platformFile("services_dashboard.py");

// --- каталоги планҳо (11.18) ва биллинги платформа (11.19) ------------------
const SERIALIZERS_PLANS = withoutPythonComments(platformFile("serializers_plans.py"));
/**
 * Майдонҳои пулӣ ПЕШ аз таҳлил «кушода» мешаванд (`_money_field()` ->
 * `serializers.DecimalField(`) — ниг. `withMoneyFieldsExpanded`. Бе ин
 * ҳамаи шаш майдони пулии ҳисобнома хомӯшона гум мешуданд.
 */
const SERIALIZERS_BILLING = withMoneyFieldsExpanded(
  withoutPythonComments(platformFile("serializers_platform_billing.py"))
);
const VIEWS_PLANS = platformFile("views_plans.py");
const VIEWS_BILLING = platformFile("views_platform_billing.py");
const SERVICES_PLANS = platformFile("services_plans.py");
const SERVICES_BILLING = platformFile("services_platform_billing.py");

// --- амалиёт (17.6) ва аналитика (11.32, васлшуда дар 17) -------------------
const SERIALIZERS_OPERATIONS = withoutPythonComments(platformFile("serializers_operations.py"));
const SERIALIZERS_ANALYTICS = withoutPythonComments(platformFile("serializers_analytics.py"));
const VIEWS_OPERATIONS = platformFile("views_operations.py");
const VIEWS_ANALYTICS = platformFile("views_analytics.py");
const SERVICES_OPERATIONS = platformFile("services_operations.py");
const SERVICES_BILLING_OPS = platformFile("services_billing_ops.py");

/** Моделҳои домени обуна — enum-ҳои биллинг маҳз он ҷо зиндагӣ мекунанд. */
const SUBSCRIPTION_MODELS = subscriptionsFile("models.py");
const BILLING_MODELS = subscriptionsFile("models_billing.py");
const BILLING_PROVIDERS = subscriptionsFile("billing_providers.py");

const API_ERRORS = commonApiFile("errors.py");
const EXCEPTIONS = readSource(join(REPO_ROOT, "backend", "apps", "common", "exceptions.py"));

const TYPE_FILES = [
  "common.ts",
  "dashboard.ts",
  "company.ts",
  "member.ts",
  "audit.ts",
  "support.ts",
  "session.ts",
  "plan.ts",
  "subscription.ts",
  "invoice.ts",
  "payment.ts",
  "billingSummary.ts",
  // Phase 17: амалиёт ва аналитика — ҳарду serializer-и ВОҚЕИИ Python доранд.
  "operations.ts",
  "analytics.ts",
  // `usage.ts` ҚАСДАН НЕСТ: он типи ҲОСИЛШУДА дорад ва ҳеҷ serializer-и
  // Python надорад — `GET /platform/usage/` дар backend вуҷуд надорад
  // (ниг. docstring-и худи файл). Дохил кардани он ба ин рӯйхат маънои
  // ҷустуҷӯи манбаи мавҷуднабударо медошт.
] as const;
/**
 * `User` дар файли МУШТАРАКИ `types/src/index.ts` мезияд (аз Phase 1) ва
 * `PlatformMe.user` маҳз ба он ишора мекунад — бе он `interfaceKeys` барои
 * `UserSerializer` ҳеҷ манбаъ намеёфт.
 */
const ALL_TYPES = [...TYPE_FILES.map((name) => typesFile(name)), typesFile("../index.ts")].join(
  "\n"
);

const CLIENT_FILES = [
  "http.ts",
  "auth.ts",
  "dashboard.ts",
  "companies.ts",
  "members.ts",
  "audit.ts",
  "supportSessions.ts",
  "plans.ts",
  "billing.ts",
  "operations.ts",
  "analytics.ts",
  "index.ts",
] as const;
const ALL_CLIENT = CLIENT_FILES.map((name) => clientFile(name)).join("\n");

/**
 * ҲАМОН манбаъ, вале БЕ сатрҳои шарҳ.
 *
 * Тасдиқҳои «ин калима дар код набошад» (`expected_version`, `parseFloat`) бе
 * ин филтр бемаъно буданд: маҳз ШАРҲҲО тавзеҳ медиҳанд, ки чаро он калима ин
 * ҷо нест — ва бо ҳамин худашон тестро сурх мекарданд.
 */
function codeOnly(source: string): string {
  return source
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("//") && !line.trimStart().startsWith("*"))
    .join("\n");
}

const CLIENT_CODE = codeOnly(ALL_CLIENT);

/**
 * Роҳҳо ТАНҲО аз блоки `urlpatterns`.
 *
 * `declaredPaths(URLS)` тамоми файлро мехонад ва сатри docstring-и
 * `path("platform/", include(…))`-ро низ мегирад — он ҷои васлкунӣ дар
 * `urls_v1.py`-ро ҳуҷҷат мекунад, на роҳи худи апп. Ду сатрро дар як рӯйхат
 * омехтан маънои онро медошт, ки тест реша ва зерроҳро фарқ намекунад.
 */
const URLPATTERNS_BLOCK = URLS.slice(URLS.indexOf("urlpatterns = ["));

// Харитаҳои истиноди Python — як бор ҳисоб мешаванд.
const ROLE_MAP = pythonClassConstantMap(CONSTANTS, "PlatformRole");
const PERMISSION_MAP = pythonClassConstantMap(CONSTANTS, "PlatformPermission");
const THROTTLE_MAP = pythonClassConstantMap(CONSTANTS, "PlatformThrottleScope");
const ERROR_CODE_MAP = errorCodeConstants(API_ERRORS);
const EXCEPTION_CODES = exceptionCodeByClass(EXCEPTIONS, ERROR_CODE_MAP);

// =============================================================================
// 1. Нақшҳо ва иҷозатҳо
// =============================================================================

/** Се нақш бо ҳамон тартиби `PlatformRole`. */
const ROLES = ["super_admin", "support", "billing"];

/**
 * Дувоздаҳ код бо ҳамон тартиби `PLATFORM_PERMISSION_CODES`.
 *
 * `platform.operations_view` дар Phase 17.6 ва `platform.operations_manage`
 * пас аз он ОХИРИН илова шуданд — коди нав ҳамеша ба охири кортеҷ меафтад,
 * то тартиби мавҷуда сурат нагирад.
 */
const PERMISSION_CODES = [
  "platform.access",
  "platform.company_view",
  "platform.company_manage",
  "platform.company_suspend",
  "platform.impersonate",
  "platform.impersonate_write",
  "platform.billing_manage",
  "platform.plan_manage",
  "platform.audit_view",
  "platform.usage_view",
  "platform.operations_view",
  "platform.operations_manage",
];

/**
 * Ҷадвали `PLATFORM_PERMISSIONS`-и Python, дастӣ навишташуда.
 *
 * `operations_view` ба ҲАР СЕ нақш дода шуд ва ин қасдан: оператори
 * дастгирӣ маҳз ҳамон касест, ки бояд бубинад webhook-и муштарӣ мурдааст.
 * Бастани он ба `billing_manage` ин корро ғайриимкон мекард.
 *
 * `operations_manage` бошад ТАНҲО ба `super_admin` ва `support` меравад:
 * дидани мушкил ҳақи ҳама аст, эълони «ҳал шуд» не.
 */
const ROLE_PERMISSIONS: Record<string, string[]> = {
  super_admin: PERMISSION_CODES,
  support: [
    "platform.access",
    "platform.company_view",
    "platform.impersonate",
    "platform.audit_view",
    "platform.usage_view",
    "platform.operations_view",
    "platform.operations_manage",
  ],
  billing: [
    "platform.access",
    "platform.company_view",
    "platform.billing_manage",
    "platform.plan_manage",
    "platform.usage_view",
    "platform.operations_view",
  ],
};

describe("platform roles and permissions", () => {
  it("mirrors `PlatformRole` exactly", () => {
    expect(Object.values(ROLE_MAP)).toEqual(ROLES);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_ROLES")).toEqual(ROLES);
  });

  it("mirrors `PLATFORM_PERMISSION_CODES` in order", () => {
    expect(platformPermissionCodes(CONSTANTS, PERMISSION_MAP)).toEqual(PERMISSION_CODES);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_PERMISSION_CODES")).toEqual(PERMISSION_CODES);
  });

  it("mirrors the `PLATFORM_PERMISSIONS` table role by role", () => {
    const fromPython = platformRolePermissions(CONSTANTS, ROLE_MAP, PERMISSION_MAP, {
      PLATFORM_PERMISSION_CODES: PERMISSION_CODES,
    });
    expect(fromPython).toEqual(ROLE_PERMISSIONS);
  });

  it("keeps the TypeScript mirror `PLATFORM_ROLE_PERMISSIONS` in sync", () => {
    // Ойинаи TS ҳамчун МАТН хонда мешавад: import кардани он тестро ба
    // худи модул мебаст ва «код бо худаш» муқоиса мешуд.
    const source = typesFile("common.ts");
    const anchor = source.indexOf("PLATFORM_ROLE_PERMISSIONS");
    expect(anchor).toBeGreaterThan(-1);
    const body = source.slice(anchor, source.indexOf("\n};", anchor));

    // `super_admin` ба худи кортеҷ истинод мекунад — ҳамон қарори Python.
    expect(body).toMatch(/super_admin:\s*PLATFORM_PERMISSION_CODES/);

    for (const role of ["support", "billing"]) {
      const block = /\[([^\]]*)\]/.exec(body.slice(body.indexOf(`${role}:`))) ?? [];
      const codes = Array.from((block[1] ?? "").matchAll(/"([^"]+)"/g)).map((hit) => hit[1]);
      expect(codes).toEqual(ROLE_PERMISSIONS[role]);
    }
  });

  it("never grants `company_suspend` or `company_manage` beyond super_admin", () => {
    // Ду сарҳади асосии §18: боздоштани ширкат амали ТИҶОРАТӢ аст ва додани
    // ҳақи платформа ягона роҳи эскалатсияи имтиёз.
    for (const role of ["support", "billing"]) {
      expect(ROLE_PERMISSIONS[role]).not.toContain("platform.company_suspend");
      expect(ROLE_PERMISSIONS[role]).not.toContain("platform.company_manage");
    }
  });

  it("gives every role `platform.access` — the console gate itself", () => {
    for (const role of ROLES) expect(ROLE_PERMISSIONS[role]).toContain("platform.access");
  });

  it("declares all four throttle scopes", () => {
    expect(Object.values(THROTTLE_MAP)).toEqual([
      "platform_read",
      "platform_write",
      "platform_suspend",
      "platform_impersonate",
    ]);
    expect(pythonTuple(CONSTANTS, "PLATFORM_THROTTLE_SCOPES")).toEqual([]);
  });
});

// =============================================================================
// 2. Роҳҳо
// =============================================================================

/**
 * Роҳҳое, ки МИЗОҶ медонад — зермаҷмӯи `apps/platform_admin/urls.py`.
 *
 * *** ЧАРО ЗЕРМАҶМӮА, НА БАРОБАРӢ ***
 * Дар аввал ин ҷо баробарии ДАҚИҚ буд ва он ҳамон рӯз шикаст: мавҷи
 * биллинги платформа (`plans/`, `invoices/`, `payments/`,
 * `billing/summary/`, `analytics/`) ба ҳамон `urls.py` роҳҳои НАВ илова
 * кард. Баробарии дақиқ маънои онро дошт, ки ҳар иловаи backend гейти
 * мизоҷро сурх мекунад, ҳатто вақте ки мизоҷ ҳанӯз онро истеъмол намекунад
 * — ин на қарордод, балки садди беасос аст.
 *
 * Қарордоди ВОҚЕИИ мизоҷ як тараф дорад: ҳар роҳе, ки мизоҷ мезанад, бояд
 * дар backend ЭЪЛОН шуда бошад. Роҳи бегона 404-и хомӯшона мегирифт ва
 * саҳифа «маълумот нест» менамуд.
 *
 * *** ҚАРЗИ `analytics/` ПӮШИДА ШУД (Phase 17) ***
 * Пештар ин ҷо навишта шуда буд, ки `analytics/` ягона роҳи backend аст, ки
 * консол намепӯшонад. Ҳоло он васл аст ва саҳифаи худро дорад. Ҳамроҳи он
 * ҳафт роҳи амалиёт (17.6) ва панҷ амали биллинг (17.2) низ илова шуданд.
 *
 * Сегментҳои `<uuid:…>` АЙНАН нигоҳ дошта мешаванд: маҳз навъи `uuid` ҳимояи
 * дуюми тартиб аст (`companies/summary/`-и эҳтимолии оянда ҳамчун ID хонда
 * намешавад) ва иваз шудани он ба `<str:…>` бояд ошкор бошад.
 */
const BACKEND_PATHS = [
  // Сарҳади сессияи ХУДИ консол (11.W4-A) — ҳар се роҳ дар мизоҷ васл аст.
  "auth/login/",
  "auth/refresh/",
  "auth/logout/",
  "me/",
  "dashboard/",
  "members/",
  "members/<uuid:membership_id>/",
  "audit/",
  "support-sessions/",
  "support-sessions/<uuid:session_id>/end/",
  "companies/",
  "companies/<uuid:company_id>/",
  "companies/<uuid:company_id>/suspend/",
  "companies/<uuid:company_id>/reactivate/",
  // --- каталоги планҳо (11.18) ---
  // `plans/reorder/` ҲАТМАН пеш аз `plans/<uuid:plan_id>/` меистад, вагарна
  // сатри `reorder` ҳамчун ID хонда мешуд.
  "plans/reorder/",
  "plans/",
  "plans/<uuid:plan_id>/archive/",
  "plans/<uuid:plan_id>/",
  // --- биллинги платформа (11.19 хониш + 17.2 мутатсия) ---
  // `billing/summary/` ЯГОНАест, ки ҳанӯз ҳам танҳо хониш аст.
  "billing/summary/",
  "subscriptions/",
  "subscriptions/<uuid:subscription_id>/change-plan/",
  "subscriptions/<uuid:subscription_id>/cancel/",
  "subscriptions/<uuid:subscription_id>/reactivate/",
  "invoices/",
  "invoices/<uuid:invoice_id>/issue/",
  "invoices/<uuid:invoice_id>/void/",
  "payments/",
  // Қарори ОПЕРАТОР дар бораи эъломияи пардохти муштарӣ (P0-2). То он мавҷ
  // ``services_billing`` ҳар се сервисро дошт, вале ҳеҷ роҳи HTTP надошт —
  // ``confirm`` 404 медод ва муштарӣ метавонист БОЗДОШТА шавад, гарчанде
  // пулаш расида буд.
  "payments/<uuid:payment_id>/confirm/",
  "payments/<uuid:payment_id>/reject/",
  "payments/<uuid:payment_id>/refund/",
  // --- амалиёти платформа (17.6) ---
  // `operations/task-failures/` ҲАТМАН пеш аз роҳи параметрдори худ меистад.
  "operations/",
  "operations/attention/",
  "operations/health/",
  "operations/webhook-deliveries/",
  "operations/notification-deliveries/",
  "operations/task-failures/",
  "operations/task-failures/<uuid:failure_id>/resolve/",
  // --- аналитикаи платформа (11.32, васлшуда дар Phase 17) ---
  "analytics/",
];

describe("platform url contract", () => {
  it("declares every path the client knows", () => {
    const declared = declaredPaths(URLPATTERNS_BLOCK);
    expect(declared.length).toBeGreaterThanOrEqual(BACKEND_PATHS.length);
    expect(BACKEND_PATHS.filter((path) => !declared.includes(path))).toEqual([]);
  });

  it("keeps the fixed paths ahead of the parametrised ones", () => {
    // Доми `DefaultRouter`-и Phase 4/5/10: роҳи собити нав
    // (`companies/summary/`) пас аз `companies/<uuid:company_id>/` ҳамчун ID
    // хонда мешавад. Навъи `uuid` ҳимояи дуюм аст, вале тартиб ҳимояи аввал —
    // ва он бояд дар гейт бошад, на дар ҳуҷҷат.
    const declared = declaredPaths(URLPATTERNS_BLOCK);
    for (const parametrised of declared.filter((path) => path.includes("<"))) {
      const prefix = parametrised.slice(0, parametrised.indexOf("<"));
      const fixedAfter = declared
        .slice(declared.indexOf(parametrised) + 1)
        .filter((path) => path.startsWith(prefix) && !path.includes("<"));
      expect(fixedAfter).toEqual([]);
    }
  });

  it("is mounted at `platform/` in the central v1 router", () => {
    // Реша дар ДУ ҷо ҳаст: `urls_v1.py` онро васл мекунад ва `http.ts`
    // ҳамонро дар мизоҷ такрор мекунад. Агар backend рӯзе апп-ро ба
    // префикси дигар кӯчонад, ҳар дархости консол 404 мегирифт ва ҳеҷ
    // тести дигар инро намедид.
    expect(commonApiFile("urls_v1.py")).toMatch(
      /path\(\s*"platform\/",\s*include\("apps\.platform_admin\.urls"\)\)/
    );
    expect(clientFile("http.ts")).toMatch(/PLATFORM_ROOT = "\/platform\/";/);
  });

  it("roots every client path at `/platform/`", () => {
    // Роҳи мутлақи бе `/platform/` маънои 404-и хомӯшона дошт: ҳеҷ view-и
    // консол берун аз ин префикс вуҷуд надорад.
    const roots = Array.from(ALL_CLIENT.matchAll(/^export const PLATFORM_\w*ROOT = ([^;]+);$/gm));
    expect(roots.length).toBeGreaterThan(0);
    for (const root of roots) expect(String(root[1])).toMatch(/PLATFORM_ROOT|"\/platform\/"/);
  });

  it("ends every declared root with a slash (Django APPEND_SLASH)", () => {
    for (const hit of ALL_CLIENT.matchAll(/PLATFORM_\w+_ROOT = `\$\{PLATFORM_ROOT\}([^`]*)`/g)) {
      expect(String(hit[1])).toMatch(/\/$/);
    }
  });

  it("knows every `POST` action segment of the backend", () => {
    // `apps/platform_admin` `@action`-и DRF надорад (ҳама `APIView`-анд),
    // бинобар ин сегментҳо аз худи роҳҳо гирифта мешаванд.
    expect(actionSegments(VIEWS, VIEWS_SUPPORT)).toEqual([]);
    const fromPaths = BACKEND_PATHS
      // Сарҳади сессия (`auth/**`, `me/`) амали ЗАХИРА нест: он решаи номдори
      // ХУДРО дорад (`PLATFORM_AUTH_ROOT`, `PLATFORM_ME_ROOT`) ва тести
      // алоҳида онро сатр ба сатр месанҷад. Кашидани `login`/`me` ба
      // `PLATFORM_ACTIONS` маънои онро медошт, ки як `GET` дар рӯйхати
      // «сегментҳои `POST`» нишинад.
      .filter((path) => !path.startsWith("auth/") && path !== "me/")
      .map((path) => path.split("/").filter(Boolean).pop() ?? "")
      .filter((segment) => !segment.startsWith("<"))
      .filter(
        (segment) =>
          ![
            "dashboard",
            "members",
            "audit",
            "support-sessions",
            "companies",
            // Захираҳои мавҷи биллинг: ин сегментҳо РЕША-и захираанд, на
            // амали `POST` (`plans/` ҳам `GET`, ҳам `POST` дорад; се роҳи
            // дигар танҳо `GET`). Танҳо `archive` ва `reorder` амали
            // ҳақиқианд ва маҳз онҳо дар `PLATFORM_ACTIONS` мемонанд.
            "plans",
            "subscriptions",
            "invoices",
            "payments",
            "summary",
            // Захираҳои Phase 17: `operations/` худаш ҷамъбастро медиҳад ва
            // панҷ зерроҳи он низ РЕША-и рӯйхатанд, на амали `POST`. Танҳо
            // `resolve` амали ҳақиқист.
            "operations",
            "attention",
            "health",
            "webhook-deliveries",
            "notification-deliveries",
            "task-failures",
            "analytics",
          ].includes(segment)
      );
    expect(new Set(fromPaths)).toEqual(new Set(tsConstArray(ALL_CLIENT, "PLATFORM_ACTIONS")));
  });

  it("uses PATCH for exactly one resource — the plan catalogue", () => {
    // *** ЧАРО ИН ТЕСТ АЗ «ҲЕҶ PATCH НЕСТ» БА «ЯК PATCH ҲАСТ» ИВАЗ ШУД ***
    // То мавҷи 11.18 ҳеҷ view-и апп навсозии қисман надошт ва сеам ошкоро
    // `patch`-ро эълон намекард. `PlatformPlanDetailView.patch` ЯГОНА
    // истиснои ҳозира аст. Гейт ҳоло ду тарафро мебандад: `patch` бояд
    // БОШАД (вагарна муҳаррири план кор намекунад) ва он бояд ТАНҲО дар
    // `plans.ts` истифода шавад — ҳар файли дигари домен бо `patch` маънои
    // роҳи бе пуштибонии backend дорад.
    expect(CLIENT_CODE).toMatch(/\bpatch</);
    expect(VIEWS_PLANS).toMatch(/\n {4}def patch\(/);

    const patchFiles = CLIENT_FILES.filter((name) =>
      /\bhttp\.patch</.test(codeOnly(clientFile(name)))
    );
    expect(patchFiles).toEqual(["plans.ts"]);
  });

  it("uses no PUT anywhere and no `withVersion` helper", () => {
    // `PUT` дар ҳеҷ view-и апп вуҷуд надорад ва `withVersion`-и сеами умумӣ
    // низ: ягона майдони версия (`expected_version`-и `change-plan/`) дар
    // БАДАНИ ошкори типшуда меравад, на дар ёвари универсалӣ, ки онро ба ҳар
    // дархост мечаспонад.
    expect(CLIENT_CODE).not.toMatch(/\bput</);
    expect(CLIENT_CODE).not.toContain("withVersion");
    expect(VIEWS).not.toMatch(/\n {4}def (patch|put)\(/);
    expect(VIEWS_SUPPORT).not.toMatch(/\n {4}def (patch|put)\(/);
    expect(VIEWS_PLANS).not.toMatch(/\n {4}def put\(/);
    expect(VIEWS_BILLING).not.toMatch(/\n {4}def (patch|put|delete)\(/);
    expect(VIEWS_OPERATIONS).not.toMatch(/\n {4}def (patch|put|delete)\(/);
    expect(VIEWS_ANALYTICS).not.toMatch(/\n {4}def (patch|put|post|delete)\(/);
  });

  it("carries `expected_version` on exactly one path — change-plan", () => {
    // *** ЧАРО ИН ТЕСТ АЗ «ҲЕҶ ВЕРСИЯ НЕСТ» БА «ЯК ВЕРСИЯ ҲАСТ» ИВАЗ ШУД ***
    // То Phase 17.2 ҳеҷ модели домен `row_version` надошт ва даъвои «ҳеҷ
    // `expected_version` лозим нест» рост буд. Ҳоло `Subscription` аз
    // `VersionedModel` мерос мегирад, `subscription_rows` `row_version`-ро
    // мефиристад ва `PlatformChangePlanSerializer` онро ҲАТМӢ мехонад.
    // Пешфарзи «версияи охирин» дар мизоҷ ин ҳимояро хомӯш мекард.
    expect(SERIALIZERS_BILLING).toMatch(/expected_version = serializers\.IntegerField\(\)/);
    expect(SERVICES_BILLING).toMatch(/"row_version"/);
    expect(interfaceKeys(ALL_TYPES, "PlatformChangePlanBody")).toContain("expected_version");
    expect(interfaceKeys(ALL_TYPES, "PlatformSubscriptionRow")).toContain("row_version");

    // Ва ҳеҷ бадани ДИГАРИ домен онро надорад — вагарна сервер майдони
    // бегонаро хомӯшона мепартофт (дурӯғи қарордод).
    for (const name of [
      "PlatformCancelSubscriptionBody",
      "PlatformReactivateSubscriptionBody",
      "PlatformInvoiceCreateBody",
      "PlatformPaymentCreateBody",
      "PlatformVoidInvoiceBody",
      "PlatformTaskFailureResolveBody",
    ]) {
      expect(interfaceKeys(ALL_TYPES, name)).not.toContain("expected_version");
    }
  });

  it("declares no DELETE for plans — archive is the only removal path", () => {
    // Се қулф дар се қабат: (1) `urls.py` барои план ҳеҷ роҳи `DELETE`
    // надорад; (2) `views_plans.py` метод-и `delete` надорад — 405 меояд,
    // на 404; (3) `Plan.delete()`-и модел `ValidationError` мепартояд.
    // Мизоҷ бояд ҳамон қадар қатъӣ бошад: як методи `remove` дар
    // `plans.ts` ба саҳифа ваъдаи тугмаи ҳатман афтанда медод.
    expect(VIEWS_PLANS).not.toMatch(/\n {4}def delete\(/);
    expect(codeOnly(clientFile("plans.ts"))).not.toMatch(/http\.del\(/);
    expect(SUBSCRIPTION_MODELS).toMatch(/def delete\(self, \*args, \*\*kwargs\)/);
    expect(declaredPaths(URLPATTERNS_BLOCK)).toContain("plans/<uuid:plan_id>/archive/");
  });

  it("mirrors the billing mutations that DO exist — and only those", () => {
    // *** ЭЗОҲИ КӮҲНАИ «САРҲАДИ ПЛАТФОРМА ТАНҲО ХОНИШ АСТ» БАРТАРАФ ШУД ***
    // Пештар ин тест талаб мекард, ки `billing.ts` ҳеҷ `post` надошта бошад
    // ва саҳифаҳо ба ҷои тугма истиноди «Кушодани ширкат» диҳанд. Он қарор
    // дар амал ду сӯрохӣ кушода буд: пардохти ДАСТӢ ягона модели пардохти
    // воқеии система аст ва оператор роҳи сабти он надошт, ва «Кушодани
    // ширкат» ҳеҷ ҷо намебурд (сарҳади tenant-ӣ `request.company` мехоҳад,
    // ки оператори платформа надорад).
    //
    // Гейт ҳоло ДУ тарафро мебандад: панҷ амал бояд БОШАНД ва `mark-paid`
    // бояд НАБОШАД.
    const billing = codeOnly(clientFile("billing.ts"));
    for (const required of ["change-plan/", "cancel/", "reactivate/", "issue/", "void/"]) {
      expect(billing).toContain(required);
    }
    // Ҳисобнома тавассути сабти ПАРДОХТ пардохта мешавад, на бо байрақи
    // дастӣ: маҳз ҳамин `amount_paid`-и модел ва дафтари пардохтро мувофиқ
    // нигоҳ медорад.
    expect(billing).not.toContain("mark-paid");
    expect(URLPATTERNS_BLOCK).not.toContain("mark-paid");

    // `billing/summary/` саҳифаи ҲИСОБОТӢ мемонад ва ҳеҷ гоҳ набояд навиштан
    // қабул кунад — дарвозаи он ҳамоно `ReadOnlyPlatformPermission` аст.
    expect(VIEWS_BILLING).toContain("ReadOnlyPlatformPermission");
    expect(VIEWS_BILLING).toMatch(
      /class PlatformBillingSummaryView\(_BillingReadView\)/
    );
  });

  it("keeps the financial invariants in `services_billing`, never in the console", () => {
    // Панҷ инварианти молиявӣ (рақамгузорӣ, замми `amount_paid`,
    // `draft → open → paid`, ҳимояи такрори пардохт, огоҳинома) дар ЯК ҷо
    // мемонанд. `services_billing_ops` онҳоро ДАЪВАТ мекунад ва танҳо сатри
    // аудити платформа илова менамояд — агар рӯзе он худаш маблағ ҳисоб
    // кунад, нусхаи дуюми ҳақиқат пайдо мешавад.
    expect(SERVICES_BILLING_OPS).toMatch(/sbilling\.(record_payment|create_invoice)\(/);
    expect(SERVICES_BILLING_OPS).toMatch(/ssub\.(change_plan|cancel|reactivate)\(/);
    // Ҳеҷ арифметикаи пул: на зарб, на ҷамъи `Decimal`.
    expect(SERVICES_BILLING_OPS).not.toMatch(/Decimal\([^)]*\)\s*[*+\-/]/);
  });

  it("declares the operations gate on its OWN permission code", () => {
    // `operations_view` аз `usage_view` ҶУДОст: якум савол дар бораи ХУДИ
    // система мепурсад, дуюм дар бораи муштарӣ. Ҳарду ҳозир ба ҳар се нақш
    // дода мешаванд, вале ҷудо кардани коди мавҷуда пас аз он ки касе онро
    // дорад, тағйири вайронкунанда мебуд — ҷудо ТАВАЛЛУД шудан арзон аст.
    expect(VIEWS_OPERATIONS).toContain("PlatformPermission.OPERATIONS_VIEW");
    expect(VIEWS_ANALYTICS).toContain("PlatformPermission.USAGE_VIEW");
    // Ягона амали НАВИШТи саҳифа `HasPlatformPermission` мехоҳад, на `ReadOnly`.
    expect(VIEWS_OPERATIONS).toMatch(
      /class PlatformTaskFailureResolveView\(PlatformBaseView\)[\s\S]*?HasPlatformPermission/
    );
  });

  it("keeps the attention feed unpaginated — and says so in the payload", () => {
    // *** ЧАРО ИН ГЕЙТ ***
    // Феҳрист дар ХОТИРА сохта мешавад ва барои ҳар код бо
    // `ATTENTION_FEED_LIMIT` бурида мегардад. Саҳифабандии он иллюзияи
    // пуррагӣ медод, бинобар ин backend `row_limit_per_code`-ро дар ҷавоб
    // мефиристад ва мизоҷ БОЯД онро дошта бошад — вагарна оператор «20
    // мушкил»-ро ҳамчун «ҳамагӣ 20 мушкил» мехонд.
    expect(VIEWS_OPERATIONS).toMatch(
      /class PlatformAttentionView[\s\S]*?class PlatformWebhookDeliveryListView/
    );
    expect(SERVICES_OPERATIONS).toMatch(/"row_limit_per_code": ATTENTION_FEED_LIMIT/);
    expect(interfaceKeys(ALL_TYPES, "PlatformAttentionFeed")).toContain("row_limit_per_code");
    // Мизоҷ онро бо `get` мегирад, на `getList`: ҷавоб `results`/`count`
    // надорад ва `getList` `undefined` медод.
    expect(codeOnly(clientFile("operations.ts"))).toMatch(
      /http\.get<PlatformAttentionFeed>/
    );
  });
});

// =============================================================================
// 3. Майдонҳои serializer -> калидҳои TypeScript
// =============================================================================

const DASHBOARD_FIELDS = [
  "companies",
  "subscriptions",
  "mrr",
  "arr",
  "currency",
  "new_companies_30d",
  "active_users",
  "storage_bytes",
  "generated_at",
];

const COMPANY_ROW_FIELDS = [
  "id",
  "name",
  "slug",
  "status",
  "owner_id",
  "owner_email",
  "plan_code",
  "subscription_status",
  "trial_ends_at",
  "user_count",
  "project_count",
  // Phase 17: то ин мавҷ `storage_bytes` ТАНҲО дар тафсилоти ширкат буд ва
  // саҳифаи «Истифода» дар сутуни ҳаҷм «—» мегузошт.
  "storage_bytes",
  "created_at",
  "last_activity_at",
];

const COMPANY_DETAIL_FIELDS = [
  "overview",
  "subscription",
  "usage",
  "users",
  "security",
  "audit",
];

const SUSPENSION_FIELDS = [
  "id",
  "company_id",
  "action",
  "reason",
  "actor_id",
  "metadata",
  "created_at",
];

const MEMBERSHIP_FIELDS = [
  "id",
  "user_id",
  "user_email",
  "role",
  "is_active",
  "granted_by_id",
  "granted_at",
  "revoked_at",
  "revoke_reason",
  "note",
];

const AUDIT_FIELDS = [
  "id",
  "action",
  "category",
  "severity",
  "source",
  "company_id",
  "actor_id",
  "entity_type",
  "entity_id",
  "entity_label",
  "reason",
  "metadata",
  "occurred_at",
];

const SUPPORT_SESSION_FIELDS = [
  "id",
  "actor_id",
  "target_user_id",
  "company_id",
  "reason",
  "consent_ref",
  "read_only",
  "expires_at",
  "revoked_at",
  "ended_reason",
  "is_live",
  "created_at",
];

const SUPPORT_TOKEN_FIELDS = ["session", "access", "refresh", "expires_at", "max_ttl_minutes"];

const CASES: readonly [string, string, string[]][] = [
  ["PlatformDashboardSerializer", "PlatformDashboard", DASHBOARD_FIELDS],
  ["PlatformCompanyRowSerializer", "PlatformCompanyRow", COMPANY_ROW_FIELDS],
  ["PlatformCompanyDetailSerializer", "PlatformCompanyDetail", COMPANY_DETAIL_FIELDS],
  ["CompanySuspensionSerializer", "PlatformCompanySuspension", SUSPENSION_FIELDS],
  ["PlatformMembershipSerializer", "PlatformMembership", MEMBERSHIP_FIELDS],
  ["PlatformAuditEventSerializer", "PlatformAuditEvent", AUDIT_FIELDS],
  ["SupportSessionSerializer", "SupportSession", SUPPORT_SESSION_FIELDS],
  ["SupportSessionTokenSerializer", "SupportSessionToken", SUPPORT_TOKEN_FIELDS],
  ["SupportSessionCreateSerializer", "SupportSessionCreateBody", [
    "company",
    "target_user",
    "reason",
    "consent_ref",
    "read_only",
    "ttl_minutes",
  ]],
  ["PlatformMembershipCreateSerializer", "PlatformMembershipCreateBody", [
    "user_id",
    "role",
    "note",
  ]],
  ["PlatformReasonSerializer", "PlatformSuspendBody", ["reason", "metadata"]],
  ["CompanyCountersSerializer", "PlatformCompanyCounters", [
    "total",
    "active",
    "suspended",
    "pending",
    "archived",
  ]],
  ["SubscriptionCountersSerializer", "PlatformSubscriptionCounters", [
    "total",
    "active",
    "trial",
    "past_due",
    "grace_period",
    "cancelled",
    "expired",
  ]],
];

/**
 * Serializer-ҳои САРҲАДИ СЕССИЯ — манбаи ҷудо (`serializers_platform_auth.py`).
 *
 * Ҷудоӣ қасдан аст: файли домен шакли МАЪЛУМОТ-ро тавсиф мекунад, ин ҷо
 * бошад парол ва рамзи 2FA мегузарад. Тест ҳамон ҷудоиро такрор мекунад, то
 * манбаи ҳар рӯйхат дар як нигоҳ маълум бошад.
 */
const AUTH_CASES: readonly [string, string, string[]][] = [
  ["PlatformLoginSerializer", "PlatformLoginBody", ["identifier", "password", "totp_code"]],
  ["PlatformMembershipInfoSerializer", "PlatformMembershipInfo", ["role", "granted_at"]],
  ["PlatformMeSerializer", "PlatformMe", ["user", "platform_membership", "permissions"]],
  ["PlatformSessionSerializer", "PlatformSession", [
    "user",
    "platform_membership",
    "permissions",
    "access",
    "csrf_token",
  ]],
  // Гардиш профилро аз нав НАМЕхонад: ду майдон, на шакли пурраи `me`.
  ["PlatformRefreshResponseSerializer", "PlatformRefreshResult", ["access", "csrf_token"]],
];

/**
 * Каталоги планҳо — манбаи ҷудо (`serializers_plans.py`).
 *
 * ДУ синфи навиштан ҳамон фарқи backend-ро такрор мекунанд:
 * `PlatformPlanCreateSerializer` майдонҳои БАДАН-ро эълон мекунад, вале
 * `PlatformPlanSerializer` (хониш) шаш майдони иловагӣ дорад, ки дар бадан
 * маъно надоранд (`id`, `archived_at`, `is_archived`, `active_subscriptions`,
 * `created_at`, `updated_at`). Мизоҷ низ ду тип дорад.
 */
const PLAN_CASES: readonly [string, string, string[]][] = [
  [
    "PlatformPlanSerializer",
    "PlatformPlan",
    [
      "id",
      "code",
      "name",
      "description",
      "billing_period",
      "monthly_price",
      "annual_price",
      "currency",
      "trial_days",
      "is_public",
      "is_active",
      "sort_order",
      "entitlements",
      "limits",
      "archived_at",
      "is_archived",
      "active_subscriptions",
      "created_at",
      "updated_at",
    ],
  ],
  [
    "PlatformPlanCreateSerializer",
    "PlatformPlanWriteBody",
    [
      "code",
      "name",
      "description",
      "billing_period",
      "monthly_price",
      "annual_price",
      "currency",
      "trial_days",
      "is_public",
      "is_active",
      "sort_order",
      "entitlements",
      "limits",
    ],
  ],
  ["PlatformPlanArchiveSerializer", "PlatformPlanArchiveBody", ["reason"]],
  ["PlatformPlanReorderItemSerializer", "PlatformPlanReorderItem", ["id", "sort_order"]],
  ["PlatformPlanReorderSerializer", "PlatformPlanReorderBody", ["items"]],
];

/** Биллинги платформа — манбаи ҷудо (`serializers_platform_billing.py`). */
const BILLING_CASES: readonly [string, string, string[]][] = [
  [
    "PlatformSubscriptionRowSerializer",
    "PlatformSubscriptionRow",
    [
      "id",
      "company_id",
      "company_name",
      "company_slug",
      "plan_code",
      "plan_name",
      "billing_period",
      "status",
      "is_trial",
      "trial_ends_at",
      "current_period_end",
      "cancel_at_period_end",
      "grace_until",
      "mrr",
      // Phase 17.2: `expected_version`-и `change-plan/` маҳз аз ин майдон
      // меояд — бе он мутатсия ҳамеша 409 мегирифт.
      "row_version",
      "created_at",
    ],
  ],
  [
    "PlatformInvoiceRowSerializer",
    "PlatformInvoiceRow",
    [
      "id",
      "number",
      "company_id",
      "company_name",
      "plan_code",
      "period_start",
      "period_end",
      "subtotal",
      "discount",
      "tax",
      "total",
      "amount_paid",
      "amount_due",
      "currency",
      "status",
      "issued_at",
      "due_date",
      "paid_at",
      "created_at",
    ],
  ],
  [
    "PlatformPaymentRowSerializer",
    "PlatformPaymentRow",
    [
      "id",
      "company_id",
      "company_name",
      "invoice_id",
      "invoice_number",
      "provider",
      "external_id",
      "amount",
      "currency",
      "status",
      "received_at",
      "reference",
      "failure_reason",
      "created_at",
    ],
  ],
  ["PlatformMoneyBucketSerializer", "PlatformMoneyBucket", ["count", "amount"]],
  [
    "PlatformPlanDistributionSerializer",
    "PlatformPlanDistributionRow",
    ["plan_code", "plan_name", "count", "mrr"],
  ],
  [
    "PlatformBillingSummarySerializer",
    "PlatformBillingSummary",
    [
      "mrr",
      "arr",
      "currency",
      "active_subscriptions",
      "trials_ending",
      "trials_ending_window_days",
      "overdue_invoices",
      "paid_this_month",
      "churn_count",
      "plan_distribution",
      "period_start",
      "period_end",
      "generated_at",
    ],
  ],
  // --- баданҳои мутатсия (17.2) ---
  [
    "PlatformInvoiceLineSerializer",
    "PlatformInvoiceLineInput",
    ["description", "quantity", "unit_price", "amount", "sort_order"],
  ],
  [
    "PlatformInvoiceCreateSerializer",
    "PlatformInvoiceCreateBody",
    [
      "company_id",
      "lines",
      "period_start",
      "period_end",
      "plan_code",
      "discount",
      "tax",
      "currency",
      "due_date",
      "issue",
    ],
  ],
  [
    "PlatformPaymentCreateSerializer",
    "PlatformPaymentCreateBody",
    [
      "company_id",
      "amount",
      "currency",
      "invoice_id",
      "external_id",
      "reference",
      "status",
      "failure_reason",
    ],
  ],
  ["PlatformVoidInvoiceSerializer", "PlatformVoidInvoiceBody", ["reason"]],
  [
    "PlatformChangePlanSerializer",
    "PlatformChangePlanBody",
    ["plan_code", "expected_version", "force", "reason"],
  ],
  [
    "PlatformCancelSubscriptionSerializer",
    "PlatformCancelSubscriptionBody",
    ["at_period_end", "reason"],
  ],
  [
    "PlatformReactivateSubscriptionSerializer",
    "PlatformReactivateSubscriptionBody",
    ["reason"],
  ],
];

/** Амалиёти платформа — манбаи ҷудо (`serializers_operations.py`). */
const OPERATIONS_CASES: readonly [string, string, string[]][] = [
  [
    "PlatformOperationsSummarySerializer",
    "PlatformOperationsSummary",
    [
      "window_hours",
      "webhook_endpoints_total",
      "webhook_endpoints_disabled",
      "webhook_endpoints_paused",
      "webhook_deliveries_total",
      "webhook_deliveries_succeeded",
      "webhook_deliveries_failed",
      "webhook_deliveries_exhausted",
      "notification_attempts_total",
      "notification_attempts_sent",
      "notification_attempts_failed",
      "notification_attempts_deferred",
      "task_failures_open",
      "task_failures_resolved",
      "api_keys_expiring_soon",
      "api_key_expiry_window_days",
      "generated_at",
    ],
  ],
  [
    "PlatformAttentionRowSerializer",
    "PlatformAttentionRow",
    [
      "code",
      "severity",
      "object_type",
      "object_id",
      "object_label",
      "context",
      "company_id",
      "company_name",
    ],
  ],
  [
    "PlatformAttentionFeedSerializer",
    "PlatformAttentionFeed",
    ["items", "total", "by_severity", "window_hours", "row_limit_per_code", "generated_at"],
  ],
  [
    "PlatformWebhookDeliveryRowSerializer",
    "PlatformWebhookDeliveryRow",
    [
      "id",
      "company_id",
      "company_name",
      "endpoint_id",
      "endpoint_name",
      "event_code",
      "status",
      "attempt_count",
      "response_status",
      "error_message",
      "duration_ms",
      "next_attempt_at",
      "completed_at",
      "created_at",
    ],
  ],
  [
    "PlatformNotificationDeliveryRowSerializer",
    "PlatformNotificationDeliveryRow",
    [
      "id",
      "company_id",
      "company_name",
      "notification_id",
      "notification_type",
      "recipient_id",
      "channel",
      "provider",
      "status",
      "attempt",
      "error_code",
      "scheduled_for",
      "sent_at",
      "failed_at",
      "created_at",
    ],
  ],
  [
    "PlatformTaskFailureRowSerializer",
    "PlatformTaskFailureRow",
    [
      "id",
      "task_name",
      "queue",
      "exception_class",
      "exception_message",
      "last_task_id",
      "occurrences",
      "first_seen_at",
      "last_seen_at",
      "resolved_at",
      "resolved_by_id",
      "resolve_note",
    ],
  ],
  ["PlatformTaskFailureResolveSerializer", "PlatformTaskFailureResolveBody", ["note"]],
  [
    "PlatformHealthCheckSerializer",
    "PlatformHealthCheck",
    ["ok", "detail", "latency_ms", "worker_count", "workers", "timeout_seconds"],
  ],
  ["PlatformHealthSerializer", "PlatformHealth", ["status", "checks", "degraded", "checked_at"]],
];

/** Аналитикаи платформа — манбаи ҷудо (`serializers_analytics.py`). */
const ANALYTICS_CASES: readonly [string, string, string[]][] = [
  ["PlatformMonthPointSerializer", "PlatformMonthPoint", ["month", "count"]],
  [
    "PlatformConversionSerializer",
    "PlatformTrialConversion",
    ["cohort", "converted", "rate", "window_months", "window_start"],
  ],
  [
    "PlatformUsageDistributionSerializer",
    "PlatformUsageDistributionRow",
    ["metric", "companies", "total", "average"],
  ],
  [
    "PlatformAnalyticsPlanSerializer",
    "PlatformAnalyticsPlanRow",
    ["plan_code", "plan_name", "count", "mrr"],
  ],
  [
    "PlatformAnalyticsSerializer",
    "PlatformAnalytics",
    [
      "window_months",
      "companies_by_month",
      "subscriptions_by_month",
      "trial_conversion",
      "active_subscriptions",
      "mrr",
      "arr",
      "currency",
      "churn_by_month",
      "plan_distribution",
      "overdue_invoices",
      "usage_distribution",
      "generated_at",
    ],
  ],
];

describe("platform serializer contract", () => {
  it.each(CASES)("%s == %s", (serializer, tsName, fields) => {
    expect(serializerFields(SERIALIZERS, serializer).sort()).toEqual([...fields].sort());
    expect(interfaceKeys(ALL_TYPES, tsName).sort()).toEqual([...fields].sort());
  });

  it.each(AUTH_CASES)("%s == %s", (serializer, tsName, fields) => {
    expect(serializerFields(AUTH_SERIALIZERS, serializer).sort()).toEqual([...fields].sort());
    expect(interfaceKeys(ALL_TYPES, tsName).sort()).toEqual([...fields].sort());
  });

  it.each(PLAN_CASES)("%s == %s", (serializer, tsName, fields) => {
    expect(serializerFields(SERIALIZERS_PLANS, serializer).sort()).toEqual([...fields].sort());
    expect(interfaceKeys(ALL_TYPES, tsName).sort()).toEqual([...fields].sort());
  });

  it.each(BILLING_CASES)("%s == %s", (serializer, tsName, fields) => {
    expect(serializerFields(SERIALIZERS_BILLING, serializer).sort()).toEqual([...fields].sort());
    expect(interfaceKeys(ALL_TYPES, tsName).sort()).toEqual([...fields].sort());
  });

  it.each(OPERATIONS_CASES)("%s == %s", (serializer, tsName, fields) => {
    expect(serializerFields(SERIALIZERS_OPERATIONS, serializer).sort()).toEqual(
      [...fields].sort()
    );
    expect(interfaceKeys(ALL_TYPES, tsName).sort()).toEqual([...fields].sort());
  });

  it.each(ANALYTICS_CASES)("%s == %s", (serializer, tsName, fields) => {
    expect(serializerFields(SERIALIZERS_ANALYTICS, serializer).sort()).toEqual([...fields].sort());
    expect(interfaceKeys(ALL_TYPES, tsName).sort()).toEqual([...fields].sort());
  });

  it("never exposes customer CONTENT through the cross-tenant operations rows", () => {
    // *** ҚОИДАИ PII-и §17.6 ***
    // Панел аз болои ҳамаи муштариён меистад ва оператор ҳуқуқи дидани
    // МАЗМУНи муштариро надорад. `fields = "__all__"` рӯзе ҳамаашро
    // мебаровард ва ҳеҷ кас инро дар review намедид — рӯйхати ошкори майдон
    // ҳамон домро мебандад, ва ин ҷо он қулф мешавад.
    const webhook = interfaceKeys(ALL_TYPES, "PlatformWebhookDeliveryRow");
    for (const secret of ["payload", "response_snippet", "url", "secret"]) {
      expect(webhook).not.toContain(secret);
    }
    const notification = interfaceKeys(ALL_TYPES, "PlatformNotificationDeliveryRow");
    for (const secret of ["title", "body", "data", "recipient_email", "email"]) {
      expect(notification).not.toContain(secret);
    }
    // Ҳамон қоида дар худи serializer-и Python низ ҳаст. Санҷиш ба МАЙДОН
    // мебандад, на ба матн: ибораи `fields = "__all__"` дар docstring-и
    // модул ҲАСТ ва маҳз он тавзеҳ медиҳад, ки чаро ҳар майдон дастӣ эълон
    // мешавад — ҷустуҷӯи он дар тамоми файл ҳамон эзоҳро сурх мекард.
    expect(SERIALIZERS_OPERATIONS).not.toMatch(/^ {4}fields = /m);
    expect(SERIALIZERS_OPERATIONS).not.toMatch(/^ {4}payload =/m);
    expect(SERIALIZERS_OPERATIONS).not.toMatch(/^ {4}(title|body) =/m);
    // `ModelSerializer` дар ин файл умуман набояд бошад.
    expect(SERIALIZERS_OPERATIONS).not.toContain("ModelSerializer)");
  });

  it("keeps `PlatformPlanUpdateSerializer` a loosened copy of the create body", () => {
    // Бадани `PATCH` ҳамон майдонҳоро дорад, вале ҳеҷ кадомашон ҳатмӣ нест
    // (мерос + `required=False`). Мизоҷ як типи `PlatformPlanWriteBody` бо
    // ҳама майдони ихтиёрӣ дорад ва ҳарду ҳолатро мепӯшонад — ду типи қариб
    // якхела намесозад.
    expect(serializerFields(SERIALIZERS_PLANS, "PlatformPlanUpdateSerializer").sort()).toEqual(
      serializerFields(SERIALIZERS_PLANS, "PlatformPlanCreateSerializer").sort()
    );
    expect(SERIALIZERS_PLANS).toMatch(
      /class PlatformPlanUpdateSerializer\(PlatformPlanCreateSerializer\)/
    );
  });

  it("keeps `code` immutable after creation — the client strips it on PATCH", () => {
    // `Subscription.plan_code` ва `BillingInvoice.plan_code` нусхаи МУНҶАМИДи
    // ҳамин сатранд: ивази код ҳисобномаи кӯҳнаро ба коде мебаст, ки дигар
    // вуҷуд надорад. Backend 400 (`immutable`) медиҳад ва мизоҷ умуман
    // намефиристад — ду қулф, на як.
    expect(SERVICES_PLANS).toContain('"code": "immutable"');
    expect(codeOnly(clientFile("plans.ts"))).toContain("withoutCode(body)");
  });

  it("keeps every platform money field a string — no `number` reaches the page", () => {
    // Ҳамаи майдонҳои пулии биллинг тавассути `_money_field()` эълон
    // мешаванд ва он ҳамеша `DecimalField(16, 2)` месозад.
    expect(SERIALIZERS_BILLING).toMatch(/serializers\.DecimalField\(max_digits=16/);
    expect(typesFile("invoice.ts")).not.toMatch(/(total|subtotal|amount_due): number/);
    expect(typesFile("subscription.ts")).not.toMatch(/mrr: number/);
    expect(typesFile("plan.ts")).not.toMatch(/(monthly_price|annual_price): number/);
    expect(typesFile("billingSummary.ts")).not.toMatch(/(mrr|arr|amount): number/);
  });

  it("never leaks `refresh` into the login response body", () => {
    // Refresh ТАНҲО дар cookie-и HttpOnly мезияд. Як майдони «қулай» дар
    // бадан тамоми модели ҳимоя аз XSS-ро бекор мекард.
    expect(serializerFields(AUTH_SERIALIZERS, "PlatformSessionSerializer")).not.toContain(
      "refresh"
    );
    expect(interfaceKeys(ALL_TYPES, "PlatformSession")).not.toContain("refresh");
  });

  it("keeps mrr/arr as strings — no numeric type ever reaches the page", () => {
    // `DecimalField(max_digits=16, decimal_places=2)` дар serializer сатр
    // мефиристад. Агар тип онро `number` мекард, `JSON.parse` рақами
    // шинокунанда месохт ва ҳисоботи молиявии платформа бо худаш баҳс
    // мекард — ниг. `services_dashboard.subscription_monthly_amount`.
    expect(SERIALIZERS).toMatch(/mrr = serializers\.DecimalField/);
    expect(SERIALIZERS).toMatch(/arr = serializers\.DecimalField/);
    const dashboard = typesFile("dashboard.ts");
    expect(dashboard).toMatch(/\n {2}mrr: DecimalString;/);
    expect(dashboard).toMatch(/\n {2}arr: DecimalString;/);
    expect(dashboard).not.toMatch(/mrr: number/);
    expect(dashboard).not.toMatch(/arr: number/);
  });

  it("never parses money in the client layer", () => {
    for (const forbidden of ["parseFloat", "parseInt", "Number.parseFloat"]) {
      expect(CLIENT_CODE).not.toContain(forbidden);
    }
  });
});

// =============================================================================
// 4. Enum-ҳо
// =============================================================================

describe("platform enums", () => {
  it("mirrors `PlatformMembership.Role`", () => {
    expect(textChoices(MODELS, "PlatformMembership.Role")).toEqual([]);
    // `Role` қиматҳои худро аз `PlatformRole` мегирад
    // (`SUPER_ADMIN = PlatformRole.SUPER_ADMIN, "Super admin"`), бинобар ин
    // `textChoices` (ки литерали сатрӣ мекобад) холӣ бармегардад — ва маҳз
    // ҳамин далели он аст, ки манбаи ягона `constants.py` мебошад.
    expect(Object.values(ROLE_MAP)).toEqual(tsConstArray(ALL_TYPES, "PLATFORM_ROLES"));
  });

  it("mirrors `CompanySuspension.Action`", () => {
    expect(textChoices(MODELS, "CompanySuspension.Action")).toEqual(["suspended", "reactivated"]);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_SUSPENSION_ACTIONS")).toEqual([
      "suspended",
      "reactivated",
    ]);
  });

  it("mirrors `USAGE_METRICS` of services_companies", () => {
    expect(pythonTuple(SERVICES_COMPANIES, "USAGE_METRICS")).toEqual([
      "users",
      "projects",
      "units",
      "storage_bytes",
    ]);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_USAGE_METRICS")).toEqual([
      "users",
      "projects",
      "units",
      "storage_bytes",
    ]);
  });

  it("mirrors `BillingPeriod` of apps/subscriptions", () => {
    // Давра дар МОДЕЛИ обуна зиндагӣ мекунад, на дар `platform_admin`:
    // консол каталоги ҳамон планҳоро идора мекунад, ки муштарӣ мехарад.
    expect(textChoices(SUBSCRIPTION_MODELS, "BillingPeriod")).toEqual(["monthly", "annual"]);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_BILLING_PERIODS")).toEqual(["monthly", "annual"]);
  });

  it("mirrors `InvoiceStatus` in order", () => {
    // `open` ва `past_due` ҶУДОанд (аввалӣ ҳанӯз дар мӯҳлат аст), `void` ва
    // `refunded` низ (аввалӣ «ҳуҷҷат хато буд», дуюмӣ «пул баргардонида
    // шуд»). Омехтани онҳо ҳисоботи қарзро бемаъно мекард.
    const expected = ["draft", "open", "paid", "past_due", "void", "refunded"];
    expect(textChoices(BILLING_MODELS, "InvoiceStatus")).toEqual(expected);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_INVOICE_STATUSES")).toEqual(expected);
  });

  it("mirrors `PaymentStatus` in order", () => {
    const expected = ["pending", "succeeded", "failed", "refunded"];
    expect(textChoices(BILLING_MODELS, "PaymentStatus")).toEqual(expected);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_PAYMENT_STATUSES")).toEqual(expected);
  });

  it("mirrors the registered billing providers", () => {
    // Ҳозир ЯГОНА `manual` сабт шудааст ва provider-и «истеҳсолии» қалбакӣ
    // ҚАСДАН сохта нашуд (ниг. docstring-и `billing_providers.py`). UI маҳз
    // ҳамин рӯйхатро барои нишонаи «дастӣ» истифода мебарад.
    expect(BILLING_PROVIDERS).toMatch(/\n {4}code = "manual"/);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_PAYMENT_PROVIDERS")).toEqual(["manual"]);
  });

  it("mirrors the plan feature and limit registries through the saas types", () => {
    // *** ЧАРО КОНСОЛ РӮЙХАТИ ХУДРО НАМЕСОЗАД ***
    // `FEATURE_CODES`/`LIMIT_CODES` дар `packages/types/src/saas/common.ts`
    // аллакай ойинаи `feature_registry.py`/`limit_registry.py` мебошанд ва
    // тести қарордоди домени `saas` онҳоро сатр ба сатр месанҷад. Нусхаи
    // дуюм дар домени `platform` маънои ду манбаи ҳақиқат ва рӯзе ду рӯйхати
    // гуногуни чекбокс дошт. Ин ҷо танҳо тасдиқ мешавад, ки ҳарду реестр
    // ҳамон шумораи кодро доранд, ки муҳаррири план интизор аст.
    const registryFeatures = Array.from(
      subscriptionsFile("feature_registry.py").matchAll(/^\s{4}([A-Z_]+): Final = "([a-z_]+)"/gm)
    ).map((hit) => hit[2] ?? "");
    const registryLimits = Array.from(
      subscriptionsFile("limit_registry.py").matchAll(/^\s{4}([A-Z_]+): Final = "([a-z_]+)"/gm)
    ).map((hit) => hit[2] ?? "");
    expect(registryFeatures).toHaveLength(14);
    expect(registryLimits).toEqual([
      "users",
      "projects",
      "units",
      "storage_bytes",
      "api_requests_month",
      "custom_domains",
    ]);

    const saasCommon = readSource(
      join(REPO_ROOT, "frontend", "packages", "types", "src", "saas", "common.ts")
    );
    expect(tsConstArray(saasCommon, "FEATURE_CODES")).toEqual(registryFeatures);
    expect(tsConstArray(saasCommon, "LIMIT_CODES")).toEqual(registryLimits);
  });

  it("mirrors the operations enums of the integrations and notifications apps", () => {
    // Ҳеҷ кадоми ин enum-ҳо дар `platform_admin` НЕСТ ва набояд бошад:
    // панел ба ҷадвалҳои бегона нигоҳ мекунад. Аз ин рӯ манбаъ маҳз ҳамон
    // апп-ҳоянд — нусхаи дуюм рӯзе ду рӯйхати гуногуни филтр месохт.
    const webhookModels = readSource(
      join(REPO_ROOT, "backend", "apps", "integrations", "models_webhook.py")
    );
    expect(textChoices(webhookModels, "WebhookDeliveryStatus")).toEqual([
      "pending",
      "delivering",
      "succeeded",
      "failed",
      "exhausted",
      "dropped",
    ]);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_WEBHOOK_DELIVERY_STATUSES")).toEqual([
      "pending",
      "delivering",
      "succeeded",
      "failed",
      "exhausted",
      "dropped",
    ]);

    // `DeliveryAttempt.Status`/`Channel` дар `apps/notifications/models.py`
    // мезиянд, вале `Notification.Status` низ ҳамон номро дорад — бинобар ин
    // номи ПУРРА дода мешавад (`textChoices` синфи волидро ҳал мекунад).
    const notificationModels = readSource(
      join(REPO_ROOT, "backend", "apps", "notifications", "models.py")
    );
    expect(textChoices(notificationModels, "DeliveryAttempt.Channel")).toEqual([
      "in_app",
      "email",
      "sms",
    ]);
    // `skipped_demo` ҳолати ПАНҶУМ аст ва он ҳатман дар рӯйхат мемонад:
    // «канал дар ин насб намоишӣ аст ва паём ҳеҷ ҷо нарафт» на `sent` аст,
    // на `failed` — ва оператор бояд маҳз ҳаминро бубинад.
    expect(textChoices(notificationModels, "DeliveryAttempt.Status")).toEqual([
      "pending",
      "deferred",
      "sent",
      "failed",
      "skipped_demo",
    ]);
    // Ду `Status` ҳақиқатан ҶУДОанд — вагарна санҷиши болоӣ бемаъно мебуд.
    expect(textChoices(notificationModels, "Notification.Status")).toEqual(["unread", "read"]);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_NOTIFICATION_CHANNELS")).toEqual([
      "in_app",
      "email",
      "sms",
    ]);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_NOTIFICATION_ATTEMPT_STATUSES")).toEqual([
      "pending",
      "deferred",
      "sent",
      "failed",
      "skipped_demo",
    ]);
  });

  it("mirrors the attention codes and severities of `services_overview`", () => {
    // Матни худсохти backend ба UI дода намешавад: фронт бо коди устувор
    // тарҷумаи худро интихоб мекунад. Ҳар коди нави Python бе тарҷума
    // мемонд — ва маҳз ин ҷо ошкор мешавад.
    const overview = readSource(
      join(REPO_ROOT, "backend", "apps", "integrations", "services_overview.py")
    );
    const severities = Array.from(
      overview
        .slice(overview.indexOf("class AttentionSeverity:"), overview.indexOf("class AttentionCode:"))
        .matchAll(/^ {4}[A-Z_]+ = "([a-z_]+)"/gm)
    ).map((hit) => hit[1] ?? "");
    expect(severities).toEqual(["critical", "warning", "info"]);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_ATTENTION_SEVERITIES")).toEqual(severities);

    const codesBlock = overview.slice(overview.indexOf("class AttentionCode:"));
    const codes = Array.from(
      codesBlock.slice(0, codesBlock.indexOf("\n# ")).matchAll(/^ {4}[A-Z_]+ = "([a-z_]+)"/gm)
    ).map((hit) => hit[1] ?? "");
    expect(new Set(tsConstArray(ALL_TYPES, "PLATFORM_ATTENTION_CODES"))).toEqual(new Set(codes));
  });

  it("mirrors the deep health check names", () => {
    // Тартиби намоиш аз рӯйхати ошкор меояд, на аз `Object.keys(checks)`:
    // тартиби JSON қарордоди эътимоднок нест.
    const checks = readSource(join(REPO_ROOT, "backend", "apps", "health", "checks.py"));
    const open = checks.indexOf("checks = {", checks.indexOf("def deep_status("));
    // Танҳо литерали `checks = { … }`: ҷавоби `return {…}`-и ҳамон функсия
    // низ калидҳои 8-фосилаӣ дорад (`status`, `degraded`, `checked_at`).
    const block = checks.slice(open, checks.indexOf("\n    }", open));
    const names = Array.from(block.matchAll(/^ {8}"([a-z_]+)": /gm)).map((hit) => hit[1] ?? "");
    expect(names).toEqual(["database", "cache", "broker", "storage", "celery_workers"]);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_HEALTH_CHECKS")).toEqual(names);
  });

  it("keeps the support-session TTL bounds identical to Python", () => {
    const max = /SUPPORT_SESSION_MAX_TTL_MINUTES: Final\[int\] = (\d+)/.exec(CONSTANTS);
    const fallback = /SUPPORT_SESSION_DEFAULT_TTL_MINUTES: Final\[int\] = (\d+)/.exec(CONSTANTS);
    expect(max?.[1]).toBe("60");
    expect(fallback?.[1]).toBe("30");
    const common = typesFile("common.ts");
    expect(common).toMatch(/SUPPORT_SESSION_MAX_TTL_MINUTES = 60;/);
    expect(common).toMatch(/SUPPORT_SESSION_DEFAULT_TTL_MINUTES = 30;/);
  });
});

// =============================================================================
// 5. Кодҳои хато
// =============================================================================

const ERROR_CODES = [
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

describe("platform error contract", () => {
  it("mirrors `PLATFORM_ERROR_CLASSES` in order", () => {
    expect(platformErrorCodes(ERRORS_PLATFORM, EXCEPTION_CODES)).toEqual(ERROR_CODES);
    expect(tsConstArray(ALL_TYPES, "PLATFORM_ERROR_CODES")).toEqual(ERROR_CODES);
  });

  it("registers every code in the central `ErrorCode` table", () => {
    const known = new Set(Object.values(ERROR_CODE_MAP));
    expect(ERROR_CODES.filter((code) => !known.has(code))).toEqual([]);
  });

  it("keeps the two `409` conflicts distinguishable", () => {
    // `company_already_suspended` ва `company_not_suspended` ҳарду 409-анд,
    // вале ҳолати комилан гуногунро ифода мекунанд. UI бояд ҳар кадомро бо
    // матни ҶУДО нишон диҳад — вагарна оператор намефаҳмид, ки чаро тугма
    // кор накард.
    expect(API_ERRORS).toMatch(/ErrorCode\.COMPANY_ALREADY_SUSPENDED: 409/);
    expect(API_ERRORS).toMatch(/ErrorCode\.COMPANY_NOT_SUSPENDED: 409/);
  });

  it("keeps `platform_mfa_required` a 403 and missing access a 404", () => {
    // Ин ҷудоӣ асоси гейти login-и консол аст: 404 маънои «ҳақ надорӣ» ва
    // 403 маънои «2FA-ро фаъол кун»-ро дорад. Омехтани онҳо корбарро ба
    // роҳи хато мебурд.
    expect(API_ERRORS).toMatch(/ErrorCode\.PLATFORM_MFA_REQUIRED: 403/);
    expect(EXCEPTIONS).toMatch(/class PlatformMFARequired\(AppError\):\n {4}code = ErrorCode\.PLATFORM_MFA_REQUIRED\n {4}http_status = 403/);
    // Дарвоза барои корбари бе узвият маҳз `NotFound` мепартояд.
    expect(platformFile("permissions_platform.py")).toMatch(/raise err\.NotFound\(\)/);
  });
});

// =============================================================================
// 6. Сарҳади сессия ва cookie
// =============================================================================

describe("platform session boundary", () => {
  it("keeps the support cookie on its own path", () => {
    // Cookie-и `bh_support_refresh` бо роҳи `/api/v1/platform/` мезияд ва
    // браузер онро ба `/api/v1/auth/**` умуман намефиристад — ду сарҳади
    // ҷудо. Ҳар тағйири ин роҳ маънои дубораи бархӯрди сессия дошт.
    expect(COOKIES).toMatch(/SUPPORT_REFRESH_COOKIE = "bh_support_refresh"/);
    expect(COOKIES).toMatch(/SUPPORT_COOKIE_PATH = "\/api\/v1\/platform\/"/);
    expect(COOKIES).toMatch(/SUPPORT_CSRF_COOKIE = "bh_support_csrf"/);
  });

  it("gives the console login its OWN cookie, separate from support", () => {
    // *** ҚАРЗИ ПӮШИДАШУДА (11.W4-A) ***
    // Пештар ин ҷо тести «қарзи ошкор» меистод: `apps/platform_admin/urls.py`
    // ҳеҷ `auth/` надошт ва консол cookie-и КОРМАНДИИ `bh_refresh`-ро
    // истифода мебурд — як сессия байни dashboard ва консол. Ҳоло сарҳад
    // ҷудост ва тест ҳамон ҷудоиро НИГОҲ медорад.
    expect(COOKIES).toMatch(/PLATFORM_REFRESH_COOKIE = "bh_platform_refresh"/);
    expect(COOKIES).toMatch(
      /PLATFORM_REFRESH_COOKIE_PATH = "\/api\/v1\/platform\/auth\/"/
    );
    expect(COOKIES).toMatch(/PLATFORM_CSRF_COOKIE = "bh_platform_csrf"/);
    // *** ЧАРО МАҲЗ `"/"` ВА НА `/api/v1/platform/` (ислоҳи QA-и зиндаи 11) ***
    // Cookie-и CSRF-ро ХУДИ JS мехонад ва дар сарлавҳа бармегардонад.
    // Саҳифаҳои консол дар `/platform/**` мезияанд, яъне бо роҳи танги
    // `/api/v1/platform/` браузер онро ба ҳуҷҷат УМУМАН намедод ва консол
    // ҳангоми ҳар refresh сессияро гум мекард. Ҳимоя аз ин суст намешавад:
    // калиди ҳақиқӣ `bh_platform_refresh`-и `HttpOnly` аст, ки роҳи танги
    // худро (`/api/v1/platform/auth/`) нигоҳ медорад — ва тести боло маҳз
    // ҳамон роҳро қулф мекунад.
    expect(COOKIES).toMatch(/PLATFORM_CSRF_COOKIE_PATH = "\/"/);

    // Ду маҷмӯъ ҲАРГИЗ як ном намегиранд — вагарна кушодани сессияи дастгирӣ
    // cookie-и вуруди операторро пахш мекард.
    expect(COOKIES).not.toMatch(/PLATFORM_REFRESH_COOKIE = "bh_support_refresh"/);
  });

  it("declares the console auth boundary in urls.py and in the client", () => {
    const declared = declaredPaths(URLPATTERNS_BLOCK);
    expect(declared).toContain("auth/login/");
    expect(declared).toContain("auth/refresh/");
    expect(declared).toContain("auth/logout/");
    expect(declared).toContain("me/");

    // Роҳи мизоҷ бояд АЙНАН ҳамон сатр бошад: cookie-и refresh маҳз ба
    // `/api/v1/platform/auth/` баста аст ва як ҳарфи фарқ сессияро мекушт.
    expect(clientFile("http.ts")).toMatch(/PLATFORM_AUTH_ROOT = `\$\{PLATFORM_ROOT\}auth\/`/);
    expect(clientFile("http.ts")).toMatch(/PLATFORM_ME_ROOT = `\$\{PLATFORM_ROOT\}me\/`/);
    expect(clientFile("auth.ts")).toContain("`${PLATFORM_AUTH_ROOT}login/`");
    expect(clientFile("auth.ts")).toContain("`${PLATFORM_AUTH_ROOT}logout/`");
    expect(clientFile("auth.ts")).toContain("http.get<PlatformMe>(PLATFORM_ME_ROOT)");
  });

  it("routes the console session away from the staff refresh endpoint", () => {
    // Доми асосии ин мавҷ: `refreshPath`-и кӯҳна `/auth/refresh/` буд ва
    // ҳамон як сатр ду сессияро ба ҳам мебаст.
    const provider = readSource(
      join(REPO_ROOT, "frontend", "apps", "super-admin", "app", "auth.tsx")
    );
    expect(provider).toContain('PLATFORM_REFRESH_PATH = "/platform/auth/refresh/"');
    expect(provider).toContain('const CSRF_COOKIE = "bh_platform_csrf"');
    // `probeRole` (се дархости озмоишӣ) бартараф шуд — нақш аз `me/` меояд.
    expect(provider).not.toContain("function probeRole");
    expect(provider).toContain("client.platform.auth.me()");
  });

  it("blocks impersonated tokens from the console itself", () => {
    expect(CONSTANTS).toMatch(/IMPERSONATION_FORBIDDEN_PATH_MARKERS[\s\S]*?"\/platform\/"/);
  });
});

// =============================================================================
// 7. MRR/ARR — формулаи сервер
// =============================================================================

describe("platform revenue formula stays on the server", () => {
  it("divides the annual plan by 12 in Python, never in TypeScript", () => {
    expect(SERVICES_DASHBOARD).toMatch(/MONTHS_PER_YEAR = 12/);
    expect(SERVICES_DASHBOARD).toMatch(/Decimal\(plan\.annual_price\) \/ Decimal\(MONTHS_PER_YEAR\)/);
    // Дар мизоҷ ҳеҷ зарб/тақсими пул нест.
    expect(CLIENT_CODE).not.toMatch(/\/\s*12\b/);
    expect(CLIENT_CODE).not.toMatch(/\*\s*12\b/);
  });

  it("keeps the billing summary formula in Python only", () => {
    // `arr = mrr × 12` ва тақсими плани солона ба 12 ҳарду дар сервер
    // мезиянд. Мизоҷ ҳатто як зарбро такрор намекунад — `CLIENT_CODE`-и
    // болотар онро месанҷад, ин ҷо мавҷудияти формула дар Python.
    expect(SERVICES_BILLING).toMatch(/MONTHS_PER_YEAR|\* 12|Decimal\(12\)/);
    expect(SERVICES_BILLING).toContain("def billing_summary");
  });

  it("has NO `/platform/usage/` endpoint — the page is still derived", () => {
    // *** ҚАРЗИ ҚИСМАН ПӮШИДАШУДА ***
    // Саҳифаи `/platform/usage` ҳамоно аз ДУ ҷавоби мавҷуда сохта мешавад
    // (`companies/` + `plans/`) ва ҳудуд бо пайвасти `plan_code → plan.limits`
    // гирифта мешавад. Ин ҶУСТУҶӮ аст, на ҳисоби клиентӣ. Агар рӯзе backend
    // `usage/` илова кунад, ин тест сурх мешавад ва саҳифа бояд ба манбаи
    // ҳақиқӣ гузарад.
    expect(declaredPaths(URLPATTERNS_BLOCK)).not.toContain("usage/");

    // *** ЧИ ТАҒЙИР ЁФТ ДАР Phase 17 ***
    // Пештар ин ҷо талаб мешуд, ки `storage_bytes` дар сатри рӯйхат НАБОШАД
    // ва саҳифа дар он сутун «—» гузорад. Ҳоло `company_rows` онро дар ҳамон
    // як дархости ҷамъбастӣ мефиристад (`_storage_bytes`), пас гейт баръакс
    // мешавад: он бояд БОШАД, вагарна сутун бе сабаб холӣ мемонад.
    expect(COMPANY_ROW_FIELDS).toContain("storage_bytes");
    expect(pythonTuple(SERVICES_COMPANIES, "USAGE_METRICS")).toContain("storage_bytes");
  });

  it("excludes trial and past_due from MRR (server-side decision)", () => {
    const block = SERVICES_DASHBOARD.slice(
      SERVICES_DASHBOARD.indexOf("MRR_STATUSES"),
      SERVICES_DASHBOARD.indexOf(")", SERVICES_DASHBOARD.indexOf("MRR_STATUSES"))
    );
    expect(block).toContain("Subscription.Status.ACTIVE");
    expect(block).toContain("Subscription.Status.GRACE_PERIOD");
    expect(block).not.toContain("Subscription.Status.TRIAL");
    expect(block).not.toContain("Subscription.Status.PAST_DUE");
  });
});
