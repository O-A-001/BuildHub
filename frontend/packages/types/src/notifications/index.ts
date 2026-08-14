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
  Notification,
  NotificationChannel,
  NotificationChannelRegistry,
  NotificationFilterCapability,
  NotificationListFilters,
  NotificationPreference,
  NotificationPreferenceUpsertBody,
} from "./notification";
export { isChannelOfferable, notificationTargetId } from "./notification";
