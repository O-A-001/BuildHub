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
// *** РАНГ АЗ `@buildhub/ui` МЕОЯД, НА АЗ ИН ФАЙЛ ***
// То ин мавҷ ин ҷо палитраи ХУДИ модул буд (кабуди `#2563eb`, хокистарии
// `#64748b`). Акнун ҳамаи рангҳо аз `bhColors`/`BH_TONES` гирифта мешаванд, то
// барномаи майдонӣ бо dashboard як маҳсулот бошад. Номҳои содирот
// (`fieldColors`, `FIELD_TONES`, …) БЕТАҒЙИР мемонанд — 20+ файли воридкунанда
// ба онҳо такя мекунанд.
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
//
// *** ЧАРО CSS ДАР САТРИ TS, НА ДАР ФАЙЛИ `.css` ***
// Сатр ба bundle меравад (`/_next/static/`) ва Service Worker онро cache-first
// нигоҳ медорад — яъне услуб ОФЛАЙН низ ҳаст. Файли ҷудои CSS дар `public/`
// ба рӯйхати кэш дохил намешуд.

import type { CSSProperties } from "react";

import {
  BH_TONES,
  bhColors,
  bhMotion,
  bhRadius,
  bhShadow,
  bhToneFromMap,
  badgeStyle as bhBadgeStyle,
  srOnly as bhSrOnly,
  useInjectedStyles,
  type BhTone,
  type BhToneStyle,
} from "@buildhub/ui";

import { FIELD_INPUT_FONT_SIZE, FIELD_MIN_WIDTH, FIELD_TOUCH_TARGET_MIN } from "./constants";

// --- рангҳои асосӣ (ҳамон палитраи `@buildhub/ui`) -----------------------------
//
// Калидҳои кӯҳна (`surface`, `textMuted`, `accent`, `warning`, …) нигоҳ дошта
// мешаванд; калидҳои нав барои стрипи оҳанг ва заминаи нарм илова шуданд.
//
// `accent` акнун норинҷии сохтмонист, на `FIELD_THEME_COLOR`: ранги мавзӯи
// манифест (`theme_color`) ба навори ҳолати браузер тааллуқ дорад ва аз ранги
// амали асосӣ ҷудост.
export const fieldColors = {
  canvas: bhColors.canvas,
  surface: bhColors.surface,
  surfaceMuted: bhColors.surfaceMuted,
  surfaceSunken: bhColors.surfaceSunken,
  border: bhColors.border,
  borderStrong: bhColors.borderStrong,
  text: bhColors.text,
  textStrong: bhColors.textStrong,
  /** Матни дуюмдараҷа — ҳадди поёнии хониш дар нури офтоб (6.2:1 рӯи сафед). */
  textMuted: bhColors.textMuted,
  accent: bhColors.accent,
  accentHover: bhColors.accentHover,
  accentSoft: bhColors.accentSoft,
  accentText: bhColors.accentText,
  danger: bhColors.danger,
  dangerSoft: bhColors.dangerSoft,
  warning: bhColors.warning,
  warningSoft: bhColors.warningSoft,
  positive: bhColors.positive,
  positiveSoft: bhColors.positiveSoft,
  info: bhColors.info,
  infoSoft: bhColors.infoSoft,
  focus: bhColors.focus,
  overlay: bhColors.overlay,
} as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type FieldTone = BhTone;

export type FieldToneStyle = BhToneStyle;

/**
 * ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
 * дар МАТН дорад. Дар майдон ин боз ҳам муҳимтар аст: экрани телефон дар нури
 * офтоб хонда мешавад ва фарқи сабзу хокистарӣ дар он ҷо тамоман нест мешавад.
 */
export const FIELD_TONES: Readonly<Record<FieldTone, FieldToneStyle>> = BH_TONES;

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function fieldToneFromMap(
  map: Readonly<Record<string, FieldTone>>,
  code: string | null | undefined,
  fallback: FieldTone = "neutral"
): FieldTone {
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------

/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

/** Корти асосии экрани майдонӣ — ҳошияи 1px, радиуси 8, бе соя. */
export const fieldCardStyle: CSSProperties = {
  border: `1px solid ${fieldColors.border}`,
  borderRadius: bhRadius.lg,
  background: fieldColors.surface,
  padding: 16,
};

/**
 * Стрипи оҳанг дар канори чапи корт — ҳолат бо ЯК нигоҳ хонда мешавад.
 * Ранг ягона аломат нест: ҳамон корт плейти матнӣ низ дорад (§28).
 */
export function fieldStripeStyle(tone: FieldTone): CSSProperties {
  return { boxShadow: `inset 4px 0 0 0 ${FIELD_TONES[tone].dot}` };
}

/**
 * Плейти ҳолат — росткунҷа, радиуси 4, 13px: дар телефон 12px-и dashboard
 * дар нури офтоб хонда намешуд.
 */
export const fieldBadgeStyle: CSSProperties = {
  ...bhBadgeStyle,
  padding: "2px 8px",
  fontSize: 13,
  lineHeight: "20px",
};

/** Сарлавҳаи бахш (h2) — 16px/700, як хел дар ҳамаи экранҳо. */
export const fieldSectionTitleStyle: CSSProperties = {
  margin: 0,
  fontSize: 16,
  lineHeight: 1.3,
  fontWeight: 700,
  color: fieldColors.text,
};

/** Рӯйхати кортҳо — бе нуқта, бо фосилаи 12px. */
export const fieldListStyle: CSSProperties = {
  listStyle: "none",
  margin: "12px 0 0",
  padding: 0,
  display: "grid",
  gap: 12,
};

/** Сатри «ном + плейт» дар болои корт. */
export const fieldRowStyle: CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: 10,
};

/** Рақами калон (28px, tabular) — нишондиҳандаи экрани «Имрӯз». */
export const fieldMetricValueStyle: CSSProperties = {
  fontSize: 28,
  lineHeight: 1.1,
  fontWeight: 700,
  letterSpacing: "-0.02em",
  fontVariantNumeric: "tabular-nums",
  color: fieldColors.text,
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
 *
 * *** ТАРТИБИ ЭЪЛОНҲО ҚАРОРДОД АСТ ***
 * `pwa.test.ts` барои `.bhfl-nav-item`, `.bhfl-touch`, `.bhfl-btn` ва
 * `.bhfl-input` талаб мекунад, ки `min-height` дар 200 аломати АВВАЛи блок
 * бошад. Аз ин рӯ он ҳамеша сатри якуми ҳар блок аст.
 */
export const FIELD_SHARED_CSS = `
.bhfl-app {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: ${fieldColors.canvas};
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
  padding: 16px 16px calc(24px + env(safe-area-inset-bottom, 0px));
  padding-left: calc(16px + env(safe-area-inset-left, 0px));
  padding-right: calc(16px + env(safe-area-inset-right, 0px));
}
.bhfl-main > * { min-width: 0; }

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

  Банд = нишонаи шаклӣ (боло) + икон + тамға. Икон ҳамеша «aria-hidden» аст;
  номи банд аз тамға меояд.
*/
.bhfl-nav-item {
  min-height: ${FIELD_TOUCH_TARGET_MIN}px;
  min-width: ${FIELD_TOUCH_TARGET_MIN}px;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 8px 4px 6px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.01em;
  text-align: center;
  color: ${fieldColors.textMuted};
  text-decoration: none;
  background: none;
  border: 0;
  border-radius: 0;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: color ${bhMotion.fast} ${bhMotion.ease};
}
.bhfl-nav-item > svg { flex: 0 0 auto; }
.bhfl-nav-item > span:last-child {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bhfl-nav-item[aria-current="page"] { color: ${fieldColors.accent}; }
.bhfl-nav-item:hover { color: ${fieldColors.text}; text-decoration: none; }
.bhfl-nav-item[aria-current="page"]:hover { color: ${fieldColors.accent}; }
.bhfl-nav-item:active { background: ${fieldColors.surfaceMuted}; }

/*
  Нишонаи банди фаъол — такрори ШАКЛӢ, то ранг ягона аломат набошад (§28).
  Хати 3px дар КАНОРИ БОЛОИИ банд — ҳамон «хати сатҳ», ки сайдбари dashboard
  дар чап дорад.
*/
.bhfl-nav-mark {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  display: block;
  width: 28px;
  height: 3px;
  border-radius: 0 0 2px 2px;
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

/*
  Тугма — пешфарз ДУЮМДАРАҶА: сафед бо ҳошияи қавӣ. Паҳнои пурра: дар телефон
  тугма дар поёни форма меистад ва бо ангушти калон дар дасткаш пахш мешавад.
  Амали АСОСИИ экран «bhfl-btn-primary» мегирад (норинҷӣ, 52px) — ва он дар
  як экран ЯК бор аст.
*/
.bhfl-btn {
  min-height: ${FIELD_TOUCH_TARGET_MIN}px;
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 16px;
  border-radius: ${bhRadius.md}px;
  border: 1px solid ${fieldColors.borderStrong};
  background: ${fieldColors.surface};
  color: ${fieldColors.text};
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: background-color ${bhMotion.fast} ${bhMotion.ease}, border-color ${bhMotion.fast} ${bhMotion.ease}, color ${bhMotion.fast} ${bhMotion.ease};
}
.bhfl-btn > svg { flex: 0 0 auto; }
.bhfl-btn:hover { text-decoration: none; background: ${fieldColors.surfaceMuted}; }
.bhfl-btn:active { background: ${fieldColors.surfaceSunken}; }
.bhfl-btn-primary {
  min-height: 52px;
  background: ${fieldColors.accent};
  border-color: ${fieldColors.accent};
  color: #ffffff;
}
.bhfl-btn-primary:hover { background: ${fieldColors.accentHover}; border-color: ${fieldColors.accentHover}; }
.bhfl-btn-primary:active { background: ${fieldColors.accentHover}; }
/* Амали харобкунанда (баромадан, партофтан) — контури сурх, на сурхи пур. */
.bhfl-btn-danger {
  color: ${fieldColors.danger};
  border-color: ${fieldColors.danger};
}
.bhfl-btn-danger:hover { background: ${fieldColors.dangerSoft}; }
.bhfl-btn-danger:active { background: ${fieldColors.dangerSoft}; }
/* Тугмаи дохили сатр — паҳнои худаш, вале ҳамон 48px. */
.bhfl-btn-inline {
  width: auto;
  padding: 10px 14px;
  font-size: 14px;
}
/*
  Тугмаи «фишурдашуда» (филтр, забон, ҳолат): интихоб бо «aria-pressed»-и худи
  тугма сохта мешавад — ҳамон атрибут, ки screen reader мехонад. Синфи ҷудои
  «is-active» нусхаи дуюми ҳамон ҳақиқат мешуд.
*/
.bhfl-btn[aria-pressed="true"] {
  background: ${fieldColors.accentSoft};
  border-color: ${fieldColors.accent};
  color: ${fieldColors.accentText};
  box-shadow: inset 0 0 0 1px ${fieldColors.accent};
}
.bhfl-btn:disabled { opacity: 0.55; cursor: not-allowed; }

/* Гурӯҳи сегментӣ — тугмаҳои ҳамшафат дар як қуттӣ (забон, «ҳама/нохонда»). */
.bhfl-segment {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  border: 1px solid ${fieldColors.borderStrong};
  border-radius: ${bhRadius.md}px;
  overflow: hidden;
  background: ${fieldColors.surface};
}
.bhfl-segment > .bhfl-btn { border: 0; border-radius: 0; }
.bhfl-segment > .bhfl-btn + .bhfl-btn { border-left: 1px solid ${fieldColors.borderStrong}; }
.bhfl-segment > .bhfl-btn[aria-pressed="true"] { box-shadow: inset 0 -3px 0 0 ${fieldColors.accent}; }

/*
  *** ЧАРО ${FIELD_INPUT_FONT_SIZE}px ВА НА 14px ***
  iOS Safari майдони фаъоли дорои «font-size» камтар аз ${FIELD_INPUT_FONT_SIZE}px-ро
  бо зуми худкор мекушояд ва пас аз бастани клавиатура саҳифаро зумшуда
  мемонад. «globals.css» ба ҳамаи «input» 14px медиҳад — ин ҷо он ошкоро бекор
  мешавад.
*/
.bhfl-input {
  min-height: ${FIELD_TOUCH_TARGET_MIN}px;
  width: 100%;
  font-size: ${FIELD_INPUT_FONT_SIZE}px;
  line-height: 22px;
  padding: 12px 14px;
  border: 1px solid ${fieldColors.borderStrong};
  border-radius: ${bhRadius.md}px;
  background: ${fieldColors.surface};
  color: ${fieldColors.text};
}
select.bhfl-input { padding-right: 36px; }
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
input.bhfl-input:not([type=checkbox]):not([type=radio]),
select.bhfl-input,
textarea.bhfl-input {
  min-height: ${FIELD_TOUCH_TARGET_MIN}px;
}
textarea.bhfl-input { min-height: 96px; }

/* Ҳалқаи фокус — графит, ҳамон қоидаи «globals.css»; дар ламс кам намоён аст. */
.bhfl-input:focus-visible,
.bhfl-btn:focus-visible,
.bhfl-nav-item:focus-visible,
.bhfl-touch:focus-visible {
  outline: 2px solid ${fieldColors.focus};
  outline-offset: 2px;
}

/* Тамғаи майдони форма — 13px/600 графит. */
.bhfl-label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  line-height: 18px;
  color: ${fieldColors.textStrong};
  margin-bottom: 6px;
}

/* Навори хабар (офлайн, навсозӣ) — болои мазмун, зери навигатсия. */
.bhfl-banner {
  position: sticky;
  top: 0;
  z-index: 10;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
  align-items: start;
  padding: 10px 14px;
  padding-left: calc(14px + env(safe-area-inset-left, 0px));
  padding-right: calc(14px + env(safe-area-inset-right, 0px));
  font-size: 13px;
  line-height: 1.4;
  border-bottom: 1px solid transparent;
}
.bhfl-banner > svg { margin-top: 1px; }

/*
  Корт-истинод (вазифа, санҷиш, нуқс): тамоми корт ҳадафи ламс аст, на танҳо
  унвон. Дар ламс замина каме тира мешавад — бозгашти фаврӣ ба ангушт.
*/
.bhfl-card-link {
  display: grid;
  color: ${fieldColors.text};
  text-decoration: none;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.bhfl-card-link:hover { text-decoration: none; border-color: ${fieldColors.borderStrong}; }
.bhfl-card-link:active { background: ${fieldColors.surfaceMuted}; }

/* Варақаи поёнӣ (bottom sheet) — диалоги ламсӣ. */
.bhfl-sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  background: ${fieldColors.overlay};
}
.bhfl-sheet {
  width: 100%;
  max-height: 88vh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  background: ${fieldColors.surface};
  border-top-left-radius: 16px;
  border-top-right-radius: 16px;
  box-shadow: ${bhShadow.lg};
  padding: 8px 16px calc(20px + env(safe-area-inset-bottom, 0px));
}
/* Хати кашидан — ороишӣ; варақа бо тугмаҳо баста мешавад, на бо кашидан. */
.bhfl-sheet-handle {
  display: block;
  width: 40px;
  height: 4px;
  margin: 0 auto 14px;
  border-radius: 2px;
  background: ${fieldColors.borderStrong};
}

/* Хати тақсим дар байни сатрҳои дохили корт. */
.bhfl-divider { border-top: 1px solid ${fieldColors.border}; padding-top: 12px; }

/* Аломати 44px барои ҳолати холӣ/хато/офлайн — мураббаи фурӯрафта. */
.bhfl-mark {
  width: 44px;
  height: 44px;
  border-radius: ${bhRadius.lg}px;
  display: inline-grid;
  place-items: center;
  background: ${fieldColors.surfaceSunken};
  color: ${fieldColors.textMuted};
}
.bhfl-mark-lg { width: 72px; height: 72px; border-radius: 16px; }

.bhfl-skeleton {
  display: block;
  height: 14px;
  border-radius: ${bhRadius.md}px;
  background: linear-gradient(90deg, ${fieldColors.surfaceSunken} 0%, ${fieldColors.surfaceMuted} 50%, ${fieldColors.surfaceSunken} 100%);
  background-size: 200% 100%;
  animation: bhfl-pulse 1.4s ease-in-out infinite;
}
@keyframes bhfl-pulse { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }
@media (prefers-reduced-motion: reduce) {
  .bhfl-skeleton { animation: none; }
  .bhfl-btn, .bhfl-nav-item { transition: none; }
}

/*
  Матни бурида дар ду сатр — номи вазифа дар телефон дароз аст ва сатри сеюм
  корти рӯйхатро аз ҳад баланд мекард.
*/
.bhfl-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

/*
  Ландшафт: тарҳ portrait-first аст, вале чархиш МАНЪ нест (қулфи чархиш барои
  корбари аробачадор монеаи дастрасист). Дар баландии кам навор фишурда
  мешавад, то мазмун ҷой гирад.
*/
@media (orientation: landscape) and (max-height: 480px) {
  .bhfl-nav-item { flex-direction: row; gap: 8px; font-size: 12px; padding: 6px 8px; }
  .bhfl-nav-mark { width: 3px; height: 24px; top: 50%; left: 0; transform: translateY(-50%); border-radius: 0 2px 2px 0; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад (идемпотент). */
export function useFieldSharedStyles(): void {
  useInjectedStyles(FIELD_STYLE_ELEMENT_ID, FIELD_SHARED_CSS);
}
