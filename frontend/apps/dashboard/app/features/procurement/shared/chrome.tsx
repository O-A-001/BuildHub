"use client";

// «Хроми» саҳифаҳои таъминот: сарлавҳа, контейнери филтрҳо ва нишонаи ҳолат.
// Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ дархосту иҷозат.

import Link from "next/link";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconBack, IconFilter, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  PROCUREMENT_STATUS_TONES,
  PROCUREMENT_TONES,
  badgeStyle,
  procurementColors,
  toneFromMap,
  useProcurementSharedStyles,
  type ProcurementTone,
} from "./styles";
import { hydratedAttribute, useHydrated } from "./primitives";

// --- сарлавҳаи саҳифа --------------------------------------------------------

export interface ProcurementBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface ProcurementPageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly ProcurementBreadcrumbItem[];
  badges?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  backHref?: string;
  backLabel?: string;
  titleId?: string;
  style?: CSSProperties;
}

/**
 * Дар як саҳифа ЯК `<h1>` — маҳз ҳамин ҷо.
 * Зинанизом: breadcrumb (12px) → бозгашт → унвон 24px/600 + плейтҳо → амалҳо
 * дар рост → мета 12px; хати поёнии 1px.
 */
export function ProcurementPageHeader({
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
}: ProcurementPageHeaderProps) {
  const { t } = useLocale();
  useProcurementSharedStyles();

  return (
    <header
      className="stack"
      style={{
        gap: 10,
        paddingBottom: 16,
        borderBottom: `1px solid ${procurementColors.border}`,
        ...style,
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("procurement.common.breadcrumbs")}>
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
              color: procurementColors.textMuted,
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
                      className="bhp-focusable"
                      style={{ color: procurementColors.textMuted }}
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={last ? "page" : undefined}
                      style={
                        last
                          ? { color: procurementColors.textStrong, fontWeight: 500 }
                          : undefined
                      }
                    >
                      {item.label}
                    </span>
                  )}
                  {last ? null : (
                    <span aria-hidden="true" style={{ color: procurementColors.borderStrong }}>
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
            className="bhp-focusable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: procurementColors.textMuted,
            }}
          >
            <IconBack size={16} />
            <span>{backLabel ?? t("procurement.common.back")}</span>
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
          style={{ gap: 14, fontSize: 12, color: procurementColors.textMuted, flexWrap: "wrap" }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// --- контейнери филтрҳо ------------------------------------------------------

export interface ProcurementFiltersProps {
  children: ReactNode;
  summary?: string;
  /** Шумораи филтрҳои фаъол (аз `useProcurementList().activeFilterCount`). */
  activeCount?: number;
  onClear?: () => void;
  /** Блоки ҳамеша намоён (одатан ҷустуҷӯ) — берун аз `<details>`. */
  toolbar?: ReactNode;
  actions?: ReactNode;
  defaultOpen?: boolean;
  disabled?: boolean;
  id?: string;
  style?: CSSProperties;
}

/** `<details>` бо аломати `data-hydrated` — ҳамон дарси E2E-и Phase 2. */
export function ProcurementFilters({
  children,
  summary,
  activeCount = 0,
  onClear,
  toolbar,
  actions,
  defaultOpen = false,
  disabled = false,
  id,
  style,
}: ProcurementFiltersProps) {
  const { t } = useLocale();
  useProcurementSharedStyles();
  const generatedId = useId();
  const regionId = id ?? `procurement-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const hydrated = useHydrated();

  const hasActive = activeCount > 0;
  const summaryText = summary ?? t("procurement.common.filters");
  const activeText = `${t("procurement.common.activeFilters")}: ${activeCount}`;

  return (
    <section
      aria-label={t("procurement.common.filters")}
      className="stack"
      style={{ gap: 10, ...style }}
    >
      {toolbar ? (
        <div className="row" style={{ gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          {toolbar}
        </div>
      ) : null}

      <details
        id={regionId}
        className="bhp-filters"
        data-hydrated={hydratedAttribute(hydrated)}
        data-active-filters={activeCount}
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary
          className="bhp-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
        >
          <IconFilter size={16} />
          <span>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: PROCUREMENT_TONES.accent.background,
                color: PROCUREMENT_TONES.accent.color,
                borderColor: PROCUREMENT_TONES.accent.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
          <div className="bhp-grid-3">{children}</div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bh-btn bhp-focusable"
                  data-variant="ghost"
                  data-size="sm"
                  onClick={onClear}
                  disabled={disabled || !hasActive}
                >
                  {t("procurement.common.clearFilters")}
                </button>
              ) : null}
              {actions}
            </div>
          ) : null}
        </div>
      </details>
    </section>
  );
}

// --- нишонаи ҳолат -----------------------------------------------------------

export interface ProcurementStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте `label` набошад. */
  labelKey?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n, масалан `procurement.orderStatus`. */
  namespace?: string;
  tone?: ProcurementTone;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

/** §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист. */
export function ProcurementStatusBadge({
  label,
  labelKey,
  code,
  namespace = "procurement.supplierStatus",
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: ProcurementStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(PROCUREMENT_STATUS_TONES, code);
  const palette = PROCUREMENT_TONES[resolvedTone];

  const key = labelKey ?? (code ? `${namespace}.${code}` : null);
  const text = label ?? (key ? t(key) : t("procurement.common.unknown"));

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
      {suffix}
    </span>
  );
}
