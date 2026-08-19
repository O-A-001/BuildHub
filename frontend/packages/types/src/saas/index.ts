// Barrel-и типҳои ПЛАТФОРМАИ SaaS (Phase 11).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5/7/8/9/10) ***
// `./common` типҳои БАЗАВИИ `packages/types/src/index.ts`-ро (`UUID`,
// `ISODateTime`, `DecimalString`) `import type` мекунад. Агар barrel
// `export *` мекард, реша alias-и худро аз нав содир мекард ва TypeScript
// `TS2303: Circular definition of import alias` медод. Аз ин рӯ ҳар ном
// ошкоро номбар мешавад ва `export type` аз `export` ҶУДО меистад.
//
// *** ЧАРО ФАЙЛИ `usage.ts` НЕСТ ШУД ***
// Дар нусхаи аввали ин мавҷ `usage.ts` типи ТАРКИБӢ дошт: он ду ҷавобро
// (`entitlements/` + `plans/features/`) дар клиент мепайваст, зеро ягон
// `GET /usage/` вуҷуд надошт. Мавҷи биллинг (Phase 11.7–11.10) маҳз ҳамон
// endpoint-ро овард (`SaasUsageSerializer`) — ва он на танҳо ҳамон
// рақамҳоро, балки `percent`-и СЕРВЕР ва `over_limit_since`-ро низ медиҳад.
// Нигоҳ доштани ҳарду роҳ ду манбаи ҳақиқат месохт, бинобар ин типи таркибӣ
// нест карда шуд ва `SaasUsage`-и `./billing` ҷои онро гирифт.

export type {
  BillingPeriod,
  FeatureCode,
  FeatureCodeLike,
  FeatureLockedDetail,
  FeatureMap,
  LimitCode,
  LimitCodeLike,
  LimitMap,
  LimitUnit,
  PlanCode,
  PlanCodeLike,
  PlanLimitDetail,
  SaasMoney,
  SaasPeriod,
  SubscriptionLiveStatus,
  SubscriptionStatus,
  UsageMap,
} from "./common";
export {
  BILLING_PERIODS,
  FEATURE_CODES,
  isKnownFeatureCode,
  isKnownLimitCode,
  isKnownPlanCode,
  LIMIT_CODES,
  LIMIT_UNITS,
  PLAN_CODES,
  SUBSCRIPTION_LIVE_STATUSES,
  SUBSCRIPTION_STATUSES,
} from "./common";

export type {
  Plan,
  PlanCatalog,
  PlanFeatureCatalog,
  PlanFeatureDefinition,
  PlanLimitDefinition,
} from "./plan";

export type {
  EntitlementSnapshot,
  Subscription,
  SubscriptionEvent,
} from "./subscription";

export type {
  AssignRolesBody,
  CompanyProfile,
  CompanyUpdateBody,
  Invitation,
  InvitationAcceptBody,
  InvitationAcceptResponse,
  InvitationCreateBody,
  InvitationErrorCode,
  MembershipStatus,
  RoleSummary,
} from "./company";
export {
  INVITATION_ERROR_CODES,
  LAST_OWNER_PROTECTED_RULE,
  MEMBERSHIP_STATUSES,
  OWNER_ROLE_CODE,
} from "./company";

export type {
  BillingInvoice,
  BillingInvoiceDetail,
  BillingInvoiceLine,
  BillingInvoiceStatus,
  BillingPayment,
  BillingPaymentStatus,
  BillingProfile,
  BillingProfileWriteBody,
  BillingProviderCode,
  BillingProviderInfo,
  PlanChangeDirection,
  BillingCheckout,
  BillingCheckoutBody,
  BillingPaymentDeclareBody,
  SaasBillingBucket,
  SaasBillingSubscriptionInfo,
  SaasBillingSummary,
  SaasBillingSummaryInvoice,
  SaasBillingTotals,
  SaasCancelBody,
  SaasOverLimit,
  SaasPlanChangeBody,
  SaasPlanChangePreview,
  SaasUsage,
  SaasUsageHistory,
  SaasUsageMetric,
  SaasUsagePoint,
  SaasUsageWindow,
} from "./billing";
export {
  BILLING_INVOICE_STATUSES,
  BILLING_PAYMENT_STATUSES,
  BILLING_PROVIDERS,
  PLAN_CHANGE_DIRECTIONS,
  SAAS_USAGE_WINDOWS,
} from "./billing";

export type {
  EmailVerificationErrorCode,
  ResendVerificationBody,
  SignupAccountInput,
  SignupBody,
  SignupCompanyInput,
  SignupCompanyOut,
  SignupDetailResponse,
  SignupErrorCode,
  SignupOnboardingOut,
  SignupResponse,
  SignupSubscriptionOut,
  SignupWorkspaceInput,
  VerifyEmailBody,
} from "./signup";
export { EMAIL_VERIFICATION_ERROR_CODES, SIGNUP_ERROR_CODES } from "./signup";

export type {
  OnboardingInvalidReason,
  OnboardingRequiredStepCode,
  OnboardingState,
  OnboardingStatus,
  OnboardingStep,
  OnboardingStepCode,
  OnboardingStepCodeLike,
  OnboardingStepInvalidDetail,
  OnboardingStepStatus,
} from "./onboarding";
export {
  ONBOARDING_FINISH_STEP,
  ONBOARDING_INVALID_REASONS,
  ONBOARDING_REQUIRED_STEP_CODES,
  ONBOARDING_STATUSES,
  ONBOARDING_STEP_CODES,
  ONBOARDING_STEP_STATUSES,
} from "./onboarding";
