"use client";

// Кирпичҳои ХУРДи муштарак: ҳолати боркунӣ/холӣ/хато ва майдони дастрас.
//
// Ин ҷо ҳеҷ дархост, ҳеҷ иҷозат ва ҳеҷ ҳолати домен нест — танҳо render.
//
// *** ЧАРО `ConstructionField` ҷудо аст (§28) ***
// Талабот мегӯяд: «ҳар форма `aria-describedby` барои хато». Агар ҳар форма
// инро худаш мегузошт, як форма дер ё зуд фаромӯш мешуд ва маҳз ҳамон ҷо
// корбари screen reader намедонист, ки кадом майдон нодуруст аст. Ин ҷо
// пайванди `label` -> `input` -> `hint`+`error` ЯК ҷо сохта мешавад ва ҳар
// форма онро ройгон мегирад.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconError, IconInbox, IconLock, IconSearch, bhRadius } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { constructionColors, panelStyle, srOnly, useConstructionSharedStyles } from "../styles";

// --- ҳолати боркунӣ ----------------------------------------------------------

export interface ConstructionSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"` аст. */
export function ConstructionSkeleton({
  width = "100%",
  height = 12,
  style,
}: ConstructionSkeletonProps) {
  useConstructionSharedStyles();
  return <span className="bhc-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type ConstructionLoadingVariant = "block" | "inline" | "panel";

export interface ConstructionLoadingStateProps {
  /** Матни эълон; пешфарз — `construction.common.loading`. */
  label?: string;
  rows?: number;
  variant?: ConstructionLoadingVariant;
  style?: CSSProperties;
}

/**
 * Скелет + эълони `aria-live`.
 *
 * ЧАРО `aria-live`: скелет танҳо ЧАШМӢ аст (`aria-hidden`), ва бе матни зинда
 * корбари screen reader пас аз пахши «Ҷустуҷӯ» ҳеҷ чиз намешунид.
 */
export function ConstructionLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: ConstructionLoadingStateProps) {
  const { t } = useLocale();
  useConstructionSharedStyles();

  const text = label ?? t("construction.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <ConstructionSkeleton width={80} />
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
        <ConstructionSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: constructionColors.textMuted }}>{text}</span>
    </div>
  );
}

// --- ҳолати холӣ -------------------------------------------------------------

/**
 * Ду ҳолати ТАМОМАН ФАРҚКУНАНДА, ки набояд як хел бошанд:
 *   * `empty`     — ҳанӯз ҳеҷ сатр сохта нашудааст -> «Сатри аввалро созед»;
 *   * `noResults` — сатр ҳаст, вале филтр ҳеҷ чиз нагузошт -> «Филтрро суст
 *     кунед».
 * Бо як матни ягона корбар филтри фаъолро намедид ва фикр мекард, ки маълумот
 * гум шудааст.
 */
export type ConstructionEmptyVariant = "empty" | "noResults";

export interface ConstructionEmptyStateProps {
  variant?: ConstructionEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function ConstructionEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: ConstructionEmptyStateProps) {
  const { t } = useLocale();
  useConstructionSharedStyles();

  const resolvedTitle =
    title ??
    t(variant === "noResults" ? "construction.common.noResults" : "construction.common.emptyTitle");
  const resolvedHint =
    hint ??
    t(
      variant === "noResults"
        ? "construction.common.noResultsHint"
        : "construction.common.emptyHint"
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
        color: constructionColors.textMuted,
        ...style,
      }}
    >
      {/* Нишонаи 44px рӯи заминаи фурӯрафта — танҳо ороиш, маъно дар матн аст. */}
      <span
        aria-hidden="true"
        style={{
          width: compact ? 36 : 44,
          height: compact ? 36 : 44,
          borderRadius: bhRadius.lg,
          display: "grid",
          placeItems: "center",
          background: constructionColors.surfaceSunken,
          color: constructionColors.textMuted,
        }}
      >
        {variant === "noResults" ? <IconSearch size={20} /> : <IconInbox size={20} />}
      </span>
      <p
        style={{
          margin: 0,
          fontSize: compact ? 14 : 15,
          fontWeight: 600,
          color: constructionColors.text,
        }}
      >
        {resolvedTitle}
      </p>
      <p style={{ margin: 0, maxWidth: 420, fontSize: 13, color: constructionColors.textMuted }}>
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

export type ConstructionErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<
  Record<ConstructionErrorVariant, { title: string; hint: string }>
> = {
  error: { title: "construction.common.errorTitle", hint: "construction.common.errorHint" },
  forbidden: {
    title: "construction.common.forbiddenTitle",
    hint: "construction.common.forbiddenHint",
  },
  notFound: { title: "construction.common.notFoundTitle", hint: "construction.common.notFoundHint" },
  // ЧАРО ҷудо: 422 маънои «саҳифаро нав кунед»-ро НАДОРАД. Такрор ҳамон
  // натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад.
  businessRule: {
    title: "construction.common.ruleTitle",
    hint: "construction.common.ruleHint",
  },
};

export interface ConstructionErrorStateProps {
  variant?: ConstructionErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useConstructionError().message`). */
  message?: string | null;
  hint?: string;
  /** `request_id`-и `ApiClientError` — бе он дастгирӣ сатри логро намеёбад. */
  requestId?: string | null;
  /** Коди иҷозати норасида (`requiredPermissionFromError`). */
  requiredPermission?: string | null;
  details?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function ConstructionErrorState({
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
}: ConstructionErrorStateProps) {
  const { t } = useLocale();
  useConstructionSharedStyles();

  const keys = ERROR_VARIANT_KEYS[variant];

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      // Панел бо тасмаи 3px-и хатар дар чап: хато ҳамчун сатҳи ҷудо хонда
      // мешавад, на ҳамчун матни сурхи партофташуда.
      style={{
        gap: 8,
        padding: compact ? "10px 14px" : "16px 18px",
        border: `1px solid ${constructionColors.border}`,
        borderLeft: `3px solid ${constructionColors.danger}`,
        borderRadius: bhRadius.lg,
        background: constructionColors.surface,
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
          color: constructionColors.text,
        }}
      >
        <span style={{ color: constructionColors.danger, display: "inline-flex" }}>
          {variant === "forbidden" ? <IconLock size={18} /> : <IconError size={18} />}
        </span>
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0, fontSize: 14 }}>{message}</p> : null}
      <p style={{ margin: 0, fontSize: 13, color: constructionColors.textMuted }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p style={{ margin: 0, fontSize: 12, color: constructionColors.textMuted }}>
          {t("construction.errors.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p style={{ margin: 0, fontSize: 12, color: constructionColors.textMuted }}>
          {t("construction.errors.requestId")}:{" "}
          <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          {onRetry ? (
            <button type="button" className="bh-btn" data-variant="secondary" onClick={onRetry}>
              {retryLabel ?? t("construction.common.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// --- майдони форма -----------------------------------------------------------

/** Ҳамаи хатоҳои майдонҳо: `{ номи майдон -> паёми маҳаллисозишуда }`. */
export type ConstructionFieldErrors = Record<string, string>;

export interface ConstructionFieldProps {
  label: string;
  /** `id`-и унсури воридот — `label` ва `aria-describedby` ба он мебанданд. */
  htmlFor: string;
  hint?: string;
  /** Паёми хато (аз сервер ё аз санҷиши маҳаллӣ). */
  error?: string | undefined;
  required?: boolean;
  children: (ids: {
    /** Ба унсури воридот `aria-describedby` гузошта шавад. */
    describedBy: string | undefined;
    invalid: boolean;
    required: boolean;
  }) => ReactNode;
  style?: CSSProperties;
}

/**
 * Ҷуфти «label + control» бо пайванди ПУРРАи ARIA.
 *
 * `aria-describedby` ба ҲАР ДУ (hint ва хато) ишора мекунад ва тартиб муҳим
 * аст: хато ОХИР меистад, то screen reader онро охирин хонад ва он дар хотир
 * монад.
 */
export function ConstructionField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: ConstructionFieldProps) {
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
        style={{ fontSize: 13, fontWeight: 600, lineHeight: "18px", color: constructionColors.textStrong }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: constructionColors.accentText }}>
              *
            </span>
            <span style={srOnly}>{t("construction.common.required")}</span>
          </>
        ) : null}
      </label>

      {children({ describedBy, invalid: Boolean(error), required })}

      {hint ? (
        <span id={hintId} style={{ fontSize: 12, color: constructionColors.textMuted }}>
          {hint}
        </span>
      ) : null}

      {error ? (
        <span
          id={errorId}
          // `role="alert"` барои ҲАР майдон: хатои сервер баъди submit пайдо
          // мешавад ва бе эълон корбари screen reader онро умуман намедид.
          role="alert"
          style={{ fontSize: 12, color: constructionColors.danger, fontWeight: 600 }}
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
    borderColor: invalid ? constructionColors.danger : constructionColors.borderStrong,
  };
}

/**
 * Оё компонент дар БРАУЗЕР зинда шуд?
 *
 * Markup-и server пеш аз пайвастшавии React ҳам намоён ва ҳам «пахшшаванда»
 * аст — вале ягон handler надорад. Дар ҳамин фосила матни воридкарда ҳангоми
 * hydration бо қимати `props` иваз мегардад ва корбар мебинад, ки навиштаи ӯ
 * нопадид шуд. `useEffect` танҳо БАЪДИ hydration иҷро мешавад.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

/** Қимати атрибути `data-hydrated` (ҳамеша сатр, то SSR ва CSR якхела бошанд). */
export function hydratedAttribute(hydrated: boolean): "true" | "false" {
  return hydrated ? "true" : "false";
}
