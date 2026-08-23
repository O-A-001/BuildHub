"use client";

// Интихоби иҷрокунанда(гон).
//
// Backend ДУ мафҳуми ҷудо дорад ва онҳо набояд омехта шаванд:
//   * `responsible_user` — ЯК масъул (`TaskAssignSerializer.responsible_user`);
//   * `assignees`        — рӯйхати бригада (`TaskAssignSerializer.assignees`),
//     ки дар як дархост ПУРРА ИВАЗ мешавад, на илова.
// Барои ҳамин компонент ду реҷа дорад: `multiple={false}` (пешфарз) ва
// `multiple`.
//
// *** ID-и КОРБАР, НА ID-и УЗВИЯТ ***
// `/memberships/` ҳарду ID-ро дар як объект медиҳад ва маҳз ин ҷо хатои
// маъмултарин рух медиҳад. Компонент танҳо `ConstructionUserOption.id`-ро
// мебинад ва саҳифа масъул аст, ки он ID-и КОРБАР бошад — тавсиф дар
// `contracts.ts`.
//
// *** ЧАРО РЕҶАИ БИСЁРӢ `<fieldset>` АСТ, НА `<select multiple>` ***
// `<select multiple>` дар мобилӣ қариб бекор аст ва интихоби ҷории он бе
// клавиатура тағйирнопазир мешавад. `<fieldset>` + checkbox-ҳо ҳам дар мобилӣ
// кор мекунад, ҳам номи гурӯҳро (`<legend>`) ба screen reader медиҳад ва ҳам
// ҳолати ҳар унсурро ОШКОРО (checked/unchecked) эълон мекунад.
//
// Деградатсия ҳамон қоидаи `ConstructionLocationPicker`: `loadFailed` ->
// майдони матнии идентификатор(ҳо).

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import type { ConstructionUserOption } from "../contracts";
import { checkboxStyle, constructionColors, srOnly } from "../styles";
import { ConstructionField, controlStyle } from "./primitives";

export interface ConstructionAssigneePickerProps {
  id?: string;
  label?: string;
  /** Реҷаи як-корбара: ID ё сатри холӣ. */
  value?: string;
  onChange?: (value: string) => void;
  /** Реҷаи бисёр-корбара: рӯйхати ID. */
  values?: readonly string[];
  onChangeMany?: (values: string[]) => void;
  multiple?: boolean;
  options: readonly ConstructionUserOption[];
  loading?: boolean;
  /** Рӯйхат бор нашуд (аксаран 403 барои `membership.view`). */
  loadFailed?: boolean;
  hint?: string;
  error?: string | undefined;
  required?: boolean;
  disabled?: boolean;
  /** Ҳадди аксари интихоб дар реҷаи бисёрӣ; `0` = бе ҳад. */
  maxSelected?: number;
  testId?: string;
  style?: CSSProperties;
}

/** Матни `option`: ном + нақш, агар нақш маълум бошад. */
export function assigneeOptionText(option: ConstructionUserOption, roleLabel: string): string {
  return option.role ? `${option.name} — ${roleLabel}` : option.name;
}

/**
 * Тамғаи нақш — БО БОЗГАШТ БА ХУДИ ҚИМАТ.
 *
 * *** КАМБУДИИ ВОҚЕӢ, КИ ИН ФУНКСИЯ МЕБАНДАД (QA §20) ***
 * `option.role` аз ДУ сарчашмаи ГУНОГУН меояд ва танҳо якеаш код аст:
 *   * `ConstructionProjectRole.Role` — рамзи enum (`foreman`, `engineer` …),
 *     ки дар `construction.role.*` тарҷума дорад;
 *   * `MembershipRow.job_title` — матни ОЗОДЕ, ки худи ширкат менависад
 *     («Owner», «CTO», «Прораб») ва ҳеҷ гоҳ калид намешавад
 *     (`features/construction/work/lookups.ts::useUserOptions`).
 *
 * `t()` барои калиди номавҷуд ХУДИ калидро бармегардонад, бинобар ин корбар
 * дар `/construction/tasks/new` сатри «Demo Owner — construction.role.Owner»-ро
 * мехонд (ченкунӣ дар 390/768/1440 — дар ҳар се паҳноӣ).
 *
 * Ин ҷо ҳамон қоидае татбиқ мешавад, ки `@buildhub/i18n::enumLabel` барои ҳамаи
 * рамзҳои серверӣ дорад: тарҷума ҳаст — тарҷума, нест — ХУДИ қимат. Барои
 * `job_title` ин маҳз матни хондашавандаи ширкат аст, барои рамзи ношиноси
 * enum — камаш ҳақиқат, на калиди техникӣ.
 */
export function assigneeRoleLabel(t: (key: string) => string, role: string): string {
  if (role === "") return "";
  const key = `construction.role.${role}`;
  const label = t(key);
  return label === key ? role : label;
}

/**
 * Рӯйхати ID-ҳоро аз матни дастӣ мебарорад.
 *
 * Ҷудокунанда ҳам вергул ва ҳам сатри нав аст: корбар одатан ID-ҳоро аз
 * ҷадвал нусхабардорӣ мекунад ва он ҷо онҳо бо сатри нав меоянд.
 */
export function parseManualIds(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

interface ManualIdsTextareaProps {
  id: string;
  testId: string;
  values: readonly string[];
  onChangeMany: (values: string[]) => void;
  disabled: boolean;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}

/**
 * Майдони матнии ID-ҳо бо матни ХОМИ худ.
 *
 * *** ЧАРО ҲОЛАТИ ДОХИЛӢ ЛОЗИМ АСТ (камбудӣ бо тест гирифта шуд) ***
 * Агар матни майдон мустақиман `values.join("\n")` мебуд, ҳар зарбаи клавиша
 * чунин давра медод: «u-5,» -> `parseManualIds` -> `["u-5"]` -> render ->
 * «u-5». Яъне вергул ва фосила ФАВРАН нест мешуданд ва корбар «u-5, u-6»
 * навишта, «u-5u-6»-ро мегирифт. Ин ҳамон синфи камбудист, ки дар Phase 2
 * бо `data-hydrated` ҳал шуда буд: React матни воридшударо бо қимати props
 * иваз мекунад.
 *
 * Ҳалл: матни хом дар ҳолати ДОХИЛӢ мемонад ва танҳо он гоҳ аз нав сохта
 * мешавад, ки волид рӯйхатро МУСТАҚИЛОНА иваз кунад (масалан пас аз бор
 * шудани сатр аз сервер).
 */
function ManualIdsTextarea({
  id,
  testId,
  values,
  onChangeMany,
  disabled,
  describedBy,
  invalid,
  required,
}: ManualIdsTextareaProps) {
  const [raw, setRaw] = useState(() => values.join("\n"));
  // Он чизе, ки МО охирин бор ба волид фиристодем — то тағйири худамонро аз
  // тағйири волид фарқ кунем.
  const reportedRef = useRef<string>(values.join("\n"));

  useEffect(() => {
    const incoming = values.join("\n");
    if (incoming === reportedRef.current) return;
    reportedRef.current = incoming;
    setRaw(incoming);
  }, [values]);

  return (
    <textarea
      id={id}
      data-testid={testId}
      rows={3}
      className="bhc-focusable"
      value={raw}
      disabled={disabled}
      aria-describedby={describedBy}
      aria-required={required ? true : undefined}
      aria-invalid={invalid ? true : undefined}
      onChange={(event) => {
        const next = event.target.value;
        setRaw(next);
        const parsed = parseManualIds(next);
        reportedRef.current = parsed.join("\n");
        onChangeMany(parsed);
      }}
      style={controlStyle(invalid)}
    />
  );
}

export function ConstructionAssigneePicker({
  id,
  label,
  value = "",
  onChange,
  values = [],
  onChangeMany,
  multiple = false,
  options,
  loading = false,
  loadFailed = false,
  hint,
  error,
  required = false,
  disabled = false,
  maxSelected = 0,
  testId = "construction-assignee-picker",
  style,
}: ConstructionAssigneePickerProps) {
  const { t } = useLocale();
  const generatedId = useId();
  const fieldId = id ?? `construction-assignee-${generatedId}`;

  const fieldLabel =
    label ?? (multiple ? t("construction.assignee.many") : t("construction.assignee.one"));

  const helper = loadFailed
    ? [hint, t("construction.assignee.manualHint")].filter(Boolean).join(" ")
    : hint;

  const toggle = useCallback(
    (userId: string, checked: boolean) => {
      if (onChangeMany === undefined) return;
      const next = checked
        ? [...values.filter((item) => item !== userId), userId]
        : values.filter((item) => item !== userId);
      onChangeMany(next);
    },
    [onChangeMany, values]
  );

  // --- реҷаи бисёрӣ ---------------------------------------------------------
  if (multiple) {
    const limitReached = maxSelected > 0 && values.length >= maxSelected;

    if (loadFailed) {
      return (
        <ConstructionField
          label={fieldLabel}
          htmlFor={fieldId}
          hint={helper}
          error={error}
          required={required}
          style={style}
        >
          {({ describedBy, invalid, required: needed }) => (
            <ManualIdsTextarea
              id={fieldId}
              testId={testId}
              values={values}
              onChangeMany={(next) => onChangeMany?.(next)}
              disabled={disabled}
              describedBy={describedBy}
              invalid={invalid}
              required={needed}
            />
          )}
        </ConstructionField>
      );
    }

    return (
      <ConstructionField
        label={fieldLabel}
        htmlFor={fieldId}
        hint={helper}
        error={error}
        required={required}
        style={style}
      >
        {({ describedBy, invalid }) => (
          <fieldset
            id={fieldId}
            data-testid={testId}
            // `aria-describedby` дар худи `<fieldset>`: он гурӯҳро тавсиф
            // мекунад, на як checkbox-и алоҳида.
            aria-describedby={describedBy}
            aria-invalid={invalid ? true : undefined}
            disabled={disabled || loading}
            style={{
              margin: 0,
              border: `1px solid ${invalid ? constructionColors.danger : constructionColors.borderStrong}`,
              borderRadius: 6,
              padding: 10,
              maxHeight: 220,
              overflowY: "auto",
              background: constructionColors.surface,
            }}
          >
            <legend style={srOnly}>{fieldLabel}</legend>

            {options.length === 0 ? (
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {loading ? t("construction.common.loading") : t("construction.assignee.empty")}
              </p>
            ) : (
              <div className="stack" style={{ gap: 6 }}>
                {options.map((option) => {
                  const checked = values.includes(option.id);
                  return (
                    <label
                      key={option.id}
                      className="row"
                      style={{ gap: 8, alignItems: "center", fontSize: 13 }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        // Маҳдудият танҳо ба унсурҳои ХОМӮШ дахл дорад:
                        // вагарна корбар пас аз расидан ба ҳад интихоби худро
                        // бекор карда наметавонист ва «дар дом» мемонд.
                        disabled={!checked && limitReached}
                        onChange={(event) => toggle(option.id, event.target.checked)}
                        style={checkboxStyle}
                      />
                      <span>
                        {assigneeOptionText(
                          option,
                          assigneeRoleLabel(t, option.role ?? "")
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {limitReached ? (
              <p className="muted" style={{ margin: "6px 0 0", fontSize: 12 }}>
                {t("construction.assignee.limitReached")}
              </p>
            ) : null}
          </fieldset>
        )}
      </ConstructionField>
    );
  }

  // --- реҷаи як-корбара -----------------------------------------------------
  return (
    <ConstructionField
      label={fieldLabel}
      htmlFor={fieldId}
      hint={helper}
      error={error}
      required={required}
      style={style}
    >
      {({ describedBy, invalid, required: needed }) =>
        loadFailed ? (
          <input
            id={fieldId}
            data-testid={testId}
            type="text"
            className="bhc-focusable"
            value={value}
            disabled={disabled}
            inputMode="text"
            aria-describedby={describedBy}
            aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
            onChange={(event) => onChange?.(event.target.value)}
            style={controlStyle(invalid)}
          />
        ) : (
          <select
            id={fieldId}
            data-testid={testId}
            className="bhc-focusable"
            value={value}
            disabled={disabled || loading}
            aria-describedby={describedBy}
            aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
            onChange={(event) => onChange?.(event.target.value)}
            style={controlStyle(invalid)}
          >
            <option value="">
              {loading ? t("construction.common.loading") : t("construction.common.none")}
            </option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {assigneeOptionText(option, assigneeRoleLabel(t, option.role ?? ""))}
              </option>
            ))}
          </select>
        )
      }
    </ConstructionField>
  );
}

export default ConstructionAssigneePicker;
