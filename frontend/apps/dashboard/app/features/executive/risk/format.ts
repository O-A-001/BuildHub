"use client";

// Ёварони СОФи феҳристи хавф (Phase 10.5) — ҳеҷ дархост, ҳеҷ компонент.
//
// *** ЧАРО РАҚАМИ 1..5 БА РАМЗИ МАТНӢ ТАБДИЛ МЕШАВАД ***
// Backend `probability`/`impact`-ро ҳамчун РАҚАМ нигоҳ медорад ва ин дуруст
// аст: `exposure = probability × impact` бояд дар SQL ҳисоб шавад. Вале «3»
// дар экран маъно надорад — роҳбар «Мумкин» ва «Миёна»-ро мехонад. Ҷадвали
// зер ЯГОНА ҷои ин табдил аст; ҳар саҳифа онро аз ҳамин ҷо мегирад, вагарна
// матритса ва рӯйхат ду номи гуногун барои ҳамон зина медоданд.
//
// *** ЧАРО `exposure` ДАР КЛИЕНТ ҲИСОБ МЕШАВАД, ҲОЛ ОН КИ §31 МАНЪ МЕКУНАД ***
// `previewExposure` ТАНҲО дар формаи сабт истифода мешавад ва натиҷаи он
// ҳамчун «ҳисоби пешакӣ» бо огоҳии ошкор нишон дода мешавад. Ҳеҷ гоҳ
// фиристода намешавад ва ҳеҷ гоҳ ба ҷои қимати сервер нишон дода намешавад:
// ҳамин ки хавф сохта шуд, саҳифа `risk.exposure`-и СЕРВЕРро мехонад.

import type { ExecutiveRisk, ExecutiveRiskMatrixCell, RiskStatus } from "@buildhub/types";
import { OPEN_RISK_STATUSES, RISK_REASON_REQUIRED_STATUSES } from "@buildhub/types";
import { RISK_IMPACTS, RISK_LIKELIHOODS } from "../shared";

/** Рамзи зинаи ЭҲТИМОЛ аз рақами 1..5 (`RISK_LIKELIHOODS` аз баланд ба паст). */
export function likelihoodCode(probability: number): string {
  const index = RISK_LIKELIHOODS.length - Math.min(5, Math.max(1, Math.trunc(probability)));
  return RISK_LIKELIHOODS[index] ?? "rare";
}

/** Рамзи зинаи ТАЪСИР аз рақами 1..5 (`RISK_IMPACTS` аз кам ба зиёд). */
export function impactCode(impact: number): string {
  const index = Math.min(5, Math.max(1, Math.trunc(impact))) - 1;
  return RISK_IMPACTS[index] ?? RISK_IMPACTS[0];
}

/** Рақами эҳтимол аз рамзи зина — барои гузариши баръакс (клики ҳуҷайра). */
export function probabilityFromCode(code: string): number {
  const index = RISK_LIKELIHOODS.indexOf(code as (typeof RISK_LIKELIHOODS)[number]);
  return index === -1 ? 0 : RISK_LIKELIHOODS.length - index;
}

/** Рақами таъсир аз рамзи зина. */
export function impactFromCode(code: string): number {
  const index = RISK_IMPACTS.indexOf(code as (typeof RISK_IMPACTS)[number]);
  return index === -1 ? 0 : index + 1;
}

/**
 * Ҳуҷайраҳои сервер -> шакли `RiskMatrix`-и қабати муштарак.
 *
 * `count` ва `level` АЙНАН аз сервер мераванд — ин ҷо ҳеҷ чиз ҷамъ намешавад.
 */
export function toMatrixCells(
  cells: readonly ExecutiveRiskMatrixCell[]
): { likelihood: string; impact: string; count: number; level: string }[] {
  return cells.map((cell) => ({
    likelihood: likelihoodCode(cell.probability),
    impact: impactCode(cell.impact),
    count: cell.count,
    level: cell.level,
  }));
}

/** Ҳисоби ПЕШАКИИ формаи сабт — ниг. эзоҳи модул. */
export function previewExposure(probability: number, impact: number): number {
  if (!Number.isFinite(probability) || !Number.isFinite(impact)) return 0;
  return Math.trunc(probability) * Math.trunc(impact);
}

/** Оё хавф «зинда» аст (`OPEN_RISK_STATUSES`)? */
export function isOpenRisk(risk: Pick<ExecutiveRisk, "status">): boolean {
  return (OPEN_RISK_STATUSES as readonly string[]).includes(risk.status);
}

/**
 * Оё гузариш САБАБ талаб мекунад?
 *
 * Serializer сабабро ихтиёрӣ мегирад ва СЕРВИС онро барои се ҳолат ҳатмӣ
 * мекунад. Агар UI инро такрор намекард, роҳбар тугмаро мезад ва 422-и
 * номафҳум мегирифт — маҳз ҳамон «форма бе шарҳ рад шуд».
 */
export function reasonRequired(status: RiskStatus | string): boolean {
  return (RISK_REASON_REQUIRED_STATUSES as readonly string[]).includes(status);
}
