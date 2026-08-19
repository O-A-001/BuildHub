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
  PlatformCancelSubscriptionBody,
  PlatformChangePlanBody,
  PlatformOverLimitRow,
  PlatformReactivateSubscriptionBody,
  PlatformSubscriptionFilters,
  PlatformSubscriptionRow,
} from "./subscription";

export type {
  PlatformInvoiceCreateBody,
  PlatformInvoiceFilters,
  PlatformInvoiceLineInput,
  PlatformInvoiceRow,
  PlatformInvoiceStatus,
  PlatformVoidInvoiceBody,
} from "./invoice";
export { PLATFORM_INVOICE_STATUSES } from "./invoice";

export type {
  PlatformPaymentCreateBody,
  PlatformPaymentFilters,
  PlatformPaymentProvider,
  PlatformPaymentProviderLike,
  PlatformPaymentReasonBody,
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

// --- доменҳои Phase 17 ------------------------------------------------------
// Онҳо ОХИРИН меистанд ва ин ҳамон дарси TS2303-и сарлавҳаи файл аст: ҳар
// домени НАВ бояд пас аз ҳамаи мавҷудаҳо илова шавад, вагарна тартиби ҳалли
// alias-ҳо иваз мешавад ва реша `Circular definition of import alias` медиҳад.

export type {
  PlatformAttentionCode,
  PlatformAttentionFeed,
  PlatformAttentionFilters,
  PlatformAttentionRow,
  PlatformAttentionSeverity,
  PlatformHealth,
  PlatformHealthCheck,
  PlatformHealthCheckName,
  PlatformNotificationAttemptStatus,
  PlatformNotificationChannel,
  PlatformNotificationDeliveryFilters,
  PlatformNotificationDeliveryRow,
  PlatformOperationsSummary,
  PlatformTaskFailureFilters,
  PlatformTaskFailureResolveBody,
  PlatformTaskFailureRow,
  PlatformWebhookDeliveryFilters,
  PlatformWebhookDeliveryRow,
  PlatformWebhookDeliveryStatus,
  PlatformWindowFilter,
} from "./operations";
export {
  PLATFORM_ATTENTION_CODES,
  PLATFORM_ATTENTION_SEVERITIES,
  PLATFORM_HEALTH_CHECKS,
  PLATFORM_NOTIFICATION_ATTEMPT_STATUSES,
  PLATFORM_NOTIFICATION_CHANNELS,
  PLATFORM_WEBHOOK_DELIVERY_STATUSES,
} from "./operations";

export type {
  PlatformAnalytics,
  PlatformAnalyticsFilters,
  PlatformAnalyticsPlanRow,
  PlatformMonthPoint,
  PlatformTrialConversion,
  PlatformUsageDistributionRow,
} from "./analytics";
export {
  PLATFORM_ANALYTICS_DEFAULT_MONTHS,
  PLATFORM_ANALYTICS_MAX_MONTHS,
  PLATFORM_ANALYTICS_MIN_MONTHS,
} from "./analytics";
