"use client";

// Токенҳои услуб ва CSS-и қабати INSIGHTS-и модули молия (Phase 7).
//
// Ҳамаи ранг, оҳанг ва объектҳои style аз `@buildhub/ui` МЕОЯНД — ин файл танҳо
// номҳои қабати insights-ро нигоҳ медорад (`financeColors`, `FINANCE_TONES`,
// …), то воридкунандагон бетағйир монанд.
//
// *** ЧАРО `bhfi-`, НА `bhf-` ***
// Қабати муштараки молия (`features/finance/shared/`) ҳамон синфҳои `bhf-*`-ро
// эълон мекунад ва варақаи он ID-и ДИГАР дорад (`finance-shared-styles`). Дар
// як сессияи SPA ҳарду варақа дар `<head>` ҷамъ мешаванд; префикси ҷудо ҳар
// бархӯрдро БУТУН нест мекунад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  type BhTone,
  badgeStyle as bhBadgeStyle,
  bhColors,
  bhToneFromMap,
  moduleCss,
  moneyStyle as bhMoneyStyle,
  panelStyle as bhPanelStyle,
  srOnly as bhSrOnly,
  useBhUiStyles,
  useInjectedStyles,
} from "@buildhub/ui";

// --- рангҳои асосӣ (ҳамон палитраи `@buildhub/ui`) ----------------------------
export const financeColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type FinanceTone = BhTone;

export type FinanceToneStyle = (typeof BH_TONES)[BhTone];

export const FINANCE_TONES = BH_TONES;

/**
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати молия.
 *
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/finance/models_*.py`). Ҳеҷ
 * мантиқи доменӣ надорад: танҳо хонданӣ будани ранг. Ҳар коди муштарак ҳамон
 * оҳанги `features/finance/shared/styles.ts`-ро дорад, то як ҳолат дар ду
 * саҳифаи молия ду ранг нагирад.
 */
export const FINANCE_STATUS_TONES: Readonly<Record<string, FinanceTone>> = {
  // ҳолатҳои муштараки ҳуҷҷат
  draft: "muted",
  submitted: "info",
  under_review: "warning",
  approved: "success",
  rejected: "danger",
  cancelled: "muted",
  superseded: "muted",

  // ProjectCostTransaction.Status
  pending: "info",
  posted: "success",
  reversed: "danger",

  // CostTransfer.Status
  applied: "success",

  // ChangeOrder.Status
  implemented: "success",
};

/** Оҳанги дараҷаи огоҳӣ (`FinanceAlertSeverity`). */
export const FINANCE_SEVERITY_TONES: Readonly<Record<string, FinanceTone>> = {
  critical: "danger",
  warning: "warning",
  info: "info",
};

/**
 * Оҳанги ЧЕНАК (`CostBasis`).
 *
 * Се ранги ҶУДО қасдан гирифта шудааст: се ченак ҳеҷ гоҳ ҷамъ намешаванд ва
 * фарқи визуалӣ маҳз ҳамин паёмро такрор мекунад. Матн ҳамеша дар паҳлӯ ҳаст.
 */
export const FINANCE_BASIS_TONES: Readonly<Record<string, FinanceTone>> = {
  accrual: "warning",
  actual: "info",
  cash: "success",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, FinanceTone>>,
  code: string | null | undefined,
  fallback: FinanceTone = "neutral"
): FinanceTone {
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

/** Плейти ҳолат — росткунҷаи радиуси 4, на pill. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

/** Рақамҳои молиявӣ ҳамеша бо рақами якхелабар — сутун рост меистад. */
export const moneyStyle: CSSProperties = bhMoneyStyle;

export const FINANCE_STYLE_ELEMENT_ID = "finance-insights-shared-styles";

/**
 * CSS-и муштарак. Қоидаҳои умумӣ (ҷадвал, скелет, фокус, диалог, grid-ҳо ва
 * намуди кортии ≤720px) аз `moduleCss("bhfi")` меоянд; ин ҷо танҳо қоидаҳои
 * ХОСИ қабати insights — бо токенҳо.
 */
export const FINANCE_SHARED_CSS = `${moduleCss("bhfi")}
/* танҳо қоидаҳои хоси модул — бо токенҳо */
.bhfi-table tfoot td { background: ${bhColors.surfaceMuted}; border-top: 1px solid ${bhColors.borderStrong}; border-bottom: 0; font-weight: 600; }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useFinanceSharedStyles(): void {
  // Тугмаҳои `bh-btn`, сарлавҳа ва панелҳо аз `@buildhub/ui` меоянд — CSS-и
  // онҳо низ бояд дар саҳифа бошад (дар тест shell-и layout нест).
  useBhUiStyles();
  useInjectedStyles(FINANCE_STYLE_ELEMENT_ID, FINANCE_SHARED_CSS);
}
