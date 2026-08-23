"use client";

// Сарлавҳаи ягонаи саҳифаҳои модули таҷҳизот — дар як саҳифа ЯК `<h1>`.
// Компонент ҳеҷ маълумот намегирад ва ҳеҷ иҷозатро намесанҷад: тугмаҳо
// ҳамчун `actions` аз берун меоянд (ҳамон қарордоди Phase 5).
//
// Зинанизом: breadcrumb (12px) → бозгашт → унвон 24px/600 + плейтҳо → амалҳо
// дар рост → мета 12px; хати поёнии 1px.

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { equipmentColors, useEquipmentSharedStyles } from "../styles";

export interface EquipmentBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface EquipmentPageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly EquipmentBreadcrumbItem[];
  badges?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  backHref?: string;
  backLabel?: string;
  titleId?: string;
  style?: CSSProperties;
}

export function EquipmentPageHeader({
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
}: EquipmentPageHeaderProps) {
  const { t } = useLocale();
  useEquipmentSharedStyles();

  return (
    <header
      className="stack"
      style={{
        gap: 10,
        paddingBottom: 16,
        borderBottom: `1px solid ${equipmentColors.border}`,
        ...style,
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("equipment.common.breadcrumbs")}>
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
              color: equipmentColors.textMuted,
            }}
          >
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li
                  key={`${item.label}-${index}`}
                  style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}
                >
                  {item.href && !last ? (
                    <Link
                      href={item.href}
                      className="bhe-focusable"
                      style={{ color: equipmentColors.textMuted }}
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={last ? "page" : undefined}
                      style={last ? { color: equipmentColors.textStrong, fontWeight: 500 } : undefined}
                    >
                      {item.label}
                    </span>
                  )}
                  {last ? null : (
                    <span aria-hidden="true" style={{ color: equipmentColors.borderStrong }}>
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
            className="bhe-focusable"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, color: equipmentColors.textMuted }}
          >
            <IconBack size={16} />
            <span>{backLabel ?? t("equipment.common.back")}</span>
          </Link>
        </div>
      ) : null}

      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}
      >
        <div className="stack" style={{ gap: 6, minWidth: 0, flex: "1 1 320px" }}>
          <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
            <h1
              id={titleId}
              style={{
                margin: 0,
                fontSize: bhFont.size.pageTitle,
                lineHeight: 1.25,
                fontWeight: 600,
                letterSpacing: "-0.01em",
                overflowWrap: "anywhere",
              }}
            >
              {title}
            </h1>
            {badges}
          </div>
          {subtitle ? (
            <p className="muted" style={{ margin: 0, fontSize: 14, maxWidth: 720 }}>
              {subtitle}
            </p>
          ) : null}
        </div>

        {actions ? (
          <div
            className="row"
            style={{ gap: 8, justifyContent: "flex-end", flexWrap: "wrap", flex: "0 0 auto" }}
          >
            {actions}
          </div>
        ) : null}
      </div>

      {meta ? (
        <div
          className="row"
          style={{ gap: 14, fontSize: 12, color: equipmentColors.textMuted, flexWrap: "wrap" }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

export default EquipmentPageHeader;
