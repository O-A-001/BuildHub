// Хонандаи манбаи backend барои тестҳои қарордоди КОНСОЛИ ПЛАТФОРМА.
//
// Ҳамаи таҳлилгарҳо RE-EXPORT мешаванд — нусхаи нав сохта НАМЕШАВАД:
//   * умумиҳо (`actionSegments`, `interfaceKeys`, `serializerFields`,
//     `textChoices`, `tsConstArray`, `normalizeNewlines`, `readSource`) — аз
//     `construction/__tests__/backendSource.ts`;
//   * `pythonTuple`, `urlPatternPaths` — аз `finance/__tests__/backendSource.ts`;
//   * `pythonClassConstantMap`, `pythonClassConstants`, `pythonModuleConstants`
//     — аз `executive/__tests__/backendSource.ts`.
//
// `normalizeNewlines` маҳз аз мавҷи қаблӣ гирифта мешавад (он дар
// `construction` илова шудааст ва `readSource` худаш онро истифода мебарад) —
// нусхаи дуюми он дар Windows/POSIX ду натиҷаи гуногун медод.
//
// Ин ҷо ТАНҲО роҳи як app-и Phase 11 ва ду ёвари ХУДИ ин домен мемонанд.

import { join } from "node:path";

import { REPO_ROOT, readSource } from "../../construction/__tests__/backendSource";

export {
  actionSegments,
  declaredPaths,
  interfaceKeys,
  normalizeNewlines,
  readSource,
  serializerFields,
  textChoices,
  tsConstArray,
  typeAliasKeys,
} from "../../construction/__tests__/backendSource";

export { pythonEnumValues, pythonTuple, urlPatternPaths } from "../../finance/__tests__/backendSource";

export {
  pythonClassConstantMap,
  pythonClassConstants,
  pythonCodeValues,
  pythonModuleConstants,
} from "../../executive/__tests__/backendSource";

// --- решаҳои манбаъ ---------------------------------------------------------
// Бар хилофи `saas` (чор app), тамоми консоли платформа дар ЯК app зиндагӣ
// мекунад — маҳз ҳамин фарқ дар `PLATFORM_ROOT` низ инъикос ёфтааст.

export const PLATFORM_APP = join(REPO_ROOT, "backend", "apps", "platform_admin");
export const COMMON_API = join(REPO_ROOT, "backend", "apps", "common", "api");

/**
 * `apps/subscriptions` — манбаи МОДЕЛҲОи биллинг.
 *
 * Консоли платформа модели худро надорад: `Plan`, `Subscription`,
 * `BillingInvoice` ва `BillingPayment` дар домени обуна зиндагӣ мекунанд ва
 * `platform_admin` танҳо ба онҳо нигоҳ мекунад. Аз ин рӯ enum-ҳои
 * `InvoiceStatus`/`PaymentStatus`/`BillingPeriod` маҳз аз он ҷо хонда
 * мешаванд — нусхаи дуюми онҳо дар `platform_admin` вуҷуд НАДОРАД ва набояд
 * пайдо шавад.
 */
export const SUBSCRIPTIONS_APP = join(REPO_ROOT, "backend", "apps", "subscriptions");

export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "platform");
export const CLIENT_SRC = join(
  REPO_ROOT,
  "frontend",
  "packages",
  "api-client",
  "src",
  "platform"
);

export function platformFile(name: string): string {
  return readSource(join(PLATFORM_APP, name));
}

export function commonApiFile(name: string): string {
  return readSource(join(COMMON_API, name));
}

export function subscriptionsFile(name: string): string {
  return readSource(join(SUBSCRIPTIONS_APP, name));
}

export function typesFile(name: string): string {
  return readSource(join(TYPES_SRC, name));
}

export function clientFile(name: string): string {
  return readSource(join(CLIENT_SRC, name));
}

// =============================================================================
// Ёварони ХУДИ ин домен
// =============================================================================

/**
 * Сатрҳои ПУРРА-ШАРҲИ Python-ро мебарорад (нусхаи қарордоди `saas`).
 *
 * Ҳамон сабаб: таҳлилгарҳои умумӣ бо `split(",")` кор мекунанд ва блоки
 * шарҳ дар байни ду унсур порчаи баъдиро ба шакли `# … \n    "x"` меорад,
 * ки regex-и лангардор онро РАД мекунад — унсур хомӯшона аз рӯйхат меафтад.
 * Дар `constants.py`-и платформа байни ҳар сатри `PLATFORM_PERMISSIONS`
 * блокҳои шарҳи 【…】 ҳастанд, яъне бе ин тозакунӣ ҷадвали нақшҳо нопурра
 * хонда мешуд.
 *
 * Танҳо сатрҳое бурида мешаванд, ки МАҲЗ бо `#` сар мешаванд.
 */
export function withoutPythonComments(source: string): string {
  return source
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
}

/**
 * `= _money_field(…)` -> `= serializers.DecimalField(…)`.
 *
 * *** ЧАРО ИН ТОЗАКУНӢ ЛОЗИМ АСТ ***
 * `serializers_platform_billing.py` ҳамаи майдонҳои пулиро тавассути ёвари
 * `_money_field()` эълон мекунад — маҳз барои он ки қарордоди
 * `apps/common/utils/money.py` (`Decimal(16, 2)`, ҳеҷ ҷо `FloatField`) дар як
 * ҷо нигоҳ дошта шавад. Вале `serializerFields` танҳо `serializers.…` ё
 * `КалонҲарф(` -ро мешиносад ва ёвари бо `_` сарнашударо намебинад: бе ин
 * тозакунӣ ҲАМАИ ШАШ майдони пулии ҳисобнома хомӯшона аз рӯйхат меафтоданд ва
 * тест «баробарӣ»-и дурӯғ нишон медод.
 *
 * Ивазкунӣ МАТНӢ аст ва танҳо ба тест дахл дорад — манбаи Python даст
 * намехӯрад.
 */
export function withMoneyFieldsExpanded(source: string): string {
  return source.replace(/=\s*_money_field\(/g, "= serializers.DecimalField(");
}

/**
 * Ҷадвали `нақш -> кортеҷи кодҳо` аз `PLATFORM_PERMISSIONS`-и Python.
 *
 * *** ЧАРО ТАҲЛИЛГАРИ ХУДӢ ***
 * Ҳеҷ яке аз таҳлилгарҳои мавҷуда сохти «dict бо калиди ИСТИНОДӢ
 * (`PlatformRole.SUPPORT`) ва қимати кортеҷи истинодҳо
 * (`PlatformPermission.ACCESS`)»-ро намехонад: `pythonTuple` танҳо сатрҳои
 * литералӣ мегирад ва ин ҷо ҳеҷ литерал нест. Ҳар ду тараф тавассути
 * харитаҳои синф (`pythonClassConstantMap`) ҳал карда мешаванд, бинобар ин
 * тест қиматҳои ВОҚЕИРО муқоиса мекунад, на номи атрибутҳоро.
 *
 * Сатри `SUPER_ADMIN: PLATFORM_PERMISSION_CODES` шакли ДИГАР дорад (истиноди
 * кортеҷи модул, на кортеҷи истинодҳо) ва бо `fallback` ҳал мешавад — он
 * ҳамчун калиди `moduleTuples` дода мешавад.
 */
export function platformRolePermissions(
  source: string,
  roles: Readonly<Record<string, string>>,
  permissions: Readonly<Record<string, string>>,
  moduleTuples: Readonly<Record<string, readonly string[]>>
): Record<string, string[]> {
  const anchor = source.indexOf("PLATFORM_PERMISSIONS: Final[dict[str, tuple[str, ...]]] = {");
  if (anchor === -1) throw new Error("`PLATFORM_PERMISSIONS` дар манбаи Python ёфт нашуд.");
  const close = source.indexOf("\n}", anchor);
  if (close === -1) throw new Error("Бадани `PLATFORM_PERMISSIONS` хонда нашуд.");
  const body = withoutPythonComments(source.slice(anchor, close));

  const out: Record<string, string[]> = {};
  // `PlatformRole.X: ( … )` ё `PlatformRole.X: NAME,`
  for (const entry of body.matchAll(
    /PlatformRole\.([A-Z][A-Z_0-9]*)\s*:\s*(?:\(([\s\S]*?)\)|([A-Z][A-Z_0-9]*))\s*,/g
  )) {
    const roleName = entry[1] ?? "";
    const role = roles[roleName];
    if (role === undefined) throw new Error(`Истиноди номаълум: PlatformRole.${roleName}`);

    const inlineTuple = entry[2];
    const reference = entry[3];
    if (inlineTuple !== undefined) {
      out[role] = Array.from(inlineTuple.matchAll(/PlatformPermission\.([A-Z][A-Z_0-9]*)/g)).map(
        (hit) => {
          const code = permissions[hit[1] ?? ""];
          if (code === undefined) {
            throw new Error(`Истиноди номаълум: PlatformPermission.${hit[1]}`);
          }
          return code;
        }
      );
      continue;
    }
    const tuple = moduleTuples[reference ?? ""];
    if (tuple === undefined) {
      throw new Error(`Кортеҷи номаълуми модул дар PLATFORM_PERMISSIONS: ${reference}`);
    }
    out[role] = [...tuple];
  }
  return out;
}

/**
 * Кодҳои иҷозат аз кортеҷи `PLATFORM_PERMISSION_CODES` бо ТАРТИБИ эълон.
 *
 * `pythonClassConstants(source, "PlatformPermission")` тартиби эълони СИНФРО
 * медиҳад, на тартиби кортеҷи оммавӣ. Ҳарду ҳозир мувофиқанд, вале маҳз
 * кортеҷ қарордоди оммавист ва ҷойивазкунӣ дар он бояд ошкор шавад — ҳамон
 * далели `registryFeatureCodes`-и домени `saas`.
 */
export function platformPermissionCodes(
  source: string,
  permissions: Readonly<Record<string, string>>
): string[] {
  const anchor = source.indexOf("PLATFORM_PERMISSION_CODES: Final[tuple[str, ...]] = (");
  if (anchor === -1) throw new Error("`PLATFORM_PERMISSION_CODES` ёфт нашуд.");
  const close = source.indexOf("\n)", anchor);
  if (close === -1) throw new Error("Бадани `PLATFORM_PERMISSION_CODES` хонда нашуд.");
  return Array.from(
    withoutPythonComments(source.slice(anchor, close)).matchAll(
      /PlatformPermission\.([A-Z][A-Z_0-9]*)/g
    )
  ).map((hit) => {
    const code = permissions[hit[1] ?? ""];
    if (code === undefined) throw new Error(`Истиноди номаълум: PlatformPermission.${hit[1]}`);
    return code;
  });
}

/**
 * Кодҳои `PLATFORM_ERROR_CLASSES` бо тартиби эълон.
 *
 * Кортеҷ синфҳоро номбар мекунад, на кодҳоро — коди ҳақиқӣ дар
 * `apps/common/exceptions.py` (`class X(AppError): code = "…"`) зиндагӣ
 * мекунад. Аз ин рӯ ду қадам лозим аст ва `lookup` маҳз аз он файл сохта
 * мешавад.
 */
export function platformErrorCodes(
  source: string,
  lookup: Readonly<Record<string, string>>
): string[] {
  const anchor = source.indexOf("PLATFORM_ERROR_CLASSES: tuple[type[AppError], ...] = (");
  if (anchor === -1) throw new Error("`PLATFORM_ERROR_CLASSES` ёфт нашуд.");
  const close = source.indexOf("\n)", anchor);
  if (close === -1) throw new Error("Бадани `PLATFORM_ERROR_CLASSES` хонда нашуд.");
  return Array.from(
    withoutPythonComments(source.slice(anchor, close)).matchAll(/^\s{4}([A-Z]\w*),$/gm)
  ).map((hit) => {
    const name = hit[1] ?? "";
    const code = lookup[name];
    if (code === undefined) throw new Error(`Синфи хатои номаълум: ${name}`);
    return code;
  });
}

/**
 * `НОМИ_КОД -> "қимат"` аз синфи `ErrorCode`-и `apps/common/api/errors.py`.
 *
 * `pythonClassConstantMap` ин ҷо кор НАМЕКУНАД: он шакли `NAME: Final = "…"`-ро
 * интизор аст, вале `ErrorCode` аъзоёни оддии `NAME = "…"` дорад. Ҷустуҷӯи
 * бадани синф низ лозим аст — файл даҳҳо синфи дигар дорад ва regex-и глобалӣ
 * константаҳои бегонаро мегирифт.
 */
export function errorCodeConstants(source: string): Record<string, string> {
  const anchor = source.indexOf("\nclass ErrorCode:");
  if (anchor === -1) throw new Error("Синфи `ErrorCode` ёфт нашуд.");
  const next = source.indexOf("\nclass ", anchor + 1);
  const body = source.slice(anchor, next === -1 ? source.length : next);
  const out: Record<string, string> = {};
  for (const hit of body.matchAll(/^ {4}([A-Z][A-Z_0-9]*)\s*=\s*"([a-z0-9_]+)"/gm)) {
    out[hit[1] ?? ""] = hit[2] ?? "";
  }
  return out;
}

/**
 * `class X(AppError): code = ErrorCode.NAME` -> `{X: "қимат"}`.
 *
 * *** ЧАРО ДУ ҚАДАМ ***
 * Синфҳои `apps/common/exceptions.py` коди худро НЕ ҳамчун литерал, балки
 * ҳамчун истинод ба реестри марказӣ эълон мекунанд — маҳз ҳамон қарори
 * `errors_platform.py` («як ҷои эълон, вагарна рӯзе яке аз онҳо статуси дигар
 * мегирад»). Аз ин рӯ ҷадвали `ErrorCode` алоҳида хонда мешавад ва истинод
 * тавассути он ҳал мегардад: тест қиматҳои ВОҚЕИРО муқоиса мекунад, на
 * номи атрибутҳоро.
 */
export function exceptionCodeByClass(
  exceptions: string,
  codes: Readonly<Record<string, string>>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const hit of exceptions.matchAll(
    /\nclass\s+([A-Z]\w*)\s*\([^)]*\)\s*:\n\s{4}code\s*=\s*ErrorCode\.([A-Z][A-Z_0-9]*)/g
  )) {
    const name = hit[1] ?? "";
    const code = codes[hit[2] ?? ""];
    if (code === undefined) throw new Error(`Истиноди номаълум: ErrorCode.${hit[2]}`);
    if (out[name] === undefined) out[name] = code;
  }
  return out;
}
