"use client";

// Рӯйхати санҷиш — реҷаи ХОНИШ ва реҷаи ПУРКУНӢ.
//
// *** ЧАРО ТУГМАҲОИ КАЛОН, НА `<select>` ***
// Санҷиш дар САЙТ пур карда мешавад: телефон дар як даст, дастпӯшак дар даст.
// `<select>`-и стандартӣ дар iOS равзанаи модалӣ мекушояд ва барои ҳар банд ду
// ламс мехоҳад. Се тугмаи 44px (ҳадди ақали ҳадафи ламсӣ) як ламс мехоҳад.
//
// *** ЧАРО ҲОЛАТ ДАР ВОЛИД, НА ДАР ҲАМИН ҶО ***
// Форма бояд «тағйироти нигоҳ надошта» дошта бошад, ва диалоги ихтилофи версия
// бояд онро донад. Ҳолати дохилӣ ин иттилоотро аз саҳифа пинҳон мекард.
//
// *** ЧАРО БАНДИ КРИТИКӢ ОШКОРО НИШОНА ДОРАД ***
// `services_inspection` натиҷаро аз ҷавобҳо БАРМЕОРАД ва як банди критикии
// афтода `passed`-ро манъ мекунад (`inspection_critical_failure`). Агар корбар
// инро танҳо баъд аз 422 медонист, ӯ тамоми рӯйхатро аз нав мехонд.

import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import {
  ConstructionEmptyState,
  ConstructionPriorityBadge,
  ConstructionStatusBadge,
  constructionColors,
} from "../../shared";
import {
  INSPECTION_ITEM_RESULTS,
  INSPECTION_ITEM_SEVERITIES,
  type InspectionItemResult,
} from "@buildhub/types";
import { QUALITY_NAMESPACES } from "../constants";

/** Ҷавоби як банд дар формаи пуркунӣ. */
export interface ChecklistAnswer {
  result: string;
  comment: string;
  severity: string;
  corrective_action_required: boolean;
}

export interface InspectionChecklistProps {
  items: readonly InspectionItemResult[];
  /** `undefined` = реҷаи ХОНИШ (санҷиш ҳанӯз оғоз нашуд ё аллакай ҷамъбаст шуд). */
  answers?: Readonly<Record<string, ChecklistAnswer>>;
  onChange?: (itemKey: string, patch: Partial<ChecklistAnswer>) => void;
  disabled?: boolean;
  /** Хатоҳои сервер аз рӯи калиди банд (`fieldErrors`). */
  errors?: Readonly<Record<string, string>>;
  /** «Аз ин банд нуқс созед» — танҳо барои банди АФТОДА маъно дорад. */
  onCreateDefect?: (item: InspectionItemResult) => void;
  style?: CSSProperties;
}

const labelStyle: CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 600,
  color: constructionColors.textMuted,
  marginBottom: 4,
};

const inputStyle: CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: 8,
  border: `1px solid ${constructionColors.borderStrong}`,
  fontSize: 14,
};

/** Ҷавоби холӣ — банди ҳанӯз даст нарасида. */
export const EMPTY_ANSWER: ChecklistAnswer = {
  result: "not_checked",
  comment: "",
  severity: "",
  corrective_action_required: false,
};

/**
 * Оё ҳадди ақал як банди КРИТИКӢ афтод?
 *
 * Ҳамон қоидаи `services_inspection`: маҳз ин ҳолат `passed`-ро манъ мекунад.
 * Функсия СОФ аст, то тест онро бе render санҷад.
 */
export function hasCriticalFailure(
  items: readonly InspectionItemResult[],
  answers: Readonly<Record<string, ChecklistAnswer>>
): boolean {
  return items.some(
    (item) => item.is_critical && (answers[item.item_key]?.result ?? item.result) === "fail"
  );
}

/**
 * Бандҳое, ки ҳанӯз ҷавоб нагирифтаанд.
 *
 * `not_checked` дар serializer иҷозат дода мешавад, вале service онро рад
 * мекунад (`inspection_result_incomplete`) — бинобар ин форма бояд инро ПЕШ аз
 * фиристодан бигӯяд.
 */
export function uncheckedItems(
  items: readonly InspectionItemResult[],
  answers: Readonly<Record<string, ChecklistAnswer>>
): InspectionItemResult[] {
  return items.filter(
    (item) => (answers[item.item_key]?.result ?? item.result) === "not_checked"
  );
}

export function InspectionChecklist({
  items,
  answers,
  onChange,
  disabled = false,
  errors,
  onCreateDefect,
  style,
}: InspectionChecklistProps) {
  const { t } = useLocale();
  const editable = answers !== undefined && onChange !== undefined;

  if (items.length === 0) {
    return (
      <ConstructionEmptyState
        title={t("construction.inspections.result.title")}
        hint={t("construction.common.emptyHint")}
      />
    );
  }

  return (
    <ul className="bhq-checklist" style={{ listStyle: "none", margin: 0, padding: 0, ...style }}>
      {items.map((item) => {
        const answer = answers?.[item.item_key] ?? {
          result: item.result,
          comment: item.comment,
          severity: item.severity,
          corrective_action_required: item.corrective_action_required,
        };
        const failed = answer.result === "fail";
        const fieldError = errors?.[item.item_key];
        return (
          <li key={item.id === "" ? item.item_key : item.id} className="bhq-checklist-item">
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontWeight: 600 }}>{item.title}</p>
                <p style={{ margin: "2px 0 0", fontSize: 12, color: constructionColors.textMuted }}>
                  {item.item_key}
                </p>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {item.is_critical ? (
                  <ConstructionPriorityBadge
                    code="critical"
                    namespace={QUALITY_NAMESPACES.itemSeverity}
                    title={t("construction.inspections.templateItem.criticalHint")}
                  />
                ) : null}
                {item.requires_evidence ? (
                  <ConstructionStatusBadge
                    label={t("construction.inspections.templateItem.field.requiresEvidence")}
                    tone="info"
                  />
                ) : null}
                {!editable ? (
                  <ConstructionStatusBadge
                    code={answer.result}
                    namespace={QUALITY_NAMESPACES.itemResult}
                    withDot
                  />
                ) : null}
              </div>
            </div>

            {/* `acceptance_criteria` ин ҷо ҚАСДАН НЕСТ:
                `InspectionItemResultSerializer` онро НАМЕДИҲАД — он танҳо дар
                банди ШАБЛОН ҳаст. Хондани он аз сатри натиҷа `undefined` медод
                ва майдон ҳамеша холӣ мемонд. */}
            {editable ? (
              <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                {/* Ҷавоб — тугмаҳои ламсӣ. `aria-pressed` ҳолати интихобро ба
                    screen reader мерасонад; ранг ягона ҳомили маъно нест. */}
                <div
                  className="bhq-result-row"
                  role="group"
                  aria-label={`${t("construction.inspections.result.field.result")}: ${item.title}`}
                >
                  {INSPECTION_ITEM_RESULTS.map((code) => (
                    <button
                      key={code}
                      type="button"
                      className="bhq-result-option bhc-focusable"
                      aria-pressed={answer.result === code}
                      disabled={disabled}
                      onClick={() => onChange(item.item_key, { result: code })}
                    >
                      {t(`${QUALITY_NAMESPACES.itemResult}.${code}`)}
                    </button>
                  ))}
                </div>

                {/* Вазнинӣ ва амали ислоҳӣ ТАНҲО барои банди афтода маъно
                    доранд — вагарна форма бо майдонҳои бемаъно пур мешуд. */}
                {failed ? (
                  <div className="bhq-grid-2">
                    <label>
                      <span style={labelStyle}>
                        {t("construction.inspections.result.field.severity")}
                      </span>
                      <select
                        style={inputStyle}
                        value={answer.severity}
                        disabled={disabled}
                        onChange={(event) =>
                          onChange(item.item_key, { severity: event.target.value })
                        }
                      >
                        <option value="">{t("construction.common.notSet")}</option>
                        {INSPECTION_ITEM_SEVERITIES.map((code) => (
                          <option key={code} value={code}>
                            {t(`${QUALITY_NAMESPACES.itemSeverity}.${code}`)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 22 }}>
                      <input
                        type="checkbox"
                        style={{ width: 16, height: 16, minWidth: 16, margin: 0 }}
                        checked={answer.corrective_action_required}
                        disabled={disabled}
                        onChange={(event) =>
                          onChange(item.item_key, {
                            corrective_action_required: event.target.checked,
                          })
                        }
                      />
                      <span style={{ fontSize: 13 }}>
                        {t("construction.inspections.result.field.correctiveAction")}
                      </span>
                    </label>
                  </div>
                ) : null}

                <label>
                  <span style={labelStyle}>
                    {t("construction.inspections.result.field.comment")}
                  </span>
                  <textarea
                    style={{ ...inputStyle, minHeight: 60 }}
                    value={answer.comment}
                    disabled={disabled}
                    onChange={(event) => onChange(item.item_key, { comment: event.target.value })}
                  />
                </label>

                {fieldError === undefined ? null : (
                  <p role="alert" style={{ margin: 0, fontSize: 13, color: constructionColors.danger }}>
                    {fieldError}
                  </p>
                )}
              </div>
            ) : (
              <>
                {answer.comment === "" ? null : (
                  <p style={{ margin: "8px 0 0", fontSize: 13 }}>{answer.comment}</p>
                )}
                {answer.severity === "" ? null : (
                  <div style={{ marginTop: 8 }}>
                    <ConstructionPriorityBadge
                      code={answer.severity}
                      namespace={QUALITY_NAMESPACES.itemSeverity}
                    />
                  </div>
                )}
              </>
            )}

            {/* «Нуқс созед» танҳо барои банди АФТОДА: маҳз ҳамин гузариш
                санҷишро бо коргоҳи ислоҳ мепайвандад. */}
            {failed && onCreateDefect !== undefined ? (
              <button
                type="button"
                className="bhc-focusable"
                style={{
                  marginTop: 10,
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: `1px solid ${constructionColors.danger}`,
                  background: constructionColors.surface,
                  color: constructionColors.danger,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                onClick={() => onCreateDefect(item)}
              >
                {t("construction.defects.createTitle")}
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
