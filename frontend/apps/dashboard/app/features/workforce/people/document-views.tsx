"use client";

// Реестри ҳуҷҷатҳои кормандон (Phase 8.8) + намуди «ба анҷом наздик».
//
// UI ҳамеша `derived_status`-ро нишон медиҳад (статуси НИҲОИИ сервер);
// `document_number` PII-и сабук аст — `MaskedField`.
//
// *** ДАВРАИ ҲАЁТ ***
// Илова/таҳрир/ҳазф ва гузаришҳои `verify`/`reject`/`revoke` маҳз ин ҷоянд:
// то Phase 18 ҳуҷҷатро танҳо аз Django admin идора кардан мумкин буд, ҳол он
// ки `SiteAccessRule.require_*` айнан ба эътибори ҳамин ҳуҷҷат такя мекунад —
// яъне дастрасии объект бе ин экран идорашаванда набуд.
//
// Матритсаи гузариш АЙНАН аз `services_safety.py` навишта шудааст (backend
// endpoint-и `allowed-actions` надорад):
//
//   verify  — танҳо `status === "pending"` ва `derived_status !== "expired"`
//             (ҳуҷҷати мӯҳлатгузашта тасдиқ намешавад — 422);
//   reject  — танҳо `status === "pending"`, сабаб ҲАТМӢ;
//   revoke  — `pending` ё `valid`, сабаб ҲАТМӢ.
//
// Ин танҳо ГЕЙТИ UI аст: қарори ниҳоӣ аз они сервер аст ва 409/422 дар ҳамин
// диалог graceful нишон дода мешавад.
//
// *** ФАЙЛИ СКАН PRIVATE АСТ ***
// `download-url/` иҷозати ҶУДО мехоҳад (`view_sensitive` Ё `verify_documents`)
// — скан худи PII аст. Тугма бе он умуман нишон дода намешавад.

import { useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  WORKER_DOCUMENT_STATUSES,
  type WorkerDocument,
  type WorkerDocumentCreateBody,
  type WorkerDocumentWriteBody,
} from "@buildhub/types";
import { bhColors } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  DOCUMENT_STATUS_TONES,
  MaskedField,
  WorkforceDialog,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceFilters,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceStatusBadge,
  WorkforceTable,
  WorkforceVersionConflictDialog,
  controlStyle,
  dateText,
  isForbiddenError,
  useWorkforceError,
  useWorkforceMutation,
  type WorkforceColumn,
} from "../shared";
import {
  EXPIRING_WITHIN_DAYS,
  WORKFORCE_NAMESPACES,
  WORKFORCE_PERMISSIONS,
  workforcePeopleRoutes,
} from "./constants";
import {
  labelMap,
  useActiveWorkers,
  useAllDocumentTypes,
  useCanViewSensitive,
  useDocumentList,
} from "./hooks";

/** Кадом диалог кушода аст (як ҳолати ягона — ду диалог ҳамзамон намешавад). */
type DocumentDialog =
  | { kind: "create" }
  | { kind: "edit"; row: WorkerDocument }
  | { kind: "delete"; row: WorkerDocument }
  | { kind: "verify"; row: WorkerDocument }
  | { kind: "reject"; row: WorkerDocument }
  | { kind: "revoke"; row: WorkerDocument };

interface DocumentFormState {
  worker: string;
  document_type: string;
  document_number: string;
  issued_date: string;
  expiry_date: string;
}

const EMPTY_FORM: DocumentFormState = {
  worker: "",
  document_type: "",
  document_number: "",
  issued_date: "",
  expiry_date: "",
};

/** Сабаб танҳо барои `reject`/`revoke` ҲАТМист (қоидаи service). */
const REASON_REQUIRED: ReadonlySet<DocumentDialog["kind"]> = new Set(["reject", "revoke"]);

/** `WorkerDocument` -> ҳолати шакли таҳрир (`null` -> сатри холӣ). */
function formOf(row: WorkerDocument): DocumentFormState {
  return {
    worker: row.worker,
    document_type: row.document_type,
    // Рақами маскшуда набояд ба сервер баргардад — маскинг қимати воқеӣ нест.
    document_number: "",
    issued_date: row.issued_date,
    expiry_date: row.expiry_date ?? "",
  };
}

export function DocumentRegistryView({ expiring = false }: { expiring?: boolean }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();
  const canViewSensitive = useCanViewSensitive();

  const canManage = hasPermission(WORKFORCE_PERMISSIONS.manageDocuments);
  const canVerify = hasPermission(WORKFORCE_PERMISSIONS.verifyDocuments);
  /** Скан PII аст: ё `view_sensitive`, ё `verify_documents` (қоидаи view). */
  const canDownload = canViewSensitive || canVerify;

  const list = useDocumentList(
    expiring ? { expiring_within: String(EXPIRING_WITHIN_DAYS) } : {}
  );
  const types = useAllDocumentTypes();
  const typeNames = labelMap(types.data, (item) => item.name);

  const [dialog, setDialog] = useState<DocumentDialog | null>(null);
  const [form, setForm] = useState<DocumentFormState>(EMPTY_FORM);
  const [reason, setReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Кормандон танҳо ҳангоми кушода будани шакл бор мешаванд — реестр бе он кор мекунад.
  const workers = useActiveWorkers(dialog?.kind === "create");

  const setField = (patch: Partial<DocumentFormState>) =>
    setForm((previous) => ({ ...previous, ...patch }));

  const closeDialog = () => {
    setDialog(null);
    setForm(EMPTY_FORM);
    setReason("");
    setFieldErrors({});
  };

  const onMutationError = (raised: unknown) => setFieldErrors(errors.fieldErrors(raised));

  const create = useWorkforceMutation(
    (body: WorkerDocumentCreateBody) => client.workforce.workerDocuments.create(body),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
      onError: onMutationError,
    }
  );

  const update = useWorkforceMutation(
    (row: WorkerDocument, body: WorkerDocumentWriteBody) =>
      client.workforce.workerDocuments.update(row.id, body, row.row_version),
    {
      onSuccess: (updated) => {
        closeDialog();
        list.setItems(list.items.map((item) => (item.id === updated.id ? updated : item)));
      },
      onError: onMutationError,
    }
  );

  const remove = useWorkforceMutation(
    (row: WorkerDocument) =>
      client.workforce.workerDocuments.remove(row.id, row.row_version),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
    }
  );

  /** Ҳар се гузариш як имзо доранд — фарқ танҳо дар методи api-client. */
  const transition = useWorkforceMutation(
    (kind: "verify" | "reject" | "revoke", row: WorkerDocument, text: string) => {
      const body = text.trim() === "" ? {} : { reason: text.trim() };
      // Роҳи ПУРРА қасдан такрор мешавад (бе `const api = …`): аудити
      // «кадом методи api-client истеъмолкунанда дорад» бо grep кор мекунад.
      if (kind === "verify") {
        return client.workforce.workerDocuments.verify(row.id, body, row.row_version);
      }
      if (kind === "reject") {
        return client.workforce.workerDocuments.reject(row.id, body, row.row_version);
      }
      return client.workforce.workerDocuments.revoke(row.id, body, row.row_version);
    },
    {
      onSuccess: (updated) => {
        closeDialog();
        list.setItems(list.items.map((item) => (item.id === updated.id ? updated : item)));
      },
    }
  );

  /**
   * URL-и имзошудаи кӯтоҳумр. Файлро худи браузер мекушояд — dashboard онро
   * ҳеҷ гоҳ ба ҳофиза намегирад (скан PII аст).
   */
  const download = useWorkforceMutation(
    (row: WorkerDocument) => client.workforce.workerDocuments.downloadUrl(row.id),
    {
      onSuccess: (result) => {
        if (typeof window !== "undefined") window.open(result.url, "_blank", "noopener");
      },
    }
  );

  const pending =
    create.loading || update.loading || remove.loading || transition.loading;

  const mutationError =
    create.error ?? update.error ?? remove.error ?? transition.error ?? download.error;

  const conflictError =
    [create.error, update.error, remove.error, transition.error].find((raised) =>
      errors.isStale(raised)
    ) ?? null;

  const resetMutations = () => {
    create.reset();
    update.reset();
    remove.reset();
    transition.reset();
    download.reset();
  };

  const openDialog = (next: DocumentDialog) => {
    resetMutations();
    setFieldErrors({});
    setReason("");
    setForm(next.kind === "edit" ? formOf(next.row) : EMPTY_FORM);
    setDialog(next);
  };

  const submit = () => {
    if (dialog === null) return;
    if (dialog.kind === "create") {
      void create.mutate({
        worker: form.worker,
        document_type: form.document_type,
        issued_date: form.issued_date,
        ...(form.document_number.trim() === ""
          ? {}
          : { document_number: form.document_number.trim() }),
        expiry_date: form.expiry_date === "" ? null : form.expiry_date,
      });
      return;
    }
    if (dialog.kind === "edit") {
      void update.mutate(dialog.row, {
        document_type: form.document_type,
        issued_date: form.issued_date,
        ...(form.document_number.trim() === ""
          ? {}
          : { document_number: form.document_number.trim() }),
        expiry_date: form.expiry_date === "" ? null : form.expiry_date,
      });
      return;
    }
    if (dialog.kind === "delete") {
      void remove.mutate(dialog.row);
      return;
    }
    void transition.mutate(dialog.kind, dialog.row, reason);
  };

  /** Тугмаи амал — як шакл барои ҳамаи сатрҳо. */
  const actionButton = (label: string, next: DocumentDialog, danger = false) => (
    <button
      key={next.kind}
      type="button"
      className="bh-btn"
      data-variant="ghost"
      data-size="sm"
      disabled={pending}
      onClick={() => openDialog(next)}
      style={danger ? { color: bhColors.danger } : undefined}
    >
      {label}
    </button>
  );

  const rowActions = (row: WorkerDocument) => {
    const buttons: ReactNode[] = [];
    if (canVerify && row.status === "pending" && row.derived_status !== "expired") {
      buttons.push(actionButton(t("workforce.common.action.verify"), { kind: "verify", row }));
    }
    if (canVerify && row.status === "pending") {
      buttons.push(actionButton(t("workforce.common.action.reject"), { kind: "reject", row }));
    }
    if (canVerify && (row.status === "pending" || row.status === "valid")) {
      buttons.push(
        actionButton(t("workforce.documents.revokeAction"), { kind: "revoke", row }, true)
      );
    }
    if (canManage) {
      buttons.push(actionButton(t("workforce.common.action.edit"), { kind: "edit", row }));
      buttons.push(
        actionButton(t("workforce.common.action.delete"), { kind: "delete", row }, true)
      );
    }
    if (canDownload && row.file !== null) {
      buttons.push(
        <button
          key="download"
          type="button"
          className="bh-btn"
          data-variant="ghost"
          data-size="sm"
          disabled={download.loading}
          onClick={() => void download.mutate(row)}
        >
          {t("workforce.common.action.download")}
        </button>
      );
    }
    if (buttons.length === 0) return "—";
    return (
      <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        {buttons}
      </span>
    );
  };

  const columns: ReadonlyArray<WorkforceColumn<WorkerDocument>> = [
    {
      key: "worker",
      header: t("workforce.common.field.worker"),
      render: (row) => (
        <Link href={workforcePeopleRoutes.worker(row.worker)} className="bhwf-focusable">
          {row.worker_display === "" ? row.worker.slice(0, 8) : row.worker_display}
        </Link>
      ),
    },
    {
      key: "type",
      header: t("workforce.common.field.type"),
      render: (row) => typeNames.get(row.document_type) ?? row.document_type.slice(0, 8),
    },
    {
      key: "number",
      header: t("workforce.documents.number"),
      hideOnMobile: true,
      render: (row) => <MaskedField value={row.document_number} canView={canViewSensitive} />,
    },
    {
      key: "issued_date",
      header: t("workforce.documents.issuedDate"),
      hideOnMobile: true,
      render: (row) => dateText(row.issued_date),
    },
    {
      key: "expiry_date",
      header: t("workforce.documents.expiryDate"),
      render: (row) => dateText(row.expiry_date),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge
          code={row.derived_status}
          namespace={WORKFORCE_NAMESPACES.documentStatus}
          toneMap={DOCUMENT_STATUS_TONES}
        />
      ),
    },
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: rowActions,
    },
  ];

  const title = expiring ? t("workforce.documents.expiringTitle") : t("workforce.documents.title");

  const isForm = dialog?.kind === "create" || dialog?.kind === "edit";
  const needsReason = dialog !== null && REASON_REQUIRED.has(dialog.kind);

  const dialogTitle = ((): string => {
    switch (dialog?.kind) {
      case "create":
        return t("workforce.documents.createTitle");
      case "edit":
        return t("workforce.documents.editTitle");
      case "delete":
        return t("workforce.documents.deleteTitle");
      case "verify":
        return t("workforce.documents.verifyTitle");
      case "reject":
        return t("workforce.documents.rejectTitle");
      case "revoke":
        return t("workforce.documents.revokeTitle");
      default:
        return "";
    }
  })();

  const confirmLabel =
    dialog?.kind === "create"
      ? t("workforce.common.action.create")
      : dialog?.kind === "edit"
        ? t("workforce.common.action.save")
        : t("workforce.common.confirm");

  const confirmDisabled = isForm
    ? dialog.kind === "create"
      ? form.worker === "" || form.document_type === "" || form.issued_date === ""
      : form.document_type === "" || form.issued_date === ""
    : needsReason && reason.trim() === "";

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={title}
        subtitle={expiring ? t("workforce.documents.expiringHint") : undefined}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          {
            label: t("workforce.documents.title"),
            href: expiring ? workforcePeopleRoutes.documents : undefined,
          },
          ...(expiring ? [{ label: t("workforce.certifications.expiringSoon") }] : []),
        ]}
        actions={
          <>
            {canManage ? (
              <button
                type="button"
                className="bh-btn"
                data-variant="primary"
                onClick={() => openDialog({ kind: "create" })}
              >
                {t("workforce.documents.createTitle")}
              </button>
            ) : null}
            {expiring ? null : (
              <Link
                href={workforcePeopleRoutes.documentsExpiring}
                className="bh-btn"
                data-variant="secondary"
              >
                {t("workforce.certifications.expiringSoon")}
              </Link>
            )}
          </>
        }
      />

      <WorkforceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="document-status">
          {({ describedBy, invalid }) => (
            <select
              id="document-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {WORKER_DOCUMENT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.documentStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.type")} htmlFor="document-type">
          {({ describedBy, invalid }) => (
            <select
              id="document-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.document_type}
              onChange={(event) => list.setFilters({ document_type: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {(types.data?.results ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>
      </WorkforceFilters>

      {list.error !== null && list.items.length === 0 ? (
        <WorkforceErrorState
          variant={isForbiddenError(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={isForbiddenError(list.error) ? undefined : list.reload}
        />
      ) : null}

      {/* Хатои гузариш/боргирӣ берун аз диалог ҳам дида шавад (409-ро диалоги
          ҷудогона мегирад, бинобар ин ин ҷо истисно мешавад). */}
      {mutationError !== null && mutationError !== undefined && !errors.isStale(mutationError) && dialog === null ? (
        <WorkforceErrorState
          compact
          message={errors.message(mutationError)}
          requestId={errors.requestId(mutationError)}
          requiredPermission={errors.requiredPermission(mutationError)}
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <WorkforceEmptyState variant={list.hasActiveFilters || expiring ? "noResults" : "empty"} />
      ) : (
        <WorkforceTable
          caption={title}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <WorkforcePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />

      <WorkforceDialog
        open={dialog !== null && conflictError === null}
        title={dialogTitle}
        message={needsReason ? t("workforce.documents.reasonRequired") : undefined}
        danger={dialog?.kind === "delete" || dialog?.kind === "revoke"}
        pending={pending}
        confirmLabel={confirmLabel}
        confirmDisabled={confirmDisabled}
        error={
          mutationError === null || mutationError === undefined || errors.isStale(mutationError)
            ? null
            : errors.message(mutationError)
        }
        onConfirm={submit}
        onCancel={closeDialog}
      >
        {isForm ? (
          <>
            {dialog.kind === "create" ? (
              <WorkforceField
                label={t("workforce.common.field.worker")}
                htmlFor="document-form-worker"
                required
                error={fieldErrors.worker}
              >
                {({ describedBy, invalid }) => (
                  <select
                    id="document-form-worker"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={form.worker}
                    onChange={(event) => setField({ worker: event.target.value })}
                  >
                    <option value="">{t("workforce.common.notSet")}</option>
                    {(workers.data?.results ?? []).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.display_name === ""
                          ? `${item.last_name} ${item.first_name}`
                          : item.display_name}
                      </option>
                    ))}
                  </select>
                )}
              </WorkforceField>
            ) : null}

            <WorkforceField
              label={t("workforce.common.field.type")}
              htmlFor="document-form-type"
              required
              error={fieldErrors.document_type}
            >
              {({ describedBy, invalid }) => (
                <select
                  id="document-form-type"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.document_type}
                  onChange={(event) => setField({ document_type: event.target.value })}
                >
                  <option value="">{t("workforce.common.notSet")}</option>
                  {(types.data?.results ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.documents.number")}
              htmlFor="document-form-number"
              error={fieldErrors.document_number}
              hint={t("workforce.common.maskedHint")}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="document-form-number"
                  type="text"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.document_number}
                  onChange={(event) => setField({ document_number: event.target.value })}
                />
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.documents.issuedDate")}
              htmlFor="document-form-issued"
              required
              error={fieldErrors.issued_date}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="document-form-issued"
                  type="date"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.issued_date}
                  onChange={(event) => setField({ issued_date: event.target.value })}
                />
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.documents.expiryDate")}
              htmlFor="document-form-expiry"
              error={fieldErrors.expiry_date}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="document-form-expiry"
                  type="date"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.expiry_date}
                  onChange={(event) => setField({ expiry_date: event.target.value })}
                />
              )}
            </WorkforceField>
          </>
        ) : null}

        {needsReason ? (
          <WorkforceField
            label={t("workforce.common.field.reason")}
            htmlFor="document-reason"
            required
            error={fieldErrors.reason}
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="document-reason"
                rows={3}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </WorkforceField>
        ) : null}
      </WorkforceDialog>

      <WorkforceVersionConflictDialog
        error={conflictError}
        onReload={() => {
          resetMutations();
          closeDialog();
          list.reload();
        }}
        onDismiss={resetMutations}
      />
    </div>
  );
}
