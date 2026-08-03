// Сарҳади оммавии feature-и калкулятори ипотека (Phase 4.10).
//
// Ҳар истеъмолкунандаи берунӣ (route-и `[locale]/mortgage`, корти квартираи
// Phase 4.6) ТАНҲО аз ҳамин ҷо ворид мекунад — вагарна тағйири сохти дохилӣ
// ҳар файли бегонаро мешикаст.

export { MortgageCalculator } from "./MortgageCalculator";
export { MortgageDisclaimer } from "./MortgageDisclaimer";
export { MortgageRequestCta } from "./MortgageRequestCta";
export { AmortizationTable, SCHEDULE_PREVIEW_ROWS } from "./AmortizationTable";
export { MortgageForm } from "./MortgageForm";
export { MortgageSummary } from "./MortgageSummary";

export { annuityPayment, calculateMortgage } from "./calculator";
export {
  DEFAULT_CURRENCY,
  MORTGAGE_CURRENCIES,
  MORTGAGE_DEFAULTS,
  currencyOptions,
  normalizeCurrency,
  resolveMortgageDefaults,
  safePriceValue,
  type MortgageTenantSettings,
} from "./defaults";
export {
  MORTGAGE_QUERY_KEYS,
  mortgageHref,
  parseMortgagePrefill,
  safeApartmentSlug,
  type MortgageHrefOptions,
  type MortgagePrefill,
  type RawSearchParams,
} from "./prefill";
export { MTG, mortgageErrorKey, mortgageMessageKeys } from "./messages";
export { mortgageTranslator, resolveMortgageMessage, type Translate } from "./i18n";
export {
  DOWN_PAYMENT_MODES,
  MAX_ANNUAL_RATE,
  MAX_TERM_MONTHS,
  MORTGAGE_ERROR_CODES,
  MORTGAGE_FIELDS,
  TERM_UNITS,
  type DownPaymentMode,
  type MortgageErrorCode,
  type MortgageField,
  type MortgageInput,
  type MortgageIssue,
  type MortgageOutcome,
  type MortgageResult,
  type MortgageScheduleRow,
  type TermUnit,
} from "./types";
