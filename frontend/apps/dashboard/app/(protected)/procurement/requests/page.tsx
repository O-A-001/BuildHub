"use client";

// Рӯйхати дархостҳои харид. Ҷамъи тахминӣ (`total_estimated`) ҳамеша аз
// сервер аст — ин ҷо ҳеҷ ҷамъ ҳисоб намешавад.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  PURCHASE_REQUEST_STATUSES,
  REQUIREMENT_PRIORITIES,
  type PurchaseRequest,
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
  dateText,
  procurementColors,
  procurementRoutes,
  shortId,
  useProcurementError,
  useRequestList,
  type ProcurementColumn,
} from "../../../features/procurement";

function RequestsContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useProcurementError();
  const list = useRequestList();

  const canCreate = hasPermission(PROCUREMENT_PERMISSIONS.request);

  const columns: ReadonlyArray<ProcurementColumn<PurchaseRequest>> = [
    {
      key: "number",
      header: t("procurement.requests.field.number"),
      render: (row) => (
        <Link href={procurementRoutes.request(row.id)} className="bhp-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("procurement.requests.field.status"),
      render: (row) => (
        <ProcurementStatusBadge
          code={row.status}
          namespace={PROCUREMENT_NAMESPACES.requestStatus}
        />
      ),
    },
    {
      key: "priority",
      header: t("procurement.requests.field.priority"),
      hideOnMobile: true,
      render: (row) => (
        <ProcurementStatusBadge
          code={row.priority}
          namespace={PROCUREMENT_NAMESPACES.priority}
        />
      ),
    },
    {
      key: "required_date",
      header: t("procurement.requests.field.requiredDate"),
      render: (row) => dateText(row.required_date),
    },
    {
      key: "lines",
      header: t("procurement.common.lines"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => String(row.lines.length),
    },
    {
      key: "total_estimated",
      header: t("procurement.requests.field.totalEstimated"),
      numeric: true,
      render: (row) => row.total_estimated,
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.requests.title")}
        subtitle={t("procurement.requests.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.requests.title") },
        ]}
        actions={
          canCreate ? (
            <Link
              href={procurementRoutes.requestNew}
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
              {t("procurement.requests.createTitle")}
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
            htmlFor="request-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="request-search"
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
          label={t("procurement.requests.field.status")}
          htmlFor="request-status"
        >
          {({ describedBy, invalid }) => (
            <select
              id="request-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("procurement.common.all")}</option>
              {PURCHASE_REQUEST_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${PROCUREMENT_NAMESPACES.requestStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ProcurementField>

        <ProcurementField
          label={t("procurement.requests.field.priority")}
          htmlFor="request-priority"
        >
          {({ describedBy, invalid }) => (
            <select
              id="request-priority"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.priority}
              onChange={(event) => list.setFilters({ priority: event.target.value })}
            >
              <option value="">{t("procurement.common.all")}</option>
              {REQUIREMENT_PRIORITIES.map((code) => (
                <option key={code} value={code}>
                  {t(`${PROCUREMENT_NAMESPACES.priority}.${code}`)}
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
              : t("procurement.requests.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("procurement.common.noResultsHint")
              : t("procurement.requests.emptyHint")
          }
        />
      ) : (
        <ProcurementTable
          caption={t("procurement.requests.title")}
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

export default function ProcurementRequestsPage() {
  return (
    <ProcurementGuard>
      <RequestsContent />
    </ProcurementGuard>
  );
}
