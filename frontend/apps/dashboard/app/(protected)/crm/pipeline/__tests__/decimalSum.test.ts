// Тестҳои ҷамъбасти сутуни қубур.
//
// Ин функсия ЯГОНА ҷоест, ки frontend маблағҳоро ҶАМЪ мекунад, бинобар ин
// дақиқии он алоҳида санҷида мешавад: ҳисоб бо `BigInt` дар тин мегузарад ва
// ҳеҷ гоҳ ба `Number` намерасад.

import { describe, expect, it } from "vitest";
import {
  singleCurrency,
  sumDecimalStrings,
} from "../../../../features/crm/pipeline/decimalSum";

describe("sumDecimalStrings", () => {
  it("маблағҳоро бе хатои IEEE-754 ҷамъ мекунад", () => {
    // Бо `Number` натиҷа 0.30000000000000004 мешуд.
    expect(sumDecimalStrings(["0.10", "0.20"])).toBe("0.30");
  });

  it("маблағи хеле калонро бе гум кардани дақиқӣ ҷамъ мекунад", () => {
    expect(sumDecimalStrings(["99999999999999.99", "0.01"])).toBe("100000000000000.00");
  });

  it("қимати холиро гузаронида, боқимондаро ҷамъ мекунад", () => {
    expect(sumDecimalStrings([null, undefined, "", "12.50"])).toBe("12.50");
  });

  it("маблағи манфиро дуруст ҳисоб мекунад", () => {
    expect(sumDecimalStrings(["100.00", "-25.50"])).toBe("74.50");
  });

  it("барои қимати ВАЙРОН `null` бармегардонад, на рақами тахминӣ", () => {
    expect(sumDecimalStrings(["12.00", "abc"])).toBeNull();
    expect(sumDecimalStrings(["1.234"])).toBeNull();
  });

  it("рӯйхати холӣ сифр медиҳад", () => {
    expect(sumDecimalStrings([])).toBe("0.00");
  });
});

describe("singleCurrency", () => {
  it("асъори ягонаро бармегардонад", () => {
    expect(singleCurrency(["TJS", "TJS", ""])).toBe("TJS");
  });

  it("барои асъори омехта `null` медиҳад — ҷамъи он бемаъно мебуд", () => {
    expect(singleCurrency(["TJS", "USD"])).toBeNull();
  });

  it("рӯйхати холӣ `null` медиҳад", () => {
    expect(singleCurrency([])).toBeNull();
  });
});
