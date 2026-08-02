// Пуррагии калидҳои луғат ва қоидаҳои форматкунӣ.
//
// Тест ҲАР калиди `APD`-ро дар ҲАР СЕ забон месанҷад: калиди набуда фавран
// сурх мешавад ва ҳеҷ гоҳ калиди хом ба саҳифаи оммавӣ намебарояд.

import { LOCALES, hasTranslation, translate } from "@buildhub/i18n";
import { describe, expect, it } from "vitest";

import { APD, apartmentDetailMessageKeys } from "../messages";
import {
  detailInitial,
  detailMessageKey,
  detailStatusKey,
  formatArea,
  formatCount,
  formatFlag,
  formatFloor,
  formatPrice,
  formatPricePerM2,
} from "../format";
import { shareableUrl } from "../ShareButton";
import { makeDetail } from "./_fixtures";

const t = (key: string): string => translate("tg", key);

describe("луғати саҳифаи тафсилот", () => {
  it("ҳар калиди истифодашаванда дар се забон вуҷуд дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of apartmentDetailMessageKeys()) {
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар ҳолати оммавӣ калиди худро дорад", () => {
    for (const status of ["available", "reserved", "sold", "not_available"] as const) {
      expect(hasTranslation("tg", detailStatusKey(status))).toBe(true);
    }
    expect(hasTranslation("tg", detailStatusKey(null))).toBe(true);
  });

  it("калидҳои такрорӣ надорад", () => {
    const values = Object.values(APD);
    expect(apartmentDetailMessageKeys()).toHaveLength(new Set(values).size);
  });
});

describe("detailMessageKey", () => {
  it("танҳо калиди namespace-и каталогро қабул мекунад", () => {
    expect(detailMessageKey("public.apartments.price.hidden", APD.priceHidden)).toBe(
      "public.apartments.price.hidden",
    );
  });

  it("калиди бегонаро ба fallback иваз мекунад", () => {
    expect(detailMessageKey("error.internal_error", APD.priceHidden)).toBe(APD.priceHidden);
    expect(detailMessageKey(null, APD.priceHidden)).toBe(APD.priceHidden);
  });
});

describe("форматкунӣ", () => {
  it("масоҳати набударо ҳамчун сатри холӣ мебарорад", () => {
    expect(formatArea("tg", null, t)).toBe("");
    expect(formatArea("tg", "", t)).toBe("");
  });

  it("нархи пинҳонро аз калиди backend мегирад", () => {
    const detail = makeDetail({
      price: null,
      price_display: "public.apartments.price.on_request",
    });
    expect(formatPrice("tg", detail, t)).toBe(
      translate("tg", "public.apartments.price.on_request"),
    );
  });

  it("нархи 1 м²-и пинҳон сатри холӣ медиҳад", () => {
    expect(formatPricePerM2("tg", { price_per_m2: null, currency: "TJS" }, t)).toBe("");
  });

  it("қимати мантиқиро ба матн табдил медиҳад (ҳеҷ `true` дар DOM)", () => {
    expect(formatFlag(true, t)).toBe(translate("tg", "public.apartments.detail.value.yes"));
    expect(formatFlag(false, t)).toBe(translate("tg", "public.apartments.detail.value.no"));
  });

  it("ададҳои набударо ҳамчун сатри холӣ мебарорад", () => {
    expect(formatCount(null)).toBe("");
    expect(formatCount(0)).toBe("0");
  });

  it("ошёнаро аз нишонаи таҳриршуда мегирад, вагарна аз рақам", () => {
    expect(formatFloor(makeDetail())).toBe("Ошёнаи 3");
    expect(
      formatFloor(makeDetail({ floor: { identifier: "f3", label: "", number: 3 } })),
    ).toBe("3");
    expect(formatFloor(makeDetail({ floor: null }))).toBe("");
  });

  it("ҳарфи аввалро аз сарлавҳаи кирилӣ дуруст мегирад", () => {
    expect(detailInitial("Хонаи 101")).toBe("Х");
    expect(detailInitial("   ")).toBe("?");
  });
});

describe("shareableUrl", () => {
  it("токени пешнамоишро аз пайванди мубодилашаванда мебарорад", () => {
    expect(
      shareableUrl("https://demo.test/tg/apartments/apt-101?preview_token=secret&utm=x"),
    ).toBe("https://demo.test/tg/apartments/apt-101?utm=x");
  });

  it("пайванди бе токенро тағйир намедиҳад", () => {
    expect(shareableUrl("https://demo.test/tg/apartments/apt-101")).toBe(
      "https://demo.test/tg/apartments/apt-101",
    );
  });

  it("сатри нодурустро ҳамон тавр бармегардонад", () => {
    expect(shareableUrl("not a url")).toBe("not a url");
  });
});
