// Харитаи калидҳои i18n-и дилхоҳҳо ва муқоиса.
//
// Ҳамон намунаи `../apartments/messages.ts`: ЯГОНА ҷойе, ки номи калиди
// луғатро бо истифодаи компонент мутобиқ мекунад. Матнҳо дар
// `packages/i18n/src/public/favorites.ts` зиндагӣ мекунанд.
//
// Калидҳои `public.apartments.*` ҚАСДАН такрор карда намешаванд: ҳолат, нарх,
// ороиш ва самт аллакай дар луғати каталог тарҷума доранд ва нусхаи дуюм
// хатари ду матни гуногун барои як маъноро месохт.

export const FAV = {
  // --- саҳифаи дилхоҳҳо ---
  title: "public.favorites.title",
  subtitle: "public.favorites.subtitle",
  metaDescription: "public.favorites.metaDescription",
  listLabel: "public.favorites.a11y.list",
  count: "public.favorites.count",
  clearAll: "public.favorites.clearAll",
  emptyTitle: "public.favorites.empty.title",
  emptyText: "public.favorites.empty.text",
  emptyCta: "public.favorites.empty.cta",

  // --- тугмаи дилхоҳ ---
  add: "public.favorites.add",
  remove: "public.favorites.remove",
  limitReached: "public.favorites.limit",

  // --- ҳолатҳо ---
  loading: "public.favorites.loading",
  errorTitle: "public.favorites.error.title",
  errorText: "public.favorites.error.text",
  errorRetry: "public.favorites.error.retry",
  noticeRemoved: "public.favorites.notice.removed",
  noticeVolatile: "public.favorites.notice.volatile",
  statusRegion: "public.favorites.a11y.status",

  // --- корт ---
  cardDetails: "public.favorites.card.details",
  cardNoImage: "public.favorites.card.noImage",
  cardCompare: "public.favorites.card.compare",

  // --- муқоиса ---
  compareTitle: "public.favorites.compare.title",
  compareSubtitle: "public.favorites.compare.subtitle",
  compareMetaDescription: "public.favorites.compare.metaDescription",
  compareAdd: "public.favorites.compare.add",
  compareRemove: "public.favorites.compare.remove",
  compareLimit: "public.favorites.compare.limit",
  compareMin: "public.favorites.compare.min",
  compareClearAll: "public.favorites.compare.clearAll",
  compareEmptyTitle: "public.favorites.compare.empty.title",
  compareEmptyText: "public.favorites.compare.empty.text",
  compareOpen: "public.favorites.compare.open",
  compareTable: "public.favorites.compare.table",
  compareScrollHint: "public.favorites.compare.scrollHint",
  compareShareLabel: "public.favorites.compare.share.label",
  compareShareCopy: "public.favorites.compare.share.copy",
  compareShareCopied: "public.favorites.compare.share.copied",
  compareShareFailed: "public.favorites.compare.share.failed",
  compareNoValue: "public.favorites.compare.noValue",

  // --- сатрҳои ҷадвали муқоиса ---
  rowApartment: "public.favorites.compare.row.apartment",
  rowProject: "public.favorites.compare.row.project",
  rowBuilding: "public.favorites.compare.row.building",
  rowFloor: "public.favorites.compare.row.floor",
  rowRooms: "public.favorites.compare.row.rooms",
  rowBedrooms: "public.favorites.compare.row.bedrooms",
  rowBathrooms: "public.favorites.compare.row.bathrooms",
  rowTotalArea: "public.favorites.compare.row.totalArea",
  rowLivingArea: "public.favorites.compare.row.livingArea",
  rowKitchenArea: "public.favorites.compare.row.kitchenArea",
  rowPrice: "public.favorites.compare.row.price",
  rowPricePerM2: "public.favorites.compare.row.pricePerM2",
  rowStatus: "public.favorites.compare.row.status",
  rowFinishing: "public.favorites.compare.row.finishing",
  rowBalconies: "public.favorites.compare.row.balconies",
  rowOrientation: "public.favorites.compare.row.orientation",
  rowFeatures: "public.favorites.compare.row.features",
} as const;

export type FavoritesMessageKey = (typeof FAV)[keyof typeof FAV];

/** Калидҳои луғати каталог, ки такрор карда намешаванд. */
export const APARTMENT_KEYS = {
  statusHidden: "public.apartments.status.hidden",
  priceHidden: "public.apartments.price.hidden",
  unitArea: "public.apartments.units.area",
  unitPerArea: "public.apartments.units.perArea",
} as const;

/** Ҳамаи калидҳои истифодашаванда — барои тести пуррагӣ. */
export function favoritesMessageKeys(): string[] {
  return [...new Set(Object.values(FAV))];
}
