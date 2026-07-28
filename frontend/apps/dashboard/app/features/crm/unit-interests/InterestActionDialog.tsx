"use client";

// Диалоги тасдиқи амали таваҷҷуҳ (`make_primary` / `reject` / `restore`).
//
// ЯК компонент барои се амал, зеро фарқи онҳо ҳамагӣ дар се чиз аст: матн,
// ҳатмӣ будани сабаб ва «хатарнокӣ». Се компоненти алоҳида ҳамон markup-ро се
// бор такрор мекард ва хатои a11y дар яке аз онҳо ноаён мемонд.
//
// ҲАТМӢ БУДАНИ САБАБ АЗ СЕРВЕР МЕОЯД: `allowed-actions` барои ҳар амал
// `requires_reason` медиҳад ва маҳз он ба ин ҷо мерасад. Дар клиент ҳеҷ ҷо
// навишта нашудааст, ки «reject бе сабаб намешавад» — вагарна тағйири қоида
// дар backend ду ҷои ислоҳ талаб мекард.

import { useEffect, useId, useState } from "react";
import { useLocale } from "../../../locale";
import { CrmConfirmDialog, crmColors } from "../shared/components";
import type { UnitInterestAction } from "./UnitInterestRow";

export interface InterestActionDialogProps {
  open: boolean;
  action: UnitInterestAction;
  /** Матни объект барои сарлавҳа. */
  unitLabel: string;
  /** Аз `allowed-actions`; сабаби холӣ он гоҳ рад мешавад. */
  requiresReason: boolean;
  pending: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error: string | null;
  /** Хатои майдони `reason`-и сервер. */
  reasonError?: string | undefined;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

const TITLE_KEYS: Readonly<Record<UnitInterestAction, string>> = {
  make_primary: "crm.matching.dialog.primaryTitle",
  reject: "crm.matching.dialog.rejectTitle",
  restore: "crm.matching.dialog.restoreTitle",
};

const CONFIRM_KEYS: Readonly<Record<UnitInterestAction, string>> = {
  make_primary: "crm.matching.dialog.primaryConfirm",
  reject: "crm.matching.dialog.rejectConfirm",
  restore: "crm.matching.dialog.restoreConfirm",
};

/** Матни тавзеҳӣ: чӣ маҳз рӯй медиҳад. `reject` онро надорад — сабаб кофист. */
const MESSAGE_KEYS: Readonly<Record<UnitInterestAction, string | null>> = {
  make_primary: "crm.matching.dialog.primaryMessage",
  reject: null,
  restore: "crm.matching.dialog.restoreMessage",
};

export function InterestActionDialog({
  open,
  action,
  unitLabel,
  requiresReason,
  pending,
  error,
  reasonError,
  onConfirm,
  onCancel,
}: InterestActionDialogProps) {
  const { t } = useLocale();
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const fieldId = useId();

  // Ҳар кушодан майдонро тоза мекунад: сабаби амали пешина набояд ба амали нав
  // «часпида» монад.
  useEffect(() => {
    if (!open) return;
    setReason("");
    setTouched(false);
  }, [open, action, unitLabel]);

  const trimmed = reason.trim();
  const missing = requiresReason && trimmed === "";
  const messageKey = MESSAGE_KEYS[action];
  const inlineError = touched && missing ? t("crm.validation.reasonRequired") : reasonError;

  return (
    <CrmConfirmDialog
      open={open}
      title={`${t(TITLE_KEYS[action])} — ${unitLabel}`}
      message={messageKey === null ? undefined : t(messageKey)}
      confirmLabel={t(CONFIRM_KEYS[action])}
      danger={action === "reject"}
      pending={pending}
      error={error}
      confirmDisabled={missing}
      onConfirm={() => {
        setTouched(true);
        if (missing) return;
        onConfirm(trimmed);
      }}
      onCancel={onCancel}
    >
      <label style={{ display: "grid", gap: 4 }} htmlFor={fieldId}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>
          {requiresReason
            ? `${t("crm.matching.dialog.rejectReasonLabel")} *`
            : t("crm.matching.dialog.reasonOptional")}
        </span>
        <textarea
          id={fieldId}
          value={reason}
          rows={3}
          maxLength={255}
          required={requiresReason}
          disabled={pending}
          aria-invalid={inlineError === undefined ? undefined : true}
          aria-describedby={`${fieldId}-help`}
          onChange={(event) => setReason(event.target.value)}
          onBlur={() => setTouched(true)}
          style={{
            padding: "6px 10px",
            borderRadius: 8,
            border: `1px solid ${inlineError === undefined ? crmColors.borderStrong : crmColors.danger}`,
            fontSize: 14,
            resize: "vertical",
          }}
        />
        <p id={`${fieldId}-help`} style={{ margin: 0, fontSize: 11, color: crmColors.textMuted }}>
          {t("crm.matching.dialog.rejectReasonHelp")}
        </p>
        {inlineError === undefined ? null : (
          <p role="alert" style={{ margin: 0, fontSize: 11, color: crmColors.danger }}>
            {inlineError}
          </p>
        )}
      </label>
    </CrmConfirmDialog>
  );
}

export default InterestActionDialog;
