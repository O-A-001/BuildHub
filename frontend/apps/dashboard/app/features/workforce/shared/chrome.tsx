"use client";

// «Хроми» саҳифаҳои қувваи корӣ: сарлавҳа, контейнери филтрҳо, корти ченак ва
// табҳо. Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархосту иҷозат.

import Link from "next/link";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, IconFilter, numericStyle } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { WORKFORCE_TONES, badgeStyle, useWorkforceSharedStyles, workforceColors } from "./styles";
import { hydratedAttribute, useHydrated } from "./primitives";

// --- сарлавҳаи саҳифа --------------------------------------------------------

export interface WorkforceBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface WorkforcePageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly WorkforceBreadcrumbItem[];
  badges?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  backHref?: string;
  backLabel?: string;
  titleId?: string;
  style?: CSSProperties;
}

/** Дар як саҳифа ЯК `<h1>` — маҳз ҳамин ҷо. */
export function WorkforcePageHeader({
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
}: WorkforcePageHeaderProps) {
  const { t } = useLocale();
  useWorkforceSharedStyles();

  return (
    <header className="bh-page-header" style={style}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("workforce.common.breadcrumbs")}>
          <ol className="bh-breadcrumb">
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li
                  key={`${item.label}-${index}`}
                  style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}
                >
                  {item.href && !last ? (
                    <Link href={item.href} className="bhwf-focusable">
                      {item.label}
                    </Link>
                  ) : (
                    <span aria-current={last ? "page" : undefined}>{item.label}</span>
                  )}
                  {last ? null : (
                    <span aria-hidden="true" style={{ color: workforceColors.borderStrong }}>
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
            className="bhwf-focusable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: workforceColors.textMuted,
            }}
          >
            <IconBack size={16} />
            {backLabel ?? t("workforce.common.back")}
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
            <p style={{ margin: 0, fontSize: 14, color: workforceColors.textMuted, maxWidth: 720 }}>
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
            color: workforceColors.textMuted,
          }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// --- контейнери филтрҳо ------------------------------------------------------

export interface WorkforceFiltersProps {
  children: ReactNode;
  summary?: string;
  /** Шумораи филтрҳои фаъол (аз `useWorkforceList().activeFilterCount`). */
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
export function WorkforceFilters({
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
}: WorkforceFiltersProps) {
  const { t } = useLocale();
  const generatedId = useId();
  const regionId = id ?? `workforce-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const hydrated = useHydrated();

  const hasActive = activeCount > 0;
  const summaryText = summary ?? t("workforce.common.filters");
  const activeText = `${t("workforce.common.activeFilters")}: ${activeCount}`;

  return (
    <section
      aria-label={t("workforce.common.filters")}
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
          border: `1px solid ${workforceColors.border}`,
          borderRadius: 8,
          background: workforceColors.surfaceMuted,
          padding: "8px 12px",
        }}
      >
        <summary
          className="bhwf-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 28,
            fontSize: 13,
            fontWeight: 600,
            color: workforceColors.textStrong,
          }}
        >
          <IconFilter size={16} style={{ color: workforceColors.textMuted }} />
          <span>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: WORKFORCE_TONES.accent.background,
                color: WORKFORCE_TONES.accent.color,
                borderColor: WORKFORCE_TONES.accent.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
          <div className="bhwf-grid-3">{children}</div>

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
                  {t("workforce.common.clearFilters")}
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

export interface WorkforceMetricProps {
  label: string;
  /** Аллакай форматшуда — рақам ҳамеша аз СЕРВЕР меояд. */
  value: ReactNode;
  /** Шарҳи истилоҳ — ба `title` меравад ва зери рақам ҳам дида мешавад. */
  hint?: string;
  badge?: ReactNode;
  style?: CSSProperties;
}

/**
 * Як рақами ҷамъбаст. Кортҳо ҳеҷ гоҳ дар клиент ҷамъ намешаванд — ҳар ҷамъ
 * (соатҳо, ҳозирӣ, шумора) дархости ҷудогонаи сервер аст.
 */
export function WorkforceMetric({ label, value, hint, badge, style }: WorkforceMetricProps) {
  useWorkforceSharedStyles();
  return (
    <div
      className="bh-panel bh-kpi"
      style={{ borderLeft: `3px solid ${workforceColors.accent}`, ...style }}
      title={hint}
    >
      <span
        style={{
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: workforceColors.textMuted,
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
        <span style={{ fontSize: 12, color: workforceColors.textMuted }}>{hint}</span>
      ) : null}
    </div>
  );
}

export interface WorkforceMetricGridProps {
  children: ReactNode;
  /** Эзоҳ (масалан «ин рақамҳо ҷамъ намешаванд») — зери шабака. */
  footnote?: string;
  style?: CSSProperties;
}

export function WorkforceMetricGrid({ children, footnote, style }: WorkforceMetricGridProps) {
  return (
    <div className="stack" style={{ gap: 8, ...style }}>
      <div className="bhwf-metrics">{children}</div>
      {footnote ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {footnote}
        </p>
      ) : null}
    </div>
  );
}

// --- табҳо --------------------------------------------------------------------

export interface WorkforceTabItem {
  id: string;
  label: string;
}

export interface WorkforceTabsProps {
  tabs: readonly WorkforceTabItem[];
  active: string;
  onSelect: (id: string) => void;
  /** Номи гурӯҳи табҳо барои screen reader. */
  label: string;
  style?: CSSProperties;
}

/**
 * Навори табҳои сабук (ARIA tabs) — барои саҳифаи корманд бо 9 таб.
 *
 * Панелро худи даъваткунанда render мекунад; ин ҷо танҳо навор ва ҳолати
 * интихобшуда, то ҳар гурӯҳ ҳамон намунаи навигатсияро такрор накунад.
 * Намуд (хати зерини норинҷӣ барои таби фаъол) аз `.bhwf-tab` меояд.
 */
export function WorkforceTabs({ tabs, active, onSelect, label, style }: WorkforceTabsProps) {
  const generatedId = useId();
  useWorkforceSharedStyles();
  return (
    <div role="tablist" aria-label={label} className="bhwf-tabs" style={style}>
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`workforce-tab-${generatedId}-${tab.id}`}
            aria-selected={selected}
            className="bhwf-tab bhwf-focusable"
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
