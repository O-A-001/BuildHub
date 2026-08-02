// Қарордоди калкулятори ипотека (Phase 4.10).
//
// Ҳамаи қиматҳои ПУЛӢ ҳамчун сатри Decimal мегузаранд — ҳеҷ гоҳ `number`
// (ҳамон қоидаи §4-и қарордоди Phase 4.5 барои нархи оммавӣ). Дохили модул
// ҳисоб бо `bigint` меравад, вале сарҳади модул сатрист, то ҳеҷ компонент
// тасодуфан `parseFloat` накунад.

/** Тарзи додани пешпардохт. */
export const DOWN_PAYMENT_MODES = ["amount", "percent"] as const;
export type DownPaymentMode = (typeof DOWN_PAYMENT_MODES)[number];

/** Воҳиди мӯҳлат дар форма. */
export const TERM_UNITS = ["years", "months"] as const;
export type TermUnit = (typeof TERM_UNITS)[number];

/** Ҳадди боло: 50 сол — мӯҳлати воқеии бозор ва ҳудуди оқилонаи ҳисоб. */
export const MAX_TERM_MONTHS = 600;

/** Ҳадди болои меъёри солона (%). */
export const MAX_ANNUAL_RATE = 100;

/** Майдоне, ки хато ба он тааллуқ дорад (барои `aria-invalid` ва фокус). */
export const MORTGAGE_FIELDS = [
  "price",
  "downPayment",
  "annualRate",
  "term",
  "monthlyFee",
  "oneTimeFee",
] as const;
export type MortgageField = (typeof MORTGAGE_FIELDS)[number];

/** Кодҳои хатои валидатсия — ҳар кадом дар `MORTGAGE_ERROR_KEYS` матн дорад. */
export const MORTGAGE_ERROR_CODES = [
  "price_required",
  "price_invalid",
  "price_not_positive",
  "down_payment_invalid",
  "down_payment_negative",
  "down_payment_exceeds_price",
  "down_payment_percent_range",
  "rate_invalid",
  "rate_negative",
  "rate_too_high",
  "term_invalid",
  "term_zero",
  "term_too_long",
  "fee_invalid",
  "fee_negative",
] as const;
export type MortgageErrorCode = (typeof MORTGAGE_ERROR_CODES)[number];

export interface MortgageIssue {
  field: MortgageField;
  code: MortgageErrorCode;
}

/**
 * Вуруди калкулятор — АЙНАН он чи ки дар форма ҳаст (сатрҳои хом).
 *
 * Сатри хом қасдан нигоҳ дошта мешавад: агар форма қиматро пеш аз валидатсия
 * ба адад табдил медод, «12,,5» ба «125» мубаддал шуда, корбар хатои
 * хомӯшонаро ҳеҷ гоҳ намедид.
 */
export interface MortgageInput {
  price: string;
  downPayment: string;
  downPaymentMode: DownPaymentMode;
  annualRate: string;
  term: string;
  termUnit: TermUnit;
  monthlyFee: string;
  oneTimeFee: string;
  currency: string;
}

/** Як сатри ҷадвали амортизатсия (ҳамаи маблағҳо — сатри Decimal). */
export interface MortgageScheduleRow {
  /** Рақами моҳ, аз 1. */
  month: number;
  payment: string;
  interest: string;
  principal: string;
  /** Бақияи қарз ПАС аз ин пардохт. */
  balance: string;
}

export interface MortgageResult {
  currency: string;
  price: string;
  downPayment: string;
  /** Ҳиссаи пешпардохт бо фоиз (ду рақами каср). */
  downPaymentPercent: string;
  loanAmount: string;
  annualRate: string;
  /** Мӯҳлати дархостшуда бо моҳ. */
  termMonths: number;
  /** Шумораи ВОҚЕИИ моҳҳои ҷадвал (метавонад бо гирдкунӣ камтар шавад). */
  months: number;
  monthlyPayment: string;
  monthlyFee: string;
  monthlyTotal: string;
  totalInterest: string;
  /** Қарзи асосӣ + фоиз. */
  totalPayment: string;
  /** Ҳамаи пардохтҳои иловагӣ (ҳармоҳа × моҳҳо + яквақта). */
  totalFees: string;
  /** Пешпардохт + пардохти умумии қарз + пардохтҳои иловагӣ. */
  totalCost: string;
  /** Меъёр сифр аст — тақсими оддии маблағ ба мӯҳлат. */
  zeroRate: boolean;
  /** Пешпардохт тамоми нархро пӯшонд — қарз лозим нест. */
  noLoan: boolean;
  schedule: MortgageScheduleRow[];
}

export type MortgageOutcome =
  | { ok: true; result: MortgageResult }
  | { ok: false; issues: MortgageIssue[] };
