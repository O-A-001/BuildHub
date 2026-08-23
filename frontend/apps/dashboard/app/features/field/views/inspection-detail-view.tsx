"use client";

// Экрани як санҷиш — `/field/inspections/[id]`.
//
// =============================================================================
// *** БАНДИ КРИТИКӢ — ДАРВОЗА ПЕШАКӢ, НА ПАС АЗ ХАТО ***
// =============================================================================
//
// Қоидаи backend (`services_inspection.derive_outcome`) содда ва бебозгашт аст:
// банди критикии афтода санҷишро танҳо `failed` мемонад. Агар клиент ба ҳар ҳол
// `passed` фиристад, сервер `InspectionCriticalFailure` бо
// `details.critical_items` ва `details.allowed_outcomes` бармегардонад.
//
// Роҳи «фиристем ва хаторо нишон диҳем» дар дафтар кор мекунад ва дар объект НЕ.
// Прораб бо як даст, дар нури офтоб, бо шабакаи заиф кор мекунад: ӯ бист банди
// checklist-ро пур мекунад, «Гузашт»-ро интихоб мекунад, даҳ сония интизор
// мешавад ва хатои сурхро мебинад. Ин на танҳо вақт, балки ЭЪТИМОД мебарад — ва
// дафъаи оянда ӯ бандҳои критикиро «то фиристодан» дигар мекунад.
//
// Аз ин рӯ дарвоза ПЕШАКӢ кор мекунад: ҳамин ки банди критикӣ «Афтод» гирад,
// натиҷаи «Гузашт» аз рӯйхат мебарояд ва сабаб бо номи ҲАМОН банд навишта
// мешавад.
//
// *** ЧАРО ИН ТАКРОРИ МАНТИҚИ BACKEND НЕСТ ***
// Ин ҳисоб аз маълумоти СЕРВЕР меояд: `is_critical` дар ҳар сатри `item_results`
// худи сервер аст (нусхаи шаблон дар лаҳзаи сохтани санҷиш). Мо қоидаро аз нав
// намесозем — мо ҷавоби корбарро бо парчами сервер муқоиса мекунем. Ва ҳатто
// агар ҳисоби мо хато бошад, сервер ҳамоно ҳокими охирин аст ва `details`-и он
// ҳамон ҷо намоён мешавад.
//
// =============================================================================
// *** ЧАРО АМАЛҲО АЗ `allowed_actions`-И СЕРВЕР МЕОЯНД ***
// =============================================================================
//
// Дар санҷиш ҳолати `in_progress` аз ДУ роҳи тамоман гуногун меояд:
// `scheduled → in_progress` ин `start`-и оддист, вале `passed → in_progress`
// `reopen`-и бо сабаб ва бо иҷозати `construction.approve` аст. Рӯйхати соддаи
// `allowed_transitions` (танҳо номи ҳолат) ин фарқро гум мекард ва UI ба прораб
// мегуфт, ки «оғоз» сабаб талаб мекунад.
//
// Backend маҳз барои ҳамин `allowed_actions`-ро илова кард — ҳамон қарордоди
// нуқс: `action`/`to_status`/`requires_reason`/`required_permission`. Экран онро
// танҳо RENDER мекунад.

import { useCallback, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { formatDateTime } from "@buildhub/i18n";
import {
  INSPECTION_ITEM_RESULTS,
  type DefectCreateBody,
  type DefectSeverity,
  type Inspection,
  type InspectionItemResultValue,
  type InspectionOutcome,
  type InspectionResultItemBody,
  type UUID,
} from "@buildhub/types";

import { IconDefect } from "@buildhub/ui";

import { useLocale } from "../../../locale";
import {
  FieldBadge,
  FieldErrorState,
  FieldLoadingState,
  FieldPageHeader,
  FieldPhotoPicker,
  fieldColors,
  useOnline,
  type FieldPhotoUploader,
} from "../shared";
import {
  FieldActionBar,
  FieldApiMissing,
  FieldConflictDialog,
  FieldDialog,
  FieldFormField,
  FieldSection,
  FieldStatusLine,
  FieldStatusBadge,
  fieldErrorDetailList,
  readFieldPresignedUpload,
  readFieldServerActions,
  resolveFieldInspectionsApi,
  useFieldErrorText,
  useFieldMutation,
  useFieldQuery,
  type FieldInspectionsApi,
  type FieldServerAction,
} from "./reporting-shared";

// =============================================================================
// Дарвозаи натиҷа
// =============================================================================

export interface InspectionOutcomeGate {
  /** Натиҷаҳое, ки БО ҶАВОБҲОИ ҶОРӢ имконпазиранд. */
  allowed: readonly InspectionOutcome[];
  /** Калиди бандҳои КРИТИКИИ афтода — матни огоҳӣ маҳз аз онҳо сохта мешавад. */
  criticalFailures: readonly string[];
  /** Бандҳое, ки ҳанӯз ҷавоб надоранд — сервер онҳоро рад мекунад. */
  unanswered: readonly string[];
}

export interface InspectionGateItem {
  item_key: string;
  is_critical: boolean;
}

/**
 * Ҳамон қоидаи `services_inspection.derive_outcome`, вале аз ҷавобҳои ЭКРАН.
 *
 * Парчами `is_critical` аз СЕРВЕР меояд (нусхаи шаблон дар сатри натиҷа) —
 * ин ҷо ҳеҷ рӯйхати бандҳои критикӣ сахткод намешавад.
 */
export function inspectionOutcomeGate(
  items: readonly InspectionGateItem[],
  answers: Readonly<Record<string, InspectionItemResultValue>>
): InspectionOutcomeGate {
  const unanswered: string[] = [];
  const failures: string[] = [];
  const criticalFailures: string[] = [];

  for (const item of items) {
    const answer = answers[item.item_key] ?? "not_checked";
    if (answer === "not_checked") unanswered.push(item.item_key);
    if (answer !== "fail") continue;
    failures.push(item.item_key);
    if (item.is_critical) criticalFailures.push(item.item_key);
  }

  if (criticalFailures.length > 0) {
    return { allowed: ["failed"], criticalFailures, unanswered };
  }
  if (failures.length > 0) {
    return { allowed: ["conditional", "failed"], criticalFailures, unanswered };
  }
  return { allowed: ["passed"], criticalFailures, unanswered };
}

// =============================================================================
// Экран
// =============================================================================

export interface FieldInspectionDetailViewProps {
  inspectionId: UUID;
}

export function FieldInspectionDetailView({ inspectionId }: FieldInspectionDetailViewProps) {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const online = useOnline();
  const errorText = useFieldErrorText();

  const api = useMemo(() => resolveFieldInspectionsApi(client), [client]);

  const query = useFieldQuery<Inspection>(
    api !== null ? () => api.inspections.get(inspectionId) : null,
    [api, inspectionId]
  );
  const inspection = query.data;

  // --- ҷавобҳои checklist ---
  const [answers, setAnswers] = useState<Record<string, InspectionItemResultValue>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<InspectionOutcome | "">("");
  const [conditionsDueAt, setConditionsDueAt] = useState("");
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Ҷавобҳо аз сервер ТАНҲО ҳангоми омадани сатри ДИГАР гузошта мешаванд —
  // такрори он навиштаи корбарро дар ҳар render мепӯшонд.
  const currentId = inspection?.id ?? null;
  if (currentId !== loadedId && inspection !== null && inspection !== undefined) {
    setLoadedId(currentId);
    const nextAnswers: Record<string, InspectionItemResultValue> = {};
    const nextComments: Record<string, string> = {};
    for (const row of inspection.item_results) {
      nextAnswers[row.item_key] = row.result;
      nextComments[row.item_key] = row.comment;
    }
    setAnswers(nextAnswers);
    setComments(nextComments);
    setOutcome("");
  }

  const gate = useMemo(
    () =>
      inspectionOutcomeGate(
        (inspection?.item_results ?? []).map((row) => ({
          item_key: row.item_key,
          is_critical: row.is_critical,
        })),
        answers
      ),
    [inspection, answers]
  );

  const results = useFieldMutation();
  const transition = useFieldMutation();
  const defect = useFieldMutation();

  // --- амалҳои сервер ---
  //
  // `submit-results` аз навор БАРОВАРДА мешавад: он ҷавобҳои ҳамаи бандҳоро
  // талаб мекунад ва ҷои он худи форма аст. `schedule` низ ин ҷо нест — он
  // санаи нақшавӣ мехоҳад ва кори диспетчер аст (`construction.assign`).
  const serverActions = readFieldServerActions(
    (inspection as unknown as { allowed_actions?: unknown } | null)?.allowed_actions
  );

  const barActions: readonly FieldServerAction[] = useMemo(
    () =>
      serverActions
        .filter((row) => row.action === "start" || row.action === "cancel" || row.action === "reopen")
        .map((row) => ({
          key: row.action,
          label:
            row.action === "start"
              ? t("field.inspection.start")
              : row.action === "cancel"
                ? t("field.inspection.status.cancelled")
                : t("field.dailyReport.action.reopened"),
          requiresReason: row.requires_reason,
          requiredPermission: row.required_permission,
          danger: row.action === "cancel",
        })),
    [serverActions, t]
  );

  const canSubmitResults = serverActions.some((row) => row.action === "submit-results");

  const onRunAction = useCallback(
    (action: FieldServerAction, reason: string) => {
      if (api === null || inspection === null || inspection === undefined) return;
      const version = inspection.row_version;
      void transition
        .run(async () => {
          switch (action.key) {
            case "start":
              return api.inspections.start(inspection.id, version);
            case "cancel":
              return api.inspections.cancel(
                inspection.id,
                { expected_version: version, reason },
                version
              );
            case "reopen":
              return api.inspections.reopen(
                inspection.id,
                { expected_version: version, reason },
                version
              );
            default:
              throw new Error(`unmapped inspection action: ${action.key}`);
          }
        })
        .then((ok) => {
          if (ok) {
            setLoadedId(null);
            query.reload();
          }
        });
    },
    [api, inspection, query, transition]
  );

  // --- сабти натиҷаҳо ---
  const onSubmitResults = useCallback(async () => {
    if (api === null || inspection === null || inspection === undefined) return;

    // Ҳарду дарвоза ПЕШ аз дархост: банди беҷавоб ва натиҷаи манъшуда.
    if (gate.unanswered.length > 0) {
      setFormError(t("field.inspection.notCheckedBlocked"));
      return;
    }
    const chosen: InspectionOutcome = outcome === "" ? gate.allowed[0] ?? "failed" : outcome;
    if (!gate.allowed.includes(chosen)) {
      setFormError(t("field.inspection.criticalBlocked"));
      return;
    }
    if (chosen === "conditional" && conditionsDueAt.trim() === "") {
      setFormError(t("field.inspection.conditionsDueRequired"));
      return;
    }
    setFormError(null);

    const items: InspectionResultItemBody[] = inspection.item_results.map((row) => ({
      item_key: row.item_key,
      result: answers[row.item_key] ?? row.result,
      comment: comments[row.item_key] ?? "",
    }));

    const ok = await results.run(() =>
      api.inspections.submitResults(
        inspection.id,
        {
          expected_version: inspection.row_version,
          items,
          outcome: chosen,
          ...(chosen === "conditional"
            ? { conditions_due_at: new Date(conditionsDueAt).toISOString() }
            : {}),
        },
        inspection.row_version
      )
    );
    if (ok) {
      setLoadedId(null);
      query.reload();
    }
  }, [api, answers, comments, conditionsDueAt, gate, inspection, outcome, query, results, t]);

  const onEvidenceUploaded = useCallback(() => {
    setLoadedId(null);
    query.reload();
  }, [query]);

  // --- нуқс аз санҷиш ---
  const [defectOpen, setDefectOpen] = useState(false);
  const [defectTitle, setDefectTitle] = useState("");
  const [defectLocation, setDefectLocation] = useState("");
  const [defectSeverity, setDefectSeverity] = useState<DefectSeverity>("medium");
  const [defectError, setDefectError] = useState<string | undefined>(undefined);

  const openDefect = useCallback(() => {
    setDefectTitle(inspection?.title ?? "");
    setDefectLocation(inspection?.location ?? "");
    setDefectSeverity("medium");
    setDefectError(undefined);
    setDefectOpen(true);
  }, [inspection]);

  const onCreateDefect = useCallback(() => {
    if (api === null || inspection === null || inspection === undefined) return;
    if (defectTitle.trim() === "") {
      setDefectError(t("field.defect.fieldTitle"));
      return;
    }
    if (defectLocation.trim() === "") {
      setDefectError(t("field.reporting.location"));
      return;
    }
    setDefectError(undefined);
    // `source_inspection` пайванди ВОҚЕИИ манбаъ аст: бе он нуқс дар ҳисоботи
    // сифат «аз ҳеҷ ҷо» пайдо мешуд ва касе намедонист, кадом санҷиш онро ёфт.
    const body: DefectCreateBody & { source_inspection: UUID } = {
      project: inspection.project,
      location: defectLocation.trim(),
      title: defectTitle.trim(),
      severity: defectSeverity,
      source_inspection: inspection.id,
    };
    void defect.run(() => api.defects.create(body)).then((ok) => {
      if (ok) setDefectOpen(false);
    });
  }, [api, defect, defectLocation, defectSeverity, defectTitle, inspection, t]);

  if (api === null) {
    return (
      <>
        <FieldPageHeader title={t("field.inspection.title")} />
        <FieldApiMissing />
      </>
    );
  }

  if (query.loading) {
    return (
      <>
        <FieldPageHeader title={t("field.inspection.title")} />
        <FieldLoadingState />
      </>
    );
  }

  if (query.error !== null || inspection === null || inspection === undefined) {
    return (
      <>
        <FieldPageHeader title={t("field.inspection.title")} />
        <FieldErrorState message={errorText(query.error)} onRetry={query.reload} />
      </>
    );
  }

  // Номи бандҳои критикии афтода — огоҳӣ бояд БАНДРО номбар кунад, вагарна
  // прораб бист банди checklist-ро аз нав мехонад.
  const criticalTitles = inspection.item_results
    .filter((row) => gate.criticalFailures.includes(row.item_key))
    .map((row) => (row.title === "" ? row.item_key : row.title));

  // Агар сервер ба ҳар ҳол рад карда бошад, `details.critical_items`-и он низ
  // намоён мешавад — ҳисоби мо ҳокими охирин нест.
  const serverCritical = fieldErrorDetailList(results.error, "critical_items");

  return (
    <>
      <FieldPageHeader
        title={inspection.title}
        action={<FieldStatusBadge code={inspection.status} namespace="field.inspection.status" />}
      />

      <FieldSection title={t("field.reporting.status")}>
        <p style={{ margin: "0 0 6px", fontSize: 13, color: fieldColors.textMuted }}>
          {t(`field.inspection.type.${inspection.inspection_type}`)}
        </p>
        <p style={{ margin: 0, fontSize: 13, color: fieldColors.textMuted }}>
          {t("field.inspection.scheduledAt")}:{" "}
          {inspection.scheduled_at === null ? (
            t("field.inspection.notScheduled")
          ) : (
            <time dateTime={inspection.scheduled_at}>
              {formatDateTime(locale, inspection.scheduled_at)}
            </time>
          )}
        </p>
      </FieldSection>

      {/* --- checklist --- */}
      <FieldSection title={t("field.inspection.items")}>
        {inspection.item_results.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: fieldColors.textMuted }}>
            {t("field.common.empty")}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 16 }}>
            {inspection.item_results.map((row) => {
              const answer = answers[row.item_key] ?? row.result;
              const failedCritical = row.is_critical && answer === "fail";
              return (
                <li
                  key={row.item_key}
                  data-critical={row.is_critical ? "true" : "false"}
                  className="bhfl-divider"
                >
                  <p
                    style={{
                      margin: "0 0 10px",
                      display: "flex",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 8,
                      fontSize: 15,
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      {row.title === "" ? row.item_key : row.title}
                    </span>
                    {/* §28: «критикӣ» матн дорад, на танҳо ранг. */}
                    {row.is_critical ? (
                      <FieldBadge tone="danger" label={t("field.inspection.critical")} withDot={false} />
                    ) : null}
                  </p>

                  <FieldFormField
                    label={t("field.inspection.result")}
                    htmlFor={`bhfl-ins-result-${row.item_key}`}
                  >
                    {() => (
                      <select
                        id={`bhfl-ins-result-${row.item_key}`}
                        className="bhfl-input"
                        value={answer}
                        disabled={!canSubmitResults}
                        onChange={(event) =>
                          setAnswers((previous) => ({
                            ...previous,
                            [row.item_key]: event.target.value as InspectionItemResultValue,
                          }))
                        }
                      >
                        {INSPECTION_ITEM_RESULTS.map((code) => (
                          <option key={code} value={code}>
                            {t(`field.inspection.result.${code}`)}
                          </option>
                        ))}
                      </select>
                    )}
                  </FieldFormField>

                  <FieldFormField
                    label={t("field.inspection.comment")}
                    htmlFor={`bhfl-ins-comment-${row.item_key}`}
                  >
                    {() => (
                      <textarea
                        id={`bhfl-ins-comment-${row.item_key}`}
                        className="bhfl-input"
                        rows={2}
                        value={comments[row.item_key] ?? ""}
                        disabled={!canSubmitResults}
                        onChange={(event) =>
                          setComments((previous) => ({
                            ...previous,
                            [row.item_key]: event.target.value,
                          }))
                        }
                      />
                    )}
                  </FieldFormField>

                  {failedCritical ? (
                    <FieldStatusLine kind="error">{t("field.inspection.criticalBlocked")}</FieldStatusLine>
                  ) : null}

                  {/*
                    Далел ТАНҲО барои бандҳое, ки худи сервер онро талаб
                    мекунад (`requires_evidence`-и нусхаи шаблон). Панели акс
                    барои ҳар бисту як банд экрани телефонро ба рӯйхати
                    тугмаҳо табдил медод — акси умумии санҷиш дар охири саҳифа
                    ҷои худро дорад.
                  */}
                  {row.requires_evidence ? (
                    <InspectionEvidencePicker
                      api={api}
                      inspectionId={inspection.id}
                      inspectionVersion={inspection.row_version}
                      itemKey={row.item_key}
                      online={online}
                      onUploaded={onEvidenceUploaded}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </FieldSection>

      {/* --- натиҷаи умумӣ --- */}
      {canSubmitResults ? (
        <FieldSection title={t("field.inspection.outcome")}>
          {/*
            Огоҳии ПЕШАКӢ: он пеш аз ҳар дархост намоён аст ва номи ҳамон
            бандеро мегӯяд, ки роҳро мебандад.
          */}
          {criticalTitles.length > 0 ? (
            <div
              role="alert"
              data-testid="field-inspection-critical"
              style={{
                marginBottom: 12,
                padding: "10px 12px",
                borderRadius: 6,
                background: fieldColors.dangerSoft,
                borderLeft: `3px solid ${fieldColors.danger}`,
              }}
            >
              <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: fieldColors.danger }}>
                {t("field.inspection.criticalBlocked")}
              </p>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: fieldColors.textMuted }}>
                {t("field.inspection.criticalBlockedHint")}
              </p>
              <ul style={{ margin: "6px 0 0", paddingInlineStart: 20, fontSize: 13 }}>
                {criticalTitles.map((title) => (
                  <li key={title}>{title}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {serverCritical.length > 0 ? (
            <FieldStatusLine kind="error" style={{ marginBottom: 12 }}>
              {t("field.inspection.criticalBlocked")} {serverCritical.join(", ")}
            </FieldStatusLine>
          ) : null}

          <FieldFormField label={t("field.inspection.outcome")} htmlFor="bhfl-ins-outcome">
            {() => (
              <select
                id="bhfl-ins-outcome"
                className="bhfl-input"
                value={outcome}
                onChange={(event) => setOutcome(event.target.value as InspectionOutcome | "")}
              >
                <option value="">{t("field.reporting.select")}</option>
                {/*
                  Танҳо натиҷаҳои ИМКОНПАЗИР дар рӯйхатанд. «Гузашт» ҳангоми
                  афтодани банди критикӣ УМУМАН нест — на ғайрифаъол ва на
                  «хато баъди пахш».
                */}
                {gate.allowed.map((code) => (
                  <option key={code} value={code}>
                    {t(`field.inspection.outcome.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </FieldFormField>

          {gate.allowed.includes("conditional") ? (
            <FieldFormField
              label={t("field.inspection.conditionsDueAt")}
              htmlFor="bhfl-ins-due"
              hint={t("field.inspection.conditionsDueRequired")}
            >
              {() => (
                <input
                  id="bhfl-ins-due"
                  type="datetime-local"
                  className="bhfl-input"
                  value={conditionsDueAt}
                  onChange={(event) => setConditionsDueAt(event.target.value)}
                />
              )}
            </FieldFormField>
          ) : null}

          {formError ? (
            <FieldStatusLine kind="error" style={{ marginBottom: 10 }}>
              {formError}
            </FieldStatusLine>
          ) : null}

          <button
            type="button"
            className="bhfl-btn bhfl-btn-primary"
            disabled={results.status === "pending" || !online}
            onClick={() => void onSubmitResults()}
          >
            {results.status === "pending"
              ? t("field.reporting.sending")
              : t("field.inspection.submitResults")}
          </button>

          {results.status === "done" ? (
            <FieldStatusLine kind="success" style={{ marginTop: 8 }}>
              {t("field.reporting.sent")}
            </FieldStatusLine>
          ) : null}
          {results.status === "error" ? (
            <FieldStatusLine kind="error" style={{ marginTop: 8 }}>
              {errorText(results.error)}
            </FieldStatusLine>
          ) : null}
          {online ? null : (
            <FieldStatusLine kind="offline" style={{ marginTop: 8 }}>
              <strong>{t("field.reporting.offlineAction")}</strong>{" "}
              {t("field.reporting.offlineActionHint")}
            </FieldStatusLine>
          )}
        </FieldSection>
      ) : null}

      {/* --- акси умумии санҷиш (бе банди мушаххас) --- */}
      <FieldSection title={t("field.inspection.evidence")}>
        <InspectionEvidencePicker
          api={api}
          inspectionId={inspection.id}
          inspectionVersion={inspection.row_version}
          itemKey=""
          online={online}
          onUploaded={onEvidenceUploaded}
        />
      </FieldSection>

      {/* --- нуқс аз санҷиш --- */}
      <FieldSection title={t("field.inspection.createDefect")}>
        <p style={{ margin: "0 0 10px", fontSize: 13, color: fieldColors.textMuted }}>
          {t("field.inspection.createDefectHint")}
        </p>
        <button
          type="button"
          className="bhfl-btn"
          data-testid="field-create-defect"
          disabled={!online}
          onClick={openDefect}
        >
          <IconDefect size={18} />
          <span>{t("field.inspection.createDefect")}</span>
        </button>
        {defect.status === "done" ? (
          <FieldStatusLine kind="success" style={{ marginTop: 8 }}>
            {t("field.reporting.sent")}
          </FieldStatusLine>
        ) : null}
        {defect.status === "error" ? (
          <FieldStatusLine kind="error" style={{ marginTop: 8 }}>
            {errorText(defect.error)}
          </FieldStatusLine>
        ) : null}
      </FieldSection>

      <FieldActionBar
        actions={barActions}
        hasPermission={hasPermission}
        onRun={onRunAction}
        pending={transition.status === "pending"}
        error={transition.status === "error" ? errorText(transition.error) : null}
        offline={!online}
      />

      <FieldDialog
        open={defectOpen}
        title={t("field.inspection.createDefect")}
        message={t("field.inspection.createDefectHint")}
        confirmLabel={t("field.reporting.confirm")}
        cancelLabel={t("field.reporting.cancel")}
        pending={defect.status === "pending"}
        error={defectError ?? null}
        onConfirm={onCreateDefect}
        onCancel={() => setDefectOpen(false)}
      >
        <FieldFormField label={t("field.defect.fieldTitle")} htmlFor="bhfl-ins-defect-title" required>
          {() => (
            <input
              id="bhfl-ins-defect-title"
              className="bhfl-input"
              value={defectTitle}
              onChange={(event) => setDefectTitle(event.target.value)}
            />
          )}
        </FieldFormField>
        <FieldFormField label={t("field.reporting.location")} htmlFor="bhfl-ins-defect-location" required>
          {() => (
            <input
              id="bhfl-ins-defect-location"
              className="bhfl-input"
              value={defectLocation}
              onChange={(event) => setDefectLocation(event.target.value)}
            />
          )}
        </FieldFormField>
        <FieldFormField label={t("field.defect.severity")} htmlFor="bhfl-ins-defect-severity">
          {() => (
            <select
              id="bhfl-ins-defect-severity"
              className="bhfl-input"
              value={defectSeverity}
              onChange={(event) => setDefectSeverity(event.target.value as DefectSeverity)}
            >
              {(["low", "medium", "high", "critical"] as const).map((code) => (
                <option key={code} value={code}>
                  {t(`field.defect.severity.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FieldFormField>
      </FieldDialog>

      <FieldConflictDialog
        error={results.status === "error" ? results.error : transition.error}
        hasUnsavedChanges={results.status === "error"}
        onReload={() => {
          results.reset();
          transition.reset();
          setLoadedId(null);
          query.reload();
        }}
        onDismiss={() => {
          results.reset();
          transition.reset();
        }}
      />
    </>
  );
}

interface InspectionEvidencePickerProps {
  api: FieldInspectionsApi;
  inspectionId: UUID;
  /** Версияи САНҶИШ — қадами якум маҳз онро мехоҳад. */
  inspectionVersion: number;
  /** Сатри холӣ = акси умумии объект, на ҷавоби як банд. */
  itemKey: string;
  online: boolean;
  onUploaded: () => void;
}

/**
 * Далели суратии санҷиш.
 *
 * *** ДУ ВЕРСИЯИ ГУНОГУН ДАР ЯК ҶАРАЁН ***
 * Қадами якум (`request-evidence-upload`) версияи САНҶИШро мехоҳад, вале қадами
 * сеюм (`evidence/{id}/complete`) версияи САТРИ ДАЛЕЛро —
 * `services_inspection.complete_evidence_upload` маҳз он сатрро қулф мекунад.
 * Версияи дуюм танҳо дар ҷавоби қадами якум меояд ва то қадами сеюм бояд нигоҳ
 * дошта шавад. Хато дар ин ҷо 409-и норавшан медод: корбар «сабтро каси дигар
 * тағйир дод»-ро мехонд, ҳол он ки касе чизе тағйир надода буд.
 */
function InspectionEvidencePicker({
  api,
  inspectionId,
  inspectionVersion,
  itemKey,
  online,
  onUploaded,
}: InspectionEvidencePickerProps) {
  const versions = useRef(new Map<string, number>());

  const uploader = useMemo<FieldPhotoUploader>(
    () => ({
      async begin(input) {
        const created = await api.inspections.requestEvidenceUpload(
          inspectionId,
          {
            expected_version: inspectionVersion,
            filename: input.filename,
            content_type: input.contentType,
            size: input.size,
            ...(itemKey === "" ? {} : { item_key: itemKey }),
          },
          inspectionVersion
        );
        const upload = readFieldPresignedUpload(created.upload);
        if (upload === null) throw new Error("presigned upload is missing a url");
        versions.current.set(created.evidence.id, created.evidence.row_version);
        return { attachmentId: created.evidence.id, upload };
      },
      async complete(attachmentId) {
        const version = versions.current.get(attachmentId);
        if (version === undefined) throw new Error("evidence version was lost between steps");
        await api.inspections.completeEvidenceUpload(
          inspectionId,
          attachmentId,
          { expected_version: version },
          version
        );
      },
    }),
    [api, inspectionId, inspectionVersion, itemKey]
  );

  return <FieldPhotoPicker uploader={uploader} online={online} onUploaded={onUploaded} />;
}

export default FieldInspectionDetailView;
