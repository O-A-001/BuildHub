"use client";

// Рӯйхати таъминкунандагон — ҷадвали responsive, филтрҳо дар URL.
// Ҳолатҳо: скелет, холӣ, «натиҷа нест», хато (request_id + такрор), дастрасӣ.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  SUPPLIER_RISK_STATUSES,
  SUPPLIER_STATUSES,
  type Supplier,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  PROCUREMENT_PERMISSIONS,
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
  decimalText,
  procurementColors,
  procurementRoutes,
  useProcurementError,
  useSupplierList,
  type ProcurementColumn,
} from "../../../features/procurement";

function SuppliersContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useProcurementError();
  const list = useSupplierList();

  const canCreate = hasPermission(PROCUREMENT_PERMISSIONS.manage);

  const columns: ReadonlyArray<ProcurementColumn<Supplier>> = [
    {
      key: "supplier_code",
      header: t("procurement.suppliers.field.supplierCode"),
      render: (row) => (
        <Link href={procurementRoutes.supplier(row.id)} className="bhp-focusable">
          {row.supplier_code === "" ? row.id.slice(0, 8) : row.supplier_code}
        </Link>
      ),
    },
    {
      key: "legal_name",
      header: t("procurement.suppliers.field.legalName"),
      render: (row) => (row.display_name === "" ? row.legal_name : row.display_name),
    },
    {
      key: "status",
      header: t("procurement.suppliers.field.status"),
      render: (row) => (
        <ProcurementStatusBadge
          code={row.status}
          namespace={PROCUREMENT_NAMESPACES.supplierStatus}
        />
      ),
    },
    {
      key: "risk_status",
      header: t("procurement.suppliers.field.riskStatus"),
      hideOnMobile: true,
      render: (row) => (
        <ProcurementStatusBadge
          code={row.risk_status}
          namespace={PROCUREMENT_NAMESPACES.riskStatus}
        />
      ),
    },
    {
      key: "rating",
      header: t("procurement.suppliers.field.rating"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => decimalText(row.rating, t("procurement.common.notSet")),
    },
    {
      key: "currency",
      header: t("procurement.suppliers.field.currency"),
      hideOnMobile: true,
      render: (row) => row.currency,
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.suppliers.title")}
        subtitle={t("procurement.suppliers.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.suppliers.title") },
        ]}
        actions={
          canCreate ? (
            <Link
              href={procurementRoutes.supplierNew}
              className="bhp-focusable"
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                background: procurementColors.accent,
                color: "#fff",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              {t("procurement.suppliers.createTitle")}
            </Link>
          ) : null
        }
      />

      <ProcurementFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <ProcurementField
            label={t("procurement.common.search")}
            htmlFor="supplier-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="supplier-search"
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
          htmlFor="supplier-status"
        >
          {({ describedBy, invalid }) => (
            <select
              id="supplier-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("procurement.common.all")}</option>
              {SUPPLIER_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${PROCUREMENT_NAMESPACES.supplierStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ProcurementField>

        <ProcurementField
          label={t("procurement.suppliers.field.riskStatus")}
          htmlFor="supplier-risk"
        >
          {({ describedBy, invalid }) => (
            <select
              id="supplier-risk"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.risk_status}
              onChange={(event) => list.setFilters({ risk_status: event.target.value })}
            >
              <option value="">{t("procurement.common.all")}</option>
              {SUPPLIER_RISK_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${PROCUREMENT_NAMESPACES.riskStatus}.${code}`)}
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
              : t("procurement.suppliers.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("procurement.common.noResultsHint")
              : t("procurement.suppliers.emptyHint")
          }
        />
      ) : (
        <ProcurementTable
          caption={t("procurement.suppliers.title")}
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

export default function ProcurementSuppliersPage() {
  return (
    <ProcurementGuard>
      <SuppliersContent />
    </ProcurementGuard>
  );
}
