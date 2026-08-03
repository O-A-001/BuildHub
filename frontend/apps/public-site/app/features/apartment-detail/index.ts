// Barrel-и феатури тафсилоти квартира (Phase 4.6).

export { ApartmentDetail } from "./ApartmentDetail";
export { Gallery } from "./Gallery";
export { FloorPlan } from "./FloorPlan";
export { ShareButton, shareableUrl } from "./ShareButton";
export { fetchApartmentDetail, isApartmentMissing } from "./api";
export type { ApartmentDetailFetcher, ApartmentDetailRequest } from "./api";
export { buildApartmentDetailJsonLd, serializeJsonLd } from "./jsonLd";
export { APD, apartmentDetailMessageKeys } from "./messages";
export type {
  ApartmentBreadcrumb,
  ApartmentBrochure,
  ApartmentDetail as ApartmentDetailData,
  ApartmentDetailError,
  ApartmentDetailResult,
  ApartmentDetailStatus,
  ApartmentFeature,
  ApartmentFloorPlan,
  ApartmentFloorRef,
  ApartmentGalleryImage,
  ApartmentParentSummary,
  ApartmentSimilarItem,
} from "./types";
