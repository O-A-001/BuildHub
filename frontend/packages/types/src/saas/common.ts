// Типҳои БАЗАВИИ платформаи SaaS (Phase 11) — план, обуна, имконият, ҳудуд.
//
// *** МАНБАИ ҲАҚИҚАТ ***
// Ҳар рӯйхати ин файл нусхаи ЯК рӯйхати мушаххаси backend аст ва
// `packages/api-client/src/saas/__tests__/contract.test.ts` онҳоро сатр ба
// сатр бо худи Python муқоиса мекунад:
//
//   * `PLAN_CODES`          <- `subscriptions/management/commands/seed_plans.py`
//                              (`PLAN_DEFINITIONS`);
//   * `SUBSCRIPTION_STATUSES` <- `subscriptions/models.py` (`Subscription.Status`);
//   * `BILLING_PERIODS`     <- `subscriptions/models.py` (`BillingPeriod`);
//   * `FEATURE_CODES`       <- `subscriptions/feature_registry.py` (`Feature`);
//   * `LIMIT_CODES`         <- `subscriptions/limit_registry.py` (`Limit`).
//
// Бинобар ин ҳеҷ код ин ҷо «аз ёд» навишта намешавад — тағйири реестри Python
// тести қарордодро мешиканад, на саҳифаи корбарро дар prod.
//
// *** ЧАРО ПУЛ `DecimalString` АСТ ***
// `monthly_price` аз DRF ҳамчун сатри `Decimal(16, 2)` меояд. `parseFloat`
// дар ҳамин домен маънои ХАТОИ ПУЛ дорад: `parseFloat("1250.10")` дар
// ҷамъбасти солона `1250.0999999999999` медиҳад. Ҳеҷ ҷои модул рақами пулро
// ба `number` табдил намедиҳад — форматкунӣ бо `formatMoney` (BigInt) аст.

import type { DecimalString, ISODateTime } from "../index";

// =============================================================================
// 1. Планҳо
// =============================================================================

/**
 * Кодҳои плани СТАНДАРТӢ — `PLAN_DEFINITIONS`-и `seed_plans.py`.
 *
 * `trial` ва `enterprise` дар каталоги ОММАВӢ нестанд (`is_public=False`):
 * якум ҳолати ХУДКОРИ ширкати нав аст, дуюм шартномавӣ. Ҳарду ҳамоно ин ҷо
 * ҳастанд, зеро `subscription.plan_code` метавонад маҳз ҳамин қиматро дошта
 * бошад ва саҳифаи обуна бояд номи онро нишон диҳад.
 */
export const PLAN_CODES = [
  "trial",
  "starter",
  "professional",
  "business",
  "enterprise",
] as const;

export type PlanCode = (typeof PLAN_CODES)[number];

/**
 * Коди плане, ки аз сервер меояд.
 *
 * `Plan.code` дар backend `SlugField` аст, на `TextChoices`: маъмури платформа
 * метавонад плани фармоишӣ созад. Аз ин рӯ ҷавоби сервер ҲЕҶ ГОҲ ба
 * `PlanCode`-и танг тип карда намешавад — вагарна плани нави `agency` дар
 * TypeScript «вуҷуд надошта» мешуд ва саҳифа хомӯшона мешикаст. `PlanCode`
 * танҳо барои ҷадвали ранг/ном-и локалӣ хизмат мекунад.
 */
export type PlanCodeLike = PlanCode | (string & {});

export function isKnownPlanCode(code: string): code is PlanCode {
  return (PLAN_CODES as readonly string[]).includes(code);
}

/** `BillingPeriod`-и `subscriptions/models.py`. */
export const BILLING_PERIODS = ["monthly", "annual"] as const;

export type BillingPeriod = (typeof BILLING_PERIODS)[number];

// =============================================================================
// 2. Ҳолати обуна
// =============================================================================

/**
 * Ҳафт ҳолати `Subscription.Status` — бо ҳамон ТАРТИБИ эълони Python.
 *
 * Тартиб қарордод аст: тести contract онро ҳамчун рӯйхат муқоиса мекунад, на
 * ҳамчун маҷмӯа, то ҷойивазкунии хомӯшона ошкор шавад.
 */
export const SUBSCRIPTION_STATUSES = [
  "trial",
  "active",
  "past_due",
  "grace_period",
  "suspended",
  "cancelled",
  "expired",
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/**
 * Ҳолатҳое, ки дастрасии кориро нигоҳ медоранд — `Subscription.LIVE_STATUSES`.
 *
 * `grace_period` ҳам ин ҷост: маънои ҳамин ҳолат маҳз он аст, ки корбар ҳанӯз
 * кор мекунад. Хулосаи НИҲОӢ ҳамоно аз майдони `is_active`-и сервер гирифта
 * мешавад — ин рӯйхат танҳо барои намоиш (ранги нишона) аст, зеро `is_active`
 * инчунин `grace_until`/`ends_at`-ро мехонад ва frontend вақтро худаш ҳисоб
 * намекунад.
 */
export const SUBSCRIPTION_LIVE_STATUSES = ["trial", "active", "grace_period"] as const;

export type SubscriptionLiveStatus = (typeof SUBSCRIPTION_LIVE_STATUSES)[number];

// =============================================================================
// 3. Имкониятҳо (features)
// =============================================================================

/**
 * 14 коди `feature_registry.Feature` — бо ҳамон тартиби `FEATURE_REGISTRY`.
 *
 * Тартиб маънои НАМОИШ дорад (аз модулҳои асосӣ ба сифатҳои платформа) ва
 * ҷадвали муқоисаи планҳо маҳз бо ҳамин тартиб сатр мекашад.
 */
export const FEATURE_CODES = [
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
] as const;

export type FeatureCode = (typeof FEATURE_CODES)[number];

export type FeatureCodeLike = FeatureCode | (string & {});

export function isKnownFeatureCode(code: string): code is FeatureCode {
  return (FEATURE_CODES as readonly string[]).includes(code);
}

// =============================================================================
// 4. Ҳудудҳо (limits)
// =============================================================================

/** Шаш коди `limit_registry.Limit` — бо тартиби `LIMIT_REGISTRY`. */
export const LIMIT_CODES = [
  "users",
  "projects",
  "units",
  "storage_bytes",
  "api_requests_month",
  "custom_domains",
] as const;

export type LimitCode = (typeof LIMIT_CODES)[number];

export type LimitCodeLike = LimitCode | (string & {});

export function isKnownLimitCode(code: string): code is LimitCode {
  return (LIMIT_CODES as readonly string[]).includes(code);
}

/** Воҳиди ҳудуд — `LimitDefinition.unit` (`count` ё `bytes`). */
export const LIMIT_UNITS = ["count", "bytes"] as const;

export type LimitUnit = (typeof LIMIT_UNITS)[number];

// =============================================================================
// 5. Харитаҳои умумӣ
// =============================================================================

/**
 * `{feature: bool}` — ҳамеша ПУРРА (ҳар коди реестр ҳаст, ҳатто `false`).
 *
 * `entitlement_snapshot` ва `SubscriptionSerializer.get_effective_entitlements`
 * ҳарду ҳамин кафолатро медиҳанд, бинобар ин UI ҳеҷ гоҳ набудани калидро
 * тафсир намекунад.
 */
export type FeatureMap = Record<string, boolean>;

/**
 * `{limit: int | null}` — `null` = БЕМАҲДУДИЯТ.
 *
 * `null` аз `0` ҶУДОСТ: `0` маънои «тамоман манъ» (плани поёнӣ бо
 * `custom_domains: 0`), `null` — «бе ҳад» (`enterprise`). Омехта кардани онҳо
 * ё ҳамаро мебаст, ё ҳамаро мекушод — ниг. `services_entitlements.get_limit`.
 */
export type LimitMap = Record<string, number | null>;

/** `{limit: int}` — истифодаи ҷорӣ; ҳамеша адади бутун. */
export type UsageMap = Record<string, number>;

// =============================================================================
// 6. Ёварони муштарак
// =============================================================================

/**
 * Тафсилоти `plan_limit_reached` (409) — `PlanLimitReached.details`-и backend.
 *
 * Шакли он ҲАМЕША ягона аст, то UI як компоненти «такмили план» дошта бошад.
 */
export interface PlanLimitDetail {
  resource: string;
  current: number;
  limit: number;
  upgrade_required: boolean;
}

/** Тафсилоти `feature_not_available` (403). */
export interface FeatureLockedDetail {
  feature: string;
  plan_code: string;
  upgrade_required: boolean;
}

/**
 * Нарх бо асъор — ҷуфти ҳамеша якҷоя.
 *
 * Асъор аз ҳар нарх ҶУДО НАМЕШАВАД: план дар `TJS` ва план дар `USD` дар як
 * ҷадвал ҷамъ карда намешаванд ва рақами бе асъор ҳамин омехтаро ниҳон
 * мекард.
 */
export interface SaasMoney {
  amount: DecimalString;
  currency: string;
}

/** Мӯҳлат — ҷуфти ҳамеша якҷояи давраи ҳисоб. */
export interface SaasPeriod {
  start: ISODateTime | null;
  end: ISODateTime | null;
}
