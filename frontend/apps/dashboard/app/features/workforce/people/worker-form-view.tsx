"use client";

// Шакли сохтани КОРМАНД (Phase 8.1).
//
// `worker_number` фиристода намешавад (autogen ва immutable), `status` ҳам —
// корманди нав ҳамеша `draft` таваллуд мешавад ва танҳо аз action-и
// `activate` фаъол мегардад.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  EMPLOYMENT_TYPES,
  WORKER_GENDERS,
  type WorkerCreateBody,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  NON_FIELD_KEY,
  WorkforceErrorState,
  WorkforceField,
  WorkforceGuard,
  WorkforcePageHeader,
  controlStyle,
  useWorkforceError,
  useWorkforceMutation,
} from "../shared";
import {
  WORKFORCE_NAMESPACES,
  WORKFORCE_PERMISSIONS,
  workforcePeopleRoutes,
} from "./constants";

interface WorkerFormState {
  first_name: string;
  last_name: string;
  middle_name: string;
  display_name: string;
  employment_type: string;
  gender: string;
  work_phone: string;
  personal_phone: string;
  work_email: string;
  personal_email: string;
  hire_date: string;
  notes: string;
}

const INITIAL: WorkerFormState = {
  first_name: "",
  last_name: "",
  middle_name: "",
  display_name: "",
  employment_type: "employee",
  gender: "unspecified",
  work_phone: "",
  personal_phone: "",
  work_email: "",
  personal_email: "",
  hire_date: "",
  notes: "",
};

function WorkerFormContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useWorkforceError();

  const [form, setForm] = useState<WorkerFormState>(INITIAL);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const create = useWorkforceMutation(
    (body: WorkerCreateBody) => client.workforce.workers.create(body),
    {
      onSuccess: (worker) => {
        router.push(workforcePeopleRoutes.worker(worker.id));
      },
      onError: (raised) => {
        setFieldErrors(errors.fieldErrors(raised));
      },
    }
  );

  const set = (patch: Partial<WorkerFormState>) => setForm((prev) => ({ ...prev, ...patch }));

  const submit = () => {
    setFieldErrors({});
    const body: WorkerCreateBody = {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      middle_name: form.middle_name.trim(),
      display_name: form.display_name.trim(),
      employment_type: form.employment_type as WorkerCreateBody["employment_type"],
      gender: form.gender as WorkerCreateBody["gender"],
      work_phone: form.work_phone.trim(),
      personal_phone: form.personal_phone.trim(),
      work_email: form.work_email.trim(),
      personal_email: form.personal_email.trim(),
      hire_date: form.hire_date === "" ? null : form.hire_date,
      notes: form.notes,
    };
    void create.mutate(body);
  };

  const textField = (
    key: keyof WorkerFormState,
    label: string,
    options: { required?: boolean; type?: string } = {}
  ) => (
    <WorkforceField
      label={label}
      htmlFor={`worker-${key}`}
      required={options.required ?? false}
      error={fieldErrors[key]}
    >
      {({ describedBy, invalid, required }) => (
        <input
          id={`worker-${key}`}
          type={options.type ?? "text"}
          style={controlStyle(invalid)}
          aria-describedby={describedBy}
          required={required}
          value={form[key]}
          onChange={(event) => set({ [key]: event.target.value } as Partial<WorkerFormState>)}
        />
      )}
    </WorkforceField>
  );

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.workers.createTitle")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.workers.title"), href: workforcePeopleRoutes.workers },
          { label: t("workforce.workers.createTitle") },
        ]}
        backHref={workforcePeopleRoutes.workers}
      />

      <form
        className="stack"
        style={{ gap: 12, maxWidth: 720 }}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="bhwf-grid-3">
          {textField("last_name", t("workforce.workers.lastName"), { required: true })}
          {textField("first_name", t("workforce.workers.firstName"), { required: true })}
          {textField("middle_name", t("workforce.workers.middleName"))}
        </div>

        <div className="bhwf-grid-3">
          {textField("display_name", t("workforce.workers.displayName"))}

          <WorkforceField
            label={t("workforce.workers.employmentType")}
            htmlFor="worker-employment_type"
            error={fieldErrors.employment_type}
          >
            {({ describedBy, invalid }) => (
              <select
                id="worker-employment_type"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={form.employment_type}
                onChange={(event) => set({ employment_type: event.target.value })}
              >
                {EMPLOYMENT_TYPES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${WORKFORCE_NAMESPACES.employmentType}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </WorkforceField>

          <WorkforceField
            label={t("workforce.gender.unspecified")}
            htmlFor="worker-gender"
            error={fieldErrors.gender}
          >
            {({ describedBy, invalid }) => (
              <select
                id="worker-gender"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={form.gender}
                onChange={(event) => set({ gender: event.target.value })}
              >
                {WORKER_GENDERS.map((code) => (
                  <option key={code} value={code}>
                    {t(`${WORKFORCE_NAMESPACES.gender}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </WorkforceField>
        </div>

        <div className="bhwf-grid-3">
          {textField("work_phone", t("workforce.workers.workPhone"))}
          {textField("personal_phone", t("workforce.workers.personalPhone"))}
          {textField("hire_date", t("workforce.workers.hireDate"), { type: "date" })}
        </div>

        <div className="bhwf-grid-3">
          {textField("work_email", t("workforce.workers.workEmail"), { type: "email" })}
          {textField("personal_email", t("workforce.workers.personalEmail"), { type: "email" })}
        </div>

        <WorkforceField
          label={t("workforce.common.field.notes")}
          htmlFor="worker-notes"
          error={fieldErrors.notes}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="worker-notes"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.notes}
              onChange={(event) => set({ notes: event.target.value })}
            />
          )}
        </WorkforceField>

        {fieldErrors[NON_FIELD_KEY] ? (
          <p role="alert" className="error" style={{ margin: 0 }}>
            {fieldErrors[NON_FIELD_KEY]}
          </p>
        ) : null}

        {create.error !== null && !errors.isStale(create.error) ? (
          <WorkforceErrorState
            compact
            variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
            message={errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={create.loading}>
            {create.loading ? t("workforce.common.saving") : t("workforce.common.action.create")}
          </button>
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            onClick={() => router.push(workforcePeopleRoutes.workers)}
            disabled={create.loading}
          >
            {t("workforce.common.action.cancelEdit")}
          </button>
        </div>
      </form>
    </div>
  );
}

export function WorkerFormView() {
  return (
    <WorkforceGuard code={WORKFORCE_PERMISSIONS.manage}>
      <WorkerFormContent />
    </WorkforceGuard>
  );
}
