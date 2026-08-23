"use client";

// Ҳолатҳои муштараки саҳифа: боркунӣ, хато, холӣ, сарлавҳа.
// Ҳар саҳифаи Лоиҳа/Бино/Воҳид ҳар сеи онҳоро истифода мебарад.
//
// ҚАРОРДОДҲО, ки тестҳо ба онҳо такя мекунанд:
//  * `Loading` — `role="status"` бо матни `common.loading`;
//  * `ErrorBox` — `className="error"` + `role="alert"`, тугмаи «Такрор» танҳо
//    агар `onRetry` дода шуда бошад;
//  * `TableEmpty` — `<tr><td colSpan>` бо матни `common.empty` (дар дохили ҷадвал);
//  * `PageHeader` — маҳз ЯК `<h1>` ва амалҳо ҳамчун `children`.

import type { ReactNode } from "react";
import Link from "next/link";
import { translate } from "@buildhub/i18n";
import type { ApiErrorDetailField } from "@buildhub/types";
import {
  EmptyState as UiEmptyState,
  IconError,
  IconInbox,
  IconRefresh,
  KpiCard,
  PageHeader as UiPageHeader,
  bhColors,
  bhRadius,
  type BhTone,
} from "@buildhub/ui";
import { useCoreSharedStyles } from "../../../components/coreStyles";
import { useT } from "../../../components/i18nExtra";
import type { PlanLimitDetail } from "./errors";

/** Скелети боркунӣ — матн барои screen reader ва тестҳо мемонад. */
export function Loading({ rows = 3 }: { rows?: number }) {
  useCoreSharedStyles();
  const { t } = useT();
  const widths = ["42%", "72%", "58%", "64%", "36%"];
  return (
    <div role="status" aria-live="polite" className="stack" style={{ gap: 10 }}>
      {Array.from({ length: rows }, (_, index) => (
        <span
          key={index}
          className="bhcore-skeleton"
          aria-hidden="true"
          style={{ height: 14, width: widths[index % widths.length] }}
        />
      ))}
      <span className="muted" style={{ fontSize: 12 }}>
        {t("common.loading")}
      </span>
    </div>
  );
}

export interface ErrorBoxProps {
  message: string | null;
  /** Хатоҳои майдонӣ аз `details` (масалан такрори код). */
  details?: ApiErrorDetailField[];
  /**
   * Тафсилоти 409 `plan_limit_reached` (`planLimitDetail(err)`).
   *
   * Бе он корбар танҳо «ҳад пур шуд»-и умумиро мебинад: КАДОМ захира, ЧАНД аз
   * ЧАНД ва ЧӢ КОР КАРДАН — ҳамааш дар `details`-и сервер буд ва ба экран
   * намерасид.
   */
  planLimit?: PlanLimitDetail | null;
  onRetry?: () => void;
}

/** Панели хато — тасмаи 3px-и сурх дар чап, икон, паём, тафсилот, такрор. */
export function ErrorBox({ message, details = [], planLimit = null, onRetry }: ErrorBoxProps) {
  const { t, locale } = useT();
  const error = message;
  if (!error) return null;
  // Номи захира аз ҳамон реестри SaaS гирифта мешавад — ҳеҷ рӯйхати нав.
  const resourceName = planLimit
    ? translate(locale, `saas.limits.${planLimit.resource}.name`)
    : "";
  return (
    <div
      className="error"
      role="alert"
      style={{
        display: "flex",
        gap: 10,
        alignItems: "flex-start",
        padding: "12px 14px",
        border: `1px solid ${bhColors.border}`,
        borderLeft: `3px solid ${bhColors.danger}`,
        borderRadius: bhRadius.lg,
        background: bhColors.surface,
        fontSize: 13,
      }}
    >
      <IconError size={18} style={{ flex: "0 0 auto", marginTop: 1 }} />
      <div className="stack" style={{ gap: 6, minWidth: 0, flex: "1 1 auto" }}>
        <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{error}</div>
        {planLimit && (
          <div className="stack" style={{ gap: 4, color: bhColors.text }}>
            <div data-testid="project-plan-limit">
              {resourceName}: {planLimit.current} {t("saas.usage.of")} {planLimit.limit}
            </div>
            <div className="muted">{t("saas.usage.overLimitHint")}</div>
            <Link href="/settings/billing/plans">{t("saas.common.action.upgrade")}</Link>
          </div>
        )}
        {details.length > 0 && (
          <ul style={{ margin: 0, paddingInlineStart: 18, color: bhColors.text }}>
            {details.map((detail, index) => (
              <li key={`${detail.field}-${detail.code}-${index}`}>
                <code>{detail.field}</code>: {detail.message}
              </li>
            ))}
          </ul>
        )}
        {onRetry && (
          <div>
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              data-size="sm"
              onClick={onRetry}
            >
              <IconRefresh size={14} />
              {t("common.retry")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Ҳолати холӣ — аломат, унвон ва изоҳи ихтиёрӣ; `role="status"` мемонад. */
export function EmptyState({
  title,
  hint,
  action,
  variant = "empty",
}: {
  title?: string;
  hint?: string;
  action?: ReactNode;
  variant?: "empty" | "noResults";
}) {
  const { t } = useT();
  return (
    <div role="status">
      <UiEmptyState
        variant={variant}
        icon={<IconInbox size={22} />}
        title={title ?? t(variant === "noResults" ? "common.noResults" : "common.empty")}
        hint={hint}
        action={action}
        style={{
          border: `1px dashed ${bhColors.borderStrong}`,
          borderRadius: bhRadius.lg,
          background: bhColors.surface,
        }}
      />
    </div>
  );
}

export function TableEmpty({ colSpan, variant = "empty" }: { colSpan: number; variant?: "empty" | "noResults" }) {
  const { t } = useT();
  return (
    <tr>
      <td
        colSpan={colSpan}
        className="muted"
        style={{ textAlign: "center", padding: "28px 12px", fontSize: 13 }}
      >
        {t(variant === "noResults" ? "common.noResults" : "common.empty")}
      </td>
    </tr>
  );
}

export interface BreadcrumbItem {
  href: string;
  label: string;
}

/** `next/link` барои истинодҳои сарлавҳа (breadcrumb, бозгашт). */
const renderLink = (href: string, children: ReactNode, className?: string) => (
  <Link href={href} className={className}>
    {children}
  </Link>
);

/**
 * Сарлавҳаи саҳифа — ЯК `<h1>`: пайроҳа → унвон + плейтҳо → амалҳо (`children`)
 * → мета. Пайроҳа ҳамеша бо худи саҳифа (`title`) ба охир мерасад, то
 * `aria-current="page"` ба унсури дуруст афтад.
 */
export function PageHeader({
  title,
  breadcrumbs = [],
  badges,
  subtitle,
  meta,
  titleId,
  children,
}: {
  title: string;
  breadcrumbs?: BreadcrumbItem[];
  badges?: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  titleId?: string;
  children?: ReactNode;
}) {
  const { t } = useT();
  const crumbs =
    breadcrumbs.length > 0
      ? [...breadcrumbs.map((crumb) => ({ label: crumb.label, href: crumb.href })), { label: title }]
      : undefined;
  return (
    <UiPageHeader
      title={title}
      titleId={titleId}
      breadcrumbs={crumbs}
      breadcrumbLabel={t("nav.breadcrumb")}
      badges={badges}
      subtitle={subtitle}
      meta={meta}
      actions={children}
      renderLink={renderLink}
    />
  );
}

/** Нишондиҳандаи асосӣ — тасмаи чап, тамғаи 12px, арзиши 28px tabular. */
export function StatCard({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: string;
  tone?: BhTone;
  hint?: ReactNode;
}) {
  return <KpiCard label={label} value={value} tone={tone} hint={hint} />;
}

/** Сатри «калид — қимат» барои саҳифаҳои тафсилот. */
export function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <th
        scope="row"
        style={{
          width: 260,
          textTransform: "none",
          letterSpacing: 0,
          fontSize: 13,
          fontWeight: 500,
          whiteSpace: "normal",
          color: bhColors.textMuted,
          background: bhColors.surfaceMuted,
        }}
      >
        {label}
      </th>
      <td style={{ color: bhColors.text, overflowWrap: "anywhere" }}>{value || "—"}</td>
    </tr>
  );
}
