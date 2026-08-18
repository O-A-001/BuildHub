// Ҷамъбасти луғати МАРКАЗИ РИОЯИ ҚОНУН (Phase 17) — ҳамон нақшаи
// `integrations/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва
// бархӯрди калид хомӯшона намегузарад (`Error`).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import type { ComplianceNamespace, ComplianceNamespaceEntry } from "./types";

import { common } from "./common";
import { deletion } from "./deletion";
import { errors } from "./errors";
import { exports } from "./exports";

export type { ComplianceNamespace, ComplianceNamespaceEntry } from "./types";

export { common, deletion, errors, exports };

/**
 * Ҳамаи namespace-ҳои модул бо ном.
 *
 * Тартиб маънодор аст: аввал муштарак, баъд хатоҳо, баъд ду сарҳади корӣ
 * (содирот ва несткунӣ) — ҳамон тартибе, ки саҳифа онҳоро нишон медиҳад.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `common` се префикс дорад (`compliance.common.`, `compliance.nav.`,
 * `compliance.scope.`), `exports` ду (`compliance.exports.`,
 * `compliance.exportStatus.`) ва `deletion` се. Соҳибият дар
 * `__tests__/parity.test.ts` ОШКОРО сабт шудааст.
 */
export const complianceNamespaces: readonly ComplianceNamespaceEntry[] = [
  ["common", common],
  ["errors", errors],
  ["exports", exports],
  ["deletion", deletion],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди такрорӣ
 * `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeComplianceNamespaces(
  entries: readonly ComplianceNamespaceEntry[],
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
export const complianceMessages: Record<Locale, Record<string, string>> = {
  tg: mergeComplianceNamespaces(complianceNamespaces, "tg"),
  ru: mergeComplianceNamespaces(complianceNamespaces, "ru"),
  en: mergeComplianceNamespaces(complianceNamespaces, "en"),
};

/**
 * Матни хатои домен аз рӯи КОД.
 *
 * Коди ношинос ба паёми умумӣ меафтад, на ба сатри холӣ ва на ба худи код
 * (§127) — ҳамон қоидаи `integrationsErrorMessage`.
 */
export function complianceErrorMessage(
  locale: Locale,
  code: string,
  fallback?: string
): string {
  return (
    complianceMessages[locale][`compliance.errors.${code}`] ??
    fallback ??
    complianceMessages[locale]["compliance.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Матни ҳолати як job-и содирот; коди ношинос — ХУДИ код.
 *
 * Ҳолати нави backend набояд ҷадвалро бо чашмаки холӣ монад: худи код камаш
 * ҳақиқат аст — ҳамон қоидаи `statusLabel`.
 */
export function exportStatusLabel(locale: Locale, status: string): string {
  return complianceMessages[locale][`compliance.exportStatus.${status}`] ?? status;
}

/** Матни ҳолати дархости несткунӣ; коди ношинос — худи код. */
export function deletionStatusLabel(locale: Locale, status: string): string {
  return complianceMessages[locale][`compliance.deletionStatus.${status}`] ?? status;
}

/** Номи доира (`company`/`user`); коди ношинос — худи код. */
export function complianceScopeLabel(locale: Locale, scope: string): string {
  return complianceMessages[locale][`compliance.scope.${scope}`] ?? scope;
}

/**
 * Тавсифи ОҚИБАТИ несткунӣ аз рӯи `effect`.
 *
 * Ин ЯГОНА ҷоест, ки мизоҷ оқибатро аз ХУДАШ мегӯяд — ва он қасдан кӯтоҳ аст:
 * матни ПУРРА аз сервер меояд (`disclosure.summary` + `disclosure.retained`),
 * зеро он аз ҳамон реестре сохта мешавад, ки амалро иҷро мекунад. Ин ҷумла
 * танҳо нишонаи ҷадвал аст, на ваъда.
 */
export function deletionEffectLabel(locale: Locale, effect: string): string {
  return complianceMessages[locale][`compliance.deletionEffect.${effect}`] ?? effect;
}
