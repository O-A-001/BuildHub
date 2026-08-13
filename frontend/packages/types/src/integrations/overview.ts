// Типҳои ҶАМЪБАСТИ маркази интегратсия (Phase 12, §W2-E) —
// `backend/apps/integrations/serializers_overview.py`.
//
// *** ЧАРО ENDPOINT-и ҶУДО, НА ҶАМЪИ РӮЙХАТҲО ДАР КЛИЕНТ ***
// Нусхаи аввали саҳифаи ҷамъбаст рақамҳоро аз рӯйхатҳои мавҷуда меҳисобид: он
// барои ҳар endpoint як дархости `deliveries/` мезад ва танҳо 100 сатри
// охиринро медид. Барои ширкати серҳаракат рақам КАМТАР аз ҳақиқат мешуд.
// `GET /overview/` ҳамаро дар ҲАШТ `aggregate` меорад ва шумораи пурсиш аз
// шумораи endpoint вобаста НЕСТ.

import type { ISODate, ISODateTime, UUID } from "../index";

/** Калидҳо: `ApiKeySummarySerializer`. */
export interface IntegrationApiKeySummary {
  total: number;
  /**
   * Ҳолати `active` ВА мӯҳлат нагузашта.
   *
   * Танҳо `status` дурӯғ мебуд: ҳеҷ задачаи даврӣ калиди мӯҳлатгузаштаро ба
   * `expired` намегардонад (ниг. `ApiKey.is_usable`).
   */
  active: number;
  revoked: number;
  /** Калидҳои ФАЪОЛ, ки дар 14 рӯзи оянда мӯҳлаташон мегузарад. */
  expiring_soon: number;
}

/** Webhook-ҳо: `WebhookSummarySerializer`. */
export interface IntegrationWebhookSummary {
  total: number;
  active: number;
  paused: number;
  /** Хомӯшшуда бо қарори СИСТЕМА — ҳамеша дар `attention` низ мебарояд. */
  disabled_by_failures: number;
}

/**
 * Таҳвилҳои тирезаи `window_hours`: `DeliverySummarySerializer`.
 *
 * `total` ба ҷамъи чор майдони дигар баробар НЕСТ — `dropped` сутуни худро
 * надорад (ниг. `services_overview._delivery_window`). UI набояд онро аз нав
 * ҳисоб кунад.
 */
export interface IntegrationDeliverySummary {
  total: number;
  succeeded: number;
  failed: number;
  /** `pending` + `delivering` дар як рақам. */
  pending: number;
  exhausted: number;
}

/** Як сутуни диаграммаи 7-рӯза; `failed` = `failed` + `exhausted`. */
export interface IntegrationDeliveryDayPoint {
  date: ISODate;
  succeeded: number;
  failed: number;
}

/** Се сатҳи ҷиддият — UI ранги худро маҳз аз онҳо мегирад. */
export const ATTENTION_SEVERITIES = ["critical", "warning", "info"] as const;

export type IntegrationAttentionSeverity = (typeof ATTENTION_SEVERITIES)[number];
export type IntegrationAttentionSeverityLike =
  | IntegrationAttentionSeverity
  | (string & {});

/**
 * Кодҳои СОБИТИ мушкилот — `services_overview.AttentionCode`.
 *
 * Матни худсохти backend ба UI дода НАМЕШАВАД: фронт бо коди устувор тарҷумаи
 * худро интихоб мекунад ва тағйири ибораи тоҷикӣ ҳеҷ гоҳ ба мигратсияи
 * frontend табдил намеёбад.
 */
export const ATTENTION_CODES = [
  "webhook_disabled_by_failures",
  "api_key_expiring_soon",
  "delivery_exhausted",
] as const;

export type IntegrationAttentionCode = (typeof ATTENTION_CODES)[number];
export type IntegrationAttentionCodeLike = IntegrationAttentionCode | (string & {});

/**
 * Як мушкили АМАЛӢ бо объекти мушаххас.
 *
 * `context` рақамҳои лозимаро мебарад (`days_left`, `consecutive_failures`,
 * `attempt_count`), то UI онҳоро ХУДАШ ҳисоб накунад.
 */
export interface IntegrationAttentionItem {
  code: IntegrationAttentionCodeLike;
  severity: IntegrationAttentionSeverityLike;
  /** `WebhookEndpoint` | `WebhookDelivery` | `ApiKey`. */
  object_type: string;
  object_id: UUID;
  /** Номи хондашавандаи объект — аллакай аз сервер. */
  object_label: string;
  context: Record<string, unknown>;
}

/** Ҷавоби `GET /api/v1/integrations/overview/`. */
export interface IntegrationOverview {
  api_keys: IntegrationApiKeySummary;
  webhooks: IntegrationWebhookSummary;
  deliveries_24h: IntegrationDeliverySummary;
  deliveries_7d: IntegrationDeliveryDayPoint[];
  last_delivery_at: ISODateTime | null;
  last_failure_at: ISODateTime | null;
  attention: IntegrationAttentionItem[];
  /** Тирезаи `deliveries_24h` дар СОАТ — то UI сарлавҳаро сахт нанависад. */
  window_hours: number;
  generated_at: ISODateTime;
}
