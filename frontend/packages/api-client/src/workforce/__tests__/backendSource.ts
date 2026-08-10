// Хонандаи манбаи backend барои тестҳои қарордоди Phase 8 (workforce).
//
// Ҳамаи таҳлилгарҳо аз тестҳои қаблӣ reuse мешаванд:
//   * умумиҳо — аз `construction/__tests__/backendSource.ts`;
//   * `routerPrefixes`/`pythonEnumValues`/`pythonTuple`/`urlPatternPaths` —
//     аз `finance/__tests__/backendSource.ts` (маҳз барои услуби Phase 7/8
//     навишта шудаанд).
// Ин ҷо танҳо роҳҳои workforce ва як таҳлилгари ИЛОВАГӢ мемонад:
// `pythonSet` — собити `NAME = {"a", "b"}`-и сатҳи модул
// (`CORRECTABLE_FIELDS`-и services_attendance).

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { REPO_ROOT } from "../../construction/__tests__/backendSource";

export {
  actionSegments,
  declaredPaths,
  interfaceKeys,
  modelSerializerFields,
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

export const WORKFORCE_APP = join(REPO_ROOT, "backend", "apps", "workforce");
export const COMMON_API = join(REPO_ROOT, "backend", "apps", "common", "api");
export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "workforce");
export const CLIENT_SRC = join(REPO_ROOT, "frontend", "packages", "api-client", "src", "workforce");

export function backendFile(name: string): string {
  return readFileSync(join(WORKFORCE_APP, name), "utf8");
}

export function commonApiFile(name: string): string {
  return readFileSync(join(COMMON_API, name), "utf8");
}

export function typesFile(name: string): string {
  return readFileSync(join(TYPES_SRC, name), "utf8");
}

export function clientFile(name: string): string {
  return readFileSync(join(CLIENT_SRC, name), "utf8");
}

/**
 * Мазмуни собити сатҳи модул `NAME = {"a", "b", …}` (set-и Python).
 *
 * `pythonTuple` танҳо қавс мехонад; `CORRECTABLE_FIELDS` бошад маҳз set аст
 * — қоидаи бизнес (кадом майдонҳо ислоҳшавандаанд) ҳамон қадар қатъист.
 */
export function pythonSet(source: string, name: string): string[] {
  const header = new RegExp(`^${name}(?::[^=]+)?\\s*=\\s*\\{`, "m").exec(source);
  if (header === null) throw new Error(`Собити «${name}» дар манбаи Python ёфт нашуд.`);
  const open = source.indexOf("{", header.index);
  const close = source.indexOf("}", open);
  return Array.from(source.slice(open + 1, close).matchAll(/"([^"]*)"/g)).map(
    (match) => match[1] ?? ""
  );
}
