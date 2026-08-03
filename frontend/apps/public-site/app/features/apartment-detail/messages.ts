// Харитаи калидҳои i18n-и саҳифаи тафсилот.
//
// ҲАМОН намунаи `features/apartments/messages.ts`: ЯГОНА ҷойе, ки номи
// компонент ба номи калиди луғат мутобиқ мешавад. Ҳангоми тағйири луғат танҳо
// ҳамин файл иваз мешавад.
//
// Ҳар калид дар `__tests__/messages.test.ts` дар ҲАР СЕ забон санҷида мешавад:
// калиди набуда фавран сурх мешавад ва ҳеҷ гоҳ калиди хом ба саҳифаи оммавӣ
// намебарояд.

export const APD = {
  // --- саҳифа ---
  metaDescription: "public.apartments.detail.metaDescription",
  backToCatalog: "public.apartments.detail.backToCatalog",
  breadcrumb: "public.apartments.detail.breadcrumb",
  catalogTitle: "public.apartments.title",

  // --- бахшҳо ---
  overview: "public.apartments.detail.overview",
  characteristics: "public.apartments.detail.characteristics",
  features: "public.apartments.detail.features",
  parents: "public.apartments.detail.parents",

  // --- галерея ---
  galleryTitle: "public.apartments.detail.gallery.title",
  galleryOpen: "public.apartments.detail.gallery.open",
  galleryClose: "public.apartments.detail.gallery.close",
  galleryNext: "public.apartments.detail.gallery.next",
  galleryPrevious: "public.apartments.detail.gallery.previous",
  galleryCounter: "public.apartments.detail.gallery.counter",
  galleryThumbnails: "public.apartments.detail.gallery.thumbnails",
  galleryEmpty: "public.apartments.detail.gallery.empty",
  galleryDialog: "public.apartments.detail.gallery.dialog",

  // --- нақша ---
  planTitle: "public.apartments.detail.floorPlan.title",
  planZoomIn: "public.apartments.detail.floorPlan.zoomIn",
  planZoomOut: "public.apartments.detail.floorPlan.zoomOut",
  planReset: "public.apartments.detail.floorPlan.reset",
  planEmpty: "public.apartments.detail.floorPlan.empty",
  planHint: "public.apartments.detail.floorPlan.hint",

  // --- нишондиҳандаҳо ---
  factsTitle: "public.apartments.detail.facts.title",
  factBathrooms: "public.apartments.detail.facts.bathrooms",
  factBalconies: "public.apartments.detail.facts.balconies",
  factBalconyArea: "public.apartments.detail.facts.balconyArea",
  factTerraceArea: "public.apartments.detail.facts.terraceArea",
  factCeilingHeight: "public.apartments.detail.facts.ceilingHeight",
  factViewType: "public.apartments.detail.facts.viewType",
  factUnitType: "public.apartments.detail.facts.unitType",
  factCategory: "public.apartments.detail.facts.category",
  factAccessible: "public.apartments.detail.facts.accessible",
  factFurnished: "public.apartments.detail.facts.furnished",
  factCorner: "public.apartments.detail.facts.corner",
  factDuplex: "public.apartments.detail.facts.duplex",
  valueYes: "public.apartments.detail.value.yes",
  valueNo: "public.apartments.detail.value.no",

  // Калидҳои муштарак бо каталог — такрор сохта намешавад.
  factRooms: "public.apartments.card.rooms",
  factBedrooms: "field.bedrooms",
  factArea: "public.apartments.card.area",
  factLivingArea: "field.livingArea",
  factKitchenArea: "field.kitchenArea",
  factFloor: "public.apartments.card.floor",
  factFinishing: "public.apartments.filters.finishing",
  factOrientation: "public.apartments.filters.orientation",
  factAvailableFrom: "public.apartments.card.availableFrom",
  factUnitNumber: "public.apartments.card.unitNumber",
  project: "public.apartments.filters.project",
  building: "public.apartments.filters.building",
  priceHidden: "public.apartments.price.hidden",
  pricePerM2: "public.apartments.units.perArea",
  unitArea: "public.apartments.units.area",
  noImage: "public.apartments.card.noImage",
  featured: "public.apartments.card.featured",

  // --- амалҳо ---
  ctaTitle: "public.apartments.detail.cta.title",
  ctaContact: "public.apartments.detail.cta.contact",
  ctaCall: "public.apartments.detail.cta.call",
  ctaEmail: "public.apartments.detail.cta.email",
  shareLabel: "public.apartments.detail.share.label",
  shareCopy: "public.apartments.detail.share.copy",
  shareCopied: "public.apartments.detail.share.copied",
  brochureTitle: "public.apartments.detail.brochure.title",
  brochureDownload: "public.apartments.detail.brochure.download",

  // --- монандҳо ---
  similarTitle: "public.apartments.detail.similar.title",
  similarEmpty: "public.apartments.detail.similar.empty",

  // --- ҳолатҳо ---
  notFoundTitle: "public.apartments.detail.notFound.title",
  notFoundText: "public.apartments.detail.notFound.text",
} as const;

export type ApartmentDetailMessageKey = (typeof APD)[keyof typeof APD];

/** Ҳамаи калидҳои истифодашаванда — барои тести пуррагӣ. */
export function apartmentDetailMessageKeys(): string[] {
  return [...new Set(Object.values(APD))];
}
