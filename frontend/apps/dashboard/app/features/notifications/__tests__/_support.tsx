// Ёварони муштараки тестҳои МАРКАЗИ ОГОҲИНОМА (Phase 14).
//
// Дубли `client.notifications.*` маҳз ҳамон шаклро дорад, ки
// `createNotificationsApi` месозад — методи фаромӯшшуда хатои возеҳ медиҳад, на
// `undefined is not a function` дар мобайни тест.
//
// Дар ин ҷо ҳеҷ дубли `useEntitlements` НЕСТ: маркази огоҳинома гейти план
// надорад ва ба `features/saas` вобаста нест.

import type { AuthState } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import type {
  ApiError,
  Notification,
  NotificationChannel,
  NotificationChannelRegistry,
  NotificationFilterCapability,
  NotificationPreference,
  Paginated,
} from "@buildhub/types";
import { notificationChannelLabelKey } from "@buildhub/types";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";

// =============================================================================
// 1. Хато
// =============================================================================

export function apiError(
  status: number,
  code: string,
  options: { message?: string; requestId?: string; details?: ApiError["details"] } = {}
): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: options.message ?? code,
    details: options.details ?? null,
    request_id: options.requestId ?? "req-test-1",
  });
}

/** `422` бо хатои МАЙДОН — маҳз шакли `PreferenceUpsertSerializer.validate`. */
export function quietHoursError(field: string, code = "validation_error"): ApiClientError {
  return apiError(422, code, { details: { field } });
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

// =============================================================================
// 2. Фабрикаҳо — ҳамаи майдонҳо аз serializer-и ВОҚЕӢ
// =============================================================================

export function makeNotification(overrides: Partial<Notification> = {}): Notification {
  const status = overrides.status ?? "unread";
  return {
    id: "n-1",
    type: "construction.document.review_requested",
    title: "Баррасии ҳуҷҷат DOC-14",
    body: "Лоиҳаи «Наврӯз» — нақшаи ошёнаи 3",
    data: { document_id: "doc-1", project_id: "prj-1" },
    status,
    is_read: status === "read",
    read_at: status === "read" ? "2026-08-14T10:00:00Z" : null,
    created_at: "2026-08-14T09:00:00Z",
    ...overrides,
  };
}

export function makeChannel(overrides: Partial<NotificationChannel> = {}): NotificationChannel {
  const code = overrides.code ?? "in_app";
  return {
    code,
    name_key: notificationChannelLabelKey(code),
    is_available: true,
    is_demo: false,
    provider_hint: "database+websocket",
    ...overrides,
  };
}

/**
 * Реестри ТАСДИҚШУДАи сервер бо ҳолати ВОҚЕИИ насби демо.
 *
 * `email` кор мекунад, `sms` намоишӣ аст — маҳз ҳамон ҳолате, ки
 * `channels.py` дар dev бо `ConsoleSmsAdapter` месозад ва маҳз ҳамон ҳолате,
 * ки чекбокси ваъдадиҳандаро манъ мекунад.
 */
export function makeResolvedRegistry(): NotificationChannelRegistry {
  return {
    resolved: true,
    channels: [
      makeChannel({ code: "in_app" }),
      makeChannel({
        code: "email",
        is_available: true,
        is_demo: false,
        provider_hint: "django.core.mail.backends.smtp.EmailBackend",
      }),
      makeChannel({
        code: "sms",
        is_available: false,
        is_demo: true,
        provider_hint: "apps.notifications.sms.ConsoleSmsAdapter",
      }),
    ],
  };
}

/** Реестри НОТАСДИҚ — ҳамон чизе, ки мизоҷ ҳангоми 404 месозад. */
export function makeFallbackRegistry(): NotificationChannelRegistry {
  return {
    resolved: false,
    channels: [
      makeChannel({ code: "in_app" }),
      makeChannel({ code: "email", is_available: false, is_demo: true, provider_hint: "" }),
      makeChannel({ code: "sms", is_available: false, is_demo: true, provider_hint: "" }),
    ],
  };
}

export function makePreference(
  overrides: Partial<NotificationPreference> = {}
): NotificationPreference {
  return {
    id: "pref-1",
    event_type: "*",
    in_app_enabled: true,
    email_enabled: true,
    sms_enabled: false,
    quiet_hours_start: null,
    quiet_hours_end: null,
    ...overrides,
  };
}

// =============================================================================
// 3. `AuthState` бо домени `notifications`
// =============================================================================

/** Танҳо ҳамон қисми `client.notifications`, ки саҳифаҳо даъват мекунанд. */
export interface NotificationsClientStub {
  list?: (params?: unknown) => Promise<Paginated<Notification>>;
  get?: (id: string) => Promise<Notification>;
  read?: (id: string, key?: string) => Promise<Notification>;
  markAllRead?: (
    ids: readonly string[],
    limit?: number
  ) => Promise<{ marked: number; skipped: number }>;
  unreadCount?: () => Promise<number | null>;
  filterCapability?: () => Promise<NotificationFilterCapability>;
  preferences?: {
    list?: () => Promise<NotificationPreference[]>;
    upsert?: (body: unknown) => Promise<NotificationPreference>;
  };
  channels?: () => Promise<NotificationChannelRegistry>;
}

export interface NotificationsAuthOptions {
  permissions?: readonly string[];
  notifications?: NotificationsClientStub;
  /** `client.createWsTicket()` — қабати умумӣ онро барои realtime мехонад. */
  createWsTicket?: () => Promise<{ ticket: string; expires_in: number }>;
}

/**
 * `AuthState` бо `client.notifications`-и дубл.
 *
 * *** ЧАРО `filterCapability` ва `channels` ПЕШФАРЗ ДОРАНД ***
 * Қоидаи умумии дублҳо «методи эълоннашуда бояд хатои возеҳ диҳад» аст ва он
 * бетағйир мемонад барои амалҳо (`read`, `upsert`). Вале ин ду инфрасохторанд:
 * ҳар саҳифаи домен онҳоро мехонад ва такрори дастии онҳо дар бист тест ҳеҷ
 * регрессияро намегирифт — танҳо садо илова мекард. Тесте, ки маҳз онҳоро
 * месанҷад, пешфарзро ОШКОРО иваз мекунад.
 */
export function makeNotificationsAuth(options: NotificationsAuthOptions = {}): AuthState {
  const {
    permissions = [],
    notifications = {},
    createWsTicket = async () => ({ ticket: "tkt", expires_in: 60 }),
  } = options;
  const base = makeAuthState({ permissions });

  const withDefaults: NotificationsClientStub = {
    filterCapability: async () => "unsupported",
    channels: async () => makeFallbackRegistry(),
    ...notifications,
  };

  return {
    ...base,
    client: {
      notifications: withDefaults,
      createWsTicket,
    } as unknown as AuthState["client"],
  };
}

/** Ҳарду иҷозати модул — барои тестҳое, ки гейтро намесанҷанд. */
export const ALL_NOTIFICATION_PERMISSIONS = [
  "notification.view",
  "notification.manage_preferences",
] as const;
