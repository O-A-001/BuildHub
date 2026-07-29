"use client";

// Амалҳои lead — ПУРРА аз рӯи `GET /crm/leads/{id}/allowed-actions/`.
//
// *** ҚОИДАИ ҚАТЪӢ ***
// Ин ҷо ҳеҷ шарти домен нест. Ҳеҷ ҷо навишта нашудааст «агар ҳолат `qualified`
// бошад, тугмаи «Табдил»-ро нишон деҳ» — маҳз ҳамин чиз матритсаи серверро
// такрор мекард ва пас аз ҳар тағйири backend дурӯғ мешуд. Тугмаҳо аз
// `actions`, ва рӯйхати ҳолатҳои нав аз `allowed_status_transitions` меоянд.
// Талаботи сабаб низ аз ҳамон ҷо (`requires_reason`) — на аз рӯйхати маҳаллӣ.
//
// Ҳар mutation `expected_version`-ро аз `allowed-actions` (`row_version`-и ТОЗА)
// мегирад, на аз объекти дар экран будаи lead: байни боркунии саҳифа ва пахши
// тугма корбари дигар метавонист lead-ро тағйир диҳад. Агар версия ба ҳар ҳол
// кӯҳна бошад — 409 ва `CrmVersionConflictDialog`.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type {
  LeadAllowedActions,
  LeadDetail,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmConfirmDialog,
  CrmField,
  CrmReferencePicker,
  CrmSelect,
  CrmVersionConflictDialog,
  controlStyle,
  crmColors,
  loadCompanyUsers,
  loadProjects,
  useCrmDictionaries,
  useCrmError,
  useCrmMutation,
  useFieldIds,
} from "../shared";
import { LEAD_ACTIONS, leadRoutes } from "./constants";

type OpenDialog = "status" | "assign" | "convert" | "reopen" | null;

export interface LeadActionsProps {
  lead: LeadDetail;
  /** Ҷавоби `allowed-actions`; `null` то боркунӣ. */
  allowed: LeadAllowedActions | null;
  loading: boolean;
  /** Пас аз ҳар амали муваффақ — сатри ТОЗА. */
  onChanged: (lead: LeadDetail) => void;
}

export function LeadActions({ lead, allowed, loading, onChanged }: LeadActionsProps) {
  const { client } = useAuth();
  const { t } = useLocale();
  const router = useRouter();
  const dictionaries = useCrmDictionaries();
  const errors = useCrmError();
  const fieldId = useFieldIds();

  const [open, setOpen] = useState<OpenDialog>(null);
  const [reason, setReason] = useState("");
  const [toStatus, setToStatus] = useState("");
  const [assignee, setAssignee] = useState("");
  const [convertTitle, setConvertTitle] = useState("");
  const [convertValue, setConvertValue] = useState("");
  const [convertCloseDate, setConvertCloseDate] = useState("");
  const [convertProbability, setConvertProbability] = useState("");
  const [convertProject, setConvertProject] = useState("");
  const [showConflict, setShowConflict] = useState(false);

  const actions = allowed?.actions ?? [];
  const transitions = allowed?.allowed_status_transitions ?? [];
  // Версияи ТОЗА аз `allowed-actions`; агар ҳанӯз наомада бошад — аз худи lead.
  const expectedVersion = allowed?.row_version ?? lead.row_version;

  const closeAll = () => {
    setOpen(null);
    setReason("");
    setToStatus("");
    setAssignee("");
  };

  const onStale = () => setShowConflict(true);

  const changeStatus = useCrmMutation<[], LeadDetail>(
    () =>
      client.crm.leads.changeStatus(lead.id, {
        to_status: toStatus,
        reason: reason.trim(),
        expected_version: expectedVersion,
      }),
    { onSuccess: (next) => { closeAll(); onChanged(next); }, onStale }
  );

  const assign = useCrmMutation<[], LeadDetail>(
    () =>
      client.crm.leads.assign(lead.id, {
        assigned_to: assignee.trim(),
        reason: reason.trim(),
        expected_version: expectedVersion,
      }),
    { onSuccess: (next) => { closeAll(); onChanged(next); }, onStale }
  );

  const reopen = useCrmMutation<[], LeadDetail>(
    () =>
      client.crm.leads.reopen(lead.id, {
        reason: reason.trim(),
        expected_version: expectedVersion,
      }),
    { onSuccess: (next) => { closeAll(); onChanged(next); }, onStale }
  );

  const convert = useCrmMutation<[], { opportunityId: UUID; created: boolean; lead: LeadDetail }>(
    async () => {
      const result = await client.crm.leads.convert(lead.id, {
        title: convertTitle.trim(),
        estimated_value: convertValue.trim() === "" ? null : convertValue.trim().replace(",", "."),
        expected_close_date: convertCloseDate === "" ? null : convertCloseDate,
        probability_percent: convertProbability.trim() === "" ? 0 : Number(convertProbability.trim()),
        primary_project: convertProject === "" ? null : convertProject,
        reason: reason.trim(),
        expected_version: expectedVersion,
      });
      return { opportunityId: result.opportunity.id, created: result.created, lead: result.lead };
    },
    {
      onSuccess: (result) => {
        closeAll();
        onChanged(result.lead);
        // Deal-и нав (ё мавҷуда) — корбар бояд фавран онро бинад.
        router.push(`/crm/opportunities/${result.opportunityId}`);
      },
      onStale,
    }
  );

  /** Оё гузариши интихобшуда сабаб талаб мекунад? Ҷавоб танҳо аз сервер. */
  const transitionRequiresReason =
    transitions.find((item) => item.to_status === toStatus)?.requires_reason ?? false;

  const can = (action: string) => actions.includes(action);
  /**
   * Оё ҳадди аққал як тугмаи АМАЛ вуҷуд дорад?
   *
   * `view` ба ҳисоб намеравад: он ҳамеша дар рӯйхат ҳаст ва тугма намесозад.
   * Бе ин фарқ паёми «амал дастрас нест» ҳеҷ гоҳ намоён намешуд.
   */
  const hasAnyAction =
    transitions.length > 0 ||
    can(LEAD_ACTIONS.assign) ||
    can(LEAD_ACTIONS.convert) ||
    can(LEAD_ACTIONS.reopen) ||
    can(LEAD_ACTIONS.update);
  const busy = changeStatus.loading || assign.loading || reopen.loading || convert.loading;
  const lastError = changeStatus.error ?? assign.error ?? reopen.error ?? convert.error;

  return (
    <>
      {/*
        `role="group"` бо номи «Амалҳо» — ҳамон қарордоди `CrmAllowedActions`.
        Бе он тугмаҳо дар a11y tree танҳо як қатори бемаънои тугмаҳо буданд ва
        корбари screen reader намедонист, ки инҳо амалҳои ҲАМИН lead мебошанд.
        Ҳар тугма `data-testid="crm-action-<коди backend>"` мегирад: матни онҳо
        тарҷумашаванда аст, коди backend — не.
      */}
      <div
        className="row"
        role="group"
        aria-label={t("crm.common.actions")}
        aria-busy={loading}
        style={{ gap: 8, flexWrap: "wrap" }}
      >
        {loading && allowed === null ? (
          <span style={{ fontSize: 12, color: crmColors.textMuted }}>{t("crm.common.loading")}</span>
        ) : null}

        {transitions.length > 0 ? (
          <button
            type="button"
            className="crm-focusable"
            data-testid="crm-action-change-status"
            disabled={busy}
            onClick={() => {
              setToStatus(transitions[0]?.to_status ?? "");
              setOpen("status");
            }}
          >
            {t("crm.leads.action.changeStatus")}
          </button>
        ) : null}

        {can(LEAD_ACTIONS.assign) ? (
          <button
            type="button"
            className="crm-focusable"
            data-testid={`crm-action-${LEAD_ACTIONS.assign}`}
            disabled={busy}
            onClick={() => setOpen("assign")}
          >
            {t("crm.leads.action.assign")}
          </button>
        ) : null}

        {can(LEAD_ACTIONS.convert) ? (
          <button
            type="button"
            className="crm-focusable"
            data-testid={`crm-action-${LEAD_ACTIONS.convert}`}
            disabled={busy}
            onClick={() => setOpen("convert")}
          >
            {t("crm.leads.action.convert")}
          </button>
        ) : null}

        {can(LEAD_ACTIONS.reopen) ? (
          <button
            type="button"
            className="crm-focusable"
            data-testid={`crm-action-${LEAD_ACTIONS.reopen}`}
            disabled={busy}
            onClick={() => setOpen("reopen")}
          >
            {t("crm.leads.action.reopen")}
          </button>
        ) : null}

        {can(LEAD_ACTIONS.update) ? (
          <button
            type="button"
            className="crm-focusable"
            data-testid={`crm-action-${LEAD_ACTIONS.update}`}
            disabled={busy}
            onClick={() => router.push(leadRoutes.edit(lead.id))}
          >
            {t("crm.common.edit")}
          </button>
        ) : null}

        {!hasAnyAction && !loading ? (
          <span style={{ fontSize: 12, color: crmColors.textMuted }}>
            {t("crm.permissions.actionUnavailable")}
          </span>
        ) : null}
      </div>

      {/* --- гузариши ҳолат --- */}
      <CrmConfirmDialog
        open={open === "status"}
        title={t("crm.leads.status.dialogTitle")}
        confirmLabel={t("crm.common.confirm")}
        pending={changeStatus.loading}
        error={changeStatus.error === null ? null : errors.message(changeStatus.error)}
        confirmDisabled={toStatus === "" || (transitionRequiresReason && reason.trim() === "")}
        onCancel={closeAll}
        onConfirm={() => void changeStatus.mutate()}
      >
        {transitions.length === 0 ? (
          <p style={{ margin: 0 }}>{t("crm.leads.status.noTransitions")}</p>
        ) : (
          <>
            <CrmField label={t("crm.leads.status.target")} htmlFor={fieldId("to_status")} required>
              {({ describedBy, invalid, required: needed }) => (
                <CrmSelect
                  id={fieldId("to_status")}
                  testId="crm-lead-to_status"
                  value={toStatus}
                  onChange={setToStatus}
                  disabled={changeStatus.loading}
                  describedBy={describedBy}
                  invalid={invalid}
            required={needed}
                  options={transitions.map((item) => ({
                    value: item.to_status,
                    label: dictionaries.label("LeadStatus", item.to_status),
                  }))}
                />
              )}
            </CrmField>
            <CrmField
              label={t("crm.common.reason")}
              htmlFor={fieldId("status_reason")}
              required={transitionRequiresReason}
              hint={transitionRequiresReason ? t("crm.leads.status.reasonRequired") : undefined}
              error={errors.fieldErrors(changeStatus.error).reason}
            >
              {({ describedBy, invalid, required: needed }) => (
                <input
                  id={fieldId("status_reason")}
                  data-testid="crm-lead-reason"
                  type="text"
                  className="crm-focusable"
                  value={reason}
                  disabled={changeStatus.loading}
                  aria-describedby={describedBy}
                  aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
                  onChange={(event) => setReason(event.target.value)}
                  style={controlStyle(invalid)}
                />
              )}
            </CrmField>
          </>
        )}
      </CrmConfirmDialog>

      {/* --- таъинот --- */}
      <CrmConfirmDialog
        open={open === "assign"}
        title={t("crm.leads.assign.dialogTitle")}
        confirmLabel={t("crm.common.assign")}
        pending={assign.loading}
        error={assign.error === null ? null : errors.message(assign.error)}
        confirmDisabled={assignee.trim() === ""}
        onCancel={closeAll}
        onConfirm={() => void assign.mutate()}
      >
        <CrmReferencePicker
          id={fieldId("assignee")}
          testId="crm-lead-assigned_to"
          label={t("crm.leads.assign.user")}
          value={assignee}
          onChange={setAssignee}
          load={loadCompanyUsers}
          hint={t("crm.leads.assign.userHint")}
          error={errors.fieldErrors(assign.error).assigned_to}
          required
          disabled={assign.loading}
          enabled={open === "assign"}
        />
        <CrmField label={t("crm.common.reason")} htmlFor={fieldId("assign_reason")}>
          {({ describedBy, invalid, required: needed }) => (
            <input
              id={fieldId("assign_reason")}
              data-testid="crm-lead-reason"
              type="text"
              className="crm-focusable"
              value={reason}
              disabled={assign.loading}
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
              onChange={(event) => setReason(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
      </CrmConfirmDialog>

      {/* --- конверсия --- */}
      <CrmConfirmDialog
        open={open === "convert"}
        title={t("crm.leads.convert.dialogTitle")}
        message={t("crm.leads.convert.hint")}
        confirmLabel={t("crm.leads.convert.submit")}
        pending={convert.loading}
        error={convert.error === null ? null : errors.message(convert.error)}
        onCancel={closeAll}
        onConfirm={() => void convert.mutate()}
      >
        <CrmField label={t("crm.leads.convert.title")} htmlFor={fieldId("convert_title")}>
          {({ describedBy, invalid, required: needed }) => (
            <input
              id={fieldId("convert_title")}
              data-testid="crm-convert-title"
              type="text"
              className="crm-focusable"
              value={convertTitle}
              disabled={convert.loading}
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
              onChange={(event) => setConvertTitle(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
        <CrmField
          label={t("crm.leads.convert.value")}
          htmlFor={fieldId("convert_value")}
          error={errors.fieldErrors(convert.error).estimated_value}
        >
          {({ describedBy, invalid, required: needed }) => (
            <input
              id={fieldId("convert_value")}
              data-testid="crm-convert-estimated_value"
              type="text"
              inputMode="decimal"
              className="crm-focusable"
              value={convertValue}
              disabled={convert.loading}
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
              onChange={(event) => setConvertValue(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
        <CrmField label={t("crm.leads.convert.closeDate")} htmlFor={fieldId("convert_close")}>
          {({ describedBy, invalid, required: needed }) => (
            <input
              id={fieldId("convert_close")}
              data-testid="crm-convert-expected_close_date"
              type="date"
              className="crm-focusable"
              value={convertCloseDate}
              disabled={convert.loading}
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
              onChange={(event) => setConvertCloseDate(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
        <CrmField
          label={t("crm.leads.convert.probability")}
          htmlFor={fieldId("convert_probability")}
          error={errors.fieldErrors(convert.error).probability_percent}
        >
          {({ describedBy, invalid, required: needed }) => (
            <input
              id={fieldId("convert_probability")}
              data-testid="crm-convert-probability_percent"
              type="number"
              min={0}
              max={100}
              className="crm-focusable"
              value={convertProbability}
              disabled={convert.loading}
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
              onChange={(event) => setConvertProbability(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
        <CrmReferencePicker
          id={fieldId("convert_project")}
          testId="crm-convert-primary_project"
          label={t("crm.leads.convert.project")}
          value={convertProject}
          onChange={setConvertProject}
          load={loadProjects}
          error={errors.fieldErrors(convert.error).primary_project}
          disabled={convert.loading}
          enabled={open === "convert"}
        />
        <CrmField label={t("crm.common.reason")} htmlFor={fieldId("convert_reason")}>
          {({ describedBy, invalid, required: needed }) => (
            <input
              id={fieldId("convert_reason")}
              data-testid="crm-convert-reason"
              type="text"
              className="crm-focusable"
              value={reason}
              disabled={convert.loading}
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
              onChange={(event) => setReason(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
      </CrmConfirmDialog>

      {/* --- аз нав кушодан --- */}
      <CrmConfirmDialog
        open={open === "reopen"}
        title={t("crm.leads.reopen.dialogTitle")}
        message={t("crm.leads.reopen.hint")}
        confirmLabel={t("crm.leads.action.reopen")}
        pending={reopen.loading}
        error={reopen.error === null ? null : errors.message(reopen.error)}
        confirmDisabled={reason.trim() === ""}
        onCancel={closeAll}
        onConfirm={() => void reopen.mutate()}
      >
        <CrmField
          label={t("crm.common.reason")}
          htmlFor={fieldId("reopen_reason")}
          required
          error={errors.fieldErrors(reopen.error).reason}
        >
          {({ describedBy, invalid, required: needed }) => (
            <input
              id={fieldId("reopen_reason")}
              data-testid="crm-lead-reason"
              type="text"
              className="crm-focusable"
              value={reason}
              disabled={reopen.loading}
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
              onChange={(event) => setReason(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
      </CrmConfirmDialog>

      {showConflict ? (
        <CrmVersionConflictDialog
          error={lastError}
          onReload={() => {
            setShowConflict(false);
            closeAll();
            // Хониши нав аз ҷониби волид (саҳифа) иҷро мешавад: маҳз ӯ
            // `allowed-actions`-ро низ аз нав мегирад.
            onChanged(lead);
          }}
          onDismiss={() => setShowConflict(false)}
        />
      ) : null}
    </>
  );
}

export default LeadActions;
