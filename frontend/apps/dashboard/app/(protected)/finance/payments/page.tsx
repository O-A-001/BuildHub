"use client";

// Реестри пардохтҳо (Phase 7.5): тақсим байни ҳисобномаҳо, пост, сторно ва
// маскаи реквизити махфӣ.
//
// *** ЧАРО САҲИФАИ ТАФСИЛОТИ ҶУДОГОНА НЕСТ ***
// Пардохт ҳуҷҷати ХУРД аст (сарлавҳа + чанд сатри тақсим) ва кори муҳосиб
// «дида баромадан ва фавран пост/сторно кардан» аст. Панели дохилӣ ҳамон
// маълумотро бе гум кардани филтрҳои реестр медиҳад.
//
// *** ПАРДОХТ ҲЕҶ ГОҲ ТАҲРИР НАМЕШАВАД ***
// Сатри постшуда тағйирнопазир аст: `draft` бо `cancel` баста мешавад,
// `posted` бо `reverse` сторно мегардад — ҳарду изи аудит мемонанд.

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type PaymentAllocation,
  type PaymentAllocationInputBody,
  type PaymentRecord,
} from "@buildhub/types/src/finance";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  FINANCE_PERMISSIONS,
  FinanceAmountRow,
  FinanceDialog,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceFilters,
  FinanceGuard,
  FinancePageHeader,
  FinancePagination,
  FinanceStatusBadge,
  FinanceTable,
  FinanceVersionConflictDialog,
  SensitiveValue,
  controlStyle,
  counterpartyText,
  dateText,
  financePayablesRoutes,
  isForbiddenError,
  moneyText,
  panelStyle,
  paymentActionsFor,
  shortId,
  useFinanceError,
  useFinanceMutation,
  usePaymentList,
  type FinanceActionSpec,
  type FinanceColumn,
  type PaymentAction,
} from "../../../features/finance/payables";

interface AllocationDraft {
  key: string;
  invoice: string;
  amount: string;
}

// =============================================================================
// Панели тафсилоти пардохт
// =============================================================================

function PaymentDetailPanel({
  payment,
  onUpdated,
  onReload,
}: {
  payment: PaymentRecord;
  onUpdated: (next: PaymentRecord) => void;
  onReload: () => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const canViewSensitive = hasPermission(FINANCE_PERMISSIONS.viewSensitive);

  const [pendingSpec, setPendingSpec] = useState<FinanceActionSpec<PaymentAction> | null>(null);
  const [reason, setReason] = useState("");
  const [drafts, setDrafts] = useState<AllocationDraft[]>([]);

  const transition = useFinanceMutation(
    (spec: FinanceActionSpec<PaymentAction>) => {
      if (spec.action === "allocate") {
        const allocations: PaymentAllocationInputBody[] = drafts
          .filter((row) => row.invoice !== "" && row.amount !== "")
          .map((row) => ({ invoice: row.invoice, amount: row.amount }));
        // Ҷавоби `allocations/` худи сатрҳост, на пардохт — бинобар ин
        // ҳуҷҷатро бо тақсими нав дар ҷой нав мекунем ва версияи серверро
        // бо `onReload` мегирем.
        return client.finance.payments
          .allocate(payment.id, { allocations }, payment.row_version)
          .then((rows) => ({ ...payment, allocations: rows }));
      }
      return client.finance.payments[spec.action](
        payment.id,
        reason === "" ? {} : { reason },
        payment.row_version
      );
    },
    {
      onSuccess: (next, spec) => {
        onUpdated(next);
        setPendingSpec(null);
        setReason("");
        // Пас аз тақсим версияи ҳуҷҷат дар сервер боло рафт — бе навсозӣ
        // амали навбатӣ 409 мегирифт.
        if (spec.action === "allocate") onReload();
      },
    }
  );

  const actions = paymentActionsFor(payment.status, hasPermission);
  const isAllocate = pendingSpec?.action === "allocate";

  const allocationColumns: ReadonlyArray<FinanceColumn<PaymentAllocation>> = [
    {
      key: "invoice",
      header: t("finance.paymentAllocations.invoiceColumn"),
      render: (row) => (
        <Link href={financePayablesRoutes.invoice(row.invoice)} className="bhf-focusable">
          {shortId(row.invoice)}
        </Link>
      ),
    },
    {
      key: "amount",
      header: t("finance.common.field.amount"),
      numeric: true,
      render: (row) => moneyText(row.amount),
    },
  ];

  return (
    <section className="stack" style={{ ...panelStyle, gap: 12 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>
          {payment.number === "" ? shortId(payment.id) : payment.number}
        </h2>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {actions.map((spec) => (
            <button
              key={spec.action}
              type="button"
              className="bhf-focusable"
              onClick={() => {
                transition.reset();
                setReason("");
                if (spec.action === "allocate") {
                  setDrafts(
                    payment.allocations.length === 0
                      ? [{ key: "alloc-0", invoice: "", amount: "" }]
                      : payment.allocations.map((row, index) => ({
                          key: `alloc-${index}`,
                          invoice: row.invoice,
                          amount: row.amount,
                        }))
                  );
                }
                setPendingSpec(spec);
              }}
            >
              {t(spec.labelKey)}
            </button>
          ))}
        </div>
      </div>

      <div className="row" style={{ gap: 16, flexWrap: "wrap", fontSize: 13 }}>
        <span>{`${t("finance.payments.paymentDate")}: ${dateText(payment.payment_date)}`}</span>
        <span>
          {`${t("finance.payments.method")}: ${t(
            `${FINANCE_NAMESPACES.paymentMethod}.${payment.method}`
          )}`}
        </span>
        <span className="row" style={{ gap: 6, alignItems: "center" }}>
          <span>{`${t("finance.payments.reference")}: `}</span>
          <SensitiveValue
            value={payment.payment_reference}
            canView={canViewSensitive}
            fallback={t("finance.common.notSet")}
          />
        </span>
      </div>

      {canViewSensitive ? null : (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.payments.referenceMasked")}
        </p>
      )}

      <div className="row" style={{ gap: 16, flexWrap: "wrap", fontSize: 13 }}>
        <span className="row" style={{ gap: 6, alignItems: "center" }}>
          <span>{`${t("finance.common.field.notes")}: `}</span>
          <SensitiveValue
            value={payment.notes}
            canView={canViewSensitive}
            fallback={t("finance.common.notSet")}
          />
        </span>
        {payment.reversed_by === null ? null : (
          <span>{`${t("finance.payments.reversedBy")}: ${shortId(payment.reversed_by)}`}</span>
        )}
      </div>

      <div className="stack" style={{ gap: 6, maxWidth: 420, marginLeft: "auto", width: "100%" }}>
        <FinanceAmountRow
          label={t("finance.common.field.amount")}
          value={moneyText(payment.amount)}
          currency={payment.currency}
          strong
        />
      </div>

      <h3 style={{ margin: 0, fontSize: 14 }}>{t("finance.paymentAllocations.title")}</h3>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("finance.paymentAllocations.rule")}
      </p>
      {payment.allocations.length === 0 ? (
        <FinanceEmptyState
          compact
          title={t("finance.paymentAllocations.emptyTitle")}
          hint={t("finance.paymentAllocations.emptyHint")}
        />
      ) : (
        <FinanceTable
          caption={t("finance.paymentAllocations.title")}
          columns={allocationColumns}
          rows={payment.allocations}
          rowKey={(row) => row.id}
        />
      )}

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {payment.status === "posted"
          ? t("finance.payments.reverseHint")
          : t("finance.payments.noEditHint")}
      </p>

      <FinanceDialog
        open={pendingSpec !== null && !errors.isStale(transition.error)}
        title={
          pendingSpec?.action === "reverse"
            ? t("finance.payments.reverseTitle")
            : isAllocate
              ? t("finance.paymentAllocations.title")
              : pendingSpec
                ? t(pendingSpec.labelKey)
                : ""
        }
        message={isAllocate ? t("finance.paymentAllocations.rule") : undefined}
        danger={pendingSpec?.danger === true}
        pending={transition.loading}
        error={
          transition.error === null || errors.isStale(transition.error)
            ? null
            : errors.message(transition.error)
        }
        confirmDisabled={pendingSpec?.requiresReason === true && reason.trim() === ""}
        onConfirm={() => {
          if (pendingSpec !== null) void transition.mutate(pendingSpec);
        }}
        onCancel={() => {
          setPendingSpec(null);
          setReason("");
          transition.reset();
        }}
      >
        {isAllocate ? (
          <>
            {drafts.map((row, index) => (
              <div key={row.key} className="bhf-grid-2">
                <FinanceField
                  label={t("finance.paymentAllocations.invoiceColumn")}
                  htmlFor={`payment-alloc-invoice-${index}`}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`payment-alloc-invoice-${index}`}
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={row.invoice}
                      onChange={(event) =>
                        setDrafts((previous) =>
                          previous.map((item) =>
                            item.key === row.key ? { ...item, invoice: event.target.value } : item
                          )
                        )
                      }
                    />
                  )}
                </FinanceField>
                <FinanceField
                  label={t("finance.common.field.amount")}
                  htmlFor={`payment-alloc-amount-${index}`}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id={`payment-alloc-amount-${index}`}
                      inputMode="decimal"
                      style={controlStyle(invalid)}
                      aria-describedby={describedBy}
                      value={row.amount}
                      onChange={(event) =>
                        setDrafts((previous) =>
                          previous.map((item) =>
                            item.key === row.key ? { ...item, amount: event.target.value } : item
                          )
                        )
                      }
                    />
                  )}
                </FinanceField>
              </div>
            ))}
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="bhf-focusable"
                onClick={() =>
                  setDrafts((previous) => [
                    ...previous,
                    { key: `alloc-${previous.length}`, invoice: "", amount: "" },
                  ])
                }
              >
                {t("finance.paymentAllocations.addRow")}
              </button>
            </div>
          </>
        ) : (
          <FinanceField
            label={t("finance.common.field.reason")}
            htmlFor="payment-action-reason"
            hint={
              pendingSpec?.requiresReason === true ? t("finance.common.reasonRequired") : undefined
            }
            required={pendingSpec?.requiresReason === true}
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="payment-action-reason"
                rows={2}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </FinanceField>
        )}
      </FinanceDialog>

      <FinanceVersionConflictDialog
        error={transition.error}
        onReload={() => {
          transition.reset();
          setPendingSpec(null);
          onReload();
        }}
        onDismiss={transition.reset}
      />
    </section>
  );
}

// =============================================================================
// Саҳифа
// =============================================================================

function PaymentsContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useFinanceError();
  const list = usePaymentList();

  const canViewSensitive = hasPermission(FINANCE_PERMISSIONS.viewSensitive);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected = list.items.find((item) => item.id === selectedId) ?? null;

  const columns: ReadonlyArray<FinanceColumn<PaymentRecord>> = [
    {
      key: "number",
      header: t("finance.common.field.number"),
      render: (row) => (
        <button
          type="button"
          className="bhf-focusable"
          onClick={() => setSelectedId(row.id === selectedId ? null : row.id)}
        >
          {row.number === "" ? shortId(row.id) : row.number}
        </button>
      ),
    },
    {
      key: "payment_date",
      header: t("finance.payments.paymentDate"),
      render: (row) => dateText(row.payment_date),
    },
    {
      key: "counterparty",
      header: t("finance.common.field.counterparty"),
      render: (row) => counterpartyText(row.counterparty_label, t("finance.common.notSet")),
    },
    {
      key: "method",
      header: t("finance.payments.method"),
      hideOnMobile: true,
      render: (row) => t(`${FINANCE_NAMESPACES.paymentMethod}.${row.method}`),
    },
    {
      key: "reference",
      header: t("finance.payments.reference"),
      render: (row) => (
        <SensitiveValue
          value={row.payment_reference}
          canView={canViewSensitive}
          fallback={t("finance.common.notSet")}
        />
      ),
    },
    {
      key: "amount",
      header: t("finance.common.field.amount"),
      numeric: true,
      render: (row) => `${moneyText(row.amount)} ${row.currency}`,
    },
    {
      key: "status",
      header: t("finance.common.field.status"),
      render: (row) => (
        <FinanceStatusBadge code={row.status} namespace={FINANCE_NAMESPACES.paymentStatus} />
      ),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <FinancePageHeader
        title={t("finance.payments.title")}
        subtitle={t("finance.payments.subtitle")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financePayablesRoutes.home },
          { label: t("finance.payments.title") },
        ]}
        meta={
          <>
            <span>{t("finance.payments.advanceHint")}</span>
            {canViewSensitive ? null : <span>{t("finance.payments.referenceMasked")}</span>}
          </>
        }
      />

      <FinanceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <FinanceField
            label={t("finance.common.search")}
            htmlFor="payment-search"
            style={{ minWidth: 240 }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="payment-search"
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
        <FinanceField label={t("finance.common.field.status")} htmlFor="payment-status">
          {({ describedBy, invalid }) => (
            <select
              id="payment-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {PAYMENT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.paymentStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.payments.method")} htmlFor="payment-method">
          {({ describedBy, invalid }) => (
            <select
              id="payment-method"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.method}
              onChange={(event) => list.setFilters({ method: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {PAYMENT_METHODS.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.paymentMethod}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.invoices.title")} htmlFor="payment-invoice">
          {({ describedBy, invalid }) => (
            <input
              id="payment-invoice"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.invoice}
              onChange={(event) => list.setFilters({ invoice: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.supplier")} htmlFor="payment-supplier">
          {({ describedBy, invalid }) => (
            <input
              id="payment-supplier"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.supplier}
              onChange={(event) => list.setFilters({ supplier: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.project")} htmlFor="payment-project">
          {({ describedBy, invalid }) => (
            <input
              id="payment-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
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
          title={list.hasActiveFilters ? undefined : t("finance.payments.emptyTitle")}
          hint={list.hasActiveFilters ? undefined : t("finance.payments.emptyHint")}
        />
      ) : (
        <FinanceTable
          caption={t("finance.payments.title")}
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

      {selected === null ? null : (
        <PaymentDetailPanel
          payment={selected}
          onUpdated={(next) =>
            list.setItems(list.items.map((item) => (item.id === next.id ? next : item)))
          }
          onReload={list.reload}
        />
      )}
    </div>
  );
}

export default function FinancePaymentsPage() {
  return (
    <FinanceGuard>
      <PaymentsContent />
    </FinanceGuard>
  );
}
