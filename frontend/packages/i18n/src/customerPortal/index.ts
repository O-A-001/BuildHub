// Ҷамъбасти луғати портали муштарӣ (Phase 9) — ҳамон нақшаи
// `workforce/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва
// бархӯрди калид хомӯшона намегузарад (Error).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type`
// дар `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import type { CustomerPortalNamespace, CustomerPortalNamespaceEntry } from "./types";

import { auth } from "./auth";
import { common } from "./common";
import { contracts } from "./contracts";
import { dashboard } from "./dashboard";
import { documents } from "./documents";
import { errors } from "./errors";
import { handover } from "./handover";
import { installments } from "./installments";
import { notifications } from "./notifications";
import { payments } from "./payments";
import { profile } from "./profile";
import { progress } from "./progress";
import { properties } from "./properties";
import { requests } from "./requests";
import { warranty } from "./warranty";

export type { CustomerPortalNamespace, CustomerPortalNamespaceEntry } from "./types";

export {
  auth,
  common,
  contracts,
  dashboard,
  documents,
  errors,
  handover,
  installments,
  notifications,
  payments,
  profile,
  progress,
  properties,
  requests,
  warranty,
};

/**
 * Ҳамаи namespace-ҳои портал бо ном. Тартиб муайян аст: аввал муштарак
 * (common), баъд вуруд (auth), баъд домен (properties, …, dashboard), баъд
 * хатоҳо (errors).
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `common` ду префикс дорад (`customerPortal.common.`, `customerPortal.nav.`),
 * `profile` — ду (`customerPortal.profile.`, `customerPortal.settings.`),
 * `payments` — се (`customerPortal.payments.`, `customerPortal.receipts.`,
 * `customerPortal.proofs.`). Соҳибият дар `__tests__/parity.test.ts` ошкоро
 * сабт шудааст.
 *
 * *** ЧАРО `dashboard` NAMESPACE-и АЛОҲИДА АСТ (9.9) ***
 * То ин мавҷ матни саҳифаи «Асосӣ» дар `common` буд, зеро он placeholder
 * буд. Ҳоло он экрани пурраи домен аст (`GET /portal/dashboard/`) ва ҳамон
 * қоидаи «як экран — як соҳиб»-ро мегирад.
 */
export const customerPortalNamespaces: readonly CustomerPortalNamespaceEntry[] = [
  ["common", common],
  ["auth", auth],
  ["properties", properties],
  ["contracts", contracts],
  ["documents", documents],
  ["installments", installments],
  ["payments", payments],
  ["progress", progress],
  ["requests", requests],
  ["notifications", notifications],
  ["handover", handover],
  ["warranty", warranty],
  ["dashboard", dashboard],
  ["profile", profile],
  ["errors", errors],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди
 * такрорӣ `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeCustomerPortalNamespaces(
  entries: readonly CustomerPortalNamespaceEntry[],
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

/** Луғати ҳамвори портал барои ҳар се забон. */
export const customerPortalMessages: Record<Locale, Record<string, string>> = {
  tg: mergeCustomerPortalNamespaces(customerPortalNamespaces, "tg"),
  ru: mergeCustomerPortalNamespaces(customerPortalNamespaces, "ru"),
  en: mergeCustomerPortalNamespaces(customerPortalNamespaces, "en"),
};

/**
 * Матни хато аз рӯи `code`-и backend: `customerPortal.errors.<code>`, баъд
 * `fallback`, баъд `customerPortal.errors.unknown` — харидор ҳеҷ гоҳ коди
 * хомро намебинад.
 */
export function customerPortalErrorMessage(
  locale: Locale,
  code: string,
  fallback?: string
): string {
  return (
    customerPortalMessages[locale][`customerPortal.errors.${code}`] ??
    fallback ??
    customerPortalMessages[locale]["customerPortal.errors.unknown"] ??
    "Unknown error."
  );
}
