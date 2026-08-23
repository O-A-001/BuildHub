"use client";

// «Хроми» саҳифаҳои insights-и workforce: сарлавҳа, филтрҳо, нишонаи ҳолат ва
// корти рақам. Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархост.

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, IconFilter } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  WORKFORCE_STATUS_TONES,
  WORKFORCE_TONES,
  badgeStyle,
  numericStyle,
  toneFromMap,
  useWorkforceSharedStyles,
  workforceColors,
  type WorkforceTone,
} from "./styles";

// --- сарлавҳаи саҳифа --------------------------------------------------------

export interface WorkforcePageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  backHref?: string;
  backLabel?: string;
  style?: CSSProperties;
}

/** Дар як саҳифа ЯК `<h1>` — маҳз ҳамин ҷо. */
export function WorkforcePageHeader({
  title,
  subtitle,
  actions,
  meta,
  backHref,
  backLabel,
  style,
}: WorkforcePageHeaderProps) {
  const { t } = useLocale();
  useWorkforceSharedStyles();

  return (
    <header className="bh-page-header" style={style}>
      {backHref ? (
        <div style={{ fontSize: 13 }}>
          <Link
            href={backHref}
            className="bhwi-focusable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: workforceColors.textMuted,
            }}
          >
            <IconBack size={16} />
            {backLabel ?? t("common.back")}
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
          <h1>{title}</h1>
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
  /** Шумораи филтрҳои фаъол. */
  activeCount?: number;
  onClear?: () => void;
  actions?: ReactNode;
  style?: CSSProperties;
}

/** Панели ҳамеша намоёни филтрҳо — дар мобилӣ сутуни якто мешавад. */
export function WorkforceFilters({
  children,
  activeCount = 0,
  onClear,
  actions,
  style,
}: WorkforceFiltersProps) {
  const { t } = useLocale();
  useWorkforceSharedStyles();
  const hasActive = activeCount > 0;

  return (
    <section
      aria-label={t("common.filter")}
      className="stack"
      data-active-filters={activeCount}
      style={{
        gap: 12,
        border: `1px solid ${workforceColors.border}`,
        borderRadius: 8,
        background: workforceColors.surfaceMuted,
        padding: "12px 14px",
        ...style,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 13,
          fontWeight: 600,
          color: workforceColors.textStrong,
        }}
      >
        <IconFilter size={16} style={{ color: workforceColors.textMuted }} />
        <span>{t("common.filter")}</span>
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
            {activeCount}
          </span>
        ) : null}
      </div>

      <div className="bhwi-grid-3">{children}</div>

      {onClear || actions ? (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {onClear ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              data-size="sm"
              onClick={onClear}
              disabled={!hasActive}
            >
              {t("common.clear")}
            </button>
          ) : null}
          {actions}
        </div>
      ) : null}
    </section>
  );
}

/** Ҷуфти «label + control»-и филтр — нишонаи матнӣ ҳамеша дар боло. */
export interface WorkforceFilterFieldProps {
  label: string;
  children: ReactNode;
  style?: CSSProperties;
}

export function WorkforceFilterField({ label, children, style }: WorkforceFilterFieldProps) {
  return (
    <label className="stack" style={{ gap: 4, minWidth: 0, ...style }}>
      <span
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: workforceColors.textStrong,
          lineHeight: "18px",
        }}
      >
        {label}
      </span>
      {children}
    </label>
  );
}

// --- нишонаи ҳолат -----------------------------------------------------------

export interface WorkforceStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n, масалан `workforce.attendanceStatus`. */
  namespace?: string;
  toneMap?: Readonly<Record<string, WorkforceTone>>;
  tone?: WorkforceTone;
  withDot?: boolean;
  title?: string;
  style?: CSSProperties;
}

/** §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист. */
export function WorkforceStatusBadge({
  label,
  code,
  namespace = "workforce.attendanceStatus",
  toneMap = WORKFORCE_STATUS_TONES,
  tone,
  withDot = true,
  title,
  style,
}: WorkforceStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(toneMap, code);
  const palette = WORKFORCE_TONES[resolvedTone];
  const text = label ?? (code ? t(`${namespace}.${code}`) : t("common.none"));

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
            width: 6,
            height: 6,
            borderRadius: 999,
            background: palette.dot,
            flex: "0 0 auto",
          }}
        />
      ) : null}
      <span>{text}</span>
    </span>
  );
}

// --- корти рақам -------------------------------------------------------------

export interface WorkforceStatCardProps {
  label: string;
  /** Қимати АЛЛАКАЙ форматшуда — ҳеҷ ҳисоб дар ин компонент нест. */
  value: ReactNode;
  hint?: string;
  tone?: WorkforceTone;
  /** Истиноди «ба рӯйхати мувофиқ» — ҳар рақами dashboard клик мешавад. */
  href?: string;
  style?: CSSProperties;
}

/**
 * Як рақами калон бо номи он; `value` ҳамеша аллакай форматшуда меояд.
 * Тасмаи 3px дар чап оҳангро такрор мекунад (аксент — бе оҳанг); матни
 * тамға ҳамеша ҳаст, бинобар ин ранг танҳо тақвият аст.
 */
export function WorkforceStatCard({
  label,
  value,
  hint,
  tone,
  href,
  style,
}: WorkforceStatCardProps) {
  useWorkforceSharedStyles();
  const palette = tone ? WORKFORCE_TONES[tone] : null;

  const body = (
    <>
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
      {hint ? <span style={{ fontSize: 12, color: workforceColors.textMuted }}>{hint}</span> : null}
    </>
  );

  const cardStyle: CSSProperties = {
    borderLeft: `3px solid ${palette ? palette.dot : workforceColors.accent}`,
    color: workforceColors.text,
    ...style,
  };

  if (href) {
    return (
      <Link
        href={href}
        className="bh-panel bh-kpi bhwi-stat bhwi-focusable"
        style={{ ...cardStyle, textDecoration: "none" }}
      >
        {body}
      </Link>
    );
  }

  return (
    <div className="bh-panel bh-kpi bhwi-stat" style={cardStyle}>
      {body}
    </div>
  );
}
