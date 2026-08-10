"use client";

// «Хроми» саҳифаҳои қувваи корӣ: сарлавҳа, контейнери филтрҳо, корти ченак ва
// табҳо. Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархосту иҷозат.

import Link from "next/link";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import { WORKFORCE_TONES, badgeStyle, panelStyle, workforceColors } from "./styles";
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

  return (
    <header
      className="stack"
      style={{
        gap: 8,
        paddingBottom: 12,
        borderBottom: `1px solid ${workforceColors.border}`,
        ...style,
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("workforce.common.breadcrumbs")}>
          <ol
            style={{
              listStyle: "none",
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              margin: 0,
              padding: 0,
              fontSize: 12,
              color: workforceColors.textMuted,
            }}
          >
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li key={`${item.label}-${index}`} style={{ display: "flex", gap: 6 }}>
                  {item.href && !last ? (
                    <Link href={item.href} className="bhw-focusable">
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
        <Link href={backHref} className="bhw-focusable" style={{ fontSize: 13 }}>
          ← {backLabel ?? t("workforce.common.back")}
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
          style={{ gap: 16, fontSize: 12, color: workforceColors.textMuted, flexWrap: "wrap" }}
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
          borderRadius: 10,
          background: workforceColors.surface,
          padding: "8px 12px",
        }}
      >
        <summary
          className="bhw-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
          style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}
        >
          <span style={{ fontWeight: 600 }}>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: WORKFORCE_TONES.info.background,
                color: WORKFORCE_TONES.info.color,
                borderColor: WORKFORCE_TONES.info.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
          <div className="bhw-grid-3">{children}</div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bhw-focusable"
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
  return (
    <div
      className="stack"
      style={{ ...panelStyle, padding: 14, gap: 4, minWidth: 0, ...style }}
      title={hint}
    >
      <span style={{ fontSize: 12, fontWeight: 600, color: workforceColors.textMuted }}>
        {label}
      </span>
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

export interface WorkforceMetricGridProps {
  children: ReactNode;
  /** Эзоҳ (масалан «ин рақамҳо ҷамъ намешаванд») — зери шабака. */
  footnote?: string;
  style?: CSSProperties;
}

export function WorkforceMetricGrid({ children, footnote, style }: WorkforceMetricGridProps) {
  return (
    <div className="stack" style={{ gap: 8, ...style }}>
      <div className="bhw-metrics">{children}</div>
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
 */
export function WorkforceTabs({ tabs, active, onSelect, label, style }: WorkforceTabsProps) {
  const generatedId = useId();
  return (
    <div role="tablist" aria-label={label} className="bhw-tabs" style={style}>
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`workforce-tab-${generatedId}-${tab.id}`}
            aria-selected={selected}
            className="bhw-tab bhw-focusable"
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
