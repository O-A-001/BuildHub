"use client";

// Токенҳои услуб ва CSS-и муштараки бахши OPERATIONS-и қувваи корӣ (Phase 8).
//
// Ранг, оҳанг ва объектҳои style аз `@buildhub/ui` меоянд; ин файл танҳо
// номҳои худи бахшро нигоҳ медорад ва префикси синфҳои `bhwo-` (BuildHub
// Workforce Operations) дорад, то бо варақаи `bhwf-`-и қабати муштарак
// бархӯрд накунад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  bhColors,
  bhRadius,
  bhToneFromMap,
  badgeStyle as bhBadgeStyle,
  checkboxStyle as bhCheckboxStyle,
  numericStyle as bhNumericStyle,
  panelStyle as bhPanelStyle,
  srOnly as bhSrOnly,
  moduleCss,
  useBhUiStyles,
  useInjectedStyles,
  type BhTone,
} from "@buildhub/ui";

// --- рангҳои асосӣ (ҳамон палитраи `@buildhub/ui`) ---------------------------
export const workforceColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type WorkforceTone = BhTone;

export type WorkforceToneStyle = (typeof BH_TONES)[BhTone];

export const WORKFORCE_TONES = BH_TONES;

/**
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати workforce.
 *
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/workforce/models_*.py`),
 * ҳамон рӯйхате, ки `packages/types/src/workforce/*` эълон мекунад.
 *
 * Кодҳое, ки дар `features/workforce/shared/styles.ts` низ ҳастанд, ҲАМОН
 * оҳанги қабати муштаракро доранд — як код дар ду саҳифа ду ранг надошт.
 */
export const WORKFORCE_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  // Занҷири умумии тасдиқ (timesheet/overtime/leave).
  draft: "muted",
  submitted: "info",
  approved: "success",
  rejected: "danger",
  reopened: "warning",
  locked: "neutral",
  cancelled: "muted",

  // Таъинот.
  planned: "info",
  active: "success",
  paused: "warning",
  completed: "muted",

  // Баст.
  scheduled: "info",
  in_progress: "accent",

  // Ҳозирӣ.
  present: "success",
  late: "warning",
  absent: "danger",
  partial: "warning",
  on_leave: "info",
  sick: "warning",
  excused: "neutral",
  missing_checkout: "warning",

  // Дастрасӣ (availability).
  available: "success",
  assigned: "info",
  unavailable: "warning",
  certification_block: "danger",
  suspended: "warning",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, WorkforceTone>>,
  code: string | null | undefined,
  fallback: WorkforceTone = "neutral"
): WorkforceTone {
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

/**
 * Нишони ҳолат.
 *
 * *** ЧАРО `minWidth: 0` ва `maxWidth: "100%"` ИН ҶО ҲАСТАНД ***
 * Бе онҳо нишон дар зарфи танг ҲЕҶ ГОҲ намефишурд: `white-space: nowrap` ба
 * он паҳнои `min-content` медод ва ҳамчун grid/flex-item бо `min-width: auto`
 * он паҳноӣ ҳатмӣ мешуд. Дар тақвими ҳозирӣ (`.bhwo-calendar`, роҳчаи ~48px)
 * матни «Бе check-out» (~73px) аз ячейка мебаромад ва тамоми ҳуҷҷатро дар
 * viewport-и 390px то 409px мекашид — лағжиши уфуқии воқеӣ.
 *
 * Матн ҳамон як сатр мемонад (`nowrap` нигоҳ дошта шуд), вале ҳоло бо
 * эллипсис бурида мешавад (ниг. `WorkforceStatusBadge`) — маҳз ҳамин ҷои
 * ДУРУСТИ ҳал аст, на `overflow: hidden` дар сатҳи саҳифа, ки лағжишро танҳо
 * пинҳон мекард.
 */
export const badgeStyle: CSSProperties = {
  ...bhBadgeStyle,
  minWidth: 0,
  maxWidth: "100%",
  overflow: "hidden",
};

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

/** Рақамҳои ҳамбар (tabular) — сутунҳои дақиқа дар ҷадвал рост меоянд. */
export const numericStyle: CSSProperties = bhNumericStyle;

export const WORKFORCE_OPS_STYLE_ELEMENT_ID = "workforce-operations-styles";

/**
 * CSS-и муштарак: қоидаҳои умумӣ аз `moduleCss` меоянд; ин ҷо танҳо қоидаҳои
 * хоси бахш — тақвими 7-сутунаи ҳозирӣ ва тугмаи калони check-in/out барои
 * телефон (ҳозирӣ маҳз аз телефон сабт мешавад).
 */
export const WORKFORCE_OPS_CSS = `${moduleCss("bhwo")}
.bhwo-calendar { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.bhwo-calendar-cell { display: grid; gap: 4px; min-height: 64px; padding: 6px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.md}px; background: ${bhColors.surface}; min-width: 0; }
.bhwo-calendar-cell[data-today="true"] { border-color: ${bhColors.accent}; box-shadow: inset 0 0 0 1px ${bhColors.accent}; }
.bhwo-calendar-day { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; color: ${bhColors.textMuted}; }
.bhwo-weekday { font-size: 11px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: ${bhColors.textMuted}; text-align: center; padding: 4px 0; }
.bhwo-big-action { min-height: 56px; font-size: 16px; font-weight: 700; border-radius: ${bhRadius.lg}px; }
/* Тугмаи интихоби намоиш (рӯйхат/тақвим) — ҳолати фишурда бо рангу вазн. */
.bh-btn.bhwo-toggle[aria-pressed="true"] { background: ${bhColors.primary}; color: ${bhColors.primaryForeground}; border-color: ${bhColors.primary}; }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useWorkforceOpsStyles(): void {
  useBhUiStyles();
  useInjectedStyles(WORKFORCE_OPS_STYLE_ELEMENT_ID, WORKFORCE_OPS_CSS);
}
