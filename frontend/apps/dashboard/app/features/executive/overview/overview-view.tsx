"use client";

// Саҳифаи аввали Маркази назорат — `/executive` (§24, §25, §26, §91, §98).
//
// *** ЧОР ДАРХОСТИ ҶУДО, НА ЯК ***
// Backend қасдан чор дарвоза дорад (§95): `dashboard/` сабук аст,
// `action-required/` рӯйхати кор, `projects/` сатрҳо бо саломатӣ ва
// `portfolios/` танҳо барои филтр. Ҳар бахш ҳолати ХУДРО дорад: як бахш
// метавонад 403 гирад ва боқӣ кор кунад.

import { useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type { Locale } from "@buildhub/i18n";
import type {
  ExecutiveActionRequired,
  ExecutiveDashboard,
  ExecutivePortfolio,
  ExecutiveProjectListResponse,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_PERMISSIONS,
  ExecutiveErrorState,
  ExecutivePageHeader,
  ExecutiveSectionState,
  KPICard,
  KPIGrid,
  LastUpdatedBadge,
  decimalText,
  percentText,
  useExecutiveError,
  useExecutiveQuery,
} from "../shared";
import { ActionRequiredPanel } from "./action-required";
import { ExecutiveFiltersBar, ExecutiveSubnav } from "./chrome";
import { useExecutiveFilters } from "./filters";
import { has } from "./format";
import { HealthDistribution, ProjectHealthCard } from "./health";

/**
 * Матни як корти боло.
 *
 * Воҳид аз ХУДИ ҷавоб меояд (`{code, value, unit}`), на аз рӯйхати собит:
 * набори кортҳо ба иҷозат вобаста аст ва мизоҷ набояд онро тахмин занад.
 * `value` ҳамеша САТР аст — ҳатто шумора (`str(totals["projects"])`).
 */
function cardText(locale: Locale, unit: string, value: string): string {
  if (unit === "percent") return percentText(locale, value, 2);
  if (unit === "count") return decimalText(locale, value, 0);
  return decimalText(locale, value, 2);
}

export function ExecutiveOverviewView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useExecutiveError();
  const { filters, setFilters, params, key } = useExecutiveFilters();

  const canSeePortfolios = hasPermission(EXECUTIVE_PERMISSIONS.viewPortfolio);

  const dashboard = useExecutiveQuery<ExecutiveDashboard>(
    (signal) => withSignal(signal, () => client.executive.dashboard.summary(params)),
    { deps: [key], keepPreviousData: true }
  );

  const actions = useExecutiveQuery<ExecutiveActionRequired>(
    (signal) => withSignal(signal, () => client.executive.dashboard.actionRequired(params)),
    { deps: [key], keepPreviousData: true }
  );

  const projects = useExecutiveQuery<ExecutiveProjectListResponse>(
    (signal) => withSignal(signal, () => client.executive.projects.list(params)),
    { deps: [key], keepPreviousData: true }
  );

  const portfolios = useExecutiveQuery(
    (signal) => withSignal(signal, () => client.executive.portfolios.list()),
    { enabled: canSeePortfolios, deps: [], keepPreviousData: true }
  );

  const portfolioOptions = useMemo(
    () =>
      (portfolios.data?.results ?? []).map((row: ExecutivePortfolio) => ({
        value: row.id,
        label: `${row.code} — ${row.name}`,
      })),
    [portfolios.data]
  );

  const projectOptions = useMemo(
    () =>
      (projects.data?.projects ?? []).map((row) => ({
        value: row.project_id,
        label: `${row.project_code} — ${row.project_name}`,
      })),
    [projects.data]
  );

  const totals = dashboard.data?.totals;

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.dashboard.title")}
        subtitle={t("executive.dashboard.subtitle")}
        badges={
          <LastUpdatedBadge at={dashboard.data?.generated_at ?? null} />
        }
        meta={
          dashboard.data === null ? null : (
            <>
              <span data-testid="executive-period">
                {`${t("executive.common.field.period")}: ${t(
                  `executive.period.${dashboard.data.period.code}`
                )}`}
              </span>
              <span>
                {`${dashboard.data.period.date_from} — ${dashboard.data.period.date_to}`}
              </span>
              <span data-testid="executive-cached">
                {dashboard.data.cached
                  ? t("executive.dashboard.cachedData")
                  : t("executive.dashboard.freshData")}
              </span>
              {dashboard.data.last_refreshed === null ? null : (
                <span>
                  {`${t("executive.health.assessedAt")}: ${dashboard.data.last_refreshed}`}
                </span>
              )}
            </>
          )
        }
      />

      <ExecutiveSubnav />

      <ExecutiveFiltersBar
        filters={filters}
        onChange={setFilters}
        portfolios={portfolioOptions}
        projects={projectOptions}
      />

      {/* --- кортҳои боло (§24) --- */}
      <ExecutiveSectionState
        loading={dashboard.loading}
        error={dashboard.error}
        errorMessage={errors.message(dashboard.error)}
        requestId={errors.requestId(dashboard.error)}
        requiredPermission={errors.requiredPermission(dashboard.error)}
        forbidden={errors.isForbidden(dashboard.error)}
        onRetry={dashboard.reload}
        empty={dashboard.data !== null && dashboard.data.cards.length === 0}
        emptyTitle={t("executive.dashboard.noProjects")}
      >
        {dashboard.data === null ? null : (
          <KPIGrid footnote={t("executive.dashboard.topCards")}>
            {dashboard.data.cards.map((card) => (
              <KPICard
                key={card.code}
                label={t(`executive.card.${card.code}`)}
                value={
                  <span data-testid={`executive-card-${card.code}`}>
                    {cardText(locale, card.unit, card.value)}
                  </span>
                }
              />
            ))}
          </KPIGrid>
        )}
      </ExecutiveSectionState>

      {/* --- ҷамъбасти ба ИҶОЗАТ вобаста ---
          `has()` истифода мешавад, на `!= null`: майдони манъшуда УМУМАН нест
          ва `0,00`-и сохта набояд ба экран барояд (§107). */}
      {totals === undefined ? null : (
        <div className="bhx-kpi-grid">
          {has(totals, "current_budget") ? (
            <KPICard
              label={t("executive.field.current_budget")}
              value={
                <span data-testid="executive-total-current_budget">
                  {decimalText(locale, totals.current_budget ?? null, 2)}
                </span>
              }
            />
          ) : null}
          {has(totals, "margin_percent") ? (
            <KPICard
              label={t("executive.field.margin_percent")}
              value={
                <span data-testid="executive-total-margin_percent">
                  {percentText(locale, totals.margin_percent ?? null, 2)}
                </span>
              }
            />
          ) : null}
          {has(totals, "units_total") ? (
            <KPICard
              label={t("executive.field.units_total")}
              value={
                <span data-testid="executive-total-units_total">
                  {decimalText(locale, String(totals.units_total ?? 0), 0)}
                </span>
              }
            />
          ) : null}
          {has(totals, "receivables_overdue") ? (
            <KPICard
              label={t("executive.field.receivables_overdue")}
              value={
                <span data-testid="executive-total-receivables_overdue">
                  {decimalText(locale, totals.receivables_overdue ?? null, 2)}
                </span>
              }
            />
          ) : null}
        </div>
      )}

      {/* --- тақсими саломатӣ --- */}
      {dashboard.data === null ? null : (
        <HealthDistribution
          counts={dashboard.data.health}
          total={dashboard.data.projects}
        />
      )}

      {/* --- «талаби амал» (§26) --- */}
      <ExecutiveSectionState
        loading={actions.loading}
        error={actions.error}
        errorMessage={errors.message(actions.error)}
        requestId={errors.requestId(actions.error)}
        requiredPermission={errors.requiredPermission(actions.error)}
        forbidden={errors.isForbidden(actions.error)}
        onRetry={actions.reload}
      >
        <ActionRequiredPanel items={actions.data?.items ?? []} />
      </ExecutiveSectionState>

      {/* --- кортҳои саломатии лоиҳа (§91) --- */}
      <section className="stack" style={{ gap: 10 }} aria-labelledby="bhx-project-health">
        <div className="stack" style={{ gap: 2 }}>
          <h2 id="bhx-project-health" style={{ margin: 0, fontSize: 16 }}>
            {t("executive.dashboard.projectHealth")}
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("executive.dashboard.projectHealthHint")}
          </p>
        </div>

        <ExecutiveSectionState
          loading={projects.loading}
          error={projects.error}
          errorMessage={errors.message(projects.error)}
          requestId={errors.requestId(projects.error)}
          requiredPermission={errors.requiredPermission(projects.error)}
          forbidden={errors.isForbidden(projects.error)}
          onRetry={projects.reload}
          empty={projects.data !== null && projects.data.projects.length === 0}
          emptyTitle={t("executive.project.empty")}
          emptyHint={t("executive.project.emptyHint")}
        >
          <div className="bhx-kpi-grid">
            {(projects.data?.projects ?? []).map((row) => (
              <ProjectHealthCard key={row.project_id} row={row} />
            ))}
          </div>
        </ExecutiveSectionState>
      </section>

      {portfolios.error !== null && canSeePortfolios ? (
        <ExecutiveErrorState
          compact
          variant={errors.isForbidden(portfolios.error) ? "forbidden" : "error"}
          message={errors.message(portfolios.error)}
          requestId={errors.requestId(portfolios.error)}
        />
      ) : null}
    </div>
  );
}

/**
 * `AbortSignal` -и `useExecutiveQuery`-ро ба ваъдаи `ApiClient` мебандад.
 *
 * *** ЧАРО ИН ЁВАР ЛОЗИМ АСТ ***
 * `ApiClient` `signal` қабул НАМЕКУНАД (қарордоди пакет — ҳар домен танҳо
 * seam-и танги худро мебинад). Бе бастани дастӣ дархости КӮҲНА метавонист
 * дертар ҳал шавад ва рақами давраи гузаштаро ба корт бинависад — маҳз он
 * доме, ки `useExecutiveQuery` бо ҳисобкунаки навбат мебандад. Ин ҷо мо
 * ҳамон ҳимояро як зина болотар мебарем: пас аз `abort` натиҷа РАД мешавад.
 */
function withSignal<T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  return run().then((value) => {
    if (signal.aborted) {
      const error = new Error("aborted");
      error.name = "AbortError";
      throw error;
    }
    return value;
  });
}

export { withSignal };
