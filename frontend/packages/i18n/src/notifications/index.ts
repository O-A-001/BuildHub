// Ҷамъбасти луғати МАРКАЗИ ОГОҲИНОМА (Phase 14) — ҳамон нақшаи
// `documents/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва
// бархӯрди калид хомӯшона намегузарад (`Error`).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.
//
// *** ҲЕҶ КАЛИД АЗ `customerPortal.notifications.*` ТАКРОР НАМЕШАВАД ***
// Портал луғати ХУДРО дорад ва он ба муштарии БЕРУНӢ гап мезанад; ин домен ба
// корманди ДОХИЛӢ. Ҳамаи калидҳои ин домен бо `notifications.` оғоз мешаванд ва
// ҷадвали `NAMESPACE_PREFIXES`-и `__tests__/parity.test.ts` онро ошкоро мебандад.

import type { Locale } from "../index";
import type { NotificationsNamespace, NotificationsNamespaceEntry } from "./types";

import { bulk } from "./bulk";
import { channels } from "./channels";
import { common } from "./common";
import { errors } from "./errors";
import { events } from "./events";
import { list } from "./list";
import { settings } from "./settings";
import { unsubscribe } from "./unsubscribe";

export type { NotificationsNamespace, NotificationsNamespaceEntry } from "./types";

export { bulk, channels, common, errors, events, list, settings, unsubscribe };

/**
 * Ҳамаи namespace-ҳои модул бо ном.
 *
 * Тартиб маънодор аст: аввал муштарак (common/errors), баъд реестри канал (ӯ
 * ҳам дар рӯйхат ва ҳам дар танзимот истифода мешавад), баъд ду саҳифаи корӣ
 * бо тартиби навигатсия (рӯйхат → танзимот).
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `common` ду префикс дорад (`notifications.common.`, `notifications.nav.`),
 * `channels` ду (`notifications.channel.`, `notifications.channels.`) ва
 * `settings` ду (`notifications.settings.`, `notifications.quietHours.`).
 * Соҳибият дар `__tests__/parity.test.ts` ОШКОРО сабт шудааст.
 */
export const notificationsNamespaces: readonly NotificationsNamespaceEntry[] = [
  ["common", common],
  ["errors", errors],
  ["channels", channels],
  // Реестри номи РӮЙДОД пеш аз саҳифаҳо меистад: ҳам рӯйхати `/notifications`
  // ва ҳам экрани `/field/notifications` ба он такя мекунанд, яъне он мисли
  // `channels` муштарак аст, на моли як саҳифа.
  ["events", events],
  ["list", list],
  ["settings", settings],
  // Эълони ОММАВӢ ОХИРИН аст ва ин ҚАСДАН: он саҳифаи нодиртарин ва
  // хатарноктарини домен мебошад (амали бебозгашт бар рӯи ҳазор гиранда), ва
  // тартиби реестр ҳамон тартиби «аз ҳаррӯза ба нодир»-ро нигоҳ медорад.
  ["bulk", bulk],
  // Саҳифаи ОММАВИИ бекоркунӣ — ягона намespace-и ин домен, ки корбари
  // ВОРИДНАШУДА мебинад. Он охирин меистад: тартиб «аз ҳаррӯза ба нодир»
  // мемонад ва ҳеҷ саҳифаи дохилӣ ба он такя намекунад.
  ["unsubscribe", unsubscribe],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди такрорӣ
 * `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeNotificationsNamespaces(
  entries: readonly NotificationsNamespaceEntry[],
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
export const notificationsMessages: Record<Locale, Record<string, string>> = {
  tg: mergeNotificationsNamespaces(notificationsNamespaces, "tg"),
  ru: mergeNotificationsNamespaces(notificationsNamespaces, "ru"),
  en: mergeNotificationsNamespaces(notificationsNamespaces, "en"),
};

/**
 * Матни хатои домен аз рӯи КОД.
 *
 * Ҳамон қоидаи `documentsErrorMessage`: коди НОШИНОС ба паёми умумӣ меафтад —
 * на ба сатри холӣ ва на ба худи код (§127). Корбар ҳеҷ гоҳ
 * `message_channel_unavailable`-и хомро намебинад.
 */
export function notificationsErrorMessage(
  locale: Locale,
  code: string,
  fallback?: string
): string {
  return (
    notificationsMessages[locale][`notifications.errors.${code}`] ??
    fallback ??
    notificationsMessages[locale]["notifications.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Номи як канали таҳвил.
 *
 * *** ЧАРО КАЛИД АЗ КОД СОХТА МЕШАВАД, НА АЗ `name_key`-и ҶАВОБ ***
 * Ҳарду шакл АЙНАН якхелаанд (тести қарордоди `api-client` инро мебандад), вале
 * даъваткунанда на ҳамеша ҷавоби серверро дорад: реестри fallback низ бояд ном
 * дошта бошад. Коди ношинос ХУДИ кодро бармегардонад — реестри backend
 * метавонад аз мизоҷ пеш равад (канали чорум) ва он рӯз корбар бояд ҳадди аққал
 * кодро бинад, на сатри холӣ.
 */
export function notificationChannelName(locale: Locale, code: string): string {
  return notificationsMessages[locale][`notifications.channel.${code}.name`] ?? code;
}

/** Тавсифи кӯтоҳи канал; барои коди ношинос — сатри холӣ (тавсиф ихтиёрист). */
export function notificationChannelHint(locale: Locale, code: string): string {
  return notificationsMessages[locale][`notifications.channel.${code}.hint`] ?? "";
}

/**
 * Сарлавҳаи огоҳинома аз рӯи КОДи рӯйдод.
 *
 * *** ЧАРО `title`-и СЕРВЕР ЯКУМ НЕСТ ***
 * Backend сарлавҳаро ҳангоми сохтан ба ЯК забон (тоҷикӣ) «мепазад» ва дар
 * база нигоҳ медорад — ниг. эзоҳи `./events`. Аз ин рӯ тартиб чунин аст:
 * тарҷумаи `type` → худи `title`-и сервер → «маълумот нест».
 *
 * Рӯйдоди БЕ калид `title`-и серверро мегирад ва ин ҚАСДАН аст: рӯйдодҳои
 * доменӣ маълумоти сатрро ба сарлавҳа медӯзанд («Ҳуҷҷат тасдиқ шуд:
 * QA-DOC-1787220697 — Нақшаи ошёнаи 1») ва калиди статикӣ ҳамон номро гум
 * мекард. Коди ХОМ ҳеҷ гоҳ ба экран намебарояд.
 *
 * `fallback` барои ҳолати «сервер ҳам сатри холӣ дод» аст — даъваткунанда
 * матни «маълумот нест»-и худро медиҳад, зеро он дар ҳар апп фарқ мекунад.
 */
export function notificationEventTitle(
  locale: Locale,
  type: string,
  title: string,
  fallback = ""
): string {
  const key = `notifications.event.${type}`;
  const translated = type === "" ? undefined : notificationsMessages[locale][key];
  if (translated !== undefined) return translated;
  return title.trim() === "" ? fallback : title;
}
