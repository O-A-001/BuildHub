// Пуркунии пешакӣ аз URL ва сохтани истиноди корти квартира.
//
// Қоидаи асосӣ: қимати нодуруст ХОМӮШОНА партофта мешавад — URL-и дастӣ,
// ҳаволаи кӯҳна ва бот набояд саҳифаро шикананд.

import { describe, expect, it } from "vitest";

import { MORTGAGE_DEFAULTS, resolveMortgageDefaults } from "../defaults";
import { mortgageHref, parseMortgagePrefill, safeApartmentSlug } from "../prefill";

describe("parseMortgagePrefill", () => {
  it("бе ягон параметр пешфарзро бармегардонад", () => {
    const { input, apartment, fromQuery } = parseMortgagePrefill({});
    expect(input).toEqual(MORTGAGE_DEFAULTS);
    expect(apartment).toBeNull();
    expect(fromQuery).toBe(false);
  });

  it("нарх ва асъори корти квартираро мегирад", () => {
    const { input, apartment, fromQuery } = parseMortgagePrefill({
      apartment: "kvartira-101",
      price: "480000.00",
      currency: "usd",
    });
    expect(input.price).toBe("480000.00");
    expect(input.currency).toBe("USD");
    expect(apartment).toBe("kvartira-101");
    expect(fromQuery).toBe(true);
  });

  it("нархи нодуруст ё ғайримусбатро хомӯшона мепартояд", () => {
    for (const price of ["0", "-5", "abc", "", "1e5"]) {
      const { input, fromQuery } = parseMortgagePrefill({ price });
      expect(input.price).toBe(MORTGAGE_DEFAULTS.price);
      expect(fromQuery).toBe(false);
    }
  });

  it("асъори нодурустро мепартояд", () => {
    for (const currency of ["", "T", "TJSX", "12$"]) {
      expect(parseMortgagePrefill({ currency }).input.currency).toBe(
        MORTGAGE_DEFAULTS.currency,
      );
    }
  });

  it("шартҳои қарзро аз URL мегирад", () => {
    const { input } = parseMortgagePrefill({
      down: "150000",
      down_mode: "amount",
      rate: "9.5",
      term: "240",
      term_unit: "months",
    });
    expect(input.downPayment).toBe("150000");
    expect(input.downPaymentMode).toBe("amount");
    expect(input.annualRate).toBe("9.5");
    expect(input.term).toBe("240");
    expect(input.termUnit).toBe("months");
  });

  it("шартҳои берун аз ҳудудро мепартояд", () => {
    const { input } = parseMortgagePrefill({
      down: "101",
      rate: "150",
      term: "51",
    });
    expect(input.downPayment).toBe(MORTGAGE_DEFAULTS.downPayment);
    expect(input.annualRate).toBe(MORTGAGE_DEFAULTS.annualRate);
    expect(input.term).toBe(MORTGAGE_DEFAULTS.term);
  });

  it("реҷаи маблағ ҳудуди фоизро БЕКОР мекунад", () => {
    // Дар реҷаи `amount` қимати 101 комилан қонунист.
    const { input } = parseMortgagePrefill({ down: "101", down_mode: "amount" });
    expect(input.downPayment).toBe("101");
  });

  it("массиви такрории параметрро аз рӯи қимати ЯКУМ мехонад", () => {
    const { input } = parseMortgagePrefill({ price: ["500000", "1"] });
    expect(input.price).toBe("500000");
  });

  it("калиди бегонаро (utm ва ғайра) нодида мегирад", () => {
    const { input, fromQuery } = parseMortgagePrefill({
      utm_source: "telegram",
      whatever: "1",
    });
    expect(input).toEqual(MORTGAGE_DEFAULTS);
    expect(fromQuery).toBe(false);
  });

  it("пешфарзи додашударо эҳтиром мекунад", () => {
    const defaults = resolveMortgageDefaults({
      default_rate: "9",
      default_term_years: 20,
      default_down_payment_percent: "15",
      currency: "usd",
    });
    const { input } = parseMortgagePrefill({}, defaults);
    expect(input.annualRate).toBe("9");
    expect(input.term).toBe("20");
    expect(input.downPayment).toBe("15");
    expect(input.currency).toBe("USD");
  });
});

describe("safeApartmentSlug", () => {
  it("slug-и оддиро қабул мекунад", () => {
    expect(safeApartmentSlug("kvartira-101")).toBe("kvartira-101");
    expect(safeApartmentSlug("A1")).toBe("a1");
  });

  it("ҳар қимати хатарнокро рад мекунад", () => {
    for (const raw of ["", "-x", "../etc", "a b", "<script>", "a".repeat(101)]) {
      expect(safeApartmentSlug(raw)).toBeNull();
    }
    expect(safeApartmentSlug(null)).toBeNull();
  });
});

describe("mortgageHref", () => {
  it("бе нарх роҳи тозаро медиҳад", () => {
    expect(mortgageHref({ prefix: "", locale: "tg" })).toBe("/tg/mortgage");
    expect(mortgageHref({ prefix: "/c/demo", locale: "ru" })).toBe("/c/demo/ru/mortgage");
  });

  it("нарх ва асъорро бо тартиби АЛИФБОӢ мегузорад", () => {
    expect(
      mortgageHref({
        prefix: "/c/demo",
        locale: "tg",
        slug: "kvartira-101",
        price: "480000.00",
        currency: "TJS",
      }),
    ).toBe("/c/demo/tg/mortgage?apartment=kvartira-101&currency=TJS&price=480000.00");
  });

  it("нархи пинҳонро (null) ба URL намебарорад", () => {
    // `show_price=false` -> корт нарх надорад ва истинод низ бояд надошта
    // бошад: ҳеҷ маълумоти нав ошкор намешавад.
    expect(
      mortgageHref({ prefix: "", locale: "tg", slug: "kvartira-101", price: null, currency: "TJS" }),
    ).toBe("/tg/mortgage?apartment=kvartira-101");
  });

  it("асъорро бе нарх намегузорад", () => {
    expect(mortgageHref({ prefix: "", locale: "tg", currency: "USD" })).toBe("/tg/mortgage");
  });

  it("даври пурра мебандад: href -> parse -> ҳамон нарх", () => {
    const href = mortgageHref({
      prefix: "",
      locale: "tg",
      slug: "kvartira-7",
      price: "125000.50",
      currency: "USD",
    });
    const query = Object.fromEntries(new URLSearchParams(href.split("?")[1] ?? ""));
    const { input, apartment } = parseMortgagePrefill(query);
    expect(input.price).toBe("125000.50");
    expect(input.currency).toBe("USD");
    expect(apartment).toBe("kvartira-7");
  });
});

describe("resolveMortgageDefaults", () => {
  it("бе танзимот пешфарзи системаро медиҳад", () => {
    expect(resolveMortgageDefaults()).toEqual(MORTGAGE_DEFAULTS);
    expect(resolveMortgageDefaults(null)).toEqual(MORTGAGE_DEFAULTS);
  });

  it("танзимоти вайронро хомӯшона нодида мегирад", () => {
    expect(
      resolveMortgageDefaults({
        default_rate: "999",
        default_term_years: "abc",
        default_down_payment_percent: "-5",
        currency: "$$$",
      }),
    ).toEqual(MORTGAGE_DEFAULTS);
  });
});
