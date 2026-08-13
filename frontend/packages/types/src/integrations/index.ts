// Barrel-и типҳои МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5/7/8/9/10/11) ***
// `./apiKey` ва `./webhook` типҳои БАЗАВИИ `packages/types/src/index.ts`-ро
// (`UUID`, `ISODateTime`) `import type` мекунанд. Агар barrel `export *`
// мекард, реша alias-и худро аз нав содир мекард ва TypeScript
// `TS2303: Circular definition of import alias` медод. Аз ин рӯ ҳар ном
// ошкоро номбар мешавад ва `export type` аз `export` ҶУДО меистад.

export type {
  ApiScopeDeniedDetail,
  ApiScopeUnknownDetail,
  IntegrationErrorCode,
  IntegrationScopeCode,
  IntegrationScopeCodeLike,
  IntegrationScopeModule,
  WebhookEventCode,
  WebhookEventDomain,
  WebhookEventDomainLike,
  WebhookEventUnknownDetail,
  WebhookForbidReason,
  WebhookUrlForbiddenDetail,
} from "./common";
export {
  INTEGRATION_ERROR_CODES,
  INTEGRATION_SCOPE_CODES,
  INTEGRATION_SCOPE_MODULES,
  integrationScopeDescriptionKey,
  integrationScopeNameKey,
  isIntegrationErrorCode,
  isKnownIntegrationScope,
  isWebhookForbidReason,
  WEBHOOK_EVENT_CODES,
  WEBHOOK_EVENT_DOMAINS,
  WEBHOOK_FORBID_REASONS,
  webhookEventNameKey,
} from "./common";

export type {
  ApiKey,
  ApiKeyCreated,
  ApiKeyCreateBody,
  ApiKeyListFilters,
  ApiKeyRevokeBody,
  ApiKeyStatus,
  ApiKeyStatusLike,
  IntegrationScopeDefinition,
} from "./apiKey";
export { API_KEY_STATUSES } from "./apiKey";

export type {
  CompanyIntegration,
  CompanyIntegrationCreateBody,
  CompanyIntegrationListFilters,
  CompanyIntegrationUpdateBody,
  ConnectionManualStatus,
  ConnectionSettingsRejectedDetail,
  ConnectionStatus,
  ConnectionStatusLike,
  ConnectionStatusReason,
  ConnectionStatusReasonLike,
  ProviderCapability,
  ProviderCapabilityLike,
  ProviderCode,
  ProviderCodeLike,
  ProviderDefinition,
  ProviderKind,
  ProviderKindLike,
} from "./provider";
export {
  CONNECTION_MANUAL_STATUSES,
  CONNECTION_STATUS_REASONS,
  CONNECTION_STATUSES,
  PROVIDER_CAPABILITIES,
  PROVIDER_CODES,
  PROVIDER_KINDS,
} from "./provider";

export type {
  IntegrationApiKeySummary,
  IntegrationAttentionCode,
  IntegrationAttentionCodeLike,
  IntegrationAttentionItem,
  IntegrationAttentionSeverity,
  IntegrationAttentionSeverityLike,
  IntegrationDeliveryDayPoint,
  IntegrationDeliverySummary,
  IntegrationOverview,
  IntegrationWebhookSummary,
} from "./overview";
export { ATTENTION_CODES, ATTENTION_SEVERITIES } from "./overview";

export type {
  WebhookDelivery,
  WebhookDeliveryFilters,
  WebhookDeliveryStatus,
  WebhookDeliveryStatusLike,
  WebhookEndpoint,
  WebhookEndpointCreateBody,
  WebhookEndpointCreated,
  WebhookEndpointListFilters,
  WebhookEndpointStatus,
  WebhookEndpointStatusLike,
  WebhookEndpointUpdateBody,
  WebhookEventDefinition,
  WebhookExtraHeaders,
  WebhookManualStatus,
} from "./webhook";
export {
  WEBHOOK_DELIVERY_STATUSES,
  WEBHOOK_ENDPOINT_STATUSES,
  WEBHOOK_FAILED_STATUSES,
  WEBHOOK_MANUAL_STATUSES,
  WEBHOOK_TERMINAL_STATUSES,
} from "./webhook";
