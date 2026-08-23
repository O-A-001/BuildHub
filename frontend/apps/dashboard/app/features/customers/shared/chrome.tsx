"use client";

// «Хроми» саҳифаҳои муштариён: сарлавҳа, контейнери филтрҳо, корти ченак,
// панели маълумот ва табҳо. Ҳамаашон презентатсионианд — маълумот аз prop,
// ҳеҷ дархосту иҷозат.

import Link from "next/link";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, IconFilter, numericStyle } from "@buildhub/ui";
import { useCustomersText } from "./labels";
import { hydratedAttribute, useHydrated } from "./primitives";
import {
  CUSTOMERS_TONES,
  badgeStyle,
  customersColors,
  panelStyle,
  useCustomersSharedStyles,
} from "./styles";

// --- сарлавҳаи саҳифа --------------------------------------------------------

export interface CustomersBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface CustomersPageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly CustomersBreadcrumbItem[];
  badges?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  backHref?: string;
  backLabel?: string;
  titleId?: string;
  style?: CSSProperties;
}

/** Дар як саҳифа ЯК `<h1>` — маҳз ҳамин ҷо. */
export function CustomersPageHeader({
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
}: CustomersPageHeaderProps) {
  const { ct } = useCustomersText();
  useCustomersSharedStyles();

  return (
    <header className="bh-page-header" style={style}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={ct("customers.common.breadcrumbs")}>
          <ol className="bh-breadcrumb">
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li
                  key={`${item.label}-${index}`}
                  style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}
                >
                  {item.href && !last ? (
                    <Link href={item.href} className="bhcu-focusable">
                      {item.label}
                    </Link>
                  ) : (
                    <span aria-current={last ? "page" : undefined}>{item.label}</span>
                  )}
                  {last ? null : (
                    <span aria-hidden="true" style={{ color: customersColors.borderStrong }}>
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
            className="bhcu-focusable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: customersColors.textMuted,
            }}
          >
            <IconBack size={16} />
            {backLabel ?? ct("customers.common.back")}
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
            <p style={{ margin: 0, fontSize: 14, color: customersColors.textMuted, maxWidth: 720 }}>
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
            color: customersColors.textMuted,
          }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// --- контейнери филтрҳо ------------------------------------------------------

export interface CustomersFiltersProps {
  children: ReactNode;
  summary?: string;
  /** Шумораи филтрҳои фаъол (аз `useCustomersList().activeFilterCount`). */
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
export function CustomersFilters({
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
}: CustomersFiltersProps) {
  const { ct } = useCustomersText();
  const generatedId = useId();
  const regionId = id ?? `customers-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const hydrated = useHydrated();

  const hasActive = activeCount > 0;
  const summaryText = summary ?? ct("customers.common.filters");
  const activeText = `${ct("customers.common.activeFilters")}: ${activeCount}`;

  return (
    <section
      aria-label={ct("customers.common.filters")}
      className="stack"
      style={{ gap: 10, ...style }}
    >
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
          border: `1px solid ${customersColors.border}`,
          borderRadius: 8,
          background: customersColors.surfaceMuted,
          padding: "8px 12px",
        }}
      >
        <summary
          className="bhcu-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 28,
            fontSize: 13,
            fontWeight: 600,
            color: customersColors.textStrong,
          }}
        >
          <IconFilter size={16} style={{ color: customersColors.textMuted }} />
          <span>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: CUSTOMERS_TONES.accent.background,
                color: CUSTOMERS_TONES.accent.color,
                borderColor: CUSTOMERS_TONES.accent.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
          <div className="bhcu-grid-3">{children}</div>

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
                  {ct("customers.common.clearFilters")}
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

// --- панели маълумот ----------------------------------------------------------

export interface CustomersPanelProps {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}

/** Блоки маълумот бо сарлавҳаи `<h2>` — сохтори мантиқии саҳифа. */
export function CustomersPanel({ title, actions, children, style }: CustomersPanelProps) {
  return (
    <section className="stack" style={{ ...panelStyle, gap: 14, minWidth: 0, ...style }}>
      {title || actions ? (
        <div
          className="row"
          style={{ justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}
        >
          {title ? (
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{title}</h2>
          ) : (
            <span />
          )}
          {actions ? (
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              {actions}
            </div>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export interface CustomersDefinitionProps {
  label: string;
  children: ReactNode;
}

/** Ҷуфти «ном — қимат» дар рӯйхати тавсифӣ. */
export function CustomersDefinition({ label, children }: CustomersDefinitionProps) {
  return (
    <div className="stack" style={{ gap: 2, minWidth: 0 }}>
      <dt
        style={{
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.02em",
          color: customersColors.textMuted,
        }}
      >
        {label}
      </dt>
      <dd style={{ margin: 0, fontSize: 14, color: customersColors.text, overflowWrap: "anywhere" }}>
        {children}
      </dd>
    </div>
  );
}

export interface CustomersDefinitionListProps {
  children: ReactNode;
  style?: CSSProperties;
}

export function CustomersDefinitionList({ children, style }: CustomersDefinitionListProps) {
  return (
    <dl className="bhcu-grid-3" style={{ margin: 0, ...style }}>
      {children}
    </dl>
  );
}

// --- корти ченак --------------------------------------------------------------

export interface CustomersMetricProps {
  label: string;
  /** Аллакай форматшуда — рақам ҳамеша аз СЕРВЕР меояд. */
  value: ReactNode;
  hint?: string;
  badge?: ReactNode;
  style?: CSSProperties;
}

export function CustomersMetric({ label, value, hint, badge, style }: CustomersMetricProps) {
  useCustomersSharedStyles();
  return (
    <div
      className="bh-panel bh-kpi"
      style={{ borderLeft: `3px solid ${customersColors.accent}`, ...style }}
      title={hint}
    >
      <span
        style={{
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: customersColors.textMuted,
          overflowWrap: "anywhere",
        }}
      >
        {label}
      </span>
      <span className="bh-kpi-value" style={numericStyle}>
        {value}
      </span>
      {badge}
      {hint ? (
        <span style={{ fontSize: 12, color: customersColors.textMuted }}>{hint}</span>
      ) : null}
    </div>
  );
}

export interface CustomersMetricGridProps {
  children: ReactNode;
  footnote?: string;
  style?: CSSProperties;
}

export function CustomersMetricGrid({ children, footnote, style }: CustomersMetricGridProps) {
  return (
    <div className="stack" style={{ gap: 8, ...style }}>
      <div className="bhcu-metrics">{children}</div>
      {footnote ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {footnote}
        </p>
      ) : null}
    </div>
  );
}

// --- табҳо --------------------------------------------------------------------

export interface CustomersTabItem {
  id: string;
  label: string;
}

export interface CustomersTabsProps {
  tabs: readonly CustomersTabItem[];
  active: string;
  onSelect: (id: string) => void;
  /** Номи гурӯҳи табҳо барои screen reader. */
  label: string;
  style?: CSSProperties;
}

/**
 * Навори табҳои сабук (ARIA tabs) — барои саҳифаи муштарӣ бо даҳ таб.
 *
 * Панелро худи даъваткунанда render мекунад; ин ҷо танҳо навор ва ҳолати
 * интихобшуда. Намуд (хати зерини норинҷӣ барои таби фаъол, лағжиши уфуқӣ
 * дар экрани танг) аз `.bhcu-tab` меояд.
 */
export function CustomersTabs({ tabs, active, onSelect, label, style }: CustomersTabsProps) {
  const generatedId = useId();
  useCustomersSharedStyles();
  return (
    <div role="tablist" aria-label={label} className="bhcu-tabs" style={style}>
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`customers-tab-${generatedId}-${tab.id}`}
            aria-selected={selected}
            className="bhcu-tab bhcu-focusable"
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
