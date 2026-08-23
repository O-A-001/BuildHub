"use client";

// Кирпичҳои ХУРДи муштараки молия: боркунӣ/холӣ/хато ва майдони дастрас.
// Нусхаи МУВАҚҚАТИИ маҳаллӣ (ниг. шарҳи `./styles.ts`).
//
// Ҳеҷ дархост, ҳеҷ иҷозат, ҳеҷ ҳолати домен — танҳо render.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconError, IconInbox, IconSearch, bhRadius } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { financeColors, panelStyle, srOnly, useFinanceSharedStyles } from "./styles";

// --- ҳолати боркунӣ ----------------------------------------------------------

export interface FinanceSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function FinanceSkeleton({ width = "100%", height = 12, style }: FinanceSkeletonProps) {
  useFinanceSharedStyles();
  return <span className="bhfi-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type FinanceLoadingVariant = "block" | "inline" | "panel";

export interface FinanceLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: FinanceLoadingVariant;
  style?: CSSProperties;
}

/**
 * Скелет + эълони `aria-live`.
 *
 * Матни пешфарз маҳз `finance.common.loadingNumbers` аст, на «бор шуда
 * истодааст»: дар молия интизорӣ на «сатрҳо», балки ҲИСОБ аст ва корбар бояд
 * бидонад, ки рақам ҳанӯз тайёр нест.
 */
export function FinanceLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: FinanceLoadingStateProps) {
  const { t } = useLocale();
  useFinanceSharedStyles();

  const text = label ?? t("finance.common.loadingNumbers");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <FinanceSkeleton width={80} />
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
        <FinanceSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: financeColors.textMuted }}>{text}</span>
    </div>
  );
}

// --- ҳолати холӣ -------------------------------------------------------------

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type FinanceEmptyVariant = "empty" | "noResults";

export interface FinanceEmptyStateProps {
  variant?: FinanceEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function FinanceEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: FinanceEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle = title ?? t(variant === "noResults" ? "common.noResults" : "finance.common.empty");
  const resolvedHint = hint ?? t("finance.common.emptyHint");

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: financeColors.textMuted,
        ...style,
      }}
    >
      {compact ? null : (
        <span
          aria-hidden="true"
          style={{
            width: 44,
            height: 44,
            borderRadius: bhRadius.lg,
            display: "grid",
            placeItems: "center",
            background: financeColors.surfaceSunken,
            color: financeColors.textMuted,
          }}
        >
          {variant === "noResults" ? <IconSearch size={22} /> : <IconInbox size={22} />}
        </span>
      )}
      <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: financeColors.text }}>
        {resolvedTitle}
      </p>
      <p className="muted" style={{ margin: 0, maxWidth: 420, fontSize: 13 }}>
        {resolvedHint}
      </p>
      {action ? (
        <div className="row" style={{ justifyContent: "center", marginTop: 4 }}>
          {action}
        </div>
      ) : null}
    </div>
  );
}

// --- ҳолати хато -------------------------------------------------------------

export type FinanceErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<Record<FinanceErrorVariant, { title: string; hint: string }>> = {
  error: { title: "finance.common.error", hint: "finance.common.errorHint" },
  forbidden: { title: "finance.common.forbidden", hint: "finance.common.forbiddenHint" },
  notFound: { title: "finance.common.notFound", hint: "finance.common.errorHint" },
  // 422: такрор ҳамон натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад,
  // бинобар ин ишора маҳз паёми қоидаи вайроншуда аст, на «боз кӯшиш кунед».
  businessRule: {
    title: "finance.common.error",
    hint: "finance.errors.business_rule_violation",
  },
};

export interface FinanceErrorStateProps {
  variant?: FinanceErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useFinanceError().message`). */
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

export function FinanceErrorState({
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
}: FinanceErrorStateProps) {
  const { t } = useLocale();

  const keys = ERROR_VARIANT_KEYS[variant];

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        padding: compact ? "10px 14px" : "16px 18px",
        border: `1px solid ${financeColors.border}`,
        borderLeft: `3px solid ${financeColors.danger}`,
        borderRadius: bhRadius.lg,
        background: financeColors.surface,
        ...style,
      }}
    >
      <p
        style={{
          margin: 0,
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 15,
          fontWeight: 600,
          color: financeColors.danger,
        }}
      >
        <IconError size={18} />
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.insights.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.insights.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8 }}>
          {onRetry ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              data-size="sm"
              onClick={onRetry}
            >
              {retryLabel ?? t("common.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// --- майдони форма -----------------------------------------------------------

export type FinanceFieldErrors = Record<string, string>;

export interface FinanceFieldProps {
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
export function FinanceField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: FinanceFieldProps) {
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
        style={{ fontSize: 13, fontWeight: 600, lineHeight: "18px", color: financeColors.textStrong }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: financeColors.accentText }}>
              *
            </span>
            <span style={srOnly}>{t("common.required")}</span>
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
          style={{ fontSize: 12, color: financeColors.danger, fontWeight: 600 }}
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
    borderColor: invalid ? financeColors.danger : financeColors.borderStrong,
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
