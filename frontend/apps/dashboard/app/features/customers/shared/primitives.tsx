"use client";

// Кирпичҳои ХУРДи муштараки мизи кории муштариён: боркунӣ/холӣ/хато, майдони
// форма, нишонаҳои ҳолат ва — муҳимтарин — намоиши PII-и МАСКШУДА.
//
// *** ҚОИДАИ PII (§37) ***
// Бе `customers.view_sensitive` сервер телефон ва почтаро ҳамчун
// `+992•••••6161` / `a•••@example.com` мефиристад (`mask_phone`/`mask_email`
// дар `apps/crm/services_contacts.py`), ва `reference`-и пардохтро ҳамчун
// `****4321` (`services_payment.mask_reference`).
//
// Вазифаи UI пинҳон кардан НЕСТ — вазифаи он ФАҲМОНДАН аст, ки чаро корбар
// қимати пурраро намебинад: `CustomerMaskedField` дар паҳлӯи қимат нишонаи
// НАМОЁНи «Пинҳон» мегузорад (на танҳо `title`, ки дар телефон кор намекунад).

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconError, IconInbox, IconSearch, monoStyle } from "@buildhub/ui";
import { useCustomersText } from "./labels";
import {
  CUSTOMERS_TONES,
  PORTAL_STATUS_TONES,
  badgeStyle,
  customersColors,
  panelStyle,
  srOnly,
  toneFromMap,
  useCustomersSharedStyles,
  type CustomersTone,
} from "./styles";

// =============================================================================
// 0. Ёварони соф
// =============================================================================

/** Матни санаи ISO (танҳо қисми сана) ё fallback. */
export function dateText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value.slice(0, 10);
}

/** Санаву вақт — то дақиқа, бе минтақаи вақт (сервер ҳамеша UTC медиҳад). */
export function dateTimeText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value.slice(0, 16).replace("T", " ");
}

/** ID-и кӯтоҳ барои сатрҳое, ки рақами хондашаванда надоранд. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

/**
 * Матни маблағ. Ҳисоб дар клиент НЕСТ — `DecimalString`-и сервер ҳамон тавре
 * ки ҳаст, бо рамзи асъор нишон дода мешавад (§42: ҷамъро сервер мешуморад).
 */
export function moneyText(
  amount: string | null | undefined,
  currency: string | null | undefined,
  fallback = "—"
): string {
  if (amount === null || amount === undefined || amount === "") return fallback;
  return currency ? `${amount} ${currency}` : amount;
}

/**
 * Оё қимат аз тарафи сервер маск шудааст?
 *
 * ДУ шакл вуҷуд дорад ва ҳарду бояд шинохта шаванд:
 *   * `•••` — `mask_phone`/`mask_email`-и CRM (телефон ва почта);
 *   * `****` — `mask_reference`-и пардохт.
 * `isMaskedValue`-и `@buildhub/types` танҳо шакли дуюмро медонад, бинобар ин
 * ин ҷо предикати ХУДИ домен зиндагӣ мекунад.
 */
export function isCustomerMasked(value: string | null | undefined): boolean {
  return typeof value === "string" && (value.includes("•") || value.startsWith("****"));
}

// =============================================================================
// 1. Нишонаҳои ҳолат
// =============================================================================

export interface CustomersStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n, масалан `customers.portalStatus`. */
  namespace?: string;
  /** Харитаи оҳангҳо; пешфарз — ҳолати портал. */
  toneMap?: Readonly<Record<string, CustomersTone>>;
  tone?: CustomersTone;
  withDot?: boolean;
  title?: string;
  style?: CSSProperties;
}

/** §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист. */
export function CustomersStatusBadge({
  label,
  code,
  namespace = "customers.portalStatus",
  toneMap = PORTAL_STATUS_TONES,
  tone,
  withDot = true,
  title,
  style,
}: CustomersStatusBadgeProps) {
  const { ct } = useCustomersText();

  const resolvedTone = tone ?? toneFromMap(toneMap, code);
  const palette = CUSTOMERS_TONES[resolvedTone];
  const text = label ?? (code ? ct(`${namespace}.${code}`) : ct("customers.common.unknown"));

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
    </span>
  );
}

// =============================================================================
// 2. PII — майдони маскшуда
// =============================================================================

export interface CustomerMaskedFieldProps {
  /** Қимате, ки сервер дод — бе иҷозат аллакай маскшуда меояд. */
  value: string | null | undefined;
  /** Оё корбар `customers.view_sensitive` дорад? */
  canView: boolean;
  fallback?: string;
  style?: CSSProperties;
}

/**
 * Майдони PII (телефон, почта, рақами супоришнома).
 *
 * Се ҳолат:
 *   1. иҷозат ҳаст ва қимат кушода — матни оддӣ;
 *   2. қимат холӣ — fallback;
 *   3. қимат маскшуда Ё иҷозат нест — қимат + нишонаи НАМОЁНи «Пинҳон» бо
 *      шарҳ (`title` + матни экранхон).
 */
export function CustomerMaskedField({
  value,
  canView,
  fallback = "—",
  style,
}: CustomerMaskedFieldProps) {
  const { ct } = useCustomersText();

  const empty = value === null || value === undefined || value === "";
  const masked = !empty && isCustomerMasked(value);

  if (empty) return <span style={style}>{fallback}</span>;
  if (canView && !masked) return <span style={style}>{value}</span>;

  const hint = ct("customers.common.maskedHint");

  return (
    <span
      data-masked="1"
      style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap", ...style }}
    >
      <span style={monoStyle}>
        {masked ? value : "•••"}
      </span>
      <span
        title={hint}
        style={{
          ...badgeStyle,
          background: CUSTOMERS_TONES.muted.background,
          color: CUSTOMERS_TONES.muted.color,
          borderColor: CUSTOMERS_TONES.muted.border,
        }}
      >
        {ct("customers.common.masked")}
      </span>
      <span style={srOnly}>{hint}</span>
    </span>
  );
}

// =============================================================================
// 3. Ҳолати боркунӣ
// =============================================================================

export interface CustomersSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function CustomersSkeleton({ width = "100%", height = 12, style }: CustomersSkeletonProps) {
  useCustomersSharedStyles();
  return <span className="bhcu-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type CustomersLoadingVariant = "block" | "inline" | "panel";

export interface CustomersLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: CustomersLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
export function CustomersLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: CustomersLoadingStateProps) {
  const { ct } = useCustomersText();
  useCustomersSharedStyles();

  const text = label ?? ct("customers.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <CustomersSkeleton width={80} />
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
        <CustomersSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: customersColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// 4. Ҳолати холӣ
// =============================================================================

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type CustomersEmptyVariant = "empty" | "noResults";

export interface CustomersEmptyStateProps {
  variant?: CustomersEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function CustomersEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: CustomersEmptyStateProps) {
  const { ct } = useCustomersText();

  const resolvedTitle =
    title ?? ct(variant === "noResults" ? "customers.common.noResults" : "customers.common.empty");
  const resolvedHint =
    hint ??
    ct(variant === "noResults" ? "customers.common.noResultsHint" : "customers.common.emptyHint");

  useCustomersSharedStyles();

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: customersColors.textMuted,
        ...style,
      }}
    >
      {compact ? null : (
        <span className="bh-empty-mark">
          {variant === "noResults" ? <IconSearch size={22} /> : <IconInbox size={22} />}
        </span>
      )}
      <p style={{ margin: 0, fontSize: compact ? 14 : 15, fontWeight: 600, color: customersColors.text }}>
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
// 5. Ҳолати хато
// =============================================================================

export type CustomersErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<
  Record<CustomersErrorVariant, { title: string; hint: string }>
> = {
  error: { title: "customers.common.error", hint: "customers.common.errorHint" },
  forbidden: { title: "customers.common.forbidden", hint: "customers.common.forbiddenHint" },
  notFound: { title: "customers.common.notFound", hint: "customers.common.notFoundHint" },
  // 422: такрор ҳамон натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад.
  businessRule: { title: "customers.common.error", hint: "customers.common.reportHint" },
};

export interface CustomersErrorStateProps {
  variant?: CustomersErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useCustomersError().message`). */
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

export function CustomersErrorState({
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
}: CustomersErrorStateProps) {
  const { ct } = useCustomersText();
  const keys = ERROR_VARIANT_KEYS[variant];
  useCustomersSharedStyles();

  // Панел бо тасмаи 3px-и хатар дар чап — шакл + матн, на танҳо ранг.
  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        padding: compact ? "10px 14px" : "16px 20px",
        border: `1px solid ${customersColors.border}`,
        borderLeft: `3px solid ${customersColors.danger}`,
        borderRadius: 8,
        background: customersColors.surface,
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
          color: customersColors.text,
        }}
      >
        <IconError size={18} style={{ color: customersColors.danger, flex: "0 0 auto" }} />
        <span>{title ?? ct(keys.title)}</span>
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {hint ?? ct(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {ct("customers.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {ct("customers.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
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
              {retryLabel ?? ct("customers.common.action.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// 6. Майдони форма
// =============================================================================

export type CustomersFieldErrors = Record<string, string>;

export interface CustomersFieldProps {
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

/** Ҷуфти «label + control» бо пайванди пурраи ARIA (ҳамон §28). */
export function CustomersField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: CustomersFieldProps) {
  const { ct } = useCustomersText();
  const generated = useId();
  const hintId = `${htmlFor}-hint-${generated}`;
  const errorId = `${htmlFor}-error-${generated}`;

  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="stack" style={{ gap: 4, minWidth: 0, ...style }}>
      <label
        htmlFor={htmlFor}
        style={{ fontSize: 13, fontWeight: 600, color: customersColors.textStrong, lineHeight: "18px" }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: customersColors.danger }}>
              *
            </span>
            <span style={srOnly}>{ct("customers.common.required")}</span>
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
          style={{ fontSize: 12, color: customersColors.danger, fontWeight: 600 }}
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
    borderColor: invalid ? customersColors.danger : customersColors.borderStrong,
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
