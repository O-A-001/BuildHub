// Хонандаи манбаи backend барои тестҳои қарордоди Phase 12 (интегратсияҳо).
//
// Ҳамаи таҳлилгарҳо RE-EXPORT мешаванд — нусхаи нав сохта НАМЕШАВАД:
//   * умумиҳо (`declaredPaths`, `actionSegments`, `interfaceKeys`,
//     `modelSerializerFields`, `serializerFields`, `textChoices`,
//     `tsConstArray`, `normalizeNewlines`, `readSource`) — аз
//     `construction/__tests__/backendSource.ts`;
//   * `pythonTuple`, `routerPrefixes`, `urlPatternPaths` — аз
//     `finance/__tests__/backendSource.ts`;
//   * `pythonClassConstants`/`pythonClassConstantMap` — аз
//     `executive/__tests__/backendSource.ts`;
//   * `withoutPythonComments` — аз `saas/__tests__/backendSource.ts`.
//
// `normalizeNewlines` маҳз аз мавҷи қаблӣ гирифта мешавад (`readSource` худаш
// онро истифода мебарад): нусхаи дуюми он дар Windows/POSIX ду натиҷаи
// гуногун медод ва ҳамон як лангари чандсатра дар як мошин сабз, дар дигар
// сурх мешуд.
//
// Ин ҷо ТАНҲО роҳҳои app-и `integrations` ва ЯК ёвари ХУДИ ин домен мемонанд.

import { join } from "node:path";

import { REPO_ROOT, readSource } from "../../construction/__tests__/backendSource";

export {
  actionSegments,
  declaredPaths,
  interfaceKeys,
  modelSerializerFields,
  normalizeNewlines,
  readSource,
  serializerFields,
  textChoices,
  tsConstArray,
  typeAliasKeys,
} from "../../construction/__tests__/backendSource";

export {
  pythonEnumValues,
  pythonTuple,
  routerPrefixes,
  urlPatternPaths,
} from "../../finance/__tests__/backendSource";

export {
  pythonClassConstantMap,
  pythonClassConstants,
  pythonCodeValues,
  pythonModuleConstants,
} from "../../executive/__tests__/backendSource";

export { withoutPythonComments } from "../../saas/__tests__/backendSource";

// --- решаҳои манбаъ ---------------------------------------------------------
// Фарқ аз Phase 11: ин ҷо ЯК апп ҳаст ва ҳамаи роҳҳо аз ҳамон як `urls.py`
// мебароянд. `COMMON_API` танҳо барои реестри кодҳои хато лозим аст.

export const INTEGRATIONS_APP = join(REPO_ROOT, "backend", "apps", "integrations");
export const COMMON_API = join(REPO_ROOT, "backend", "apps", "common", "api");

export const TYPES_SRC = join(
  REPO_ROOT,
  "frontend",
  "packages",
  "types",
  "src",
  "integrations"
);
export const CLIENT_SRC = join(
  REPO_ROOT,
  "frontend",
  "packages",
  "api-client",
  "src",
  "integrations"
);

export function backendFile(name: string): string {
  return readSource(join(INTEGRATIONS_APP, name));
}

export function commonApiFile(name: string): string {
  return readSource(join(COMMON_API, name));
}

export function typesFile(name: string): string {
  return readSource(join(TYPES_SRC, name));
}

export function clientFile(name: string): string {
  return readSource(join(CLIENT_SRC, name));
}

// =============================================================================
// Ёвари ХУДИ ин домен
// =============================================================================

/**
 * Кодҳои рӯйдоди як `apps/<app>/events.py`.
 *
 * *** ЧАРО ИН ЛОЗИМ АСТ ВА ЧАРО МАҲЗ ҲАМИН ТАВР ***
 * Каталоги 136 рӯйдод дар `event_catalog.py` ҲЕҶ ГОҲ дастӣ навишта намешавад:
 * он ҳамаи `EVENTS`-и якдаҳяки апп-ро import мекунад. Яъне ягона роҳи
 * санҷиши «оё luғати i18n ҳамаи рӯйдодҳоро дорад?» хондани ҳамон файлҳост.
 *
 * Ду сатр ҳамеша партофта мешаванд:
 *   * `"buildhub.events"` — номи logger;
 *   * `"<app>.event"`/`"inventory.event"` — навъи «лифофа»-и Channels
 *     (`EVENT_TYPE`), ки рӯйдоди домен НЕСТ ва ба каталог намеафтад.
 *
 * Филтр ба ШАКЛ такя мекунад, на ба рӯйхати сафеди дастӣ: рӯйдоди нави домен
 * бояд худкор пайдо шавад, вагарна тест ҳамон камбудиеро мепӯшонд, ки барои он
 * навишта шудааст.
 */
export function eventCodesOf(app: string): string[] {
  const source = readSource(join(REPO_ROOT, "backend", "apps", app, "events.py"));
  const codes = new Set<string>();
  for (const match of source.matchAll(/"([a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+)"/g)) {
    const code = match[1] ?? "";
    if (code === "buildhub.events" || code.endsWith(".event")) continue;
    codes.add(code);
  }
  return [...codes].sort();
}

/**
 * Собитҳои САТРИИ як синфи оддии Python, бо тартиби эълон.
 *
 * *** ЧАРО `pythonClassConstantMap`-и `executive` НАМЕОЯД ***
 * Он regex-и `NAME: Final = "value"`-ро талаб мекунад. `ssrf.ForbidReason`
 * бошад бе аннотатсия навишта шудааст (`URL_EMPTY = "url_empty"`) — ва ин
 * қасдан аст: он луғати сода аст, на реестри типдор. Ҳамон таҳлилгар барои он
 * массиви ХОЛӢ бармегардонд, яъне тест сабз мемонд ва рӯйхати сабабҳо метавонист
 * бесадо аз ҳам ҷудо шавад — маҳз он чизе, ки ин тест бояд бигирад.
 *
 * Ин ҷо ҲАР ДУ шакл қабул мешавад ва тартиби эълон нигоҳ дошта мешавад.
 */
export function pythonClassStringConstants(source: string, className: string): string[] {
  const anchor = source.indexOf(`\nclass ${className}:`);
  if (anchor === -1) throw new Error(`Синфи «${className}» дар манбаи Python ёфт нашуд.`);
  const next = source.indexOf("\nclass ", anchor + 1);
  const body = source.slice(anchor, next === -1 ? source.length : next);
  return Array.from(
    body.matchAll(/^\s{4}[A-Z][A-Z_0-9]*(?:\s*:\s*Final)?\s*=\s*"([^"]*)"/gm)
  ).map((match) => match[1] ?? "");
}

/**
 * Аппҳои манбаи каталог — АЙНАН ҳамон рӯйхат ва тартиб, ки
 * `event_catalog._SOURCES` дорад.
 *
 * Ин ЯГОНА ҷои дастии тест аст ва қасдан: агар он аз худи Python сохта мешуд,
 * тест ҳамеша сабз мемонд ва аппи фаромӯшшударо ҳеҷ гоҳ намедид.
 */
export const EVENT_SOURCE_APPS = [
  "construction",
  "procurement",
  "warehouse",
  "equipment",
  "finance",
  "workforce",
  "portal",
  "executive",
  "properties",
  "crm",
  "reservations",
  // Phase 13 — `apps/documents/events.py` (се рӯйдоди делегатсияи тасдиқ).
  // Он ба `_SOURCES` ОХИРИН илова шудааст ва префикси он `approval.` мебошад,
  // на `documents.` — ниг. эзоҳи `WEBHOOK_EVENT_CODES`.
  "documents",
  // Phase 14 — `apps/notifications/events.py` (чор рӯйдоди маркази иртибот).
  // Префиксҳои он `message.` ва `automation.` мебошанд, на `notifications.`.
  "notifications",
] as const;
