"use client";

// Кирпичҳои ХУРДи муштараки молия: боркунӣ/холӣ/хато, майдони дастрас ва —
// муҳимтарин — намоиши ПУЛ.
//
// *** ЧАРО `MoneyDisplay` ҲЕҶ ГОҲ `parseFloat` НАМЕКУНАД ***
// Сервер пулро ҳамчун `DecimalString` медиҳад (`DecimalField(16, 2)`).
// `parseFloat("0.1") + parseFloat("0.2")` дар JavaScript `0.30000000000000004`
// медиҳад, ва ҷамъи ҳазор сатр дар ду мошин ду натиҷа медод. Бинобар ин ин ҷо
// САТР танҳо ФОРМАТ мешавад: рақамҳо гурӯҳбандӣ ва ҷудокунандаи каср иваз
// мешавад. Ҳеҷ амали арифметикӣ вуҷуд надорад ва ҳар сатри ношинос АЙНАН
// чунон ки ҳаст нишон дода мешавад — беҳтар аз «NaN».

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { Locale } from "@buildhub/i18n";
import type { MoneyString, PercentString } from "@buildhub/types";
import { IconError, IconInbox, IconSearch, bhRadius } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  FINANCE_STATUS_TONES,
  FINANCE_TONES,
  badgeStyle,
  financeColors,
  moneyStyle,
  panelStyle,
  srOnly,
  toneFromMap,
  useFinanceSharedStyles,
  type FinanceTone,
} from "./styles";

// =============================================================================
// 0. Форматкунии decimal — ФУНКСИЯҲОИ СОФ, бе ҳисоб
// =============================================================================

/** Ҷудокунандаҳои рақам барои ҳар забон. */
interface DecimalSeparators {
  group: string;
  decimal: string;
}

const SEPARATORS: Readonly<Record<Locale, DecimalSeparators>> = {
  // NBSP — ҳамон конвенсияи тоҷикӣ/русӣ; вергул ҷудокунандаи каср.
  tg: { group: " ", decimal: "," },
  ru: { group: " ", decimal: "," },
  en: { group: ",", decimal: "." },
};

/** `^-?\d+(\.\d+)?$` — маҳз ҳамон шакле, ки DRF мефиристад. */
const DECIMAL_PATTERN = /^([+-]?)(\d+)(?:\.(\d+))?$/;

/** Рақамҳои қисми бутунро аз рост се-се ҷудо мекунад (танҳо сатр). */
function groupDigits(digits: string, separator: string): string {
  let out = "";
  for (let index = 0; index < digits.length; index += 1) {
    const fromRight = digits.length - index;
    out += digits[index];
    if (fromRight > 1 && fromRight % 3 === 1) out += separator;
  }
  return out;
}

/**
 * `DecimalString` -> матни маҳаллӣ.
 *
 * Сатри ношинос БЕТАҒЙИР бармегардад: сервер метавонад шакли нав фиристад ва
 * «пинҳон кардани» он бо `NaN` аз ҳама бадтарин рафтор мебуд.
 */
export function formatDecimalString(
  value: string | null | undefined,
  locale: Locale,
  fallback = "—"
): string {
  if (value === null || value === undefined) return fallback;
  const raw = value.trim();
  if (raw === "") return fallback;

  const match = DECIMAL_PATTERN.exec(raw);
  if (match === null) return raw;

  const sign = match[1] === "-" ? "-" : "";
  const whole = match[2] ?? "0";
  const fraction = match[3];
  const separators = SEPARATORS[locale];

  const grouped = groupDigits(whole, separators.group);
  return fraction === undefined ? sign + grouped : sign + grouped + separators.decimal + fraction;
}

/**
 * Оё ин сатр адади МАНФӢ аст?
 *
 * Санҷиши сатрӣ, на арифметикӣ: аломати «минус» + ақаллан як рақами ғайрисифр.
 * `"-0.00"` манфӣ НЕСТ — вагарна сифр ҳамчун аз буҷат гузаштан нишон дода
 * мешуд.
 */
export function isNegativeDecimal(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  const raw = value.trim();
  if (!raw.startsWith("-")) return false;
  return /[1-9]/.test(raw.slice(1));
}

/** Оё ин сатр сифр аст (`"0"`, `"0.00"`, `"-0.0"`)? */
export function isZeroDecimal(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  const raw = value.trim();
  if (raw === "") return false;
  if (DECIMAL_PATTERN.exec(raw) === null) return false;
  return !/[1-9]/.test(raw);
}

/**
 * Воридоти корбарро ба шакли қобили қабули сервер тоза мекунад.
 *
 * Танҳо рақам, ЯК нуқта ва як минуси пешо мемонад; вергули корбар ба нуқта
 * табдил меёбад (клавиатураи маҳаллӣ). Ҳеҷ round, ҳеҷ ҳисоб.
 */
export function sanitizeDecimalInput(raw: string): string {
  const normalized = raw.replace(/,/g, ".").replace(/\s/g, "");
  let sign = "";
  let body = normalized;
  if (body.startsWith("-")) {
    sign = "-";
    body = body.slice(1);
  }
  let seenDot = false;
  let out = "";
  for (const character of body) {
    if (character >= "0" && character <= "9") {
      out += character;
      continue;
    }
    if (character === "." && !seenDot) {
      seenDot = true;
      out += ".";
    }
  }
  return sign + out;
}

// =============================================================================
// 1. Намоиши пул ва фоиз
// =============================================================================

export interface MoneyDisplayProps {
  /** `DecimalString`-и сервер. `null` -> `fallback`. */
  value: MoneyString | null | undefined;
  /** Коди ISO 4217; бе аломати графикӣ — «TJS», на «сомонӣ». */
  currency?: string | null;
  /** Матн ҳангоми набудани қимат. */
  fallback?: string;
  /** Рақами манфиро сурх мекунад (масалан VAC). */
  signedTone?: boolean;
  bold?: boolean;
  title?: string;
  style?: CSSProperties;
}

/**
 * Маблағи пулӣ дар шакли маҳаллӣ.
 *
 * `data-raw` сатри ХОМи серверро нигоҳ медорад: ҳам тест ва ҳам содироти
 * дастӣ ҳамон рақами дақиқро мебинанд, на матни форматшуда.
 */
export function MoneyDisplay({
  value,
  currency,
  fallback = "—",
  signedTone = false,
  bold = false,
  title,
  style,
}: MoneyDisplayProps) {
  const { locale } = useLocale();
  const text = formatDecimalString(value, locale, fallback);
  const negative = signedTone && isNegativeDecimal(value);

  return (
    <span
      data-raw={value ?? undefined}
      title={title}
      style={{
        ...moneyStyle,
        fontWeight: bold ? 700 : undefined,
        color: negative ? financeColors.danger : undefined,
        ...style,
      }}
    >
      {currency ? `${text} ${currency}` : text}
    </span>
  );
}

export interface PercentDisplayProps {
  value: PercentString | null | undefined;
  fallback?: string;
  signedTone?: boolean;
  style?: CSSProperties;
}

/** Фоиз — ҳамон қоида: сервер медиҳад, мо танҳо формат мекунем. */
export function PercentDisplay({
  value,
  fallback = "—",
  signedTone = false,
  style,
}: PercentDisplayProps) {
  const { locale } = useLocale();
  const text = formatDecimalString(value, locale, fallback);
  const negative = signedTone && isNegativeDecimal(value);
  return (
    <span
      data-raw={value ?? undefined}
      style={{
        ...moneyStyle,
        color: negative ? financeColors.danger : undefined,
        ...style,
      }}
    >
      {text === fallback ? text : `${text} %`}
    </span>
  );
}

export interface MoneyInputProps {
  id: string;
  /** Қимати ҶОРӢ ҳамчун сатр — ҳолати форма низ сатр мемонад. */
  value: string;
  onChange: (value: string) => void;
  describedBy?: string | undefined;
  invalid?: boolean;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  style?: CSSProperties;
}

/**
 * Воридоти маблағ.
 *
 * `type="text"` + `inputMode="decimal"`, на `type="number"`: `number` дар
 * браузер қимати «нодуруст» -ро ба сатри ХОЛӢ табдил медиҳад ва корбар бесадо
 * рақами худро гум мекунад. Ҳолат ҳамеша САТР аст ва ҳамон сатр ба сервер
 * меравад.
 */
export function MoneyInput({
  id,
  value,
  onChange,
  describedBy,
  invalid = false,
  disabled = false,
  required = false,
  placeholder,
  style,
}: MoneyInputProps) {
  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      className="bhf-focusable"
      value={value}
      disabled={disabled}
      required={required}
      placeholder={placeholder}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      onChange={(event) => onChange(sanitizeDecimalInput(event.target.value))}
      style={{
        ...moneyStyle,
        width: "100%",
        textAlign: "right",
        borderColor: invalid ? financeColors.danger : financeColors.borderStrong,
        ...style,
      }}
    />
  );
}

// =============================================================================
// 2. Нишонаҳо
// =============================================================================

export interface FinanceStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте `label` набошад. */
  labelKey?: string;
  /** Коди мошинии ҳолат. */
  code?: string | null;
  /** Namespace-и i18n, масалан `finance.budgetStatus`. */
  namespace?: string;
  tone?: FinanceTone;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

/** §28: матн ҲАМЕША render мешавад — нуқтаи ранга танҳо такрори визуалист. */
export function FinanceStatusBadge({
  label,
  labelKey,
  code,
  namespace = "finance.budgetStatus",
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: FinanceStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(FINANCE_STATUS_TONES, code);
  const palette = FINANCE_TONES[resolvedTone];

  const key = labelKey ?? (code ? `${namespace}.${code}` : null);
  const text = label ?? (key ? t(key) : t("finance.common.unknown"));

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

export interface BudgetVarianceBadgeProps {
  /** `VAC` -и сервер (`current_budget − EAC`). МАНФӢ = аз буҷет гузаштан. */
  vac?: MoneyString | null;
  /** `variance_percent` -и сервер. */
  percent?: PercentString | null;
  /**
   * Ҷавоби ОМОДАи сервер «оё лоиҳа дар хатар аст» (`at_risk`).
   *
   * Он аз `current_budget > 0 && vac < 0` меояд ва ин ҷо АЗ НАВ ҲИСОБ
   * НАМЕШАВАД — вагарна ду таъриф пайдо мешуд.
   */
  atRisk?: boolean;
  style?: CSSProperties;
}

/**
 * Нишонаи тафовути буҷет.
 *
 * Оҳанг аз се манбаъ меояд, ба тартиб: `at_risk`-и сервер, аломати сатрии
 * `vac`, вагарна «мувофиқи план». Ҳеҷ ҷо тарҳ ё тақсим нест.
 */
export function BudgetVarianceBadge({
  vac,
  percent,
  atRisk,
  style,
}: BudgetVarianceBadgeProps) {
  const { t, locale } = useLocale();

  const negative = isNegativeDecimal(vac);
  const tone: FinanceTone = atRisk === true ? "danger" : negative ? "warning" : "success";
  const palette = FINANCE_TONES[tone];

  const percentText =
    percent === null || percent === undefined || percent.trim() === ""
      ? ""
      : `${formatDecimalString(percent, locale)} %`;
  const vacText = formatDecimalString(vac, locale, "");

  const label = atRisk === true ? t("finance.common.term.atRisk") : t("finance.common.term.vac");
  const parts = [label, percentText, vacText].filter((part) => part !== "");

  return (
    <span
      data-tone={tone}
      data-at-risk={atRisk === true ? "1" : "0"}
      data-raw={vac ?? undefined}
      title={atRisk === true ? t("finance.common.term.atRiskHint") : t("finance.common.term.vacHint")}
      style={{
        ...badgeStyle,
        ...moneyStyle,
        background: palette.background,
        color: palette.color,
        borderColor: palette.border,
        ...style,
      }}
    >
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
      <span>{parts.join(" · ")}</span>
    </span>
  );
}

export interface SensitiveValueProps {
  /** Қимате, ки сервер дод — метавонад аллакай маскшуда бошад. */
  value: string | null | undefined;
  /** Оё корбар `finance.view_sensitive` дорад? */
  canView: boolean;
  fallback?: string;
  style?: CSSProperties;
}

/**
 * Майдони ҲАССОС (`payment_reference`, эзоҳи махфӣ).
 *
 * Бе `finance.view_sensitive` сервер қиматро аллакай маскшуда мефиристад.
 * Вазифаи UI пинҳон кардан НЕСТ — вазифаи он ФАҲМОНДАН аст, ки чаро корбар
 * рақами пурраро намебинад; вагарна корбар маскаро ҳамчун маълумоти вайрон
 * қабул мекард.
 */
export function SensitiveValue({ value, canView, fallback = "—", style }: SensitiveValueProps) {
  const { t } = useLocale();
  const text = value === null || value === undefined || value === "" ? fallback : value;

  if (canView) {
    return <span style={style}>{text}</span>;
  }

  return (
    <span className="row" style={{ gap: 6, alignItems: "center", ...style }}>
      <span data-masked="1">{text}</span>
      <span
        title={t("finance.common.maskedHint")}
        style={{
          ...badgeStyle,
          background: FINANCE_TONES.muted.background,
          color: FINANCE_TONES.muted.color,
          borderColor: FINANCE_TONES.muted.border,
        }}
      >
        {t("finance.common.masked")}
      </span>
    </span>
  );
}

// =============================================================================
// 3. Ҳолати боркунӣ
// =============================================================================

export interface FinanceSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function FinanceSkeleton({ width = "100%", height = 12, style }: FinanceSkeletonProps) {
  useFinanceSharedStyles();
  return <span className="bhf-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type FinanceLoadingVariant = "block" | "inline" | "panel";

export interface FinanceLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: FinanceLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` — то screen reader боркуниро бишнавад. */
export function FinanceLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: FinanceLoadingStateProps) {
  const { t } = useLocale();
  useFinanceSharedStyles();

  const text = label ?? t("finance.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <FinanceSkeleton width={80} />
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
        <FinanceSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: financeColors.textMuted }}>{text}</span>
    </div>
  );
}

// =============================================================================
// 4. Ҳолати холӣ
// =============================================================================

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр чизе нагузошт. */
export type FinanceEmptyVariant = "empty" | "noResults";

export interface FinanceEmptyStateProps {
  variant?: FinanceEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function FinanceEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: FinanceEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "finance.common.noResults" : "finance.common.empty");
  const resolvedHint =
    hint ?? t(variant === "noResults" ? "finance.common.noResultsHint" : "finance.common.emptyHint");

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: financeColors.textMuted,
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
            background: financeColors.surfaceSunken,
            color: financeColors.textMuted,
          }}
        >
          {variant === "noResults" ? <IconSearch size={22} /> : <IconInbox size={22} />}
        </span>
      )}
      <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: financeColors.text }}>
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

export type FinanceErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<Record<FinanceErrorVariant, { title: string; hint: string }>> = {
  error: { title: "finance.common.error", hint: "finance.common.errorHint" },
  forbidden: { title: "finance.common.forbidden", hint: "finance.common.forbiddenHint" },
  notFound: { title: "finance.common.notFound", hint: "finance.common.notFoundHint" },
  // 422: такрор ҳамон натиҷаро медиҳад — корбар бояд МАЪЛУМОТРО тағйир диҳад.
  businessRule: { title: "finance.common.error", hint: "finance.common.reportHint" },
};

export interface FinanceErrorStateProps {
  variant?: FinanceErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useFinanceError().message`). */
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

export function FinanceErrorState({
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
}: FinanceErrorStateProps) {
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
        border: `1px solid ${financeColors.border}`,
        borderLeft: `3px solid ${financeColors.danger}`,
        borderRadius: bhRadius.lg,
        background: financeColors.surface,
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
          color: financeColors.danger,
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
          {t("finance.common.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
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
              {retryLabel ?? t("finance.common.retry")}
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

export type FinanceFieldErrors = Record<string, string>;

export interface FinanceFieldProps {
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
export function FinanceField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: FinanceFieldProps) {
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
        style={{ fontSize: 13, fontWeight: 600, lineHeight: "18px", color: financeColors.textStrong }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: financeColors.accentText }}>
              *
            </span>
            <span style={srOnly}>{t("finance.common.required")}</span>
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
          style={{ fontSize: 12, color: financeColors.danger, fontWeight: 600 }}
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
    borderColor: invalid ? financeColors.danger : financeColors.borderStrong,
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
