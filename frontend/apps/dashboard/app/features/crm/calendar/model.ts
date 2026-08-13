// Модели ВАҚТи тақвими CRM — функсияҳои СОФ, бе React ва бе DOM.
//
// *** МУАММОИ АСОСӢ: КАДОМ МИНТАҚАИ ВАҚТ? ***
// Backend ҳамаи лаҳзаҳоро дар UTC (ISO бо `Z`) мефиристад. Агар тақвим онҳоро
// бо `Date#getDate()` ба рӯз тақсим кунад, тақсимот дар минтақаи БРАУЗЕР рӯй
// медиҳад. Агенти дар сафар буда (ё браузери бо минтақаи нодуруст) вохӯрии
// соати 09:00-и Душанберо дар «рӯзи дигар» медид ва тамоми ҷадвал як рӯз
// меҷаҳид. Барои ҳамин ҳар ҳисоб дар ин файл минтақаро ОШКОРО мегирад ва он
// минтақаи ШИРКАТ аст (`Company.timezone` аз `GET /companies/current/`).
//
// *** ЧАРО БЕ КУТУБХОНА ***
// Лоиҳа dependency-и нав қабул намекунад, ва ба ҳар ҳол лозим нест: `Intl`-и
// худи платформа минтақаро дуруст мешиносад ва DST-ро низ. Ду амали лозимӣ:
//   1. лаҳза -> майдонҳои маҳаллӣ (`zonedParts`) — `Intl.DateTimeFormat`;
//   2. майдонҳои маҳаллӣ -> лаҳза (`zonedTimeToInstant`) — «ду гузашт»-и
//      классикӣ: аввал бо offset-и тахминӣ, баъд бо offset-и воқеии натиҷа.
//      Дар марзи DST гузашти дуюм хатои як соатро бартараф мекунад.
//
// Ҳамаи функсияҳо СОФанд ва бе render санҷида мешаванд
// (`__tests__/model.test.ts`).

/** Калиди рӯзи маҳаллӣ дар шакли `YYYY-MM-DD` — ҳамеша дар минтақаи додашуда. */
export type CalendarDayKey = string;

/** Намуди тақвим. `agenda` дар мобилӣ пешфарз мешавад. */
export type CalendarViewMode = "day" | "week" | "month" | "agenda";

/** Ҳамаи намудҳо бо тартиби намоиш. */
export const CALENDAR_VIEW_MODES: readonly CalendarViewMode[] = [
  "day",
  "week",
  "month",
  "agenda",
];

export function isCalendarViewMode(value: string): value is CalendarViewMode {
  return (CALENDAR_VIEW_MODES as readonly string[]).includes(value);
}

/** Майдонҳои «соати девор» дар минтақаи муайян. */
export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/**
 * Форматкунандаро як бор месозад ва нигоҳ медорад.
 *
 * `Intl.DateTimeFormat` объекти гарон аст, ва тақвими моҳ онро барои 42 рӯз ×
 * даҳҳо рӯйдод даъват мекунад. Бе кэш ҳар render садҳо объект месохт.
 */
const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = partsFormatters.get(timeZone);
  if (cached !== undefined) return cached;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    // `hourCycle: "h23"` ҳатмист: бо `hour12: false` баъзе муҳитҳо барои
    // нимишаб «24» бармегардонанд ва рӯз як воҳид ҷаҳида мешуд.
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  partsFormatters.set(timeZone, formatter);
  return formatter;
}

/**
 * Оё чунин минтақа вуҷуд дорад?
 *
 * `Intl` барои номи номаълум `RangeError` мепартояд ва тамоми саҳифа сафед
 * мешуд. Санҷиш як бор иҷро мешавад ва натиҷа кэш карда мешавад.
 */
const knownZones = new Map<string, boolean>();

export function isValidTimeZone(timeZone: string): boolean {
  if (timeZone === "") return false;
  const cached = knownZones.get(timeZone);
  if (cached !== undefined) return cached;
  let valid = true;
  try {
    partsFormatter(timeZone).format(new Date(0));
  } catch {
    valid = false;
  }
  knownZones.set(timeZone, valid);
  return valid;
}

/** Минтақаи браузер — fallback, вақте минтақаи ширкат дастрас нест. */
export function browserTimeZone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return resolved === undefined || resolved === "" ? "UTC" : resolved;
  } catch {
    return "UTC";
  }
}

/** `Date`-и дуруст ё `null`, агар сатр лаҳзаи қобили хондан набошад. */
export function parseInstant(value: string | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function numberFrom(parts: readonly Intl.DateTimeFormatPart[], type: string): number {
  const found = parts.find((part) => part.type === type);
  if (found === undefined) return 0;
  const parsed = Number(found.value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Лаҳза -> «соати девор» дар минтақаи додашуда. */
export function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const parts = partsFormatter(timeZone).formatToParts(instant);
  return {
    year: numberFrom(parts, "year"),
    month: numberFrom(parts, "month"),
    day: numberFrom(parts, "day"),
    // Баъзе муҳитҳо ҳанӯз «24» медиҳанд — онро ба 0 бармегардонем.
    hour: numberFrom(parts, "hour") % 24,
    minute: numberFrom(parts, "minute"),
    second: numberFrom(parts, "second"),
  };
}

/** Фарқи минтақа аз UTC дар ҳамон лаҳза (мс). */
export function zoneOffsetMs(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  // Сонияҳои касрӣ дар форматкунанда нестанд — онҳоро аз худи лаҳза мегирем.
  return asUtc - (instant.getTime() - instant.getMilliseconds());
}

/**
 * «Соати девор» -> лаҳза.
 *
 * Ду гузашт: offset дар марзи DST байни «лаҳзаи тахминӣ» ва «лаҳзаи воқеӣ»
 * фарқ мекунад, ва як гузашт хатои як соат медод.
 */
export function zonedTimeToInstant(
  timeZone: string,
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = wall - zoneOffsetMs(new Date(wall), timeZone);
  guess = wall - zoneOffsetMs(new Date(guess), timeZone);
  return new Date(guess);
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** Калиди рӯзи маҳаллӣ (`YYYY-MM-DD`) барои лаҳза. */
export function dayKeyOf(instant: Date, timeZone: string): CalendarDayKey {
  const p = zonedParts(instant, timeZone);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/** Ҳамон чиз, вале аз сатри ISO; `null` барои қимати нодуруст. */
export function dayKeyOfIso(
  value: string | null | undefined,
  timeZone: string
): CalendarDayKey | null {
  const instant = parseInstant(value);
  return instant === null ? null : dayKeyOf(instant, timeZone);
}

/** Калидро ба се адад мешиканад; `null` барои шакли нодуруст. */
export function splitDayKey(
  key: CalendarDayKey
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** Калиди дуруст ё калиди имрӯз, агар қимат нодуруст бошад. */
export function safeDayKey(
  key: string | null | undefined,
  timeZone: string,
  now: Date | number = Date.now()
): CalendarDayKey {
  if (key !== null && key !== undefined && splitDayKey(key) !== null) return key;
  return dayKeyOf(new Date(now), timeZone);
}

/** Лаҳзаи ОҒОЗи рӯзи маҳаллӣ (нимишаби минтақа). */
export function startOfDay(key: CalendarDayKey, timeZone: string): Date {
  const parts = splitDayKey(key);
  if (parts === null) return new Date(NaN);
  return zonedTimeToInstant(timeZone, parts.year, parts.month, parts.day, 0, 0, 0);
}

/** Лаҳзаи ОХИРИН-и рӯзи маҳаллӣ (23:59:59). */
export function endOfDay(key: CalendarDayKey, timeZone: string): Date {
  const parts = splitDayKey(key);
  if (parts === null) return new Date(NaN);
  return zonedTimeToInstant(timeZone, parts.year, parts.month, parts.day, 23, 59, 59);
}

/**
 * `n` рӯз илова мекунад — ҳисоби ТАҚВИМӢ, бе минтақа.
 *
 * Ҳисоб дар UTC меравад ва бинобар ин ба DST дахл надорад: калиди рӯз танҳо
 * ҷуфти сол/моҳ/рӯз аст, на лаҳза.
 */
export function addDays(key: CalendarDayKey, amount: number): CalendarDayKey {
  const parts = splitDayKey(key);
  if (parts === null) return key;
  const base = Date.UTC(parts.year, parts.month - 1, parts.day);
  const moved = new Date(base + amount * 86400000);
  return `${moved.getUTCFullYear()}-${pad2(moved.getUTCMonth() + 1)}-${pad2(moved.getUTCDate())}`;
}

/** `n` моҳ илова мекунад; рӯзи аз ҳад зиёд ба рӯзи охири моҳ маҳдуд мешавад. */
export function addMonths(key: CalendarDayKey, amount: number): CalendarDayKey {
  const parts = splitDayKey(key);
  if (parts === null) return key;
  const target = new Date(Date.UTC(parts.year, parts.month - 1 + amount, 1));
  const year = target.getUTCFullYear();
  const month = target.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(parts.day, lastDay);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Рӯзи ҳафта: 0 = якшанбе ... 6 = шанбе.
 *
 * Ҳисоб дар UTC — ҳамон сабаби `addDays`.
 */
export function weekdayOf(key: CalendarDayKey): number {
  const parts = splitDayKey(key);
  if (parts === null) return 0;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

/**
 * Оғози ҳафта.
 *
 * `weekStartsOn` пешфарз 1 (душанбе) аст — ҳамон анъанае, ки дар Тоҷикистон ва
 * Русия истифода мешавад. Он параметр аст, на қимати сахткодшуда: рӯзи оғози
 * ҳафта қоидаи маҳаллист ва метавонад аз танзимоти ширкат ояд.
 */
export function startOfWeek(key: CalendarDayKey, weekStartsOn = 1): CalendarDayKey {
  const shift = (weekdayOf(key) - weekStartsOn + 7) % 7;
  return addDays(key, -shift);
}

/** Ҳафт калиди ҳафта аз оғози он. */
export function weekDays(key: CalendarDayKey, weekStartsOn = 1): CalendarDayKey[] {
  const first = startOfWeek(key, weekStartsOn);
  return Array.from({ length: 7 }, (_unused, index) => addDays(first, index));
}

/** Рӯзи аввали моҳи ҳамин калид. */
export function startOfMonth(key: CalendarDayKey): CalendarDayKey {
  const parts = splitDayKey(key);
  if (parts === null) return key;
  return `${parts.year}-${pad2(parts.month)}-01`;
}

/** Рӯзи охирини моҳи ҳамин калид. */
export function endOfMonth(key: CalendarDayKey): CalendarDayKey {
  const parts = splitDayKey(key);
  if (parts === null) return key;
  const lastDay = new Date(Date.UTC(parts.year, parts.month, 0)).getUTCDate();
  return `${parts.year}-${pad2(parts.month)}-${pad2(lastDay)}`;
}

/**
 * Шабакаи моҳ — ҲАМЕША 6 ҳафта (42 рӯз).
 *
 * Шумораи собит қасдан аст: моҳҳо 4, 5 ё 6 сатр мегиранд, ва агар шабака
 * баландии тағйирёбанда медошт, гузариш байни моҳҳо тамоми саҳифаро меҷаҳонд.
 */
export function monthGrid(key: CalendarDayKey, weekStartsOn = 1): CalendarDayKey[] {
  const first = startOfWeek(startOfMonth(key), weekStartsOn);
  return Array.from({ length: 42 }, (_unused, index) => addDays(first, index));
}

/** Оё калид ба ҳамон моҳи калиди дуюм тааллуқ дорад? */
export function isSameMonth(key: CalendarDayKey, other: CalendarDayKey): boolean {
  return key.slice(0, 7) === other.slice(0, 7);
}

// --- фосилаи намоён ----------------------------------------------------------

/** Фосилаи лаҳзаҳо, ки ба сервер ҳамчун `scheduled_after`/`scheduled_before` меравад. */
export interface CalendarRange {
  /** Калиди аввалин рӯзи намоён. */
  fromDay: CalendarDayKey;
  /** Калиди охирин рӯзи намоён. */
  toDay: CalendarDayKey;
  /** ISO-и оғози фосила (нимишаби рӯзи аввал дар минтақаи ширкат). */
  fromIso: string;
  /** ISO-и анҷоми фосила (23:59:59-и рӯзи охир дар минтақаи ширкат). */
  toIso: string;
  /** Ҳамаи рӯзҳои намоён бо тартиб. */
  days: CalendarDayKey[];
}

/** Чанд рӯзи «пеш» намуди `agenda` нишон медиҳад. */
export const AGENDA_DAYS = 14;

/**
 * Фосилаи намоёни намуди додашуда.
 *
 * Маҳз ҳамин функсия қарор мекунад, ки ба сервер кадом фосила фиристода шавад —
 * ва он ҳамеша аз рӯи минтақаи ШИРКАТ ҳисоб мешавад.
 */
export function calendarRange(
  mode: CalendarViewMode,
  anchor: CalendarDayKey,
  timeZone: string,
  weekStartsOn = 1
): CalendarRange {
  const days = rangeDays(mode, anchor, weekStartsOn);
  const first = days[0] ?? anchor;
  const last = days[days.length - 1] ?? anchor;
  return {
    fromDay: first,
    toDay: last,
    fromIso: startOfDay(first, timeZone).toISOString(),
    toIso: endOfDay(last, timeZone).toISOString(),
    days,
  };
}

function rangeDays(
  mode: CalendarViewMode,
  anchor: CalendarDayKey,
  weekStartsOn: number
): CalendarDayKey[] {
  switch (mode) {
    case "day":
      return [anchor];
    case "week":
      return weekDays(anchor, weekStartsOn);
    case "month":
      return monthGrid(anchor, weekStartsOn);
    case "agenda":
      return Array.from({ length: AGENDA_DAYS }, (_unused, index) => addDays(anchor, index));
  }
}

/**
 * Рӯзи ИНТИХОБШУДА — ҳамеша ЯКЕ аз рӯзҳои шабакаи ҷорӣ.
 *
 * *** ЧАРО ИН ФУНКСИЯ ЛОЗИМ АСТ ***
 * Саҳифа пештар рӯзи интихобшударо `useState(todayKey)` мегирифт, вале шабака
 * аз ЛАНГАРи URL сохта мешавад. Ҳамин ки лангар аз имрӯз дур мешуд
 * (`?day=2026-07-29`, ва имрӯз 2026-08-12), калиди интихобшуда ба ҳеҷ катаки
 * шабака рост намеомад: ҳеҷ тугма `tabIndex=0` ва `aria-pressed="true"`
 * намегирифт — яъне намунаи `grid` (roving tabindex) МЕШИКАСТ ва бо клавиатура
 * ба тақвим даромадан умуман имконнопазир мешуд. Инак қоида ОШКОР ва СОФ аст:
 *
 *   1. интихоби ХУДИ корбар (клик/тирча), агар ҳанӯз дар шабака бошад;
 *   2. рӯзи ошкорои URL (`?day=…`) — пайванди фиристодашуда ҳамон рӯзро
 *      мекушояд, на имрӯзи хонанда;
 *   3. имрӯз, агар ба шабака афтад;
 *   4. рӯзи АВВАЛИ шабака — марзи охирин, то ҳамеша маҳз як катак фокус гирад.
 *
 * Ҳеҷ гоҳ калиди БЕРУН аз шабака барнамегардад.
 */
export function resolveSelectedDay(
  days: readonly CalendarDayKey[],
  chosen: CalendarDayKey | null,
  requested: string | null | undefined,
  today: CalendarDayKey
): CalendarDayKey {
  const has = (key: string | null | undefined): boolean =>
    key !== null && key !== undefined && key !== "" && days.includes(key);
  if (has(chosen)) return chosen as CalendarDayKey;
  if (has(requested)) return requested as CalendarDayKey;
  if (has(today)) return today;
  return days[0] ?? today;
}

/** Калиди нав пас аз «қадами пеш/қафо» дар намуди додашуда. */
export function shiftAnchor(
  mode: CalendarViewMode,
  anchor: CalendarDayKey,
  direction: -1 | 1
): CalendarDayKey {
  switch (mode) {
    case "day":
      return addDays(anchor, direction);
    case "week":
      return addDays(anchor, direction * 7);
    case "month":
      return addMonths(anchor, direction);
    case "agenda":
      return addDays(anchor, direction * AGENDA_DAYS);
  }
}

// --- майдонҳои форма ---------------------------------------------------------

/**
 * Лаҳза -> қимати `<input type="datetime-local">` дар минтақаи ШИРКАТ.
 *
 * *** ЧАРО ИН ФУНКСИЯ ЛОЗИМ АСТ ***
 * `input[type=datetime-local]` ҳамеша «соати девор»-ро нигоҳ медорад ва браузер
 * онро дар минтақаи ХУДАШ мефаҳмад. Агар мо ISO-и UTC-ро бурида ба майдон
 * мегузоштем, агенти дар минтақаи дигар вақти нодурустро медид ва ҳангоми
 * нигоҳ доштан онро ҳамон тавр ба сервер бармегардонд — яъне вохӯрӣ якчанд
 * соат меҷаҳид. Ин ҷо табдил ОШКОРО ва дар ҳар ду тараф ҳамон минтақа аст.
 */
export function toDateTimeInputValue(
  value: string | null | undefined,
  timeZone: string
): string {
  const instant = parseInstant(value);
  if (instant === null) return "";
  const p = zonedParts(instant, timeZone);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** Қимати `datetime-local` -> ISO-и лаҳза; сатри холӣ -> `null`. */
export function fromDateTimeInputValue(value: string, timeZone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (match === null) return null;
  const instant = zonedTimeToInstant(
    timeZone,
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    0
  );
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

/**
 * Қимати `<input type="date">` -> ISO-и ОҒОЗи ҳамон рӯз дар минтақаи ширкат.
 *
 * Барои филтри «аз сана»: корбар рӯзро интихоб мекунад, вале сервер лаҳза
 * интизор аст.
 */
export function dayStartIso(value: string, timeZone: string): string | null {
  if (splitDayKey(value) === null) return null;
  const instant = startOfDay(value, timeZone);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

/** Ҳамон чиз барои «то сана» — ОХИРИН лаҳзаи рӯз. */
export function dayEndIso(value: string, timeZone: string): string | null {
  if (splitDayKey(value) === null) return null;
  const instant = endOfDay(value, timeZone);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

// --- рӯйдодҳои тақвим --------------------------------------------------------

/** Навъи рӯйдод — маҳз он фарқи ВИЗУАЛӢ-ро муайян мекунад. */
export type CalendarEventKind = "activity" | "showing";

/**
 * Як рӯйдоди тақвим — намуди ЯГОНАи фаъолият ва намоиш.
 *
 * Ранг ин ҷо НЕСТ: он аз токени услуб меояд (`crmColors`/`BADGE_TONES`), на аз
 * коди backend. Ин ҷо танҳо `kind` ва `statusCode` мемонанд.
 */
export interface CalendarEvent {
  id: string;
  kind: CalendarEventKind;
  title: string;
  /** Коди ҳолат — танҳо барои интихоби оҳанг ва матни луғат. */
  statusCode: string;
  startIso: string;
  endIso: string | null;
  href: string;
  /** Сатри дуюм: тамос, объект ё иҷрокунанда. */
  subtitle: string;
  /** Сервер ҳисоб кардааст (танҳо барои фаъолият). */
  overdue: boolean;
}

/** Рӯйдод + аломати ҳамдигарпӯшӣ дар доираи ҳамон рӯз. */
export interface CalendarDayEvent extends CalendarEvent {
  overlapping: boolean;
}

/** Рӯйдодҳои як рӯз. */
export interface CalendarDay {
  key: CalendarDayKey;
  events: CalendarDayEvent[];
}

function startMs(event: CalendarEvent): number {
  const instant = parseInstant(event.startIso);
  return instant === null ? Number.POSITIVE_INFINITY : instant.getTime();
}

function endMs(event: CalendarEvent): number {
  const instant = parseInstant(event.endIso);
  if (instant !== null) return instant.getTime();
  // Рӯйдоди бе анҷом лаҳзаи нуқтаӣ аст: он бо ҳеҷ кас намепӯшад, вале дар
  // ҷадвал ҷои худро дорад.
  return startMs(event);
}

/**
 * Оё ду рӯйдод дар вақт мепӯшанд?
 *
 * Марз КУШОДА аст: вохӯрии 10:00–11:00 ва 11:00–12:00 бархӯрд НЕСТ — маҳз ҳамин
 * тавр агентҳо ҷадвали пайиҳам месозанд.
 */
export function eventsOverlap(first: CalendarEvent, second: CalendarEvent): boolean {
  const aStart = startMs(first);
  const aEnd = endMs(first);
  const bStart = startMs(second);
  const bEnd = endMs(second);
  if (!Number.isFinite(aStart) || !Number.isFinite(bStart)) return false;
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Рӯйдодҳоро аз рӯи рӯзи МАҲАЛЛӢ тақсим мекунад ва ҳамдигарпӯширо қайд мекунад.
 *
 * Рӯзҳо ҳамеша ҳамонанд, ки `days` мегӯяд — ҳатто холӣ: шабакаи моҳ бояд ҳамаи
 * 42 катакро дошта бошад, вагарна сатрҳо ҷой иваз мекарданд.
 */
export function groupEventsByDay(
  events: readonly CalendarEvent[],
  days: readonly CalendarDayKey[],
  timeZone: string
): CalendarDay[] {
  const buckets = new Map<CalendarDayKey, CalendarEvent[]>();
  for (const key of days) buckets.set(key, []);

  for (const event of events) {
    const key = dayKeyOfIso(event.startIso, timeZone);
    if (key === null) continue;
    const bucket = buckets.get(key);
    if (bucket === undefined) continue;
    bucket.push(event);
  }

  return days.map((key) => {
    const sorted = (buckets.get(key) ?? []).slice().sort((a, b) => startMs(a) - startMs(b));
    const marked: CalendarDayEvent[] = sorted.map((event) => ({ ...event, overlapping: false }));
    for (let i = 0; i < marked.length; i += 1) {
      for (let j = i + 1; j < marked.length; j += 1) {
        const left = marked[i];
        const right = marked[j];
        if (left === undefined || right === undefined) continue;
        if (!eventsOverlap(left, right)) continue;
        left.overlapping = true;
        right.overlapping = true;
      }
    }
    return { key, events: marked };
  });
}
