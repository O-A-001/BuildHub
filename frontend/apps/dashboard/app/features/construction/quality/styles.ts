"use client";

// CSS-и БАХШ (пешрафт, санҷиш, нуқс).
//
// *** ЧАРО ВАРАҚАИ ҶУДО, НА ИЛОВА БА `shared/styles.ts` ***
// `features/construction/shared` ба агенти дигар тааллуқ дорад ва ҳамзамон
// таҳрир мешавад; ҳар илова ба он конфликти merge медиҳад. Ин ҷо танҳо он чизе
// ҳаст, ки МАХСУСИ ин се домен аст ва бо `style`-и inline имконнопазир:
// media query ва grid-и тахта.
//
// Префикси `bhq-` (BuildHub Quality) аз `bhc-`-и қабати муштарак ва аз `crm-`
// ҷудо аст — се варақа дар як саҳифа якдигарро намепӯшонанд.

import { useEffect } from "react";

export const QUALITY_STYLE_ELEMENT_ID = "construction-quality-styles";

export const QUALITY_CSS = `
/* Сутуни «танҳо-десктоп»: дар корти телефон он умуман render намешавад.
   ЧАРО display:none ва на набудани худи ячейка — сохтори ҷадвал бояд дар ҳар
   экран якхела бимонад, вагарна screen reader-и десктоп ва телефон ду модели
   гуногун мебинанд. */
@media (max-width: 720px) {
  .bhc-table td[data-hide-mobile="1"] { display: none; }
}

/* Тахтаи нуқс. auto-fit + minmax қасдан: дар экрани танг сутунҳо ба як сутун
   меафтанд ва ҳеҷ гоҳ скроли уфуқии дуҷониба намедиҳанд. */
.bhq-board {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  align-items: start;
}
.bhq-board-column {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #f8fafc;
  padding: 10px;
  min-height: 80px;
}
.bhq-board-card {
  display: block;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
  padding: 10px;
  margin-bottom: 8px;
  text-decoration: none;
  color: inherit;
}
.bhq-board-card:last-child { margin-bottom: 0; }
.bhq-board-card:hover { border-color: #cbd5e1; }

/* Рӯйхати санҷиш дар телефон: ҳар банд корти алоҳида бо тугмаҳои калон. */
.bhq-checklist { display: grid; gap: 12px; }
.bhq-checklist-item {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;
  padding: 12px;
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
  border-radius: 10px;
  border: 1px solid #cbd5e1;
  background: #fff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.bhq-result-option[aria-pressed="true"] { border-color: #2563eb; box-shadow: inset 0 0 0 1px #2563eb; }
.bhq-result-option:disabled { cursor: not-allowed; opacity: 0.55; }

/* Ду сутуни «пеш/баъд» барои далели нуқс. */
.bhq-before-after { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }

.bhq-grid-2 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.bhq-grid-3 { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }

.bhq-form { display: grid; gap: 16px; max-width: 720px; }
.bhq-actions { display: flex; flex-wrap: wrap; gap: 8px; }
`;

/**
 * Варақаи бахшро ЯК маротиба ба `document.head` ворид мекунад.
 *
 * Ҳамон нақшаи `useConstructionSharedStyles`: як саҳифа метавонад чанд ҷадвал
 * ва чанд диалог дошта бошад ва ҳар яке нусхаи худи CSS-ро эҷод мекард.
 */
export function useQualityStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(QUALITY_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = QUALITY_STYLE_ELEMENT_ID;
    element.textContent = QUALITY_CSS;
    document.head.appendChild(element);
  }, []);
}
