// Тестҳои `features/crm/shared/format.ts`.
//
// ДУ ФАРЗИЯИ АСОСӢ:
//
// 1. МАБЛАҒ ҲЕҶ ГОҲ ба `number` табдил намеёбад. Тести марказӣ рақамеро мегирад,
//    ки IEEE-754 онро НИГОҲ ДОШТА НАМЕТАВОНАД ("12345678901234567.89" ->
//    `Number` онро ба ...568 мудаввар мекунад) ва талаб мекунад, ки натиҷа
//    ҳамаи рақамҳои аслиро дошта бошад.
// 2. САНА ҳамеша аз `Intl` меояд ва барои се забон ФАРҚ мекунад.
//
// Ҳамаи функсияҳо СОФанд — ҳеҷ render ва ҳеҷ provider лозим нест.

import { describe, expect, it } from "vitest";
import { LOCALES, formatDecimal as i18nFormatDecimal, type Locale } from "@buildhub/i18n";
import {
  formatArea,
  formatCount,
  formatDate,
  formatDateTime,
  formatDateTimeRange,
  formatDecimal,
  formatMoney,
  formatPercent,
  formatRelative,
  formatTime,
  intlLocale,
  isOverdue,
} from "../format";

/**
 * `Intl` фосилаи ноканда (U+00A0) ва фосилаи танги ноканда (U+202F) истифода
 * мебарад. Барои тест онҳо ба фосилаи оддӣ табдил дода мешаванд — вагарна
 * муқоиса ба версияи ICU-и муҳит вобаста мешуд.
 */
function normalizeSpaces(value: string): string {
  return value.replace(/[\u00A0\u202F\u2009]/g, " ");
}

/** Танҳо рақамҳо — барои санҷиши ДАҚИҚИИ Decimal. */
function digitsOf(value: string): string {
  return value.replace(/\D/g, "");
}

/** Лаҳзаи собит: 05.03.2026, 14:07 UTC. */
const MOMENT = "2026-03-05T14:07:00Z";
const UTC = { timeZone: "UTC" } as const;

describe("intlLocale — харитаи забонҳо", () => {
  it("тоҷикӣ қоидаҳои русиро мегирад, инглисӣ — амрикоиро", () => {
    expect(intlLocale("tg")).toBe("ru-RU");
    expect(intlLocale("ru")).toBe("ru-RU");
    expect(intlLocale("en")).toBe("en-US");
  });

  it("ҳар забони барнома тег дорад", () => {
    for (const locale of LOCALES) {
      expect(intlLocale(locale)).not.toBe("");
    }
  });
});

// --- рақамҳо -----------------------------------------------------------------

describe("formatDecimal — дақиқии Decimal ҳеҷ гоҳ гум намешавад", () => {
  it("рақами калон, ки `number` онро вайрон мекунад, пурра нигоҳ дошта мешавад", () => {
    const raw = "12345678901234567.89";

    // Исботи он ки муаммо ВОҚЕӢ аст: `Number` рақами охирро иваз мекунад ва
    // қисми касрӣ тамоман нест мешавад.
    expect(String(Number(raw))).toBe("12345678901234568");
    expect(Number(raw).toFixed(2)).not.toBe("12345678901234567.89");

    const formatted = formatDecimal(raw, "tg");
    expect(digitsOf(formatted)).toBe("1234567890123456789");
    expect(normalizeSpaces(formatted)).toBe("12 345 678 901 234 567,89");
    // Рақами вайроншудаи `Number` набояд дар натиҷа бошад.
    expect(digitsOf(formatted)).not.toContain("12345678901234568");
  });

  it("ҳамон рақам дар се забон ҳамон РАҚАМҲО-ро медиҳад", () => {
    const raw = "98765432109876543.21";
    for (const locale of LOCALES) {
      expect(digitsOf(formatDecimal(raw, locale))).toBe("9876543210987654321");
    }
    expect(normalizeSpaces(formatDecimal(raw, "en"))).toBe("98,765,432,109,876,543.21");
  });

  it("мудаввар кардани рақами дароз бе `number` иҷро мешавад", () => {
    // 0.005 -> 0.01 (нимҳо ба боло) ва интиқол ба қисми бутун.
    expect(normalizeSpaces(formatDecimal("9999999999999999.995", "en"))).toBe(
      "10,000,000,000,000,000.00"
    );
    expect(formatDecimal("1.005", "en", 2)).toBe("1.01");
    expect(formatDecimal("1.004", "en", 2)).toBe("1.00");
  });

  it("шумораи рақамҳои касрӣ идорашаванда аст", () => {
    expect(formatDecimal("1234.5678", "en", 0)).toBe("1,235");
    expect(formatDecimal("1234.5678", "en", 3)).toBe("1,234.568");
  });

  it("сифри манфӣ аломати минус намегирад", () => {
    expect(formatDecimal("-0.00", "en")).toBe("0.00");
    expect(formatDecimal("-0.004", "en", 2)).toBe("0.00");
    expect(formatDecimal("-0.006", "en", 2)).toBe("-0.01");
  });

  it("қимати ғайрирақамӣ ҳамон тавр бармегардад — маълумоти вайрон пинҳон намешавад", () => {
    expect(formatDecimal("abc", "tg")).toBe("abc");
    expect(formatDecimal("12,34,56", "tg")).toBe("12,34,56");
  });

  it("қимати холӣ сатри холӣ медиҳад", () => {
    expect(formatDecimal("", "tg")).toBe("");
    expect(formatDecimal(null, "tg")).toBe("");
    expect(formatDecimal(undefined, "tg")).toBe("");
  });

  it("тартиби аргументҳо аз пакет ФАРҚ мекунад ва натиҷа якхела аст", () => {
    // Пакет `(locale, value, digits)` мегирад, ин ҷо `(value, locale, digits)`.
    expect(formatDecimal("1234.5", "ru", 2)).toBe(i18nFormatDecimal("ru", "1234.5", 2));
  });
});

describe("formatMoney / formatArea / formatPercent / formatCount", () => {
  it("маблағ бо рамзи асъор", () => {
    expect(normalizeSpaces(formatMoney("1234567.89", "tg", "TJS"))).toBe("1 234 567,89 TJS");
    expect(normalizeSpaces(formatMoney("1234567.89", "en", "USD"))).toBe("1,234,567.89 USD");
  });

  it("маблағи бе асъор танҳо рақам аст", () => {
    expect(normalizeSpaces(formatMoney("1234567.89", "en", ""))).toBe("1,234,567.89");
  });

  it("маблағи вайрон бе асъор бармегардад", () => {
    expect(formatMoney("не рақам", "tg", "TJS")).toBe("не рақам");
  });

  it("масоҳат ҳамеша ду рақами касрӣ дорад", () => {
    expect(formatArea("72.5", "en")).toBe("72.50");
    expect(formatArea("72", "en")).toBe("72.00");
    expect(formatArea(null, "en")).toBe("");
  });

  it("фоиз рамзи худро аз `Intl` мегирад", () => {
    expect(normalizeSpaces(formatPercent("12.50", "tg"))).toBe("12,50 %");
    expect(normalizeSpaces(formatPercent("12.5", "ru", 1))).toBe("12,5 %");
    // Дар en-US рамз бе фосила мечаспад.
    expect(normalizeSpaces(formatPercent("12.5", "en", 1))).toBe("12.5%");
  });

  it("фоизи вайрон ҳамон тавр бармегардад ва холӣ — сатри холӣ", () => {
    expect(formatPercent("abc", "tg")).toBe("abc");
    expect(formatPercent("", "tg")).toBe("");
    expect(formatPercent(null, "tg")).toBe("");
  });

  it("шумораи бутун бо гурӯҳбандии ҳазорҳо", () => {
    expect(normalizeSpaces(formatCount(1234567, "tg"))).toBe("1 234 567");
    expect(normalizeSpaces(formatCount(1234567, "en"))).toBe("1,234,567");
    expect(formatCount(0, "en")).toBe("0");
  });

  it("шумораи номавҷуд ё беохир сатри холӣ медиҳад", () => {
    expect(formatCount(null, "en")).toBe("");
    expect(formatCount(undefined, "en")).toBe("");
    expect(formatCount(Number.NaN, "en")).toBe("");
    expect(formatCount(Number.POSITIVE_INFINITY, "en")).toBe("");
  });
});

// --- сана ва вақт ------------------------------------------------------------

describe("formatDate / formatDateTime / formatTime — ҳар се забон", () => {
  it("тартиби рӯз/моҳ ба забон вобаста аст", () => {
    expect(formatDate(MOMENT, "tg", UTC)).toBe("05.03.2026");
    expect(formatDate(MOMENT, "ru", UTC)).toBe("05.03.2026");
    expect(formatDate(MOMENT, "en", UTC)).toBe("03/05/2026");
  });

  it("сана ва вақт бе сония, бо соати 24-соата", () => {
    expect(normalizeSpaces(formatDateTime(MOMENT, "tg", UTC))).toBe("05.03.2026, 14:07");
    expect(normalizeSpaces(formatDateTime(MOMENT, "ru", UTC))).toBe("05.03.2026, 14:07");
    expect(normalizeSpaces(formatDateTime(MOMENT, "en", UTC))).toBe("03/05/2026, 14:07");
  });

  it("танҳо вақт", () => {
    for (const locale of LOCALES) {
      expect(normalizeSpaces(formatTime(MOMENT, locale, UTC))).toBe("14:07");
    }
  });

  it("минтақаи вақт натиҷаро воқеан иваз мекунад", () => {
    // 05.03.2026 23:30 UTC -> 06.03.2026 дар Душанбе (+05:00).
    const late = "2026-03-05T23:30:00Z";
    expect(formatDate(late, "ru", UTC)).toBe("05.03.2026");
    expect(formatDate(late, "ru", { timeZone: "Asia/Dushanbe" })).toBe("06.03.2026");
  });

  it("минтақаи НОДУРУСТ саҳифаро намешиканад", () => {
    // `Intl` бо минтақаи номаълум `RangeError` мепартояд — функсия онро мегирад.
    expect(() => formatDate(MOMENT, "ru", { timeZone: "Mars/Olympus" })).not.toThrow();
    expect(formatDate(MOMENT, "ru", { timeZone: "Mars/Olympus" })).not.toBe("");
    expect(() => formatDateTime(MOMENT, "ru", { timeZone: "Mars/Olympus" })).not.toThrow();
    expect(() => formatTime(MOMENT, "ru", { timeZone: "Mars/Olympus" })).not.toThrow();
  });

  it("қимати вайрон ҳамон тавр бармегардад, холӣ — сатри холӣ", () => {
    expect(formatDate("не сана", "tg")).toBe("не сана");
    expect(formatDateTime("не сана", "tg")).toBe("не сана");
    expect(formatTime("не сана", "tg")).toBe("не сана");
    expect(formatDate(null, "tg")).toBe("");
    expect(formatDateTime(undefined, "tg")).toBe("");
    expect(formatTime("", "tg")).toBe("");
  });

  it("санаи бе вақт (`ISODate`) низ кор мекунад", () => {
    expect(formatDate("2026-03-05", "ru", UTC)).toBe("05.03.2026");
  });
});

describe("formatRelative — матн аз ICU меояд, на аз луғати мо", () => {
  const now = new Date("2026-03-05T12:00:00Z").getTime();

  it("гузашта: се рӯз пеш", () => {
    expect(formatRelative("2026-03-02T12:00:00Z", "ru", { now })).toBe("3 дня назад");
    expect(formatRelative("2026-03-02T12:00:00Z", "en", { now })).toBe("3 days ago");
  });

  it("оянда: се соат баъд", () => {
    expect(formatRelative("2026-03-05T15:00:00Z", "ru", { now })).toBe("через 3 часа");
    expect(formatRelative("2026-03-05T15:00:00Z", "en", { now })).toBe("in 3 hours");
  });

  it("`numeric: auto` ба ҷои «1 рӯз пеш» «дирӯз» медиҳад", () => {
    expect(formatRelative("2026-03-04T12:00:00Z", "ru", { now })).toBe("вчера");
    expect(formatRelative("2026-03-04T12:00:00Z", "en", { now })).toBe("yesterday");
  });

  it("воҳиди калонтарин интихоб мешавад", () => {
    expect(formatRelative("2025-03-05T12:00:00Z", "en", { now })).toBe("last year");
    expect(formatRelative("2026-01-05T12:00:00Z", "en", { now })).toBe("2 months ago");
    expect(formatRelative("2026-02-19T12:00:00Z", "en", { now })).toBe("2 weeks ago");
  });

  it("ҳамон лаҳза «ҳозир» аст", () => {
    expect(formatRelative("2026-03-05T12:00:00Z", "en", { now })).toBe("now");
  });

  it("шакли ҷамъи русӣ аз ICU меояд (2 vs 5)", () => {
    const day = 86_400_000;
    expect(formatRelative(new Date(now - 5 * day).toISOString(), "ru", { now })).toBe(
      "5 дней назад"
    );
    expect(formatRelative(new Date(now - 3 * day).toISOString(), "ru", { now })).toBe(
      "3 дня назад"
    );
  });

  it("қимати вайрон ҳамон сатри аслиро медиҳад", () => {
    expect(formatRelative("не сана", "en", { now })).toBe("не сана");
    expect(formatRelative(null, "en", { now })).toBe("");
  });
});

describe("isOverdue", () => {
  const now = new Date("2026-03-05T12:00:00Z").getTime();

  it("лаҳзаи гузашта мӯҳлатгузашта аст", () => {
    expect(isOverdue("2026-03-05T11:59:59Z", now)).toBe(true);
  });

  it("лаҳзаи оянда не", () => {
    expect(isOverdue("2026-03-05T12:00:01Z", now)).toBe(false);
  });

  it("қимати холӣ ё вайрон ҳеҷ гоҳ мӯҳлатгузашта нест", () => {
    expect(isOverdue(null, now)).toBe(false);
    expect(isOverdue("", now)).toBe(false);
    expect(isOverdue("не сана", now)).toBe(false);
  });
});

describe("formatDateTimeRange", () => {
  it("дар як рӯз сана як бор навишта мешавад", () => {
    const text = normalizeSpaces(
      formatDateTimeRange("2026-03-05T09:00:00Z", "2026-03-05T10:30:00Z", "ru", UTC)
    );
    expect(text).toBe("05.03.2026, 09:00 – 10:30");
  });

  it("дар ду рӯзи гуногун ҳарду сана пурра навишта мешаванд", () => {
    const text = normalizeSpaces(
      formatDateTimeRange("2026-03-05T23:00:00Z", "2026-03-06T01:00:00Z", "ru", UTC)
    );
    expect(text).toBe("05.03.2026, 23:00 – 06.03.2026, 01:00");
  });

  it("минтақаи вақт ба қарори «як рӯз» таъсир мерасонад", () => {
    const from = "2026-03-05T23:00:00Z";
    const to = "2026-03-06T01:00:00Z";
    // Дар Душанбе (+05:00) ҳарду лаҳза 06.03 мешаванд -> сана як бор.
    const local = normalizeSpaces(
      formatDateTimeRange(from, to, "ru", { timeZone: "Asia/Dushanbe" })
    );
    expect(local).toBe("06.03.2026, 04:00 – 06:00");
  });

  it("як тарафи холӣ танҳо тарафи дигарро медиҳад", () => {
    expect(normalizeSpaces(formatDateTimeRange(null, MOMENT, "ru", UTC))).toBe(
      "05.03.2026, 14:07"
    );
    expect(normalizeSpaces(formatDateTimeRange(MOMENT, null, "ru", UTC))).toBe(
      "05.03.2026, 14:07"
    );
  });

  it("ҳарду холӣ — сатри холӣ", () => {
    expect(formatDateTimeRange(null, null, "ru")).toBe("");
    expect(formatDateTimeRange("", "", "ru")).toBe("");
  });
});

describe("ҳар се забон натиҷаи ҷудогона медиҳанд", () => {
  it("формати сана дар `en` аз `ru`/`tg` фарқ мекунад", () => {
    const byLocale = new Map<Locale, string>();
    for (const locale of LOCALES) byLocale.set(locale, formatDate(MOMENT, locale, UTC));
    expect(byLocale.get("tg")).toBe(byLocale.get("ru"));
    expect(byLocale.get("en")).not.toBe(byLocale.get("ru"));
  });
});
