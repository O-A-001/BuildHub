"use client";

// «Хроми» саҳифаҳои платформаи SaaS: сарлавҳа, табҳо, корти план ва корти
// рақам. Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархосту иҷозат.

import Link from "next/link";
import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, IconCheck, bhFont, numericStyle, useBhUiStyles } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { EMPTY_TEXT, SAAS_NAMESPACES, featureNameKey, moneyText } from "./constants";
import {
  PLAN_TONES,
  SAAS_TONES,
  badgeStyle,
  panelStyle,
  saasColors,
  saasToneFromMap,
  useSaasSharedStyles,
  type SaasTone,
} from "./styles";

// --- сарлавҳаи саҳифа --------------------------------------------------------

export interface SaasBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface SaasPageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly SaasBreadcrumbItem[];
  badges?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  backHref?: string;
  backLabel?: string;
  titleId?: string;
  style?: CSSProperties;
}

/** Дар як саҳифа ЯК `<h1>` — маҳз ҳамин ҷо. */
export function SaasPageHeader({
  title,
  subtitle,
  breadcrumbs,
  badges,
  actions,
  meta,
  backHref,
  backLabel,
  titleId,
  style,
}: SaasPageHeaderProps) {
  const { t } = useLocale();
  // `.bh-page-header` ва `.bh-breadcrumb` аз варақаи `@buildhub/ui` меоянд.
  useBhUiStyles();
  useSaasSharedStyles();

  return (
    <header className="bh-page-header" style={style}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("saas.common.breadcrumbs")}>
          <ol className="bh-breadcrumb">
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li key={`${item.label}-${index}`} style={{ display: "flex", gap: 6, minWidth: 0 }}>
                  {item.href && !last ? (
                    <Link href={item.href} className="bhsa-focusable">
                      {item.label}
                    </Link>
                  ) : (
                    <span aria-current={last ? "page" : undefined}>{item.label}</span>
                  )}
                  {last ? null : (
                    <span aria-hidden="true" style={{ color: saasColors.borderStrong }}>
                      /
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}

      {backHref ? (
        <div style={{ fontSize: 13 }}>
          <Link
            href={backHref}
            className="bhsa-focusable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: saasColors.textMuted,
            }}
          >
            <IconBack size={16} />
            {backLabel ?? t("saas.common.action.back")}
          </Link>
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "grid", gap: 6, minWidth: 0, flex: "1 1 320px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <h1 id={titleId}>{title}</h1>
            {badges}
          </div>
          {subtitle ? (
            <p style={{ margin: 0, fontSize: 14, color: saasColors.textMuted, maxWidth: 720 }}>
              {subtitle}
            </p>
          ) : null}
        </div>

        {actions ? (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
              alignItems: "center",
              justifyContent: "flex-end",
              flex: "0 0 auto",
            }}
          >
            {actions}
          </div>
        ) : null}
      </div>

      {meta ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 14,
            fontSize: 12,
            color: saasColors.textMuted,
          }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// --- табҳо -------------------------------------------------------------------

export interface SaasTabItem {
  id: string;
  label: string;
}

export interface SaasTabsProps {
  tabs: readonly SaasTabItem[];
  active: string;
  onSelect: (id: string) => void;
  /** Номи гурӯҳи табҳо барои screen reader. */
  label: string;
  style?: CSSProperties;
}

/**
 * Навори табҳои сабук (ARIA tabs).
 *
 * Панелро худи даъваткунанда render мекунад; ин ҷо танҳо навор ва ҳолати
 * интихобшуда, то ҳар саҳифа ҳамон намунаи навигатсияро такрор накунад.
 */
export function SaasTabs({ tabs, active, onSelect, label, style }: SaasTabsProps) {
  const generatedId = useId();
  useSaasSharedStyles();
  return (
    <div role="tablist" aria-label={label} className="bhsa-tabs" style={style}>
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`saas-tab-${generatedId}-${tab.id}`}
            aria-selected={selected}
            className="bhsa-tab bhsa-focusable"
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// --- корти план ---------------------------------------------------------------

export interface PlanCardProps {
  /** Коди план (`starter`, `professional`, …) — номи он аз луғат меояд. */
  code: string;
  /** Номи ХУДИ сервер (`Plan.name`) — барои плани дилхоҳи маъмур. */
  serverName?: string;
  /**
   * Нарх ҲАМЕША `DecimalString`-и сервер аст.
   *
   * *** ҲЕҶ `parseFloat` ***
   * `parseFloat("1250.10")` -> `1250.1`: раками охирини садяк ГУМ мешавад ва
   * дар нархнома ин хатои воқеии пулист. Сатр ҳамон тавре мемонад, ки сервер
   * дод — ҳам дар `data-price`, ҳам дар матн (форматкунандаи `formatMoney`
   * бо BigInt кор мекунад).
   */
  price: string;
  currency: string;
  /** Давраи ҳисоб — `monthly` ё `annual`. */
  period: string;
  description?: string;
  /** Кодҳои имконият (`Plan.entitlements`) — номи ҳар яке аз луғат. */
  features?: readonly string[];
  /** Оё маҳз ҳамин плани ҶОРИИ ширкат аст? */
  current?: boolean;
  recommended?: boolean;
  /** Плани архившуда ё ноаён — амал баста мешавад. */
  disabled?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  footer?: ReactNode;
  style?: CSSProperties;
}

/**
 * Як корти каталоги планҳо.
 *
 * §28: «плани ҷорӣ» ҳеҷ гоҳ танҳо бо ҳошияи ранга нишон дода намешавад — он
 * нишонаи МАТНӢ дорад ва тугмаи амал баста мешавад.
 */
export function PlanCard({
  code,
  serverName = "",
  price,
  currency,
  period,
  description,
  features = [],
  current = false,
  recommended = false,
  disabled = false,
  actionLabel,
  onAction,
  footer,
  style,
}: PlanCardProps) {
  const { locale, t } = useLocale();
  useBhUiStyles();
  useSaasSharedStyles();

  const nameKey = `${SAAS_NAMESPACES.plan}.${code}`;
  const translatedName = t(nameKey);
  // Плани стандартӣ номи луғатро мегирад; плани дилхоҳ — номи сервер.
  const name = translatedName === nameKey ? (serverName === "" ? code : serverName) : translatedName;

  const periodKey = `${SAAS_NAMESPACES.billingPeriod}.${period}`;
  const translatedPeriod = t(periodKey);
  const periodText = translatedPeriod === periodKey ? "" : translatedPeriod;

  const tone = SAAS_TONES[saasToneFromMap(PLAN_TONES, code)];
  const priceText = moneyText(locale, price, currency, EMPTY_TEXT);

  return (
    <section
      data-plan={code}
      data-current={current ? "true" : "false"}
      aria-label={name}
      style={{
        ...panelStyle,
        display: "grid",
        gap: 12,
        alignContent: "start",
        minWidth: 0,
        // Плани ҷорӣ ҳалқаи 2px-и аксент мегирад — ва ҳатман нишонаи матнӣ.
        borderColor: current ? saasColors.accent : saasColors.border,
        boxShadow: current ? `inset 0 0 0 1px ${saasColors.accent}` : undefined,
        ...style,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <h3 style={{ margin: 0, fontSize: bhFont.size.cardTitle, display: "flex", gap: 8, alignItems: "center" }}>
          <span
            aria-hidden="true"
            style={{ width: 8, height: 8, borderRadius: 999, background: tone.dot, flex: "0 0 auto" }}
          />
          {name}
        </h3>
        <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {current ? <PlanBadge tone="accent">{t("saas.plan.current")}</PlanBadge> : null}
          {recommended ? <PlanBadge tone="info">{t("saas.plan.recommended")}</PlanBadge> : null}
        </span>
      </div>

      <p style={{ margin: 0, display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
        {/* `data-price` сатри ХОМИ серверро нигоҳ медорад — ҳеҷ табдил. */}
        <span
          data-testid="saas-plan-price"
          data-price={price}
          style={{
            ...numericStyle,
            fontSize: bhFont.size.kpi,
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: "-0.02em",
            color: saasColors.text,
          }}
        >
          {priceText}
        </span>
        {periodText === "" ? null : (
          <span style={{ fontSize: 12, color: saasColors.textMuted }}>{periodText}</span>
        )}
      </p>

      {description ? (
        <p style={{ margin: 0, fontSize: 13, color: saasColors.textMuted }}>{description}</p>
      ) : null}

      {features.length > 0 ? (
        <ul className="bhsa-features">
          {features.map((feature) => {
            const key = featureNameKey(feature);
            const label = t(key);
            return (
              <li key={feature}>
                <IconCheck size={14} style={{ color: SAAS_TONES.success.dot }} />
                <span>{label === key ? feature : label}</span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {onAction ? (
        <div style={{ marginTop: 4 }}>
          <button
            type="button"
            className="bh-btn bhsa-focusable"
            data-variant={current ? "secondary" : "outline"}
            disabled={disabled || current}
            onClick={onAction}
            style={{ width: "100%" }}
          >
            {actionLabel ?? (current ? t("saas.plan.current") : t("saas.plan.choose"))}
          </button>
        </div>
      ) : null}

      {footer}
    </section>
  );
}

function PlanBadge({ tone, children }: { tone: SaasTone; children: ReactNode }) {
  const palette = SAAS_TONES[tone];
  return (
    <span
      data-tone={tone}
      style={{
        ...badgeStyle,
        background: palette.background,
        color: palette.color,
        borderColor: palette.border,
      }}
    >
      {children}
    </span>
  );
}

// --- корти рақам --------------------------------------------------------------

export interface SaasStatCardProps {
  label: string;
  /** Аллакай форматшуда — рақам ҳамеша аз СЕРВЕР меояд. */
  value: ReactNode;
  /** Шарҳи истилоҳ — ба `title` меравад ва зери рақам ҳам дида мешавад. */
  hint?: string;
  badge?: ReactNode;
  /** Ранги тасмаи чап; пешфарз — аксент. */
  tone?: SaasTone;
  style?: CSSProperties;
}

/**
 * Як рақами ҷамъбаст. Ҳеҷ ҷамъ дар клиент — ҳар рақам дархости сервер аст.
 *
 * Тасмаи 3px дар чап, тамғаи uppercase 12px, қимати tabular. Қимат метавонад
 * сатри дароз бошад (давра, почта) — барои ҳамин 24px, на 28px-и KPI-и тоза.
 */
export function SaasStatCard({ label, value, hint, badge, tone, style }: SaasStatCardProps) {
  useBhUiStyles();
  const stripe = tone ? SAAS_TONES[tone].dot : saasColors.accent;
  return (
    <div
      className="bh-panel bh-kpi"
      style={{ borderLeft: `3px solid ${stripe}`, ...style }}
      title={hint}
    >
      <span
        style={{
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: saasColors.textMuted,
          overflowWrap: "anywhere",
        }}
      >
        {label}
      </span>
      <span
        style={{
          ...numericStyle,
          whiteSpace: "normal",
          fontSize: 24,
          lineHeight: 1.15,
          fontWeight: 700,
          letterSpacing: "-0.02em",
          color: saasColors.text,
          overflowWrap: "anywhere",
        }}
      >
        {value}
      </span>
      {badge ? <span style={{ display: "flex" }}>{badge}</span> : null}
      {hint ? <span style={{ fontSize: 12, color: saasColors.textMuted }}>{hint}</span> : null}
    </div>
  );
}
