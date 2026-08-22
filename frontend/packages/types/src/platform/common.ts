// Типҳои БАЗАВИИ КОНСОЛИ ПЛАТФОРМА (Phase 11 — `/api/v1/platform/**`).
//
// *** ЧАРО ДОМЕНИ ҶУДО АЗ `saas` ***
// `saas` он чизест, ки МУШТАРӢ дар бораи обунаи ХУДАШ мебинад
// (`/plans/`, `/subscriptions/current/`, `/usage/`). Ин домен бошад он чизест,
// ки СОҲИБИ ПЛАТФОРМА дар бораи ҲАМАИ муштариён мебинад. Ҳарду ҳеҷ модели
// муштарак надоранд: аввалӣ ҳамеша дар доираи як tenant аст, дуюмӣ ҚАСДАН
// cross-tenant (ниг. `backend/apps/platform_admin/services_dashboard.py`) ва
// умуман мафҳуми `X-Company-ID` надорад. Омехтани онҳо дар як namespace
// ягона роҳи он мебуд, ки рӯзе саҳифаи муштарӣ ба хатогӣ типи cross-tenant-ро
// истеъмол кунад.
//
// *** МАНБАИ ҲАҚИҚАТ ***
// Ҳар рӯйхати ин файл нусхаи ЯК рӯйхати мушаххаси Python аст ва
// `packages/api-client/src/platform/__tests__/contract.test.ts` онҳоро бо
// худи манбаъ муқоиса мекунад:
//
//   * `PLATFORM_ROLES`             <- `platform_admin/constants.py` (`PlatformRole`);
//   * `PLATFORM_PERMISSION_CODES`  <- `platform_admin/constants.py`
//                                     (`PLATFORM_PERMISSION_CODES`);
//   * `PLATFORM_ROLE_PERMISSIONS`  <- `platform_admin/constants.py`
//                                     (`PLATFORM_PERMISSIONS`);
//   * `PLATFORM_ERROR_CODES`       <- `platform_admin/errors_platform.py`
//                                     (`PLATFORM_ERROR_CLASSES`);
//   * `SUPPORT_SESSION_MAX_TTL_MINUTES` <- ҳамон константаи Python.
//
// *** ЧАРО ПУЛ `DecimalString` АСТ ***
// `mrr`/`arr` аз DRF ҳамчун сатри `Decimal(16, 2)` меоянд ва ҳисоби онҳо
// ПУРРА дар сервер аст (`services_dashboard.monthly_recurring_revenue`).
// `parseFloat("41250.10")` дар зарби солона `495001.19999…` медиҳад — барои
// рақаме, ки ба ҳисоботи молиявии платформа меравад, ин ғайриқобили қабул
// аст. Ҳеҷ ҷои ин домен рақами пулро ба `number` табдил намедиҳад.

import type { DecimalString } from "../index";

// =============================================================================
// 1. Нақшҳо ва иҷозатҳо
// =============================================================================

/** Се нақши платформа — `PlatformMembership.Role`. */
export const PLATFORM_ROLES = ["super_admin", "support", "billing"] as const;

export type PlatformRole = (typeof PLATFORM_ROLES)[number];

/**
 * Дувоздаҳ коди иҷозати платформа бо namespace-и `platform.*`.
 *
 * Тартиб АЙНАН ҳамон тартиби `PLATFORM_PERMISSION_CODES`-и Python аст —
 * тести қарордод маҳз тартибро низ месанҷад, то ҷойивазкунӣ дар реестри
 * backend ошкор шавад.
 *
 * *** ЧАРО `operations_view` АЗ `usage_view` ҶУДОСТ (Phase 17.6) ***
 * `usage_view` савол дар бораи МУШТАРӢ мепурсад («чанд лоиҳа сохт?»),
 * `operations_view` бошад дар бораи ХУДИ система («чӣ шикастааст?»). Ҳарду
 * ҳозир ба ҳар СЕ нақш дода мешаванд, вале омехтани онҳо маънои коди
 * иҷозатро гум мекард: рӯзе, ки хондани ҳолати амалиётӣ маҳдуд шавад, ҷудо
 * кардани он аз ҳисоботи истифода дигар мумкин намебуд.
 *
 * *** ЧАРО `operations_manage` АЗ `operations_view` ҶУДОСТ ***
 * `operations_view` ҶАВОБ ба саволи «чӣ шикастааст?» медиҳад ва ба ҳар СЕ
 * нақш дода мешавад. `operations_manage` бошад қайди «нокомии вазифа ҳал
 * шуд»-ро мепӯшонад: пас аз он сатр аз рӯйхати пешфарз мебарояд ва рақами
 * панел паст мешавад, яъне як click метавонад мушкили ҲАНӮЗ зиндаро аз
 * чашми ҳамаи операторон пинҳон кунад. `billing` онро НАДОРАД.
 */
export const PLATFORM_PERMISSION_CODES = [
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
] as const;

export type PlatformPermissionCode = (typeof PLATFORM_PERMISSION_CODES)[number];

/**
 * нақш -> кодҳо. Ойинаи ДАҚИҚИ `PLATFORM_PERMISSIONS`-и Python.
 *
 * *** ЧАРО ОЙИНА, НА ДАРХОСТ БА СЕРВЕР ***
 * Backend ҳанӯз ҳеҷ endpoint-и `platform/me/` надорад (ниг. `urls.py`) ва
 * ҳеҷ ҷавоби платформа рӯйхати иҷозатро намебарорад. Ягона роҳи дастраси
 * мизоҷ — фаҳмидани НАҚШ ва баровардани иҷозат аз ҳамин ҷадвал. Хатари ин
 * равиш ошкор аст: ҷадвали кӯҳнашуда метавонад тугмаеро нишон диҳад, ки
 * сервер рад мекунад. Аз ин рӯ ду қулф гузошта шудааст —
 *
 *   1. тести қарордод ҳар се сатрро бо Python муқоиса мекунад;
 *   2. UI ҳеҷ гоҳ ба ин ҷадвал ЭЪТИМОД намекунад: ҳар 403/404-и сервер
 *      ҳамчун паёми фаҳмо нишон дода мешавад, на ҳамчун хатои техникӣ.
 *
 * Ҷадвал НИЗ дар қабати мизоҷ ҳеҷ дарро намекушояд — дарвозаи ҳақиқӣ
 * `HasPlatformPermission`-и сервер аст.
 */
export const PLATFORM_ROLE_PERMISSIONS: Readonly<
  Record<PlatformRole, readonly PlatformPermissionCode[]>
> = {
  super_admin: PLATFORM_PERMISSION_CODES,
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

// =============================================================================
// 2. Кодҳои хато
// =============================================================================

/**
 * Дувоздаҳ коди хатои домен — `PLATFORM_ERROR_CLASSES`-и
 * `errors_platform.py` бо ҳамон тартиб.
 *
 * `platform_access_denied` ва `not_found` рафтори ГУНОГУН доранд ва ин фарқ
 * қасдан аст: корбари ғайриплатформа 404 мегирад (мавҷудияти панел ба ӯ
 * маълум намешавад), корбари платформа бо нақши нокифоя — 403 бо коди
 * мушаххас. UI ҳарду-ро ҳамчун «дастрасӣ нест» нишон медиҳад, вале матни
 * ҷудо дорад — вагарна оператори `billing` фикр мекард, ки панел вайрон аст.
 */
export const PLATFORM_ERROR_CODES = [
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
] as const;

export type PlatformErrorCode = (typeof PLATFORM_ERROR_CODES)[number];

// =============================================================================
// 3. Ҳолатҳо
// =============================================================================

/** `Company.Status` — панели платформа ҳамаи чоряшро мебинад. */
export const PLATFORM_COMPANY_STATUSES = [
  "pending",
  "active",
  "suspended",
  "archived",
] as const;

export type PlatformCompanyStatus = (typeof PLATFORM_COMPANY_STATUSES)[number];

/**
 * `Subscription.Status`.
 *
 * Дар типи сатри ширкат ин майдон `PlatformSubscriptionStatus | ""` аст:
 * `services_companies.company_rows` барои ширкати БЕ обуна сатри холӣ
 * мефиристад (`getattr(subscription, "status", "")`). Гузоштани `null` дар
 * ин ҷо қарордодро вайрон мекард.
 */
export const PLATFORM_SUBSCRIPTION_STATUSES = [
  "trial",
  "active",
  "past_due",
  "grace_period",
  "suspended",
  "cancelled",
  "expired",
] as const;

export type PlatformSubscriptionStatus = (typeof PLATFORM_SUBSCRIPTION_STATUSES)[number];

/** `CompanySuspension.Action`. */
export const PLATFORM_SUSPENSION_ACTIONS = ["suspended", "reactivated"] as const;

export type PlatformSuspensionAction = (typeof PLATFORM_SUSPENSION_ACTIONS)[number];

// =============================================================================
// 4. Константаҳои сессияи дастгирӣ
// =============================================================================

/**
 * Ҳадди боло барои мӯҳлати сессияи дастгирӣ (дақиқа) —
 * `SUPPORT_SESSION_MAX_TTL_MINUTES`-и Python.
 *
 * UI ҳеҷ гоҳ қимати аз ин калонтарро НАМЕФИРИСТАД: сервер онро бо 422
 * (`support_session_ttl_invalid`) рад мекунад ва дархости бемаъно танҳо як
 * сатри бефоидаи throttle-и `platform_impersonate` мехӯрад — маҳз ҳамон
 * scope, ки сахттарин ҳадди система дорад.
 */
export const SUPPORT_SESSION_MAX_TTL_MINUTES = 60;

/** Мӯҳлати пешфарз — `SUPPORT_SESSION_DEFAULT_TTL_MINUTES`-и Python. */
export const SUPPORT_SESSION_DEFAULT_TTL_MINUTES = 30;

/** Метрикаҳои истифода дар тафсилоти ширкат — `USAGE_METRICS`-и Python. */
export const PLATFORM_USAGE_METRICS = [
  "users",
  "projects",
  "units",
  "storage_bytes",
] as const;

export type PlatformUsageMetric = (typeof PLATFORM_USAGE_METRICS)[number];

/**
 * Асъори ҳисоботи платформа. Сервер онро дар ҳар ҷавоби dashboard мефиристад
 * (`"currency": "TJS"`), бинобар ин UI ҳеҷ гоҳ онро сахткод намекунад — ин
 * тип танҳо шакли майдонро тавсиф мекунад.
 */
export type PlatformCurrency = string;

/** Ҷуфти MRR/ARR — ҳарду ҳамеша сатри Decimal-и СЕРВЕР. */
export interface PlatformRecurringRevenue {
  mrr: DecimalString;
  arr: DecimalString;
  currency: PlatformCurrency;
}
