// Хонандаи манбаи backend барои тестҳои қарордоди Phase 10 (Маркази назорат).
//
// Ҳамаи таҳлилгарҳо reuse мешаванд — нусхаи нав сохта НАМЕШАВАД:
//   * умумиҳо (`textChoices`, `declaredPaths`, `actionSegments`,
//     `serializerFields`, `modelSerializerFields`, `interfaceKeys`,
//     `tsConstArray`, `typeAliasKeys`) — аз
//     `construction/__tests__/backendSource.ts`;
//   * `routerPrefixes` (шакли raw-string), `pythonEnumValues`, `pythonTuple`
//     ва `urlPatternPaths` — аз `finance/__tests__/backendSource.ts`.
//
// Ин ҷо ТАНҲО роҳҳои app-и `executive` ва ду ёвари ХУДИ ин домен мемонанд.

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

export const EXECUTIVE_APP = join(REPO_ROOT, "backend", "apps", "executive");
export const COMMON_API = join(REPO_ROOT, "backend", "apps", "common", "api");
export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "executive");
export const CLIENT_SRC = join(
  REPO_ROOT,
  "frontend",
  "packages",
  "api-client",
  "src",
  "executive"
);

export function backendFile(name: string): string {
  return readFileSync(join(EXECUTIVE_APP, name), "utf8");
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
 * Қиматҳои як синфи ОДДӢ (на `TextChoices`, на `Enum`), ки константаҳои
 * `Final` дорад — маҳз шакли `KPIDomain`/`KPIDirection`/`KPIUnit`-и
 * `kpi_registry.py`:
 *
 *     class KPIDomain:
 *         SALES: Final = "sales"
 *
 * `textChoices` барои ин кор намеояд (синф `TextChoices` мерос намегирад) ва
 * `pythonEnumValues` низ не (он ду лангари матнӣ мехоҳад, на синф).
 */
export function pythonClassConstantMap(
  source: string,
  className: string
): Record<string, string> {
  const anchor = source.indexOf(`\nclass ${className}:`);
  if (anchor === -1) throw new Error(`Синфи «${className}» дар манбаи Python ёфт нашуд.`);
  const next = source.indexOf("\nclass ", anchor + 1);
  const body = source.slice(anchor, next === -1 ? source.length : next);
  const out: Record<string, string> = {};
  for (const match of body.matchAll(/^\s{4}([A-Z][A-Z_0-9]*)\s*:\s*Final\s*=\s*"([^"]*)"/gm)) {
    out[match[1] ?? ""] = match[2] ?? "";
  }
  return out;
}

export function pythonClassConstants(source: string, className: string): string[] {
  return Object.values(pythonClassConstantMap(source, className));
}

/**
 * `НОМ -> қимат` -и як синфи `models.TextChoices`.
 *
 * `textChoices` танҳо ҚИМАТҲОро медиҳад, вале собитҳои монанди
 * `OPEN_RISK_STATUSES` ба худи АЪЗО истинод мекунанд
 * (`RiskStatus.IDENTIFIED`), на ба сатр. Барои ҳал кардани онҳо харитаи
 * `IDENTIFIED -> "identified"` лозим аст.
 *
 * `pythonClassConstantMap` ин ҷо кор намекунад: аъзои `TextChoices` шакли
 * `NAME = "value", "Label"`-ро дорад, на `NAME: Final = "value"`.
 */
export function textChoiceMap(source: string, className: string): Record<string, string> {
  const anchor = source.indexOf(`\nclass ${className}(`);
  if (anchor === -1) throw new Error(`Синфи «${className}» дар манбаи Python ёфт нашуд.`);
  const next = source.indexOf("\nclass ", anchor + 1);
  const body = source.slice(anchor, next === -1 ? source.length : next);
  const out: Record<string, string> = {};
  for (const match of body.matchAll(/^\s{4}([A-Z][A-Z_0-9]*)\s*=\s*"([^"]*)"/gm)) {
    out[match[1] ?? ""] = match[2] ?? "";
  }
  return out;
}

/**
 * Ҳамаи истинодҳои `Enum.MEMBER` -и як собити сатҳи модул, аз сарлавҳаи он то
 * аввалин сатри `\n)`.
 *
 * `pythonTupleRefs` танҳо шакли `= (…)`-ро мебинад; ин ҷо ҳам
 * `= (RiskStatus.A, …)` ва ҳам `= frozenset(\n    {RiskStatus.A, …}\n)` кор
 * мекунанд — ҳарду дар манбаи воқеӣ вомехӯранд.
 */
export function pythonRefList(
  source: string,
  name: string,
  lookup: Readonly<Record<string, string>>
): string[] {
  const header = new RegExp(`^${name}(?::[^=]+)?\\s*=\\s*`, "m").exec(source);
  if (header === null) throw new Error(`Собити «${name}» дар манбаи Python ёфт нашуд.`);
  const close = source.indexOf("\n)", header.index);
  if (close === -1) throw new Error(`Бадани собити «${name}» хонда нашуд.`);
  return Array.from(source.slice(header.index, close).matchAll(/\.([A-Z][A-Z_0-9]*)/g)).map(
    (match) => {
      const value = lookup[match[1] ?? ""];
      if (value === undefined) throw new Error(`Истиноди номаълум дар «${name}»: ${match[1]}`);
      return value;
    }
  );
}

/**
 * Матритсаи гузариш `{Enum.FROM: frozenset({Enum.TO, …}), …}` ҳамчун
 * `{"from": ["to", …]}`.
 *
 * Фосилаҳо пеш аз таҳлил ба ЯК ҷой мубаддал мешаванд: дар манбаи воқеӣ як
 * банд чандсатра аст (`RiskStatus.MONITORING`) ва regex-и сатр ба сатр онро
 * хомӯшона аз даст медод.
 */
export function pythonTransitionMap(
  source: string,
  name: string,
  lookup: Readonly<Record<string, string>>
): Record<string, string[]> {
  const header = new RegExp(`^${name}(?::[^=]+)?\\s*=\\s*\\{`, "m").exec(source);
  if (header === null) throw new Error(`Матритсаи «${name}» дар манбаи Python ёфт нашуд.`);
  const open = source.indexOf("{", header.index);
  const close = source.indexOf("\n}", open);
  if (close === -1) throw new Error(`Бадани матритсаи «${name}» хонда нашуд.`);
  const flat = source.slice(open + 1, close).replace(/\s+/g, " ");

  const resolve = (member: string): string => {
    const value = lookup[member];
    if (value === undefined) throw new Error(`Истиноди номаълум дар «${name}»: ${member}`);
    return value;
  };

  const out: Record<string, string[]> = {};
  for (const entry of flat.matchAll(/\w+\.([A-Z][A-Z_0-9]*)\s*:\s*frozenset\(([^)]*)\)/g)) {
    out[resolve(entry[1] ?? "")] = Array.from(
      (entry[2] ?? "").matchAll(/\.([A-Z][A-Z_0-9]*)/g)
    ).map((member) => resolve(member[1] ?? ""));
  }
  return out;
}

/**
 * Ҳамаи сатрҳои як собити `NAME … = frozenset({…})` ё `NAME … = (…)`.
 *
 * `pythonTuple` танҳо шакли қавс дорад ва `frozenset(` -ро намебинад; ин ҷо
 * буриш аз номи собит то сатри `\n)` меравад.
 */
export function pythonStringLiterals(source: string, name: string): string[] {
  const header = new RegExp(`^${name}(?::[^=]+)?\\s*=\\s*`, "m").exec(source);
  if (header === null) throw new Error(`Собити «${name}» дар манбаи Python ёфт нашуд.`);
  const close = source.indexOf("\n)", header.index);
  if (close === -1) throw new Error(`Бадани собити «${name}» хонда нашуд.`);
  return Array.from(source.slice(header.index, close).matchAll(/"([^"]*)"/g)).map(
    (match) => match[1] ?? ""
  );
}

/**
 * Ҳамаи собитҳои САТҲИ МОДУЛ бо шакли `NAME: Final = "value"` ё
 * `NAME = "value"` ҳамчун луғат.
 *
 * Ин барои ҳалли собитҳои ИСТИНОДӢ лозим аст: `PERIOD_CODES`,
 * `HEALTH_STATUSES`, `DIMENSION_CODES` ва `STATUS_VALUES` рӯйхати НОМҲО
 * мебошанд, на рӯйхати сатрҳо.
 */
export function pythonModuleConstants(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const match of source.matchAll(
    /^([A-Z][A-Z_0-9]*)(?:\s*:\s*Final)?\s*=\s*"([^"]*)"/gm
  )) {
    out[match[1] ?? ""] = match[2] ?? "";
  }
  return out;
}

/**
 * Қиматҳои як собити `NAME: Final[tuple[str, ...]] = (A.B, C.D)`, ки
 * ИСТИНОД мегирад, на сатр.
 *
 * `pythonTuple` барои чунин собит массиви ХОЛӢ бармегардонад (сатр надорад),
 * бинобар ин ин ҷо ҳар истинод бо луғати додашуда ҳал мешавад:
 * `KPIDomain.SALES` -> `"sales"`. Истиноди ношинос хатои ОШКОР мепартояд —
 * тести хомӯшона сабз намемонад.
 */
export function pythonTupleRefs(
  source: string,
  name: string,
  lookup: Readonly<Record<string, string>>
): string[] {
  const header = new RegExp(`^${name}(?::[^=]+)?\\s*=\\s*\\(`, "m").exec(source);
  if (header === null) throw new Error(`Собити «${name}» дар манбаи Python ёфт нашуд.`);
  const open = source.indexOf("(", header.index);
  const close = source.indexOf(")", open);
  return Array.from(source.slice(open + 1, close).matchAll(/([A-Za-z_][\w.]*)/g))
    .map((match) => match[1] ?? "")
    .map((ref) => {
      const leaf = ref.split(".").pop() ?? ref;
      const value = lookup[leaf];
      if (value === undefined) throw new Error(`Истиноди номаълум дар «${name}»: ${ref}`);
      return value;
    });
}

/**
 * Калидҳои сатҳи БОЛОИ як луғати Python `NAME: Final[...] = { "a": …, }`.
 *
 * Танҳо калидҳои сатҳи аввал (сарҳади `    "key":`) гирифта мешаванд —
 * калидҳои дохилии блокҳо (масалан дар `detail`) ба рӯйхат намеафтанд.
 */
export function pythonDictKeys(source: string, name: string): string[] {
  const header = new RegExp(`^${name}(?::[^=]+)?\\s*=\\s*\\{`, "m").exec(source);
  if (header === null) throw new Error(`Луғати «${name}» дар манбаи Python ёфт нашуд.`);
  const open = source.indexOf("{", header.index);
  const close = source.indexOf("\n}", open);
  if (close === -1) throw new Error(`Бадани луғати «${name}» хонда нашуд.`);
  return Array.from(source.slice(open + 1, close).matchAll(/^ {4}"([^"]*)":/gm)).map(
    (match) => match[1] ?? ""
  );
}

/**
 * Қимати ҳар калиди `"code"` дар як рӯйхати луғатҳои Python
 * (`ACTION_RULES`, `_cards`) — ба тартиби эълон.
 */
export function pythonCodeValues(source: string, anchor: string, endAnchor: string): string[] {
  const start = source.indexOf(anchor);
  if (start === -1) throw new Error(`Лангари «${anchor}» ёфт нашуд.`);
  const end = source.indexOf(endAnchor, start + anchor.length);
  if (end === -1) throw new Error(`Лангари «${endAnchor}» ёфт нашуд.`);
  return Array.from(source.slice(start, end).matchAll(/"code":\s*"([^"]*)"/g)).map(
    (match) => match[1] ?? ""
  );
}
