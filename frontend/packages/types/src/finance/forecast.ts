// Пешбинии хароҷот, snapshot ва ҷадвали ҷараёни пул (Phase 7.7).
//
// *** СЕ ИСТИЛОҲ, КИ ҲЕҶ ГОҲ ОМЕХТА НАМЕШАВАНД ***
//   ETC (Estimate To Complete)    — «то анҷом боз чанд лозим аст»;
//   EAC (Estimate At Completion)  — `actual + ETC`;
//   VAC (Variance At Completion)  — `current_budget − EAC`.
// `VAC`-и МАНФӢ маънои «аз буҷет мегузарем» дорад ва ягона рақамест, ки
// роҳбар пеш аз фалокат мебинад.
//
// *** ЧАРО `accrual` ДАР ҶАВОБ ҲАСТ, ВАЛЕ БА `eac` ДОХИЛ НАМЕШАВАД ***
// `committed`, `accrual`, `actual` ва `paid` ЧОР ченаки ҶУДОянд (ҳамон дарси
// `models_cost`). Ҷамъи онҳо як хариди 10 000-ро чор бор мешуморид. UI набояд
// ҳеҷ ду рақами ин файлро ҷамъ кунад.
//
// Сарчашма: `apps/finance/models_forecast.py`,
// `apps/finance/serializers_forecast.py`, `apps/finance/views_forecast.py`.

import type { ISODateTime, MoneyString, UUID } from "./common";

// --- Enum ---------------------------------------------------------------------

/**
 * `ProjectForecast.EtcMethod` — чор усул барои чор лаҳзаи ҳаёти лоиҳа.
 *
 * - `manual` — рақами ЗЕҲНИИ роҳбар; сабаб ҲАТМӢ (дар БАЗА низ);
 * - `remaining_commitment` — ӯҳдадории кушодаи боқимонда;
 * - `budget_remaining` — `current_budget − actual` (пешфарз);
 * - `progress_based` — аз пешрафти воқеии `apps/construction`.
 */
export type ForecastEtcMethod =
  | "manual"
  | "remaining_commitment"
  | "budget_remaining"
  | "progress_based";

export const FORECAST_ETC_METHODS = [
  "manual",
  "remaining_commitment",
  "budget_remaining",
  "progress_based",
] as const satisfies readonly ForecastEtcMethod[];

/** `DEFAULT_CASH_FLOW_MONTHS` — ҳадди пешфарзи ҷадвали пул. */
export const DEFAULT_CASH_FLOW_MONTHS = 12;
/** `MAX_CASH_FLOW_MONTHS` — ҳадди САХТ; бештар аз он 400 медиҳад. */
export const MAX_CASH_FLOW_MONTHS = 60;
/** `ForecastSnapshotQuerySerializer.limit` — ҳадди сахти таърих. */
export const MAX_FORECAST_SNAPSHOT_LIMIT = 120;

// --- ProjectForecast (ТАНЗИМ) -------------------------------------------------

/**
 * `ProjectForecastSerializer` — ТАНЗИМи пешбинӣ, як сатр барои як лоиҳа.
 *
 * Ин ҷо рақамҳои ҳисоб НЕСТАНД: онҳо дар `ForecastCalculation` меоянд.
 * `etc_amount` танҳо барои `manual` маъно дорад — дар усулҳои дигар сервер
 * онро ҳамчун натиҷаи охирин НАМЕНАВИСАД (вагарна кэш ва формула ду
 * ҳақиқат медоданд).
 */
export interface ProjectForecast {
  id: UUID;
  project: UUID;
  currency: string;
  etc_method: ForecastEtcMethod;
  etc_amount: MoneyString;
  manual_reason: string;
  /** Лаҳзаи охирини даъвати ҳисоб — «рақамҳо чӣ қадар тозаанд». */
  last_calculated_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `ProjectForecastWriteSerializer` БЕ `expected_version`.
 *
 * `expected_version` дар serializer ИХТИЁРӢ аст ва дар service ҳатмӣ
 * мешавад, ҳамин ки сатр вуҷуд дошта бошад: аввалин POST сатр насохта version
 * надорад, вале ҳар POST-и баъдӣ бе он бесадо навишти рақибро гум мекард.
 * Бинобар ин дар api-client параметр `number | null` аст — ҳатмӣ, вале
 * ошкоро «ҳанӯз нест».
 */
export interface ProjectForecastWriteBody {
  etc_method: ForecastEtcMethod;
  etc_amount?: MoneyString | null;
  /** ҲАТМӢ мешавад, агар `etc_method = "manual"` бошад. */
  manual_reason?: string;
  currency?: string;
}

/**
 * `ForecastCalculationSerializer` — рақамҳои ҲИСОБ, ҳамаашон танҳо-хонданӣ.
 *
 * `progress` ҳиссаи `0…1` аст ё `null`, агар `apps/construction` ҳанӯз
 * ҷамъбаст надошта бошад: `null` ва `"0.0000"` ду ҳолати ГУНОГУНанд ва UI
 * набояд онҳоро як хел нишон диҳад.
 */
export interface ForecastCalculation {
  project_id: UUID;
  currency: string;
  /** Усули дархостшуда (аз танзим ё пешфарз). */
  etc_method: ForecastEtcMethod;
  /** Усули ВОҚЕАН истифодашуда — метавонад фарқ кунад, агар маълумот набошад. */
  effective_etc_method: ForecastEtcMethod;
  original_budget: MoneyString;
  current_budget: MoneyString;
  committed: MoneyString;
  accrual: MoneyString;
  actual: MoneyString;
  paid: MoneyString;
  actual_against_commitments: MoneyString;
  remaining_commitment: MoneyString;
  /** Ҳиссаи `0…1` ҳамчун сатр, ё `null` — ниг. шарҳи интерфейс. */
  progress: string | null;
  etc: MoneyString;
  eac: MoneyString;
  /** МАНФӢ = аз буҷет мегузарем. */
  vac: MoneyString;
  calculated_at: ISODateTime;
}

/**
 * `ProjectForecastDetailSerializer` — ҷавоби ЯГОНАи `GET`/`POST`
 * `projects/{id}/forecast/`.
 *
 * `forecast` метавонад `null` бошад (ҳанӯз касе танзим накардааст), вале
 * `calculation` ҲАМЕША ҳаст: лоиҳаи бе танзим ҳам бояд ҳамон замон `VAC`-и
 * худро нишон диҳад, вагарна хатари аз буҷет гузаштан дар марҳилаи аввал
 * ноаён мемонд.
 */
export interface ProjectForecastDetail {
  forecast: ProjectForecast | null;
  calculation: ForecastCalculation;
}

// --- Snapshot (ДАЛЕЛ) ---------------------------------------------------------

/**
 * `ProjectForecastSnapshotSerializer` — рақамҳои ЯХЗАДАи як давра.
 *
 * `period` калиди `YYYY-MM` аст ва дар доираи лоиҳа ЯГОНА — `POST` идемпотентӣ
 * аст ва такрор дар ҳамон давра ҲАМОН сатрро (бо `200`, на `201`)
 * бармегардонад.
 */
export interface ProjectForecastSnapshot {
  id: UUID;
  project: UUID;
  period: string;
  taken_at: ISODateTime;
  original_budget: MoneyString;
  current_budget: MoneyString;
  committed: MoneyString;
  actual: MoneyString;
  paid: MoneyString;
  remaining_commitment: MoneyString;
  etc: MoneyString;
  eac: MoneyString;
  vac: MoneyString;
  payload: Record<string, unknown>;
  created_by: UUID | null;
  created_at: ISODateTime;
  row_version: number;
}

/** `ForecastSnapshotCreateSerializer` — холӣ = моҳи ҶОРӢ. */
export interface ForecastSnapshotCreateBody {
  period?: string;
}

/** `ForecastSnapshotQuerySerializer` — `limit` ҳадди сахт дорад. */
export type ForecastSnapshotQuery = {
  limit?: number;
  period?: string;
};

// --- Ҷадвали ҷараёни пул ------------------------------------------------------

/**
 * `CashFlowRowSerializer` — як МОҲ, се рақами ҶУДО.
 *
 * `planned_outgoing` аз ҳуҷҷат (марҳилаҳо + мӯҳлати ҳисобномаҳо),
 * `actual_paid` аз ledger-и `cash`, `forecast_outgoing` аз модели пешбинӣ.
 * `actual_paid` метавонад МАНФӢ бошад — сторнои пардохти моҳи гузашта.
 */
export interface CashFlowRow {
  period: string;
  planned_outgoing: MoneyString;
  actual_paid: MoneyString;
  forecast_outgoing: MoneyString;
  /** Ҷои ЯГОНАИ шарҳи одамӣ дар ҳисоб — сервер онро ҳеҷ гоҳ нест намекунад. */
  notes: string;
}

/** Ҷавоби `GET projects/{id}/cash-flow/`. */
export interface ProjectCashFlowResponse {
  project_id: UUID;
  months: number;
  rows: CashFlowRow[];
}

/** `CashFlowQuerySerializer`. */
export type ProjectCashFlowQuery = {
  months?: number;
};

/**
 * `ProjectCashFlowEntrySerializer` — сатри ЗАХИРАШУДАи ҷадвал.
 *
 * Навишт ТАНҲО аз `services_forecast.refresh_cash_flow` меравад (яъне аз
 * `POST …/forecast/`); API-и мустақими навишти сатр вуҷуд надорад.
 */
export interface ProjectCashFlowEntry {
  id: UUID;
  project: UUID;
  period: string;
  planned_outgoing: MoneyString;
  actual_paid: MoneyString;
  forecast_outgoing: MoneyString;
  notes: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}
