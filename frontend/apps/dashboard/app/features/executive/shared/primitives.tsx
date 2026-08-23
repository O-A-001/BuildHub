"use client";

// Кирпичҳои ХУРДи муштараки Маркази идораи роҳбарӣ: нишонаи ҳолат, скелет,
// ҳолати холӣ, ҳолати хато, ҷамъбасти ҳолати БАХШ ва нишонаи «навсозии
// охирин» (§98).
//
// *** ҚОИДАИ §28 ***
// Ранг ҳеҷ гоҳ ягона ҳомили маъно нест: `ExecutiveStatusBadge` МАТНро ҲАМЕША
// render мекунад ва нуқтаи ранга танҳо такрори визуалист. Коди ношинос ба
// оҳанги `neutral` ва матни fallback меафтад — ҳолати нави backend саҳифаи
// роҳбарро НАМЕШИКАНАД.

import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { formatDateTime } from "@buildhub/i18n";
import { IconClock, IconError, IconInbox, IconSearch, bhRadius } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_TONES,
  badgeStyle,
  executiveColors,
  panelStyle,
  srOnly,
  toneFromMap,
  useExecutiveSharedStyles,
  type ExecutiveTone,
} from "./styles";
// Ҳолати муштараки «модул дар план нест» — ЯК нусха барои ҳамаи доменҳо
// (ниг. `features/saas/shared/feature-locked.tsx`).
import {
  SaasFeatureLockedState,
  isFeatureLockedError,
} from "../../saas/shared/feature-locked";

// =============================================================================
// 1. Нишонаи ҳолат
// =============================================================================

export interface ExecutiveStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте `label` набошад. */
  labelKey?: string;
  /** Коди мошинии ҳолат (аз сервер). */
  code?: string | null;
  /** Namespace-и i18n, масалан `executive.riskLevel`. */
  namespace?: string;
  /** Харитаи оҳангҳо; пешфарз — оҳанги «бетараф» барои ҳама. */
  toneMap?: Readonly<Record<string, ExecutiveTone>>;
  tone?: ExecutiveTone;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

/**
 * §28: матн ҲАМЕША render мешавад.
 *
 * Агар коди enum дар луғат набошад, `t()` худи КАЛИДро бармегардонад —
 * ҳамон сатри «executive.riskLevel.brand_new» ба экран мерасид. Барои ҳамин
 * калиди ҳалнашуда ошкоро ба `executive.common.unknown` иваз мешавад: роҳбар
 * «Номаълум»-ро мебинад, на матни техникӣ, ва саҳифа кор мекунад.
 */
export function ExecutiveStatusBadge({
  label,
  labelKey,
  code,
  namespace,
  toneMap,
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: ExecutiveStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? (toneMap ? toneFromMap(toneMap, code) : "neutral");
  const palette = EXECUTIVE_TONES[resolvedTone];

  const key = labelKey ?? (code && namespace ? `${namespace}.${code}` : null);
  const translated = key === null ? null : t(key);
  // `translate()` калиди ҳалнашударо ҳамон тавр бармегардонад — маҳз ҳамин
  // ҷо коди хом ба экран мерасид (§127).
  const resolved = translated === null || translated === key ? null : translated;
  const text = label ?? resolved ?? t("executive.common.unknown");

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

export interface ExecutiveSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function ExecutiveSkeleton({ width = "100%", height = 12, style }: ExecutiveSkeletonProps) {
  useExecutiveSharedStyles();
  return <span className="bhx-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type ExecutiveLoadingVariant = "block" | "inline" | "panel";

export interface ExecutiveLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: ExecutiveLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
export function ExecutiveLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: ExecutiveLoadingStateProps) {
  const { t } = useLocale();
  useExecutiveSharedStyles();

  const text = label ?? t("executive.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <ExecutiveSkeleton width={80} />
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
        <ExecutiveSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: executiveColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// 3. Ҳолати холӣ
// =============================================================================

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type ExecutiveEmptyVariant = "empty" | "noResults";

export interface ExecutiveEmptyStateProps {
  variant?: ExecutiveEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function ExecutiveEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: ExecutiveEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "executive.common.noResults" : "executive.common.empty");
  const resolvedHint =
    hint ??
    t(variant === "noResults" ? "executive.common.noResultsHint" : "executive.common.emptyHint");

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: executiveColors.textMuted,
        ...style,
      }}
    >
      {compact ? null : (
        <span
          aria-hidden="true"
          style={{
            width: 44,
            height: 44,
            borderRadius: bhRadius.lg,
            display: "grid",
            placeItems: "center",
            background: executiveColors.surfaceSunken,
            color: executiveColors.textMuted,
          }}
        >
          {variant === "noResults" ? <IconSearch size={22} /> : <IconInbox size={22} />}
        </span>
      )}
      <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: executiveColors.text }}>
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
// 4. Ҳолати хато
// =============================================================================

export type ExecutiveErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<
  Record<ExecutiveErrorVariant, { title: string; hint: string }>
> = {
  error: { title: "executive.common.error", hint: "executive.common.errorHint" },
  forbidden: { title: "executive.common.forbidden", hint: "executive.common.forbiddenHint" },
  notFound: { title: "executive.common.notFound", hint: "executive.common.notFoundHint" },
  // 422: такрор ҳамон натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад.
  businessRule: { title: "executive.common.error", hint: "executive.common.reportHint" },
};

export interface ExecutiveErrorStateProps {
  variant?: ExecutiveErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useExecutiveError().message`). */
  message?: string | null;
  hint?: string;
  requestId?: string | null;
  /**
   * Рамзи иҷозати ЛОЗИМӢ. Дар ин модул ҳафт бахши иҷозати ҷудо ҳаст, бинобар
   * ин «дастрасӣ манъ»-и бе НОМИ иҷозат корбарро дар зулмот мемонд.
   */
  requiredPermission?: string | null;
  details?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function ExecutiveErrorState({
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
}: ExecutiveErrorStateProps) {
  const { t } = useLocale();
  const keys = ERROR_VARIANT_KEYS[variant];

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        padding: compact ? "10px 14px" : "16px 18px",
        border: `1px solid ${executiveColors.border}`,
        borderLeft: `3px solid ${executiveColors.danger}`,
        borderRadius: bhRadius.lg,
        background: executiveColors.surface,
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
          color: executiveColors.danger,
        }}
      >
        <IconError size={18} />
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("executive.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("executive.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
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
              {retryLabel ?? t("executive.common.action.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// 5. Ҳолати БАХШ — як ҷои қарор
// =============================================================================

export interface ExecutiveSectionStateProps {
  loading: boolean;
  error: unknown;
  /** Оё маълумот холӣ аст? (даъваткунанда медонад: `items.length === 0`.) */
  empty?: boolean;
  /** Паёми тайёри хато (`useExecutiveError().message(error)`). */
  errorMessage?: string;
  requestId?: string;
  requiredPermission?: string;
  /** `true` агар хато 401/403 бошад (`useExecutiveError().isForbidden`). */
  forbidden?: boolean;
  onRetry?: () => void;
  emptyVariant?: ExecutiveEmptyVariant;
  emptyTitle?: string;
  emptyHint?: string;
  loadingRows?: number;
  children: ReactNode;
}

/**
 * Дар як саҳифаи роҳбар 6–10 бахши мустақил мавҷуд аст ва ҳар яке ҳолати
 * ХУДРО дорад: як KPI метавонад бор шавад, дигаре 403 гирад, сеюм холӣ монад.
 * Такрори `if (loading) … if (error) …` дар ҳар бахш маҳз он ҷоест, ки
 * ҳолати «холӣ» бо «хато» омехта мешуд ва корбар «Маълумот нест»-ро ба ҷои
 * «Дастрасӣ манъ» медид.
 */
export function ExecutiveSectionState({
  loading,
  error,
  empty = false,
  errorMessage,
  requestId,
  requiredPermission,
  forbidden = false,
  onRetry,
  emptyVariant = "empty",
  emptyTitle,
  emptyHint,
  loadingRows = 3,
  children,
}: ExecutiveSectionStateProps) {
  // *** ДАРВОЗАИ ПЛАН ПЕШ АЗ ДАРВОЗАИ ИҶОЗАТ ***
  // `feature_not_available` низ 403 аст ва `forbidden` онро ҳамчун «дастрасӣ
  // манъ» нишон медод — соҳиби ширкат аз маъмури худаш иҷозат мепурсид, ҳол
  // он ки масъала дар ПЛАН буд. Ин ҷо ба ҷои он истиноди каталоги планҳо.
  if (isFeatureLockedError(error)) {
    return <SaasFeatureLockedState compact requestId={requestId ?? null} />;
  }

  if (error !== null && error !== undefined) {
    return (
      <ExecutiveErrorState
        compact
        variant={forbidden ? "forbidden" : "error"}
        message={errorMessage}
        requestId={requestId}
        requiredPermission={requiredPermission}
        onRetry={forbidden ? undefined : onRetry}
      />
    );
  }

  if (loading) return <ExecutiveLoadingState rows={loadingRows} />;

  if (empty) {
    return <ExecutiveEmptyState compact variant={emptyVariant} title={emptyTitle} hint={emptyHint} />;
  }

  return <>{children}</>;
}

// =============================================================================
// 6. «Навсозии охирин» (§98)
// =============================================================================

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * Матни нисбии «X дақиқа пеш» аз ҷузъҳои ТАРҶУМАШУДА.
 *
 * Функсияи СОФ — `now` ҳатмист, то тест ба соати мошин вобаста набошад.
 * Ҷумлаи тайёр бо placeholder сохта намешавад: тартиби калимаҳо дар се забон
 * фарқ мекунад ва тести parity ҳар `{name}`-ро сурх мекунад.
 */
export function relativeTimeText(
  t: (key: string) => string,
  iso: string,
  now: number
): string | null {
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return null;

  const diff = now - at;
  // Соати сервер метавонад аз соати браузер пеш бошад — «-2 дақиқа пеш»
  // бемаъно аст, бинобар ин ҳар фарқи манфӣ «ҳозиракак» мешавад.
  if (diff < MINUTE_MS) return t("executive.common.justNow");

  const suffix = t("executive.common.timeAgo");
  if (diff < HOUR_MS) {
    return `${Math.floor(diff / MINUTE_MS)} ${t("executive.common.unit.minute")} ${suffix}`;
  }
  if (diff < DAY_MS) {
    return `${Math.floor(diff / HOUR_MS)} ${t("executive.common.unit.hour")} ${suffix}`;
  }
  return `${Math.floor(diff / DAY_MS)} ${t("executive.common.unit.day")} ${suffix}`;
}

export interface LastUpdatedBadgeProps {
  /** `ISO`-и лаҳзанигори сервер (`computed_at`). */
  at: string | null | undefined;
  /**
   * Вақти «ҳозира» бо миллисония. Дар маҳсулот дода намешавад (баъди
   * hydration аз `Date.now()` гирифта мешавад); дар тест ҳатман дода мешавад.
   */
  now?: number;
  style?: CSSProperties;
}

/**
 * «Навсозии охирин: 5 дақиқа пеш».
 *
 * *** ЧАРО ВАҚТИ НИСБӢ БАЪДИ HYDRATION ҲИСОБ МЕШАВАД ***
 * `Date.now()` дар сервер ва браузер фарқ мекунад; ҳисоби он ҳангоми render-и
 * аввал ҳатман хатои hydration медод. То он лаҳза сана ҳамчун вақти МУТЛАҚ
 * нишон дода мешавад — маълумот ҳеҷ гоҳ гум намешавад, танҳо шакли он дақиқтар
 * мешавад.
 *
 * *** ЧАРО ИН ЁРДАМЧӢ УМУМАН ЛОЗИМ АСТ (§98) ***
 * Ҳар рақами ин модул ЛАҲЗАНИГОР аст, на маълумоти зинда. Бе нишонаи «синну
 * сол» роҳбар метавонист аз рӯи рақами дирӯза қарор қабул кунад.
 */
export function LastUpdatedBadge({ at, now, style }: LastUpdatedBadgeProps) {
  const { t, locale } = useLocale();
  const [clientNow, setClientNow] = useState<number | null>(null);

  useEffect(() => {
    setClientNow(Date.now());
  }, [at]);

  if (at === null || at === undefined || at === "") return null;

  const reference = now ?? clientNow;
  const relative = reference === null ? null : relativeTimeText(t, at, reference);
  const absolute = formatDateTime(locale, at);

  return (
    <span
      data-testid="executive-last-updated"
      title={absolute}
      style={{
        ...badgeStyle,
        fontWeight: 500,
        background: EXECUTIVE_TONES.muted.background,
        color: EXECUTIVE_TONES.muted.color,
        borderColor: EXECUTIVE_TONES.muted.border,
        ...style,
      }}
    >
      <IconClock size={13} />
      {`${t("executive.common.lastUpdated")}: ${relative ?? absolute}`}
    </span>
  );
}

// =============================================================================
// 7. Ёварони хурд
// =============================================================================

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

/** Услуби ягонаи унсури воридот; ҳангоми хато сарҳад сурх мешавад. */
export function controlStyle(invalid: boolean): CSSProperties {
  return {
    width: "100%",
    borderColor: invalid ? executiveColors.danger : executiveColors.borderStrong,
  };
}

/** Матн танҳо барои screen reader (аз `styles.ts` содир мешавад). */
export const screenReaderOnly = srOnly;
