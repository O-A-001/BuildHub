// Даромадгоҳи ЯГОНАи қабати муштараки BUILDHUB FIELD.
//
// Экранҳо аз ҳамин ҷо ворид мекунанд, на аз файлҳои алоҳида: ҳамин тавр
// ҷобаҷокунии дохилӣ (масалан ҷудо кардани `primitives.tsx` ба ду файл) ба
// саҳифаҳо дахл намекунад.

export {
  FIELD_PERMISSIONS,
  FIELD_BACKGROUND_COLOR,
  FIELD_INPUT_FONT_SIZE,
  FIELD_MANIFEST_URL,
  FIELD_MIN_WIDTH,
  FIELD_PWA_SCOPE,
  FIELD_START_URL,
  FIELD_SW_URL,
  FIELD_THEME_COLOR,
  FIELD_TOUCH_TARGET_MIN,
  fieldRoutes,
  isFieldPath,
  normalizePath,
  type FieldPermission,
  type FieldRoute,
} from "./constants";

export { FieldGuard, type FieldGuardProps } from "./guard";

// --- навбати ОФЛАЙН (W2-A) ---------------------------------------------------
//
// Ҳамаи mutation-ҳои экрани майдонӣ аз ҳамин ҷо мегузаранд — ҳам дар онлайн ва
// ҳам дар офлайн. Сабаби ин ва қарори нигоҳдории акс дар сарлавҳаи
// `./outbox.ts` навишта шудааст.
export {
  OFFLINE_SAFE_ACTIONS,
  OUTBOX_ACTIONS,
  OUTBOX_BACKOFF_BASE_MS,
  OUTBOX_BACKOFF_MAX_MS,
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_MAX_ENTRIES,
  OUTBOX_SCHEMA_VERSION,
  OUTBOX_STORAGE_KEY,
  OUTBOX_SYNCED_KEEP_MS,
  OUTBOX_TTL_MS,
  OfflineActionBlockedError,
  OutboxFullError,
  applyOutboxFailure,
  classifyOutboxFailure,
  clearOutbox,
  createFieldTaskSenders,
  isOfflineSafeAction,
  newClientOperationId,
  outboxBackoffMs,
  pruneOutbox,
  readOutbox,
  resetFieldOutboxStore,
  runOutbox,
  useFieldOutbox,
  writeOutbox,
  type FieldOutboxState,
  type OutboxAction,
  type OutboxEnqueueInput,
  type OutboxEntry,
  type OutboxError,
  type OutboxFailure,
  type OutboxFailureKind,
  type OutboxSendInput,
  type OutboxSender,
  type OutboxSenderMap,
  type OutboxStatus,
  type UseFieldOutboxOptions,
} from "./outbox";

// --- камера ва акс (W2-A) ----------------------------------------------------
export {
  FIELD_MEDIA_ALLOWED_TYPES,
  FIELD_MEDIA_COMPRESS_ABOVE_BYTES,
  FIELD_MEDIA_JPEG_QUALITY,
  FIELD_MEDIA_MAX_BYTES,
  FIELD_MEDIA_MAX_DIMENSION,
  FieldPhotoPicker,
  FieldUploadError,
  isAllowedImageType,
  isHeicFile,
  prepareFieldPhoto,
  putFieldPresigned,
  type FieldMediaRejection,
  type FieldPhotoItem,
  type FieldPhotoPickerProps,
  type FieldPhotoResult,
  type FieldPhotoUploader,
  type FieldPreparedPhoto,
  type FieldPresignedPutOptions,
  type FieldRejectedPhoto,
} from "./media";

export {
  FieldBadge,
  FieldBanner,
  FieldEmptyState,
  FieldErrorState,
  FieldListSection,
  FieldLoadingState,
  FieldOfflineState,
  FieldPageHeader,
  FieldSkeleton,
  fieldCardStyle,
  fieldListStyle,
  fieldRowStyle,
  fieldSectionTitleStyle,
  fieldStripeStyle,
  srOnly,
  type FieldEmptyVariant,
  type FieldErrorVariant,
  type FieldListSectionProps,
} from "./primitives";

export {
  FIELD_SW_SKIP_WAITING,
  isOnlineNow,
  useFieldServiceWorker,
  useOnline,
  type FieldServiceWorkerState,
} from "./serviceWorker";

export { FieldShell, type FieldShellProps } from "./shell";

export {
  FIELD_SHARED_CSS,
  FIELD_STYLE_ELEMENT_ID,
  FIELD_TONES,
  fieldBadgeStyle,
  fieldColors,
  fieldMetricValueStyle,
  fieldToneFromMap,
  useFieldSharedStyles,
  type FieldTone,
  type FieldToneStyle,
} from "./styles";
