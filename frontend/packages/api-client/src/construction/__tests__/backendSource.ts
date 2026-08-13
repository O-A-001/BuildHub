// Хонандаи МАНБАИ backend барои тестҳои қарордод.
//
// *** ЧАРО ФАЙЛҲОИ PYTHON ХОНДА МЕШАВАНД ***
// Дар Phase 4.5 ҳарду тараф сабз буданд ва дар браузер ҳеҷ чиз кор намекард:
// ҳар тараф fixture-и ШАКЛИ ХУДРО истифода мебурд ва ҳеҷ гейт онҳоро бо ҳам
// намесанҷид. Ин модул ҳамон холигоҳро мебандад — он `serializers_*.py`,
// `models_*.py`, `views_*.py` ва `urls.py`-ро ҳамчун МАТН мехонад (бе иҷро, бе
// import) ва номи майдонҳо, қиматҳои enum ва сегментҳои роҳро мебарорад.
//
// Ҳеҷ вобастагӣ ба Python лозим нест: тест дар CI-и frontend бе backend кор
// мекунад, вале ҳар тағйири backend онро СУРХ мекунад.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** `__tests__` -> `construction` -> `src` -> `api-client` -> `packages` -> `frontend` -> реша. */
export const REPO_ROOT = join(HERE, "..", "..", "..", "..", "..", "..");
export const CONSTRUCTION_APP = join(REPO_ROOT, "backend", "apps", "construction");
export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "construction");
export const CLIENT_SRC = join(HERE, "..");

/**
 * Хатти навро ба шакли ЯГОНА (`\n`) меорад — ёвари МУШТАРАКи ҳамаи доменҳо.
 *
 * *** ЧАРО ИН ҲАТМИСТ ***
 * Git дар Windows файлҳоро бо `core.autocrlf` ба CRLF мебарорад. Тестҳои
 * қарордод манбаъро ҳамчун МАТН мехонанд ва лангарҳои чандсатра доранд
 * (масалан `toContain("export interface X {\n  reason: string;")`). Ҳамон як
 * тест дар Linux сабз ва дар Windows ҳамеша СУРХ мешуд — на аз сабаби боги
 * код, балки аз сабаби `\r`. Хондан ҳоло ҲАМЕША аз ин ҷо мегузарад, бинобар
 * ин ҳар лангар дар ҳар мошин ҳамон маъноро дорад.
 *
 * Танҳо `\r\n` иваз мешавад: `\r`-и танҳо дар манбаи воқеӣ вонамехӯрад ва
 * иваз кардани он метавонист сатри воқеиро вайрон кунад.
 */
export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, "\n");
}

/** Хондани файли манбаъ бо хатти нави ЯГОНА. */
export function readSource(path: string): string {
  return normalizeNewlines(readFileSync(path, "utf8"));
}

export function backendFile(name: string): string {
  return readSource(join(CONSTRUCTION_APP, name));
}

export function typesFile(name: string): string {
  return readSource(join(TYPES_SRC, name));
}

export function clientFile(name: string): string {
  return readSource(join(CLIENT_SRC, name));
}

// --- Python: synchronizer -----------------------------------------------------
/** Бадани як синфи сатҳи боло — то `\nclass ` -и навбатӣ. */
function classBody(source: string, name: string): string {
  const anchor = source.indexOf(`\nclass ${name}(`);
  if (anchor === -1) throw new Error(`Синфи «${name}» дар манбаи Python ёфт нашуд.`);
  const next = source.indexOf("\nclass ", anchor + 1);
  return source.slice(anchor, next === -1 ? source.length : next);
}

/** Номи синфҳои асосии `class X(A, B):`. */
function baseClasses(source: string, name: string): string[] {
  const match = new RegExp(`\\nclass ${name}\\(([^)]*)\\):`).exec(source);
  if (match === null) return [];
  return (match[1] ?? "")
    .split(",")
    .map((piece) => piece.trim())
    .filter((piece) => piece.length > 0 && !piece.startsWith("serializers."));
}

/**
 * Майдонҳои эълоншудаи як `serializers.Serializer`.
 *
 * Синфҳои асосии ҲАМИН файл низ гирифта мешаванд (`ExpectedVersionSerializer`,
 * `_CollectionsMixin` ва ғ.) — вагарна `expected_version` «гум» менамуд.
 */
export function serializerFields(source: string, name: string): string[] {
  const own = classBody(source, name)
    .split("\n")
    .map((line) => /^ {4}([a-z_][a-z0-9_]*)\s*(?::[^=]+)?=\s*(?:serializers\.|[A-Z]\w*\()/.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => match[1] ?? "");

  const inherited = baseClasses(source, name)
    .filter((base) => source.includes(`\nclass ${base}(`))
    .flatMap((base) => serializerFields(source, base));

  return [...new Set([...inherited, ...own])];
}

/**
 * Майдонҳои `Meta.fields` -и як `ModelSerializer`.
 *
 * Се шакл дастгирӣ мешавад, зеро ҳар се дар манбаи воқеӣ вомехӯранд:
 *   fields = ["id", …]
 *   fields = _DEFECT_READ_FIELDS              (собити сатҳи модул)
 *   fields = [*BaseSerializer.Meta.fields, …] (мерос)
 */
export function modelSerializerFields(source: string, name: string): string[] {
  return resolveFieldList(source, classBody(source, name), name);
}

function resolveFieldList(source: string, body: string, name: string): string[] {
  const anchor = body.indexOf("fields = ");
  if (anchor === -1) throw new Error(`«${name}» рӯйхати Meta.fields надорад.`);
  const tail = body.slice(anchor + "fields = ".length);

  // Шакли `fields = _CONSTANT`
  const plain = /^([A-Za-z_][A-Za-z0-9_]*)\s*$/m.exec(tail.split("\n")[0] ?? "");
  if (plain !== null) return moduleList(source, plain[1] ?? "");

  const close = tail.indexOf("]");
  if (!tail.startsWith("[") || close === -1) {
    throw new Error(`Рӯйхати Meta.fields -и «${name}» хонда нашуд.`);
  }
  return expandList(source, tail.slice(1, close));
}

/** `NAME = [ … ]` -и сатҳи модул. */
function moduleList(source: string, name: string): string[] {
  const anchor = source.indexOf(`\n${name} = [`);
  if (anchor === -1) throw new Error(`Собити «${name}» дар манбаи Python ёфт нашуд.`);
  const open = source.indexOf("[", anchor);
  const close = source.indexOf("]", open);
  return expandList(source, source.slice(open + 1, close));
}

/** Мазмуни дохили `[...]`: сатрҳо + `*SPREAD`. */
function expandList(source: string, inner: string): string[] {
  const out: string[] = [];
  for (const piece of inner.split(",")) {
    const item = piece.trim();
    if (item.length === 0) continue;
    if (item.startsWith("*")) {
      const ref = item.slice(1);
      const meta = /^([A-Za-z_]\w*)\.Meta\.fields$/.exec(ref);
      if (meta !== null) {
        out.push(...modelSerializerFields(source, meta[1] ?? ""));
      } else {
        out.push(...moduleList(source, ref));
      }
      continue;
    }
    const literal = /^"([a-z_][a-z0-9_]*)"$/.exec(item);
    if (literal !== null) out.push(literal[1] ?? "");
  }
  return [...new Set(out)];
}

/**
 * Қиматҳои як `TextChoices` (ҳам сатҳи модул, ҳам гуфоварии дохилӣ).
 *
 * `name` метавонад `Owner.Nested` бошад — маҳз ҳамон шакле, ки дар модел аст.
 */
export function textChoices(source: string, name: string): string[] {
  const parts = name.split(".");
  const leaf = parts[parts.length - 1] ?? name;
  const lines = source.split("\n");
  let owner = "";
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const top = /^class (\w+)\(/.exec(line);
    if (top !== null && !line.includes("TextChoices")) owner = top[1] ?? "";
    const decl = new RegExp(`^(\\s*)class ${leaf}\\(.*TextChoices\\):`).exec(line);
    if (decl === null) continue;
    const indent = (decl[1] ?? "").length;
    const qualified = indent > 0 ? `${owner}.${leaf}` : leaf;
    if (qualified !== name) continue;
    const values: string[] = [];
    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const row = lines[cursor] ?? "";
      const isDedent = row.trim().length > 0 && row.length - row.trimStart().length <= indent;
      if (isDedent) break;
      const value = /^\s*[A-Z_0-9]+\s*=\s*"([^"]*)"/.exec(row);
      if (value !== null) values.push(value[1] ?? "");
    }
    return values;
  }
  throw new Error(`TextChoices «${name}» ёфт нашуд.`);
}

// --- Python: роҳҳо -----------------------------------------------------------
/** Префиксҳои `router.register("<prefix>", …)` -и `urls.py`. */
export function routerPrefixes(urls: string): string[] {
  return Array.from(urls.matchAll(/router\.register\(\s*"([a-z0-9-]+)"/g)).map(
    (match) => match[1] ?? ""
  );
}

/** Аргументи аввали ҳар `path("…")` — ҳам дар `urls.py`, ҳам дар `views_schedule.py`. */
export function declaredPaths(...sources: string[]): string[] {
  return sources.flatMap((source) =>
    Array.from(source.matchAll(/\bpath\(\s*(?:f?)"([^"]*)"/g)).map((match) => match[1] ?? "")
  );
}

/**
 * Сегменти URL-и ҳар `@action` -и ҳамаи `views_*.py`.
 *
 * Агар `url_path` дода шуда бошад, ҳамон гирифта мешавад; вагарна номи метод
 * бо `_` -> `-` (қоидаи DRF). Гурӯҳҳои regex (`(?P<...>[^/.]+)`) ба `*` иваз
 * мешаванд, то муқоиса ба номи параметр вобаста набошад.
 */
export function actionSegments(...sources: string[]): string[] {
  const out: string[] = [];
  for (const source of sources) {
    const lines = source.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      if (!(lines[index] ?? "").trimStart().startsWith("@action")) continue;
      // Декоратор метавонад чандсатра бошад — то аввалин `def` мехонем.
      let block = "";
      let cursor = index;
      while (cursor < lines.length && !(lines[cursor] ?? "").trimStart().startsWith("def ")) {
        block += `${lines[cursor] ?? ""}\n`;
        cursor += 1;
      }
      const defLine = lines[cursor] ?? "";
      const urlPath = /url_path=r?"([^"]*)"/.exec(block);
      if (urlPath !== null) {
        out.push(normalizeSegment(urlPath[1] ?? ""));
        continue;
      }
      const method = /def (\w+)\(/.exec(defLine);
      if (method !== null) out.push((method[1] ?? "").replace(/_/g, "-"));
    }
  }
  return [...new Set(out)];
}

function normalizeSegment(raw: string): string {
  return raw.replace(/\(\?P<[^>]+>[^)]*\)/g, "*");
}

// --- TypeScript --------------------------------------------------------------
/** Номи майдонҳо аз бадани TypeScript (шарҳҳо сарфи назар мешаванд). */
function fieldNames(body: string): string[] {
  return body
    .split("\n")
    .map((line) => /^ {2}([a-z_][a-z0-9_]*)\??:/i.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => match[1] ?? "");
}

/**
 * Калидҳои як `interface X { … }` бо ҳалли `extends`.
 *
 * `source` — ҳамаи файлҳои `packages/types/src/construction/*` ба ҳам часпида.
 * Номҳо дар тамоми пакет ягонаанд (ниг. шарҳи `construction/index.ts`),
 * бинобар ин ҷустуҷӯи оддӣ кофист.
 */
export function interfaceKeys(source: string, name: string): string[] {
  const header = new RegExp(
    `\\n(?:export )?interface ${name}(?:\\s+extends ([^{]+))?\\s*\\{`
  ).exec(source);
  if (header === null) return typeAliasKeys(source, name);
  const open = source.indexOf("{", header.index);
  const close = source.indexOf("\n}", open);
  if (close === -1) throw new Error(`Бадани интерфейси «${name}» хонда нашуд.`);

  const inherited = (header[1] ?? "")
    .split(",")
    .map((piece) => piece.trim())
    .filter((piece) => piece.length > 0)
    .flatMap((base) => interfaceKeys(source, base));

  return [...new Set([...inherited, ...fieldNames(source.slice(open + 1, close))])];
}

/**
 * Калидҳои як `type X = { … }` (ё `type X = Base & { … }`).
 *
 * *** ЧАРО ФИЛТРҲО `type`-АНД, НА `interface` ***
 * `ApiClient.buildQuery` параметрҳоро ҳамчун `Record<string, …>` қабул мекунад,
 * ва TypeScript index signature-и ноошкорро ТАНҲО ба alias-и типи объект
 * медиҳад — `interface` ҳамеша бо «Index signature is missing» рад мешавад.
 * Барои ҳамин `interfaceKeys` ба ин ҷо fallback мекунад.
 */
export function typeAliasKeys(source: string, name: string): string[] {
  const header = new RegExp(`\\n(?:export )?type ${name} = ([^{;]*)\\{`).exec(source);
  if (header === null) throw new Error(`Интерфейси «${name}» ёфт нашуд.`);
  const open = source.indexOf("{", header.index);
  const close = source.indexOf("\n}", open);
  if (close === -1) throw new Error(`Бадани типи «${name}» хонда нашуд.`);

  const inherited = (header[1] ?? "")
    .split("&")
    .map((piece) => piece.trim())
    .filter((piece) => /^[A-Za-z_]\w*$/.test(piece))
    .flatMap((base) => interfaceKeys(source, base));

  return [...new Set([...inherited, ...fieldNames(source.slice(open + 1, close))])];
}

/** Мазмуни `export const NAME = [ … ] as const;`. */
export function tsConstArray(source: string, name: string): string[] {
  const anchor = source.indexOf(`const ${name} = [`);
  if (anchor === -1) throw new Error(`«${name}» дар манбаи TypeScript ёфт нашуд.`);
  const open = source.indexOf("[", anchor);
  const close = source.indexOf("]", open);
  return source
    .slice(open + 1, close)
    .split(",")
    .map((piece) => piece.trim().replace(/^"|"$/g, ""))
    .filter((piece) => piece.length > 0);
}
