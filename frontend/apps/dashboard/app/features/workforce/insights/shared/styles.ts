"use client";

// Токенҳои услуб ва CSS-и қабати INSIGHTS-и модули қувваи корӣ (Phase 8).
//
// Ранг, оҳанг ва объектҳои style аз `@buildhub/ui` меоянд; ин файл танҳо
// номҳои худи қабатро нигоҳ медорад. Префикси синфҳо `bhwi-` (BuildHub
// Workforce Insights) ва ID-и варақа ҷудо аст, то бо варақаи `bhwf-`-и қабати
// муштарак бархӯрд накунад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  bhColors,
  bhToneFromMap,
  badgeStyle as bhBadgeStyle,
  numericStyle as bhNumericStyle,
  panelStyle as bhPanelStyle,
  srOnly as bhSrOnly,
  moduleCss,
  useBhUiStyles,
  useInjectedStyles,
  type BhTone,
} from "@buildhub/ui";

export const workforceColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type WorkforceTone = BhTone;

export type WorkforceToneStyle = (typeof BH_TONES)[BhTone];

export const WORKFORCE_TONES = BH_TONES;

/**
 * Оҳанги пешфарзи кодҳои ҳолати workforce (TextChoices-и backend +
 * статусҳои деривативӣ). Танҳо хонданӣ будани ранг — ҳеҷ мантиқи доменӣ.
 *
 * Кодҳое, ки дар `features/workforce/shared/styles.ts` низ ҳастанд, ҲАМОН
 * оҳанги қабати муштаракро доранд — як код дар ду саҳифа ду ранг надошт.
 */
export const WORKFORCE_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  // ҳолатҳои умумӣ
  draft: "muted",
  active: "success",
  inactive: "neutral",
  archived: "muted",
  suspended: "warning",
  terminated: "danger",
  approved: "success",
  blocked: "danger",
  cancelled: "muted",

  // ҳозирӣ
  scheduled: "info",
  present: "success",
  late: "warning",
  absent: "danger",
  partial: "warning",
  on_leave: "info",
  sick: "warning",
  excused: "neutral",
  missing_checkout: "warning",

  // сертификат/ҳуҷҷат/инструктаж (статуси деривативӣ)
  valid: "success",
  expiring_soon: "warning",
  expired: "danger",
  revoked: "danger",
  rejected: "danger",
  pending: "info",
  pending_verification: "info",

  // корвақт/рухсатӣ
  submitted: "info",
  reopened: "warning",
  locked: "neutral",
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

/** Плейти ҳолат — росткунҷаи радиуси 4, на pill. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

/** Рақамҳо ҳамеша бо рақами якхелабар — сутун рост меистад. */
export const numericStyle: CSSProperties = bhNumericStyle;

export const WORKFORCE_STYLE_ELEMENT_ID = "workforce-insights-shared-styles";

/**
 * CSS-и муштарак — қоидаҳои умумӣ (ҷадвал→корт дар экрани танг, скелет,
 * фокус, шабакаҳои 3/4) аз `moduleCss` меоянд. Ҳозирӣ аз ТЕЛЕФОН қайд
 * мешавад, бинобар ин табдили ҷадвал ба корт ин ҷо ҳатмист.
 */
export const WORKFORCE_SHARED_CSS = `${moduleCss("bhwi")}
/* Корти рақами клик-шаванда — ҳамон панел, бо hover-и ҳошия. */
.bhwi-stat[href]:hover { border-color: ${bhColors.borderStrong}; text-decoration: none; }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useWorkforceSharedStyles(): void {
  useBhUiStyles();
  useInjectedStyles(WORKFORCE_STYLE_ELEMENT_ID, WORKFORCE_SHARED_CSS);
}
