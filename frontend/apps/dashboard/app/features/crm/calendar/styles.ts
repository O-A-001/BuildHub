"use client";

// CSS-и тақвим ва ёрдамчии «экрани танг».
//
// Дар лоиҳа услубҳо inline мебошанд, вале ду чиз бо `style`-и inline
// имконнопазир аст: шабакаи ҳафтсутунаи мутобиқшаванда бо `:hover` ва
// `@media`. Варақа ЯК бор бо `id`-и худ ба `document.head` меафтад — ҳамон
// усули `useCrmSharedStyles`.

import { useEffect, useState } from "react";

export const CALENDAR_STYLE_ELEMENT_ID = "crm-calendar-styles";

export const CALENDAR_CSS = `
.crm-cal-grid { display: grid; gap: 6px; }
.crm-cal-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
.crm-cal-head { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
.crm-cal-day { display: flex; flex-direction: column; gap: 4px; min-height: 96px; width: 100%; text-align: left; border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; padding: 6px; font: inherit; color: inherit; cursor: pointer; }
.crm-cal-day:hover { background: #f8fafc; }
.crm-cal-day[aria-selected="true"] { border-color: #2563eb; box-shadow: 0 0 0 1px #2563eb inset; }
.crm-cal-day[data-outside="true"] { background: #f8fafc; color: #94a3b8; }
.crm-cal-day[data-today="true"] .crm-cal-daynum { background: #2563eb; color: #fff; border-radius: 999px; padding: 0 6px; }
.crm-cal-day:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.crm-cal-chip { display: block; width: 100%; text-align: left; border-radius: 6px; padding: 2px 6px; font-size: 12px; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.crm-cal-chip:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
`;

/** Варақаи тақвимро як маротиба ба `document.head` мегузорад. */
export function useCalendarStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(CALENDAR_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = CALENDAR_STYLE_ELEMENT_ID;
    element.textContent = CALENDAR_CSS;
    document.head.appendChild(element);
  }, []);
}

/**
 * Оё экран танг аст?
 *
 * *** ЧАРО НЕ `@media` ***
 * Дар мобилӣ тақвим на танҳо «дигар хел» дида мешавад — он ба намуди ДИГАР
 * (`agenda`) мегузарад. Агар ҳарду сохтор дар DOM мемонданд ва CSS яктоашро
 * пинҳон мекард, корбари клавиатура ва screen reader ҳамаи катакҳои пинҳонро
 * низ мегузашт. Бинобар ин интихоб дар JS аст ва танҳо ЯК сохтор render мешавад.
 *
 * Қимати ибтидоӣ ҳамеша `false` аст, то render-и сервер ва hydration-и аввал
 * мувофиқ бошанд; қимати воқеӣ дар `useEffect` меояд.
 */
export function useNarrowViewport(maxWidth = 720): boolean {
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const update = () => setNarrow(query.matches);
    update();
    // `addEventListener` дар Safari-и кӯҳна нест — ҳарду роҳ дастгирӣ мешавад.
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, [maxWidth]);

  return narrow;
}
