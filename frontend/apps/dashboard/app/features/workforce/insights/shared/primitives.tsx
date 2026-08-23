"use client";

// Кирпичҳои хурди муштараки insights-и workforce: боркунӣ/холӣ/хато ва
// печонаи ҳолати бахш. Ҳеҷ дархост, ҳеҷ иҷозат — танҳо render.

import type { CSSProperties, ReactNode } from "react";
import { IconError, IconInbox, IconSearch } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { useWorkforceError } from "./errors";
import type { WorkforceQueryState } from "./hooks";
import { panelStyle, useWorkforceSharedStyles, workforceColors } from "./styles";
// Ҳолати муштараки «модул дар план нест» — ЯК нусха барои ҳамаи доменҳо
// (ниг. `features/saas/shared/feature-locked.tsx`).
import {
  SaasFeatureLockedState,
  isFeatureLockedError,
} from "../../../saas/shared/feature-locked";

// --- ҳолати боркунӣ ----------------------------------------------------------

export interface WorkforceSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function WorkforceSkeleton({ width = "100%", height = 12, style }: WorkforceSkeletonProps) {
  useWorkforceSharedStyles();
  return <span className="bhwi-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export interface WorkforceLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: "block" | "panel";
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live`. */
export function WorkforceLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: WorkforceLoadingStateProps) {
  const { t } = useLocale();
  useWorkforceSharedStyles();

  const text = label ?? t("workforce.common.loading");
  const count = Math.max(1, rows);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="stack"
      style={{ gap: 10, ...(variant === "panel" ? panelStyle : null), ...style }}
    >
      {Array.from({ length: count }, (_unused, index) => (
        <WorkforceSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: workforceColors.textMuted }}>{text}</span>
    </div>
  );
}

// --- ҳолати холӣ -------------------------------------------------------------

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type WorkforceEmptyVariant = "empty" | "noResults";

export interface WorkforceEmptyStateProps {
  variant?: WorkforceEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function WorkforceEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: WorkforceEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "workforce.common.noResults" : "workforce.common.empty");
  const resolvedHint =
    hint ??
    t(variant === "noResults" ? "workforce.common.noResultsHint" : "workforce.common.emptyHint");

  useWorkforceSharedStyles();

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: workforceColors.textMuted,
        ...style,
      }}
    >
      {compact ? null : (
        <span className="bh-empty-mark">
          {variant === "noResults" ? <IconSearch size={22} /> : <IconInbox size={22} />}
        </span>
      )}
      <p style={{ margin: 0, fontSize: compact ? 14 : 15, fontWeight: 600, color: workforceColors.text }}>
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

export type WorkforceErrorVariant = "error" | "forbidden" | "notFound";

const ERROR_VARIANT_KEYS: Readonly<
  Record<WorkforceErrorVariant, { title: string; hint: string }>
> = {
  error: { title: "workforce.common.error", hint: "workforce.common.errorHint" },
  forbidden: { title: "workforce.common.forbidden", hint: "workforce.common.forbiddenHint" },
  notFound: { title: "workforce.common.notFound", hint: "workforce.common.errorHint" },
};

export interface WorkforceErrorStateProps {
  variant?: WorkforceErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useWorkforceError().message`). */
  message?: string | null;
  hint?: string;
  requestId?: string | null;
  requiredPermission?: string | null;
  onRetry?: () => void;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function WorkforceErrorState({
  variant = "error",
  title,
  message,
  hint,
  requestId,
  requiredPermission,
  onRetry,
  action,
  compact = false,
  style,
}: WorkforceErrorStateProps) {
  const { t } = useLocale();
  const keys = ERROR_VARIANT_KEYS[variant];
  useWorkforceSharedStyles();

  // Панел бо тасмаи 3px-и хатар дар чап — шакл + матн, на танҳо ранг.
  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        padding: compact ? "10px 14px" : "16px 20px",
        border: `1px solid ${workforceColors.border}`,
        borderLeft: `3px solid ${workforceColors.danger}`,
        borderRadius: 8,
        background: workforceColors.surface,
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
          color: workforceColors.text,
        }}
      >
        <IconError size={18} style={{ color: workforceColors.danger, flex: "0 0 auto" }} />
        <span>{title ?? t(keys.title)}</span>
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("workforce.common.requestId")}:{" "}
          <code style={{ userSelect: "all" }}>{requestId}</code>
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
              {t("workforce.common.action.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// --- печонаи ҳолати бахш -----------------------------------------------------

export interface WorkforceSectionStateProps<TData> {
  query: WorkforceQueryState<TData>;
  rows?: number;
  children: (data: TData) => ReactNode;
}

/**
 * Печонаи ягонаи «боркунӣ/хато/маълумот» барои ҳар бахш: хатои як бахш
 * бахши дигарро намешиканад ва ҳамеша `request_id` + такрорро нишон медиҳад.
 *
 * *** ДАРВОЗАИ ПЛАН ҶУДО КОРКАРД МЕШАВАД ***
 * `feature_not_available` низ 403 аст, вале роҳи баромади он «такмили план»
 * мебошад, на «такрор». Ҳамаи саҳифаҳои таҳлилии қувваи корӣ маҳз аз ҳамин
 * печона мегузаранд — як шарт ҳамаи онҳоро ислоҳ мекунад.
 */
export function WorkforceSectionState<TData>({
  query,
  rows = 3,
  children,
}: WorkforceSectionStateProps<TData>) {
  const errors = useWorkforceError();

  if (isFeatureLockedError(query.error)) {
    return <SaasFeatureLockedState compact requestId={errors.requestId(query.error)} />;
  }

  if (query.error !== null && query.error !== undefined) {
    return (
      <WorkforceErrorState
        compact
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={query.reload}
      />
    );
  }
  if (query.loading || query.data === null) return <WorkforceLoadingState rows={rows} />;
  return <>{children(query.data)}</>;
}

// --- PII (маскинг) -----------------------------------------------------------

export interface WorkforceMaskedValueProps {
  /** Қимати АЙНАН аз сервер; бе иҷозат он `****XXXX` меояд. */
  value: string;
  style?: CSSProperties;
}

/**
 * Қимати эҳтимолан маскшуда: сервер бе `workforce.view_sensitive` ба ҷои PII
 * `****XXXX` медиҳад. Ситорачаҳои хом ҳеҷ гоҳ бе шарҳ нишон дода намешаванд —
 * корбар бояд фаҳмад, ки ин МАҲДУДИЯТИ ИҶОЗАТ аст, на маълумоти вайрон.
 */
export function WorkforceMaskedValue({ value, style }: WorkforceMaskedValueProps) {
  const { t } = useLocale();

  if (!value.startsWith("****")) return <span style={style}>{value}</span>;

  return (
    <span
      className="stack"
      style={{ gap: 2, minWidth: 0, ...style }}
      title={t("workforce.common.maskedHint")}
    >
      <span style={{ color: workforceColors.textMuted }}>
        {t("workforce.common.masked")} · {value}
      </span>
      <span style={{ fontSize: 11, color: workforceColors.textMuted }}>
        {t("workforce.common.maskedHint")}
      </span>
    </span>
  );
}
