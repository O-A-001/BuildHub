"use client";

// Кирпичҳои ХУРДи бахши operations: боркунӣ/холӣ/хато, майдони дастрас,
// нишонаи ҳолат ва — муҳимтарин барои workforce — намоиши PII-и маскшуда.
//
// *** ҚОИДАИ PII ***
// Бе `workforce.view_sensitive` сервер қиматро аллакай `****XXXX` мефиристад.
// Вазифаи UI пинҳон кардан НЕСТ — вазифаи он ФАҲМОНДАН аст, ки чаро корбар
// қимати пурраро намебинад; ситорачаҳои хом ҳамчун «маълумоти вайрон» хонда
// мешуданд.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { isMaskedValue } from "@buildhub/types";
import type { Locale } from "@buildhub/i18n";
import { IconError, IconInbox, IconSearch } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  WORKFORCE_STATUS_TONES,
  WORKFORCE_TONES,
  badgeStyle,
  panelStyle,
  srOnly,
  toneFromMap,
  useWorkforceOpsStyles,
  workforceColors,
  type WorkforceTone,
} from "./styles";

// =============================================================================
// 0. Сана ва вақт — танҳо ФОРМАТ, ҳеҷ ҳисоб
// =============================================================================

const INTL_LOCALES: Readonly<Record<Locale, string>> = {
  tg: "tg-TJ",
  ru: "ru-RU",
  en: "en-GB",
};

/** `ISODate` -> матни маҳаллӣ; сатри холӣ/`null` -> `fallback`. */
export function dateText(
  value: string | null | undefined,
  locale: Locale,
  fallback = "—"
): string {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { dateStyle: "medium" }).format(parsed);
}

/** `ISODateTime` -> «сана, соат:дақиқа»-и маҳаллӣ. */
export function dateTimeText(
  value: string | null | undefined,
  locale: Locale,
  fallback = "—"
): string {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    dateStyle: "short",
    timeStyle: "short",
  }).format(parsed);
}

/** Танҳо соат:дақиқаи маҳаллӣ (барои сутунҳои Омад/Рафт). */
export function timeText(
  value: string | null | undefined,
  locale: Locale,
  fallback = "—"
): string {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { timeStyle: "short" }).format(parsed);
}

/** "HH:MM:SS"-и қолиби баст -> "HH:MM" (танҳо буриши сатр, бе Date). */
export function clockText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value.length >= 5 ? value.slice(0, 5) : value;
}

/** Санаи имрӯз дар шакли ISO (`YYYY-MM-DD`) аз соати МАҲАЛЛИИ браузер. */
export function todayISO(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// =============================================================================
// 1. Нишонаи ҳолат
// =============================================================================

export interface WorkforceStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Гурӯҳи enum-и i18n, масалан `workforce.attendanceStatus`. */
  namespace?: string;
  tone?: WorkforceTone;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

/** §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист. */
export function WorkforceStatusBadge({
  label,
  code,
  namespace = "workforce.attendanceStatus",
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: WorkforceStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(WORKFORCE_STATUS_TONES, code);
  const palette = WORKFORCE_TONES[resolvedTone];

  const text = label ?? (code ? t(`${namespace}.${code}`) : t("workforce.common.unknown"));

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
      {/* Матн бо эллипсис бурида мешавад — `title` матни пурраро нигоҳ
          медорад, бинобар ин ҳеҷ маълумот гум намешавад (ниг. `badgeStyle`). */}
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{text}</span>
      {suffix}
    </span>
  );
}

// =============================================================================
// 2. PII — қимати эҳтимолан маскшуда
// =============================================================================

export interface MaskedValueProps {
  /** Қимате, ки сервер дод — метавонад аллакай `****XXXX` бошад. */
  value: string | null | undefined;
  fallback?: string;
  style?: CSSProperties;
}

/**
 * Майдони ҲАССОС: агар сервер онро маск карда бошад (`****XXXX`), UI нишонаи
 * «Пинҳон» ва шарҳи иҷозатро илова мекунад — ҳам дар мобилӣ хондан мешавад,
 * ҳам корбар мефаҳмад, ки ин маҳдудияти иҷозат аст, на маълумоти вайрон.
 */
export function MaskedValue({ value, fallback = "—", style }: MaskedValueProps) {
  const { t } = useLocale();
  const text = value === null || value === undefined || value === "" ? fallback : value;

  if (!isMaskedValue(value)) {
    return <span style={style}>{text}</span>;
  }

  return (
    <span
      className="row"
      style={{ gap: 6, alignItems: "center", flexWrap: "wrap", ...style }}
      title={t("workforce.common.maskedHint")}
    >
      <span data-masked="1">{text}</span>
      <span
        style={{
          ...badgeStyle,
          background: WORKFORCE_TONES.muted.background,
          color: WORKFORCE_TONES.muted.color,
          borderColor: WORKFORCE_TONES.muted.border,
        }}
      >
        {t("workforce.common.masked")}
      </span>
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
  useWorkforceOpsStyles();
  return <span className="bhwo-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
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
  useWorkforceOpsStyles();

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

  useWorkforceOpsStyles();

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

  useWorkforceOpsStyles();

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

/** Ҷуфти «label + control» бо пайванди пурраи ARIA (ҳамон §28-и Phase 5/6). */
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

/** UUID-и дароз -> 8 аломати аввал (танҳо намоиш; қимати пурра дар `title`). */
export function shortId(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value.length > 8 ? value.slice(0, 8) : value;
}
