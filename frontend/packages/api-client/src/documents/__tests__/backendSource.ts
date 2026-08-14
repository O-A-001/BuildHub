// Хонандаи манбаи backend барои тестҳои қарордоди Phase 13 (маркази ҳуҷҷат).
//
// Ҳамаи таҳлилгарҳо RE-EXPORT мешаванд — нусхаи нав сохта НАМЕШАВАД:
//   * умумиҳо (`declaredPaths`, `interfaceKeys`, `modelSerializerFields`,
//     `serializerFields`, `tsConstArray`, `normalizeNewlines`, `readSource`) —
//     аз `construction/__tests__/backendSource.ts`;
//   * `pythonTuple`, `urlPatternPaths` — аз `finance/__tests__/backendSource.ts`;
//   * `pythonClassConstants` — аз `executive/__tests__/backendSource.ts`;
//   * `withoutPythonComments` — аз `saas/__tests__/backendSource.ts`.
//
// `normalizeNewlines` МАҲЗ аз `construction` гирифта мешавад (`readSource`
// худаш онро истифода мебарад): нусхаи дуюми он дар Windows ва POSIX ду
// натиҷаи гуногун медод ва ҳамон як лангари чандсатра дар як мошин сабз, дар
// дигар СУРХ мешуд. Ин камбудии ВОҚЕИИ CI буд, на эҳтиёти назариявӣ.
//
// Ин ҷо ТАНҲО роҳҳои app-и `documents` ва ду ёвари ХУДИ ин домен мемонанд.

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

export { pythonTuple, urlPatternPaths } from "../../finance/__tests__/backendSource";

export { pythonClassConstants } from "../../executive/__tests__/backendSource";

export { withoutPythonComments } from "../../saas/__tests__/backendSource";

// --- решаҳои манбаъ ---------------------------------------------------------

export const DOCUMENTS_APP = join(REPO_ROOT, "backend", "apps", "documents");
export const COMMON_API = join(REPO_ROOT, "backend", "apps", "common", "api");
export const PERMISSIONS_APP = join(REPO_ROOT, "backend", "apps", "permissions");

export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "documents");
export const CLIENT_SRC = join(
  REPO_ROOT,
  "frontend",
  "packages",
  "api-client",
  "src",
  "documents"
);

export function backendFile(name: string): string {
  return readSource(join(DOCUMENTS_APP, name));
}

export function commonApiFile(name: string): string {
  return readSource(join(COMMON_API, name));
}

export function permissionsFile(name: string): string {
  return readSource(join(PERMISSIONS_APP, name));
}

export function typesFile(name: string): string {
  return readSource(join(TYPES_SRC, name));
}

export function clientFile(name: string): string {
  return readSource(join(CLIENT_SRC, name));
}

// =============================================================================
// Ёварони ХУДИ ин домен
// =============================================================================

/**
 * Кодҳои ҳамаи навъҳои реестр — аргументи АВВАЛи ҳар даъвати `_kind("…", …)`
 * дар `apps/documents/registry.py`.
 *
 * *** ЧАРО МАҲЗ ҲАМИН ШАКЛ ***
 * Реестр 25 маротиба `_kind("<code>", …)` даъват мекунад ва коди навъ ҳамеша
 * аргументи ЯКУМи позитсионӣ мебошад — ин қарордоди ошкори худи файл аст
 * (`label_key` аз рӯи ҳамон код сохта мешавад). Хондани `DOCUMENT_KINDS` бо
 * иҷрои Python имконнопазир аст: он ҳангоми import ҳамаи 25 моделро бор
 * мекунад ва CI-и frontend Django надорад.
 */
export function documentKindCodes(source: string): string[] {
  return Array.from(source.matchAll(/\n {4}_kind\(\s*"([a-z0-9_]+)"/g)).map(
    (match) => match[1] ?? ""
  );
}

/**
 * Модулҳои реестр бо тартиби АВВАЛИН пайдоиш — қимати `module=` -и ҳар навъ.
 *
 * Ҳамон коре, ки `registry.DOCUMENT_MODULES` бо `dict.fromkeys` мекунад:
 * тартиби эълон нигоҳ дошта мешавад ва такрор партофта мешавад.
 */
export function documentModules(source: string): string[] {
  const seen: string[] = [];
  for (const match of source.matchAll(/\n {8}module="([a-z_]+)",/g)) {
    const value = match[1] ?? "";
    if (!seen.includes(value)) seen.push(value);
  }
  return seen;
}

/**
 * Кодҳои реестри САБАД — `services_inbox`.
 *
 * ДУ манбаъ дорад ва ҳарду хонда мешаванд:
 *   * ҳафт навъи муҳаррики МАРКАЗӢ — `source_type="…"` дар
 *     `procurement/services_approvals.py::_pending_specs`;
 *   * ду навъи ДОМЕН — `code="…"` дар `_DOMAIN_KINDS`-и худи `services_inbox`.
 *
 * Иҷрои Python имконнопазир аст (`_pending_specs` моделҳои `finance`-ро import
 * мекунад), бинобар ин ҳар ду шакл ҳамчун МАТН хонда мешаванд.
 */
export function inboxKindCodes(servicesInbox: string, servicesApprovals: string): string[] {
  const engine = Array.from(
    servicesApprovals.matchAll(/\n\s+source_type="([a-z0-9_]+)",/g)
  ).map((match) => match[1] ?? "");
  const domain = Array.from(servicesInbox.matchAll(/\n\s+code="([a-z0-9_]+)",/g)).map(
    (match) => match[1] ?? ""
  );
  return [...engine, ...domain];
}

/**
 * Қиматҳои `NAME = "value"` -и як БЛОКи эълоншудаи `ErrorCode`.
 *
 * *** ЧАРО БЛОК, НА ТАМОМИ СИНФ ***
 * `ErrorCode` даҳҳо коди ҳамаи фазаҳоро дорад. Домени Phase 13 танҳо блоки
 * `# --- Phase 13: маркази ҳуҷҷат ва тасдиқ ---`-ро соҳибӣ мекунад, ва маҳз
 * ҳамон анкер марзи он аст. Бе анкер тест ҳамаи кодҳои лоиҳаро талаб мекард ва
 * ҳеҷ гоҳ сабз намешуд.
 *
 * *** ЧАРО ДУ МАРЗИ ПОЁНӢ, НА ЯК ***
 * Марзи ягонаи `\n\n\n` танҳо то РӮЗИ фазаи оянда кор мекард: блоки нав пас аз
 * ЯК сатри холӣ илова мешавад, на пас аз ду. Рӯзи пайдо шудани
 * `# --- Phase 14: маркази иртибот ---` таҳлилгар кодҳои ҳарду фазаро якҷоя
 * дод ва тести Phase 13 бе ҳеҷ тағйири худаш СУРХ шуд. Ин камбудии ВОҚЕӢ буд:
 * ҳар блок бояд то анкери БАЪДӢ хонда шавад, кадоме, ки пештар ояд.
 */
export function errorCodesAfter(source: string, anchor: string): string[] {
  const start = source.indexOf(anchor);
  if (start === -1) throw new Error(`Анкери «${anchor}» дар манбаи Python ёфт нашуд.`);
  const afterAnchor = start + anchor.length;
  const bounds = [source.indexOf("\n\n\n", start), source.indexOf("\n\n    # ---", afterAnchor)]
    .filter((index) => index !== -1)
    .sort((left, right) => left - right);
  const end = bounds[0] ?? -1;
  const block = source.slice(start, end === -1 ? source.length : end);
  return Array.from(block.matchAll(/^\s{4}[A-Z][A-Z_0-9]*\s*=\s*"([a-z_]+)"/gm)).map(
    (match) => match[1] ?? ""
  );
}
