"use client";

// Сарлавҳаи ягонаи ҳамаи саҳифаҳои модули сохтмон.
//
// Дар як саҳифа ЯК `<h1>` мемонад — маҳз ҳамин ҷо. Домен набояд сарлавҳаи
// худро созад, вагарна дарахти сарлавҳаҳо шикаста мешавад ва навигатсияи
// screen reader аз рӯи сарлавҳа кор намекунад.
//
// Компонент ҲЕҶ маълумот намегирад ва ҲЕҶ иҷозатро намесанҷад: тугмаҳо ҳамчун
// `actions` аз берун меоянд.
//
// *** ЧАРО `<nav>`-и ноншикаста дар ҳамин ҷост ***
// Модули сохтмон амиқи ҷиддӣ дорад: лоиҳа -> WBS -> вазифа -> санҷиш -> нуқс.
// Бе роҳи ноншикаста корбар пас аз се клик намедонист, ки дар куҷост. Роҳ
// ҲАМЕША як `<nav aria-label>` дорад, то screen reader онро аз менюи асосӣ
// фарқ кунад.
//
// Зинанизом (боло -> поён): ноншикаста 12px хира -> бозгашт бо икон -> `<h1>`
// 24px + плейтҳо -> амалҳо дар рост -> мета 12px хира; хати 1px дар поён.

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { constructionColors, useConstructionSharedStyles } from "../styles";

export interface ConstructionBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface ConstructionPageHeaderProps {
  title: string;
  /** Сатри дуюм: тавсиф ё маълумоти кӯтоҳи объект. */
  subtitle?: string;
  /** Роҳи ноншикаста; агар холӣ бошад, чизе render намешавад. */
  breadcrumbs?: readonly ConstructionBreadcrumbItem[];
  /** Нишонаҳо дар паҳлӯи сарлавҳа (ҳолат, афзалият). */
  badges?: ReactNode;
  /** Тугмаҳои амал дар тарафи рост. */
  actions?: ReactNode;
  /** Сатри метамаълумот дар поён (сохта шуд, масъул, версия). */
  meta?: ReactNode;
  /** Истиноди «бозгашт» барои саҳифаҳои амиқ. */
  backHref?: string;
  backLabel?: string;
  /** `id`-и `<h1>` — барои `aria-labelledby`-и минтақаҳои поёнӣ. */
  titleId?: string;
  style?: CSSProperties;
}

export function ConstructionPageHeader({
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
}: ConstructionPageHeaderProps) {
  const { t } = useLocale();
  // Сарлавҳа дар ҲАР саҳифа ҳаст — ҷои бехатартарин барои ворид кардани CSS-и
  // муштарак (ҷадвал, `bh-btn`, скелет) як маротиба.
  useConstructionSharedStyles();

  return (
    <header
      className="stack"
      style={{
        gap: 10,
        paddingBottom: 16,
        borderBottom: `1px solid ${constructionColors.border}`,
        ...style,
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("construction.common.breadcrumbs")}>
          <ol
            style={{
              listStyle: "none",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 6,
              margin: 0,
              padding: 0,
              fontSize: 12,
              color: constructionColors.textMuted,
            }}
          >
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li key={`${item.label}-${index}`} style={{ display: "flex", gap: 6, minWidth: 0 }}>
                  {item.href && !last ? (
                    <Link
                      href={item.href}
                      className="bhc-focusable"
                      style={{ color: constructionColors.textMuted }}
                    >
                      {item.label}
                    </Link>
                  ) : (
                    // Унсури охирин ҳеҷ гоҳ истинод намешавад ва
                    // `aria-current="page"` мегирад — ҳамон қарордоди WAI-ARIA.
                    <span
                      aria-current={last ? "page" : undefined}
                      style={last ? { color: constructionColors.textStrong, fontWeight: 500 } : undefined}
                    >
                      {item.label}
                    </span>
                  )}
                  {last ? null : (
                    <span aria-hidden="true" style={{ color: constructionColors.borderStrong }}>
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
            className="bhc-focusable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: constructionColors.textMuted,
              fontWeight: 500,
            }}
          >
            <IconBack size={16} />
            <span>{backLabel ?? t("construction.common.back")}</span>
          </Link>
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
        }}
      >
        <div className="stack" style={{ gap: 6, minWidth: 0, flex: "1 1 320px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <h1
              id={titleId}
              style={{
                margin: 0,
                fontSize: bhFont.size.pageTitle,
                lineHeight: 1.25,
                fontWeight: 600,
                letterSpacing: "-0.01em",
                color: constructionColors.text,
                overflowWrap: "anywhere",
              }}
            >
              {title}
            </h1>
            {badges}
          </div>
          {subtitle ? (
            <p style={{ margin: 0, fontSize: 14, color: constructionColors.textMuted, maxWidth: 720 }}>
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
            color: constructionColors.textMuted,
          }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

export default ConstructionPageHeader;
