// Нақшаи қистҳо ва ҷадвали пардохт (Phase 9.4).
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `serializers_portal_billing.py` (`PortalInstallmentPlanSerializer`,
// `PortalPlanSummarySerializer`, `PortalScheduleItemSerializer`),
// `serializers_staff_billing.py` ва `models_installment.py`.
//
// *** ҶАМЪБАСТРО СЕРВЕР МЕШУМОРАД (§42) ***
// `InstallmentPlanSummary` пурра аз `services_installment.plan_summary`
// меояд. Frontend ҲЕҶ як ададро аз нав намешуморад: ҷамъи сатрҳо дар
// браузер ва ҷамъи сервер бо ду қоидаи яклухткунӣ ду «қарзи гуногун»
// месохтанд, ва харидор ҳамонеро бовар мекард, ки калонтар буд.
//
// `outstanding_amount`-и сатр низ аз СЕРВЕР меояд (дар модел `@property`
// аст, вале serializer онро ҳамчун майдони оддӣ мебарорад) — `amount -
// paid_amount` дар клиент ҳисоб карда НАМЕШАВАД.

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";

// =============================================================================
// Enum-ҳо — `models_installment.py`
// =============================================================================

/** Даврияти пардохт — `InstallmentFrequency`. */
export const PLAN_FREQUENCIES = ["monthly", "quarterly", "custom"] as const;

export type PlanFrequency = (typeof PLAN_FREQUENCIES)[number];

/**
 * Ҳолати нақша — `InstallmentPlanStatus`.
 *
 * Дар портал ТАНҲО `active`/`completed`/`restructured` меоянд
 * (`CUSTOMER_VISIBLE_PLAN_STATUSES` дар `views_portal_billing.py`):
 * `draft` ҳуҷҷати дохилист ва `cancelled` таърихи дохилӣ.
 */
export const PLAN_STATUSES = [
  "draft",
  "active",
  "completed",
  "cancelled",
  "restructured",
] as const;

export type PlanStatus = (typeof PLAN_STATUSES)[number];

/**
 * Ҳолати сатри ҷадвал — `InstallmentItemStatus`.
 *
 * `partially_paid` ва `overdue` кодҳои ДОХИЛианд ва ҳеҷ гоҳ ба экран
 * намебароянд: ҳар кадом дар `@buildhub/i18n` ҷумлаи худро дорад (§96).
 */
export const SCHEDULE_ITEM_STATUSES = [
  "upcoming",
  "due",
  "partially_paid",
  "paid",
  "overdue",
  "cancelled",
] as const;

export type ScheduleItemStatus = (typeof SCHEDULE_ITEM_STATUSES)[number];

/** Навъи ислоҳи нуқтавии сатр — `InstallmentAdjustmentKind` (танҳо корманд). */
export const INSTALLMENT_ADJUSTMENT_KINDS = [
  "due_date_shift",
  "amount_change",
  "fee_waiver",
  "discount",
  "write_off",
  "other",
] as const;

export type InstallmentAdjustmentKind = (typeof INSTALLMENT_ADJUSTMENT_KINDS)[number];

// =============================================================================
// Сарҳади МУШТАРӢ
// =============================================================================

/**
 * Сатри ҷадвали пардохт — `PortalScheduleItemSerializer`.
 *
 * `principal`/`fee` ин ҷо НЕСТАНД: тақсими дохилии маблағ ба асл ва хизматрасонӣ
 * ба харидор чизе намедиҳад ва саволи «чаро фоиз?»-ро мезод, ки дар шартнома
 * ҷавоб дорад, на дар ҷадвал.
 */
export interface InstallmentScheduleItem {
  id: UUID;
  sequence: number;
  due_date: ISODate;
  amount: DecimalString;
  paid_amount: DecimalString;
  /** Аз СЕРВЕР меояд — `amount - paid_amount` дар клиент ҳисоб намешавад. */
  outstanding_amount: DecimalString;
  status: ScheduleItemStatus;
}

/**
 * Ҷамъбасти нақша — `PortalPlanSummarySerializer`.
 *
 * Ҳар як адад аз `services_installment.plan_summary` меояд. Экран ҳамонро
 * нишон медиҳад, ҳатто агар ҷамъи сатрҳои намоён дигар бошад (сатрҳои
 * `cancelled` ба ҷадвал намеоянд, вале ба ҳисоби сервер таъсир доранд).
 */
export interface InstallmentPlanSummary {
  currency: string;
  total_amount: DecimalString;
  down_payment: DecimalString;
  financed_amount: DecimalString;
  scheduled_amount: DecimalString;
  paid_amount: DecimalString;
  outstanding_amount: DecimalString;
  overdue_amount: DecimalString;
  items_count: number;
  next_due_date: ISODate | null;
  next_due_amount: DecimalString | null;
}

/**
 * Нақшаи қистҳои муштарӣ — `PortalInstallmentPlanSerializer`.
 *
 * Нақша, ҷадвал ва ҷамъбаст дар ЯК ҷавоб меоянд: се дархости ҷудогона се
 * лаҳзаи гуногуни базаро нишон медод ва ҷамъ бо ҷадвал мувофиқ намеомад.
 */
export interface CustomerInstallmentPlan {
  id: UUID;
  plan_number: string;
  status: PlanStatus;
  frequency: PlanFrequency;
  version: number;
  start_date: ISODate | null;
  end_date: ISODate | null;
  unit_number: string;
  project_name: string;
  summary: InstallmentPlanSummary;
  items: InstallmentScheduleItem[];
}

/** Филтрҳои `GET /portal/installments/`. */
export interface CustomerInstallmentFilters {
  status?: PlanStatus;
  /** `created_at` ё `start_date`. */
  ordering?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// Сарҳади КОРМАНД — `/customers/installment-plans/`
// =============================================================================

/** Нақша барои корманд — `InstallmentPlanSerializer.Meta.fields`. */
export interface StaffInstallmentPlan {
  id: UUID;
  customer: UUID;
  property: UUID | null;
  unit_number: string;
  contract: UUID | null;
  plan_number: string;
  currency: string;
  total_amount: DecimalString;
  down_payment: DecimalString;
  financed_amount: DecimalString;
  start_date: ISODate | null;
  end_date: ISODate | null;
  frequency: PlanFrequency;
  status: PlanStatus;
  version: number;
  supersedes: UUID | null;
  note: string;
  items_count: number;
  created_by: UUID | null;
  updated_by: UUID | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Сатри ҷадвал барои корманд — `InstallmentScheduleItemSerializer`. */
export interface StaffInstallmentScheduleItem {
  id: UUID;
  plan: UUID;
  sequence: number;
  due_date: ISODate;
  amount: DecimalString;
  principal: DecimalString | null;
  fee: DecimalString | null;
  status: ScheduleItemStatus;
  paid_amount: DecimalString;
  outstanding_amount: DecimalString;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Бадани `POST /customers/installment-plans/` —
 * `InstallmentPlanCreateSerializer`.
 *
 * `financed_amount` ин ҷо НЕСТ: онро танҳо сервис мебарорад (§33).
 */
export interface StaffInstallmentPlanCreateBody {
  customer: UUID;
  property: UUID;
  contract?: UUID | null;
  total_amount: DecimalString;
  down_payment?: DecimalString;
  currency?: string;
  frequency?: PlanFrequency;
  start_date?: ISODate | null;
  note?: string;
}

/** Сатри ҷадвали ДАСТӢ — `ScheduleRowSerializer` (§35). */
export interface ScheduleRowBody {
  due_date: ISODate;
  amount: DecimalString;
  principal?: DecimalString | null;
  fee?: DecimalString | null;
}

/** Бадани `POST …/generate-schedule/` — `GenerateScheduleSerializer` БЕ версия. */
export interface GenerateScheduleBody {
  count: number;
  first_due_date: ISODate;
  frequency?: PlanFrequency | null;
}

/** Бадани `POST …/set-schedule/` — `SetScheduleSerializer` БЕ версия. */
export interface SetScheduleBody {
  items: ScheduleRowBody[];
}

/** Бадани `POST …/restructure/` — `RestructureSerializer` БЕ версия. */
export interface RestructurePlanBody {
  reason: string;
  items: ScheduleRowBody[];
  effective_date?: ISODate | null;
}

/** Бадани `POST …/cancel/` — `CancelPlanSerializer` БЕ версия. */
export interface CancelPlanBody {
  reason: string;
}

/** Бадани `POST …/adjust/` — `AdjustItemSerializer` БЕ версия. */
export interface AdjustScheduleItemBody {
  item: UUID;
  kind: InstallmentAdjustmentKind;
  reason: string;
  due_date?: ISODate | null;
  amount?: DecimalString | null;
  effective_date?: ISODate | null;
}

/** Филтрҳои `GET /customers/installment-plans/`. */
export interface StaffInstallmentPlanFilters {
  status?: PlanStatus;
  customer?: UUID;
  property?: UUID;
  frequency?: PlanFrequency;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}
