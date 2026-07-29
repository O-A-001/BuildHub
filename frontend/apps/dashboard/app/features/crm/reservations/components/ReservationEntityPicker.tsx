"use client";

// Интихоби ЯК сатр аз рӯйхати ҷустуҷӯшаванда (тамос ё объект).
//
// ЧАРО НЕ `<select>`. Дар ширкати воқеӣ ҳазорҳо тамос ва объект ҳаст —
// `<select>` ҳамаашро дар як бор бор мекард ва саҳифаро мекушт. Ҷустуҷӯ бо
// саҳифаи хурди натиҷа ягона роҳи кории ин ҳаҷм аст.
//
// ЧАРО НЕ `combobox`-и ARIA. Намунаи пурраи `combobox` идоракунии дастии фокус,
// `aria-activedescendant` ва танзими экрани хонандаро талаб мекунад ва бе
// китобхона зуд ба нимкора табдил меёбад. Ин ҷо шакли соддатар аст: майдони
// ҷустуҷӯ + рӯйхати ТУГМАҲО. Ҳар тугма аз клавиатура дастрас аст (Tab/Enter),
// фокус намоён аст, ва натиҷа тавассути `aria-live` эълон мешавад — яъне
// рафтори дастрас бе қисми нимкора.
//
// Компонент ҲОЛАТИ ХУДРО НАДОРАД: матни ҷустуҷӯ, рӯйхат ва интихоб ҳама аз
// берун меоянд. Ҳамин тавр волид метавонад ҷустуҷӯро ба URL банд кунад ё
// натиҷаро кэш кунад, ва тест бе шабака кор мекунад.

import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import {
  CrmErrorState,
  CrmLoadingState,
  CrmSearchInput,
  crmColors,
  srOnly,
  useCrmSharedStyles,
} from "../../shared/components";

export interface ReservationPickerOption {
  id: string;
  /** Матни асосии сатр (ном, рақами объект). */
  label: string;
  /** Сатри дуюм: лоиҳа, навъи тамос ва ғ. */
  hint?: string;
  /** Нишона дар тарафи рост (масалан ҳолати объект). */
  badge?: ReactNode;
}

export interface ReservationEntityPickerProps {
  /** Матни label-и майдон. */
  label: string;
  /** Тавзеҳи кӯтоҳ дар зери label. */
  help: string;
  required?: boolean;

  /** Сатри интихобшуда; `null` = ҳанӯз интихоб нашудааст. */
  value: ReservationPickerOption | null;
  onSelect: (option: ReservationPickerOption) => void;
  onClear: () => void;

  search: string;
  onSearchChange: (value: string) => void;
  searchLabel: string;

  options: readonly ReservationPickerOption[];
  loading: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error: string | null;
  onRetry?: () => void;
  emptyLabel: string;

  /** Хатои валидатсия барои ҳамин майдон. */
  fieldError?: string | null;
  disabled?: boolean;
  /**
   * Локатори устувори қарордоди CRM (`crm-hold-unit`, `crm-hold-contact`).
   *
   * Интихобкунанда `<select>` НЕСТ (ҳазорҳо сатр), бинобар ин локатор ба худи
   * ГУРӮҲ мебандад ва ҳар вариант `<testId>-option-<id>` мегирад — маҳз
   * идентификатори воқеии сатр, на матни тарҷумашаванда.
   */
  testId?: string;
  style?: CSSProperties;
}

export function ReservationEntityPicker({
  label,
  help,
  required = false,
  value,
  onSelect,
  onClear,
  search,
  onSearchChange,
  searchLabel,
  options,
  loading,
  error,
  onRetry,
  emptyLabel,
  fieldError = null,
  disabled = false,
  testId,
  style,
}: ReservationEntityPickerProps) {
  const { t } = useLocale();
  useCrmSharedStyles();
  const generatedId = useId();
  const groupId = `picker-${generatedId}`;
  const helpId = `${groupId}-help`;
  const errorId = `${groupId}-error`;

  return (
    <fieldset
      className="stack"
      data-testid={testId}
      // `fieldset` пешфарзи браузер (ҳошия ва padding) дорад — он ин ҷо
      // зиёдатист ва тарҳро мешиканад.
      style={{ gap: 8, border: 0, margin: 0, padding: 0, minWidth: 0, ...style }}
      aria-describedby={fieldError === null ? helpId : `${helpId} ${errorId}`}
      aria-invalid={fieldError === null ? undefined : true}
      disabled={disabled}
    >
      <legend style={{ padding: 0, fontWeight: 600 }}>
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: crmColors.danger }}>
              *
            </span>
            <span style={srOnly}>{` (${t("crm.common.required")})`}</span>
          </>
        ) : null}
      </legend>

      <p id={helpId} className="muted" style={{ margin: 0, fontSize: 12 }}>
        {help}
      </p>

      {value !== null ? (
        <div
          className="row"
          data-testid={testId === undefined ? `${groupId}-selected` : `${testId}-selected`}
          style={{
            gap: 12,
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 12px",
            border: `1px solid ${crmColors.border}`,
            borderRadius: 8,
            background: crmColors.surfaceMuted,
          }}
        >
          <span className="stack" style={{ gap: 2, minWidth: 0 }}>
            <strong>{value.label}</strong>
            {value.hint ? (
              <span className="muted" style={{ fontSize: 12 }}>
                {value.hint}
              </span>
            ) : null}
          </span>
          <span className="row" style={{ gap: 8, alignItems: "center" }}>
            {value.badge}
            <button type="button" className="crm-focusable" onClick={onClear} disabled={disabled}>
              {t("crm.reservations.form.change")}
            </button>
          </span>
        </div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          <CrmSearchInput
            value={search}
            onChange={onSearchChange}
            label={searchLabel}
            placeholder={searchLabel}
            disabled={disabled}
          />

          {error !== null ? (
            <CrmErrorState compact message={error} {...(onRetry === undefined ? {} : { onRetry })} />
          ) : loading ? (
            <CrmLoadingState rows={2} />
          ) : options.length === 0 ? (
            <p className="muted" role="status" aria-live="polite" style={{ margin: 0 }}>
              {emptyLabel}
            </p>
          ) : (
            <>
              <span role="status" aria-live="polite" style={srOnly}>
                {`${t("crm.common.rows")}: ${options.length}`}
              </span>
              <ul
                aria-label={label}
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "grid",
                  gap: 4,
                  maxHeight: 260,
                  overflowY: "auto",
                  border: `1px solid ${crmColors.border}`,
                  borderRadius: 8,
                }}
              >
                {options.map((option) => (
                  <li key={option.id}>
                    <button
                      type="button"
                      className="crm-focusable"
                      data-testid={
                        testId === undefined ? undefined : `${testId}-option-${option.id}`
                      }
                      onClick={() => onSelect(option)}
                      disabled={disabled}
                      style={{
                        width: "100%",
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                        justifyContent: "space-between",
                        textAlign: "left",
                        border: 0,
                        borderRadius: 6,
                        background: "transparent",
                        padding: "8px 10px",
                        cursor: "pointer",
                      }}
                    >
                      <span className="stack" style={{ gap: 2, minWidth: 0 }}>
                        <span>{option.label}</span>
                        {option.hint ? (
                          <span className="muted" style={{ fontSize: 12 }}>
                            {option.hint}
                          </span>
                        ) : null}
                      </span>
                      {option.badge}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {fieldError === null ? null : (
        <p id={errorId} role="alert" style={{ margin: 0, fontSize: 12, color: crmColors.danger }}>
          {fieldError}
        </p>
      )}
    </fieldset>
  );
}

export default ReservationEntityPicker;
