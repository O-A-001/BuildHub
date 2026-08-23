"use client";

// Токенҳои услуб ва CSS-и муштараки модули МОЛИЯ (Phase 7).
//
// Ҳамаи ранг, оҳанг ва объектҳои style аз `@buildhub/ui` МЕОЯНД — ин файл танҳо
// номҳои кӯҳнаи модулро нигоҳ медорад (`financeColors`, `FINANCE_TONES`, …),
// то 60+ файли воридкунанда бетағйир монанд. Сарҳади домен ҳамон аст: луғати
// `finance.*` ва префикси синфҳои `bhf-`, то ду варақа дар як саҳифа якдигарро
// напӯшонанд.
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
  checkboxStyle as bhCheckboxStyle,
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
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/finance/models_*.py`), ҳамон
 * рӯйхате, ки `packages/types/src/finance/*` эълон мекунад. Ин ҷо ҳеҷ мантиқи
 * доменӣ нест: танҳо хондании ранг.
 */
export const FINANCE_STATUS_TONES: Readonly<Record<string, FinanceTone>> = {
  // Буҷет / смета / шартнома / CO — занҷири муштараки тасдиқ.
  draft: "muted",
  submitted: "info",
  under_review: "warning",
  approved: "success",
  superseded: "muted",
  rejected: "danger",
  cancelled: "muted",
  implemented: "success",

  // Давраи молиявӣ.
  open: "info",
  closed: "warning",
  locked: "danger",

  // Шартнома ва ӯҳдадорӣ.
  active: "success",
  suspended: "warning",
  completed: "success",
  terminated: "danger",
  partially_released: "warning",
  released: "muted",

  // Ҳисобнома ва пардохт.
  partially_paid: "warning",
  paid: "success",
  disputed: "danger",
  posted: "success",
  reversed: "danger",
  pending: "info",
  applied: "success",

  // Мутобиқати сеҷониба.
  not_required: "muted",
  matched: "success",
  variance: "warning",
  failed: "danger",

  // Муқоисаи ду версия (`EstimateCompareRowStatus`).
  added: "success",
  removed: "danger",
  changed: "warning",
  same: "muted",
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

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

/**
 * Услуби рақами пулӣ: ҳамаи рақамҳо ҳамбар (tabular) мешаванд, то сутуни
 * маблағ дар ҷадвал ба чашм рост биёяд.
 */
export const moneyStyle: CSSProperties = bhMoneyStyle;

export const FINANCE_STYLE_ELEMENT_ID = "finance-shared-styles";

/**
 * CSS-и муштарак. Қоидаҳои умумӣ (ҷадвал, скелет, фокус, диалог, grid-ҳо ва
 * намуди кортии ≤720px) аз `moduleCss("bhf")` меоянд; ин ҷо танҳо қоидаҳои
 * ХОСИ молия — бо токенҳо.
 */
export const FINANCE_SHARED_CSS = `${moduleCss("bhf")}
/* танҳо қоидаҳои хоси модул — бо токенҳо */
.bhf-tree { list-style: none; margin: 0; padding: 0; }
.bhf-metrics { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
.bhf-table tfoot td { background: ${bhColors.surfaceMuted}; border-top: 1px solid ${bhColors.borderStrong}; border-bottom: 0; font-weight: 600; }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useFinanceSharedStyles(): void {
  // Тугмаҳои `bh-btn`, сарлавҳа ва панелҳо аз `@buildhub/ui` меоянд — CSS-и
  // онҳо низ бояд дар саҳифа бошад (дар тест shell-и layout нест).
  useBhUiStyles();
  useInjectedStyles(FINANCE_STYLE_ELEMENT_ID, FINANCE_SHARED_CSS);
}
