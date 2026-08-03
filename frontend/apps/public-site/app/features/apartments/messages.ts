// Харитаи калидҳои i18n-и каталог.
//
// ЧАРО ХАРИТА, НА КАЛИДИ МУСТАҚИМ ДАР КОМПОНЕНТ: namespace-и
// `public.apartments.*` дар пакети `@buildhub/i18n` (agent B2) зиндагӣ
// мекунад ва номҳои он бо тахмини компонент мувофиқ намеояд. Ин ҷо ЯГОНА
// ҷойест, ки ном ба ном мутобиқ мешавад — ҳангоми тағйири луғат танҳо ҳамин
// файл иваз мешавад, на бист компонент.
//
// Ҳар калид дар `__tests__/messages.test.ts` дар ҲАР СЕ забон санҷида
// мешавад: агар калид набошад, тест сурх мешавад ва ҳеҷ гоҳ калиди хом ба
// саҳифаи оммавӣ намебарояд.

/** Калидҳое, ки каталог истифода мебарад. */
export const APT = {
  // --- саҳифа ---
  pageTitle: "public.apartments.title",
  pageSubtitle: "public.apartments.subtitle",
  metaDescription: "public.apartments.metaDescription",

  // --- натиҷаҳо ---
  resultsRegion: "public.apartments.a11y.results",
  resultsTitle: "public.apartments.results.title",
  resultsFound: "public.apartments.results.found",
  loading: "public.apartments.results.loading",

  // --- филтрҳо ---
  filtersTitle: "public.apartments.filters.title",
  filtersOpen: "public.apartments.filters.open",
  drawerTitle: "public.apartments.drawer.title",
  drawerClose: "public.apartments.drawer.close",
  drawerApply: "public.apartments.drawer.apply",
  clearAll: "public.apartments.chips.clearAll",
  any: "public.apartments.filters.any",
  search: "public.apartments.search.label",
  searchPlaceholder: "public.apartments.search.placeholder",
  location: "public.apartments.a11y.filters",
  project: "public.apartments.filters.project",
  building: "public.apartments.filters.building",
  floor: "public.apartments.filters.floor",
  unitType: "public.apartments.filters.unitType",
  rooms: "public.apartments.filters.rooms",
  bedrooms: "public.apartments.filters.bedrooms",
  area: "public.apartments.filters.area",
  price: "public.apartments.filters.price",
  from: "public.apartments.filters.from",
  to: "public.apartments.filters.to",
  currency: "public.apartments.filters.currency",
  currencyRequired: "public.apartments.filters.currencyRequired",
  status: "public.apartments.filters.status",
  /**
   * Ҳолати ПИНҲОН (`show_status=false` -> backend `status: null` медиҳад).
   *
   * Калиди ҷудогона лозим аст, зеро `apartmentStatusKey` барои ҳолати воқеӣ
   * калидро аз худи қимат месозад, вале барои `null` ягон қимат нест — ва
   * тахмини «дастрас» дурӯғи хатарнок мебуд.
   */
  statusHidden: "public.apartments.status.hidden",
  finishing: "public.apartments.filters.finishing",
  orientation: "public.apartments.filters.orientation",
  features: "public.apartments.filters.features",
  availableFrom: "public.apartments.filters.availableFrom",

  // --- чипҳо ---
  chipsTitle: "public.apartments.chips.title",
  chipRemove: "public.apartments.chips.remove",

  // --- тартиб ва намуд ---
  sortLabel: "public.apartments.sort.label",
  pageSizeLabel: "public.apartments.pagination.pageSize",
  viewLabel: "public.apartments.view.label",

  // --- корт ---
  cardFeatured: "public.apartments.card.featured",
  cardUnitNumber: "public.apartments.card.unitNumber",
  cardRooms: "public.apartments.card.rooms",
  // Луғати каталог калиди ҷудогонаи «хобгоҳ/ҳаммом/масоҳати зист» надорад;
  // калидҳои умумии мавҷудаи луғат истифода мешаванд, то ба ҷои матн калиди
  // хом набарояд. Ҳамаашон дар ҳар се забон тарҷума доранд.
  cardBedrooms: "field.bedrooms",
  cardBathrooms: "field.bathrooms",
  cardArea: "public.apartments.card.area",
  cardLivingArea: "field.livingArea",
  cardKitchenArea: "field.kitchenArea",
  cardFloor: "public.apartments.card.floor",
  cardFinishing: "public.apartments.filters.finishing",
  cardOrientation: "public.apartments.filters.orientation",
  cardAvailableFrom: "public.apartments.card.availableFrom",
  cardFeatures: "public.apartments.card.features",
  cardDetails: "public.apartments.card.details",
  // Route-и тафсилот ҳанӯз нест -> CTA-и умумии тамос.
  cardContact: "public.common.contactCta",
  cardNoImage: "public.apartments.card.noImage",

  // --- нарх ва воҳидҳо ---
  priceHidden: "public.apartments.price.hidden",
  priceTotal: "public.apartments.price.total",
  unitArea: "public.apartments.units.area",
  unitPerArea: "public.apartments.units.perArea",

  // --- ҷадвал ---
  tableProject: "public.apartments.card.project",

  // --- саҳифабандӣ ---
  paginationLabel: "public.apartments.a11y.pagination",
  paginationPrevious: "public.apartments.pagination.previous",
  paginationNext: "public.apartments.pagination.next",
  paginationPage: "public.apartments.pagination.page",

  // --- ҳолатҳо ---
  emptyTitle: "public.apartments.empty.title",
  emptyText: "public.apartments.empty.text",
  errorTitle: "public.apartments.error.title",
  errorText: "public.apartments.error.text",
  errorRetry: "public.apartments.error.retry",
} as const;

export type ApartmentMessageKey = (typeof APT)[keyof typeof APT];

/**
 * Коди хатои backend -> калиди матн.
 *
 * Кодҳои нашинохта ба матни умумии `errorText` мераванд: корбари оммавӣ
 * набояд коди дохилиро бубинад.
 */
export const APARTMENT_ERROR_KEYS: Readonly<Record<string, string>> = {
  apartment_catalog_invalid_filter: "public.apartments.error.invalidFilter",
  apartment_catalog_invalid_sort: "public.apartments.error.invalidSort",
  apartment_catalog_page_out_of_range: "public.apartments.pagination.outOfRange",
  apartment_preview_invalid: "public.apartments.error.text",
  apartment_preview_expired: "public.apartments.error.text",
  network_error: "error.network_error",
};

/** Калиди матни хато. */
export function apartmentErrorKey(code: string): string {
  return APARTMENT_ERROR_KEYS[code] ?? APT.errorText;
}

/** Ҳамаи калидҳои истифодашаванда — барои тести пуррагӣ. */
export function apartmentMessageKeys(): string[] {
  return [...new Set([...Object.values(APT), ...Object.values(APARTMENT_ERROR_KEYS)])];
}
