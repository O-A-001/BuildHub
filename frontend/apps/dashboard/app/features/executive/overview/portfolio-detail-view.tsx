"use client";

// `/executive/portfolio/{id}` — таркиби портфел ва KPI-и он (Phase 10.2/10.4).
//
// Илова/хориҷи лоиҳа ТАНҲО бо `executive.manage_portfolio`. Рӯйхати лоиҳаҳо
// барои интихоб аз ҳамон `projects/` -и Марказ меояд — яъне корбар танҳо
// лоиҳаҳои ДАСТРАСи худро мебинад ва илова карда метавонад.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type {
  ExecutiveKPIValueList,
  ExecutivePortfolio,
  ExecutiveProjectListResponse,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_PERMISSIONS,
  ExecutiveErrorState,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveTable,
  controlStyle,
  countText,
  panelStyle,
  useExecutiveError,
  useExecutiveMutation,
  useExecutiveQuery,
} from "../shared";
import { ExecutiveSubnav } from "./chrome";
import { useExecutiveFilters } from "./filters";
import { kpiValueText } from "./format";
import { executiveRoutes } from "./routes";
import { withSignal } from "./overview-view";

export function ExecutivePortfolioDetailView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useExecutiveError();
  const { params, key } = useExecutiveFilters();

  const routeParams = useParams();
  const raw = routeParams.portfolioId;
  const portfolioId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const canManage = hasPermission(EXECUTIVE_PERMISSIONS.managePortfolio);
  const [projectToAdd, setProjectToAdd] = useState("");

  const portfolio = useExecutiveQuery<ExecutivePortfolio>(
    (signal) => withSignal(signal, () => client.executive.portfolios.retrieve(portfolioId)),
    { enabled: portfolioId !== "", deps: [portfolioId] }
  );

  const projects = useExecutiveQuery<ExecutiveProjectListResponse>(
    (signal) => withSignal(signal, () => client.executive.projects.list()),
    { deps: [], keepPreviousData: true }
  );

  const kpis = useExecutiveQuery<ExecutiveKPIValueList>(
    (signal) =>
      withSignal(signal, () => client.executive.kpis.portfolioValues(portfolioId, params)),
    { enabled: portfolioId !== "", deps: [portfolioId, key], keepPreviousData: true }
  );

  const addProject = useExecutiveMutation(
    (project: string) => client.executive.portfolios.addProject(portfolioId, { project }),
    {
      onSuccess: () => {
        setProjectToAdd("");
        portfolio.reload();
      },
    }
  );

  const removeProject = useExecutiveMutation(
    (project: string) => client.executive.portfolios.removeProject(portfolioId, project),
    { onSuccess: () => portfolio.reload() }
  );

  const memberIds = useMemo(
    () => new Set(portfolio.data?.project_ids ?? []),
    [portfolio.data]
  );

  const rows = useMemo(
    () => (projects.data?.projects ?? []).filter((row) => memberIds.has(row.project_id)),
    [memberIds, projects.data]
  );

  const candidates = useMemo(
    () => (projects.data?.projects ?? []).filter((row) => !memberIds.has(row.project_id)),
    [memberIds, projects.data]
  );

  if (errors.isNotFound(portfolio.error)) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ExecutivePageHeader
          title={t("executive.portfolio.detailTitle")}
          backHref={executiveRoutes.portfolio}
          backLabel={t("executive.portfolio.backToList")}
        />
        <ExecutiveErrorState
          variant="notFound"
          title={t("executive.portfolio.notFound")}
          requestId={errors.requestId(portfolio.error)}
        />
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={
          portfolio.data === null
            ? t("executive.portfolio.detailTitle")
            : `${portfolio.data.code} — ${portfolio.data.name}`
        }
        subtitle={portfolio.data?.description}
        backHref={executiveRoutes.portfolio}
        backLabel={t("executive.portfolio.backToList")}
        meta={
          portfolio.data === null ? null : (
            <span>
              {`${t("executive.portfolio.projectCount")}: ${countText(
                locale,
                portfolio.data.project_count
              )}`}
            </span>
          )
        }
      />

      <ExecutiveSubnav />

      <ExecutiveSectionState
        loading={portfolio.loading}
        error={portfolio.error}
        errorMessage={errors.message(portfolio.error)}
        requestId={errors.requestId(portfolio.error)}
        requiredPermission={errors.requiredPermission(portfolio.error)}
        forbidden={errors.isForbidden(portfolio.error)}
        onRetry={portfolio.reload}
      >
        <section className="stack" style={{ ...panelStyle, gap: 12 }}>
          <h2 style={{ margin: 0 }}>{t("executive.portfolio.projects")}</h2>

          {canManage ? (
            <form
              className="row"
              style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}
              onSubmit={(event) => {
                event.preventDefault();
                if (projectToAdd !== "") void addProject.mutate(projectToAdd);
              }}
            >
              <label className="stack" style={{ gap: 4, minWidth: 240 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>
                  {t("executive.portfolio.selectProject")}
                </span>
                <select
                  value={projectToAdd}
                  onChange={(event) => setProjectToAdd(event.target.value)}
                  style={controlStyle(false)}
                >
                  <option value="">{t("executive.dashboard.allProjects")}</option>
                  {candidates.map((row) => (
                    <option key={row.project_id} value={row.project_id}>
                      {`${row.project_code} — ${row.project_name}`}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className="bh-btn"
                data-variant="primary"
                disabled={addProject.loading || projectToAdd === ""}
              >
                {t("executive.portfolio.addProject")}
              </button>
              <span className="muted" style={{ fontSize: 12 }}>
                {t("executive.portfolio.addProjectHint")}
              </span>
            </form>
          ) : null}

          <ExecutiveTable
            caption={t("executive.portfolio.projects")}
            columns={[
              {
                key: "project",
                header: t("executive.project.name"),
                render: (row) => (
                  <Link
                    href={executiveRoutes.project(row.project_id)}
                    className="bhx-focusable"
                  >
                    {`${row.project_code} — ${row.project_name}`}
                  </Link>
                ),
              },
              {
                key: "actions",
                header: t("executive.portfolio.removeProject"),
                render: (row) =>
                  canManage ? (
                    <button
                      type="button"
                      className="bhx-focusable"
                      disabled={removeProject.loading}
                      onClick={() => void removeProject.mutate(row.project_id)}
                    >
                      {t("executive.portfolio.removeProject")}
                    </button>
                  ) : null,
              },
            ]}
            rows={rows}
            rowKey={(row) => row.project_id}
            loading={projects.loading}
          />
        </section>
      </ExecutiveSectionState>

      <section className="stack" style={{ gap: 10 }}>
        <h2 style={{ margin: 0 }}>{t("executive.portfolio.kpis")}</h2>
        <ExecutiveSectionState
          loading={kpis.loading}
          error={kpis.error}
          errorMessage={errors.message(kpis.error)}
          requestId={errors.requestId(kpis.error)}
          requiredPermission={errors.requiredPermission(kpis.error)}
          forbidden={errors.isForbidden(kpis.error)}
          onRetry={kpis.reload}
          empty={kpis.data !== null && kpis.data.kpis.length === 0}
        >
          <ExecutiveTable
            caption={t("executive.portfolio.kpis")}
            columns={[
              {
                key: "name",
                header: t("executive.targets.field.metric"),
                render: (row) => t(row.name_key),
              },
              {
                key: "value",
                header: t("executive.targets.field.actualValue"),
                numeric: true,
                render: (row) => kpiValueText(locale, row),
              },
            ]}
            rows={kpis.data?.kpis ?? []}
            rowKey={(row) => row.code}
            loading={kpis.loading}
          />
        </ExecutiveSectionState>
      </section>
    </div>
  );
}
