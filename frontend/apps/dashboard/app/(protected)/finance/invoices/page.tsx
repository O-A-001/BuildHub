"use client";

// Реестри ҳисобномаҳои таъминкунанда (Phase 7.5).
//
// Ду сутуни калидӣ: ҲОЛАТИ ҲУҶҶАТ ва ҲОЛАТИ МУТОБИҚАТ. Онҳо мустақиланд —
// ҳисобномаи тасдиқшуда метавонад `variance` дошта бошад, ва маҳз ҳамин ҷуфт
// ба муҳосиб мегӯяд, ки кадом ҳуҷҷат диққати инсонро мехоҳад.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  INVOICE_MATCH_STATUSES,
  INVOICE_STATUSES,
  type VendorInvoice,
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
  useFinanceError,
  useInvoiceList,
  type FinanceColumn,
} from "../../../features/finance/payables";

function InvoicesContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useFinanceError();
  const list = useInvoiceList();

  const canManage = hasPermission(FINANCE_PERMISSIONS.manageInvoice);

  const columns: ReadonlyArray<FinanceColumn<VendorInvoice>> = [
    {
      key: "number",
      header: t("finance.invoices.internalNumber"),
      render: (row) => (
        <Link href={financePayablesRoutes.invoice(row.id)} className="bhf-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "invoice_number",
      header: t("finance.invoices.invoiceNumber"),
      render: (row) => row.invoice_number,
    },
    {
      key: "counterparty",
      header: t("finance.common.field.counterparty"),
      render: (row) => counterpartyText(row.counterparty_label, t("finance.common.notSet")),
    },
    {
      key: "invoice_date",
      header: t("finance.invoices.invoiceDate"),
      hideOnMobile: true,
      render: (row) => dateText(row.invoice_date),
    },
    {
      key: "due_date",
      header: t("finance.invoices.dueDate"),
      hideOnMobile: true,
      render: (row) => dateText(row.due_date, t("finance.common.notSet")),
    },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.invoiceStatus} />
      ),
    },
    {
      key: "match_status",
      header: t("finance.invoices.matchTitle"),
      render: (row) => (
        <FinanceStatusBadge
          code={row.match_status}
          namespace={FINANCE_NAMESPACES.matchStatus}
          suffix={
            row.match_flags.length === 0 ? null : (
              <span aria-hidden="true">{` · ${row.match_flags.length}`}</span>
            )
          }
        />
      ),
    },
    {
      key: "total_amount",
      header: t("finance.invoices.totalAmount"),
      numeric: true,
      render: (row) => `${moneyText(row.total_amount)} ${row.currency}`,
    },
    {
      key: "outstanding_amount",
      header: t("finance.common.term.outstanding"),
      numeric: true,
      render: (row) => moneyText(row.outstanding_amount),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={t("finance.invoices.title")}
        subtitle={t("finance.invoices.subtitle")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financePayablesRoutes.home },
          { label: t("finance.invoices.title") },
        ]}
        actions={
          canManage ? (
            <Link href={financePayablesRoutes.invoiceNew} className="bhf-focusable">
              {t("finance.invoices.createTitle")}
            </Link>
          ) : null
        }
        meta={<span>{t("finance.common.term.outstandingHint")}</span>}
      />

      <FinanceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <FinanceField
            label={t("finance.common.search")}
            htmlFor="invoice-search"
            style={{ minWidth: 240 }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="invoice-search"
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
        <FinanceField label={t("finance.common.field.status")} htmlFor="invoice-status">
          {({ describedBy, invalid }) => (
            <select
              id="invoice-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {INVOICE_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.invoiceStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.invoices.matchTitle")} htmlFor="invoice-match-status">
          {({ describedBy, invalid }) => (
            <select
              id="invoice-match-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.match_status}
              onChange={(event) => list.setFilters({ match_status: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {INVOICE_MATCH_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.matchStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.supplier")} htmlFor="invoice-supplier">
          {({ describedBy, invalid }) => (
            <input
              id="invoice-supplier"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.supplier}
              onChange={(event) => list.setFilters({ supplier: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.project")} htmlFor="invoice-project">
          {({ describedBy, invalid }) => (
            <input
              id="invoice-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField label={t("finance.invoices.contract")} htmlFor="invoice-contract">
          {({ describedBy, invalid }) => (
            <input
              id="invoice-contract"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.contract}
              onChange={(event) => list.setFilters({ contract: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField label={t("finance.invoices.purchaseOrder")} htmlFor="invoice-po">
          {({ describedBy, invalid }) => (
            <input
              id="invoice-po"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.purchase_order}
              onChange={(event) => list.setFilters({ purchase_order: event.target.value })}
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
          title={list.hasActiveFilters ? undefined : t("finance.invoices.emptyTitle")}
          hint={list.hasActiveFilters ? undefined : t("finance.invoices.emptyHint")}
        />
      ) : (
        <FinanceTable
          caption={t("finance.invoices.title")}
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

export default function FinanceInvoicesPage() {
  return (
    <FinanceGuard>
      <InvoicesContent />
    </FinanceGuard>
  );
}
