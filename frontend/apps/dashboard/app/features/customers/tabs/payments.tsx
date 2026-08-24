"use client";

// Таби «Пардохтҳо» (§76, §46): сабт, тақсим, тасдиқ/рад, сторно ва баррасии
// далелҳои пардохт.
//
// *** ДУ ИҶОЗАТИ ҶУДО — ҚАСДАН ***
//   * `customers.manage_payments` — сабт, тақсим, РАД ва баррасии далел;
//   * `customers.confirm_payments` — ТАНҲО тасдиқ ва сторно.
// Маҳз ду амали охирин тавозунро тағйир медиҳанд (`confirm` расидро низ
// худкор месозад), бинобар ин онҳо дар backend низ калиди ҷудо доранд.
//
// Тугмаи «Тасдиқ» бе иҷозат ПИНҲОН НАМЕШАВАД, балки ҒАЙРИФАЪОЛ мешавад ва
// сабабро дар `title` мегӯяд: корманд бояд бидонад, ки амал вуҷуд дорад ва
// кӣ онро иҷро карда метавонад (§46) — тугмаи ғоиб саволи «чаро кор
// намекунад?»-ро ба саволи «умуман ҳаст-мӣ?» табдил медод.

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  CUSTOMER_PAYMENT_METHODS,
  CUSTOMER_PAYMENT_STATUSES,
  PROOF_STATUSES,
  type CustomerPaymentMethod,
  type ProofStatus,
  type StaffCustomerPayment,
  type StaffInstallmentPlan,
  type StaffPaymentProof,
  type UUID,
} from "@buildhub/types";
import {
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CustomerMaskedField,
  CustomersDialog,
  CustomersEmptyState,
  CustomersErrorState,
  CustomersField,
  CustomersPagination,
  CustomersPanel,
  CustomersStatusBadge,
  CustomersTable,
  CustomersVersionConflictDialog,
  PAYMENT_STATUS_TONES,
  PROOF_STATUS_TONES,
  checkboxStyle,
  controlStyle,
  dateText,
  moneyText,
  toQuery,
  useCustomersError,
  useCustomersList,
  useCustomersMutation,
  useCustomersQuery,
  useCustomersText,
  type CustomersColumn,
} from "../shared";

const PAYMENT_FILTER_DEFAULTS = { status: "", method: "" };
type PaymentFilterValues = typeof PAYMENT_FILTER_DEFAULTS;

export interface CustomerPaymentsTabProps {
  customerId: UUID;
}

type OpenDialog = "none" | "create" | "reject" | "reverse" | "review";

export function CustomerPaymentsTab({ customerId }: CustomerPaymentsTabProps) {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.managePayments);
  const canConfirm = hasPermission(CUSTOMERS_PERMISSIONS.confirmPayments);
  const canViewSensitive = hasPermission(CUSTOMERS_PERMISSIONS.viewSensitive);

  const [dialog, setDialog] = useState<OpenDialog>("none");
  const [target, setTarget] = useState<StaffCustomerPayment | null>(null);
  const [proofTarget, setProofTarget] = useState<StaffPaymentProof | null>(null);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<CustomerPaymentMethod>("bank_transfer");
  const [reference, setReference] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [autoAllocate, setAutoAllocate] = useState(true);
  const [reason, setReason] = useState("");

  // Нақшаи қистҳо барои тақсими худкор: backend бе `plan` 422 медиҳад
  // (`plan_required`, чени зинда) — UI онро ҳеҷ гоҳ намефиристод.
  const [plans, setPlans] = useState<readonly StaffInstallmentPlan[]>([]);
  const [planId, setPlanId] = useState("");

  useEffect(() => {
    let alive = true;
    client.customerPortal.staff.installmentPlans
      .list({ customer: customerId })
      .then((page) => {
        if (!alive) return;
        setPlans(page.results);
        const active = page.results.find((row) => row.status === "active") ?? page.results[0];
        if (active !== undefined) setPlanId((prev) => prev || active.id);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [client, customerId]);

  const [decision, setDecision] = useState<ProofStatus>("accepted");
  const [reviewNote, setReviewNote] = useState("");
  const [createPayment, setCreatePayment] = useState(false);

  const list = useCustomersList<StaffCustomerPayment, PaymentFilterValues>({
    defaults: PAYMENT_FILTER_DEFAULTS,
    prefix: "pm",
    fetch: (params) =>
      client.customerPortal.staff.payments.list(toQuery({ ...params, customer: customerId })),
  });

  const proofs = useCustomersQuery(
    () => client.customerPortal.staff.paymentProofs.list({ customer: customerId }),
    { deps: [customerId] }
  );

  const closeDialog = () => {
    setDialog("none");
    setTarget(null);
    setProofTarget(null);
    setReason("");
  };

  const create = useCustomersMutation(
    () =>
      client.customerPortal.staff.payments.create({
        customer: customerId,
        amount,
        method,
        reference,
        payment_date: paymentDate === "" ? null : paymentDate,
        auto_allocate: autoAllocate,
        // Бе нақша тақсими худкор кор намекунад — интихоби корбар меравад.
        plan: autoAllocate && planId !== "" ? planId : null,
      }),
    {
      onSuccess: () => {
        closeDialog();
        setAmount("");
        setReference("");
        list.reload();
      },
    }
  );

  const allocate = useCustomersMutation(
    (payment: StaffCustomerPayment) =>
      client.customerPortal.staff.payments.allocate(
        payment.id,
        { auto_allocate: true },
        payment.row_version
      ),
    { onSuccess: () => list.reload() }
  );

  const confirm = useCustomersMutation(
    (payment: StaffCustomerPayment) =>
      client.customerPortal.staff.payments.confirm(payment.id, payment.row_version),
    { onSuccess: () => list.reload() }
  );

  const reject = useCustomersMutation(
    () =>
      client.customerPortal.staff.payments.reject(
        target?.id ?? "",
        { reason },
        target?.row_version ?? 0
      ),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
    }
  );

  const reverse = useCustomersMutation(
    () =>
      client.customerPortal.staff.payments.reverse(
        target?.id ?? "",
        { reason },
        target?.row_version ?? 0
      ),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
    }
  );

  const review = useCustomersMutation(
    () =>
      client.customerPortal.staff.paymentProofs.review(
        proofTarget?.id ?? "",
        { decision, review_note: reviewNote, create_payment: createPayment },
        proofTarget?.row_version ?? 0
      ),
    {
      onSuccess: () => {
        closeDialog();
        setReviewNote("");
        proofs.reload();
        list.reload();
      },
    }
  );

  const paymentColumns: ReadonlyArray<CustomersColumn<StaffCustomerPayment>> = [
    {
      key: "payment_number",
      header: ct("customers.payments.number"),
      render: (row) => row.payment_number,
    },
    {
      key: "payment_date",
      header: ct("customers.field.date"),
      render: (row) => dateText(row.payment_date),
    },
    {
      key: "amount",
      header: ct("customers.field.amount"),
      numeric: true,
      render: (row) => moneyText(row.amount, row.currency),
    },
    {
      key: "method",
      header: ct("customers.payments.method"),
      hideOnMobile: true,
      render: (row) => ct(`${CUSTOMERS_NAMESPACES.paymentMethod}.${row.method}`),
    },
    {
      key: "reference",
      header: ct("customers.payments.reference"),
      hideOnMobile: true,
      render: (row) => <CustomerMaskedField value={row.reference} canView={canViewSensitive} />,
    },
    {
      key: "status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.status}
          namespace={CUSTOMERS_NAMESPACES.paymentStatus}
          toneMap={PAYMENT_STATUS_TONES}
        />
      ),
    },
    {
      key: "allocation_total",
      header: ct("customers.payments.allocationTotal"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.allocation_total,
    },
    {
      key: "actions",
      header: ct("customers.field.actions"),
      render: (row) => (
        <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              onClick={() => void allocate.mutate(row)}
              disabled={allocate.loading}
            >
              {ct("customers.payments.allocate")}
            </button>
          ) : null}

          {/*
            Тугмаи тасдиқ ҲАМЕША render мешавад — бе иҷозат ғайрифаъол ва бо
            шарҳ дар `title`. Ҳамон қоида барои сторно.
          */}
          <button
            type="button"
            className="bh-btn"
            data-variant="ghost"
            data-size="sm"
            onClick={() => void confirm.mutate(row)}
            disabled={!canConfirm || confirm.loading}
            title={canConfirm ? ct("customers.payments.confirmHint") : ct("customers.payments.needConfirmPermission")}
          >
            {ct("customers.payments.confirm")}
          </button>

          {canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              onClick={() => {
                setTarget(row);
                setDialog("reject");
              }}
            >
              {ct("customers.payments.reject")}
            </button>
          ) : null}

          <button
            type="button"
            className="bh-btn"
            data-variant="ghost"
            data-size="sm"
            onClick={() => {
              setTarget(row);
              setDialog("reverse");
            }}
            disabled={!canConfirm}
            title={canConfirm ? ct("customers.payments.reverseHint") : ct("customers.payments.needConfirmPermission")}
          >
            {ct("customers.payments.reverse")}
          </button>
        </span>
      ),
    },
  ];

  const proofColumns: ReadonlyArray<CustomersColumn<StaffPaymentProof>> = [
    { key: "filename", header: ct("customers.documents.name"), render: (row) => row.filename },
    {
      key: "amount_claimed",
      header: ct("customers.proofs.claimed"),
      numeric: true,
      render: (row) => row.amount_claimed,
    },
    {
      key: "paid_at_claimed",
      header: ct("customers.proofs.paidAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.paid_at_claimed),
    },
    {
      key: "status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.status}
          namespace={CUSTOMERS_NAMESPACES.proofStatus}
          toneMap={PROOF_STATUS_TONES}
        />
      ),
    },
    {
      key: "actions",
      header: ct("customers.field.actions"),
      render: (row) =>
        canManage ? (
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            onClick={() => {
              setProofTarget(row);
              setDialog("review");
            }}
          >
            {ct("customers.proofs.review")}
          </button>
        ) : (
          "—"
        ),
    },
  ];

  const proofRows = proofs.data?.results ?? [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPanel
        title={ct("customers.payments.title")}
        actions={
          canManage ? (
            <button type="button" className="bh-btn" data-variant="primary" onClick={() => setDialog("create")}>
              {ct("customers.payments.register")}
            </button>
          ) : null
        }
      >
        <div className="bhcu-grid-3">
          <CustomersField label={ct("customers.field.status")} htmlFor="customers-payment-status">
            {({ describedBy }) => (
              <select
                id="customers-payment-status"
                value={String(list.filters.status)}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => list.setFilters({ status: event.target.value })}
              >
                <option value="">{ct("customers.common.all")}</option>
                {CUSTOMER_PAYMENT_STATUSES.map((code) => (
                  <option key={code} value={code}>
                    {ct(`${CUSTOMERS_NAMESPACES.paymentStatus}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </CustomersField>
        </div>

        {list.error ? (
          <CustomersErrorState
            message={errors.message(list.error)}
            requestId={errors.requestId(list.error)}
            onRetry={list.reload}
            compact
          />
        ) : null}

        {confirm.error ? (
          <CustomersErrorState message={errors.message(confirm.error)} compact />
        ) : null}
        {allocate.error ? (
          <CustomersErrorState message={errors.message(allocate.error)} compact />
        ) : null}

        {!list.loading && list.items.length === 0 && list.error === null ? (
          <CustomersEmptyState compact variant={list.hasActiveFilters ? "noResults" : "empty"} />
        ) : (
          <CustomersTable
            columns={paymentColumns}
            rows={list.items}
            rowKey={(row) => row.id}
            caption={ct("customers.payments.caption")}
            loading={list.loading}
          />
        )}

        <CustomersPagination
          page={list.page}
          pageCount={list.pageCount}
          count={list.count}
          pageSize={list.pageSize}
          onPage={list.setPage}
          disabled={list.loading}
        />
      </CustomersPanel>

      <CustomersPanel title={ct("customers.proofs.title")}>
        {proofs.error ? (
          <CustomersErrorState
            message={errors.message(proofs.error)}
            requestId={errors.requestId(proofs.error)}
            onRetry={proofs.reload}
            compact
          />
        ) : null}

        {!proofs.loading && proofRows.length === 0 && proofs.error === null ? (
          /*
            *** ЧАРО ИН ҶО МАТНИ ДОМЕНӢ, НА МАТНИ УМУМӢ ***
            Пешфарзи `CustomersEmptyState` матни умумии `customers.common.*`
            («ҳанӯз сабте нест») медиҳад, ки ба корманд намегӯяд, ки далели
            пардохтро ХУДИ МУШТАРӢ дар портал бор мекунад. Корманд онро аз ин
            панел сохта наметавонад, бинобар ин матн бояд интизориро тавзеҳ
            диҳад, на амали ғайримумкинро пешниҳод кунад.

            `variant` ҳамон `empty`-и пешфарз мемонад: ин рӯйхат ФИЛТР надорад
            (`useCustomersQuery` бе филтр), пас «натиҷа ёфт нашуд» дурӯғ мебуд.
          */
          <CustomersEmptyState
            compact
            title={ct("customers.proofs.empty")}
            hint={ct("customers.proofs.emptyHint")}
          />
        ) : (
          <CustomersTable
            columns={proofColumns}
            rows={proofRows}
            rowKey={(row) => row.id}
            caption={ct("customers.proofs.caption")}
            loading={proofs.loading}
          />
        )}
      </CustomersPanel>

      {/* --- сабти пардохт --- */}
      <CustomersDialog
        open={dialog === "create"}
        title={ct("customers.payments.register")}
        pending={create.loading}
        error={create.error ? errors.message(create.error) : null}
        confirmDisabled={amount.trim() === ""}
        onConfirm={() => void create.mutate()}
        onCancel={closeDialog}
      >
        <CustomersField
          label={ct("customers.field.amount")}
          htmlFor="customers-payment-amount"
          required
          error={errors.fieldErrors(create.error).amount}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-payment-amount"
              inputMode="decimal"
              value={amount}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setAmount(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField label={ct("customers.payments.method")} htmlFor="customers-payment-method">
          {({ describedBy }) => (
            <select
              id="customers-payment-method"
              value={method}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setMethod(event.target.value as CustomerPaymentMethod)}
            >
              {CUSTOMER_PAYMENT_METHODS.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.paymentMethod}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField label={ct("customers.payments.reference")} htmlFor="customers-payment-reference">
          {({ describedBy }) => (
            <input
              id="customers-payment-reference"
              value={reference}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setReference(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField label={ct("customers.field.date")} htmlFor="customers-payment-date">
          {({ describedBy }) => (
            <input
              id="customers-payment-date"
              type="date"
              value={paymentDate}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setPaymentDate(event.target.value)}
            />
          )}
        </CustomersField>

        <label className="row" style={{ gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={autoAllocate}
            style={checkboxStyle}
            onChange={(event) => setAutoAllocate(event.target.checked)}
          />
          <span>{ct("customers.payments.autoAllocate")}</span>
        </label>

        {autoAllocate ? (
          <CustomersField label={ct("customers.payments.plan")} htmlFor="customers-payment-plan">
            {({ describedBy }) => (
              <select
                id="customers-payment-plan"
                value={planId}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => setPlanId(event.target.value)}
              >
                {plans.length === 0 ? <option value="">—</option> : null}
                {plans.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.plan_number}
                  </option>
                ))}
              </select>
            )}
          </CustomersField>
        ) : null}
      </CustomersDialog>

      {/* --- рад --- */}
      <CustomersDialog
        open={dialog === "reject"}
        title={ct("customers.payments.reject")}
        pending={reject.loading}
        error={reject.error ? errors.message(reject.error) : null}
        confirmDisabled={reason.trim() === ""}
        onConfirm={() => void reject.mutate()}
        onCancel={closeDialog}
      >
        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-payment-reject-reason"
          required
          error={errors.fieldErrors(reject.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-payment-reject-reason"
              rows={2}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- сторно --- */}
      <CustomersDialog
        open={dialog === "reverse"}
        title={ct("customers.payments.reverse")}
        message={ct("customers.payments.reverseHint")}
        danger
        pending={reverse.loading}
        error={reverse.error ? errors.message(reverse.error) : null}
        confirmDisabled={reason.trim() === ""}
        onConfirm={() => void reverse.mutate()}
        onCancel={closeDialog}
      >
        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-payment-reverse-reason"
          required
          error={errors.fieldErrors(reverse.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-payment-reverse-reason"
              rows={2}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- баррасии далел --- */}
      <CustomersDialog
        open={dialog === "review"}
        title={ct("customers.proofs.review")}
        pending={review.loading}
        error={review.error ? errors.message(review.error) : null}
        onConfirm={() => void review.mutate()}
        onCancel={closeDialog}
      >
        <CustomersField label={ct("customers.proofs.decision")} htmlFor="customers-proof-decision">
          {({ describedBy }) => (
            <select
              id="customers-proof-decision"
              value={decision}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setDecision(event.target.value as ProofStatus)}
            >
              {PROOF_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.proofStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField label={ct("customers.proofs.note")} htmlFor="customers-proof-note">
          {({ describedBy }) => (
            <textarea
              id="customers-proof-note"
              rows={2}
              value={reviewNote}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setReviewNote(event.target.value)}
            />
          )}
        </CustomersField>

        <label className="row" style={{ gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={createPayment}
            style={checkboxStyle}
            onChange={(event) => setCreatePayment(event.target.checked)}
          />
          <span>{ct("customers.proofs.createPayment")}</span>
        </label>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {ct("customers.proofs.createPaymentHint")}
        </p>
      </CustomersDialog>

      <CustomersVersionConflictDialog
        error={
          confirm.error ?? reject.error ?? reverse.error ?? allocate.error ?? review.error
        }
        onReload={() => {
          confirm.reset();
          reject.reset();
          reverse.reset();
          allocate.reset();
          review.reset();
          closeDialog();
          list.reload();
          proofs.reload();
        }}
        onDismiss={() => {
          confirm.reset();
          reject.reset();
          reverse.reset();
          allocate.reset();
          review.reset();
        }}
      />
    </div>
  );
}
