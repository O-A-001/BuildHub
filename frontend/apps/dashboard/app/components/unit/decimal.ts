// Ҳисоби Decimal бе `parseFloat`.
//
// Пул ва масоҳат аз API ҳамчун сатр меоянд. Ҳар амали арифметикӣ дар BigInt
// иҷро мешавад, то дақиқӣ гум нашавад. Формулаҳо айнан ҳамон чизеанд, ки
// backend дар `apps/properties/services.py` истифода мебарад:
//
//   percent: amount = round_half_up(base * value / 100, 2)
//   fixed:   amount = round_half_up(min(value, base), 2)
//   none:    amount = 0
//   final    = max(base - amount, 0)

import type { DecimalString, DiscountType } from "@buildhub/types";

/** Дақиқии дохилӣ — аз ҳама майдонҳои API (2 рақами касрӣ) хеле зиёдтар. */
const SCALE = 12;
const SCALE_POW = 10n ** BigInt(SCALE);
const CENTS_POW = 10n ** BigInt(SCALE - 2);
const PATTERN = /^\s*([+-])?(\d*)(?:[.,](\d+))?\s*$/;

/** Сатрро ба BigInt-и миқёси `SCALE` табдил медиҳад; `null` = рақам нест. */
export function toScaled(value: string | null | undefined): bigint | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const match = PATTERN.exec(trimmed);
  if (!match) return null;
  const intPart = match[2] ?? "";
  const fracPart = match[3] ?? "";
  if (intPart === "" && fracPart === "") return null;
  const frac = fracPart.slice(0, SCALE).padEnd(SCALE, "0");
  const magnitude = BigInt(`${intPart === "" ? "0" : intPart}${frac}`);
  return match[1] === "-" ? -magnitude : magnitude;
}

/** Оё сатр рақами дурусти Decimal аст? */
export function isNumericString(value: string | null | undefined): boolean {
  return toScaled(value) !== null;
}

/**
 * Вуруди корбарро тоза мекунад: вергулро ба нуқта иваз мекунад.
 * `null` = холӣ, `undefined` = рақам нест (форма бояд хато нишон диҳад).
 */
export function normalizeDecimalInput(value: string): string | null | undefined {
  const trimmed = value.trim().replace(",", ".");
  if (trimmed === "") return null;
  return isNumericString(trimmed) ? trimmed : undefined;
}

/** Вуруди бутун: `null` = холӣ, `undefined` = рақам нест. */
export function normalizeIntegerInput(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (!/^[+-]?\d+$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

/** Ҷамъбандии нимҳо ба боло (танҳо барои қиматҳои ғайриманфӣ). */
function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) return 0n;
  if (numerator < 0n) return -roundHalfUp(-numerator, denominator);
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/** BigInt-и миқёси 2 -> сатри "123.45". */
function fromCents(value: bigint): DecimalString {
  const negative = value < 0n;
  const magnitude = negative ? -value : value;
  const whole = magnitude / 100n;
  const rest = (magnitude % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${rest}`;
}

/** Қиматро то 2 рақами касрӣ мудаввар мекунад (сатр -> сатр). */
export function quantize2(value: string | null | undefined): DecimalString | null {
  const scaled = toScaled(value);
  if (scaled === null) return null;
  return fromCents(roundHalfUp(scaled, CENTS_POW));
}

/** Муқоисаи ду сатри Decimal: -1 / 0 / 1; `null` агар яке рақам набошад. */
export function compareDecimal(a: string | null | undefined, b: string | null | undefined): number | null {
  const left = toScaled(a);
  const right = toScaled(b);
  if (left === null || right === null) return null;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/**
 * Маблағи тахфиф — айнан мисли `services.compute_discount_amount`.
 * Агар нархи асосӣ рақам набошад, "0.00" бармегардад.
 */
export function computeDiscountAmount(
  basePrice: string | null | undefined,
  discountType: DiscountType,
  discountValue: string | null | undefined
): DecimalString {
  const base = toScaled(basePrice);
  if (base === null) return "0.00";
  const value = toScaled(discountValue) ?? 0n;
  if (discountType === "percent") {
    // amount = base * value / 100 -> дар сент: (base * value) / 10^(2*SCALE)
    return fromCents(roundHalfUp(base * value, SCALE_POW * SCALE_POW));
  }
  if (discountType === "fixed") {
    const capped = value < base ? value : base;
    return fromCents(roundHalfUp(capped, CENTS_POW));
  }
  return "0.00";
}

/**
 * Нархи ниҳоӣ — айнан мисли `services.compute_final_price`.
 * `null` агар нархи асосӣ дода нашуда бошад.
 */
export function computeFinalPrice(
  basePrice: string | null | undefined,
  discountType: DiscountType,
  discountValue: string | null | undefined
): DecimalString | null {
  const base = toScaled(basePrice);
  if (base === null) return null;
  const baseCents = roundHalfUp(base, CENTS_POW);
  const amountCents = toScaled(computeDiscountAmount(basePrice, discountType, discountValue));
  const amount = amountCents === null ? 0n : roundHalfUp(amountCents, CENTS_POW);
  const final = baseCents - amount;
  return fromCents(final < 0n ? 0n : final);
}
