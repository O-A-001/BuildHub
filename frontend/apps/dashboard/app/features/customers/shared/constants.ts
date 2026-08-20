// Доимиҳои мизи кории МУШТАРИЁН (Phase 9) — иҷозатҳо, роҳҳо, namespace-ҳои
// нишонаҳо ва пешфарзи филтрҳо.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит, то ҳам саҳифа ва ҳам тест онро бе дарахти React ворид
// кунанд (ҳамон нақшаи `features/workforce/people/constants.ts`).

// =============================================================================
// 1. Иҷозатҳо — АЙНАН аз `required_permissions`-и `apps/portal/views_staff_*.py`
// =============================================================================

export const CUSTOMERS_PERMISSIONS = {
  /** Хондани ҳама чиз: рӯйхат, тафсилот, шартнома, нақша, пардохт, дархост. */
  view: "customers.view",
  /** PII-и кушода: телефон, почта ва `reference`-и пардохт. */
  viewSensitive: "customers.view_sensitive",
  /** CRUD-и профил, ҳолати портал ВА рӯйхати объектҳо (`properties` низ!). */
  manage: "customers.manage",
  invite: "customers.invite",
  manageContracts: "customers.manage_contracts",
  manageDocuments: "customers.manage_documents",
  manageInstallments: "customers.manage_installments",
  /** Сабт, тақсим ва РАД кардани пардохт + баррасии далел. */
  managePayments: "customers.manage_payments",
  /** ТАНҲО тасдиқ ва сторно — маҳз онҳо тавозунро тағйир медиҳанд. */
  confirmPayments: "customers.confirm_payments",
  manageRequests: "customers.manage_requests",
  manageProgressPublication: "customers.manage_progress_publication",
  /** Checklist, нуқсҳо, ҳуҷҷат, гузариш, вохӯрӣ ва қабули тарафи корманд. */
  manageHandover: "customers.manage_handover",
  manageWarranty: "customers.manage_warranty",
} as const;

export type CustomersPermission =
  (typeof CUSTOMERS_PERMISSIONS)[keyof typeof CUSTOMERS_PERMISSIONS];

// =============================================================================
// 2. Роҳҳо (§21) — ҳар истиноди UI аз ҳамин ҷо меояд
// =============================================================================

export const customersRoutes = {
  home: "/customers",
  list: "/customers",
  customer: (id: string): string => `/customers/${id}`,
  customerTab: (id: string, tab: string): string => `/customers/${id}?tab=${tab}`,
  /**
   * Нашри пешрафт ЗЕРИ `/customers/` меистад, на дар `/construction/`.
   *
   * Сабаб: сарҳади иҷозат. Ин экран бо `customers.manage_progress_publication`
   * кор мекунад ва ҷавоби он маҳз он чизест, ки ХАРИДОР дар портал мебинад —
   * яъне он навбати ИНТИШОР ба муштарӣ аст, на пешрафти дохилии сохтмон
   * (он дар `/construction/` мемонад ва ҳамчун `source_snapshot` истифода
   * мешавад). Гузоштани он дар `/construction/` як бахшро бо ду системаи
   * иҷозат мекард.
   */
  progressPublications: "/customers/progress-publications",
  /**
   * Сиёсати супоридан дар `/settings/`, на дар `/customers/`.
   *
   * Сабаб: он ба ҲЕҶ як муштарӣ тааллуқ надорад — он танзими сатҳи ШИРКАТ
   * аст (як сатр барои tenant). Гузоштани он дар кортаи муштарӣ маънои онро
   * медод, ки корманд онро аз рӯи як муштарии тасодуфӣ ҷустуҷӯ мекунад.
   */
  handoverPolicy: "/settings/handover",
} as const;

// =============================================================================
// 3. Namespace-ҳои нишонаҳо
// =============================================================================
//
// Аксарашон ба луғати АЛЛАКАЙ МАВҶУДАи `@buildhub/i18n` (`customerPortal.*`)
// ишора мекунанд — ҳамон кодҳои enum дар ҳарду сарҳад як хел ном доранд.
// Танҳо онҳое, ки харидор ҳеҷ гоҳ намебинад (ҳолати портал, ҳолати нашр),
// дар луғати маҳаллии `labels.ts` зиндагӣ мекунанд.

export const CUSTOMERS_NAMESPACES = {
  portalStatus: "customers.portalStatus",
  publicationStatus: "customers.publicationStatus",
  propertyStatus: "customerPortal.properties.status",
  propertyRole: "customerPortal.properties.role",
  contractStatus: "customerPortal.contracts.status",
  contractType: "customerPortal.contracts.type",
  contractParty: "customerPortal.contracts.party",
  documentType: "customerPortal.documents.type",
  documentVisibility: "customerPortal.documents.visibility",
  planStatus: "customerPortal.installments.planStatus",
  planFrequency: "customerPortal.installments.frequency",
  scheduleStatus: "customerPortal.installments.status",
  paymentStatus: "customerPortal.payments.status",
  paymentMethod: "customerPortal.payments.method",
  proofStatus: "customerPortal.proofs.status",
  requestStatus: "customerPortal.requests.status",
  requestType: "customerPortal.requests.type",
  requestPriority: "customerPortal.requests.priority",
  language: "customerPortal.common.language",
  handoverStatus: "customerPortal.handover.status",
  handoverAppointmentStatus: "customerPortal.handover.appointmentStatus",
  handoverResult: "customerPortal.handover.result",
  handoverBlocker: "customerPortal.handover.blocker",
  // Кафолат: ҳар СЕ луғат аллакай дар `@buildhub/i18n` ҳастанд, зеро ҳамон
  // кодҳо дар сарҳади ХАРИДОР низ намоён мешаванд (`customerPortal.warranty.*`).
  // Такрори онҳо дар `labels.ts` ду тарҷумаи ҷудогонаи як код месохт ва
  // корманду харидор як ҳолатро бо ду ном мехонданд.
  warrantyType: "customerPortal.warranty.type",
  warrantyRequestStatus: "customerPortal.warranty.status",
  warrantyRequestCategory: "customerPortal.warranty.category",
  timelineKind: "customers.timelineKind",
  // Сиёсати пардохти супоридан — луғати МАҲАЛЛӢ (`labels.ts`), зеро муштарӣ
  // онро ҳеҷ гоҳ намебинад ва дар `customerPortal.*` ҷои он нест.
  handoverPaymentPolicy: "customers.handoverPolicy.payment",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо (номҳо АЙНАН аз `filterset_fields`-и backend)
// =============================================================================
//
// ҚОИДА: ҳар филтр пешфарзи ХОЛӢ (`""`) дорад, то `useQueryState` онро аз URL
// ҳазф кунад ва `?portal_status=` (холӣ) ба сервер наравад.

/** `CustomerViewSet` — `portal_status`, `preferred_language`, `search`. */
export const CUSTOMER_FILTER_DEFAULTS = {
  search: "",
  portal_status: "",
  preferred_language: "",
};
export type CustomerFilterValues = typeof CUSTOMER_FILTER_DEFAULTS;

/** `CustomerProgressPublicationViewSet.filterset_fields`. */
export const PUBLICATION_FILTER_DEFAULTS = {
  search: "",
  publication_status: "",
  project: "",
  building: "",
};
export type PublicationFilterValues = typeof PUBLICATION_FILTER_DEFAULTS;

/**
 * Филтрҳои холиро аз дархост мепартояд ва сатрҳои adad-ро табдил медиҳад.
 *
 * `page`/`page_size` бо `number` мераванд, вагарна DRF `?page=1&page=1` ё
 * сатри «1» мегирифт — ҳамон ёвари `workforce/people/constants.ts`.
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
