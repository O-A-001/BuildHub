// Хонандаи манбаи backend барои тестҳои қарордоди Phase 9 (портали муштарӣ).
//
// Ҳамаи таҳлилгарҳо reuse мешаванд — нусхаи нав сохта НАМЕШАВАД:
//   * умумиҳо (`textChoices`, `declaredPaths`, `actionSegments`,
//     `serializerFields`, `modelSerializerFields`, `interfaceKeys`,
//     `tsConstArray`) — аз `construction/__tests__/backendSource.ts`;
//   * `routerPrefixes` (шакли raw-string) ва `pythonEnumValues` — аз
//     `finance/__tests__/backendSource.ts`.
//
// Ин ҷо ТАНҲО роҳҳои app-и `portal` мемонанд.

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

export { pythonEnumValues, routerPrefixes } from "../../finance/__tests__/backendSource";

export const PORTAL_APP = join(REPO_ROOT, "backend", "apps", "portal");
export const COMMON_API = join(REPO_ROOT, "backend", "apps", "common", "api");
export const TYPES_SRC = join(
  REPO_ROOT,
  "frontend",
  "packages",
  "types",
  "src",
  "customerPortal"
);

export function backendFile(name: string): string {
  return readFileSync(join(PORTAL_APP, name), "utf8");
}

export function commonApiFile(name: string): string {
  return readFileSync(join(COMMON_API, name), "utf8");
}

export function typesFile(name: string): string {
  return readFileSync(join(TYPES_SRC, name), "utf8");
}
