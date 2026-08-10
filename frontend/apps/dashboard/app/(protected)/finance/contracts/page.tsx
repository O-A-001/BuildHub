"use client";

// Реестри шартномаҳои ЛОИҲА (Phase 7.4).
//
// Ин шартномаи МОЛИЯВИИ лоиҳа аст, на шартномаи чорчӯбавии таъминот
// (`/procurement/supplier-contracts`) — маблағаш ба буҷети лоиҳа зада мешавад
// ва тасдиқаш ӯҳдадорӣ месозад. Сарлавҳа маҳз ҳаминро мегӯяд, то корбар ду
// реестрро омехта накунад.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  CONTRACT_TYPES,
  PROJECT_CONTRACT_STATUSES,
  type ProjectContract,
} from "@buildhub/types/src/finance";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  FINANCE_PERMISSIONS,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceFilters,
  FinanceGuard,
  FinancePageHeader,
  FinancePagination,
  FinanceStatusBadge,
  FinanceTable,
  controlStyle,
  counterpartyText,
  dateText,
  financePayablesRoutes,
  isForbiddenError,
  moneyText,
  shortId,
  useContractList,
  useFinanceError,
  type FinanceColumn,
} from "../../../features/finance/payables";

function ContractsContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useFinanceError();
  const list = useContractList();

  const canManage = hasPermission(FINANCE_PERMISSIONS.manageContract);

  const columns: ReadonlyArray<FinanceColumn<ProjectContract>> = [
    {
      key: "number",
      header: t("finance.contracts.internalNumber"),
      render: (row) => (
        <Link href={financePayablesRoutes.contract(row.id)} className="bhf-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "title",
      header: t("finance.common.field.title"),
      render: (row) => row.title,
    },
    {
      key: "counterparty",
      header: t("finance.common.field.counterparty"),
      render: (row) => counterpartyText(row.counterparty_label, t("finance.common.notSet")),
    },
    {
      key: "contract_type",
      header: t("finance.contracts.contractType"),
      hideOnMobile: true,
      render: (row) => t(`${FINANCE_NAMESPACES.contractType}.${row.contract_type}`),
    },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.contractStatus} />
      ),
    },
    {
      key: "start_date",
      header: t("finance.contracts.startDate"),
      hideOnMobile: true,
      render: (row) => dateText(row.start_date),
    },
    {
      key: "current_value",
      header: t("finance.contracts.currentValue"),
      numeric: true,
      render: (row) => `${moneyText(row.current_value)} ${row.currency}`,
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={t("finance.contracts.title")}
        subtitle={t("finance.contracts.subtitle")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financePayablesRoutes.home },
          { label: t("finance.contracts.title") },
        ]}
        actions={
          canManage ? (
            <Link href={financePayablesRoutes.contractNew} className="bhf-focusable">
              {t("finance.contracts.createTitle")}
            </Link>
          ) : null
        }
      />

      <FinanceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <FinanceField
            label={t("finance.common.search")}
            htmlFor="contract-search"
            style={{ minWidth: 240 }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </FinanceField>
        }
      >
        <FinanceField label={t("finance.common.field.status")} htmlFor="contract-status">
          {({ describedBy, invalid }) => (
            <select
              id="contract-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {PROJECT_CONTRACT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.contractStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.contracts.contractType")} htmlFor="contract-type">
          {({ describedBy, invalid }) => (
            <select
              id="contract-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.contract_type}
              onChange={(event) => list.setFilters({ contract_type: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {CONTRACT_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.contractType}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.currency")} htmlFor="contract-currency">
          {({ describedBy, invalid }) => (
            <input
              id="contract-currency"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.currency}
              onChange={(event) => list.setFilters({ currency: event.target.value })}
            />
          )}
        </FinanceField>
      </FinanceFilters>

      {list.error !== null && list.items.length === 0 ? (
        <FinanceErrorState
          variant={isForbiddenError(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={isForbiddenError(list.error) ? undefined : list.reload}
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <FinanceEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={list.hasActiveFilters ? undefined : t("finance.contracts.emptyTitle")}
          hint={list.hasActiveFilters ? undefined : t("finance.contracts.emptyHint")}
        />
      ) : (
        <FinanceTable
          caption={t("finance.contracts.title")}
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

export default function FinanceContractsPage() {
  return (
    <FinanceGuard>
      <ContractsContent />
    </FinanceGuard>
  );
}
