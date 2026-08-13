"use client";

// `/finance` — DASHBOARD-и марказии молия (Phase 7.9).
//
// Ду манбаи маълумот, ҳарду аз `client.finance.analytics.*`:
//   * `portfolio()` — ҷамъи портфел + сатри ҳар лоиҳа (ЯГОНА ҷавоби КЭШШАВАНДА);
//   * `alerts()`    — ҳамаи нӯҳ навъи огоҳӣ дар як ҷавоб.
//
// *** ЧАРО ИН ҶО ҲЕҶ ҶАМЪ НЕСТ ***
// `committed`, `accrual`, `actual` ва `paid` ЧОР ченаки ҶУДОянд: ҳамон хариди
// 10 000 сомонӣ дар ҳар чор дида мешавад ва ҷамъи онҳо 40 000 медиҳад. Ҳар
// рақами ин саҳифа АЙНАН сатри серверист — ҳеҷ `parseFloat`, ҳеҷ ҷамъбасти
// клиентӣ. `at_risk` низ ҷавоби тайёри сервер аст, на шарти маҳаллӣ.

import Link from "next/link";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { FINANCE_ALERT_CODES } from "@buildhub/types/src/finance";
import type {
  FinanceAlert,
  FinanceAlertCode,
  FinanceProjectRow,
} from "@buildhub/types/src/finance";
import { useLocale } from "../../locale";
import {
  ALERT_SEVERITY_ORDER,
  FINANCE_ALERT_SPECS,
  FINANCE_NAMESPACES,
  FINANCE_SEVERITY_TONES,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceFilters,
  FinanceGuard,
  FinanceLoadingState,
  FinancePageHeader,
  FinanceStatCard,
  FinanceStatusBadge,
  FinanceTable,
  alertText,
  dateText,
  decimalText,
  financeColors,
  financeRoutes,
  isNegativeDecimal,
  panelStyle,
  useAnalyticsFilters,
  useFinanceAlerts,
  useFinanceError,
  usePortfolioAnalytics,
  type FinanceAlertFieldKind,
  type FinanceColumn,
  type FinanceQueryState,
} from "../../features/finance/insights";

// =============================================================================
// Ёварони намоиш
// =============================================================================

/** Печонаи ягонаи «боркунӣ/хато/маълумот» барои ҳар бахши dashboard. */
function SectionState<TData>({
  query,
  children,
}: {
  query: FinanceQueryState<TData>;
  children: (data: TData) => ReactNode;
}) {
  const errors = useFinanceError();
  const { t } = useLocale();

  if (query.error !== null && query.error !== undefined) {
    // *** ЧАРО ДАРВОЗАИ ПЛАН АЛОҲИДА ***
    // `feature_not_available` низ 403 аст, вале он «иҷозат надоред» НЕСТ:
    // корбар ҳамаи ҳуқуқҳоро дорад, танҳо плани ширкат ин модулро надорад.
    // Матни умумии 403 ба соҳиби ширкат мегуфт «ба маъмур муроҷиат кунед» ва
    // тугмаи «Такрор кӯшиш кунед»-ро медод — такрор бошад ҲЕҶ ГОҲ кор
    // намекунад. Ин ҷо ба ҷои он роҳи ВОҚЕИИ ҳалли масъала нишон дода мешавад.
    const featureLocked = errors.isFeatureLocked(query.error);
    return (
      <FinanceErrorState
        compact
        variant={featureLocked ? "forbidden" : "error"}
        title={featureLocked ? t("saas.errors.feature_not_available") : undefined}
        message={featureLocked ? undefined : errors.message(query.error)}
        hint={featureLocked ? t("saas.subscription.noneHint") : undefined}
        requestId={errors.requestId(query.error)}
        requiredPermission={featureLocked ? null : errors.requiredPermission(query.error)}
        onRetry={featureLocked ? undefined : query.reload}
        action={
          featureLocked ? (
            <Link className="bhfi-focusable" href="/settings/billing/plans">
              {t("saas.common.action.upgrade")}
            </Link>
          ) : undefined
        }
      />
    );
  }
  if (query.loading || query.data === null) return <FinanceLoadingState rows={3} />;
  return <>{children(query.data)}</>;
}

// =============================================================================
// Бахши 1 — портфел
// =============================================================================

function PortfolioSection({ query }: { query: Record<string, string | number | boolean> }) {
  const { t } = useLocale();
  const portfolio = usePortfolioAnalytics(query);

  const columns: ReadonlyArray<FinanceColumn<FinanceProjectRow>> = useMemo(
    () => [
      {
        key: "project",
        header: t("finance.common.field.project"),
        render: (row) => (
          <span className="stack" style={{ gap: 2 }}>
            <Link className="bhfi-focusable" href={financeRoutes.projectForecast(row.project_id)}>
              {row.project_name}
            </Link>
            <span style={{ fontSize: 12, color: financeColors.textMuted }}>{row.project_code}</span>
          </span>
        ),
      },
      {
        key: "current_budget",
        header: t("finance.common.term.currentBudget"),
        numeric: true,
        render: (row) => decimalText(row.current_budget),
      },
      {
        key: "committed",
        header: t("finance.common.term.committed"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => decimalText(row.committed),
      },
      {
        key: "actual",
        header: t("finance.common.term.actual"),
        numeric: true,
        render: (row) => decimalText(row.actual),
      },
      {
        key: "paid",
        header: t("finance.common.term.cash"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => decimalText(row.paid),
      },
      {
        key: "eac",
        header: t("finance.common.term.eac"),
        numeric: true,
        render: (row) => decimalText(row.eac),
      },
      {
        key: "vac",
        header: t("finance.common.term.vac"),
        numeric: true,
        // МАНФӢ = аз буҷет гузаштан. Ранг ягона ҳомили маъно нест — дар
        // сутуни ҳамсоя нишонаи МАТНИИ «дар хатар» меистад.
        render: (row) => (
          <span
            style={{
              color: isNegativeDecimal(row.vac) ? financeColors.danger : financeColors.text,
              fontWeight: isNegativeDecimal(row.vac) ? 700 : 400,
            }}
          >
            {decimalText(row.vac)}
          </span>
        ),
      },
      {
        key: "at_risk",
        header: t("finance.common.term.atRisk"),
        render: (row) =>
          row.at_risk ? (
            <FinanceStatusBadge
              tone="danger"
              label={t("finance.common.term.atRisk")}
              title={t("finance.common.term.atRiskHint")}
            />
          ) : (
            <span style={{ color: financeColors.textMuted }}>—</span>
          ),
      },
      {
        key: "links",
        header: t("finance.common.nav.cashFlow"),
        hideOnMobile: true,
        render: (row) => (
          <Link className="bhfi-focusable" href={financeRoutes.projectCashFlow(row.project_id)}>
            {t("finance.common.nav.cashFlow")}
          </Link>
        ),
      },
    ],
    [t]
  );

  return (
    <section className="stack" style={{ gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>{t("finance.analytics.portfolio")}</h2>

      <SectionState query={portfolio}>
        {(data) => (
          <div className="stack" style={{ gap: 12 }}>
            {/* Лаҳзаи ҳисоб ва кӯҳнагии кэш — рақами молиявӣ бе онҳо
                исботнопазир аст. */}
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("finance.common.generatedAt")}: {data.generated_at}
              {data.cached ? ` · ${t("finance.common.cachedResult")}` : ""}
            </p>

            <div className="bhfi-grid-4">
              <FinanceStatCard
                label={t("finance.common.term.currentBudget")}
                hint={t("finance.common.term.currentBudgetHint")}
                value={decimalText(data.totals.current_budget)}
              />
              <FinanceStatCard
                label={t("finance.common.term.committed")}
                hint={t("finance.common.term.committedHint")}
                value={decimalText(data.totals.committed)}
              />
              <FinanceStatCard
                label={t("finance.common.term.actual")}
                hint={t("finance.common.term.actualHint")}
                value={decimalText(data.totals.actual)}
              />
              <FinanceStatCard
                label={t("finance.common.term.cash")}
                hint={t("finance.common.term.cashHint")}
                value={decimalText(data.totals.paid)}
              />
              <FinanceStatCard
                label={t("finance.common.term.eac")}
                hint={t("finance.common.term.eacHint")}
                value={decimalText(data.totals.eac)}
              />
              <FinanceStatCard
                label={t("finance.common.term.vac")}
                hint={t("finance.common.term.vacHint")}
                tone={isNegativeDecimal(data.totals.vac) ? "danger" : "success"}
                value={decimalText(data.totals.vac)}
              />
              <FinanceStatCard
                label={t("finance.insights.projectCount")}
                value={String(data.totals.projects)}
              />
              <FinanceStatCard
                label={t("finance.analytics.projectsAtRisk")}
                hint={t("finance.common.term.atRiskHint")}
                tone={data.totals.projects_at_risk > 0 ? "warning" : undefined}
                value={String(data.totals.projects_at_risk)}
              />
            </div>

            {/* Ҳушдори доимӣ: чор ченак ҳеҷ гоҳ ҷамъ намешаванд. */}
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("finance.common.term.noGrandTotal")}
            </p>

            {data.projects.length === 0 ? (
              <FinanceEmptyState
                title={t("finance.analytics.emptyTitle")}
                hint={t("finance.analytics.emptyHint")}
              />
            ) : (
              <FinanceTable
                caption={t("finance.analytics.portfolio")}
                columns={columns}
                rows={data.projects}
                rowKey={(row) => row.project_id}
              />
            )}
          </div>
        )}
      </SectionState>
    </section>
  );
}

// =============================================================================
// Бахши 2 — огоҳиҳо
// =============================================================================

/** Як майдони огоҳӣ мувофиқи навъаш форматонида мешавад. */
function alertFieldText(raw: string, kind: FinanceAlertFieldKind): string {
  if (raw === "") return "—";
  if (kind === "percent") return `${raw}%`;
  if (kind === "date") return dateText(raw);
  return raw;
}

function AlertCard({ alert }: { alert: FinanceAlert }) {
  const { t } = useLocale();

  const record = alert as Record<string, unknown>;
  const spec = FINANCE_ALERT_SPECS[alert.code];
  // Коди НОШИНОСи backend набояд саҳифаро бишканад — он бо номи хоми худ ва
  // бе майдонҳо нишон дода мешавад.
  const fields = spec?.fields ?? [];
  const href = spec ? spec.href(record) : null;

  return (
    <li
      style={{
        ...panelStyle,
        padding: 14,
        display: "grid",
        gap: 8,
      }}
    >
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <FinanceStatusBadge
          code={alert.severity}
          namespace={FINANCE_NAMESPACES.alertSeverity}
          toneMap={FINANCE_SEVERITY_TONES}
        />
        <span style={{ fontWeight: 600 }}>
          {t(`${FINANCE_NAMESPACES.alertCode}.${alert.code}`)}
        </span>
      </div>

      {fields.length > 0 ? (
        <dl
          style={{
            margin: 0,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
            gap: 8,
          }}
        >
          {fields.map((field) => (
            <div key={field.name} className="stack" style={{ gap: 2, minWidth: 0 }}>
              <dt style={{ fontSize: 11, color: financeColors.textMuted }}>{t(field.labelKey)}</dt>
              <dd style={{ margin: 0, fontSize: 14, fontVariantNumeric: "tabular-nums" }}>
                {alertFieldText(alertText(record, field.name), field.kind)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {href ? (
        <Link className="bhfi-focusable" href={href} style={{ fontSize: 13 }}>
          {t("common.view")}
        </Link>
      ) : null}
    </li>
  );
}

function AlertsSection({ query }: { query: Record<string, string | number | boolean> }) {
  const { t } = useLocale();
  const alerts = useFinanceAlerts(query);

  return (
    <section className="stack" style={{ gap: 12 }}>
      <div className="stack" style={{ gap: 2 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{t("finance.alerts.title")}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.alerts.sameAsCelery")}
        </p>
      </div>

      <SectionState query={alerts}>
        {(data) => {
          // Бадтарин аввал: `critical` -> `warning` -> `info`. Тартиби дохили
          // як дараҷа ҳамон тартиби сервер мемонад (`sort` устувор аст).
          const ordered = [...data.alerts].sort(
            (left, right) =>
              (ALERT_SEVERITY_ORDER[left.severity] ?? 99) -
              (ALERT_SEVERITY_ORDER[right.severity] ?? 99)
          );

          return (
            <div className="stack" style={{ gap: 12 }}>
              {/* ҲАМАИ нӯҳ код ҳамеша нишон дода мешаванд — сифр низ
                  маълумот аст ва «огоҳӣ нест» бояд аз «ҳанӯз наҳисобидем»
                  фарқ кунад. */}
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                {FINANCE_ALERT_CODES.map((code: FinanceAlertCode) => (
                  <li key={code}>
                    <FinanceStatusBadge
                      tone={data.by_code[code] > 0 ? "warning" : "muted"}
                      withDot={false}
                      label={`${t(`${FINANCE_NAMESPACES.alertCode}.${code}`)}: ${data.by_code[code] ?? 0}`}
                    />
                  </li>
                ))}
              </ul>

              {ordered.length === 0 ? (
                <FinanceEmptyState
                  title={t("finance.alerts.emptyTitle")}
                  hint={t("finance.alerts.emptyHint")}
                />
              ) : (
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
                  {ordered.map((alert, index) => (
                    <AlertCard key={`${alert.code}-${index}`} alert={alert} />
                  ))}
                </ul>
              )}
            </div>
          );
        }}
      </SectionState>
    </section>
  );
}

// =============================================================================
// Саҳифа
// =============================================================================

function DashboardContent() {
  const { t } = useLocale();
  const { filters, setFilters, clear, activeCount, query } = useAnalyticsFilters();

  return (
    <div className="stack" style={{ gap: 20 }}>
      <FinancePageHeader
        title={t("finance.analytics.title")}
        subtitle={t("finance.analytics.subtitle")}
        actions={
          <>
            <Link className="bhfi-focusable" href={financeRoutes.costs}>
              {t("finance.common.nav.costs")}
            </Link>
            <Link className="bhfi-focusable" href={financeRoutes.changeOrders}>
              {t("finance.common.nav.changeOrders")}
            </Link>
            <Link className="bhfi-focusable" href={financeRoutes.reports}>
              {t("finance.common.nav.reports")}
            </Link>
          </>
        }
      />

      <FinanceFilters activeCount={activeCount} onClear={clear}>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.analytics.dateFrom")}</span>
          <input
            type="date"
            value={filters.date_from}
            onChange={(event) => setFilters({ date_from: event.target.value })}
          />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.analytics.dateTo")}</span>
          <input
            type="date"
            value={filters.date_to}
            onChange={(event) => setFilters({ date_to: event.target.value })}
          />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.common.field.project")}</span>
          <input
            type="text"
            value={filters.project}
            onChange={(event) => setFilters({ project: event.target.value })}
          />
        </label>
      </FinanceFilters>

      <PortfolioSection query={query} />
      <AlertsSection query={query} />
    </div>
  );
}

export default function FinanceDashboardPage() {
  return (
    <FinanceGuard>
      <DashboardContent />
    </FinanceGuard>
  );
}
