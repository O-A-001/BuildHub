// Портфели лоиҳаҳо ва бекоркунии дастии саломатӣ (Phase 10.2, §138).
//
// Сарчашма: `models_portfolio.py` (`PortfolioStatus`, `ProjectPortfolio`,
// `ProjectHealthOverride`) ва `serializers_portfolio.py`.

import type { ISODateTime, UUID } from "../index";
import type { HealthStatus } from "./common";

/** Ҳолати портфел — `PortfolioStatus`, ҳамон тартиби Python. */
export const PORTFOLIO_STATUSES = ["active", "paused", "completed", "archived"] as const;

export type PortfolioStatus = (typeof PORTFOLIO_STATUSES)[number];

/**
 * Як портфел (`PortfolioSerializer`).
 *
 * `project_ids` бо scope-и дархосткунанда БУРИДА мешавад: портфел ҳеҷ гоҳ
 * лоиҳаи берун аз scope-ро номбар намекунад — вагарна корбар танҳо аз рӯи
 * шумораи ID-ҳо мефаҳмид, ки ширкат чанд лоиҳаи дигар дорад.
 */
export interface ExecutivePortfolio {
  id: UUID;
  name: string;
  code: string;
  description: string;
  manager: UUID | null;
  status: PortfolioStatus;
  sort_order: number;
  project_ids: UUID[];
  project_count: number;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Бадани сохтан/таҳрир (`PortfolioWriteSerializer`). */
export interface ExecutivePortfolioWriteBody {
  name: string;
  /** `^[A-Za-z0-9_-]{1,32}$` — дар URL ва содирот истифода мешавад. */
  code: string;
  description?: string;
  manager?: UUID | null;
  status?: PortfolioStatus;
  sort_order?: number;
}

/** `POST /executive/portfolios/{id}/projects/`. */
export interface ExecutivePortfolioProjectBody {
  project: UUID;
  note?: string;
}

/** Филтрҳои рӯйхати портфелҳо. */
export interface ExecutivePortfolioFilters {
  status?: PortfolioStatus;
  search?: string;
  ordering?: string;
}

// =============================================================================
// Бекоркунии дастии саломатӣ (§138)
// =============================================================================

/** Сатри `ProjectHealthOverride` (`ProjectHealthOverrideSerializer`). */
export interface ExecutiveHealthOverride {
  id: UUID;
  project: UUID;
  manual_status: HealthStatus;
  reason: string;
  expires_at: ISODateTime | null;
  set_by: UUID | null;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Ҷавоби `GET`/`PUT` ҳамеша ЛИФОФА аст.
 *
 * Ҷисми `null`-и холӣ ҳамчун `Content-Type`-и нодуруст бармегашт ва мизоҷи
 * JSON онро хонда наметавонист — ниг. `ProjectHealthOverrideView.retrieve`.
 */
export interface ExecutiveHealthOverrideEnvelope {
  override: ExecutiveHealthOverride | null;
}

/** Бадани `PUT` (`HealthOverrideWriteSerializer`). `reason` МАҶБУРИСТ. */
export interface ExecutiveHealthOverrideWriteBody {
  manual_status: HealthStatus;
  reason: string;
  expires_at?: ISODateTime | null;
}
