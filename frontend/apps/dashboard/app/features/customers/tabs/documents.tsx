"use client";

// Таби «Ҳуҷҷатҳо» (§76): боркунӣ, рӯйхат ва тағйири НАМОЁНӢ.
//
// *** ЧАРО БОРКУНӢ АКНУН ИН ҶОСТ ***
// Пештар боркунӣ «ба мавҷи оянда» гузошта шуда буд. Вале гузариши шартнома
// ба «имзошуда» САНАДИ боршударо талаб мекунад (`_ensure_signature_evidence`
// дар backend) — бе ин панел корбари UI шартномаро ҳеҷ гоҳ имзошуда карда
// наметавонист (чени зинда). Файл аз pipeline-и `/files/` мегузарад
// (presign → PUT → complete), баъд `POST /customers/documents/` UUID-и онро
// мегирад.

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  DOCUMENT_TYPES,
  DOCUMENT_VISIBILITIES,
  type DocumentType,
  type DocumentVisibility,
  type StaffCustomerContract,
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

  // --- боркунии ҳуҷҷати нав --------------------------------------------------
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadType, setUploadType] = useState<DocumentType>("contract");
  const [uploadContract, setUploadContract] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadNote, setUploadNote] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [contracts, setContracts] = useState<readonly StaffCustomerContract[]>([]);

  useEffect(() => {
    if (!canManage) return;
    let alive = true;
    client.customerPortal.staff.contracts
      .list(toQuery({ customer: customerId }))
      .then((page) => {
        if (alive) setContracts(page.results);
      })
      .catch(() => {
        // Рӯйхати шартномаҳо танҳо интихоби ихтиёрист — нокомиаш боркуниро
        // намебандад.
      });
    return () => {
      alive = false;
    };
  }, [canManage, client, customerId]);

  const runUpload = async (): Promise<void> => {
    if (uploadFile === null) return;
    setUploadBusy(true);
    setUploadNote(null);
    try {
      const { createFilesApi } = await import("@buildhub/api-client/src/files");
      const stored = await createFilesApi().uploadFile(uploadFile, {
        category: "customer-documents",
        isPrivate: true,
      });
      await client.customerPortal.staff.documents.create({
        customer: customerId,
        file: stored.id,
        title: uploadTitle.trim() === "" ? uploadFile.name : uploadTitle.trim(),
        document_type: uploadType,
        contract: uploadContract === "" ? null : uploadContract,
      });
      setUploadNote({ kind: "ok", text: ct("customers.documents.uploadDone") });
      setUploadFile(null);
      setUploadTitle("");
      list.reload();
    } catch {
      setUploadNote({ kind: "err", text: ct("customers.documents.uploadFailed") });
    } finally {
      setUploadBusy(false);
    }
  };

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
      {canManage ? (
        <CustomersPanel title={ct("customers.documents.upload")}>
          <div className="bhcu-grid-3">
            <CustomersField
              label={ct("customers.documents.uploadFile")}
              htmlFor="customers-document-file"
            >
              {({ describedBy }) => (
                <input
                  id="customers-document-file"
                  type="file"
                  aria-describedby={describedBy}
                  disabled={uploadBusy}
                  onChange={(event) => {
                    const chosen = event.target.files?.[0] ?? null;
                    setUploadFile(chosen);
                    if (chosen !== null && uploadTitle === "") setUploadTitle(chosen.name);
                  }}
                />
              )}
            </CustomersField>
            <CustomersField
              label={ct("customers.documents.name")}
              htmlFor="customers-document-new-title"
            >
              {({ describedBy }) => (
                <input
                  id="customers-document-new-title"
                  value={uploadTitle}
                  maxLength={255}
                  disabled={uploadBusy}
                  aria-describedby={describedBy}
                  style={controlStyle(false)}
                  onChange={(event) => setUploadTitle(event.target.value)}
                />
              )}
            </CustomersField>
            <CustomersField
              label={ct("customers.documents.type")}
              htmlFor="customers-document-new-type"
            >
              {({ describedBy }) => (
                <select
                  id="customers-document-new-type"
                  value={uploadType}
                  disabled={uploadBusy}
                  aria-describedby={describedBy}
                  style={controlStyle(false)}
                  onChange={(event) => setUploadType(event.target.value as DocumentType)}
                >
                  {DOCUMENT_TYPES.map((docType) => (
                    <option key={docType} value={docType}>
                      {ct(`${CUSTOMERS_NAMESPACES.documentType}.${docType}`)}
                    </option>
                  ))}
                </select>
              )}
            </CustomersField>
            <CustomersField
              label={ct("customers.documents.uploadContract")}
              htmlFor="customers-document-contract"
            >
              {({ describedBy }) => (
                <select
                  id="customers-document-contract"
                  value={uploadContract}
                  disabled={uploadBusy}
                  aria-describedby={describedBy}
                  style={controlStyle(false)}
                  onChange={(event) => setUploadContract(event.target.value)}
                >
                  <option value="">{ct("customers.documents.uploadNoContract")}</option>
                  {contracts.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.contract_number}
                    </option>
                  ))}
                </select>
              )}
            </CustomersField>
          </div>
          <div className="row" style={{ gap: 10, alignItems: "center" }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              data-testid="customers-document-upload"
              disabled={uploadBusy || uploadFile === null}
              onClick={() => void runUpload()}
            >
              {ct("customers.documents.uploadSubmit")}
            </button>
            {uploadNote === null ? null : (
              <span
                role={uploadNote.kind === "err" ? "alert" : "status"}
                style={{ fontSize: 13, fontWeight: 600 }}
              >
                {uploadNote.text}
              </span>
            )}
          </div>
        </CustomersPanel>
      ) : null}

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
