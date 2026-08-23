"use client";

// CSS-и тақвим ва ёрдамчии «экрани танг».
//
// Дар лоиҳа услубҳо inline мебошанд, вале ду чиз бо `style`-и inline
// имконнопазир аст: шабакаи ҳафтсутунаи мутобиқшаванда бо `:hover` ва
// `@media`. Варақа ЯК бор бо `id`-и худ ба `document.head` меафтад — ҳамон
// усули `useCrmSharedStyles`.
//
// Ду нишондиҳандаи катак ду маънои гуногун доранд ва ҳарду шакли худро доранд,
// на танҳо ранг: рӯзи ИМРӮЗ — плейти графитӣ дар рақами рӯз (далел), катаки
// ИНТИХОБШУДА — ҳалқаи норинҷӣ дар атрофи катак (амали корбар).

import { useEffect, useState } from "react";
import { bhColors, bhMotion, bhRadius, useInjectedStyles } from "@buildhub/ui";

export const CALENDAR_STYLE_ELEMENT_ID = "crm-calendar-styles";

export const CALENDAR_CSS = `
.crm-cal-grid { display: grid; gap: 6px; }
.crm-cal-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
.crm-cal-head { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
.crm-cal-day { display: flex; flex-direction: column; gap: 4px; min-height: 96px; width: 100%; text-align: left; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; padding: 6px; font: inherit; color: inherit; cursor: pointer; transition: border-color ${bhMotion.fast} ${bhMotion.ease}, background-color ${bhMotion.fast} ${bhMotion.ease}; }
.crm-cal-day:hover { background: ${bhColors.surfaceMuted}; border-color: ${bhColors.borderStrong}; }
.crm-cal-day[aria-pressed="true"] { border-color: ${bhColors.accent}; box-shadow: 0 0 0 1px ${bhColors.accent} inset; }
.crm-cal-day[data-outside="true"] { background: ${bhColors.surfaceMuted}; color: ${bhColors.textSubtle}; }
.crm-cal-day[data-today="true"] .crm-cal-daynum { background: ${bhColors.primary}; color: ${bhColors.primaryForeground}; border-radius: ${bhRadius.sm}px; padding: 0 6px; }
.crm-cal-day:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: 2px; }
.crm-cal-chip { display: block; width: 100%; text-align: left; border-radius: ${bhRadius.sm}px; padding: 2px 6px; font-size: 12px; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.crm-cal-chip > svg { vertical-align: -2px; margin-right: 3px; }
.crm-cal-chip:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: 1px; }
@media (prefers-reduced-motion: reduce) { .crm-cal-day { transition: none; } }
`;

/** Варақаи тақвимро як маротиба ба `document.head` мегузорад. */
export function useCalendarStyles(): void {
  useInjectedStyles(CALENDAR_STYLE_ELEMENT_ID, CALENDAR_CSS);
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
