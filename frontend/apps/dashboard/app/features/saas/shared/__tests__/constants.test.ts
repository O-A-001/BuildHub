// Тестҳои ёварони ФОРМАТи платформаи SaaS — функсияҳои СОФ.
//
// Талаботи асосӣ: ҳеҷ маблағ аз `number` намегузарад ва воҳиди ҳаҷм матни
// ТАРҶУМАШАВАНДА мегирад, на «GB»-и сахткодшуда.

import { describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import {
  EMPTY_TEXT,
  SAAS_PERMISSIONS,
  bytesText,
  countText,
  moneyText,
  percentText,
  saasRoutes,
  usagePercent,
} from "../constants";

const t = (key: string): string => translate("tg", key);

describe("moneyText", () => {
  it("садяки `DecimalString`-ро гум намекунад", () => {
    // `parseFloat("1250.10")` ин ҷо «1250,1» медод.
    expect(moneyText("tg", "1250.10", "TJS")).toContain("10");
    expect(moneyText("tg", "1250.10", "TJS")).toContain("TJS");
  });

  it("қимати холӣ ба аломати ягона меафтад", () => {
    expect(moneyText("tg", null, "TJS")).toBe(EMPTY_TEXT);
    expect(moneyText("tg", "", "TJS")).toBe(EMPTY_TEXT);
  });
});

describe("countText / percentText", () => {
  it("шумораро бе қисми касрӣ медиҳад", () => {
    expect(countText("tg", 57)).toBe("57");
    expect(countText("tg", null)).toBe(EMPTY_TEXT);
  });

  it("фоизро бо аломати `%` медиҳад", () => {
    expect(percentText("tg", "82.5")).toContain("%");
    expect(percentText("tg", null)).toBe(EMPTY_TEXT);
  });
});

describe("bytesText", () => {
  it("воҳидро аз ЛУҒАТ мегирад, на аз сатри сахткодшуда", () => {
    expect(bytesText("tg", 0, t)).toBe(`0 ${t("saas.unit.byte")}`);
    expect(bytesText("tg", 2048, t)).toContain(t("saas.unit.kb"));
    expect(bytesText("tg", 1024 * 1024 * 1024, t)).toContain(t("saas.unit.gb"));
  });

  it("сифр fallback НЕСТ — он қимати воқеист", () => {
    expect(bytesText("tg", 0, t)).not.toBe(EMPTY_TEXT);
  });

  it("қимати нест ба аломати ягона меафтад", () => {
    expect(bytesText("tg", null, t)).toBe(EMPTY_TEXT);
    expect(bytesText("tg", Number.NaN, t)).toBe(EMPTY_TEXT);
  });

  it("аз ТБ болотар намеравад — зинаи охирин мемонад", () => {
    const huge = 1024 ** 6;
    expect(bytesText("tg", huge, t)).toContain(t("saas.unit.tb"));
  });
});

describe("usagePercent", () => {
  it("фоизи оддиро ҳисоб мекунад", () => {
    expect(usagePercent(8, 10)).toBe(80);
    expect(usagePercent(12, 10)).toBe(120);
  });

  it("бе ҳудуд `null` медиҳад — «бемаҳдудият» фоиз надорад", () => {
    expect(usagePercent(8, null)).toBeNull();
    expect(usagePercent(8, undefined)).toBeNull();
  });

  /**
   * *** ЧАРО ИН ТЕСТ БАРЪАКС ШУД (P1-1) ***
   * Нусхаи пешин `usagePercent(8, 0) === null`-ро мустаҳкам мекард ва маҳз
   * ҳамон камбудиро қулф мезад: `null` дар `UsageMeter` маънои
   * «БЕМАҲДУДИЯТ» дорад, яъне ҳудуди `0` («тамоман манъ») ба корбар ҳамчун
   * «бе ҳад» нишон дода мешуд. Ин мустақим зидди қарордоди backend аст
   * (`services_entitlements.get_limit`: «`0` = тамоман манъ, `None` = бе
   * ҳад. Омехта кардани онҳо ё ҳамаро мебаст, ё ҳамаро мекушод»).
   *
   * `100` рақами ихтирои мизоҷ нест — маҳз ҳамонро сервер мефиристад:
   * `percent = None if limit is None else (current * 100 // limit if limit else 100)`.
   */
  it("ҳудуди сифр `100` медиҳад — «тамоман манъ», на «бемаҳдудият»", () => {
    expect(usagePercent(8, 0)).toBe(100);
    // Ҳатто бе ҳеҷ истифода: ҳуқуқ нест, яъне навор ПУР аст.
    expect(usagePercent(0, 0)).toBe(100);
  });

  it("танҳо `null`/`undefined` бемаҳдудият мемонанд", () => {
    expect(usagePercent(8, null)).toBeNull();
    expect(usagePercent(8, undefined)).toBeNull();
    expect(usagePercent(8, Number.NaN)).toBeNull();
  });
});

describe("иҷозатҳо ва роҳҳо", () => {
  it("ҳафт иҷозати ҷудо дорад ва ҳеҷ яке такрор намешавад", () => {
    const codes = Object.values(SAAS_PERMISSIONS);
    expect(codes).toHaveLength(7);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("ҳар роҳ бо slash сар мешавад ва бе slash тамом мешавад", () => {
    const wrong = Object.values(saasRoutes).filter(
      (href) => !href.startsWith("/") || href.endsWith("/")
    );
    expect(wrong).toEqual([]);
  });
});
