"use client";

// Дархости нави рухсатӣ (Phase 8.7) — саҳифаи форма.
//
// Навъҳо аз `leave-types/` меоянд; `quota_days` танҳо маълумотист (балансе
// нест). Пас аз сохтан корбар ба рӯйхат бармегардад.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { LeaveType, Paginated } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WorkforceErrorState,
  WorkforceField,
  WorkforceGuard,
  WorkforcePageHeader,
  checkboxStyle,
  controlStyle,
  useWorkforceError,
  useWorkforceMutation,
  useWorkforceQuery,
  workforceOperationsRoutes,
} from "../../../../features/workforce/operations";

const MANAGE = "workforce.manage_leave";

function LeaveNewContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useWorkforceError();
  const router = useRouter();

  const types = useWorkforceQuery<Paginated<LeaveType>>(
    () => client.workforce.leaveTypes.list({ page_size: 100 }),
    { deps: [] }
  );
  const typeRows = types.data?.results ?? [];

  const [worker, setWorker] = useState("");
  const [leaveType, setLeaveType] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [partialDay, setPartialDay] = useState(false);
  const [reason, setReason] = useState("");

  const create = useWorkforceMutation(
    () =>
      client.workforce.leaveRequests.create({
        worker,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        partial_day: partialDay,
        ...(reason === "" ? {} : { reason }),
      }),
    {
      onSuccess: () => {
        router.push(workforceOperationsRoutes.leave);
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  const selectedType = typeRows.find((row) => row.id === leaveType);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.leaveRequests.new")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName") },
          { label: t("workforce.common.nav.leave"), href: workforceOperationsRoutes.leave },
          { label: t("workforce.leaveRequests.new") },
        ]}
        backHref={workforceOperationsRoutes.leave}
        backLabel={t("workforce.leaveRequests.title")}
      />

      {types.error !== null ? (
        <WorkforceErrorState
          compact
          message={errors.message(types.error)}
          requestId={errors.requestId(types.error)}
          onRetry={types.reload}
        />
      ) : null}

      <form
        className="stack"
        style={{ gap: 12, maxWidth: 560 }}
        onSubmit={(event) => {
          event.preventDefault();
          void create.mutate();
        }}
      >
        <WorkforceField
          label={t("workforce.common.field.worker")}
          htmlFor="leave-new-worker"
          required
          error={fieldErrors.worker}
        >
          {({ describedBy, invalid }) => (
            <input
              id="leave-new-worker"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={worker}
              onChange={(event) => setWorker(event.target.value)}
            />
          )}
        </WorkforceField>

        <WorkforceField
          label={t("workforce.leaveTypes.title")}
          htmlFor="leave-new-type"
          required
          error={fieldErrors.leave_type}
          hint={
            selectedType?.quota_days === null || selectedType === undefined
              ? t("workforce.leaveTypes.quotaHint")
              : `${t("workforce.leaveTypes.quotaDays")}: ${selectedType.quota_days}`
          }
        >
          {({ describedBy, invalid }) => (
            <select
              id="leave-new-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={leaveType}
              onChange={(event) => setLeaveType(event.target.value)}
            >
              <option value="">{t("workforce.common.notSet")}</option>
              {typeRows.map((row) => (
                <option key={row.id} value={row.id}>
                  {`${row.code} — ${row.name} (${t(`workforce.leaveKind.${row.kind}`)})`}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField
          label={t("workforce.common.field.startDate")}
          htmlFor="leave-new-start"
          required
          error={fieldErrors.start_date}
        >
          {({ describedBy, invalid }) => (
            <input
              id="leave-new-start"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          )}
        </WorkforceField>

        <WorkforceField
          label={t("workforce.common.field.endDate")}
          htmlFor="leave-new-end"
          required
          error={fieldErrors.end_date}
        >
          {({ describedBy, invalid }) => (
            <input
              id="leave-new-end"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          )}
        </WorkforceField>

        <WorkforceField
          label={t("workforce.leaveRequests.partialDay")}
          htmlFor="leave-new-partial"
        >
          {({ describedBy }) => (
            <input
              id="leave-new-partial"
              type="checkbox"
              style={checkboxStyle}
              aria-describedby={describedBy}
              checked={partialDay}
              onChange={(event) => setPartialDay(event.target.checked)}
            />
          )}
        </WorkforceField>

        <WorkforceField
          label={t("workforce.common.field.reason")}
          htmlFor="leave-new-reason"
          error={fieldErrors.reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="leave-new-reason"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </WorkforceField>

        {create.error !== null ? (
          <WorkforceErrorState
            compact
            message={errors.message(create.error)}
            requestId={errors.requestId(create.error)}
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="submit"
            className="bh-btn bhwo-big-action"
            data-variant="primary"
            style={{ padding: "0 24px" }}
            disabled={
              create.loading ||
              worker.trim() === "" ||
              leaveType === "" ||
              startDate === "" ||
              endDate === ""
            }
          >
            {create.loading
              ? t("workforce.common.saving")
              : t("workforce.common.action.create")}
          </button>
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            onClick={() => router.push(workforceOperationsRoutes.leave)}
            disabled={create.loading}
          >
            {t("workforce.common.cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function WorkforceLeaveNewPage() {
  return (
    <WorkforceGuard code={MANAGE}>
      <LeaveNewContent />
    </WorkforceGuard>
  );
}
