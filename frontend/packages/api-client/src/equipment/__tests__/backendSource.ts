// Хонандаи манбаи backend барои тестҳои қарордоди Phase 6 (equipment).

import { join } from "node:path";

import { REPO_ROOT, readSource } from "../../construction/__tests__/backendSource";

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
  return readSource(join(EQUIPMENT_APP, name));
}

export function typesFile(name: string): string {
  return readSource(join(TYPES_SRC, name));
}

export function clientFile(name: string): string {
  return readSource(join(CLIENT_SRC, name));
}
