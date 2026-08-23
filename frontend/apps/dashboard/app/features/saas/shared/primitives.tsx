"use client";

// Кирпичҳои ХУРДи муштараки платформаи SaaS: нишонаи ҳолат, боркунӣ, ҳолати
// холӣ, ҳолати хато, майдони форма ва — муҳимтарин — ҲИСОБКУНАКИ ИСТИФОДА
// (`UsageMeter`).
//
// *** ҚОИДАИ §28 ***
// Ранг ҳеҷ гоҳ ягона ҳомили маъно нест. Ҳар нишона матн дорад, ҳар навори
// пешрафт фоизро ҳамчун МАТН дар DOM мегузорад, ва ҳар ҳолати хато ном
// дорад, на танҳо ранги сурх.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  EmptyState,
  IconError,
  IconInbox,
  IconLock,
  IconSearch,
  IconWarning,
  bhRadius,
  controlStyle,
  numericStyle,
  useBhUiStyles,
} from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { SAAS_NAMESPACES, limitNameKey, usagePercent } from "./constants";
import {
  SAAS_TONES,
  SUBSCRIPTION_STATUS_TONES,
  badgeStyle,
  panelStyle,
  saasColors,
  saasToneFromMap,
  srOnly,
  usageTone,
  useSaasSharedStyles,
  type SaasTone,
} from "./styles";
import type { SaasPlanLimitDetails } from "./errors";

// =============================================================================
// 1. Нишонаи ҳолат
// =============================================================================

export interface SaasStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте `label` набошад. */
  labelKey?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n; пешфарз — ҳолати обуна. */
  namespace?: string;
  /** Харитаи оҳангҳо; пешфарз — ҳолатҳои обуна. */
  toneMap?: Readonly<Record<string, SaasTone>>;
  tone?: SaasTone;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

/**
 * §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист.
 *
 * *** КОДИ НОШИНОС ***
 * Ҳолати нави backend (масалан `paused`-и оянда) нишонаро НАМЕШИКАНАД: оҳанг
 * ба `neutral` меафтад ва матн ба fallback-и «Номаълум». Коди хом танҳо дар
 * `data-code` мемонад — он барои тест ва devtools аст, на барои корбар (§127).
 */
export function SaasStatusBadge({
  label,
  labelKey,
  code,
  namespace = SAAS_NAMESPACES.subscriptionStatus,
  toneMap = SUBSCRIPTION_STATUS_TONES,
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: SaasStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? saasToneFromMap(toneMap, code);
  const palette = SAAS_TONES[resolvedTone];

  const key = labelKey ?? (code ? `${namespace}.${code}` : null);
  const translated = key === null ? null : t(key);
  // `translate()` барои калиди номаълум ХУДИ калидро бармегардонад — маҳз
  // ҳамин ҷо коди хом ба экран мебаромад.
  const text =
    label ?? (translated !== null && translated !== key ? translated : t("saas.common.unknown"));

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
          style={{ width: 6, height: 6, borderRadius: 999, background: palette.dot, flex: "0 0 auto" }}
        />
      ) : null}
      <span>{text}</span>
      {suffix}
    </span>
  );
}

// =============================================================================
// 2. ҲИСОБКУНАКИ ИСТИФОДА
// =============================================================================
//
// Намуна аз `features/construction/shared/components/ConstructionProgressBar`
// НУСХАБАРДОРӢ шудааст (на import): қоидаи истиқлолияти домен. Фарқҳои
// муҳим аз хати пешрафти сохтмон:
//
//   1. ҳудуд `null` шуда метавонад — «бемаҳдудият». Навор дар он ҳолат ПУР
//      НАМЕШАВАД ва ба ҷои фоиз матни фаҳмо меистад. Навори холии бе матн
//      корбарро водор мекард фикр кунад, ки истифода сифр аст;
//   2. `aria-valuemax` ҳудуди ВОҚЕӢ аст (10), на 100: барои корбари экранхон
//      «8 аз 10» аз «80%» хеле фаҳмотар аст;
//   3. фоиз метавонад аз 100 гузарад (ҳудуд пур шуд ва сервер ҳанӯз сатрҳои
//      кӯҳнаро нигоҳ медорад) — навор бурида мешавад, вале МАТН рақами
//      воқеиро мегӯяд.

export interface UsageMeterProps {
  /** Коди метрика (`users`, `storage`, …) — номи он аз луғат меояд. */
  metric: string;
  /** Истифодаи ҶОРӢ — ҳамеша аз сервер. */
  used: number;
  /** Ҳудуди план; `null` = бемаҳдудият. */
  limit: number | null;
  /** Номи тайёр (агар даъваткунанда онро аллакай сохта бошад). */
  label?: string;
  /**
   * Формати рақам — барои `storage` ин `bytesText` аст, барои боқӣ шумора.
   * Пешфарз: худи адад ҳамчун сатр.
   */
  formatValue?: (value: number) => string;
  /** Сатри иловагӣ дар зери навор. */
  hint?: string;
  height?: number;
  style?: CSSProperties;
}

export function UsageMeter({
  metric,
  used,
  limit,
  label,
  formatValue,
  hint,
  height = 8,
  style,
}: UsageMeterProps) {
  const { t } = useLocale();
  useSaasSharedStyles();

  const metricKey = limitNameKey(metric);
  const translatedMetric = t(metricKey);
  const name =
    label ?? (translatedMetric === metricKey ? t("saas.usage.unknownMetric") : translatedMetric);

  const format = formatValue ?? ((value: number) => String(value));

  const percent = usagePercent(used, limit);
  // *** СЕ ҲОЛАТ, НА ДУ (P1-1) ***
  // Пештар `unlimited` аз `percent === null` гирифта мешуд ва ҳудуди `0`
  // ҳамон роҳро мерафт — яъне «тамоман манъ» ҳамчун «бе ҳад» намоиш меёфт.
  // Ҳоло ҳарду савол аз ХУДИ `limit` пурсида мешаванд, на аз натиҷаи
  // ҳисоб: `null` = бе ҳад, `0` = манъ, боқӣ = ҳудуди ададӣ.
  const unlimited = limit === null || limit === undefined || !Number.isFinite(limit);
  const forbidden = !unlimited && (limit as number) <= 0;
  const tone = usageTone(percent);
  // Пешрафти муқаррарӣ норинҷии аксент аст; танҳо огоҳӣ/хатар ранги оҳангро
  // мегирад — ва ҳамеша бо матни «наздик ба ҳудуд»/«ҳудуд пур шуд» (§28).
  const fill = tone === "neutral" ? saasColors.accent : SAAS_TONES[tone].dot;
  const filled = percent === null ? 0 : Math.min(100, Math.max(0, percent));

  // «8 аз 10» — матни ТАРКИБӢ аз ҷузъҳо, бе шаблон: ниг. `i18n/src/saas/usage`.
  const usedText = format(used);
  const valueText = unlimited
    ? `${usedText} · ${t("saas.usage.unlimited")}`
    : forbidden
      ? // «3 · Дар ин план дастрас нест» — рақами воқеӣ мемонад, зеро
        // ширкат метавонад аз пасткунии план се домени кӯҳна дошта бошад.
        `${usedText} · ${t("saas.usage.forbidden")}`
      : `${usedText} ${t("saas.usage.of")} ${format(limit as number)}`;

  return (
    <div className="stack" data-tone={tone} data-metric={metric} style={{ gap: 4, minWidth: 0, ...style }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: saasColors.textStrong }}>{name}</span>
        {/* Матн ҲАМЕША дар DOM аст — ранг ва дарозии навор танҳо такрори он. */}
        <span style={{ ...numericStyle, fontSize: 12, fontWeight: 600, color: saasColors.text }}>
          {valueText}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={name}
        aria-valuenow={used}
        aria-valuemin={0}
        // Бе ҳудуд `aria-valuemax` гузошта НАМЕШАВАД: «то куҷо» ҷавоб надорад
        // ва адади сохта экранхонро гумроҳ мекард.
        aria-valuemax={unlimited ? undefined : (limit as number)}
        aria-valuetext={valueText}
        style={{
          position: "relative",
          height,
          borderRadius: bhRadius.sm,
          background: saasColors.surfaceSunken,
          overflow: "hidden",
        }}
      >
        <span
          aria-hidden="true"
          data-testid="saas-usage-fill"
          style={{
            display: "block",
            height: "100%",
            width: `${filled}%`,
            background: fill,
            borderRadius: bhRadius.sm,
          }}
        />
      </div>

      {percent !== null && percent >= 100 ? (
        <span style={{ fontSize: 12, fontWeight: 600, color: saasColors.danger }}>
          {t("saas.usage.overLimit")}
        </span>
      ) : null}
      {percent !== null && percent >= 80 && percent < 100 ? (
        <span style={{ fontSize: 12, fontWeight: 600, color: saasColors.warning }}>
          {t("saas.usage.nearLimit")}
        </span>
      ) : null}

      {hint ? (
        <span className="muted" style={{ fontSize: 12 }}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

// =============================================================================
// 3. Ҳолати боркунӣ
// =============================================================================

export interface SaasSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function SaasSkeleton({ width = "100%", height = 12, style }: SaasSkeletonProps) {
  useSaasSharedStyles();
  return <span className="bhsa-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type SaasLoadingVariant = "block" | "inline" | "panel";

export interface SaasLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: SaasLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
export function SaasLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: SaasLoadingStateProps) {
  const { t } = useLocale();
  useSaasSharedStyles();

  const text = label ?? t("saas.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <SaasSkeleton width={80} />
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
      style={{ gap: 12, ...(variant === "panel" ? panelStyle : null), ...style }}
    >
      {Array.from({ length: count }, (_unused, index) => (
        <SaasSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: saasColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// 4. Ҳолати холӣ
// =============================================================================

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type SaasEmptyVariant = "empty" | "noResults";

export interface SaasEmptyStateProps {
  variant?: SaasEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function SaasEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: SaasEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "saas.common.noResults" : "saas.common.empty");
  const resolvedHint =
    hint ?? t(variant === "noResults" ? "saas.common.noResultsHint" : "saas.common.emptyHint");

  // Аломат: базаи холӣ — қуттии вуруд; филтр чизе наёфт — ҷустуҷӯ.
  return (
    <EmptyState
      variant={variant}
      compact={compact}
      title={resolvedTitle}
      hint={resolvedHint === "" ? undefined : resolvedHint}
      action={action}
      icon={variant === "noResults" ? <IconSearch size={22} /> : <IconInbox size={22} />}
      style={style}
    />
  );
}

// =============================================================================
// 5. Ҳолати хато
// =============================================================================

/**
 * `plan_limit` ва `feature_locked` ду ҳолати ХОСИ Phase 11 мебошанд.
 *
 * Онҳо аз `error`-и оддӣ ҷудоянд, зеро роҳи баромад ФАРҚ мекунад: дар хатои
 * оддӣ корбар «такрор» мезанад, ин ҷо бошад — планро такмил медиҳад. Тугмаи
 * «Такрор» дар ҳолати ҳудуди план ҳамеша ҳамон 409-ро медод.
 */
export type SaasErrorVariant =
  | "error"
  | "forbidden"
  | "notFound"
  | "businessRule"
  | "plan_limit"
  | "feature_locked";

const ERROR_VARIANT_KEYS: Readonly<Record<SaasErrorVariant, { title: string; hint: string }>> = {
  error: { title: "saas.common.error", hint: "saas.common.errorHint" },
  forbidden: { title: "saas.common.forbidden", hint: "saas.common.forbiddenHint" },
  notFound: { title: "saas.common.notFound", hint: "saas.common.notFoundHint" },
  // 422: такрор ҳамон натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад.
  businessRule: { title: "saas.common.error", hint: "saas.common.reportHint" },
  plan_limit: { title: "saas.usage.overLimit", hint: "saas.usage.overLimitHint" },
  feature_locked: {
    title: "saas.errors.feature_not_available",
    hint: "saas.subscription.noneHint",
  },
};

export interface SaasErrorStateProps {
  variant?: SaasErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useSaasError().message`). */
  message?: string | null;
  hint?: string;
  requestId?: string | null;
  requiredPermission?: string | null;
  /** Тафсилоти `plan_limit_reached` — рақамҳои ВОҚЕИИ сервер. */
  planLimit?: SaasPlanLimitDetails | null;
  /** Ба саҳифаи каталоги планҳо мебарад (variant `plan_limit`/`feature_locked`). */
  onUpgrade?: () => void;
  upgradeLabel?: string;
  details?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function SaasErrorState({
  variant = "error",
  title,
  message,
  hint,
  requestId,
  requiredPermission,
  planLimit = null,
  onUpgrade,
  upgradeLabel,
  details,
  onRetry,
  retryLabel,
  action,
  compact = false,
  style,
}: SaasErrorStateProps) {
  const { t } = useLocale();
  useBhUiStyles();
  const keys = ERROR_VARIANT_KEYS[variant];

  // Тасмаи чап маънои ҳолатро такрор мекунад (матн ҳамеша ҳаст): хатои
  // воқеӣ — сурх; «ҳудуди план» — амбар; «модул дар план нест» — аксент.
  const stripe =
    variant === "plan_limit"
      ? saasColors.warning
      : variant === "feature_locked"
        ? saasColors.accent
        : saasColors.danger;
  const Mark =
    variant === "plan_limit" ? IconWarning : variant === "feature_locked" ? IconLock : IconError;

  const metricKey = planLimit === null ? null : limitNameKey(planLimit.resource);
  const translatedMetric = metricKey === null ? null : t(metricKey);
  const metricName =
    metricKey === null
      ? null
      : translatedMetric === metricKey
        ? t("saas.usage.unknownMetric")
        : translatedMetric;

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        padding: compact ? "12px 16px" : "20px 24px",
        border: `1px solid ${saasColors.border}`,
        borderLeft: `3px solid ${stripe}`,
        borderRadius: bhRadius.lg,
        background: saasColors.surface,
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
          color: saasColors.text,
        }}
      >
        <Mark size={18} style={{ color: stripe, flex: "0 0 auto" }} />
        {title ?? t(keys.title)}
      </p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("saas.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {/*
        Рақамҳои ҳудуд аз `details`-и СЕРВЕР меоянд ва ҳеҷ ҷо ҳисоб намешаванд.
        Агар `details` набошад, ин блок умуман render намешавад — рақами
        тахминӣ аз набудани он бадтар аст.
      */}
      {planLimit !== null && metricName !== null ? (
        <p data-testid="saas-plan-limit" style={{ margin: 0, fontWeight: 600 }}>
          {metricName}: {planLimit.current ?? "—"} {t("saas.usage.of")} {planLimit.limit ?? "—"}
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("saas.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onUpgrade || onRetry || action ? (
        <div className="row" style={{ gap: 8 }}>
          {onUpgrade ? (
            <button
              type="button"
              className="bh-btn bhsa-focusable"
              data-variant="primary"
              onClick={onUpgrade}
            >
              {upgradeLabel ?? t("saas.common.action.upgrade")}
            </button>
          ) : null}
          {onRetry ? (
            <button
              type="button"
              className="bh-btn bhsa-focusable"
              data-variant="secondary"
              onClick={onRetry}
            >
              {retryLabel ?? t("saas.common.action.retry")}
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

export type SaasFieldErrors = Record<string, string>;

export interface SaasFieldProps {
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

/** Ҷуфти «label + control» бо пайванди пурраи ARIA (ҳамон §28-и Phase 5–10). */
export function SaasField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: SaasFieldProps) {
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
        style={{ fontSize: 13, fontWeight: 600, lineHeight: "18px", color: saasColors.textStrong }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: saasColors.accentText }}>
              *
            </span>
            <span style={srOnly}>{t("saas.common.required")}</span>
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
          style={{ fontSize: 12, color: saasColors.danger, fontWeight: 600 }}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Услуби ягонаи унсури воридот; ҳангоми хато сарҳад сурх мешавад. */
export function saasControlStyle(invalid: boolean): CSSProperties {
  return controlStyle(invalid);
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
