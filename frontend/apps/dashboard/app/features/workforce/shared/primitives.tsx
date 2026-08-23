"use client";

// Кирпичҳои ХУРДи муштараки қувваи корӣ: боркунӣ/холӣ/хато, майдони форма,
// нишонаҳои ҳолат ва — муҳимтарин — намоиши PII-и МАСКШУДА.
//
// *** ҚОИДАИ PII (Phase 8) ***
// Бе `workforce.view_sensitive` сервер телефон/почта/рақами ҳуҷҷатро ҳамчун
// `****XXXX` мефиристад. Вазифаи UI пинҳон кардан НЕСТ — вазифаи он ФАҲМОНДАН
// аст, ки чаро корбар қимати пурраро намебинад: `MaskedField` дар паҳлӯи
// қимат нишонаи НАМОЁНи «Пинҳон» мегузорад (на танҳо title, ки дар телефон
// кор намекунад) ва шарҳро дар атрибути `title` такрор мекунад.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { isMaskedValue } from "@buildhub/types";
import { IconError, IconInbox, IconSearch, IconUser, monoStyle } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  CERTIFICATION_STATUS_TONES,
  WORKER_STATUS_TONES,
  WORKFORCE_TONES,
  badgeStyle,
  panelStyle,
  srOnly,
  toneFromMap,
  useWorkforceSharedStyles,
  workforceColors,
  type WorkforceTone,
} from "./styles";

// =============================================================================
// 0. Ёварони соф
// =============================================================================

/** Матни санаи ISO (танҳо қисми сана) ё fallback. */
export function dateText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value.slice(0, 10);
}

/** ID-и кӯтоҳ барои сатрҳое, ки рақами хондашаванда надоранд. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

/**
 * Дақиқаҳои сервер ҳамчун `Xс Yд`.
 *
 * Ҳисоб дар клиент НЕСТ — танҳо ФОРМАТи адади тайёри сервер
 * (`worked_minutes`, `regular_minutes` ва ғ.).
 */
export function minutesText(minutes: number | null | undefined, fallback = "—"): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return fallback;
  const whole = Math.floor(Math.abs(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  const sign = minutes < 0 ? "-" : "";
  if (hours === 0) return `${sign}${rest}m`;
  return `${sign}${hours}h ${rest.toString().padStart(2, "0")}m`;
}

/** Ҳарфҳои аввали ном (то 2) барои аватар — танҳо намоиш. */
export function initialsOf(name: string | null | undefined): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? "";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? "") : "";
  return `${first}${second}`;
}

export interface WorkforceAvatarProps {
  /** Номи пурра — ҳарфҳои аввал аз он гирифта мешаванд. */
  name: string | null | undefined;
  size?: "sm" | "md" | "lg";
  style?: CSSProperties;
}

/**
 * Аватари ҳарфҳои аввал — доираи фурӯрафта, бе тасвир. Ҳамеша `aria-hidden`:
 * ном дар паҳлӯ ҳамчун матн ҳаст.
 */
export function WorkforceAvatar({ name, size = "md", style }: WorkforceAvatarProps) {
  useWorkforceSharedStyles();
  const initials = initialsOf(name);
  return (
    <span className="bhwf-avatar" data-size={size} aria-hidden="true" style={style}>
      {initials === "" ? <IconUser size={size === "sm" ? 12 : 16} /> : initials}
    </span>
  );
}

// =============================================================================
// 1. Нишонаҳои ҳолат
// =============================================================================

export interface WorkforceStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте `label` набошад. */
  labelKey?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n, масалан `workforce.workerStatus`. */
  namespace?: string;
  /** Харитаи оҳангҳо; пешфарз — ҳолатҳои корманд. */
  toneMap?: Readonly<Record<string, WorkforceTone>>;
  tone?: WorkforceTone;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

/** §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист. */
export function WorkforceStatusBadge({
  label,
  labelKey,
  code,
  namespace = "workforce.workerStatus",
  toneMap = WORKER_STATUS_TONES,
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: WorkforceStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(toneMap, code);
  const palette = WORKFORCE_TONES[resolvedTone];

  const key = labelKey ?? (code ? `${namespace}.${code}` : null);
  const text = label ?? (key ? t(key) : t("workforce.common.unknown"));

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
      {suffix}
    </span>
  );
}

export interface WorkerStatusBadgeProps {
  /** `Worker.status` — танҳо аз сервер, ҳеҷ гоҳ дар UI ҳисоб намешавад. */
  status: string;
  style?: CSSProperties;
}

/** Нишонаи ҳолати КОРМАНД (`workforce.workerStatus.*`). */
export function WorkerStatusBadge({ status, style }: WorkerStatusBadgeProps) {
  return (
    <WorkforceStatusBadge
      code={status}
      namespace="workforce.workerStatus"
      toneMap={WORKER_STATUS_TONES}
      style={style}
    />
  );
}

export interface CertificationStatusBadgeProps {
  /** Статуси ДЕРИВАТИВИИ сервер — UI ҳеҷ гоҳ онро аз санаҳо ҳисоб намекунад. */
  status: string;
  style?: CSSProperties;
}

/** Нишонаи статуси сертификат (`workforce.certificationStatus.*`). */
export function CertificationStatusBadge({ status, style }: CertificationStatusBadgeProps) {
  return (
    <WorkforceStatusBadge
      code={status}
      namespace="workforce.certificationStatus"
      toneMap={CERTIFICATION_STATUS_TONES}
      style={style}
    />
  );
}

// =============================================================================
// 2. PII — майдони маскшуда
// =============================================================================

export interface MaskedFieldProps {
  /** Қимате, ки сервер дод — бе иҷозат аллакай `****XXXX` меояд. */
  value: string | null | undefined;
  /** Оё корбар `workforce.view_sensitive` дорад? */
  canView: boolean;
  fallback?: string;
  style?: CSSProperties;
}

/**
 * Майдони PII (телефони шахсӣ, почта, рақами сертификат/ҳуҷҷат).
 *
 * Се ҳолат:
 *   1. иҷозат ҳаст ва қимат кушода — матни оддӣ;
 *   2. қимат холӣ — fallback;
 *   3. қимат маскшуда Ё иҷозат нест — думчаи маскшуда + нишонаи НАМОЁНи
 *      «Пинҳон» бо шарҳ (title + матни экранхон). Нишона матн дорад, на танҳо
 *      icon/title — дар телефон hover нест.
 */
export function MaskedField({ value, canView, fallback = "—", style }: MaskedFieldProps) {
  const { t } = useLocale();

  const empty = value === null || value === undefined || value === "";
  const masked = !empty && isMaskedValue(value);

  if (empty) {
    return <span style={style}>{fallback}</span>;
  }

  if (canView && !masked) {
    return <span style={style}>{value}</span>;
  }

  const hint = t("workforce.common.maskedHint");

  return (
    <span
      data-masked="1"
      style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap", ...style }}
    >
      <span style={monoStyle}>
        {masked ? value : "****"}
      </span>
      <span
        title={hint}
        style={{
          ...badgeStyle,
          background: WORKFORCE_TONES.muted.background,
          color: WORKFORCE_TONES.muted.color,
          borderColor: WORKFORCE_TONES.muted.border,
        }}
      >
        {t("workforce.common.masked")}
      </span>
      <span style={srOnly}>{hint}</span>
    </span>
  );
}

// =============================================================================
// 3. Ҳолати боркунӣ
// =============================================================================

export interface WorkforceSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function WorkforceSkeleton({ width = "100%", height = 12, style }: WorkforceSkeletonProps) {
  useWorkforceSharedStyles();
  return <span className="bhwf-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type WorkforceLoadingVariant = "block" | "inline" | "panel";

export interface WorkforceLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: WorkforceLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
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

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <WorkforceSkeleton width={80} />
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
        <WorkforceSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: workforceColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// 4. Ҳолати холӣ
// =============================================================================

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

export type WorkforceErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<
  Record<WorkforceErrorVariant, { title: string; hint: string }>
> = {
  error: { title: "workforce.common.error", hint: "workforce.common.errorHint" },
  forbidden: { title: "workforce.common.forbidden", hint: "workforce.common.forbiddenHint" },
  notFound: { title: "workforce.common.notFound", hint: "workforce.common.notFoundHint" },
  // 422: такрор ҳамон натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад.
  businessRule: { title: "workforce.common.error", hint: "workforce.common.reportHint" },
};

export interface WorkforceErrorStateProps {
  variant?: WorkforceErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useWorkforceError().message`). */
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

export function WorkforceErrorState({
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
          {t("workforce.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("workforce.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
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
              {retryLabel ?? t("workforce.common.action.retry")}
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

export type WorkforceFieldErrors = Record<string, string>;

export interface WorkforceFieldProps {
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

/** Ҷуфти «label + control» бо пайванди пурраи ARIA (ҳамон §28-и Phase 5–7). */
export function WorkforceField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: WorkforceFieldProps) {
  const { t } = useLocale();
  const generated = useId();
  const hintId = `${htmlFor}-hint-${generated}`;
  const errorId = `${htmlFor}-error-${generated}`;

  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="stack" style={{ gap: 4, minWidth: 0, ...style }}>
      <label
        htmlFor={htmlFor}
        style={{ fontSize: 13, fontWeight: 600, color: workforceColors.textStrong, lineHeight: "18px" }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: workforceColors.danger }}>
              *
            </span>
            <span style={srOnly}>{t("workforce.common.required")}</span>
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
          style={{ fontSize: 12, color: workforceColors.danger, fontWeight: 600 }}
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
    borderColor: invalid ? workforceColors.danger : workforceColors.borderStrong,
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
