// Форматкунии қиматҳо барои экранҳои CRM.
//
// ДУ ҚОИДАИ ҚАТЪӢ:
//
// 1. МАБЛАҒ ҲЕҶ ГОҲ БА `number` ТАБДИЛ НАМЕШАВАД. Backend `Decimal`-ро ҳамчун
//    САТР мефиристад ("1234567.89"). `Number("...")` барои маблағҳои калон
//    дақиқиро гум мекунад (IEEE-754 танҳо ~15 рақами даҳӣ дорад), ва хатои як
//    тини дар шартнома ғайриқобили қабул аст. Барои ҳамин ҳисоб дар
//    `@buildhub/i18n.formatDecimal` тавассути `BigInt` мегузарад — мо онро
//    такрор насохта, ҳамонро истифода мебарем.
//
// 2. САНА ҲАМЕША ТАВАССУТИ `Intl` — ҳеҷ формати сахткодшуда. Тартиби рӯз/моҳ ва
//    ҷудокунандаҳо аз забон вобастаанд.
//
// Ин файл ҲЕҶ hook надорад ва аз React вобаста нест — ҳамаи функсияҳо СОФанд ва
// бе render санҷида мешаванд.

import {
  formatDecimal as i18nFormatDecimal,
  formatMoney as i18nFormatMoney,
  isDecimalString,
  type Locale,
} from "@buildhub/i18n";
import type { DecimalString, ISODate, ISODateTime } from "@buildhub/types";

/**
 * Забони ICU барои ҳар забони интерфейс.
 *
 * ЭЗОҲ: пакети `@buildhub/i18n` ҳамин харитаро дорад, вале онро СОДИР
 * НАМЕКУНАД (`const INTL_LOCALE`, бе `export`). Файлҳои пакет ба ман тааллуқ
 * надоранд, бинобар ин нусхаи айнан ҳамон қиматҳо ин ҷо нигоҳ дошта мешавад.
 * Барои тоҷикӣ `ru-RU` гирифта мешавад: ICU локали `tg` формати саноатии
 * пурраи сана/рақам надорад, ва қоидаҳои русӣ ба тоҷикӣ наздиктаранд.
 */
const INTL_LOCALE: Readonly<Record<Locale, string>> = {
  tg: "ru-RU",
  ru: "ru-RU",
  en: "en-US",
};

/** Забони ICU-и мувофиқ. */
export function intlLocale(locale: Locale): string {
  return INTL_LOCALE[locale];
}

// --- рақамҳо -----------------------------------------------------------------

/**
 * Рақами Decimal-и САТРӢ барои намоиш.
 *
 * Тартиби аргументҳо `(value, locale)` аст — ҳамон тавре, ки коди CRM онро
 * даъват мекунад. Дар пакети i18n тартиб баръакс аст, бинобар ин функсияи
 * поёнӣ бо номи дигар ворид карда мешавад.
 *
 * Қимати ғайрирақамӣ ҳамон тавр бармегардад (маълумоти вайрон ҳеҷ гоҳ ҳамчун
 * рақами қонунӣ нишон дода намешавад).
 */
export function formatDecimal(
  value: DecimalString | string | null | undefined,
  locale: Locale,
  digits = 2
): string {
  return i18nFormatDecimal(locale, value, digits);
}

/** Маблағ бо рамзи асъор (`"1 234 567,89 TJS"`). */
export function formatMoney(
  value: DecimalString | string | null | undefined,
  locale: Locale,
  currency: string
): string {
  return i18nFormatMoney(locale, value, currency);
}

/** Масоҳат — ҳамон Decimal, вале бо 2 рақами касрӣ ва бе асъор. */
export function formatArea(
  value: DecimalString | string | null | undefined,
  locale: Locale
): string {
  return i18nFormatDecimal(locale, value, 2);
}

/**
 * Фоиз аз сатри Decimal (`"12.50"` -> `"12,5 %"`).
 *
 * Рамзи фоиз аз `Intl` гирифта мешавад, то ҷойгиршавӣ ва фосила ба забон
 * мувофиқ бошанд.
 */
export function formatPercent(
  value: DecimalString | string | null | undefined,
  locale: Locale,
  digits = 2
): string {
  if (value === null || value === undefined || value === "") return "";
  if (!isDecimalString(value)) return value;
  const amount = i18nFormatDecimal(locale, value, digits);
  const parts = new Intl.NumberFormat(INTL_LOCALE[locale], { style: "percent" }).formatToParts(0.5);
  const symbol = parts.find((part) => part.type === "percentSign")?.value ?? "%";
  const spaced = parts.some((part) => part.type === "literal" && part.value.trim() === "");
  return spaced ? `${amount} ${symbol}` : `${amount}${symbol}`;
}

/** Шумораи бутун бо гурӯҳбандии ҳазорҳо (шумораи сатрҳо, дараҷаҳо ва ғ.). */
export function formatCount(value: number | null | undefined, locale: Locale): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  return new Intl.NumberFormat(INTL_LOCALE[locale]).format(value);
}

// --- сана ва вақт ------------------------------------------------------------

/**
 * Танзимоти умумии сана.
 *
 * `timeZone` аз ширкат меояд, агар он маълум бошад. Ҳоло `CompanySummary`-и
 * `/auth/me/` майдони минтақаи вақт НАДОРАД, бинобар ин рӯйхати ҷориро
 * саҳифаҳо холӣ мемонанд ва браузер минтақаи худро истифода мебарад. Вақте ки
 * backend майдонро илова мекунад, танҳо ҳамин параметр пур мешавад — ҳеҷ ҷои
 * дигари код тағйир намеёбад.
 */
export interface CrmDateOptions {
  /** Номи IANA, масалан `"Asia/Dushanbe"`. */
  timeZone?: string | undefined;
}

/** `Date`-и дуруст ё `null`, агар сатр сана набошад. */
function parseDate(value: string | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * `Intl.DateTimeFormat`-и бехатар.
 *
 * Минтақаи вақти нодуруст дар `Intl` `RangeError` мепартояд ва тамоми саҳифаро
 * мешикаст; ин ҷо он хомӯшона ба минтақаи браузер бармегардад.
 */
function dateFormatter(
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
  timeZone?: string | undefined
): Intl.DateTimeFormat {
  if (timeZone) {
    try {
      return new Intl.DateTimeFormat(INTL_LOCALE[locale], { ...options, timeZone });
    } catch {
      /* минтақаи номаълум — ба минтақаи браузер бармегардем */
    }
  }
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], options);
}

/** Сана бе вақт. Қимати нодуруст ҳамон тавр бармегардад. */
export function formatDate(
  value: ISODate | ISODateTime | string | null | undefined,
  locale: Locale,
  options: CrmDateOptions = {}
): string {
  const date = parseDate(value);
  if (date === null) return value ?? "";
  return dateFormatter(
    locale,
    { year: "numeric", month: "2-digit", day: "2-digit" },
    options.timeZone
  ).format(date);
}

/** Сана ва вақт (бе сония). */
export function formatDateTime(
  value: ISODateTime | string | null | undefined,
  locale: Locale,
  options: CrmDateOptions = {}
): string {
  const date = parseDate(value);
  if (date === null) return value ?? "";
  return dateFormatter(
    locale,
    {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    },
    options.timeZone
  ).format(date);
}

/** Танҳо вақт — барои ҷадвали намоишҳо ва фаъолиятҳои як рӯз. */
export function formatTime(
  value: ISODateTime | string | null | undefined,
  locale: Locale,
  options: CrmDateOptions = {}
): string {
  const date = parseDate(value);
  if (date === null) return value ?? "";
  return dateFormatter(
    locale,
    { hour: "2-digit", minute: "2-digit", hour12: false },
    options.timeZone
  ).format(date);
}

/** Воҳидҳои муқоиса — аз калон ба хурд, бо дарозии тахминии сония. */
const RELATIVE_UNITS: ReadonlyArray<readonly [Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 60 * 60 * 24 * 365],
  ["month", 60 * 60 * 24 * 30],
  ["week", 60 * 60 * 24 * 7],
  ["day", 60 * 60 * 24],
  ["hour", 60 * 60],
  ["minute", 60],
  ["second", 1],
];

export interface CrmRelativeOptions {
  /** Лаҳзаи «ҳозир» — дар тест ошкоро дода мешавад, то натиҷа детерминистӣ бошад. */
  now?: Date | number;
}

/**
 * Вақти нисбӣ барои ТОҶИКӢ — дастӣ.
 *
 * `INTL_LOCALE.tg = "ru-RU"` барои сана/рақам дуруст аст, вале
 * `Intl.RelativeTimeFormat` бо он КАЛИМАҲОИ русиро («сейчас», «3 минуты
 * назад») ба UI-и тоҷикӣ мебаровард — чени зинда дар саҳифаи lead ва банд.
 * Тоҷикӣ шакли ҷамъи махсус надорад («2 рӯз», «5 рӯз»), пас созанда одӣ аст.
 */
const TG_RELATIVE_UNIT: Readonly<Record<Intl.RelativeTimeFormatUnit & string, string>> = {
  year: "сол",
  years: "сол",
  quarter: "чоряк",
  quarters: "чоряк",
  month: "моҳ",
  months: "моҳ",
  week: "ҳафта",
  weeks: "ҳафта",
  day: "рӯз",
  days: "рӯз",
  hour: "соат",
  hours: "соат",
  minute: "дақиқа",
  minutes: "дақиқа",
  second: "сония",
  seconds: "сония",
};

export function formatRelativeTg(amount: number, unit: Intl.RelativeTimeFormatUnit): string {
  if (amount === 0) return "ҳозир";
  if (unit === "day" && amount === -1) return "дирӯз";
  if (unit === "day" && amount === 1) return "фардо";
  const name = TG_RELATIVE_UNIT[unit] ?? String(unit);
  const n = Math.abs(amount);
  return amount < 0 ? `${n} ${name} пеш` : `пас аз ${n} ${name}`;
}

/**
 * Вақти нисбӣ: «2 рӯз пеш», «баъд аз 3 соат».
 *
 * Матн аз `Intl.RelativeTimeFormat` меояд, на аз луғати мо — ҳамин тавр шакли
 * ҷамъи русӣ («2 дня» / «5 дней») ва инглисӣ дуруст мешавад ва ягон матн
 * сахткод намегардад. `numeric: "auto"` ба ҷои «1 рӯз пеш» «дирӯз» медиҳад.
 *
 * Қимати нодуруст сатри холӣ намедиҳад, балки ҳамон сатри аслӣ — то маълумоти
 * вайрон ноаён нашавад.
 */
export function formatRelative(
  value: ISODateTime | string | null | undefined,
  locale: Locale,
  options: CrmRelativeOptions = {}
): string {
  const date = parseDate(value);
  if (date === null) return value ?? "";

  const nowMs = options.now === undefined ? Date.now() : new Date(options.now).getTime();
  const diffSeconds = Math.round((date.getTime() - nowMs) / 1000);
  const absolute = Math.abs(diffSeconds);

  // Тоҷикӣ: калимаҳо аз худи мо, на аз ICU-и русӣ (ниг. formatRelativeTg).
  const formatter =
    locale === "tg" ? null : new Intl.RelativeTimeFormat(INTL_LOCALE[locale], { numeric: "auto" });
  for (const [unit, seconds] of RELATIVE_UNITS) {
    if (absolute >= seconds || unit === "second") {
      const amount = Math.round(diffSeconds / seconds);
      return formatter === null ? formatRelativeTg(amount, unit) : formatter.format(amount, unit);
    }
  }
  return formatter === null ? "ҳозир" : formatter.format(0, "second");
}

/**
 * Оё лаҳза аллакай гузаштааст?
 *
 * Барои нишонаи «мӯҳлат гузашт» дар фаъолиятҳо ва бандҳо. Матни огоҳӣ дар
 * компонент аз `crm.common.overdue` гирифта мешавад — ин ҷо танҳо мантиқ аст.
 */
export function isOverdue(
  value: ISODateTime | string | null | undefined,
  now: Date | number = Date.now()
): boolean {
  const date = parseDate(value);
  if (date === null) return false;
  return date.getTime() < new Date(now).getTime();
}

/**
 * Фосилаи «аз - то» дар як сатр.
 *
 * Агар ҳарду лаҳза дар ЯК рӯз бошанд, сана як бор навишта мешавад ва танҳо
 * вақти анҷом илова мегардад — сатри ҷадвал кӯтоҳтар ва хонотар мешавад.
 */
export function formatDateTimeRange(
  from: ISODateTime | string | null | undefined,
  to: ISODateTime | string | null | undefined,
  locale: Locale,
  options: CrmDateOptions = {}
): string {
  const start = parseDate(from);
  const end = parseDate(to);
  if (start === null && end === null) return "";
  if (start === null) return formatDateTime(to, locale, options);
  if (end === null) return formatDateTime(from, locale, options);

  const sameDay =
    formatDate(from, locale, options) === formatDate(to, locale, options);
  const head = formatDateTime(from, locale, options);
  const tail = sameDay ? formatTime(to, locale, options) : formatDateTime(to, locale, options);
  return `${head} – ${tail}`;
}
