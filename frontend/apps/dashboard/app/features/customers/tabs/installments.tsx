"use client";

// Таби «Қистҳо» (§76): нақшаҳо, тавлиди ҷадвал, фаъолсозӣ ва
// реструктуризатсия.
//
// *** РЕСТРУКТУРИЗАТСИЯ САБАБИ ҲАТМӢ ДОРАД ***
// `RestructurePlanBody.reason` дар serializer ҳатмист ва сервис нақшаи НАВРО
// (v2) бармегардонад, на ҳамин сатрро. Бинобар ин тугмаи тасдиқ то пур
// кардани сабаб БАСТА аст ва пас аз муваффақият рӯйхат пурра аз нав хонда
// мешавад.
//
// *** ҶАМЪ ДАР КЛИЕНТ ҲИСОБ НАМЕШАВАД (§42) ***
// `outstanding_amount`-и ҳар сатр аз СЕРВЕР меояд — `amount - paid_amount`
// дар браузер ду «қарзи гуногун» месохт.

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  PLAN_FREQUENCIES,
  PLAN_STATUSES,
  type PlanFrequency,
  type ScheduleRowBody,
  type StaffCustomerContract,
  type StaffInstallmentPlan,
  type StaffInstallmentScheduleItem,
  type UUID,
} from "@buildhub/types";
import {
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CustomersDialog,
  CustomersEmptyState,
  CustomersErrorState,
  CustomersField,
  CustomersPanel,
  CustomersStatusBadge,
  CustomersTable,
  CustomersVersionConflictDialog,
  PLAN_STATUS_TONES,
  SCHEDULE_ITEM_STATUS_TONES,
  controlStyle,
  dateText,
  moneyText,
  useCustomersError,
  useCustomersMutation,
  useCustomersQuery,
  useCustomersText,
  type CustomersColumn,
} from "../shared";

export interface CustomerInstallmentsTabProps {
  customerId: UUID;
}

type OpenDialog = "none" | "generate" | "restructure";

const EMPTY_ROW: ScheduleRowBody = { due_date: "", amount: "" };

export function CustomerInstallmentsTab({ customerId }: CustomerInstallmentsTabProps) {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manageInstallments);

  const [selected, setSelected] = useState<StaffInstallmentPlan | null>(null);
  const [dialog, setDialog] = useState<OpenDialog>("none");

  const [count, setCount] = useState("12");
  const [firstDueDate, setFirstDueDate] = useState("");
  const [reason, setReason] = useState("");
  const [rows, setRows] = useState<ScheduleRowBody[]>([{ ...EMPTY_ROW }]);

  const plans = useCustomersQuery(
    () => client.customerPortal.staff.installmentPlans.list({ customer: customerId }),
    { deps: [customerId] }
  );

  // --- нақшаи нав аз шартнома ------------------------------------------------
  // API-и сохтан (`POST /customers/installment-plans/`) вуҷуд дошт, вале UI
  // не — таб мегуфт «нақша аз шартнома сохта мешавад» ва роҳашро намедод
  // (чени зинда). Маблағ ва объект аз худи шартнома гирифта мешаванд.
  const [contracts, setContracts] = useState<readonly StaffCustomerContract[]>([]);
  const [planContract, setPlanContract] = useState("");
  const [planDown, setPlanDown] = useState("0");
  const [planFrequency, setPlanFrequency] = useState<PlanFrequency>("monthly");
  const [planStart, setPlanStart] = useState("");

  useEffect(() => {
    if (!canManage) return;
    let alive = true;
    client.customerPortal.staff.contracts
      .list({ customer: customerId })
      .then((page) => {
        if (!alive) return;
        setContracts(page.results);
        const first = page.results[0];
        if (first !== undefined) setPlanContract((prev) => prev || first.id);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [canManage, client, customerId]);

  const createPlan = useCustomersMutation(
    () => {
      const contract = contracts.find((row) => row.id === planContract);
      if (contract === undefined || contract.property === null) {
        return Promise.reject(new Error("contract_without_property"));
      }
      return client.customerPortal.staff.installmentPlans.create({
        customer: customerId,
        property: contract.property,
        contract: contract.id,
        total_amount: contract.contract_value,
        down_payment: planDown.trim() === "" ? "0" : planDown.trim(),
        currency: contract.currency,
        frequency: planFrequency,
        start_date: planStart === "" ? null : planStart,
      });
    },
    { onSuccess: () => plans.reload() }
  );

  const items = useCustomersQuery(
    () => client.customerPortal.staff.installmentPlans.items(selected?.id ?? ""),
    { enabled: selected !== null, deps: [selected?.id ?? ""] }
  );

  const afterMutation = () => {
    setDialog("none");
    setReason("");
    plans.reload();
    if (selected !== null) items.reload();
  };

  const generate = useCustomersMutation(
    () =>
      client.customerPortal.staff.installmentPlans.generateSchedule(
        selected?.id ?? "",
        { count: Number.parseInt(count, 10) || 0, first_due_date: firstDueDate },
        selected?.row_version ?? 0
      ),
    { onSuccess: afterMutation }
  );

  const activate = useCustomersMutation(
    (plan: StaffInstallmentPlan) =>
      client.customerPortal.staff.installmentPlans.activate(plan.id, plan.row_version),
    { onSuccess: afterMutation }
  );

  const restructure = useCustomersMutation(
    () =>
      client.customerPortal.staff.installmentPlans.restructure(
        selected?.id ?? "",
        { reason, items: rows },
        selected?.row_version ?? 0
      ),
    { onSuccess: afterMutation }
  );

  const planColumns: ReadonlyArray<CustomersColumn<StaffInstallmentPlan>> = [
    {
      key: "plan_number",
      header: ct("customers.plans.number"),
      render: (row) => (
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          aria-pressed={selected?.id === row.id}
          onClick={() => setSelected(row)}
        >
          {row.plan_number}
        </button>
      ),
    },
    {
      key: "status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.status}
          namespace={CUSTOMERS_NAMESPACES.planStatus}
          toneMap={PLAN_STATUS_TONES}
        />
      ),
    },
    {
      key: "total_amount",
      header: ct("customers.plans.total"),
      numeric: true,
      render: (row) => moneyText(row.total_amount, row.currency),
    },
    {
      key: "down_payment",
      header: ct("customers.plans.downPayment"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => moneyText(row.down_payment, row.currency),
    },
    {
      key: "frequency",
      header: ct("customers.plans.frequency"),
      hideOnMobile: true,
      render: (row) => ct(`${CUSTOMERS_NAMESPACES.planFrequency}.${row.frequency}`),
    },
    {
      key: "items_count",
      header: ct("customers.plans.itemsCount"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.items_count,
    },
    {
      key: "actions",
      header: ct("customers.field.actions"),
      render: (row) =>
        canManage ? (
          <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              onClick={() => {
                setSelected(row);
                setDialog("generate");
              }}
            >
              {ct("customers.plans.generate")}
            </button>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              onClick={() => void activate.mutate(row)}
              disabled={activate.loading}
            >
              {ct("customers.plans.activate")}
            </button>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              onClick={() => {
                setSelected(row);
                setRows([{ ...EMPTY_ROW }]);
                setDialog("restructure");
              }}
            >
              {ct("customers.plans.restructure")}
            </button>
          </span>
        ) : (
          "—"
        ),
    },
  ];

  const itemColumns: ReadonlyArray<CustomersColumn<StaffInstallmentScheduleItem>> = [
    { key: "sequence", header: ct("customers.plans.sequence"), numeric: true, render: (row) => row.sequence },
    { key: "due_date", header: ct("customers.plans.dueDate"), render: (row) => dateText(row.due_date) },
    {
      key: "amount",
      header: ct("customers.field.amount"),
      numeric: true,
      render: (row) => row.amount,
    },
    {
      key: "paid_amount",
      header: ct("customers.plans.paid"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.paid_amount,
    },
    {
      key: "outstanding_amount",
      header: ct("customers.plans.outstanding"),
      numeric: true,
      render: (row) => row.outstanding_amount,
    },
    {
      key: "status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.status}
          namespace={CUSTOMERS_NAMESPACES.scheduleStatus}
          toneMap={SCHEDULE_ITEM_STATUS_TONES}
        />
      ),
    },
  ];

  const planRows = plans.data?.results ?? [];
  const itemRows = items.data?.results ?? [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      {canManage && contracts.length > 0 ? (
        <CustomersPanel title={ct("customers.plans.create")}>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {ct("customers.plans.createHint")}
          </p>
          <div className="bhcu-grid-3">
            <CustomersField
              label={ct("customers.plans.fromContract")}
              htmlFor="customers-plan-contract"
            >
              {({ describedBy }) => (
                <select
                  id="customers-plan-contract"
                  value={planContract}
                  disabled={createPlan.loading}
                  aria-describedby={describedBy}
                  style={controlStyle(false)}
                  onChange={(event) => setPlanContract(event.target.value)}
                >
                  {contracts.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.contract_number} — {moneyText(row.contract_value, row.currency)}
                    </option>
                  ))}
                </select>
              )}
            </CustomersField>
            <CustomersField
              label={ct("customers.plans.downPayment")}
              htmlFor="customers-plan-down"
            >
              {({ describedBy }) => (
                <input
                  id="customers-plan-down"
                  inputMode="decimal"
                  value={planDown}
                  disabled={createPlan.loading}
                  aria-describedby={describedBy}
                  style={controlStyle(false)}
                  onChange={(event) => setPlanDown(event.target.value)}
                />
              )}
            </CustomersField>
            <CustomersField
              label={ct("customers.plans.frequency")}
              htmlFor="customers-plan-frequency"
            >
              {({ describedBy }) => (
                <select
                  id="customers-plan-frequency"
                  value={planFrequency}
                  disabled={createPlan.loading}
                  aria-describedby={describedBy}
                  style={controlStyle(false)}
                  onChange={(event) => setPlanFrequency(event.target.value as PlanFrequency)}
                >
                  {PLAN_FREQUENCIES.map((freq) => (
                    <option key={freq} value={freq}>
                      {ct(`${CUSTOMERS_NAMESPACES.planFrequency}.${freq}`)}
                    </option>
                  ))}
                </select>
              )}
            </CustomersField>
            <CustomersField label={ct("customers.plans.startDate")} htmlFor="customers-plan-start">
              {({ describedBy }) => (
                <input
                  id="customers-plan-start"
                  type="date"
                  value={planStart}
                  disabled={createPlan.loading}
                  aria-describedby={describedBy}
                  style={controlStyle(false)}
                  onChange={(event) => setPlanStart(event.target.value)}
                />
              )}
            </CustomersField>
          </div>
          <div className="row" style={{ gap: 10, alignItems: "center" }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              data-testid="customers-plan-create"
              disabled={createPlan.loading || planContract === ""}
              onClick={() => void createPlan.mutate()}
            >
              {ct("customers.plans.createSubmit")}
            </button>
            {createPlan.error === null ? null : (
              <span role="alert" style={{ fontSize: 13, fontWeight: 600 }}>
                {errors.message(createPlan.error)}
              </span>
            )}
          </div>
        </CustomersPanel>
      ) : null}

      <CustomersPanel title={ct("customers.plans.title")}>
        {plans.error ? (
          <CustomersErrorState
            message={errors.message(plans.error)}
            requestId={errors.requestId(plans.error)}
            onRetry={plans.reload}
            compact
          />
        ) : null}

        {!plans.loading && planRows.length === 0 && plans.error === null ? (
          /*
            *** ЧАРО ИН ҶО МАТНИ ДОМЕНӢ, НА МАТНИ УМУМӢ ***
            Матни пешфарзи `customers.common.*` («ҳанӯз сабте нест») ба корманд
            ҳеҷ роҳи ҳалро намегӯяд. Нақшаи қист аз ШАРТНОМА сохта мешавад — на
            аз ин панел (ин ҷо танҳо «тавлиди ҷадвал», «фаъолсозӣ» ва
            «реструктуризатсия» ҳастанд ва ҳамаашон нақшаи МАВҶУДРО талаб
            мекунанд). Пас матн бояд ҳамин пайдарпайиро шарҳ диҳад.

            `variant` ҳамон `empty`-и пешфарз мемонад: рӯйхат ФИЛТР надорад
            (`useCustomersQuery` танҳо бо `customer` даъват мешавад), бинобар
            ин «натиҷа ёфт нашуд» дурӯғ мебуд.
          */
          <CustomersEmptyState
            compact
            title={ct("customers.plans.empty")}
            hint={ct("customers.plans.emptyHint")}
          />
        ) : (
          <CustomersTable
            columns={planColumns}
            rows={planRows}
            rowKey={(row) => row.id}
            caption={ct("customers.plans.caption")}
            loading={plans.loading}
          />
        )}

        {activate.error ? (
          <CustomersErrorState message={errors.message(activate.error)} compact />
        ) : null}

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {`${ct("customers.field.status")}: ${PLAN_STATUSES.map((code) =>
            ct(`${CUSTOMERS_NAMESPACES.planStatus}.${code}`)
          ).join(" · ")}`}
        </p>
      </CustomersPanel>

      {selected !== null ? (
        <CustomersPanel title={`${ct("customers.plans.schedule")} — ${selected.plan_number}`}>
          {items.error ? (
            <CustomersErrorState
              message={errors.message(items.error)}
              requestId={errors.requestId(items.error)}
              onRetry={items.reload}
              compact
            />
          ) : null}

          {!items.loading && itemRows.length === 0 && items.error === null ? (
            <CustomersEmptyState compact />
          ) : (
            <CustomersTable
              columns={itemColumns}
              rows={itemRows}
              rowKey={(row) => row.id}
              caption={ct("customers.plans.scheduleCaption")}
              loading={items.loading}
            />
          )}
        </CustomersPanel>
      ) : null}

      {/* --- тавлиди ҷадвал --- */}
      <CustomersDialog
        open={dialog === "generate"}
        title={ct("customers.plans.generate")}
        pending={generate.loading}
        error={generate.error ? errors.message(generate.error) : null}
        confirmDisabled={firstDueDate === ""}
        onConfirm={() => void generate.mutate()}
        onCancel={() => setDialog("none")}
      >
        <CustomersField
          label={ct("customers.plans.generateCount")}
          htmlFor="customers-plan-count"
          required
          error={errors.fieldErrors(generate.error).count}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-plan-count"
              type="number"
              min={1}
              value={count}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setCount(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.plans.firstDueDate")}
          htmlFor="customers-plan-first-due"
          required
          error={errors.fieldErrors(generate.error).first_due_date}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-plan-first-due"
              type="date"
              value={firstDueDate}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setFirstDueDate(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- реструктуризатсия --- */}
      <CustomersDialog
        open={dialog === "restructure"}
        title={ct("customers.plans.restructure")}
        message={ct("customers.plans.restructureHint")}
        pending={restructure.loading}
        error={restructure.error ? errors.message(restructure.error) : null}
        // Сабаб ҲАТМист: бе он дархост умуман фиристода намешавад.
        confirmDisabled={reason.trim() === ""}
        onConfirm={() => void restructure.mutate()}
        onCancel={() => setDialog("none")}
      >
        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-plan-reason"
          required
          error={errors.fieldErrors(restructure.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-plan-reason"
              rows={2}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </CustomersField>

        <div className="stack" style={{ gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{ct("customers.plans.rows")}</span>
          <span className="muted" style={{ fontSize: 12 }}>
            {ct("customers.plans.rowsHint")}
          </span>

          {rows.map((row, index) => (
            <div key={index} className="row" style={{ gap: 8, alignItems: "flex-end" }}>
              <CustomersField
                label={ct("customers.plans.dueDate")}
                htmlFor={`customers-plan-row-date-${index}`}
              >
                {({ describedBy }) => (
                  <input
                    id={`customers-plan-row-date-${index}`}
                    type="date"
                    value={row.due_date}
                    aria-describedby={describedBy}
                    style={controlStyle(false)}
                    onChange={(event) =>
                      setRows((previous) =>
                        previous.map((item, position) =>
                          position === index ? { ...item, due_date: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </CustomersField>

              <CustomersField
                label={ct("customers.field.amount")}
                htmlFor={`customers-plan-row-amount-${index}`}
              >
                {({ describedBy }) => (
                  <input
                    id={`customers-plan-row-amount-${index}`}
                    inputMode="decimal"
                    value={row.amount}
                    aria-describedby={describedBy}
                    style={controlStyle(false)}
                    onChange={(event) =>
                      setRows((previous) =>
                        previous.map((item, position) =>
                          position === index ? { ...item, amount: event.target.value } : item
                        )
                      )
                    }
                  />
                )}
              </CustomersField>

              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                onClick={() => setRows((previous) => previous.filter((_, p) => p !== index))}
                disabled={rows.length <= 1}
              >
                {ct("customers.plans.removeRow")}
              </button>
            </div>
          ))}

          <div className="row">
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              onClick={() => setRows((previous) => [...previous, { ...EMPTY_ROW }])}
            >
              {ct("customers.plans.addRow")}
            </button>
          </div>
        </div>
      </CustomersDialog>

      <CustomersVersionConflictDialog
        error={generate.error ?? activate.error ?? restructure.error}
        onReload={() => {
          generate.reset();
          activate.reset();
          restructure.reset();
          setDialog("none");
          plans.reload();
        }}
        onDismiss={() => {
          generate.reset();
          activate.reset();
          restructure.reset();
        }}
      />
    </div>
  );
}
