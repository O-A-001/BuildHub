"use client";

// Таби «Қабул» (§76, Phase 9.8): омодагӣ, вохӯрӣ, рӯйхати санҷиш ва қабул.
//
// *** ДУ ИҶОЗАТ ***
//   * `customers.view` — рӯйхат, `readiness`, `appointments`, `acceptance`;
//   * `customers.manage_handover` — `checklist` (ҳатто ХОНДАН!), `schedule`,
//     `transition` ва `accept`.
// Ҳамин ҷудоӣ дар `views_staff_handover.required_permissions` ошкоро навишта
// шудааст ва гейти UI онро такрор мекунад.
//
// *** BLOCKER-ҲО ДАР FRONTEND ҲИСОБ НАМЕШАВАНД ***
// `GET …/readiness/` ҳамон функсияеро даъват мекунад, ки дарвозаи гузариш
// месанҷад. Такрори қоида дар браузер экрани «ҳама чиз тайёр»-ро месохт, ки
// сервер онро рад мекард.
//
// *** САНАДИ ҚАБУЛ ДУТАРАФА АСТ ***
// `accept_handover(side="staff")` танҳо ЯК тарафро сабт мекунад; то тасдиқи
// муштарӣ (ки дар портали худаш меафтад) раванд ба `accepted` намегузарад.
// Аз ин рӯ ин ҷо ҳолати ҳарду тараф ошкоро нишон дода мешавад — вагарна
// корманд пас аз пахши тугма фикр мекард, ки кор тамом шуд.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  HANDOVER_CHECKLIST_RESULTS,
  HANDOVER_STATUSES,
  type HandoverChecklistResult,
  type HandoverStatus,
  type StaffHandoverAcceptance,
  type StaffHandoverAppointment,
  type StaffHandoverChecklistItem,
  type StaffHandoverChecklistResponse,
  type StaffHandoverReadiness,
  type StaffPropertyHandover,
  type UUID,
} from "@buildhub/types";
import { IconInfo, IconSuccess, IconWarning } from "@buildhub/ui";
import {
  CHECKLIST_RESULT_TONES,
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CustomersDefinition,
  CustomersDefinitionList,
  CustomersDialog,
  CustomersEmptyState,
  CustomersErrorState,
  CustomersField,
  CustomersPanel,
  CustomersStatusBadge,
  customersColors,
  CustomersTable,
  CustomersVersionConflictDialog,
  HANDOVER_STATUS_TONES,
  controlStyle,
  dateTimeText,
  isNotFoundError,
  useCustomersError,
  useCustomersMutation,
  useCustomersQuery,
  useCustomersText,
  type CustomersColumn,
} from "../shared";

export interface CustomerHandoverTabProps {
  customerId: UUID;
}

type OpenDialog = "none" | "schedule" | "transition" | "accept" | "result";

/** Ҷавоби `checklist/` ду шакл дорад — ин предикат сатрҳоро мебарорад. */
function checklistItems(
  response: StaffHandoverChecklistResponse | null
): StaffHandoverChecklistItem[] {
  if (response === null) return [];
  return "items" in response ? (response.items as StaffHandoverChecklistItem[]) : [];
}

function hasChecklist(response: StaffHandoverChecklistResponse | null): boolean {
  return response !== null && "detail" in response === false;
}

export function CustomerHandoverTab({ customerId }: CustomerHandoverTabProps) {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manageHandover);

  const [selected, setSelected] = useState<StaffPropertyHandover | null>(null);
  const [dialog, setDialog] = useState<OpenDialog>("none");

  const [scheduledAt, setScheduledAt] = useState("");
  const [location, setLocation] = useState("");
  const [toStatus, setToStatus] = useState<HandoverStatus>("preparing");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const [itemId, setItemId] = useState("");
  const [result, setResult] = useState<HandoverChecklistResult>("ok");
  const [reading, setReading] = useState("");

  const handovers = useCustomersQuery(
    () => client.customerPortal.staff.handovers.list({ customer: customerId }),
    { deps: [customerId] }
  );

  const readiness = useCustomersQuery<StaffHandoverReadiness>(
    () => client.customerPortal.staff.handovers.readiness(selected?.id ?? ""),
    { enabled: selected !== null, deps: [selected?.id ?? ""] }
  );

  const appointments = useCustomersQuery<StaffHandoverAppointment[]>(
    () => client.customerPortal.staff.handovers.appointments(selected?.id ?? ""),
    { enabled: selected !== null, deps: [selected?.id ?? ""] }
  );

  const checklist = useCustomersQuery<StaffHandoverChecklistResponse>(
    () => client.customerPortal.staff.handovers.checklist(selected?.id ?? ""),
    { enabled: selected !== null && canManage, deps: [selected?.id ?? ""] }
  );

  const acceptance = useCustomersQuery<StaffHandoverAcceptance>(
    () => client.customerPortal.staff.handovers.acceptance(selected?.id ?? ""),
    { enabled: selected !== null, deps: [selected?.id ?? ""] }
  );

  const afterMutation = () => {
    setDialog("none");
    setReason("");
    handovers.reload();
    if (selected !== null) {
      readiness.reload();
      appointments.reload();
      acceptance.reload();
    }
  };

  const schedule = useCustomersMutation(
    () =>
      client.customerPortal.staff.handovers.schedule(
        selected?.id ?? "",
        { scheduled_at: scheduledAt, location },
        selected?.row_version ?? 0
      ),
    { onSuccess: afterMutation }
  );

  const transition = useCustomersMutation(
    () =>
      client.customerPortal.staff.handovers.transition(
        selected?.id ?? "",
        { to_status: toStatus, reason },
        selected?.row_version ?? 0
      ),
    { onSuccess: afterMutation }
  );

  const accept = useCustomersMutation(
    () =>
      client.customerPortal.staff.handovers.accept(
        selected?.id ?? "",
        { note },
        selected?.row_version ?? 0
      ),
    { onSuccess: afterMutation }
  );

  const createChecklist = useCustomersMutation(
    () => client.customerPortal.staff.handovers.createChecklist(selected?.id ?? "", {}),
    { onSuccess: () => checklist.reload() }
  );

  const setChecklistResult = useCustomersMutation(
    () =>
      client.customerPortal.staff.handovers.setChecklistResult(selected?.id ?? "", {
        item: itemId,
        result,
        reading_value: reading,
      }),
    {
      onSuccess: () => {
        setDialog("none");
        setReading("");
        checklist.reload();
        readiness.reload();
      },
    }
  );

  const columns: ReadonlyArray<CustomersColumn<StaffPropertyHandover>> = [
    {
      key: "handover_number",
      header: ct("customerPortal.handover.field.number"),
      render: (row) => (
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          aria-pressed={selected?.id === row.id}
          onClick={() => setSelected(row)}
        >
          {row.handover_number}
        </button>
      ),
    },
    {
      key: "unit_number",
      header: ct("customers.field.unit"),
      render: (row) => (row.unit_number === "" ? row.property : row.unit_number),
    },
    {
      key: "status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.status}
          namespace={CUSTOMERS_NAMESPACES.handoverStatus}
          toneMap={HANDOVER_STATUS_TONES}
        />
      ),
    },
    {
      key: "accepted_at",
      header: ct("customerPortal.handover.field.acceptedAt"),
      hideOnMobile: true,
      render: (row) => dateTimeText(row.accepted_at),
    },
    {
      key: "blockers",
      header: ct("customers.handover.readiness"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.blockers_snapshot.length,
    },
  ];

  const items = checklistItems(checklist.data);
  const rows = handovers.data?.results ?? [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPanel title={ct("customers.handover.title")}>
        {handovers.error ? (
          <CustomersErrorState
            message={errors.message(handovers.error)}
            requestId={errors.requestId(handovers.error)}
            onRetry={handovers.reload}
            compact
          />
        ) : null}

        {!handovers.loading && rows.length === 0 && handovers.error === null ? (
          <CustomersEmptyState compact />
        ) : (
          <CustomersTable
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            caption={ct("customers.handover.caption")}
            loading={handovers.loading}
          />
        )}
      </CustomersPanel>

      {selected === null ? null : (
        <>
          {/* --- омодагӣ --- */}
          <CustomersPanel
            title={ct("customers.handover.readiness")}
            actions={
              canManage ? (
                <>
                  <button
                    type="button"
                    className="bh-btn"
                    data-variant="secondary"
                    onClick={() => setDialog("schedule")}
                  >
                    {ct("customers.handover.schedule")}
                  </button>
                  <button
                    type="button"
                    className="bh-btn"
                    data-variant="secondary"
                    onClick={() => {
                      setToStatus(selected.status);
                      setDialog("transition");
                    }}
                  >
                    {ct("customers.handover.transition")}
                  </button>
                  <button
                    type="button"
                    className="bh-btn"
                    data-variant="secondary"
                    onClick={() => setDialog("accept")}
                  >
                    {ct("customers.handover.accept")}
                  </button>
                </>
              ) : null
            }
          >
            {readiness.error ? (
              <CustomersErrorState
                message={errors.message(readiness.error)}
                onRetry={readiness.reload}
                compact
              />
            ) : readiness.data === null ? (
              <p className="muted" style={{ margin: 0 }}>
                {ct("customers.common.loading")}
              </p>
            ) : (
              <div className="stack" style={{ gap: 8 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  {readiness.data.ready ? (
                    <IconSuccess size={18} style={{ color: customersColors.positive }} />
                  ) : (
                    <IconWarning size={18} style={{ color: customersColors.warning }} />
                  )}
                <CustomersStatusBadge
                  label={ct(
                    readiness.data.ready
                      ? "customerPortal.handover.readiness.ready"
                      : "customerPortal.handover.readiness.notReady"
                  )}
                  tone={readiness.data.ready ? "success" : "warning"}
                />
                </span>

                {readiness.data.blockers.length === 0 ? null : (
                  <ul className="bhcu-checklist">
                    {readiness.data.blockers.map((blocker) => (
                      <li key={blocker.code} data-tone="danger">
                        <IconWarning size={16} />
                        <span>
                          {`${ct(`${CUSTOMERS_NAMESPACES.handoverBlocker}.${blocker.code}`)} — ${blocker.message}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {readiness.data.warnings.length === 0 ? null : (
                  <div className="stack" style={{ gap: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>
                      {ct("customers.handover.warnings")}
                    </span>
                    <ul className="bhcu-checklist">
                      {readiness.data.warnings.map((warning) => (
                        <li key={warning.code} data-tone="warning">
                          <IconInfo size={16} />
                          <span>{warning.message}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </CustomersPanel>

          {/* --- вохӯриҳо --- */}
          <CustomersPanel title={ct("customers.handover.appointments")}>
            {appointments.data === null || appointments.data.length === 0 ? (
              <CustomersEmptyState compact />
            ) : (
              <ul className="stack" style={{ gap: 6, listStyle: "none", margin: 0, padding: 0 }}>
                {appointments.data.map((appointment) => (
                  <li key={appointment.id} className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span>{dateTimeText(appointment.scheduled_at)}</span>
                    <span className="muted">{appointment.location}</span>
                    <CustomersStatusBadge
                      code={appointment.status}
                      namespace={CUSTOMERS_NAMESPACES.handoverAppointmentStatus}
                      withDot={false}
                    />
                  </li>
                ))}
              </ul>
            )}
          </CustomersPanel>

          {/* --- рӯйхати санҷиш --- */}
          <CustomersPanel
            title={ct("customers.handover.checklist")}
            actions={
              canManage && !hasChecklist(checklist.data) ? (
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="primary"
                  onClick={() => void createChecklist.mutate()}
                  disabled={createChecklist.loading}
                >
                  {ct("customers.handover.createChecklist")}
                </button>
              ) : null
            }
          >
            {!canManage ? (
              <CustomersErrorState
                variant="forbidden"
                message={ct("customers.handover.needManage")}
                requiredPermission={CUSTOMERS_PERMISSIONS.manageHandover}
                compact
              />
            ) : checklist.error ? (
              <CustomersErrorState
                message={errors.message(checklist.error)}
                onRetry={checklist.reload}
                compact
              />
            ) : items.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                {ct("customers.handover.checklistMissing")}
              </p>
            ) : (
              <ul className="stack" style={{ gap: 6, listStyle: "none", margin: 0, padding: 0 }}>
                {items.map((item) => (
                  <li key={item.id} className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span style={{ minWidth: 200 }}>{item.title}</span>
                    <CustomersStatusBadge
                      code={item.result}
                      namespace={CUSTOMERS_NAMESPACES.handoverResult}
                      toneMap={CHECKLIST_RESULT_TONES}
                      withDot={false}
                    />
                    {item.requires_reading && item.reading_value !== "" ? (
                      <span className="muted">{item.reading_value}</span>
                    ) : null}
                    <button
                      type="button"
                      className="bh-btn"
                      data-variant="secondary"
                      onClick={() => {
                        setItemId(item.id);
                        setResult(item.result === "pending" ? "ok" : item.result);
                        setReading(item.reading_value);
                        setDialog("result");
                      }}
                    >
                      {ct("customers.handover.setResult")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CustomersPanel>

          {/* --- санади қабул --- */}
          <CustomersPanel title={ct("customers.handover.accept")}>
            {isNotFoundError(acceptance.error) || acceptance.data === null ? (
              <p className="muted" style={{ margin: 0 }}>
                {ct("customers.handover.acceptanceMissing")}
              </p>
            ) : (
              <CustomersDefinitionList>
                <CustomersDefinition label={ct("customers.handover.customerAccepted")}>
                  {acceptance.data.accepted_by_customer
                    ? dateTimeText(acceptance.data.accepted_by_customer_at)
                    : ct("customers.common.no")}
                </CustomersDefinition>
                <CustomersDefinition label={ct("customers.handover.staffAccepted")}>
                  {acceptance.data.accepted_by_staff
                    ? dateTimeText(acceptance.data.accepted_by_staff_at)
                    : ct("customers.common.no")}
                </CustomersDefinition>
              </CustomersDefinitionList>
            )}
          </CustomersPanel>
        </>
      )}

      {/* --- таъини вохӯрӣ --- */}
      <CustomersDialog
        open={dialog === "schedule"}
        title={ct("customers.handover.schedule")}
        pending={schedule.loading}
        error={schedule.error ? errors.message(schedule.error) : null}
        confirmDisabled={scheduledAt === ""}
        onConfirm={() => void schedule.mutate()}
        onCancel={() => setDialog("none")}
      >
        <CustomersField
          label={ct("customers.handover.scheduledAt")}
          htmlFor="customers-handover-at"
          required
          error={errors.fieldErrors(schedule.error).scheduled_at}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-handover-at"
              type="datetime-local"
              value={scheduledAt}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setScheduledAt(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField label={ct("customers.handover.location")} htmlFor="customers-handover-place">
          {({ describedBy }) => (
            <input
              id="customers-handover-place"
              value={location}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setLocation(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- гузариши ҳолат --- */}
      <CustomersDialog
        open={dialog === "transition"}
        title={ct("customers.handover.transition")}
        pending={transition.loading}
        error={transition.error ? errors.message(transition.error) : null}
        onConfirm={() => void transition.mutate()}
        onCancel={() => setDialog("none")}
      >
        <CustomersField label={ct("customers.field.toStatus")} htmlFor="customers-handover-to">
          {({ describedBy }) => (
            <select
              id="customers-handover-to"
              value={toStatus}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setToStatus(event.target.value as HandoverStatus)}
            >
              {HANDOVER_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.handoverStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-handover-reason"
          error={errors.fieldErrors(transition.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-handover-reason"
              rows={2}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- қабули тарафи корманд --- */}
      <CustomersDialog
        open={dialog === "accept"}
        title={ct("customers.handover.accept")}
        message={ct("customers.handover.acceptHint")}
        pending={accept.loading}
        error={accept.error ? errors.message(accept.error) : null}
        onConfirm={() => void accept.mutate()}
        onCancel={() => setDialog("none")}
      >
        <CustomersField label={ct("customers.field.notes")} htmlFor="customers-handover-note">
          {({ describedBy }) => (
            <textarea
              id="customers-handover-note"
              rows={2}
              value={note}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- натиҷаи сатри рӯйхат --- */}
      <CustomersDialog
        open={dialog === "result"}
        title={ct("customers.handover.setResult")}
        pending={setChecklistResult.loading}
        error={setChecklistResult.error ? errors.message(setChecklistResult.error) : null}
        onConfirm={() => void setChecklistResult.mutate()}
        onCancel={() => setDialog("none")}
      >
        <CustomersField label={ct("customers.handover.result")} htmlFor="customers-checklist-result">
          {({ describedBy }) => (
            <select
              id="customers-checklist-result"
              value={result}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setResult(event.target.value as HandoverChecklistResult)}
            >
              {HANDOVER_CHECKLIST_RESULTS.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.handoverResult}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField label={ct("customers.handover.reading")} htmlFor="customers-checklist-reading">
          {({ describedBy }) => (
            <input
              id="customers-checklist-reading"
              value={reading}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setReading(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      <CustomersVersionConflictDialog
        error={schedule.error ?? transition.error ?? accept.error}
        onReload={() => {
          schedule.reset();
          transition.reset();
          accept.reset();
          setDialog("none");
          handovers.reload();
        }}
        onDismiss={() => {
          schedule.reset();
          transition.reset();
          accept.reset();
        }}
      />
    </div>
  );
}
