// Доимиҳои ПЛАТФОРМАИ SaaS (Phase 11) — иҷозатҳо, роҳҳо, namespace-ҳои
// нишонаҳо ва ёварони ФОРМАТ.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит ва функсияҳои СОФ, то ҳам саҳифа ва ҳам тест онро бе дарахти
// React ворид кунанд (ҳамон нақшаи `features/executive/shared/constants.ts`).
//
// *** ҲИСОБ ДАР КЛИЕНТ МАМНӮЪ ***
// Ҳар маблағ аз сервер ҳамчун `DecimalString` меояд ва ҳеҷ гоҳ ба `number`
// табдил намеёбад: `parseFloat("1250.10")` дар ҷадвали нархнома «1250.0999…»
// медод. Ёварони поён танҳо ФОРМАТ мекунанд.
//
// *** ИСТИСНО: `bytesText` ***
// Ҳаҷми файл ягона рақамест, ки backend онро ҳамчун БАЙТи бутун (`number`)
// медиҳад ва воҳиди хондашаванда танҳо дар UI маъно дорад. Ин ҷо тақсим
// иҷозат дода мешавад, зеро натиҷа НАМОИШ аст, на маълумоти нав.

import { formatDate, formatDecimal, formatMoney, type Locale } from "@buildhub/i18n";

// =============================================================================
// 1. Иҷозатҳо
// =============================================================================
//
// Гейти UI қарори ниҳоӣ НЕСТ — сервер ҳамонро аз нав месанҷад. Ин рӯйхат
// сарҳади НАМОИШ аст: бе `billingView` корбар ҳисобномаҳоро умуман намебинад,
// то ба тугмаи корнакарда назанад.

export const SAAS_PERMISSIONS = {
  /** Дари вуруд: бе он ягон саҳифаи обуна кушода намешавад. */
  view: "subscription.view",
  manage: "subscription.manage",
  billingView: "billing.view",
  billingManage: "billing.manage",
  /** Иваз кардани план — амали ҶУДО аз `manage`: он пул харҷ мекунад. */
  changePlan: "subscription.change",
  usageView: "usage.view",
  companyManage: "company.manage",
} as const;

export type SaasPermission = (typeof SAAS_PERMISSIONS)[keyof typeof SAAS_PERMISSIONS];

// =============================================================================
// 2. Роҳҳо — ҳар истиноди UI аз ҳамин ҷо меояд
// =============================================================================
//
// Ҳеҷ саҳифа сатри роҳро дастӣ намесозад: тағйири суроға дар ЯК ҷо мешавад ва
// ҳар тугмаи «Такмил додан» ҳамеша ба ҳамон каталог меравад.

export const saasRoutes = {
  settings: "/settings",
  billing: "/settings/billing",
  plans: "/settings/billing/plans",
  invoices: "/settings/billing/invoices",
  usage: "/settings/usage",
  company: "/settings/company",
  members: "/settings/company/members",
  security: "/settings/company/security",
  onboarding: "/onboarding",
} as const;

export type SaasRoute = (typeof saasRoutes)[keyof typeof saasRoutes];

// =============================================================================
// 3. Namespace-ҳои луғат
// =============================================================================
//
// Нишонаҳо ва рӯйхатҳо коди хом нишон намедиҳанд (§127): ҳар enum префикси
// худро дорад ва компонент маҳз ҳаминро ба `t()` медиҳад.

export const SAAS_NAMESPACES = {
  subscriptionStatus: "saas.subscriptionStatus",
  billingPeriod: "saas.billingPeriod",
  plan: "saas.plan",
  invoiceStatus: "saas.invoiceStatus",
  paymentStatus: "saas.paymentStatus",
  paymentMethod: "saas.paymentMethod",
  onboardingStep: "saas.onboardingStep",
  onboardingStatus: "saas.onboardingStatus",
  /** Реестрҳои backend — калид шакли `<ns>.<code>.name`-ро дорад, на ҳамвор. */
  feature: "saas.features",
  limit: "saas.limits",
} as const;

export type SaasNamespaceName = (typeof SAAS_NAMESPACES)[keyof typeof SAAS_NAMESPACES];

/**
 * Калиди номи ИМКОНИЯТ ва ҲУДУД — ҳамон қоидае, ки backend месозад.
 *
 * `apps/subscriptions/feature_registry.py` ва `limit_registry.py` калидро аз
 * рӯи қоида месозанд (`saas.features.<code>.name`, `saas.limits.<code>.name`)
 * ва онро дар `name_key`-и ҷавоб мефиристанд. Агар frontend шакли ДИГАР
 * месохт, `name_key`-и сервер ба ҳеҷ тарҷума намерасид ва корбар коди хомро
 * медид (§127). Ин се функсия ҳамон қоидаро дар як ҷо мебанданд.
 */
export function featureNameKey(code: string): string {
  return `${SAAS_NAMESPACES.feature}.${code}.name`;
}

export function featureDescriptionKey(code: string): string {
  return `${SAAS_NAMESPACES.feature}.${code}.description`;
}

export function limitNameKey(code: string): string {
  return `${SAAS_NAMESPACES.limit}.${code}.name`;
}

// =============================================================================
// 4. Ёварони ФОРМАТ (ҳисоб НЕ — танҳо намоиш)
// =============================================================================

/** Матни холии ягона — дар ҳама ҷадвалҳо ва кортҳо айнан ҳамин аломат. */
export const EMPTY_TEXT = "—";

/**
 * Маблағ бо асъор.
 *
 * Қимат ҲАМЕША сатри `DecimalString`-и сервер аст; `formatMoney` бо BigInt кор
 * мекунад ва дақиқии нархнома гум намешавад.
 */
export function moneyText(
  locale: Locale,
  value: string | null | undefined,
  currency: string,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return formatMoney(locale, value, currency);
}

/** Шумораи бутуни сервер (`used`, `limit`, `count`). */
export function countText(
  locale: Locale,
  value: number | null | undefined,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return formatDecimal(locale, String(Math.trunc(value)), 0);
}

/**
 * Фоизи сервер. Сервер АЛЛАКАЙ фоизро медиҳад (`"82.50"` = 82,5%) — UI онро
 * аз таносуб ҳисоб намекунад.
 */
export function percentText(
  locale: Locale,
  value: string | number | null | undefined,
  digits = 1,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  const text = typeof value === "number" ? value.toFixed(digits) : value;
  return `${formatDecimal(locale, text, digits)}%`;
}

/** Сана барои намоиш; қимати холӣ -> fallback. */
export function dateText(
  locale: Locale,
  value: string | null | undefined,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return formatDate(locale, value);
}

/** Зинаҳои ҳаҷм; калиди луғат барои ҳар яке — «GB» ҳам матни тарҷумашаванда аст. */
const BYTE_UNIT_KEYS = ["saas.unit.byte", "saas.unit.kb", "saas.unit.mb", "saas.unit.gb", "saas.unit.tb"] as const;

/**
 * Ҳаҷм (байт) ҳамчун матни хондашаванда.
 *
 * `unitLabel` калиди луғатро ба матн табдил медиҳад — ҳамон `t()`-и саҳифа.
 * Ҳисоб ин ҷо иҷозат дода мешавад, зеро натиҷа НАМОИШ аст: тақсим ба 1024
 * маълумоти навро намесозад ва ба сервер барнамегардад.
 *
 * `null`/`undefined` -> `fallback`; 0 -> «0 Б» (на fallback!), вагарна
 * ширкати нав фикр мекард, ки ҳаҷм умуман ҳисоб нашудааст.
 */
export function bytesText(
  locale: Locale,
  bytes: number | null | undefined,
  unitLabel: (key: string) => string,
  fallback: string = EMPTY_TEXT
): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return fallback;
  const negative = bytes < 0;
  let value = Math.abs(bytes);
  let step = 0;
  while (value >= 1024 && step < BYTE_UNIT_KEYS.length - 1) {
    value /= 1024;
    step += 1;
  }
  // Байтҳо бутунанд; аз КБ боло як рақами каср кофист.
  const digits = step === 0 ? 0 : 1;
  const text = formatDecimal(locale, value.toFixed(digits), digits);
  return `${negative ? "-" : ""}${text} ${unitLabel(BYTE_UNIT_KEYS[step] ?? BYTE_UNIT_KEYS[0])}`;
}

/**
 * Фоизи истифода: `used`/`limit` -> адад 0…∞.
 *
 * `null` ТАНҲО вақте бармегардад, ки ҳудуд УМУМАН НЕСТ (`null`/`undefined`/
 * `NaN`) — фоизи бемаҳдудият маъно надорад ва навор дар он ҳолат пур
 * намешавад.
 *
 * *** ЧАРО ҲУДУДИ `0` ҲОЛО `100` МЕДИҲАД, НА `null` (P1-1) ***
 *
 * Нусхаи пешин `limit <= 0`-ро ба ҳамон `null` мепартофт ва сабаби он
 * дуруст буд — тақсим ба сифр маъно надорад. Вале ОҚИБАТИ он назар аз
 * сабаб гаронтар баромад: `null` дар `UsageMeter` маънои ЯГОНА дорад —
 * «БЕМАҲДУДИЯТ». Яъне плане, ки захираро ТАМОМАН МАНЪ мекунад, ба муштарӣ
 * ҳамчун «бе ҳад» нишон дода мешуд. Дар экрани зинда ин чунин менамуд:
 * «Домейнҳои худӣ 3 · Бемаҳдудият», дар ҳоле ки API маҳз ҳамон лаҳза
 * `{"limit": 0, "percent": 100, "over_limit": true}` медод.
 *
 * Ин мустақим зидди қарордоди backend аст, ки ошкоро навишта шудааст
 * (`services_entitlements.get_limit`): «`0` = тамоман манъ, `None` = бе ҳад.
 * Омехта кардани онҳо ё ҳамаро мебаст, ё ҳамаро мекушод».
 *
 * `100` рақами ихтироъшуда НЕСТ — маҳз ҳамонро сервер мефиристад:
 * `percent = None if limit is None else (current * 100 // limit if limit else 100)`.
 * Мизоҷ акнун ҳамон қоидаро такрор мекунад, на қоидаи ХУДРО.
 */
export function usagePercent(used: number, limit: number | null | undefined): number | null {
  if (limit === null || limit === undefined || !Number.isFinite(limit)) return null;
  if (!Number.isFinite(used)) return null;
  // «Тамоман манъ» — ҳуқуқ нест, яъне навор ҲАМЕША пур аст, ҳатто дар
  // `used === 0`: саволи «чанд фоиз истифода шуд» ин ҷо ҷои
  // «оё умуман ҳуқуқ ҳаст» -ро мегирад.
  if (limit <= 0) return 100;
  return (used / limit) * 100;
}

/**
 * UUID-и версияи 4 барои сарлавҳаи `Idempotency-Key`.
 *
 * `crypto.randomUUID` дар ҳамаи браузерҳои ҳадафӣ ҳаст, вале дар муҳити тест
 * ва дар контексти ғайри-secure он метавонад набошад — ва набудани он набояд
 * амалро вайрон кунад. Fallback сифати криптографӣ надорад ва ба он ниёз ҳам
 * нест: калид танҳо бояд ЯГОНА бошад, на пешгӯинашаванда.
 *
 * Ин ҷо мезияд, на дар саҳифаи алоҳида: ҳоло ду роҳи домен калид талаб
 * мекунанд (`signup/` ва `invitations/`) ва нусхаи дуюми ҳамин функсия дар
 * саҳифаи дуюм маҳз ҳамон ҷоест, ки ду татбиқ бо вақт аз ҳам ҷудо мешаванд.
 */
export function newIdempotencyKey(): string {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  if (cryptoRef !== undefined && typeof cryptoRef.randomUUID === "function") {
    return cryptoRef.randomUUID();
  }
  const random = () => Math.floor(Math.random() * 0x100000000).toString(16);
  return `bh-${Date.now().toString(16)}-${random()}-${random()}`;
}
