"use client";

// Кирпичҳои хурди муштараки модули таҷҳизот: ҳолати боркунӣ/холӣ/хато ва
// майдони дастрас — ҳамон нақшаи `construction/shared/components/primitives`.
//
// Ин ҷо ҳеҷ дархост, ҳеҷ иҷозат ва ҳеҷ ҳолати домен нест — танҳо render.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import { equipmentColors, panelStyle, srOnly, useEquipmentSharedStyles } from "../styles";

// --- ҳолати боркунӣ ----------------------------------------------------------

export interface EquipmentSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет; ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function EquipmentSkeleton({ width = "100%", height = 12, style }: EquipmentSkeletonProps) {
  useEquipmentSharedStyles();
  return <span className="bhe-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type EquipmentLoadingVariant = "block" | "inline" | "panel";

export interface EquipmentLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: EquipmentLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` барои screen reader. */
export function EquipmentLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: EquipmentLoadingStateProps) {
  const { t } = useLocale();
  useEquipmentSharedStyles();

  const text = label ?? t("equipment.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <EquipmentSkeleton width={80} />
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
        <EquipmentSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: equipmentColors.textMuted }}>{text}</span>
    </div>
  );
}

// --- ҳолати холӣ -------------------------------------------------------------

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр натиҷа надод. */
export type EquipmentEmptyVariant = "empty" | "noResults";

export interface EquipmentEmptyStateProps {
  variant?: EquipmentEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function EquipmentEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: EquipmentEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "equipment.common.noResults" : "equipment.common.emptyTitle");
  const resolvedHint =
    hint ??
    t(variant === "noResults" ? "equipment.common.noResultsHint" : "equipment.common.emptyHint");

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: equipmentColors.textMuted,
        ...style,
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: compact ? 14 : 16,
          fontWeight: 600,
          color: equipmentColors.text,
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

export type EquipmentErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<Record<EquipmentErrorVariant, { title: string; hint: string }>> =
  {
    error: { title: "equipment.common.errorTitle", hint: "equipment.common.errorHint" },
    forbidden: { title: "equipment.common.forbiddenTitle", hint: "equipment.common.forbiddenHint" },
    notFound: { title: "equipment.common.notFoundTitle", hint: "equipment.common.notFoundHint" },
    // 422 маънои «саҳифаро нав кунед»-ро НАДОРАД — маълумот тағйир ёбад.
    businessRule: { title: "equipment.common.ruleTitle", hint: "equipment.common.ruleHint" },
  };

export interface EquipmentErrorStateProps {
  variant?: EquipmentErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useEquipmentError().message`). */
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

export function EquipmentErrorState({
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
}: EquipmentErrorStateProps) {
  const { t } = useLocale();

  const keys = ERROR_VARIANT_KEYS[variant];

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{ gap: 8, padding: compact ? "12px 0" : "24px 0", ...style }}
    >
      <p style={{ margin: 0, fontWeight: 700, color: equipmentColors.danger }}>
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("equipment.errors.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("equipment.errors.requestId")}:{" "}
          <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8 }}>
          {onRetry ? (
            <button type="button" className="bhe-focusable" onClick={onRetry}>
              {retryLabel ?? t("equipment.common.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// --- майдони форма -----------------------------------------------------------

export type EquipmentFieldErrors = Record<string, string>;

export interface EquipmentFieldProps {
  label: string;
  /** `id`-и унсури воридот — `label` ва `aria-describedby` ба он мебанданд. */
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

/** Ҷуфти «label + control» бо пайванди пурраи ARIA; хато ОХИР меистад. */
export function EquipmentField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: EquipmentFieldProps) {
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
            <span aria-hidden="true" style={{ color: equipmentColors.danger }}>
              *
            </span>
            <span style={srOnly}>{t("equipment.common.required")}</span>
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
          style={{ fontSize: 12, color: equipmentColors.danger, fontWeight: 600 }}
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
    borderColor: invalid ? equipmentColors.danger : equipmentColors.borderStrong,
  };
}

/** Оё компонент дар БРАУЗЕР зинда шуд? (мушкили hydration-и `<details>`) */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

export function hydratedAttribute(hydrated: boolean): "true" | "false" {
  return hydrated ? "true" : "false";
}
