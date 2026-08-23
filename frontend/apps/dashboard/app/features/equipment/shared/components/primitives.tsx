"use client";

// Кирпичҳои хурди муштараки модули таҷҳизот: ҳолати боркунӣ/холӣ/хато,
// майдони дастрас, ҷуфти «тамға + қимат», бахши панелӣ, KPI ва корти парк —
// ҳамон нақшаи `construction/shared/components/primitives`.
//
// Ин ҷо ҳеҷ дархост, ҳеҷ иҷозат ва ҳеҷ ҳолати домен нест — танҳо render.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  BH_TONES,
  IconError,
  IconInbox,
  IconLock,
  IconRefresh,
  IconSearch,
  bhFont,
  controlStyle as bhControlStyle,
  numericStyle,
} from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  EQUIPMENT_TONES,
  equipmentColors,
  panelStyle,
  srOnly,
  useEquipmentSharedStyles,
  type EquipmentTone,
} from "../styles";

// --- ҳолати боркунӣ ----------------------------------------------------------

export interface EquipmentSkeletonProps {
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет; ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"`. */
export function EquipmentSkeleton({ width = "100%", height = 12, style }: EquipmentSkeletonProps) {
  useEquipmentSharedStyles();
  return <span className="bhe-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export type EquipmentLoadingVariant = "block" | "inline" | "panel";

export interface EquipmentLoadingStateProps {
  label?: string;
  rows?: number;
  variant?: EquipmentLoadingVariant;
  style?: CSSProperties;
}

/** Скелет + эълони `aria-live` барои screen reader. */
export function EquipmentLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: EquipmentLoadingStateProps) {
  const { t } = useLocale();
  useEquipmentSharedStyles();

  const text = label ?? t("equipment.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <EquipmentSkeleton width={80} />
        <span className="muted" style={{ fontSize: 12 }}>
          {text}
        </span>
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
        <EquipmentSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: equipmentColors.textMuted }}>{text}</span>
    </div>
  );
}

// --- ҳолати холӣ -------------------------------------------------------------

/** `empty` — ҳанӯз сатре нест; `noResults` — филтр натиҷа надод. */
export type EquipmentEmptyVariant = "empty" | "noResults";

export interface EquipmentEmptyStateProps {
  variant?: EquipmentEmptyVariant;
  title?: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function EquipmentEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  compact = false,
  style,
}: EquipmentEmptyStateProps) {
  const { t } = useLocale();
  useEquipmentSharedStyles();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "equipment.common.noResults" : "equipment.common.emptyTitle");
  const resolvedHint =
    hint ??
    t(variant === "noResults" ? "equipment.common.noResultsHint" : "equipment.common.emptyHint");

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: equipmentColors.textMuted,
        ...style,
      }}
    >
      {compact ? null : (
        <span className="bhe-empty-mark" aria-hidden="true">
          {variant === "noResults" ? <IconSearch size={22} /> : <IconInbox size={22} />}
        </span>
      )}
      <p
        style={{
          margin: 0,
          fontSize: compact ? 14 : bhFont.size.cardTitle,
          fontWeight: 600,
          color: equipmentColors.text,
        }}
      >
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

// --- ҳолати хато -------------------------------------------------------------

export type EquipmentErrorVariant = "error" | "forbidden" | "notFound" | "businessRule";

const ERROR_VARIANT_KEYS: Readonly<Record<EquipmentErrorVariant, { title: string; hint: string }>> =
  {
    error: { title: "equipment.common.errorTitle", hint: "equipment.common.errorHint" },
    forbidden: { title: "equipment.common.forbiddenTitle", hint: "equipment.common.forbiddenHint" },
    notFound: { title: "equipment.common.notFoundTitle", hint: "equipment.common.notFoundHint" },
    // 422 маънои «саҳифаро нав кунед»-ро НАДОРАД — маълумот тағйир ёбад.
    businessRule: { title: "equipment.common.ruleTitle", hint: "equipment.common.ruleHint" },
  };

export interface EquipmentErrorStateProps {
  variant?: EquipmentErrorVariant;
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`useEquipmentError().message`). */
  message?: string | null;
  hint?: string;
  /** `request_id` — бе он дастгирӣ сатри логро намеёбад. */
  requestId?: string | null;
  requiredPermission?: string | null;
  details?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

/** Панели хато — хати 3px-и сурх дар чап; `request_id` дар `<code>` мемонад. */
export function EquipmentErrorState({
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
}: EquipmentErrorStateProps) {
  const { t } = useLocale();
  useEquipmentSharedStyles();

  const keys = ERROR_VARIANT_KEYS[variant];
  const stripe = variant === "businessRule" ? BH_TONES.warning.dot : equipmentColors.danger;

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{
        gap: 6,
        padding: compact ? "10px 14px" : "16px 18px",
        border: `1px solid ${equipmentColors.border}`,
        borderLeft: `3px solid ${stripe}`,
        borderRadius: 8,
        background: equipmentColors.surface,
        ...style,
      }}
    >
      <p
        style={{
          margin: 0,
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontWeight: 600,
          fontSize: compact ? 14 : bhFont.size.cardTitle,
          color: equipmentColors.text,
        }}
      >
        <span style={{ color: stripe, display: "inline-flex", flex: "0 0 auto" }}>
          {variant === "forbidden" ? <IconLock size={16} /> : <IconError size={16} />}
        </span>
        <span>{title ?? t(keys.title)}</span>
      </p>
      {message ? <p style={{ margin: 0, fontSize: 14 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {hint ?? t(keys.hint)}
      </p>

      {requiredPermission ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("equipment.errors.requiredPermission")}:{" "}
          <code style={{ userSelect: "all" }}>{requiredPermission}</code>
        </p>
      ) : null}

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("equipment.errors.requestId")}:{" "}
          <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          {onRetry ? (
            <button
              type="button"
              className="bh-btn bhe-focusable"
              data-variant="secondary"
              data-size="sm"
              onClick={onRetry}
            >
              <IconRefresh size={14} />
              {retryLabel ?? t("equipment.common.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

// --- майдони форма -----------------------------------------------------------

export type EquipmentFieldErrors = Record<string, string>;

export interface EquipmentFieldProps {
  label: string;
  /** `id`-и унсури воридот — `label` ва `aria-describedby` ба он мебанданд. */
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

/** Ҷуфти «label + control» бо пайванди пурраи ARIA; хато ОХИР меистад. */
export function EquipmentField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  style,
}: EquipmentFieldProps) {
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
        style={{ fontSize: 13, fontWeight: 600, lineHeight: "18px", color: equipmentColors.textStrong }}
      >
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: equipmentColors.accentText }}>
              *
            </span>
            <span style={srOnly}>{t("equipment.common.required")}</span>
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
          style={{ fontSize: 12, color: equipmentColors.danger, fontWeight: 600 }}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Услуби ягонаи унсури воридот; ҳангоми хато сарҳад сурх мешавад. */
export function controlStyle(invalid: boolean): CSSProperties {
  return bhControlStyle(invalid);
}

// --- тафсилот, бахш, KPI, корти парк ------------------------------------------

export interface EquipmentDetailFieldProps {
  label: string;
  value: ReactNode;
  /** Рақам — tabular, то сутунҳо ҳамсаф шаванд. */
  numeric?: boolean;
  style?: CSSProperties;
}

/** Ҷуфти «тамға + қимат» дар панели тафсилот — тамғаи 11px болохат, қимати 14px. */
export function EquipmentDetailField({ label, value, numeric = false, style }: EquipmentDetailFieldProps) {
  useEquipmentSharedStyles();
  return (
    <div className="stack" style={{ gap: 2, minWidth: 0, ...style }}>
      <span className="bhe-detail-label">{label}</span>
      <span className="bhe-detail-value" style={numeric ? numericStyle : undefined}>
        {value}
      </span>
    </div>
  );
}

export interface EquipmentSectionProps {
  title: string;
  children: ReactNode;
  /** Амалҳо дар рости сарлавҳа (истинод, тугмаи дуюмдараҷа). */
  actions?: ReactNode;
  subtitle?: string;
  id?: string;
  "aria-label"?: string;
  style?: CSSProperties;
}

/** Панели бахш — ҳошияи 1px, радиуси 8, сарлавҳаи 15px/600 (h2). */
export function EquipmentSection({
  title,
  children,
  actions,
  subtitle,
  id,
  style,
  ...rest
}: EquipmentSectionProps) {
  useEquipmentSharedStyles();
  return (
    <section id={id} className="stack" style={{ ...panelStyle, gap: 12, ...style }} {...rest}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, lineHeight: 1.4 }}>{title}</h2>
          {subtitle ? (
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="row" style={{ gap: 8, flex: "0 0 auto" }}>
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export interface EquipmentKpiProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: EquipmentTone;
  style?: CSSProperties;
}

/** Корти рақам — хати 3px дар чап, тамғаи 12px болохат, қимати 28px tabular. */
export function EquipmentKpi({ label, value, hint, tone, style }: EquipmentKpiProps) {
  useEquipmentSharedStyles();
  const stripe = tone ? EQUIPMENT_TONES[tone].dot : equipmentColors.accent;
  return (
    <div className="bhe-kpi" style={{ borderLeftColor: stripe, ...style }}>
      <span className="bhe-kpi-label">{label}</span>
      <span className="bhe-kpi-value">{value}</span>
      {hint ? <span style={{ fontSize: 12, color: equipmentColors.textMuted }}>{hint}</span> : null}
    </div>
  );
}

export interface EquipmentCardProps {
  /** Унвон — одатан истинод ба тафсилот. */
  title: ReactNode;
  /** Коди мошин (моно, 12px) зери унвон. */
  code?: string;
  /** Плейти ҳолат дар рост — оҳанги он хати чапи кортро ҳам ранг мекунад. */
  badge?: ReactNode;
  tone?: EquipmentTone;
  children?: ReactNode;
  style?: CSSProperties;
}

/** Корти парк — плейти ҳолат + сатрҳои таъинот/хизматрасонӣ; хати чап аз оҳанг. */
export function EquipmentCard({ title, code, badge, tone, children, style }: EquipmentCardProps) {
  useEquipmentSharedStyles();
  const stripe = tone ? EQUIPMENT_TONES[tone].dot : equipmentColors.borderStrong;
  return (
    <article
      className="bhe-card"
      style={{ ...({ "--bhe-card-stripe": stripe } as CSSProperties), ...style }}
    >
      <div className="bhe-card-head">
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h3 className="bhe-card-title">{title}</h3>
          {code ? <span className="bhe-card-code">{code}</span> : null}
        </div>
        {badge ? <span style={{ flex: "0 0 auto" }}>{badge}</span> : null}
      </div>
      {children}
    </article>
  );
}

export interface EquipmentCardLineProps {
  icon?: ReactNode;
  children: ReactNode;
}

/** Як сатри корт — икон (ороишӣ) + матн. */
export function EquipmentCardLine({ icon, children }: EquipmentCardLineProps) {
  return (
    <div className="bhe-card-line">
      {icon}
      <span>{children}</span>
    </div>
  );
}

/** Оё компонент дар БРАУЗЕР зинда шуд? (мушкили hydration-и `<details>`) */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

export function hydratedAttribute(hydrated: boolean): "true" | "false" {
  return hydrated ? "true" : "false";
}
