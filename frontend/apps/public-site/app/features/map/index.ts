// Сарҳади оммавии бахши харита (Phase 4.8).
//
// `MapCanvas` ҚАСДАН аз ин ҷо содир НАМЕШАВАД: ягона роҳи воридоти он
// `import()`-и динамикии дохили `LocationsExplorer` аст. Агар он ин ҷо
// содир мешуд, ҳар воридкунандаи barrel коди харитаро ба bundle-и худ
// мекашид ва ваъдаи «ҳеҷ JS дар саҳифаҳои бе харита» вайрон мешуд.

export { fetchPublicLocations, isAbortedLocationsError } from "./api";
export type { LocationsFetcher, LocationsRequestOptions } from "./api";
export { LocationList } from "./LocationList";
export { LocationPreview } from "./LocationPreview";
export { LocationsExplorer } from "./LocationsExplorer";
export type { LocationsExplorerProps, LocationsView } from "./LocationsExplorer";
export { MAP } from "./messages";
export type { Translate } from "./messages";
export {
  boundsOf,
  centerOf,
  clusterLocations,
  fitBounds,
  formatCoordinates,
  project,
} from "./geo";
export type { LocationCluster, ViewportPosition } from "./geo";
export {
  allLocations,
  isPublicLocationsResponse,
} from "./types";
export type {
  MapBounds,
  MapLocation,
  MapMarkerKind,
  MapPoint,
  OfficeLocation,
  ProjectLocation,
  PublicLocationsResponse,
} from "./types";
