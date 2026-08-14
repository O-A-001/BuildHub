// Ҷамъбасти луғати МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12) — ҳамон нақшаи
// `saas/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва бархӯрди
// калид хомӯшона намегузарад (`Error`).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import type { IntegrationsNamespace, IntegrationsNamespaceEntry } from "./types";

import { apiKeyStatus, apiKeys } from "./apiKeys";
import { common } from "./common";
import { deliveries, eventDomains, urlReasons, webhookStatus, webhooks } from "./webhooks";
import { docs } from "./docs";
import { errors } from "./errors";
import { events } from "./events";
import { providers } from "./providers";
import { scopes } from "./scopes";

export type { IntegrationsNamespace, IntegrationsNamespaceEntry } from "./types";

export {
  apiKeyStatus,
  apiKeys,
  common,
  deliveries,
  docs,
  errors,
  eventDomains,
  events,
  providers,
  scopes,
  urlReasons,
  webhookStatus,
  webhooks,
};

/**
 * Ҳамаи namespace-ҳои модул бо ном.
 *
 * Тартиб маънодор аст: аввал муштарак (common/errors), баъд ду реестри
 * backend (доираҳо ва 136 рӯйдод), баъд ду саҳифаи корӣ (калид ва webhook) ва
 * дар охир ҳуҷҷат.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `common` чор префикс дорад (`integrations.common.`, `integrations.nav.`,
 * `integrations.group.`, `integrations.overview.`), `webhooks` як префикс, вале
 * ҳамсояҳояш (`deliveries`, `urlReasons`, `eventDomains`) префиксҳои ҷудо.
 * Соҳибият дар `__tests__/parity.test.ts` ОШКОРО сабт шудааст.
 */
export const integrationsNamespaces: readonly IntegrationsNamespaceEntry[] = [
  ["common", common],
  ["errors", errors],
  ["scopes", scopes],
  ["events", events],
  ["apiKeys", apiKeys],
  ["apiKeyStatus", apiKeyStatus],
  ["webhooks", webhooks],
  ["webhookStatus", webhookStatus],
  ["deliveries", deliveries],
  ["urlReasons", urlReasons],
  ["eventDomains", eventDomains],
  ["providers", providers],
  ["docs", docs],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди такрорӣ
 * `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeIntegrationsNamespaces(
  entries: readonly IntegrationsNamespaceEntry[],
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
export const integrationsMessages: Record<Locale, Record<string, string>> = {
  tg: mergeIntegrationsNamespaces(integrationsNamespaces, "tg"),
  ru: mergeIntegrationsNamespaces(integrationsNamespaces, "ru"),
  en: mergeIntegrationsNamespaces(integrationsNamespaces, "en"),
};

/**
 * Матни хатои домен аз рӯи КОД.
 *
 * Ҳамон қоидаи `saasErrorMessage`: коди ношинос ба паёми умумӣ меафтад, на ба
 * сатри холӣ ва на ба худи код (§127).
 */
export function integrationsErrorMessage(
  locale: Locale,
  code: string,
  fallback?: string
): string {
  return (
    integrationsMessages[locale][`integrations.errors.${code}`] ??
    fallback ??
    integrationsMessages[locale]["integrations.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Паёми сабаби `webhook_url_forbidden`.
 *
 * Сабаби НОШИНОС ба `integrations.urlReason.unknown` меафтад, на ба худи код:
 * дарвозаи backend метавонад сабаби нав илова кунад ва он рӯз корбар бояд
 * ҳадди аққал ҷумлаи фаҳмо бинад, на `link_local`-и хом.
 */
export function webhookUrlReasonMessage(locale: Locale, reason: string): string {
  return (
    integrationsMessages[locale][`integrations.urlReason.${reason}`] ??
    integrationsMessages[locale]["integrations.urlReason.unknown"] ??
    ""
  );
}

/**
 * Номи як рӯйдоди каталог.
 *
 * Коди ношинос ХУДИ кодро бармегардонад: каталоги backend метавонад аз мизоҷ
 * пеш равад ва рӯйдоди нав дар рӯйхат бе ном мемонд. Худи код камаш ҳақиқат
 * аст — ҳамон қоидаи `statusLabel`.
 */
export function integrationEventName(locale: Locale, code: string): string {
  return integrationsMessages[locale][`integrations.events.${code}.name`] ?? code;
}

/** Номи як доираи дастрасӣ; коди ношинос — худи код. */
export function integrationScopeName(locale: Locale, code: string): string {
  return integrationsMessages[locale][`integrations.scopes.${code}.name`] ?? code;
}
