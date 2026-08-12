"use client";

// «Хроми» саҳифаҳои платформаи SaaS: сарлавҳа, табҳо, корти план ва корти
// рақам. Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархосту иҷозат.

import Link from "next/link";
import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import { EMPTY_TEXT, SAAS_NAMESPACES, featureNameKey, moneyText } from "./constants";
import { PLAN_TONES, SAAS_TONES, badgeStyle, panelStyle, saasColors, saasToneFromMap } from "./styles";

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

  return (
    <header
      className="stack"
      style={{ gap: 8, paddingBottom: 12, borderBottom: `1px solid ${saasColors.border}`, ...style }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("saas.common.breadcrumbs")}>
          <ol
            style={{
              listStyle: "none",
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              margin: 0,
              padding: 0,
              fontSize: 12,
              color: saasColors.textMuted,
            }}
          >
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li key={`${item.label}-${index}`} style={{ display: "flex", gap: 6 }}>
                  {item.href && !last ? (
                    <Link href={item.href} className="bhsa-focusable">
                      {item.label}
                    </Link>
                  ) : (
                    <span aria-current={last ? "page" : undefined}>{item.label}</span>
                  )}
                  {last ? null : <span aria-hidden="true">/</span>}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}

      {backHref ? (
        <Link href={backHref} className="bhsa-focusable" style={{ fontSize: 13 }}>
          ← {backLabel ?? t("saas.common.action.back")}
        </Link>
      ) : null}

      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <h1 id={titleId} style={{ margin: 0, fontSize: 22, lineHeight: 1.25 }}>
              {title}
            </h1>
            {badges}
          </div>
          {subtitle ? (
            <p className="muted" style={{ margin: 0 }}>
              {subtitle}
            </p>
          ) : null}
        </div>

        {actions ? (
          <div className="row" style={{ gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
            {actions}
          </div>
        ) : null}
      </div>

      {meta ? (
        <div
          className="row"
          style={{ gap: 16, fontSize: 12, color: saasColors.textMuted, flexWrap: "wrap" }}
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
      className="stack"
      data-plan={code}
      data-current={current ? "true" : "false"}
      aria-label={name}
      style={{
        ...panelStyle,
        gap: 10,
        borderColor: current ? tone.dot : saasColors.border,
        ...style,
      }}
    >
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>{name}</h3>
        <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {current ? (
            <span
              style={{
                ...badgeStyle,
                background: SAAS_TONES.success.background,
                color: SAAS_TONES.success.color,
                borderColor: SAAS_TONES.success.border,
              }}
            >
              {t("saas.plan.current")}
            </span>
          ) : null}
          {recommended ? (
            <span
              style={{
                ...badgeStyle,
                background: SAAS_TONES.info.background,
                color: SAAS_TONES.info.color,
                borderColor: SAAS_TONES.info.border,
              }}
            >
              {t("saas.plan.recommended")}
            </span>
          ) : null}
        </span>
      </div>

      <p style={{ margin: 0 }}>
        {/* `data-price` сатри ХОМИ серверро нигоҳ медорад — ҳеҷ табдил. */}
        <span data-testid="saas-plan-price" data-price={price} style={{ fontSize: 20, fontWeight: 700 }}>
          {priceText}
        </span>
        {periodText === "" ? null : (
          <span className="muted" style={{ fontSize: 12, marginLeft: 6 }}>
            {periodText}
          </span>
        )}
      </p>

      {description ? (
        <p className="muted" style={{ margin: 0 }}>
          {description}
        </p>
      ) : null}

      {features.length > 0 ? (
        <ul className="stack" style={{ margin: 0, paddingLeft: 18, gap: 4, fontSize: 13 }}>
          {features.map((feature) => {
            const key = featureNameKey(feature);
            const label = t(key);
            return <li key={feature}>{label === key ? feature : label}</li>;
          })}
        </ul>
      ) : null}

      {onAction ? (
        <div className="row">
          <button
            type="button"
            className="bhsa-focusable"
            disabled={disabled || current}
            onClick={onAction}
            style={{
              background: current ? undefined : saasColors.accent,
              borderColor: current ? undefined : saasColors.accent,
              color: current ? undefined : "#fff",
              fontWeight: 600,
            }}
          >
            {actionLabel ?? (current ? t("saas.plan.current") : t("saas.plan.choose"))}
          </button>
        </div>
      ) : null}

      {footer}
    </section>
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
  style?: CSSProperties;
}

/** Як рақами ҷамъбаст. Ҳеҷ ҷамъ дар клиент — ҳар рақам дархости сервер аст. */
export function SaasStatCard({ label, value, hint, badge, style }: SaasStatCardProps) {
  return (
    <div
      className="stack"
      style={{ ...panelStyle, padding: 14, gap: 4, minWidth: 0, ...style }}
      title={hint}
    >
      <span style={{ fontSize: 12, fontWeight: 600, color: saasColors.textMuted }}>{label}</span>
      <span style={{ fontSize: 18, fontWeight: 700 }}>{value}</span>
      {badge}
      {hint ? (
        <span className="muted" style={{ fontSize: 11 }}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}
