// Арифметикаи БЕХАТАРи таҳлил — ҳеҷ `Number` барои маблағ, ҳеҷ NaN дар экран.
//
// СЕ МУАММОИ ВОҚЕӢ, ки ин файл ҳал мекунад
// ----------------------------------------
// 1. **Ҳисса ба фоиз.** Backend ҳиссаро ҳамчун сатри Decimal-и 0..1 медиҳад
//    (`"0.1234"` = 12,34%). Агар онро ба `formatPercent`-и муштарак медодем,
//    корбар «0,12 %» медид — ду тартиб хато. Табдил бояд нуқтаи даҳиро ду ҷой
//    ба рост барад, ва ин бо САТР иҷро мешавад, на бо `Number(value) * 100`
//    (float 0.1*3 ро ҳам дуруст ҳисоб намекунад).
// 2. **Тақсим ба сифр.** Дар UI ҳеҷ гоҳ набояд `NaN` ё `Infinity` пайдо шавад.
//    Ҳар махраҷ ошкоро санҷида мешавад ва натиҷаи «маълумот нест» бармегардад.
// 3. **Геометрияи диаграмма.** Дарозии сутун бояд ба ҳиссаи ВОҚЕӢ мутаносиб
//    бошад, вале маблағ метавонад аз `Number.MAX_SAFE_INTEGER` калон бошад.
//    Барои ҳамин таносуб тавассути `BigInt` ҳисоб мешавад ва танҳо ДАР ОХИР ба
//    `number`-и 0..1 табдил меёбад. Ин рақам ҳеҷ гоҳ ба корбар нишон дода
//    намешавад — он танҳо ба `width` меравад.
//
// Ҳамаи функсияҳо СОФанд ва аз React вобаста нестанд.

/** Танҳо шакли қатъии Decimal-и backend. */
const DECIMAL_RE = /^[+-]?\d+(?:\.\d+)?$/;

/** Дақиқии дохилии таносуб — 4 рақам, ҳамон қадре, ки backend барои ҳисса медиҳад. */
const RATIO_SCALE = 4;

/** Оё сатр рақами Decimal-и қобили коркард аст? */
export function isDecimalLike(value: string | null | undefined): value is string {
  return typeof value === "string" && DECIMAL_RE.test(value.trim());
}

/**
 * Нуқтаи даҳиро `places` ҷой ба РОСТ мебарад (зарб ба 10^places).
 *
 * Пурра сатрӣ: ҳеҷ `Number`, ҳеҷ гум шудани дақиқӣ. Қимати ғайрирақамӣ
 * `null` медиҳад — даъваткунанда он гоҳ «маълумот нест» нишон медиҳад.
 *
 * `"0.1234" -> "12.34"`, `"1.0000" -> "100.00"`, `"5" -> "500"`.
 */
export function shiftDecimalString(
  value: string | null | undefined,
  places: number
): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (!DECIMAL_RE.test(trimmed)) return null;
  if (!Number.isInteger(places) || places < 0) return null;

  const negative = trimmed.startsWith("-");
  const unsigned = trimmed.replace(/^[+-]/, "");
  const dot = unsigned.indexOf(".");
  const intPart = dot === -1 ? unsigned : unsigned.slice(0, dot);
  const fracPart = dot === -1 ? "" : unsigned.slice(dot + 1);

  const digits = intPart + fracPart;
  const newFracLength = fracPart.length - places;

  let head: string;
  let tail: string;
  if (newFracLength <= 0) {
    // Нуқта аз рост берун баромад — сифрҳо илова мешаванд.
    head = digits + "0".repeat(-newFracLength);
    tail = "";
  } else {
    const cut = digits.length - newFracLength;
    head = cut > 0 ? digits.slice(0, cut) : "0";
    tail = cut > 0 ? digits.slice(cut) : "0".repeat(-cut) + digits;
  }

  // Сифрҳои пешояндро мебарорем, вале ҳадди аққал як рақам мемонад.
  const cleanHead = head.replace(/^0+(?=\d)/, "");
  const body = tail === "" ? cleanHead : `${cleanHead}.${tail}`;
  // «-0» ва «-0.00» манфӣ нестанд — аломати минус ба чунин қимат маъно надорад.
  const isZero = !/[1-9]/.test(body);
  return negative && !isZero ? `-${body}` : body;
}

/**
 * Ҳиссаи 0..1-и backend -> сатри Decimal-и ФОИЗ (`"0.1234" -> "12.34"`).
 *
 * Ин ҳисоби ТАКРОРӢ нест: сервер фоизро НАМЕДИҲАД, вале ҳиссаро медиҳад, ва
 * табдили воҳид дақиқ ва бебозгашт аст.
 */
export function ratePercentString(value: string | null | undefined): string | null {
  return shiftDecimalString(value, 2);
}

/** Decimal-и сатрӣ -> бутуни миқёсшуда (`BigInt`); ғайрирақамӣ -> `null`. */
function toScaledInteger(value: string | null | undefined): bigint | null {
  const shifted = shiftDecimalString(value, RATIO_SCALE);
  if (shifted === null) return null;
  const dot = shifted.indexOf(".");
  // Пас аз шифт қисми касрӣ метавонад бимонад (агар сатр рақами зиёд дошта
  // бошад) — онро мебурем, зеро он ба геометрия таъсир намекунад.
  const integer = dot === -1 ? shifted : shifted.slice(0, dot);
  try {
    return BigInt(integer);
  } catch {
    return null;
  }
}

/**
 * Таносуби ду маблағи Decimal ҳамчун `number`-и 0..1 — ТАНҲО барои геометрия.
 *
 * Махраҷи сифр ё манфӣ -> `0` (на `Infinity`, на `NaN`). Натиҷа ҳамеша ба
 * фосилаи 0..1 маҳдуд мешавад, то сутун аз майдони диаграмма набарояд.
 */
export function decimalRatio(
  value: string | null | undefined,
  max: string | null | undefined
): number {
  const scaledValue = toScaledInteger(value);
  const scaledMax = toScaledInteger(max);
  if (scaledValue === null || scaledMax === null) return 0;
  if (scaledMax <= 0n) return 0;
  if (scaledValue <= 0n) return 0;
  if (scaledValue >= scaledMax) return 1;
  // Ба 10000 зарб мекунем, то тақсими бутун дақиқии кофӣ диҳад.
  return Number((scaledValue * 10000n) / scaledMax) / 10000;
}

/**
 * Таносуби ду шумора ҳамчун `number`-и 0..1.
 *
 * Махраҷи 0, қимати манфӣ ва рақами ғайримаҳдуд -> `0`.
 */
export function countRatio(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total)) return 0;
  if (total <= 0 || part <= 0) return 0;
  if (part >= total) return 1;
  return part / total;
}

/**
 * Ҳиссаи ду шумора ҳамчун сатри Decimal-и ФОИЗ (`3, 4 -> "75.00"`).
 *
 * Ин ягона ҷоест, ки клиент фоизро ХУДАШ ҳисоб мекунад, ва танҳо он ҷо, ки
 * сервер онро надодааст (тақсимоти `by_status`). Ҳисоб бутун аст: `part * 10000
 * / total`, баъд ду рақами касрӣ — ҳеҷ float.
 */
export function countPercentString(part: number, total: number): string | null {
  if (!Number.isInteger(part) || !Number.isInteger(total)) return null;
  if (total <= 0) return null;
  if (part < 0) return null;
  const scaled = Math.round((part * 10000) / total);
  const whole = Math.trunc(scaled / 100);
  const fraction = Math.abs(scaled % 100);
  return `${whole}.${String(fraction).padStart(2, "0")}`;
}

/** Ҷамъи қиматҳои харитаи «ҳолат -> шумора». */
export function sumCounts(counts: Readonly<Record<string, number>>): number {
  let total = 0;
  for (const value of Object.values(counts)) {
    if (Number.isFinite(value)) total += value;
  }
  return total;
}

/** Калонтарин маблағи рӯйхат ҳамчун сатр; рӯйхати холӣ -> `"0"`. */
export function maxDecimal(values: readonly (string | null | undefined)[]): string {
  let best = "0";
  let bestScaled = 0n;
  for (const value of values) {
    const scaled = toScaledInteger(value);
    if (scaled === null) continue;
    if (scaled > bestScaled) {
      bestScaled = scaled;
      best = (value ?? "0").trim();
    }
  }
  return best;
}

/** Калонтарин шумораи рӯйхат; рӯйхати холӣ -> `0`. */
export function maxCount(values: readonly number[]): number {
  let best = 0;
  for (const value of values) {
    if (Number.isFinite(value) && value > best) best = value;
  }
  return best;
}
