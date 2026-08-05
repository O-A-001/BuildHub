// Хонандаи манбаи backend барои тестҳои қарордоди Phase 6 (procurement).
//
// Ҳамаи таҳлилгарҳо аз `construction/__tests__/backendSource.ts` истифода
// мешаванд — онҳо аз роҳ вобаста нестанд ва танҳо САТР қабул мекунанд.
// Ин ҷо танҳо роҳҳо ва як routerPrefixes-и таҳаммулпазир ба `r"…"` ҳаст:
// `apps/procurement/urls.py` префиксҳоро бо raw-string сабт мекунад
// (`router.register(r"settings", …)`), ки regex-и аслӣ онро намедид.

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

export const PROCUREMENT_APP = join(REPO_ROOT, "backend", "apps", "procurement");
export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "procurement");
export const CLIENT_SRC = join(
  REPO_ROOT,
  "frontend",
  "packages",
  "api-client",
  "src",
  "procurement"
);

export function backendFile(name: string): string {
  return readFileSync(join(PROCUREMENT_APP, name), "utf8");
}

export function typesFile(name: string): string {
  return readFileSync(join(TYPES_SRC, name), "utf8");
}

export function clientFile(name: string): string {
  return readFileSync(join(CLIENT_SRC, name), "utf8");
}

/** Префиксҳои `router.register("…")` ё `router.register(r"…")`. */
export function routerPrefixes(urls: string): string[] {
  return Array.from(urls.matchAll(/router\.register\(\s*r?"([a-z0-9-]+)"/g)).map(
    (match) => match[1] ?? ""
  );
}
