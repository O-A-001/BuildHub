"use client";

// «Хроми» саҳифаҳои insights-и workforce: сарлавҳа, филтрҳо, нишонаи ҳолат ва
// корти рақам. Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархост.

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import {
  WORKFORCE_STATUS_TONES,
  WORKFORCE_TONES,
  badgeStyle,
  numericStyle,
  toneFromMap,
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
      {backHref ? (
        <Link href={backHref} className="bhwi-focusable" style={{ fontSize: 13 }}>
          ← {backLabel ?? t("common.back")}
        </Link>
      ) : null}

      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}
      >
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.25 }}>{title}</h1>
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
  const hasActive = activeCount > 0;

  return (
    <section
      aria-label={t("common.filter")}
      className="stack"
      data-active-filters={activeCount}
      style={{
        gap: 12,
        border: `1px solid ${workforceColors.border}`,
        borderRadius: 10,
        background: workforceColors.surface,
        padding: "12px 12px",
        ...style,
      }}
    >
      <div className="bhwi-grid-3">{children}</div>

      {onClear || actions ? (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {onClear ? (
            <button
              type="button"
              className="bhwi-focusable"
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
      <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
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
            width: 8,
            height: 8,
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

/** Як рақами калон бо номи он; `value` ҳамеша аллакай форматшуда меояд. */
export function WorkforceStatCard({
  label,
  value,
  hint,
  tone,
  href,
  style,
}: WorkforceStatCardProps) {
  const palette = tone ? WORKFORCE_TONES[tone] : null;

  const body = (
    <>
      <span
        style={{
          ...numericStyle,
          fontSize: 22,
          fontWeight: 700,
          color: palette ? palette.color : workforceColors.text,
        }}
      >
        {value}
      </span>
      <span style={{ fontSize: 13, color: workforceColors.textMuted }}>{label}</span>
      {hint ? <span style={{ fontSize: 11, color: workforceColors.textMuted }}>{hint}</span> : null}
    </>
  );

  const cardStyle: CSSProperties = {
    display: "grid",
    gap: 4,
    padding: 16,
    border: `1px solid ${palette ? palette.border : workforceColors.border}`,
    borderRadius: 12,
    background: palette ? palette.background : workforceColors.surface,
    minWidth: 0,
    ...style,
  };

  if (href) {
    return (
      <Link href={href} className="bhwi-focusable" style={{ ...cardStyle, textDecoration: "none" }}>
        {body}
      </Link>
    );
  }

  return <div style={cardStyle}>{body}</div>;
}
