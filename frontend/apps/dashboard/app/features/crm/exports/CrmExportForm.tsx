"use client";

// Формаи сохтани job-и содирот.
//
// *** ЧАРО ФИЛТРҲО ҶУФТИ «КАЛИД -> ҚИМАТ»-и ОЗОДАНД ***
// Маҷмӯи филтрҳои иҷозатдодашуда аз `FilterSet`-и ҲАР домен вобаста аст ва
// backend онро бо ҳеҷ endpoint эълон намекунад. Ду роҳ буд: рӯйхатро дар
// frontend такрор кардан (ва бо ҳар тағйири backend хомӯшона аз воқеият ҷудо
// шудан) ё сарчашмаи ҳақиқатро худи сервер гузоштан. Роҳи дуюм интихоб шуд:
// калиди нодуруст 400 бо `details.allowed` медиҳад ва форма ҲАМОН рӯйхатро
// нишон медиҳад. Ҳолати маъмулӣ бошад умуман таҳрири дастӣ намехоҳад —
// саҳифаи рӯйхат филтрҳои ҷориро ҳамчун `?f.<калид>=<қимат>` мефиристад.
//
// *** СУТУНҲОИ ФАЙЛ ИНТИХОБ НАМЕШАВАНД ***
// Дар қарордоди backend майдони `columns` НЕСТ: маҷмӯи сутунҳоро worker аз рӯи
// иҷозатҳои корбар месозад (`_contact_columns`). Форма инро ошкоро мегӯяд —
// ин аз тугмаи қалбакӣ, ки ба сервер намерасад, беҳтар аст.

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  CRM_EXPORT_FORMATS,
  type CrmExportFilterValues,
  type CrmExportFormat,
  type CrmExportJob,
  type CrmExportTarget,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmErrorState,
  CrmForm,
  crmColors,
  panelStyle,
  useCrmError,
  useCrmMutation,
} from "../shared";
import {
  CRM_EXPORT_PRIVATE_PERMISSION,
  CRM_EXPORT_SENSITIVE_PERMISSION,
  allowedExportTargets,
  allowedFiltersFromError,
  filtersFromSearch,
  targetFromSearch,
} from "./gates";

/** Як сатри таҳриршавандаи филтр. */
interface FilterRow {
  /** Калиди устувори React — индекс кор намекунад, зеро сатр ҳазф мешавад. */
  id: number;
  key: string;
  value: string;
}

let nextRowId = 0;

function makeRow(key = "", value = ""): FilterRow {
  nextRowId += 1;
  return { id: nextRowId, key, value };
}

/** Сатрҳоро ба бадани дархост меорад; сатри бе калид партофта мешавад. */
export function rowsToFilters(rows: readonly FilterRow[]): CrmExportFilterValues {
  const filters: CrmExportFilterValues = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (key === "") continue;
    filters[key] = row.value;
  }
  return filters;
}

export interface CrmExportFormProps {
  /** Job-и нав сохта шуд — волид рӯйхатро нав мекунад. */
  onCreated: (job: CrmExportJob) => void;
}

export function CrmExportForm({ onCreated }: CrmExportFormProps) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const searchParams = useSearchParams();
  const titleId = useId();

  const targets = useMemo(() => allowedExportTargets(hasPermission), [hasPermission]);
  const seededTarget = useMemo(() => targetFromSearch(searchParams), [searchParams]);
  const seededFilters = useMemo(() => filtersFromSearch(searchParams), [searchParams]);

  const [target, setTarget] = useState<CrmExportTarget>(
    seededTarget ?? targets[0] ?? "contacts"
  );
  const [format, setFormat] = useState<CrmExportFormat>("csv");
  const [rows, setRows] = useState<readonly FilterRow[]>(() =>
    Object.entries(seededFilters).map(([key, value]) => makeRow(key, value))
  );

  // Агар корбар аз саҳифаи рӯйхат бо суроғаи нав ояд, форма бояд ҳамон
  // филтрҳоро гирад — вале таҳрири ҷории ӯро набояд гум кунад, бинобар ин
  // вобастагӣ маҳз худи сатри суроға аст, на ҳар render.
  const seedKey = searchParams.toString();
  useEffect(() => {
    const params = new URLSearchParams(seedKey);
    const fromUrl = filtersFromSearch(params);
    if (Object.keys(fromUrl).length === 0) return;
    setRows(Object.entries(fromUrl).map(([key, value]) => makeRow(key, value)));
    const nextTarget = targetFromSearch(params);
    if (nextTarget !== null) setTarget(nextTarget);
  }, [seedKey]);

  const create = useCrmMutation(
    (chosenTarget: CrmExportTarget, chosenFormat: CrmExportFormat, filters: CrmExportFilterValues) =>
      client.crm.exports.create({ target: chosenTarget, format: chosenFormat, filters }),
    { onSuccess: (job) => onCreated(job) }
  );

  const allowedFilters = allowedFiltersFromError(create.error);
  // Сервер хатои филтрро маҳз ба майдони `filters` мебандад
  // (`details.field === "filters"`), бинобар ин он дар назди худи блоки
  // филтрҳо нишон дода мешавад, на дар поёни форма.
  const filtersError = fieldErrors(create.error).filters;

  const addRow = useCallback(() => setRows((previous) => [...previous, makeRow()]), []);
  const removeRow = useCallback(
    (id: number) => setRows((previous) => previous.filter((row) => row.id !== id)),
    []
  );
  const patchRow = useCallback(
    (id: number, patch: Partial<Omit<FilterRow, "id">>) =>
      setRows((previous) =>
        previous.map((row) => (row.id === id ? { ...row, ...patch } : row))
      ),
    []
  );

  if (targets.length === 0) {
    return (
      <CrmErrorState
        variant="forbidden"
        title={t("crm.permissions.deniedTitle")}
        message={t("crm.permissions.cannotExport")}
        hint={t("crm.permissions.contactAdmin")}
      />
    );
  }

  const showSensitiveNote = target === "contacts" || target === "leads";
  const showPrivateNote = target === "activities";

  return (
    // `aria-labelledby` ба форма НОМ медиҳад: дар ҳамин саҳифа ду блок бо
    // майдонҳои ҳамном ҳастанд (форма ва филтрҳои таърих), ва бе ном screen
    // reader ҳам онҳоро аз ҳам ҷудо карда наметавонист.
    <CrmForm
      className="stack"
      style={{ ...panelStyle, gap: 16 }}
      aria-labelledby={titleId}
      onSubmit={(event) => {
        event.preventDefault();
        void create.mutate(target, format, rowsToFilters(rows));
      }}
    >
      <h2 id={titleId} style={{ margin: 0, fontSize: 16 }}>
        {t("crm.imports.export.title")}
      </h2>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t("crm.imports.export.subtitle")}
      </p>

      <label className="stack" style={{ gap: 4, fontSize: 13 }}>
        <span style={{ fontWeight: 600 }}>
          {t("crm.imports.export.target")} <span aria-hidden="true">*</span>
        </span>
        <select
          data-testid="crm-export-target"
          value={target}
          disabled={create.loading}
          onChange={(event) => {
            const value = event.target.value;
            // Рӯйхат танҳо аз домен-ҳои иҷозатдодашуда сохта шудааст.
            const found = targets.find((item) => item === value);
            if (found !== undefined) setTarget(found);
          }}
        >
          {targets.map((option) => (
            <option key={option} value={option}>
              {t(`crm.imports.export.target.${option}`)}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="stack" style={{ gap: 8, border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 600, padding: 0, fontSize: 13 }}>
          {t("crm.imports.export.format")}
        </legend>
        {CRM_EXPORT_FORMATS.map((option) => (
          <label key={option} className="row" style={{ gap: 8, fontSize: 14 }}>
            <input
              type="radio"
              name="crm-export-format"
              data-testid={`crm-export-format-${option}`}
              value={option}
              checked={format === option}
              disabled={create.loading}
              onChange={() => setFormat(option)}
              style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
            />
            <span>{t(`crm.imports.export.format.${option}`)}</span>
          </label>
        ))}
      </fieldset>

      <section className="stack" style={{ gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 14 }}>{t("crm.imports.export.filters")}</h3>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.imports.export.filtersHint")}
        </p>
        {Object.keys(seededFilters).length > 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("crm.imports.export.fromCurrentView")}
          </p>
        ) : null}

        {rows.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("crm.imports.export.noFilters")}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {rows.map((row) => (
              <li key={row.id} className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <label className="stack" style={{ gap: 2, fontSize: 12, flex: "1 1 160px" }}>
                  <span>{t("crm.imports.export.filterKey")}</span>
                  <input
                    type="text"
                    value={row.key}
                    disabled={create.loading}
                    onChange={(event) => patchRow(row.id, { key: event.target.value })}
                  />
                </label>
                <label className="stack" style={{ gap: 2, fontSize: 12, flex: "1 1 160px" }}>
                  <span>{t("crm.imports.export.filterValue")}</span>
                  <input
                    type="text"
                    value={row.value}
                    disabled={create.loading}
                    onChange={(event) => patchRow(row.id, { value: event.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="crm-focusable"
                  disabled={create.loading}
                  onClick={() => removeRow(row.id)}
                  style={{ alignSelf: "flex-end" }}
                >
                  {t("crm.imports.export.removeFilter")}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div>
          <button
            type="button"
            className="crm-focusable"
            disabled={create.loading}
            onClick={addRow}
          >
            {t("crm.imports.export.addFilter")}
          </button>
        </div>

        {filtersError === undefined ? null : (
          <p role="alert" className="error" style={{ margin: 0, fontSize: 13 }}>
            {filtersError}
          </p>
        )}
        {allowedFilters.length === 0 ? null : (
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("crm.imports.export.allowedFilters")}: {allowedFilters.join(", ")}
          </p>
        )}
      </section>

      <section className="stack" style={{ gap: 4 }}>
        <h3 style={{ margin: 0, fontSize: 14 }}>{t("crm.imports.export.columns")}</h3>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.imports.export.columnsHint")}
        </p>
        {showSensitiveNote && !hasPermission(CRM_EXPORT_SENSITIVE_PERMISSION) ? (
          <p style={{ margin: 0, fontSize: 12, color: crmColors.danger }}>
            {t("crm.imports.export.sensitiveHidden")}
          </p>
        ) : null}
        {showPrivateNote && !hasPermission(CRM_EXPORT_PRIVATE_PERMISSION) ? (
          <p style={{ margin: 0, fontSize: 12, color: crmColors.danger }}>
            {t("crm.imports.export.privateHidden")}
          </p>
        ) : null}
      </section>

      {create.error === null || filtersError !== undefined ? null : (
        <p role="alert" className="error" style={{ margin: 0 }}>
          {message(create.error)}
        </p>
      )}

      <div>
        <button
          type="submit"
          className="crm-focusable"
          data-testid="crm-action-create-export"
          disabled={create.loading}
          style={{
            background: crmColors.accent,
            borderColor: crmColors.accent,
            color: "#fff",
            fontWeight: 600,
          }}
        >
          {create.loading ? t("crm.imports.export.creating") : t("crm.imports.export.create")}
        </button>
      </div>
    </CrmForm>
  );
}

export default CrmExportForm;
