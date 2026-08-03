// Сарҳади оммавии feature-и формаҳои оммавӣ (Phase 4.9).
//
// Ҳар истеъмолкунандаи берунӣ (саҳифаи тафсилоти квартира, саҳифаи лоиҳа,
// саҳифаи «Тамос») ТАНҲО аз ҳамин ҷо ворид мекунад — вагарна тағйири сохти
// дохилӣ файлҳои бегонаро мешикаст.

export { InquiryForm, type InquiryFormProps } from "./InquiryForm";
export { InquirySuccess, type InquirySuccessProps } from "./InquirySuccess";
export {
  ApartmentReservation,
  type ApartmentReservationProps,
} from "./ApartmentReservation";

export {
  INQUIRY_PATHS,
  buildRequestBody,
  createIdempotencyKey,
  currentSourcePage,
  submitInquiry,
  type SubmitOptions,
  type SubmitOutcome,
} from "./api";

export {
  INQ,
  INQUIRY_MESSAGES,
  inquiryErrorKey,
  inquiryMessageKeys,
  inquiryOptionKey,
  inquiryServerErrorKey,
} from "./messages";

export { inquiryTranslator, resolveInquiryMessage, type Translate } from "./i18n";

export {
  CONTACT_TIMES,
  FINANCING_TYPES,
  INQUIRY_FIELDS,
  INQUIRY_KINDS,
  INQUIRY_LANGUAGES,
  INQUIRY_TOPICS,
  type ContactTime,
  type FinancingType,
  type InquiryErrors,
  type InquiryField,
  type InquiryFormValue,
  type InquiryKind,
  type InquiryLanguage,
  type InquirySubmissionError,
  type InquirySubmissionResult,
  type InquiryTopic,
} from "./types";

export {
  FIELD_ORDER,
  MAX_MESSAGE_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
  emptyInquiryValue,
  firstErrorField,
  hasErrors,
  isValidEmail,
  isValidPhone,
  phoneDigits,
  validateInquiry,
} from "./validation";
