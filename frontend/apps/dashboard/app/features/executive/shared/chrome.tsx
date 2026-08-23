"use client";

// «Хроми» саҳифаҳои роҳбарӣ: сарлавҳа, навори филтрҳо, корти KPI, шабакаи
// кортҳо ва табҳо. Ҳамаашон презентатсионианд — маълумот аз prop, ҳеҷ
// дархосту иҷозат.
//
// *** РАҚАМ ҲАМЕША ТАЙЁР МЕОЯД ***
// `KPICard.value` `ReactNode`-и АЛЛАКАЙ форматшуда аст. Ин ҷо ҳеҷ ҷамъ, ҳеҷ
// тақсим ва ҳеҷ табдили `Decimal` ба `number` нест — вагарна ду корт бо ду
// қоидаи мудаввар кардан ду ҳақиқат месохтанд.

import Link from "next/link";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  IconBack,
  IconFilter,
  IconTrendDown,
  IconTrendFlat,
  IconTrendUp,
  bhRadius,
} from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_TONES,
  TARGET_STATUS_TONES,
  badgeStyle,
  executiveColors,
  useExecutiveSharedStyles,
  type ExecutiveTone,
} from "./styles";
import { ExecutiveStatusBadge, hydratedAttribute, useHydrated } from "./primitives";
import { EXECUTIVE_NAMESPACES } from "./constants";

// =============================================================================
// 1. Сарлавҳаи саҳифа
// =============================================================================

export interface ExecutiveBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҶОРӢ (бе истинод). */
  href?: string;
}

export interface ExecutivePageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly ExecutiveBreadcrumbItem[];
  badges?: ReactNode;
  /** Тугмаҳои амал: содирот, навсозӣ, интихоби давра. */
  actions?: ReactNode;
  meta?: ReactNode;
  backHref?: string;
  backLabel?: string;
  titleId?: string;
  style?: CSSProperties;
}

/** Дар як саҳифа ЯК `<h1>` — маҳз ҳамин ҷо. */
export function ExecutivePageHeader({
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
}: ExecutivePageHeaderProps) {
  const { t } = useLocale();
  useExecutiveSharedStyles();

  return (
    <header className="bh-page-header" style={style}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("executive.common.breadcrumbs")}>
          <ol className="bh-breadcrumb">
            {breadcrumbs.map((item, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li
                  key={`${item.label}-${index}`}
                  style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}
                >
                  {item.href && !last ? (
                    <Link href={item.href} className="bhx-focusable">
                      {item.label}
                    </Link>
                  ) : (
                    <span aria-current={last ? "page" : undefined}>{item.label}</span>
                  )}
                  {last ? null : (
                    <span aria-hidden="true" style={{ color: executiveColors.borderStrong }}>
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
            className="bhx-focusable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: executiveColors.textMuted,
              textDecoration: "none",
            }}
          >
            <IconBack size={16} />
            {backLabel ?? t("executive.common.back")}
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
            <h1 id={titleId}>{title}</h1>
            {badges}
          </div>
          {subtitle ? (
            <p style={{ margin: 0, fontSize: 14, color: executiveColors.textMuted, maxWidth: 720 }}>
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
            color: executiveColors.textMuted,
          }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// =============================================================================
// 2. Навори филтрҳо
// =============================================================================

export interface ExecutiveFilterFieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  children: (ids: { describedBy: string | undefined }) => ReactNode;
  style?: CSSProperties;
}

/** Ҷуфти «label + control» бо пайванди пурраи ARIA. */
export function ExecutiveFilterField({
  label,
  htmlFor,
  hint,
  children,
  style,
}: ExecutiveFilterFieldProps) {
  const generated = useId();
  const hintId = `${htmlFor}-hint-${generated}`;
  const describedBy = hint ? hintId : undefined;

  return (
    <div className="stack" style={{ gap: 6, minWidth: 0, ...style }}>
      <label
        htmlFor={htmlFor}
        style={{
          fontSize: 13,
          fontWeight: 600,
          lineHeight: "18px",
          color: executiveColors.textStrong,
        }}
      >
        {label}
      </label>
      {children({ describedBy })}
      {hint ? (
        <span id={hintId} className="muted" style={{ fontSize: 12 }}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export interface ExecutiveFilterBarProps {
  children: ReactNode;
  summary?: string;
  /** Шумораи филтрҳои фаъол (аз `useExecutiveList().activeFilterCount`). */
  activeCount?: number;
  onClear?: () => void;
  /** Блоки ҳамеша намоён (одатан давра ва ҷустуҷӯ) — берун аз `<details>`. */
  toolbar?: ReactNode;
  actions?: ReactNode;
  defaultOpen?: boolean;
  disabled?: boolean;
  id?: string;
  style?: CSSProperties;
}

/**
 * `<details>` бо аломати `data-hydrated` — ҳамон дарси E2E-и Phase 2.
 *
 * Давра ва ҷустуҷӯ дар `toolbar` (ҳамеша намоён) мемонанд: онҳо филтри
 * «пинҳонӣ» нестанд, балки контексти ҳар рақами саҳифаанд.
 */
export function ExecutiveFilterBar({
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
}: ExecutiveFilterBarProps) {
  const { t } = useLocale();
  useExecutiveSharedStyles();
  const generatedId = useId();
  const regionId = id ?? `executive-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const hydrated = useHydrated();

  const hasActive = activeCount > 0;
  const summaryText = summary ?? t("executive.common.filters");
  const activeText = `${t("executive.common.activeFilters")}: ${activeCount}`;

  return (
    <section
      aria-label={t("executive.common.filters")}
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
        data-hydrated={hydratedAttribute(hydrated)}
        data-active-filters={activeCount}
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
        style={{
          border: `1px solid ${executiveColors.border}`,
          borderRadius: bhRadius.lg,
          background: executiveColors.surfaceMuted,
          padding: "8px 12px",
        }}
      >
        <summary
          className="bhx-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 28,
            color: executiveColors.textStrong,
          }}
        >
          <span style={{ color: executiveColors.textMuted, display: "inline-flex" }}>
            <IconFilter size={16} />
          </span>
          <span style={{ fontWeight: 600 }}>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: EXECUTIVE_TONES.accent.background,
                color: EXECUTIVE_TONES.accent.color,
                borderColor: EXECUTIVE_TONES.accent.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div
          className="stack"
          style={{
            gap: 12,
            paddingTop: 12,
            marginTop: 8,
            borderTop: `1px solid ${executiveColors.border}`,
          }}
        >
          <div className="bhx-grid-3">{children}</div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="secondary"
                  data-size="sm"
                  onClick={onClear}
                  disabled={disabled || !hasActive}
                >
                  {t("executive.common.action.clearFilters")}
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

// =============================================================================
// 3. Корти KPI
// =============================================================================

export type KPIDeltaDirection = "up" | "down" | "flat";

const DELTA_KEYS: Readonly<Record<KPIDeltaDirection, string>> = {
  up: "executive.common.delta.up",
  down: "executive.common.delta.down",
  flat: "executive.common.delta.flat",
};

export interface KPICardProps {
  label: string;
  /** Қимати АЛЛАКАЙ форматшуда — ҳисоб дар клиент мамнӯъ аст. */
  value: ReactNode;
  /** Шарҳи истилоҳ; зери рақам ҳам дида мешавад, на танҳо дар `title`. */
  hint?: string;
  tone?: ExecutiveTone;
  /**
   * Drill-down: тамоми корт ба саҳифаи тафсилот мебарад. Роҳ ҳамеша аз
   * `executiveRoutes` меояд.
   */
  href?: string;
  /** Фарқи мутлақ нисбат ба давраи гузашта — сатри АЛЛАКАЙ форматшуда. */
  delta?: ReactNode;
  /** Ҳамон фарқ бо фоиз — низ форматшуда. */
  deltaPercent?: ReactNode;
  /**
   * Самти фарқ. АЛОҲИДА аз матн меояд, зеро сатри форматшуда («+12,5%») аз
   * рӯи аломат хонда намешавад: дар ru/tg ҷудокунандаи касрӣ вергул аст ва
   * `parseFloat` дар ин ҷо хатогӣ месохт. Ғайр аз ин «камшавии хароҷот» —
   * хабари ХУБ аст, ва танҳо даъваткунанда инро медонад.
   */
  deltaDirection?: KPIDeltaDirection;
  /** `true` агар самти `down` хабари хуб бошад (хароҷот, қарз, нуқс). */
  invertDeltaTone?: boolean;
  /** Коди `executive.targetStatus.*` — нишонаи «мувофиқи ҳадаф». */
  targetStatus?: string | null;
  badge?: ReactNode;
  style?: CSSProperties;
}

function deltaTone(direction: KPIDeltaDirection, invert: boolean): ExecutiveTone {
  if (direction === "flat") return "neutral";
  const good = invert ? direction === "down" : direction === "up";
  return good ? "success" : "danger";
}

/** Икони самт — ҳамеша `aria-hidden`; самт бо МАТН низ гуфта мешавад (§28). */
function DeltaIcon({ direction }: { direction: KPIDeltaDirection }) {
  if (direction === "up") return <IconTrendUp size={14} />;
  if (direction === "down") return <IconTrendDown size={14} />;
  return <IconTrendFlat size={14} />;
}

/**
 * Як рақами ҷамъбаст.
 *
 * Кортҳо ҳеҷ гоҳ дар клиент ҷамъ намешаванд — ҳар рақам як майдони ҷавоби
 * сервер аст. Агар `href` дода шавад, тамоми корт истинод мешавад: роҳбар
 * рақами ғайриодиро мебинад ва ҳамон лаҳза ба тафсилот меравад (§88).
 *
 * Тасмаи 3px-и чап оҳанги кортро мегӯяд (аксент барои корти бетараф); ранг
 * танҳо такрори визуалист — ҳолат бо нишонаи матнӣ ҳам ҳаст.
 */
export function KPICard({
  label,
  value,
  hint,
  tone = "neutral",
  href,
  delta,
  deltaPercent,
  deltaDirection,
  invertDeltaTone = false,
  targetStatus,
  badge,
  style,
}: KPICardProps) {
  const { t } = useLocale();
  useExecutiveSharedStyles();
  const stripe = tone === "neutral" ? executiveColors.accent : EXECUTIVE_TONES[tone].dot;
  const deltaColor =
    deltaDirection === undefined
      ? executiveColors.textMuted
      : deltaDirection === "flat"
        ? executiveColors.textMuted
        : deltaTone(deltaDirection, invertDeltaTone) === "success"
          ? executiveColors.positive
          : executiveColors.danger;

  const body = (
    <div className="bhx-kpi" data-tone={tone} style={{ borderLeftColor: stripe, ...style }}>
      <span className="bhx-kpi-label">{label}</span>
      <span className="bhx-kpi-value">{value}</span>

      {delta !== undefined || deltaPercent !== undefined ? (
        <span
          className="row"
          style={{ gap: 6, flexWrap: "wrap", fontSize: 12, fontWeight: 600, color: deltaColor }}
        >
          {deltaDirection ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <DeltaIcon direction={deltaDirection} />
              {/* Самт бо МАТН низ гуфта мешавад — на танҳо бо ранг (§28). */}
              <span>{t(DELTA_KEYS[deltaDirection])}</span>
            </span>
          ) : null}
          {delta !== undefined ? <span>{delta}</span> : null}
          {deltaPercent !== undefined ? <span>{deltaPercent}</span> : null}
          <span className="muted" style={{ fontWeight: 400 }}>
            {t("executive.common.vsPrevious")}
          </span>
        </span>
      ) : null}

      {targetStatus ? (
        <span style={{ display: "flex" }}>
          <ExecutiveStatusBadge
            code={targetStatus}
            namespace={EXECUTIVE_NAMESPACES.targetStatus}
            toneMap={TARGET_STATUS_TONES}
            title={t("executive.common.vsTarget")}
          />
        </span>
      ) : null}

      {badge}

      {hint ? (
        <span className="muted" style={{ fontSize: 12 }}>
          {hint}
        </span>
      ) : null}
    </div>
  );

  if (href === undefined) return body;

  return (
    <Link href={href} className="bhx-kpi-link bhx-focusable">
      {body}
    </Link>
  );
}

export interface KPIGridProps {
  children: ReactNode;
  /** Эзоҳ (масалан «ин рақамҳо ҷамъ намешаванд») — зери шабака. */
  footnote?: string;
  style?: CSSProperties;
}

export function KPIGrid({ children, footnote, style }: KPIGridProps) {
  return (
    <div className="stack" style={{ gap: 8, ...style }}>
      <div className="bhx-kpi-grid">{children}</div>
      {footnote ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {footnote}
        </p>
      ) : null}
    </div>
  );
}

// =============================================================================
// 4. Табҳо
// =============================================================================

export interface ExecutiveTabItem {
  id: string;
  label: string;
}

export interface ExecutiveTabsProps {
  tabs: readonly ExecutiveTabItem[];
  active: string;
  onSelect: (id: string) => void;
  /** Номи гурӯҳи табҳо барои screen reader. */
  label: string;
  style?: CSSProperties;
}

/**
 * Навори табҳои сабук (ARIA tablist). Панелро худи даъваткунанда render
 * мекунад; ин ҷо танҳо навор ва ҳолати интихобшуда.
 */
export function ExecutiveTabs({ tabs, active, onSelect, label, style }: ExecutiveTabsProps) {
  useExecutiveSharedStyles();
  const generatedId = useId();
  return (
    <div role="tablist" aria-label={label} className="bhx-tabs" style={style}>
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`executive-tab-${generatedId}-${tab.id}`}
            aria-selected={selected}
            className="bhx-tab bhx-focusable"
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
