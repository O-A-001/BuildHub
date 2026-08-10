"use client";

// Рӯйхати смета/BOQ — ЯК компонент барои ДУ роҳ.
//
// `/finance/estimates` ва `/finance/boq` як меъморӣ доранд ва фарқи онҳо танҳо
// `kind` аст (`services_estimate`: як модел, ду мақсад). Такрори саҳифа ду
// ҷадвали каме гуногунро ба вуҷуд меовард, ки бо мурури вақт аз ҳам дур
// мешуданд.

import Link from "next/link";
import { ESTIMATE_STATUSES, type Estimate, type EstimateKind } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  financeRoutes,
  documentLabel,
} from "../constants";
import { useEstimateList, usePortfolioAnalytics } from "../hooks";
import {
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceFilters,
  FinancePageHeader,
  FinancePagination,
  FinanceStatusBadge,
  FinanceTable,
  MoneyDisplay,
  controlStyle,
  useFinanceError,
  type FinanceColumn,
} from "../shared";

export interface EstimateListViewProps {
  kind: EstimateKind;
}

export function EstimateListView({ kind }: EstimateListViewProps) {
  const { t } = useLocale();
  const errors = useFinanceError();
  const list = useEstimateList(kind);

  // Номи лоиҳа аз ҳамон ҷое меояд, ки рақамҳои молиявӣ: `analytics/portfolio/`.
  // Реестри лоиҳаҳо ин ҷо лозим нест — мо танҳо лоиҳаҳои МОЛИЯВӢ мебинем.
  const portfolio = usePortfolioAnalytics();
  const projectNames = new Map(
    (portfolio.data?.projects ?? []).map((row) => [row.project_id, row.project_name])
  );

  const isBoq = kind === "boq";
  const title = isBoq ? t("finance.estimates.boqTitle") : t("finance.estimates.title");
  const subtitle = isBoq ? t("finance.estimates.boqSubtitle") : t("finance.estimates.subtitle");
  const detailRoute = isBoq ? financeRoutes.boqDocument : financeRoutes.estimate;

  const columns: ReadonlyArray<FinanceColumn<Estimate>> = [
    {
      key: "number",
      header: t("finance.common.field.number"),
      render: (row) => (
        <Link href={detailRoute(row.id)} className="bhf-focusable">
          {documentLabel(row.number, row.id)}
        </Link>
      ),
    },
    { key: "name", header: t("finance.common.field.name"), render: (row) => row.name },
    {
      key: "project",
      header: t("finance.common.field.project"),
      hideOnMobile: true,
      render: (row) => projectNames.get(row.project) ?? "—",
    },
    {
      key: "version",
      header: t("finance.common.field.version"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => String(row.version),
    },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.estimateStatus} />
      ),
    },
    {
      key: "total",
      header: t("finance.estimates.total"),
      numeric: true,
      render: (row) => <MoneyDisplay value={row.total} currency={row.currency} />,
    },
  ];

  const emptyTitle = isBoq
    ? t("finance.estimates.boqEmptyTitle")
    : t("finance.estimates.emptyTitle");

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={title}
        subtitle={subtitle}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financeRoutes.projects },
          { label: title },
        ]}
      />

      <FinanceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <FinanceField
            label={t("finance.common.search")}
            htmlFor="estimate-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="estimate-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                placeholder={t("finance.common.searchPlaceholder")}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </FinanceField>
        }
      >
        <FinanceField label={t("finance.common.field.status")} htmlFor="estimate-status">
          {({ describedBy, invalid }) => (
            <select
              id="estimate-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {ESTIMATE_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.estimateStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.project")} htmlFor="estimate-project">
          {({ describedBy, invalid }) => (
            <select
              id="estimate-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {(portfolio.data?.projects ?? []).map((row) => (
                <option key={row.project_id} value={row.project_id}>
                  {row.project_name}
                </option>
              ))}
            </select>
          )}
        </FinanceField>
      </FinanceFilters>

      {list.error !== null && list.error !== undefined ? (
        <FinanceErrorState
          variant={errors.isBusinessRule(list.error) ? "businessRule" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <FinanceEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={list.hasActiveFilters ? t("finance.common.noResults") : emptyTitle}
          hint={
            list.hasActiveFilters
              ? t("finance.common.noResultsHint")
              : t("finance.estimates.emptyHint")
          }
        />
      ) : (
        <FinanceTable
          caption={title}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <FinancePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />
    </div>
  );
}
