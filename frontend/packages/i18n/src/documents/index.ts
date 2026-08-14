// Ҷамъбасти луғати МАРКАЗИ ҲУҶҶАТ (Phase 13) — ҳамон нақшаи
// `integrations/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва
// бархӯрди калид хомӯшона намегузарад (`Error`).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.
//
// *** ҲЕҶ КАЛИД АЗ `construction.documents.*` ТАКРОР НАМЕШАВАД ***
// Маркази ҳуҷҷат саҳифаи ҳуҷҷати сохтмонро иваз намекунад. Ҳамаи калидҳои ин
// домен бо `documents.` оғоз мешаванд ва ҷадвали `NAMESPACE_PREFIXES`-и
// `__tests__/parity.test.ts` онро ошкоро мебандад.

import type { Locale } from "../index";
import type { DocumentsNamespace, DocumentsNamespaceEntry } from "./types";

import { approvals } from "./approvals";
import { common } from "./common";
import { delegations } from "./delegations";
import { errors } from "./errors";
import { exportText } from "./export";
import { kinds } from "./kinds";
import { registry } from "./registry";
import { search } from "./search";

export type { DocumentsNamespace, DocumentsNamespaceEntry } from "./types";

export { approvals, common, delegations, errors, exportText, kinds, registry, search };

/**
 * Ҳамаи namespace-ҳои модул бо ном.
 *
 * Тартиб маънодор аст: аввал муштарак (common/errors), баъд каталоги навъҳо,
 * баъд се саҳифаи корӣ бо тартиби навигатсия (феҳрист → ҷустуҷӯ → сабад →
 * делегатсия).
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `common` се префикс дорад (`documents.common.`, `documents.nav.`,
 * `documents.modules.`), `approvals` ду ва `delegations` ду. Соҳибият дар
 * `__tests__/parity.test.ts` ОШКОРО сабт шудааст.
 */
export const documentsNamespaces: readonly DocumentsNamespaceEntry[] = [
  ["common", common],
  ["errors", errors],
  ["kinds", kinds],
  ["registry", registry],
  ["search", search],
  ["export", exportText],
  ["approvals", approvals],
  ["delegations", delegations],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди такрорӣ
 * `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeDocumentsNamespaces(
  entries: readonly DocumentsNamespaceEntry[],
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
export const documentsMessages: Record<Locale, Record<string, string>> = {
  tg: mergeDocumentsNamespaces(documentsNamespaces, "tg"),
  ru: mergeDocumentsNamespaces(documentsNamespaces, "ru"),
  en: mergeDocumentsNamespaces(documentsNamespaces, "en"),
};

/**
 * Матни хатои домен аз рӯи КОД.
 *
 * Ҳамон қоидаи `integrationsErrorMessage`: коди НОШИНОС ба паёми умумӣ меафтад
 * — на ба сатри холӣ ва на ба худи код (§127). Корбар ҳеҷ гоҳ
 * `approval_delegation_cycle`-и хомро намебинад.
 */
export function documentsErrorMessage(
  locale: Locale,
  code: string,
  fallback?: string
): string {
  return (
    documentsMessages[locale][`documents.errors.${code}`] ??
    fallback ??
    documentsMessages[locale]["documents.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Паёми САБАБи `422 approval_delegation_invalid` (`details.reason`).
 *
 * Сабаби ношинос ба `documents.delegationReason.unknown` меафтад, на ба худи
 * код: backend метавонад сабаби нав илова кунад ва он рӯз корбар бояд ҳадди
 * аққал ҷумлаи фаҳмо бинад, на `duration`-и хом.
 */
export function delegationReasonMessage(locale: Locale, reason: string): string {
  return (
    documentsMessages[locale][`documents.delegationReason.${reason}`] ??
    documentsMessages[locale]["documents.delegationReason.unknown"] ??
    ""
  );
}

/**
 * Номи як навъи ҳуҷҷат аз каталог.
 *
 * Коди ношинос ХУДИ кодро бармегардонад: реестри backend метавонад аз мизоҷ
 * пеш равад ва навъи нав дар феҳрист бе ном мемонд. Худи код камаш ҳақиқат
 * аст — ҳамон қоидаи `statusLabel` ва `integrationEventName`.
 */
export function documentKindName(locale: Locale, code: string): string {
  return documentsMessages[locale][`documents.kinds.${code}.label`] ?? code;
}

/** Номи як навъи супориши САБАД; коди ношинос — худи код. */
export function approvalKindName(locale: Locale, code: string): string {
  return documentsMessages[locale][`documents.approvals.${code}.label`] ?? code;
}

/** Номи модули домен; коди ношинос — худи код. */
export function documentModuleName(locale: Locale, code: string): string {
  return documentsMessages[locale][`documents.modules.${code}`] ?? code;
}
