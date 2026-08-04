// Ёварони СОФИ саҳифаи «Пешрафти лоиҳа» (Phase 5.5, UI).
//
// Ин ҷо ҳеҷ React ва ҳеҷ дархост нест — танҳо функсияҳои соф, ки ҳам саҳифа
// ва ҳам тест бе контекст истифода мебаранд (ҳамон ҷудокунии
// `features/construction/quality/constants.ts`).
//
// *** ЧАРО КАЛИДҲОИ i18n ИН ҶО «БО ДАСТ» СОХТА НАМЕШАВАНД ***
// `unit` ва `node_type` дар `ProgressNodeReportSerializer` `CharField`-и оддӣ
// мебошанд, на enum-и қатъӣ. Агар мо кӯр-кӯрона `t("…." + code)`-ро месохтем,
// коди НАВи backend калиди ХОМ (`construction.measurementUnit.xyz`)-ро ба
// экран мебаровард — маҳз ҳамон камбудие, ки қоидаи «raw enum нишон дода
// нашавад» манъ мекунад. Бинобар ин калид танҳо барои коди МАЪЛУМ сохта
// мешавад, вагарна `null` — ва намоиш ба fallback-и ошкоро меафтад.

import {
  MEASUREMENT_UNITS,
  WBS_NODE_TYPES,
  type ProgressNodeReport,
} from "@buildhub/types";
import type { ConstructionTone } from "../shared";

/**
 * Ҳаҷми рӯйхати «эълонҳои охирин».
 *
 * Саҳифа ТАФСИЛОТИ лоиҳа аст, на журнали пурра: 20 сатри охирин барои саволи
 * «чӣ нав шуд?» кофист ва саҳифабандӣ ин ҷо танҳо шовқин мебуд.
 */
export const RECENT_UPDATES_PAGE_SIZE = 20;

const UNIT_SET: ReadonlySet<string> = new Set<string>(MEASUREMENT_UNITS);
const NODE_TYPE_SET: ReadonlySet<string> = new Set<string>(WBS_NODE_TYPES);

/** Калиди тарҷумаи воҳиди ченак ё `null` барои коди ношинос/холӣ. */
export function measurementUnitKey(unit: string): string | null {
  return UNIT_SET.has(unit) ? `construction.measurementUnit.${unit}` : null;
}

/** Калиди тарҷумаи навъи гиреҳи WBS ё `null` барои коди ношинос. */
export function nodeTypeKey(nodeType: string): string | null {
  return NODE_TYPE_SET.has(nodeType) ? `construction.nodeType.${nodeType}` : null;
}

/**
 * Оҳанги визуалии фарқият (variance = actual − planned).
 *
 * ТАНҲО зебоӣ: худи рақам ҳамеша ҳамчун МАТН аз сатри аслии Decimal нишон
 * дода мешавад (§28 — маъно ҳеҷ гоҳ танҳо бо ранг). Ҳудуди −5% интихоби UI
 * аст, на қоидаи домен: backend аломати «зери хатар»-и худро дар `at_risk`
 * мефиристад ва саҳифа маҳз онро ҳамчун нишона нишон медиҳад.
 */
export function varianceTone(variance: string | null | undefined): ConstructionTone {
  if (variance === null || variance === undefined || variance === "") return "muted";
  const parsed = Number(variance);
  if (!Number.isFinite(parsed)) return "muted";
  if (parsed >= 0) return "success";
  if (parsed >= -5) return "warning";
  return "danger";
}

/**
 * Матни «иҷрошуда / нақшавӣ» барои гиреҳ — БЕ табдили Decimal.
 *
 * Сатрҳо айнан аз serializer мераванд («12.0000 / 40.0000»): ҷамъу тарҳ дар
 * клиент манъ аст, сервер манбаи ҳақиқат аст. `null` вақте бармегардад, ки
 * гиреҳ умуман ченкунӣ надорад (unit холӣ) — он гоҳ сутун fallback-и ошкоро
 * мегирад.
 */
export function nodeQuantityText(node: ProgressNodeReport): string | null {
  if (node.unit === "") return null;
  return `${node.completed_quantity} / ${node.planned_quantity}`;
}

/**
 * Фосилаи чапи сатри гиреҳ аз рӯи умқ — дарахт дар ҷадвали ҳамвор.
 *
 * Backend гиреҳҳоро аллакай БО ТАРТИБИ дарахт мефиристад (ниг.
 * `services_rollup.project_progress_report`); UI танҳо умқро визуалӣ мекунад
 * ва ҳеҷ тартиби худро барқарор намекунад.
 */
export function nodeIndent(depth: number): number {
  const safe = Number.isFinite(depth) && depth > 0 ? Math.min(Math.floor(depth), 8) : 0;
  return safe * 16;
}
