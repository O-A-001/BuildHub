"use client";

// `/finance/change-orders` — рӯйхати фармоишҳои тағйирот (Phase 7.8).
//
// `cost_impact` ҷамъи сатрҳост ва СЕРВЕР онро ҳисоб мекунад; он метавонад
// МАНФӢ бошад (камкунии ҳаҷм). `is_applied` ягона ҷавоби дурусти «оё пул
// аллакай ҳисоб шудааст» мебошад — `status === "implemented"` худ ба худ
// кофӣ нест ва саҳифа онро аз нав ҳисоб намекунад.

import Link from "next/link";
import { useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import { CHANGE_ORDER_STATUSES, CHANGE_TYPES } from "@buildhub/types/src/finance";
import type { ChangeOrder } from "@buildhub/types/src/finance";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  FINANCE_PERMISSIONS,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceFilters,
  FinanceGuard,
  FinancePageHeader,
  FinancePagination,
  FinanceStatusBadge,
  FinanceTable,
  dateText,
  decimalText,
  financeColors,
  financeRoutes,
  isNegativeDecimal,
  panelStyle,
  useChangeOrderList,
  useFinanceError,
  type FinanceColumn,
} from "../../../features/finance/insights";

function ChangeOrderListContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useFinanceError();
  const list = useChangeOrderList();

  const columns: ReadonlyArray<FinanceColumn<ChangeOrder>> = useMemo(
    () => [
      {
        key: "number",
        header: t("finance.common.field.number"),
        render: (row) => (
          <Link className="bhfi-focusable" href={financeRoutes.changeOrder(row.id)}>
            {row.number}
          </Link>
        ),
      },
      {
        key: "title",
        header: t("finance.common.field.title"),
        render: (row) => row.title,
      },
      {
        key: "change_type",
        header: t("finance.changeOrders.changeType"),
        hideOnMobile: true,
        render: (row) => t(`${FINANCE_NAMESPACES.changeType}.${row.change_type}`),
      },
      {
        key: "cost_impact",
        header: t("finance.changeOrders.costImpact"),
        numeric: true,
        // Манфӣ = камкунии ҳаҷм; ин ХАТО нест, бинобар ин ранги хатар не.
        render: (row) => (
          <span
            style={{
              color: isNegativeDecimal(row.cost_impact)
                ? financeColors.positive
                : financeColors.text,
            }}
          >
            {`${decimalText(row.cost_impact)} ${row.currency}`}
          </span>
        ),
      },
      {
        key: "schedule",
        header: t("finance.changeOrders.scheduleImpact"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => String(row.schedule_impact_days),
      },
      {
        key: "effective_date",
        header: t("finance.changeOrders.effectiveDate"),
        hideOnMobile: true,
        render: (row) => dateText(row.effective_date),
      },
      {
        key: "status",
        header: t("finance.common.field.status"),
        render: (row) => (
          <FinanceStatusBadge
            code={row.status}
            namespace={FINANCE_NAMESPACES.changeOrderStatus}
          />
        ),
      },
      {
        key: "applied",
        header: t("finance.changeOrders.isApplied"),
        render: (row) =>
          row.is_applied ? (
            <FinanceStatusBadge
              tone="success"
              withDot={false}
              label={t("common.yes")}
              title={t("finance.changeOrders.applyHint")}
            />
          ) : (
            <span style={{ color: financeColors.textMuted }}>{t("common.no")}</span>
          ),
      },
    ],
    [t]
  );

  return (
    <div className="stack" style={{ gap: 20 }}>
      <FinancePageHeader
        title={t("finance.changeOrders.title")}
        subtitle={t("finance.changeOrders.subtitle")}
        backHref={financeRoutes.home}
        backLabel={t("finance.common.moduleName")}
        actions={
          hasPermission(FINANCE_PERMISSIONS.manageChangeOrder) ? (
            <Link className="bhfi-focusable" href={financeRoutes.changeOrderNew}>
              {t("finance.changeOrders.createTitle")}
            </Link>
          ) : null
        }
      />

      <FinanceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <label className="stack" style={{ gap: 4, minWidth: 240 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t("common.search")}</span>
            <input
              type="search"
              value={list.filters.search}
              onChange={(event) => list.setFilters({ search: event.target.value })}
            />
          </label>
        }
      >
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.common.field.status")}</span>
          <select
            value={list.filters.status}
            onChange={(event) => list.setFilters({ status: event.target.value })}
          >
            <option value="">{t("common.all")}</option>
            {CHANGE_ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`${FINANCE_NAMESPACES.changeOrderStatus}.${status}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {t("finance.changeOrders.changeType")}
          </span>
          <select
            value={list.filters.change_type}
            onChange={(event) => list.setFilters({ change_type: event.target.value })}
          >
            <option value="">{t("common.all")}</option>
            {CHANGE_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`${FINANCE_NAMESPACES.changeType}.${type}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.common.field.project")}</span>
          <input
            type="text"
            value={list.filters.project}
            onChange={(event) => list.setFilters({ project: event.target.value })}
          />
        </label>
      </FinanceFilters>

      {list.error !== null && list.error !== undefined ? (
        <FinanceErrorState
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : list.items.length === 0 && !list.loading ? (
        <FinanceEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={t("finance.changeOrders.emptyTitle")}
          hint={t("finance.changeOrders.emptyHint")}
        />
      ) : (
        <div style={panelStyle}>
          <FinanceTable
            caption={t("finance.changeOrders.title")}
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            loading={list.loading}
          />
          <FinancePagination
            page={list.page}
            pageCount={list.pageCount}
            count={list.count}
            pageSize={list.pageSize}
            onPage={list.setPage}
            disabled={list.loading}
          />
        </div>
      )}
    </div>
  );
}

export default function FinanceChangeOrdersPage() {
  return (
    <FinanceGuard>
      <ChangeOrderListContent />
    </FinanceGuard>
  );
}
