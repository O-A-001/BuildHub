// Каталоги ПЛАНҲО дар консоли платформа — `/api/v1/platform/plans/…`
// (`PlatformPlanSerializer`, `PlatformPlanCreateSerializer`,
// `PlatformPlanUpdateSerializer`, `PlatformPlanReorderSerializer`).
//
// *** ЧАРО ҲАР НОМ ПРЕФИКСИ `Platform` ДОРАД ***
// `packages/types/src/index.ts` ҳам `./saas`, ҳам `./platform`-ро содир
// мекунад ва домени `saas` аллакай `Plan`, `PlanFilters` ва ғ. дорад (каталоги
// ОММАВӢ, `GET /api/v1/plans/`). Ҳамон далели `serializers_plans.py`-и Python:
// ду синфи ҳамном компоненти хэшдор месохт. Дар TypeScript ин ҳатто сахттар
// аст — `export *`-и такрорӣ хатои компилятсия медиҳад.
//
// *** ЧАРО ЯК ТИПИ ХОНИШ ВА ЯК ТИПИ НАВИШТАН ***
// `PlatformPlanSerializer` майдонҳое дорад, ки дар бадани дархост маъно
// надоранд ва набояд дошта бошанд (`is_archived`, `active_subscriptions`,
// `archived_at`). Як типи муштарак бо `Partial<…>` ҳамон фарқро пинҳон
// мекард ва рӯзе яке аз онҳо ба бадани `PATCH` мебаромад — маҳз ҳамон
// қароре, ки backend бо ду синфи ҷудо гирифтааст.
//
// *** ЧАРО DELETE ДАР ИН ФАЙЛ ҲЕҶ ТИП НАДОРАД ***
// `apps/platform_admin/urls.py` барои план `DELETE` УМУМАН эълон намекунад
// (405). Ягона роҳи хориҷкунӣ `POST plans/{id}/archive/` аст ва
// `Plan.delete()`-и модел `ValidationError` мепартояд. Типи «ҳазф» ин ҷо
// ваъдаи дурӯғ мебуд.

import type { DecimalString, ISODateTime, UUID } from "../index";

/**
 * `BillingPeriod`-и `apps/subscriptions/models.py`.
 *
 * Ду вариант, на се: нархномаи маҳсулот маҳз ҳамин дуро дорад. Тести
 * қарордод онро бо `textChoices(MODELS, "BillingPeriod")` муқоиса мекунад.
 */
export const PLATFORM_BILLING_PERIODS = ["monthly", "annual"] as const;

export type PlatformBillingPeriod = (typeof PLATFORM_BILLING_PERIODS)[number];

/**
 * `{feature: bool}` — калидҳо аз `feature_registry.FEATURE_CODES`.
 *
 * *** ЧАРО `Record<string, boolean>`, НА `Record<FeatureCode, boolean>` ***
 * Ҷавоби сервер маҳз он чизест, ки дар JSON-и план навишта шудааст, на
 * снапшоти ПУРРАИ реестр: `plan.entitlements or {}` танҳо калидҳои ошкоро
 * гузошташударо дорад. Типи қатъӣ (ҳар 14 калид ҳатмӣ) саҳифаро маҷбур
 * мекард, ки калиди набударо ҳамчун хато бихонад, дар ҳоле ки набудани он
 * маънои оддии `false`-ро дорад. Рӯйхати кодҳо барои UI аз `FEATURE_CODES`-и
 * `../saas/common` гирифта мешавад — он ҳамон реестри Python аст ва тести
 * қарордоди `saas` онро месанҷад.
 */
export type PlatformPlanEntitlements = Record<string, boolean>;

/**
 * `{limit: int | null}` — калидҳо аз `limit_registry.LIMIT_CODES`.
 *
 * *** `null` ≠ `0` ***
 * `services_plans.validate_limits` `None`-ро ҚАСДАН нигоҳ медорад: дар
 * `services_entitlements.get_limit` `None` маънои БЕМАҲДУДИЯТ ва `0` маънои
 * «тамоман манъ»-ро дорад. Гузоштани `number` (бе `| null`) UI-ро маҷбур
 * мекард, ки холиро ба `0` табдил диҳад — яъне плани `enterprise` ба плани
 * комилан баста мубаддал мешуд.
 */
export type PlatformPlanLimits = Record<string, number | null>;

/**
 * Сатри план дар панел — `PlatformPlanSerializer`.
 *
 * Пул ҳамеша `DecimalString`: `DecimalField(16, 2)` сатр мефиристад ва
 * `parseFloat("149.90") * 12` рақами дигар медиҳад. Ин домен ҳеҷ ҷо пулро ба
 * `number` табдил намедиҳад.
 */
export interface PlatformPlan {
  id: UUID;
  code: string;
  name: string;
  description: string;
  billing_period: PlatformBillingPeriod;
  monthly_price: DecimalString;
  annual_price: DecimalString;
  currency: string;
  trial_days: number;
  is_public: boolean;
  is_active: boolean;
  sort_order: number;
  entitlements: PlatformPlanEntitlements;
  limits: PlatformPlanLimits;
  archived_at: ISODateTime | null;
  is_archived: boolean;
  /**
   * Шумораи обунаҳои ЗИНДА бо ин план.
   *
   * Сервис архивро МАНЪ намекунад, вале маҳз ин рақам қарорро огоҳона
   * мекунад — UI онро дар диалоги тасдиқ ошкоро нишон медиҳад.
   */
  active_subscriptions: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Бадани `POST /platform/plans/` ва `PATCH /platform/plans/{id}/`.
 *
 * *** ЧАРО ҲАМА МАЙДОН ИХТИЁРӢ, ҒАЙР АЗ ҲЕҶ КАДОМ ***
 * `PlatformPlanCreateSerializer` танҳо `code` ва `name`-ро ҳатмӣ мекунад,
 * вале `PlatformPlanUpdateSerializer` ҳеҷ кадомро. Як тип бо `code?` ҳарду
 * ҳолатро мепӯшонад ва ду типи қариб якхела намесозад; муҳаррири UI худаш
 * `code`-ро ҳангоми САХТАН ҳатмӣ мекунад ва ҳангоми ТАҲРИР умуман
 * намефиристад (ниг. поён).
 *
 * *** `code` ПАС АЗ САХТАН ТАҒЙИРНОПАЗИР АСТ ***
 * `services_plans.update_plan` коди дигарро бо 400 (`validation_error`,
 * `{field: "code", code: "immutable"}`) рад мекунад — сабаб дар он аст, ки
 * `Subscription.plan_code` ва `BillingInvoice.plan_code` нусхаи МУНҶАМИДи
 * ҳамин сатранд. Аз ин рӯ муҳаррир ҳангоми таҳрир `code`-ро УМУМАН ба бадан
 * намегузорад, на танҳо майдонро ғайрифаъол мекунад.
 */
export interface PlatformPlanWriteBody {
  code?: string;
  name?: string;
  description?: string;
  billing_period?: PlatformBillingPeriod;
  monthly_price?: DecimalString;
  annual_price?: DecimalString;
  currency?: string;
  trial_days?: number;
  is_public?: boolean;
  is_active?: boolean;
  sort_order?: number;
  entitlements?: PlatformPlanEntitlements;
  limits?: PlatformPlanLimits;
}

/** Бадани `POST /platform/plans/{id}/archive/` — `PlatformPlanArchiveSerializer`. */
export interface PlatformPlanArchiveBody {
  reason?: string;
}

/** Як унсури `items` дар `POST /platform/plans/reorder/`. */
export interface PlatformPlanReorderItem {
  id: UUID;
  sort_order: number;
}

/**
 * Бадани `POST /platform/plans/reorder/`.
 *
 * `items` ҲАМЕША пур аст (`allow_empty=False` дар serializer): рӯйхати холӣ
 * 400 мегирад ва ҳеҷ маъно надорад.
 */
export interface PlatformPlanReorderBody {
  items: PlatformPlanReorderItem[];
}

/**
 * Филтрҳои `GET /platform/plans/` — маҳз ҳамон калидҳое, ки
 * `services_plans.plan_queryset` мехонад.
 *
 * `archived` се ҳолат дорад: `undefined` (ҳама, ҳам архившуда), `true`
 * (танҳо архившуда), `false` (танҳо фаъол). `_as_bool` ҳамин се ҳолатро
 * мешиносад ва омехтани онҳо рӯйхати комилан дигар медод.
 */
export interface PlatformPlanFilters {
  archived?: boolean;
  is_public?: boolean;
  is_active?: boolean;
  billing_period?: PlatformBillingPeriod | "";
  search?: string;
  q?: string;
  page?: number;
  page_size?: number;
}
