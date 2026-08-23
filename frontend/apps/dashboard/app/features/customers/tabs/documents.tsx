"use client";

// Таби «Ҳуҷҷатҳо» (§76): рӯйхат ва тағйири НАМОЁНӢ.
//
// *** ЧАРО ИН ҶО БОРКУНӢ НЕСТ ***
// `POST /customers/documents/` майдони `file: UUID`-и АЛЛАКАЙ боршударо
// мегирад — presign/complete-и файл дар домени `/files/` зиндагӣ мекунад ва
// ба ин мавҷ дохил намешавад. Экрани корманд ҳоло намоёниро идора мекунад,
// ки ЯГОНА роҳи кушодани ҳуҷҷат ба муштарӣ аст (`PATCH` дар backend нест).

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  DOCUMENT_TYPES,
  DOCUMENT_VISIBILITIES,
  type DocumentVisibility,
  type StaffCustomerDocument,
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
  DOCUMENT_VISIBILITY_TONES,
  controlStyle,
  dateText,
  toQuery,
  useCustomersError,
  useCustomersList,
  useCustomersMutation,
  useCustomersText,
  type CustomersColumn,
} from "../shared";

const DOCUMENT_FILTER_DEFAULTS = { document_type: "", visibility: "" };
type DocumentFilterValues = typeof DOCUMENT_FILTER_DEFAULTS;

export interface CustomerDocumentsTabProps {
  customerId: UUID;
}

export function CustomerDocumentsTab({ customerId }: CustomerDocumentsTabProps) {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manageDocuments);

  const [target, setTarget] = useState<StaffCustomerDocument | null>(null);
  const [visibility, setVisibility] = useState<DocumentVisibility>("customer_visible");

  const list = useCustomersList<StaffCustomerDocument, DocumentFilterValues>({
    defaults: DOCUMENT_FILTER_DEFAULTS,
    prefix: "doc",
    fetch: (params) =>
      client.customerPortal.staff.documents.list(toQuery({ ...params, customer: customerId })),
  });

  const change = useCustomersMutation(
    () =>
      client.customerPortal.staff.documents.visibility(
        target?.id ?? "",
        { visibility },
        target?.row_version ?? 0
      ),
    {
      onSuccess: () => {
        setTarget(null);
        list.reload();
      },
    }
  );

  const columns: ReadonlyArray<CustomersColumn<StaffCustomerDocument>> = [
    {
      key: "title",
      header: ct("customers.documents.name"),
      render: (row) => (row.title === "" ? row.filename : row.title),
    },
    {
      key: "document_type",
      header: ct("customers.documents.type"),
      hideOnMobile: true,
      render: (row) => ct(`${CUSTOMERS_NAMESPACES.documentType}.${row.document_type}`),
    },
    {
      key: "visibility",
      header: ct("customers.documents.visibility"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.visibility}
          namespace={CUSTOMERS_NAMESPACES.documentVisibility}
          toneMap={DOCUMENT_VISIBILITY_TONES}
        />
      ),
    },
    {
      key: "issued_at",
      header: ct("customers.field.date"),
      hideOnMobile: true,
      render: (row) => dateText(row.issued_at),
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
              setTarget(row);
              setVisibility(row.visibility);
            }}
          >
            {ct("customers.documents.changeVisibility")}
          </button>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPanel title={ct("customers.documents.title")}>
        <div className="bhcu-grid-3">
          <CustomersField label={ct("customers.documents.type")} htmlFor="customers-document-type">
            {({ describedBy }) => (
              <select
                id="customers-document-type"
                value={String(list.filters.document_type)}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => list.setFilters({ document_type: event.target.value })}
              >
                <option value="">{ct("customers.common.all")}</option>
                {DOCUMENT_TYPES.map((code) => (
                  <option key={code} value={code}>
                    {ct(`${CUSTOMERS_NAMESPACES.documentType}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </CustomersField>

          <CustomersField
            label={ct("customers.documents.visibility")}
            htmlFor="customers-document-visibility"
          >
            {({ describedBy }) => (
              <select
                id="customers-document-visibility"
                value={String(list.filters.visibility)}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => list.setFilters({ visibility: event.target.value })}
              >
                <option value="">{ct("customers.common.all")}</option>
                {DOCUMENT_VISIBILITIES.map((code) => (
                  <option key={code} value={code}>
                    {ct(`${CUSTOMERS_NAMESPACES.documentVisibility}.${code}`)}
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
            caption={ct("customers.documents.caption")}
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
        open={target !== null}
        title={ct("customers.documents.changeVisibility")}
        message={ct("customers.documents.visibilityHint")}
        pending={change.loading}
        error={change.error ? errors.message(change.error) : null}
        onConfirm={() => void change.mutate()}
        onCancel={() => setTarget(null)}
      >
        <CustomersField
          label={ct("customers.documents.visibility")}
          htmlFor="customers-document-new-visibility"
        >
          {({ describedBy }) => (
            <select
              id="customers-document-new-visibility"
              value={visibility}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setVisibility(event.target.value as DocumentVisibility)}
            >
              {DOCUMENT_VISIBILITIES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.documentVisibility}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>
      </CustomersDialog>

      <CustomersVersionConflictDialog
        error={change.error}
        onReload={() => {
          change.reset();
          setTarget(null);
          list.reload();
        }}
        onDismiss={() => change.reset()}
      />
    </div>
  );
}
