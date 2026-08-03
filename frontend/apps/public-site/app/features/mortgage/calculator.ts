// Ҳисоби ипотека (аннуитет) — ядрои СОФ ва бе UI.
//
// ФОРМУЛА (§1-и супориш):
//
//     P = S · i / (1 − (1 + i)^(−n))
//
// дар иҷро ба шакли БЕ дараҷаи манфӣ оварда мешавад:
//
//     f = (1 + i)^n            P = S · i · f / (f − 1)
//
// Сабаб: `powFixed` танҳо дараҷаи бутуни ғайриманфиро мегирад ва ҳисоби
// `f^-1` як тақсими иловагӣ ва як манбаи хатои гирдкунӣ илова мекард.
//
// ЯК ХУСУСИЯТИ МУҲИМ: ҷамъҳо (фоизи умумӣ, пардохти умумӣ) аз ХУДИ ҶАДВАЛ
// ҷамъ карда мешаванд, на бо формулаи алоҳида (`P · n − S`). Вагарна рақами
// «фоизи умумӣ» бо ҷамъи сутуни ҷадвал ба андозаи гирдкуниҳо фарқ мекард ва
// корбар онро камбудӣ мешумурд — дар ҳисоби пул ин қобили қабул нест.
//
// Ҳамаи маблағҳо дар воҳиди хурд (тийин/сент) ҳисоб мешаванд ва танҳо дар
// охир ба сатри Decimal табдил меёбанд.

import {
  ONE,
  applyFixedToMoney,
  divFixed,
  divideRounded,
  formatMoneyValue,
  formatScaled,
  mulFixed,
  parseFixed,
  parseMoney,
  parseWholeNumber,
  powFixed,
} from "./decimal";
import {
  MAX_ANNUAL_RATE,
  MAX_TERM_MONTHS,
  type MortgageInput,
  type MortgageIssue,
  type MortgageOutcome,
  type MortgageResult,
  type MortgageScheduleRow,
} from "./types";

/** Дувоздаҳ моҳ дар як сол — барои табдили мӯҳлат ва меъёри моҳона. */
const MONTHS_PER_YEAR = 12;

/** Меъёри моҳона аз фоизи солона: `i = rate / (100 · 12)`. */
function monthlyRate(annualRateFixed: bigint): bigint {
  return divideRounded(annualRateFixed, 1200n);
}

/**
 * Пардохти аннуитет барои қарзи `loan` бо меъёри `rate` дар `months` моҳ.
 *
 * Меъёри сифр аз ин ҷо намегузарад — онро `calculateMortgage` ҷудо коркард
 * мекунад (тақсим ба `f − 1 = 0` мебуд).
 */
export function annuityPayment(loan: bigint, rate: bigint, months: number): bigint {
  const growth = powFixed(ONE + rate, months);
  if (growth <= ONE) {
    // Меъёр он қадар хурд аст, ки дар собитнуқта нест мешавад -> тақсими оддӣ.
    return divideRounded(loan, BigInt(months));
  }
  const factorValue = divFixed(mulFixed(rate, growth), growth - ONE);
  return applyFixedToMoney(loan, factorValue);
}

/**
 * Ҷадвали амортизатсия.
 *
 * Сатри ОХИРИН ҳамеша бақияро пурра мепӯшонад: бо гирдкунӣ ба тийин пардохти
 * доимӣ қарзро дақиқ ба сифр намебарад. Агар пардохт аз фоизи ҳамон моҳ
 * камтар бошад (танҳо дар қарзи хеле хурд ва меъёри баланд рӯй медиҳад),
 * қисми асосӣ сифр мешавад ва ҳалқа боз ҳам маҳз пас аз `months` моҳ қатъ
 * мегардад — ҳеҷ ҳалқаи беохир имконнопазир аст.
 */
function buildSchedule(
  loan: bigint,
  rate: bigint,
  payment: bigint,
  months: number,
): { rows: MortgageScheduleRow[]; totalInterest: bigint } {
  const rows: MortgageScheduleRow[] = [];
  let balance = loan;
  let totalInterest = 0n;

  for (let month = 1; month <= months && balance > 0n; month += 1) {
    const interest = rate === 0n ? 0n : applyFixedToMoney(balance, rate);
    let principal = payment - interest;
    if (principal < 0n) principal = 0n;
    if (principal > balance || month === months) principal = balance;

    balance -= principal;
    totalInterest += interest;
    rows.push({
      month,
      payment: formatMoneyValue(principal + interest),
      interest: formatMoneyValue(interest),
      principal: formatMoneyValue(principal),
      balance: formatMoneyValue(balance),
    });
  }

  return { rows, totalInterest };
}

/** Мӯҳлат бо моҳ аз вуруди форма. */
function termToMonths(input: MortgageInput): number | null {
  const value = parseWholeNumber(input.term);
  if (value === null) return null;
  return input.termUnit === "years" ? value * MONTHS_PER_YEAR : value;
}

/** Пардохти иловагӣ: сатри холӣ = сифр, на хато. */
function parseOptionalFee(
  raw: string,
  field: MortgageIssue["field"],
  issues: MortgageIssue[],
): bigint {
  if (raw.trim() === "") return 0n;
  const value = parseMoney(raw);
  if (value === null) {
    issues.push({ field, code: "fee_invalid" });
    return 0n;
  }
  if (value < 0n) {
    issues.push({ field, code: "fee_negative" });
    return 0n;
  }
  return value;
}

/**
 * Ҳисоби пурраи ипотека.
 *
 * ҲАМАИ хатоҳо якбора бармегарданд, на аввалинаш: корбар набояд формаро панҷ
 * маротиба фиристад, то панҷ хатои алоҳидаро бинад.
 */
export function calculateMortgage(input: MortgageInput): MortgageOutcome {
  const issues: MortgageIssue[] = [];

  // --- нарх ---
  let price = 0n;
  if (input.price.trim() === "") {
    issues.push({ field: "price", code: "price_required" });
  } else {
    const parsed = parseMoney(input.price);
    if (parsed === null) {
      issues.push({ field: "price", code: "price_invalid" });
    } else if (parsed <= 0n) {
      issues.push({ field: "price", code: "price_not_positive" });
    } else {
      price = parsed;
    }
  }

  // --- пешпардохт ---
  let downPayment = 0n;
  const rawDown = input.downPayment.trim();
  if (rawDown !== "") {
    if (input.downPaymentMode === "percent") {
      const percent = parseFixed(rawDown);
      if (percent === null) {
        issues.push({ field: "downPayment", code: "down_payment_invalid" });
      } else if (percent < 0n) {
        issues.push({ field: "downPayment", code: "down_payment_negative" });
      } else if (percent > 100n * ONE) {
        issues.push({ field: "downPayment", code: "down_payment_percent_range" });
      } else if (price > 0n) {
        downPayment = divideRounded(price * percent, 100n * ONE);
      }
    } else {
      const amount = parseMoney(rawDown);
      if (amount === null) {
        issues.push({ field: "downPayment", code: "down_payment_invalid" });
      } else if (amount < 0n) {
        issues.push({ field: "downPayment", code: "down_payment_negative" });
      } else if (price > 0n && amount > price) {
        issues.push({ field: "downPayment", code: "down_payment_exceeds_price" });
      } else {
        downPayment = amount;
      }
    }
  }

  // --- меъёри солона (сатри холӣ = 0%, яъне қарзи бефоиз) ---
  let annualRate = 0n;
  const rawRate = input.annualRate.trim();
  if (rawRate !== "") {
    const parsed = parseFixed(rawRate);
    if (parsed === null) {
      issues.push({ field: "annualRate", code: "rate_invalid" });
    } else if (parsed < 0n) {
      issues.push({ field: "annualRate", code: "rate_negative" });
    } else if (parsed > BigInt(MAX_ANNUAL_RATE) * ONE) {
      issues.push({ field: "annualRate", code: "rate_too_high" });
    } else {
      annualRate = parsed;
    }
  }

  // --- мӯҳлат ---
  let months = 0;
  const termMonths = termToMonths(input);
  if (termMonths === null) {
    issues.push({ field: "term", code: "term_invalid" });
  } else if (termMonths === 0) {
    issues.push({ field: "term", code: "term_zero" });
  } else if (termMonths > MAX_TERM_MONTHS) {
    issues.push({ field: "term", code: "term_too_long" });
  } else {
    months = termMonths;
  }

  // --- пардохтҳои иловагӣ ---
  const monthlyFee = parseOptionalFee(input.monthlyFee, "monthlyFee", issues);
  const oneTimeFee = parseOptionalFee(input.oneTimeFee, "oneTimeFee", issues);

  if (issues.length > 0) return { ok: false, issues };

  // --- худи ҳисоб ---
  const loan = price - downPayment;
  const rate = monthlyRate(annualRate);
  const zeroRate = rate === 0n;
  const noLoan = loan <= 0n;

  let payment = 0n;
  if (!noLoan) {
    payment = zeroRate
      ? // Қарзи бефоиз: тақсими оддӣ. Ба БОЛО гирд мешавад, то маблағ маҳз дар
        // моҳи охирин пурра пӯшида шавад ва пардохти охирин аз дигарон калонтар
        // НАШАВАД (ҳангоми гирдкунии оддӣ чунин мешуд).
        (loan + BigInt(months) - 1n) / BigInt(months)
      : annuityPayment(loan, rate, months);
  }

  const { rows, totalInterest } = noLoan
    ? { rows: [] as MortgageScheduleRow[], totalInterest: 0n }
    : buildSchedule(loan, rate, payment, months);

  const actualMonths = rows.length;
  const totalPayment = loan + totalInterest;
  const totalFees = monthlyFee * BigInt(actualMonths) + oneTimeFee;
  const totalCost = downPayment + totalPayment + totalFees;
  const percentScaled = price > 0n ? divideRounded(downPayment * 10000n, price) : 0n;

  const result: MortgageResult = {
    currency: input.currency,
    price: formatMoneyValue(price),
    downPayment: formatMoneyValue(downPayment),
    downPaymentPercent: formatScaled(percentScaled, 2),
    loanAmount: formatMoneyValue(noLoan ? 0n : loan),
    annualRate: formatScaled(divideRounded(annualRate, 10n ** 18n), 2),
    termMonths: months,
    months: actualMonths,
    monthlyPayment: formatMoneyValue(payment),
    monthlyFee: formatMoneyValue(monthlyFee),
    monthlyTotal: formatMoneyValue(payment + monthlyFee),
    totalInterest: formatMoneyValue(totalInterest),
    totalPayment: formatMoneyValue(totalPayment),
    totalFees: formatMoneyValue(totalFees),
    totalCost: formatMoneyValue(totalCost),
    zeroRate,
    noLoan,
    schedule: rows,
  };

  return { ok: true, result };
}
