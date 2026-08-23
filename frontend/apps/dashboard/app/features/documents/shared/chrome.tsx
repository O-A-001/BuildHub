"use client";

// «Хроми» саҳифаҳои МАРКАЗИ ҲУҶҶАТ: сарлавҳа бо роҳи ноншикаста, корти рақам,
// бахши сатҳи дуюм ва ҷуфти «ном — қимат». Ҳамаашон презентатсионианд —
// маълумот аз prop, ҳеҷ дархосту иҷозат.
//
// Сарлавҳа ва корти рақам рӯи примитивҳои `@buildhub/ui` сохта шудаанд
// (`PageHeader`, `KpiCard`): як зинанизоми сарлавҳа дар тамоми маҳсулот, ин ҷо
// танҳо луғати домен ва `next/link` илова мешавад.

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { KpiCard, PageHeader, bhColors, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { monoStyle, useDocumentStyles, type DocumentTone } from "./styles";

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

/** Истиноди `next/link` барои сарлавҳаи умумӣ — `<a>`-и оддӣ SPA-ро мешикаст. */
function renderNextLink(href: string, children: ReactNode, className?: string): ReactNode {
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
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
    <PageHeader
      title={title}
      subtitle={subtitle}
      breadcrumbs={breadcrumbs}
      breadcrumbLabel={t("documents.common.breadcrumbs")}
      badges={badges}
      actions={actions}
      meta={meta}
      renderLink={renderNextLink}
      style={style}
    />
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
 * §28: саҳифаи ҷорӣ на танҳо бо ранг, балки бо `aria-current="page"`, бо хати
 * зерин ва бо вазни ҳарф ишора мешавад — вагарна корбари даркнокунандаи ранг
 * намедонист, ки дар кадом саҳифа аст.
 */
export function DocumentTabs({ items }: { items: readonly DocumentTabItem[] }) {
  const { t } = useLocale();
  useDocumentStyles();

  if (items.length === 0) return null;

  return (
    <nav aria-label={t("documents.common.moduleName")}>
      <ul className="bhd-tabs" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {items.map((item) => (
          <li key={item.href} style={{ display: "flex" }}>
            <Link
              href={item.href}
              className="bhd-tab bhd-focusable"
              aria-current={item.current ? "page" : undefined}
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
  /** Тасмаи чап; пешфарз аксент. */
  tone?: DocumentTone;
  testId?: string;
  style?: CSSProperties;
}

/** Як рақами ҷамъбаст — тасмаи 3px дар чап, тамғаи 12px, арзиши 28px tabular. */
export function DocumentStatCard({
  label,
  value,
  hint,
  badge,
  tone,
  testId,
  style,
}: DocumentStatCardProps) {
  return (
    <KpiCard
      label={label}
      value={value}
      hint={hint}
      delta={badge}
      tone={tone}
      data-testid={testId}
      style={style}
    />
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
      <dt style={{ fontSize: 12, fontWeight: 600, color: bhColors.textMuted }}>{label}</dt>
      <dd style={{ margin: 0, fontSize: 13, color: bhColors.text, ...(mono ? monoStyle : null) }}>
        {children}
      </dd>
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
    <section className="stack" style={{ gap: 12, ...style }}>
      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}
      >
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: bhFont.size.sectionTitle }}>{title}</h2>
          {description ? (
            <p style={{ margin: 0, fontSize: 13, color: bhColors.textMuted }}>{description}</p>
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
