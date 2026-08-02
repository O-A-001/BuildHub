// Тарҷумони калидҳои `public.inquiry.*`.
//
// Ду манбаъ бо тартиби қатъӣ (ҳамон намунаи `features/mortgage/i18n.ts`):
//   1. луғати ПАКЕТ (`@buildhub/i18n`) — агар namespace-и `inquiry` аллакай
//      ба barrel-и `packages/i18n/src/public/index.ts` васл шуда бошад;
//   2. нусхаи маҳаллии `INQUIRY_MESSAGES` — то он васл.
//
// Бе қадами дуюм форма то васл шудани barrel КАЛИДИ ХОМ нишон медод
// (`translate()` калиди ноёфтро худаш бармегардонад). Пас аз васл ҳеҷ чиз
// тағйир намеёбад: `hasTranslation` рост мешавад ва матн аз пакет меояд.

import { hasTranslation, translate, type Locale } from "@buildhub/i18n";

import { INQUIRY_MESSAGES } from "./messages";

/** Имзои ягонаи тарҷумон дар тамоми feature. */
export type Translate = (key: string) => string;

/** Матни як калид дар забони додашуда. */
export function resolveInquiryMessage(locale: Locale, key: string): string {
  if (hasTranslation(locale, key)) return translate(locale, key);
  const own = INQUIRY_MESSAGES[locale]?.[key];
  if (own !== undefined) return own;
  // Fallback ба забони асосии луғат — ҳамон қоидаи `translate()`.
  return INQUIRY_MESSAGES.tg[key] ?? key;
}

/** Тарҷумони баста ба забон — ба компонентҳо ҳамчун `t` дода мешавад. */
export function inquiryTranslator(locale: Locale): Translate {
  return (key: string) => resolveInquiryMessage(locale, key);
}
