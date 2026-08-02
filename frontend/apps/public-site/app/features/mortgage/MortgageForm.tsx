// Формаи вуруди калкулятор — компоненти пурра НАЗОРАТШАВАНДА ва бе ҳолати худӣ.
//
// ДАСТРАСӢ:
//   * ҳар майдон `<label for>`-и воқеӣ дорад (на placeholder ҳамчун ном);
//   * шарҳ ва матни хато тавассути `aria-describedby` ба майдон баста мешаванд,
//     бинобар ин хонандаи экран онҳоро ҳамроҳи ном мехонад;
//   * майдони хатодор `aria-invalid="true"` мегирад;
//   * `inputMode="decimal"` — клавиатураи ададии мобилӣ, вале худи навъ `text`
//     аст: `type="number"` дар браузерҳо вергулро (ҷудокунандаи касрии тоҷикӣ
//     ва русӣ) хомӯшона мепартояд ва корбар сабаберо намебинад.

import React from "react";

import { currencyOptions } from "./defaults";
import type { Translate } from "./i18n";
import { MTG } from "./messages";
import type { MortgageField, MortgageInput } from "./types";

export interface MortgageFormProps {
  value: MortgageInput;
  /** Матни хатои ҳар майдон (танҳо барои майдонҳои нишондодашаванда). */
  errors: Partial<Record<MortgageField, string>>;
  t: Translate;
  onChange: (patch: Partial<MortgageInput>) => void;
  onBlurField: (field: MortgageField) => void;
  onSubmit: () => void;
  onReset: () => void;
}

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}

/** Як майдони ададии матнӣ бо шарҳ ва хато. */
function NumberField({ id, label, hint, error, value, onChange, onBlur }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ");

  return (
    <div className="mtg-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy === "" ? undefined : describedBy}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      {hint ? (
        <p className="mtg-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="mtg-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function MortgageForm({
  value,
  errors,
  t,
  onChange,
  onBlurField,
  onSubmit,
  onReset,
}: MortgageFormProps) {
  return (
    <form
      className="mtg-form"
      aria-label={t(MTG.a11yForm)}
      onSubmit={(event) => {
        // Ҳисоб зинда аст ва ҳангоми ҳар тағйир нав мешавад; `submit` танҳо
        // ҳамаи хатоҳоро ошкор мекунад (барои корбари клавиатура) ва
        // саҳифаро аз нав бор НАМЕКУНАД.
        event.preventDefault();
        onSubmit();
      }}
    >
      <fieldset>
        <legend>{t(MTG.formLegend)}</legend>

        <NumberField
          id="mtg-price"
          label={t(MTG.price)}
          hint={t(MTG.priceHint)}
          error={errors.price}
          value={value.price}
          onChange={(next) => onChange({ price: next })}
          onBlur={() => onBlurField("price")}
        />

        <div className="mtg-field">
          <label htmlFor="mtg-currency">{t(MTG.currency)}</label>
          <select
            id="mtg-currency"
            value={value.currency}
            onChange={(event) => onChange({ currency: event.target.value })}
          >
            {currencyOptions(value.currency).map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>

        <div className="mtg-field mtg-field-pair">
          <NumberField
            id="mtg-down"
            label={t(MTG.downPayment)}
            error={errors.downPayment}
            value={value.downPayment}
            onChange={(next) => onChange({ downPayment: next })}
            onBlur={() => onBlurField("downPayment")}
          />
          <div className="mtg-field">
            <label htmlFor="mtg-down-mode">{t(MTG.downPaymentMode)}</label>
            <select
              id="mtg-down-mode"
              value={value.downPaymentMode}
              onChange={(event) =>
                onChange({
                  downPaymentMode: event.target.value === "percent" ? "percent" : "amount",
                })
              }
            >
              <option value="percent">{t(MTG.downPaymentPercent)}</option>
              <option value="amount">{t(MTG.downPaymentAmount)}</option>
            </select>
          </div>
        </div>

        <NumberField
          id="mtg-rate"
          label={t(MTG.rate)}
          hint={t(MTG.rateHint)}
          error={errors.annualRate}
          value={value.annualRate}
          onChange={(next) => onChange({ annualRate: next })}
          onBlur={() => onBlurField("annualRate")}
        />

        <div className="mtg-field mtg-field-pair">
          <NumberField
            id="mtg-term"
            label={t(MTG.term)}
            error={errors.term}
            value={value.term}
            onChange={(next) => onChange({ term: next })}
            onBlur={() => onBlurField("term")}
          />
          <div className="mtg-field">
            <label htmlFor="mtg-term-unit">{t(MTG.termUnit)}</label>
            <select
              id="mtg-term-unit"
              value={value.termUnit}
              onChange={(event) =>
                onChange({ termUnit: event.target.value === "months" ? "months" : "years" })
              }
            >
              <option value="years">{t(MTG.termYears)}</option>
              <option value="months">{t(MTG.termMonths)}</option>
            </select>
          </div>
        </div>

        <NumberField
          id="mtg-monthly-fee"
          label={t(MTG.monthlyFee)}
          hint={t(MTG.monthlyFeeHint)}
          error={errors.monthlyFee}
          value={value.monthlyFee}
          onChange={(next) => onChange({ monthlyFee: next })}
          onBlur={() => onBlurField("monthlyFee")}
        />

        <NumberField
          id="mtg-one-time-fee"
          label={t(MTG.oneTimeFee)}
          hint={t(MTG.oneTimeFeeHint)}
          error={errors.oneTimeFee}
          value={value.oneTimeFee}
          onChange={(next) => onChange({ oneTimeFee: next })}
          onBlur={() => onBlurField("oneTimeFee")}
        />
      </fieldset>

      <div className="mtg-actions">
        <button type="submit" className="mtg-button mtg-button-primary">
          {t(MTG.submit)}
        </button>
        <button type="button" className="mtg-button" onClick={onReset}>
          {t(MTG.reset)}
        </button>
      </div>
    </form>
  );
}
