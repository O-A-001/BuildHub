// Сарҳади оммавии бахши «Тамос ва офисҳо» (Phase 4.13).
//
// Саҳифаҳо ТАНҲО аз ҳамин файл ворид мекунанд — ҳамон намунаи
// `../map/index.ts` ва `../apartments/index.ts`: сохтори дохилии бахш метавонад
// тағйир ёбад, вале қарордоди он дар як ҷо мемонад.

export { ContactForm } from "./ContactForm";
export { OfficeCard } from "./OfficeCard";
export { OfficeMap, toMapLocation } from "./OfficeMap";
export { OfficesView } from "./OfficesView";

export { fetchOffices, newIdempotencyKey, submitInquiry, OFFICES_REVALIDATE_SECONDS } from "./api";
export {
  ABOUT,
  ABOUT_VALUES,
  CONTACT,
  officeTypeKey,
  resolveTranslate,
  topicKey,
  weekdayKey,
  type Translate,
} from "./messages";
export {
  addressLine,
  formErrorKey,
  hasContactBlock,
  hasPublicCoordinates,
  hoursText,
  mailtoHref,
  sortedHours,
  telHref,
  weekdayText,
} from "./format";
export {
  INQUIRY_TOPICS,
  isInquiryResponse,
  isPublicOfficesResponse,
  type ContactApiResult,
  type InquiryRequest,
  type InquiryResponse,
  type InquiryTopic,
  type OfficeHours,
  type OfficeType,
  type PublicOffice,
  type PublicOfficesResponse,
} from "./types";
