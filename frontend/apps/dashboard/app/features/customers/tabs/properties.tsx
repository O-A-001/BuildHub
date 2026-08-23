"use client";

// Таби «Объектҳо» (§76): алоқаҳои муштарӣ ↔ квартира.
//
// *** ЧАРО ГЕЙТ `customers.manage`, НА `customers.view` ***
// Дар backend `CustomerViewSet.required_permissions["properties"]` маҳз
// `MANAGE_PERMISSION` аст — яъне ҳатто ХОНДАНи рӯйхат иҷозати идора мехоҳад.
// Гейти UI ҳамонро такрор мекунад, вагарна таб холӣ мешуд ва 403-и хомӯш
// медод.
//
// Матритсаи гузариш дар `services_property.transition_property` аст —
// frontend онро ТАКРОР НАМЕКУНАД: рӯйхати пурраи ҳолатҳо дода мешавад ва
// қарори «мумкин/мумкин нест» аз они сервер аст.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  PROPERTY_LINK_STATUSES,
  PROPERTY_ROLES,
  type PropertyLinkStatus,
  type PropertyRole,
  type StaffCustomerPropertyLink,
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
  PROPERTY_LINK_STATUS_TONES,
  controlStyle,
  useCustomersError,
  useCustomersMutation,
  useCustomersQuery,
  useCustomersText,
  type CustomersColumn,
} from "../shared";

export interface CustomerPropertiesTabProps {
  customerId: UUID;
}

export function CustomerPropertiesTab({ customerId }: CustomerPropertiesTabProps) {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manage);

  const [addOpen, setAddOpen] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [role, setRole] = useState<PropertyRole>("buyer");
  const [createStatus, setCreateStatus] = useState<PropertyLinkStatus>("reserved");
  const [share, setShare] = useState("");

  const [target, setTarget] = useState<StaffCustomerPropertyLink | null>(null);
  const [toStatus, setToStatus] = useState<PropertyLinkStatus>("contracted");
  const [reason, setReason] = useState("");

  const links = useCustomersQuery(
    () => client.customerPortal.staff.properties.list(customerId),
    { enabled: canManage, deps: [customerId] }
  );

  const create = useCustomersMutation(
    () =>
      client.customerPortal.staff.properties.create(customerId, {
        unit: unitId,
        role,
        status: createStatus,
        share_percent: share === "" ? null : share,
      }),
    {
      onSuccess: () => {
        setAddOpen(false);
        setUnitId("");
        setShare("");
        links.reload();
      },
    }
  );

  const transition = useCustomersMutation(
    () =>
      client.customerPortal.staff.properties.transition(
        customerId,
        target?.id ?? "",
        { to_status: toStatus, reason },
        target?.row_version ?? 0
      ),
    {
      onSuccess: () => {
        setTarget(null);
        setReason("");
        links.reload();
      },
    }
  );

  if (!canManage) {
    return (
      <CustomersErrorState
        variant="forbidden"
        message={ct("customers.properties.needManage")}
        requiredPermission={CUSTOMERS_PERMISSIONS.manage}
        compact
      />
    );
  }

  const rows = links.data?.results ?? [];

  const columns: ReadonlyArray<CustomersColumn<StaffCustomerPropertyLink>> = [
    {
      key: "unit",
      header: ct("customers.field.unit"),
      render: (row) => (row.unit_number === "" ? row.unit : row.unit_number),
    },
    {
      key: "project",
      header: ct("customers.field.project"),
      hideOnMobile: true,
      render: (row) => (row.project_name === "" ? "—" : row.project_name),
    },
    {
      key: "role",
      header: ct("customers.field.role"),
      render: (row) => ct(`${CUSTOMERS_NAMESPACES.propertyRole}.${row.role}`),
    },
    {
      key: "status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.status}
          namespace={CUSTOMERS_NAMESPACES.propertyStatus}
          toneMap={PROPERTY_LINK_STATUS_TONES}
        />
      ),
    },
    {
      key: "share",
      header: ct("customers.field.share"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => row.share_percent ?? "—",
    },
    {
      key: "actions",
      header: ct("customers.field.actions"),
      render: (row) => (
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          onClick={() => {
            setTarget(row);
            setToStatus(row.status);
          }}
        >
          {ct("customers.properties.transition")}
        </button>
      ),
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPanel
        title={ct("customers.properties.title")}
        actions={
          <button type="button" className="bh-btn" data-variant="primary" onClick={() => setAddOpen(true)}>
            {ct("customers.properties.add")}
          </button>
        }
      >
        {links.error ? (
          <CustomersErrorState
            message={errors.message(links.error)}
            requestId={errors.requestId(links.error)}
            onRetry={links.reload}
            compact
          />
        ) : null}

        {!links.loading && rows.length === 0 && links.error === null ? (
          <CustomersEmptyState compact />
        ) : (
          <CustomersTable
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            caption={ct("customers.properties.caption")}
            loading={links.loading}
          />
        )}
      </CustomersPanel>

      <CustomersDialog
        open={addOpen}
        title={ct("customers.properties.add")}
        pending={create.loading}
        error={create.error ? errors.message(create.error) : null}
        confirmDisabled={unitId.trim() === ""}
        onConfirm={() => void create.mutate()}
        onCancel={() => setAddOpen(false)}
      >
        <CustomersField
          label={ct("customers.properties.unitId")}
          htmlFor="customers-link-unit"
          required
          error={errors.fieldErrors(create.error).unit}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-link-unit"
              value={unitId}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setUnitId(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField label={ct("customers.field.role")} htmlFor="customers-link-role">
          {({ describedBy }) => (
            <select
              id="customers-link-role"
              value={role}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setRole(event.target.value as PropertyRole)}
            >
              {PROPERTY_ROLES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.propertyRole}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField label={ct("customers.field.status")} htmlFor="customers-link-status">
          {({ describedBy }) => (
            <select
              id="customers-link-status"
              value={createStatus}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setCreateStatus(event.target.value as PropertyLinkStatus)}
            >
              {PROPERTY_LINK_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.propertyStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField label={ct("customers.field.share")} htmlFor="customers-link-share">
          {({ describedBy }) => (
            <input
              id="customers-link-share"
              inputMode="decimal"
              value={share}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setShare(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      <CustomersDialog
        open={target !== null}
        title={ct("customers.properties.transition")}
        pending={transition.loading}
        error={transition.error ? errors.message(transition.error) : null}
        onConfirm={() => void transition.mutate()}
        onCancel={() => setTarget(null)}
      >
        <CustomersField label={ct("customers.field.toStatus")} htmlFor="customers-link-to-status">
          {({ describedBy }) => (
            <select
              id="customers-link-to-status"
              value={toStatus}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setToStatus(event.target.value as PropertyLinkStatus)}
            >
              {PROPERTY_LINK_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.propertyStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-link-reason"
          error={errors.fieldErrors(transition.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-link-reason"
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
        error={transition.error}
        onReload={() => {
          transition.reset();
          setTarget(null);
          links.reload();
        }}
        onDismiss={() => transition.reset()}
      />
    </div>
  );
}
