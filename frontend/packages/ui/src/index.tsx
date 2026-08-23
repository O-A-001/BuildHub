"use client";

// `@buildhub/ui` — примитивҳои муштараки BuildHub.
//
// Ҳар чиз ин ҷо танҳо НАМОИШ аст: ҳеҷ дархост, ҳеҷ иҷозат, ҳеҷ мантиқи домен.
// Рангу геометрия аз `./tokens` меояд; иконҳо аз `./icons`.
//
// Компонентҳо бо className-и `bh-*` месозанд ва CSS-и худро ЯК маротиба ба
// `<head>` ворид мекунанд (`useBhUiStyles`) — ҳамон механизме, ки модулҳои
// dashboard аллакай истифода мебаранд, то ҳар чор барнома бе пайвасткунии
// иловагии CSS кор кунанд.

import React, { useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  BH_TONES,
  bhColors,
  bhDark,
  bhFont,
  bhMotion,
  bhRadius,
  bhShadow,
  numericStyle,
  useInjectedStyles,
} from "./tokens";
import type { BhTone } from "./tokens";
import { IconBack } from "./icons";

export * from "./tokens";
export * from "./icons";

export const BH_UI_STYLE_ELEMENT_ID = "bh-ui-styles";

/**
 * CSS-и примитивҳо — танҳо он чизе, ки inline карда намешавад: hover, focus,
 * disabled, media query ва ҳаракат.
 */
export const BH_UI_CSS = `
.bh-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 7px 14px; min-height: 34px; border-radius: ${bhRadius.md}px; border: 1px solid transparent; font: inherit; font-size: 14px; font-weight: 600; line-height: 18px; cursor: pointer; white-space: nowrap; text-decoration: none; transition: background-color ${bhMotion.fast} ${bhMotion.ease}, border-color ${bhMotion.fast} ${bhMotion.ease}, color ${bhMotion.fast} ${bhMotion.ease}, box-shadow ${bhMotion.fast} ${bhMotion.ease}; }
.bh-btn:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: 2px; }
.bh-btn:disabled, .bh-btn[aria-disabled="true"] { opacity: 0.55; cursor: not-allowed; }
.bh-btn[data-variant="primary"] { background: ${bhColors.accent}; color: ${bhColors.accentForeground}; border-color: ${bhColors.accent}; }
.bh-btn[data-variant="primary"]:hover:not(:disabled) { background: ${bhColors.accentHover}; border-color: ${bhColors.accentHover}; }
.bh-btn[data-variant="secondary"] { background: ${bhColors.surface}; color: ${bhColors.text}; border-color: ${bhColors.borderStrong}; }
.bh-btn[data-variant="secondary"]:hover:not(:disabled) { background: ${bhColors.surfaceMuted}; border-color: ${bhColors.textMuted}; }
.bh-btn[data-variant="outline"] { background: transparent; color: ${bhColors.accentText}; border-color: ${bhColors.accent}; }
.bh-btn[data-variant="outline"]:hover:not(:disabled) { background: ${bhColors.accentSoft}; }
.bh-btn[data-variant="ghost"] { background: transparent; color: ${bhColors.textStrong}; border-color: transparent; }
.bh-btn[data-variant="ghost"]:hover:not(:disabled) { background: ${bhColors.surfaceSunken}; }
.bh-btn[data-variant="danger"] { background: ${bhColors.danger}; color: #fff; border-color: ${bhColors.danger}; }
.bh-btn[data-variant="danger"]:hover:not(:disabled) { background: ${bhColors.dangerHover}; border-color: ${bhColors.dangerHover}; }
.bh-btn[data-variant="dark"] { background: ${bhColors.primary}; color: ${bhColors.primaryForeground}; border-color: ${bhColors.primary}; }
.bh-btn[data-variant="dark"]:hover:not(:disabled) { background: ${bhColors.primaryHover}; }
.bh-btn[data-size="sm"] { padding: 4px 10px; min-height: 28px; font-size: 13px; line-height: 18px; }
.bh-btn[data-size="lg"] { padding: 11px 18px; min-height: 44px; font-size: 15px; line-height: 20px; }
.bh-btn[data-icon-only="true"] { padding-left: 0; padding-right: 0; width: 34px; }
.bh-btn[data-icon-only="true"][data-size="lg"] { width: 44px; }
.bh-btn[data-icon-only="true"][data-size="sm"] { width: 28px; }
.bh-panel { border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; }
.bh-panel[data-tone="sunken"] { background: ${bhColors.surfaceMuted}; }
.bh-page-header { display: grid; gap: 10px; padding-bottom: 16px; border-bottom: 1px solid ${bhColors.border}; }
.bh-page-header h1 { margin: 0; font-size: ${bhFont.size.pageTitle}px; line-height: 1.25; font-weight: 600; letter-spacing: -0.01em; color: ${bhColors.text}; overflow-wrap: anywhere; }
.bh-breadcrumb { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 0; padding: 0; list-style: none; font-size: 12px; color: ${bhColors.textMuted}; }
.bh-breadcrumb a { color: ${bhColors.textMuted}; text-decoration: none; }
.bh-breadcrumb a:hover { color: ${bhColors.text}; text-decoration: underline; }
.bh-breadcrumb [aria-current="page"] { color: ${bhColors.textStrong}; font-weight: 500; }
.bh-kpi { display: grid; gap: 6px; padding: 16px 18px; min-width: 0; }
.bh-kpi-value { font-size: ${bhFont.size.kpi}px; line-height: 1.1; font-weight: 700; letter-spacing: -0.02em; color: ${bhColors.text}; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.bh-empty { display: grid; gap: 8px; justify-items: center; text-align: center; padding: 40px 16px; color: ${bhColors.textMuted}; }
.bh-empty[data-compact="true"] { padding: 20px 12px; }
.bh-empty-mark { width: 44px; height: 44px; border-radius: ${bhRadius.lg}px; display: grid; place-items: center; background: ${bhColors.surfaceSunken}; color: ${bhColors.textMuted}; }
.bh-logo { display: inline-flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; font-weight: 700; letter-spacing: -0.01em; }
.bh-logo-mark { width: 28px; height: 28px; border-radius: ${bhRadius.md}px; background: ${bhColors.primary}; position: relative; flex: 0 0 auto; overflow: hidden; }
.bh-logo-mark::before { content: ""; position: absolute; left: 6px; right: 6px; top: 12px; height: 3px; background: ${bhDark.accent}; border-radius: 1px; }
.bh-logo-mark::after { content: ""; position: absolute; left: 6px; top: 6px; bottom: 6px; width: 3px; background: #ffffff; border-radius: 1px; opacity: 0.92; }
.bh-logo[data-on-dark="true"] .bh-logo-mark { background: ${bhDark.accent}; }
.bh-logo[data-on-dark="true"] .bh-logo-mark::before { background: ${bhDark.surface}; }
.bh-logo[data-on-dark="true"] .bh-logo-mark::after { background: ${bhDark.surface}; }
@media (max-width: 900px), (pointer: coarse) {
  .bh-btn { min-height: 44px; }
  .bh-btn[data-icon-only="true"] { width: 44px; }
  .bh-btn[data-size="sm"] { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) { .bh-btn { transition: none; } }
`;

/** CSS-и примитивҳоро ЯК маротиба ворид мекунад. */
export function useBhUiStyles(): void {
  useInjectedStyles(BH_UI_STYLE_ELEMENT_ID, BH_UI_CSS);
}

// =============================================================================
// Button
// =============================================================================
export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "dark";
export type ButtonSize = "sm" | "md" | "lg";

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Икон пеш аз матн. */
  icon?: ReactNode;
  /** Тугмаи танҳо-икон — `aria-label` ҳатмист. */
  iconOnly?: boolean;
  /** Ҳолати интизорӣ: тугма ғайрифаъол ва `aria-busy`. */
  busy?: boolean;
};

/**
 * Тугмаи ягона. `variant="primary"` норинҷӣ аст ва бояд дар саҳифа ЯК бошад;
 * боқимонда дуюмдараҷаанд. Баландии 34px дар мизи корӣ (зичии кор), 44px дар
 * экрани ламсӣ — ҳамон қарордоде, ки `globals.css` ва тестҳои ламс доранд.
 */
export function Button(props: ButtonProps) {
  useBhUiStyles();
  const {
    variant = "primary",
    size = "md",
    icon,
    iconOnly = false,
    busy = false,
    className,
    children,
    disabled,
    type = "button",
    ...rest
  } = props;
  return (
    <button
      {...rest}
      type={type}
      className={["bh-btn", className].filter(Boolean).join(" ")}
      data-variant={variant}
      data-size={size}
      data-icon-only={iconOnly ? "true" : undefined}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
    >
      {icon}
      {iconOnly ? null : children}
    </button>
  );
}

// =============================================================================
// Panel / Card
// =============================================================================
export interface PanelProps {
  children: ReactNode;
  /** Заминаи хира барои гурӯҳҳои дуюмдараҷа. */
  tone?: "surface" | "sunken";
  padding?: number | string;
  style?: CSSProperties;
  className?: string;
  id?: string;
  /** Унсури HTML — `section` барои гурӯҳи маъноӣ. */
  as?: "div" | "section" | "article" | "aside";
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "data-testid"?: string;
}

/** Панел — ҳошияи 1px, радиуси 8, БЕ соя. Умқ аз хат меояд. */
export function Panel({
  children,
  tone = "surface",
  padding = 20,
  style,
  className,
  as = "div",
  ...rest
}: PanelProps) {
  useBhUiStyles();
  const Tag = as;
  return (
    <Tag
      {...rest}
      className={["bh-panel", className].filter(Boolean).join(" ")}
      data-tone={tone}
      style={{ padding, ...style }}
    >
      {children}
    </Tag>
  );
}

/**
 * Корт бо сарлавҳа — имзои кӯҳна нигоҳ дошта мешавад (`title?: string`), вале
 * акнун `actions` ва `subtitle` низ мегирад.
 */
export function Card({
  children,
  title,
  subtitle,
  actions,
  style,
  padding,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  style?: CSSProperties;
  padding?: number | string;
}) {
  return (
    <Panel as="section" style={style} padding={padding}>
      {title || actions ? (
        <header
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div style={{ minWidth: 0 }}>
            {title ? (
              <h3
                style={{
                  margin: 0,
                  fontSize: bhFont.size.cardTitle,
                  lineHeight: 1.4,
                  fontWeight: 600,
                  color: bhColors.text,
                }}
              >
                {title}
              </h3>
            ) : null}
            {subtitle ? (
              <p style={{ margin: "2px 0 0", fontSize: 13, color: bhColors.textMuted }}>{subtitle}</p>
            ) : null}
          </div>
          {actions ? <div style={{ display: "flex", gap: 8, flex: "0 0 auto" }}>{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </Panel>
  );
}

// =============================================================================
// Field
// =============================================================================
/**
 * Майдони форма — тамға + назорат + hint/хато. Имзои кӯҳна (`label`,
 * `children`) нигоҳ дошта мешавад; `hint`, `error`, `required` ихтиёрианд.
 *
 * Бо `htmlFor` тамға `<label>`-и ҷудо мешавад (барои назоратҳое, ки `id`
 * доранд); бе он — назорат дар дохили `<label>` печонида мешавад, то
 * `getByLabel` ҳамеша кор кунад.
 */
export function Field({
  label,
  children,
  hint,
  error,
  required,
  htmlFor,
  style,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string | null;
  required?: boolean;
  htmlFor?: string;
  style?: CSSProperties;
}) {
  const autoId = useId();
  const hintId = `bh-hint-${autoId}`;
  const errorId = `bh-error-${autoId}`;
  const labelNode = (
    <span
      style={{
        display: "flex",
        gap: 4,
        fontSize: 13,
        fontWeight: 600,
        color: bhColors.textStrong,
        marginBottom: 6,
        lineHeight: "18px",
      }}
    >
      {label}
      {required ? (
        <span aria-hidden="true" style={{ color: bhColors.accentText }}>
          *
        </span>
      ) : null}
    </span>
  );
  const tail = (
    <>
      {hint ? (
        <span id={hintId} style={{ display: "block", fontSize: 12, color: bhColors.textMuted, marginTop: 6 }}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span
          id={errorId}
          role="alert"
          style={{ display: "block", fontSize: 12, fontWeight: 600, color: bhColors.danger, marginTop: 6 }}
        >
          {error}
        </span>
      ) : null}
    </>
  );
  if (htmlFor) {
    return (
      <div style={{ display: "block", marginBottom: 14, ...style }}>
        <label htmlFor={htmlFor} style={{ display: "block" }}>
          {labelNode}
        </label>
        {children}
        {tail}
      </div>
    );
  }
  return (
    <label style={{ display: "block", marginBottom: 14, ...style }}>
      {labelNode}
      {children}
      {tail}
    </label>
  );
}

// =============================================================================
// Badge — плейти ҳолат
// =============================================================================
export interface BadgeProps {
  tone?: BhTone;
  children: ReactNode;
  /** Нуқтаи ороишӣ дар чап — ҳамеша `aria-hidden`. */
  withDot?: boolean;
  style?: CSSProperties;
  "data-testid"?: string;
}

/** Плейти ҳолат — матн ҳатмист; ранг танҳо тақвият аст (§28). */
export function Badge({ tone = "neutral", children, withDot = false, style, ...rest }: BadgeProps) {
  const palette = BH_TONES[tone];
  return (
    <span
      {...rest}
      data-tone={tone}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "1px 8px",
        borderRadius: bhRadius.sm,
        fontSize: 12,
        fontWeight: 600,
        lineHeight: "18px",
        letterSpacing: "0.01em",
        whiteSpace: "nowrap",
        background: palette.background,
        color: palette.color,
        border: `1px solid ${palette.border}`,
        ...style,
      }}
    >
      {withDot ? (
        <span
          aria-hidden="true"
          style={{ width: 6, height: 6, borderRadius: 999, background: palette.dot, flex: "0 0 auto" }}
        />
      ) : null}
      {children}
    </span>
  );
}

// =============================================================================
// PageHeader
// =============================================================================
export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  breadcrumbs?: readonly BreadcrumbItem[];
  breadcrumbLabel?: string;
  badges?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  /** Истиноди бозгашт — `renderLink` барои `next/link`-и барнома. */
  backHref?: string;
  backLabel?: string;
  renderLink?: (href: string, children: ReactNode, className?: string) => ReactNode;
  titleId?: string;
  style?: CSSProperties;
}

/**
 * Сарлавҳаи саҳифа — ЯК `<h1>`: breadcrumb → бозгашт → унвон + плейтҳо →
 * амалҳо → мета. Ҳамон зинанизоме, ки 14 нусхаи модулӣ доштанд; ин ҷо як бор.
 */
export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  breadcrumbLabel = "Breadcrumb",
  badges,
  actions,
  meta,
  backHref,
  backLabel,
  renderLink,
  titleId,
  style,
}: PageHeaderProps) {
  useBhUiStyles();
  const link = (href: string, children: ReactNode, className?: string) =>
    renderLink ? (
      renderLink(href, children, className)
    ) : (
      <a href={href} className={className}>
        {children}
      </a>
    );
  return (
    <header className="bh-page-header" style={style}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label={breadcrumbLabel}>
          <ol className="bh-breadcrumb">
            {breadcrumbs.map((crumb, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li
                  key={`${crumb.label}-${index}`}
                  style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}
                  aria-current={last ? "page" : undefined}
                >
                  {crumb.href && !last ? link(crumb.href, crumb.label) : <span>{crumb.label}</span>}
                  {!last ? (
                    <span aria-hidden="true" style={{ color: bhColors.borderStrong }}>
                      /
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}
      {backHref && backLabel ? (
        <div style={{ fontSize: 13 }}>
          {link(
            backHref,
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: bhColors.textMuted }}>
              <IconBack size={16} />
              {backLabel}
            </span>
          )}
        </div>
      ) : null}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "grid", gap: 6, minWidth: 0, flex: "1 1 320px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <h1 id={titleId}>{title}</h1>
            {badges}
          </div>
          {subtitle ? (
            <p style={{ margin: 0, fontSize: 14, color: bhColors.textMuted, maxWidth: 720 }}>{subtitle}</p>
          ) : null}
        </div>
        {actions ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", flex: "0 1 auto", minWidth: 0, maxWidth: "100%" }}>
            {actions}
          </div>
        ) : null}
      </div>
      {meta ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontSize: 12, color: bhColors.textMuted }}>
          {meta}
        </div>
      ) : null}
    </header>
  );
}

// =============================================================================
// KpiCard — рақами калон бо тамға
// =============================================================================
export interface KpiCardProps {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  delta?: ReactNode;
  tone?: BhTone;
  icon?: ReactNode;
  style?: CSSProperties;
  "data-testid"?: string;
}

/** Нишондиҳандаи асосӣ — арзиши 28px tabular, тамғаи 12px, изоҳи ихтиёрӣ. */
export function KpiCard({ label, value, hint, delta, tone, icon, style, ...rest }: KpiCardProps) {
  useBhUiStyles();
  const stripe = tone ? BH_TONES[tone].dot : bhColors.accent;
  return (
    <div
      {...rest}
      className="bh-panel bh-kpi"
      style={{ borderLeft: `3px solid ${stripe}`, ...style }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: bhColors.textMuted,
        }}
      >
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{label}</span>
        {icon ? <span style={{ color: bhColors.textSubtle, flex: "0 0 auto" }}>{icon}</span> : null}
      </div>
      <div className="bh-kpi-value" style={numericStyle}>
        {value}
      </div>
      {delta || hint ? (
        <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 12, color: bhColors.textMuted }}>
          {delta}
          {hint}
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// EmptyState
// =============================================================================
export interface EmptyStateProps {
  title: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  compact?: boolean;
  /** `empty` — базаи холӣ; `noResults` — филтр чизе наёфт. */
  variant?: "empty" | "noResults";
  style?: CSSProperties;
  "data-testid"?: string;
}

/** Ҳолати холӣ — унвон, изоҳи кӯтоҳ ва амали мавҷуда (агар бошад). */
export function EmptyState({
  title,
  hint,
  action,
  icon,
  compact = false,
  variant = "empty",
  style,
  ...rest
}: EmptyStateProps) {
  useBhUiStyles();
  return (
    <div {...rest} className="bh-empty" data-variant={variant} data-compact={compact ? "true" : undefined} style={style}>
      {icon ? <span className="bh-empty-mark">{icon}</span> : null}
      <strong style={{ fontSize: 15, color: bhColors.text }}>{title}</strong>
      {hint ? <span style={{ fontSize: 13, maxWidth: 420 }}>{hint}</span> : null}
      {action ? <div style={{ marginTop: 6 }}>{action}</div> : null}
    </div>
  );
}

// =============================================================================
// Logo
// =============================================================================
/** Логотипи BuildHub — аломати CSS (ҳеҷ тасвир): сутун + тир, дар мураббаъи графит. */
export function BhLogo({
  text = "BuildHub",
  onDark = false,
  size = 15,
  compact = false,
}: {
  text?: string;
  onDark?: boolean;
  size?: number;
  compact?: boolean;
}) {
  useBhUiStyles();
  return (
    <span className="bh-logo" data-on-dark={onDark ? "true" : undefined} style={{ fontSize: size }}>
      <span className="bh-logo-mark" aria-hidden="true" />
      {compact ? <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>{text}</span> : <span>{text}</span>}
    </span>
  );
}

/** Сояи карди интихобшуда барои `KpiCard`-и клик-шаванда ва ғайра. */
export const bhInteractiveStyle: CSSProperties = { boxShadow: bhShadow.sm };
