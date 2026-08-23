"use client";

// Чорчӯбаи экранҳои ТО-ВУРУД (вуруд, бақайдгирӣ, интихоби ширкат, барқарорсозӣ,
// қабули даъват, тасдиқи почта) — таассуроти аввалини маҳсулот.
//
// *** ЧАРО ЯК ЧОРЧӮБА, НА `Card` ДАР ҲАР САҲИФА ***
// Ҳашт саҳифа ҳар яке `div.center > div[width] > Card` ё `SaasPageHeader`-и
// худро дошт: чор паҳноии гуногун, се навъи сарлавҳа, ду навъи тугмаи забон.
// Ин ҷо тақсимоти ягона аст — панели графитӣ (5/12) бо логотип ва бофти
// «нақшаи кабуд», ва сатҳи сафед (7/12) бо сутуни форма. Дар ≤900px панел ба
// навори борики боло табдил меёбад.
//
// *** ЧАРО `<style>` ДАР ДОХИЛИ КОМПОНЕНТ, НА `useInjectedStyles` ***
// Ин саҳифаҳо SSR/prerender мешаванд. `useInjectedStyles` варақаро пас аз
// hydration мегузорад — яъне корбар аввал тақсимоти вайроншударо мебинад.
// Варақаи inline дар HTML-и сервер меояд ва чунин «чашмак» надорад.
// ҚОИДАИ ҲАТМӢ: React матни `<style>`-ро escape мекунад (`>` -> `&gt;`,
// `"` -> `&quot;`), бинобар ин CSS-и поён БЕ `< > & " '` навишта шудааст —
// бе комбинатори фарзанд, бе `content`, бе қимати атрибут дар нохунак.
// Тести `__tests__/AuthFrame.test.tsx` ин қоидаро қулф мекунад.
//
// Ҳеҷ мантиқ ин ҷо нест: на дархост, на сессия — танҳо намоиш.

import type { CSSProperties, ReactNode } from "react";
import {
  BhLogo,
  IconError,
  IconInfo,
  IconSuccess,
  bhColors,
  bhDark,
  bhFont,
  bhRadius,
  bhShadow,
} from "@buildhub/ui";
import { useLocale } from "../locale";

export const AUTH_FRAME_CSS = `
.bh-auth { min-height: 100vh; min-height: 100dvh; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); background: ${bhColors.surface}; color: ${bhColors.text}; }
.bh-auth-brand { position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; gap: 24px; padding: 28px 32px; background: ${bhDark.surface}; color: ${bhDark.text}; border-right: 1px solid ${bhDark.border}; }
.bh-auth-grid { position: absolute; inset: 0; pointer-events: none; background-image: linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px); background-size: 24px 24px, 24px 24px, 120px 120px, 120px 120px; background-position: -1px -1px; -webkit-mask-image: radial-gradient(ellipse at 20% 0%, rgba(0,0,0,0.95), rgba(0,0,0,0.25) 70%, transparent 100%); mask-image: radial-gradient(ellipse at 20% 0%, rgba(0,0,0,0.95), rgba(0,0,0,0.25) 70%, transparent 100%); }
.bh-auth-brand-head { position: relative; z-index: 1; }
.bh-auth-foot { position: relative; z-index: 1; display: grid; gap: 20px; }
.bh-auth-art { width: min(100%, 360px); margin-left: auto; opacity: 0.9; }
.bh-auth-art svg { display: block; width: 100%; height: auto; }
.bh-auth-level { height: 3px; width: 56px; background: ${bhDark.accent}; border-radius: 1px; }
.bh-auth-main { display: flex; flex-direction: column; min-width: 0; padding: 20px 32px 40px; background: ${bhColors.canvas}; }
.bh-auth-top { display: flex; justify-content: flex-end; align-items: center; min-height: 32px; }
.bh-auth-body { flex: 1 1 auto; display: flex; align-items: center; justify-content: center; padding: 24px 0; }
.bh-auth-body[data-align=start] { align-items: flex-start; }
.bh-auth-col { width: 100%; display: grid; gap: 20px; min-width: 0; background: ${bhColors.surface}; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.xl}px; padding: 32px 32px 30px; box-shadow: ${bhShadow.md}; }
.bh-auth-level-light { height: 3px; width: 44px; background: ${bhColors.accent}; border-radius: 1px; margin-bottom: 10px; }
.bh-auth-col input:not([type=checkbox]):not([type=radio]), .bh-auth-col select { min-height: 44px; padding: 11px 12px; font-size: 15px; border-radius: ${bhRadius.lg}px; }
.bh-auth-head { display: grid; gap: 6px; }
.bh-auth-eyebrow { font-size: 12px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${bhColors.textMuted}; }
.bh-auth-head h1 { margin: 0; font-size: 28px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.25; color: ${bhColors.text}; overflow-wrap: anywhere; }
.bh-auth-subtitle { margin: 0; font-size: 14px; line-height: 1.5; color: ${bhColors.textMuted}; }
.bh-auth-footer { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; padding-top: 4px; font-size: 13px; color: ${bhColors.textMuted}; }
.bh-auth-footer a { display: inline-flex; align-items: center; gap: 6px; }
.bh-auth-form { display: grid; gap: 4px; }
.bh-auth-form .bh-auth-actions { margin-top: 8px; }
.bh-auth-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.bh-auth-actions[data-justify=end] { justify-content: flex-end; }
.bh-auth-actions .bh-auth-submit { flex: 1 1 auto; }
.bh-auth-notice { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border: 1px solid ${bhColors.border}; border-left-width: 3px; border-radius: ${bhRadius.md}px; background: ${bhColors.surfaceMuted}; font-size: 13px; line-height: 1.5; color: ${bhColors.text}; margin: 0; }
.bh-auth-notice.error { color: ${bhColors.text}; font-size: 13px; }
.bh-auth-notice[data-tone=danger] { border-left-color: ${bhColors.danger}; }
.bh-auth-notice[data-tone=danger] .bh-auth-notice-icon { color: ${bhColors.danger}; }
.bh-auth-notice[data-tone=success] { border-left-color: ${bhColors.positive}; }
.bh-auth-notice[data-tone=success] .bh-auth-notice-icon { color: ${bhColors.positive}; }
.bh-auth-notice[data-tone=info] { border-left-color: ${bhColors.primary}; }
.bh-auth-notice[data-tone=info] .bh-auth-notice-icon { color: ${bhColors.textMuted}; }
.bh-auth-notice-icon { flex: 0 0 auto; display: inline-flex; margin-top: 1px; }
.bh-auth-notice-body { min-width: 0; display: grid; gap: 4px; overflow-wrap: anywhere; }
.bh-auth-notice-body .muted { font-size: 12px; }
.bh-auth-steps { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; }
.bh-auth-steps li { display: flex; align-items: center; flex: 1 1 0; min-width: 0; }
.bh-auth-steps li:last-child { flex: 0 0 auto; }
.bh-auth-step { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 500; color: ${bhColors.textMuted}; white-space: nowrap; }
.bh-auth-step-num { width: 24px; height: 24px; border-radius: 999px; border: 1px solid ${bhColors.borderStrong}; display: inline-grid; place-items: center; font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; background: ${bhColors.surface}; color: ${bhColors.textMuted}; flex: 0 0 auto; }
.bh-auth-step[data-done=true] .bh-auth-step-num { background: ${bhColors.primary}; border-color: ${bhColors.primary}; color: ${bhColors.primaryForeground}; }
.bh-auth-step[data-active=true] { color: ${bhColors.text}; font-weight: 600; }
.bh-auth-step[data-active=true] .bh-auth-step-num { background: ${bhColors.accent}; border-color: ${bhColors.accent}; color: ${bhColors.accentForeground}; }
.bh-auth-step-line { flex: 1 1 12px; min-width: 8px; height: 1px; margin: 0 8px; background: ${bhColors.border}; }
.bh-auth-step-line[data-done=true] { background: ${bhColors.primary}; }
.bh-auth-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
.bh-auth-dl { margin: 0; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; overflow: hidden; background: ${bhColors.surface}; }
.bh-auth-dl-row { display: flex; justify-content: space-between; gap: 12px; margin: 0; padding: 9px 14px; border-bottom: 1px solid ${bhColors.border}; font-size: 13px; }
.bh-auth-dl-row:last-child { border-bottom: 0; }
.bh-auth-dl-row dt, .bh-auth-dl-row .bh-auth-dl-key { margin: 0; color: ${bhColors.textMuted}; }
.bh-auth-dl-row dd, .bh-auth-dl-row .bh-auth-dl-val { margin: 0; font-weight: 600; text-align: right; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.bh-auth-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.bh-auth-list li { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; transition: border-color 120ms, background-color 120ms; }
.bh-auth-list li:hover { border-color: ${bhColors.borderStrong}; background: ${bhColors.surfaceMuted}; }
.bh-auth-avatar { width: 36px; height: 36px; border-radius: ${bhRadius.md}px; display: inline-grid; place-items: center; background: ${bhColors.surfaceSunken}; color: ${bhColors.textStrong}; font-size: 13px; font-weight: 700; letter-spacing: 0.02em; flex: 0 0 auto; }
.bh-auth-list-text { min-width: 0; flex: 1 1 auto; display: grid; gap: 2px; }
.bh-auth-list-text strong { font-size: 14px; overflow-wrap: anywhere; }
.bh-auth-list-text span { font-size: 12px; color: ${bhColors.textMuted}; overflow-wrap: anywhere; }
.bh-auth-section { display: grid; gap: 16px; }
.bh-auth-skeleton { display: block; height: 12px; border-radius: ${bhRadius.md}px; background: linear-gradient(90deg, ${bhColors.surfaceSunken} 0%, ${bhColors.surfaceMuted} 50%, ${bhColors.surfaceSunken} 100%); background-size: 200% 100%; animation: bh-auth-pulse 1.4s ease-in-out infinite; }
@keyframes bh-auth-pulse { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }
@media (max-width: 900px) {
  .bh-auth { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .bh-auth-col { border: 0; border-radius: 0; padding: 8px 0 0; box-shadow: none; background: transparent; }
  .bh-auth-main { background: ${bhColors.surface}; }
  .bh-auth-brand { flex-direction: row; align-items: center; justify-content: flex-start; min-height: 56px; padding: 0 16px; border-right: 0; border-bottom: 1px solid ${bhDark.border}; }
  .bh-auth-foot { display: none; }
  .bh-auth-main { padding: 12px 16px 32px; }
  .bh-auth-body { padding: 12px 0; align-items: flex-start; }
}
@media (max-width: 640px) {
  .bh-auth-step-label { display: none; }
  .bh-auth-step-line { margin: 0 6px; }
}
@media (prefers-reduced-motion: reduce) {
  .bh-auth-list li { transition: none; }
  .bh-auth-skeleton { animation: none; }
}
`;

export interface AuthFrameProps {
  /** Унвони форма — ЯГОНА `<h1>`-и саҳифа. */
  title: string;
  subtitle?: string;
  /** Сатри хурди болои унвон (масалан «Қадам 1 аз 6»). */
  eyebrow?: ReactNode;
  /** Паҳноии ҳадди аксари сутуни форма (px). 440 — вуруд; 720 — роҳбалад. */
  maxWidth?: number;
  /** Формаи кӯтоҳ дар марказ меистад; роҳбалади дароз аз боло сар мешавад. */
  align?: "center" | "start";
  /** Интихобкунандаи забон — кунҷи болои рости сатҳи сафед. */
  locale?: ReactNode;
  /** Истинодҳои поёни форма (13px). */
  footer?: ReactNode;
  titleId?: string;
  children: ReactNode;
}

/** Нақшаи ороишии «қитъаи сохтмон» — ду бино ва кран, танҳо хат. */
function BlueprintArt() {
  const line = bhDark.border;
  const faint = "rgba(255,255,255,0.14)";
  const accent = bhDark.accent;
  return (
    <div className="bh-auth-art" aria-hidden="true">
      <svg viewBox="0 0 360 240" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* замин */}
        <line x1="8" y1="222" x2="352" y2="222" stroke={accent} strokeWidth="2" />
        <line x1="8" y1="230" x2="352" y2="230" stroke={faint} strokeWidth="1" strokeDasharray="4 6" />
        {/* бинои А — панҷ ошёна */}
        <rect x="36" y="72" width="132" height="150" stroke={line} strokeWidth="1.5" />
        <line x1="36" y1="102" x2="168" y2="102" stroke={faint} />
        <line x1="36" y1="132" x2="168" y2="132" stroke={faint} />
        <line x1="36" y1="162" x2="168" y2="162" stroke={faint} />
        <line x1="36" y1="192" x2="168" y2="192" stroke={faint} />
        <line x1="80" y1="72" x2="80" y2="222" stroke={faint} />
        <line x1="124" y1="72" x2="124" y2="222" stroke={faint} />
        {/* бинои Б — баландтар, ҳанӯз чорчӯба */}
        <rect x="200" y="30" width="96" height="192" stroke={line} strokeWidth="1.5" />
        <line x1="200" y1="62" x2="296" y2="62" stroke={faint} />
        <line x1="200" y1="94" x2="296" y2="94" stroke={faint} />
        <line x1="200" y1="126" x2="296" y2="126" stroke={faint} />
        <line x1="200" y1="158" x2="296" y2="158" stroke={faint} />
        <line x1="200" y1="190" x2="296" y2="190" stroke={faint} />
        <line x1="248" y1="30" x2="248" y2="222" stroke={faint} />
        <line x1="200" y1="30" x2="296" y2="62" stroke={faint} strokeDasharray="3 5" />
        {/* кран */}
        <line x1="322" y1="222" x2="322" y2="14" stroke={accent} strokeWidth="1.5" />
        <line x1="232" y1="14" x2="352" y2="14" stroke={accent} strokeWidth="1.5" />
        <line x1="322" y1="14" x2="300" y2="40" stroke={accent} strokeWidth="1" />
        <line x1="256" y1="14" x2="256" y2="48" stroke={accent} strokeWidth="1" strokeDasharray="2 4" />
        <rect x="250" y="48" width="12" height="8" stroke={accent} strokeWidth="1" />
        {/* нишонаҳои андоза */}
        <line x1="36" y1="56" x2="168" y2="56" stroke={faint} strokeWidth="1" />
        <line x1="36" y1="52" x2="36" y2="60" stroke={faint} strokeWidth="1" />
        <line x1="168" y1="52" x2="168" y2="60" stroke={faint} strokeWidth="1" />
      </svg>
    </div>
  );
}

/**
 * Тақсимоти ду сутун: панели графитӣ бо логотип (чап) ва сутуни форма (рост).
 * Ҳамаи саҳифаҳои то-вуруд маҳз аз ҳамин ҷо сарлавҳа, интихобкунандаи забон ва
 * истинодҳои поёнро мегиранд — худи саҳифа танҳо формаро медиҳад.
 */
export function AuthFrame({
  title,
  subtitle,
  eyebrow,
  maxWidth = 440,
  align = "center",
  locale,
  footer,
  titleId,
  children,
}: AuthFrameProps) {
  const { t } = useLocale();
  return (
    <div className="bh-auth">
      <style>{AUTH_FRAME_CSS}</style>
      <aside className="bh-auth-brand">
        <div className="bh-auth-grid" aria-hidden="true" />
        <div className="bh-auth-brand-head">
          <BhLogo text={t("app.title")} onDark size={17} />
        </div>
        <div className="bh-auth-foot">
          <BlueprintArt />
          <div className="bh-auth-level" aria-hidden="true" />
        </div>
      </aside>
      <main className="bh-auth-main">
        <div className="bh-auth-top">{locale}</div>
        <div className="bh-auth-body" data-align={align}>
          <div className="bh-auth-col" style={{ maxWidth }}>
            <header className="bh-auth-head">
              <span className="bh-auth-level-light" aria-hidden="true" />
              {eyebrow ? <div className="bh-auth-eyebrow">{eyebrow}</div> : null}
              <h1 id={titleId}>{title}</h1>
              {subtitle ? <p className="bh-auth-subtitle">{subtitle}</p> : null}
            </header>
            {children}
            {footer ? <div className="bh-auth-footer">{footer}</div> : null}
          </div>
        </div>
      </main>
    </div>
  );
}

export type AuthNoticeTone = "danger" | "success" | "info";

export interface AuthNoticeProps {
  tone?: AuthNoticeTone;
  children: ReactNode;
  /** Атрибутҳои қарордодӣ (`role="alert"`, `data-testid`, `className="error"`) ба худи реша мераванд. */
  role?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
  "data-testid"?: string;
  "aria-live"?: "polite" | "assertive" | "off";
}

const NOTICE_ICON: Record<AuthNoticeTone, (props: { size?: number }) => JSX.Element> = {
  danger: IconError,
  success: IconSuccess,
  info: IconInfo,
};

/**
 * Паёми ҳолат — тасмаи 3px дар чап, икони оҳанг ва матн. Оҳанг ҳеҷ гоҳ ягона
 * ҳомили маъно нест: икон `aria-hidden` аст ва матн ҳамеша ҳаст (§28).
 * `role`/`data-testid`/`className` бетағйир ба реша мераванд, то қарордоди
 * тестҳо ва гейти `a11y-error-alert` ҳамон монад.
 */
export function AuthNotice({ tone = "danger", children, className, ...rest }: AuthNoticeProps) {
  const Icon = NOTICE_ICON[tone];
  return (
    <div {...rest} data-tone={tone} className={["bh-auth-notice", className].filter(Boolean).join(" ")}>
      <span className="bh-auth-notice-icon">
        <Icon size={16} />
      </span>
      <div className="bh-auth-notice-body">{children}</div>
    </div>
  );
}
