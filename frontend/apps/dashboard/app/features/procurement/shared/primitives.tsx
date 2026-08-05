"use client";

// Кирпичҳои ХУРДи муштараки таъминот: боркунӣ/холӣ/хато ва майдони дастрас.
// Ҳеҷ дархост, ҳеҷ иҷозат, ҳеҷ ҳолати домен — танҳо render (ҳамон сарҳади
// Phase 5).

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import { panelStyle, procurementColors, srOnly, useProcurementSharedStyles } from "./styles";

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
        <span className="muted">{text}</span>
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
      <p
        style={{
          margin: 0,
          fontSize: compact ? 14 : 16,
          fontWeight: 600,
          color: procurementColors.text,
        }}
      >
        {resolvedTitle}
      </p>
      <p className="muted" style={{ margin: 0, maxWidth: 420 }}>
        {resolvedHint}
      </p>
      {action ? (
        <div className="row" style={{ justifyContent: "center" }}>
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

  const keys = ERROR_VARIANT_KEYS[variant];

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{ gap: 8, padding: compact ? "12px 0" : "24px 0", ...style }}
    >
      <p style={{ margin: 0, fontWeight: 700, color: procurementColors.danger }}>
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0 }}>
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
        <div className="row" style={{ gap: 8 }}>
          {onRetry ? (
            <button type="button" className="bhp-focusable" onClick={onRetry}>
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
    <div className="stack" style={{ gap: 4, minWidth: 0, ...style }}>
      <label htmlFor={htmlFor} style={{ fontSize: 13, fontWeight: 600 }}>
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: procurementColors.danger }}>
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
  return {
    width: "100%",
    borderColor: invalid ? procurementColors.danger : procurementColors.borderStrong,
  };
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
