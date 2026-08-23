"use client";

// Кирпичҳои ХУРДи муштараки таъминот: боркунӣ/холӣ/хато, майдони дастрас,
// ҷуфти «тамға + қимат»-и тафсилот, бахши панелӣ ва нишондиҳандаи KPI.
// Ҳеҷ дархост, ҳеҷ иҷозат, ҳеҷ ҳолати домен — танҳо render (ҳамон сарҳади
// Phase 5).

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  BH_TONES,
  IconError,
  IconInbox,
  IconLock,
  IconRefresh,
  IconSearch,
  bhFont,
  controlStyle as bhControlStyle,
  numericStyle,
} from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  panelStyle,
  procurementColors,
  srOnly,
  useProcurementSharedStyles,
  type ProcurementTone,
} from "./styles";

// --- ҳолати боркунӣ ----------------------------------------------------------

export interface ProcurementSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function ProcurementSkeleton({
  width = "100%",
  height = 12,
  style,
}: ProcurementSkeletonProps) {
  useProcurementSharedStyles();
  return <span className="bhp-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type ProcurementLoadingVariant = "block" | "inline" | "panel";

export interface ProcurementLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: ProcurementLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
export function ProcurementLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: ProcurementLoadingStateProps) {
  const { t } = useLocale();
  useProcurementSharedStyles();

  const text = label ?? t("procurement.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <ProcurementSkeleton width={80} />
        <span className="muted" style={{ fontSize: 12 }}>
          {text}
        </span>
      </span>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="stack"
      style={{ gap: 10, ...(variant === "panel" ? panelStyle : null), ...style }}
    >
      {Array.from({ length: count }, (_unused, index) => (
        <ProcurementSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: procurementColors.textMuted }}>{text}</span>
    </div>
  );
}

// --- ҳолати холӣ -------------------------------------------------------------

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type ProcurementEmptyVariant = "empty" | "noResults";

export interface ProcurementEmptyStateProps {
  variant?: ProcurementEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function ProcurementEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: ProcurementEmptyStateProps) {
  const { t } = useLocale();
  useProcurementSharedStyles();

  const resolvedTitle =
    title ??
    t(variant === "noResults" ? "procurement.common.noResults" : "procurement.common.emptyTitle");
  const resolvedHint =
    hint ??
    t(
      variant === "noResults"
        ? "procurement.common.noResultsHint"
        : "procurement.common.emptyHint"
    );

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: procurementColors.textMuted,
        ...style,
      }}
    >
      {compact ? null : (
        <span className="bhp-empty-mark" aria-hidden="true">
          {variant === "noResults" ? <IconSearch size={22} /> : <IconInbox size={22} />}
        </span>
      )}
      <p
        style={{
          margin: 0,
          fontSize: compact ? 14 : bhFont.size.cardTitle,
          fontWeight: 600,
          color: procurementColors.text,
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

// --- ҳолати хато -------------------------------------------------------------

export type ProcurementErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<
  Record<ProcurementErrorVariant, { title: string; hint: string }>
> = {
  error: { title: "procurement.common.errorTitle", hint: "procurement.common.errorHint" },
  forbidden: {
    title: "procurement.common.forbiddenTitle",
    hint: "procurement.common.forbiddenHint",
  },
  notFound: { title: "procurement.common.notFoundTitle", hint: "procurement.common.notFoundHint" },
  // 422: такрор ҳамон натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад.
  businessRule: {
    title: "procurement.errors.title",
    hint: "procurement.errors.reportHint",
  },
};

export interface ProcurementErrorStateProps {
  variant?: ProcurementErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useProcurementError().message`). */
  message?: string | null;
  hint?: string;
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
export function ProcurementErrorState({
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
}: ProcurementErrorStateProps) {
  const { t } = useLocale();
  useProcurementSharedStyles();

  const keys = ERROR_VARIANT_KEYS[variant];
  const stripe = variant === "businessRule" ? BH_TONES.warning.dot : procurementColors.danger;

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{
        gap: 6,
        padding: compact ? "10px 14px" : "16px 18px",
        border: `1px solid ${procurementColors.border}`,
        borderLeft: `3px solid ${stripe}`,
        borderRadius: 8,
        background: procurementColors.surface,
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
          color: procurementColors.text,
        }}
      >
        <span style={{ color: stripe, display: "inline-flex", flex: "0 0 auto" }}>
          {variant === "forbidden" ? <IconLock size={16} /> : <IconError size={16} />}
        </span>
        <span>{title ?? t(keys.title)}</span>
      </p>
      {message ? (
        <p style={{ margin: 0, fontSize: 14 }}>{message}</p>
      ) : null}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("procurement.errors.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("procurement.errors.requestId")}:{" "}
          <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          {onRetry ? (
            <button
              type="button"
              className="bh-btn bhp-focusable"
              data-variant="secondary"
              data-size="sm"
              onClick={onRetry}
            >
              <IconRefresh size={14} />
              {retryLabel ?? t("procurement.common.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// --- майдони форма -----------------------------------------------------------

export type ProcurementFieldErrors = Record<string, string>;

export interface ProcurementFieldProps {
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

/** Ҷуфти «label + control» бо пайванди пурраи ARIA (ҳамон §28-и Phase 5). */
export function ProcurementField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: ProcurementFieldProps) {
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
        style={{
          fontSize: 13,
          fontWeight: 600,
          lineHeight: "18px",
          color: procurementColors.textStrong,
        }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: procurementColors.accentText }}>
              *
            </span>
            <span style={srOnly}>{t("procurement.common.required")}</span>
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
          style={{ fontSize: 12, color: procurementColors.danger, fontWeight: 600 }}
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

// --- тафсилот: ҷуфти «тамға + қимат» ------------------------------------------

export interface ProcurementDetailFieldProps {
  label: string;
  value: ReactNode;
  /** Рақам/маблағ — tabular, то сутунҳо ҳамсаф шаванд. */
  numeric?: boolean;
  style?: CSSProperties;
}

/**
 * Ҷуфти «тамға + қимат» дар панели тафсилот — тамғаи 11px-и болохат,
 * қимати 14px. Пештар дар ду саҳифа `function Field()`-и маҳаллӣ буд.
 */
export function ProcurementDetailField({
  label,
  value,
  numeric = false,
  style,
}: ProcurementDetailFieldProps) {
  useProcurementSharedStyles();
  return (
    <div className="stack" style={{ gap: 2, minWidth: 0, ...style }}>
      <span className="bhp-detail-label">{label}</span>
      <span className="bhp-detail-value" style={numeric ? numericStyle : undefined}>
        {value}
      </span>
    </div>
  );
}

// --- бахши панелӣ ------------------------------------------------------------

export interface ProcurementSectionProps {
  title: string;
  children: ReactNode;
  /** Амалҳо дар рости сарлавҳа (истинод, тугмаи дуюмдараҷа). */
  actions?: ReactNode;
  /** Матни кӯтоҳ зери сарлавҳа. */
  subtitle?: string;
  id?: string;
  "aria-label"?: string;
  style?: CSSProperties;
}

/** Панели бахш — ҳошияи 1px, радиуси 8, сарлавҳаи 15px/600 (h2). */
export function ProcurementSection({
  title,
  children,
  actions,
  subtitle,
  id,
  style,
  ...rest
}: ProcurementSectionProps) {
  useProcurementSharedStyles();
  return (
    <section id={id} className="stack" style={{ ...panelStyle, gap: 12, ...style }} {...rest}>
      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}
      >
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

// --- нишондиҳандаи KPI ---------------------------------------------------------

export interface ProcurementKpiProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: ProcurementTone;
  style?: CSSProperties;
}

/** Корти рақам — хати 3px дар чап, тамғаи 12px болохат, қимати 28px tabular. */
export function ProcurementKpi({ label, value, hint, tone, style }: ProcurementKpiProps) {
  useProcurementSharedStyles();
  const stripe = tone ? BH_TONES[tone].dot : procurementColors.accent;
  return (
    <div
      className="stack"
      style={{
        ...panelStyle,
        padding: "16px 18px",
        gap: 6,
        minWidth: 0,
        borderLeft: `3px solid ${stripe}`,
        ...style,
      }}
    >
      <span
        style={{
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: procurementColors.textMuted,
          overflowWrap: "anywhere",
        }}
      >
        {label}
      </span>
      <span
        style={{
          ...numericStyle,
          fontSize: bhFont.size.kpi,
          lineHeight: 1.1,
          fontWeight: 700,
          letterSpacing: "-0.02em",
          color: procurementColors.text,
          overflowWrap: "anywhere",
          whiteSpace: "normal",
        }}
      >
        {value}
      </span>
      {hint ? (
        <span style={{ fontSize: 12, color: procurementColors.textMuted }}>{hint}</span>
      ) : null}
    </div>
  );
}

/** Оё компонент дар БРАУЗЕР зинда шуд (баъди hydration)? */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

/** Қимати атрибути `data-hydrated` (ҳамеша сатр — SSR ва CSR якхела). */
export function hydratedAttribute(hydrated: boolean): "true" | "false" {
  return hydrated ? "true" : "false";
}
