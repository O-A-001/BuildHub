"use client";

// Диалоги «илова кардани таваҷҷуҳ».
//
// СЕ ҚАРОРИ МУҲИМ:
//
// 1. **Сатҳи таваҷҷуҳ аз сервер меояд.** Рӯйхат аз `/crm/meta/statuses/`
//    (домени `unit_interest`) тавассути `useInterestLevels()` гирифта
//    мешавад. Ҳеҷ сатҳ дар ин файл нест — сатҳи нави backend худ аз худ дар
//    рӯйхат пайдо мешавад.
//
// 2. **`force` то РАДи сервер намоён НЕСТ.** Кадом ҳолати объект `force`
//    талаб мекунад — қоидаи ДОМЕН аст. Нишон додани checkbox-и «ба ҳар ҳол» аз
//    аввал ду зарар медошт: он қоидаро дар клиент такрор мекард ва корбарро ба
//    убури беасоси сиёсат даъват мекард. Бинобар ин ҷараён чунин аст: дархости
//    оддӣ -> хатои `unit_not_available` бо `details.forceable === true` ->
//    танҳо он гоҳ имкони такрор бо `force`.
//
// 3. **Ҳимояи submit-и дукарата.** `useCrmMutation` қулфи фавриро дар `ref`
//    дорад; тугма ҳам `disabled` мешавад. Ҳарду лозиманд — байни клик ва
//    render фосилаи миллисониявӣ ҳаст.

import { useCallback, useEffect, useId, useState } from "react";
import { ApiClientError } from "@buildhub/api-client";
import type {
  CrmUnitInterestCreateBody,
  CrmUnitInterestCreated,
  DecimalString,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmConfirmDialog, crmColors } from "../shared/components";
import { useCrmError } from "../shared/errors";
import { useCrmMutation } from "../shared/hooks";
import { labelled } from "../matching/reasons";
import { useInterestLevels } from "./levels";

export interface AddInterestTarget {
  unitId: UUID;
  /** Матни намоиш (рақам ё label-и объект) — танҳо барои сарлавҳаи диалог. */
  unitLabel: string;
}

export interface AddInterestDialogProps {
  open: boolean;
  target: AddInterestTarget | null;
  contactId: UUID;
  leadId: UUID;
  /** `null`, агар lead ҳанӯз ба deal табдил нашуда бошад. */
  opportunityId: UUID | null;
  onCancel: () => void;
  onCreated: (created: CrmUnitInterestCreated) => void;
  /** Худи дархост — саҳифа онро аз `apiClient.crm.unitInterests.create` месозад. */
  createInterest: (body: CrmUnitInterestCreateBody) => Promise<CrmUnitInterestCreated>;
}

const inputStyle = {
  padding: "6px 10px",
  borderRadius: 8,
  border: `1px solid ${crmColors.borderStrong}`,
  fontSize: 14,
  width: "100%",
} as const;

const fieldStyle = { display: "grid", gap: 4 } as const;
const labelStyle = { fontSize: 12, fontWeight: 600 } as const;
const hintStyle = { fontSize: 11, color: crmColors.textMuted, margin: 0 } as const;
const errorStyle = { fontSize: 11, color: crmColors.danger, margin: 0 } as const;

/**
 * Оё сервер мегӯяд, ки амалро бо `force` такрор кардан мумкин аст?
 *
 * `details.forceable` маҳз барои ҳамин ҳаст (`services_interests.
 * evaluate_unit_status`). Ҳеҷ ҳолати объект дар ин ҷо номбар намешавад.
 */
export function isForceable(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details)) return false;
  return details.forceable === true;
}

export function AddInterestDialog({
  open,
  target,
  contactId,
  leadId,
  opportunityId,
  onCancel,
  onCreated,
  createInterest,
}: AddInterestDialogProps) {
  const { t } = useLocale();
  const { message, fieldErrors } = useCrmError();
  const levels = useInterestLevels();
  const ids = useId();

  const [level, setLevel] = useState("");
  const [note, setNote] = useState("");
  const [quotedPrice, setQuotedPrice] = useState("");
  const [force, setForce] = useState(false);

  const mutation = useCrmMutation(createInterest, { onSuccess: onCreated });
  const { reset } = mutation;

  // Ҳар кушодани диалог форма ва хатоҳоро аз ҳолати пешина ТОЗА мекунад:
  // вагарна `force`-и объекти пешина ба объекти нав мегузашт.
  useEffect(() => {
    if (!open) return;
    setLevel("");
    setNote("");
    setQuotedPrice("");
    setForce(false);
    reset();
  }, [open, target?.unitId, reset]);

  const levelOptions = levels.options;
  const serverFields = fieldErrors(mutation.error);
  const forceable = isForceable(mutation.error);

  const submit = useCallback(() => {
    if (target === null) return;
    const body: CrmUnitInterestCreateBody = {
      contact: contactId,
      unit: target.unitId,
      lead: leadId,
    };
    if (opportunityId !== null) body.opportunity = opportunityId;
    if (level !== "") body.interest_level = level;
    if (note !== "") body.note = note;
    // Нарх ҳамчун САТР меравад: `Number` барои маблағи калон дақиқиро гум
    // мекунад ва backend `Decimal`-и сатриро интизор аст.
    if (quotedPrice.trim() !== "") body.quoted_price = quotedPrice.trim() as DecimalString;
    if (force) body.force = true;
    void mutation.mutate(body);
  }, [contactId, force, leadId, level, mutation, note, opportunityId, quotedPrice, target]);

  const title =
    target === null
      ? t("crm.matching.dialog.addTitle")
      : `${t("crm.matching.dialog.addTitle")} — ${target.unitLabel}`;

  return (
    <CrmConfirmDialog
      open={open && target !== null}
      title={title}
      message={
        target === null
          ? undefined
          : labelled(t("crm.matching.dialog.addUnit"), target.unitLabel)
      }
      confirmLabel={t("crm.matching.dialog.addConfirm")}
      pending={mutation.loading}
      error={mutation.error === null ? null : message(mutation.error)}
      onConfirm={submit}
      onCancel={onCancel}
    >
      <div className="stack" style={{ gap: 12 }}>
        <label style={fieldStyle} htmlFor={`${ids}-level`}>
          <span style={labelStyle}>{t("crm.matching.dialog.levelLabel")}</span>
          <select
            id={`${ids}-level`}
            data-testid="crm-interest-interest_level"
            value={level}
            disabled={mutation.loading || !levels.ready}
            onChange={(event) => setLevel(event.target.value)}
            aria-invalid={serverFields.interest_level === undefined ? undefined : true}
            style={inputStyle}
          >
            {/* Қимати холӣ = «пешфарзи сервер» (`interested`), на «холӣ». */}
            <option value="">{t("crm.common.select")}</option>
            {levelOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p style={hintStyle}>{t("crm.matching.dialog.levelHelp")}</p>
          {serverFields.interest_level === undefined ? null : (
            <p style={errorStyle}>{serverFields.interest_level}</p>
          )}
        </label>

        <label style={fieldStyle} htmlFor={`${ids}-note`}>
          <span style={labelStyle}>
            {t("crm.matching.dialog.noteLabel")}{" "}
            <span className="muted">({t("crm.common.optional")})</span>
          </span>
          <textarea
            id={`${ids}-note`}
            data-testid="crm-interest-note"
            value={note}
            rows={3}
            maxLength={512}
            disabled={mutation.loading}
            onChange={(event) => setNote(event.target.value)}
            aria-invalid={serverFields.note === undefined ? undefined : true}
            style={{ ...inputStyle, resize: "vertical" }}
          />
          <p style={hintStyle}>{t("crm.matching.dialog.noteHelp")}</p>
          {serverFields.note === undefined ? null : <p style={errorStyle}>{serverFields.note}</p>}
        </label>

        <label style={fieldStyle} htmlFor={`${ids}-price`}>
          <span style={labelStyle}>
            {t("crm.matching.dialog.quotedPriceLabel")}{" "}
            <span className="muted">({t("crm.common.optional")})</span>
          </span>
          <input
            id={`${ids}-price`}
            data-testid="crm-interest-quoted_price"
            type="text"
            inputMode="decimal"
            value={quotedPrice}
            disabled={mutation.loading}
            onChange={(event) => setQuotedPrice(event.target.value)}
            aria-invalid={serverFields.quoted_price === undefined ? undefined : true}
            style={inputStyle}
          />
          <p style={hintStyle}>{t("crm.matching.dialog.quotedPriceHelp")}</p>
          {serverFields.quoted_price === undefined ? null : (
            <p style={errorStyle}>{serverFields.quoted_price}</p>
          )}
        </label>

        {/* `force` ТАНҲО баъди радди ошкорои сервер пайдо мешавад. */}
        {forceable ? (
          <label className="row" style={{ gap: 8, alignItems: "flex-start" }}>
            <input
              type="checkbox"
              data-testid="crm-interest-force"
              checked={force}
              disabled={mutation.loading}
              onChange={(event) => setForce(event.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span className="stack" style={{ gap: 2 }}>
              <span style={labelStyle}>{t("crm.matching.dialog.forceLabel")}</span>
              <span style={hintStyle}>{t("crm.matching.dialog.forceHelp")}</span>
            </span>
          </label>
        ) : null}
      </div>
    </CrmConfirmDialog>
  );
}

export default AddInterestDialog;
