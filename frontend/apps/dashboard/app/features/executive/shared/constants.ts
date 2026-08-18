// Доимиҳои МАРКАЗИ ИДОРАИ РОҲБАРӢ (Phase 10) — иҷозатҳо, роҳҳо,
// namespace-ҳои нишонаҳо, пешфарзи филтрҳо ва ёварони ФОРМАТ.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит ва функсияҳои СОФ, то ҳам саҳифа ва ҳам тест онро бе дарахти
// React ворид кунанд (ҳамон нақшаи `features/customers/shared/constants.ts`).
//
// *** ҲИСОБ ДАР КЛИЕНТ МАМНӮЪ (§31) ***
// Ҳар рақами роҳбарӣ — маблағ, фоиз, фарқ, тамоюл — аз СЕРВЕР меояд. Ёварони
// поён танҳо ФОРМАТ мекунанд: ҳеҷ ҷамъ, ҳеҷ тақсим, ҳеҷ табдили `Decimal` ба
// `number` барои намоиш.

import { formatDate, formatDecimal, formatMoney, type Locale } from "@buildhub/i18n";

// =============================================================================
// 1. Иҷозатҳо
// =============================================================================
//
// Гейти UI қарори ниҳоӣ НЕСТ — сервер ҳамонро аз нав месанҷад. Ин рӯйхат
// сарҳади НАМОИШ аст: бе `viewFinancial` корбар корти пулро умуман намебинад,
// то ба тугмаи корнакарда назанад.

export const EXECUTIVE_PERMISSIONS = {
  /** Дари вуруд ба модул: бе он ягон саҳифаи `/executive/*` кушода намешавад. */
  view: "executive.view",
  viewCompany: "executive.view_company",
  viewPortfolio: "executive.view_portfolio",
  viewSales: "executive.view_sales",
  viewFinancial: "executive.view_financial",
  viewOperations: "executive.view_operations",
  viewWorkforce: "executive.view_workforce",
  viewCustomers: "executive.view_customers",
  /** Тафсилоти ҳассос: маблағи аҳди мушаххас, музди меҳнат, ҳошияи лоиҳа. */
  viewSensitive: "executive.view_sensitive",
  manageTargets: "executive.manage_targets",
  managePortfolio: "executive.manage_portfolio",
  manageRisks: "executive.manage_risks",
  manageAlerts: "executive.manage_alerts",
  export: "executive.export",
} as const;

export type ExecutivePermission =
  (typeof EXECUTIVE_PERMISSIONS)[keyof typeof EXECUTIVE_PERMISSIONS];

// =============================================================================
// 2. Роҳҳо (§88) — ҳар истиноди UI аз ҳамин ҷо меояд
// =============================================================================
//
// Ҳеҷ саҳифа сатри роҳро дастӣ намесозад: тағйири суроға дар ЯК ҷо мешавад ва
// drill-down-и `KPICard.href` ҳамеша ба ҳамон бахши иҷозатдодашуда меравад.

// *** ЧАРО `company`, `financial` ВА `operations` ИН ҶО НЕСТАНД (Phase 18) ***
// Ҳар се номҳои мавҷи W1 буданд ва саҳифаи мувофиқ ҳеҷ гоҳ сохта нашуд
// (`/executive/company`, `/executive/financial`, `/executive/operations` →
// 404). Ҳеҷ компонент онҳоро render намекард, вале ҳар кас, ки «роҳ аллакай
// ҳаст» гуфта, онҳоро ба `KPICard.href` мегузошт, истиноди мурда месохт.
// Ҷонишинони ВОҚЕӢ дар поён истодаанд: `finance`, `construction`,
// `procurement`, `warehouse`, `quality` — номҳо аз
// `services_sections.SECTION_PERMISSIONS`-и backend.
export const executiveRoutes = {
  home: "/executive",
  overview: "/executive",

  portfolio: "/executive/portfolio",
  portfolioProject: (id: string): string => `/executive/portfolio/${id}`,

  sales: "/executive/sales",
  workforce: "/executive/workforce",
  customers: "/executive/customers",

  // --- бахшҳои аналитикии 10.7/10.8 (§95, §122) ---
  //
  // Ном АЙНАН аз коди БАХШИ backend меояд
  // (`services_sections.SECTION_PERMISSIONS`): `finance`, на `financial`.
  // Як ном дар ду ҷо — як манбаи ҳақиқат.
  finance: "/executive/finance",
  construction: "/executive/construction",
  procurement: "/executive/procurement",
  warehouse: "/executive/warehouse",
  quality: "/executive/quality",

  // --- 10.9 ---
  /** `/executive/trends` — тренди як ченак (§82, §136). */
  trends: "/executive/trends",
  /** `/executive/review` — бастаи баррасии ҳафтагӣ барои ЧОП (§84). */
  review: "/executive/review",

  risks: "/executive/risks",
  risk: (id: string): string => `/executive/risks/${id}`,
  /** `/executive/risks/new` — формаи сабти хавфи нав (Phase 10.5). */
  riskNew: "/executive/risks/new",
  /**
   * `/executive/risk-matrix` — матритсаи 5×5 (§58).
   *
   * Роҳ ҲАМСОНИ роҳи backend аст (`risk-matrix/`), на зерроҳи `risks/`:
   * `/executive/risks/matrix` бо `/executive/risks/{id}` бархӯрд мекард ва
   * Next «matrix»-ро ҳамчун ID мехонд — ҳамон доми `DefaultRouter`-и §11.
   */
  riskMatrix: "/executive/risk-matrix",

  alerts: "/executive/alerts",
  // `alert: (id) => /executive/alerts/{id}` бардошта шуд (Phase 18): саҳифаи
  // ТАФСИЛОТИ огоҳинома вуҷуд надорад — огоҳӣ дар худи ҷадвали `/alerts` ва
  // дар `/inbox` кушода мешавад. Ҳеҷ ҷо истифода намешуд.
  /** `/executive/alerts/rules` — конструктори қоида (§111). */
  alertRules: "/executive/alerts/rules",

  /** `/executive/inbox` — Management Inbox (§66). */
  inbox: "/executive/inbox",

  targets: "/executive/targets",
  reports: "/executive/reports",
} as const;

// =============================================================================
// 2b. Истиноди объекти МАНБАЪ (§132)
// =============================================================================
//
// `services_inbox.SOURCE_URL_TEMPLATES` ҲАМИН ҷадвалро дар backend дорад ва
// банди inbox `url`-и тайёр мегирад. Вале `ExecutiveAlert.source_link` танҳо
// `{type, id}` медиҳад — қарордоди Phase 5–9: роҳи frontend дар backend
// навишта намешавад. Аз ин рӯ ҳамон ҷадвал ин ҷо низ ҳаст.
//
// *** НАВЪИ НОШИНОС `null` МЕГИРАД, НА РОҲИ САХТА ***
// §132 «огоҳии мурда»-ро манъ мекунад: агар мо роҳи тахминӣ месохтем, корбар
// ба 404 мерафт ва фикр мекард, ки объект нест шудааст. `null` ба UI имкон
// медиҳад тугмаро ғайрифаъол кунад ва сабабро бигӯяд.

// *** КАДОМ НАВЪҲО ҚАСДАН ИН ҶО НЕСТАНД (Phase 18) ***
// `alert` (`/executive/alerts/{id}`) ва `project_budget`
// (`/finance/budgets/{id}`) саҳифаи мувофиқ НАДОРАНД. Мувофиқи ҳамон §132-и
// боло, набудани сатр дуруст аст: `executiveSourceHref` `null` бармегардонад
// ва `alerts-view` тугмаи ғайрифаъол бо сабаб нишон медиҳад — на истинод ба
// 404. (Буҷети лоиҳа умуман бо ID-и БУҶЕТ кушода намешавад: экрани воқеӣ
// `/finance/projects/{projectId}/budget` аст ва ID-и дигар мехоҳад.)
export const EXECUTIVE_SOURCE_ROUTES: Readonly<Record<string, (id: string) => string>> = {
  project: (id) => `/executive/projects/${id}`,
  portfolio: (id) => `/executive/portfolio/${id}`,
  risk: (id) => `/executive/risks/${id}`,
  purchase_request: (id) => `/procurement/requests/${id}`,
  // `/procurement/orders/{id}` вуҷуд надорад — папкаи воқеӣ `purchase-orders`
  // аст (ҳамон роҳе, ки `financeRoutes.purchaseOrder` месозад).
  purchase_order: (id) => `/procurement/purchase-orders/${id}`,
  estimate: (id) => `/finance/estimates/${id}`,
  project_contract: (id) => `/finance/contracts/${id}`,
  vendor_invoice: (id) => `/finance/invoices/${id}`,
  change_order: (id) => `/finance/change-orders/${id}`,
};

/** Роҳи объекти манбаъ; навъи ношинос ё ID-и холӣ -> `null` (§132). */
export function executiveSourceHref(
  link: { type?: string | null; id?: string | null } | null | undefined
): string | null {
  const type = link?.type ?? "";
  const id = link?.id ?? "";
  if (type === "" || id === "") return null;
  const build = EXECUTIVE_SOURCE_ROUTES[type];
  return build === undefined ? null : build(id);
}

/** Бахши модул -> иҷозати ХОНИШи он (барои гейти навигатсия). */
export const EXECUTIVE_SECTION_PERMISSIONS: Readonly<Record<string, ExecutivePermission>> = {
  company: EXECUTIVE_PERMISSIONS.viewCompany,
  portfolio: EXECUTIVE_PERMISSIONS.viewPortfolio,
  sales: EXECUTIVE_PERMISSIONS.viewSales,
  financial: EXECUTIVE_PERMISSIONS.viewFinancial,
  operations: EXECUTIVE_PERMISSIONS.viewOperations,
  workforce: EXECUTIVE_PERMISSIONS.viewWorkforce,
  customers: EXECUTIVE_PERMISSIONS.viewCustomers,
  risks: EXECUTIVE_PERMISSIONS.view,
  alerts: EXECUTIVE_PERMISSIONS.view,
  targets: EXECUTIVE_PERMISSIONS.view,
  reports: EXECUTIVE_PERMISSIONS.export,

  // --- бахшҳои 10.7/10.8: АЙНАН `services_sections.SECTION_PERMISSIONS` ---
  //
  // Тести қарордоди api-client ин ҷадвалро бо худи Python дуҷониба муқоиса
  // мекунад (`EXECUTIVE_ANALYTICS_SECTION_PERMISSIONS`). Ин ҷо он ба
  // `ExecutivePermission` баста мешавад, то навиштани коди номавҷуд ҳатто
  // компилятсия нашавад.
  finance: EXECUTIVE_PERMISSIONS.viewFinancial,
  construction: EXECUTIVE_PERMISSIONS.viewOperations,
  procurement: EXECUTIVE_PERMISSIONS.viewOperations,
  warehouse: EXECUTIVE_PERMISSIONS.viewOperations,
  quality: EXECUTIVE_PERMISSIONS.viewOperations,

  // --- 10.9 ---
  // Тренд ва баррасӣ иҷозати ИЛОВАГӢ надоранд: ҳар ченак ва ҳар бахши
  // дохилии онҳо дарвозаи ХУДРО дар СЕРВЕР дорад ва манъшуда умуман
  // намеояд (ченак аз рӯйхат, бахш ҳамчун `null`).
  trends: EXECUTIVE_PERMISSIONS.view,
  review: EXECUTIVE_PERMISSIONS.view,
};

// =============================================================================
// 3. Namespace-ҳои нишонаҳо (§127)
// =============================================================================
//
// Ҳеҷ коди хом дар UI: ҳар enum namespace-и ХУДРО дар `@buildhub/i18n`
// (`executive.*`) дорад. `labels.ts`-и маҳаллӣ ҚАСДАН нест — он kludge-и
// муваққатии Phase 9 буд.

export const EXECUTIVE_NAMESPACES = {
  period: "executive.period",
  targetStatus: "executive.targetStatus",
  healthStatus: "executive.healthStatus",
  healthMetric: "executive.healthMetric",
  riskCategory: "executive.riskCategory",
  riskStatus: "executive.riskStatus",
  riskLevel: "executive.riskLevel",
  riskSource: "executive.riskSource",
  riskVisibility: "executive.riskVisibility",
  mitigationStatus: "executive.mitigationStatus",
  riskLikelihood: "executive.riskLikelihood",
  riskImpact: "executive.riskImpact",
  alertCategory: "executive.alertCategory",
  alertSeverity: "executive.alertSeverity",
  alertStatus: "executive.alertStatus",
  alertOperator: "executive.alertOperator",
  inboxSection: "executive.inboxSection",
  inboxKind: "executive.inbox.kind",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо
// =============================================================================
//
// ҚОИДА: ҳар филтр пешфарзи ХОЛӢ (`""`) дорад, то `useQueryState` онро аз URL
// ҳазф кунад ва `?status=` (холӣ) ба сервер наравад. Истиснои ягона `period`
// аст: экрани роҳбар бе давра маъно надорад ва пешфарзи он `month`-и ошкоро
// мебошад — вагарна сервер давраи «пешфарзи худ»-ро интихоб мекард ва ду
// корбар ду рақами гуногунро як хел мефаҳмиданд.

/** Филтри УМУМИИ ҳар экрани ҷамъбастӣ (dashboard, company, sales …). */
export const EXECUTIVE_FILTER_DEFAULTS = {
  period: "month",
  date_from: "",
  date_to: "",
  project: "",
  branch: "",
};
// Номи `ExecutiveFilterValues` ҚАСДАН гирифта нашуд: он дар `hooks.ts` ба
// шакли `Record<string, QueryStateValue>` (қарордоди generic-и рӯйхат)
// зиндагӣ мекунад ва barrel ҳарду номро содир мекунад.
export type ExecutiveOverviewFilterValues = typeof EXECUTIVE_FILTER_DEFAULTS;

/** Портфели лоиҳаҳо. */
export const PORTFOLIO_FILTER_DEFAULTS = {
  search: "",
  health_status: "",
  project_status: "",
  branch: "",
};
export type PortfolioFilterValues = typeof PORTFOLIO_FILTER_DEFAULTS;

/**
 * Феҳристи хавфҳо — АЙНАН `ExecutiveRiskViewSet.filterset_fields` + `search`.
 *
 * `likelihood`/`impact`-и алоҳида ҚАСДАН нестанд: backend аз рӯи онҳо филтр
 * НАМЕКУНАД. Гузариш аз ҳуҷайраи матритса ба рӯйхат бо `probability`/`impact`
 * дар URL-и саҳифаи МАТРИТСА мемонад, на дар дархости феҳрист.
 */
export const RISK_FILTER_DEFAULTS = {
  search: "",
  status: "",
  level: "",
  category: "",
  project: "",
  source: "",
  visibility: "",
};
export type RiskFilterValues = typeof RISK_FILTER_DEFAULTS;

/** Огоҳиномаҳо — `ExecutiveAlertViewSet.filterset_fields` + `search`. */
export const ALERT_FILTER_DEFAULTS = {
  search: "",
  status: "",
  severity: "",
  category: "",
  project: "",
};
export type AlertFilterValues = typeof ALERT_FILTER_DEFAULTS;

/** Ҳадафҳо. */
export const TARGET_FILTER_DEFAULTS = {
  search: "",
  metric: "",
  period: "",
  status: "",
};
export type TargetFilterValues = typeof TARGET_FILTER_DEFAULTS;

/**
 * Филтрҳои холиро аз дархост мепартояд ва сатрҳои ададро табдил медиҳад.
 *
 * `page`/`page_size` бо `number` мераванд, вагарна DRF сатри «1»-ро мегирифт —
 * ҳамон ёвари `customers/shared/constants.ts`.
 */
export function toQuery(
  // `object`, на `Record<string, unknown>`: `TFilters & {page…}`-и generic
  // index signature надорад ва ба `Record` мувофиқ намешавад.
  params: object,
  numberKeys: readonly string[] = ["page", "page_size"]
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (numberKeys.includes(key)) {
      const parsed = typeof value === "number" ? value : Number.parseInt(String(value), 10);
      if (Number.isFinite(parsed)) result[key] = parsed;
      continue;
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      result[key] = value;
    }
  }
  return result;
}

// =============================================================================
// 5. Ёварони ФОРМАТ (ҳисоб НЕ — танҳо намоиш)
// =============================================================================

/** Матни холии ягона — дар ҳама ҷадвалҳо ва кортҳо айнан ҳамин аломат. */
export const EMPTY_TEXT = "—";

/** Шумораи бутуни сервер (`count`, `open_risks` ва ғ.). */
export function countText(
  locale: Locale,
  value: number | null | undefined,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return formatDecimal(locale, String(Math.trunc(value)), 0);
}

/**
 * Қимати `DecimalString`-и сервер.
 *
 * Сатр ҳеҷ гоҳ ба `number` табдил намеёбад — `formatDecimal` бо BigInt кор
 * мекунад ва дақиқии маблағҳои калон гум намешавад.
 */
export function decimalText(
  locale: Locale,
  value: string | null | undefined,
  digits = 2,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return formatDecimal(locale, value, digits);
}

/** Маблағ бо асъор — асъор ҳамеша аз худи сатри сервер меояд. */
export function moneyText(
  locale: Locale,
  value: string | null | undefined,
  currency: string,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return formatMoney(locale, value, currency);
}

/**
 * Фоизи сервер. Сервер АЛЛАКАЙ фоизро медиҳад (масалан `"12.50"` = 12,5%) —
 * UI онро аз таносуб ҳисоб намекунад.
 */
export function percentText(
  locale: Locale,
  value: string | null | undefined,
  digits = 1,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return `${formatDecimal(locale, value, digits)}%`;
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
