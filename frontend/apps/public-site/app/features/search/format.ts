// Форматкунии қиматҳои натиҷа.
//
// Ҳамаи қиматҳои ададӣ аз backend САТРАНД (пул — сатри Decimal). Ин ҷо онҳо
// ТАНҲО барои НАМОИШ формат мешаванд; ҳеҷ ҳисоб ва ҳеҷ табдили валюта иҷро
// намешавад — вагарна рақами намоишӣ аз рақами воқеии қарордод фарқ мекард.

/** Тарҷумони калиди i18n. */
export type Translate = (key: string) => string;

/**
 * Рақами пулӣ/масоҳатӣ ҳамчун матн.
 *
 * `Intl.NumberFormat` бо худи САТР кор намекунад, бинобар ин қимат ба адад
 * табдил дода мешавад — вале ТАНҲО барои намоиш ва танҳо вақте ки табдил
 * бе талафот аст. Дар ҳолати шубҳанок сатри аслӣ бармегардад, то ҳеҷ гоҳ
 * рақами дигар нишон дода нашавад.
 */
export function formatNumeric(value: string, locale: string): string {
  if (value === "") return "";
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return value;
  try {
    return new Intl.NumberFormat(locale === "tg" ? "ru" : locale, {
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch {
    return value;
  }
}

/** Сатри холиро ба `null` мебарорад (кортҳо майдони холиро намоиш намедиҳанд). */
export function nonEmpty(value: string | undefined | null): string | null {
  const text = (value ?? "").trim();
  return text === "" ? null : text;
}
