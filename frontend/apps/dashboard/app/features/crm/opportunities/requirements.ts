"use client";

// Талаботи марҳила: хондани онҳо аз хатои сервер ва интихоби матни намоиш.
//
// ДУ ҶОЙ ҲАМОН МАЪЛУМОТРО МЕДИҲАД ва шакли онҳо АЙНАН якхела аст:
//   * `GET .../allowed-actions/` -> `allowed_stages[].missing` — «ҳозир чӣ
//     намерасад» ПЕШ аз кӯшиш;
//   * хатои `missing_stage_requirements` -> `details.missing` — «чӣ нарасид»
//     БАЪДИ кӯшиш (масалан вақте ки корбари дигар банди объектро бекор кард).
// Барои ҳамин ҳарду як компонент ва як харитаи матн доранд.
//
// ЧАРО МАТН АЗ i18n, НА АЗ `message`-и СЕРВЕР. Backend паёмҳои худро танҳо ба
// тоҷикӣ мефиристад. Барои корбари ru/en он матн тарҷума намешавад, бинобар ин
// калиди мошинии `requirement` афзалият дорад ва `message` танҳо ҳамчун
// fallback барои коди НАВи backend мемонад — ҳамин тавр талаботи нав ҳеҷ гоҳ
// ҳамчун сатри холӣ намоён намешавад.

import { ApiClientError } from "@buildhub/api-client";
import type {
  OpportunityMissingRequirementsDetails,
  OpportunityStageRequirement,
} from "@buildhub/types";

/** Коди хатои домении «талаботи марҳила иҷро нашуд». */
export const MISSING_REQUIREMENTS_CODE = "missing_stage_requirements";

/** Калиди i18n барои як талабот. */
export function requirementLabelKey(requirement: string): string {
  return `crm.opportunities.requirement.${requirement}`;
}

/** Оё ин унсури рӯйхати `missing` аст? */
function isRequirement(value: unknown): value is OpportunityStageRequirement {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.requirement === "string";
}

/**
 * Талаботи иҷронашуда аз хатои сервер.
 *
 * `null` бармегардад барои ҳар хатои дигар — компоненти даъваткунанда шартро
 * такрор намекунад ва танҳо натиҷаро месанҷад.
 */
export function missingRequirementsFromError(
  error: unknown
): OpportunityMissingRequirementsDetails | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.code !== MISSING_REQUIREMENTS_CODE) return null;

  const { details } = error;
  if (typeof details !== "object" || details === null || Array.isArray(details)) return null;

  const record = details as Record<string, unknown>;
  const rawMissing = record.missing;
  const missing = Array.isArray(rawMissing) ? rawMissing.filter(isRequirement) : [];

  return {
    stage: typeof record.stage === "string" ? record.stage : "",
    opportunity_id: typeof record.opportunity_id === "string" ? record.opportunity_id : "",
    missing,
  };
}

/**
 * Оё ҳадди ақал як талабот убуршаванда аст?
 *
 * Танҳо марҳилаи `negotiation` чунин талабот дорад; барои ҳамаи дигарон убур
 * умуман вуҷуд надорад ва пурсидани сабаб корбарро гумроҳ мекард.
 */
export function hasOverridableRequirement(
  missing: readonly OpportunityStageRequirement[]
): boolean {
  return missing.some((item) => item.overridable === true);
}
