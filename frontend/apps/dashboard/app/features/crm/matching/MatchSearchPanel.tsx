"use client";

// Филтрҳо ва вазнҳои ҷустуҷӯ.
//
// ЧАРО ДАР ЯК ПАНЕЛ. Ҳарду ба ЯК дархост мераванд ва тағйири ҳар кадоми онҳо
// натиҷаро аз нав месозад. Ду панели ҷудогона ду тугмаи «ҷустуҷӯ» талаб мекард
// ва корбар намедонист, ки кадомаш кадом қисмро татбиқ мекунад.
//
// ВАЗНҲО ДУ ҲОЛАТ ДОРАНД:
//   * «пешфарзи сервер» — майдони `weights` УМУМАН фиристода намешавад;
//   * «вазнҳои худам» — ҳамаи шаш омил бо қиматҳои НИСБӢ фиристода мешаванд.
//
// Ҳангоми гузаштан ба ҳолати дуюм ҳамаи омилҳо қимати БАРОБАР мегиранд. Ин
// «пешфарзи сервер»-ро такрор НАМЕКУНАД (вазнҳои воқеии сервер гуногунанд ва
// онҳо дар frontend номаълуманд) — ин нуқтаи оғози бетарафест, ки маънои
// «ҳамаи омилҳо баробар муҳиманд»-ро дорад. Тугмаи «ба вазнҳои сервер
// баргаштан» ҳамеша дастрас аст.

import type { CSSProperties } from "react";
import { statusLabel } from "@buildhub/i18n";
import {
  CRM_MATCH_FACTORS,
  CRM_MATCH_LIMIT_MAX,
  CRM_MATCH_LIMIT_MIN,
  CRM_MATCH_PAGE_SIZE_MAX,
  UNIT_STATUSES,
  type CrmMatchFactor,
  type CrmMatchWeights,
  type Building,
  type Project,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmFilters, checkboxStyle, crmColors, srOnly } from "../shared/components";
import { labelled } from "./reasons";

/** Қимати оғозии ҳар омил ҳангоми гузаштан ба вазнҳои худӣ. */
export const NEUTRAL_WEIGHT = 1;
/** Ҳадди болои маркази танзим — маҳдудияти UI, на қоидаи сервер. */
export const MAX_WEIGHT_INPUT = 100;

export interface MatchSearchValue {
  project: string;
  building: string;
  statuses: readonly string[];
  limit: number;
  pageSize: number;
  /** `null` = «пешфарзи сервер»: майдон умуман фиристода намешавад. */
  weights: CrmMatchWeights | null;
}

export interface MatchSearchPanelProps {
  value: MatchSearchValue;
  onChange: (patch: Partial<MatchSearchValue>) => void;
  onReset: () => void;
  projects: readonly Project[];
  buildings: readonly Building[];
  /** Хатоҳои МАЙДОНҲО аз сервер (`crmFieldErrors`). */
  fieldErrors: Readonly<Record<string, string>>;
  disabled?: boolean;
  style?: CSSProperties;
}

const inputStyle: CSSProperties = {
  padding: "6px 10px",
  borderRadius: 8,
  border: `1px solid ${crmColors.borderStrong}`,
  fontSize: 14,
  minWidth: 0,
  width: "100%",
};

const fieldStyle: CSSProperties = { display: "grid", gap: 4, minWidth: 0 };
const labelStyle: CSSProperties = { fontSize: 12, fontWeight: 600, color: crmColors.text };
const hintStyle: CSSProperties = { fontSize: 11, color: crmColors.textMuted, margin: 0 };
const errorStyle: CSSProperties = { fontSize: 11, color: crmColors.danger, margin: 0 };

/** Вазнҳои баробар барои ҳамаи омилҳо. */
export function neutralWeights(): CrmMatchWeights {
  const weights: CrmMatchWeights = {};
  for (const factor of CRM_MATCH_FACTORS) weights[factor] = NEUTRAL_WEIGHT;
  return weights;
}

export function MatchSearchPanel({
  value,
  onChange,
  onReset,
  projects,
  buildings,
  fieldErrors,
  disabled = false,
  style,
}: MatchSearchPanelProps) {
  const { locale, t } = useLocale();

  // Бино ба лоиҳа вобаста аст: рӯйхати пурраи биноҳои ҳамаи лоиҳаҳо барои
  // корбар бемаъно аст ва интихоби нодуруст ҳамеша натиҷаи холӣ медиҳад.
  const visibleBuildings =
    value.project === "" ? buildings : buildings.filter((item) => item.project === value.project);

  const toggleStatus = (code: string, checked: boolean): void => {
    const next = checked
      ? [...value.statuses, code]
      : value.statuses.filter((item) => item !== code);
    onChange({ statuses: next });
  };

  const setWeight = (factor: CrmMatchFactor, raw: string): void => {
    const parsed = Number(raw);
    const safe = Number.isFinite(parsed) && parsed >= 0 ? Math.min(parsed, MAX_WEIGHT_INPUT) : 0;
    onChange({ weights: { ...(value.weights ?? neutralWeights()), [factor]: safe } });
  };

  const weightsError = fieldErrors.weights;
  const statusesError = fieldErrors.statuses;
  const limitError = fieldErrors.limit;
  const pageSizeError = fieldErrors.page_size;
  const projectError = fieldErrors.project;
  const buildingError = fieldErrors.building;

  const activeCount =
    (value.project === "" ? 0 : 1) +
    (value.building === "" ? 0 : 1) +
    (value.statuses.length === 0 ? 0 : 1) +
    (value.weights === null ? 0 : 1);

  return (
    <CrmFilters
      summary={t("crm.matching.filters.summary")}
      activeCount={activeCount}
      onClear={onReset}
      disabled={disabled}
      defaultOpen
      style={style}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 12,
        }}
      >
        <label style={fieldStyle}>
          <span style={labelStyle}>{t("crm.matching.filters.project")}</span>
          <select
            value={value.project}
            disabled={disabled}
            onChange={(event) => onChange({ project: event.target.value, building: "" })}
            aria-invalid={projectError === undefined ? undefined : true}
            style={inputStyle}
          >
            <option value="">{t("crm.matching.filters.anyOption")}</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          {projectError === undefined ? null : <p style={errorStyle}>{projectError}</p>}
        </label>

        <label style={fieldStyle}>
          <span style={labelStyle}>{t("crm.matching.filters.building")}</span>
          <select
            value={value.building}
            disabled={disabled}
            onChange={(event) => onChange({ building: event.target.value })}
            aria-invalid={buildingError === undefined ? undefined : true}
            style={inputStyle}
          >
            <option value="">{t("crm.matching.filters.anyOption")}</option>
            {visibleBuildings.map((building) => (
              <option key={building.id} value={building.id}>
                {building.name}
              </option>
            ))}
          </select>
          {buildingError === undefined ? null : <p style={errorStyle}>{buildingError}</p>}
        </label>

        <label style={fieldStyle}>
          <span style={labelStyle}>{t("crm.matching.filters.limit")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={CRM_MATCH_LIMIT_MIN}
            max={CRM_MATCH_LIMIT_MAX}
            value={value.limit}
            disabled={disabled}
            onChange={(event) => onChange({ limit: Number(event.target.value) })}
            aria-invalid={limitError === undefined ? undefined : true}
            style={inputStyle}
          />
          <p style={hintStyle}>{t("crm.matching.filters.limitHint")}</p>
          {limitError === undefined ? null : <p style={errorStyle}>{limitError}</p>}
        </label>

        <label style={fieldStyle}>
          <span style={labelStyle}>{t("crm.matching.filters.pageSize")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={CRM_MATCH_PAGE_SIZE_MAX}
            value={value.pageSize}
            disabled={disabled}
            onChange={(event) => onChange({ pageSize: Number(event.target.value) })}
            aria-invalid={pageSizeError === undefined ? undefined : true}
            style={inputStyle}
          />
          {pageSizeError === undefined ? null : <p style={errorStyle}>{pageSizeError}</p>}
        </label>
      </div>

      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 6 }}>
        <legend style={labelStyle}>{t("crm.matching.filters.statuses")}</legend>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          {UNIT_STATUSES.map((code) => (
            <label key={code} className="row" style={{ gap: 6, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={value.statuses.includes(code)}
                disabled={disabled}
                onChange={(event) => toggleStatus(code, event.target.checked)}
                style={checkboxStyle}
              />
              <span>{statusLabel(locale, code)}</span>
            </label>
          ))}
        </div>
        <p style={hintStyle}>{t("crm.matching.filters.statusesHint")}</p>
        {statusesError === undefined ? null : <p style={errorStyle}>{statusesError}</p>}
      </fieldset>

      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8 }}>
        <legend style={labelStyle}>{t("crm.matching.weights.title")}</legend>

        <div className="row" style={{ gap: 16, flexWrap: "wrap" }}>
          <label className="row" style={{ gap: 6, fontSize: 13 }}>
            <input
              type="radio"
              name="crm-match-weights-mode"
              checked={value.weights === null}
              disabled={disabled}
              onChange={() => onChange({ weights: null })}
              style={checkboxStyle}
            />
            <span>{t("crm.matching.weights.serverDefaults")}</span>
          </label>
          <label className="row" style={{ gap: 6, fontSize: 13 }}>
            <input
              type="radio"
              name="crm-match-weights-mode"
              checked={value.weights !== null}
              disabled={disabled}
              onChange={() => onChange({ weights: neutralWeights() })}
              style={checkboxStyle}
            />
            <span>{t("crm.matching.weights.custom")}</span>
          </label>
        </div>

        <p style={hintStyle}>{t("crm.matching.weights.hint")}</p>

        {value.weights === null ? null : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: 10,
            }}
          >
            {CRM_MATCH_FACTORS.map((factor) => {
              const label = t(`crm.matching.factor.${factor}`);
              return (
                <label key={factor} style={fieldStyle}>
                  <span style={labelStyle}>{label}</span>
                  <span style={srOnly}>
                    {labelled(t("crm.matching.weights.field"), label)}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_WEIGHT_INPUT}
                    step={1}
                    value={value.weights?.[factor] ?? 0}
                    disabled={disabled}
                    onChange={(event) => setWeight(factor, event.target.value)}
                    style={inputStyle}
                  />
                </label>
              );
            })}
          </div>
        )}

        {value.weights === null ? null : <p style={hintStyle}>{t("crm.matching.weights.zeroHint")}</p>}
        {weightsError === undefined ? null : <p style={errorStyle}>{weightsError}</p>}
      </fieldset>
    </CrmFilters>
  );
}

export default MatchSearchPanel;
