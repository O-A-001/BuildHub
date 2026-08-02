// Ядрои арифметикӣ: таҳлил, формат, гирдкунӣ ва дараҷа.
//
// Ҳадафи асосии ин файл — исботи он, ки ҳеҷ ҷо `number` истифода намешавад ва
// қиматҳое, ки дар IEEE-754 хато медиҳанд, ин ҷо ДАҚИҚанд.

import { describe, expect, it } from "vitest";

import {
  FIXED_SCALE,
  MONEY_SCALE,
  ONE,
  applyFixedToMoney,
  divFixed,
  divideRounded,
  formatMoneyValue,
  formatScaled,
  mulFixed,
  parseDecimal,
  parseFixed,
  parseMoney,
  parseWholeNumber,
  powFixed,
} from "../decimal";

describe("parseDecimal", () => {
  it("миқёси пулро дуруст мегирад", () => {
    expect(parseMoney("0")).toBe(0n);
    expect(parseMoney("1")).toBe(100n);
    expect(parseMoney("1.5")).toBe(150n);
    expect(parseMoney("1234.56")).toBe(123456n);
    expect(parseMoney("-12.34")).toBe(-1234n);
  });

  it("вергулро ҳамчун ҷудокунандаи касрӣ қабул мекунад", () => {
    // Клавиатураи тоҷикӣ ва русӣ маҳз вергул медиҳад.
    expect(parseMoney("1234,56")).toBe(123456n);
    expect(parseMoney("0,05")).toBe(5n);
  });

  it("фосилаҳои гурӯҳбандиро (аз ҷумла U+00A0 ва U+202F) мепартояд", () => {
    // Маҳз ҳамин рамзҳоро `Intl.NumberFormat` ҳангоми гурӯҳбандӣ мегузорад:
    // агар онҳо рад мешуданд, маблағи форматшудаи худи мо ҳангоми бозгашт ба
    // форма «адади нодуруст» мешуд.
    expect(parseMoney("1 234,56")).toBe(123456n);
    expect(parseMoney("1 234,56")).toBe(123456n);
    expect(parseMoney("1 234.56")).toBe(123456n);
    expect(parseMoney("1 234.56")).toBe(123456n);
    expect(parseMoney("1'234.56")).toBe(123456n);
  });

  it("рақами зиёдатиро «нисф ба боло» гирд мекунад", () => {
    expect(parseMoney("0.004")).toBe(0n);
    expect(parseMoney("0.005")).toBe(1n);
    expect(parseMoney("0.009")).toBe(1n);
    // гирдкунӣ бо интиқол ба қисми бутун
    expect(parseMoney("0.999")).toBe(100n);
    expect(parseMoney("9.999")).toBe(1000n);
    // гирдкунии «аз сифр дур» барои қимати манфӣ
    expect(parseMoney("-0.005")).toBe(-1n);
  });

  it("вуруди нодурустро РАД мекунад, на ин ки хомӯшона таъбир кунад", () => {
    for (const raw of ["", "   ", "abc", "1.2.3", "1e5", "12,5,7", "--1", "1-2", ".", "+"]) {
      expect(parseMoney(raw)).toBeNull();
    }
  });

  it("шакли кӯтоҳро мефаҳмад", () => {
    expect(parseMoney(".5")).toBe(50n);
    expect(parseMoney("5.")).toBe(500n);
    expect(parseMoney("+7")).toBe(700n);
  });

  it("миқёси собитнуқтаро нигоҳ медорад", () => {
    expect(parseFixed("1")).toBe(ONE);
    expect(parseFixed("0.5")).toBe(ONE / 2n);
    expect(parseFixed("18")).toBe(18n * ONE);
    expect(FIXED_SCALE).toBe(20);
    expect(MONEY_SCALE).toBe(2);
  });

  it("миқёси сифрро дастгирӣ мекунад", () => {
    expect(parseDecimal("12.6", 0)).toBe(13n);
    expect(parseDecimal("12.4", 0)).toBe(12n);
  });
});

describe("parseWholeNumber", () => {
  it("танҳо адади бутуни ғайриманфиро мегирад", () => {
    expect(parseWholeNumber("15")).toBe(15);
    expect(parseWholeNumber(" 180 ")).toBe(180);
    expect(parseWholeNumber("0")).toBe(0);
  });

  it("касрро ва аломати минусро РАД мекунад", () => {
    for (const raw of ["12.5", "12,5", "-3", "", "abc", "1e3"]) {
      expect(parseWholeNumber(raw)).toBeNull();
    }
  });
});

describe("formatScaled", () => {
  it("ҳамеша ҳамон шумораи рақами касрро медиҳад", () => {
    expect(formatMoneyValue(0n)).toBe("0.00");
    expect(formatMoneyValue(5n)).toBe("0.05");
    expect(formatMoneyValue(123456n)).toBe("1234.56");
    expect(formatMoneyValue(-1234n)).toBe("-12.34");
    expect(formatScaled(1234n, 0)).toBe("1234");
  });

  it("бо `parseDecimal` даври пурра мебандад", () => {
    for (const raw of ["0.00", "1.05", "999999999.99", "-3.50"]) {
      const parsed = parseMoney(raw);
      expect(parsed).not.toBeNull();
      expect(formatMoneyValue(parsed as bigint)).toBe(raw);
    }
  });
});

describe("divideRounded", () => {
  it("нисфро ба боло (аз сифр дур) мебарад", () => {
    expect(divideRounded(1n, 2n)).toBe(1n);
    expect(divideRounded(-1n, 2n)).toBe(-1n);
    expect(divideRounded(1n, 3n)).toBe(0n);
    expect(divideRounded(2n, 3n)).toBe(1n);
    expect(divideRounded(-3n, 2n)).toBe(-2n);
  });

  it("тақсим ба сифрро ошкоро хато мекунад", () => {
    expect(() => divideRounded(1n, 0n)).toThrow();
  });
});

describe("собитнуқта", () => {
  it("зарб ва тақсимро бе гум кардани дақиқӣ иҷро мекунад", () => {
    const half = ONE / 2n;
    expect(mulFixed(half, half)).toBe(ONE / 4n);
    expect(divFixed(ONE, 4n * ONE)).toBe(ONE / 4n);
  });

  it("0.1 + 0.2 = 0.3-ро ДАҚИҚ нигоҳ медорад", () => {
    // Маҳз ҳамин ҷой аст, ки `number` шикаста мешавад.
    const a = parseFixed("0.1") as bigint;
    const b = parseFixed("0.2") as bigint;
    expect(a + b).toBe(parseFixed("0.3"));
    expect(formatScaled(a + b, FIXED_SCALE)).toBe("0.30000000000000000000");
  });

  it("дараҷаро дуруст мешуморад", () => {
    expect(powFixed(2n * ONE, 0)).toBe(ONE);
    expect(powFixed(2n * ONE, 1)).toBe(2n * ONE);
    expect(powFixed(2n * ONE, 10)).toBe(1024n * ONE);
    expect(powFixed(ONE, 600)).toBe(ONE);
  });

  it("дараҷаи нодурустро рад мекунад", () => {
    expect(() => powFixed(ONE, -1)).toThrow();
    expect(() => powFixed(ONE, 1.5)).toThrow();
  });

  it("(1+i)^n-и меъёри воқеӣ ба қимати мунтазар наздик аст", () => {
    // i = 1 % дар як моҳ, n = 12 -> 1.01^12 ≈ 1.126825030131969720661
    const growth = powFixed(ONE + ONE / 100n, 12);
    expect(formatScaled(growth, 20).slice(0, 14)).toBe("1.126825030131");
  });

  it("маблағро ба меъёр зарб мезанад ва ба тийин гирд мекунад", () => {
    // 100 000.00 × 1.5 % = 1 500.00
    expect(applyFixedToMoney(10000000n, divFixed(15n * ONE, 1000n * ONE))).toBe(150000n);
    // гирдкунӣ: 1.00 × 0.005 = 0.005 -> 0.01
    expect(applyFixedToMoney(100n, divFixed(5n * ONE, 1000n * ONE))).toBe(1n);
  });
});
