// Хонандаи манбаи backend барои тестҳои қарордоди Phase 7 (finance).
//
// Ҳамаи таҳлилгарҳои умумӣ аз `construction/__tests__/backendSource.ts`
// меоянд — онҳо аз роҳ вобаста нестанд ва танҳо САТР қабул мекунанд. Ин ҷо
// танҳо роҳҳо ва се таҳлилгари ИЛОВАГӢ мемонанд, ки маҳз ба сабки Phase 7
// лозиманд:
//
//   `routerPrefixes`   — `apps/finance/urls.py` префиксҳоро бо raw-string
//                        сабт мекунад (`router.register(r"settings", …)`),
//                        ки regex-и construction онро намедид;
//   `pythonEnumValues` — блоки `Enum`-и `errors.py`, ки `TextChoices` НЕСТ
//                        (`CODE = "value"` дар бадани як синф);
//   `pythonTuple`      — собитҳои сатҳи модул аз навъи
//                        `NAME: tuple[str, ...] = ("a", "b")` (`MATCH_FLAGS`,
//                        `ALERT_CODES`, `LIVE_CONTRACT_STATUSES` ва ғ.).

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

export const FINANCE_APP = join(REPO_ROOT, "backend", "apps", "finance");
export const COMMON_API = join(REPO_ROOT, "backend", "apps", "common", "api");
export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "finance");
export const CLIENT_SRC = join(REPO_ROOT, "frontend", "packages", "api-client", "src", "finance");

export function backendFile(name: string): string {
  return readFileSync(join(FINANCE_APP, name), "utf8");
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

/** Префиксҳои `router.register("…")` ё `router.register(r"…")`. */
export function routerPrefixes(urls: string): string[] {
  return Array.from(urls.matchAll(/router\.register\(\s*r?"([a-z0-9-]+)"/g)).map(
    (match) => match[1] ?? ""
  );
}

/**
 * Қиматҳои як блоки `NAME = "value"` дар дохили як синфи оддии `Enum`.
 *
 * `textChoices` барои ин кор намеояд: `ErrorCode` синфи `TextChoices`-и
 * Django нест ва блоки Phase 7 бо шарҳи `# --- Phase 7` ҷудо мешавад, на бо
 * синфи худ. Аз ин рӯ буриш аз рӯи ду ЛАНГАРи матнӣ меравад.
 */
export function pythonEnumValues(source: string, startAnchor: string, endAnchor: string): string[] {
  const start = source.indexOf(startAnchor);
  if (start === -1) throw new Error(`Лангари «${startAnchor}» дар манбаи Python ёфт нашуд.`);
  const end = source.indexOf(endAnchor, start);
  if (end === -1) throw new Error(`Лангари «${endAnchor}» дар манбаи Python ёфт нашуд.`);
  return Array.from(
    source.slice(start, end).matchAll(/^\s{4}[A-Z][A-Z_0-9]*\s*=\s*"([a-z_0-9]+)"/gm)
  ).map((match) => match[1] ?? "");
}

/**
 * Мазмуни собити сатҳи модул `NAME: tuple[str, ...] = ("a", "b", …)` ё
 * `NAME = ("a", "b")`.
 *
 * Шакли `(A.B, C.D)` -и истинодӣ (масалан `LEDGER_STATUSES`) сатр надорад ва
 * қасдан ХОЛӢ бармегардад — барои чунин собитҳо `textChoices`-и худи enum
 * истифода шавад.
 */
export function pythonTuple(source: string, name: string): string[] {
  const header = new RegExp(`^${name}(?::[^=]+)?\\s*=\\s*\\(`, "m").exec(source);
  if (header === null) throw new Error(`Собити «${name}» дар манбаи Python ёфт нашуд.`);
  const open = source.indexOf("(", header.index);
  const close = source.indexOf(")", open);
  return Array.from(source.slice(open + 1, close).matchAll(/"([^"]*)"/g)).map(
    (match) => match[1] ?? ""
  );
}

/** Калидҳои `path("…")`-и як рӯйхати `*_URLPATTERNS`. */
export function urlPatternPaths(source: string, constantName: string): string[] {
  const anchor = source.indexOf(`${constantName} = [`);
  if (anchor === -1) throw new Error(`Рӯйхати «${constantName}» ёфт нашуд.`);
  const block = source.slice(anchor);
  const close = block.indexOf("\n]");
  return Array.from(block.slice(0, close).matchAll(/path\(\s*\n?\s*"([^"]*)"/g)).map(
    (match) => match[1] ?? ""
  );
}
