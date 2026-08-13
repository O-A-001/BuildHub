"use client";

// Ҳолатҳои муштараки саҳифа: боркунӣ, хато, холӣ, сарлавҳа.
// Ҳар саҳифаи Лоиҳа/Бино ҳар сеи онҳоро истифода мебарад.

import Link from "next/link";
import { translate } from "@buildhub/i18n";
import type { ApiErrorDetailField } from "@buildhub/types";
import { useT } from "../../../components/i18nExtra";
import type { PlanLimitDetail } from "./errors";

export function Loading() {
  const { t } = useT();
  return (
    <div className="muted" role="status" aria-live="polite">
      {t("common.loading")}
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

export function ErrorBox({ message, details = [], planLimit = null, onRetry }: ErrorBoxProps) {
  const { t, locale } = useT();
  if (!message) return null;
  // Номи захира аз ҳамон реестри SaaS гирифта мешавад — ҳеҷ рӯйхати нав.
  const resourceName = planLimit
    ? translate(locale, `saas.limits.${planLimit.resource}.name`)
    : "";
  return (
    <div className="error" role="alert">
      <div>{message}</div>
      {planLimit && (
        <div className="stack" style={{ gap: 4, marginTop: 6 }}>
          <div data-testid="project-plan-limit">
            {resourceName}: {planLimit.current} {t("saas.usage.of")} {planLimit.limit}
          </div>
          <div className="muted">{t("saas.usage.overLimitHint")}</div>
          <Link href="/settings/billing/plans">{t("saas.common.action.upgrade")}</Link>
        </div>
      )}
      {details.length > 0 && (
        <ul style={{ margin: "4px 0 0", paddingInlineStart: 18 }}>
          {details.map((detail, index) => (
            <li key={`${detail.field}-${detail.code}-${index}`}>
              {detail.field}: {detail.message}
            </li>
          ))}
        </ul>
      )}
      {onRetry && (
        <button type="button" onClick={onRetry} style={{ marginTop: 8 }}>
          {t("common.retry")}
        </button>
      )}
    </div>
  );
}

export function EmptyState() {
  const { t } = useT();
  return (
    <p className="muted" role="status">
      {t("common.empty")}
    </p>
  );
}

export function TableEmpty({ colSpan }: { colSpan: number }) {
  const { t } = useT();
  return (
    <tr>
      <td colSpan={colSpan} className="muted">
        {t("common.empty")}
      </td>
    </tr>
  );
}

export interface BreadcrumbItem {
  href: string;
  label: string;
}

/** Сарлавҳаи саҳифа + пайроҳа + амалҳо. */
export function PageHeader({
  title,
  breadcrumbs = [],
  children,
}: {
  title: string;
  breadcrumbs?: BreadcrumbItem[];
  children?: React.ReactNode;
}) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      {breadcrumbs.length > 0 && (
        <div className="row" style={{ gap: 6, fontSize: 13 }}>
          {breadcrumbs.map((crumb) => (
            <Link key={crumb.href} href={crumb.href}>
              {crumb.label}
            </Link>
          ))}
        </div>
      )}
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>{title}</h1>
        <div className="row">{children}</div>
      </div>
    </div>
  );
}

/** Қуттии оморӣ (ҳамон услуби `.card`-и саҳифаи inventory). */
export function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <div className="k">{label}</div>
      <div className="v">{value}</div>
    </div>
  );
}

/** Сатри «калид — қимат» барои саҳифаҳои тафсилот. */
export function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <th scope="row" style={{ width: 240 }}>
        {label}
      </th>
      <td>{value || "—"}</td>
    </tr>
  );
}
