// Ёварони НАМОИШИ қимат — ягона ҷои табдили маълумоти сервер ба матн.
//
// *** ЧАРО ПУЛ ИН ҶО НЕСТ ***
// `mrr`/`arr` ҳеҷ гуна табдил намегиранд: онҳо АЙНАН ҳамон тавре нишон дода
// мешаванд, ки сервер фиристодааст. Ҳатто `formatMoney`-и BigInt-и
// `@buildhub/i18n` (ки дақиқиро гум намекунад) ин ҷо истифода намешавад,
// зеро консоли платформа рақами ҲИСОБОТӢ нишон медиҳад ва оператор бояд
// қимати ХОМи серверро бинад — ҳамонро, ки дар ҳисоботи молиявӣ хоҳад буд.
// Ҳар қабати форматкунӣ саволи «ин рақам аз куҷо омад?»-ро як зина
// душвортар мекард.

import type { Locale } from "@buildhub/i18n";

/** Зинаҳои воҳиди ҳаҷм — калиди i18n барои ҳар кадом. */
const SIZE_UNIT_KEYS = [
  "platform.unit.byte",
  "platform.unit.kb",
  "platform.unit.mb",
  "platform.unit.gb",
  "platform.unit.tb",
] as const;

/**
 * `storage_bytes` -> «12,4 ГБ».
 *
 * *** ЧАРО ИН ҶО `number` ИҶОЗАТ АСТ ***
 * `storage_bytes` `IntegerField` мебошад ва ҳеҷ дақиқии касрӣ надорад —
 * бар хилофи `mrr`/`arr`. Ҳадди бехатари `Number` (9 ПБ) барои ҳаҷми
 * захираи платформа ҳудуди воқеӣ нест.
 *
 * `translate` ҳамчун параметр меояд, то ин функсия ба контекст вобаста
 * набошад ва дар тест бе render даъват шавад.
 */
export function formatBytes(
  bytes: number,
  t: (key: string) => string,
  locale: Locale
): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  let value = bytes;
  let step = 0;
  while (value >= 1024 && step < SIZE_UNIT_KEYS.length - 1) {
    value /= 1024;
    step += 1;
  }
  const digits = step === 0 ? 0 : 1;
  const formatted = new Intl.NumberFormat(locale === "en" ? "en-US" : "ru-RU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
  return `${formatted} ${t(SIZE_UNIT_KEYS[step] ?? SIZE_UNIT_KEYS[0])}`;
}

/**
 * Сатри холӣ -> нишонаи «нест».
 *
 * `services_companies.company_rows` барои ширкати бе обуна маҳз сатри холӣ
 * мефиристад. Чоп кардани он ба ҷадвали «сӯрохдор» табдил меёфт, ки хондани
 * он душвор аст.
 */
export function orDash(value: string | null | undefined): string {
  return value === null || value === undefined || value.trim() === "" ? "—" : value;
}

/** Кӯтоҳкунии UUID барои ҷадвал — пурраи он дар `title` мемонад. */
export function shortId(value: string | null | undefined): string {
  if (!value) return "—";
  return value.length <= 8 ? value : `${value.slice(0, 8)}…`;
}

/**
 * `external_id`-и provider -> «…a1b2c3».
 *
 * *** ЧАРО МАСК, НА ЧОПИ ПУРРА ***
 * `external_id` идентификатори дафтари provider аст ва барои таҳқиқи replay
 * лозим мешавад — вале ҷадвали пардохтҳо дар экрани муштараки утоқи дастгирӣ
 * кушода мемонад ва зуд-зуд ба скриншот меафтад. Аломатҳои охир барои
 * муқоиса бо дафтар кофианд, вале рақами пурраи амалиёти муштариро паҳн
 * намекунанд.
 *
 * *** ЧАРО МАҲЗ ОХИР, НА АВВАЛ ***
 * Аввали идентификатори provider одатан префикси СОБИТ аст (`pay_`, `ch_`)
 * ва ҳеҷ чизро ҷудо намекунад; фарқи воқеӣ дар дум аст.
 *
 * `visible` пешфарз 6 — ҳамон қадаре, ки барои ҷустуҷӯ дар дафтар кофист.
 */
export function maskTail(value: string | null | undefined, visible = 6): string {
  if (value === null || value === undefined || value.trim() === "") return "—";
  const trimmed = value.trim();
  // Қимати кӯтоҳ маскро бемаъно мекунад: «…abc» аз «abc» ҳеҷ чизро пинҳон
  // намекунад, вале хонданро душвор мекунад.
  if (trimmed.length <= visible) return trimmed;
  return `…${trimmed.slice(-visible)}`;
}
