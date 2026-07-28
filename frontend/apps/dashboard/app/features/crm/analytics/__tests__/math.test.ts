// Тестҳои `analytics/math.ts` — арифметикаи бехатари таҳлил.
//
// ДУ ФАРЗИЯИ АСОСӢ, ки ин файл онҳоро посбонӣ мекунад:
//   1. МАБЛАҒ ҲЕҶ ГОҲ БА `number` ТАБДИЛ НАМЕШАВАД. Ҳамаи табдилҳо сатрӣ ё
//      `BigInt` мебошанд, бинобар ин рақами аз 2^53 калон дақиқиро гум
//      намекунад;
//   2. ТАҚСИМ БА СИФР ҲЕҶ ГОҲ ба `NaN`/`Infinity` намеорад — на дар геометрия ва
//      на дар матн.

import { describe, expect, it } from "vitest";
import {
  countPercentString,
  countRatio,
  decimalRatio,
  isDecimalLike,
  maxCount,
  maxDecimal,
  ratePercentString,
  shiftDecimalString,
  sumCounts,
} from "../math";

describe("shiftDecimalString", () => {
  it("moves the decimal point to the right without floating point", () => {
    expect(shiftDecimalString("0.1234", 2)).toBe("12.34");
    expect(shiftDecimalString("1.0000", 2)).toBe("100.00");
    expect(shiftDecimalString("0.0000", 2)).toBe("0.00");
    expect(shiftDecimalString("0.0001", 2)).toBe("0.01");
    expect(shiftDecimalString("5", 2)).toBe("500");
  });

  it("keeps full precision for values far beyond Number.MAX_SAFE_INTEGER", () => {
    // 9007199254740993 = 2^53 + 1 — маҳз он рақаме, ки `Number` онро гум
    // мекунад. Табдил сатрӣ аст, бинобар ин ҳар рақам ҷои худро нигоҳ медорад.
    expect(shiftDecimalString("90071992547409931234.5678", 2)).toBe("9007199254740993123456.78");
  });

  it("never renders a negative zero", () => {
    expect(shiftDecimalString("-0.0000", 2)).toBe("0.00");
    expect(shiftDecimalString("-0.1234", 2)).toBe("-12.34");
  });

  it("rejects anything that is not a decimal", () => {
    expect(shiftDecimalString("abc", 2)).toBeNull();
    expect(shiftDecimalString("", 2)).toBeNull();
    expect(shiftDecimalString(null, 2)).toBeNull();
    expect(shiftDecimalString(undefined, 2)).toBeNull();
    expect(shiftDecimalString("1.2.3", 2)).toBeNull();
    expect(shiftDecimalString("1e5", 2)).toBeNull();
  });
});

describe("ratePercentString", () => {
  it("turns the backend 0..1 share into a percent string", () => {
    expect(ratePercentString("0.1250")).toBe("12.50");
    expect(ratePercentString("1.0000")).toBe("100.00");
    expect(ratePercentString("0.0000")).toBe("0.00");
  });

  it("returns null for a missing share instead of pretending it is zero", () => {
    expect(ratePercentString(null)).toBeNull();
    expect(ratePercentString(undefined)).toBeNull();
  });
});

describe("decimalRatio", () => {
  it("computes the geometric ratio of two decimal amounts", () => {
    expect(decimalRatio("50.00", "100.00")).toBeCloseTo(0.5, 4);
    expect(decimalRatio("100.00", "100.00")).toBe(1);
  });

  it("returns 0 instead of Infinity or NaN when the denominator is zero", () => {
    expect(decimalRatio("100.00", "0.00")).toBe(0);
    expect(decimalRatio("100.00", null)).toBe(0);
    expect(decimalRatio(null, "100.00")).toBe(0);
    expect(decimalRatio("abc", "100.00")).toBe(0);
    expect(Number.isNaN(decimalRatio("1", "0"))).toBe(false);
  });

  it("clamps to the 0..1 range so a bar never leaves the chart", () => {
    expect(decimalRatio("200.00", "100.00")).toBe(1);
    expect(decimalRatio("-50.00", "100.00")).toBe(0);
  });

  it("stays exact for amounts larger than Number.MAX_SAFE_INTEGER", () => {
    expect(decimalRatio("9007199254740993000.00", "18014398509481986000.00")).toBeCloseTo(0.5, 4);
  });
});

describe("countRatio", () => {
  it("guards every degenerate denominator", () => {
    expect(countRatio(1, 0)).toBe(0);
    expect(countRatio(0, 0)).toBe(0);
    expect(countRatio(1, Number.NaN)).toBe(0);
    expect(countRatio(Number.POSITIVE_INFINITY, 10)).toBe(0);
  });

  it("clamps and computes the usual case", () => {
    expect(countRatio(3, 4)).toBeCloseTo(0.75, 6);
    expect(countRatio(9, 4)).toBe(1);
    expect(countRatio(-2, 4)).toBe(0);
  });
});

describe("countPercentString", () => {
  it("computes an exact percent with integer arithmetic", () => {
    expect(countPercentString(3, 4)).toBe("75.00");
    expect(countPercentString(1, 3)).toBe("33.33");
    expect(countPercentString(2, 3)).toBe("66.67");
    expect(countPercentString(0, 5)).toBe("0.00");
    expect(countPercentString(5, 5)).toBe("100.00");
  });

  it("returns null for a zero total — the UI shows «no data», never NaN", () => {
    expect(countPercentString(0, 0)).toBeNull();
    expect(countPercentString(3, 0)).toBeNull();
    expect(countPercentString(3, -1)).toBeNull();
    expect(countPercentString(-1, 5)).toBeNull();
  });
});

describe("aggregation helpers", () => {
  it("sums the by_status map and ignores broken values", () => {
    expect(sumCounts({ planned: 2, done: 3 })).toBe(5);
    expect(sumCounts({})).toBe(0);
    expect(sumCounts({ a: Number.NaN, b: 4 })).toBe(4);
  });

  it("finds the largest decimal without converting to number", () => {
    expect(maxDecimal(["10.00", "2000.00", "3.00"])).toBe("2000.00");
    expect(maxDecimal([])).toBe("0");
    expect(maxDecimal([null, undefined, "abc"])).toBe("0");
  });

  it("finds the largest count and treats an empty list as zero", () => {
    expect(maxCount([1, 9, 3])).toBe(9);
    expect(maxCount([])).toBe(0);
    expect(maxCount([Number.NaN, -5])).toBe(0);
  });
});

describe("isDecimalLike", () => {
  it("accepts the backend decimal shape only", () => {
    expect(isDecimalLike("0.00")).toBe(true);
    expect(isDecimalLike("-12")).toBe(true);
    expect(isDecimalLike(" 1.5 ")).toBe(true);
    expect(isDecimalLike("")).toBe(false);
    expect(isDecimalLike(null)).toBe(false);
    expect(isDecimalLike("1,5")).toBe(false);
  });
});
