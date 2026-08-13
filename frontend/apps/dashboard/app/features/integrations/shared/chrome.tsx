"use client";

// «Хроми» саҳифаҳои МАРКАЗИ ИНТЕГРАТСИЯ: сарлавҳа, корти рақам, блоки код ва
// ҷуфти «ном — қимат». Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ
// дархосту иҷозат.

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import { integrationColors, monoStyle, panelStyle, useIntegrationStyles } from "./styles";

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

  return (
    <header
      className="stack"
      style={{
        gap: 8,
        paddingBottom: 12,
        borderBottom: `1px solid ${integrationColors.border}`,
        ...style,
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("integrations.common.breadcrumbs")}>
          <ol
            style={{
              listStyle: "none",
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              margin: 0,
              padding: 0,
              fontSize: 12,
              color: integrationColors.textMuted,
            }}
          >
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li key={`${item.label}-${index}`} style={{ display: "flex", gap: 6 }}>
                  {item.href && !last ? (
                    <Link href={item.href} className="bhin-focusable">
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
        <Link href={backHref} className="bhin-focusable" style={{ fontSize: 13 }}>
          ← {backLabel ?? t("integrations.common.action.back")}
        </Link>
      ) : null}

      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}
      >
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
          style={{ gap: 16, fontSize: 12, color: integrationColors.textMuted, flexWrap: "wrap" }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// --- корти рақам --------------------------------------------------------------

export interface IntegrationStatCardProps {
  label: string;
  /** Аллакай форматшуда — рақам ҳамеша аз СЕРВЕР меояд. */
  value: ReactNode;
  hint?: string;
  badge?: ReactNode;
  testId?: string;
  style?: CSSProperties;
}

/** Як рақами ҷамъбаст. Ҳеҷ ҷамъи молиявӣ дар клиент. */
export function IntegrationStatCard({
  label,
  value,
  hint,
  badge,
  testId,
  style,
}: IntegrationStatCardProps) {
  return (
    <div
      className="stack"
      data-testid={testId}
      style={{ ...panelStyle, padding: 14, gap: 4, minWidth: 0, ...style }}
      title={hint}
    >
      <span style={{ fontSize: 12, fontWeight: 600, color: integrationColors.textMuted }}>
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
      <dt style={{ fontSize: 12, fontWeight: 600, color: integrationColors.textMuted }}>
        {label}
      </dt>
      <dd style={{ margin: 0, fontSize: 13, ...(mono ? monoStyle : null) }}>{children}</dd>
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
 * Порчаи коди намунавӣ.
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
    <div className="stack" style={{ gap: 4, minWidth: 0, ...style }}>
      {label ? (
        <span style={{ fontSize: 12, fontWeight: 600, color: integrationColors.textMuted }}>
          {label}
        </span>
      ) : null}
      <pre className="bhin-code" data-language={language} data-testid={testId}>
        <code>{code}</code>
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
