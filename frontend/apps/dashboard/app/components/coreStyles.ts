"use client";

// CSS-и муштараки саҳифаҳои асосӣ (лоиҳа, бино, воҳид, аъзо, филиал, аудит).
//
// *** ЧАРО ДУ ВАРАҚА, НА ЯК ***
// `core-shared-styles` маҳз ҳамон `moduleCss("bhcore")`-и генератор аст —
// ҷадвали мутобиқшаванда, скелет, фокус. Агар модули дигар низ ҳамин ID-ро бо
// ҳамин мазмун ворид кунад, `useInjectedStyles` чизе иваз намекунад.
// Қоидаҳои ХОСИ инвентар (шоҳмот, афсона, шабакаи филтр) дар варақаи ҷудо бо
// префикси `bhinv-` меистанд, то ҳеҷ гоҳ бо варақаи умумӣ рақобат накунанд.

import { bhColors, bhFont, bhMotion, bhRadius, moduleCss, useInjectedStyles } from "@buildhub/ui";

export const CORE_STYLE_ELEMENT_ID = "core-shared-styles";
export const CORE_SHARED_CSS = moduleCss("bhcore");

/** Ҷадвал → корт дар экрани танг, скелет, фокус — барои ҳамаи саҳифаҳои асосӣ. */
export function useCoreSharedStyles(): void {
  useInjectedStyles(CORE_STYLE_ELEMENT_ID, CORE_SHARED_CSS);
}

export const INVENTORY_STYLE_ELEMENT_ID = "inventory-shared-styles";

/**
 * Қоидаҳои хоси инвентар. Ранги катакҳои `.st-*` дар `globals.css` қулф аст
 * (`contrast.test.ts`) — ин ҷо танҳо ШАКЛ: шабакаи ошёнаҳо, плейтҳои афсона,
 * шабакаи филтрҳо ва формаҳо.
 */
export const INVENTORY_SHARED_CSS = `
.bhinv-board { display: grid; gap: 4px; }
.bhinv-floor { display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 10px; align-items: start; padding: 6px 0; border-bottom: 1px solid ${bhColors.surfaceSunken}; }
.bhinv-floor:last-child { border-bottom: 0; }
.bhinv-floor-label { padding-top: 8px; color: ${bhColors.textMuted}; font-size: 12px; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.bhinv-cells { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; }
.bhinv-cells .cell { display: block; min-width: 0; width: 100%; padding: 7px 8px; border-radius: ${bhRadius.md}px; text-decoration: none; cursor: pointer; font: inherit; font-size: 12px; line-height: 1.35; transition: box-shadow ${bhMotion.fast} ${bhMotion.ease}, transform ${bhMotion.fast} ${bhMotion.ease}; }
.bhinv-cells .cell:hover { text-decoration: none; box-shadow: inset 0 0 0 2px rgba(255,255,255,0.45); }
.bhinv-cells .cell:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: 2px; }
.bhinv-cells .bhinv-cellbtn { display: block; width: 100%; padding: 0; border: 0; border-radius: ${bhRadius.md}px; background: transparent; font: inherit; line-height: inherit; text-align: inherit; cursor: pointer; }
.bhinv-cells .bhinv-cellbtn:hover:not(:disabled) { background: transparent; border-color: transparent; }
.bhinv-cells .bhinv-cellbtn:hover:not(:disabled) .cell { box-shadow: inset 0 0 0 2px rgba(255,255,255,0.45); }
.bhinv-cells .bhinv-cellbtn:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: 2px; }
.bhinv-cells .bhinv-cellbtn[aria-pressed="true"] .cell { box-shadow: 0 0 0 2px ${bhColors.surface}, 0 0 0 4px ${bhColors.accent}; }
.bhinv-cells .cell .num { display: block; font-weight: 700; font-size: 13px; }
.bhinv-cells .cell .px, .bhinv-cells .cell .meta { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bhinv-legend { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
.bhinv-legend-item { display: inline-flex; align-items: center; gap: 8px; padding: 3px 10px 3px 6px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.sm}px; background: ${bhColors.surface}; font-size: 12px; color: ${bhColors.textStrong}; }
.bhinv-plate { display: inline-block; width: 16px; height: 12px; border-radius: 3px; flex: 0 0 auto; }
.bhinv-filter-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px 14px; align-items: start; }
.bhinv-form-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px 16px; align-items: start; }
.bhinv-form-grid > [data-span="2"] { grid-column: span 2; }
.bhinv-section-title { margin: 0; font-size: ${bhFont.size.cardTitle}px; font-weight: 600; color: ${bhColors.text}; }
.bhinv-tabs { display: flex; gap: 2px; border-bottom: 1px solid ${bhColors.border}; overflow-x: auto; }
.bhinv-tab { appearance: none; background: transparent; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; padding: 10px 14px; color: ${bhColors.textMuted}; font-size: 14px; font-weight: 500; cursor: pointer; white-space: nowrap; border-radius: 0; min-height: 40px; }
.bhinv-tab:hover:not(:disabled) { color: ${bhColors.text}; background: transparent; border-color: transparent; border-bottom-color: ${bhColors.borderStrong}; }
.bhinv-tab[aria-selected="true"], .bhinv-tab:disabled { color: ${bhColors.text}; border-bottom-color: ${bhColors.accent}; font-weight: 600; opacity: 1; cursor: default; }
.bhinv-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 0; }
.bhinv-list > li { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid ${bhColors.surfaceSunken}; font-size: 13px; }
.bhinv-list > li:last-child { border-bottom: 0; }
.bhinv-quicklinks { display: flex; flex-wrap: wrap; gap: 8px; }
.bhinv-quicklinks a { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 6px 12px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.md}px; background: ${bhColors.surface}; color: ${bhColors.textStrong}; font-size: 13px; font-weight: 500; text-decoration: none; transition: border-color ${bhMotion.fast} ${bhMotion.ease}, background-color ${bhMotion.fast} ${bhMotion.ease}; }
.bhinv-quicklinks a:hover { border-color: ${bhColors.textMuted}; background: ${bhColors.surfaceMuted}; text-decoration: none; }
.bhinv-quicklinks a > svg { color: ${bhColors.textMuted}; }
.bhinv-gallery { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); }
.bhinv-thumb { height: 132px; display: grid; place-items: center; overflow: hidden; border-radius: ${bhRadius.md}px; background: ${bhColors.surfaceSunken}; color: ${bhColors.textMuted}; font-size: 12px; }
.bhinv-thumb img { max-width: 100%; max-height: 132px; object-fit: cover; }
@media (prefers-reduced-motion: reduce) { .bhinv-cells .cell, .bhinv-quicklinks a { transition: none; } }
@media (max-width: 900px), (pointer: coarse) { .bhinv-tab { min-height: 44px; } .bhinv-quicklinks a { min-height: 44px; } }
@media (max-width: 720px) {
  .bhinv-floor { grid-template-columns: 36px minmax(0, 1fr); gap: 8px; }
  .bhinv-cells { grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); }
  .bhinv-form-grid > [data-span="2"] { grid-column: auto; }
}
`;

/** Қоидаҳои инвентар — танҳо саҳифаҳое, ки шоҳмот/форма/филтри шабакавӣ доранд. */
export function useInventoryStyles(): void {
  useInjectedStyles(INVENTORY_STYLE_ELEMENT_ID, INVENTORY_SHARED_CSS);
}
