"use client";

// Кирпичҳои ХУРДи муштараки МАРКАЗИ ИНТЕГРАТСИЯ: нишонаи ҳолат, боркунӣ,
// ҳолати холӣ, ҳолати хато, banner ва майдони форма.
//
// *** ҚОИДАИ §28 ***
// Ранг ҳеҷ гоҳ ягона ҳомили маъно нест. Ҳар нишона матн дорад ва ҳар ҳолати
// хато ном дорад, на танҳо ранги сурх. Ҳар икон `aria-hidden` аст — маъно аз
// матни ҳамсоя меояд.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  Button,
  EmptyState,
  IconError,
  IconInfo,
  IconIntegrations,
  IconSearch,
  IconSuccess,
  IconWarning,
  bhColors,
  bhRadius,
  controlStyle,
} from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  INTEGRATION_TONES,
  badgeStyle,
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
            width: 6,
            height: 6,
            borderRadius: bhRadius.pill,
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
      <span style={{ fontSize: 12, color: bhColors.textMuted }}>{text}</span>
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

/** Аломати 44px + унвон + изоҳ + амали мавҷуда; `data-variant` нигоҳ дошта мешавад. */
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
    <EmptyState
      variant={variant}
      compact={compact}
      icon={variant === "noResults" ? <IconSearch size={22} /> : <IconIntegrations size={22} />}
      title={resolvedTitle}
      hint={resolvedHint === "" ? undefined : resolvedHint}
      action={action}
      style={style}
    />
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

/** Панел бо тасмаи 3px-и хатар дар чап; `request_id` дар `<code>` мемонад. */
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
      style={{
        ...panelStyle,
        gap: 6,
        padding: compact ? "12px 16px" : "16px 20px",
        borderLeft: `3px solid ${bhColors.danger}`,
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
          color: bhColors.text,
        }}
      >
        <span style={{ color: bhColors.danger, display: "inline-flex" }}>
          <IconError size={18} />
        </span>
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0, fontSize: 14 }}>{message}</p> : null}
      <p style={{ margin: 0, fontSize: 13, color: bhColors.textMuted }}>{hint ?? t(keys.hint)}</p>

      {requiredPermission ? (
        <p style={{ margin: 0, fontSize: 12, color: bhColors.textMuted }}>
          {t("integrations.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p style={{ margin: 0, fontSize: 12, color: bhColors.textMuted }}>
          {t("integrations.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          {onRetry ? (
            <Button variant="secondary" className="bhin-focusable" onClick={onRetry}>
              {retryLabel ?? t("integrations.common.action.retry")}
            </Button>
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

/** Икони оҳанг — ҳамеша `aria-hidden`; матни сарлавҳа маъноро мебарад. */
function BannerIcon({ tone }: { tone: IntegrationTone }) {
  if (tone === "success") return <IconSuccess size={18} />;
  if (tone === "warning") return <IconWarning size={18} />;
  if (tone === "danger") return <IconError size={18} />;
  return <IconInfo size={18} />;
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
      style={{
        display: "grid",
        gridTemplateColumns: "auto minmax(0, 1fr)",
        gap: "4px 10px",
        padding: "12px 14px",
        borderRadius: bhRadius.lg,
        border: `1px solid ${palette.border}`,
        borderLeft: `3px solid ${palette.dot}`,
        background: palette.background,
        color: palette.color,
        ...style,
      }}
    >
      <span style={{ display: "inline-flex", paddingTop: 1, color: palette.dot }}>
        <BannerIcon tone={tone} />
      </span>
      <div className="stack" style={{ gap: 4, minWidth: 0 }}>
        <strong style={{ fontSize: 14 }}>{title}</strong>
        {message ? <span style={{ fontSize: 13 }}>{message}</span> : null}
        {hint ? <span style={{ fontSize: 12, opacity: 0.85 }}>{hint}</span> : null}
        {action ? (
          <div className="row" style={{ gap: 8, marginTop: 4 }}>
            {action}
          </div>
        ) : null}
      </div>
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
    <div className="stack" style={{ gap: 6, minWidth: 0, ...style }}>
      <label
        htmlFor={htmlFor}
        style={{ fontSize: 13, fontWeight: 600, lineHeight: "18px", color: bhColors.textStrong }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: bhColors.accentText }}>
              *
            </span>
            <span style={srOnly}>{t("integrations.common.required")}</span>
          </>
        ) : null}
      </label>

      {children({ describedBy, invalid: Boolean(error), required })}

      {hint ? (
        <span id={hintId} style={{ fontSize: 12, color: bhColors.textMuted }}>
          {hint}
        </span>
      ) : null}

      {error ? (
        <span
          id={errorId}
          role="alert"
          style={{ fontSize: 12, color: bhColors.danger, fontWeight: 600 }}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Услуби ягонаи унсури воридот; ҳангоми хато сарҳад сурх мешавад. */
export function integrationControlStyle(invalid: boolean): CSSProperties {
  return controlStyle(invalid);
}

/** Оё компонент дар БРАУЗЕР зинда шуд (баъди hydration)? */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}
