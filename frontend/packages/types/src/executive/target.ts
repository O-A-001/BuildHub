// Ҳадафҳои KPI (Phase 10 W0) — ЯГОНА чизест, ки корбар танзим мекунад.
//
// Сарчашма: `models_foundation.ExecutiveKPITarget` +
// `serializers_foundation.KPITargetSerializer` / `KPITargetWriteSerializer`.
//
// ТАЪРИФИ KPI дар КОД аст (`kpi_registry.py`) — ҷадвали таърифҳо ҚАСДАН
// сохта нашудааст (§112). Аз ин рӯ ин ҷо ҳеҷ `formula`/`expression` нест ва
// набояд пайдо шавад.

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";

export interface ExecutiveKPITarget {
  id: UUID;
  kpi_code: string;
  /** `null` = ҳадафи пешфарзи тамоми ШИРКАТ. */
  project: UUID | null;
  /** Танҳо ХОНИШ — сутуни резервии мавҷи оянда. */
  portfolio: UUID | null;
  target_value: DecimalString | null;
  warning_threshold: DecimalString | null;
  critical_threshold: DecimalString | null;
  effective_from: ISODate;
  /** `null` = ҳадафи ФАЪОЛ (маҳз ин шарт дар constraint-и ягонагӣ аст). */
  effective_to: ISODate | null;
  note: string;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Бадани сохтан/таҳрир.
 *
 * Тартиби ҳадҳо ба ҶИҲАТИ KPI вобаста аст ва дар СЕРВЕР санҷида мешавад
 * (`_check_threshold_order`) — мизоҷ онро такрор намекунад, вагарна ду
 * қоидаи мухталиф пайдо мешуд:
 * * `higher_is_better`: `critical ≤ warning ≤ target`;
 * * `lower_is_better`:  `target ≤ warning ≤ critical`;
 * * `target_range`: ҳадҳо ИНҲИРОФи иҷозатдодаанд (мусбат, `warning ≤ critical`).
 */
export interface ExecutiveKPITargetWriteBody {
  kpi_code: string;
  project?: UUID | null;
  target_value?: DecimalString | null;
  warning_threshold?: DecimalString | null;
  critical_threshold?: DecimalString | null;
  effective_from: ISODate;
  effective_to?: ISODate | null;
  note?: string;
}

export interface ExecutiveKPITargetFilters {
  kpi_code?: string;
  project?: UUID;
  ordering?: string;
}
