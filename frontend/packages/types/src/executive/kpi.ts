// Қиматҳо ва реестри KPI (Phase 10.4).
//
// Сарчашма: `services_engine.kpi_values` (қимат + давраи гузашта + ҳадаф),
// `views_foundation.ExecutiveKPIViewSet._row` (реестр + ҳадафи амалкунанда),
// `serializers_foundation.ExecutiveKPISerializer`.
//
// *** ҲАР РАҚАМ САТР АСТ ***
// `value`/`previous`/`delta`/`delta_percent` `DecimalString` мебошанд —
// `_amount()`-и backend онҳоро бо ду рақами баъди вергул месозад. `parseFloat`
// танҳо дар геометрияи диаграмма иҷозат аст (`chartValue`), ҳеҷ гоҳ дар намоиш.

import type { DecimalString, ISODate, UUID } from "../index";
import type {
  ExecutiveEnvelope,
  KPIDirection,
  KPIDomain,
  KPIStatus,
  KPIUnit,
} from "./common";

/**
 * Ҳадафи амалкунанда дар дохили сатри KPI-и `kpis/values/`
 * (`services_engine._target_echo`). Ин НУСХАИ КӮТОҲ аст — сатри пурраи
 * ҳадаф дар `ExecutiveKPITarget` (`./target`) мебошад.
 */
export interface ExecutiveKPITargetEcho {
  id: UUID;
  target_value: DecimalString | null;
  warning_threshold: DecimalString | null;
  critical_threshold: DecimalString | null;
  /** `null` = ҳадафи умумии ШИРКАТ (на ҳадафи як лоиҳа). */
  project: UUID | null;
}

/**
 * Як сатри `GET /executive/kpis/values/` (ва варианти лоиҳа/портфел).
 *
 * `value === null` маънои «ҳанӯз манбаи ҳисоб нест» дорад ва аз «сифр» ФАРҚ
 * мекунад — UI бояд «маълумот нест» нависад, на `0`.
 *
 * KPI-и домени МАНЪШУДА умуман дар рӯйхат намеояд (§107) — яъне ин ҷо ҳеҷ
 * майдони «ихтиёрӣ» лозим нест: тамоми САТР нест.
 */
export interface ExecutiveKPIValue {
  code: string;
  /** Калиди i18n (`executive.kpi.<code>.name`) — на матни тайёр. */
  name_key: string;
  domain: KPIDomain;
  unit: KPIUnit;
  direction: KPIDirection;
  value: DecimalString | null;
  previous: DecimalString | null;
  delta: DecimalString | null;
  delta_percent: DecimalString | null;
  target: ExecutiveKPITargetEcho | null;
  status: KPIStatus;
  /** Номи манбаи ҳисоб (`KPI_SOURCES`) — ҳуҷҷат барои роҳбар. */
  source: string | null;
}

/** Ҷавоби ҳар се endpoint-и қиматҳои KPI. */
export interface ExecutiveKPIValueList extends ExecutiveEnvelope {
  cached: boolean;
  count: number;
  kpis: ExecutiveKPIValue[];
}

/** Филтри ихтиёрии `?domain=a,b` — рӯйхат бо вергул ҷамъ мешавад. */
export interface ExecutiveKPIValueParams {
  domain?: string;
}

/**
 * Ҳадафи амалкунанда дар сатри РЕЕСТР
 * (`ExecutiveKPITargetInlineSerializer`) — аз `ExecutiveKPITargetEcho` бо
 * ду майдони давра фарқ мекунад.
 */
export interface ExecutiveKPIRegistryTarget {
  id: UUID;
  target_value: DecimalString | null;
  warning_threshold: DecimalString | null;
  critical_threshold: DecimalString | null;
  effective_from: ISODate;
  effective_to: ISODate | null;
  project: UUID | null;
}

/**
 * Як сатри `GET /executive/kpis/` — ТАЪРИФ, на қимат.
 *
 * `value`/`status` дар ин endpoint ҚАСДАН НЕСТАНД: реестр таърифро медиҳад
 * ва қимат аз `kpis/values/` меояд.
 */
export interface ExecutiveKPIDefinition {
  code: string;
  name_key: string;
  domain: KPIDomain;
  unit: KPIUnit;
  direction: KPIDirection;
  /** Аз кадом app қимат ҳисоб мешавад (`source_domain`-и реестр). */
  source_domain: string;
  description_key: string;
  /** `false` барои KPI-и `informational` — ҳадаф гузоштан манъ аст. */
  accepts_target: boolean;
  target: ExecutiveKPIRegistryTarget | null;
}

/** Филтрҳои `GET /executive/kpis/`. */
export interface ExecutiveKPIRegistryParams {
  project?: UUID;
  domain?: KPIDomain;
}
