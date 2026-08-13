// Barrel-и типҳои КОНСОЛИ ПЛАТФОРМА (Phase 11 — `/api/v1/platform/**`).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5/7/8/9/10/11) ***
// `./common` типҳои БАЗАВИИ `packages/types/src/index.ts`-ро (`UUID`,
// `ISODateTime`, `DecimalString`) `import type` мекунад. Агар barrel
// `export *` мекард, реша alias-и худро аз нав содир мекард ва TypeScript
// `TS2303: Circular definition of import alias` медод. Аз ин рӯ ҳар ном
// ошкоро номбар мешавад ва `export type` аз `export`-и қиматҳо ҶУДО меистад.

export type {
  PlatformCompanyStatus,
  PlatformCurrency,
  PlatformErrorCode,
  PlatformPermissionCode,
  PlatformRecurringRevenue,
  PlatformRole,
  PlatformSubscriptionStatus,
  PlatformSuspensionAction,
  PlatformUsageMetric,
} from "./common";
export {
  PLATFORM_COMPANY_STATUSES,
  PLATFORM_ERROR_CODES,
  PLATFORM_PERMISSION_CODES,
  PLATFORM_ROLE_PERMISSIONS,
  PLATFORM_ROLES,
  PLATFORM_SUBSCRIPTION_STATUSES,
  PLATFORM_SUSPENSION_ACTIONS,
  PLATFORM_USAGE_METRICS,
  SUPPORT_SESSION_DEFAULT_TTL_MINUTES,
  SUPPORT_SESSION_MAX_TTL_MINUTES,
} from "./common";

export type {
  PlatformCompanyCounters,
  PlatformDashboard,
  PlatformSubscriptionCounters,
} from "./dashboard";

export type {
  PlatformCompanyAuditRow,
  PlatformCompanyDetail,
  PlatformCompanyFilters,
  PlatformCompanyOverview,
  PlatformCompanyRow,
  PlatformCompanySecurity,
  PlatformCompanySubscription,
  PlatformCompanySuspension,
  PlatformCompanySuspensionHistoryRow,
  PlatformCompanyUsage,
  PlatformCompanyUser,
  PlatformSuspendBody,
} from "./company";

export type {
  PlatformMemberFilters,
  PlatformMembership,
  PlatformMembershipCreateBody,
  PlatformMembershipRevokeBody,
} from "./member";

export type {
  PlatformBillingPeriod,
  PlatformPlan,
  PlatformPlanArchiveBody,
  PlatformPlanEntitlements,
  PlatformPlanFilters,
  PlatformPlanLimits,
  PlatformPlanReorderBody,
  PlatformPlanReorderItem,
  PlatformPlanWriteBody,
} from "./plan";
export { PLATFORM_BILLING_PERIODS } from "./plan";

export type {
  PlatformSubscriptionFilters,
  PlatformSubscriptionRow,
} from "./subscription";

export type {
  PlatformInvoiceFilters,
  PlatformInvoiceRow,
  PlatformInvoiceStatus,
} from "./invoice";
export { PLATFORM_INVOICE_STATUSES } from "./invoice";

export type {
  PlatformPaymentFilters,
  PlatformPaymentProvider,
  PlatformPaymentProviderLike,
  PlatformPaymentRow,
  PlatformPaymentStatus,
} from "./payment";
export { PLATFORM_PAYMENT_PROVIDERS, PLATFORM_PAYMENT_STATUSES } from "./payment";

export type {
  PlatformBillingSummary,
  PlatformMoneyBucket,
  PlatformPlanDistributionRow,
} from "./billingSummary";

export type { PlatformUsageMetricCell, PlatformUsageRow } from "./usage";

export type { PlatformAuditEvent, PlatformAuditFilters } from "./audit";

export type {
  PlatformLoginBody,
  PlatformMe,
  PlatformMembershipInfo,
  PlatformRefreshResult,
  PlatformSession,
} from "./session";

export type {
  SupportSession,
  SupportSessionCreateBody,
  SupportSessionEndBody,
  SupportSessionFilters,
  SupportSessionToken,
} from "./support";
