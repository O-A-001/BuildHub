// Танзимоти ШАХСИИ мизи кории роҳбарият (Phase 10 W0).
//
// Сарчашма: `models_foundation.ExecutiveDashboardPreference` +
// `serializers_foundation.ExecutivePreferenceSerializer` /
// `ExecutivePreferenceWriteSerializer`.
//
// Ин захира `pk` надорад ва дошта наметавонад: он ҳамеша сатри ХУДИ
// дархосткунанда аст (`GET`/`PUT /executive/preferences/`).

import type { ISODateTime, UUID } from "../index";

/**
 * Давраи пешфарзи мизи корӣ — `ExecutiveDateRange`.
 *
 * *** ДИҚҚАТ: ИН ЛУҒАТ БО `ExecutivePeriod` ЯКХЕЛА НЕСТ ***
 * `ExecutivePeriod` (`today|7d|30d|…`) луғати ДАРХОСТ аст, ин ҷо бошад
 * луғати НИГОҲДОШТ (`last_7_days|…`). Backend онҳоро ҚАСДАН ҷудо нигоҳ
 * медорад ва мизоҷ бояд ҳамин тавр кунад — як номи муштарак ду маънои
 * гуногунро дар як тип омехта мекард.
 */
export const EXECUTIVE_DATE_RANGES = [
  "last_7_days",
  "last_30_days",
  "last_90_days",
  "month_to_date",
  "quarter_to_date",
  "year_to_date",
  "custom",
] as const;

export type ExecutiveDateRangeCode = (typeof EXECUTIVE_DATE_RANGES)[number];

export interface ExecutivePreference {
  id: UUID;
  /** Калидҳои виҷет; ба реестри KPI баста НЕСТ (виҷет диаграмма ҳам шуда метавонад). */
  card_order: string[];
  hidden_widgets: string[];
  default_project: UUID | null;
  /** Танҳо ХОНИШ: ҳеҷ endpoint-и ин мавҷ ба он наменависад. */
  default_portfolio: UUID | null;
  date_range_code: ExecutiveDateRangeCode;
  compact: boolean;
  row_version: number;
  updated_at: ISODateTime;
}

/**
 * Бадани `PUT` — ҳама майдонҳо ихтиёрӣ (`partial=True` дар view).
 *
 * `expected_version` ин ҷо ҚАСДАН НЕСТ: сатр ба ЯК корбар тааллуқ дорад ва
 * ду сессияи ҳамон корбар ҳамдигарро «гум» карда наметавонанд (ниг. эзоҳи
 * `ExecutivePreferenceView.put`).
 */
export interface ExecutivePreferenceWriteBody {
  card_order?: string[];
  hidden_widgets?: string[];
  default_project?: UUID | null;
  date_range_code?: ExecutiveDateRangeCode;
  compact?: boolean;
}

/** Ҳадди рӯйхати калидҳо (`serializers_foundation.MAX_WIDGET_KEYS`). */
export const EXECUTIVE_MAX_WIDGET_KEYS = 100;
export const EXECUTIVE_MAX_WIDGET_KEY_LENGTH = 64;
