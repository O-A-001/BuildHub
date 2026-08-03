// Тарҷумони калидҳои `public.mortgage.*`.
//
// Ду манбаъ бо тартиби қатъӣ:
//   1. Луғати ПАКЕТ (`@buildhub/i18n`) — агар namespace-и `mortgage` аллакай
//      ба barrel-и `packages/i18n/src/public/index.ts` васл шуда бошад;
//   2. нусхаи маҳаллии `MORTGAGE_MESSAGES` — то он васл.
//
// Бе қадами дуюм саҳифа то васл шудани barrel КАЛИДИ ХОМро нишон медод
// (`translate()` калиди ноёфтро худаш бармегардонад). Пас аз васл шудан ҳеҷ
// чиз тағйир намеёбад: `hasTranslation` рост мешавад ва матн аз пакет меояд.
//
// Калиде, ки дар ҳеҷ яке нест, ҳамчун калиди хом бармегардад — ҳамон рафтори
// `translate()`; тести `messages.test.ts` мавҷудияти ҳар калиди истифодашударо
// дар ҲАР СЕ забон мебандад, бинобар ин чунин ҳолат ба маҳсулот намерасад.

import { hasTranslation, translate, type Locale } from "@buildhub/i18n";

import { MORTGAGE_MESSAGES } from "./messages";

/** Имзои ягонаи тарҷумон дар тамоми feature. */
export type Translate = (key: string) => string;

/** Матни як калид дар забони додашуда. */
export function resolveMortgageMessage(locale: Locale, key: string): string {
  if (hasTranslation(locale, key)) return translate(locale, key);
  const own = MORTGAGE_MESSAGES[locale][key];
  if (own !== undefined) return own;
  // Fallback ба забони асосии луғат — ҳамон қоидаи `translate()`.
  return MORTGAGE_MESSAGES.tg[key] ?? key;
}

/** Тарҷумони баста ба забон — ба компонентҳо ҳамчун `t` дода мешавад. */
export function mortgageTranslator(locale: Locale): Translate {
  return (key: string) => resolveMortgageMessage(locale, key);
}
