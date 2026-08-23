"use client";

// Сарлавҳаи ягонаи ҳамаи саҳифаҳои CRM.
//
// Дар як саҳифа ЯК `<h1>` мемонад — маҳз ҳамин ҷо. Барои ҳамин домен набояд
// сарлавҳаи худро созад, вагарна дарахти сарлавҳаҳо шикаста мешавад ва
// навигатсияи screen reader аз рӯи сарлавҳа кор намекунад.
//
// Зинанизом: роҳи ноншикаста (12px, хира) → истиноди бозгашт → `<h1>` 24px +
// плейтҳо → амалҳо дар рост → мета 12px; хати поёнии 1px. Ҳамон сохторе, ки
// `PageHeader`-и `@buildhub/ui` дорад — ин ҷо бо `next/link` ва i18n-и CRM.
//
// Компонент ҲЕҶ маълумот намегирад ва ҳеҷ иҷозатро намесанҷад: тугмаҳо ҳамчун
// `actions` аз берун меоянд (санҷиши иҷозат кори F6 аст).

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { CrmBreadcrumbs, type CrmBreadcrumbItem } from "./CrmBreadcrumbs";
import { crmColors, useCrmSharedStyles } from "./styles";

export interface CrmPageHeaderProps {
  title: string;
  /** Сатри дуюм: тавсиф ё маълумоти кӯтоҳи объект. */
  subtitle?: string;
  /** Роҳи ноншикаста; агар холӣ бошад, чизе render намешавад. */
  breadcrumbs?: readonly CrmBreadcrumbItem[];
  /** Нишонаҳо дар паҳлӯи сарлавҳа (ҳолат, афзалият). */
  badges?: ReactNode;
  /** Тугмаҳои амал дар тарафи рост. */
  actions?: ReactNode;
  /** Сатри метамаълумот дар поён (сохта шуд, соҳиб ва ғ.). */
  meta?: ReactNode;
  /** Истиноди «бозгашт» барои саҳифаҳои амиқ. */
  backHref?: string;
  backLabel?: string;
  /** `id`-и `<h1>` — барои `aria-labelledby`-и минтақаҳои поёнӣ. */
  titleId?: string;
  style?: CSSProperties;
}

export function CrmPageHeader({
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
}: CrmPageHeaderProps) {
  const { t } = useLocale();
  useCrmSharedStyles();

  return (
    <header
      style={{
        display: "grid",
        gap: 10,
        paddingBottom: 16,
        borderBottom: `1px solid ${crmColors.border}`,
        ...style,
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? <CrmBreadcrumbs items={breadcrumbs} /> : null}

      {backHref ? (
        <div style={{ fontSize: 13 }}>
          <Link
            href={backHref}
            className="crm-focusable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: crmColors.textMuted,
              fontWeight: 500,
            }}
          >
            <IconBack size={16} />
            {backLabel ?? t("crm.common.back")}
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
            <h1
              id={titleId}
              style={{
                margin: 0,
                fontSize: bhFont.size.pageTitle,
                lineHeight: 1.25,
                fontWeight: 600,
                letterSpacing: "-0.01em",
                color: crmColors.text,
                overflowWrap: "anywhere",
              }}
            >
              {title}
            </h1>
            {badges}
          </div>
          {subtitle ? (
            <p style={{ margin: 0, fontSize: 14, color: crmColors.textMuted, maxWidth: 720 }}>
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
            color: crmColors.textMuted,
          }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

export default CrmPageHeader;
