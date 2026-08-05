"use client";

// Рӯйхати шартномаҳои таъминкунандагон — филтрҳо дар URL, ҷадвали responsive.

import Link from "next/link";
import {
  SUPPLIER_CONTRACT_STATUSES,
  type SupplierContract,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  ProcurementEmptyState,
  ProcurementErrorState,
  ProcurementField,
  ProcurementFilters,
  ProcurementGuard,
  ProcurementPageHeader,
  ProcurementPagination,
  ProcurementStatusBadge,
  ProcurementTable,
  controlStyle,
  dateText,
  decimalText,
  procurementRoutes,
  useContractList,
  useProcurementError,
  type ProcurementColumn,
} from "../../../features/procurement";

function ContractsContent() {
  const { t } = useLocale();
  const errors = useProcurementError();
  const list = useContractList();

  const columns: ReadonlyArray<ProcurementColumn<SupplierContract>> = [
    {
      key: "contract_number",
      header: t("procurement.suppliers.contracts.number"),
      render: (row) => (
        <Link href={procurementRoutes.supplierContract(row.id)} className="bhp-focusable">
          {row.contract_number}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("procurement.suppliers.field.status"),
      render: (row) => (
        <ProcurementStatusBadge
          code={row.status}
          namespace={PROCUREMENT_NAMESPACES.contractStatus}
        />
      ),
    },
    {
      key: "start_date",
      header: t("procurement.suppliers.contracts.startDate"),
      render: (row) => dateText(row.start_date),
    },
    {
      key: "end_date",
      header: t("procurement.suppliers.contracts.endDate"),
      hideOnMobile: true,
      render: (row) => dateText(row.end_date, t("procurement.common.notSet")),
    },
    {
      key: "limit_amount",
      header: t("procurement.suppliers.contracts.limitAmount"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => decimalText(row.limit_amount, t("procurement.common.notSet")),
    },
    {
      key: "currency",
      header: t("procurement.common.currency"),
      hideOnMobile: true,
      render: (row) => row.currency,
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.suppliers.contracts.title")}
        subtitle={t("procurement.suppliers.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.suppliers.contracts.title") },
        ]}
      />

      <ProcurementFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <ProcurementField
            label={t("procurement.common.search")}
            htmlFor="contract-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="contract-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                placeholder={t("procurement.common.searchPlaceholder")}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </ProcurementField>
        }
      >
        <ProcurementField
          label={t("procurement.suppliers.field.status")}
          htmlFor="contract-status"
        >
          {({ describedBy, invalid }) => (
            <select
              id="contract-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("procurement.common.all")}</option>
              {SUPPLIER_CONTRACT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${PROCUREMENT_NAMESPACES.contractStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ProcurementField>
      </ProcurementFilters>

      {list.error !== null && list.error !== undefined ? (
        <ProcurementErrorState
          variant={errors.isBusinessRule(list.error) ? "businessRule" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <ProcurementEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={
            list.hasActiveFilters
              ? t("procurement.common.noResults")
              : t("procurement.suppliers.contracts.empty")
          }
        />
      ) : (
        <ProcurementTable
          caption={t("procurement.suppliers.contracts.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <ProcurementPagination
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

export default function ProcurementContractsPage() {
  return (
    <ProcurementGuard>
      <ContractsContent />
    </ProcurementGuard>
  );
}
