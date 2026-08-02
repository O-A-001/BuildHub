// Ҳисоби ипотека: формулаи аннуитет, ҲАМАИ ҳолатҳои канорӣ ва
// худмувофиқатии ҷадвал бо ҷамъҳо.
//
// Ҳар ҳолати канории талабшуда (§2-и супориш) тести ҶУДОГОНА дорад:
// меъёри 0, пешпардохти 100 %, қимати манфӣ/нодуруст, мӯҳлати 0.

import { describe, expect, it } from "vitest";

import { annuityPayment, calculateMortgage } from "../calculator";
import { ONE, parseFixed, parseMoney } from "../decimal";
import {
  MAX_TERM_MONTHS,
  MORTGAGE_ERROR_CODES,
  type MortgageInput,
  type MortgageResult,
} from "../types";

function input(overrides: Partial<MortgageInput> = {}): MortgageInput {
  return {
    price: "300000",
    downPayment: "30",
    downPaymentMode: "percent",
    annualRate: "12",
    term: "10",
    termUnit: "years",
    monthlyFee: "",
    oneTimeFee: "",
    currency: "TJS",
    ...overrides,
  };
}

/** Натиҷаи муваффақ ё хатои возеҳи тест (то `as` дар ҳар сатр набошад). */
function ok(overrides: Partial<MortgageInput> = {}): MortgageResult {
  const outcome = calculateMortgage(input(overrides));
  if (!outcome.ok) {
    throw new Error(`ҳисоб бояд муваффақ мешуд: ${JSON.stringify(outcome.issues)}`);
  }
  return outcome.result;
}

/** Кодҳои хатои ҳисоб. */
function codes(overrides: Partial<MortgageInput> = {}): string[] {
  const outcome = calculateMortgage(input(overrides));
  return outcome.ok ? [] : outcome.issues.map((issue) => issue.code);
}

describe("аннуитет — формулаи асосӣ", () => {
  it("пардохти моҳонаро мувофиқи P = S·i/(1−(1+i)^−n) медиҳад", () => {
    // S = 210 000 (300 000 − 30 %), i = 1 %/моҳ, n = 120
    // P = 210000 · 0.01 / (1 − 1.01^−120) = 3 012.8859… -> 3 012.89
    const result = ok();
    expect(result.loanAmount).toBe("210000.00");
    expect(result.monthlyPayment).toBe("3012.89");
  });

  it("намунаи мустақили сеюм (500 000, 7 %, 30 сол)", () => {
    // P = 500000 · (0.07/12) / (1 − (1+0.07/12)^−360) = 3 326.5107… -> 3 326.51
    const result = ok({
      price: "500000",
      downPayment: "0",
      annualRate: "7",
      term: "30",
    });
    expect(result.loanAmount).toBe("500000.00");
    expect(result.monthlyPayment).toBe("3326.51");
  });

  it("мӯҳлат бо моҳ ҳамон натиҷаро медиҳад, ки бо сол", () => {
    const byYears = ok({ term: "10", termUnit: "years" });
    const byMonths = ok({ term: "120", termUnit: "months" });
    expect(byMonths.monthlyPayment).toBe(byYears.monthlyPayment);
    expect(byMonths.totalInterest).toBe(byYears.totalInterest);
  });

  it("`annuityPayment` бо меъёри сифр ба тақсими оддӣ мегузарад", () => {
    // Функсия содир мешавад, пас бояд бе истисно кор кунад.
    expect(annuityPayment(120000n, 0n, 12)).toBe(10000n);
  });
});

describe("худмувофиқатии ҷадвал ва ҷамъҳо", () => {
  it("ҷамъи қисми асосӣ АЙНАН ба маблағи қарз баробар аст", () => {
    const result = ok();
    const principal = result.schedule.reduce(
      (total, row) => total + (parseMoney(row.principal) as bigint),
      0n,
    );
    expect(principal).toBe(parseMoney(result.loanAmount));
  });

  it("ҷамъи фоизи сатрҳо АЙНАН ба `totalInterest` баробар аст", () => {
    const result = ok();
    const interest = result.schedule.reduce(
      (total, row) => total + (parseMoney(row.interest) as bigint),
      0n,
    );
    expect(interest).toBe(parseMoney(result.totalInterest));
  });

  it("бақияи сатри охирин ҳатман сифр аст", () => {
    for (const overrides of [
      {},
      { annualRate: "0" },
      { term: "50", termUnit: "years" as const },
      { price: "1", downPayment: "0", annualRate: "99", term: "50", termUnit: "years" as const },
    ]) {
      const result = ok(overrides);
      expect(result.schedule[result.schedule.length - 1]?.balance).toBe("0.00");
    }
  });

  it("`totalPayment` = қарз + фоиз ва `totalCost` пешпардохтро дар бар мегирад", () => {
    const result = ok();
    const loan = parseMoney(result.loanAmount) as bigint;
    const interest = parseMoney(result.totalInterest) as bigint;
    const down = parseMoney(result.downPayment) as bigint;
    expect(parseMoney(result.totalPayment)).toBe(loan + interest);
    expect(parseMoney(result.totalCost)).toBe(down + loan + interest);
  });

  it("ҷадвал маҳз ба қадри мӯҳлат сатр дорад", () => {
    expect(ok().schedule).toHaveLength(120);
    expect(ok({ term: "36", termUnit: "months" }).schedule).toHaveLength(36);
  });
});

describe("ҳолати канорӣ: меъёри сифр", () => {
  it("маблағро баробар тақсим мекунад ва ҳеҷ фоиз намегирад", () => {
    const result = ok({ price: "120000", downPayment: "0", annualRate: "0", term: "12", termUnit: "months" });
    expect(result.zeroRate).toBe(true);
    expect(result.monthlyPayment).toBe("10000.00");
    expect(result.totalInterest).toBe("0.00");
    expect(result.totalPayment).toBe("120000.00");
    expect(result.schedule.every((row) => row.interest === "0.00")).toBe(true);
  });

  it("сатри холии меъёр ҳамчун сифр фаҳмида мешавад, на ҳамчун хато", () => {
    const result = ok({ annualRate: "" });
    expect(result.zeroRate).toBe(true);
    expect(result.totalInterest).toBe("0.00");
  });

  it("бақияи тақсимнашаванда дар моҳи ОХИРИН пӯшида мешавад", () => {
    // 100.00 ба 3 моҳ: 33.34 + 33.34 + 33.32
    const result = ok({ price: "100", downPayment: "0", annualRate: "0", term: "3", termUnit: "months" });
    expect(result.schedule.map((row) => row.payment)).toEqual(["33.34", "33.34", "33.32"]);
    expect(result.totalPayment).toBe("100.00");
  });

  it("меъёри хеле хурд, ки ба сифр гирд мешавад, ҳамчун бефоиз ҳисоб мешавад", () => {
    const result = ok({ annualRate: "0.000000000000000001" });
    expect(result.zeroRate).toBe(true);
  });
});

describe("ҳолати канорӣ: пешпардохти 100 %", () => {
  it("қарз намемонад ва фоиз ҳисоб намешавад", () => {
    const result = ok({ downPayment: "100", downPaymentMode: "percent" });
    expect(result.noLoan).toBe(true);
    expect(result.loanAmount).toBe("0.00");
    expect(result.monthlyPayment).toBe("0.00");
    expect(result.totalInterest).toBe("0.00");
    expect(result.schedule).toHaveLength(0);
    expect(result.downPaymentPercent).toBe("100.00");
    expect(result.totalCost).toBe("300000.00");
  });

  it("ҳамон ҳолат бо МАБЛАҒИ баробари нарх", () => {
    const result = ok({ downPayment: "300000", downPaymentMode: "amount" });
    expect(result.noLoan).toBe(true);
    expect(result.loanAmount).toBe("0.00");
  });

  it("пешпардохти 0 % тамоми нархро ба қарз мебарорад", () => {
    const result = ok({ downPayment: "0" });
    expect(result.loanAmount).toBe("300000.00");
    expect(result.downPaymentPercent).toBe("0.00");
  });

  it("пешпардохти холӣ ҳамчун сифр фаҳмида мешавад", () => {
    expect(ok({ downPayment: "" }).loanAmount).toBe("300000.00");
  });

  it("фоизи касрӣ ба тийин дуруст гирд мешавад", () => {
    // 300 000 × 33.333 % = 99 999.00
    const result = ok({ downPayment: "33.333" });
    expect(result.downPayment).toBe("99999.00");
  });
});

describe("ҳолати канорӣ: мӯҳлат", () => {
  it("мӯҳлати 0 хатои возеҳ медиҳад", () => {
    expect(codes({ term: "0" })).toContain("term_zero");
    expect(codes({ term: "0", termUnit: "months" })).toContain("term_zero");
  });

  it("мӯҳлати нодуруст хатои возеҳ медиҳад", () => {
    for (const term of ["", "abc", "-5", "12.5"]) {
      expect(codes({ term })).toContain("term_invalid");
    }
  });

  it("мӯҳлати аз ҳад дароз рад мешавад", () => {
    expect(codes({ term: "51", termUnit: "years" })).toContain("term_too_long");
    expect(codes({ term: String(MAX_TERM_MONTHS + 1), termUnit: "months" })).toContain(
      "term_too_long",
    );
    // ҳудуди дақиқ ҳанӯз кор мекунад
    expect(codes({ term: String(MAX_TERM_MONTHS), termUnit: "months" })).toEqual([]);
  });
});

describe("ҳолати канорӣ: қиматҳои нодуруст ва манфӣ", () => {
  it("нархи набуда, нодуруст ва ғайримусбат ҷудо гузориш дода мешаванд", () => {
    expect(codes({ price: "" })).toEqual(["price_required"]);
    expect(codes({ price: "abc" })).toEqual(["price_invalid"]);
    expect(codes({ price: "0" })).toEqual(["price_not_positive"]);
    expect(codes({ price: "-100" })).toEqual(["price_not_positive"]);
  });

  it("пешпардохти манфӣ ва аз нарх зиёд рад мешавад", () => {
    expect(codes({ downPayment: "-1", downPaymentMode: "amount" })).toContain(
      "down_payment_negative",
    );
    expect(codes({ downPayment: "-1", downPaymentMode: "percent" })).toContain(
      "down_payment_negative",
    );
    expect(codes({ downPayment: "400000", downPaymentMode: "amount" })).toContain(
      "down_payment_exceeds_price",
    );
    expect(codes({ downPayment: "101", downPaymentMode: "percent" })).toContain(
      "down_payment_percent_range",
    );
    expect(codes({ downPayment: "not-a-number" })).toContain("down_payment_invalid");
  });

  it("меъёри манфӣ ва аз ҳад баланд рад мешавад", () => {
    expect(codes({ annualRate: "-1" })).toContain("rate_negative");
    expect(codes({ annualRate: "100.01" })).toContain("rate_too_high");
    expect(codes({ annualRate: "%%" })).toContain("rate_invalid");
    // ҳудуди дақиқ ҳанӯз кор мекунад
    expect(codes({ annualRate: "100" })).toEqual([]);
  });

  it("пардохти иловагии манфӣ ва нодуруст рад мешавад", () => {
    expect(codes({ monthlyFee: "-1" })).toContain("fee_negative");
    expect(codes({ oneTimeFee: "-1" })).toContain("fee_negative");
    expect(codes({ monthlyFee: "abc" })).toContain("fee_invalid");
    expect(codes({ oneTimeFee: "1,2,3" })).toContain("fee_invalid");
  });

  it("ҲАМАИ хатоҳоро якбора бармегардонад, на аввалинашро", () => {
    const result = codes({ price: "abc", annualRate: "-5", term: "0", monthlyFee: "-1" });
    expect(result).toEqual(
      expect.arrayContaining(["price_invalid", "rate_negative", "term_zero", "fee_negative"]),
    );
    expect(result).toHaveLength(4);
  });

  it("ҳар коди эълоншуда воқеан аз ҷое бармегардад", () => {
    // Худсанҷиши қарордод: рӯйхати кодҳо бо иҷро аз ҳам ҷудо намешавад.
    const produced = new Set<string>([
      ...codes({ price: "" }),
      ...codes({ price: "abc" }),
      ...codes({ price: "0" }),
      ...codes({ downPayment: "x" }),
      ...codes({ downPayment: "-1" }),
      ...codes({ downPayment: "400000", downPaymentMode: "amount" }),
      ...codes({ downPayment: "101" }),
      ...codes({ annualRate: "x" }),
      ...codes({ annualRate: "-1" }),
      ...codes({ annualRate: "101" }),
      ...codes({ term: "x" }),
      ...codes({ term: "0" }),
      ...codes({ term: "99" }),
      ...codes({ monthlyFee: "x" }),
      ...codes({ monthlyFee: "-1" }),
    ]);
    expect([...produced].sort()).toEqual([...MORTGAGE_ERROR_CODES].sort());
  });
});

describe("пардохтҳои иловагӣ", () => {
  it("ба пардохти моҳона ва хароҷоти умумӣ илова мешаванд, вале ба фоиз не", () => {
    const base = ok();
    const withFees = ok({ monthlyFee: "150", oneTimeFee: "2500" });
    expect(withFees.monthlyPayment).toBe(base.monthlyPayment);
    expect(withFees.totalInterest).toBe(base.totalInterest);
    expect(withFees.monthlyTotal).toBe("3162.89");
    // 150 × 120 + 2 500 = 20 500
    expect(withFees.totalFees).toBe("20500.00");
    expect(parseMoney(withFees.totalCost)).toBe(
      (parseMoney(base.totalCost) as bigint) + 2050000n,
    );
  });
});

describe("майдонҳои гузоришӣ", () => {
  it("асъор, меъёр ва мӯҳлатро бетағйир бармегардонад", () => {
    const result = ok({ currency: "USD", annualRate: "12,5" });
    expect(result.currency).toBe("USD");
    expect(result.annualRate).toBe("12.50");
    expect(result.termMonths).toBe(120);
    expect(result.months).toBe(120);
    expect(result.price).toBe("300000.00");
  });

  it("ҳиссаи пешпардохтро ҳамчун фоизи ду рақами каср медиҳад", () => {
    expect(ok({ downPayment: "75000", downPaymentMode: "amount" }).downPaymentPercent).toBe(
      "25.00",
    );
  });

  it("меъёри касрӣ дар собитнуқта нигоҳ дошта мешавад", () => {
    // 12,5 % солона -> i = 0.0104166… ; тафтиши он ки таҳлил ҳеҷ рақамро
    // напартофтааст.
    expect(parseFixed("12.5")).toBe((25n * ONE) / 2n);
  });
});
