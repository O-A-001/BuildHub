// Арифметикаи ДАҚИҚИ калкулятори ипотека — танҳо `BigInt`, ҲЕҶ ГОҲ `number`.
//
// ЧАРО:
//   * `0.1 + 0.2 !== 0.3` дар IEEE-754; дар ҳисоби пул хатои як тийин пас аз
//     360 моҳ ба даҳҳо сомонӣ ҷамъ мешавад ва ҷадвали амортизатсия бо
//     маблағи умумӣ мувофиқат намекунад;
//   * `decimal.js` дар `package.json` НЕСТ ва иловаи вобастагии нав манъ аст
//     (қоидаи 2-и супориш), бинобар ин арифметикаи собитнуқта дар ҳамин ҷо
//     навишта шуд.
//
// ДУ МИҚЁС истифода мешавад:
//   * ПУЛ — воҳиди хурд (тийин/сент), `MONEY_SCALE = 2`. Ҳар маблағ як `bigint`
//     БУТУН аст, бинобар ин ҷамъу тарҳ АЙНИЯТИ мутлақ доранд.
//   * ФОИЗ ва дараҷа — собитнуқтаи `ONE = 10^20`. Бист рақами каср барои
//     `(1+i)^n` ҳангоми `n ≤ 600` бо захира кифоя аст: дар як зарб хатои
//     ҳадди аксар нисфи воҳиди охирин аст ва зинанизоми `pow` ҳамагӣ ~2·log2(n)
//     зарб дорад, яъне хатои нисбӣ ~10^-18 боқӣ мемонад — хеле поёнтар аз як
//     тийини натиҷа.
//
// Ҳамаи функсияҳо СОФанд ва ҳеҷ ҳолати глобалӣ надоранд.

/** Шумораи рақамҳои касрии пул (тийин/сент). */
export const MONEY_SCALE = 2;

/** Шумораи рақамҳои касрии арифметикаи собитнуқта. */
export const FIXED_SCALE = 20;

/** Воҳиди собитнуқта: `1.0` = `ONE`. */
export const ONE: bigint = 10n ** BigInt(FIXED_SCALE);

/** `10^scale` — зарбкунандаи миқёс. */
function factor(scale: number): bigint {
  return 10n ** BigInt(scale);
}

/**
 * Сатри воридшударо ба адади бутуни миқёсшуда табдил медиҳад.
 *
 * Қабул мешавад: рақамҳо, як ҷудокунандаи касрӣ (`.` ё `,` — клавиатураи
 * тоҷикӣ/русӣ вергул медиҳад), аломати минус ва ҳар фосилаи гурӯҳбандӣ. `\s`-и
 * JavaScript U+00A0 ва U+202F-ро низ дар бар мегирад — маҳз ҳамонҳоеро, ки
 * `Intl.NumberFormat` худаш мегузорад; вагарна маблағи форматшуда ҳангоми
 * бозгашт ба форма рад мешуд.
 *
 * Рад мешавад: сатри холӣ, ду ҷудокунанда, рамзи бегона, шакли экспоненсиалӣ
 * (`1e5`) — вуруди ноаён набояд хомӯшона ба адади дигар табдил ёбад.
 *
 * Рақами зиёдатии каср бо қоидаи «нисф ба боло аз сифр» гирд карда мешавад.
 */
export function parseDecimal(raw: string, scale: number): bigint | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\s']/g, "").replace(/,/g, ".");
  if (cleaned === "") return null;
  if (!/^[+-]?\d*\.?\d*$/.test(cleaned)) return null;
  if (!/\d/.test(cleaned)) return null;

  const negative = cleaned.startsWith("-");
  const body = cleaned.replace(/^[+-]/, "");
  const [intPart = "", fracPart = ""] = body.split(".");

  const kept = fracPart.slice(0, scale).padEnd(scale, "0");
  let value = BigInt(intPart === "" ? "0" : intPart) * factor(scale);
  if (scale > 0) value += BigInt(kept === "" ? "0" : kept);

  // Гирдкунӣ аз рӯи рақами якуми партофташуда.
  const nextDigit = fracPart.charCodeAt(scale) - 48;
  if (nextDigit >= 5 && nextDigit <= 9) value += 1n;

  return negative ? -value : value;
}

/** Сатри воридшуда ҳамчун маблағ (воҳиди хурд). */
export function parseMoney(raw: string): bigint | null {
  return parseDecimal(raw, MONEY_SCALE);
}

/** Сатри воридшуда ҳамчун адади собитнуқта (`ONE`). */
export function parseFixed(raw: string): bigint | null {
  return parseDecimal(raw, FIXED_SCALE);
}

/**
 * Адади бутуни мусбат аз сатр (мӯҳлат бо моҳ/сол).
 *
 * Каср ва аломати минус РАД мешаванд, на гирд карда — «12,5 сол» дархости
 * норавшан аст ва бояд ошкоро хато диҳад.
 */
export function parseWholeNumber(raw: string): number | null {
  const cleaned = raw.replace(/[\s']/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isSafeInteger(value) ? value : null;
}

/** Адади миқёсшуда -> сатри Decimal (ҳамеша бо `scale` рақами каср). */
export function formatScaled(value: bigint, scale: number): string {
  const negative = value < 0n;
  const magnitude = negative ? -value : value;
  const base = factor(scale);
  const whole = magnitude / base;
  if (scale === 0) return `${negative ? "-" : ""}${whole}`;
  const fraction = (magnitude % base).toString().padStart(scale, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

/** Маблағи воҳиди хурд -> сатри Decimal бо ду рақами каср. */
export function formatMoneyValue(value: bigint): string {
  return formatScaled(value, MONEY_SCALE);
}

/** Тақсими бо гирдкунии «нисф ба боло аз сифр» (ҳарду аломат). */
export function divideRounded(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new Error("тақсим ба сифр");
  const negative = numerator < 0n !== denominator < 0n;
  const a = numerator < 0n ? -numerator : numerator;
  const b = denominator < 0n ? -denominator : denominator;
  const quotient = (a * 2n + b) / (b * 2n);
  return negative ? -quotient : quotient;
}

/** Зарби ду адади собитнуқта. */
export function mulFixed(a: bigint, b: bigint): bigint {
  return divideRounded(a * b, ONE);
}

/** Тақсими ду адади собитнуқта. */
export function divFixed(a: bigint, b: bigint): bigint {
  return divideRounded(a * ONE, b);
}

/**
 * `base^exponent` дар собитнуқта — тавассути мураббаъкунӣ.
 *
 * `exponent` ҳатман бутуни ғайриманфист. Ҳисоби содда дар ҳалқа (`n` зарб)
 * ҳам дуруст мебуд, вале зинанизом хатои ҷамъшавандаро аз `n` ба `log2(n)`
 * зарб кам мекунад — маҳз ҳамин барои `n = 600` муҳим аст.
 */
export function powFixed(base: bigint, exponent: number): bigint {
  if (!Number.isSafeInteger(exponent) || exponent < 0) {
    throw new Error("дараҷа бояд адади бутуни ғайриманфӣ бошад");
  }
  let result = ONE;
  let factorValue = base;
  let rest = exponent;
  while (rest > 0) {
    if (rest % 2 === 1) result = mulFixed(result, factorValue);
    factorValue = mulFixed(factorValue, factorValue);
    rest = Math.floor(rest / 2);
  }
  return result;
}

/** Маблағро ба адади собитнуқта зарб мезанад ва ба воҳиди хурд гирд мекунад. */
export function applyFixedToMoney(amount: bigint, rate: bigint): bigint {
  return divideRounded(amount * rate, ONE);
}
