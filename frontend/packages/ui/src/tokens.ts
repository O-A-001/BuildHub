"use client";

// Системаи дизайни BuildHub — ЯК манбаи ҳақиқат барои ранг, оҳанг, радиус,
// соя, типография ва объектҳои style-и такроршаванда.
//
// *** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***
//
// То ин мавҷ ҳар модули dashboard (`features/<module>/shared/styles.ts`) нусхаи
// худи ҳамин маълумотро дошт: 20 объекти `*Colors`, 13 харитаи `*_TONES`-и
// байт-ба-байт якхела, 16 нусхаи `badgeStyle`/`panelStyle`/`srOnly`. Ҳар
// тағйири ранг маънои 20 таҳрирро дошт ва аллакай фарқиятҳо пайдо шуда буданд
// (`positive` дар ду модул `#15803d` ва дар ду модули дигар `#166534`).
//
// Акнун ҳамаи он файлҳо аз ин ҷо МЕХОНАНД ва танҳо номҳои худро нигоҳ медоранд
// (`procurementColors`, `PROCUREMENT_TONES`, …), то 138 файли воридкунанда
// бетағйир монанд. Ранг як ҷо иваз мешавад — ва дар тамоми маҳсулот.
//
// *** ҚОИДАИ §28 — РАНГ ҲЕҶ ГОҲ ЯГОНА ИНТИҚОЛДИҲАНДАИ МАЪНО НЕСТ ***
// Ҳар оҳанг ҷуфти матн дорад, ҳар badge тамға дорад, ҳар нишондиҳанда
// `aria-valuetext` дорад. Ин файл ранг медиҳад — маънояш аз матн меояд.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// =============================================================================
// Ранг — «минимализми саноатии премиум»
// =============================================================================
//
// Заминаи бетонӣ (`canvas`), сатҳи сафеди меъморӣ (`surface`), сиёҳи графитӣ
// (`text`), пӯлоди хира (`textMuted`), ва ЯК аксент — норинҷии сохтмонӣ
// (`accent`). Аксент танҳо барои амали асосӣ, интихоб ва нишондиҳандаҳои
// муҳим аст; ҳеҷ гоҳ барои ороиш.
//
// Ҳар ҷуфти матн/замина дар ин ҷо бо ченкунии WCAG 1.4.3 тафтиш шудааст
// (ниг. `__tests__/tokens.test.ts`): `text` рӯи `canvas` 16.0:1, `textMuted`
// рӯи `surface` 6.2:1, сафед рӯи `accent` 4.7:1, сафед рӯи `primary` 14.5:1.
export const bhColors = {
  /** Заминаи саҳифа — коғази бетонӣ, на сафеди тоза. */
  canvas: "#f2f3f1",
  /** Сатҳи асосии кортҳо, ҷадвалҳо, диалогҳо. */
  surface: "#ffffff",
  /** Сатҳи дуюм — сарлавҳаи ҷадвал, замина дар дохили корт. */
  surfaceMuted: "#f7f8f6",
  /** Сатҳи фурӯрафта — нишондиҳандаи пешрафт, трекҳо, code. */
  surfaceSunken: "#eceeea",
  /** Хати 1px-и муқаррарӣ. */
  border: "#dcdfe3",
  /** Хати намоёнтар — ҳошияи майдонҳо, тугмаҳои дуюмдараҷа. */
  borderStrong: "#b9bec6",
  /** Матни асосӣ — ангишт. */
  text: "#15181c",
  /** Матни дуюм — графит. */
  textStrong: "#2b3038",
  /** Матни хира — пӯлод (6.2:1 рӯи сафед). */
  textMuted: "#596270",
  /** Матни заиф — ТАНҲО барои ороиш ё ғайрифаъол (3.2:1). */
  textSubtle: "#8a919c",
  /** Ранги сохторӣ — сайдбар, сарлавҳаҳои қавӣ, тугмаи дуюмдараҷаи пур. */
  primary: "#232a33",
  primaryHover: "#0f1419",
  primaryForeground: "#ffffff",
  /** Норинҷии сохтмонӣ — амали асосӣ, интихоб, пешрафт. */
  accent: "#c84b14",
  accentHover: "#a53c0e",
  /** Заминаи нарми аксент (барои плейтҳо ва интихобшуда). */
  accentSoft: "#fde8db",
  /** Матни аксент рӯи сафед (7.0:1). */
  accentText: "#9a3a0f",
  accentForeground: "#ffffff",
  /** Истиноди матнӣ — пӯлоди кабуд, то аз аксент фарқ кунад. */
  link: "#1d4ed8",
  danger: "#b91c1c",
  dangerSoft: "#fee2e2",
  dangerHover: "#991b1b",
  positive: "#15803d",
  positiveSoft: "#dcfce7",
  warning: "#b45309",
  warningSoft: "#fef3c7",
  info: "#1d4ed8",
  infoSoft: "#dbeafe",
  /** Пардаи диалог. */
  overlay: "rgba(21,24,28,0.52)",
  /** Ҳалқаи фокус — графит рӯи равшан; дар сайдбари торик сафед мешавад. */
  focus: "#232a33",
  /** Кода/мономатн. */
  code: "#15181c",
  codeSurface: "#eceeea",
} as const;

/** Сайдбар ва сатҳҳои торик — ҳамон графит, матн бо контрасти ≥ 6.4:1. */
export const bhDark = {
  surface: "#1b2027",
  surfaceRaised: "#232a33",
  border: "#2f3740",
  text: "#d5d9de",
  textMuted: "#9aa3ad",
  accent: "#f0763a",
  focus: "#ffffff",
} as const;

// =============================================================================
// Оҳангҳо — 7 оҳанг, ҳар яке {background, color, border, dot}
// =============================================================================
export type BhTone = "neutral" | "info" | "success" | "warning" | "danger" | "accent" | "muted";

export interface BhToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

/**
 * Контрасти `color` рӯи `background` дар ҳар сатр ≥ 4.5:1 (ниг. тест).
 * `accent` акнун норинҷӣ аст, на бунафш: оҳанги «интихобшуда/муҳим» бояд
 * ҳамон ранги аксенти маҳсулот бошад. `warning` амбар-зард мемонад ва аз
 * `accent` бо ранг ва ҳатман бо матн фарқ мекунад.
 */
export const BH_TONES: Readonly<Record<BhTone, BhToneStyle>> = {
  neutral: { background: "#eef0f2", color: "#374151", border: "#d1d5db", dot: "#6b7280" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#d97706" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#fde8db", color: "#9a3a0f", border: "#f8c9ad", dot: "#e0581f" },
  muted: { background: "#f7f8f6", color: "#6b7280", border: "#e5e7eb", dot: "#9ca3af" },
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback` (ҳеҷ гоҳ crash). */
export function bhToneFromMap<T extends string = BhTone>(
  map: Readonly<Record<string, T>>,
  code: string | null | undefined,
  fallback: T
): T {
  if (!code) return fallback;
  return map[code] ?? fallback;
}

// =============================================================================
// Геометрия, соя, ҳаракат, типография
// =============================================================================
/** Радиус — миёна ва дақиқ; ҳеҷ «pill» ба ҷуз нуқтаҳо ва ҳисобкунакҳо. */
export const bhRadius = { xs: 3, sm: 4, md: 6, lg: 8, xl: 12, pill: 999 } as const;

/** Соя — нозук; умқ аз ҳошия меояд, на аз соя. */
export const bhShadow = {
  sm: "0 1px 2px rgba(21,24,28,0.06)",
  md: "0 4px 12px rgba(21,24,28,0.08)",
  lg: "0 16px 40px rgba(21,24,28,0.16)",
} as const;

/** Давомнокии ҳаракат — кӯтоҳ; `prefers-reduced-motion` онро хомӯш мекунад. */
export const bhMotion = { fast: "120ms", base: "160ms", ease: "cubic-bezier(0.2, 0, 0, 1)" } as const;

export const bhFont = {
  family:
    '"Inter", "Segoe UI Variable", "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", "SFMono-Regular", Menlo, Consolas, monospace',
  /** Андозаҳо дар px — dashboard 14 асос аст; экранҳои ламсӣ 16 барои input. */
  size: {
    caption: 12,
    secondary: 13,
    body: 14,
    cardTitle: 15,
    sectionTitle: 18,
    pageTitle: 24,
    display: 32,
    kpi: 28,
  },
  weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
} as const;

/** Паҳноии контейнерҳо. */
export const bhLayout = {
  sidebarWidth: 248,
  sidebarRailWidth: 64,
  topbarHeight: 56,
  /** Саҳифаҳои кор (ҷадвал) то 1440 васеъ мешаванд; форма/тафсилот то 960. */
  contentMaxWidth: 1440,
  readingMaxWidth: 960,
} as const;

// =============================================================================
// Объектҳои style-и такроршаванда (пештар дар 16 файл нусха буданд)
// =============================================================================
/** Матн танҳо барои screen reader. */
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
 * Плейти ҳолат — росткунҷаи дақиқ бо радиуси 4, на pill. Матн ҳамеша ҳаст.
 */
export const badgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "1px 8px",
  borderRadius: bhRadius.sm,
  fontSize: 12,
  fontWeight: 600,
  lineHeight: "18px",
  letterSpacing: "0.01em",
  border: "1px solid transparent",
  whiteSpace: "nowrap",
};

/** Панел/корт — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = {
  border: `1px solid ${bhColors.border}`,
  borderRadius: bhRadius.lg,
  background: bhColors.surface,
  padding: 20,
};

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: bhColors.accent,
};

/** Рақамҳо — tabular, то сутунҳои маблағ ва фоиз дақиқ ҳамсаф шаванд. */
export const numericStyle: CSSProperties = {
  fontVariantNumeric: "tabular-nums",
  fontFeatureSettings: '"tnum" 1',
  whiteSpace: "nowrap",
};

/** Ҳамон `numericStyle` — номи кӯҳнаи модулҳои молия. */
export const moneyStyle: CSSProperties = numericStyle;

/** Мономатн — ID, код, checksum. */
export const monoStyle: CSSProperties = {
  fontFamily: bhFont.mono,
  fontSize: 12,
};

/** Майдони ворид — ҳошия аз рӯи эътибор. */
export function controlStyle(invalid: boolean): CSSProperties {
  return {
    width: "100%",
    borderColor: invalid ? bhColors.danger : bhColors.borderStrong,
  };
}

/** Палитраи силсилаи диаграмма — графит, норинҷӣ, пӯлод, мос, амбар, шифер. */
export const SERIES_COLORS: readonly string[] = [
  "#2b3038",
  "#e0581f",
  "#3b6ea5",
  "#3f7d4e",
  "#d19a1d",
  "#8a919c",
];

// =============================================================================
// CSS-и муштараки модулҳо — ЯК генератор ба ҷои 16 сатри нусхашуда
// =============================================================================
/**
 * CSS-и як модул бо префикси он (`bhp`, `crm`, …). Танҳо он чизе, ки бо
 * `style`-и inline имконнопазир аст: media query, keyframes, `::backdrop`,
 * `:focus-visible` ва табдили ҷадвал → корт дар экрани танг.
 *
 * Ҳар синфе, ки ягон модул пештар дошт, ин ҷо ҳаст (`grid-3`, `grid-4`,
 * `metrics`, `tabs`, `grid`, `cards`, `tree`, `code`, `scroll`, …), то ҳеҷ
 * модул синфи худро гум накунад.
 */
export function moduleCss(prefix: string): string {
  const p = `.${prefix}`;
  const c = bhColors;
  return `
${p}-table-wrap { overflow-x: auto; border: 1px solid ${c.border}; border-radius: ${bhRadius.lg}px; background: ${c.surface}; }
${p}-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; }
${p}-table th, ${p}-table td { vertical-align: top; padding: 9px 12px; border-bottom: 1px solid ${c.border}; }
${p}-table thead th { white-space: nowrap; text-align: left; background: ${c.surfaceMuted}; color: ${c.textMuted}; font-size: 11px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; position: sticky; top: 0; z-index: 1; }
${p}-table tbody tr:last-child td { border-bottom: 0; }
${p}-table tbody tr:hover td { background: ${c.surfaceMuted}; }
${p}-table tbody tr[aria-selected="true"] td, ${p}-table tbody tr[data-selected="true"] td { background: ${c.accentSoft}; }
${p}-table td[data-numeric="1"], ${p}-table th[data-numeric="1"] { text-align: right; font-variant-numeric: tabular-nums; }
${p}-cell-label { display: none; }
${p}-skeleton { display: block; height: 12px; border-radius: ${bhRadius.md}px; background: linear-gradient(90deg, ${c.surfaceSunken} 0%, ${c.surfaceMuted} 50%, ${c.surfaceSunken} 100%); background-size: 200% 100%; animation: ${prefix}-pulse 1.4s ease-in-out infinite; }
@keyframes ${prefix}-pulse { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }
@media (prefers-reduced-motion: reduce) { ${p}-skeleton { animation: none; } }
${p}-focusable:focus-visible, ${p}-table button:focus-visible, ${p}-table a:focus-visible { outline: 2px solid ${c.focus}; outline-offset: 2px; border-radius: ${bhRadius.sm}px; }
${p}-dialog { border: 1px solid ${c.border}; border-radius: ${bhRadius.xl}px; box-shadow: ${bhShadow.lg}; }
${p}-dialog::backdrop { background: ${c.overlay}; }
${p}-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; width: 100%; }
${p}-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; width: 100%; }
${p}-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
${p}-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
${p}-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 16px; }
${p}-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 16px; }
${p}-plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
${p}-groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
${p}-channels { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
${p}-tabs { display: flex; gap: 2px; border-bottom: 1px solid ${c.border}; overflow-x: auto; }
${p}-tab { appearance: none; background: transparent; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; padding: 10px 14px; color: ${c.textMuted}; font-size: 14px; font-weight: 500; cursor: pointer; white-space: nowrap; border-radius: 0; min-height: 40px; }
${p}-tab:hover { color: ${c.text}; }
${p}-tab[aria-selected="true"], ${p}-tab[aria-current="page"] { color: ${c.text}; border-bottom-color: ${c.accent}; font-weight: 600; }
${p}-tree ul { list-style: none; margin: 0; padding-left: 18px; border-left: 1px solid ${c.border}; }
${p}-code { font-family: ${bhFont.mono}; font-size: 12px; line-height: 1.6; background: ${c.codeSurface}; color: ${c.code}; border-radius: ${bhRadius.lg}px; padding: 12px 14px; white-space: pre; overflow-x: auto; }
${p}-scroll { max-height: 320px; overflow: auto; border: 1px solid ${c.border}; border-radius: ${bhRadius.lg}px; }
${p}-chart-row { display: grid; grid-template-columns: minmax(120px, 1fr) 3fr auto; gap: 12px; align-items: center; }
${p}-chart-legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: ${c.textMuted}; }
${p}-bar-row { display: grid; grid-template-columns: minmax(140px, 1fr) 2fr auto; gap: 12px; align-items: center; }
${p}-matrix { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
${p}-matrix-cell { border: 1px solid ${c.borderStrong}; background: ${c.surfaceMuted}; border-radius: ${bhRadius.md}px; min-height: 64px; }
${p}-matrix-cell[aria-pressed="true"] { outline: 2px solid ${c.focus}; }
${p}-timeline-item { position: relative; padding-left: 22px; }
${p}-timeline-line { position: absolute; left: 5px; top: 18px; bottom: -12px; width: 1px; background: ${c.border}; }
${p}-menu-item:hover { background: ${c.surfaceMuted}; }
${p}-cell-value { text-align: right; }
@media (max-width: 1100px) { ${p}-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 900px) { ${p}-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 720px) {
  ${p}-matrix { grid-template-columns: 1fr; }
  ${p}-chart-row, ${p}-bar-row { grid-template-columns: 1fr; }
  ${p}-table-wrap { border: 0; background: transparent; border-radius: 0; }
  ${p}-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  ${p}-table, ${p}-table tbody, ${p}-table tr, ${p}-table td { display: block; width: 100%; }
  ${p}-table tr { border: 1px solid ${c.border}; border-radius: ${bhRadius.lg}px; background: ${c.surface}; margin-bottom: 10px; }
  ${p}-table td { border-bottom: 1px solid ${c.surfaceSunken}; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; text-align: left; }
  ${p}-table tr td:last-child { border-bottom: 0; }
  ${p}-table td[data-hide-mobile="1"], ${p}-col-hide-mobile { display: none; }
  ${p}-cell-label { display: block; color: ${c.textMuted}; font-size: 11px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; flex: 0 0 auto; }
}
@media (max-width: 600px) { ${p}-grid-3, ${p}-grid-4 { grid-template-columns: 1fr; } }
@media (max-width: 900px), (pointer: coarse) { ${p}-tab { min-height: 44px; } ${p}-matrix-cell { min-height: 44px; } }
`;
}

/**
 * Варақаи CSS-ро ЯК маротиба ба `document.head` ворид мекунад (идемпотент).
 * Пештар ҳамин 8 сатр дар 20 hook нусха буд.
 */
export function useInjectedStyles(id: string, css: string): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    const existing = document.getElementById(id);
    if (existing !== null) {
      if (existing.textContent !== css) existing.textContent = css;
      return;
    }
    const element = document.createElement("style");
    element.id = id;
    element.textContent = css;
    document.head.appendChild(element);
  }, [id, css]);
}
