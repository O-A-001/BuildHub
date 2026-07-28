"use client";

// Диалогҳои амали НАМОИШ: сохтан, таҳрир, тасдиқ, анҷом, бекоркунӣ, вақти нав,
// «мизоҷ наомад».
//
// ЧОР ҚОИДА:
//
// 1. ҲЕҶ ГУЗАРИШ ҲИСОБ НАМЕШАВАД — кушодани диалогро `CrmAllowedActions` қарор
//    мекунад ва он танҳо ба ҷавоби `allowed-actions` такя мекунад.
//
// 2. ҶАВОБИ ҲАР MUTATION `warnings` ДОРАД (ҳатто холӣ). Диалог онро ба волид
//    мегузаронад — бархӯрди ҷадвал ва сиёсати ҳолати объект маҳз аз он ҷо
//    мерасанд ва бесадо мондани онҳо камбудии ҷиддӣ мебуд.
//
// 3. `strict` ва `force` ду қарори ГУНОГУНанд: `strict` бархӯрди ҷадвалро аз
//    огоҳӣ ба хатои сахт табдил медиҳад, `force` бошад намоиши объекти аз бозор
//    баромадаро иҷозат медиҳад. Онҳо ҳеҷ гоҳ якҷоя гузошта намешаванд.
//
// 4. `expected_version` ҳамеша аз ҷавоби охирини сервер.

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  CrmShowing,
  CrmShowingCreateBody,
  CrmShowingUpdateBody,
  CrmShowingWithWarnings,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmConfirmDialog } from "../shared/components";
import { checkboxStyle, crmColors } from "../shared/components/styles";
import { useCrmError } from "../shared/errors";
import { useCrmMutation } from "../shared/hooks";
import { fromDateTimeInputValue, toDateTimeInputValue } from "../calendar/model";
import {
  CrmFormField,
  CrmRefPicker,
  CrmUserSelect,
  type CrmRefOption,
} from "../activities/pickers";

export interface ShowingDialogHandlers {
  /** Сатри нав/навшуда бо огоҳиҳо — волид ҳардуро истифода мебарад. */
  onDone: (result: CrmShowingWithWarnings) => void;
  /** 409 `stale_version`. */
  onStale: (error: unknown) => void;
  onClose: () => void;
}

interface VersionedShowingDialogProps extends ShowingDialogHandlers {
  open: boolean;
  showingId: UUID;
  expectedVersion: number;
}

function scheduleProblem(start: string, end: string): "required" | "order" | null {
  if (start === "" || end === "") return "required";
  if (end <= start) return "order";
  return null;
}

// --- сохтан ------------------------------------------------------------------

export interface ShowingCreateDialogProps extends ShowingDialogHandlers {
  open: boolean;
  timeZone: string;
  initialContact?: CrmRefOption | null;
  initialUnit?: CrmRefOption | null;
  /**
   * Lead ва deal-и тайёр — контексти экрани интихоби объект ё саҳифаи deal.
   *
   * Онҳо ҳамон қоидаи `initialContact`/`initialUnit`-ро доранд: қимат ТАНҲО
   * пешфарзи майдон аст ва корбар онро иваз карда метавонад.
   */
  initialLead?: CrmRefOption | null;
  initialOpportunity?: CrmRefOption | null;
  initialStart?: string;
}

export function ShowingCreateDialog({
  open,
  timeZone,
  initialContact = null,
  initialUnit = null,
  initialLead = null,
  initialOpportunity = null,
  initialStart = "",
  onDone,
  onStale,
  onClose,
}: ShowingCreateDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const uid = useId();

  const [contact, setContact] = useState<CrmRefOption | null>(initialContact);
  const [unit, setUnit] = useState<CrmRefOption | null>(initialUnit);
  const [lead, setLead] = useState<CrmRefOption | null>(initialLead);
  const [opportunity, setOpportunity] = useState<CrmRefOption | null>(initialOpportunity);
  const [agent, setAgent] = useState("");
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState("");
  const [location, setLocation] = useState("");
  const [customerComment, setCustomerComment] = useState("");
  const [agentComment, setAgentComment] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [strict, setStrict] = useState(false);
  const [force, setForce] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setContact(initialContact);
    setUnit(initialUnit);
    setLead(initialLead);
    setOpportunity(initialOpportunity);
    setStart(initialStart);
    setTouched(false);
  }, [open, initialContact, initialUnit, initialLead, initialOpportunity, initialStart]);

  const mutation = useCrmMutation(
    (body: CrmShowingCreateBody) => client.crm.showings.create(body),
    { onSuccess: onDone, onStale }
  );

  const serverFields = fieldErrors(mutation.error);
  const schedule = scheduleProblem(start, end);
  const contactMissing = contact === null;
  const unitMissing = unit === null;
  const invalid = contactMissing || unitMissing || schedule !== null;

  const submit = useCallback(() => {
    setTouched(true);
    if (invalid || contact === null || unit === null) return;
    const startIso = fromDateTimeInputValue(start, timeZone);
    const endIso = fromDateTimeInputValue(end, timeZone);
    if (startIso === null || endIso === null) return;
    const body: CrmShowingCreateBody = {
      contact: contact.id,
      unit: unit.id,
      scheduled_start: startIso,
      scheduled_end: endIso,
      meeting_location: location,
      customer_comment: customerComment,
      agent_comment: agentComment,
      next_step: nextStep,
      strict,
      force,
    };
    if (agent !== "") body.assigned_agent = agent;
    if (lead !== null) body.lead = lead.id;
    if (opportunity !== null) body.opportunity = opportunity.id;
    void mutation.mutate(body);
  }, [
    agent,
    agentComment,
    contact,
    customerComment,
    end,
    force,
    invalid,
    lead,
    location,
    mutation,
    nextStep,
    opportunity,
    start,
    strict,
    timeZone,
    unit,
  ]);

  const lookups = client.crm.showings.lookups;

  const scheduleError =
    touched && schedule !== null
      ? schedule === "order"
        ? t("crm.showings.error.endBeforeStart")
        : t("crm.showings.error.scheduleRequired")
      : null;

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.showings.createTitle")}
      message={t("crm.showings.createSubtitle")}
      confirmLabel={t("crm.common.create")}
      pending={mutation.loading}
      error={mutation.error === null ? null : message(mutation.error)}
      dismissible={!mutation.loading}
      onConfirm={submit}
      onCancel={onClose}
    >
      <CrmRefPicker
        id={`${uid}-contact`}
        testId="crm-showing-contact"
        label={t("crm.showings.field.contact")}
        help={t("crm.showings.help.contact")}
        required
        value={contact}
        onChange={setContact}
        error={
          serverFields.contact ??
          (touched && contactMissing ? t("crm.showings.error.contactRequired") : null)
        }
        load={async (search, signal) => {
          void signal;
          const page = await lookups.contacts({ search });
          return page.results.map((row) => ({ id: row.id, label: row.display_name }));
        }}
      />

      <CrmRefPicker
        id={`${uid}-unit`}
        testId="crm-showing-unit"
        label={t("crm.showings.field.unit")}
        help={t("crm.showings.help.unit")}
        required
        value={unit}
        onChange={setUnit}
        error={
          serverFields.unit ??
          (touched && unitMissing ? t("crm.showings.error.unitRequired") : null)
        }
        load={async (search, signal) => {
          void signal;
          // Каталоги объектҳо Phase 2 аст ва методи тайёр дорад — нусхаи дуюми
          // ҳамон дархост дар CRM сохта намешавад.
          const page = await client.listUnits({ search, page_size: 20 });
          return page.results.map((row) => ({
            id: row.id,
            label: row.number,
            hint: row.label === "" ? undefined : row.label,
          }));
        }}
      />

      <CrmUserSelect
        id={`${uid}-agent`}
        testId="crm-showing-assigned_agent"
        label={t("crm.showings.field.agent")}
        help={t("crm.showings.help.agent")}
        value={agent}
        onChange={setAgent}
        emptyLabel={t("crm.common.notSet")}
        error={serverFields.assigned_agent ?? null}
      />

      <CrmFormField
        id={`${uid}-start`}
        testId="crm-showing-scheduled_start"
        label={t("crm.showings.field.scheduledStart")}
        help={t("crm.showings.help.schedule")}
        required
        error={serverFields.scheduled_start ?? scheduleError}
      >
        {(props) => (
          <input
            {...props}
            type="datetime-local"
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-end`}
        testId="crm-showing-scheduled_end"
        label={t("crm.showings.field.scheduledEnd")}
        required
        error={serverFields.scheduled_end ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="datetime-local"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-location`}
        testId="crm-showing-meeting_location"
        label={t("crm.showings.field.location")}
        help={t("crm.showings.help.location")}
        error={serverFields.meeting_location ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-customer`}
        testId="crm-showing-customer_feedback"
        label={t("crm.showings.field.customerComment")}
        help={t("crm.showings.help.customerComment")}
        error={serverFields.customer_comment ?? null}
      >
        {(props) => (
          <textarea
            {...props}
            rows={2}
            maxLength={512}
            value={customerComment}
            onChange={(event) => setCustomerComment(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-agent-comment`}
        testId="crm-showing-agent_comment"
        label={t("crm.showings.field.agentComment")}
        help={t("crm.showings.help.agentComment")}
        error={serverFields.agent_comment ?? null}
      >
        {(props) => (
          <textarea
            {...props}
            rows={2}
            maxLength={512}
            value={agentComment}
            onChange={(event) => setAgentComment(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-next`}
        testId="crm-showing-next_action"
        label={t("crm.showings.field.nextStep")}
        help={t("crm.showings.help.nextStep")}
        error={serverFields.next_step ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={nextStep}
            onChange={(event) => setNextStep(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmRefPicker
        id={`${uid}-lead`}
        testId="crm-showing-lead"
        label={t("crm.showings.field.lead")}
        value={lead}
        onChange={setLead}
        error={serverFields.lead ?? null}
        load={async (search, signal) => {
          void signal;
          const page = await lookups.leads({ search });
          return page.results.map((row) => ({ id: row.id, label: row.title }));
        }}
      />

      <CrmRefPicker
        id={`${uid}-opportunity`}
        testId="crm-showing-opportunity"
        label={t("crm.showings.field.opportunity")}
        help={t("crm.showings.interest.notice")}
        value={opportunity}
        onChange={setOpportunity}
        error={serverFields.opportunity ?? null}
        load={async (search, signal) => {
          void signal;
          const page = await lookups.opportunities({ search });
          return page.results.map((row) => ({ id: row.id, label: row.title }));
        }}
      />

      <label className="row" style={{ gap: 8, alignItems: "center" }}>
        <input
          type="checkbox"
          style={checkboxStyle}
          checked={strict}
          onChange={(event) => setStrict(event.target.checked)}
        />
        <span>{t("crm.showings.strict")}</span>
      </label>
      <span className="muted" style={{ fontSize: 11 }}>
        {t("crm.showings.strictHelp")}
      </span>

      <label className="row" style={{ gap: 8, alignItems: "center" }}>
        <input
          type="checkbox"
          style={checkboxStyle}
          checked={force}
          onChange={(event) => setForce(event.target.checked)}
        />
        <span>{t("crm.showings.force")}</span>
      </label>
      <span className="muted" style={{ fontSize: 11 }}>
        {t("crm.showings.forceHelp")}
      </span>
    </CrmConfirmDialog>
  );
}

// --- таҳрир ------------------------------------------------------------------

export interface ShowingUpdateDialogProps extends VersionedShowingDialogProps {
  showing: CrmShowing;
  timeZone: string;
}

export function ShowingUpdateDialog({
  open,
  showing,
  showingId,
  expectedVersion,
  timeZone,
  onDone,
  onStale,
  onClose,
}: ShowingUpdateDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const uid = useId();

  const initialStart = useMemo(
    () => toDateTimeInputValue(showing.scheduled_start, timeZone),
    [showing.scheduled_start, timeZone]
  );
  const initialEnd = useMemo(
    () => toDateTimeInputValue(showing.scheduled_end, timeZone),
    [showing.scheduled_end, timeZone]
  );

  const [agent, setAgent] = useState(showing.assigned_agent ?? "");
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const [location, setLocation] = useState(showing.meeting_location);
  const [customerComment, setCustomerComment] = useState(showing.customer_comment);
  const [agentComment, setAgentComment] = useState(showing.agent_comment);
  const [nextStep, setNextStep] = useState(showing.next_step);

  useEffect(() => {
    if (!open) return;
    setAgent(showing.assigned_agent ?? "");
    setStart(initialStart);
    setEnd(initialEnd);
    setLocation(showing.meeting_location);
    setCustomerComment(showing.customer_comment);
    setAgentComment(showing.agent_comment);
    setNextStep(showing.next_step);
  }, [open, showing, initialStart, initialEnd]);

  const changed = useMemo<CrmShowingUpdateBody>(() => {
    const body: CrmShowingUpdateBody = {};
    if (agent !== (showing.assigned_agent ?? "")) body.assigned_agent = agent === "" ? null : agent;
    if (start !== initialStart) {
      const iso = fromDateTimeInputValue(start, timeZone);
      if (iso !== null) body.scheduled_start = iso;
    }
    if (end !== initialEnd) {
      const iso = fromDateTimeInputValue(end, timeZone);
      if (iso !== null) body.scheduled_end = iso;
    }
    if (location !== showing.meeting_location) body.meeting_location = location;
    if (customerComment !== showing.customer_comment) body.customer_comment = customerComment;
    if (agentComment !== showing.agent_comment) body.agent_comment = agentComment;
    if (nextStep !== showing.next_step) body.next_step = nextStep;
    return body;
  }, [
    agent,
    agentComment,
    customerComment,
    end,
    initialEnd,
    initialStart,
    location,
    nextStep,
    showing,
    start,
    timeZone,
  ]);

  const dirty = Object.keys(changed).length > 0;

  const mutation = useCrmMutation(
    () => client.crm.showings.update(showingId, changed, expectedVersion),
    { onSuccess: onDone, onStale }
  );

  const serverFields = fieldErrors(mutation.error);
  const problem = scheduleProblem(start, end);

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.showings.action.update")}
      confirmLabel={t("crm.common.save")}
      pending={mutation.loading}
      confirmDisabled={!dirty || problem !== null}
      error={mutation.error === null ? null : message(mutation.error)}
      dismissible={!mutation.loading && !dirty}
      onConfirm={() => {
        if (!dirty || problem !== null) return;
        void mutation.mutate();
      }}
      onCancel={onClose}
    >
      {dirty ? (
        <p style={{ margin: 0, fontWeight: 600, fontSize: 12, color: crmColors.textMuted }}>
          {t("crm.common.unsavedChanges")}
        </p>
      ) : null}

      <CrmUserSelect
        id={`${uid}-agent`}
        testId="crm-showing-assigned_agent"
        label={t("crm.showings.field.agent")}
        help={t("crm.showings.help.agent")}
        value={agent}
        onChange={setAgent}
        emptyLabel={t("crm.common.notSet")}
        error={serverFields.assigned_agent ?? null}
      />

      <CrmFormField
        id={`${uid}-start`}
        testId="crm-showing-scheduled_start"
        label={t("crm.showings.field.scheduledStart")}
        help={t("crm.showings.help.schedule")}
        error={
          serverFields.scheduled_start ??
          (problem === "order" ? t("crm.showings.error.endBeforeStart") : null)
        }
      >
        {(props) => (
          <input
            {...props}
            type="datetime-local"
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-end`}
        testId="crm-showing-scheduled_end"
        label={t("crm.showings.field.scheduledEnd")}
        error={serverFields.scheduled_end ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="datetime-local"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-location`}
        testId="crm-showing-meeting_location"
        label={t("crm.showings.field.location")}
        help={t("crm.showings.help.location")}
        error={serverFields.meeting_location ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-customer`}
        testId="crm-showing-customer_feedback"
        label={t("crm.showings.field.customerComment")}
        error={serverFields.customer_comment ?? null}
      >
        {(props) => (
          <textarea
            {...props}
            rows={2}
            maxLength={512}
            value={customerComment}
            onChange={(event) => setCustomerComment(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-agent-comment`}
        testId="crm-showing-agent_comment"
        label={t("crm.showings.field.agentComment")}
        error={serverFields.agent_comment ?? null}
      >
        {(props) => (
          <textarea
            {...props}
            rows={2}
            maxLength={512}
            value={agentComment}
            onChange={(event) => setAgentComment(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-next`}
        testId="crm-showing-next_action"
        label={t("crm.showings.field.nextStep")}
        help={t("crm.showings.help.nextStep")}
        error={serverFields.next_step ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={nextStep}
            onChange={(event) => setNextStep(event.target.value)}
          />
        )}
      </CrmFormField>
    </CrmConfirmDialog>
  );
}

// --- амалҳои сабабдор --------------------------------------------------------

interface ReasonShowingDialogProps extends VersionedShowingDialogProps {
  title: string;
  hint: string;
  confirmLabel: string;
  danger: boolean;
  reasonRequired: boolean;
  run: (reason: string) => Promise<CrmShowingWithWarnings>;
}

function ShowingReasonDialog({
  open,
  title,
  hint,
  confirmLabel,
  danger,
  reasonRequired,
  run,
  onDone,
  onStale,
  onClose,
}: ReasonShowingDialogProps) {
  const { t } = useLocale();
  const { message, fieldErrors } = useCrmError();
  const uid = useId();

  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason("");
    setTouched(false);
  }, [open]);

  const mutation = useCrmMutation(() => run(reason), { onSuccess: onDone, onStale });
  const serverFields = fieldErrors(mutation.error);
  const missing = reasonRequired && reason.trim() === "";

  return (
    <CrmConfirmDialog
      open={open}
      title={title}
      message={hint}
      confirmLabel={confirmLabel}
      danger={danger}
      pending={mutation.loading}
      error={mutation.error === null ? null : message(mutation.error)}
      dismissible={!mutation.loading}
      onConfirm={() => {
        setTouched(true);
        if (missing) return;
        void mutation.mutate();
      }}
      onCancel={onClose}
    >
      <CrmFormField
        id={`${uid}-reason`}
        testId="crm-showing-reason"
        label={t("crm.showings.field.reason")}
        help={t("crm.showings.help.reason")}
        required={reasonRequired}
        error={
          serverFields.reason ??
          (touched && missing ? t("crm.showings.error.reasonRequired") : null)
        }
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        )}
      </CrmFormField>
    </CrmConfirmDialog>
  );
}

export function ShowingConfirmDialog(props: VersionedShowingDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  return (
    <ShowingReasonDialog
      {...props}
      title={t("crm.showings.dialog.confirmTitle")}
      hint={t("crm.showings.dialog.confirmHint")}
      confirmLabel={t("crm.showings.action.confirm")}
      danger={false}
      reasonRequired={false}
      run={(reason) =>
        client.crm.showings.confirm(props.showingId, { reason }, props.expectedVersion)
      }
    />
  );
}

export function ShowingCancelDialog(props: VersionedShowingDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  return (
    <ShowingReasonDialog
      {...props}
      title={t("crm.showings.dialog.cancelTitle")}
      hint={t("crm.showings.dialog.cancelHint")}
      confirmLabel={t("crm.showings.dialog.cancelConfirm")}
      danger
      reasonRequired
      run={(reason) =>
        client.crm.showings.cancel(props.showingId, { reason }, props.expectedVersion)
      }
    />
  );
}

export function ShowingNoShowDialog(props: VersionedShowingDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  return (
    <ShowingReasonDialog
      {...props}
      title={t("crm.showings.dialog.noShowTitle")}
      hint={t("crm.showings.dialog.noShowHint")}
      confirmLabel={t("crm.showings.action.markNoShow")}
      danger
      reasonRequired
      run={(reason) =>
        client.crm.showings.markNoShow(props.showingId, { reason }, props.expectedVersion)
      }
    />
  );
}

// --- анҷом -------------------------------------------------------------------

export function ShowingCompleteDialog({
  open,
  showingId,
  expectedVersion,
  onDone,
  onStale,
  onClose,
}: VersionedShowingDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const uid = useId();

  const [outcome, setOutcome] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setOutcome("");
    setNextStep("");
    setTouched(false);
  }, [open]);

  const mutation = useCrmMutation(
    () =>
      client.crm.showings.complete(
        showingId,
        { outcome, next_step: nextStep },
        expectedVersion
      ),
    { onSuccess: onDone, onStale }
  );

  const serverFields = fieldErrors(mutation.error);
  const missing = outcome.trim() === "";

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.showings.dialog.completeTitle")}
      message={t("crm.showings.dialog.completeHint")}
      confirmLabel={t("crm.showings.action.complete")}
      pending={mutation.loading}
      error={mutation.error === null ? null : message(mutation.error)}
      dismissible={!mutation.loading}
      onConfirm={() => {
        setTouched(true);
        if (missing) return;
        void mutation.mutate();
      }}
      onCancel={onClose}
    >
      <CrmFormField
        id={`${uid}-outcome`}
        testId="crm-showing-outcome"
        label={t("crm.showings.field.outcome")}
        help={t("crm.showings.help.outcome")}
        required
        error={
          serverFields.outcome ??
          (touched && missing ? t("crm.showings.error.outcomeRequired") : null)
        }
      >
        {(props) => (
          <textarea
            {...props}
            rows={3}
            maxLength={512}
            value={outcome}
            onChange={(event) => setOutcome(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-next`}
        testId="crm-showing-next_action"
        label={t("crm.showings.field.nextStep")}
        help={t("crm.showings.help.nextStep")}
        error={serverFields.next_step ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={nextStep}
            onChange={(event) => setNextStep(event.target.value)}
          />
        )}
      </CrmFormField>
    </CrmConfirmDialog>
  );
}

// --- вақти нав ---------------------------------------------------------------

export interface ShowingRescheduleDialogProps extends VersionedShowingDialogProps {
  timeZone: string;
  currentStart: string;
  currentEnd: string;
}

export function ShowingRescheduleDialog({
  open,
  showingId,
  expectedVersion,
  timeZone,
  currentStart,
  currentEnd,
  onDone,
  onStale,
  onClose,
}: ShowingRescheduleDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const uid = useId();

  const initialStart = useMemo(
    () => toDateTimeInputValue(currentStart, timeZone),
    [currentStart, timeZone]
  );
  const initialEnd = useMemo(
    () => toDateTimeInputValue(currentEnd, timeZone),
    [currentEnd, timeZone]
  );

  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const [reason, setReason] = useState("");
  const [strict, setStrict] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStart(initialStart);
    setEnd(initialEnd);
    setReason("");
    setStrict(false);
    setTouched(false);
  }, [open, initialStart, initialEnd]);

  const mutation = useCrmMutation(
    () => {
      const startIso = fromDateTimeInputValue(start, timeZone);
      const endIso = fromDateTimeInputValue(end, timeZone);
      if (startIso === null || endIso === null) {
        return Promise.reject(new Error("schedule-missing"));
      }
      return client.crm.showings.reschedule(
        showingId,
        { scheduled_start: startIso, scheduled_end: endIso, reason, strict },
        expectedVersion
      );
    },
    { onSuccess: onDone, onStale }
  );

  const serverFields = fieldErrors(mutation.error);
  const problem = scheduleProblem(start, end);
  const localError =
    touched && problem !== null
      ? problem === "order"
        ? t("crm.showings.error.endBeforeStart")
        : t("crm.showings.error.scheduleRequired")
      : null;

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.showings.dialog.rescheduleTitle")}
      message={t("crm.showings.dialog.rescheduleHint")}
      confirmLabel={t("crm.showings.action.reschedule")}
      pending={mutation.loading}
      error={mutation.error === null ? null : message(mutation.error)}
      dismissible={!mutation.loading}
      onConfirm={() => {
        setTouched(true);
        if (problem !== null) return;
        void mutation.mutate();
      }}
      onCancel={onClose}
    >
      <CrmFormField
        id={`${uid}-start`}
        testId="crm-showing-scheduled_start"
        label={t("crm.showings.field.scheduledStart")}
        help={t("crm.showings.help.schedule")}
        required
        error={serverFields.scheduled_start ?? localError}
      >
        {(props) => (
          <input
            {...props}
            type="datetime-local"
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-end`}
        testId="crm-showing-scheduled_end"
        label={t("crm.showings.field.scheduledEnd")}
        required
        error={serverFields.scheduled_end ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="datetime-local"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-reason`}
        testId="crm-showing-reason"
        label={t("crm.showings.field.reason")}
        help={t("crm.showings.help.reason")}
        error={serverFields.reason ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        )}
      </CrmFormField>

      <label className="row" style={{ gap: 8, alignItems: "center" }}>
        <input
          type="checkbox"
          style={checkboxStyle}
          checked={strict}
          onChange={(event) => setStrict(event.target.checked)}
        />
        <span>{t("crm.showings.strict")}</span>
      </label>
      <span className="muted" style={{ fontSize: 11 }}>
        {t("crm.showings.strictHelp")}
      </span>
    </CrmConfirmDialog>
  );
}
