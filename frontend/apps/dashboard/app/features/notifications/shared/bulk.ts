"use client";

// Мантиқи СОФ ва услуби саҳифаи ЭЪЛОНИ ОММАВӢ (Phase 16).
//
// Ин файл ҳеҷ дархост намефиристад ва ҳеҷ компонент намесозад — ҳамон қоидаи
// `constants.ts`: тест метавонад ҳар қоидаро бе дарахти React даъват кунад.
//
// *** ЧАРО ПРЕФИКСИ CSS `bhbu-` АСТ, НА `bhm-` ***
// `bhm-` (BuildHub Messaging) ба ҷадвал ва кортҳои МАРКАЗИ ОГОҲИНОМА тааллуқ
// дорад ва он ҷо grid-и `bhm-channels` аллакай бо `minmax(260px, 1fr)` баста
// шудааст. Саҳифаи партия сетри рақамҳои ТАМОМАН дигар мехоҳад ва васеъ
// кардани синфи мавҷуда ҳарду саҳифаро ба ҳам мебаст: тағйири ороиши эълон
// ногаҳон саҳифаи танзимотро мешикаст. `bhbu-` (BuildHub BUlk) бо ҳеҷ префикси
// гирифташуда бархӯрд намекунад.
//
// *** ЧАРО ИН ҶО ҲЕҶ ҚОИДАИ ИҶОЗАТ ВА ҲЕҶ РӮЙХАТИ ФИЛТР НЕСТ ***
// Қарори «оё ин корбар фиристода метавонад» дар СЕРВЕР аст (`HasPermission`)
// ва қиматҳои иҷозатдодашудаи `roles`/`link_statuses` низ (ниг.
// `_validated_choice_list`). Ин ҷо танҳо ҳисоби ҳолати саҳифа ва матн аст.

import { bhColors, bhRadius, useInjectedStyles } from "@buildhub/ui";
import type { MessageBulkScope } from "@buildhub/types";
import { MESSAGE_BULK_SCOPE_FIELDS } from "@buildhub/types";
import type { NotificationTone } from "./styles";

// =============================================================================
// 1. Қадамҳои саҳифа
// =============================================================================

/**
 * Қадами ҶОРИИ устод (wizard).
 *
 * Чор ҳолати ҶУДО, зеро ҳар яке ҷавоби дигари UI мехоҳад:
 *   * `scope`   — ҳанӯз доира интихоб нашудааст; тугмаи пешнамоиш баста аст;
 *   * `preview` — доира ҳаст, план нест ё КӮҲНА шудааст;
 *   * `confirm` — плани ТОЗА ҳаст ва танҳо тасдиқ мемонад;
 *   * `result`  — партия иҷро шуд (ё аллакай иҷро шуда буд).
 */
export type AnnouncementStep = "scope" | "preview" | "confirm" | "result";

export interface AnnouncementStepInput {
  hasScope: boolean;
  /** Оё плани пешнамоиш ҳаст? */
  hasPlan: boolean;
  /**
   * Оё план ба ҳолати ҶОРИИ форма тааллуқ дорад?
   *
   * Ин ҳастаи хатари саҳифа аст: корбар пешнамоишро барои лоиҳаи А мекунад,
   * баъд доираро ба Б иваз мекунад ва тугмаи «Фиристодан» ҳамоно кушода
   * мемонад — партия ба лоиҳаи А мерафт, дар ҳоле ки экран Б-ро нишон медод.
   * `plan_id` доираро дар ХУДАШ дорад ва сервер онро ҳеҷ гоҳ аз нав намепурсад.
   */
  planIsCurrent: boolean;
  hasResult: boolean;
}

export function announcementStep(input: AnnouncementStepInput): AnnouncementStep {
  if (input.hasResult) return "result";
  if (!input.hasScope) return "scope";
  if (!input.hasPlan || !input.planIsCurrent) return "preview";
  return "confirm";
}

/**
 * Имзои ҳолати форма — план танҳо ба ҲАМИН имзо тааллуқ дорад.
 *
 * ФУНКСИЯИ СОФ ва қасдан СОДДА: тартиби майдонҳо собит аст ва рӯйхатҳо тартиб
 * дода мешаванд, вагарна интихоби ҳамон ду нақш бо тартиби дигар «тағйирот»
 * ҳисоб мешуд ва корбар пешнамоиши беҳударо такрор мекард.
 */
export function announcementSignature(
  scope: MessageBulkScope,
  roles: readonly string[] | undefined,
  linkStatuses: readonly string[] | undefined
): string {
  const parts = MESSAGE_BULK_SCOPE_FIELDS.map((field) => `${field}=${scope[field] ?? ""}`);
  parts.push(`roles=${roles === undefined ? "*" : [...roles].sort().join(",")}`);
  parts.push(`statuses=${linkStatuses === undefined ? "*" : [...linkStatuses].sort().join(",")}`);
  return parts.join("|");
}

// =============================================================================
// 2. Натиҷаи як гиранда
// =============================================================================

/**
 * Оҳанги ҳар қарор.
 *
 * `deferred` `info` аст, на `warning`: паём РАД нашудааст ва огоҳии зард ба
 * корбар мегуфт, ки чизе хато рафтааст. Ду сабаби бастан ду ранги ҷудо
 * доранд, зеро роҳи ҳалли онҳо фарқ мекунад: розигиро танҳо ХУДИ гиранда
 * бармегардонад, танзимоти каналро низ — вале дуюм камтар ҷиддист.
 */
export const BULK_OUTCOME_TONES: Readonly<Record<string, NotificationTone>> = {
  allowed: "success",
  deferred: "info",
  blocked_consent: "danger",
  blocked_preference: "warning",
};

/**
 * Калиди матни қарор; коди НОШИНОС ба «номаълум» меафтад.
 *
 * Backend метавонад коди панҷумро илова кунад ва он рӯз саҳифа набояд ба
 * корбар сатри хоми `blocked_something`-ро нишон диҳад (§127).
 */
export function bulkOutcomeLabelKey(code: string): string {
  const known = ["allowed", "blocked_consent", "blocked_preference", "deferred"];
  return known.includes(code)
    ? `notifications.bulk.outcome.${code}`
    : "notifications.bulk.outcome.unknown";
}

// =============================================================================
// 3. Тугмаи ФИРИСТОДАН — қарори ЯГОНА
// =============================================================================

export interface AnnouncementSendGate {
  /** Оё тугма кушода мешавад? */
  enabled: boolean;
  /**
   * Калиди сабаби БАСТА будан; сатри холӣ = баста нест.
   *
   * §28: тугмаи хокистарии бесабаб ба корбар ҳеҷ чиз намегӯяд. Ҳар шохаи «не»
   * ҷумлаи худро дорад ва саҳифа онро дар ҳамон ҷо менависад.
   */
  reasonKey: string;
}

export interface AnnouncementSendInput {
  canSend: boolean;
  step: AnnouncementStep;
  /** `will_send`-и плани ҷорӣ. */
  willSend: number;
  confirmed: boolean;
  busy: boolean;
}

/**
 * Ягона ҷои қарори «оё фиристодан мумкин аст».
 *
 * *** ЧАРО ФУНКСИЯИ СОФ, НА ЗАНҶИРИ `&&` ДАР JSX ***
 * Панҷ шарт вуҷуд дорад ва ҳар яке сабаби ХУДРО дорад. Занҷири `disabled={...}`
 * дар JSX ҳамаи онҳоро ба як «хокистарӣ» табдил медод ва корбар намедонист,
 * кадомашро ислоҳ кунад — маҳз он камбудӣ, ки §28-и лоиҳа манъ мекунад.
 *
 * `willSend === 0` ошкоро баста мешавад: сервер чунин планро қабул мекунад ва
 * сифр сатр месозад, вале «фиристодам ва ҳеҷ чиз нашуд» бадтарин ҷавоб аст.
 */
export function announcementSendGate(input: AnnouncementSendInput): AnnouncementSendGate {
  if (!input.canSend) return { enabled: false, reasonKey: "notifications.bulk.permissionRequired" };
  if (input.step === "scope") return { enabled: false, reasonKey: "notifications.bulk.scope.required" };
  if (input.step === "preview")
    return { enabled: false, reasonKey: "notifications.bulk.confirm.needPlan" };
  if (input.willSend <= 0)
    return { enabled: false, reasonKey: "notifications.bulk.confirm.nothingToSend" };
  if (!input.confirmed) return { enabled: false, reasonKey: "notifications.bulk.confirm.checkbox" };
  if (input.busy) return { enabled: false, reasonKey: "notifications.bulk.confirm.sending" };
  return { enabled: true, reasonKey: "" };
}

// =============================================================================
// 4. Услуб — префикси `bhbu-`
// =============================================================================

export const ANNOUNCEMENT_STYLE_ELEMENT_ID = "notifications-bulk-styles";

/**
 * CSS-и саҳифаи партия — grid-ҳо, кортҳои рақам бо тасмаи чап, қадамҳои устод
 * (рақами қадам аз `counter`, қадами ҷорӣ бо аксент) — ҳама бо токенҳо.
 * Қадами ҷорӣ илова бар ранг `aria-current="step"` ва рақам дорад (§28).
 */
export const ANNOUNCEMENT_CSS = `
.bhbu-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
.bhbu-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
.bhbu-stat { display: grid; gap: 4px; border: 1px solid ${bhColors.border}; border-left: 3px solid ${bhColors.borderStrong}; border-radius: ${bhRadius.lg}px; padding: 12px 14px; background: ${bhColors.surface}; min-width: 0; }
.bhbu-stat[data-emphasis="1"] { border-left-color: ${bhColors.accent}; }
.bhbu-stat-value { display: block; font-size: 28px; font-weight: 700; line-height: 1.1; letter-spacing: -0.02em; color: ${bhColors.text}; font-variant-numeric: tabular-nums; }
.bhbu-stat-label { display: block; font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: ${bhColors.textMuted}; overflow-wrap: anywhere; }
.bhbu-choices { display: flex; flex-wrap: wrap; gap: 10px; }
.bhbu-choice { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; padding: 4px 10px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.md}px; background: ${bhColors.surface}; cursor: pointer; }
.bhbu-steps { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 0; padding: 0; counter-reset: bhbu-step; }
.bhbu-step { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: ${bhColors.textMuted}; padding: 3px 10px 3px 6px; border-radius: ${bhRadius.sm}px; border: 1px solid ${bhColors.border}; background: ${bhColors.surface}; counter-increment: bhbu-step; }
.bhbu-step::before { content: counter(bhbu-step); display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 999px; background: ${bhColors.surfaceSunken}; color: ${bhColors.textStrong}; font-size: 11px; }
.bhbu-step[aria-current="step"] { color: ${bhColors.accentText}; border-color: ${bhColors.accent}; background: ${bhColors.accentSoft}; }
.bhbu-step[aria-current="step"]::before { background: ${bhColors.accent}; color: ${bhColors.accentForeground}; }
.bhbu-focusable:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: 2px; }
@media (max-width: 640px) {
  .bhbu-stats { grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); }
}
`;

/** Варақаи саҳифаро ЯК маротиба ба `document.head` ворид мекунад. */
export function useAnnouncementStyles(): void {
  useInjectedStyles(ANNOUNCEMENT_STYLE_ELEMENT_ID, ANNOUNCEMENT_CSS);
}
