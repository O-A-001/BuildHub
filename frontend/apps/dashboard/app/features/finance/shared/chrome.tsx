"use client";

// «Хроми» саҳифаҳои молия: сарлавҳа, контейнери филтрҳо ва корти ченак.
// Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархосту иҷозат.

import Link from "next/link";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import { FINANCE_TONES, badgeStyle, financeColors, panelStyle } from "./styles";
import { hydratedAttribute, useHydrated } from "./primitives";

// --- сарлавҳаи саҳифа --------------------------------------------------------

export interface FinanceBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface FinancePageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly FinanceBreadcrumbItem[];
  badges?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  backHref?: string;
  backLabel?: string;
  titleId?: string;
  style?: CSSProperties;
}

/** Дар як саҳифа ЯК `<h1>` — маҳз ҳамин ҷо. */
export function FinancePageHeader({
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
}: FinancePageHeaderProps) {
  const { t } = useLocale();

  return (
    <header
      className="stack"
      style={{
        gap: 8,
        paddingBottom: 12,
        borderBottom: `1px solid ${financeColors.border}`,
        ...style,
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("finance.common.breadcrumbs")}>
          <ol
            style={{
              listStyle: "none",
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              margin: 0,
              padding: 0,
              fontSize: 12,
              color: financeColors.textMuted,
            }}
          >
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li key={`${item.label}-${index}`} style={{ display: "flex", gap: 6 }}>
                  {item.href && !last ? (
                    <Link href={item.href} className="bhf-focusable">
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
        <Link href={backHref} className="bhf-focusable" style={{ fontSize: 13 }}>
          ← {backLabel ?? t("finance.common.back")}
        </Link>
      ) : null}

      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}
      >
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
          style={{ gap: 16, fontSize: 12, color: financeColors.textMuted, flexWrap: "wrap" }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// --- контейнери филтрҳо ------------------------------------------------------

export interface FinanceFiltersProps {
  children: ReactNode;
  summary?: string;
  /** Шумораи филтрҳои фаъол (аз `useFinanceList().activeFilterCount`). */
  activeCount?: number;
  onClear?: () => void;
  /** Блоки ҳамеша намоён (одатан ҷустуҷӯ) — берун аз `<details>`. */
  toolbar?: ReactNode;
  actions?: ReactNode;
  defaultOpen?: boolean;
  disabled?: boolean;
  id?: string;
  style?: CSSProperties;
}

/** `<details>` бо аломати `data-hydrated` — ҳамон дарси E2E-и Phase 2. */
export function FinanceFilters({
  children,
  summary,
  activeCount = 0,
  onClear,
  toolbar,
  actions,
  defaultOpen = false,
  disabled = false,
  id,
  style,
}: FinanceFiltersProps) {
  const { t } = useLocale();
  const generatedId = useId();
  const regionId = id ?? `finance-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const hydrated = useHydrated();

  const hasActive = activeCount > 0;
  const summaryText = summary ?? t("finance.common.filters");
  const activeText = `${t("finance.common.activeFilters")}: ${activeCount}`;

  return (
    <section aria-label={t("finance.common.filters")} className="stack" style={{ gap: 10, ...style }}>
      {toolbar ? (
        <div className="row" style={{ gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          {toolbar}
        </div>
      ) : null}

      <details
        id={regionId}
        data-hydrated={hydratedAttribute(hydrated)}
        data-active-filters={activeCount}
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
        style={{
          border: `1px solid ${financeColors.border}`,
          borderRadius: 10,
          background: financeColors.surface,
          padding: "8px 12px",
        }}
      >
        <summary
          className="bhf-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
          style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}
        >
          <span style={{ fontWeight: 600 }}>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: FINANCE_TONES.info.background,
                color: FINANCE_TONES.info.color,
                borderColor: FINANCE_TONES.info.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
          <div className="bhf-grid-3">{children}</div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bhf-focusable"
                  onClick={onClear}
                  disabled={disabled || !hasActive}
                >
                  {t("finance.common.clearFilters")}
                </button>
              ) : null}
              {actions}
            </div>
          ) : null}
        </div>
      </details>
    </section>
  );
}

// --- корти ченак --------------------------------------------------------------

export interface FinanceMetricProps {
  label: string;
  /** Аллакай форматшуда (одатан `<MoneyDisplay/>`). */
  value: ReactNode;
  /** Шарҳи истилоҳ — ба `title` меравад ва зери рақам ҳам дида мешавад. */
  hint?: string;
  badge?: ReactNode;
  style?: CSSProperties;
}

/**
 * Як рақами ҷамъбаст.
 *
 * Кортҳо ҳеҷ гоҳ ҷамъ намешаванд: `committed`/`accrual`/`actual`/`cash` чор
 * ченаки ҶУДОянд ва «ҷамъи умумӣ» ҳамон хариди 10 000-ро чор бор мешумурд.
 */
export function FinanceMetric({ label, value, hint, badge, style }: FinanceMetricProps) {
  return (
    <div
      className="stack"
      style={{ ...panelStyle, padding: 14, gap: 4, minWidth: 0, ...style }}
      title={hint}
    >
      <span style={{ fontSize: 12, fontWeight: 600, color: financeColors.textMuted }}>{label}</span>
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

export interface FinanceMetricGridProps {
  children: ReactNode;
  /** Эзоҳи «ин рақамҳо ҷамъ намешаванд» — зери шабака. */
  footnote?: string;
  style?: CSSProperties;
}

export function FinanceMetricGrid({ children, footnote, style }: FinanceMetricGridProps) {
  return (
    <div className="stack" style={{ gap: 8, ...style }}>
      <div className="bhf-metrics">{children}</div>
      {footnote ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {footnote}
        </p>
      ) : null}
    </div>
  );
}
