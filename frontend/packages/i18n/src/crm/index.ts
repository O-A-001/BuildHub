// Ҷамъбасти луғати CRM.
//
// Ҳар namespace ФАЙЛИ ҶУДОГОНА дорад, то якчанд agent ҳамзамон дар як working
// tree кор карда тавонанд ва дар як файл бархӯрд накунанд. Ин ҷо ҳамаи онҳо ба
// СЕ луғати ҲАМВОР ҷамъ карда мешаванд — ҳамон шакле, ки `translate()`-и пакет
// интизор аст.
//
// *** БАРХӮРДИ КАЛИД ХОМӮШОНА НАМЕГУЗАРАД ***
// Агар як калид дар ду namespace вохӯрад, ҷамъбаст `Error` мепартояд. Сабаб:
// бо `Object.assign`/spread-и оддӣ namespace-и охирин намуди аввалро хомӯшона
// мепӯшонд ва як домен матни домени дигарро «медуздид» — камбудие, ки танҳо
// ҳангоми дидани матни бегона дар экран маълум мешуд. Партофтани хато ҳангоми
// бор шудани модул ин ҳолатро дарҳол ва бо номи ҲАРДУ namespace ошкор мекунад.
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`): вагарна ҳалқаи даврии модулҳо пайдо мешуд ва `crmMessages`
// ҳангоми бор шудани `../index` ҳанӯз тайёр набуд.

import type { Locale } from "../index";
import type { CrmNamespace, CrmNamespaceEntry } from "./types";

import { activities } from "./activities";
import { analytics } from "./analytics";
import { common } from "./common";
import { contacts } from "./contacts";
import { dashboard } from "./dashboard";
import { dictionaries } from "./dictionaries";
import { errors } from "./errors";
import { files } from "./files";
import { imports } from "./imports";
import { leads } from "./leads";
import { matching } from "./matching";
import { navigation } from "./navigation";
import { opportunities } from "./opportunities";
import { permissions } from "./permissions";
import { pipeline } from "./pipeline";
import { reservations } from "./reservations";
import { settings } from "./settings";
import { showings } from "./showings";
import { timeline } from "./timeline";
import { validation } from "./validation";

export type { CrmNamespace, CrmNamespaceEntry } from "./types";

export {
  activities,
  analytics,
  common,
  contacts,
  dashboard,
  dictionaries,
  errors,
  files,
  imports,
  leads,
  matching,
  navigation,
  opportunities,
  permissions,
  pipeline,
  reservations,
  settings,
  showings,
  timeline,
  validation,
};

/**
 * Ҳамаи namespace-ҳои CRM бо ном.
 *
 * Тартиб муайян аст (аввал namespace-ҳои муштарак, баъд доменҳо бо алифбо), то
 * паёми хатои бархӯрд ҳамеша якхела бошад ва тестҳо детерминистӣ монанд.
 */
export const crmNamespaces: readonly CrmNamespaceEntry[] = [
  ["common", common],
  ["navigation", navigation],
  ["errors", errors],
  ["validation", validation],
  ["permissions", permissions],
  ["timeline", timeline],
  ["files", files],
  ["dictionaries", dictionaries],
  ["activities", activities],
  ["analytics", analytics],
  ["contacts", contacts],
  ["dashboard", dashboard],
  ["imports", imports],
  ["leads", leads],
  ["matching", matching],
  ["opportunities", opportunities],
  ["pipeline", pipeline],
  ["reservations", reservations],
  ["settings", settings],
  ["showings", showings],
];

/**
 * Namespace-ҳоро барои ЯК забон ба як луғати ҳамвор ҷамъ мекунад.
 *
 * Ҳангоми вохӯрдани калиди такрорӣ `Error` мепартояд ва номи ҲАРДУ namespace-ро
 * нишон медиҳад — вагарна ёфтани сарчашмаи бархӯрд дар 20 файл душвор мебуд.
 *
 * Функсия содир мешавад, то тест бархӯрдро бо намунаҳои сунъӣ санҷида тавонад
 * (бо худи `crmNamespaces` онро санҷидан мумкин нест: он ҳамеша тоза аст).
 */
export function mergeCrmNamespaces(
  entries: readonly CrmNamespaceEntry[],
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

/**
 * Луғати ҳамвори CRM барои ҳар се забон.
 *
 * Объект бо се калиди ошкоро сохта мешавад, на бо `reduce`: ҳамин тавр TypeScript
 * худаш пурра будани `Record<Locale, ...>`-ро месанҷад ва ҳеҷ `as` лозим нест.
 */
export const crmMessages: Record<Locale, Record<string, string>> = {
  tg: mergeCrmNamespaces(crmNamespaces, "tg"),
  ru: mergeCrmNamespaces(crmNamespaces, "ru"),
  en: mergeCrmNamespaces(crmNamespaces, "en"),
};

/**
 * Матни хатои CRM аз рӯи `code`-и backend.
 *
 * Ҷустуҷӯ дар `crm.errors.<code>` меравад. Агар код номаълум бошад, аввал
 * `fallback`-и додашуда (масалан `message`-и backend), баъд `crm.errors.unknown`
 * истифода мешавад — то корбар ҳеҷ гоҳ коди хоми `note_not_current`-ро набинад.
 */
export function crmErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    crmMessages[locale][`crm.errors.${code}`] ??
    fallback ??
    crmMessages[locale]["crm.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Номи навъи рӯйдоди timeline (`event_type`-и backend).
 *
 * Агар навъ номаълум бошад (backend навъи навро илова кард), матни умумии
 * «рӯйдоди номаълум» бармегардад — на калиди хом.
 */
export function crmTimelineEventLabel(locale: Locale, eventType: string): string {
  return (
    crmMessages[locale][`crm.timeline.event.${eventType}`] ??
    crmMessages[locale]["crm.timeline.unknownEvent"] ??
    eventType
  );
}
