// Функсияҳои софи форматкунӣ ва ҳимояи охирини намоиши мазмун.

import type { ContentCard } from "./types";

export type Translate = (key: string) => string;

/**
 * Ҳимояи ОХИРИН пеш аз `dangerouslySetInnerHTML`.
 *
 * Sanitize-и воқеӣ дар BACKEND аст ва дар қабати МОДЕЛ (`sanitizer.py`) —
 * ин ҷо нусхаи дуюми он сохта НАМЕШАВАД. Вале «як қабат кофист» дар XSS
 * фалсафаи хатарнок аст: агар ягон бор мазмуни номуайян (импорт, migration-и
 * маълумот, backend-и кӯҳна) ба саҳифа расад, беҳтар аст, ки мо матни хом
 * нишон диҳем, на коди иҷрошаванда.
 *
 * Ин функсия ТОЗА НАМЕКУНАД — вай ҳукм мебарорад: «ин HTML боварибахш аст?».
 * Ҷавоби манфӣ маънои render-и МАТНӢ дорад (компонент ба `textContent`
 * мегузарад), на «кӯшиши ислоҳ».
 */
export function isTrustedHtml(html: string): boolean {
  if (html === "") return true;
  const lowered = html.toLowerCase();
  if (/<\s*(script|style|iframe|object|embed|svg|math|form|link|meta|base)\b/.test(lowered)) {
    return false;
  }
  // Атрибути ҳодиса (`onclick=`, `onerror=` …) дар ҳар шакли фосила.
  if (/<[^>]+\son[a-z]+\s*=/.test(lowered)) return false;
  // Схемаҳои иҷрошаванда дар ҳар атрибут.
  if (/(javascript|vbscript|data)\s*:/.test(lowered.replace(/\s+/g, ""))) return false;
  return true;
}

/** Матни намоён аз HTML — барои fallback-и ғайриқобилиэътимод ва summary. */
export function htmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Санаи нашр дар шакли кӯтоҳи локалӣ.
 *
 * ``Intl`` бо коди локали ҳақиқӣ даъват мешавад; `tg` дар баъзе муҳитҳо
 * дастгирӣ намешавад ва Intl худаш ба fallback мегузарад — бинобар ин ҳеҷ
 * харитаи дастии локал сохта намешавад. Санаи вайрон сатри холӣ медиҳад, на
 * `Invalid Date` дар саҳифаи оммавӣ.
 */
export function formatPublishedAt(value: string | null, locale: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** Матни алтернативии расм — ҳеҷ гоҳ холӣ намемонад. */
export function cardImageAlt(card: ContentCard): string {
  return card.image_alt.trim() || card.title;
}

/**
 * Роҳи пурраи корт бо назардошти префикси tenant (`/c/<slug>`).
 *
 * `detail_path`-и backend ҳамеша аз `/` сар мешавад ва локалро дар бар
 * мегирад; префикс танҳо пеш аз он часпонда мешавад.
 */
export function cardHref(card: ContentCard, prefix: string): string | null {
  if (!card.detail_path) return null;
  return `${prefix}${card.detail_path}`;
}

/** Оё аксия дар 7 рӯзи наздик ба охир мерасад. */
export function isEndingSoon(endsAt: string | null, now: Date = new Date()): boolean {
  if (!endsAt) return false;
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return false;
  const days = (end.getTime() - now.getTime()) / 86_400_000;
  return days >= 0 && days <= 7;
}
