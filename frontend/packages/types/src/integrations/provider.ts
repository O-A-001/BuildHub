// Типҳои PROVIDER ва ПАЙВАНД (Phase 12, §W2-E) —
// `backend/apps/integrations/providers.py` ва `serializers_overview.py`.
//
// *** ЧАРО ДАР ИН ФАЗА МАҲЗ ДУ PROVIDER ***
// Реестр танҳо ду сатр дорад ва ҳарду АСОСИ ВОҚЕИИ кориро доранд:
// `generic_webhook` → `WebhookEndpoint`, `rest_api_key` → `ApiKey`. Ҳеҷ 1С,
// ҳеҷ Telegram, ҳеҷ дарвозаи SMS — зеро барои онҳо ҳеҷ адаптер вуҷуд надорад
// ва сабти онҳо ҳамон «имконияти фурӯхташудаи холӣ» мебуд, ки лоиҳа онро дар
// `scope_registry` бо ҳазфи `documents.read` рад кард.

import type { ISODateTime, UUID } from "../index";

/**
 * Навъи provider — ҳамзамон ДИСКРИМИНАТОРИ объекти пуштибон.
 *
 * `outbound`/`inbound` самти ҲАРАКАТИ МАЪЛУМОТро мегӯянд, на самти дархостро:
 * webhook маълумотро аз мо БЕРУН мебарад, калиди API бошад ба мизоҷ имкон
 * медиҳад, ки маълумотро ДАРУН аз мо гирад.
 */
// `outbound_message` (Phase 14) навъ аст, вале дар `PROVIDER_REGISTRY` сатр
// НАДОРАД: адаптери воқеии SMS/почта вуҷуд надорад ва сатри «намоишӣ» пайванди
// имконнопазирро месохт. Ҳолати ВОҚЕИИ канал дар `GET /notifications/channels/`
// зиндагӣ мекунад — ниг. `apps/integrations/providers.py`.
export const PROVIDER_KINDS = [
  "outbound_webhook",
  "inbound_api_key",
  "outbound_message",
] as const;

export type ProviderKind = (typeof PROVIDER_KINDS)[number];
export type ProviderKindLike = ProviderKind | (string & {});

/** Кодҳои provider бо тартиби реестр (webhook аввал — ниг. `providers.py`). */
export const PROVIDER_CODES = ["generic_webhook", "rest_api_key"] as const;

export type ProviderCode = (typeof PROVIDER_CODES)[number];
export type ProviderCodeLike = ProviderCode | (string & {});

/**
 * Он чи provider ВОҚЕАН карда метавонад.
 *
 * Ҳар қобилият ба коди мавҷуда рост меояд — «қобилияти ояндадор» дар ин
 * рӯйхат ҳамон дурӯғест, ки реестри backend рад мекунад.
 */
export const PROVIDER_CAPABILITIES = [
  "event_push",
  "signed_payload",
  "delivery_log",
  "replay",
  "read_api",
  "write_api",
  "scoped_access",
  "key_rotation",
] as const;

export type ProviderCapability = (typeof PROVIDER_CAPABILITIES)[number];
export type ProviderCapabilityLike = ProviderCapability | (string & {});

/** Як банди каталоги `GET /api/v1/integrations/providers/`. */
export interface ProviderDefinition {
  code: ProviderCodeLike;
  name_key: string;
  description_key: string;
  kind: ProviderKindLike;
  capabilities: ProviderCapabilityLike[];
  /** Оё ин provider НАМОИШӢ аст (бе адаптери воқеӣ). Дар Phase 12 ҳарду `false`. */
  is_demo: boolean;
}

/**
 * Ҳолати пайванд — `models_provider.CompanyIntegrationStatus`.
 *
 * `connected`/`disconnected` қарори ОДАМ; `error` хулосаи СИСТЕМА. Одам
 * `error`-ро гузошта НАМЕТАВОНАД (`validate_requested_status`), вагарна
 * ҳолати хато ба тамғаи бемаънои дастӣ табдил меёфт.
 */
export const CONNECTION_STATUSES = ["connected", "disconnected", "error"] as const;

export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];
export type ConnectionStatusLike = ConnectionStatus | (string & {});

/** Ҳолатҳое, ки ОДАМ гузошта метавонад — `validate_requested_status`. */
export const CONNECTION_MANUAL_STATUSES = ["connected", "disconnected"] as const;

export type ConnectionManualStatus = (typeof CONNECTION_MANUAL_STATUSES)[number];

/**
 * Сабабҳои ҳолати ҳисобшуда — `resolve_connection_state`.
 *
 * Сатри ХОЛӢ маънои «сабаб нест» дорад (ҳолат бе ихтилоф аст).
 */
export const CONNECTION_STATUS_REASONS = ["no_active_backing", "unknown_provider"] as const;

export type ConnectionStatusReason = (typeof CONNECTION_STATUS_REASONS)[number];
export type ConnectionStatusReasonLike = ConnectionStatusReason | (string & {});

/**
 * Як пайванди ширкат — `CompanyIntegrationSerializer`.
 *
 * *** СЕ МАЙДОНИ ҲОЛАТ ВА ЧАРО ҲАР СЕ ЛОЗИМАНД ***
 *
 * * `status` — ҳолати ВОҚЕӢ, ки сервер ҲИСОБ мекунад. `connected` ТАНҲО он
 *   гоҳ, ки одам пайвастро эълон кардааст ВА ҳадди ақал як объекти пуштибони
 *   ФАЪОЛ вуҷуд дорад;
 * * `requested_status` — НИЯТи одам, сатри худи база;
 * * `status_reason` — чаро ҳисоб аз ният фарқ мекунад (`no_active_backing`).
 *
 * Бе якум саҳифа «Пайваст шуд»-и ДУРӮҒ менавишт; бе дуюм соҳиб намефаҳмид, ки
 * худаш чиро эълон карда буд; бе сеюм ӯ намедонист чӣ кор кунад. UI ҳеҷ гоҳ
 * `requested_status`-ро ҳамчун ҳолати намоиш намегирад.
 */
export interface CompanyIntegration {
  id: UUID;
  provider_code: ProviderCodeLike;
  /** `null` — коди аз реестр ҳазфшуда; `status` дар чунин ҳолат `error` аст. */
  provider: ProviderDefinition | null;
  /** ҲИСОБШУДА аз ҷониби сервер. */
  status: ConnectionStatusLike;
  status_reason: ConnectionStatusReasonLike | "";
  /** Сатри ХУДИ база — нияти эълоншудаи одам. */
  requested_status: ConnectionStatusLike;
  connected_at: ISODateTime | null;
  last_sync_at: ISODateTime | null;
  /** Ҳеҷ гоҳ сирр надорад — калиди ба сирр монанд `422` мегирад. */
  settings: Record<string, unknown>;
  is_demo: boolean;
  created_by_id: UUID | null;
  /** `expected_version`-и `PATCH` маҳз аз ҳамин майдон меояд. */
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Бадани `POST /connections/` — `Idempotency-Key` ҲАТМӢ.
 *
 * `status` дар бадан НЕСТ: сохтани пайванд худаш маънои «пайваст мекунам»
 * дорад ва сатри фавран `disconnected` танҳо ҳолати бемаъно медод.
 */
export interface CompanyIntegrationCreateBody {
  provider_code: ProviderCodeLike;
  settings?: Record<string, unknown>;
  is_demo?: boolean;
}

/**
 * Бадани `PATCH /connections/{id}/` — `expected_version` ҲАТМӢ.
 *
 * `provider_code` тағйирнопазир аст ва дар бадан вуҷуд надорад.
 */
export interface CompanyIntegrationUpdateBody {
  status?: ConnectionManualStatus;
  settings?: Record<string, unknown>;
  last_sync_at?: ISODateTime | null;
  expected_version: number;
}

/** Филтрҳои `GET /connections/`. */
export interface CompanyIntegrationListFilters {
  status?: ConnectionStatusLike;
  provider_code?: ProviderCodeLike;
  is_demo?: boolean;
  ordering?: string;
}

/** `details`-и `422 business_rule_violation` бо `reason: "secret_like_key"`. */
export interface ConnectionSettingsRejectedDetail {
  field: string;
  reason: string;
  /** Калидҳои РАДшуда — UI маҳз онҳоро номбар мекунад. */
  keys?: string[];
}
