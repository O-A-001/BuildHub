"use client";

// Таби «Дархостҳо» (§76, §77): рӯйхат, мукотиба, таъинот ва гузариши ҳолат.
//
// *** ЧАРО МУКОТИБА ГЕЙТИ `customers.manage_requests` ДОРАД ***
// Дар backend `CustomerRequestViewSet.required_permissions["messages"]` маҳз
// `MANAGE_REQUESTS` аст — ҳатто ХОНДАНи паёмҳо иҷозати идора мехоҳад
// (мукотиба матни шахсии муштариро дар бар мегирад).
//
// *** ПАЁМ ВЕРСИЯ НАМЕБАРАД ***
// `CustomerRequestMessageCreateSerializer` танҳо `body`/`files` дорад: паём
// сатри НАВ месозад ва сатри мавҷударо тағйир намедиҳад. Аз ин рӯ дар ин
// амал `expected_version` нест — ва ин камбудӣ нест.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  REQUEST_PRIORITIES,
  REQUEST_STATUSES,
  type RequestStatus,
  type StaffCustomerRequest,
  type UUID,
} from "@buildhub/types";
import {
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CustomersDialog,
  CustomersEmptyState,
  CustomersErrorState,
  CustomersField,
  CustomersPagination,
  CustomersPanel,
  CustomersStatusBadge,
  CustomersTable,
  CustomersVersionConflictDialog,
  REQUEST_PRIORITY_TONES,
  REQUEST_STATUS_TONES,
  controlStyle,
  dateTimeText,
  toQuery,
  useCustomersError,
  useCustomersList,
  useCustomersMutation,
  useCustomersQuery,
  useCustomersText,
  type CustomersColumn,
} from "../shared";

const REQUEST_FILTER_DEFAULTS = { status: "", priority: "" };
type RequestFilterValues = typeof REQUEST_FILTER_DEFAULTS;

export interface CustomerRequestsTabProps {
  customerId: UUID;
}

type OpenDialog = "none" | "reply" | "assign" | "transition";

export function CustomerRequestsTab({ customerId }: CustomerRequestsTabProps) {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manageRequests);

  const [selected, setSelected] = useState<StaffCustomerRequest | null>(null);
  const [dialog, setDialog] = useState<OpenDialog>("none");
  const [body, setBody] = useState("");
  const [assignee, setAssignee] = useState("");
  const [toStatus, setToStatus] = useState<RequestStatus>("in_progress");
  const [reason, setReason] = useState("");

  const list = useCustomersList<StaffCustomerRequest, RequestFilterValues>({
    defaults: REQUEST_FILTER_DEFAULTS,
    prefix: "rq",
    fetch: (params) =>
      client.customerPortal.staff.requests.list(toQuery({ ...params, customer: customerId })),
  });

  const messages = useCustomersQuery(
    () => client.customerPortal.staff.requests.messages(selected?.id ?? ""),
    { enabled: selected !== null && canManage, deps: [selected?.id ?? ""] }
  );

  const closeDialog = () => {
    setDialog("none");
    setReason("");
  };

  const sendMessage = useCustomersMutation(
    () => client.customerPortal.staff.requests.sendMessage(selected?.id ?? "", { body }),
    {
      onSuccess: () => {
        closeDialog();
        setBody("");
        messages.reload();
        list.reload();
      },
    }
  );

  const assign = useCustomersMutation(
    () =>
      client.customerPortal.staff.requests.assign(
        selected?.id ?? "",
        { assigned_to: assignee.trim() === "" ? null : assignee.trim() },
        selected?.row_version ?? 0
      ),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
    }
  );

  const transition = useCustomersMutation(
    () =>
      client.customerPortal.staff.requests.transition(
        selected?.id ?? "",
        { to_status: toStatus, reason },
        selected?.row_version ?? 0
      ),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
    }
  );

  const columns: ReadonlyArray<CustomersColumn<StaffCustomerRequest>> = [
    {
      key: "request_number",
      header: ct("customers.requests.number"),
      render: (row) => (
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          aria-pressed={selected?.id === row.id}
          onClick={() => setSelected(row)}
        >
          {row.request_number}
        </button>
      ),
    },
    { key: "subject", header: ct("customers.requests.subject"), render: (row) => row.subject },
    {
      key: "status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.status}
          namespace={CUSTOMERS_NAMESPACES.requestStatus}
          toneMap={REQUEST_STATUS_TONES}
        />
      ),
    },
    {
      key: "priority",
      header: ct("customers.requests.priority"),
      hideOnMobile: true,
      render: (row) => (
        <CustomersStatusBadge
          code={row.priority}
          namespace={CUSTOMERS_NAMESPACES.requestPriority}
          toneMap={REQUEST_PRIORITY_TONES}
          withDot={false}
        />
      ),
    },
    {
      key: "unread_for_staff",
      header: ct("customers.requests.unread"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.unread_for_staff,
    },
    {
      key: "last_message_at",
      header: ct("customers.field.date"),
      hideOnMobile: true,
      render: (row) => dateTimeText(row.last_message_at),
    },
  ];

  const messageRows = messages.data?.results ?? [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPanel title={ct("customers.requests.title")}>
        <div className="bhcu-grid-3">
          <CustomersField label={ct("customers.field.status")} htmlFor="customers-request-status">
            {({ describedBy }) => (
              <select
                id="customers-request-status"
                value={String(list.filters.status)}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => list.setFilters({ status: event.target.value })}
              >
                <option value="">{ct("customers.common.all")}</option>
                {REQUEST_STATUSES.map((code) => (
                  <option key={code} value={code}>
                    {ct(`${CUSTOMERS_NAMESPACES.requestStatus}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </CustomersField>

          <CustomersField
            label={ct("customers.requests.priority")}
            htmlFor="customers-request-priority"
          >
            {({ describedBy }) => (
              <select
                id="customers-request-priority"
                value={String(list.filters.priority)}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => list.setFilters({ priority: event.target.value })}
              >
                <option value="">{ct("customers.common.all")}</option>
                {REQUEST_PRIORITIES.map((code) => (
                  <option key={code} value={code}>
                    {ct(`${CUSTOMERS_NAMESPACES.requestPriority}.${code}`)}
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

        {!list.loading && list.items.length === 0 && list.error === null ? (
          <CustomersEmptyState compact variant={list.hasActiveFilters ? "noResults" : "empty"} />
        ) : (
          <CustomersTable
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            caption={ct("customers.requests.caption")}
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

      {selected !== null ? (
        <CustomersPanel
          title={`${ct("customers.requests.messages")} — ${selected.request_number}`}
          actions={
            canManage ? (
              <>
                <button type="button" className="bh-btn" data-variant="primary" onClick={() => setDialog("reply")}>
                  {ct("customers.requests.reply")}
                </button>
                <button type="button" className="bh-btn" data-variant="secondary" onClick={() => setDialog("assign")}>
                  {ct("customers.requests.assign")}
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
                  {ct("customers.requests.transition")}
                </button>
              </>
            ) : null
          }
        >
          {!canManage ? (
            <CustomersErrorState
              variant="forbidden"
              message={ct("customers.requests.needManage")}
              requiredPermission={CUSTOMERS_PERMISSIONS.manageRequests}
              compact
            />
          ) : messages.error ? (
            <CustomersErrorState
              message={errors.message(messages.error)}
              requestId={errors.requestId(messages.error)}
              onRetry={messages.reload}
              compact
            />
          ) : messageRows.length === 0 && !messages.loading ? (
            <CustomersEmptyState compact />
          ) : (
            <ol className="stack" style={{ gap: 10, listStyle: "none", margin: 0, padding: 0 }}>
              {messageRows.map((message) => (
                <li key={message.id} className="stack" style={{ gap: 2 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>
                    {`${ct(`customers.requests.author.${message.author_kind}`)} · ${dateTimeText(
                      message.created_at
                    )}`}
                  </span>
                  <span>{message.body}</span>
                </li>
              ))}
            </ol>
          )}
        </CustomersPanel>
      ) : null}

      {/* --- ҷавоб --- */}
      <CustomersDialog
        open={dialog === "reply"}
        title={ct("customers.requests.reply")}
        pending={sendMessage.loading}
        error={sendMessage.error ? errors.message(sendMessage.error) : null}
        confirmDisabled={body.trim() === ""}
        onConfirm={() => void sendMessage.mutate()}
        onCancel={closeDialog}
      >
        <CustomersField
          label={ct("customers.requests.messageBody")}
          htmlFor="customers-request-body"
          required
          error={errors.fieldErrors(sendMessage.error).body}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-request-body"
              rows={4}
              value={body}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setBody(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- таъинот --- */}
      <CustomersDialog
        open={dialog === "assign"}
        title={ct("customers.requests.assign")}
        pending={assign.loading}
        error={assign.error ? errors.message(assign.error) : null}
        onConfirm={() => void assign.mutate()}
        onCancel={closeDialog}
      >
        <CustomersField
          label={ct("customers.requests.assignee")}
          htmlFor="customers-request-assignee"
          hint={ct("customers.requests.assigneeHint")}
          error={errors.fieldErrors(assign.error).assigned_to}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-request-assignee"
              value={assignee}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setAssignee(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- гузариши ҳолат --- */}
      <CustomersDialog
        open={dialog === "transition"}
        title={ct("customers.requests.transition")}
        pending={transition.loading}
        error={transition.error ? errors.message(transition.error) : null}
        onConfirm={() => void transition.mutate()}
        onCancel={closeDialog}
      >
        <CustomersField label={ct("customers.field.toStatus")} htmlFor="customers-request-to">
          {({ describedBy }) => (
            <select
              id="customers-request-to"
              value={toStatus}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setToStatus(event.target.value as RequestStatus)}
            >
              {REQUEST_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.requestStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-request-reason"
          error={errors.fieldErrors(transition.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-request-reason"
              rows={2}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      <CustomersVersionConflictDialog
        error={assign.error ?? transition.error}
        onReload={() => {
          assign.reset();
          transition.reset();
          closeDialog();
          list.reload();
        }}
        onDismiss={() => {
          assign.reset();
          transition.reset();
        }}
      />
    </div>
  );
}
