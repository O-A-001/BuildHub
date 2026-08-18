// Амалиёти ПЛАТФОРМА — `/api/v1/platform/operations/**` (Phase 17.6).
//
// *** САВОЛЕ, КИ ИН ДОМЕН ҶАВОБ МЕДИҲАД ***
// «Ҳозир дар система чӣ шикастааст ва он ба кадом муштарӣ дахл дорад?»
// Ҳамаи чор рӯйхат ва ду снапшоти он cross-tenant мебошанд ва дарвозаи
// ЯГОНА доранд: `platform.operations_view` (ҳар СЕ нақш онро дорад).
//
// *** ЧАРО ИН ҶО ҲЕҶ МАЙДОНИ МАЗМУН НЕСТ ***
// `services_operations` ошкоро берун гузоштааст: `WebhookDelivery.payload` ва
// `response_snippet` (маълумоти худи муштарӣ ва ҷавоби сервери ӯ),
// `Notification.title`/`body`/`data` ва почтаи гиранда. Тип ҳамон сарҳадро
// такрор мекунад — майдони «шояд рӯзе лозим шавад» дар ин ҷо маънои дархости
// PII-и cross-tenant дошт.
//
// *** ҲЕҶ ВАЪДАИ ДУРӮҒ ДАР ҶАВОБИ САЛОМАТӢ ***
// `PlatformHealthCheck.ok === true` барои `storage` метавонад маънои
// «backend маҳаллӣ аст ва ҳеҷ ченкунии шабакавӣ ИҶРО НАШУД»-ро дошта бошад
// (`detail = "backend=local (ченкунии шабакавӣ иҷро нашуд)"`), ва
// `celery_workers.worker_count === 0` маънои «дар `timeout_seconds` сония ҳеҷ
// кас ҷавоб надод»-ро дорад — на «Celery хомӯш аст». Аз ин рӯ `detail` дар ин
// домен майдони ИХТИЁРИИ ороишӣ НЕСТ ва UI онро ҳатман чоп мекунад.

import type { ISODateTime, UUID } from "../index";

// =============================================================================
// 1. Enum-ҳои backend
// =============================================================================

/**
 * `WebhookDeliveryStatus` — `apps/integrations/models_webhook.py` бо ҳамон
 * тартиб.
 *
 * `failed` ва `exhausted` ҚАСДАН ҶУДОанд: якум камбудии ТАНЗИМОТ аст
 * (`4xx`-и доимӣ — одам бояд дахолат кунад), дуюм камбудии ДАСТРАСӢ (сервер
 * хомӯш буд ва ҳамаи кӯшишҳо сарф шуданд). Бо як ҳолат оператор наметавонист
 * бифаҳмад, ба кӣ занг занад.
 */
export const PLATFORM_WEBHOOK_DELIVERY_STATUSES = [
  "pending",
  "delivering",
  "succeeded",
  "failed",
  "exhausted",
  "dropped",
] as const;

export type PlatformWebhookDeliveryStatus =
  (typeof PLATFORM_WEBHOOK_DELIVERY_STATUSES)[number];

/**
 * `DeliveryAttempt.Status` — `apps/notifications/models.py` бо ҳамон тартиб.
 *
 * ДУ ҳолат маънои нозук доранд ва UI ҳеҷ гоҳ набояд онҳоро содда кунад:
 *
 * * `deferred` — «рад нашуд, балки соати хомӯшӣ буд ва паём `scheduled_for`
 *   меравад». Омехтани он бо `pending` саволи «кадом паёмҳо интизоранд?»-ро
 *   бе ҷавоб мемонд;
 * * `skipped_demo` — «канал дар ин НАСБ намоишӣ аст ва паём ҳеҷ ҶО НАРАФТ».
 *   Сабти он ҳамчун `sent` дурӯғи ҳуҷҷатӣ мебуд (маъмур мепурсид «чаро
 *   муштарӣ нагирифт?» ва журнал «фиристода шуд» мегуфт), ҳамчун `failed`
 *   низ нодуруст: ҳеҷ чиз вайрон нашудааст ва такрор ҳеҷ чизро иваз
 *   намекунад.
 */
export const PLATFORM_NOTIFICATION_ATTEMPT_STATUSES = [
  "pending",
  "deferred",
  "sent",
  "failed",
  "skipped_demo",
] as const;

export type PlatformNotificationAttemptStatus =
  (typeof PLATFORM_NOTIFICATION_ATTEMPT_STATUSES)[number];

/** `DeliveryAttempt.Channel` — ҳамон файл. */
export const PLATFORM_NOTIFICATION_CHANNELS = ["in_app", "email", "sms"] as const;

export type PlatformNotificationChannel = (typeof PLATFORM_NOTIFICATION_CHANNELS)[number];

/**
 * `AttentionSeverity` — `apps/integrations/services_overview.py`.
 *
 * UI ранги худро маҳз аз ин мегирад, вале ранг ҳеҷ гоҳ ЯГОНА ҳомили маъно
 * нест: ҳар сатр матни дараҷаро низ дорад (чопи сиёҳу сафед ва скринридер).
 */
export const PLATFORM_ATTENTION_SEVERITIES = ["critical", "warning", "info"] as const;

export type PlatformAttentionSeverity = (typeof PLATFORM_ATTENTION_SEVERITIES)[number];

/**
 * `AttentionCode` — се коди СОБИТ.
 *
 * Матни худсохти backend ба UI дода намешавад: фронт бо коди устувор
 * тарҷумаи худро интихоб мекунад ва тағйири ибораи тоҷикии сервер ҳеҷ гоҳ ба
 * мигратсияи frontend табдил намеёбад.
 */
export const PLATFORM_ATTENTION_CODES = [
  "webhook_disabled_by_failures",
  "delivery_exhausted",
  "api_key_expiring_soon",
] as const;

export type PlatformAttentionCode = (typeof PLATFORM_ATTENTION_CODES)[number];

/**
 * Номи ченкуниҳои `deep_status()` — `apps/health/checks.py`.
 *
 * Рӯйхат ошкор аст, то UI тартиби СОБИТ дошта бошад: `Object.keys` тартиби
 * JSON-ро мегирад ва он қарордоди эътимоднок нест.
 */
export const PLATFORM_HEALTH_CHECKS = [
  "database",
  "cache",
  "broker",
  "storage",
  "celery_workers",
] as const;

export type PlatformHealthCheckName = (typeof PLATFORM_HEALTH_CHECKS)[number];

// =============================================================================
// 2. Ҷамъбаст
// =============================================================================

/**
 * `GET /platform/operations/?hours=` — `operations_summary`.
 *
 * ҲЕҶ рақами ин ҷо «саломатии система»-ро иддао намекунад ва ҳар кадом
 * таърифи худро дорад:
 *
 * * `webhook_endpoints_disabled` — endpoint-ҳое, ки СИСТЕМА пас аз 20
 *   нокомии пайдарпай хомӯш кард (на онҳое, ки соҳиб хомӯш кардааст —
 *   барои он `…_paused` ҳаст);
 * * `webhook_deliveries_*` ва `notification_attempts_*` — танҳо дар доираи
 *   `window_hours`, на ҷамъи таърихӣ;
 * * `task_failures_*` — реестри ҶАМЪбаст (як сатр = як ҷуфти вазифа+истисно),
 *   бе тиреза;
 * * `api_keys_expiring_soon` — калидҳои `active`, ки дар
 *   `api_key_expiry_window_days` рӯзи оянда тамом мешаванд.
 *
 * Ҳолати broker/worker/анбор ин ҷо НЕСТ ва ин қасдан: он ченкунии ЗИНДА аст
 * ва дар `GET …/operations/health/` меистад, то рақами кэшшуда ҳеҷ гоҳ
 * ҳамчун ҳолати ҳозира хонда нашавад.
 */
export interface PlatformOperationsSummary {
  window_hours: number;
  webhook_endpoints_total: number;
  webhook_endpoints_disabled: number;
  webhook_endpoints_paused: number;
  webhook_deliveries_total: number;
  webhook_deliveries_succeeded: number;
  webhook_deliveries_failed: number;
  webhook_deliveries_exhausted: number;
  notification_attempts_total: number;
  notification_attempts_sent: number;
  notification_attempts_failed: number;
  notification_attempts_deferred: number;
  task_failures_open: number;
  task_failures_resolved: number;
  api_keys_expiring_soon: number;
  api_key_expiry_window_days: number;
  generated_at: ISODateTime;
}

// =============================================================================
// 3. Феҳристи «диққат талаб мекунад»
// =============================================================================

/**
 * Як сатри феҳрист.
 *
 * `context` объекти ОЗОД аст ва ин қарордоди худи backend мебошад: ҳар код
 * маълумоти худро мегузорад (`consecutive_failures`, `attempt_count`,
 * `days_left`/`expires_at`). Схемаи сахт ин ҷо се типи алоҳида ва тағйири
 * қарордод барои ҳар коди нав талаб мекард.
 *
 * `company_id` `CharField` аст, на `UUIDField`: сатр аз `values_list` меояд ва
 * serializer онро ҳамчун матн мефиристад. Тип ҳамонро АЙНАН такрор мекунад.
 */
export interface PlatformAttentionRow {
  code: PlatformAttentionCode | (string & {});
  severity: PlatformAttentionSeverity | (string & {});
  /** `WebhookEndpoint` | `WebhookDelivery` | `ApiKey` — номи МОДЕЛ. */
  object_type: string;
  object_id: string;
  object_label: string;
  context: Record<string, unknown>;
  company_id: string;
  company_name: string;
}

/**
 * `GET /platform/operations/attention/` — ҷавоби ПУРРА, БЕ саҳифабандӣ.
 *
 * *** `total` ҶАМЪИ ВОҚЕӢ НЕСТ ***
 * Феҳрист барои ҲАР код то `row_limit_per_code` сатр мегирад ва `total`
 * шумораи сатрҳои БАРГАРДОНИДАШУДА аст. Агар барои ягон код шумораи сатрҳо ба
 * `row_limit_per_code` расида бошад, буриш рух додааст ва UI бояд инро
 * ОШКОРО бигӯяд — вагарна оператор «20 мушкил»-ро ҳамчун «ҳамагӣ 20 мушкил»
 * мехонд, дар ҳоле ки шояд садто бошад.
 */
export interface PlatformAttentionFeed {
  items: PlatformAttentionRow[];
  total: number;
  /** `severity -> шумора`; танҳо дараҷаҳои МАВҶУД калид доранд. */
  by_severity: Record<string, number>;
  window_hours: number;
  row_limit_per_code: number;
  generated_at: ISODateTime;
}

// =============================================================================
// 4. Рӯйхатҳои таҳвил ва нокомӣ
// =============================================================================

/** Сатри `GET …/operations/webhook-deliveries/` — БЕ `payload`/`response_snippet`. */
export interface PlatformWebhookDeliveryRow {
  id: UUID;
  company_id: UUID;
  company_name: string;
  /** `null` — endpoint ҳазф шуд, вале таърихи таҳвил мемонад. */
  endpoint_id: UUID | null;
  endpoint_name: string;
  event_code: string;
  status: PlatformWebhookDeliveryStatus;
  attempt_count: number;
  /** `null` — ҷавоб УМУМАН наомад (timeout, DNS, SSRF-и рад шуда). */
  response_status: number | null;
  /** То 200 нишона бурида мешавад (`ERROR_TEXT_LIMIT`) — матн БЕГОНА аст. */
  error_message: string;
  duration_ms: number | null;
  next_attempt_at: ISODateTime | null;
  completed_at: ISODateTime | null;
  created_at: ISODateTime;
}

/** Сатри `GET …/operations/notification-deliveries/` — БЕ мазмуни паём. */
export interface PlatformNotificationDeliveryRow {
  id: UUID;
  /** `null` — огоҳиномаи СИСТЕМА бе ширкат. */
  company_id: UUID | null;
  company_name: string;
  notification_id: UUID;
  /** Коди СИСТЕМА (`invoice_issued` ва ғ.), на матни муштарӣ. */
  notification_type: string;
  recipient_id: UUID | null;
  channel: PlatformNotificationChannel | (string & {});
  provider: string;
  status: PlatformNotificationAttemptStatus | (string & {});
  attempt: number;
  error_code: string;
  /** Барои `deferred` — лаҳзаи баромадан аз соати хомӯшӣ. */
  scheduled_for: ISODateTime | null;
  sent_at: ISODateTime | null;
  failed_at: ISODateTime | null;
  created_at: ISODateTime;
}

/**
 * Сатри `GET …/operations/task-failures/` — ҶАМЪбаст, на як иҷрои алоҳида.
 *
 * `occurrences` шумораи такрори ҲАМОН ҷуфти (вазифа, синфи истисно) аст.
 * `last_task_id` роҳи расидан ба логи сервер мебошад: traceback дар база
 * НЕСТ ва ҳамин ID ягона калиди ҷустуҷӯи он аст.
 */
export interface PlatformTaskFailureRow {
  id: UUID;
  task_name: string;
  queue: string;
  exception_class: string;
  exception_message: string;
  last_task_id: string;
  occurrences: number;
  first_seen_at: ISODateTime;
  last_seen_at: ISODateTime;
  /** `null` — ҳанӯз кушода. */
  resolved_at: ISODateTime | null;
  resolved_by_id: UUID | null;
  resolve_note: string;
}

/**
 * `POST …/operations/task-failures/{id}/resolve/`.
 *
 * Сабаб ин ҷо ҲАТМӢ НЕСТ (баръакси боздоштани ширкат): амал ба муштарӣ ҳеҷ
 * таъсир надорад ва талаби матни ҳатмӣ операторро ба навиштани «ok» водор
 * мекард — журнали пур аз калимаи бемаъно аз журнали холӣ бадтар аст.
 */
export interface PlatformTaskFailureResolveBody {
  note?: string;
}

// =============================================================================
// 5. Саломатии ЗИНДА
// =============================================================================

/**
 * Натиҷаи ЯК ченкунӣ.
 *
 * `detail` ҳатман хонда мешавад — ниг. сарлавҳаи модул. Се майдони охир
 * ТАНҲО дар `celery_workers` ҳастанд, бинобар ин ихтиёрианд.
 */
export interface PlatformHealthCheck {
  ok: boolean;
  detail: string;
  latency_ms: number;
  /** `0` = «дар `timeout_seconds` сония ҳеҷ кас ҷавоб надод», на «Celery мурд». */
  worker_count?: number;
  workers?: string[];
  timeout_seconds?: number;
}

/**
 * `GET …/operations/health/` — ченкунии ЗИНДА, ҳеҷ чиз кэш намешавад.
 *
 * `checks` объекти озод аст, зеро serializer онро ҳамчун `DictField`
 * мефиристад; `PLATFORM_HEALTH_CHECKS` тартиби намоишро медиҳад ва ченкунии
 * НАВи backend ҳамоно дар ҷавоб мемонад (UI онро дар охир нишон медиҳад).
 *
 * `degraded` рӯйхати номи ченкуниҳои НОКОМ аст — то UI бе гаштан аз рӯи
 * `checks` фавран сарлавҳа нависад.
 */
export interface PlatformHealth {
  /** `"healthy"` | `"degraded"` — аз ҲАМАИ ченкуниҳо ҳисоб мешавад. */
  status: string;
  checks: Record<string, PlatformHealthCheck>;
  degraded: string[];
  checked_at: ISODateTime;
}

// =============================================================================
// 6. Филтрҳо
// =============================================================================

/**
 * `?hours=` — тирезаи вақт, 1..720 (`MAX_WINDOW_HOURS = 24 × 30`).
 *
 * Қимати берун аз ин ҳудуд 400 (`out_of_range`) мегирад, бинобар ин UI танҳо
 * қиматҳои ТАЙЁРро пешниҳод мекунад — майдони озоди рақамӣ як дархости
 * бефоидаи `platform_read` мехӯрд.
 */
export interface PlatformWindowFilter {
  hours?: number;
}

export interface PlatformAttentionFilters extends PlatformWindowFilter {
  severity?: PlatformAttentionSeverity | "";
  code?: PlatformAttentionCode | "";
  company?: UUID | "";
}

/**
 * Филтрҳои таҳвили webhook.
 *
 * `status` набуда маънои «танҳо `failed` + `exhausted`»-ро дорад (пешфарзи
 * сервер), на «ҳама». Саҳифа маҳз барои мушкил аст ва рӯйхати пешфарзи
 * «ҳама» онро бемаъно мекард.
 */
export interface PlatformWebhookDeliveryFilters extends PlatformWindowFilter {
  status?: PlatformWebhookDeliveryStatus | "";
  company?: UUID | "";
  event_code?: string;
  endpoint?: UUID | "";
  page?: number;
  page_size?: number;
}

/** Филтрҳои кӯшишҳои таҳвили огоҳинома; `status` набуда = танҳо `failed`. */
export interface PlatformNotificationDeliveryFilters extends PlatformWindowFilter {
  status?: PlatformNotificationAttemptStatus | "";
  channel?: PlatformNotificationChannel | "";
  company?: UUID | "";
  provider?: string;
  error_code?: string;
  page?: number;
  page_size?: number;
}

/**
 * Филтрҳои реестри нокомии вазифа.
 *
 * `resolved` дар backend СЕ ҳолат надорад: ҳам набуда ва ҳам `false` маънои
 * «танҳо КУШОДА»-ро доранд ва танҳо `true` ҳалшударо мебарорад. Мизоҷ
 * ҳамонро такрор мекунад ва ҳеҷ ҳолати сеюми хаёлӣ пешниҳод намекунад.
 */
export interface PlatformTaskFailureFilters {
  resolved?: boolean;
  task_name?: string;
  queue?: string;
  q?: string;
  page?: number;
  page_size?: number;
}
