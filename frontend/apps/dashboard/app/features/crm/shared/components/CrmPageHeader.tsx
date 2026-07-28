"use client";

// Сарлавҳаи ягонаи ҳамаи саҳифаҳои CRM.
//
// Дар як саҳифа ЯК `<h1>` мемонад — маҳз ҳамин ҷо. Барои ҳамин домен набояд
// сарлавҳаи худро созад, вагарна дарахти сарлавҳаҳо шикаста мешавад ва
// навигатсияи screen reader аз рӯи сарлавҳа кор намекунад.
//
// Компонент ҲЕҶ маълумот намегирад ва ҳеҷ иҷозатро намесанҷад: тугмаҳо ҳамчун
// `actions` аз берун меоянд (санҷиши иҷозат кори F6 аст).

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import { CrmBreadcrumbs, type CrmBreadcrumbItem } from "./CrmBreadcrumbs";
import { crmColors } from "./styles";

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

  return (
    <header
      className="stack"
      style={{
        gap: 8,
        paddingBottom: 12,
        borderBottom: `1px solid ${crmColors.border}`,
        ...style,
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? <CrmBreadcrumbs items={breadcrumbs} /> : null}

      {backHref ? (
        <Link href={backHref} className="crm-focusable" style={{ fontSize: 13 }}>
          ← {backLabel ?? t("crm.common.back")}
        </Link>
      ) : null}

      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}
      >
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}>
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
          <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
            {actions}
          </div>
        ) : null}
      </div>

      {meta ? (
        <div className="row" style={{ gap: 16, fontSize: 12, color: crmColors.textMuted }}>
          {meta}
        </div>
      ) : null}
    </header>
  );
}

export default CrmPageHeader;
