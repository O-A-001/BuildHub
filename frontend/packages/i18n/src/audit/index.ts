// Ҷамъбасти луғати ЖУРНАЛИ АУДИТ ва ёвари ТАМҒАи амал.
//
// *** ЧАРО ЁВАРИ ҶУДОГОНА, НА `translate()` ***
//
// `translate(locale, key)` дар `../index` ҳангоми набудани калид ХУДИ КАЛИДРО
// бармегардонад (`?? key`). Барои домени аудит ин дом аст, на қулайӣ: коди
// нави `zzz_widget.exploded` ба ҷои матни хоми `zzz_widget.exploded` сатри
// `audit.action.zzz_widget.exploded`-ро ба экран мебаровард — яъне натиҷа аз
// ҳолати ТО ин кор БАДТАР мешуд. Реестри backend 533 коди маълум дорад, вале
// 56 ҷои код феълро дар вақти ИҶРО аз `status`/`decision` месозад, пас коди
// ношинос ҳолати МУНТАЗИР аст, на истисно.
//
// Аз ин рӯ `auditActionLabel` fallback-и ХУДРО дорад ва ҲЕҶ ГОҲ калид
// намебарорад.

import type { Locale } from "../index";
import type { AuditNamespace, AuditNamespaceEntry } from "./types";

import { auditActionPhrases } from "./actions";
import { auditModules } from "./modules";
import { auditObjects } from "./objects";
import { auditVerbs } from "./verbs";

export type { AuditNamespace, AuditNamespaceEntry } from "./types";

export { auditActionPhrases, auditModules, auditObjects, auditVerbs };

/**
 * Ҳамаи namespace-ҳои домен бо ном.
 *
 * Тартиб маънодор аст: аввал ибораҳои пурра (қабати 1), баъд ду ҷузъи fallback
 * (қабати 2) ва дар охир номи гурӯҳҳои интихобкунанда.
 */
export const auditNamespaces: readonly AuditNamespaceEntry[] = [
  ["actions", auditActionPhrases],
  ["objects", auditObjects],
  ["verbs", auditVerbs],
  ["modules", auditModules],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди такрорӣ
 * `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 *
 * Ҳамон нақшаи `mergeIntegrationsNamespaces` — бархӯрди калид хомӯшона
 * намегузарад.
 */
export function mergeAuditNamespaces(
  entries: readonly AuditNamespaceEntry[],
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

/** Луғати ҳамвори домен барои ҳар се забон. */
export const auditMessages: Record<Locale, Record<string, string>> = {
  tg: mergeAuditNamespaces(auditNamespaces, "tg"),
  ru: mergeAuditNamespaces(auditNamespaces, "ru"),
  en: mergeAuditNamespaces(auditNamespaces, "en"),
};

/**
 * `"integration.webhook.create"` -> `["integration.webhook", "create"]`.
 *
 * Порчаи ОХИРИН феъл аст, на якум: 15 коди сепорча (`integration.*`,
 * `public_site.inquiry.created`, `documents.approval_delegation.created`)
 * объекти дупорчагӣ доранд. Ин дақиқан ҳамон қоидаи
 * `apps/audit/actions.py::split_action` аст — ду тарафи сарҳад бояд як хел
 * ҳисоб кунанд, вагарна калидҳо мувофиқат намекарданд.
 *
 * Коди бе нуқта феъл НАДОРАД — ҷузъи дуюм сатри холӣ мешавад.
 */
export function splitAuditAction(code: string): [object: string, verb: string] {
  const index = code.lastIndexOf(".");
  if (index === -1) return [code, ""];
  return [code.slice(0, index), code.slice(index + 1)];
}

/**
 * Порчаи кодро ба матни хондашаванда табдил медиҳад — ОХИРИН чораи fallback.
 *
 * `"zzz_widget"` -> `"Zzz widget"`. Ин тарҷума нест ва наметавонад бошад: код
 * тамоман нав аст ва ҳеҷ луғат онро надорад. Вале «Zzz widget exploded» аз
 * `zzz_widget.exploded` хондатар аст ва аз калиди `audit.action.…` беандоза
 * беҳтар.
 */
function humanize(segment: string): string {
  const words = segment.replace(/[._]+/g, " ").trim();
  if (words === "") return segment;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * ТАМҒАи амали аудит — СЕ қабат, ҳеҷ гоҳ калиди хом.
 *
 * 1. ибораи ПУРРА (`audit.action.<code>`) — «Тамос сохта шуд». 110 коди
 *    сертакрор, ки 92%-и сатрҳои пойгоҳи зиндаро мепӯшонанд;
 * 2. таркиби «объект + феъл» — «Тамос: сохтан». Формулаи БЕТАРАФ (исми
 *    феълӣ) қасдан: дар русӣ ҷамъоварии содда ҷинс мехоҳад («Задача
 *    **создана**» вале «Документ **создан**») ва луғати феълҳо ҷинси объектро
 *    намедонад. «Документ: создание» ҳамеша дуруст аст. Агар танҳо ЯК ҷузъ
 *    маълум бошад, ҷузъи дигар инсонӣ карда мешавад — сатр ҳамоно хонда
 *    мешавад;
 * 3. шакли инсонии ХУДИ код — «Zzz widget exploded».
 *
 * Қимати ФИЛТР ҳеҷ гоҳ аз ин ҷо намегузарад: интихобкунанда `value`-и
 * КАНОНИКӢ мефиристад ва танҳо матни намоиш тарҷума мешавад.
 */
export function auditActionLabel(locale: Locale, code: string): string {
  if (code === "") return "";
  const dictionary = auditMessages[locale];

  const phrase = dictionary[`audit.action.${code}`];
  if (phrase !== undefined) return phrase;

  const [object, verb] = splitAuditAction(code);
  const objectLabel = dictionary[`audit.object.${object}`];
  const verbLabel = verb === "" ? undefined : dictionary[`audit.verb.${verb}`];

  // Қабати 3: ҳеҷ ҷузъ маълум нест — коди пурра инсонӣ карда мешавад.
  if (objectLabel === undefined && verbLabel === undefined) return humanize(code);

  if (verb === "") return objectLabel ?? humanize(object);
  return `${objectLabel ?? humanize(object)}: ${verbLabel ?? verb.replace(/[._]+/g, " ")}`;
}

/**
 * Номи гурӯҳи интихобкунанда (`<optgroup>`).
 *
 * Модули ношинос низ матн мегирад: рӯйхати модулҳо дар backend аст ва
 * иловашавии домени нав набояд сарлавҳаи холӣ диҳад.
 */
export function auditModuleName(locale: Locale, module: string): string {
  return auditMessages[locale][`audit.module.${module}`] ?? humanize(module);
}
