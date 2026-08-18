// Ҷамъбасти луғати BuildHub Field (Phase 15) — ҳамон нақшаи
// `documents/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва
// бархӯрди калид хомӯшона намегузарад (`Error`).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.
//
// *** ҲАМАИ КАЛИДҲО БО `field.` ОҒОЗ МЕШАВАНД ***
// `/field` як барномаи МУСТАҚИЛИ мобилӣ аст ва матни худро дорад, на нусхаи
// кӯтоҳшудаи матни dashboard. Ҳеҷ калиди `construction.*`, `workforce.*` ё
// `notifications.*` ин ҷо такрор намешавад — ҷадвали `NAMESPACE_PREFIXES`-и
// `__tests__/parity.test.ts` онро ошкоро мебандад. Он рӯз, ки экрани майдонӣ ба
// маълумоти воқеӣ мерасад, вай номи ҳолатро аз луғати ҲАМОН домен мегирад
// (`translate(locale, "construction.…")`), на аз нусхаи маҳаллӣ.

import type { Locale } from "../index";
import type { FieldNamespaceEntry } from "./types";

import { common } from "./common";
import { errors } from "./errors";
import { pages } from "./pages";
import { reporting } from "./reporting";
import { shell } from "./shell";

export type { FieldNamespace, FieldNamespaceEntry } from "./types";

export { common, errors, pages, reporting, shell };

/**
 * Ҳамаи namespace-ҳои модул бо ном.
 *
 * Тартиб маънодор аст: аввал муштарак ва хатоҳо (ҳар экран онҳоро мебинад),
 * баъд қабати берунӣ (навигатсия, офлайн, навсозӣ) ва дар охир худи экранҳо.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `common` ду префикс дорад (`field.common.`, `field.nav.`), `pages` шаш ва
 * `reporting` панҷ. Соҳибият дар `__tests__/parity.test.ts` ОШКОРО сабт шудааст.
 *
 * `reporting` ОХИРИН аст ва ин маънои корӣ дорад: он матни экранҳои ба API
 * ВАСЛШУДАро дорад (ҳисоботи рӯзона, пешрафт, санҷиш, нуқс), дар ҳоле ки
 * `pages` матни экранҳои ҳанӯз бе маълумотро нигоҳ медорад. Ҳамин ки экрани
 * дигар ба маълумоти воқеӣ мерасад, калидҳои он ҳамон роҳро мегиранд — ва
 * ҷадвали `NAMESPACE_PREFIXES` дар ҳамон рӯз ошкоро тағйир меёбад.
 */
export const fieldNamespaces: readonly FieldNamespaceEntry[] = [
  ["common", common],
  ["errors", errors],
  ["shell", shell],
  ["pages", pages],
  ["reporting", reporting],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди такрорӣ
 * `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 *
 * Хомӯшона напӯшондан ин ҷо махсусан муҳим аст: `pages` шаш префикс дорад ва
 * ҳангоми ҷудо кардани экран ба файли нав (мавҷи дуюм) калид ба осонӣ дар ду
 * ҷой мемонд. Он гоҳ як экран матни экрани дигарро мегирифт — ва ҳеҷ гейт инро
 * намедид.
 */
export function mergeFieldNamespaces(
  entries: readonly FieldNamespaceEntry[],
  locale: Locale
): Record<string, string> {
  const merged: Record<string, string> = {};
  const owner = new Map<string, string>();

  for (const [name, namespace] of entries) {
    for (const [key, value] of Object.entries(namespace[locale])) {
      const previous = owner.get(key);
      if (previous !== undefined) {
        throw new Error(
          `Калиди такрории i18n: "${key}" ҳам дар namespace-и «${previous}» ва ` +
            `ҳам дар «${name}» таъриф шудааст (забони "${locale}").`
        );
      }
      owner.set(key, name);
      merged[key] = value;
    }
  }

  return merged;
}

/** Луғати ҳамвори модул барои ҳар се забон. */
export const fieldMessages: Record<Locale, Record<string, string>> = {
  tg: mergeFieldNamespaces(fieldNamespaces, "tg"),
  ru: mergeFieldNamespaces(fieldNamespaces, "ru"),
  en: mergeFieldNamespaces(fieldNamespaces, "en"),
};

/**
 * Матни хатои домен аз рӯи КОД.
 *
 * Ҳамон қоидаи `documentsErrorMessage`: коди НОШИНОС ба паёми умумӣ меафтад —
 * на ба сатри холӣ ва на ба худи код (§127). Дар экрани телефон ин боз ҳам
 * муҳимтар аст: сатри холӣ ба корбар «ҳама чиз хуб аст»-ро мефаҳмонд, ва коди
 * хоми `expected_version_required` ба ӯ ҳеҷ маъное надошт.
 */
export function fieldErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    fieldMessages[locale][`field.errors.${code}`] ??
    fallback ??
    fieldMessages[locale]["field.errors.unknown"] ??
    "Unknown error."
  );
}
