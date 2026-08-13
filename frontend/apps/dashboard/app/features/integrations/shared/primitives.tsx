"use client";

// Кирпичҳои ХУРДи муштараки МАРКАЗИ ИНТЕГРАТСИЯ: нишонаи ҳолат, боркунӣ,
// ҳолати холӣ, ҳолати хато, banner ва майдони форма.
//
// *** ҚОИДАИ §28 ***
// Ранг ҳеҷ гоҳ ягона ҳомили маъно нест. Ҳар нишона матн дорад ва ҳар ҳолати
// хато ном дорад, на танҳо ранги сурх.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import {
  INTEGRATION_TONES,
  badgeStyle,
  integrationColors,
  integrationToneFromMap,
  panelStyle,
  srOnly,
  useIntegrationStyles,
  type IntegrationTone,
} from "./styles";

// =============================================================================
// 1. Нишонаи ҳолат
// =============================================================================

export interface IntegrationBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n (`INTEGRATION_NAMESPACES.*`). */
  namespace: string;
  toneMap?: Readonly<Record<string, IntegrationTone>>;
  tone?: IntegrationTone;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

/**
 * §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист.
 *
 * *** КОДИ НОШИНОС ***
 * Ҳолати нави backend нишонаро НАМЕШИКАНАД: оҳанг ба `neutral` меафтад ва
 * матн ба fallback-и «Номаълум». Коди хом танҳо дар `data-code` мемонад — он
 * барои тест ва devtools аст, на барои корбар (§127).
 */
export function IntegrationBadge({
  label,
  code,
  namespace,
  toneMap = {},
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: IntegrationBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? integrationToneFromMap(toneMap, code);
  const palette = INTEGRATION_TONES[resolvedTone];

  const key = code ? `${namespace}.${code}` : null;
  const translated = key === null ? null : t(key);
  // `translate()` барои калиди номаълум ХУДИ калидро бармегардонад — маҳз
  // ҳамин ҷо коди хом ба экран мебаромад.
  const text =
    label ??
    (translated !== null && translated !== key ? translated : t("integrations.common.unknown"));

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
            width: 8,
            height: 8,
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

// =============================================================================
// 2. Ҳолати боркунӣ
// =============================================================================

export interface IntegrationSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function IntegrationSkeleton({
  width = "100%",
  height = 12,
  style,
}: IntegrationSkeletonProps) {
  useIntegrationStyles();
  return <span className="bhin-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type IntegrationLoadingVariant = "block" | "inline" | "panel";

export interface IntegrationLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: IntegrationLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
export function IntegrationLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: IntegrationLoadingStateProps) {
  const { t } = useLocale();
  useIntegrationStyles();

  const text = label ?? t("integrations.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <IntegrationSkeleton width={80} />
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
        <IntegrationSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: integrationColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// 3. Ҳолати холӣ
// =============================================================================

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type IntegrationEmptyVariant = "empty" | "noResults";

export interface IntegrationEmptyStateProps {
  variant?: IntegrationEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function IntegrationEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: IntegrationEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ??
    t(variant === "noResults" ? "integrations.common.noResults" : "integrations.common.empty");
  const resolvedHint =
    hint ??
    t(
      variant === "noResults"
        ? "integrations.common.noResultsHint"
        : "integrations.common.emptyHint"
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
        color: integrationColors.textMuted,
        ...style,
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: compact ? 14 : 16,
          fontWeight: 600,
          color: integrationColors.text,
        }}
      >
        {resolvedTitle}
      </p>
      {resolvedHint === "" ? null : (
        <p className="muted" style={{ margin: 0, maxWidth: 420 }}>
          {resolvedHint}
        </p>
      )}
      {action ? (
        <div className="row" style={{ justifyContent: "center" }}>
          {action}
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// 4. Ҳолати хато
// =============================================================================

/**
 * `feature_locked` ҳолати ХОСИ Phase 11 аст ва ин ҷо ТАКРОР мешавад.
 *
 * Он аз `error`-и оддӣ ҷудост, зеро роҳи баромад ФАРҚ мекунад: дар хатои оддӣ
 * корбар «такрор» мезанад, ин ҷо бошад — планро такмил медиҳад. Тугмаи
 * «Такрор» дар ҳолати нарасидани план ҳамеша ҳамон 403-ро медод.
 */
export type IntegrationErrorVariant =
  | "error"
  | "forbidden"
  | "notFound"
  | "businessRule"
  | "feature_locked";

const ERROR_VARIANT_KEYS: Readonly<
  Record<IntegrationErrorVariant, { title: string; hint: string }>
> = {
  error: { title: "integrations.common.error", hint: "integrations.common.errorHint" },
  forbidden: {
    title: "integrations.common.forbidden",
    hint: "integrations.common.forbiddenHint",
  },
  notFound: { title: "integrations.common.notFound", hint: "integrations.common.notFoundHint" },
  // 422: такрор ҳамон натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад.
  businessRule: { title: "integrations.common.error", hint: "integrations.common.reportHint" },
  feature_locked: {
    title: "integrations.errors.feature_not_available",
    hint: "integrations.overview.docsHint",
  },
};

export interface IntegrationErrorStateProps {
  variant?: IntegrationErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useIntegrationError().message`). */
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

export function IntegrationErrorState({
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
}: IntegrationErrorStateProps) {
  const { t } = useLocale();
  const keys = ERROR_VARIANT_KEYS[variant];

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{ gap: 8, padding: compact ? "12px 0" : "24px 0", ...style }}
    >
      <p style={{ margin: 0, fontWeight: 700, color: integrationColors.danger }}>
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("integrations.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("integrations.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8 }}>
          {onRetry ? (
            <button type="button" className="bhin-focusable" onClick={onRetry}>
              {retryLabel ?? t("integrations.common.action.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// 5. Banner
// =============================================================================

export interface IntegrationBannerProps {
  tone?: IntegrationTone;
  title: string;
  message?: string;
  hint?: string;
  action?: ReactNode;
  /** `alert` барои хабари фаврӣ, `status` барои тасдиқи амали муваффақ. */
  role?: "alert" | "status";
  testId?: string;
  style?: CSSProperties;
}

/**
 * Хабари намоён дар болои саҳифа.
 *
 * §28: ранг ягона аломат нест — сарлавҳа матни ошкор дорад ва `role` онро ба
 * дарахти дастрасӣ низ мебарорад. Маҳз ҳамин компонент banner-и
 * `disabled_by_failures`-ро мебарад, ки муҳимтарин хабари ин модул аст.
 */
export function IntegrationBanner({
  tone = "warning",
  title,
  message,
  hint,
  action,
  role = "alert",
  testId,
  style,
}: IntegrationBannerProps) {
  const palette = INTEGRATION_TONES[tone];
  return (
    <div
      role={role}
      data-tone={tone}
      data-testid={testId}
      className="stack"
      style={{
        gap: 6,
        padding: "12px 14px",
        borderRadius: 10,
        border: `1px solid ${palette.border}`,
        background: palette.background,
        color: palette.color,
        ...style,
      }}
    >
      <strong style={{ fontSize: 14 }}>{title}</strong>
      {message ? <span style={{ fontSize: 13 }}>{message}</span> : null}
      {hint ? <span style={{ fontSize: 12, opacity: 0.85 }}>{hint}</span> : null}
      {action ? (
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          {action}
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// 6. Майдони форма
// =============================================================================

export type IntegrationFieldErrors = Record<string, string>;

export interface IntegrationFieldProps {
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

/** Ҷуфти «label + control» бо пайванди пурраи ARIA (ҳамон §28-и Phase 5–11). */
export function IntegrationField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: IntegrationFieldProps) {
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
            <span aria-hidden="true" style={{ color: integrationColors.danger }}>
              *
            </span>
            <span style={srOnly}>{t("integrations.common.required")}</span>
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
          style={{ fontSize: 12, color: integrationColors.danger, fontWeight: 600 }}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Услуби ягонаи унсури воридот; ҳангоми хато сарҳад сурх мешавад. */
export function integrationControlStyle(invalid: boolean): CSSProperties {
  return {
    width: "100%",
    borderColor: invalid ? integrationColors.danger : integrationColors.borderStrong,
  };
}

/** Оё компонент дар БРАУЗЕР зинда шуд (баъди hydration)? */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}
