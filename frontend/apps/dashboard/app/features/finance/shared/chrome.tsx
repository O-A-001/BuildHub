"use client";

// «Хроми» саҳифаҳои молия: сарлавҳа, контейнери филтрҳо ва корти ченак.
// Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархосту иҷозат.

import Link from "next/link";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, IconFilter, bhFont, numericStyle } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  FINANCE_TONES,
  badgeStyle,
  financeColors,
  useFinanceSharedStyles,
  type FinanceTone,
} from "./styles";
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
  useFinanceSharedStyles();

  return (
    <header className="bh-page-header" style={style}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("finance.common.breadcrumbs")}>
          <ol className="bh-breadcrumb">
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li
                  key={`${item.label}-${index}`}
                  style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}
                >
                  {item.href && !last ? (
                    <Link href={item.href} className="bhf-focusable">
                      {item.label}
                    </Link>
                  ) : (
                    <span aria-current={last ? "page" : undefined}>{item.label}</span>
                  )}
                  {last ? null : (
                    <span aria-hidden="true" style={{ color: financeColors.borderStrong }}>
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
            className="bhf-focusable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: financeColors.textMuted,
              textDecoration: "none",
            }}
          >
            <IconBack size={16} />
            {backLabel ?? t("finance.common.back")}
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
            <p style={{ margin: 0, fontSize: 14, color: financeColors.textMuted, maxWidth: 720 }}>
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
            color: financeColors.textMuted,
          }}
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
  useFinanceSharedStyles();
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
          borderRadius: 8,
          background: financeColors.surfaceMuted,
          padding: "8px 12px",
        }}
      >
        <summary
          className="bhf-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 28,
            color: financeColors.textStrong,
          }}
        >
          <span style={{ color: financeColors.textMuted, display: "inline-flex" }}>
            <IconFilter size={16} />
          </span>
          <span style={{ fontWeight: 600 }}>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: FINANCE_TONES.accent.background,
                color: FINANCE_TONES.accent.color,
                borderColor: FINANCE_TONES.accent.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div
          className="stack"
          style={{
            gap: 12,
            paddingTop: 12,
            marginTop: 8,
            borderTop: `1px solid ${financeColors.border}`,
          }}
        >
          <div className="bhf-grid-3">{children}</div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="secondary"
                  data-size="sm"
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
  /** Оҳанги тасмаи чап (масалан `danger` барои VAC-и манфӣ); пешфарз — аксент. */
  tone?: FinanceTone;
  style?: CSSProperties;
}

/**
 * Як рақами ҷамъбаст.
 *
 * Кортҳо ҳеҷ гоҳ ҷамъ намешаванд: `committed`/`accrual`/`actual`/`cash` чор
 * ченаки ҶУДОянд ва «ҷамъи умумӣ» ҳамон хариди 10 000-ро чор бор мешумурд.
 */
export function FinanceMetric({ label, value, hint, badge, tone, style }: FinanceMetricProps) {
  useFinanceSharedStyles();
  const stripe = tone ? FINANCE_TONES[tone].dot : financeColors.accent;

  return (
    <div
      className="bh-panel bh-kpi"
      data-tone={tone}
      style={{ borderLeft: `3px solid ${stripe}`, padding: "14px 16px", ...style }}
      title={hint}
    >
      <span
        style={{
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: financeColors.textMuted,
          overflowWrap: "anywhere",
        }}
      >
        {label}
      </span>
      <span
        style={{
          ...numericStyle,
          fontSize: bhFont.size.pageTitle,
          lineHeight: 1.15,
          fontWeight: 700,
          letterSpacing: "-0.02em",
          color: financeColors.text,
        }}
      >
        {value}
      </span>
      {badge}
      {hint ? (
        <span style={{ fontSize: 12, color: financeColors.textMuted }}>{hint}</span>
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
