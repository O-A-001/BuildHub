// Типҳои WEBHOOK (Phase 12) — `backend/apps/integrations/serializers_webhook.py`.
//
// Ҳамон қарордоди `./apiKey.ts`: `WebhookEndpoint` майдони `secret` УМУМАН
// надорад. Сирри хом танҳо аз `POST /webhooks/` ва
// `POST /webhooks/{id}/rotate-secret/` бармегардад ва типи ҷудо (`…Created`)
// дорад.

import type { ISODateTime, UUID } from "../index";
import type { WebhookEventDomainLike } from "./common";

/**
 * Ҳолати endpoint — `models_webhook.WebhookEndpointStatus`.
 *
 * `paused` қарори ОДАМ аст, `disabled_by_failures` — қарори СИСТЕМА пас аз 20
 * нокомии пайдарпай. Онҳо ҚАСДАН ҷудоянд: UI бояд битавонад «шумо хомӯш
 * кардед» ва «мо хомӯш кардем, зеро суроға мурда» -ро фарқ кунад.
 */
export const WEBHOOK_ENDPOINT_STATUSES = ["active", "paused", "disabled_by_failures"] as const;

export type WebhookEndpointStatus = (typeof WEBHOOK_ENDPOINT_STATUSES)[number];
export type WebhookEndpointStatusLike = WebhookEndpointStatus | (string & {});

/**
 * Ҳолатҳое, ки ОДАМ гузошта метавонад (`services_webhook._resolve_status_change`).
 *
 * `disabled_by_failures` ин ҷо НЕСТ: онро танҳо система мегузорад. Барқарорсозӣ
 * бошад маҳз гузариш ба `active` аст — ҳамин роҳи расмии «ман суроғаро ислоҳ
 * кардам».
 */
export const WEBHOOK_MANUAL_STATUSES = ["active", "paused"] as const;

export type WebhookManualStatus = (typeof WEBHOOK_MANUAL_STATUSES)[number];

/**
 * Ҳолати таҳвил — `models_webhook.WebhookDeliveryStatus`.
 *
 * `failed` ва `exhausted` ҚАСДАН ҷудоянд: якум камбудии ТАНЗИМОТ аст
 * (401/404 — одам бояд дахолат кунад), дуюм камбудии ДАСТРАСӢ (сервери мизоҷ
 * хомӯш буд). Бо як ҳолат панели дастгирӣ ин дуро фарқ карда наметавонист.
 */
export const WEBHOOK_DELIVERY_STATUSES = [
  "pending",
  "delivering",
  "succeeded",
  "failed",
  "exhausted",
  "dropped",
] as const;

export type WebhookDeliveryStatus = (typeof WEBHOOK_DELIVERY_STATUSES)[number];
export type WebhookDeliveryStatusLike = WebhookDeliveryStatus | (string & {});

/** Ҳолатҳои ТАМОМШУДА — `WebhookDeliveryStatus.terminal()`. */
export const WEBHOOK_TERMINAL_STATUSES = [
  "succeeded",
  "failed",
  "exhausted",
  "dropped",
] as const;

/** Ҳолатҳои НОКОМ — маҳз онҳо тугмаи «Такрор» мегиранд. */
export const WEBHOOK_FAILED_STATUSES = ["failed", "exhausted", "dropped"] as const;

/**
 * Як банди каталоги `GET /api/v1/integrations/events/` (136 рӯйдод).
 *
 * `domain` аз СЕРВЕР меояд ва ҳеҷ гоҳ аз коди рӯйдод ҳисоб намешавад: нисфи
 * доменҳо префикси номи объект доранд (`unit.*` → `properties`), ва
 * `project.health.changed` ба домени `executive` тааллуқ дорад.
 */
export interface WebhookEventDefinition {
  code: string;
  domain: WebhookEventDomainLike;
  name_key: string;
  description_key: string;
}

/** Сарлавҳаҳои иловагии мизоҷ; калидҳои эътимоднома дар backend рад мешаванд. */
export type WebhookExtraHeaders = Record<string, string>;

/** Ҷавоби ХОНИШ: `GET /webhooks/` ва `GET /webhooks/{id}/`. */
export interface WebhookEndpoint {
  id: UUID;
  name: string;
  url: string;
  /** 4 аломати аввали сирр — танҳо барои шинохти визуалӣ дар UI. */
  secret_prefix: string;
  /** Кодҳои обуна. Рӯйхати ХОЛӢ маънои «ҳеҷ чиз» дорад, на «ҳама». */
  events: string[];
  status: WebhookEndpointStatusLike;
  description: string;
  headers_extra: WebhookExtraHeaders;
  /** Аз рӯи ТАҲВИЛ, на аз рӯи кӯшиш; ҳар муваффақият онро ба сифр мебарад. */
  consecutive_failures: number;
  disabled_at: ISODateTime | null;
  last_success_at: ISODateTime | null;
  last_failure_at: ISODateTime | null;
  created_by_id: UUID | null;
  /** `expected_version`-и `PATCH` маҳз аз ҳамин майдон гирифта мешавад. */
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Ҷавоби СОХТАН ва РОТАТСИЯИ СИРР — ягона ҷои баромадани сирри хом.
 *
 * Сирр `hmac_sha256`-и имзоро месозад ва як бор нишон дода мешавад. Ҳамон
 * қоидаи `ApiKeyCreated`: ҳеҷ анбори браузер, ҳеҷ URL, ҳеҷ `console`.
 */
export interface WebhookEndpointCreated extends WebhookEndpoint {
  secret: string;
}

/** Бадани `POST /webhooks/` — `Idempotency-Key` ҲАТМӢ. */
export interface WebhookEndpointCreateBody {
  name: string;
  url: string;
  /** Ҳадди аққал як код; коди ношинос `422 webhook_event_unknown`. */
  events: string[];
  description?: string;
  headers_extra?: WebhookExtraHeaders;
}

/**
 * Бадани `PATCH /webhooks/{id}/`.
 *
 * `expected_version` ҲАТМИСТ ва аз `WebhookEndpoint.row_version` меояд: бе он
 * `400 expected_version_required`, бо версияи кӯҳна — `409`. Ин на расмият
 * аст: ду маъмур метавонистанд ҳамзамон `events`-ро таҳрир кунанд ва охирин
 * навишт бидуни ҳеҷ аломат обунаи дигареро нест мекард.
 */
export interface WebhookEndpointUpdateBody {
  name?: string;
  url?: string;
  events?: string[];
  description?: string;
  headers_extra?: WebhookExtraHeaders;
  /** Танҳо `active` ё `paused` — ниг. `WEBHOOK_MANUAL_STATUSES`. */
  status?: WebhookManualStatus;
  expected_version: number;
}

/**
 * Сатри журнали таҳвил.
 *
 * `payload` АЛЛАКАЙ дар backend ниқоб шудааст (`services_webhook._clean_payload`)
 * — иҷозати `integration.view_deliveries` хатари ПАСТ дорад ва набояд ба
 * маълумоти хом бирасад.
 */
export interface WebhookDelivery {
  id: UUID;
  endpoint_id: UUID;
  event_code: string;
  /** Идентификатори ХУДИ рӯйдод (на таҳвил) — як рӯйдод, як навбат. */
  event_id: UUID;
  payload: Record<string, unknown>;
  status: WebhookDeliveryStatusLike;
  attempt_count: number;
  next_attempt_at: ISODateTime | null;
  response_status: number | null;
  /** Максимум 1 КБ ва аз сирр филтршуда (`http_client.sanitize_snippet`). */
  response_snippet: string;
  error_message: string;
  duration_ms: number | null;
  /** Таҳвиле, ки ин сатр такрори (replay) он аст. */
  replay_of_id: UUID | null;
  created_at: ISODateTime;
  completed_at: ISODateTime | null;
}

/** Филтрҳои `GET /webhooks/{id}/deliveries/`. */
export interface WebhookDeliveryFilters {
  status?: WebhookDeliveryStatusLike;
  event_code?: string;
}

/** Филтрҳои `GET /webhooks/`. */
export interface WebhookEndpointListFilters {
  status?: WebhookEndpointStatusLike;
  search?: string;
  ordering?: string;
}
