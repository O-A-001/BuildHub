// Форматкунии `DecimalString` — санги асосии тамоми модул.
//
// Ин тестҳо кафолат медиҳанд, ки қабати муштарак ПУЛРО ҲИСОБ НАМЕКУНАД: сатри
// сервер танҳо форматбандӣ мешавад ва аломати он аз худи САТР хонда мешавад.

import { describe, expect, it } from "vitest";
import {
  formatDecimalString,
  isNegativeDecimal,
  isZeroDecimal,
  sanitizeDecimalInput,
} from "../primitives";

describe("formatDecimalString", () => {
  it("рақами бутунро аз рост се-се ҷудо мекунад", () => {
    expect(formatDecimalString("1234567.89", "en")).toBe("1,234,567.89");
  });

  it("барои тоҷикӣ ҷои холии ноканда ва вергул истифода мебарад", () => {
    expect(formatDecimalString("1234567.89", "tg")).toBe("1 234 567,89");
  });

  it("қисми касрро БЕТАҒЙИР мемонад — round дар браузер нест", () => {
    // `0.1 + 0.2` -и JavaScript ҳеҷ гоҳ ба ин ҷо намерасад: мо танҳо матн.
    expect(formatDecimalString("0.10", "en")).toBe("0.10");
    expect(formatDecimalString("85000.005", "en")).toBe("85,000.005");
  });

  it("аломати минусро нигоҳ медорад", () => {
    expect(formatDecimalString("-2500.00", "en")).toBe("-2,500.00");
  });

  it("сатри ХОЛӢ ва `null` ба fallback меафтанд", () => {
    expect(formatDecimalString("", "tg")).toBe("—");
    expect(formatDecimalString(null, "tg")).toBe("—");
    expect(formatDecimalString(undefined, "tg", "нест")).toBe("нест");
  });

  it("шакли НОШИНОС айнан бармегардад, на `NaN`", () => {
    expect(formatDecimalString("1e5", "en")).toBe("1e5");
    expect(formatDecimalString("тақрибан 100", "tg")).toBe("тақрибан 100");
  });
});

describe("isNegativeDecimal", () => {
  it("танҳо рақами воқеан манфиро манфӣ мешуморад", () => {
    expect(isNegativeDecimal("-0.01")).toBe(true);
    expect(isNegativeDecimal("-1")).toBe(true);
    // «Минуси сифр» аз буҷет гузаштан НЕСТ.
    expect(isNegativeDecimal("-0.00")).toBe(false);
    expect(isNegativeDecimal("0.00")).toBe(false);
    expect(isNegativeDecimal(null)).toBe(false);
  });
});

describe("isZeroDecimal", () => {
  it("ҳамаи шаклҳои сифрро мешиносад", () => {
    expect(isZeroDecimal("0")).toBe(true);
    expect(isZeroDecimal("0.000")).toBe(true);
    expect(isZeroDecimal("-0.0")).toBe(true);
    expect(isZeroDecimal("0.01")).toBe(false);
    expect(isZeroDecimal("")).toBe(false);
  });
});

describe("sanitizeDecimalInput", () => {
  it("вергули клавиатураи маҳаллиро ба нуқта табдил медиҳад", () => {
    expect(sanitizeDecimalInput("1234,56")).toBe("1234.56");
  });

  it("ҳарф, ҷои холӣ ва нуқтаи дуюмро мепартояд", () => {
    expect(sanitizeDecimalInput("1 2a3.4.5")).toBe("123.45");
  });

  it("танҳо як минуси ПЕШОро нигоҳ медорад", () => {
    expect(sanitizeDecimalInput("-12-3")).toBe("-123");
    expect(sanitizeDecimalInput("12-3")).toBe("123");
  });
});
