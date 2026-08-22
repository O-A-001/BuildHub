"use client";

// Кирпичҳои ХУРДи муштараки МАРКАЗИ ҲУҶҶАТ: нишонаи ҳолат, боркунӣ, ҳолати
// холӣ, ҳолати хато, banner, майдони форма ва сутунчаи SVG-и худӣ.
//
// *** ҚОИДАИ §28 ***
// Ранг ҳеҷ гоҳ ягона ҳомили маъно нест. Ҳар нишона матн дорад ва ҳар ҳолати
// хато ном дорад, на танҳо ранги сурх.
//
// *** ЧАРО ДИАГРАММА SVG-И ХУДӢ АСТ ***
// Ҳеҷ китобхонаи диаграмма ворид намешавад. `DocumentBarList` як `<svg>`-и
// сода бо ҷадвали ҲАМРОҲ месозад: рақаме, ки танҳо дар расм ҳаст, барои
// корбари screen reader вуҷуд надорад. Ҷадвал `visually hidden` нест — он
// зери диаграмма ва барои ҳама намоён аст.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import {
  DOCUMENT_TONES,
  badgeStyle,
  documentColors,
  documentToneFromMap,
  panelStyle,
  srOnly,
  useDocumentStyles,
  type DocumentTone,
} from "./styles";

// =============================================================================
// 1. Нишонаи ҳолат
// =============================================================================

export interface DocumentBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n (`DOCUMENT_NAMESPACES.*`). */
  namespace?: string;
  toneMap?: Readonly<Record<string, DocumentTone>>;
  tone?: DocumentTone;
  withDot?: boolean;
  title?: string;
  style?: CSSProperties;
}

/**
 * §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист.
 *
 * *** КОДИ НОШИНОС ***
 * Ҳолати нави backend нишонаро НАМЕШИКАНАД: оҳанг ба `neutral` меафтад ва матн
 * ба fallback-и «Номаълум». Коди хом танҳо дар `data-code` мемонад — он барои
 * тест ва devtools аст, на барои корбар (§127).
 */
export function DocumentBadge({
  label,
  code,
  namespace,
  toneMap = {},
  tone,
  withDot = true,
  title,
  style,
}: DocumentBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? documentToneFromMap(toneMap, code);
  const palette = DOCUMENT_TONES[resolvedTone];

  const key = code && namespace ? `${namespace}.${code}` : null;
  const translated = key === null ? null : t(key);
  // `translate()` барои калиди номаълум ХУДИ калидро бармегардонад — маҳз
  // ҳамин ҷо коди хом ба экран мебаромад.
  const text =
    label ?? (translated !== null && translated !== key ? translated : t("documents.common.unknown"));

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
    </span>
  );
}

// =============================================================================
// 2. Ҳолати боркунӣ
// =============================================================================

export interface DocumentSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function DocumentSkeleton({ width = "100%", height = 12, style }: DocumentSkeletonProps) {
  useDocumentStyles();
  return <span className="bhd-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type DocumentLoadingVariant = "block" | "inline" | "panel";

export interface DocumentLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: DocumentLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
export function DocumentLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: DocumentLoadingStateProps) {
  const { t } = useLocale();
  useDocumentStyles();

  const text = label ?? t("documents.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <DocumentSkeleton width={80} />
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
        <DocumentSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: documentColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// 3. Ҳолати холӣ
// =============================================================================

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type DocumentEmptyVariant = "empty" | "noResults";

export interface DocumentEmptyStateProps {
  variant?: DocumentEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function DocumentEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: DocumentEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "documents.common.noResults" : "documents.common.empty");
  const resolvedHint =
    hint ??
    t(variant === "noResults" ? "documents.common.noResultsHint" : "documents.common.emptyHint");

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: documentColors.textMuted,
        ...style,
      }}
    >
      <p style={{ margin: 0, fontSize: compact ? 14 : 16, fontWeight: 600, color: documentColors.text }}>
        {resolvedTitle}
      </p>
      {resolvedHint === "" ? null : (
        <p className="muted" style={{ margin: 0, maxWidth: 460 }}>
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
 * `rateLimited` ҳолати ХОСИ ин домен аст.
 *
 * Он аз `error`-и оддӣ ҶУДОСТ, зеро роҳи баромад ФАРҚ мекунад: дар хатои оддӣ
 * корбар «такрор» мезанад ва он метавонад кӯмак кунад; дар 429 такрори ФАВРӢ
 * ҳамон 429-ро медиҳад ва корбар бояд СОНИЯҲО интизор шавад. Тугмаи «Такрор»
 * дар он ҷо корбарро дар доира мегардонд.
 */
export type DocumentErrorVariant =
  | "error"
  | "forbidden"
  | "notFound"
  | "businessRule"
  | "rateLimited";

const ERROR_VARIANT_KEYS: Readonly<Record<DocumentErrorVariant, { title: string; hint: string }>> = {
  error: { title: "documents.common.error", hint: "documents.common.errorHint" },
  forbidden: { title: "documents.common.forbidden", hint: "documents.common.forbiddenHint" },
  notFound: { title: "documents.common.notFound", hint: "documents.common.notFoundHint" },
  // 422: такрор ҳамон натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад.
  businessRule: { title: "documents.common.error", hint: "documents.common.reportHint" },
  rateLimited: { title: "documents.common.error", hint: "documents.search.throttled" },
};

export interface DocumentErrorStateProps {
  variant?: DocumentErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useDocumentError().message`). */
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

export function DocumentErrorState({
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
}: DocumentErrorStateProps) {
  const { t } = useLocale();
  const keys = ERROR_VARIANT_KEYS[variant];

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{ gap: 8, padding: compact ? "12px 0" : "24px 0", ...style }}
    >
      <p style={{ margin: 0, fontWeight: 700, color: documentColors.danger }}>
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("documents.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("documents.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8 }}>
          {onRetry ? (
            <button type="button" className="bhd-focusable" onClick={onRetry}>
              {retryLabel ?? t("documents.common.action.retry")}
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

export interface DocumentBannerProps {
  tone?: DocumentTone;
  title: string;
  message?: string;
  hint?: string;
  action?: ReactNode;
  /** `alert` барои хабари фаврӣ, `status` барои хабари контекстӣ. */
  role?: "alert" | "status";
  testId?: string;
  style?: CSSProperties;
}

/**
 * Хабари намоён дар болои саҳифа.
 *
 * §28: ранг ягона аломат нест — сарлавҳа матни ошкор дорад ва `role` онро ба
 * дарахти дастрасӣ низ мебарорад. Маҳз ҳамин компонент хабари «феҳрист аз
 * индекс хонда мешавад» ва «ҷустуҷӯ мазмуни файлро намебинад»-ро мебарад.
 */
export function DocumentBanner({
  tone = "info",
  title,
  message,
  hint,
  action,
  role = "status",
  testId,
  style,
}: DocumentBannerProps) {
  const palette = DOCUMENT_TONES[tone];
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

export type DocumentFieldErrors = Record<string, string>;

export interface DocumentFieldProps {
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

/** Ҷуфти «label + control» бо пайванди пурраи ARIA (ҳамон §28-и Phase 5–12). */
export function DocumentField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: DocumentFieldProps) {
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
            <span aria-hidden="true" style={{ color: documentColors.danger }}>
              *
            </span>
            <span style={srOnly}>{t("documents.common.required")}</span>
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
          style={{ fontSize: 12, color: documentColors.danger, fontWeight: 600 }}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Услуби ягонаи унсури воридот; ҳангоми хато сарҳад сурх мешавад. */
export function documentControlStyle(invalid: boolean): CSSProperties {
  return {
    width: "100%",
    borderColor: invalid ? documentColors.danger : documentColors.borderStrong,
  };
}

/** Оё компонент дар БРАУЗЕР зинда шуд (баъди hydration)? */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

/**
 * Қимати атрибути `data-hydrated` — ҲАМЕША сатр.
 *
 * Функсияи ҷудо аст, то SSR ва CSR айнан ҳамон атрибутро диҳанд: `undefined`
 * дар сервер атрибутро умуман намесохт ва React ҳангоми hydration огоҳии
 * номувофиқатӣ медод.
 */
export function hydratedAttribute(hydrated: boolean): "true" | "false" {
  return hydrated ? "true" : "false";
}

// =============================================================================
// 7. Сутунчаи SVG-и ХУДӢ (бе ҳеҷ китобхона)
// =============================================================================

export interface DocumentBarItem {
  key: string;
  label: string;
  value: number;
}

export interface DocumentBarListProps {
  items: readonly DocumentBarItem[];
  /** Матни `<caption>`-и ҷадвали ҲАМРОҲ — барои screen reader ҲАТМИСТ. */
  caption: string;
  valueHeader: string;
  labelHeader: string;
  style?: CSSProperties;
}

/**
 * Рӯйхати сутунчаҳо + ҷадвали ҲАМРОҲ.
 *
 * *** ЧАРО ҶАДВАЛ ҲАТМИСТ ***
 * `<svg>` барои корбари screen reader холист. Ҳар рақами диаграмма бояд дар
 * матн низ бошад — вагарна «сабад: харид 3, молия 1» танҳо барои биноён вуҷуд
 * дошт. Ҷадвал пинҳон НЕСТ: он зери диаграмма ва барои ҳама намоён аст, зеро
 * рақами дақиқ аз дарозии сутунча ҳамеша хондатар аст.
 */
export function DocumentBarList({
  items,
  caption,
  valueHeader,
  labelHeader,
  style,
}: DocumentBarListProps) {
  useDocumentStyles();
  const max = items.reduce((acc, item) => Math.max(acc, item.value), 0);

  return (
    <div className="stack" style={{ gap: 10, minWidth: 0, ...style }}>
      <div className="stack" style={{ gap: 6 }} aria-hidden="true">
        {items.map((item) => {
          const width = max === 0 ? 0 : Math.round((item.value / max) * 100);
          return (
            <div key={item.key} className="bhd-bar-row">
              <span style={{ fontSize: 12, color: documentColors.textMuted }}>{item.label}</span>
              <svg
                viewBox="0 0 100 10"
                preserveAspectRatio="none"
                style={{ width: "100%", height: 10, display: "block" }}
                role="presentation"
              >
                <rect x="0" y="0" width="100" height="10" rx="3" fill={documentColors.surfaceMuted} />
                <rect x="0" y="0" width={width} height="10" rx="3" fill={documentColors.accent} />
              </svg>
              <span style={{ fontSize: 12, fontWeight: 600 }}>{item.value}</span>
            </div>
          );
        })}
      </div>

      <div className="bhd-table-wrap">
        <table className="bhd-table">
          <caption style={srOnly}>{caption}</caption>
          <thead>
            <tr>
              <th scope="col" style={{ fontSize: 12, color: documentColors.textMuted }}>
                {labelHeader}
              </th>
              <th scope="col" style={{ fontSize: 12, color: documentColors.textMuted }}>
                {valueHeader}
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.key}>
                <td style={{ fontSize: 13 }}>
                  <span className="bhd-cell-label" aria-hidden="true">
                    {labelHeader}
                  </span>
                  <span>{item.label}</span>
                </td>
                <td style={{ fontSize: 13, fontWeight: 600 }}>
                  <span className="bhd-cell-label" aria-hidden="true">
                    {valueHeader}
                  </span>
                  <span>{item.value}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
