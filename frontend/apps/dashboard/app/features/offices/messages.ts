// Тарҷумони саҳифаи офисҳо (Phase 4.13).
//
// ЧАРО `resolveT` вуҷуд дорад: луғати `officeSettings.*` дар
// `packages/i18n/src/index.ts` ҳанӯз БАҚАЙД ГИРИФТА НАШУДААСТ — он файли
// МУШТАРАКИ чанд агент аст ва сатри васлкунӣ дар `needs_from_orchestrator`
// дархост шудааст. То он вақт `translate()` худи калидро бармегардонад ва
// корбар токени техникиро медид. Ин ҷо аввал `hasTranslation` санҷида
// мешавад ва танҳо ҳангоми набудани калид ба луғати мустақиман воридшуда
// мефарояд. Пас аз бақайдгирӣ ҳеҷ чиз тағйир намеёбад.

import { hasTranslation, translate, type Locale } from "@buildhub/i18n";
import { officeSettingsMessages } from "@buildhub/i18n/src/officeSettings";
import { contact as publicContactMessages } from "@buildhub/i18n/src/public/contact";

export type Translate = (key: string) => string;

// Ду луғат: калидҳои худи саҳифаи dashboard (`officeSettings.*`) ва калидҳои
// МУШТАРАКИ навъи офис/рӯзи ҳафта (`public.contact.*`). Дуюмаш қасдан такрор
// НАМЕШАВАД: номи «Дафтари марказӣ» дар сайт ва дар dashboard бояд як хел
// бошад, вагарна таҳриргар як чизро мебинад ва муштарӣ чизи дигарро.
const FALLBACKS = [officeSettingsMessages, publicContactMessages] as const;

export function resolveT(locale: Locale): Translate {
  return (key: string) => {
    if (hasTranslation(locale, key)) return translate(locale, key);
    for (const dict of FALLBACKS) {
      const value = dict[locale]?.[key];
      if (value) return value;
    }
    return key;
  };
}

/** Калиди навъи офис → калиди i18n-и саҳифаи ОММАВӢ (як манбаи матн). */
export function officeTypeKey(officeType: string): string {
  return `public.contact.officeType.${officeType}`;
}

/** Калиди рӯзи ҳафта — ҳамон луғати саҳифаи оммавӣ. */
export function weekdayKey(day: number): string {
  return `public.contact.weekday.${day}`;
}

/** Калиди монеаи нашр (`office_publish_blockers`-и backend). */
export function blockerKey(code: string): string {
  return `officeSettings.blocker.${code}`;
}

/** Калиди ҳолати нашр. */
export function statusKey(status: string): string {
  return `officeSettings.status.${status}`;
}
