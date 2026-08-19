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
  Building,
  MessageBulkChoices,
  MessageBulkPlan,
  MessageBulkResult,
  Notification,
  NotificationChannel,
  NotificationChannelRegistry,
  NotificationFilterCapability,
  NotificationPreference,
  Paginated,
  Project,
  UnitListItem,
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
  /** `POST /notifications/read-all/` — ЯК дархост барои ҳамаи нохондаҳо. */
  readAll?: (key?: string) => Promise<{ updated: number }>;
  unreadCount?: () => Promise<number | null>;
  filterCapability?: () => Promise<NotificationFilterCapability>;
  preferences?: {
    list?: () => Promise<NotificationPreference[]>;
    upsert?: (body: unknown) => Promise<NotificationPreference>;
  };
  channels?: () => Promise<NotificationChannelRegistry>;
  /** Зерфазои партия (Phase 16) — ниг. `client.notifications.bulk`. */
  bulk?: {
    plan?: (body: unknown) => Promise<MessageBulkPlan>;
    execute?: (planId: string, key: string) => Promise<MessageBulkResult>;
    discoverChoices?: (scope: unknown) => Promise<MessageBulkChoices>;
  };
}

export interface NotificationsAuthOptions {
  permissions?: readonly string[];
  notifications?: NotificationsClientStub;
  /** `client.createWsTicket()` — қабати умумӣ онро барои realtime мехонад. */
  createWsTicket?: () => Promise<{ ticket: string; expires_in: number }>;
  /**
   * Рӯйхатҳои доира барои саҳифаи ЭЪЛОН.
   *
   * Онҳо методҳои сатҳи БОЛОИИ `ApiClient` мебошанд (`client.projects()`), на
   * қисми домени огоҳинома — саҳифаи партия ягона ҷои ин модул аст, ки ба
   * каталоги объектҳо ниёз дорад.
   */
  scope?: {
    projects?: () => Promise<Paginated<Project>>;
    buildings?: () => Promise<Paginated<Building>>;
    units?: () => Promise<Paginated<UnitListItem>>;
  };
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
      // Пешфарзи ХОЛӢ, на «методи набуда»: ҳар тести домен ин се даъватро
      // намекунад ва набудани онҳо танҳо ба саҳифаи эълон дахл дорад. Тесте,
      // ки маҳз онҳоро месанҷад, пешфарзро ОШКОРО иваз мекунад.
      projects: options.scope?.projects ?? (async () => paginated<Project>([])),
      buildings: options.scope?.buildings ?? (async () => paginated<Building>([])),
      units: options.scope?.units ?? (async () => paginated<UnitListItem>([])),
    } as unknown as AuthState["client"],
  };
}

// =============================================================================
// 4. Фабрикаҳои ПАРТИЯ (Phase 16)
// =============================================================================

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "prj-1",
    name: "Наврӯз",
    code: "NVZ",
    status: "active",
    project_type: "residential",
    city: "Душанбе",
    currency: "TJS",
    is_active: true,
    archived_at: null,
    buildings_count: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: 1,
    ...overrides,
  } as Project;
}

export function makeBuilding(overrides: Partial<Building> = {}): Building {
  return {
    id: "bld-1",
    project: "prj-1",
    name: "Блоки А",
    code: "A",
    building_number: "1",
    status: "active",
    construction_type: "",
    floors_above_ground: 9,
    is_active: true,
    archived_at: null,
    sort_order: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: 1,
    ...overrides,
  } as Building;
}

/**
 * Плани пешнамоиш.
 *
 * Ҳамаи майдонҳо аз `MessageBulkPlanSerializer` меоянд ва `will_send` пешфарз
 * `allowed + deferred` аст — ҳамон қоидаи `BulkPlan.will_send`.
 */
export function makeBulkPlan(overrides: Partial<MessageBulkPlan> = {}): MessageBulkPlan {
  const allowed = overrides.allowed ?? 8;
  const deferred = overrides.deferred ?? 2;
  return {
    plan_id: "plan-1",
    template_code: "portal.announcement",
    notification_type: "message.portal.announcement",
    total: 12,
    allowed,
    blocked_by_consent: 1,
    blocked_by_preference: 1,
    deferred,
    will_send: allowed + deferred,
    expires_in: 3600,
    sample: [
      { recipient_id: "usr-1", outcome: "allowed", reason: "" },
      { recipient_id: "usr-2", outcome: "blocked_consent", reason: "marketing_opt_out" },
    ],
    ...overrides,
  };
}

export function makeBulkResult(overrides: Partial<MessageBulkResult> = {}): MessageBulkResult {
  return {
    plan_id: "plan-1",
    created: 10,
    blocked_by_consent: 1,
    blocked_by_preference: 1,
    not_eligible: 0,
    duplicates: 0,
    already_executed: false,
    ...overrides,
  };
}

/** Ҳарду иҷозати модул — барои тестҳое, ки гейтро намесанҷанд. */
export const ALL_NOTIFICATION_PERMISSIONS = [
  "notification.view",
  "notification.manage_preferences",
] as const;
