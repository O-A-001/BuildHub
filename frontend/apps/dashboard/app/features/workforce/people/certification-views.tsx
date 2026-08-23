"use client";

// Реестри сертификатҳои кормандон (Phase 8.2) + намуди «ба анҷом наздик».
//
// *** СТАТУС ДЕРИВАТИВИСТ ***
// `status` ва филтрҳои `status`/`expiring_within` дар СЕРВЕР ҳисоб мешаванд —
// UI ҳеҷ гоҳ аз санаҳо статус намесозад. Намуди «expiring» ҳамон реестр аст
// бо филтри серверии `expiring_within=30`.
//
// *** ДУ ИҶОЗАТИ ҶУДО ***
// CRUD (`create`/`update`/`remove`) `workforce.manage_skills` мехоҳад, тасдиқ
// бошад `workforce.verify_certification` — маҳз ҳамон ҷудоии
// `_CRUD_PERMISSIONS` ва `VERIFY_PERMISSION`-и `views_qualification.py`.
// Илова/таҳрир то Phase 18 танҳо дар Django admin буд, ҳол он ки ҳамин
// сертификатҳо дарвозаи объектро мебанданд (`required_certification_types`).

import { useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  CERTIFICATION_STATUSES,
  type WorkerCertification,
  type WorkerCertificationCreateBody,
  type WorkerCertificationWriteBody,
} from "@buildhub/types";
import { bhColors } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  CertificationStatusBadge,
  MaskedField,
  WorkforceDialog,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceFilters,
  WorkforcePageHeader,
  WorkforcePagination,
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
  useAllCertificationTypes,
  useCanViewSensitive,
  useCertificationList,
} from "./hooks";

/** Диалоги ягона: сохтан/таҳрир/ҳазф — ду диалог ҳамзамон намешавад. */
type CertificationDialog =
  | { kind: "create" }
  | { kind: "edit"; row: WorkerCertification }
  | { kind: "delete"; row: WorkerCertification };

interface CertificationFormState {
  worker: string;
  certification_type: string;
  certificate_number: string;
  issued_by: string;
  issued_date: string;
  expiry_date: string;
}

const EMPTY_FORM: CertificationFormState = {
  worker: "",
  certification_type: "",
  certificate_number: "",
  issued_by: "",
  issued_date: "",
  expiry_date: "",
};

/** `WorkerCertification` -> ҳолати шакли таҳрир. */
function formOf(row: WorkerCertification): CertificationFormState {
  return {
    worker: row.worker,
    certification_type: row.certification_type,
    // Рақами МАСКШУДА набояд ба сервер баргардад — он қимати воқеӣ нест.
    certificate_number: "",
    issued_by: row.issued_by,
    issued_date: row.issued_date,
    expiry_date: row.expiry_date ?? "",
  };
}

export function CertificationRegistryView({ expiring = false }: { expiring?: boolean }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();
  const canViewSensitive = useCanViewSensitive();
  const canVerify = hasPermission(WORKFORCE_PERMISSIONS.verifyCertification);
  const canManage = hasPermission(WORKFORCE_PERMISSIONS.manageSkills);

  const [dialog, setDialog] = useState<CertificationDialog | null>(null);
  const [form, setForm] = useState<CertificationFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Намуди «expiring»: филтри серверии expiring_within пешфарз мешавад.
  const list = useCertificationList(
    expiring ? { expiring_within: String(EXPIRING_WITHIN_DAYS) } : {}
  );
  const types = useAllCertificationTypes();
  const typeNames = labelMap(types.data, (item) => item.name);

  // Кормандон танҳо ҳангоми кушода будани шакли НАВ бор мешаванд.
  const workers = useActiveWorkers(dialog?.kind === "create");

  const setField = (patch: Partial<CertificationFormState>) =>
    setForm((previous) => ({ ...previous, ...patch }));

  const closeDialog = () => {
    setDialog(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
  };

  const onMutationError = (raised: unknown) => setFieldErrors(errors.fieldErrors(raised));

  const create = useWorkforceMutation(
    (body: WorkerCertificationCreateBody) =>
      client.workforce.workerCertifications.create(body),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
      onError: onMutationError,
    }
  );

  const update = useWorkforceMutation(
    (row: WorkerCertification, body: WorkerCertificationWriteBody) =>
      client.workforce.workerCertifications.update(row.id, body, row.row_version),
    {
      onSuccess: (updated) => {
        closeDialog();
        list.setItems(list.items.map((item) => (item.id === updated.id ? updated : item)));
      },
      onError: onMutationError,
    }
  );

  const remove = useWorkforceMutation(
    (row: WorkerCertification) =>
      client.workforce.workerCertifications.remove(row.id, row.row_version),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
    }
  );

  const verify = useWorkforceMutation(
    (row: WorkerCertification) =>
      client.workforce.workerCertifications.verify(row.id, row.row_version),
    {
      onSuccess: (updated) => {
        list.setItems(
          list.items.map((item) => (item.id === updated.id ? updated : item))
        );
      },
    }
  );

  const pending = create.loading || update.loading || remove.loading;

  const mutationError = create.error ?? update.error ?? remove.error ?? verify.error;

  const conflictError =
    [create.error, update.error, remove.error, verify.error].find((raised) =>
      errors.isStale(raised)
    ) ?? null;

  const resetMutations = () => {
    create.reset();
    update.reset();
    remove.reset();
    verify.reset();
  };

  const openDialog = (next: CertificationDialog) => {
    resetMutations();
    setFieldErrors({});
    setForm(next.kind === "edit" ? formOf(next.row) : EMPTY_FORM);
    setDialog(next);
  };

  /** Танҳо майдонҳои пуркардашуда мераванд — PATCH-и қисман. */
  const writeBody = (): WorkerCertificationWriteBody => ({
    certification_type: form.certification_type,
    issued_by: form.issued_by.trim(),
    issued_date: form.issued_date,
    expiry_date: form.expiry_date === "" ? null : form.expiry_date,
    ...(form.certificate_number.trim() === ""
      ? {}
      : { certificate_number: form.certificate_number.trim() }),
  });

  const submit = () => {
    if (dialog === null) return;
    if (dialog.kind === "create") {
      void create.mutate({
        worker: form.worker,
        certification_type: form.certification_type,
        issued_date: form.issued_date,
        ...writeBody(),
      });
      return;
    }
    if (dialog.kind === "edit") {
      void update.mutate(dialog.row, writeBody());
      return;
    }
    void remove.mutate(dialog.row);
  };

  const isForm = dialog?.kind === "create" || dialog?.kind === "edit";

  const columns: ReadonlyArray<WorkforceColumn<WorkerCertification>> = [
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
      render: (row) =>
        typeNames.get(row.certification_type) ?? row.certification_type.slice(0, 8),
    },
    {
      key: "number",
      header: t("workforce.certifications.number"),
      hideOnMobile: true,
      render: (row) => <MaskedField value={row.certificate_number} canView={canViewSensitive} />,
    },
    {
      key: "expiry_date",
      header: t("workforce.certifications.expiryDate"),
      render: (row) => dateText(row.expiry_date),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => <CertificationStatusBadge status={row.status} />,
    },
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) => {
        const buttons: ReactNode[] = [];
        if (canVerify && row.status === "pending_verification") {
          buttons.push(
            <button
              key="verify"
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              disabled={verify.loading}
              onClick={() => void verify.mutate(row)}
            >
              {t("workforce.common.action.verify")}
            </button>
          );
        }
        if (canManage) {
          buttons.push(
            <button
              key="edit"
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              disabled={pending}
              onClick={() => openDialog({ kind: "edit", row })}
            >
              {t("workforce.common.action.edit")}
            </button>,
            <button
              key="delete"
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              disabled={pending}
              onClick={() => openDialog({ kind: "delete", row })}
              style={{ color: bhColors.danger }}
            >
              {t("workforce.common.action.delete")}
            </button>
          );
        }
        if (buttons.length === 0) return "—";
        return (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {buttons}
          </span>
        );
      },
    },
  ];

  const title = expiring
    ? t("workforce.certifications.expiringTitle")
    : t("workforce.certifications.title");

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={title}
        subtitle={expiring ? t("workforce.certifications.expiringHint") : undefined}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          {
            label: t("workforce.certifications.title"),
            href: expiring ? workforcePeopleRoutes.certifications : undefined,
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
                {t("workforce.certifications.createTitle")}
              </button>
            ) : null}
            {expiring ? null : (
              <Link
                href={workforcePeopleRoutes.certificationsExpiring}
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
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="certification-status">
          {({ describedBy, invalid }) => (
            <select
              id="certification-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {CERTIFICATION_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.certificationStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.type")} htmlFor="certification-type">
          {({ describedBy, invalid }) => (
            <select
              id="certification-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.certification_type}
              onChange={(event) => list.setFilters({ certification_type: event.target.value })}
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

      {/* Хатои гузариш/CRUD берун аз диалог; 409-ро диалоги ҷудогона мегирад. */}
      {mutationError !== null &&
      mutationError !== undefined &&
      !errors.isStale(mutationError) &&
      dialog === null ? (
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
        title={
          dialog?.kind === "create"
            ? t("workforce.certifications.createTitle")
            : dialog?.kind === "edit"
              ? t("workforce.certifications.editTitle")
              : t("workforce.certifications.deleteTitle")
        }
        danger={dialog?.kind === "delete"}
        pending={pending}
        confirmLabel={
          dialog?.kind === "create"
            ? t("workforce.common.action.create")
            : dialog?.kind === "edit"
              ? t("workforce.common.action.save")
              : t("workforce.common.confirm")
        }
        confirmDisabled={
          isForm &&
          (form.certification_type === "" ||
            form.issued_date === "" ||
            (dialog.kind === "create" && form.worker === ""))
        }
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
                htmlFor="certification-form-worker"
                required
                error={fieldErrors.worker}
              >
                {({ describedBy, invalid }) => (
                  <select
                    id="certification-form-worker"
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
              htmlFor="certification-form-type"
              required
              error={fieldErrors.certification_type}
            >
              {({ describedBy, invalid }) => (
                <select
                  id="certification-form-type"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.certification_type}
                  onChange={(event) => setField({ certification_type: event.target.value })}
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
              label={t("workforce.certifications.number")}
              htmlFor="certification-form-number"
              hint={t("workforce.common.maskedHint")}
              error={fieldErrors.certificate_number}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="certification-form-number"
                  type="text"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.certificate_number}
                  onChange={(event) => setField({ certificate_number: event.target.value })}
                />
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.certifications.issuedBy")}
              htmlFor="certification-form-issued-by"
              error={fieldErrors.issued_by}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="certification-form-issued-by"
                  type="text"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.issued_by}
                  onChange={(event) => setField({ issued_by: event.target.value })}
                />
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.certifications.issuedDate")}
              htmlFor="certification-form-issued-date"
              required
              error={fieldErrors.issued_date}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="certification-form-issued-date"
                  type="date"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.issued_date}
                  onChange={(event) => setField({ issued_date: event.target.value })}
                />
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.certifications.expiryDate")}
              htmlFor="certification-form-expiry"
              error={fieldErrors.expiry_date}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="certification-form-expiry"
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
