"use client";

// Токенҳои услуб ва CSS-и муштараки компонентҳои презентатсионии CRM.
//
// ЧАРО ИН ФАЙЛ ҲАСТ. Лоиҳа CSS-in-JS-и оддӣ (объекти `style`) ва синфҳои
// ҷаҳонии `globals.css` истифода мебарад. Ду чиз бо `style`-и inline имконнопазир
// аст: media query (табдили ҷадвал ба корт дар мобилӣ) ва псевдоэлемент
// (`dialog::backdrop`). Барои ҳамин ин ҷо як варақаи ХУРДи CSS ҳаст, ки як
// маротиба ба `document.head` ворид мешавад — ниг. `useCrmSharedStyles`.
//
// ҚОИДА: ҳеҷ ранг аз коди backend ҳисоб намешавад. Ранг ҳамеша аз харитаи
// токен меояд (`BADGE_TONES`), ва харитаи «код -> оҳанг» танҳо ПЕШФАРЗ аст —
// ҳар компонент метавонад `tone`-и ошкоро гирад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const crmColors = {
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
export type BadgeTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface BadgeToneStyle {
  background: string;
  color: string;
  border: string;
  /** Ранги нуқтаи пуршуда (timeline, нишондиҳандаи афзалият). */
  dot: string;
}

export const BADGE_TONES: Readonly<Record<BadgeTone, BadgeToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#ede9fe", color: "#5b21b6", border: "#ddd6fe", dot: "#7c3aed" },
  muted: { background: "#f8fafc", color: "#64748b", border: "#e5e7eb", dot: "#94a3b8" },
};

/**
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати backend.
 *
 * Ин рӯйхати enum НЕСТ ва ҳеҷ мантиқи доменӣ надорад: он танҳо мегӯяд, ки
 * фалон код бо кадом ранг зеботар аст. Коди ношинос -> `"neutral"`, яъне
 * ҳолати нави backend ҳеҷ гоҳ саҳифаро намешиканад. Агар домен ранги дигар
 * хоҳад, `tone`-и ошкороро ба `CrmStatusBadge` медиҳад.
 */
export const STATUS_TONES: Readonly<Record<string, BadgeTone>> = {
  // lead
  new: "info",
  assigned: "info",
  contacted: "info",
  qualified: "success",
  unqualified: "muted",
  converted: "success",
  // deal
  open: "info",
  won: "success",
  lost: "danger",
  // фаъолият ва намоиш
  planned: "info",
  in_progress: "warning",
  completed: "success",
  missed: "danger",
  scheduled: "info",
  rescheduled: "warning",
  no_show: "danger",
  // банди объект
  draft: "muted",
  pending: "warning",
  active: "info",
  confirmed: "success",
  expired: "danger",
  released: "muted",
  converted_to_contract: "success",
  // таваҷҷуҳ ба объект
  viewed: "muted",
  interested: "info",
  shortlisted: "accent",
  preferred: "success",
  rejected: "danger",
  // умумӣ
  cancelled: "muted",
  archived: "muted",
  inactive: "muted",
};

/** Оҳанги ПЕШФАРЗ барои афзалият/ҳарорати lead. */
export const PRIORITY_TONES: Readonly<Record<string, BadgeTone>> = {
  low: "muted",
  cold: "muted",
  normal: "info",
  medium: "info",
  warm: "warning",
  high: "warning",
  hot: "danger",
  urgent: "danger",
  critical: "danger",
};

/** Оҳанги нуқтаи timeline аз рӯи навъи объекти рӯйдод. */
export const SUBJECT_TONES: Readonly<Record<string, BadgeTone>> = {
  contact: "info",
  lead: "accent",
  opportunity: "success",
  unit_interest: "neutral",
  activity: "warning",
  note: "muted",
  showing: "info",
  reservation: "danger",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, BadgeTone>>,
  code: string | null | undefined,
  fallback: BadgeTone = "neutral"
): BadgeTone {
  if (!code) return fallback;
  return map[code] ?? fallback;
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
 * `globals.css` ба ҲАМАИ `input` бари 100% медиҳад — checkbox бе ин барқарорсозӣ
 * тамоми сатрро мегирад.
 */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: crmColors.accent,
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
  border: `1px solid ${crmColors.border}`,
  borderRadius: 12,
  background: crmColors.surface,
  padding: 20,
};

export const CRM_STYLE_ELEMENT_ID = "crm-shared-styles";

/**
 * CSS-и муштарак. Танҳо он чизе ин ҷост, ки бо `style`-и inline имконнопазир
 * аст: media query, keyframes ва `::backdrop`.
 *
 * Ҷадвал дар экрани танг ба корт табдил меёбад: `thead` пинҳон мешавад ва ҳар
 * `td` сарлавҳаи худро аз `<span class="crm-cell-label">` мегирад (матн аз
 * i18n меояд ва дар DOM ҳаст — на аз `content: attr()`, ки screen reader-ҳо
 * онро ноустувор мехонанд).
 */
export const CRM_SHARED_CSS = `
.crm-table-wrap { overflow-x: auto; }
.crm-table { width: 100%; border-collapse: collapse; }
.crm-table th, .crm-table td { vertical-align: top; }
.crm-table th { white-space: nowrap; }
.crm-cell-label { display: none; }
.crm-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: crm-pulse 1.4s ease-in-out infinite; }
@keyframes crm-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .crm-skeleton { animation: none; } }
.crm-focusable:focus-visible, .crm-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.crm-dialog::backdrop { background: rgba(15,23,42,0.45); }
.crm-menu-item:hover:not(:disabled) { background: #f1f5f9; }
.crm-timeline-item:last-child .crm-timeline-line { display: none; }
@media (max-width: 720px) {
  .crm-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .crm-table, .crm-table tbody, .crm-table tr, .crm-table td { display: block; width: 100%; }
  .crm-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .crm-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .crm-table tr td:last-child { border-bottom: 0; }
  .crm-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
  .crm-cell-value { text-align: right; }
  .crm-col-hide-mobile { display: none; }
}
`;

/**
 * Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад.
 *
 * ЧАРО ҳамин тавр, на `<style>` дар дарахти React: як саҳифа метавонад чанд
 * ҷадвал ва чанд диалог дошта бошад, ва ҳар яке нусхаи худи CSS-ро эҷод
 * мекард. Ин ҷо санҷиши `getElementById` такрорро комилан бартараф мекунад.
 * Элемент нест карда намешавад — CSS статикӣ аст ва ҳаҷмаш ночиз.
 */
export function useCrmSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(CRM_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = CRM_STYLE_ELEMENT_ID;
    element.textContent = CRM_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
