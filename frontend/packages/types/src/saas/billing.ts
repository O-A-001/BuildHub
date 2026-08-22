// Биллинги ПЛАТФОРМА ва давраи ҳаёти обуна (Phase 11.7–11.10).
//
// *** ЧАРО ҲАР НОМ ПРЕФИКСИ `Billing`/`Saas` ДОРАД ***
// Ҳамон сабабе, ки `serializers_billing.py` дар docstring-и худ менависад:
// дар система аллакай ҳисобномаи ТАЪМИНОТЧӢ (`apps/procurement`) ва пардохти
// ПОРТАЛ (`apps/portal`) ҳастанд. Типи ҳамноми `Invoice` дар як пакети типҳо
// ду маънои гуногунро ба ҳам меовард ва хонанда намедонист, кадомашро
// мебинад. Ҷудоии §10 маҳз дар НОМ низ нигоҳ дошта мешавад.
//
// *** ПУЛ ҲАМЕША `DecimalString` ***
// `subtotal`, `total`, `amount_due` — ҳама `Decimal(16, 2)`-и DRF мебошанд.
// `parseFloat` дар ҳисобнома маънои хатои ВОҚЕИИ пул дорад.

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";
import type { LimitCodeLike, LimitUnit, PlanCodeLike } from "./common";

// =============================================================================
// 1. Enum-ҳо
// =============================================================================

/** `BillingInvoice.Status` — шаш ҳолат. */
export const BILLING_INVOICE_STATUSES = [
  "draft",
  "open",
  "paid",
  "past_due",
  "void",
  "refunded",
] as const;

export type BillingInvoiceStatus = (typeof BILLING_INVOICE_STATUSES)[number];

/** `BillingPayment.Status`. */
export const BILLING_PAYMENT_STATUSES = [
  "pending",
  "succeeded",
  "failed",
  "refunded",
] as const;

export type BillingPaymentStatus = (typeof BILLING_PAYMENT_STATUSES)[number];

/**
 * `BillingPayment.Provider`.
 *
 * `demo` provider-и НАМОИШӢ аст ва ҷавоби каталог онро бо `is_demo: true`
 * ошкоро эълон мекунад (§11.9) — UI бояд онро ҳамчун сандуқи санҷишӣ нишон
 * диҳад, вагарна муштарӣ фикр мекард, ки пули ҳақиқӣ гузашт.
 *
 * `stripe` provider-и ВОҚЕӢ аст (Phase 17.1). Ин рӯйхат қиматҳои МУМКИНи
 * сутунро нишон медиҳад — на он чи ҳозир фаъол аст: `stripe` бе калиди
 * танзимшуда дар реестр УМУМАН пайдо намешавад. Барои «кадомаш ҳозир кор
 * мекунад» ягона манбаи дуруст `GET /billing/payments/providers/` аст.
 */
export const BILLING_PROVIDERS = ["manual", "demo", "stripe"] as const;

export type BillingProviderCode = (typeof BILLING_PROVIDERS)[number] | (string & {});

/** Самти гузариши план — `preview_plan_change`. */
export const PLAN_CHANGE_DIRECTIONS = ["upgrade", "downgrade", "same"] as const;

export type PlanChangeDirection = (typeof PLAN_CHANGE_DIRECTIONS)[number] | (string & {});

// =============================================================================
// 2. Профили ҳисоб
// =============================================================================

/** `BillingProfileSerializer` — иҷозати `billing.view`. */
export interface BillingProfile {
  id: UUID;
  legal_name: string;
  billing_email: string;
  address: string;
  city: string;
  country: string;
  tax_id: string;
  currency: string;
  notes: string;
  /**
   * Версияи сатр. Аз ҳамин ҷо `expected_version`-и навбатӣ гирифта мешавад.
   *
   * *** ЧАРО ИН ҶО ҲАСТ, ВАЛЕ ДАР `saas/company.ts` НЕСТ ***
   * Реквизити ҳисобнома ҳуҷҷати МОЛИЯВИСТ ва қоидаи §32 ба он дахл дорад:
   * ду маъмури ҳамзамон хомӯшона аз болои ҳам менавиштанд. Моделҳои
   * `Company`/`CompanyOnboarding` бошад версия надоранд ва фиристодани
   * `expected_version` ба онҳо хатои `serializer` медод.
   */
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * `BillingProfileWriteSerializer` — `PUT /billing/profile/`
 * (иҷозати `billing.manage`).
 *
 * `PUT`, на `PATCH`: сатр ЯГОНАИ ширкат аст ва `upsert_profile` онро ҳам
 * месозад ва ҳам навсозӣ мекунад.
 */
export interface BillingProfileWriteBody {
  /**
   * ҲАТМӢ (§32). `0` маънои «профил ҳанӯз НЕСТ»-ро дорад — ҳамин тавр
   * аввалин навиштан ва навсозӣ ЯК қарордод доранд.
   *
   * Номувофиқӣ → `409 saas_stale_version` бо `details.expected`/`.actual`.
   */
  expected_version: number;
  legal_name?: string;
  billing_email?: string;
  address?: string;
  city?: string;
  country?: string;
  tax_id?: string;
  currency?: string;
  notes?: string;
}

// =============================================================================
// 3. Ҳисобнома
// =============================================================================

/** Як сатри ҳисобнома — `BillingInvoiceLineSerializer`. */
export interface BillingInvoiceLine {
  id: UUID;
  description: string;
  quantity: DecimalString;
  unit_price: DecimalString;
  amount: DecimalString;
  sort_order: number;
}

/**
 * Сатри РӮЙХАТИ ҳисобномаҳо — `BillingInvoiceSerializer` (бе сатрҳо).
 *
 * `amount_due` дар модел сутун НЕСТ — он `property` аст. Ҳисоб кардани он дар
 * frontend (`total - amount_paid`) нусхаи дуюми қоида месохт ва бо
 * баргардонидан (`refunded`) аз асл дур мешуд.
 */
export interface BillingInvoice {
  id: UUID;
  number: string;
  plan_code: PlanCodeLike;
  period_start: ISODate;
  period_end: ISODate;
  subtotal: DecimalString;
  discount: DecimalString;
  tax: DecimalString;
  total: DecimalString;
  amount_paid: DecimalString;
  amount_due: DecimalString;
  currency: string;
  status: BillingInvoiceStatus;
  issued_at: ISODateTime | null;
  due_date: ISODate | null;
  paid_at: ISODateTime | null;
  void_reason: string;
  created_at: ISODateTime;
}

/**
 * Ҳисобномаи ПУРРА — `BillingInvoiceDetailSerializer`.
 *
 * Сатрҳо ва пардохтҳо дар ҲАМОН як дархост меоянд: экрани ҳисобнома ҳарду-ро
 * якбора нишон медиҳад ва се дархост ҳолати ним-боршуда месохт.
 */
export interface BillingInvoiceDetail extends BillingInvoice {
  lines: BillingInvoiceLine[];
  payments: BillingPayment[];
}

/** `BillingPaymentSerializer`. */
export interface BillingPayment {
  id: UUID;
  invoice: UUID | null;
  /** Ҳамроҳ меояд, то рӯйхат JOIN-и клиент нахоҳад. */
  invoice_number: string;
  provider: BillingProviderCode;
  external_id: string;
  amount: DecimalString;
  currency: string;
  status: BillingPaymentStatus;
  received_at: ISODateTime | null;
  reference: string;
  failure_reason: string;
  /**
   * Баргардонидан ҲАМЕША ПУРРА аст (Phase 17.1) — маблағи қисман нест.
   *
   * Кам кардани `amount` муқоисаро бо дафтари бонк абадӣ вайрон мекард:
   * сатр рақами дигарро нишон медод, вале муомилаи воқеии бонк ҳамон
   * маблағи аслӣ мемонд. Аз ин рӯ `amount` тағйирнопазир аст ва факти
   * баргардонидан бо ҳамин ду майдон ва `status: "refunded"` сабт мешавад.
   */
  refunded_at: ISODateTime | null;
  refund_reason: string;
  created_at: ISODateTime;
}

/** `BillingProviderSerializer` — `is_demo` ҲАМЕША дар ҷавоб аст (§11.9). */
export interface BillingProviderInfo {
  code: BillingProviderCode;
  is_demo: boolean;
  display_name: string;
}

/**
 * `BillingCheckoutRequestSerializer` — `POST …/invoices/{id}/checkout/`.
 *
 * `return_path` маҳз РОҲ аст, на URL. Қабули URL-и мутлақ ин сарҳадро ба
 * redirect-и кушода табдил медод, зеро провайдер браузери корбарро маҳз ба
 * ҳамон суроға мебарад.
 */
export interface BillingCheckoutBody {
  provider?: string;
  return_path?: string;
}

/**
 * `BillingCheckoutSerializer` — қарордоди тугмаи «Пардохт».
 *
 * `checkout_url: null` МАЪНОДОР аст, на набудани маълумот: provider-и дастӣ
 * саҳифаи пардохт надорад ва UI бояд ба ҷои тугмаи «Гузаштан» матни
 * `instructions`-ро нишон диҳад. Тугмае, ки ба `null` мебарад, бадтарин
 * натиҷа мебуд.
 */
export interface BillingCheckout {
  provider: string;
  is_demo: boolean;
  checkout_url: string | null;
  instructions: string;
  reference: string;
  amount: DecimalString;
  currency: string;
  return_url: string | null;
}

/**
 * `BillingPaymentDeclareSerializer` — `POST …/invoices/{id}/declare-payment/`.
 *
 * `reference` ҲАТМИСТ ва холӣ буда наметавонад: оператори платформа эъломияро
 * маҳз бо рақами боҷ ба сатри дафтари бонк мебандад. Бе он тасдиқ ба тахмин
 * табдил меёфт.
 */
export interface BillingPaymentDeclareBody {
  amount: DecimalString;
  reference: string;
}

// =============================================================================
// 4. Давраи ҳаёти обуна
// =============================================================================

/**
 * Як ҳудуди ВАЙРОНШАВАНДА — `SaasOverLimitSerializer`.
 *
 * Ҳамон шакл ҳам дар `plan-change-preview` ва ҳам дар `details`-и 409
 * `downgrade_usage_exceeded` меояд, бинобар ин UI ЯК компонент дорад.
 */
export interface SaasOverLimit {
  resource: LimitCodeLike;
  current: number;
  limit: number;
}

/**
 * `GET /subscriptions/plan-change-preview/?plan_code=` —
 * `SaasPlanChangePreviewSerializer`.
 *
 * Иҷозати он `subscription.view` аст, на `subscription.change`: ҷавоб танҳо
 * маълумот аст ва маҳз он ба корбар мегӯяд, ЧАРО тугма хомӯш аст. Талаби
 * иҷозати навиштан барои нишон додани САБАБ корбарро ба дархости кӯр мебурд.
 */
export interface SaasPlanChangePreview {
  current_plan_code: PlanCodeLike;
  new_plan_code: PlanCodeLike;
  direction: PlanChangeDirection;
  /** `true` = гузариш бе `force` рад мешавад. */
  blocked: boolean;
  over_limits: SaasOverLimit[];
  proration: string;
  effective: string;
}

/**
 * `POST /subscriptions/change-plan/` — `SaasPlanChangeRequestSerializer`.
 *
 * `expected_version` ҲАТМИСТ (§32): бе он ду дархости ҳамзамон ҳарду
 * мегузаштанд ва ширкат ду бор ҳисоб мегирифт. Он аз
 * `Subscription.row_version`-и ҳамон ҷавоби `current/` гирифта мешавад.
 *
 * `force` дарвозаи ОШКОРИ §12 аст: пасткунӣ ҳатто вақте иҷозат дода мешавад,
 * ки истифода аз ҳадди нав зиёд бошад — маълумот НЕСТ намешавад, вале
 * ширкат ба ҳолати «аз ҳад болотар» меафтад (`over_limit_since`).
 */
export interface SaasPlanChangeBody {
  plan_code: PlanCodeLike;
  expected_version: number;
  force?: boolean;
  reason?: string;
}

/** `POST /subscriptions/cancel/` — `SaasCancelRequestSerializer`. */
export interface SaasCancelBody {
  /** Пешфарз `true` — бекоркунӣ дар ОХИРИ давра. */
  at_period_end?: boolean;
  reason?: string;
}

// =============================================================================
// 5. Истифода
// =============================================================================

/**
 * Як метрика — `SaasUsageMetricSerializer`.
 *
 * `limit === null` = БЕМАҲДУДИЯТ, ва дар ҳамон ҳолат `percent` низ `null`
 * мешавад: фоизи бемаҳдудият маъно надорад ва `0` дар UI «ҳанӯз ҳеҷ чиз
 * истифода нашуд»-ро менамуд.
 *
 * Фоиз аз СЕРВЕР меояд (адади БУТУН) — frontend онро аз таносуб ҳисоб
 * намекунад, вагарна ду ҷои гирдкунӣ ду рақами гуногун медоданд.
 */
export interface SaasUsageMetric {
  resource: LimitCodeLike;
  unit: LimitUnit;
  current: number;
  limit: number | null;
  percent: number | null;
  over_limit: boolean;
}

/** `GET /api/v1/usage/` — `SaasUsageSerializer`. */
export interface SaasUsage {
  plan_code: string;
  status: string;
  is_active: boolean;
  /** Кай ширкат ба ҳолати «аз ҳад болотар» афтод; `null` = наафтодааст. */
  over_limit_since: ISODateTime | null;
  over_limit_resources: LimitCodeLike[];
  metrics: SaasUsageMetric[];
}

// =============================================================================
// 6. Аналитикаи ширкат (Phase 11.32) — `usage/history/` ва `billing/summary/`
// =============================================================================

/**
 * Тирезаҳои эътирофшудаи график — калидҳои `services_analytics.USAGE_WINDOWS`.
 *
 * Реестр дар КОД аст (ҳам дар Python, ҳам ин ҷо): тирезаи нав тағйири код ва
 * review мехоҳад. Сатри озод дар дархост `usage_window_invalid` (422)
 * мегирад, бинобар ин тип бояд ҳамон се қиматро эълон кунад — вагарна мизоҷ
 * дархости 422-и кафолатнок месохт.
 */
export const SAAS_USAGE_WINDOWS = ["30d", "90d", "12m"] as const;

export type SaasUsageWindow = (typeof SAAS_USAGE_WINDOWS)[number];

/** Як нуқтаи қатор — `SaasUsagePointSerializer`. `date` сана аст, на вақт. */
export interface SaasUsagePoint {
  date: ISODate;
  value: number;
}

/**
 * `GET /api/v1/usage/history/` — `SaasUsageHistorySerializer`.
 *
 * *** ЧАРО `source` ДАР ТИП ҲАСТ, НА ДАР ШАРҲ ***
 * Рақамҳо аз `UsageSnapshot`-и ШАБОНА меоянд ва бо рақами ЛАҲЗАВИИ
 * `GET /usage/` метавонанд як рӯз фарқ кунанд. UI бояд ин фарқро нишон
 * диҳад, вагарна корбар ду рақами гуногунро ҳамчун хатои система мехонад.
 *
 * `limit === null` = БЕМАҲДУДИЯТ (ҳамон қоидаи `SaasUsageMetric`), на сифр.
 *
 * Нуқтаи набуда ИХТИРОЪ намешавад: агар задачаи шабона як рӯз надавида
 * бошад, он рӯз дар `points` НЕСТ — график набояд холигиро пур кунад.
 */
export interface SaasUsageHistory {
  metric: LimitCodeLike;
  unit: LimitUnit;
  window: SaasUsageWindow;
  points: SaasUsagePoint[];
  limit: number | null;
  /** Ҳоло ҳамеша `"usage_snapshot"` — вале сатр, на literal: манбаи нав
   *  набояд типро бишканад. */
  source: string;
}

/** Ҳолати обуна дар ҷамъбаст — `SaasBillingSubscriptionSerializer`. */
export interface SaasBillingSubscriptionInfo {
  plan_code: PlanCodeLike;
  plan_name: string;
  status: string;
  is_active: boolean;
  current_period_end: ISODateTime | null;
  cancel_at_period_end: boolean;
  trial_ends_at: ISODateTime | null;
}

/** Се ҷамъи ҶУДО — `SaasBillingTotalsSerializer`. */
export interface SaasBillingTotals {
  invoiced: DecimalString;
  paid: DecimalString;
  outstanding: DecimalString;
}

/** Сатил (шумора + маблағ) — `SaasBillingBucketSerializer`. */
export interface SaasBillingBucket {
  count: number;
  amount: DecimalString;
}

/**
 * Сатри КӮТОҲи ҳисобнома дар ҷамъбаст — `SaasBillingInvoiceRowSerializer`.
 *
 * Ин `BillingInvoice` НЕСТ: ҷамъбаст танҳо чанд ҳисобномаи охиринро медиҳад
 * (`RECENT_INVOICE_LIMIT`) ва майдонҳои камтар дорад. Истифодаи як типи
 * муштарак маънои `undefined`-и хомӯшона дар нисфи майдонҳо мебуд.
 */
export interface SaasBillingSummaryInvoice {
  id: UUID;
  number: string;
  plan_code: PlanCodeLike;
  period_start: ISODateTime;
  period_end: ISODateTime;
  total: DecimalString;
  amount_paid: DecimalString;
  amount_due: DecimalString;
  currency: string;
  status: BillingInvoiceStatus;
  issued_at: ISODateTime | null;
  due_date: ISODate | null;
  paid_at: ISODateTime | null;
}

/** `GET /api/v1/billing/summary/` — `SaasBillingSummarySerializer`. */
export interface SaasBillingSummary {
  currency: string;
  subscription: SaasBillingSubscriptionInfo;
  totals: SaasBillingTotals;
  open_invoices: SaasBillingBucket;
  overdue_invoices: SaasBillingBucket;
  last_payment_at: ISODateTime | null;
  invoices: SaasBillingSummaryInvoice[];
  generated_at: ISODateTime;
}
