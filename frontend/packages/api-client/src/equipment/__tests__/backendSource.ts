// Хонандаи манбаи backend барои тестҳои қарордоди Phase 6 (equipment).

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

export const EQUIPMENT_APP = join(REPO_ROOT, "backend", "apps", "equipment");
export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "equipment");
export const CLIENT_SRC = join(REPO_ROOT, "frontend", "packages", "api-client", "src", "equipment");

export function backendFile(name: string): string {
  return readFileSync(join(EQUIPMENT_APP, name), "utf8");
}

export function typesFile(name: string): string {
  return readFileSync(join(TYPES_SRC, name), "utf8");
}

export function clientFile(name: string): string {
  return readFileSync(join(CLIENT_SRC, name), "utf8");
}
