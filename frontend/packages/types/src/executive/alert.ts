// Огоҳӣ ва қоидаҳои он (Phase 10.6, §60, §64, §65, §111, §132).
//
// Сарчашма: `models_alert.py`, `alert_metrics.py`, `serializers_alert.py`,
// `views_alert.py`, `services_alert.py`.
//
// *** §111 — МЕТРИКА АЗ РӮЙХАТИ САФЕД, НА АЗ ВУРУДИ ОЗОД ***
// Реестри метрикаҳо дар КОДи backend мерӯяд ва аз
// `GET /executive/alert-metrics/` меояд. Ин ҷо рӯйхати кодҳо ТАКРОР
// НАМЕШАВАД: нусхаи маҳаллӣ ногузир аз реестр ҷудо мешуд ва UI қоидаи
// «метрикаи вуҷуднадошта»-ро месохт. Типи `ExecutiveAlertMetric` шакли як
// сатри ҳамон endpoint аст — ҳамин ва бас.
//
// *** ЧАРО `ExecutiveAlert` МАЙДОНИ ТАҲРИРШАВАНДА НАДОРАД ***
// `ExecutiveAlertViewSet` `PUT`/`PATCH` УМУМАН эълон намекунад: ҳолат танҳо
// аз `acknowledge`/`assign`/`transition`/`resolve`/`dismiss` ҳаракат мекунад.

import type { DecimalString, ISODateTime, UUID } from "../index";

// =============================================================================
// 1. Луғатҳо
// =============================================================================

/** `AlertCategory` — 11 домен, на зиёд ва на кам (§60). */
export const ALERT_CATEGORIES = [
  "schedule",
  "finance",
  "sales",
  "procurement",
  "warehouse",
  "quality",
  "workforce",
  "customer",
  "handover",
  "compliance",
  "system",
] as const;
export type AlertCategory = (typeof ALERT_CATEGORIES)[number];

/** `AlertOperator` — ПАНҶ амал ва бас (§111: ҳеҷ ифодаи худсохт). */
export const ALERT_OPERATORS = ["gt", "gte", "lt", "lte", "eq"] as const;
export type AlertOperator = (typeof ALERT_OPERATORS)[number];

/** `AlertSeverity`. */
export const ALERT_SEVERITIES = ["info", "warning", "high", "critical"] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

/** `AlertStatus`. */
export const ALERT_STATUSES = [
  "open",
  "acknowledged",
  "in_progress",
  "resolved",
  "dismissed",
] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

/** Огоҳии «зинда» (`OPEN_ALERT_STATUSES`). */
export const OPEN_ALERT_STATUSES = ["open", "acknowledged", "in_progress"] as const;

/**
 * Матритсаи гузариш (`services_alert.ALERT_TRANSITIONS`).
 *
 * Такрори клиентӣ танҳо барои ПИНҲОН кардани тугмаи бемаъно аст; қарори
 * ниҳоӣ ҳамеша аз они сервер (`alert_transition_invalid`, 422).
 */
export const ALERT_TRANSITIONS: Readonly<Record<AlertStatus, readonly AlertStatus[]>> = {
  open: ["acknowledged", "dismissed"],
  acknowledged: ["in_progress", "dismissed"],
  in_progress: ["resolved", "dismissed"],
  resolved: [],
  dismissed: [],
};

/** Сабабҳои МОШИНИИ ҳал — UI онҳоро тарҷума мекунад. */
export const ALERT_RESOLVED_REASONS = ["condition_cleared", "manual"] as const;
export type AlertResolvedReason = (typeof ALERT_RESOLVED_REASONS)[number];

/** Воҳиди намоиши остона (`AlertMetric.unit`). */
export const ALERT_METRIC_UNITS = ["count", "days", "percent", "currency"] as const;
export type AlertMetricUnit = (typeof ALERT_METRIC_UNITS)[number];

/** Ҳадди `cooldown_hours` (`AlertRuleWriteSerializer`). */
export const ALERT_COOLDOWN_MAX_HOURS = 720;

// =============================================================================
// 2. Реестри метрика (§111)
// =============================================================================

/**
 * Як сатри `GET /executive/alert-metrics/` (`AlertMetricSerializer`).
 *
 * `permission` коди дарвозаи домен аст: UI метавонад метрикаеро, ки корбар
 * ҳеҷ гоҳ намебинад, хокистарӣ кунад. `higher_is_worse` танҳо ба интихоби
 * ПЕШФАРЗИ оператор меравад, на ба ҳисоб.
 */
export interface ExecutiveAlertMetric {
  code: string;
  name_key: string;
  category: AlertCategory;
  unit: AlertMetricUnit;
  permission: string | null;
  higher_is_worse: boolean;
}

// =============================================================================
// 3. Қоида
// =============================================================================

/** Қоидаи огоҳӣ (`AlertRuleSerializer`). */
export interface ExecutiveAlertRule {
  id: UUID;
  /** `^[a-z0-9_]{1,64}$`; маҳз ӯ ба `fingerprint` меравад, на `name`. */
  code: string;
  name: string;
  description: string;
  category: AlertCategory;
  /** ТАНҲО коди реестри `alert-metrics/`. */
  metric: string;
  operator: AlertOperator;
  threshold: DecimalString;
  severity: AlertSeverity;
  is_active: boolean;
  auto_resolve: boolean;
  cooldown_hours: number;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Бадани сохтан/таҳрири қоида (`AlertRuleWriteSerializer`). */
export interface ExecutiveAlertRuleWriteBody {
  code: string;
  name: string;
  description?: string;
  category: AlertCategory;
  metric: string;
  operator: AlertOperator;
  /** Сатр мемонад: `parseFloat` дақиқии `Decimal`-ро мешиканад. */
  threshold: DecimalString;
  severity?: AlertSeverity;
  is_active?: boolean;
  auto_resolve?: boolean;
  /** 0..720 */
  cooldown_hours?: number;
}

/** Филтрҳои `GET /executive/alert-rules/`. */
export type ExecutiveAlertRuleFilters = {
  category?: AlertCategory | "";
  severity?: AlertSeverity | "";
  is_active?: boolean;
  search?: string;
  ordering?: string;
};

// =============================================================================
// 4. Огоҳӣ
// =============================================================================

/**
 * §132 — истиноди объекти манбаъ.
 *
 * `ExecutiveAlert.source_link` ҲАМЕША объект аст (ҳатто холӣ), то мизоҷ ду
 * шакли ҷавобро коркард накунад. URL ин ҷо НЕСТ: роҳи frontend дар backend
 * навишта намешавад ва аз ҷадвали роҳҳои худи UI сохта мешавад.
 */
export interface ExecutiveAlertSourceLink {
  type: string;
  id: string;
}

/** Як огоҳии зинда ё бойгонишуда (`ExecutiveAlertSerializer`). */
export interface ExecutiveAlert {
  id: UUID;
  rule: UUID | null;
  /** Нусхаи матнии `rule.code` — огоҳӣ пас аз ҳазфи қоида беном намемонад. */
  rule_code: string;
  category: AlertCategory;
  severity: AlertSeverity;
  /** Калиди i18n, на матни тайёр. */
  title_key: string;
  /** Танҳо РАҚАМ ва КОД — ҳеҷ PII (ниг. `models_alert`). */
  detail: Record<string, unknown>;
  project: UUID | null;
  fingerprint: string;
  status: AlertStatus;
  metric_value: DecimalString | null;
  threshold_value: DecimalString | null;
  first_seen_at: ISODateTime;
  last_seen_at: ISODateTime;
  occurrence_count: number;
  acknowledged_at: ISODateTime | null;
  resolved_at: ISODateTime | null;
  resolved_reason: string;
  /** §65 — «шароит бартараф шуд, вале қоида `auto_resolve` надорад». */
  ready_for_review: boolean;
  dismissed_reason: string;
  source_type: string;
  source_id: string;
  source_link: ExecutiveAlertSourceLink;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Огоҳии ДАСТӢ (`ManualAlertWriteSerializer`). `source_*` ҲАТМӢ (§132). */
export interface ExecutiveManualAlertBody {
  category: AlertCategory;
  severity: AlertSeverity;
  title_key: string;
  detail?: Record<string, unknown>;
  project?: UUID | null;
  source_type: string;
  source_id: string;
}

/** `POST /executive/alerts/{id}/acknowledge/`. */
export interface ExecutiveAlertAcknowledgeBody {
  note?: string;
}

/** `POST /executive/alerts/{id}/assign/`. */
export interface ExecutiveAlertAssignBody {
  user: UUID;
  note?: string;
}

/** `POST /executive/alerts/{id}/transition/`. */
export interface ExecutiveAlertTransitionBody {
  to_status: AlertStatus;
  reason?: string;
}

/** `POST /executive/alerts/{id}/resolve/`. Такрор → 409 `alert_already_resolved`. */
export interface ExecutiveAlertResolveBody {
  reason?: string;
}

/**
 * `POST /executive/alerts/{id}/dismiss/`.
 *
 * `reason` ҲАТМИСТ ва бо матни холӣ 422 мегирад: бе сабаб «рад» ҳазфи хомӯш
 * мешуд. Аз ин рӯ дар TS он ИХТИЁРӢ НЕСТ.
 */
export interface ExecutiveAlertDismissBody {
  reason: string;
}

/** Ҳисобкунакҳои як иҷрои муҳаррик (`EvaluateResultSerializer`). */
export interface ExecutiveAlertEvaluateResult {
  rules: number;
  rows: number;
  created: number;
  updated: number;
  resolved: number;
  /** Шароит бартараф шуд, вале қоида `auto_resolve` надорад (§65). */
  flagged: number;
  /** Метрикаи ношинос — қоида сарфи назар шуд. */
  skipped: number;
}

/** Филтрҳои `GET /executive/alerts/`. */
export type ExecutiveAlertFilters = {
  status?: AlertStatus | "";
  severity?: AlertSeverity | "";
  category?: AlertCategory | "";
  project?: UUID | "";
  ready_for_review?: boolean;
  search?: string;
  ordering?: string;
};
