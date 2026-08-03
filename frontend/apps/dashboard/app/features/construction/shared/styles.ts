"use client";

// Токенҳои услуб ва CSS-и муштараки модули сохтмон (Phase 5).
//
// *** ЧАРО ҚАБАТИ ҶУДО, НА ВОРИДОТ АЗ `features/crm/shared` ***
// Қабати CRM матни худро аз калидҳои `crm.*` мегирад ва ба домени CRM
// тааллуқ дорад. Агар сохтмон ба он вобаста мешуд, ҳар тағйири агенти CRM
// саҳифаҳои сохтмонро мешикаст ва луғати ду домен ба ҳам мепайваст. Ин ҷо
// ҳамон НАМУНА такрор мешавад (токен -> оҳанг -> ранг), вале сарҳад тоза аст.
//
// ҚОИДАИ АСОСӢ (§28): ранг ҲЕҶ ГОҲ ягона ҳомили маъно нест. Ҳар оҳанг ҷуфти
// худро дар МАТН дорад — `ConstructionStatusBadge` ҳамеша матн render мекунад,
// `ConstructionProgressBar` ҳамеша фоизро ҳамчун матн менависад. Токенҳои
// поён танҳо ЗЕБОӢ мебошанд.
//
// Ҳеҷ ранг аз коди backend ҳисоб намешавад: харитаҳои «код -> оҳанг» ПЕШФАРЗанд
// ва коди НОШИНОС ба `"neutral"` меафтад — яъне ҳолати нави backend ҳеҷ гоҳ
// саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const constructionColors = {
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  border: "#e5e7eb",
  borderStrong: "#cbd5e1",
  text: "#0f172a",
  textMuted: "#64748b",
  accent: "#2563eb",
  danger: "#b91c1c",
  overlay: "rgba(15,23,42,0.45)",
} as const;

// --- оҳангҳои нишона (badge) -------------------------------------------------
/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type ConstructionTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface ConstructionToneStyle {
  background: string;
  color: string;
  border: string;
  /** Ранги нуқтаи пуршуда (timeline, дараҷаи афзалият, хати пешрафт). */
  dot: string;
}

export const CONSTRUCTION_TONES: Readonly<Record<ConstructionTone, ConstructionToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#ede9fe", color: "#5b21b6", border: "#ddd6fe", dot: "#7c3aed" },
  muted: { background: "#f8fafc", color: "#64748b", border: "#e5e7eb", dot: "#94a3b8" },
};

/**
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати модули сохтмон.
 *
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/construction/models*.py`).
 * Ин рӯйхат enum НЕСТ ва ҳеҷ мантиқи доменӣ надорад: он танҳо мегӯяд, ки
 * фалон код бо кадом ранг хондатар мешавад.
 */
export const CONSTRUCTION_STATUS_TONES: Readonly<Record<string, ConstructionTone>> = {
  // WBS / ҷадвал / шаблон (`WorkBreakdownNode.Status`, `ProjectSchedule.Status`)
  draft: "muted",
  active: "info",
  locked: "warning",
  completed: "success",
  archived: "muted",

  // Вазифа (`ConstructionTask.Status`)
  planned: "info",
  ready: "info",
  in_progress: "warning",
  blocked: "danger",
  on_hold: "warning",
  verified: "success",
  cancelled: "muted",

  // Marra (`ConstructionMilestone.Status`)
  at_risk: "warning",
  achieved: "success",
  missed: "danger",

  // Ҳисоботи рӯзона ва пешрафт (`DailyReportStatus`, `ProgressStatus`)
  submitted: "info",
  approved: "success",
  rejected: "danger",
  reopened: "warning",
  reversed: "muted",

  // Санҷиш (`InspectionStatus`, `ItemResult`)
  scheduled: "info",
  passed: "success",
  failed: "danger",
  conditional: "warning",
  pass: "success",
  fail: "danger",
  not_applicable: "muted",
  not_checked: "neutral",

  // Нуқс (`DefectStatus`)
  open: "danger",
  assigned: "info",
  ready_for_review: "accent",
  resolved: "success",

  // Ҳуҷҷат ва transmittal (`DocumentStatus`, `TransmittalStatus`)
  under_review: "info",
  issued: "success",
  superseded: "muted",
  acknowledged: "success",

  // Сертификат (`CertificateStatus`) ва қарорҳо
  revoked: "danger",
  pending: "warning",
  approved_with_comments: "warning",
};

/**
 * Оҳанги ПЕШФАРЗ барои афзалият ва вазнинӣ.
 *
 * Дар backend ду шкалаи ҷудогона ҳаст ва онҳо ҚАСДАН дар як харита ҷамъ
 * шудаанд: `DefectPriority` (low/normal/high/urgent), `DefectSeverity` ва
 * `SafetyIncident.Severity` (low/medium/high/critical), `ItemSeverity`
 * (minor/major/critical). Ҳеҷ яке аз ин калидҳо бо дигаре бархӯрд намекунад,
 * бинобар ин як харита кофист.
 */
export const CONSTRUCTION_PRIORITY_TONES: Readonly<Record<string, ConstructionTone>> = {
  low: "muted",
  minor: "muted",
  normal: "info",
  medium: "info",
  major: "warning",
  high: "warning",
  urgent: "danger",
  critical: "danger",
};

/**
 * Оҳанги нуқтаи timeline аз рӯи `entity_type`-и `ConstructionStatusHistory`.
 *
 * Қиматҳо аз доимии `ENTITY`-и хидматҳо гирифта шудаанд
 * (масалан `services_task.ENTITY === "construction_task"`).
 */
export const CONSTRUCTION_ENTITY_TONES: Readonly<Record<string, ConstructionTone>> = {
  construction_task: "info",
  construction_wbs_node: "neutral",
  construction_milestone: "accent",
  construction_schedule: "neutral",
  construction_daily_report: "warning",
  construction_progress_update: "success",
  construction_inspection: "info",
  construction_defect: "danger",
  construction_document: "muted",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, ConstructionTone>>,
  code: string | null | undefined,
  fallback: ConstructionTone = "neutral"
): ConstructionTone {
  if (!code) return fallback;
  return map[code] ?? fallback;
}

/**
 * Оҳанги хати пешрафт аз рӯи фоиз.
 *
 * ДИҚҚАТ: ин ҳисоб танҳо ба ЗЕБОӢ таъсир мекунад. Худи фоиз ҳамеша ҳамчун
 * матн ва дар `aria-valuetext` дода мешавад, бинобар ин корбари screen reader
 * ҳеҷ маълумотро аз даст намедиҳад.
 */
export function progressTone(percent: number): ConstructionTone {
  if (!Number.isFinite(percent)) return "muted";
  if (percent >= 100) return "success";
  if (percent >= 60) return "info";
  if (percent > 0) return "warning";
  return "muted";
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader (визуалӣ пинҳон, аз a11y tree НЕ). */
export const srOnly: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  border: 0,
};

/**
 * `globals.css` ба ҲАМАИ `input` бари 100% медиҳад — checkbox бе ин
 * барқарорсозӣ тамоми сатрро мегирад.
 */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: constructionColors.accent,
};

export const badgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "2px 10px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 600,
  lineHeight: "18px",
  border: "1px solid transparent",
  whiteSpace: "nowrap",
};

export const panelStyle: CSSProperties = {
  border: `1px solid ${constructionColors.border}`,
  borderRadius: 12,
  background: constructionColors.surface,
  padding: 20,
};

export const CONSTRUCTION_STYLE_ELEMENT_ID = "construction-shared-styles";

/**
 * CSS-и муштарак. Танҳо он чизе ин ҷост, ки бо `style`-и inline имконнопазир
 * аст: media query, keyframes ва `::backdrop`.
 *
 * Префикси `bhc-` (BuildHub Construction) аз синфҳои `crm-` ҷудо аст, то ду
 * варақа дар як саҳифа якдигарро напӯшонанд.
 */
export const CONSTRUCTION_SHARED_CSS = `
.bhc-table-wrap { overflow-x: auto; }
.bhc-table { width: 100%; border-collapse: collapse; }
.bhc-table th, .bhc-table td { vertical-align: top; }
.bhc-table th { white-space: nowrap; text-align: left; }
.bhc-cell-label { display: none; }
.bhc-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhc-pulse 1.4s ease-in-out infinite; }
@keyframes bhc-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhc-skeleton { animation: none; } }
.bhc-focusable:focus-visible, .bhc-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhc-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhc-timeline-item:last-child .bhc-timeline-line { display: none; }
@media (max-width: 720px) {
  .bhc-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhc-table, .bhc-table tbody, .bhc-table tr, .bhc-table td { display: block; width: 100%; }
  .bhc-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhc-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhc-table tr td:last-child { border-bottom: 0; }
  .bhc-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
}
`;

/**
 * Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад.
 *
 * ЧАРО ҳамин тавр, на `<style>` дар дарахти React: як саҳифа метавонад чанд
 * ҷадвал ва чанд диалог дошта бошад, ва ҳар яке нусхаи худи CSS-ро эҷод
 * мекард. Санҷиши `getElementById` такрорро комилан бартараф мекунад.
 */
export function useConstructionSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(CONSTRUCTION_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = CONSTRUCTION_STYLE_ELEMENT_ID;
    element.textContent = CONSTRUCTION_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
