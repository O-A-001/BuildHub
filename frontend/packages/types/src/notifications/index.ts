// Barrel-и типҳои МАРКАЗИ ОГОҲИНОМА (Phase 14).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5–13) ***
// `./notification` типҳои БАЗАВИИ `packages/types/src/index.ts`-ро (`UUID`,
// `ISODateTime`) `import type` мекунад. Агар barrel `export *` мекард, реша
// alias-и худро аз нав содир мекард ва TypeScript
// `TS2303: Circular definition of import alias` медод. Аз ин рӯ ҳар ном ошкоро
// номбар мешавад ва `export type` аз `export` ҶУДО меистад.

export type {
  NotificationChannelCode,
  NotificationDeliveryReason,
  NotificationErrorCode,
  NotificationStatus,
} from "./common";
export {
  NOTIFICATION_CHANNEL_CODES,
  NOTIFICATION_DELIVERY_REASONS,
  NOTIFICATION_ERROR_CODES,
  NOTIFICATION_FILTER_PROBE_VALUE,
  NOTIFICATION_QUIET_HOURS_EVENT_TYPE,
  NOTIFICATION_STATUSES,
  isNotificationChannelCode,
  isNotificationErrorCode,
  notificationChannelLabelKey,
} from "./common";

export type {
  MarketingUnsubscribeStatus,
  Notification,
  NotificationChannel,
  NotificationChannelRegistry,
  NotificationFilterCapability,
  NotificationListFilters,
  NotificationPreference,
  NotificationPreferenceUpsertBody,
  NotificationReadAllResponse,
  NotificationUnreadCountResponse,
} from "./notification";
export { isChannelOfferable, notificationTargetId } from "./notification";

// --- Эълони ОММАВӢ (Phase 16) ------------------------------------------------
//
// Ҳамон қоидаи ошкор: `./bulk` низ `UUID`/`ISODateTime`-и решаро `import type`
// мекунад, бинобар ин ҳеҷ `export *` ин ҷо нест.
export type {
  MessageBulkChoices,
  MessageBulkDecision,
  MessageBulkExecuteRequest,
  MessageBulkOutcome,
  MessageBulkPlan,
  MessageBulkPlanRequest,
  MessageBulkResult,
  MessageBulkScope,
  MessageBulkScopeField,
} from "./bulk";
export {
  MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE,
  MESSAGE_BULK_OUTCOMES,
  MESSAGE_BULK_SCOPE_FIELDS,
  MESSAGE_BULK_TYPE_PREFIX,
  hasMessageBulkChoices,
  hasMessageBulkScope,
  isMessageBulkOutcome,
  messageBulkBlockedCount,
  messageBulkPlanExpiry,
  messageBulkResultBlocked,
  messageBulkScopePayload,
} from "./bulk";
