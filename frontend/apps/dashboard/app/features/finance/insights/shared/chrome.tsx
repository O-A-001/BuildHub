"use client";

// «Хроми» саҳифаҳои молия: сарлавҳа, контейнери филтрҳо, нишонаи ҳолат ва
// корти рақам. Нусхаи МУВАҚҚАТИИ маҳаллӣ (ниг. шарҳи `./styles.ts`).
// Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархосту иҷозат.

import Link from "next/link";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import {
  FINANCE_STATUS_TONES,
  FINANCE_TONES,
  badgeStyle,
  financeColors,
  moneyStyle,
  toneFromMap,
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
        <nav aria-label={t("finance.insights.breadcrumbs")}>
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
                    <Link href={item.href} className="bhfi-focusable">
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
        <Link href={backHref} className="bhfi-focusable" style={{ fontSize: 13 }}>
          ← {backLabel ?? t("common.back")}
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
  const summaryText = summary ?? t("common.filter");
  const activeText = `${t("finance.insights.activeFilters")}: ${activeCount}`;

  return (
    <section aria-label={t("common.filter")} className="stack" style={{ gap: 10, ...style }}>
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
          className="bhfi-focusable"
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
          <div className="bhfi-grid-3">{children}</div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bhfi-focusable"
                  onClick={onClear}
                  disabled={disabled || !hasActive}
                >
                  {t("common.clear")}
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

// --- нишонаи ҳолат -----------------------------------------------------------

export interface FinanceStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте `label` набошад. */
  labelKey?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n, масалан `finance.changeOrderStatus`. */
  namespace?: string;
  /** Харитаи оҳанг; пешфарз — ҳолатҳои ҳуҷҷат. */
  toneMap?: Readonly<Record<string, FinanceTone>>;
  tone?: FinanceTone;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

/** §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист. */
export function FinanceStatusBadge({
  label,
  labelKey,
  code,
  namespace = "finance.changeOrderStatus",
  toneMap = FINANCE_STATUS_TONES,
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: FinanceStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(toneMap, code);
  const palette = FINANCE_TONES[resolvedTone];

  const key = labelKey ?? (code ? `${namespace}.${code}` : null);
  const text = label ?? (key ? t(key) : t("common.none"));

  return (
    <span
      style={{
        ...badgeStyle,
        background: palette.background,
        color: palette.color,
        borderColor: palette.border,
        ...style,
      }}
      title={title}
      data-tone={resolvedTone}
      data-code={code ?? undefined}
    >
      {withDot ? (
        <span
          aria-hidden="true"
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            background: palette.dot,
            flex: "0 0 auto",
          }}
        />
      ) : null}
      <span>{text}</span>
      {suffix}
    </span>
  );
}

// --- корти рақам -------------------------------------------------------------

export interface FinanceStatCardProps {
  label: string;
  /** Қимати АЛЛАКАЙ форматшуда — ҳеҷ ҳисоб дар ин компонент нест. */
  value: ReactNode;
  hint?: string;
  tone?: FinanceTone;
  footer?: ReactNode;
  /** Истиноди «ба рӯйхати мувофиқ» — барои огоҳиҳо ва KPI-ҳои клик-шаванда. */
  href?: string;
  style?: CSSProperties;
}

/**
 * Як рақами калон бо номи он.
 *
 * ҚОИДА: `value` ҳамеша аллакай форматшуда меояд. Ин компонент ҳеҷ гоҳ
 * `parseFloat` намекунад — маҳз он ҷоест, ки ҷамъи сатрҳои Decimal дар ду
 * мошин ду натиҷа медод.
 */
export function FinanceStatCard({
  label,
  value,
  hint,
  tone,
  footer,
  href,
  style,
}: FinanceStatCardProps) {
  const palette = tone ? FINANCE_TONES[tone] : null;

  const body = (
    <>
      <span
        style={{
          ...moneyStyle,
          fontSize: 22,
          fontWeight: 700,
          color: palette ? palette.color : financeColors.text,
        }}
      >
        {value}
      </span>
      <span style={{ fontSize: 13, color: financeColors.textMuted }}>{label}</span>
      {hint ? (
        <span style={{ fontSize: 11, color: financeColors.textMuted }}>{hint}</span>
      ) : null}
      {footer}
    </>
  );

  const cardStyle: CSSProperties = {
    display: "grid",
    gap: 4,
    padding: 16,
    border: `1px solid ${palette ? palette.border : financeColors.border}`,
    borderRadius: 12,
    background: palette ? palette.background : financeColors.surface,
    minWidth: 0,
    ...style,
  };

  if (href) {
    return (
      <Link href={href} className="bhfi-focusable" style={{ ...cardStyle, textDecoration: "none" }}>
        {body}
      </Link>
    );
  }

  return <div style={cardStyle}>{body}</div>;
}
