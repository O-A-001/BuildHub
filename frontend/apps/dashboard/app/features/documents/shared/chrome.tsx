"use client";

// «Хроми» саҳифаҳои МАРКАЗИ ҲУҶҶАТ: сарлавҳа бо роҳи ноншикаста, корти рақам,
// бахши сатҳи дуюм ва ҷуфти «ном — қимат». Ҳамаашон презентатсионианд —
// маълумот аз prop, ҳеҷ дархосту иҷозат.

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import { documentColors, monoStyle, panelStyle, useDocumentStyles } from "./styles";

// --- сарлавҳаи саҳифа --------------------------------------------------------

export interface DocumentBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface DocumentPageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly DocumentBreadcrumbItem[];
  badges?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  style?: CSSProperties;
}

/** Дар як саҳифа ЯК `<h1>` — маҳз ҳамин ҷо. */
export function DocumentPageHeader({
  title,
  subtitle,
  breadcrumbs,
  badges,
  actions,
  meta,
  style,
}: DocumentPageHeaderProps) {
  const { t } = useLocale();
  useDocumentStyles();

  return (
    <header
      className="stack"
      style={{
        gap: 8,
        paddingBottom: 12,
        borderBottom: `1px solid ${documentColors.border}`,
        ...style,
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("documents.common.breadcrumbs")}>
          <ol
            style={{
              listStyle: "none",
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              margin: 0,
              padding: 0,
              fontSize: 12,
              color: documentColors.textMuted,
            }}
          >
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li key={`${item.label}-${index}`} style={{ display: "flex", gap: 6 }}>
                  {item.href && !last ? (
                    <Link href={item.href} className="bhd-focusable">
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

      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.25 }}>{title}</h1>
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
          style={{ gap: 16, fontSize: 12, color: documentColors.textMuted, flexWrap: "wrap" }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// --- навигатсияи дохилии бахш ------------------------------------------------

export interface DocumentTabItem {
  href: string;
  label: string;
  current: boolean;
}

/**
 * Чор саҳифаи бахш дар як сатр.
 *
 * §28: саҳифаи ҷорӣ на танҳо бо ранг, балки бо `aria-current="page"` ва бо
 * вазни ҳарф ишора мешавад — вагарна корбари даркнокунандаи ранг намедонист,
 * ки дар кадом саҳифа аст.
 */
export function DocumentTabs({ items }: { items: readonly DocumentTabItem[] }) {
  const { t } = useLocale();
  useDocumentStyles();

  if (items.length === 0) return null;

  return (
    <nav aria-label={t("documents.common.moduleName")}>
      <ul
        style={{
          listStyle: "none",
          display: "flex",
          flexWrap: "wrap",
          gap: 4,
          margin: 0,
          padding: 0,
        }}
      >
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="bhd-focusable"
              aria-current={item.current ? "page" : undefined}
              style={{
                display: "inline-block",
                padding: "6px 12px",
                borderRadius: 8,
                fontSize: 14,
                fontWeight: item.current ? 700 : 500,
                background: item.current ? documentColors.surfaceMuted : "transparent",
                border: `1px solid ${item.current ? documentColors.borderStrong : "transparent"}`,
              }}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// --- корти рақам --------------------------------------------------------------

export interface DocumentStatCardProps {
  label: string;
  /** Аллакай форматшуда — рақам ҳамеша аз СЕРВЕР меояд. */
  value: ReactNode;
  hint?: string;
  badge?: ReactNode;
  testId?: string;
  style?: CSSProperties;
}

/** Як рақами ҷамъбаст. Ҳеҷ ҷамъи молиявӣ дар клиент. */
export function DocumentStatCard({
  label,
  value,
  hint,
  badge,
  testId,
  style,
}: DocumentStatCardProps) {
  return (
    <div
      className="stack"
      data-testid={testId}
      style={{ ...panelStyle, padding: 14, gap: 4, minWidth: 0, ...style }}
      title={hint}
    >
      <span style={{ fontSize: 12, fontWeight: 600, color: documentColors.textMuted }}>{label}</span>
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

// --- ҷуфти «ном — қимат» ------------------------------------------------------

export interface DocumentDetailRowProps {
  label: string;
  children: ReactNode;
  mono?: boolean;
}

/**
 * Як сатри тафсилот дар кушодани сатри ҷадвал.
 *
 * `<dl>` берун аз ин компонент меистад: гурӯҳи `dt`/`dd` танҳо дар дохили як
 * `<dl>` маъно дорад ва такрори он дар ҳар сатр дарахти дастрасиро мешикаст.
 */
export function DocumentDetailRow({ label, children, mono = false }: DocumentDetailRowProps) {
  return (
    <>
      <dt style={{ fontSize: 12, fontWeight: 600, color: documentColors.textMuted }}>{label}</dt>
      <dd style={{ margin: 0, fontSize: 13, ...(mono ? monoStyle : null) }}>{children}</dd>
    </>
  );
}

// --- бахши саҳифа -------------------------------------------------------------

export interface DocumentSectionProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}

/** Бахши сатҳи дуюм бо `<h2>` — сохтори сарлавҳаҳо ҳеҷ гоҳ намепарад. */
export function DocumentSection({
  title,
  description,
  actions,
  children,
  style,
}: DocumentSectionProps) {
  return (
    <section className="stack" style={{ gap: 10, ...style }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>{title}</h2>
          {description ? (
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}
