"use client";

// Компонентҳои ПРЕЗЕНТАТСИОНИИ муштараки модули анбор (Phase 6).
//
// Ҳамаи онҳо маълумотро ҳамчун prop мегиранд ва ҲЕҶ дархост намефиристанд,
// ҲЕҶ иҷозат намесанҷанд (ба ҷуз `WarehouseGuard`, ки маҳз барои ҳамин аст) ва
// ҳолати доменро нигоҳ намедоранд — ҳамон сарҳади Phase 5, ки ба як компонент
// имкон медиҳад дар ҳамаи бахшҳои анбор бе тағйир кор кунад.
//
// Намуд — «рақам аввал»: миқдорҳо tabular ва дар рост, плейтҳои навъи ҳаракат,
// сатҳи захира ҳамчун хати борик дар трекки фурӯрафта. Ранг ҳеҷ гоҳ ягона
// ҳомили маъно нест (§28).

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent,
  MouseEvent,
  ReactNode,
  SyntheticEvent,
} from "react";
import { useAuth } from "@buildhub/auth";
import {
  BH_TONES,
  IconBack,
  IconChevronLeft,
  IconChevronRight,
  IconError,
  IconFilter,
  IconInbox,
  IconLock,
  IconRefresh,
  IconSearch,
  IconWarning,
  bhFont,
  controlStyle as bhControlStyle,
} from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { isStaleVersionError, warehouseRequestId } from "./errors";
import {
  WAREHOUSE_STATUS_TONES,
  WAREHOUSE_TONES,
  badgeStyle,
  panelStyle,
  srOnly,
  toneFromMap,
  useWarehouseSharedStyles,
  warehouseColors,
  type WarehouseTone,
} from "./styles";

// =============================================================================
// Скелет ва ҳолати боркунӣ
// =============================================================================

export interface WarehouseSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет — ҳамеша `aria-hidden`; матни зинда дар `role="status"`. */
export function WarehouseSkeleton({ width = "100%", height = 12, style }: WarehouseSkeletonProps) {
  useWarehouseSharedStyles();
  return <span className="bhw-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export interface WarehouseLoadingStateProps {
  label?: string;
  rows?: number;
  panel?: boolean;
  style?: CSSProperties;
}

export function WarehouseLoadingState({
  label,
  rows = 3,
  panel = false,
  style,
}: WarehouseLoadingStateProps) {
  const { t } = useLocale();
  useWarehouseSharedStyles();
  const text = label ?? t("warehouse.common.loading");
  const count = Math.max(1, rows);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="stack"
      style={{ gap: 10, ...(panel ? panelStyle : null), ...style }}
    >
      {Array.from({ length: count }, (_unused, index) => (
        <WarehouseSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: warehouseColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// Ҳолати холӣ
// =============================================================================

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр ҳеҷ чиз нагузошт. */
export type WarehouseEmptyVariant = "empty" | "noResults";

export interface WarehouseEmptyStateProps {
  variant?: WarehouseEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function WarehouseEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: WarehouseEmptyStateProps) {
  const { t } = useLocale();
  useWarehouseSharedStyles();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "warehouse.common.noResults" : "warehouse.common.emptyTitle");
  const resolvedHint =
    hint ??
    t(variant === "noResults" ? "warehouse.common.noResultsHint" : "warehouse.common.emptyHint");

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: warehouseColors.textMuted,
        ...style,
      }}
    >
      {compact ? null : (
        <span className="bhw-empty-mark" aria-hidden="true">
          {variant === "noResults" ? <IconSearch size={22} /> : <IconInbox size={22} />}
        </span>
      )}
      <p
        style={{
          margin: 0,
          fontSize: compact ? 14 : bhFont.size.cardTitle,
          fontWeight: 600,
          color: warehouseColors.text,
        }}
      >
        {resolvedTitle}
      </p>
      {resolvedHint === "" ? null : (
        <p className="muted" style={{ margin: 0, maxWidth: 420, fontSize: 13 }}>
          {resolvedHint}
        </p>
      )}
      {action ? (
        <div className="row" style={{ justifyContent: "center", marginTop: 4 }}>
          {action}
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// Ҳолати хато
// =============================================================================

export type WarehouseErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<Record<WarehouseErrorVariant, { title: string; hint: string }>> =
  {
    error: { title: "warehouse.common.errorTitle", hint: "warehouse.common.errorHint" },
    forbidden: { title: "warehouse.common.forbiddenTitle", hint: "warehouse.common.forbiddenHint" },
    notFound: { title: "warehouse.common.notFoundTitle", hint: "warehouse.common.notFoundHint" },
    // 422: «такрор» бемаъно аст — корбар бояд маълумотро тағйир диҳад.
    businessRule: { title: "warehouse.common.ruleTitle", hint: "warehouse.common.ruleHint" },
  };

export interface WarehouseErrorStateProps {
  variant?: WarehouseErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useWarehouseError().message`). */
  message?: string | null;
  hint?: string;
  /** `request_id` — бе он дастгирӣ сатри логро намеёбад. */
  requestId?: string | null;
  requiredPermission?: string | null;
  details?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

/** Панели хато — хати 3px-и сурх дар чап; `request_id` дар `<code>` мемонад. */
export function WarehouseErrorState({
  variant = "error",
  title,
  message,
  hint,
  requestId,
  requiredPermission,
  details,
  onRetry,
  retryLabel,
  action,
  compact = false,
  style,
}: WarehouseErrorStateProps) {
  const { t } = useLocale();
  useWarehouseSharedStyles();
  const keys = ERROR_VARIANT_KEYS[variant];
  const stripe = variant === "businessRule" ? BH_TONES.warning.dot : warehouseColors.danger;

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{
        gap: 6,
        padding: compact ? "10px 14px" : "16px 18px",
        border: `1px solid ${warehouseColors.border}`,
        borderLeft: `3px solid ${stripe}`,
        borderRadius: 8,
        background: warehouseColors.surface,
        ...style,
      }}
    >
      <p
        style={{
          margin: 0,
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontWeight: 600,
          fontSize: compact ? 14 : bhFont.size.cardTitle,
          color: warehouseColors.text,
        }}
      >
        <span style={{ color: stripe, display: "inline-flex", flex: "0 0 auto" }}>
          {variant === "forbidden" ? <IconLock size={16} /> : <IconError size={16} />}
        </span>
        <span>{title ?? t(keys.title)}</span>
      </p>
      {message ? <p style={{ margin: 0, fontSize: 14 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("warehouse.errors.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("warehouse.errors.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          {onRetry ? (
            <button
              type="button"
              className="bh-btn bhw-focusable"
              data-variant="secondary"
              data-size="sm"
              onClick={onRetry}
            >
              <IconRefresh size={14} />
              {retryLabel ?? t("warehouse.common.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// Майдони форма
// =============================================================================

export type WarehouseFieldErrors = Record<string, string>;

export interface WarehouseFieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string | undefined;
  required?: boolean;
  children: (ids: {
    describedBy: string | undefined;
    invalid: boolean;
    required: boolean;
  }) => ReactNode;
  style?: CSSProperties;
}

/** Ҷуфти «label + control» бо пайванди пурраи ARIA (hint + хато). */
export function WarehouseField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: WarehouseFieldProps) {
  const { t } = useLocale();
  const generated = useId();
  const hintId = `${htmlFor}-hint-${generated}`;
  const errorId = `${htmlFor}-error-${generated}`;

  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="stack" style={{ gap: 6, minWidth: 0, ...style }}>
      <label
        htmlFor={htmlFor}
        style={{ fontSize: 13, fontWeight: 600, lineHeight: "18px", color: warehouseColors.textStrong }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: warehouseColors.accentText }}>
              *
            </span>
            <span style={srOnly}>{t("warehouse.common.required")}</span>
          </>
        ) : null}
      </label>

      {children({ describedBy, invalid: Boolean(error), required })}

      {hint ? (
        <span id={hintId} className="muted" style={{ fontSize: 12 }}>
          {hint}
        </span>
      ) : null}

      {error ? (
        <span
          id={errorId}
          role="alert"
          style={{ fontSize: 12, color: warehouseColors.danger, fontWeight: 600 }}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Услуби ягонаи унсури воридот; ҳангоми хато сарҳад сурх мешавад. */
export function controlStyle(invalid: boolean): CSSProperties {
  return bhControlStyle(invalid);
}

/** Оё компонент дар браузер зинда шуд (hydration тамом)? */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

export function hydratedAttribute(hydrated: boolean): "true" | "false" {
  return hydrated ? "true" : "false";
}

// =============================================================================
// Тафсилот, бахш, KPI ва нишондиҳандаҳои миқдор
// =============================================================================

export interface WarehouseSectionProps {
  title: string;
  children: ReactNode;
  /** Амалҳо дар рости сарлавҳа (истинод, тугмаи дуюмдараҷа). */
  actions?: ReactNode;
  subtitle?: string;
  id?: string;
  "aria-label"?: string;
  style?: CSSProperties;
}

/** Панели бахш — ҳошияи 1px, радиуси 8, сарлавҳаи 15px/600 (h2). */
export function WarehouseSection({
  title,
  children,
  actions,
  subtitle,
  id,
  style,
  ...rest
}: WarehouseSectionProps) {
  useWarehouseSharedStyles();
  return (
    <section id={id} className="stack" style={{ ...panelStyle, gap: 12, ...style }} {...rest}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, lineHeight: 1.4 }}>{title}</h2>
          {subtitle ? (
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="row" style={{ gap: 8, flex: "0 0 auto" }}>
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export interface WarehouseKpiProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: WarehouseTone;
  /** Бо `href` корт истинод мешавад (обзор → бахш). */
  href?: string;
  style?: CSSProperties;
}

/** Корти рақам — хати 3px дар чап, тамғаи 12px болохат, қимати 28px tabular. */
export function WarehouseKpi({ label, value, hint, tone, href, style }: WarehouseKpiProps) {
  useWarehouseSharedStyles();
  const stripe = tone ? BH_TONES[tone].dot : warehouseColors.accent;
  const body = (
    <>
      <span className="bhw-kpi-label">{label}</span>
      <span className="bhw-kpi-value">{value}</span>
      {hint ? <span style={{ fontSize: 12, color: warehouseColors.textMuted }}>{hint}</span> : null}
    </>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="bhw-kpi bhw-focusable"
        style={{ borderLeftColor: stripe, ...style }}
      >
        {body}
      </Link>
    );
  }
  return (
    <div className="bhw-kpi" style={{ borderLeftColor: stripe, ...style }}>
      {body}
    </div>
  );
}

export interface WarehouseQuantityProps {
  /** Матни тайёр (`formatQuantity(...)`) — ин ҷо ҳеҷ ҳисоб нест. */
  children: ReactNode;
  /** Аломати самт — танҳо ранг; матн аллакай `-`/`+` дорад. */
  sign?: "positive" | "negative";
  strong?: boolean;
  style?: CSSProperties;
}

/** Миқдор — рақамҳои tabular; ранг танҳо такрори аломати матн аст (§28). */
export function WarehouseQuantity({ children, sign, strong = false, style }: WarehouseQuantityProps) {
  useWarehouseSharedStyles();
  return (
    <span className="bhw-qty" data-sign={sign} style={{ fontWeight: strong ? 600 : undefined, ...style }}>
      {children}
    </span>
  );
}

export interface WarehouseLevelBarProps {
  /** Қисмати пур (0…1) — аз рақамҳои АЛЛАКАЙ мавҷуда; ҳеҷ ҳисоби доменӣ. */
  ratio: number;
  /** Матн барои screen reader, масалан «100 аз 120». */
  valueText: string;
  label: string;
  tone?: WarehouseTone;
  style?: CSSProperties;
}

/** Хати борики сатҳи захира дар трекки фурӯрафта; маъно аз `aria-valuetext`. */
export function WarehouseLevelBar({ ratio, valueText, label, tone, style }: WarehouseLevelBarProps) {
  useWarehouseSharedStyles();
  const clamped = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  return (
    <span
      className="bhw-level"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      aria-valuetext={valueText}
      data-tone={tone}
      style={style}
    >
      <span style={{ width: `${clamped * 100}%` }} />
    </span>
  );
}

// =============================================================================
// Сарлавҳаи саҳифа
// =============================================================================

export interface WarehouseBreadcrumbItem {
  label: string;
  /** `undefined` = унсури ҷорӣ (бе истинод). */
  href?: string;
}

export interface WarehousePageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly WarehouseBreadcrumbItem[];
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
export function WarehousePageHeader({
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
}: WarehousePageHeaderProps) {
  const { t } = useLocale();
  useWarehouseSharedStyles();

  return (
    <header
      className="stack"
      style={{ gap: 10, paddingBottom: 16, borderBottom: `1px solid ${warehouseColors.border}`, ...style }}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={t("warehouse.common.breadcrumbs")}>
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
              color: warehouseColors.textMuted,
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
                      className="bhw-focusable"
                      style={{ color: warehouseColors.textMuted }}
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={last ? "page" : undefined}
                      style={last ? { color: warehouseColors.textStrong, fontWeight: 500 } : undefined}
                    >
                      {item.label}
                    </span>
                  )}
                  {last ? null : (
                    <span aria-hidden="true" style={{ color: warehouseColors.borderStrong }}>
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
            className="bhw-focusable"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, color: warehouseColors.textMuted }}
          >
            <IconBack size={16} />
            <span>{backLabel ?? t("warehouse.common.back")}</span>
          </Link>
        </div>
      ) : null}

      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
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
          <div className="row" style={{ gap: 8, justifyContent: "flex-end", flexWrap: "wrap", flex: "0 0 auto" }}>
            {actions}
          </div>
        ) : null}
      </div>

      {meta ? (
        <div className="row" style={{ gap: 14, fontSize: 12, color: warehouseColors.textMuted, flexWrap: "wrap" }}>
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// =============================================================================
// Панели филтрҳо
// =============================================================================

export interface WarehouseFiltersProps {
  children: ReactNode;
  summary?: string;
  /** Шумораи филтрҳои фаъол (аз `useWarehouseList().activeFilterCount`). */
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

/**
 * `<details>` бо аломати `data-hydrated` — дарси CI-и Phase 2: тест бояд
 * интизори `[data-hydrated="true"]` шавад, вагарна воридоти пеш аз hydration
 * гум мешавад. Шумораи филтрҳои фаъол ҳамеша МАТН аст (§28).
 */
export function WarehouseFilters({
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
}: WarehouseFiltersProps) {
  const { t } = useLocale();
  useWarehouseSharedStyles();
  const generatedId = useId();
  const regionId = id ?? `warehouse-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const hydrated = useHydrated();

  const hasActive = activeCount > 0;
  const summaryText = summary ?? t("warehouse.common.filters");
  const activeText = `${t("warehouse.common.activeFilters")}: ${activeCount}`;

  return (
    <section aria-label={t("warehouse.common.filters")} className="stack" style={{ gap: 10, ...style }}>
      {toolbar ? (
        <div className="row" style={{ gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          {toolbar}
        </div>
      ) : null}

      <details
        id={regionId}
        className="bhw-filters"
        data-hydrated={hydratedAttribute(hydrated)}
        data-active-filters={activeCount}
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary
          className="bhw-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
        >
          <IconFilter size={16} />
          <span>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: WAREHOUSE_TONES.accent.background,
                color: WAREHOUSE_TONES.accent.color,
                borderColor: WAREHOUSE_TONES.accent.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
          <div className="bhw-grid-3">{children}</div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bh-btn bhw-focusable"
                  data-variant="ghost"
                  data-size="sm"
                  onClick={onClear}
                  disabled={disabled || !hasActive}
                >
                  {t("warehouse.common.clearFilters")}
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
// Нишонаи ҳолат
// =============================================================================

export interface WarehouseStatusBadgeProps {
  /** Матни тайёр — афзалияти аввал. */
  label?: string;
  labelKey?: string;
  /** Коди мошинии ҳолат (`draft`, `posted`, …). */
  code?: string | null;
  /**
   * Namespace-и i18n: `warehouse.movementStatus`, `warehouse.issueStatus` ва ғ.
   * Як код (`draft`) дар чанд домен маънои гуногун дорад — namespace ҳатмист.
   */
  namespace: string;
  tone?: WarehouseTone;
  toneMap?: Readonly<Record<string, WarehouseTone>>;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

/** §28: ҳолат ҳеҷ гоҳ танҳо бо ранг — матн ҲАМЕША render мешавад. */
export function WarehouseStatusBadge({
  label,
  labelKey,
  code,
  namespace,
  tone,
  toneMap = WAREHOUSE_STATUS_TONES,
  withDot = true,
  title,
  suffix,
  style,
}: WarehouseStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(toneMap, code);
  const palette = WAREHOUSE_TONES[resolvedTone];

  const key = labelKey ?? (code ? `${namespace}.${code}` : null);
  const text = label ?? (key ? t(key) : t("warehouse.common.unknown"));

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
          style={{ width: 6, height: 6, borderRadius: 999, background: palette.dot, flex: "0 0 auto" }}
        />
      ) : null}
      <span>{text}</span>
      {suffix}
    </span>
  );
}

// =============================================================================
// Ҷадвал ва саҳифабандӣ
// =============================================================================

export interface WarehouseColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг сутун умуман намоён намешавад. */
  hideOnMobile?: boolean;
  numeric?: boolean;
  width?: number | string;
}

export interface WarehouseTableProps<TRow> {
  columns: ReadonlyArray<WarehouseColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҳатмист. */
  caption: string;
  loading?: boolean;
  skeletonRows?: number;
  rowTone?: (row: TRow) => string | undefined;
  style?: CSSProperties;
}

/**
 * Ҷадвали responsive дар контейнери scroll-дор; дар телефон ҳар сатр корт
 * мешавад ва ҳар ячейка нишонаи матнии худро аз `bhw-cell-label` мегирад.
 * Сутунҳои `numeric` бо `data-numeric="1"` рост ва tabular мешаванд (CSS).
 */
export function WarehouseTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  rowTone,
  style,
}: WarehouseTableProps<TRow>) {
  const { t } = useLocale();
  useWarehouseSharedStyles();

  return (
    <div className="bhw-table-wrap" style={style}>
      <table className="bhw-table">
        <caption style={srOnly}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                data-numeric={column.numeric === true ? "1" : undefined}
                style={{ width: column.width }}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && rows.length === 0
            ? Array.from({ length: skeletonRows }, (_, index) => (
                <tr key={`skeleton-${index}`}>
                  {columns.map((column) => (
                    <td key={column.key}>
                      <span className="bhw-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <WarehouseSkeleton />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  style={
                    rowTone?.(row) === undefined
                      ? undefined
                      : { boxShadow: `inset 3px 0 0 0 ${rowTone(row)}` }
                  }
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      data-numeric={column.numeric === true ? "1" : undefined}
                      data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                    >
                      <span className="bhw-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <span>{column.render(row)}</span>
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
      {loading && rows.length > 0 ? (
        <p
          role="status"
          style={{
            margin: 0,
            padding: "8px 12px",
            fontSize: 12,
            color: warehouseColors.textMuted,
            borderTop: `1px solid ${warehouseColors.border}`,
          }}
        >
          {t("warehouse.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface WarehousePaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер. */
export function WarehousePagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: WarehousePaginationProps) {
  const { t } = useLocale();
  useWarehouseSharedStyles();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <nav
      aria-label={t("warehouse.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 4,
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: warehouseColors.textMuted, fontVariantNumeric: "tabular-nums" }}>
        {`${t("warehouse.common.showing")}: ${from}–${to} ${t("warehouse.common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="bh-btn bhw-focusable"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <IconChevronLeft size={14} />
          {t("warehouse.common.previous")}
        </button>
        <span
          style={{ fontSize: 12, color: warehouseColors.textMuted, fontVariantNumeric: "tabular-nums" }}
          aria-live="polite"
        >
          {`${page} ${t("warehouse.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bh-btn bhw-focusable"
          data-variant="secondary"
          data-size="sm"
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("warehouse.common.next")}
          <IconChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
}

// =============================================================================
// Диалог
// =============================================================================

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export interface WarehouseDialogProps {
  open: boolean;
  title: string;
  message?: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Амали бебозгашт — тугма сурх ва огоҳии ошкоро. */
  danger?: boolean;
  /** Дархост дар ҳоли иҷро — ҳеҷ тугма кор намекунад, диалог пӯшида намешавад. */
  pending?: boolean;
  /** Паёми хатои аллакай маҳаллисозишуда. */
  error?: string | null;
  confirmDisabled?: boolean;
  dismissible?: boolean;
  onConfirm?: (() => void) | undefined;
  onCancel: () => void;
  style?: CSSProperties;
}

/**
 * `<dialog>` бо доми фокус, Esc ва фолбэки муҳити бе `showModal()` (jsdom).
 * Ҳамон механизми Phase 5 — ниг. тавзеҳот дар `ConstructionDialog`.
 */
export function WarehouseDialog({
  open,
  title,
  message,
  children,
  confirmLabel,
  cancelLabel,
  danger = false,
  pending = false,
  error = null,
  confirmDisabled = false,
  dismissible = true,
  onConfirm,
  onCancel,
  style,
}: WarehouseDialogProps) {
  const { t } = useLocale();
  useWarehouseSharedStyles();

  const generatedId = useId();
  const titleId = `warehouse-dialog-title-${generatedId}`;
  const messageId = `warehouse-dialog-message-${generatedId}`;

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const [nativeModal, setNativeModal] = useState(true);

  const requestClose = useCallback(() => {
    if (pending || !dismissible) return;
    onCancel();
  }, [pending, dismissible, onCancel]);

  useEffect(() => {
    const element = dialogRef.current;
    if (!open || element === null) return;

    const previouslyFocused = document.activeElement;
    const canShowModal = typeof element.showModal === "function";
    setNativeModal(canShowModal);

    if (canShowModal) {
      if (!element.hasAttribute("open")) element.showModal();
    } else if (!element.hasAttribute("open")) {
      element.setAttribute("open", "");
    }

    const firstField = bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ?? null;
    (firstField ?? cancelRef.current)?.focus();

    return () => {
      if (typeof element.close === "function" && element.hasAttribute("open")) element.close();
      else element.removeAttribute("open");
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [open]);

  if (!open) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      requestClose();
      return;
    }
    if (event.key !== "Tab") return;

    const root = dialogRef.current;
    if (root === null) return;
    const nodes = [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
    if (nodes.length === 0) return;

    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (first === undefined || last === undefined) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) requestClose();
  };

  const onNativeCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    requestClose();
  };

  const dialog = (
    <dialog
      ref={dialogRef}
      className="bhw-dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={message ? messageId : undefined}
      onKeyDown={onKeyDown}
      onClick={onBackdropClick}
      onCancel={onNativeCancel}
      style={{
        position: "fixed",
        inset: 0,
        margin: "auto",
        zIndex: 50,
        width: "calc(100% - 32px)",
        maxWidth: 560,
        maxHeight: "85vh",
        overflowY: "auto",
        padding: 24,
        background: warehouseColors.surface,
        color: warehouseColors.text,
        ...style,
      }}
    >
      <div className="stack" style={{ gap: 14 }}>
        <h2
          id={titleId}
          style={{ margin: 0, fontSize: bhFont.size.sectionTitle, fontWeight: 600, lineHeight: 1.3 }}
        >
          {title}
        </h2>

        {message ? (
          <p id={messageId} style={{ margin: 0 }}>
            {message}
          </p>
        ) : null}

        {danger ? (
          <p
            className="error"
            style={{
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontWeight: 600,
              padding: "8px 12px",
              borderRadius: 6,
              background: warehouseColors.dangerSoft,
            }}
          >
            <IconWarning size={16} />
            <span>{t("warehouse.common.irreversible")}</span>
          </p>
        ) : null}

        {children ? (
          <div ref={bodyRef} className="stack" style={{ gap: 10 }}>
            {children}
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="error" style={{ margin: 0 }}>
            {error}
          </p>
        ) : null}

        <div
          className="row"
          style={{
            justifyContent: "flex-end",
            gap: 8,
            paddingTop: 6,
            borderTop: `1px solid ${warehouseColors.border}`,
          }}
        >
          <button
            ref={cancelRef}
            type="button"
            className="bh-btn bhw-focusable"
            data-variant="secondary"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel ?? t("warehouse.common.cancel")}
          </button>
          {onConfirm ? (
            <button
              type="button"
              className="bh-btn bhw-focusable"
              data-variant={danger ? "danger" : "primary"}
              onClick={onConfirm}
              disabled={pending || confirmDisabled}
              aria-busy={pending || undefined}
            >
              {pending ? t("warehouse.common.saving") : (confirmLabel ?? t("warehouse.common.confirm"))}
            </button>
          ) : null}
        </div>

        {pending ? (
          <span role="status" aria-live="polite" style={srOnly}>
            {t("warehouse.common.submitInProgress")}
          </span>
        ) : null}
      </div>
    </dialog>
  );

  // Сохтори Fragment ҳамеша ду ҷойгоҳ дорад (рӯйпӯш + диалог) — ниг. Phase 5.
  return (
    <>
      {nativeModal ? null : (
        <div
          aria-hidden="true"
          onClick={requestClose}
          style={{ position: "fixed", inset: 0, background: warehouseColors.overlay, zIndex: 49 }}
        />
      )}
      {dialog}
    </>
  );
}

// =============================================================================
// Диалоги ихтилофи версия (409 stale_version)
// =============================================================================

export interface WarehouseVersionConflictDialogProps {
  /** Хатои mutation — диалог ХУДАШ месанҷад, ки ин `stale_version` аст ё не. */
  error: unknown;
  onReload: () => void | Promise<unknown>;
  onDismiss: () => void;
  hasUnsavedChanges?: boolean;
  hint?: string;
}

export function WarehouseVersionConflictDialog({
  error,
  onReload,
  onDismiss,
  hasUnsavedChanges = false,
  hint,
}: WarehouseVersionConflictDialogProps) {
  const { t } = useLocale();
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState<string | null>(null);

  const open = isStaleVersionError(error);

  const confirm = useCallback(() => {
    setReloadError(null);
    let outcome: void | Promise<unknown>;
    try {
      outcome = onReload();
    } catch {
      setReloadError(t("warehouse.errors.unknown"));
      return;
    }
    if (!(outcome instanceof Promise)) return;
    setReloading(true);
    outcome.then(
      () => setReloading(false),
      () => {
        setReloading(false);
        setReloadError(t("warehouse.errors.unknown"));
      }
    );
  }, [onReload, t]);

  if (!open) return null;

  const requestId = warehouseRequestId(error);

  return (
    <WarehouseDialog
      open
      title={t("warehouse.errors.title")}
      message={t("warehouse.errors.stale_version")}
      confirmLabel={
        hasUnsavedChanges ? t("warehouse.common.leaveWithoutSaving") : t("warehouse.common.reload")
      }
      cancelLabel={
        hasUnsavedChanges ? t("warehouse.common.stayOnPage") : t("warehouse.common.cancel")
      }
      danger={hasUnsavedChanges}
      pending={reloading}
      error={reloadError}
      dismissible={!hasUnsavedChanges}
      onConfirm={confirm}
      onCancel={onDismiss}
    >
      {hasUnsavedChanges ? (
        <p style={{ margin: 0, fontWeight: 600 }}>{t("warehouse.common.unsavedChanges")}</p>
      ) : null}

      {hint ? (
        <p className="muted" style={{ margin: 0 }}>
          {hint}
        </p>
      ) : null}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("warehouse.errors.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      <p style={{ margin: 0, fontSize: 12, color: warehouseColors.textMuted }}>
        {t("warehouse.errors.reportHint")}
      </p>
    </WarehouseDialog>
  );
}

// =============================================================================
// Гейти дастрасӣ
// =============================================================================

export interface WarehouseGuardProps {
  /** Рамзи иҷозат барои хондан; пешфарз `warehouse.view`. */
  code?: string;
  children: ReactNode;
}

/**
 * Гейти ЯГОНАи ҳар саҳифаи модул. Қарори ниҳоӣ нест — сервер иҷозатро аз нав
 * месанҷад; ин ҷо танҳо дархости бемаъно ва тугмаи корнакарда пешгирӣ мешавад.
 */
export function WarehouseGuard({ code = "warehouse.view", children }: WarehouseGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар return-и барвақт.
  useWarehouseSharedStyles();

  if (!hasPermission(code)) {
    return (
      <WarehouseErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("warehouse.errors.forbidden")}
      />
    );
  }

  return <>{children}</>;
}
