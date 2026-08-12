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
  textChoices,
  tsConstArray,
  typesFile,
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
const CLIENT_CODE = ALL_CLIENT.split("\n")
  .filter((line) => !line.trimStart().startsWith("//") && !line.trimStart().startsWith("*"))
  .join("\n");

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

/** Даҳ код бо ҳамон тартиби `PLATFORM_PERMISSION_CODES`. */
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
];

/** Ҷадвали `PLATFORM_PERMISSIONS`-и Python, дастӣ навишташуда. */
const ROLE_PERMISSIONS: Record<string, string[]> = {
  super_admin: PERMISSION_CODES,
  support: [
    "platform.access",
    "platform.company_view",
    "platform.impersonate",
    "platform.audit_view",
    "platform.usage_view",
  ],
  billing: [
    "platform.access",
    "platform.company_view",
    "platform.billing_manage",
    "platform.plan_manage",
    "platform.usage_view",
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
 * Роҳҳои backend, ки консол ҳанӯз намепӯшонад, дар ҳисоботи мавҷ ҳамчун
 * қарзи ОШКОР сабт шудаанд (планҳо, ҳисобномаҳо, пардохтҳо, analytics).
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
      .filter((segment) => !["dashboard", "members", "audit", "support-sessions", "companies"].includes(segment));
    expect(new Set(fromPaths)).toEqual(new Set(tsConstArray(ALL_CLIENT, "PLATFORM_ACTIONS")));
  });

  it("uses no PATCH/PUT anywhere — the seam declares none", () => {
    // Ҳеҷ модели домен `row_version` надорад ва ҳеҷ view метод-и навсозии
    // қисман надорад; сеам бояд ҳамон қадар танг бошад.
    expect(CLIENT_CODE).not.toMatch(/\bpatch</);
    expect(CLIENT_CODE).not.toMatch(/\bput</);
    expect(CLIENT_CODE).not.toContain("expected_version");
    expect(CLIENT_CODE).not.toContain("withVersion");
    expect(VIEWS).not.toMatch(/\n {4}def (patch|put)\(/);
    expect(VIEWS_SUPPORT).not.toMatch(/\n {4}def (patch|put)\(/);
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

describe("platform serializer contract", () => {
  it.each(CASES)("%s == %s", (serializer, tsName, fields) => {
    expect(serializerFields(SERIALIZERS, serializer).sort()).toEqual([...fields].sort());
    expect(interfaceKeys(ALL_TYPES, tsName).sort()).toEqual([...fields].sort());
  });

  it.each(AUTH_CASES)("%s == %s", (serializer, tsName, fields) => {
    expect(serializerFields(AUTH_SERIALIZERS, serializer).sort()).toEqual([...fields].sort());
    expect(interfaceKeys(ALL_TYPES, tsName).sort()).toEqual([...fields].sort());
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
    expect(COOKIES).toMatch(/PLATFORM_CSRF_COOKIE_PATH = "\/api\/v1\/platform\/"/);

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
