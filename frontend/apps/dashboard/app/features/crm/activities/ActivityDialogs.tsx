"use client";

// Диалогҳои амали фаъолият: сохтан, анҷом, бекоркунӣ, вақти нав, аз нав кушодан.
//
// СЕ ҚОИДАИ ҲАМАИ ДИАЛОГҲОИ ИН ФАЙЛ:
//
// 1. ҲЕҶ ГУЗАРИШ ҲИСОБ НАМЕШАВАД. Диалог намепурсад, ки ҳолати ҷорӣ чист —
//    кушодани онро панели `CrmAllowedActions` қарор мекунад ва он танҳо ба
//    ҷавоби `allowed-actions` такя мекунад.
//
// 2. `expected_version` ҲАМЕША аз ҷавоби ОХИРИНИ сервер меояд (`row_version`),
//    ҳеҷ гоҳ бо даст афзоиш намеёбад. Ҳангоми 409 `stale_version` диалог хаторо
//    ба волид мегузаронад — маҳз он `CrmVersionConflictDialog`-ро мекушояд.
//
// 3. ҲИМОЯИ SUBMIT-и ДУКАРАТА дар `useCrmMutation` аст (қулфи `ref`), на дар
//    `disabled`-и тугма: байни клики аввал ва render-и нав чанд миллисония ҳаст
//    ва клики дуюм аз он мегузарад.
//
// Хатои МАЙДОН аз `useCrmError().fieldErrors` меояд — ҳамон майдоне, ки сервер
// номбар кардааст, худаш паёмро мегирад. Матни хом ҳеҷ гоҳ нишон дода намешавад.

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  CrmActivity,
  CrmActivityCreateBody,
  CrmActivityUpdateBody,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmConfirmDialog } from "../shared/components";
import { checkboxStyle, crmColors } from "../shared/components/styles";
import { useCrmError } from "../shared/errors";
import { useCrmDictionaries, useCrmMutation } from "../shared/hooks";
import { fromDateTimeInputValue, toDateTimeInputValue } from "../calendar/model";
import { activityTypeOptions } from "./constants";
import { CrmFormField, CrmRefPicker, CrmUserSelect, type CrmRefOption } from "./pickers";

/** Он чизе, ки ҳар диалог пас аз муваффақият ба волид мегӯяд. */
export interface ActivityDialogHandlers {
  /** Сатри нав/навшуда — волид рӯйхат ё саҳифаро нав мекунад. */
  onDone: (activity: CrmActivity) => void;
  /** 409 `stale_version` — волид диалоги ихтилофро мекушояд. */
  onStale: (error: unknown) => void;
  onClose: () => void;
}

interface VersionedDialogProps extends ActivityDialogHandlers {
  open: boolean;
  activityId: UUID;
  /** `row_version`-и ОХИРИНИ маълум (аз `allowed-actions` ё аз худи сатр). */
  expectedVersion: number;
}

// --- ёрдамчиёни муштарак -----------------------------------------------------

/** Хатои ҷуфти вақт; `null` агар ҳама чиз дуруст бошад. */
function scheduleProblem(start: string, end: string): "required" | "order" | null {
  if (start === "" || end === "") return "required";
  if (end <= start) return "order";
  return null;
}

// --- сохтан ------------------------------------------------------------------

export interface ActivityCreateDialogProps extends ActivityDialogHandlers {
  open: boolean;
  /** Минтақаи вақти ШИРКАТ — майдонҳои вақт маҳз дар он кор мекунанд. */
  timeZone: string;
  /** Пайвандҳои пешакӣ (масалан аз саҳифаи тамос ё аз катаки тақвим). */
  initialContact?: CrmRefOption | null;
  initialLead?: CrmRefOption | null;
  initialOpportunity?: CrmRefOption | null;
  /** Санаи пешакӣ дар шакли `datetime-local` (аз slot-и тақвим). */
  initialStart?: string;
}

export function ActivityCreateDialog({
  open,
  timeZone,
  initialContact = null,
  initialLead = null,
  initialOpportunity = null,
  initialStart = "",
  onDone,
  onStale,
  onClose,
}: ActivityCreateDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const dictionaries = useCrmDictionaries();
  const uid = useId();

  const [type, setType] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("");
  const [assignee, setAssignee] = useState("");
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState("");
  const [location, setLocation] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [allowOverlap, setAllowOverlap] = useState(false);
  const [contact, setContact] = useState<CrmRefOption | null>(initialContact);
  const [lead, setLead] = useState<CrmRefOption | null>(initialLead);
  const [opportunity, setOpportunity] = useState<CrmRefOption | null>(initialOpportunity);
  const [touched, setTouched] = useState(false);

  // Ҳангоми кушодани такрорӣ форма аз нав пур мешавад: диалоги пӯшида дар
  // дарахт мемонад ва бе ин sync маълумоти кӯҳнаро нигоҳ медошт.
  useEffect(() => {
    if (!open) return;
    setStart(initialStart);
    setContact(initialContact);
    setLead(initialLead);
    setOpportunity(initialOpportunity);
    setTouched(false);
  }, [open, initialStart, initialContact, initialLead, initialOpportunity]);

  // Қимати `<option>` UUID-и сатр аст, на код: `POST /crm/activities/`
  // `PrimaryKeyRelatedField` дорад ва кодро рад мекунад.
  const activityTypes = activityTypeOptions(dictionaries.data.activityTypes);
  const priorities = dictionaries.options("LeadPriority");

  const create = useCrmMutation(
    (body: CrmActivityCreateBody) => client.crm.activities.create(body),
    { onSuccess: onDone, onStale }
  );

  const serverFields = fieldErrors(create.error);
  const schedule = scheduleProblem(start, end);
  const typeMissing = type === "";
  // Ҳарду вақт метавонанд холӣ бошанд (вазифаи бе мӯҳлат) — вале агар яке пур
  // бошад, дуюмаш низ лозим аст.
  const scheduleTouched = start !== "" || end !== "";
  const localScheduleError =
    scheduleTouched && schedule !== null
      ? schedule === "order"
        ? t("crm.activities.error.endBeforeStart")
        : t("crm.activities.error.scheduleRequired")
      : null;

  const invalid = typeMissing || localScheduleError !== null;

  const submit = useCallback(() => {
    setTouched(true);
    if (invalid) return;
    const body: CrmActivityCreateBody = {
      activity_type: type,
      subject,
      description,
      is_private: isPrivate,
      allow_overlap: allowOverlap,
    };
    if (priority !== "") body.priority = priority;
    if (assignee !== "") body.assigned_to = assignee;
    if (location !== "") body.location = location;
    if (meetingLink !== "") body.meeting_link = meetingLink;
    if (nextAction !== "") body.next_action = nextAction;
    if (contact !== null) body.contact = contact.id;
    if (lead !== null) body.lead = lead.id;
    if (opportunity !== null) body.opportunity = opportunity.id;
    const startIso = fromDateTimeInputValue(start, timeZone);
    const endIso = fromDateTimeInputValue(end, timeZone);
    if (startIso !== null) body.scheduled_start = startIso;
    if (endIso !== null) body.scheduled_end = endIso;
    void create.mutate(body);
  }, [
    allowOverlap,
    assignee,
    contact,
    create,
    description,
    end,
    invalid,
    isPrivate,
    lead,
    location,
    meetingLink,
    nextAction,
    opportunity,
    priority,
    start,
    subject,
    timeZone,
    type,
  ]);

  const lookups = client.crm.activities.lookups;

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.activities.createTitle")}
      message={t("crm.activities.createSubtitle")}
      confirmLabel={t("crm.common.create")}
      pending={create.loading}
      error={create.error === null ? null : message(create.error)}
      dismissible={!create.loading}
      onConfirm={submit}
      onCancel={onClose}
    >
      <CrmFormField
        id={`${uid}-type`}
        testId="crm-activity-activity_type"
        label={t("crm.activities.field.type")}
        help={t("crm.activities.help.type")}
        required
        error={
          serverFields.activity_type ??
          (touched && typeMissing ? t("crm.activities.error.typeRequired") : null)
        }
      >
        {(props) => (
          <select {...props} value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">{t("crm.common.select")}</option>
            {activityTypes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-subject`}
        testId="crm-activity-subject"
        label={t("crm.activities.field.subject")}
        help={t("crm.activities.help.subject")}
        error={serverFields.subject ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            value={subject}
            maxLength={255}
            onChange={(event) => setSubject(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-description`}
        testId="crm-activity-description"
        label={t("crm.activities.field.description")}
        help={t("crm.activities.help.description")}
        error={serverFields.description ?? null}
      >
        {(props) => (
          <textarea
            {...props}
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-priority`}
        testId="crm-activity-priority"
        label={t("crm.activities.field.priority")}
        help={t("crm.activities.help.priority")}
        error={serverFields.priority ?? null}
      >
        {(props) => (
          <select
            {...props}
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          >
            <option value="">{t("crm.common.notSet")}</option>
            {priorities.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}
      </CrmFormField>

      <CrmUserSelect
        id={`${uid}-assignee`}
        testId="crm-activity-assigned_to"
        label={t("crm.activities.field.assignedTo")}
        help={t("crm.activities.help.assignedTo")}
        value={assignee}
        onChange={setAssignee}
        emptyLabel={t("crm.common.notSet")}
        error={serverFields.assigned_to ?? null}
      />

      <CrmFormField
        id={`${uid}-start`}
        testId="crm-activity-scheduled_start"
        label={t("crm.activities.field.scheduledStart")}
        help={t("crm.activities.help.schedule")}
        error={serverFields.scheduled_start ?? localScheduleError}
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
        testId="crm-activity-scheduled_end"
        label={t("crm.activities.field.scheduledEnd")}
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
        testId="crm-activity-location"
        label={t("crm.activities.field.location")}
        help={t("crm.activities.help.location")}
        error={serverFields.location ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            value={location}
            maxLength={255}
            onChange={(event) => setLocation(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-link`}
        testId="crm-activity-meeting_link"
        label={t("crm.activities.field.meetingLink")}
        help={t("crm.activities.help.meetingLink")}
        error={serverFields.meeting_link ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="url"
            value={meetingLink}
            maxLength={512}
            onChange={(event) => setMeetingLink(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-next`}
        testId="crm-activity-next_action"
        label={t("crm.activities.field.nextAction")}
        help={t("crm.activities.help.nextAction")}
        error={serverFields.next_action ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            value={nextAction}
            maxLength={255}
            onChange={(event) => setNextAction(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmRefPicker
        id={`${uid}-contact`}
        testId="crm-activity-contact"
        label={t("crm.activities.field.contact")}
        help={t("crm.activities.help.links")}
        value={contact}
        onChange={setContact}
        error={serverFields.contact ?? null}
        load={async (search, signal) => {
          void signal;
          const page = await lookups.contacts({ search });
          return page.results.map((row) => ({ id: row.id, label: row.display_name }));
        }}
      />

      <CrmRefPicker
        id={`${uid}-lead`}
        testId="crm-activity-lead"
        label={t("crm.activities.field.lead")}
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
        testId="crm-activity-opportunity"
        label={t("crm.activities.field.opportunity")}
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
          checked={isPrivate}
          onChange={(event) => setIsPrivate(event.target.checked)}
        />
        <span>{t("crm.activities.field.isPrivate")}</span>
      </label>
      <span className="muted" style={{ fontSize: 11 }}>
        {t("crm.activities.help.isPrivate")}
      </span>

      <label className="row" style={{ gap: 8, alignItems: "center" }}>
        <input
          type="checkbox"
          style={checkboxStyle}
          checked={allowOverlap}
          onChange={(event) => setAllowOverlap(event.target.checked)}
        />
        <span>{t("crm.activities.allowOverlap")}</span>
      </label>
      <span className="muted" style={{ fontSize: 11 }}>
        {t("crm.activities.help.allowOverlap")}
      </span>
    </CrmConfirmDialog>
  );
}

// --- анҷом -------------------------------------------------------------------

export function ActivityCompleteDialog({
  open,
  activityId,
  expectedVersion,
  onDone,
  onStale,
  onClose,
}: VersionedDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const uid = useId();

  const [outcome, setOutcome] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setOutcome("");
    setNextAction("");
    setTouched(false);
  }, [open]);

  const mutation = useCrmMutation(
    () =>
      client.crm.activities.complete(
        activityId,
        { outcome, next_action: nextAction },
        expectedVersion
      ),
    { onSuccess: onDone, onStale }
  );

  const serverFields = fieldErrors(mutation.error);
  const missing = outcome.trim() === "";

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.activities.dialog.completeTitle")}
      message={t("crm.activities.dialog.completeHint")}
      confirmLabel={t("crm.activities.action.complete")}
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
        testId="crm-activity-outcome"
        label={t("crm.activities.field.outcome")}
        help={t("crm.activities.help.outcome")}
        required
        error={
          serverFields.outcome ??
          (touched && missing ? t("crm.activities.error.outcomeRequired") : null)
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
        testId="crm-activity-next_action"
        label={t("crm.activities.field.nextAction")}
        help={t("crm.activities.help.nextAction")}
        error={serverFields.next_action ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={nextAction}
            onChange={(event) => setNextAction(event.target.value)}
          />
        )}
      </CrmFormField>
    </CrmConfirmDialog>
  );
}

// --- бекоркунӣ ва аз нав кушодан ---------------------------------------------

interface ReasonDialogProps extends VersionedDialogProps {
  title: string;
  hint: string;
  confirmLabel: string;
  danger: boolean;
  run: (reason: string) => Promise<CrmActivity>;
}

function ActivityReasonDialog({
  open,
  title,
  hint,
  confirmLabel,
  danger,
  run,
  onDone,
  onStale,
  onClose,
}: ReasonDialogProps) {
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
  const missing = reason.trim() === "";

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
        testId="crm-activity-reason"
        label={t("crm.activities.field.reason")}
        help={t("crm.activities.help.reason")}
        required
        error={
          serverFields.reason ??
          (touched && missing ? t("crm.activities.error.reasonRequired") : null)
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

export function ActivityCancelDialog(props: VersionedDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  return (
    <ActivityReasonDialog
      {...props}
      title={t("crm.activities.dialog.cancelTitle")}
      hint={t("crm.activities.dialog.cancelHint")}
      confirmLabel={t("crm.activities.dialog.cancelConfirm")}
      danger
      run={(reason) =>
        client.crm.activities.cancel(props.activityId, { reason }, props.expectedVersion)
      }
    />
  );
}

export function ActivityReopenDialog(props: VersionedDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  return (
    <ActivityReasonDialog
      {...props}
      title={t("crm.activities.dialog.reopenTitle")}
      hint={t("crm.activities.dialog.reopenHint")}
      confirmLabel={t("crm.activities.action.reopen")}
      danger={false}
      run={(reason) =>
        client.crm.activities.reopen(props.activityId, { reason }, props.expectedVersion)
      }
    />
  );
}

// --- вақти нав ---------------------------------------------------------------

export interface ActivityRescheduleDialogProps extends VersionedDialogProps {
  timeZone: string;
  /** Вақтҳои ҷорӣ — форма аз онҳо сар мешавад, на аз холӣ. */
  currentStart: string | null;
  currentEnd: string | null;
}

export function ActivityRescheduleDialog({
  open,
  activityId,
  expectedVersion,
  timeZone,
  currentStart,
  currentEnd,
  onDone,
  onStale,
  onClose,
}: ActivityRescheduleDialogProps) {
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
  const [allowOverlap, setAllowOverlap] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStart(initialStart);
    setEnd(initialEnd);
    setReason("");
    setAllowOverlap(false);
    setTouched(false);
  }, [open, initialStart, initialEnd]);

  const mutation = useCrmMutation(
    () => {
      const startIso = fromDateTimeInputValue(start, timeZone);
      const endIso = fromDateTimeInputValue(end, timeZone);
      if (startIso === null || endIso === null) {
        return Promise.reject(new Error("schedule-missing"));
      }
      return client.crm.activities.reschedule(
        activityId,
        {
          scheduled_start: startIso,
          scheduled_end: endIso,
          reason,
          allow_overlap: allowOverlap,
        },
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
        ? t("crm.activities.error.endBeforeStart")
        : t("crm.activities.error.scheduleRequired")
      : null;

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.activities.dialog.rescheduleTitle")}
      message={t("crm.activities.dialog.rescheduleHint")}
      confirmLabel={t("crm.activities.action.reschedule")}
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
        testId="crm-activity-scheduled_start"
        label={t("crm.activities.field.scheduledStart")}
        help={t("crm.activities.help.schedule")}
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
        testId="crm-activity-scheduled_end"
        label={t("crm.activities.field.scheduledEnd")}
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
        testId="crm-activity-reason"
        label={t("crm.activities.field.reason")}
        help={t("crm.activities.help.reason")}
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
          checked={allowOverlap}
          onChange={(event) => setAllowOverlap(event.target.checked)}
        />
        <span>{t("crm.activities.allowOverlap")}</span>
      </label>
      <span className="muted" style={{ fontSize: 11, color: crmColors.textMuted }}>
        {t("crm.activities.help.allowOverlap")}
      </span>
    </CrmConfirmDialog>
  );
}

// --- таҳрир ва азнавтаъинкунӣ ------------------------------------------------

export interface ActivityUpdateDialogProps extends VersionedDialogProps {
  /** Сатри ҶОРӢ — форма аз қиматҳои воқеӣ сар мешавад, на аз холӣ. */
  activity: CrmActivity;
}

/**
 * Таҳрири фаъолият — ҳамин ҷо «азнавтаъинкунӣ» ва «амали навбатӣ» низ ҳастанд.
 *
 * `status` ва `outcome` дар ин форма НЕСТАНД ва набояд пайдо шаванд: онҳо танҳо
 * аз action-ҳои махсус мегузаранд, вагарна як `PATCH`-и оддии «ислоҳи мавзӯъ»
 * метавонист вохӯриро бе таърих ва бе аудит хотима диҳад.
 *
 * Ба сервер танҳо майдонҳои ТАҒЙИРЁФТА фиристода мешаванд: `PATCH`-и бо ҳамаи
 * майдонҳо қимати ҳамкореро, ки дар ҳамин лаҳза сатрро иваз кардааст, бесадо
 * бармегардонд.
 */
export function ActivityUpdateDialog({
  open,
  activity,
  activityId,
  expectedVersion,
  onDone,
  onStale,
  onClose,
}: ActivityUpdateDialogProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const dictionaries = useCrmDictionaries();
  const uid = useId();

  const [subject, setSubject] = useState(activity.subject);
  const [description, setDescription] = useState(activity.description);
  const [priority, setPriority] = useState(activity.priority);
  const [assignee, setAssignee] = useState(activity.assigned_to ?? "");
  const [location, setLocation] = useState(activity.location);
  const [nextAction, setNextAction] = useState(activity.next_action);
  const [isPrivate, setIsPrivate] = useState(activity.is_private);

  useEffect(() => {
    if (!open) return;
    setSubject(activity.subject);
    setDescription(activity.description);
    setPriority(activity.priority);
    setAssignee(activity.assigned_to ?? "");
    setLocation(activity.location);
    setNextAction(activity.next_action);
    setIsPrivate(activity.is_private);
  }, [open, activity]);

  const priorities = dictionaries.options("LeadPriority");

  const changed = useMemo<CrmActivityUpdateBody>(() => {
    const body: CrmActivityUpdateBody = {};
    if (subject !== activity.subject) body.subject = subject;
    if (description !== activity.description) body.description = description;
    if (priority !== activity.priority) body.priority = priority;
    if (assignee !== (activity.assigned_to ?? "")) body.assigned_to = assignee === "" ? null : assignee;
    if (location !== activity.location) body.location = location;
    if (nextAction !== activity.next_action) body.next_action = nextAction;
    if (isPrivate !== activity.is_private) body.is_private = isPrivate;
    return body;
  }, [activity, assignee, description, isPrivate, location, nextAction, priority, subject]);

  const dirty = Object.keys(changed).length > 0;

  const mutation = useCrmMutation(
    () => client.crm.activities.update(activityId, changed, expectedVersion),
    { onSuccess: onDone, onStale }
  );

  const serverFields = fieldErrors(mutation.error);

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.activities.editTitle")}
      confirmLabel={t("crm.common.save")}
      pending={mutation.loading}
      confirmDisabled={!dirty}
      error={mutation.error === null ? null : message(mutation.error)}
      // Тағйироти нигоҳ надошта набояд бо пахши тасодуфии Esc гум шавад.
      dismissible={!mutation.loading && !dirty}
      onConfirm={() => {
        if (!dirty) return;
        void mutation.mutate();
      }}
      onCancel={onClose}
    >
      {dirty ? (
        <p style={{ margin: 0, fontWeight: 600, color: crmColors.textMuted, fontSize: 12 }}>
          {t("crm.common.unsavedChanges")}
        </p>
      ) : null}

      <CrmFormField
        id={`${uid}-subject`}
        testId="crm-activity-subject"
        label={t("crm.activities.field.subject")}
        help={t("crm.activities.help.subject")}
        error={serverFields.subject ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-description`}
        testId="crm-activity-description"
        label={t("crm.activities.field.description")}
        error={serverFields.description ?? null}
      >
        {(props) => (
          <textarea
            {...props}
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-priority`}
        testId="crm-activity-priority"
        label={t("crm.activities.field.priority")}
        help={t("crm.activities.help.priority")}
        error={serverFields.priority ?? null}
      >
        {(props) => (
          <select {...props} value={priority} onChange={(event) => setPriority(event.target.value)}>
            {priorities.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}
      </CrmFormField>

      <CrmUserSelect
        id={`${uid}-assignee`}
        testId="crm-activity-assigned_to"
        label={t("crm.activities.field.assignedTo")}
        help={t("crm.activities.help.assignedTo")}
        value={assignee}
        onChange={setAssignee}
        emptyLabel={t("crm.common.notSet")}
        error={serverFields.assigned_to ?? null}
      />

      <CrmFormField
        id={`${uid}-location`}
        testId="crm-activity-location"
        label={t("crm.activities.field.location")}
        help={t("crm.activities.help.location")}
        error={serverFields.location ?? null}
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
        id={`${uid}-next`}
        testId="crm-activity-next_action"
        label={t("crm.activities.field.nextAction")}
        help={t("crm.activities.help.nextAction")}
        error={serverFields.next_action ?? null}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={255}
            value={nextAction}
            onChange={(event) => setNextAction(event.target.value)}
          />
        )}
      </CrmFormField>

      <label className="row" style={{ gap: 8, alignItems: "center" }}>
        <input
          type="checkbox"
          style={checkboxStyle}
          checked={isPrivate}
          onChange={(event) => setIsPrivate(event.target.checked)}
        />
        <span>{t("crm.activities.field.isPrivate")}</span>
      </label>
    </CrmConfirmDialog>
  );
}
