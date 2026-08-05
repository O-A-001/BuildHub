"use client";

// Рӯйхати RFQ (дархостҳои нархнома).

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { RFQ_STATUSES, type Rfq } from "@buildhub/types/src/procurement";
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
  dateText,
  procurementColors,
  procurementRoutes,
  shortId,
  useProcurementError,
  useRfqList,
  type ProcurementColumn,
} from "../../../features/procurement";

function RfqsContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useProcurementError();
  const list = useRfqList();

  const canCreate = hasPermission(PROCUREMENT_PERMISSIONS.manage);

  const columns: ReadonlyArray<ProcurementColumn<Rfq>> = [
    {
      key: "number",
      header: t("procurement.rfq.field.number"),
      render: (row) => (
        <Link href={procurementRoutes.rfq(row.id)} className="bhp-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("procurement.rfq.field.status"),
      render: (row) => (
        <ProcurementStatusBadge code={row.status} namespace={PROCUREMENT_NAMESPACES.rfqStatus} />
      ),
    },
    {
      key: "issue_date",
      header: t("procurement.rfq.field.issueDate"),
      hideOnMobile: true,
      render: (row) => dateText(row.issue_date, t("procurement.common.notSet")),
    },
    {
      key: "response_deadline",
      header: t("procurement.rfq.field.responseDeadline"),
      render: (row) => dateText(row.response_deadline, t("procurement.common.notSet")),
    },
    {
      key: "lines",
      header: t("procurement.common.lines"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => String(row.lines.length),
    },
    {
      key: "suppliers",
      header: t("procurement.rfq.field.suppliers"),
      numeric: true,
      render: (row) => String(row.suppliers.length),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.rfq.title")}
        subtitle={t("procurement.rfq.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.rfq.title") },
        ]}
        actions={
          canCreate ? (
            <Link
              href={procurementRoutes.rfqNew}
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
              {t("procurement.rfq.createTitle")}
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
            htmlFor="rfq-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="rfq-search"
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
        <ProcurementField label={t("procurement.rfq.field.status")} htmlFor="rfq-status">
          {({ describedBy, invalid }) => (
            <select
              id="rfq-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("procurement.common.all")}</option>
              {RFQ_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${PROCUREMENT_NAMESPACES.rfqStatus}.${code}`)}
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
              : t("procurement.rfq.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("procurement.common.noResultsHint")
              : t("procurement.rfq.emptyHint")
          }
        />
      ) : (
        <ProcurementTable
          caption={t("procurement.rfq.title")}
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

export default function ProcurementRfqsPage() {
  return (
    <ProcurementGuard>
      <RfqsContent />
    </ProcurementGuard>
  );
}
