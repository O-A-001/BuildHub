"use client";

// Қабати ЯГОНАИ рӯйдодҳои каталоги хонаҳо (Phase 4.5 §54).
//
// ЧАРО ЯК ФАЙЛ: ҳар компонент метавонист `window.gtag(...)`-ро мустақиман
// даъват кунад, вале он гоҳ ҳеҷ кас кафолат дода наметавонист, ки ба
// tracker-и беруна матни ҷустуҷӯ ё телефони муштарӣ намеравад. Ин ҷо ЯГОНА
// дарвоза аст ва он бо allowlist кор мекунад:
//
//   * номи рӯйдод — аз рӯйхати сарбаста (§54, ҳашт рӯйдод);
//   * калидҳои payload — аз рӯйхати сарбаста;
//   * ҚИМАТҲО низ — аз рӯйхати сарбаста (категорияи филтр, сатили шумора,
//     сарчашма, sort/view) ё идентификатори оммавии шакли қатъӣ.
//
// Бинобар ин ҳатто агар даъваткунанда хато карда матни хомро диҳад, он ба
// sink НАМЕРАСАД — калид партофта мешавад. Ин на «одоб», балки инвариантест,
// ки тест онро исбот мекунад.
//
// МЕЪМОРИИ МАВҶУДА (Phase 4.1) ТАКРОР НАМЕШАВАД: идентификаторҳои tracker
// аллакай аз `PublicSiteSettings.analytics` тавассути bootstrap меоянд
// (`ANALYTICS_KEYS`-и backend — маҳз ҳамон чор калид). Ин ҷо танҳо онҳо
// хонда мешаванд; ҳеҷ манбаи нави танзимот сохта намешавад.

import { useEffect, useMemo, useRef, type RefObject } from "react";

import {
  APARTMENT_SORTS,
  APARTMENT_VIEWS,
  type ApartmentSort,
  type ApartmentView,
} from "./apartmentQuery";

// --- Рӯйдодҳо ---------------------------------------------------------------

/** Ҳашт рӯйдоди §54 — рӯйхати сарбаста, ҳеҷ номи дигар қабул намешавад. */
export const APARTMENT_ANALYTICS_EVENTS = [
  "apartment_catalog_view",
  "apartment_filter_apply",
  "apartment_filter_clear",
  "apartment_sort_change",
  "apartment_view_mode_change",
  "apartment_card_impression",
  "apartment_card_click",
  "apartment_phone_click",
] as const;

/**
 * Рӯйдодҳои модулҳои Phase 4.7–4.13 — ҲАМОН қабат, ҳамон се allowlist.
 *
 * ЧАРО ИН ҶО, НА ДАР ҲАР МОДУЛ: агар ҷустуҷӯ, харита, ипотека, интихобшуда,
 * муқоиса ва форма ҳар кадом дарвозаи худро месохтанд, шаш ҷои гуногун пайдо
 * мешуд, ки метавонистанд матни ҷустуҷӯ, координати корбар ё телефони муштарӣ
 * ба tracker диҳанд. Ин ҷо ЯГОНА дарвоза аст ва ҳамон қоида кор мекунад:
 *
 *   * матни ҷустуҷӯ ҲЕҶ ГОҲ намеравад — танҳо `filters: ["search"]` ва
 *     `result_bucket` (сатили шумора);
 *   * маблағи ипотека, фоиз ва мӯҳлат намераванд — фақат худи рӯйдод;
 *   * ном/телефон/email-и форма намеравад — фақат «форма кушода/фиристода шуд»;
 *   * координати корбар намеравад — фақат `apartment_id`-и оммавӣ.
 *
 * Рӯйхат САРБАСТА аст: номи берун аз он `buildApartmentAnalyticsPayload`-ро
 * `null` мекунад ва ҳеҷ чиз ба sink намерасад.
 */
export const PUBLIC_MODULE_ANALYTICS_EVENTS = [
  // 4.7 — ҷустуҷӯи умумӣ
  "search_perform",
  "search_result_click",
  // 4.8 — харита ва ҷойгиршавӣ
  "map_open",
  "map_marker_click",
  // 4.10 — ипотека
  "mortgage_calculate",
  "mortgage_request_click",
  // 4.11 — интихобшуда ва муқоиса
  "favorite_add",
  "favorite_remove",
  "compare_add",
  "compare_remove",
  "compare_open",
  // 4.9 / 4.13 — формаҳои оммавӣ
  "inquiry_open",
  "inquiry_submit",
  "reservation_request_submit",
] as const;

/** Ҳамаи рӯйдодҳои иҷозатдодаи сайти оммавӣ (каталог + модулҳо). */
export const PUBLIC_ANALYTICS_EVENTS = [
  ...APARTMENT_ANALYTICS_EVENTS,
  ...PUBLIC_MODULE_ANALYTICS_EVENTS,
] as const;

export type ApartmentAnalyticsEvent = (typeof PUBLIC_ANALYTICS_EVENTS)[number];

/** Танҳо рӯйдодҳои каталог (нигоҳ дошта шуд — қарордоди §54-и Phase 4.5). */
export type ApartmentCatalogAnalyticsEvent = (typeof APARTMENT_ANALYTICS_EVENTS)[number];

export type PublicModuleAnalyticsEvent = (typeof PUBLIC_MODULE_ANALYTICS_EVENTS)[number];

const EVENT_SET: ReadonlySet<string> = new Set(PUBLIC_ANALYTICS_EVENTS);

// --- Сатили шумораи натиҷа --------------------------------------------------

/**
 * Сатилҳои §54.
 *
 * Шумораи ДАҚИҚи натиҷа ба tracker намеравад: дар омехта бо филтрҳо он
 * метавонад як tenant-и хурдро ва ҳатто як хонаи мушаххасро ошкор кунад.
 * Сатил ба таҳлил кофист.
 */
export const APARTMENT_RESULT_BUCKETS = ["0", "1-10", "11-50", "51-200", "200+"] as const;

export type ApartmentResultBucket = (typeof APARTMENT_RESULT_BUCKETS)[number];

const BUCKET_SET: ReadonlySet<string> = new Set(APARTMENT_RESULT_BUCKETS);

/**
 * Шумора -> сатил.
 *
 * `NaN` ва қимати манфӣ ҳамчун «0» ҳисоб мешаванд (ҳолати бехатар: ҳеҷ гоҳ
 * сатили калон нишон дода намешавад); ҳар қимати аз 200 калон — «200+».
 */
export function apartmentResultBucket(count: number): ApartmentResultBucket {
  if (Number.isNaN(count) || count <= 0) return "0";
  if (count <= 10) return "1-10";
  if (count <= 50) return "11-50";
  if (count <= 200) return "51-200";
  return "200+";
}

// --- Категорияҳои филтр -----------------------------------------------------

/**
 * НОМҲОи филтр — маҳз ҳамон майдонҳои `ApartmentFilterState`-и
 * `lib/apartmentQuery.ts` (бе `sort`/`page`/`page_size`/`view`).
 *
 * Ба tracker ТАНҲО ном меравад: «корбар филтри нархро истифода бурд», на
 * «корбар 480000 TJS-ро ҷустуҷӯ кард». Қимати дақиқи нарх/масоҳат/ҷустуҷӯ
 * маълумоти рафтории муштарии мушаххас аст ва §54 онро манъ мекунад.
 */
export const APARTMENT_FILTER_CATEGORIES = [
  "search",
  "project",
  "building",
  "floor",
  "unit_type",
  "rooms",
  "bedrooms",
  "min_area",
  "max_area",
  "min_price",
  "max_price",
  "currency",
  "status",
  "finishing",
  "orientation",
  "features",
  "available_from",
] as const;

export type ApartmentFilterCategory = (typeof APARTMENT_FILTER_CATEGORIES)[number];

const FILTER_CATEGORY_SET: ReadonlySet<string> = new Set(APARTMENT_FILTER_CATEGORIES);

// --- Сарчашмаҳо -------------------------------------------------------------

/** Ҷои интерфейс, ки рӯйдодро ба вуҷуд овард (§54 — «сарчашма»). */
export const APARTMENT_ANALYTICS_SOURCES = [
  "catalog",
  "toolbar",
  "filter_panel",
  "filter_drawer",
  "active_chips",
  "grid",
  "list",
] as const;

/**
 * Сарчашмаҳои модулҳои 4.7–4.13.
 *
 * Сарчашма ба таҳлил мегӯяд «рӯйдод аз КУҶО омад», на «корбар кӣ буд» — маҳз
 * барои ҳамин ин рӯйхат низ сарбаста аст: сатри озод метавонист роҳи саҳифа
 * ва бо он параметрҳои шахсиро ба tracker бурда бошад.
 */
export const PUBLIC_MODULE_ANALYTICS_SOURCES = [
  "search",
  "search_results",
  "map",
  "mortgage",
  "favorites",
  "compare",
  "inquiry",
  "reservation",
  "apartment_detail",
  "project_detail",
  "building_detail",
  "header",
  "footer",
  "offices",
] as const;

/** Ҳамаи сарчашмаҳои иҷозатдода. */
export const PUBLIC_ANALYTICS_SOURCES = [
  ...APARTMENT_ANALYTICS_SOURCES,
  ...PUBLIC_MODULE_ANALYTICS_SOURCES,
] as const;

export type ApartmentAnalyticsSource = (typeof PUBLIC_ANALYTICS_SOURCES)[number];

const SOURCE_SET: ReadonlySet<string> = new Set(PUBLIC_ANALYTICS_SOURCES);

// --- Provider-ҳо ------------------------------------------------------------

/**
 * Калидҳои иҷозатдодаи tracker — АЙНАН `ANALYTICS_KEYS`-и
 * `backend/apps/public_site/validators.py`. Backend аллакай ҳамаи калидҳои
 * дигарро (аз ҷумла secret-ҳо) аз ҷавоби оммавӣ мебарорад; ин ҷо ҳамон
 * allowlist такрор мешавад, то калиди тасодуфӣ ба sink нарасад.
 */
export const ANALYTICS_PROVIDER_KEYS = [
  "google_analytics_id",
  "google_tag_manager_id",
  "yandex_metrika_id",
  "facebook_pixel_id",
] as const;

export type AnalyticsProviderKey = (typeof ANALYTICS_PROVIDER_KEYS)[number];

export interface AnalyticsProvider {
  key: AnalyticsProviderKey;
  id: string;
}

/** Идентификатори tracker: сатри кӯтоҳи бе фосила (`G-XXXX`, `12345678`). */
const PROVIDER_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;

/**
 * Блоки `bootstrap.analytics` -> рӯйхати provider-ҳои воқеӣ.
 *
 * Шакли нодуруст, калиди бегона ё ID-и холӣ ҳамеша партофта мешавад: натиҷаи
 * холӣ маънои «analytics хомӯш» дорад ва ҳамин ҳолати ПЕШФАРЗ аст.
 */
export function resolveAnalyticsProviders(analytics: unknown): AnalyticsProvider[] {
  if (typeof analytics !== "object" || analytics === null) return [];
  const source = analytics as Record<string, unknown>;
  const providers: AnalyticsProvider[] = [];
  for (const key of ANALYTICS_PROVIDER_KEYS) {
    const raw = source[key];
    if (typeof raw !== "string") continue;
    const id = raw.trim();
    if (id === "" || !PROVIDER_ID_RE.test(id)) continue;
    providers.push({ key, id });
  }
  return providers;
}

// --- Consent ----------------------------------------------------------------

/**
 * Cookie-и розигӣ.
 *
 * Дар BuildHub ҳоло банери consent НЕСТ. Ин НЕ сабаби «муваққатан ҳама чизро
 * фиристодан» аст, балки баръакс: hook-и consent аз аввал бо ҳолати бехатари
 * ПЕШФАРЗ сохта мешавад — набудани розигии ошкоро маънои ХОМӮШ дорад.
 * Вақте банер илова шавад, он танҳо ҳамин cookie-ро менависад ва ҳеҷ сатри
 * ин файл тағйир намеёбад. Ҳеҷ TODO-и холӣ намемонад — рафтор ҳозир пурра
 * муайян ва санҷидашуда аст.
 */
export const ANALYTICS_CONSENT_COOKIE = "bh.public.analytics-consent";

export type AnalyticsConsent = "granted" | "denied" | "unknown";

interface ConsentEnvironment {
  cookie?: string | null;
  /** `navigator.doNotTrack` ё муодили он. */
  doNotTrack?: string | null;
}

/** Cookie-и розигиро аз сатри `document.cookie` мехонад. */
function consentFromCookie(cookie: string | null | undefined): AnalyticsConsent {
  if (typeof cookie !== "string" || cookie === "") return "unknown";
  for (const pair of cookie.split(";")) {
    const separator = pair.indexOf("=");
    if (separator === -1) continue;
    const name = pair.slice(0, separator).trim();
    if (name !== ANALYTICS_CONSENT_COOKIE) continue;
    const value = pair.slice(separator + 1).trim();
    if (value === "granted") return "granted";
    if (value === "denied") return "denied";
    return "unknown";
  }
  return "unknown";
}

/**
 * Ҳолати розигии ҷорӣ.
 *
 * `Do Not Track` ҳамеша бартарӣ дорад: агар браузер ошкоро гуфта бошад, ки
 * пайгирӣ намехоҳад, ҳатто cookie-и `granted` инро бекор карда наметавонад.
 */
export function readAnalyticsConsent(environment?: ConsentEnvironment): AnalyticsConsent {
  const context: ConsentEnvironment =
    environment ??
    (typeof document === "undefined"
      ? {}
      : {
          cookie: document.cookie,
          doNotTrack:
            typeof navigator === "undefined" ? null : (navigator.doNotTrack ?? null),
        });
  if (context.doNotTrack === "1" || context.doNotTrack === "yes") return "denied";
  return consentFromCookie(context.cookie);
}

// --- Payload ----------------------------------------------------------------

/**
 * Шакли ниҳоии рӯйдод.
 *
 * Ҳамаи майдонҳо ё идентификатори оммавӣ мебошанд, ё қимати рӯйхати сарбаста.
 * Ҳеҷ майдони матни озод вуҷуд НАДОРАД — маҳз аз ҳамин сабаб матни ҷустуҷӯ,
 * телефон, email ё token ҷои техникии баромадан надоранд.
 */
export interface ApartmentAnalyticsPayload {
  event: ApartmentAnalyticsEvent;
  /** UUID-и ОММАВИИ tenant (`bootstrap.tenant.public_id`). */
  tenant_id: string;
  source: ApartmentAnalyticsSource;
  /** `public_id`-и оммавии хона (танҳо барои рӯйдодҳои корт). */
  apartment_id?: string;
  /** НОМҲОи филтрҳои истифодашуда (на қиматҳо). */
  filters?: ApartmentFilterCategory[];
  result_bucket?: ApartmentResultBucket;
  sort?: ApartmentSort;
  view?: ApartmentView;
}

/** Ҳамаи калидҳои иҷозатдодаи payload — рӯйхати сарбаста. */
export const APARTMENT_ANALYTICS_PAYLOAD_KEYS = [
  "event",
  "tenant_id",
  "source",
  "apartment_id",
  "filters",
  "result_bucket",
  "sort",
  "view",
] as const;

/** Он чизе, ки даъваткунанда медиҳад (метавонад «ифлос» бошад). */
export interface ApartmentAnalyticsInput {
  source: ApartmentAnalyticsSource | string;
  apartmentId?: string | null;
  /** Номҳои филтр; ҳар номи ношинос партофта мешавад. */
  filters?: readonly string[] | null;
  resultCount?: number | null;
  sort?: string | null;
  view?: string | null;
}

/** Идентификатори оммавӣ: UUID ё slug-и техникӣ, БЕ фосила ва аломати матнӣ. */
const PUBLIC_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

function safePublicId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return PUBLIC_ID_RE.test(trimmed) ? trimmed : null;
}

function safeFilters(values: readonly string[] | null | undefined): ApartmentFilterCategory[] {
  if (!Array.isArray(values)) return [];
  const unique: ApartmentFilterCategory[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    if (!FILTER_CATEGORY_SET.has(value)) continue;
    const category = value as ApartmentFilterCategory;
    if (!unique.includes(category)) unique.push(category);
  }
  // Тартиби устувор: ҳамон тартиби рӯйхати каноникӣ, то ду сессия бо ҳамон
  // филтрҳо ду шакли гуногуни рӯйдод надиҳанд.
  return APARTMENT_FILTER_CATEGORIES.filter((category) => unique.includes(category));
}

/**
 * Payload-и бехатарро месозад ё `null` бармегардонад.
 *
 * `null` вақте: рӯйдоди ношинос, tenant-и нодуруст ё сарчашмаи ношинос —
 * яъне ҳолате, ки рӯйдод маънои таҳлилӣ надорад ва фиристодани он танҳо
 * хатар меовард.
 */
export function buildApartmentAnalyticsPayload(
  event: string,
  tenantId: string,
  input: ApartmentAnalyticsInput,
): ApartmentAnalyticsPayload | null {
  if (!EVENT_SET.has(event)) return null;
  const tenant = safePublicId(tenantId);
  if (tenant === null) return null;
  if (typeof input.source !== "string" || !SOURCE_SET.has(input.source)) return null;

  const payload: ApartmentAnalyticsPayload = {
    event: event as ApartmentAnalyticsEvent,
    tenant_id: tenant,
    source: input.source as ApartmentAnalyticsSource,
  };

  const apartmentId = safePublicId(input.apartmentId);
  if (apartmentId !== null) payload.apartment_id = apartmentId;

  const filters = safeFilters(input.filters);
  if (filters.length > 0) payload.filters = filters;

  if (typeof input.resultCount === "number") {
    const bucket = apartmentResultBucket(input.resultCount);
    if (BUCKET_SET.has(bucket)) payload.result_bucket = bucket;
  }

  if (typeof input.sort === "string" && (APARTMENT_SORTS as readonly string[]).includes(input.sort)) {
    payload.sort = input.sort as ApartmentSort;
  }
  if (typeof input.view === "string" && (APARTMENT_VIEWS as readonly string[]).includes(input.view)) {
    payload.view = input.view as ApartmentView;
  }
  return payload;
}

// --- Sink -------------------------------------------------------------------

export type ApartmentAnalyticsSink = (payload: ApartmentAnalyticsPayload) => void;

interface AnalyticsGlobals {
  dataLayer?: unknown;
  gtag?: unknown;
  ym?: unknown;
  fbq?: unknown;
}

/**
 * Рӯйдодро ба tracker-и воқеӣ мебарорад.
 *
 * Агар script-и provider ҳанӯз/умуман бор нашуда бошад, ҳеҷ гуна global
 * вуҷуд надорад — дар ин ҳолат no-op мешавад: ҳеҷ хато партофта намешавад ва
 * ҳеҷ чиз ба console навишта намешавад (log худаш метавонист payload-ро дар
 * муҳити бегона ошкор кунад).
 */
function dispatchToProviders(
  providers: readonly AnalyticsProvider[],
  payload: ApartmentAnalyticsPayload,
  scope: AnalyticsGlobals,
): void {
  const { event, ...params } = payload;
  for (const provider of providers) {
    try {
      if (provider.key === "google_tag_manager_id") {
        const layer = scope.dataLayer;
        if (Array.isArray(layer)) layer.push({ event, ...params });
        continue;
      }
      if (provider.key === "google_analytics_id") {
        const gtag = scope.gtag;
        if (typeof gtag === "function") {
          (gtag as (...args: unknown[]) => void)("event", event, params);
        }
        continue;
      }
      if (provider.key === "yandex_metrika_id") {
        const ym = scope.ym;
        if (typeof ym === "function") {
          (ym as (...args: unknown[]) => void)(provider.id, "reachGoal", event, params);
        }
        continue;
      }
      const fbq = scope.fbq;
      if (typeof fbq === "function") {
        (fbq as (...args: unknown[]) => void)("trackCustom", event, params);
      }
    } catch {
      // Хатои tracker-и беруна ҳеҷ гоҳ ба саҳифаи муштарӣ намерасад.
    }
  }
}

// --- Контроллер -------------------------------------------------------------

export interface ApartmentAnalyticsConfig {
  /** `bootstrap.tenant.public_id`. */
  tenantId: string;
  /** `bootstrap.analytics` — ҳамон шакле, ки backend медиҳад. */
  analytics: unknown;
  /** Пешфарз `process.env.NODE_ENV`. */
  environment?: string;
  /** Пешфарз — аз cookie/`Do Not Track`. */
  consent?: AnalyticsConsent;
  /** Тазриқи sink — дар тест иваз мешавад, дар маҳсулот пешфарз. */
  sink?: ApartmentAnalyticsSink | null;
}

export interface ApartmentAnalytics {
  /** Оё рӯйдодҳо воқеан мераванд? */
  readonly enabled: boolean;
  readonly providers: readonly AnalyticsProvider[];
  catalogView(input: ApartmentAnalyticsInput): void;
  filterApply(input: ApartmentAnalyticsInput): void;
  filterClear(input: ApartmentAnalyticsInput): void;
  sortChange(input: ApartmentAnalyticsInput): void;
  viewModeChange(input: ApartmentAnalyticsInput): void;
  cardImpression(input: ApartmentAnalyticsInput): void;
  cardClick(input: ApartmentAnalyticsInput): void;
  phoneClick(input: ApartmentAnalyticsInput): void;
  /**
   * Рӯйдоди модулҳои 4.7–4.13 (ҷустуҷӯ, харита, ипотека, интихобшуда,
   * муқоиса, форма).
   *
   * ЯГОНА дари воридшавӣ барои ҳамаи модулҳо аст ва айнан ҳамон се allowlist-ро
   * мегузаронад — ном, калидҳо ва ҚИМАТҲО. Номи берун аз
   * `PUBLIC_MODULE_ANALYTICS_EVENTS` ХОМӮШОНА партофта мешавад (`false`
   * бармегардад), то даъваткунандаи хатокор саҳифаро нашиканад ва ҳамзамон
   * ҳеҷ маълумот берун наравад.
   *
   * Бармегардонад: оё рӯйдод воқеан фиристода шуд.
   */
  track(event: PublicModuleAnalyticsEvent, input: ApartmentAnalyticsInput): boolean;
  /**
   * Хотираи impression-ро тоза мекунад.
   *
   * Даъват мешавад вақте маҷмӯи натиҷа воқеан ИВАЗ мешавад (филтр/саҳифа).
   * Бе ин, скроли такрорӣ ба ҳамон корт рӯйдоди нав намедод — ва маҳз ҳамин
   * ҳам мехоҳем: як намоиш = як impression.
   */
  resetImpressions(): void;
}

/** Контроллери «мурда» — ҳамаи методҳо no-op. */
function disabledAnalytics(providers: readonly AnalyticsProvider[]): ApartmentAnalytics {
  const noop = (): void => {};
  return {
    enabled: false,
    providers,
    catalogView: noop,
    filterApply: noop,
    filterClear: noop,
    sortChange: noop,
    viewModeChange: noop,
    cardImpression: noop,
    cardClick: noop,
    phoneClick: noop,
    track: () => false,
    resetImpressions: noop,
  };
}

const MODULE_EVENT_SET: ReadonlySet<string> = new Set(PUBLIC_MODULE_ANALYTICS_EVENTS);

/**
 * Оё analytics бояд фаъол бошад?
 *
 * СЕ шарт ҳамзамон: (1) tenant ақаллан як tracker-и эътибордор эълон кардааст
 * (§22-и Phase 4.1 — манбаи ягона `PublicSiteSettings.analytics`);
 * (2) муҳит `production` — дар dev/test/preview ҳеҷ гоҳ ба tracker-и воқеӣ
 * маълумот намеравад; (3) розигии ошкоро дода шудааст.
 */
export function isApartmentAnalyticsEnabled(config: ApartmentAnalyticsConfig): boolean {
  const environment = config.environment ?? process.env.NODE_ENV;
  if (environment !== "production") return false;
  if (safePublicId(config.tenantId) === null) return false;
  if ((config.consent ?? readAnalyticsConsent()) !== "granted") return false;
  return resolveAnalyticsProviders(config.analytics).length > 0;
}

/** Қабати рӯйдодҳо барои як tenant. */
export function createApartmentAnalytics(
  config: ApartmentAnalyticsConfig,
): ApartmentAnalytics {
  const providers = resolveAnalyticsProviders(config.analytics);
  if (!isApartmentAnalyticsEnabled(config)) return disabledAnalytics(providers);

  const tenantId = config.tenantId.trim();
  const sink: ApartmentAnalyticsSink =
    config.sink ??
    ((payload) => {
      if (typeof window === "undefined") return;
      dispatchToProviders(providers, payload, window as unknown as AnalyticsGlobals);
    });

  const send = (event: ApartmentAnalyticsEvent, input: ApartmentAnalyticsInput): void => {
    const payload = buildApartmentAnalyticsPayload(event, tenantId, input);
    if (payload === null) return;
    try {
      sink(payload);
    } catch {
      // Ҳамон қоида: хатои sink саҳифаро намешиканад.
    }
  };

  const seen = new Set<string>();

  return {
    enabled: true,
    providers,
    catalogView: (input) => send("apartment_catalog_view", input),
    filterApply: (input) => {
      // Танҳо вақте ақаллан як КАТЕГОРИЯи филтри шинохта ҳаст: тағйири
      // `sort`/`view`/`page` рӯйдоди филтр НЕСТ, он рӯйдоди худро дорад.
      if (safeFilters(input.filters).length === 0) return;
      send("apartment_filter_apply", input);
    },
    filterClear: (input) => send("apartment_filter_clear", input),
    sortChange: (input) => send("apartment_sort_change", input),
    viewModeChange: (input) => send("apartment_view_mode_change", input),
    cardImpression: (input) => {
      const apartmentId = safePublicId(input.apartmentId);
      if (apartmentId === null) return;
      if (seen.has(apartmentId)) return;
      seen.add(apartmentId);
      send("apartment_card_impression", input);
    },
    cardClick: (input) => send("apartment_card_click", input),
    phoneClick: (input) => send("apartment_phone_click", input),
    track: (event, input) => {
      // Дарвозаи дуқабата: ин ҷо ТАНҲО рӯйдоди модул қабул мешавад (рӯйдоди
      // каталог методи худро дорад ва бо `track` такрор намешавад), баъд
      // худи `buildApartmentAnalyticsPayload` allowlist-ро месанҷад.
      if (!MODULE_EVENT_SET.has(event)) return false;
      const payload = buildApartmentAnalyticsPayload(event, tenantId, input);
      if (payload === null) return false;
      try {
        sink(payload);
      } catch {
        // Ҳамон қоида: хатои sink саҳифаро намешиканад.
      }
      return true;
    },
    resetImpressions: () => seen.clear(),
  };
}

// --- Ёварҳои DOM ------------------------------------------------------------

/** Атрибуте, ки элементи корт/сатрро ба хонаи мушаххас мебандад. */
export const APARTMENT_ID_ATTRIBUTE = "data-apartment-id";

const APARTMENT_ID_SELECTOR = `[${APARTMENT_ID_ATTRIBUTE}]`;
const PHONE_SELECTOR = 'a[href^="tel:"]';

/**
 * Барои элементи пахсшуда мегӯяд, ки кадом рӯйдод лозим аст.
 *
 * `tel:` ҳамеша `phone` аст (ва рӯйдоди корт ТАКРОР намешавад — вагарна як
 * пахш ду рӯйдод медод). Худи рақами телефон ҳеҷ гоҳ ба payload намеравад:
 * танҳо `apartment_id`-и корти дарбаргиранда.
 */
export function apartmentClickTarget(
  element: Element | null,
): { kind: "phone" | "card"; apartmentId: string | null } | null {
  if (element === null) return null;
  const phone = element.closest(PHONE_SELECTOR);
  if (phone !== null) {
    return {
      kind: "phone",
      apartmentId: safePublicId(phone.closest(APARTMENT_ID_SELECTOR)?.getAttribute(APARTMENT_ID_ATTRIBUTE)),
    };
  }
  const card = element.closest(APARTMENT_ID_SELECTOR);
  if (card === null) return null;
  return { kind: "card", apartmentId: safePublicId(card.getAttribute(APARTMENT_ID_ATTRIBUTE)) };
}

// --- Hook-ҳои React ---------------------------------------------------------

/** Контроллери устувор барои умри компонент. */
export function useApartmentAnalytics(
  config: ApartmentAnalyticsConfig,
): ApartmentAnalytics {
  const { tenantId, analytics, environment, consent, sink } = config;
  return useMemo(
    () =>
      createApartmentAnalytics({
        tenantId,
        analytics,
        ...(environment === undefined ? {} : { environment }),
        ...(consent === undefined ? {} : { consent }),
        ...(sink === undefined ? {} : { sink }),
      }),
    [tenantId, analytics, environment, consent, sink],
  );
}

export interface ApartmentCardTrackingOptions {
  analytics: ApartmentAnalytics;
  /** Ҳудуде, ки кортҳо дар он render мешаванд. */
  containerRef: RefObject<HTMLElement | null>;
  source: ApartmentAnalyticsSource;
  /** Калиди устувори маҷмӯи ҷорӣ (id-ҳои render-шуда) — вобастагии effect. */
  itemsKey: string;
  resultCount: number;
}

/**
 * Impression ва пахши кортҳо — БЕ тағйири худи кортҳо.
 *
 * ЧАРО ДЕЛЕГАТСИЯ: агар ҳар корт `onClick`/`ref`-и худро мегирифт, ҳар
 * компоненти рӯйхат (тӯр, ҷадвал, ва ҳар намуди ояндаи 4.6) бояд prop-ҳои
 * analytics-ро мегузаронд. Ин ҷо ЯГОНА шунаванда дар ҳудуди натиҷаҳо
 * мешинад ва элементҳоро аз рӯи `data-apartment-id` мешиносад.
 *
 * IntersectionObserver мавҷуд набошад (браузери кӯҳна, SSR-hydration,
 * муҳити тест) — элементҳои ҳозира ЯКБОР ҳамчун дидашуда ҳисоб мешаванд.
 * Такрор ба ҳар ҳол ғайриимкон аст: хотираи impression дар контроллер аст.
 */
export function useApartmentCardTracking(options: ApartmentCardTrackingOptions): void {
  const { analytics, containerRef, source, itemsKey, resultCount } = options;
  // Шумораи натиҷа ба вобастагиҳо дохил намешавад: он бояд ба рӯйдод ҳамроҳ
  // шавад, вале тағйираш набояд шунавандаро аз нав васл кунад.
  const countRef = useRef(resultCount);
  countRef.current = resultCount;
  const sourceRef = useRef(source);
  sourceRef.current = source;

  useEffect(() => {
    const container = containerRef.current;
    if (container === null || !analytics.enabled) return;

    const onClick = (event: Event): void => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const hit = apartmentClickTarget(target);
      if (hit === null) return;
      const input: ApartmentAnalyticsInput = {
        source: sourceRef.current,
        apartmentId: hit.apartmentId,
        resultCount: countRef.current,
      };
      if (hit.kind === "phone") analytics.phoneClick(input);
      else analytics.cardClick(input);
    };
    container.addEventListener("click", onClick);

    const elements = Array.from(container.querySelectorAll(APARTMENT_ID_SELECTOR));
    const impression = (element: Element): void => {
      analytics.cardImpression({
        source: sourceRef.current,
        apartmentId: element.getAttribute(APARTMENT_ID_ATTRIBUTE),
        resultCount: countRef.current,
      });
    };

    if (typeof IntersectionObserver === "undefined") {
      for (const element of elements) impression(element);
      return () => container.removeEventListener("click", onClick);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          impression(entry.target);
          // Як бор дида шуд — дигар мушоҳида лозим нест (сарфи CPU ва
          // кафолати иловагӣ бар зидди такрор).
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.5 },
    );
    for (const element of elements) observer.observe(element);

    return () => {
      observer.disconnect();
      container.removeEventListener("click", onClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analytics, containerRef, itemsKey]);
}
