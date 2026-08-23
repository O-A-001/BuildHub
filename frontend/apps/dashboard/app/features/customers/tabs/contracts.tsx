"use client";

// Таби «Шартномаҳо» (§76): рӯйхат, гузариши ҳолат ва версияи НАВ.
//
// *** ВЕРСИЯИ НАВ САТРИ НАВ МЕСОЗАД ***
// `POST …/version/` шартномаи НАВРО бармегардонад (`supersedes` ба кӯҳна
// ишора мекунад), бинобар ин пас аз он рӯйхат пурра аз нав хонда мешавад —
// навсозии «дар ҷой» сатри кӯҳнаро бо ID-и нав иваз мекард.
//
// Сабаби версия ҲАТМист (`ContractVersionBody.reason`) — тугмаи тасдиқ то
// пур кардани он баста аст.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  CONTRACT_STATUSES,
  type ContractStatus,
  type StaffCustomerContract,
  type UUID,
} from "@buildhub/types";
import {
  CONTRACT_STATUS_TONES,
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
  controlStyle,
  dateText,
  moneyText,
  toQuery,
  useCustomersError,
  useCustomersList,
  useCustomersMutation,
  useCustomersText,
  type CustomersColumn,
} from "../shared";

const CONTRACT_FILTER_DEFAULTS = { status: "", contract_type: "" };
type ContractFilterValues = typeof CONTRACT_FILTER_DEFAULTS;

export interface CustomerContractsTabProps {
  customerId: UUID;
}

export function CustomerContractsTab({ customerId }: CustomerContractsTabProps) {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manageContracts);

  const [transitionTarget, setTransitionTarget] = useState<StaffCustomerContract | null>(null);
  const [versionTarget, setVersionTarget] = useState<StaffCustomerContract | null>(null);
  const [toStatus, setToStatus] = useState<ContractStatus>("prepared");
  const [reason, setReason] = useState("");
  const [versionReason, setVersionReason] = useState("");

  const list = useCustomersList<StaffCustomerContract, ContractFilterValues>({
    defaults: CONTRACT_FILTER_DEFAULTS,
    prefix: "ct",
    fetch: (params) =>
      client.customerPortal.staff.contracts.list(toQuery({ ...params, customer: customerId })),
  });

  const transition = useCustomersMutation(
    () =>
      client.customerPortal.staff.contracts.transition(
        transitionTarget?.id ?? "",
        { to_status: toStatus, reason },
        transitionTarget?.row_version ?? 0
      ),
    {
      onSuccess: () => {
        setTransitionTarget(null);
        setReason("");
        list.reload();
      },
    }
  );

  const newVersion = useCustomersMutation(
    () =>
      client.customerPortal.staff.contracts.version(
        versionTarget?.id ?? "",
        { reason: versionReason },
        versionTarget?.row_version ?? 0
      ),
    {
      onSuccess: () => {
        setVersionTarget(null);
        setVersionReason("");
        list.reload();
      },
    }
  );

  const columns: ReadonlyArray<CustomersColumn<StaffCustomerContract>> = [
    {
      key: "contract_number",
      header: ct("customers.contracts.number"),
      render: (row) => row.contract_number,
    },
    {
      key: "contract_type",
      header: ct("customers.contracts.type"),
      hideOnMobile: true,
      render: (row) => ct(`${CUSTOMERS_NAMESPACES.contractType}.${row.contract_type}`),
    },
    {
      key: "status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.status}
          namespace={CUSTOMERS_NAMESPACES.contractStatus}
          toneMap={CONTRACT_STATUS_TONES}
        />
      ),
    },
    {
      key: "contract_value",
      header: ct("customers.contracts.value"),
      numeric: true,
      render: (row) => moneyText(row.contract_value, row.currency),
    },
    {
      key: "version",
      header: ct("customers.contracts.version"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.version,
    },
    {
      key: "signed_date",
      header: ct("customers.contracts.signedDate"),
      hideOnMobile: true,
      render: (row) => dateText(row.signed_date),
    },
    {
      key: "documents_count",
      header: ct("customers.contracts.documents"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.documents_count,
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
                setTransitionTarget(row);
                setToStatus(row.status);
              }}
            >
              {ct("customers.contracts.transition")}
            </button>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              onClick={() => setVersionTarget(row)}
            >
              {ct("customers.contracts.newVersion")}
            </button>
          </span>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPanel title={ct("customers.contracts.title")}>
        <div className="bhcu-grid-3">
          <CustomersField label={ct("customers.field.status")} htmlFor="customers-contract-status">
            {({ describedBy }) => (
              <select
                id="customers-contract-status"
                value={String(list.filters.status)}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => list.setFilters({ status: event.target.value })}
              >
                <option value="">{ct("customers.common.all")}</option>
                {CONTRACT_STATUSES.map((code) => (
                  <option key={code} value={code}>
                    {ct(`${CUSTOMERS_NAMESPACES.contractStatus}.${code}`)}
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
            caption={ct("customers.contracts.caption")}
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

      <CustomersDialog
        open={transitionTarget !== null}
        title={ct("customers.contracts.transition")}
        pending={transition.loading}
        error={transition.error ? errors.message(transition.error) : null}
        onConfirm={() => void transition.mutate()}
        onCancel={() => setTransitionTarget(null)}
      >
        <CustomersField label={ct("customers.field.toStatus")} htmlFor="customers-contract-to">
          {({ describedBy }) => (
            <select
              id="customers-contract-to"
              value={toStatus}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setToStatus(event.target.value as ContractStatus)}
            >
              {CONTRACT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.contractStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-contract-reason"
          error={errors.fieldErrors(transition.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-contract-reason"
              rows={2}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      <CustomersDialog
        open={versionTarget !== null}
        title={ct("customers.contracts.newVersion")}
        pending={newVersion.loading}
        error={newVersion.error ? errors.message(newVersion.error) : null}
        confirmDisabled={versionReason.trim() === ""}
        onConfirm={() => void newVersion.mutate()}
        onCancel={() => setVersionTarget(null)}
      >
        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-contract-version-reason"
          hint={ct("customers.contracts.versionReasonHint")}
          required
          error={errors.fieldErrors(newVersion.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-contract-version-reason"
              rows={2}
              value={versionReason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setVersionReason(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      <CustomersVersionConflictDialog
        error={transition.error ?? newVersion.error}
        onReload={() => {
          transition.reset();
          newVersion.reset();
          setTransitionTarget(null);
          setVersionTarget(null);
          list.reload();
        }}
        onDismiss={() => {
          transition.reset();
          newVersion.reset();
        }}
      />
    </div>
  );
}
