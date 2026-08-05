// Хонандаи манбаи backend барои тестҳои қарордоди Phase 6 (warehouse).
// Таҳлилгарҳо аз construction, роҳҳо аз ин ҷо (ниг. procurement/backendSource).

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

export { routerPrefixes } from "../../procurement/__tests__/backendSource";

export const WAREHOUSE_APP = join(REPO_ROOT, "backend", "apps", "warehouse");
export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "warehouse");
export const CLIENT_SRC = join(REPO_ROOT, "frontend", "packages", "api-client", "src", "warehouse");

export function backendFile(name: string): string {
  return readFileSync(join(WAREHOUSE_APP, name), "utf8");
}

export function typesFile(name: string): string {
  return readFileSync(join(TYPES_SRC, name), "utf8");
}

export function clientFile(name: string): string {
  return readFileSync(join(CLIENT_SRC, name), "utf8");
}
