"use client";

// «Хроми» саҳифаҳои МАРКАЗИ ИНТЕГРАТСИЯ: сарлавҳа, корти рақам, блоки код ва
// ҷуфти «ном — қимат». Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ
// дархосту иҷозат.
//
// Сарлавҳа ва корти рақам рӯи примитивҳои `@buildhub/ui` сохта шудаанд
// (`PageHeader`, `KpiCard`): як зинанизоми сарлавҳа дар тамоми маҳсулот, ин ҷо
// танҳо луғати домен ва `next/link` илова мешавад.

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, KpiCard, PageHeader, bhColors, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { monoStyle, useIntegrationStyles, type IntegrationTone } from "./styles";

// --- сарлавҳаи саҳифа --------------------------------------------------------

export interface IntegrationBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface IntegrationPageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly IntegrationBreadcrumbItem[];
  badges?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  backHref?: string;
  backLabel?: string;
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
export function IntegrationPageHeader({
  title,
  subtitle,
  breadcrumbs,
  badges,
  actions,
  meta,
  backHref,
  backLabel,
  style,
}: IntegrationPageHeaderProps) {
  const { t } = useLocale();
  useIntegrationStyles();

  // Истиноди бозгашт бо икон, на бо глифи «←»: матн ҳамон тавр мемонад.
  const back = backHref ? (
    <div style={{ fontSize: 13 }}>
      <Link
        href={backHref}
        className="bhin-focusable"
        style={{ display: "inline-flex", alignItems: "center", gap: 6, color: bhColors.textMuted }}
      >
        <IconBack size={16} />
        <span>{backLabel ?? t("integrations.common.action.back")}</span>
      </Link>
    </div>
  ) : null;

  return (
    <div className="stack" style={{ gap: 8 }}>
      {back}
      <PageHeader
        title={title}
        subtitle={subtitle}
        breadcrumbs={breadcrumbs}
        breadcrumbLabel={t("integrations.common.breadcrumbs")}
        badges={badges}
        actions={actions}
        meta={meta}
        renderLink={renderNextLink}
        style={style}
      />
    </div>
  );
}

// --- корти рақам --------------------------------------------------------------

export interface IntegrationStatCardProps {
  label: string;
  /** Аллакай форматшуда — рақам ҳамеша аз СЕРВЕР меояд. */
  value: ReactNode;
  hint?: string;
  badge?: ReactNode;
  /** Тасмаи чап; пешфарз аксент. */
  tone?: IntegrationTone;
  testId?: string;
  style?: CSSProperties;
}

/** Як рақами ҷамъбаст — тасмаи 3px дар чап, тамғаи 12px, арзиши 28px tabular. */
export function IntegrationStatCard({
  label,
  value,
  hint,
  badge,
  tone,
  testId,
  style,
}: IntegrationStatCardProps) {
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

export interface IntegrationDetailRowProps {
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
export function IntegrationDetailRow({ label, children, mono = false }: IntegrationDetailRowProps) {
  return (
    <>
      <dt style={{ fontSize: 12, fontWeight: 600, color: bhColors.textMuted }}>{label}</dt>
      <dd
        style={{
          margin: 0,
          fontSize: 13,
          color: bhColors.text,
          minWidth: 0,
          overflowWrap: "anywhere",
          ...(mono ? monoStyle : null),
        }}
      >
        {children}
      </dd>
    </>
  );
}

// --- блоки код ----------------------------------------------------------------

export interface IntegrationCodeBlockProps {
  /** Матни ТАЙЁР. Ҳеҷ гоҳ сирри воқеӣ — танҳо ҷойгузин. */
  code: string;
  label?: string;
  /** Забони намуна — танҳо барои `data-language` ва тест. */
  language?: string;
  testId?: string;
  style?: CSSProperties;
}

/**
 * Порчаи коди намунавӣ — мономатн рӯи сатҳи фурӯрафта (`.bhin-code`).
 *
 * *** ЧАРО ИН ҶО ҲЕҶ ГОҲ СИРРИ ВОҚЕӢ НАМЕАФТАД ***
 * Намунаи `curl` бо калиди ҳақиқӣ хеле «қулай» менамуд — ва маҳз он бо як
 * клики «Нусхабардорӣ» ба чат, ба тикет ва ба screenshot мерафт. Ҷойгузин
 * (`<your-key>`) корбарро маҷбур мекунад, ки сиррро аз анбори худ гирад.
 */
export function IntegrationCodeBlock({
  code,
  label,
  language,
  testId,
  style,
}: IntegrationCodeBlockProps) {
  useIntegrationStyles();
  return (
    <div className="stack" style={{ gap: 6, minWidth: 0, ...style }}>
      {label ? (
        <span
          style={{
            fontSize: 12,
            fontWeight: 600,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            color: bhColors.textMuted,
          }}
        >
          {label}
        </span>
      ) : null}
      <pre className="bhin-code" data-language={language} data-testid={testId}>
        <code style={{ background: "transparent", padding: 0 }}>{code}</code>
      </pre>
    </div>
  );
}

// --- бахши саҳифа -------------------------------------------------------------

export interface IntegrationSectionProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}

/** Бахши сатҳи дуюм бо `<h2>` — сохтори сарлавҳаҳо ҳеҷ гоҳ намепарад. */
export function IntegrationSection({
  title,
  description,
  actions,
  children,
  style,
}: IntegrationSectionProps) {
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
