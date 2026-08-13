// Хонандаи манбаи backend барои тестҳои қарордоди Phase 11 (платформаи SaaS).
//
// Ҳамаи таҳлилгарҳо RE-EXPORT мешаванд — нусхаи нав сохта НАМЕШАВАД:
//   * умумиҳо (`declaredPaths`, `actionSegments`, `interfaceKeys`,
//     `modelSerializerFields`, `serializerFields`, `textChoices`,
//     `tsConstArray`, `typeAliasKeys`, `normalizeNewlines`) — аз
//     `construction/__tests__/backendSource.ts`;
//   * `pythonEnumValues`, `pythonTuple`, `urlPatternPaths` — аз
//     `finance/__tests__/backendSource.ts`.
//
// `normalizeNewlines` маҳз аз мавҷи қаблӣ гирифта мешавад (он дар
// `construction` илова шудааст ва `readSource` худаш онро истифода мебарад) —
// нусхаи дуюми он дар Windows/POSIX ду натиҷаи гуногун медод.
//
// Ин ҷо ТАНҲО роҳҳои app-ҳои Phase 11 ва ду ёвари ХУДИ ин домен мемонанд.

import { join } from "node:path";

import { REPO_ROOT, readSource } from "../../construction/__tests__/backendSource";

export {
  actionSegments,
  declaredPaths,
  interfaceKeys,
  modelSerializerFields,
  normalizeNewlines,
  readSource,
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

export {
  pythonClassConstantMap,
  pythonClassConstants,
  pythonCodeValues,
  pythonModuleConstants,
} from "../../executive/__tests__/backendSource";

// --- решаҳои манбаъ ---------------------------------------------------------
// Phase 11 дар ЧОР app-и Django пароканда аст — ҳеҷ app-и ягонаи `saas`
// вуҷуд надорад. Ҳар яке решаи худро мегирад, то тест ошкоро нишон диҳад,
// кадом файл манбаи кадом рӯйхат аст.

export const SUBSCRIPTIONS_APP = join(REPO_ROOT, "backend", "apps", "subscriptions");
export const COMPANIES_APP = join(REPO_ROOT, "backend", "apps", "companies");
export const MEMBERSHIPS_APP = join(REPO_ROOT, "backend", "apps", "memberships");
export const PERMISSIONS_APP = join(REPO_ROOT, "backend", "apps", "permissions");
export const COMMON_APP = join(REPO_ROOT, "backend", "apps", "common");
export const COMMON_API = join(COMMON_APP, "api");

export const TYPES_SRC = join(REPO_ROOT, "frontend", "packages", "types", "src", "saas");
export const CLIENT_SRC = join(
  REPO_ROOT,
  "frontend",
  "packages",
  "api-client",
  "src",
  "saas"
);

export function subscriptionsFile(name: string): string {
  return readSource(join(SUBSCRIPTIONS_APP, name));
}

export function companiesFile(name: string): string {
  return readSource(join(COMPANIES_APP, name));
}

export function membershipsFile(name: string): string {
  return readSource(join(MEMBERSHIPS_APP, name));
}

export function permissionsFile(name: string): string {
  return readSource(join(PERMISSIONS_APP, name));
}

export function commonFile(name: string): string {
  return readSource(join(COMMON_APP, name));
}

export function commonApiFile(name: string): string {
  return readSource(join(COMMON_API, name));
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
 * Сатрҳои ПУРРА-ШАРҲИ Python-ро мебарорад.
 *
 * *** ЧАРО ИН ЛОЗИМ ШУД (доми ВОҚЕӢ) ***
 * `modelSerializerFields` мазмуни `Meta.fields = [...]`-ро бо `split(",")`
 * мебурад ва ҳар порчаро бо `^"([a-z_]\w*)"$` месанҷад. Агар байни ду майдон
 * блоки шарҳ бошад, порчаи баъдӣ шакли
 *
 *     # … матни шарҳ …\n            "row_version"
 *
 * -ро мегирад ва regex-и лангардор онро РАД мекунад — майдон хомӯшона аз
 * рӯйхат меафтад. Маҳз ҳамин дар `SubscriptionSerializer`-и Phase 11.10 рух
 * дод: `row_version` «набуда» менамуд, ҳол он ки он дар serializer ҳаст ва
 * `change-plan/` бе он умуман кор намекунад.
 *
 * Танҳо сатрҳое бурида мешаванд, ки МАҲЗ бо `#` сар мешаванд — `#` дар
 * дохили сатри Python (масалан ранги `"#fff"`) даст нахӯрда мемонад.
 */
export function withoutPythonComments(source: string): string {
  return source
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
}

/**
 * Префиксҳои `router.register("…")` бо роҳи ЧАНДСЕГМЕНТА.
 *
 * `routerPrefixes`-и `finance` танҳо `[a-z0-9-]+`-ро мегирад ва
 * `router.register("billing/invoices", …)`-ро НАМЕБИНАД — он `/` надорад.
 */
export function nestedRouterPrefixes(urls: string): string[] {
  return Array.from(urls.matchAll(/router\.register\(\s*"([a-z0-9/-]+)"/g)).map(
    (match) => match[1] ?? ""
  );
}

/**
 * Кодҳои `_define(Feature.X, …)`-и `feature_registry.py` бо ТАРТИБИ эълон.
 *
 * `pythonClassConstants(source, "Feature")` кор НАМЕКУНАД: он тартиби эълони
 * СИНФРО медиҳад, на тартиби `FEATURE_REGISTRY`. Ҳарду ҳозир мувофиқанд,
 * вале маҳз реестр қарордоди оммавист (`FEATURE_CODES = tuple(FEATURE_REGISTRY)`)
 * ва ҷойивазкунӣ дар он бояд ошкор шавад.
 *
 * Ҳар банд шакли `_define(Feature.CRM, "crm")`-ро дорад, аз ин рӯ ном аз
 * атрибут гирифта ва бо харитаи синф ҳал карда мешавад.
 */
export function registryFeatureCodes(
  source: string,
  lookup: Readonly<Record<string, string>>
): string[] {
  const anchor = source.indexOf("FEATURE_REGISTRY");
  if (anchor === -1) throw new Error("`FEATURE_REGISTRY` дар манбаи Python ёфт нашуд.");
  const close = source.indexOf("\n}", anchor);
  if (close === -1) throw new Error("Бадани `FEATURE_REGISTRY` хонда нашуд.");
  return Array.from(
    source.slice(anchor, close).matchAll(/_define\(\s*Feature\.([A-Z][A-Z_0-9]*)/g)
  ).map((match) => {
    const value = lookup[match[1] ?? ""];
    if (value === undefined) throw new Error(`Истиноди номаълум: Feature.${match[1]}`);
    return value;
  });
}

/**
 * Кодҳои `LimitDefinition(code=Limit.X, …)`-и `limit_registry.py` бо тартиби
 * `LIMIT_REGISTRY`.
 *
 * Ҳамон сабаби `registryFeatureCodes`: қарордоди оммавӣ
 * `LIMIT_CODES = tuple(LIMIT_REGISTRY)` аст, на тартиби синфи `Limit`.
 */
export function registryLimitCodes(
  source: string,
  lookup: Readonly<Record<string, string>>
): string[] {
  const anchor = source.indexOf("LIMIT_REGISTRY");
  if (anchor === -1) throw new Error("`LIMIT_REGISTRY` дар манбаи Python ёфт нашуд.");
  const close = source.indexOf("\n}", anchor);
  if (close === -1) throw new Error("Бадани `LIMIT_REGISTRY` хонда нашуд.");
  return Array.from(
    source.slice(anchor, close).matchAll(/code=Limit\.([A-Z][A-Z_0-9]*)/g)
  ).map((match) => {
    const value = lookup[match[1] ?? ""];
    if (value === undefined) throw new Error(`Истиноди номаълум: Limit.${match[1]}`);
    return value;
  });
}

/**
 * Кодҳои `OnboardingStep(code="…", …)`-и `onboarding_steps.py` бо тартиби
 * `ONBOARDING_STEPS`, ҳамроҳи байрақи `required`.
 *
 * Ҳарду майдон якҷоя гирифта мешаванд, зеро тест ду савол дорад: «кадом
 * қадамҳо ҳастанд» ва «кадомаш ҲАТМИСТ» — ҷудо кардани онҳо ду таҳлилгари
 * қариб якхела месохт.
 *
 * Қадами `finish` бо `code=FINISH_STEP` эълон мешавад (на бо сатри рӯирост),
 * бинобар ин истиноди собит бо `constants` ҳал карда мешавад.
 */
export function onboardingStepDefinitions(
  source: string,
  constants: Readonly<Record<string, string>>
): { code: string; required: boolean }[] {
  const anchor = source.indexOf("ONBOARDING_STEPS: tuple[OnboardingStep, ...] = (");
  if (anchor === -1) throw new Error("`ONBOARDING_STEPS` дар манбаи Python ёфт нашуд.");
  const close = source.indexOf("\n)", anchor);
  if (close === -1) throw new Error("Бадани `ONBOARDING_STEPS` хонда нашуд.");
  const body = source.slice(anchor, close);

  const out: { code: string; required: boolean }[] = [];
  for (const entry of body.matchAll(
    /code=(?:"([^"]*)"|([A-Z][A-Z_0-9]*))[\s\S]*?required=(True|False)/g
  )) {
    const literal = entry[1];
    const reference = entry[2];
    const code =
      literal !== undefined
        ? literal
        : (() => {
            const value = constants[reference ?? ""];
            if (value === undefined) {
              throw new Error(`Истиноди номаълум дар ONBOARDING_STEPS: ${reference}`);
            }
            return value;
          })();
    out.push({ code, required: entry[3] === "True" });
  }
  return out;
}
