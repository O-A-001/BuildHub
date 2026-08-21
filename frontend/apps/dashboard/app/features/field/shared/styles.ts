"use client";

// Токенҳои услуб ва CSS-и муштараки BUILDHUB FIELD (Phase 15).
//
// *** ЧАРО МАҲЗ `bhfl-` ***
// Бандҳои мавҷуда: `bhc-` (construction, customers), `bhw-` (workforce,
// warehouse), `bhq-`, `bhp-`, `bhf-`/`bhfi-` (finance), `bhe-`, `bhwo-`,
// `bhwi-`, `bhx-` (executive), `bhsa-` (saas), `bhin-` (integrations), `bhd-`
// (documents), `bhm-` (notifications). `bhfl-` (BuildHub FieLd) бо ҳеҷ яке аз
// онҳо бархӯрд намекунад — диққат: маҳз `bhfl-`, на `bhf-`, зеро `bhf-`
// аллакай молики finance аст ва `bhf-card` бо `bhfl-card` дар як варақа
// хомӯшона омехта мешуданд.
//
// *** ЧАРО КИТОБХОНАИ ДИАГРАММА НЕСТ ***
// Дар ин модул ҳеҷ диаграммаи китобхонавӣ вуҷуд надорад ва вуҷуд ҳам нахоҳад
// дошт. Дар телефони коргар ҳар килобайт вақти интизории воқеист — китобхонаи
// диаграмма танҳо барои се сутунча 40+ KB меовард. Ҳамаи нишондиҳандаҳо ё
// МАТНанд, ё SVG-и худӣ бо ҷадвали ҲАТМИИ ҳамроҳ (ҳамон қоидаи Phase 10–14).
//
// *** ЧАРО ИН ҶО МЕДИА-ЗАПРОС ЗИЁД АСТ, ВАЛЕ INLINE-STYLE КАМ ***
// Қабати майдонӣ се чизро талаб мекунад, ки бо `style`-и inline УМУМАН
// имконнопазиранд: `env(safe-area-inset-*)`, `:active`/`:focus-visible` ва
// `@media (prefers-reduced-motion)`. Аз ин рӯ вазни асосии услуб маҳз дар ин
// варақа аст, на дар компонентҳо.

import { useEffect } from "react";
import type { CSSProperties } from "react";

import {
  FIELD_INPUT_FONT_SIZE,
  FIELD_MIN_WIDTH,
  FIELD_THEME_COLOR,
  FIELD_TOUCH_TARGET_MIN,
} from "./constants";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const fieldColors = {
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  border: "#e5e7eb",
  borderStrong: "#cbd5e1",
  text: "#0f172a",
  textMuted: "#64748b",
  accent: FIELD_THEME_COLOR,
  danger: "#b91c1c",
  warning: "#92400e",
  positive: "#15803d",
} as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type FieldTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface FieldToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

/**
 * ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
 * дар МАТН дорад. Дар майдон ин боз ҳам муҳимтар аст: экрани телефон дар нури
 * офтоб хонда мешавад ва фарқи сабзу хокистарӣ дар он ҷо тамоман нест мешавад.
 */
export const FIELD_TONES: Readonly<Record<FieldTone, FieldToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function fieldToneFromMap(
  map: Readonly<Record<string, FieldTone>>,
  code: string | null | undefined,
  fallback: FieldTone = "neutral"
): FieldTone {
  if (!code) return fallback;
  return map[code] ?? fallback;
}

// --- объектҳои style-и такроршаванда -----------------------------------------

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

/** Корти асосии экрани майдонӣ — сарҳади нарм, бе сояи вазнин. */
export const fieldCardStyle: CSSProperties = {
  border: `1px solid ${fieldColors.border}`,
  borderRadius: 12,
  background: fieldColors.surface,
  padding: 16,
};

export const fieldBadgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "2px 10px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 600,
  lineHeight: "18px",
  border: "1px solid transparent",
  whiteSpace: "nowrap",
};

export const FIELD_STYLE_ELEMENT_ID = "field-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст.
 * Префикси `bhfl-`.
 *
 * *** ҲАМАИ РАҚАМҲОИ ҲАЛКУНАНДА АЗ КОНСТАНТА МЕОЯНД ***
 * `FIELD_TOUCH_TARGET_MIN` ва `FIELD_INPUT_FONT_SIZE` ин ҷо интерполятсия
 * мешаванд, на дастӣ навишта. Бе он тест рақами ХУДРО месанҷид ва CSS рақами
 * дигарро истифода мебурд — ва ҳеҷ гейт фарқро намедид.
 */
export const FIELD_SHARED_CSS = `
.bhfl-app {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: ${fieldColors.surfaceMuted};
  color: ${fieldColors.text};
  min-width: ${FIELD_MIN_WIDTH}px;
}

/*
  Ҳаракати чархиш: дар iOS сатҳи чархзананда бояд ошкоро эълон шавад, вагарна
  чархиш «часпак» мешавад. «overscroll-behavior» кашиши сатҳи ЗЕРИНро мебандад
  — бе он кашидани рӯйхат тамоми саҳифаро ҳаракат медод.
*/
.bhfl-main {
  flex: 1 1 auto;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
  padding: 16px 16px calc(16px + env(safe-area-inset-bottom, 0px));
  padding-left: calc(16px + env(safe-area-inset-left, 0px));
  padding-right: calc(16px + env(safe-area-inset-right, 0px));
}

/*
  *** НАВОРИ ПОЁНӢ ВА «safe-area-inset-bottom» ***
  Дар iPhone-и дорои home indicator сатри поёнии экран ба нишондиҳандаи
  системавӣ тааллуқ дорад. Бе «env(safe-area-inset-bottom)» навор маҳз зери он
  меафтод ва банди панҷум ба ҷои гузариш нишондиҳандаи системаро фаъол мекард —
  корбар ду-се бор мезад ва барнома «кор намекунад» менамуд.

  «padding» илова мешавад, на «height»: худи ҳадафи ламс бояд 48px бимонад ва
  фосилаи бехатарӣ ЗЕРИ он ҷой гирад.
*/
.bhfl-nav {
  flex: 0 0 auto;
  position: sticky;
  bottom: 0;
  z-index: 20;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  align-items: stretch;
  background: ${fieldColors.surface};
  border-top: 1px solid ${fieldColors.border};
  padding-bottom: env(safe-area-inset-bottom, 0px);
  padding-left: env(safe-area-inset-left, 0px);
  padding-right: env(safe-area-inset-right, 0px);
}

/*
  Ҳадафи ламс: ${FIELD_TOUCH_TARGET_MIN}px ҳам БАЛАНДӢ ва ҳам ПАҲНОИ ҳадди
  ақал. «touch-action: manipulation» таъхири 300ms-и «интизори ду зарба»-ро
  мебардорад — дар навори гузариш он таъхир барномаро суст менамоёнд.
*/
.bhfl-nav-item {
  min-height: ${FIELD_TOUCH_TARGET_MIN}px;
  min-width: ${FIELD_TOUCH_TARGET_MIN}px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 6px 4px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
  color: ${fieldColors.textMuted};
  text-decoration: none;
  background: none;
  border: 0;
  border-radius: 0;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.bhfl-nav-item[aria-current="page"] { color: ${fieldColors.accent}; }
.bhfl-nav-item:active { background: ${fieldColors.surfaceMuted}; }

/* Нишонаи банди фаъол — такрори ШАКЛӢ, то ранг ягона аломат набошад (§28). */
.bhfl-nav-mark {
  display: block;
  width: 20px;
  height: 3px;
  border-radius: 999px;
  background: transparent;
}
.bhfl-nav-item[aria-current="page"] .bhfl-nav-mark { background: ${fieldColors.accent}; }

/*
  Ҳар тугма ва ҳар истиноди амал ҳамон ҳадди ламсро мегирад. Ин ҷо «button»-и
  умумӣ иваз НАМЕШАВАД: «globals.css» ба тамоми барнома тааллуқ дорад ва
  тугмаҳои dashboard набояд дар экрани калон 48px шаванд.
*/
.bhfl-touch {
  min-height: ${FIELD_TOUCH_TARGET_MIN}px;
  min-width: ${FIELD_TOUCH_TARGET_MIN}px;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}

.bhfl-btn {
  min-height: ${FIELD_TOUCH_TARGET_MIN}px;
  width: 100%;
  padding: 12px 16px;
  border-radius: 12px;
  border: 1px solid ${fieldColors.borderStrong};
  background: ${fieldColors.surface};
  color: ${fieldColors.text};
  font-size: 15px;
  font-weight: 600;
  text-align: center;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.bhfl-btn-primary {
  background: ${fieldColors.accent};
  border-color: ${fieldColors.accent};
  color: #ffffff;
}
.bhfl-btn:disabled { opacity: 0.55; }

/*
  *** ЧАРО ${FIELD_INPUT_FONT_SIZE}px ВА НА 14px ***
  iOS Safari майдони фаъоли дорои «font-size» камтар аз ${FIELD_INPUT_FONT_SIZE}px-ро
  бо зуми худкор мекушояд ва пас аз бастани клавиатура саҳифаро зумшуда
  мемонад. «globals.css» ба ҳамаи «input» 14px медиҳад — ин ҷо он ошкоро бекор
  мешавад.
*/
.bhfl-input {
  width: 100%;
  min-height: ${FIELD_TOUCH_TARGET_MIN}px;
  font-size: ${FIELD_INPUT_FONT_SIZE}px;
  padding: 12px 14px;
  border: 1px solid ${fieldColors.borderStrong};
  border-radius: 12px;
  background: ${fieldColors.surface};
  color: ${fieldColors.text};
}
/*
  *** ЧАРО ИН ҚОИДАИ «ТАКРОРӢ» ЛОЗИМ АСТ — ИН ҶО 48px ХОМӮШОНА ГУМ МЕШУД ***

  «.bhfl-input» дар боло аллакай «min-height: ${FIELD_TOUCH_TARGET_MIN}px»
  дорад, вале он ба экран НАМЕРАСИД. «app/globals.css» (қоидаи умумии ҳадафи
  ламси dashboard) дар дохили «@media (max-width: 900px), (pointer: coarse)»
  чунин эълон дорад:

      input:not([type="checkbox"]):not([type="radio"]) { min-height: 44px; }

  ХОСИЯТИ он (0,2,1) аз хосияти синфи танҳо «.bhfl-input» (0,1,0) БАЛАНДТАР
  аст, бинобар ин 44-и умумии dashboard 48-и қарордоди майдониро мебурид.
  Тартиби боркунӣ ин ҷо кӯмак намекунад: cascade аввал хосиятро месанҷад.

  ЧЕНИ ЗИНДА (Chromium 390×844, «isMobile: false», стеки корӣ, /field/progress):
      #bhfl-pg-percent -> getComputedStyle.minHeight = 44px, қуттӣ 324×44
  ва ҳамин ҳолат дар «defects» (4 майдон), «progress» (3) ва «daily-report»
  (сана) — ҳамагӣ 8 майдони воқеӣ зери ҳадди худи модул.

  Ҳалли қабулшуда — ҲАМОН намунаи «:not()» плюс синф, яъне (0,3,1): қоида
  ошкоро аз қоидаи умумии dashboard болотар меистад ва ба ҳеҷ саҳифаи
  ғайримайдонӣ дахл надорад (синфи «bhfl-» танҳо дар «features/field/**»
  истифода мешавад). ҚАСДАН НЕ «!important»: он гейти навбатиро низ мекушт ва
  сабабро пинҳон мекард. ҚАСДАН НЕ тағйири «globals.css»: он ба ҳамаи
  саҳифаҳои dashboard дахл дорад ва зичии ҷадвалҳои кориро вайрон мекард.
*/
input.bhfl-input:not([type="checkbox"]):not([type="radio"]),
select.bhfl-input,
textarea.bhfl-input {
  min-height: ${FIELD_TOUCH_TARGET_MIN}px;
}

.bhfl-input:focus-visible,
.bhfl-btn:focus-visible,
.bhfl-nav-item:focus-visible,
.bhfl-touch:focus-visible {
  outline: 2px solid ${fieldColors.accent};
  outline-offset: 2px;
}

/* Навори хабар (офлайн, навсозӣ) — болои мазмун, зери навигатсия. */
.bhfl-banner {
  position: sticky;
  top: 0;
  z-index: 10;
  padding: 10px 14px;
  padding-left: calc(14px + env(safe-area-inset-left, 0px));
  padding-right: calc(14px + env(safe-area-inset-right, 0px));
  font-size: 13px;
  border-bottom: 1px solid transparent;
}

.bhfl-skeleton {
  display: block;
  height: 14px;
  border-radius: 7px;
  background: #e2e8f0;
  animation: bhfl-pulse 1.4s ease-in-out infinite;
}
@keyframes bhfl-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhfl-skeleton { animation: none; } }

/*
  Матни бурида дар ду сатр — номи вазифа дар телефон дароз аст ва сатри сеюм
  корти рӯйхатро аз ҳад баланд мекард.
*/
.bhfl-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/*
  Ландшафт: тарҳ portrait-first аст, вале чархиш МАНЪ нест (қулфи чархиш барои
  корбари аробачадор монеаи дастрасист). Дар баландии кам навор фишурда
  мешавад, то мазмун ҷой гирад.
*/
@media (orientation: landscape) and (max-height: 480px) {
  .bhfl-nav-item { flex-direction: row; gap: 8px; font-size: 12px; }
  .bhfl-nav-mark { width: 3px; height: 20px; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useFieldSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(FIELD_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = FIELD_STYLE_ELEMENT_ID;
    element.textContent = FIELD_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
