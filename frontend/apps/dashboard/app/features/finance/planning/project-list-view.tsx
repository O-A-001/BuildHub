"use client";

// `/finance/projects` — рӯйхати лоиҳаҳо бо ҷамъбасти молиявӣ.
//
// Манбаъ: `GET finance/analytics/portfolio/`. Он ҳам ҷамъи портфел
// (`totals`) ва ҳам сатри ҳар лоиҳаро бо ҳамаи ченакҳо медиҳад, ва `at_risk`
// низ ҷавоби ТАЙЁРи сервер аст (`current_budget > 0 && vac < 0`).
//
// *** ЧАРО ФИЛТР ДАР КЛИЕНТ ***
// Ин endpoint саҳифабандӣ ва ҷустуҷӯи сервериро НАДОРАД: он қасдан як ҷавоби
// пурраи КЭШШАВАНДА аст. Бинобар ин ҷустуҷӯи матнӣ ва «танҳо дар хатар» танҳо
// НАМОИШро танг мекунанд — ҳеҷ рақам аз нав ҳисоб намешавад ва ҷамъи `totals`
// ҳамон ҷамъи ПОРТФЕЛ мемонад, на ҷамъи сатрҳои филтршуда.

import Link from "next/link";
import { useState } from "react";
import type { FinanceProjectRow } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { financeRoutes } from "../constants";
import { usePortfolioAnalytics } from "../hooks";
import {
  BudgetVarianceBadge,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceFilters,
  FinanceLoadingState,
  FinanceMetric,
  FinanceMetricGrid,
  FinancePageHeader,
  FinanceTable,
  MoneyDisplay,
  checkboxStyle,
  controlStyle,
  useFinanceError,
  type FinanceColumn,
} from "../shared";

function matches(row: FinanceProjectRow, needle: string): boolean {
  if (needle === "") return true;
  const lower = needle.toLowerCase();
  return (
    row.project_name.toLowerCase().includes(lower) ||
    row.project_code.toLowerCase().includes(lower)
  );
}

export function ProjectListView() {
  const { t } = useLocale();
  const errors = useFinanceError();
  const query = usePortfolioAnalytics();

  const [search, setSearch] = useState("");
  const [onlyAtRisk, setOnlyAtRisk] = useState(false);

  const all = query.data?.projects ?? [];
  const rows = all.filter((row) => matches(row, search) && (!onlyAtRisk || row.at_risk));
  const totals = query.data?.totals ?? null;

  const columns: ReadonlyArray<FinanceColumn<FinanceProjectRow>> = [
    {
      key: "project",
      header: t("finance.common.field.project"),
      render: (row) => (
        <Link href={financeRoutes.project(row.project_id)} className="bhf-focusable">
          {row.project_name === "" ? row.project_code : row.project_name}
        </Link>
      ),
    },
    {
      key: "code",
      header: t("finance.common.field.code"),
      hideOnMobile: true,
      render: (row) => (row.project_code === "" ? "—" : row.project_code),
    },
    {
      key: "current_budget",
      header: t("finance.common.term.currentBudget"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.current_budget} currency={row.currency} />,
    },
    {
      key: "committed",
      header: t("finance.common.term.committed"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <MoneyDisplay value={row.committed} />,
    },
    {
      key: "actual",
      header: t("finance.common.term.actual"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.actual} />,
    },
    {
      key: "eac",
      header: t("finance.common.term.eac"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <MoneyDisplay value={row.eac} />,
    },
    {
      key: "vac",
      header: t("finance.common.term.vac"),
      numeric: true,
      render: (row) => (
        <BudgetVarianceBadge vac={row.vac} percent={row.variance_percent} atRisk={row.at_risk} />
      ),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={t("finance.common.projects.title")}
        subtitle={t("finance.common.projects.subtitle")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financeRoutes.projects },
          { label: t("finance.common.projects.title") },
        ]}
        meta={
          query.data === null ? null : (
            <>
              <span>{`${t("finance.common.generatedAt")}: ${query.data.generated_at.slice(0, 19).replace("T", " ")}`}</span>
              {query.data.cached ? <span>{t("finance.common.cachedResult")}</span> : null}
            </>
          )
        }
      />

      {totals === null ? null : (
        <FinanceMetricGrid footnote={t("finance.common.term.noGrandTotal")}>
          <FinanceMetric
            label={t("finance.common.term.currentBudget")}
            hint={t("finance.common.term.currentBudgetHint")}
            value={<MoneyDisplay bold value={totals.current_budget} />}
          />
          <FinanceMetric
            label={t("finance.common.term.committed")}
            hint={t("finance.common.term.committedHint")}
            value={<MoneyDisplay bold value={totals.committed} />}
          />
          <FinanceMetric
            label={t("finance.common.term.actual")}
            hint={t("finance.common.term.actualHint")}
            value={<MoneyDisplay bold value={totals.actual} />}
          />
          <FinanceMetric
            label={t("finance.common.term.eac")}
            hint={t("finance.common.term.eacHint")}
            value={<MoneyDisplay bold value={totals.eac} />}
          />
          <FinanceMetric
            label={t("finance.common.term.vac")}
            hint={t("finance.common.term.vacHint")}
            value={<MoneyDisplay bold signedTone value={totals.vac} />}
            badge={
              <span className="muted" style={{ fontSize: 11 }}>
                {`${t("finance.analytics.projectsAtRisk")}: ${totals.projects_at_risk} / ${totals.projects}`}
              </span>
            }
          />
        </FinanceMetricGrid>
      )}

      <FinanceFilters
        activeCount={(search === "" ? 0 : 1) + (onlyAtRisk ? 1 : 0)}
        onClear={() => {
          setSearch("");
          setOnlyAtRisk(false);
        }}
        toolbar={
          <FinanceField
            label={t("finance.common.search")}
            htmlFor="finance-project-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="finance-project-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                placeholder={t("finance.common.searchPlaceholder")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            )}
          </FinanceField>
        }
      >
        <FinanceField label={t("finance.common.term.atRisk")} htmlFor="finance-project-at-risk">
          {({ describedBy }) => (
            <input
              id="finance-project-at-risk"
              type="checkbox"
              style={checkboxStyle}
              aria-describedby={describedBy}
              checked={onlyAtRisk}
              onChange={(event) => setOnlyAtRisk(event.target.checked)}
            />
          )}
        </FinanceField>
      </FinanceFilters>

      {query.error !== null && query.error !== undefined ? (
        <FinanceErrorState
          message={errors.message(query.error)}
          requestId={errors.requestId(query.error)}
          requiredPermission={errors.requiredPermission(query.error)}
          onRetry={query.reload}
        />
      ) : query.loading && query.data === null ? (
        <FinanceLoadingState rows={4} />
      ) : rows.length === 0 ? (
        <FinanceEmptyState
          variant={all.length === 0 ? "empty" : "noResults"}
          title={
            all.length === 0
              ? t("finance.common.projects.emptyTitle")
              : t("finance.common.noResults")
          }
          hint={
            all.length === 0
              ? t("finance.common.projects.emptyHint")
              : t("finance.common.noResultsHint")
          }
        />
      ) : (
        <FinanceTable
          caption={t("finance.common.projects.title")}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.project_id}
        />
      )}
    </div>
  );
}
