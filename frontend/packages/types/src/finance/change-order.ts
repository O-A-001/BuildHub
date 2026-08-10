// Фармоиши тағйирот ва ислоҳи буҷет (Phase 7.8).
//
// Се модел ба се саволи ҷудо ҷавоб медиҳанд: `ChangeOrder` — «чӣ ва чаро»,
// `ChangeOrderLine` — «дар кадом коди хароҷот ва чӣ қадар»,
// `ChangeOrderImpact` — «дар ВОҚЕЪ чӣ иваз шуд». Сатрҳо НИЯТанд, impact
// НАТИҶАи амал ва далели ТАҒЙИРНОПАЗИРи таърихӣ.
//
// Сарчашма: `apps/finance/models_change_order.py` +
// `apps/finance/serializers_change_order.py` +
// `services_change_order.change_order_summary`.

import type {
  FinanceGeneratedAt,
  FinanceListParams,
  ISODate,
  ISODateTime,
  MoneyString,
  QuantityString,
  UnitRateString,
  UUID,
} from "./common";

// --- Enum-ҳо -----------------------------------------------------------------

/** `ChangeOrder.ChangeType`. */
export type ChangeType =
  | "scope_change"
  | "quantity_change"
  | "price_change"
  | "design_change"
  | "client_change"
  | "unforeseen_condition"
  | "other";

export const CHANGE_TYPES = [
  "scope_change",
  "quantity_change",
  "price_change",
  "design_change",
  "client_change",
  "unforeseen_condition",
  "other",
] as const satisfies readonly ChangeType[];

/**
 * `ChangeOrder.Status`.
 *
 * `implemented` ЯГОНА ҳолатест, ки бо `applied_at` ҳамроҳ шуда метавонад
 * (`ck_change_order_applied_requires_implemented`).
 */
export type ChangeOrderStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "cancelled"
  | "implemented";

export const CHANGE_ORDER_STATUSES = [
  "draft",
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "cancelled",
  "implemented",
] as const satisfies readonly ChangeOrderStatus[];

/** `ChangeOrderImpact.TargetType` — ба чӣ зада шуд. */
export type ChangeOrderTargetType = "budget" | "contract" | "commitment";

export const CHANGE_ORDER_TARGET_TYPES = [
  "budget",
  "contract",
  "commitment",
] as const satisfies readonly ChangeOrderTargetType[];

// --- ChangeOrderLine ---------------------------------------------------------

/**
 * `ChangeOrderLineSerializer` — `amount` СЕРВЕР-ҳисоб:
 * `(quantity ё 1) × unit_rate`.
 *
 * `amount` метавонад МАНФӢ бошад: сатри камкунӣ бо `unit_rate`-и манфӣ ифода
 * мешавад. Маҳдудияти `amount >= 0`-и сатрҳои шартнома ин ҷо ҚАСДАН нест —
 * он ҷо маблағи имзошуда буд, ин ҷо ТАФОВУТ.
 */
export interface ChangeOrderLine {
  id: UUID;
  change_order: UUID;
  cost_code: UUID;
  description: string;
  quantity: QuantityString | null;
  unit: string;
  unit_rate: UnitRateString | null;
  amount: MoneyString;
  wbs_node: UUID | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `ChangeOrderLineWriteSerializer` — сатр дар дохили `POST change-orders/`. */
export interface ChangeOrderLineNestedBody {
  cost_code: UUID;
  description?: string;
  quantity?: QuantityString | null;
  unit?: string;
  /** Метавонад МАНФӢ бошад — ниг. шарҳи `ChangeOrderLine`. */
  unit_rate: UnitRateString;
  wbs_node?: UUID | null;
}

/** `ChangeOrderLineCreateSerializer` — ҳамон воридот + `change_order`. */
export interface ChangeOrderLineCreateBody {
  change_order: UUID;
  cost_code: UUID;
  description?: string;
  quantity?: QuantityString | null;
  unit?: string;
  unit_rate: UnitRateString;
  wbs_node?: UUID | null;
}

/** `ChangeOrderLineUpdateSerializer` — танҳо дар CO-и `draft`. */
export interface ChangeOrderLineUpdateBody {
  cost_code?: UUID;
  description?: string;
  quantity?: QuantityString | null;
  unit?: string;
  unit_rate?: UnitRateString;
  wbs_node?: UUID | null;
}

export type ChangeOrderLineFilters = FinanceListParams & {
  change_order?: UUID;
  cost_code?: UUID;
  wbs_node?: UUID;
};

// --- ChangeOrderImpact -------------------------------------------------------

/**
 * `ChangeOrderImpactSerializer` — ПУРРА хонданӣ ва ТАҒЙИРНОПАЗИР.
 *
 * `(change_order, target_type, target_id)` дар сатҳи БАЗА ЯГОНА аст: як CO
 * ба як ҳадаф маҳз ЯК бор мезанад — ҳимояи охирин аз ҳисоби дукарата.
 */
export interface ChangeOrderImpact {
  id: UUID;
  change_order: UUID;
  target_type: ChangeOrderTargetType;
  target_id: UUID;
  amount_before: MoneyString;
  amount_after: MoneyString;
  /** `amount_after − amount_before` — ҳисоби СЕРВЕР. */
  delta: MoneyString;
  applied_at: ISODateTime;
  created_at: ISODateTime;
  row_version: number;
}

export type ChangeOrderImpactFilters = FinanceListParams & {
  change_order?: UUID;
  target_type?: ChangeOrderTargetType;
  target_id?: UUID;
};

// --- ChangeOrder -------------------------------------------------------------

/**
 * `ChangeOrderSerializer` — ПУРРА хонданӣ.
 *
 * `cost_impact` ҷамъи сатрҳост ва метавонад МАНФӢ бошад (камкунии ҳаҷм).
 * `effective_date` санаи КОРИИ эътибор аст (давраи молиявии он санҷида
 * мешавад), `applied_at` лаҳзаи ТЕХНИКИИ навишт — омехтани онҳо CO-и «аз
 * 1-уми март»-ро ба моҳи нодуруст меандохт. `is_applied` ягона ҷавоби
 * дурусти «оё пул аллакай ҳисоб шудааст».
 */
export interface ChangeOrder {
  id: UUID;
  project: UUID;
  contract: UUID | null;
  number: string;
  title: string;
  change_type: ChangeType;
  reason: string;
  status: ChangeOrderStatus;
  cost_impact: MoneyString;
  /** Метавонад МАНФӢ бошад (тезонидани корҳо) — маҳдудият қасдан нест. */
  schedule_impact_days: number;
  currency: string;
  requested_by: UUID | null;
  approved_by: UUID | null;
  effective_date: ISODate | null;
  applied_at: ISODateTime | null;
  is_applied: boolean;
  lines: ChangeOrderLine[];
  impacts: ChangeOrderImpact[];
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `ChangeOrderCreateSerializer` — сабаб ҲАТМӢ (шакл + service + БАЗА). */
export interface ChangeOrderCreateBody {
  project: UUID;
  contract?: UUID | null;
  title: string;
  change_type?: ChangeType;
  reason: string;
  schedule_impact_days?: number;
  currency?: string;
  effective_date?: ISODate | null;
  lines?: ChangeOrderLineNestedBody[];
}

/** `ChangeOrderUpdateSerializer` — ТАНҲО дар `draft`. */
export interface ChangeOrderUpdateBody {
  contract?: UUID | null;
  title?: string;
  change_type?: ChangeType;
  reason?: string;
  schedule_impact_days?: number;
  effective_date?: ISODate | null;
}

export type ChangeOrderFilters = FinanceListParams & {
  status?: ChangeOrderStatus;
  project?: UUID;
  contract?: UUID;
  change_type?: ChangeType;
  currency?: string;
};

/**
 * Ҷавоби `GET change-orders/{id}/summary/`.
 *
 * Ҳар се рақами буҷет ошкоро дида мешаванд, то корбар «плани аслӣ» ва
 * «плани ҷорӣ»-ро омехта накунад. Онҳо `null`-анд, агар лоиҳа буҷети
 * тасдиқшуда надошта бошад.
 */
export interface ChangeOrderSummary extends FinanceGeneratedAt {
  change_order_id: UUID;
  lines_total: MoneyString;
  cost_impact: MoneyString;
  schedule_impact_days: number;
  applied: boolean;
  budget_id: UUID | null;
  budget_original_total: MoneyString | null;
  budget_approved_changes_total: MoneyString | null;
  budget_current_total: MoneyString | null;
}
