// Харитаи калидҳои i18n-и бахши харита.
//
// ЧАРО ХАРИТА, НА КАЛИДИ МУСТАҚИМ ДАР КОМПОНЕНТ: namespace-и `public.map.*`
// дар пакети `@buildhub/i18n` зиндагӣ мекунад ва номҳои он бо тахмини
// компонент мувофиқ намеояд. Ин ҷо ЯГОНА ҷойест, ки ном ба ном мутобиқ
// мешавад — ҳангоми тағйири луғат танҳо ҳамин файл иваз мешавад.
//
// Ҳар калид дар `__tests__/messages.test.ts` дар ҲАР СЕ забон санҷида
// мешавад: калиди набуда фавран сурх мешавад ва ҳеҷ гоҳ ба саҳифаи оммавӣ
// намебарояд.

export const MAP = {
  // --- саҳифа ---
  pageTitle: "public.map.title",
  pageSubtitle: "public.map.subtitle",
  metaDescription: "public.map.metaDescription",
  disclaimer: "public.map.disclaimer",

  // --- реҷаи намоиш ---
  viewLabel: "public.map.view.label",
  viewMap: "public.map.view.map",
  viewList: "public.map.view.list",

  // --- маркерҳо ---
  markersTitle: "public.map.markers.title",
  markersProjects: "public.map.markers.projects",
  markersOffices: "public.map.markers.offices",
  markersTotal: "public.map.markers.total",
  cluster: "public.map.markers.cluster",
  clusterOpen: "public.map.markers.clusterOpen",
  markerProject: "public.map.markers.project",
  markerOffice: "public.map.markers.office",

  // --- корти пешнамоиш ---
  previewTitle: "public.map.preview.title",
  previewClose: "public.map.preview.close",
  previewAddress: "public.map.preview.address",
  previewStatus: "public.map.preview.status",
  previewAvailableUnits: "public.map.preview.availableUnits",
  previewStartingPrice: "public.map.preview.startingPrice",
  previewPhone: "public.map.preview.phone",
  previewEmail: "public.map.preview.email",
  previewSelect: "public.map.preview.select",

  // --- амалҳо ---
  actionDetails: "public.map.actions.details",
  actionOpenExternal: "public.map.actions.openExternal",
  actionNavigate: "public.map.actions.navigate",
  actionShowOnMap: "public.map.actions.showOnMap",
  externalHint: "public.map.actions.externalHint",

  // --- ҳолатҳо ---
  loading: "public.map.loading",
  emptyTitle: "public.map.empty.title",
  emptyText: "public.map.empty.text",
  errorTitle: "public.map.error.title",
  errorText: "public.map.error.text",
  errorRetry: "public.map.error.retry",

  // --- дастрасӣ ---
  a11yMap: "public.map.a11y.map",
  a11yList: "public.map.a11y.list",
  a11yPreview: "public.map.a11y.preview",
  a11yKeyboardHint: "public.map.a11y.keyboardHint",
  a11yCoordinates: "public.map.a11y.coordinates",
} as const;

/** Тарҷумони калид — ҳамон имзои `translate(locale, key)`-и баста. */
export type Translate = (key: string) => string;
