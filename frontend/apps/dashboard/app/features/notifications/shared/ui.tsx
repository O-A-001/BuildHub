"use client";

// Кирпичҳои муштараки МАРКАЗИ ОГОҲИНОМА: нишона, боркунӣ, ҳолати холӣ, ҳолати
// хато, banner, майдони форма, ҷадвали responsive ва саҳифабандӣ.
//
// *** ҚОИДАИ §28 ***
// Ранг ҳеҷ гоҳ ягона ҳомили маъно нест. Ҳар нишона матн дорад, ҳар ҳолати хато
// ном дорад ва ҳар канали ғайрифаъол САБАБИ матнӣ дорад — на танҳо тобиши
// хокистарӣ.

import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import {
  NOTIFICATION_TONES,
  badgeStyle,
  notificationColors,
  notificationToneFromMap,
  panelStyle,
  srOnly,
  useNotificationStyles,
  type NotificationTone,
} from "./styles";

// =============================================================================
// 1. Нишонаи ҳолат
// =============================================================================

export interface NotificationBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n барои сохтани калид. */
  namespace?: string;
  toneMap?: Readonly<Record<string, NotificationTone>>;
  tone?: NotificationTone;
  withDot?: boolean;
  title?: string;
  style?: CSSProperties;
}

/**
 * §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист.
 *
 * Ҳолати нави backend нишонаро НАМЕШИКАНАД: оҳанг ба `neutral` меафтад ва матн
 * ба fallback-и «Номаълум». Коди хом танҳо дар `data-code` мемонад — он барои
 * тест ва devtools аст, на барои корбар (§127).
 */
export function NotificationBadge({
  label,
  code,
  namespace,
  toneMap = {},
  tone,
  withDot = true,
  title,
  style,
}: NotificationBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? notificationToneFromMap(toneMap, code);
  const palette = NOTIFICATION_TONES[resolvedTone];

  const key = code && namespace ? `${namespace}.${code}` : null;
  const translated = key === null ? null : t(key);
  // `translate()` барои калиди номаълум ХУДИ калидро бармегардонад — маҳз
  // ҳамин ҷо коди хом ба экран мебаромад.
  const text =
    label ??
    (translated !== null && translated !== key ? translated : t("notifications.common.unknown"));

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

export interface NotificationSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function NotificationSkeleton({
  width = "100%",
  height = 12,
  style,
}: NotificationSkeletonProps) {
  useNotificationStyles();
  return <span className="bhm-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export interface NotificationLoadingStateProps {
  label?: string;
  rows?: number;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
export function NotificationLoadingState({
  label,
  rows = 3,
  style,
}: NotificationLoadingStateProps) {
  const { t } = useLocale();
  useNotificationStyles();

  const text = label ?? t("notifications.common.loading");
  const count = Math.max(1, rows);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="stack"
      style={{ gap: 10, ...style }}
    >
      {Array.from({ length: count }, (_unused, index) => (
        <NotificationSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: notificationColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// 3. Ҳолати холӣ
// =============================================================================

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type NotificationEmptyVariant = "empty" | "noResults";

export interface NotificationEmptyStateProps {
  variant?: NotificationEmptyVariant;
  title?: string;
  hint?: string;
  compact?: boolean;
  style?: CSSProperties;
}

export function NotificationEmptyState({
  variant = "empty",
  title,
  hint,
  compact = false,
  style,
}: NotificationEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ??
    t(variant === "noResults" ? "notifications.common.noResults" : "notifications.common.empty");
  const resolvedHint =
    hint ??
    t(
      variant === "noResults"
        ? "notifications.common.noResultsHint"
        : "notifications.common.emptyHint"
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
        color: notificationColors.textMuted,
        ...style,
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: compact ? 14 : 16,
          fontWeight: 600,
          color: notificationColors.text,
        }}
      >
        {resolvedTitle}
      </p>
      {resolvedHint === "" ? null : (
        <p className="muted" style={{ margin: 0, maxWidth: 460 }}>
          {resolvedHint}
        </p>
      )}
    </div>
  );
}

// =============================================================================
// 4. Ҳолати хато
// =============================================================================

export type NotificationErrorVariant = "error" | "forbidden" | "notFound" | "rateLimited";

const ERROR_VARIANT_KEYS: Readonly<
  Record<NotificationErrorVariant, { title: string; hint: string }>
> = {
  error: { title: "notifications.common.error", hint: "notifications.common.errorHint" },
  forbidden: {
    title: "notifications.common.forbidden",
    hint: "notifications.common.forbiddenHint",
  },
  notFound: { title: "notifications.common.notFound", hint: "notifications.common.notFoundHint" },
  // 429: такрори ФАВРӢ ҳамон 429-ро медиҳад — тугмаи «Такрор» корбарро дар
  // доира мегардонд, бинобар ин матни он интизориро мегӯяд.
  rateLimited: {
    title: "notifications.common.error",
    hint: "notifications.errors.rate_limited",
  },
};

export interface NotificationErrorStateProps {
  variant?: NotificationErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useNotificationError().message`). */
  message?: string | null;
  hint?: string;
  requestId?: string | null;
  requiredPermission?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
  style?: CSSProperties;
}

export function NotificationErrorState({
  variant = "error",
  title,
  message,
  hint,
  requestId,
  requiredPermission,
  onRetry,
  retryLabel,
  compact = false,
  style,
}: NotificationErrorStateProps) {
  const { t } = useLocale();
  const keys = ERROR_VARIANT_KEYS[variant];

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{ gap: 8, padding: compact ? "12px 0" : "24px 0", ...style }}
    >
      <p style={{ margin: 0, fontWeight: 700, color: notificationColors.danger }}>
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("notifications.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("notifications.common.requestId")}:{" "}
          <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry ? (
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="bhm-focusable" onClick={onRetry}>
            {retryLabel ?? t("notifications.common.action.retry")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// 5. Banner
// =============================================================================

export interface NotificationBannerProps {
  tone?: NotificationTone;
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
 * дарахти дастрасӣ низ мебарорад. Маҳз ҳамин компонент ҷумлаи «филтр дар
 * сервер кор намекунад»-ро мебарад — ҷумлае, ки бе он саҳифа ба корбар дурӯғ
 * мегуфт.
 */
export function NotificationBanner({
  tone = "info",
  title,
  message,
  hint,
  action,
  role = "status",
  testId,
  style,
}: NotificationBannerProps) {
  const palette = NOTIFICATION_TONES[tone];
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
// 6. Сарлавҳаи саҳифа ва бахш
// =============================================================================

export interface NotificationPageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  style?: CSSProperties;
}

/** Дар як саҳифа ЯК `<h1>` — маҳз ҳамин ҷо. */
export function NotificationPageHeader({
  title,
  subtitle,
  actions,
  meta,
  style,
}: NotificationPageHeaderProps) {
  useNotificationStyles();

  return (
    <header
      className="stack"
      style={{
        gap: 8,
        paddingBottom: 12,
        borderBottom: `1px solid ${notificationColors.border}`,
        ...style,
      }}
    >
      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}
      >
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.25 }}>{title}</h1>
          {subtitle ? (
            <p className="muted" style={{ margin: 0 }}>
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="row" style={{ gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
            {actions}
          </div>
        ) : null}
      </div>
      {meta ? (
        <div
          className="row"
          style={{ gap: 16, fontSize: 12, color: notificationColors.textMuted, flexWrap: "wrap" }}
        >
          {meta}
        </div>
      ) : null}
    </header>
  );
}

export interface NotificationSectionProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}

/** Бахши сатҳи дуюм бо `<h2>` — сохтори сарлавҳаҳо ҳеҷ гоҳ намепарад. */
export function NotificationSection({
  title,
  description,
  actions,
  children,
  style,
}: NotificationSectionProps) {
  return (
    <section className="stack" style={{ gap: 10, ...panelStyle, ...style }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>{title}</h2>
          {description ? (
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}

// =============================================================================
// 7. Майдони форма
// =============================================================================

export interface NotificationFieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string | undefined;
  children: (ids: { describedBy: string | undefined; invalid: boolean }) => ReactNode;
  style?: CSSProperties;
}

/** Ҷуфти «label + control» бо пайванди пурраи ARIA (ҳамон §28-и Phase 5–13). */
export function NotificationField({
  label,
  htmlFor,
  hint,
  error,
  children,
  style,
}: NotificationFieldProps) {
  const generated = useId();
  const hintId = `${htmlFor}-hint-${generated}`;
  const errorId = `${htmlFor}-error-${generated}`;

  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="stack" style={{ gap: 4, minWidth: 0, ...style }}>
      <label htmlFor={htmlFor} style={{ fontSize: 13, fontWeight: 600 }}>
        {label}
      </label>

      {children({ describedBy, invalid: Boolean(error) })}

      {hint ? (
        <span id={hintId} className="muted" style={{ fontSize: 12 }}>
          {hint}
        </span>
      ) : null}

      {error ? (
        <span
          id={errorId}
          role="alert"
          style={{ fontSize: 12, color: notificationColors.danger, fontWeight: 600 }}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Услуби ягонаи унсури воридот; ҳангоми хато сарҳад сурх мешавад. */
export function notificationControlStyle(invalid: boolean): CSSProperties {
  return {
    width: "100%",
    borderColor: invalid ? notificationColors.danger : notificationColors.borderStrong,
  };
}

// =============================================================================
// 8. Ҷадвал ва саҳифабандӣ
// =============================================================================

export interface NotificationColumn<TRow> {
  key: string;
  header: string;
  render: (row: TRow) => ReactNode;
  /** Дар экрани танг ин сутун умуман дида намешавад. */
  hideOnMobile?: boolean;
  width?: number | string;
}

export interface NotificationTableProps<TRow> {
  columns: ReadonlyArray<NotificationColumn<TRow>>;
  rows: readonly TRow[];
  rowKey: (row: TRow) => string;
  /** Матни `<caption>` — барои screen reader ҲАТМИСТ. */
  caption: string;
  loading?: boolean;
  skeletonRows?: number;
  style?: CSSProperties;
}

const cellStyle: CSSProperties = {
  padding: "10px 12px",
  borderBottom: `1px solid ${notificationColors.border}`,
  fontSize: 14,
};

const headStyle: CSSProperties = {
  ...cellStyle,
  fontSize: 12,
  fontWeight: 700,
  color: notificationColors.textMuted,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  borderBottom: `1px solid ${notificationColors.borderStrong}`,
};

export function NotificationTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  skeletonRows = 5,
  style,
}: NotificationTableProps<TRow>) {
  const { t } = useLocale();
  useNotificationStyles();

  return (
    <div className="bhm-table-wrap" style={style}>
      <table className="bhm-table">
        {/*
          `<caption>` ВИЗУАЛӢ пинҳон аст, вале дар a11y tree мемонад: ҷадвали
          беном барои корбари экранхон танҳо як тӯдаи ячейка буд.
        */}
        <caption style={srOnly}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                style={{ ...headStyle, width: column.width }}
                data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && rows.length === 0
            ? Array.from({ length: skeletonRows }, (_unused, index) => (
                <tr key={`skeleton-${index}`}>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      style={cellStyle}
                      data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                    >
                      <span className="bhm-cell-label" aria-hidden="true">
                        {column.header}
                      </span>
                      <NotificationSkeleton />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => {
                const key = rowKey(row);
                return (
                  <tr key={key} data-row={key}>
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        style={cellStyle}
                        data-hide-mobile={column.hideOnMobile === true ? "1" : undefined}
                      >
                        <span className="bhm-cell-label" aria-hidden="true">
                          {column.header}
                        </span>
                        <span>{column.render(row)}</span>
                      </td>
                    ))}
                  </tr>
                );
              })}
        </tbody>
      </table>
      {loading && rows.length > 0 ? (
        <p
          role="status"
          style={{ margin: "8px 0 0", fontSize: 12, color: notificationColors.textMuted }}
        >
          {t("notifications.common.loading")}
        </p>
      ) : null}
    </div>
  );
}

export interface NotificationPaginationProps {
  page: number;
  pageCount: number;
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}

/** Саҳифабандии СЕРВЕРӢ — `pageCount` аз `count`-и сервер ҳисоб мешавад. */
export function NotificationPagination({
  page,
  pageCount,
  count,
  pageSize,
  onPage,
  disabled = false,
}: NotificationPaginationProps) {
  const { t } = useLocale();
  if (count === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  const buttonStyle: CSSProperties = {
    padding: "6px 14px",
    borderRadius: 8,
    border: `1px solid ${notificationColors.borderStrong}`,
    background: notificationColors.surface,
    cursor: "pointer",
    fontSize: 14,
  };

  return (
    <nav
      aria-label={t("notifications.common.page")}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 12,
      }}
    >
      <p style={{ margin: 0, fontSize: 13, color: notificationColors.textMuted }}>
        {`${t("notifications.common.showing")}: ${from}–${to} ${t("notifications.common.of")} ${count}`}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="bhm-focusable"
          style={buttonStyle}
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          {t("notifications.common.previous")}
        </button>
        <span style={{ fontSize: 13 }} aria-live="polite">
          {`${page} ${t("notifications.common.of")} ${pageCount}`}
        </span>
        <button
          type="button"
          className="bhm-focusable"
          style={buttonStyle}
          disabled={disabled || page >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          {t("notifications.common.next")}
        </button>
      </div>
    </nav>
  );
}

// *** ЧАРО ИН ҶО `useHydrated` НЕСТ ***
// Домени ҳуҷҷат онро лозим дошт, зеро филтрҳояш дар `<details>` меистанд ва
// `<details>` БЕ JavaScript кушода мешавад — тести E2E ба майдон менавишт,
// сипас React ҳангоми hydration навиштаро бо қимати props иваз мекард. Ин ҷо
// филтр як `<fieldset>`-и ҲАМЕША намоён аст: он рафтори «то hydration дигар»
// надорад ва аломати иловагӣ маънои худро гум мекунад.
