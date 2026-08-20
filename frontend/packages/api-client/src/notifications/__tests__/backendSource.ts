// Хонандаи манбаи backend барои тестҳои қарордоди Phase 14 (маркази огоҳинома).
//
// Ҳамаи таҳлилгарҳо RE-EXPORT мешаванд — нусхаи нав сохта НАМЕШАВАД:
//   * умумиҳо (`declaredPaths`, `interfaceKeys`, `modelSerializerFields`,
//     `serializerFields`, `textChoices`, `tsConstArray`, `normalizeNewlines`,
//     `readSource`) — аз `construction/__tests__/backendSource.ts`;
//   * `pythonTuple`, `urlPatternPaths` — аз `finance/__tests__/backendSource.ts`;
//   * `pythonClassConstants` — аз `executive/__tests__/backendSource.ts`;
//   * `withoutPythonComments` — аз `saas/__tests__/backendSource.ts`;
//   * `errorCodesAfter` — аз `documents/__tests__/backendSource.ts` (блоки
//     `ErrorCode` бо анкер; Phase 14 маҳз ҳамон механизмро бо анкери ХУДИ худ
//     истифода мебарад).
//
// `normalizeNewlines` МАҲЗ аз `construction` меояд (`readSource` худаш онро
// истифода мебарад): нусхаи дуюми он дар Windows ва POSIX ду натиҷаи гуногун
// медод ва ҳамон як лангари чандсатра дар як мошин сабз, дар дигар СУРХ мешуд.
// Ин камбудии ВОҚЕИИ CI буд, на эҳтиёти назариявӣ.
//
// Ин ҷо ТАНҲО решаҳои app-и `notifications` ва як ёвари ХУДИ ин домен мемонанд.

import { join } from "node:path";

import { REPO_ROOT, readSource } from "../../construction/__tests__/backendSource";

export {
  actionSegments,
  declaredPaths,
  interfaceKeys,
  modelSerializerFields,
  normalizeNewlines,
  readSource,
  routerPrefixes,
  serializerFields,
  textChoices,
  tsConstArray,
  typeAliasKeys,
} from "../../construction/__tests__/backendSource";

export { pythonTuple, urlPatternPaths } from "../../finance/__tests__/backendSource";

export {
  pythonClassConstantMap,
  pythonClassConstants,
} from "../../executive/__tests__/backendSource";

export { withoutPythonComments } from "../../saas/__tests__/backendSource";

export { errorCodesAfter } from "../../documents/__tests__/backendSource";

// --- решаҳои манбаъ ---------------------------------------------------------

export const NOTIFICATIONS_APP = join(REPO_ROOT, "backend", "apps", "notifications");
export const COMMON_API = join(REPO_ROOT, "backend", "apps", "common", "api");
export const PERMISSIONS_APP = join(REPO_ROOT, "backend", "apps", "permissions");
export const PORTAL_APP = join(REPO_ROOT, "backend", "apps", "portal");

export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "notifications");
export const CLIENT_SRC = join(
  REPO_ROOT,
  "frontend",
  "packages",
  "api-client",
  "src",
  "notifications"
);

export function backendFile(name: string): string {
  return readSource(join(NOTIFICATIONS_APP, name));
}

export function commonApiFile(name: string): string {
  return readSource(join(COMMON_API, name));
}

export function permissionsFile(name: string): string {
  return readSource(join(PERMISSIONS_APP, name));
}

export function portalFile(name: string): string {
  return readSource(join(PORTAL_APP, name));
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
 * Қиматҳои `name_key=` -и ҳар `ChannelDefinition` дар `channels.py`.
 *
 * *** ЧАРО МАТН, НА ИҶРОИ PYTHON ***
 * `channel_registry()` `django.conf.settings`-ро мехонад ва CI-и frontend
 * Django надорад. Худи калид бошад қимати СОБИТИ сатрист ва бо як regex дақиқ
 * хонда мешавад — маҳз ҳамон қарордоде, ки мизоҷ бояд такрор кунад: `name_key`
 * -и сервер ба калиди луғати frontend АЙНАН рост ояд, вагарна корбар коди хом
 * мебинад (§127).
 */
export function channelNameKeys(source: string): string[] {
  return Array.from(source.matchAll(/\n\s+name_key="([a-z0-9_.]+)",/g)).map(
    (match) => match[1] ?? ""
  );
}

/**
 * Собити ЯКСАТРАи `NAME: Final[…] = (Enum.A, Enum.B)` ҳамчун рӯйхати ҚИМАТҲО.
 *
 * *** ЧАРО `pythonRefList` ИН ҶО КОР НАМЕКУНАД ***
 * Он ҳудуди собитро бо аввалин `\n)` меёбад — яъне шакли ЧАНДСАТРА. Дар
 * `channels.py` бошад `CHANNEL_CODES` пурра дар ЯК сатр аст ва ҳеҷ `\n)`
 * надорад: ҷустуҷӯ ба қавси пӯшидаи собити тамоман ДИГАР мерасид ва рӯйхат
 * бо истинодҳои бегона пур мешуд. Ин ҷо ҳудуд худи сатр аст.
 */
export function pythonSingleLineRefs(
  source: string,
  name: string,
  lookup: Readonly<Record<string, string>>
): string[] {
  const line = new RegExp(`^${name}(?::[^=]+)?\\s*=\\s*\\(([^)]*)\\)`, "m").exec(source);
  if (line === null) throw new Error(`Собити яксатраи «${name}» ёфт нашуд.`);
  return Array.from((line[1] ?? "").matchAll(/\.([A-Z][A-Z_0-9]*)/g)).map((match) => {
    const value = lookup[match[1] ?? ""];
    if (value === undefined) throw new Error(`Истиноди номаълум дар «${name}»: ${match[1]}`);
    return value;
  });
}

/**
 * Сабтҳои `TEMPLATE_REGISTRY` ҳамчун `{калид → бадани сабт}`.
 *
 * *** ЧАРО ИН ЁВАР ПАЙДО ШУД (ГЕЙТИ КӮР) ***
 * Гейти пешин `indexOf("MessageTemplate.PORTAL_ANNOUNCEMENT: TemplateDefinition(")`
 * мекард. Backend сипас ба ёридиҳандаи `_template(` гузашт
 * (`templates.py:307`) ва ҳамон `indexOf` ҲАМЕША `-1` бармегардонд:
 * `slice(-1)` як ҳарф медод, `indexOf("\n    ),")` низ `-1` мешуд ва
 * `slice(0, -1)` сатри ХОЛӢ медод. Яъне тест дигар ҳеҷ чизро намесанҷид —
 * категорияи қолаб метавонист хомӯшона ба `transactional` иваз шавад ва
 * `plan_announcement` ҳар бор 400 медод.
 *
 * Ин таҳлилгар ба ШАКЛИ даъват вобаста нест: вай калиди сатҳи 4-ро мегирад ва
 * баданро то сатри `    ),`-и ҳамон сатҳ мехонад. Ҳам `_template(`, ҳам
 * `TemplateDefinition(` ва ҳам ҳар ёридиҳандаи ояндаи дигар кор мекунад.
 */
export function templateRegistryEntries(source: string): Map<string, string> {
  const anchor = source.indexOf("TEMPLATE_REGISTRY");
  if (anchor === -1) throw new Error("`TEMPLATE_REGISTRY` дар манбаи Python ёфт нашуд.");
  const open = source.indexOf("= {", anchor);
  if (open === -1) throw new Error("Оғози луғати `TEMPLATE_REGISTRY` хонда нашуд.");

  const lines = source.slice(open).split("\n");
  const entries = new Map<string, string>();
  let key = "";
  let body: string[] = [];

  for (const line of lines.slice(1)) {
    if (key === "") {
      if (/^\}/.test(line)) break;
      const head = /^ {4}([A-Za-z_][A-Za-z0-9_.]*):\s*\S/.exec(line);
      if (head !== null) {
        key = head[1] ?? "";
        body = [line];
      }
      continue;
    }
    body.push(line);
    if (line === "    ),") {
      entries.set(key, body.join("\n"));
      key = "";
    }
  }

  if (key !== "") throw new Error(`Сабти «${key}» дар TEMPLATE_REGISTRY пӯшида нашуд.`);
  if (entries.size === 0) throw new Error("`TEMPLATE_REGISTRY` холӣ хонда шуд.");
  return entries;
}
