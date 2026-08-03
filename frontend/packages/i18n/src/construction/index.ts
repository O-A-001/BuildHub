// Ҷамъбасти луғати модули сохтмон (Phase 5).
//
// Ҳар namespace ФАЙЛИ ҶУДОГОНА дорад, то якчанд agent ҳамзамон дар як working
// tree кор карда тавонанд ва дар як файл бархӯрд накунанд. Ин ҷо ҳамаи онҳо ба
// СЕ луғати ҲАМВОР ҷамъ карда мешаванд — ҳамон шакле, ки `translate()`-и пакет
// интизор аст. Ҳамон нақшаи `crm/index.ts`.
//
// *** БАРХӮРДИ КАЛИД ХОМӮШОНА НАМЕГУЗАРАД ***
// Агар як калид дар ду namespace вохӯрад, ҷамъбаст `Error` мепартояд. Бо
// `Object.assign`/spread-и оддӣ namespace-и охирин намуди аввалро хомӯшона
// мепӯшонд ва як бахш матни бахши дигарро «медуздид» — камбудие, ки танҳо
// ҳангоми дидани матни бегона дар экран маълум мешуд.
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`): вагарна ҳалқаи даврии модулҳо пайдо мешуд ва
// `constructionMessages` ҳангоми бор шудани `../index` ҳанӯз тайёр набуд.

import type { Locale } from "../index";
import type { ConstructionNamespace, ConstructionNamespaceEntry } from "./types";

import { analytics } from "./analytics";
import { approval } from "./approval";
import { audit } from "./audit";
import { common } from "./common";
import { dailyReports } from "./dailyReports";
import { defects } from "./defects";
import { documents } from "./documents";
import { errors } from "./errors";
import { inspections } from "./inspections";
import { pickers } from "./pickers";
import { progress } from "./progress";
import { schedule } from "./schedule";
import { status } from "./status";
import { tasks } from "./tasks";
import { timeline } from "./timeline";
import { validation } from "./validation";
import { wbs } from "./wbs";

export type { ConstructionNamespace, ConstructionNamespaceEntry } from "./types";

export {
  analytics,
  approval,
  audit,
  common,
  dailyReports,
  defects,
  documents,
  errors,
  inspections,
  pickers,
  progress,
  schedule,
  status,
  tasks,
  timeline,
  validation,
  wbs,
};

/**
 * Ҳамаи namespace-ҳои модули сохтмон бо ном.
 *
 * Тартиб муайян аст (аввал namespace-ҳои муштарак, баъд бахшҳо бо тартиби
 * Phase 5.1 → 5.8, дар охир таҳлил), то паёми хатои бархӯрд ҳамеша якхела
 * бошад ва тестҳо детерминистӣ монанд.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * Дар CRM ҳар namespace маҳз як префикси ҳамном дошт. Ин ҷо ин қоида кор
 * намекунад: `status` ҳамаи гурӯҳҳои enum-ро дар шакли ҲАМВОР
 * (`construction.taskStatus.*`, `construction.role.*` ...) дорад, зеро
 * компонентҳои муштарак маҳз ҳамин шаклро месозанд; `pickers` бошад се
 * префикси хурди як қабатро (`evidence`, `assignee`, `location`) ҷамъ мекунад.
 * Соҳибии префиксҳо дар `__tests__/parity.test.ts` (`NAMESPACE_PREFIXES`) сабт
 * шудааст ва он ҷо санҷида мешавад.
 */
export const constructionNamespaces: readonly ConstructionNamespaceEntry[] = [
  ["common", common],
  ["status", status],
  ["errors", errors],
  ["validation", validation],
  ["timeline", timeline],
  ["approval", approval],
  ["audit", audit],
  ["pickers", pickers],
  ["wbs", wbs],
  ["schedule", schedule],
  ["tasks", tasks],
  ["dailyReports", dailyReports],
  ["progress", progress],
  ["inspections", inspections],
  ["defects", defects],
  ["documents", documents],
  ["analytics", analytics],
];

/**
 * Namespace-ҳоро барои ЯК забон ба як луғати ҳамвор ҷамъ мекунад.
 *
 * Ҳангоми вохӯрдани калиди такрорӣ `Error` мепартояд ва номи ҲАРДУ namespace-ро
 * нишон медиҳад — вагарна ёфтани сарчашмаи бархӯрд дар 17 файл душвор мебуд.
 *
 * Функсия содир мешавад, то тест бархӯрдро бо намунаҳои сунъӣ санҷида тавонад
 * (бо худи `constructionNamespaces` онро санҷидан мумкин нест: он ҳамеша тоза
 * аст).
 */
export function mergeConstructionNamespaces(
  entries: readonly ConstructionNamespaceEntry[],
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
 * Луғати ҳамвори модули сохтмон барои ҳар се забон.
 *
 * Объект бо се калиди ошкоро сохта мешавад, на бо `reduce`: ҳамин тавр TypeScript
 * худаш пурра будани `Record<Locale, ...>`-ро месанҷад ва ҳеҷ `as` лозим нест.
 */
export const constructionMessages: Record<Locale, Record<string, string>> = {
  tg: mergeConstructionNamespaces(constructionNamespaces, "tg"),
  ru: mergeConstructionNamespaces(constructionNamespaces, "ru"),
  en: mergeConstructionNamespaces(constructionNamespaces, "en"),
};

/**
 * Матни хатои модули сохтмон аз рӯи `code`-и backend.
 *
 * Ҷустуҷӯ дар `construction.errors.<code>` меравад. Агар код номаълум бошад,
 * аввал `fallback`-и додашуда (масалан `message`-и backend), баъд
 * `construction.errors.unknown` истифода мешавад — то корбар ҳеҷ гоҳ коди хоми
 * `wbs_cycle_detected`-ро набинад.
 */
export function constructionErrorMessage(
  locale: Locale,
  code: string,
  fallback?: string
): string {
  return (
    constructionMessages[locale][`construction.errors.${code}`] ??
    fallback ??
    constructionMessages[locale]["construction.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Матни рамзи enum аз рӯи гурӯҳи он.
 *
 * `group` номи гурӯҳ дар `status.ts` аст (`taskStatus`, `defectSeverity`,
 * `documentType` ...), `code` — маҳз ҳамон сатре, ки backend фиристод. Калид
 * ҳамвор аст: `construction.<group>.<code>` — ҳамон шакле, ки
 * `ConstructionStatusBadge` ва дигар компонентҳои муштарак месозанд.
 *
 * *** ЧАРО БА ХУДИ РАМЗ БАРМЕГАРДАД ***
 * Рӯйхати ҳолатҳо дар backend аст ва метавонад қимати НАВ гирад. Агар ин ҷо
 * сатри холӣ ё калиди хом (`construction.taskStatus.foo`) бармегашт,
 * корбар ҷадвали бемаъно медид. Худи рамз камаш ҳақиқат аст — ҳамон қоидаи
 * `enumLabel`-и пакети асосӣ.
 *
 * Сатри холӣ ҳамчун холӣ бармегардад: майдони ихтиёрии холӣ набояд ба «—»-и
 * сунъӣ табдил ёбад, инро худи компонент ҳал мекунад.
 */
export function constructionStatusLabel(
  locale: Locale,
  group: string,
  code: string
): string {
  if (code === "") return "";
  return constructionMessages[locale][`construction.${group}.${code}`] ?? code;
}
