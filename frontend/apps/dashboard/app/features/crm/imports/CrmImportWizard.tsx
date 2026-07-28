"use client";

// Ҷодугари воридоти CRM: навъ -> файл -> пешнамоиш -> харита -> стратегия ->
// тасдиқ -> пешрафт -> натиҷа.
//
// *** ҚАДАМ АЗ ҲОЛАТИ JOB ҲИСОБ МЕШАВАД, НА АЗ ҲОЛАТИ МАҲАЛЛӢ ***
// Ҳисобкунаки маҳаллии «қадами ҷорӣ» зуд аз воқеият ҷудо мешавад: корбар
// саҳифаро нав мекунад, job-и кӯҳнаро мекушояд, ё worker дар лаҳзаи дигар
// тамом мекунад. Сарчашмаи ягона `job.status` аст — ҳамон майдоне, ки сервер
// медиҳад.
//
// *** ЧАРО POLLING ***
// Барои воридот backend ҳеҷ канали realtime эълон накардааст (`useCrmRealtime`
// префикси доменӣ мехоҳад, ва дар `apps/crm` барои `crm_import` чунин рӯйдод
// нест). Polling-и 2-сония танҳо ҳангоми `processing` кор мекунад ва бо
// хотимаи job худаш меистад — трафики доимӣ намедиҳад.
//
// *** ҲИМОЯ АЗ ТАСДИҚИ ДУКАРАТА ***
// Се қабат: `useCrmMutation` қулфи фаврии `ref` дорад, тугма ҳангоми иҷро
// баста мешавад, ва худи сервер гузаришро танҳо аз `ready` иҷозат медиҳад
// (409 `import_not_ready` барои дуюмаш).

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  CRM_IMPORT_DUPLICATE_STRATEGIES,
  CRM_IMPORT_TARGETS,
  type CrmImportDuplicateStrategy,
  type CrmImportJob,
  type CrmImportTarget,
  type UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmConfirmDialog,
  CrmErrorState,
  CrmForm,
  CrmLoadingState,
  crmColors,
  panelStyle,
  srOnly,
  useCrmError,
  useCrmMutation,
} from "../shared";
import { openCrmDownloadUrl } from "../attachments";
import {
  SKIP_FIELD,
  canCancelImport,
  duplicateFields,
  fieldsFor,
  formulaRiskColumns,
  hasIdentityColumn,
  initialMapping,
  isTerminalImport,
  mappedColumnCount,
  toMappingBody,
  type CrmMappingState,
} from "./mapping";

/**
 * Кодҳои иҷозат — нусхаи `services_imports.IMPORT_PERMISSIONS`.
 *
 * Ҳар ҳадаф иҷозати ХУДРО дорад: воридоти контакт ва воридоти lead ду хатари
 * гуногунанд. Санҷиши ҳақиқӣ дар сервер аст.
 */
export const CRM_IMPORT_PERMISSIONS: Readonly<Record<CrmImportTarget, string>> = {
  contacts: "crm_contact.import",
  leads: "crm_lead.import",
};

/**
 * Extension-ҳои қабулшаванда — нусхаи санҷиши `create_import_job`.
 *
 * Ин танҳо ишораи браузер аст (`accept`): сервер ба ҳар ҳол ҳам extension, ҳам
 * MIME ва ҳам мазмунро месанҷад ва файли макродорро рад мекунад.
 */
const ACCEPTED_EXTENSIONS = ".csv,.xlsx";

/** Фосилаи пурсиши ҳолат ҳангоми коркард (мс). */
const POLL_INTERVAL_MS = 2000;

export interface CrmImportWizardProps {
  /** Job-и мавҷуда, ки корбар аз таърих кушод. */
  job: CrmImportJob | null;
  /** Ҳар тағйири job (аз ҷумла аз polling) ба волид мерасад. */
  onJobChange: (job: CrmImportJob | null) => void;
}

export function CrmImportWizard({ job, onJobChange }: CrmImportWizardProps) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const { message } = useCrmError();
  const fileInputId = useId();
  const strategyId = useId();

  const allowedTargets = useMemo(
    () => CRM_IMPORT_TARGETS.filter((target) => hasPermission(CRM_IMPORT_PERMISSIONS[target])),
    [hasPermission]
  );

  const [target, setTarget] = useState<CrmImportTarget>(allowedTargets[0] ?? "contacts");
  const [file, setFile] = useState<File | null>(null);
  const [mapping, setMapping] = useState<CrmMappingState | null>(null);
  const [strategy, setStrategy] = useState<CrmImportDuplicateStrategy>("skip");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  // --- амалиётҳо -------------------------------------------------------------
  const preview = useCrmMutation((id: UUID) => client.crm.imports.preview(id), {
    onSuccess: (updated) => {
      onJobChange(updated);
      setMapping(initialMapping(updated));
    },
  });
  const runPreview = preview.mutate;

  const upload = useCrmMutation(
    (chosen: File, chosenTarget: CrmImportTarget) =>
      client.crm.imports.create(chosen, chosenTarget),
    {
      onSuccess: (created) => {
        onJobChange(created);
        // Пешнамоиш идемпотент аст ва фавран баъди боркунӣ маъно дорад —
        // корбар набояд барои дидани сатрҳои худ тугмаи иловагӣ пахш кунад.
        void runPreview(created.id);
      },
    }
  );

  const confirmImport = useCrmMutation(
    (id: UUID, state: CrmMappingState, chosenStrategy: CrmImportDuplicateStrategy) =>
      client.crm.imports.confirm(id, {
        column_mapping: toMappingBody(state),
        duplicate_strategy: chosenStrategy,
      }),
    {
      onSuccess: (updated) => {
        onJobChange(updated);
        setConfirmOpen(false);
      },
    }
  );

  const cancelImport = useCrmMutation(
    (id: UUID, reason: string) => client.crm.imports.cancel(id, { reason }),
    {
      onSuccess: (updated) => {
        onJobChange(updated);
        setCancelOpen(false);
        setCancelReason("");
      },
    }
  );

  const errorsDownload = useCrmMutation((id: UUID) => client.crm.imports.errorsUrl(id), {
    onSuccess: (result) => openCrmDownloadUrl(result.url),
  });

  // --- polling ---------------------------------------------------------------
  const jobId = job?.id ?? null;
  const processing = job?.status === "processing";
  const inFlight = useRef(false);

  useEffect(() => {
    if (jobId === null || !processing) return;
    let alive = true;

    const tick = (): void => {
      // Дархости пешина ҳанӯз дар парвоз аст — навбати нав навбат намесозад.
      if (inFlight.current) return;
      inFlight.current = true;
      client.crm.imports.get(jobId).then(
        (fresh) => {
          inFlight.current = false;
          if (alive) onJobChange(fresh);
        },
        () => {
          // Хатои шабакаи муваққатӣ набояд ҷодугарро бишканад — навбати
          // навбатӣ худаш такрор мекунад.
          inFlight.current = false;
        }
      );
    };

    const timer = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [client, jobId, onJobChange, processing]);

  // --- ҳолати ҳосилшуда ------------------------------------------------------
  // `?? []` дар ҳар render массиви НАВ месозад, бинобар ин `useMemo`-и поён
  // ҳеҷ гоҳ кэш намекард ва таҳлили сутунҳои хатарнок дар ҳар render аз нав
  // ҳисоб мешуд. Ҳоло вобастагӣ худи ҷавоб аст, ки танҳо ҳангоми боркунии
  // нав иваз мешавад.
  const previewRows = useMemo(() => job?.preview.rows ?? [], [job]);
  const headers = job?.preview.headers ?? [];
  const riskyColumns = useMemo(() => formulaRiskColumns(previewRows), [previewRows]);
  const duplicated = useMemo(
    () => (mapping === null ? [] : duplicateFields(mapping.columns)),
    [mapping]
  );
  const identityOk = mapping !== null && job !== null && hasIdentityColumn(mapping.columns, job.target);
  const mappingDirty = useMemo(() => {
    if (job === null || mapping === null) return false;
    return JSON.stringify(mapping) !== JSON.stringify(initialMapping(job));
  }, [job, mapping]);

  const setColumn = useCallback((header: string, field: string) => {
    setMapping((previous) =>
      previous === null ? previous : { ...previous, columns: { ...previous.columns, [header]: field } }
    );
  }, []);

  const toggleOverwrite = useCallback((field: string, on: boolean) => {
    setMapping((previous) => {
      if (previous === null) return previous;
      const next = previous.overwrite.filter((item) => item !== field);
      return { ...previous, overwrite: on ? [...next, field] : next };
    });
  }, []);

  const reset = useCallback(() => {
    onJobChange(null);
    setFile(null);
    setMapping(null);
    setStrategy("skip");
    setDiscardOpen(false);
    upload.reset();
    preview.reset();
    confirmImport.reset();
    cancelImport.reset();
  }, [cancelImport, confirmImport, onJobChange, preview, upload]);

  // Job-и аз таърих кушодашуда ҳам харитаи худро мехоҳад.
  const loadedJobId = useRef<string | null>(null);
  useEffect(() => {
    if (job === null) {
      loadedJobId.current = null;
      return;
    }
    if (loadedJobId.current === job.id) return;
    loadedJobId.current = job.id;
    setMapping(initialMapping(job));
    setStrategy(job.duplicate_strategy);
  }, [job]);

  if (allowedTargets.length === 0) {
    return (
      <CrmErrorState
        variant="forbidden"
        title={t("crm.permissions.deniedTitle")}
        message={t("crm.permissions.cannotImport")}
        hint={t("crm.permissions.contactAdmin")}
      />
    );
  }

  const currentStepKey = stepKeyFor(job);

  return (
    <section className="stack" style={{ ...panelStyle, gap: 20 }}>
      <CrmImportSteps current={currentStepKey} />

      {/* --- қадами 1: навъ ва файл --- */}
      {job === null ? (
        <CrmForm
          className="stack"
          style={{ gap: 16 }}
          onSubmit={(event) => {
            event.preventDefault();
            if (file !== null) void upload.mutate(file, target);
          }}
        >
          {/*
            Навъи воридот радиогурӯҳ аст, на `<select>`: вариантҳо кам ва
            ҳамеша намоён мемонанд. Локатори қарордод (`crm-import-target`) ба
            худи ГУРӮҲ мебандад, ва ҳар вариант коди худро дорад
            (`crm-import-target-contacts`) — маҳз ҳамон коде, ки ба сервер
            меравад.
          */}
          <fieldset
            className="stack"
            data-testid="crm-import-target"
            style={{ gap: 8, border: 0, padding: 0, margin: 0 }}
          >
            <legend style={{ fontWeight: 600, padding: 0 }}>{t("crm.imports.target")}</legend>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              {t("crm.imports.targetHint")}
            </p>
            {allowedTargets.map((option) => (
              <label key={option} className="row" style={{ gap: 8, fontSize: 14 }}>
                <input
                  type="radio"
                  name="crm-import-target"
                  data-testid={`crm-import-target-${option}`}
                  value={option}
                  checked={target === option}
                  onChange={() => setTarget(option)}
                  style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
                />
                <span>{t(`crm.imports.target.${option}`)}</span>
              </label>
            ))}
          </fieldset>

          {/*
            Тавзеҳот бо `aria-describedby` мебанданд, на дар дохили `<label>`:
            матни дохили label ба НОМИ дастраси майдон меафтад, ва он гоҳ screen
            reader ба ҷои «Файли манбаъ» тамоми абзацро мехонд.
          */}
          <div className="stack" style={{ gap: 4 }}>
            <label htmlFor={fileInputId} style={{ fontWeight: 600, fontSize: 14 }}>
              {t("crm.imports.file")} <span aria-hidden="true">*</span>
              <span style={{ ...srOnly }}>{t("crm.common.required")}</span>
            </label>
            <span id={`${fileInputId}-hint`} className="muted" style={{ fontSize: 13 }}>
              {t("crm.imports.fileHint")}
            </span>
            <input
              id={fileInputId}
              data-testid="crm-import-file"
              type="file"
              // `required`-и HTML ин ҷо ҷой надорад: тугмаи фиристодан то
              // интихоби файл АЛЛАКАЙ баста аст, ва валидатсияи браузер танҳо
              // паёми системавии тарҷуманашударо илова мекард. Ҳатмӣ будан бо
              // `aria-required` ва нишони «*» эълон мешавад.
              aria-required="true"
              accept={ACCEPTED_EXTENSIONS}
              disabled={upload.loading}
              aria-describedby={`${fileInputId}-hint ${fileInputId}-macro`}
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <span id={`${fileInputId}-macro`} className="muted" style={{ fontSize: 12 }}>
              {t("crm.imports.macroNotAllowed")}
            </span>
          </div>

          {upload.error === null ? null : (
            <p role="alert" className="error" style={{ margin: 0 }}>
              {message(upload.error)}
            </p>
          )}

          <div className="row" style={{ gap: 8 }}>
            <button
              type="submit"
              className="crm-focusable"
              data-testid="crm-action-upload-import"
              disabled={file === null || upload.loading}
              style={{
                background: crmColors.accent,
                borderColor: crmColors.accent,
                color: "#fff",
                fontWeight: 600,
              }}
            >
              {upload.loading ? t("crm.imports.uploading") : t("crm.imports.uploadFile")}
            </button>
            {file === null ? (
              <span className="muted" style={{ fontSize: 13 }}>
                {t("crm.imports.fileRequired")}
              </span>
            ) : null}
          </div>
        </CrmForm>
      ) : null}

      {/* --- пешнамоиш ва харита --- */}
      {job !== null && !isTerminalImport(job.status) && job.status !== "processing" ? (
        <div className="stack" style={{ gap: 20 }}>
          <header className="row" style={{ gap: 12, justifyContent: "space-between", flexWrap: "wrap" }}>
            <span className="stack" style={{ gap: 2 }}>
              <strong>{job.original_filename}</strong>
              <span className="muted" style={{ fontSize: 13 }}>
                {t("crm.imports.totalRows")}: {job.total_rows}
              </span>
            </span>
            <span className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="crm-focusable"
                disabled={preview.loading}
                onClick={() => void runPreview(job.id)}
              >
                {t("crm.common.refresh")}
              </button>
              <button
                type="button"
                className="crm-focusable"
                onClick={() => (mappingDirty ? setDiscardOpen(true) : reset())}
              >
                {t("crm.imports.startOver")}
              </button>
            </span>
          </header>

          {preview.loading ? <CrmLoadingState variant="panel" rows={3} /> : null}
          {preview.error === null ? null : (
            <CrmErrorState message={message(preview.error)} onRetry={() => void runPreview(job.id)} />
          )}

          {headers.length === 0 && !preview.loading ? (
            <p className="muted" style={{ margin: 0 }}>
              {t("crm.imports.previewMissing")}
            </p>
          ) : null}

          {riskyColumns.length > 0 ? (
            <div
              role="note"
              className="stack"
              style={{
                gap: 4,
                border: `1px solid ${crmColors.borderStrong}`,
                borderRadius: 10,
                background: "#fef3c7",
                padding: 12,
              }}
            >
              <strong style={{ fontSize: 13 }}>{t("crm.imports.formulaWarning")}</strong>
              <span style={{ fontSize: 13 }}>{t("crm.imports.formulaWarningHint")}</span>
              <span style={{ fontSize: 13 }}>{riskyColumns.join(", ")}</span>
            </div>
          ) : null}

          {headers.length > 0 ? (
            <section className="stack" style={{ gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>{t("crm.imports.preview")}</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {t("crm.imports.previewHint")}
              </p>
              <div className="crm-table-wrap">
                <table className="crm-table">
                  <caption style={srOnly}>{t("crm.imports.preview")}</caption>
                  <thead>
                    <tr>
                      {headers.map((header) => (
                        <th key={header} scope="col" style={cellStyle}>
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, index) => (
                      // Сатрҳои пешнамоиш ID надоранд ва тартибашон устувор аст —
                      // индекс ин ҷо калиди дурусти React мебошад.
                      <tr key={index}>
                        {headers.map((header) => (
                          <td key={header} style={cellStyle}>
                            {row[header] ?? ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {mapping !== null && headers.length > 0 ? (
            <section className="stack" style={{ gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>{t("crm.imports.mapping")}</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {t("crm.imports.mappingHint")}
              </p>

              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
                {headers.map((header) => {
                  const field = mapping.columns[header] ?? SKIP_FIELD;
                  const isDuplicate = field !== SKIP_FIELD && duplicated.includes(field);
                  const selectId = `crm-map-${header}`;
                  return (
                    <li key={header} className="stack" style={{ gap: 4 }}>
                      <label htmlFor={selectId} style={{ fontSize: 13, fontWeight: 600 }}>
                        {header}
                      </label>
                      <select
                        id={selectId}
                        value={field}
                        aria-invalid={isDuplicate ? true : undefined}
                        aria-describedby={isDuplicate ? `${selectId}-error` : undefined}
                        onChange={(event) => setColumn(header, event.target.value)}
                      >
                        <option value={SKIP_FIELD}>{t("crm.imports.fieldSkip")}</option>
                        {fieldsFor(job.target).map((name) => (
                          <option key={name} value={name}>
                            {t(`crm.imports.field.${name}`)}
                          </option>
                        ))}
                      </select>
                      {isDuplicate ? (
                        <span id={`${selectId}-error`} className="error" style={{ fontSize: 12 }}>
                          {t("crm.imports.duplicateField")}
                        </span>
                      ) : null}
                      {field !== SKIP_FIELD && strategy === "update_existing" ? (
                        <label className="row" style={{ gap: 8, fontSize: 12 }}>
                          <input
                            type="checkbox"
                            checked={mapping.overwrite.includes(field)}
                            onChange={(event) => toggleOverwrite(field, event.target.checked)}
                            style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
                          />
                          <span>{t("crm.imports.overwrite")}</span>
                        </label>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {t("crm.imports.mappedColumns")}: {mappedColumnCount(mapping.columns)}
              </p>
              {identityOk ? null : (
                <p role="alert" className="error" style={{ margin: 0 }}>
                  {t("crm.imports.identityRequired")} {t("crm.imports.identityRequiredHint")}
                </p>
              )}
            </section>
          ) : null}

          <CrmImportDuplicates job={job} />

          <section className="stack" style={{ gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>{t("crm.imports.strategy")}</h3>
            {/*
              Тавзеҳ БЕРУН аз `<label>` мемонад ва бо `aria-describedby` баста
              мешавад: матни дохили label ба НОМИ дастраси тугма меафтад, ва он
              гоҳ ҷои «Навсозии мавҷуда» тамоми абзац хонда мешуд.
            */}
            {CRM_IMPORT_DUPLICATE_STRATEGIES.map((option) => (
              <div key={option} className="stack" style={{ gap: 2 }}>
                <span className="row" style={{ gap: 8, fontSize: 14 }}>
                  <input
                    id={`${strategyId}-${option}`}
                    type="radio"
                    name="crm-import-strategy"
                    value={option}
                    checked={strategy === option}
                    aria-describedby={`${strategyId}-${option}-hint`}
                    onChange={() => setStrategy(option)}
                    style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
                  />
                  <label htmlFor={`${strategyId}-${option}`}>
                    {t(`crm.imports.strategy.${option}`)}
                  </label>
                </span>
                <span
                  id={`${strategyId}-${option}-hint`}
                  className="muted"
                  style={{ fontSize: 12, paddingLeft: 24 }}
                >
                  {t(`crm.imports.strategy.${option}Hint`)}
                </span>
              </div>
            ))}
          </section>

          {confirmImport.error === null ? null : (
            <p role="alert" className="error" style={{ margin: 0 }}>
              {message(confirmImport.error)}
            </p>
          )}

          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="crm-focusable"
              data-testid="crm-action-confirm-import"
              disabled={
                mapping === null ||
                !identityOk ||
                duplicated.length > 0 ||
                confirmImport.loading ||
                job.status !== "ready"
              }
              onClick={() => setConfirmOpen(true)}
              style={{
                background: crmColors.accent,
                borderColor: crmColors.accent,
                color: "#fff",
                fontWeight: 600,
              }}
            >
              {confirmImport.loading ? t("crm.imports.confirming") : t("crm.imports.confirm")}
            </button>
            {canCancelImport(job.status) ? (
              <button
                type="button"
                className="crm-focusable"
                data-testid="crm-action-cancel-import"
                disabled={cancelImport.loading}
                onClick={() => setCancelOpen(true)}
              >
                {t("crm.imports.cancelJob")}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* --- пешрафт --- */}
      {job !== null && job.status === "processing" ? (
        <section className="stack" style={{ gap: 8 }} aria-live="polite">
          <h3 style={{ margin: 0, fontSize: 15 }}>{t("crm.imports.progress")}</h3>
          <progress max={100} value={job.progress} style={{ width: "100%" }} />
          <p style={{ margin: 0, fontSize: 13 }}>
            {t("crm.imports.processedRows")}: {job.processed_rows} / {job.total_rows}
          </p>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("crm.imports.autoRefresh")}
          </p>
        </section>
      ) : null}

      {/* --- натиҷа --- */}
      {job !== null && isTerminalImport(job.status) ? (
        <section className="stack" style={{ gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>{t("crm.imports.result")}</h3>
          <p style={{ margin: 0, fontSize: 14 }}>
            {t("crm.imports.status")}: {t(`crm.imports.status.${job.status}`)}
          </p>
          <dl
            style={{
              margin: 0,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
              gap: 12,
            }}
          >
            <CrmImportCounter label={t("crm.imports.createdRows")} value={job.created} />
            <CrmImportCounter label={t("crm.imports.updatedRows")} value={job.updated} />
            <CrmImportCounter label={t("crm.imports.skippedRows")} value={job.skipped} />
            <CrmImportCounter label={t("crm.imports.failedRows")} value={job.failed} />
          </dl>

          {job.error_note === "" ? null : (
            <p role="alert" className="error" style={{ margin: 0 }}>
              {t("crm.imports.errorNote")}: {job.error_note}
            </p>
          )}

          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {job.errors_file === null ? (
              <span className="muted" style={{ fontSize: 13 }}>
                {t("crm.imports.noErrorsFile")}
              </span>
            ) : (
              <button
                type="button"
                className="crm-focusable"
                disabled={errorsDownload.loading}
                onClick={() => void errorsDownload.mutate(job.id)}
              >
                {t("crm.imports.downloadErrors")}
              </button>
            )}
            <button type="button" className="crm-focusable" onClick={reset}>
              {t("crm.imports.newJob")}
            </button>
          </div>

          {errorsDownload.error === null ? null : (
            <p role="alert" className="error" style={{ margin: 0 }}>
              {message(errorsDownload.error)}
            </p>
          )}
        </section>
      ) : null}

      {/* --- диалогҳо --- */}
      <CrmConfirmDialog
        open={confirmOpen}
        title={t("crm.imports.confirmTitle")}
        message={t("crm.imports.confirmHint")}
        confirmLabel={t("crm.imports.confirm")}
        danger
        pending={confirmImport.loading}
        error={confirmImport.error === null ? null : message(confirmImport.error)}
        onConfirm={() => {
          if (job !== null && mapping !== null) void confirmImport.mutate(job.id, mapping, strategy);
        }}
        onCancel={() => {
          confirmImport.reset();
          setConfirmOpen(false);
        }}
      />

      <CrmConfirmDialog
        open={cancelOpen}
        title={t("crm.imports.cancelJobTitle")}
        message={t("crm.imports.cancelJobHint")}
        confirmLabel={t("crm.imports.cancelJob")}
        danger
        pending={cancelImport.loading}
        error={cancelImport.error === null ? null : message(cancelImport.error)}
        onConfirm={() => {
          if (job !== null) void cancelImport.mutate(job.id, cancelReason);
        }}
        onCancel={() => {
          cancelImport.reset();
          setCancelOpen(false);
        }}
      >
        <label className="stack" style={{ gap: 4, fontSize: 13 }}>
          <span>{t("crm.common.reason")}</span>
          <input
            type="text"
            maxLength={255}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
          />
        </label>
      </CrmConfirmDialog>

      <CrmConfirmDialog
        open={discardOpen}
        title={t("crm.common.unsavedChangesTitle")}
        message={t("crm.common.confirmDiscard")}
        confirmLabel={t("crm.common.leaveWithoutSaving")}
        cancelLabel={t("crm.common.stayOnPage")}
        danger
        onConfirm={reset}
        onCancel={() => setDiscardOpen(false)}
      />
    </section>
  );
}

// --- ҷузъҳои хурд -------------------------------------------------------------

const cellStyle = {
  borderBottom: `1px solid ${crmColors.border}`,
  padding: "6px 10px",
  fontSize: 13,
  textAlign: "start" as const,
};

/**
 * Калиди қадами ҷорӣ аз рӯи ҳолати job.
 *
 * Функсия СОФ аст, то нишондиҳандаи қадамҳо бе render санҷида шавад.
 */
export function stepKeyFor(job: CrmImportJob | null): string {
  if (job === null) return "file";
  if (job.status === "processing") return "confirm";
  if (isTerminalImport(job.status)) return "result";
  // Файл бор шуд, вале `preview` ҳанӯз ҷавоб надодааст.
  if ((job.preview.headers ?? []).length === 0) return "preview";
  return "mapping";
}

const STEP_KEYS: readonly string[] = ["file", "preview", "mapping", "confirm", "result"];

/** Нишондиҳандаи қадамҳо — `aria-current` қадами ҷориро эълон мекунад. */
function CrmImportSteps({ current }: { current: string }) {
  const { t } = useLocale();
  const activeIndex = Math.max(0, STEP_KEYS.indexOf(current));
  return (
    <nav aria-label={t("crm.imports.steps")}>
      <ol
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        {STEP_KEYS.map((key, index) => {
          const done = index < activeIndex;
          const active = index === activeIndex;
          return (
            <li
              key={key}
              aria-current={active ? "step" : undefined}
              style={{
                fontSize: 13,
                fontWeight: active ? 700 : 400,
                color: done ? crmColors.textMuted : crmColors.text,
              }}
            >
              {t(`crm.imports.step.${key}`)}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Як ҳисобкунаки натиҷа. */
function CrmImportCounter({ label, value }: { label: string; value: number }) {
  return (
    <div className="stack" style={{ gap: 2 }}>
      <dt className="muted" style={{ fontSize: 12 }}>
        {label}
      </dt>
      <dd style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{value}</dd>
    </div>
  );
}

/** Хулосаи таҳлили дубликат. */
function CrmImportDuplicates({ job }: { job: CrmImportJob }) {
  const { t } = useLocale();
  const analysis = job.preview.duplicates;
  if (analysis === undefined) return null;

  if (!analysis.analyzed) {
    return (
      <section className="stack" style={{ gap: 4 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>{t("crm.imports.duplicates")}</h3>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("crm.imports.duplicatesNotAnalyzed")}
        </p>
      </section>
    );
  }

  const samples = analysis.samples ?? [];
  return (
    <section className="stack" style={{ gap: 6 }}>
      <h3 style={{ margin: 0, fontSize: 15 }}>{t("crm.imports.duplicates")}</h3>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t("crm.imports.duplicatesHint")}
      </p>
      <p style={{ margin: 0, fontSize: 14 }}>
        {t("crm.imports.existingMatches")}: {analysis.existing_matches ?? 0}
      </p>
      <p style={{ margin: 0, fontSize: 14 }}>
        {t("crm.imports.inFileDuplicates")}: {analysis.in_file_duplicates ?? 0}
      </p>
      {samples.length === 0 ? null : (
        <div className="stack" style={{ gap: 2 }}>
          <strong style={{ fontSize: 13 }}>{t("crm.imports.duplicateSamples")}</strong>
          <ul style={{ margin: 0, paddingInlineStart: 20 }}>
            {samples.map((sample) => (
              <li key={`${sample.row}-${sample.contact_id}`} style={{ fontSize: 13 }}>
                {t("crm.imports.duplicateRow")} {sample.row}: {sample.display_name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export default CrmImportWizard;
