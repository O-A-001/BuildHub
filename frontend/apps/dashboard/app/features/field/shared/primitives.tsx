"use client";

// Кирпичҳои ХУРДи муштараки BUILDHUB FIELD: боркунӣ, ҳолати холӣ, ҳолати хато,
// ҳолати ОФЛАЙН, нишона ва навори хабар.
//
// *** ЧОР ҲОЛАТИ ҲАТМӢ, НА СЕ ***
// Дар dashboard се ҳолати примитив кифоя буд: `loading`, `error`, `empty`. Дар
// телефон ҳолати ЧОРУМ вуҷуд дорад ва он аз хато ҶУДОСТ — `offline`.
//
// Фарқ дар РОҲИ БАРОМАД аст, на дар намуд:
//   * `error`   -> «Такрор» метавонад кӯмак кунад (сервер шояд барқарор шуд);
//   * `offline` -> «Такрор» ҳатман ҳамон натиҷаро медиҳад. Корбар бояд ҶОЙро
//                  иваз кунад, на тугмаро фишорад.
// Тугмаи «Такрор» дар ҳолати офлайн корбарро дар доира мегардонд ва ба ӯ
// мефаҳмонд, ки айб дар барнома аст.
//
// *** ҚОИДАИ §28 ***
// Ранг ҳеҷ гоҳ ягона ҳомили маъно нест. Ҳар нишона матн дорад ва ҳар ҳолат ном
// дорад. Дар нури офтоби майдон ин на нозукӣ, балки шарти хонда шудан аст.

import type { CSSProperties, ReactNode } from "react";

import { useLocale } from "../../../locale";
import {
  FIELD_TONES,
  fieldBadgeStyle,
  fieldCardStyle,
  fieldColors,
  srOnly,
  useFieldSharedStyles,
  type FieldTone,
} from "./styles";

// =============================================================================
// 1. Ҳолати боркунӣ
// =============================================================================

export interface FieldSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function FieldSkeleton({ width = "100%", height = 14, style }: FieldSkeletonProps) {
  useFieldSharedStyles();
  return <span className="bhfl-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export interface FieldLoadingStateProps {
  label?: string;
  rows?: number;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
export function FieldLoadingState({ label, rows = 3, style }: FieldLoadingStateProps) {
  const { t } = useLocale();
  useFieldSharedStyles();

  const text = label ?? t("field.common.loading");
  const count = Math.max(1, rows);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      style={{ display: "grid", gap: 12, ...style }}
    >
      {Array.from({ length: count }, (_unused, index) => (
        <FieldSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} />
      ))}
      <span style={{ fontSize: 13, color: fieldColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// 2. Ҳолати холӣ
// =============================================================================

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type FieldEmptyVariant = "empty" | "noResults";

export interface FieldEmptyStateProps {
  variant?: FieldEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  style?: CSSProperties;
}

/**
 * Экрани холии ДУРУСТ.
 *
 * Ҳарду матн ҳатмист: сарлавҳа мегӯяд, ки ҳозир чизе нест, ва шарҳ мегӯяд, ки
 * дар ин ҷо УМУМАН чӣ пайдо мешавад. Бе шарҳ корбар намедонад, интизор шавад ё
 * ба админ занг занад — ва аксаран занг мезанад.
 */
export function FieldEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  style,
}: FieldEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "field.common.noResults" : "field.common.empty");
  const resolvedHint =
    hint ?? t(variant === "noResults" ? "field.common.noResultsHint" : "field.common.emptyHint");

  return (
    <div
      data-variant={variant}
      style={{
        display: "grid",
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: "48px 16px",
        ...style,
      }}
    >
      <p style={{ margin: 0, fontSize: 17, fontWeight: 700, color: fieldColors.text }}>
        {resolvedTitle}
      </p>
      {resolvedHint === "" ? null : (
        <p style={{ margin: 0, maxWidth: 320, fontSize: 14, color: fieldColors.textMuted }}>
          {resolvedHint}
        </p>
      )}
      {action}
    </div>
  );
}

// =============================================================================
// 3. Ҳолати хато
// =============================================================================

export type FieldErrorVariant = "error" | "forbidden" | "notFound";

const ERROR_VARIANT_KEYS: Readonly<Record<FieldErrorVariant, { title: string; hint: string }>> = {
  error: { title: "field.common.error", hint: "field.common.errorHint" },
  forbidden: { title: "field.common.forbidden", hint: "field.common.forbiddenHint" },
  notFound: { title: "field.common.notFound", hint: "field.common.notFoundHint" },
};

export interface FieldErrorStateProps {
  variant?: FieldErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`fieldErrorMessage`). */
  message?: string | null;
  hint?: string;
  requestId?: string | null;
  requiredPermission?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  style?: CSSProperties;
}

export function FieldErrorState({
  variant = "error",
  title,
  message,
  hint,
  requestId,
  requiredPermission,
  onRetry,
  retryLabel,
  style,
}: FieldErrorStateProps) {
  const { t } = useLocale();
  useFieldSharedStyles();
  const keys = ERROR_VARIANT_KEYS[variant];

  return (
    <div
      role="alert"
      data-variant={variant}
      style={{ display: "grid", gap: 10, padding: "32px 4px", justifyItems: "start", ...style }}
    >
      <p style={{ margin: 0, fontSize: 17, fontWeight: 700, color: fieldColors.danger }}>
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0, fontSize: 14 }}>{message}</p> : null}
      <p style={{ margin: 0, fontSize: 14, color: fieldColors.textMuted }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p style={{ margin: 0, fontSize: 12, color: fieldColors.textMuted }}>
          {t("field.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {requestId ? (
        <p style={{ margin: 0, fontSize: 12, color: fieldColors.textMuted }}>
          {t("field.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry ? (
        <button type="button" className="bhfl-btn" onClick={onRetry}>
          {retryLabel ?? t("field.common.action.retry")}
        </button>
      ) : null}
    </div>
  );
}

// =============================================================================
// 4. Ҳолати ОФЛАЙН — примитиви ҷудо
// =============================================================================

export interface FieldOfflineStateProps {
  /**
   * `banner` — мазмун ҲАСТ, вале кӯҳна аст (навори борик болои саҳифа).
   * `blocked` — мазмун УМУМАН нест ва бе шабака пайдо намешавад (экрани пурра).
   */
  variant?: "banner" | "blocked";
  style?: CSSProperties;
}

/**
 * Ҳолати набудани шабака — матни РОСТҚАВЛОНА.
 *
 * *** ЧАРО ИН КОМПОНЕНТ ЯКЕ АЗ МУҲИМТАРИНҲОИ МОДУЛ АСТ ***
 *
 * Модели сессия (`packages/auth/src/index.tsx`) чунин аст: `access` ТАНҲО дар
 * хотираи модул мемонад, `refresh` дар cookie-и HttpOnly аст, ва ҳар боркунии
 * нав `refreshSession()`-и ШАБАКАВӢ талаб мекунад. Аз ин ду ҳақиқати нохуш
 * бармеояд:
 *
 *   1. Дар офлайн ВУРУД имконнопазир аст.
 *   2. Ҳатто сессияи фаъол пас аз он ки tab аз хотира берун шуд, БЕ ШАБАКА
 *      кушода намешавад.
 *
 * Дар код ҳарду ҳолат айнан як хел менамоянд: `me === null`. Танҳо МАТН онҳоро
 * аз «сессия тамом шуд» ҷудо мекунад. Агар ин ҷо «Шумо аз система баромадед»
 * навишта мешуд, коргар дар майдон паролро меҷуст, аз нав ворид шудан мехост
 * ва ба админ занг мезад — ва ҳеҷ кадоме кӯмак намекард, зеро мушкил шабака
 * буд. `variant="blocked"` маҳз ҳаминро ошкоро инкор мекунад.
 *
 * Ин маҳдудияти ВОҚЕИИ меъмории амниятист, на нуқси ин мавҷ: нигоҳ доштани
 * токен дар localStorage онро барои XSS дастрас мекард. Барнома онро пинҳон
 * намекунад — он ошкоро мегӯяд.
 */
export function FieldOfflineState({ variant = "blocked", style }: FieldOfflineStateProps) {
  const { t } = useLocale();
  useFieldSharedStyles();

  if (variant === "banner") {
    const palette = FIELD_TONES.warning;
    return (
      <div
        role="status"
        data-testid="field-offline-banner"
        className="bhfl-banner"
        style={{
          background: palette.background,
          color: palette.color,
          borderBottomColor: palette.border,
          ...style,
        }}
      >
        <strong>{t("field.shell.offline")}</strong> {t("field.shell.offlineHint")}
      </div>
    );
  }

  return (
    <div
      role="status"
      data-testid="field-offline-blocked"
      style={{
        display: "grid",
        gap: 10,
        justifyItems: "center",
        textAlign: "center",
        padding: "48px 16px",
        ...style,
      }}
    >
      <FieldBadge tone="warning" label={t("field.shell.offlineBadge")} />
      <p style={{ margin: 0, fontSize: 18, fontWeight: 700, color: fieldColors.text }}>
        {t("field.shell.offlineLocked")}
      </p>
      <p style={{ margin: 0, maxWidth: 340, fontSize: 14, color: fieldColors.textMuted }}>
        {t("field.shell.offlineLockedHint")}
      </p>
      <p style={{ margin: 0, maxWidth: 340, fontSize: 14, color: fieldColors.text }}>
        {t("field.shell.offlineLockedAction")}
      </p>
    </div>
  );
}

// =============================================================================
// 5. Нишона ва навори хабар
// =============================================================================

export interface FieldBadgeProps {
  label: string;
  tone?: FieldTone;
  withDot?: boolean;
  style?: CSSProperties;
}

/** §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист. */
export function FieldBadge({ label, tone = "neutral", withDot = true, style }: FieldBadgeProps) {
  const palette = FIELD_TONES[tone];
  return (
    <span
      data-tone={tone}
      style={{
        ...fieldBadgeStyle,
        background: palette.background,
        color: palette.color,
        borderColor: palette.border,
        ...style,
      }}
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
      <span>{label}</span>
    </span>
  );
}

export interface FieldBannerProps {
  tone?: FieldTone;
  title: string;
  message?: string;
  action?: ReactNode;
  role?: "alert" | "status";
  testId?: string;
  style?: CSSProperties;
}

/** Хабари намоён дар болои мазмун (навсозии барнома, ҳолати шабака). */
export function FieldBanner({
  tone = "info",
  title,
  message,
  action,
  role = "status",
  testId,
  style,
}: FieldBannerProps) {
  useFieldSharedStyles();
  const palette = FIELD_TONES[tone];
  return (
    <div
      role={role}
      data-tone={tone}
      data-testid={testId}
      className="bhfl-banner"
      style={{
        background: palette.background,
        color: palette.color,
        borderBottomColor: palette.border,
        display: "grid",
        gap: 8,
        ...style,
      }}
    >
      <div style={{ display: "grid", gap: 2 }}>
        <strong style={{ fontSize: 14 }}>{title}</strong>
        {message ? <span style={{ fontSize: 13 }}>{message}</span> : null}
      </div>
      {action}
    </div>
  );
}

// =============================================================================
// 6. Сарлавҳаи экран
// =============================================================================

export interface FieldPageHeaderProps {
  title: string;
  action?: ReactNode;
}

/**
 * Сарлавҳаи экран — ҳамеша `<h1>`.
 *
 * Дар барномаи мобилӣ ҳар экран саҳифаи МУСТАҚИЛ аст ва screen reader аз рӯи
 * сарлавҳаи сатҳи як ҷойро муайян мекунад. Навори поёнӣ сарлавҳа НЕСТ — он
 * танҳо гузариш аст.
 */
export function FieldPageHeader({ title, action }: FieldPageHeaderProps) {
  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 16,
      }}
    >
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{title}</h1>
      {action}
    </header>
  );
}

/** Матни танҳо барои screen reader — аз `styles.ts` содир мешавад. */
export { srOnly, fieldCardStyle };
