"use client";

// Панели ЁДДОШТҲО.
//
// *** ЧАРО ЁДДОШТ ДАР БАХШИ ФАЪОЛИЯТҲО ***
// Дар backend `CRMNote` дар ҳамон модул бо `CRMActivity` зиндагӣ мекунад ва
// ҳамон қоидаи «сатри шахсӣ»-ро дорад. Дар кор низ онҳо як чизанд: агент баъди
// занг ё ёддошт менависад, ё вазифаи навбатӣ мегузорад. Бинобар ин панел дар
// ҳамон саҳифа мемонад ва маршрути ҷудогона намегирад.
//
// *** ЁДДОШТ APPEND-ONLY АСТ ***
// `PATCH` ва `DELETE` вуҷуд надоранд. Таҳрир `revise` аст ва сатри НАВ месозад;
// хомӯшкунӣ `archive`-и soft аст. Ҷавоби `revise` сатри НАВ бармегардад ва
// панел фавран ба он мегузарад — вагарна дархости навбатии корбар
// `note_not_current` мегирифт.
//
// *** ЧАРО ПЕШНАМОИШ, НА МАТНИ ПУРРА ***
// Рӯйхат танҳо `body_preview` (120 аломат) мегирад: ёддошти CRM қариб ҳамеша
// маълумоти шахсии муштариро дар бар мегирад ва як GET-и рӯйхат даҳҳо сатри
// онро якбора берун мебаровард. Матни пурра бо дархости ОШКОРОи `detail`
// гирифта мешавад.

import { useCallback, useEffect, useId, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { CrmNote, CrmNoteFilters, CrmNoteListItem, UUID } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmActionMenu,
  CrmConfirmDialog,
  CrmEmptyState,
  CrmErrorState,
  CrmLoadingState,
  CrmPagination,
  CrmStatusBadge,
  crmColors,
} from "../shared/components";
import { ZonedDateTime } from "../calendar/ZonedDateTime";
import { checkboxStyle, panelStyle } from "../shared/components/styles";
import { useCrmError } from "../shared/errors";
import { CrmPermissionGuard } from "../shared/stateful";
import { useCrmList, useCrmMutation, useCrmQuery } from "../shared/hooks";
import { CrmFormField } from "./pickers";

const NOTE_DEFAULTS = {
  is_current: "true",
  is_private: "",
};

type NoteFilterValues = typeof NOTE_DEFAULTS;

export interface NotesPanelProps {
  /** Минтақаи вақти ШИРКАТ — сана бояд бо ҳамон минтақаи тақвим бошад. */
  timeZone: string;
  /** Пайвандҳои маҳдудкунанда — аз URL-и саҳифа меоянд. */
  contact?: UUID | undefined;
  lead?: UUID | undefined;
  opportunity?: UUID | undefined;
}

export function NotesPanel({ timeZone, contact, lead, opportunity }: NotesPanelProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();

  const [createOpen, setCreateOpen] = useState(false);
  const [reviseTarget, setReviseTarget] = useState<CrmNoteListItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CrmNoteListItem | null>(null);
  const [openNoteId, setOpenNoteId] = useState<UUID | null>(null);

  const list = useCrmList<CrmNoteListItem, NoteFilterValues>({
    defaults: NOTE_DEFAULTS,
    fetch: (params, signal) => {
      void signal;
      const query: CrmNoteFilters = {
        page: params.page,
        page_size: params.page_size,
        ordering: "-created_at",
      };
      if (params.is_current === "true") query.is_current = true;
      if (params.is_current === "false") query.is_current = false;
      if (params.is_private === "true") query.is_private = true;
      if (contact !== undefined) query.contact = contact;
      if (lead !== undefined) query.lead = lead;
      if (opportunity !== undefined) query.opportunity = opportunity;
      return client.crm.activities.notes.list(query);
    },
    pageSize: 10,
  });

  const { reload } = list;
  const afterChange = useCallback(() => {
    setCreateOpen(false);
    setReviseTarget(null);
    setArchiveTarget(null);
    reload();
  }, [reload]);

  return (
    <CrmPermissionGuard permission="crm_note.view" compact>
      <section className="stack" style={{ ...panelStyle, gap: 12 }} aria-labelledby="crm-notes-title">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div className="stack" style={{ gap: 2 }}>
            <h2 id="crm-notes-title" style={{ margin: 0, fontSize: 16 }}>
              {t("crm.activities.notes.title")}
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("crm.activities.notes.subtitle")}
            </p>
          </div>
          <CrmPermissionGuard permission="crm_note.create" fallback={null}>
            <button type="button" className="crm-focusable" onClick={() => setCreateOpen(true)}>
              {t("crm.activities.notes.create")}
            </button>
          </CrmPermissionGuard>
        </div>

        <label className="row" style={{ gap: 8, alignItems: "center", fontSize: 13 }}>
          <input
            type="checkbox"
            style={checkboxStyle}
            checked={list.filters.is_current === "true"}
            onChange={(event) =>
              list.setFilters({ is_current: event.target.checked ? "true" : "" })
            }
          />
          <span>{t("crm.activities.notes.current")}</span>
        </label>

        {list.error !== null && list.error !== undefined ? (
          <CrmErrorState compact message={message(list.error)} onRetry={list.reload} />
        ) : null}

        {list.loading && list.items.length === 0 ? (
          <CrmLoadingState rows={3} label={t("crm.common.loading")} />
        ) : null}

        {!list.loading && list.items.length === 0 && list.error === null ? (
          <CrmEmptyState
            compact
            title={t("crm.activities.notes.empty")}
            hint={t("crm.activities.notes.emptyHint")}
          />
        ) : null}

        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
          {list.items.map((note) => (
            <li
              key={note.id}
              style={{
                border: `1px solid ${crmColors.border}`,
                borderRadius: 10,
                padding: 12,
                background: crmColors.surface,
              }}
            >
              <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
                <div className="row" style={{ gap: 8 }}>
                  <CrmStatusBadge
                    label={
                      note.is_current
                        ? t("crm.activities.notes.current")
                        : t("crm.activities.notes.superseded")
                    }
                    tone={note.is_current ? "success" : "muted"}
                  />
                  {note.is_private ? (
                    <CrmStatusBadge label={t("crm.activities.badge.private")} tone="warning" />
                  ) : null}
                </div>
                <CrmActionMenu
                  variant="icon"
                  label={t("crm.common.actions")}
                  items={[
                    {
                      key: "open",
                      label: t("crm.activities.notes.openFull"),
                      onSelect: () => setOpenNoteId(note.id),
                    },
                    {
                      key: "revise",
                      label: t("crm.activities.notes.revise"),
                      disabled: !note.is_current,
                      onSelect: () => setReviseTarget(note),
                    },
                    {
                      key: "archive",
                      label: t("crm.activities.notes.archive"),
                      tone: "danger",
                      disabled: !note.is_current,
                      onSelect: () => setArchiveTarget(note),
                    },
                  ]}
                />
              </div>

              <p style={{ margin: "8px 0 4px", overflowWrap: "anywhere" }}>{note.body_preview}</p>

              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                <ZonedDateTime value={note.created_at} timeZone={timeZone} mode="datetime" />
              </p>
            </li>
          ))}
        </ul>

        <CrmPagination
          page={list.page}
          pageSize={list.pageSize}
          count={list.count}
          onPageChange={list.setPage}
          disabled={list.loading}
          hideOnSinglePage
        />

        <NoteCreateDialog
          open={createOpen}
          contact={contact}
          lead={lead}
          opportunity={opportunity}
          onDone={afterChange}
          onClose={() => setCreateOpen(false)}
        />

        {reviseTarget !== null ? (
          <NoteReviseDialog
            note={reviseTarget}
            onDone={afterChange}
            onClose={() => setReviseTarget(null)}
          />
        ) : null}

        {archiveTarget !== null ? (
          <NoteArchiveDialog
            note={archiveTarget}
            onDone={afterChange}
            onClose={() => setArchiveTarget(null)}
          />
        ) : null}

        {openNoteId !== null ? (
          <NoteBodyDialog noteId={openNoteId} onClose={() => setOpenNoteId(null)} />
        ) : null}
      </section>
    </CrmPermissionGuard>
  );
}

// --- сохтани ёддошт ----------------------------------------------------------

function NoteCreateDialog({
  open,
  contact,
  lead,
  opportunity,
  onDone,
  onClose,
}: {
  open: boolean;
  contact: UUID | undefined;
  lead: UUID | undefined;
  opportunity: UUID | undefined;
  onDone: () => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const uid = useId();

  const [body, setBody] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setBody("");
    setIsPrivate(false);
    setTouched(false);
  }, [open]);

  const mutation = useCrmMutation(
    () =>
      client.crm.activities.notes.create({
        body,
        is_private: isPrivate,
        contact: contact ?? null,
        lead: lead ?? null,
        opportunity: opportunity ?? null,
      }),
    { onSuccess: onDone }
  );

  const serverFields = fieldErrors(mutation.error);
  const missing = body.trim() === "";

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.activities.notes.create")}
      message={t("crm.activities.notes.subtitle")}
      confirmLabel={t("crm.common.create")}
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
        id={`${uid}-body`}
        testId="crm-note-body"
        label={t("crm.activities.notes.body")}
        help={t("crm.activities.notes.bodyHelp")}
        required
        error={
          serverFields.body ??
          (touched && missing ? t("crm.activities.notes.error.bodyRequired") : null)
        }
      >
        {(props) => (
          <textarea
            {...props}
            rows={5}
            value={body}
            onChange={(event) => setBody(event.target.value)}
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
        <span>{t("crm.activities.notes.private")}</span>
      </label>
      <span className="muted" style={{ fontSize: 11 }}>
        {t("crm.activities.notes.privateHelp")}
      </span>
    </CrmConfirmDialog>
  );
}

// --- ревизия -----------------------------------------------------------------

function NoteReviseDialog({
  note,
  onDone,
  onClose,
}: {
  note: CrmNoteListItem;
  onDone: () => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const uid = useId();

  // Ревизия матни ПУРРАи сатри ҷориро мехоҳад, вале рӯйхат танҳо пешнамоиш
  // дорад — бинобар ин матни пурра ошкоро гирифта мешавад.
  const full = useCrmQuery<CrmNote>(
    (signal) => {
      void signal;
      return client.crm.activities.notes.get(note.id);
    },
    { deps: [note.id] }
  );

  const [body, setBody] = useState("");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [dirty, setDirty] = useState(false);

  // То расидани матни пурра форма холист; вақте матн омад, онро як бор
  // мегузорем — вале агар корбар аллакай чизе навишта бошад, онро НАМЕПӮШОНЕМ.
  useEffect(() => {
    if (full.data === null || dirty) return;
    setBody(full.data.body);
  }, [full.data, dirty]);

  const mutation = useCrmMutation(
    () =>
      client.crm.activities.notes.revise(
        note.id,
        { body, reason, is_private: note.is_private },
        note.row_version
      ),
    { onSuccess: onDone }
  );

  const serverFields = fieldErrors(mutation.error);
  const missing = body.trim() === "";

  return (
    <CrmConfirmDialog
      open
      title={t("crm.activities.notes.reviseTitle")}
      message={t("crm.activities.notes.reviseHint")}
      confirmLabel={t("crm.activities.notes.revise")}
      pending={mutation.loading}
      confirmDisabled={full.loading}
      error={
        mutation.error !== null
          ? message(mutation.error)
          : full.error === null
            ? null
            : message(full.error)
      }
      dismissible={!mutation.loading}
      onConfirm={() => {
        setTouched(true);
        if (missing) return;
        void mutation.mutate();
      }}
      onCancel={onClose}
    >
      <CrmFormField
        id={`${uid}-body`}
        testId="crm-note-body"
        label={t("crm.activities.notes.body")}
        help={t("crm.activities.notes.bodyHelp")}
        required
        error={
          serverFields.body ??
          (touched && missing ? t("crm.activities.notes.error.bodyRequired") : null)
        }
      >
        {(props) => (
          <textarea
            {...props}
            rows={5}
            value={body}
            onChange={(event) => {
              setDirty(true);
              setBody(event.target.value);
            }}
          />
        )}
      </CrmFormField>

      <CrmFormField
        id={`${uid}-reason`}
        testId="crm-note-reason"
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
    </CrmConfirmDialog>
  );
}

// --- бойгонӣ -----------------------------------------------------------------

function NoteArchiveDialog({
  note,
  onDone,
  onClose,
}: {
  note: CrmNoteListItem;
  onDone: () => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();
  const uid = useId();

  const [reason, setReason] = useState("");

  const mutation = useCrmMutation(
    () => client.crm.activities.notes.archive(note.id, { reason }, note.row_version),
    { onSuccess: onDone }
  );

  return (
    <CrmConfirmDialog
      open
      title={t("crm.activities.notes.archiveTitle")}
      message={t("crm.activities.notes.archiveHint")}
      confirmLabel={t("crm.activities.notes.archive")}
      danger
      pending={mutation.loading}
      error={mutation.error === null ? null : message(mutation.error)}
      dismissible={!mutation.loading}
      onConfirm={() => void mutation.mutate()}
      onCancel={onClose}
    >
      <CrmFormField
        id={`${uid}-reason`}
        testId="crm-note-reason"
        label={t("crm.activities.field.reason")}
        help={t("crm.activities.help.reason")}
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

// --- матни пурра -------------------------------------------------------------

function NoteBodyDialog({ noteId, onClose }: { noteId: UUID; onClose: () => void }) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();

  const full = useCrmQuery<CrmNote>(
    (signal) => {
      void signal;
      return client.crm.activities.notes.get(noteId);
    },
    { deps: [noteId] }
  );

  return (
    <CrmConfirmDialog
      open
      title={t("crm.activities.notes.openFull")}
      confirmLabel={t("crm.common.close")}
      cancelLabel={t("crm.common.close")}
      error={full.error === null ? null : message(full.error)}
      onConfirm={onClose}
      onCancel={onClose}
    >
      {full.loading ? <CrmLoadingState rows={3} label={t("crm.common.loading")} /> : null}
      {full.data !== null ? (
        <p style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {full.data.body}
        </p>
      ) : null}
    </CrmConfirmDialog>
  );
}
