"use client";

// CSS-и БАХШ (пешрафт, санҷиш, нуқс).
//
// *** ЧАРО ВАРАҚАИ ҶУДО, НА ИЛОВА БА `shared/styles.ts` ***
// Ин ҷо танҳо он чизе ҳаст, ки МАХСУСИ ин се домен аст ва бо `style`-и inline
// имконнопазир: media query, ҳолати `aria-pressed`/`:hover` ва grid-и тахта.
// Қоидаҳои умумӣ (ҷадвал, сутуни `data-hide-mobile`, скелет) аз
// `moduleCss("bhc")`-и қабати муштарак меоянд ва ин ҷо ТАКРОР намешаванд.
//
// Префикси `bhq-` (BuildHub Quality) аз `bhc-`-и қабати муштарак ва аз `crm-`
// ҷудо аст — се варақа дар як саҳифа якдигарро намепӯшонанд.

import { bhColors, bhMotion, bhRadius, useInjectedStyles } from "@buildhub/ui";

export const QUALITY_STYLE_ELEMENT_ID = "construction-quality-styles";

const c = bhColors;

export const QUALITY_CSS = `
/* Тахтаи нуқс. auto-fit + minmax қасдан: дар экрани танг сутунҳо ба як сутун
   меафтанд ва ҳеҷ гоҳ скроли уфуқии дуҷониба намедиҳанд. */
.bhq-board {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  align-items: start;
}
.bhq-board-column {
  border: 1px solid ${c.border};
  border-radius: ${bhRadius.lg}px;
  background: ${c.surfaceMuted};
  padding: 10px;
  min-height: 80px;
  min-width: 0;
}
.bhq-board-card {
  display: block;
  border: 1px solid ${c.border};
  border-radius: ${bhRadius.md}px;
  background: ${c.surface};
  padding: 10px 12px;
  margin-bottom: 8px;
  text-decoration: none;
  color: inherit;
  transition: border-color ${bhMotion.fast} ${bhMotion.ease};
}
.bhq-board-card:last-child { margin-bottom: 0; }
.bhq-board-card:hover { border-color: ${c.borderStrong}; text-decoration: none; }

/* Рӯйхати санҷиш дар телефон: ҳар банд корти алоҳида бо тугмаҳои калон. */
.bhq-checklist { display: grid; gap: 12px; }
.bhq-checklist-item {
  border: 1px solid ${c.border};
  border-radius: ${bhRadius.lg}px;
  background: ${c.surface};
  padding: 14px 16px;
}
.bhq-result-row { display: flex; flex-wrap: wrap; gap: 8px; }
.bhq-result-option {
  flex: 1 1 auto;
  min-width: 96px;
  /* Ҳадди ақали 44px — талаботи ҳадафи ламсӣ; прораб бо дастпӯшак кор мекунад. */
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: ${bhRadius.md}px;
  border: 1px solid ${c.borderStrong};
  background: ${c.surface};
  color: ${c.text};
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color ${bhMotion.fast} ${bhMotion.ease}, border-color ${bhMotion.fast} ${bhMotion.ease};
}
.bhq-result-option:hover:not(:disabled) { background: ${c.surfaceMuted}; border-color: ${c.textMuted}; }
/* Интихобшуда — ҳалқаи дохилии аксент + заминаи нарм; матн ҳамеша ҳаст (§28). */
.bhq-result-option[aria-pressed="true"] {
  border-color: ${c.accent};
  box-shadow: inset 0 0 0 1px ${c.accent};
  background: ${c.accentSoft};
  color: ${c.accentText};
}
.bhq-result-option:disabled { cursor: not-allowed; opacity: 0.55; }

/* Ду сутуни «пеш/баъд» барои далели нуқс. */
.bhq-before-after { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }

.bhq-grid-2 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.bhq-grid-3 { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }

.bhq-form { display: grid; gap: 16px; max-width: 720px; }
.bhq-actions { display: flex; flex-wrap: wrap; gap: 8px; }
@media (prefers-reduced-motion: reduce) { .bhq-board-card, .bhq-result-option { transition: none; } }
`;

/**
 * Варақаи бахшро ЯК маротиба ба `document.head` ворид мекунад.
 *
 * Ҳамон нақшаи `useConstructionSharedStyles`: як саҳифа метавонад чанд ҷадвал
 * ва чанд диалог дошта бошад ва ҳар яке нусхаи худи CSS-ро эҷод мекард.
 */
export function useQualityStyles(): void {
  useInjectedStyles(QUALITY_STYLE_ELEMENT_ID, QUALITY_CSS);
}
