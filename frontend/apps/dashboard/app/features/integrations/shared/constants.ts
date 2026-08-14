// Доимиҳои МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12) — иҷозатҳо, роҳҳо, namespace-ҳои
// нишонаҳо ва ёварони ФОРМАТ.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо қиматҳои
// собит ва функсияҳои СОФ, то ҳам саҳифа ва ҳам тест онро бе дарахти React
// ворид кунанд (ҳамон нақшаи `features/saas/shared/constants.ts`).
//
// *** ҚАБАТИ ДОМЕН ТАКРОРӢ АСТ, НА МУШТАРАК ***
// Ин ҷо аз `features/saas/shared` ва `features/executive/shared` ҳеҷ чиз
// ворид намешавад. Намунаҳо такрор мешаванд, вале луғат (`integrations.*`) ва
// префикси синфҳои CSS (`bhin-`) аз они худи домен мебошанд — ҳамон қоидаи
// сарҳади Phase 5–11.
//
// ЯГОНА истиснои ошкор: `SaasEntitlementProvider`/`useEntitlements` ва
// `isFeatureLockedError()`. Онҳо қабати БАРНОМА мебошанд, на қабати домен
// (провайдер як маротиба дар решаи app васл мешавад), ва нусхаи дуюм маънои
// дархости дуюми `entitlements/`-ро дар ҳар кушодани саҳифа медод.

import { formatDate, formatDateTime, formatDecimal, type Locale } from "@buildhub/i18n";

// =============================================================================
// 1. Иҷозатҳо
// =============================================================================
//
// Гейти UI қарори ниҳоӣ НЕСТ — сервер ҳамонро аз нав месанҷад. Ин рӯйхат
// сарҳади НАМОИШ аст.
//
// *** ЧАРО ХОНИШИ КАЛИДҲО `manage_api_keys` МЕГИРАД, НА `view` ***
// `ApiKeyViewSet.required_permissions` барои `list` низ маҳз
// `integration.manage_api_keys`-ро талаб мекунад: ҳатто рӯйхати калидҳо (ном,
// доира, кай истифода шуд) харитаи пурраи интегратсияҳои ширкат аст — ҳамон
// маълумоте, ки ҳамлакунанда барои интихоби ҳадаф мехоҳад. Агар UI ин ҷо
// `integration.view`-ро мегузошт, корбари камҳуқуқ рӯйхатро мекушод ва 403-и
// холӣ мегирифт.

export const INTEGRATION_PERMISSIONS = {
  /** Дари вуруд: каталоги доираҳо, каталоги рӯйдодҳо ва саҳифаи ҷамъбаст. */
  view: "integration.view",
  /** Хатари БАЛАНД: сохтани эътимодномаи ДОИМӢ. */
  manageApiKeys: "integration.manage_api_keys",
  /** Хатари БАЛАНД: канали содироти маълумот ба суроғаи бегона. */
  manageWebhooks: "integration.manage_webhooks",
  /** Хатари ПАСТ: журнали таҳвил ва такрори он. */
  viewDeliveries: "integration.view_deliveries",
  /**
   * Хатари БАЛАНД: сохтан/тағйир/несткунии ПАЙВАНДи provider (§W2-E).
   *
   * ХОНИШИ пайвандҳо `integration.view`-и паст мегирад — дидани «чанд
   * интегратсия ҳаст ва оё онҳо зиндаанд» ҳеҷ дари навро намекушояд.
   */
  manage: "integration.manage",
} as const;

export type IntegrationPermission =
  (typeof INTEGRATION_PERMISSIONS)[keyof typeof INTEGRATION_PERMISSIONS];

/**
 * Коди имконияти плани SaaS, ки тамоми модулро мекушояд.
 *
 * `feature_registry`-и Phase 11 онро `api_access` ном мебарад. Навигатсия ва
 * дарвозаи саҳифа ҳамин як кодро месанҷанд — ҳеҷ рӯйхати дубора.
 */
export const INTEGRATION_FEATURE_CODE = "api_access";

// =============================================================================
// 2. Роҳҳо
// =============================================================================
//
// Ҳеҷ саҳифа сатри роҳро дастӣ намесозад: тағйири суроға дар ЯК ҷо мешавад.

export const integrationRoutes = {
  overview: "/settings/integrations",
  apiKeys: "/settings/integrations/api-keys",
  webhooks: "/settings/integrations/webhooks",
  docs: "/settings/integrations/docs",
  /** Саҳифаи танҳо-хониши танзимоти обуна — ҳадафи хатои `feature_not_available`. */
  plans: "/settings/billing/plans",
  settings: "/settings",
} as const;

export type IntegrationRoute = (typeof integrationRoutes)[keyof typeof integrationRoutes];

/**
 * Журнали таҳвили як endpoint.
 *
 * Функсия аст, на сатри собит: роҳ параметр дорад ва сохтани он бо template
 * дар се саҳифаи гуногун се шакли каме фарқкунанда медод (бо slash ва бе он).
 */
export function deliveriesRoute(endpointId: string): string {
  return `${integrationRoutes.webhooks}/${endpointId}/deliveries`;
}

// =============================================================================
// 3. Namespace-ҳои луғат
// =============================================================================
//
// Нишонаҳо ва рӯйхатҳо коди хом нишон намедиҳанд (§127): ҳар enum префикси
// худро дорад ва компонент маҳз ҳаминро ба `t()` медиҳад.

export const INTEGRATION_NAMESPACES = {
  apiKeyStatus: "integrations.apiKeyStatus",
  webhookStatus: "integrations.webhookStatus",
  deliveryStatus: "integrations.deliveryStatus",
  eventDomain: "integrations.eventDomain",
  scopeModule: "integrations.scopeModule",
  urlReason: "integrations.urlReason",
  connectionStatus: "integrations.connectionStatus",
  connectionReason: "integrations.connectionReason",
  providerKind: "integrations.providerKind",
  capability: "integrations.capability",
} as const;

/**
 * Калидҳои реестрҳои backend.
 *
 * `scope_registry.py` ва `event_catalog.py` калидро аз рӯи қоида месозанд ва
 * онро дар `name_key`-и ҷавоб мефиристанд. Агар frontend шакли ДИГАР месохт,
 * `name_key`-и сервер ба ҳеҷ тарҷума намерасид ва корбар коди хомро медид
 * (§127). Ин се функсия ҳамон қоидаро дар як ҷо мебанданд.
 */
export function scopeNameKey(code: string): string {
  return `integrations.scopes.${code}.name`;
}

export function scopeDescriptionKey(code: string): string {
  return `integrations.scopes.${code}.description`;
}

export function eventNameKey(code: string): string {
  return `integrations.events.${code}.name`;
}

/** Калидҳои реестри provider — ҳамон қоидаи `providers.PROVIDER_REGISTRY`. */
export function providerNameKey(code: string): string {
  return `integrations.provider.${code}.name`;
}

export function providerDescriptionKey(code: string): string {
  return `integrations.provider.${code}.description`;
}

// =============================================================================
// 4. Ёварони ФОРМАТ (ҳисоб НЕ — танҳо намоиш)
// =============================================================================

/** Матни холии ягона — дар ҳама ҷадвалҳо ва кортҳо айнан ҳамин аломат. */
export const EMPTY_TEXT = "—";

/** Шумораи бутуни сервер. */
export function countText(
  locale: Locale,
  value: number | null | undefined,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return formatDecimal(locale, String(Math.trunc(value)), 0);
}

/** Сана барои намоиш. */
export function dateText(
  locale: Locale,
  value: string | null | undefined,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return formatDate(locale, value);
}

/**
 * Сана ВА вақт.
 *
 * Дар журнали таҳвил вақт аз сана муҳимтар аст: даҳҳо кӯшиш дар як рӯз рух
 * медиҳанд ва «08.13.2026» онҳоро аз ҳам ҷудо намекард.
 */
export function dateTimeText(
  locale: Locale,
  value: string | null | undefined,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return formatDateTime(locale, value);
}

/** Муддати таҳвил (мс) — ҳамеша аз сервер меояд. */
export function durationText(
  locale: Locale,
  ms: number | null | undefined,
  unit: string,
  fallback: string = EMPTY_TEXT
): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return fallback;
  return `${formatDecimal(locale, String(Math.trunc(ms)), 0)} ${unit}`;
}

/**
 * JSON-и форматшуда барои намоиш.
 *
 * Ҳеҷ гоҳ намепартояд: маълумоти сервер метавонад ҳалқаи истинод дошта бошад
 * (нахоҳад дошт, вале журнал ҷои афтидани саҳифа нест) ва он гоҳ матни хом
 * бармегардад.
 */
export function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? "";
  } catch {
    return String(value);
  }
}

/**
 * UUID-и версияи 4 барои сарлавҳаи `Idempotency-Key`.
 *
 * `POST /api-keys/` ва `POST /webhooks/` онро ҲАТМӢ талаб мекунанд
 * (`@idempotent(..., required=True)`), бинобар ин ин функсия дар ҳар ду
 * форма даъват мешавад.
 *
 * `crypto.randomUUID` дар ҳамаи браузерҳои ҳадафӣ ҳаст, вале дар муҳити тест
 * ва дар контексти ғайри-secure он метавонад набошад — ва набудани он набояд
 * амалро вайрон кунад. Fallback сифати криптографӣ надорад ва ба он ниёз ҳам
 * нест: калид танҳо бояд ЯГОНА бошад, на пешгӯинашаванда.
 */
export function newIdempotencyKey(): string {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  if (cryptoRef !== undefined && typeof cryptoRef.randomUUID === "function") {
    return cryptoRef.randomUUID();
  }
  const random = () => Math.floor(Math.random() * 0x100000000).toString(16);
  return `bh-${Date.now().toString(16)}-${random()}-${random()}`;
}

/**
 * Нусхабардорӣ ба clipboard.
 *
 * *** ЧАРО FALLBACK ЛОЗИМ АСТ ***
 * `navigator.clipboard` танҳо дар контексти secure кор мекунад ва дар jsdom
 * умуман нест. Экрани сирр бе тугмаи корӣ маънои онро дошт, ки корбар сиррро
 * дастӣ интихоб мекунад — ва маҳз он ҷо нимаи он гум мешавад.
 *
 * Функсия ҲЕҶ ГОҲ намепартояд ва `false` бармегардонад, то UI битавонад
 * «дастӣ нусха бардоред»-ро гӯяд.
 */
export async function copyText(value: string): Promise<boolean> {
  const clipboard = globalThis.navigator?.clipboard;
  if (clipboard !== undefined && typeof clipboard.writeText === "function") {
    try {
      await clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
