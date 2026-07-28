"use client";

// Диалогҳои ХОТИМАИ deal: бурд, бохт ва таъини масъул.
//
// Ҳар се дар ЯК файл ҷамъ шудаанд, зеро сохтори онҳо айнан як аст (форма дар
// дохили `CrmConfirmDialog` + `expected_version` аз волид) ва ҷудо кардани онҳо
// се файли қариб якхела медод.
//
// ЧАРО «БУРД» ДУ МАЙДОНИ ҲАТМӢ ДОРАД. Дар ин марҳилаи система модули шартнома
// ва пардохт вуҷуд надорад, бинобар ин «бурд» ягон санади дохилӣ надорад ва
// ягона исботи он истиноди БЕРУНӢ аст (рақами шартномаи коғазӣ, ҳуҷҷати 1C).
// Ҳамин талабот дар `services_opportunities.mark_won` муфассал шарҳ дода
// шудааст ва frontend онро ТАКРОР намекунад — танҳо майдонро ҳатмӣ нишон
// медиҳад, то корбар хатои 400-ро баъд аз пахш нагирад.
//
// САБАБИ БОХТ ду қисм дорад: сатри луғати `/crm/lost-reasons/` (барои ҳисобот)
// ва матни озод (барои сатри таърих). Ҳарду ҳатмианд — ҳамон қарордоди
// `MarkLostSerializer`.

import { useEffect, useState } from "react";
import type { LostReason } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmConfirmDialog } from "../shared/components";
import { FieldShell, fieldAria } from "./FormField";

/** Хатоҳои майдонҳо, чунон ки `useCrmError().fieldErrors(...)` медиҳад. */
export type DialogFieldErrors = Readonly<Record<string, string>>;

interface BaseDialogProps {
  open: boolean;
  pending: boolean;
  /** Паёми умумии хатои АЛЛАКАЙ маҳаллисозишуда. */
  error?: string | null;
  fieldErrors?: DialogFieldErrors;
  onCancel: () => void;
}

// --- Бурд --------------------------------------------------------------------
export interface MarkWonDialogProps extends BaseDialogProps {
  onConfirm: (reason: string, externalReference: string) => void;
}

export function MarkWonDialog({
  open,
  pending,
  error = null,
  fieldErrors = {},
  onConfirm,
  onCancel,
}: MarkWonDialogProps) {
  const { t } = useLocale();
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");

  useEffect(() => {
    if (!open) return;
    setReason("");
    setReference("");
  }, [open]);

  const reasonId = "crm-won-reason";
  const referenceId = "crm-won-reference";
  const reasonHelp = t("crm.opportunities.wonReasonHelp");
  const referenceHelp = t("crm.opportunities.wonReferenceHelp");
  const reasonError = fieldErrors.reason;
  const referenceError = fieldErrors.external_reference;

  return (
    <CrmConfirmDialog
      open={open}
      danger={false}
      title={t("crm.opportunities.wonDialogTitle")}
      message={t("crm.opportunities.wonDialogMessage")}
      confirmLabel={t("crm.opportunities.actionMarkWon")}
      cancelLabel={t("crm.common.cancel")}
      pending={pending}
      error={error}
      confirmDisabled={reason.trim() === "" || reference.trim() === ""}
      onConfirm={() => onConfirm(reason.trim(), reference.trim())}
      onCancel={onCancel}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <FieldShell
          id={reasonId}
          label={t("crm.opportunities.wonReason")}
          help={reasonHelp}
          error={reasonError}
          required
        >
          <textarea
            {...fieldAria(reasonId, { help: reasonHelp, error: reasonError, required: true, field: "reason" })}
            rows={2}
            maxLength={255}
            value={reason}
            disabled={pending}
            onChange={(event) => setReason(event.target.value)}
          />
        </FieldShell>

        <FieldShell
          id={referenceId}
          label={t("crm.opportunities.wonReference")}
          help={referenceHelp}
          error={referenceError}
          required
        >
          <input
            {...fieldAria(referenceId, {
              field: "contract_reference",
              help: referenceHelp,
              error: referenceError,
              required: true,
            })}
            type="text"
            maxLength={128}
            value={reference}
            disabled={pending}
            onChange={(event) => setReference(event.target.value)}
          />
        </FieldShell>
      </div>
    </CrmConfirmDialog>
  );
}

// --- Бохт --------------------------------------------------------------------
export interface MarkLostDialogProps extends BaseDialogProps {
  /** Сатрҳои ФАЪОЛи луғати сабабҳо — рӯйхат аз `useCrmDictionaries` меояд. */
  lostReasons: readonly LostReason[];
  onConfirm: (reason: string, lostReasonId: string, comment: string) => void;
}

export function MarkLostDialog({
  open,
  pending,
  error = null,
  fieldErrors = {},
  lostReasons,
  onConfirm,
  onCancel,
}: MarkLostDialogProps) {
  const { t } = useLocale();
  const [reason, setReason] = useState("");
  const [lostReasonId, setLostReasonId] = useState("");
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (!open) return;
    setReason("");
    setLostReasonId("");
    setComment("");
  }, [open]);

  const reasonId = "crm-lost-reason";
  const selectId = "crm-lost-reason-select";
  const commentId = "crm-lost-comment";
  const reasonHelp = t("crm.opportunities.lostReasonHelp");
  const selectHelp = t("crm.opportunities.lostReasonSelectHelp");

  return (
    <CrmConfirmDialog
      open={open}
      danger
      title={t("crm.opportunities.lostDialogTitle")}
      message={t("crm.opportunities.lostDialogMessage")}
      confirmLabel={t("crm.opportunities.actionMarkLost")}
      cancelLabel={t("crm.common.cancel")}
      pending={pending}
      error={error}
      confirmDisabled={reason.trim() === "" || lostReasonId === ""}
      onConfirm={() => onConfirm(reason.trim(), lostReasonId, comment.trim())}
      onCancel={onCancel}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <FieldShell
          id={selectId}
          label={t("crm.opportunities.lostReasonSelect")}
          help={selectHelp}
          error={fieldErrors.lost_reason}
          required
        >
          <select
            {...fieldAria(selectId, {
              field: "lost_reason",
              help: selectHelp,
              error: fieldErrors.lost_reason,
              required: true,
            })}
            value={lostReasonId}
            disabled={pending}
            onChange={(event) => setLostReasonId(event.target.value)}
          >
            <option value="">{t("crm.common.select")}</option>
            {lostReasons.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        </FieldShell>

        <FieldShell
          id={reasonId}
          label={t("crm.opportunities.lostReason")}
          help={reasonHelp}
          error={fieldErrors.reason}
          required
        >
          <textarea
            {...fieldAria(reasonId, {
              field: "reason",
              help: reasonHelp,
              error: fieldErrors.reason,
              required: true,
            })}
            rows={2}
            maxLength={255}
            value={reason}
            disabled={pending}
            onChange={(event) => setReason(event.target.value)}
          />
        </FieldShell>

        <FieldShell
          id={commentId}
          label={t("crm.opportunities.lostComment")}
          error={fieldErrors.lost_comment}
        >
          <textarea
            {...fieldAria(commentId, { error: fieldErrors.lost_comment, field: "lost_comment" })}
            rows={2}
            maxLength={512}
            value={comment}
            disabled={pending}
            onChange={(event) => setComment(event.target.value)}
          />
        </FieldShell>
      </div>
    </CrmConfirmDialog>
  );
}

// --- Таъинот -----------------------------------------------------------------
export interface AssignDialogProps extends BaseDialogProps {
  /** Масъули ҷорӣ — майдон бо он пур мешавад, то тағйир аён бошад. */
  currentAssignee?: string | null;
  onConfirm: (assignedTo: string, reason: string) => void;
}

export function AssignDialog({
  open,
  pending,
  error = null,
  fieldErrors = {},
  currentAssignee = null,
  onConfirm,
  onCancel,
}: AssignDialogProps) {
  const { t } = useLocale();
  const [assignee, setAssignee] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    setAssignee(currentAssignee ?? "");
    setReason("");
  }, [open, currentAssignee]);

  const assigneeId = "crm-assign-user";
  const reasonId = "crm-assign-reason";
  const assigneeHelp = t("crm.opportunities.assignDialogHelp");

  return (
    <CrmConfirmDialog
      open={open}
      title={t("crm.opportunities.assignDialogTitle")}
      message={t("crm.opportunities.assignDialogMessage")}
      confirmLabel={t("crm.common.assign")}
      cancelLabel={t("crm.common.cancel")}
      pending={pending}
      error={error}
      confirmDisabled={assignee.trim() === ""}
      onConfirm={() => onConfirm(assignee.trim(), reason.trim())}
      onCancel={onCancel}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <FieldShell
          id={assigneeId}
          label={t("crm.opportunities.assignDialogField")}
          help={assigneeHelp}
          error={fieldErrors.assigned_to}
          required
        >
          <input
            {...fieldAria(assigneeId, {
              field: "assigned_to",
              help: assigneeHelp,
              error: fieldErrors.assigned_to,
              required: true,
            })}
            type="text"
            value={assignee}
            disabled={pending}
            onChange={(event) => setAssignee(event.target.value)}
          />
        </FieldShell>

        <FieldShell
          id={reasonId}
          label={t("crm.common.reason")}
          error={fieldErrors.reason}
        >
          <textarea
            {...fieldAria(reasonId, { error: fieldErrors.reason, field: "reason" })}
            rows={2}
            maxLength={255}
            value={reason}
            disabled={pending}
            onChange={(event) => setReason(event.target.value)}
          />
        </FieldShell>
      </div>
    </CrmConfirmDialog>
  );
}
