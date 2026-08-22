"use client";

// Корти санҷиш: checklist, ҷамъбаст, далел, нуқсҳои вобаста, тасдиқ ва таърих.
//
// *** ЧАРО ТУГМАҲО АЗ `allowed_transitions`-и СЕРВЕР МЕОЯНД ***
// `InspectionSerializer.allowed_transitions` рӯйхати РАСМИИ ҳолатҳои дастрас
// аст (`services_inspection.allowed_transitions`). Нусхаи дуюми ҳамон матритса
// дар frontend ҳатман бо аслаш ихтилоф мекард — корбар тугмаро медид, пахш
// мекард ва 422 мегирифт. Танҳо амали «тасдиқ» дар матритса нест (он ҳолатро
// иваз намекунад); барои он ҳамон қоидаи ОШКОРОи service истифода мешавад:
// санҷиши анҷомёфта (`passed|failed|conditional`) ва ҳанӯз тасдиқнашуда.
// Ҳар пахш хатои 409/422-ро graceful нишон медиҳад — тугма ҳеҷ гоҳ бо
// мантиқи тахминии frontend пинҳон намешавад.
//
// *** ЧАРО ҶАМЪБАСТ АЗ `item_results`-и НИГОҲДОШТА ҲИСОБ МЕШАВАД ***
// Ҳангоми пуркунӣ ҷавобҳои нафиристода танҳо ҳолати ФОРМА мебошанд; рақами
// расмӣ пас аз `submit-results/` аз сервер меояд (`result_summary`). Ҷамъбасти
// корти санҷиш маҳз сатрҳои сабтшударо мешуморад, то бо ҳисоби сервер ҳеҷ гоҳ
// ихтилоф накунад — ин шумориши бутун аст, на арифметикаи Decimal.
//
// *** ЧАРО ДАР DOM ҲЕҶ КАЛИДИ ХОМИ STORAGE НЕСТ ***
// Serializer-ҳои далел `object_key`/`bucket`-ро қасдан намедиҳанд; боркашӣ
// ҲАМЕША аз `POST …/download-url/` мегузарад ва URL-и кӯтоҳумр дар варақаи
// нав кушода мешавад (`useOpenSignedUrl`) — на дар таърихи браузер.

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { formatDateTime } from "@buildhub/i18n";
import {
  INSPECTION_REQUESTABLE_OUTCOMES,
  type ConstructionDefectListItem,
  type Inspection,
  type InspectionItemResult,
  type InspectionItemResultValue,
  type InspectionItemSeverity,
  type InspectionOutcome,
  type InspectionResultItemBody,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  ConstructionApprovalPanel,
  ConstructionAuditSummary,
  ConstructionDialog,
  ConstructionErrorState,
  ConstructionEvidenceGallery,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionPriorityBadge,
  ConstructionStatusBadge,
  ConstructionTimeline,
  ConstructionVersionConflictDialog,
  constructionColors,
  controlStyle,
  isNotFoundError,
  panelStyle,
  useConstructionError,
  useConstructionMutation,
  type ConstructionDecision,
} from "../../../../features/construction/shared";
import {
  InspectionChecklist,
  QUALITY_NAMESPACES,
  QUALITY_PERMISSIONS,
  QualityGuard,
  contentTypeOf,
  hasCriticalFailure,
  inspectionApprovalRecord,
  inspectionEvidenceItem,
  inspectionHistoryRows,
  putPresigned,
  qualityRoutes,
  requireTicket,
  summarizeChecklist,
  uncheckedItems,
  useConstructionLocation,
  useInspection,
  useInspectionDefects,
  useInspectionHistory,
  useOpenSignedUrl,
  useProjectOptions,
  type ChecklistAnswer,
} from "../../../../features/construction/quality";

/** Кадом диалоги амал кушода аст. */
type DialogKind = "schedule" | "start" | "reopen" | "cancel" | null;

/** Ҳолатҳои АНҶОМЁФТА — ҳаминҳо ба тасдиқ мераванд (`approve_inspection`). */
const FINISHED_STATUSES: readonly string[] = ["passed", "failed", "conditional"];

const buttonBase = {
  padding: "8px 16px",
  borderRadius: 8,
  minHeight: 44,
  fontWeight: 600,
  cursor: "pointer",
} as const;

function InspectionDetailContent({ inspectionId }: { inspectionId: string }) {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const router = useRouter();
  const errors = useConstructionError();
  const openSigned = useOpenSignedUrl();

  const inspection = useInspection(inspectionId);
  const history = useInspectionHistory(inspectionId);
  const defects = useInspectionDefects(inspectionId);
  const projects = useProjectOptions();

  const row = inspection.data;
  const version = row?.row_version ?? 0;
  const location = useConstructionLocation(row?.location ?? "");

  const [dialog, setDialog] = useState<DialogKind>(null);
  const [reason, setReason] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [inspectorId, setInspectorId] = useState("");
  const [staleError, setStaleError] = useState<unknown>(null);

  // --- ҳолати формаи пуркунӣ (танҳо дар `in_progress` истифода мешавад) ------
  const [answers, setAnswers] = useState<Record<string, ChecklistAnswer>>({});
  const [outcome, setOutcome] = useState<"" | InspectionOutcome>("");
  const [submitNotes, setSubmitNotes] = useState("");
  const [conditionsDueAt, setConditionsDueAt] = useState("");
  const [uploadItemKey, setUploadItemKey] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const summary = useMemo(() => summarizeChecklist(row?.item_results ?? []), [row]);

  const reloadAll = useCallback((): void => {
    inspection.reload();
    history.reload();
    defects.reload();
  }, [defects, history, inspection]);

  const closeDialog = useCallback((): void => {
    setDialog(null);
    setReason("");
    setScheduledAt("");
    setInspectorId("");
  }, []);

  /** Ҷавоби банд — ё тағйири нигоҳ надошта, ё сатри сабтшуда. */
  const handleAnswer = useCallback(
    (itemKey: string, patch: Partial<ChecklistAnswer>): void => {
      setAnswers((previous) => {
        const saved = (inspection.data?.item_results ?? []).find(
          (item) => item.item_key === itemKey
        );
        const base: ChecklistAnswer = previous[itemKey] ?? {
          result: saved?.result ?? "not_checked",
          comment: saved?.comment ?? "",
          severity: saved?.severity ?? "",
          corrective_action_required: saved?.corrective_action_required ?? false,
        };
        return { ...previous, [itemKey]: { ...base, ...patch } };
      });
    },
    [inspection.data]
  );

  /** Ҳар mutation ҳамон коркард: сабз -> навсозӣ, 409 -> диалоги ихтилоф. */
  const mutationOptions = {
    onSuccess: (updated: Inspection) => {
      inspection.setData(updated);
      history.reload();
      defects.reload();
      closeDialog();
    },
    onStale: (error: unknown) => setStaleError(error),
  };

  const schedule = useConstructionMutation(
    () =>
      client.construction.inspections.schedule(
        inspectionId,
        {
          scheduled_at: scheduledAt,
          ...(inspectorId.trim() === "" ? {} : { inspector: inspectorId.trim() }),
          expected_version: version,
        },
        version
      ),
    mutationOptions
  );

  const start = useConstructionMutation(
    () => client.construction.inspections.start(inspectionId, version),
    mutationOptions
  );

  const reopen = useConstructionMutation(
    () =>
      client.construction.inspections.reopen(
        inspectionId,
        { reason, expected_version: version },
        version
      ),
    mutationOptions
  );

  const cancel = useConstructionMutation(
    () =>
      client.construction.inspections.cancel(
        inspectionId,
        { reason, expected_version: version },
        version
      ),
    mutationOptions
  );

  const submit = useConstructionMutation(
    () => {
      const items: InspectionResultItemBody[] = (inspection.data?.item_results ?? []).map(
        (item) => {
          const answer = answers[item.item_key];
          return {
            item_key: item.item_key,
            // Тугмаҳои `InspectionChecklist` танҳо қиматҳои
            // `INSPECTION_ITEM_RESULTS`/`INSPECTION_ITEM_SEVERITIES` медиҳанд,
            // бинобар ин cast аз сатри умумӣ бехатар аст.
            result: (answer?.result ?? item.result) as InspectionItemResultValue,
            comment: answer?.comment ?? item.comment,
            severity: (answer?.severity ?? item.severity) as InspectionItemSeverity | "",
            corrective_action_required:
              answer?.corrective_action_required ?? item.corrective_action_required,
          };
        }
      );
      return client.construction.inspections.submitResults(
        inspectionId,
        {
          items,
          ...(outcome === "" ? {} : { outcome }),
          ...(submitNotes.trim() === "" ? {} : { notes: submitNotes.trim() }),
          // `datetime-local` минтақаи вақт надорад; `DateTimeField`-и DRF
          // сатри `YYYY-MM-DDTHH:mm`-ро мепазирад (ҳамон идиоми саҳифаи нав).
          ...(conditionsDueAt === "" ? {} : { conditions_due_at: conditionsDueAt }),
          expected_version: version,
        },
        version
      );
    },
    {
      onSuccess: (updated: Inspection) => {
        inspection.setData(updated);
        history.reload();
        defects.reload();
        setAnswers({});
        setOutcome("");
        setSubmitNotes("");
        setConditionsDueAt("");
      },
      onStale: (error: unknown) => setStaleError(error),
    }
  );

  const approve = useConstructionMutation(
    (decision: ConstructionDecision, note: string) =>
      client.construction.inspections.approve(
        inspectionId,
        { decision, comment: note, expected_version: version },
        version
      ),
    {
      onSuccess: (response) => {
        inspection.setData(response.inspection);
        history.reload();
      },
      onStale: (error: unknown) => setStaleError(error),
    }
  );

  /**
   * Боркунии далел: presign -> PUT -> complete.
   *
   * Зинаи presign сатри санҷишро ДАСТ НАМЕРАСОНАД (версия боқӣ мемонад), танҳо
   * `complete` онро як зина боло мебарад — бинобар ин ҳарду зина ҳамон
   * `version`-ро мефиристанд ва баъд корти пурра аз нав хонда мешавад.
   */
  const upload = useConstructionMutation(
    async (file: File) => {
      const ticketResponse = await client.construction.inspections.requestEvidenceUpload(
        inspectionId,
        {
          filename: file.name,
          content_type: contentTypeOf(file),
          size: file.size,
          ...(uploadItemKey === "" ? {} : { item_key: uploadItemKey }),
          expected_version: version,
        },
        version
      );
      // Ҳамон қоидаи саҳифаи нуқс: бе пайванд `complete/` иҷро намешавад.
      await putPresigned(requireTicket(ticketResponse.upload), file);
      await client.construction.inspections.completeEvidenceUpload(
        inspectionId,
        ticketResponse.evidence.id,
        { expected_version: version },
        version
      );
      return ticketResponse.evidence;
    },
    {
      onSuccess: () => {
        inspection.reload();
        if (fileRef.current !== null) fileRef.current.value = "";
      },
      onStale: (error: unknown) => setStaleError(error),
    }
  );

  const download = useCallback(
    (evidenceId: string): void => {
      void client.construction.inspections
        .evidenceDownloadUrl(inspectionId, evidenceId)
        .then((response) => openSigned(response.url));
    },
    [client, inspectionId, openSigned]
  );

  /** «Нуқс созед» — формаи нуқс query-параметрҳоро аллакай мехонад. */
  const goCreateDefect = useCallback(
    (item: InspectionItemResult): void => {
      const current = inspection.data;
      if (current === null) return;
      const params = new URLSearchParams({
        project: current.project,
        source_inspection: current.id,
        title: item.title,
      });
      if (current.location !== null) params.set("location", current.location);
      router.push(`${qualityRoutes.defectNew}?${params.toString()}`);
    },
    [inspection.data, router]
  );

  const pending = schedule.loading || start.loading || reopen.loading || cancel.loading;
  const actionError = schedule.error ?? start.error ?? reopen.error ?? cancel.error;

  // --- ҳолатҳои саросарӣ ------------------------------------------------------
  if (inspection.loading && row === null) {
    return <ConstructionLoadingState variant="panel" rows={6} />;
  }

  if (inspection.error !== null && inspection.error !== undefined) {
    return (
      <ConstructionErrorState
        variant={
          isNotFoundError(inspection.error)
            ? "notFound"
            : errors.isBusinessRule(inspection.error)
              ? "businessRule"
              : errors.requiredPermission(inspection.error) !== ""
                ? "forbidden"
                : "error"
        }
        message={errors.message(inspection.error)}
        requestId={errors.requestId(inspection.error)}
        requiredPermission={errors.requiredPermission(inspection.error)}
        onRetry={inspection.reload}
        action={
          <Link href={qualityRoutes.inspections} className="bhc-focusable">
            {t("construction.inspections.title")}
          </Link>
        }
      />
    );
  }

  if (row === null) {
    return (
      <ConstructionErrorState
        variant="notFound"
        action={
          <Link href={qualityRoutes.inspections} className="bhc-focusable">
            {t("construction.inspections.title")}
          </Link>
        }
      />
    );
  }

  const canManage = hasPermission(QUALITY_PERMISSIONS.manage);
  const canAssign = hasPermission(QUALITY_PERMISSIONS.assign);
  const canApprove = hasPermission(QUALITY_PERMISSIONS.approve);

  const transitions = row.allowed_transitions;
  const isFinished = FINISHED_STATUSES.includes(row.status);
  const fillMode = row.status === "in_progress" && canManage;
  const uploadAllowed =
    canManage && (row.status === "scheduled" || row.status === "in_progress");
  // Қоидаи ОШКОРОи `approve_inspection`: танҳо санҷиши анҷомёфта ва ҳанӯз
  // тасдиқнашуда — на матритсаи тахминӣ.
  const approvable = isFinished && row.approved_at === null;

  /**
   * Амалҳо АЗ РӮИ `allowed_transitions`. `in_progress` ду маъно дорад:
   * аз `draft/scheduled` — оғоз, аз ҳолати анҷомёфта — бозкушоӣ; иҷозатҳо
   * айнан аз `views_inspection.required_permissions`.
   */
  const actions: ReadonlyArray<{
    key: Exclude<DialogKind, null>;
    permitted: boolean;
    permission: string;
  }> = [
    ...(transitions.includes("scheduled")
      ? [{ key: "schedule" as const, permitted: canAssign, permission: QUALITY_PERMISSIONS.assign }]
      : []),
    ...(transitions.includes("in_progress") && !isFinished
      ? [{ key: "start" as const, permitted: canManage, permission: QUALITY_PERMISSIONS.manage }]
      : []),
    ...(transitions.includes("in_progress") && isFinished
      ? [{ key: "reopen" as const, permitted: canApprove, permission: QUALITY_PERMISSIONS.approve }]
      : []),
    ...(transitions.includes("cancelled")
      ? [{ key: "cancel" as const, permitted: canManage, permission: QUALITY_PERMISSIONS.manage }]
      : []),
  ];

  const openDialog = (kind: Exclude<DialogKind, null>): void => {
    setReason("");
    setScheduledAt(row.scheduled_at === null ? "" : row.scheduled_at.slice(0, 16));
    setInspectorId(row.inspector ?? "");
    setDialog(kind);
  };

  const confirmDialog = (): void => {
    if (dialog === "schedule") void schedule.mutate();
    else if (dialog === "start") void start.mutate();
    else if (dialog === "reopen") void reopen.mutate();
    else if (dialog === "cancel") void cancel.mutate();
  };

  const confirmDisabled =
    (dialog === "schedule" && scheduledAt === "") ||
    ((dialog === "reopen" || dialog === "cancel") && reason.trim() === "");

  const unchecked = uncheckedItems(row.item_results, answers);
  const criticalFailed = hasCriticalFailure(row.item_results, answers);

  const projectName =
    projects.data?.results.find((project) => project.id === row.project)?.name ??
    row.project.slice(0, 8);
  const locationLabel =
    row.location === null ? "" : (location.data?.label ?? row.location.slice(0, 8));

  const defectRows = defects.data?.results ?? [];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ConstructionPageHeader
        title={row.title === "" ? row.id.slice(0, 8) : row.title}
        subtitle={t(`${QUALITY_NAMESPACES.inspectionType}.${row.inspection_type}`)}
        backHref={qualityRoutes.inspections}
        backLabel={t("construction.inspections.title")}
        breadcrumbs={[
          { label: t("construction.inspections.title"), href: qualityRoutes.inspections },
          { label: row.title === "" ? row.id.slice(0, 8) : row.title },
        ]}
        badges={
          <>
            <ConstructionStatusBadge
              code={row.status}
              namespace={QUALITY_NAMESPACES.inspectionStatus}
              withDot
            />
            {row.reopened_count > 0 ? (
              <ConstructionPriorityBadge
                label={`${t("construction.inspections.field.reopenedCount")} ×${row.reopened_count}`}
                tone="warning"
              />
            ) : null}
            {criticalFailed ? (
              <ConstructionPriorityBadge
                label={t("construction.inspections.result.criticalFailure")}
                tone="danger"
              />
            ) : null}
          </>
        }
        meta={
          <ConstructionAuditSummary
            compact
            createdAt={row.created_at}
            updatedAt={row.updated_at}
            rowVersion={row.row_version}
          />
        }
        actions={
          <div className="bhq-actions">
            {actions.map((action) => (
              <button
                key={action.key}
                type="button"
                className="bhc-focusable"
                data-action={action.key}
                disabled={!action.permitted || pending}
                title={
                  action.permitted
                    ? undefined
                    : `${t("construction.common.forbiddenTitle")}: ${action.permission}`
                }
                onClick={() => openDialog(action.key)}
                style={{
                  ...buttonBase,
                  border: `1px solid ${
                    action.key === "cancel"
                      ? constructionColors.danger
                      : constructionColors.borderStrong
                  }`,
                  background: constructionColors.surface,
                  color:
                    action.key === "cancel" ? constructionColors.danger : constructionColors.text,
                }}
              >
                {t(`construction.inspections.action.${action.key}`)}
              </button>
            ))}
          </div>
        }
      />

      {/* --- маълумоти асосӣ --- */}
      <section style={panelStyle} aria-label={t("construction.inspections.detailTitle")}>
        <dl className="bhq-grid-3" style={{ margin: 0 }}>
          <Row label={t("construction.common.project")} value={projectName} />
          <Row
            label={t("construction.inspections.field.location")}
            value={locationLabel}
            fallback={t("construction.common.notSet")}
          />
          <Row
            label={t("construction.inspections.field.inspector")}
            value={row.inspector === null ? "" : row.inspector.slice(0, 8)}
            fallback={t("construction.common.notSet")}
          />
          <Row
            label={t("construction.inspections.field.scheduledAt")}
            value={row.scheduled_at === null ? "" : formatDateTime(locale, row.scheduled_at)}
            fallback={t("construction.common.noDate")}
          />
          <Row
            label={t("construction.inspections.field.startedAt")}
            value={row.started_at === null ? "" : formatDateTime(locale, row.started_at)}
          />
          <Row
            label={t("construction.inspections.field.completedAt")}
            value={row.completed_at === null ? "" : formatDateTime(locale, row.completed_at)}
          />
          <Row
            label={t("construction.inspections.field.conditionsDueAt")}
            value={
              row.conditions_due_at === null
                ? ""
                : formatDateTime(locale, row.conditions_due_at)
            }
          />
          <Row
            label={t("construction.inspections.field.templateVersion")}
            value={row.template === null ? "" : String(row.template_version)}
          />
          <Row
            label={t("construction.inspections.field.approvedAt")}
            value={row.approved_at === null ? "" : formatDateTime(locale, row.approved_at)}
          />
        </dl>
        {row.status === "conditional" ? (
          <p style={{ margin: "12px 0 0", fontSize: 13, color: constructionColors.textMuted }}>
            {t("construction.inspections.conditionalHint")}
          </p>
        ) : null}
        {row.notes === "" ? null : (
          <p style={{ marginTop: 12, whiteSpace: "pre-wrap" }}>{row.notes}</p>
        )}
      </section>

      {/* --- ҷамъбаст --- */}
      <section style={panelStyle} aria-label={t("construction.inspections.summary.title")}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("construction.inspections.summary.title")}
        </h2>
        <dl className="bhq-grid-3" style={{ margin: 0 }}>
          <SummaryCell
            testId="inspection-summary-total"
            label={t("construction.inspections.summary.total")}
            value={String(summary.total)}
          />
          <SummaryCell
            testId="inspection-summary-passed"
            label={t(`${QUALITY_NAMESPACES.itemResult}.pass`)}
            value={String(summary.passed)}
          />
          <SummaryCell
            testId="inspection-summary-failed"
            label={t(`${QUALITY_NAMESPACES.itemResult}.fail`)}
            value={String(summary.failed)}
          />
          <SummaryCell
            testId="inspection-summary-not-checked"
            label={t(`${QUALITY_NAMESPACES.itemResult}.not_checked`)}
            value={String(summary.notChecked)}
          />
          <SummaryCell
            testId="inspection-summary-critical"
            label={t("construction.inspections.summary.criticalFailed")}
            value={String(summary.criticalFailed)}
            danger={summary.criticalFailed > 0}
          />
          <SummaryCell
            testId="inspection-summary-completion"
            label={t("construction.inspections.summary.completion")}
            value={`${summary.completion}%`}
          />
        </dl>
        <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: constructionColors.textMuted }}>
            {t("construction.inspections.result.field.outcome")}
          </span>
          <ConstructionStatusBadge
            code={row.status}
            namespace={QUALITY_NAMESPACES.inspectionStatus}
            withDot
          />
        </div>
      </section>

      {/* --- checklist --- */}
      <section style={panelStyle} aria-label={t("construction.inspections.result.title")}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("construction.inspections.result.title")}
        </h2>

        {fillMode ? (
          <div style={{ display: "grid", gap: 12 }}>
            <InspectionChecklist
              items={row.item_results}
              answers={answers}
              onChange={handleAnswer}
              disabled={submit.loading}
              onCreateDefect={goCreateDefect}
            />

            {unchecked.length > 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: constructionColors.textMuted }}>
                {`${t("construction.inspections.result.incompleteHint")} (${unchecked.length})`}
              </p>
            ) : null}
            {criticalFailed ? (
              <p role="alert" style={{ margin: 0, fontSize: 13, color: constructionColors.danger }}>
                {t("construction.inspections.result.criticalFailure")}
              </p>
            ) : null}

            <div className="bhq-grid-2">
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                {t("construction.inspections.result.field.outcome")}
                <select
                  style={controlStyle(false)}
                  value={outcome}
                  disabled={submit.loading}
                  onChange={(event) => {
                    const next = event.target.value;
                    setOutcome(
                      (INSPECTION_REQUESTABLE_OUTCOMES as readonly string[]).includes(next)
                        ? (next as InspectionOutcome)
                        : ""
                    );
                  }}
                >
                  <option value="">
                    {t("construction.inspections.result.outcomeAuto")}
                  </option>
                  {INSPECTION_REQUESTABLE_OUTCOMES.map((code) => (
                    <option key={code} value={code}>
                      {t(`${QUALITY_NAMESPACES.inspectionStatus}.${code}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                {t("construction.inspections.field.conditionsDueAt")}
                <input
                  type="datetime-local"
                  style={controlStyle(false)}
                  value={conditionsDueAt}
                  disabled={submit.loading}
                  onChange={(event) => setConditionsDueAt(event.target.value)}
                />
              </label>
            </div>

            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              {t("construction.inspections.field.notes")}
              <textarea
                style={{ ...controlStyle(false), minHeight: 72 }}
                value={submitNotes}
                disabled={submit.loading}
                onChange={(event) => setSubmitNotes(event.target.value)}
              />
            </label>

            <div>
              <button
                type="button"
                className="bhc-focusable"
                data-testid="inspection-submit-results"
                // Санҷиши МАҲАЛЛӢ ҳамон қоидаи service аст
                // (`inspection_result_incomplete`): рафтуомади беҳударо сарфа
                // мекунад; худи қоида дар сервер такроран месанҷад.
                disabled={submit.loading || unchecked.length > 0 || row.item_results.length === 0}
                onClick={() => void submit.mutate()}
                style={{
                  ...buttonBase,
                  border: "none",
                  background: constructionColors.accent,
                  color: "#fff",
                }}
              >
                {t("construction.inspections.result.submitAction")}
              </button>
            </div>

            {submit.error === null || submit.error === undefined ? null : (
              <ConstructionErrorState
                compact
                message={errors.message(submit.error)}
                requestId={errors.requestId(submit.error)}
              />
            )}
          </div>
        ) : (
          <InspectionChecklist
            items={row.item_results}
            onCreateDefect={canManage ? goCreateDefect : undefined}
          />
        )}
      </section>

      {/* --- далелҳо --- */}
      <section style={panelStyle} aria-label={t("construction.inspections.evidence.title")}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("construction.inspections.evidence.title")}
        </h2>

        {uploadAllowed ? (
          <div className="bhq-actions" style={{ marginBottom: 12, alignItems: "center" }}>
            <label style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              {t("construction.inspections.evidence.field.itemKey")}
              <select
                style={{ ...controlStyle(false), width: "auto" }}
                value={uploadItemKey}
                disabled={upload.loading}
                onChange={(event) => setUploadItemKey(event.target.value)}
              >
                <option value="">{t("construction.common.notSet")}</option>
                {row.item_results.map((item) => (
                  <option key={item.item_key} value={item.item_key}>
                    {item.item_key}
                  </option>
                ))}
              </select>
            </label>
            {/* Танҳо навъҳое, ки backend қабул мекунад
                (`EVIDENCE_CONTENT_TYPES`); камераи ПАСИ телефон фавран
                кушода мешавад — далел дар сайт бо як ламс. */}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              capture="environment"
              disabled={upload.loading}
              aria-label={t("construction.inspections.evidence.uploadAction")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file !== undefined) void upload.mutate(file);
              }}
            />
            {upload.loading ? <span>{t("construction.common.loading")}</span> : null}
          </div>
        ) : null}

        {upload.error === null || upload.error === undefined ? null : (
          <ConstructionErrorState compact message={errors.message(upload.error)} />
        )}

        <ConstructionEvidenceGallery
          items={row.evidence.map(inspectionEvidenceItem)}
          onDownload={(item) => download(item.id)}
          emptyTitle={t("construction.inspections.evidence.emptyTitle")}
          label={t("construction.inspections.evidence.title")}
        />
      </section>

      {/* --- нуқсҳои вобаста --- */}
      <section
        style={panelStyle}
        aria-label={t("construction.inspections.linkedDefects.title")}
      >
        <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("construction.inspections.linkedDefects.title")}
        </h2>
        {defects.error !== null && defects.error !== undefined ? (
          <ConstructionErrorState
            compact
            message={errors.message(defects.error)}
            onRetry={defects.reload}
          />
        ) : defects.loading && defectRows.length === 0 ? (
          <ConstructionLoadingState rows={2} />
        ) : defectRows.length === 0 ? (
          <p style={{ margin: 0, color: constructionColors.textMuted }}>
            {t("construction.inspections.linkedDefects.emptyTitle")}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
            {defectRows.map((defect: ConstructionDefectListItem) => (
              <li
                key={defect.id}
                style={{
                  border: `1px solid ${constructionColors.border}`,
                  borderRadius: 10,
                  padding: 10,
                  display: "grid",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <Link
                    href={qualityRoutes.defect(defect.id)}
                    className="bhc-focusable"
                    style={{ fontWeight: 600 }}
                  >
                    {defect.short_code === ""
                      ? defect.title
                      : `${defect.short_code} · ${defect.title}`}
                  </Link>
                  <ConstructionPriorityBadge
                    code={defect.severity}
                    namespace={QUALITY_NAMESPACES.defectSeverity}
                    withLevel
                  />
                  <ConstructionStatusBadge
                    code={defect.status}
                    namespace={QUALITY_NAMESPACES.defectStatus}
                    withDot
                  />
                </div>
                <p style={{ margin: 0, fontSize: 12, color: constructionColors.textMuted }}>
                  {`${t("construction.common.assignedTo")}: ${
                    defect.assigned_to_name === ""
                      ? t("construction.common.notSet")
                      : defect.assigned_to_name
                  }`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* --- тасдиқ --- */}
      <ConstructionApprovalPanel
        records={row.approvals.map(inspectionApprovalRecord)}
        currentStatus={row.status}
        statusNamespace={QUALITY_NAMESPACES.inspectionStatus}
        canApprove={approvable && canApprove}
        canReject={approvable && canApprove}
        onDecide={(decision, note) => {
          void approve.mutate(decision, note);
        }}
        pending={approve.loading}
        error={
          approve.error === null || approve.error === undefined
            ? null
            : errors.message(approve.error)
        }
        label={t("construction.inspections.approval.title")}
      />

      {/* --- лентаи таърих --- */}
      <section style={panelStyle} aria-label={t("construction.common.history")}>
        <ConstructionTimeline
          entries={inspectionHistoryRows(history.data ?? [])}
          loading={history.loading}
          error={
            history.error === null || history.error === undefined
              ? null
              : errors.message(history.error)
          }
          onRetry={history.reload}
          statusNamespace={QUALITY_NAMESPACES.inspectionStatus}
          emptyTitle={t("construction.common.emptyTitle")}
        />
      </section>

      {/* --- диалоги амал --- */}
      <ConstructionDialog
        open={dialog !== null}
        title={
          dialog === "schedule"
            ? t("construction.inspections.scheduleTitle")
            : dialog === "start"
              ? t("construction.inspections.startTitle")
              : dialog === "reopen"
                ? t("construction.inspections.reopenTitle")
                : t("construction.inspections.cancelTitle")
        }
        message={dialog === "start" ? t("construction.inspections.startHint") : undefined}
        danger={dialog === "cancel"}
        pending={pending}
        confirmDisabled={confirmDisabled}
        error={
          actionError === null || actionError === undefined ? null : errors.message(actionError)
        }
        confirmLabel={t("construction.common.confirm")}
        onConfirm={confirmDialog}
        onCancel={closeDialog}
      >
        <div style={{ display: "grid", gap: 12 }}>
          {dialog === "schedule" ? (
            <>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                {`${t("construction.inspections.field.scheduledAt")} *`}
                <input
                  type="datetime-local"
                  style={controlStyle(false)}
                  value={scheduledAt}
                  onChange={(event) => setScheduledAt(event.target.value)}
                />
              </label>
              {/* ID-и КОРБАР меравад, на ID-и узвият — ҳамон идиоми таъини
                  нуқс: интихобкунандаи пурраи корбарон иҷозати
                  `membership.view`-ро металабад, ки прораб надорад. */}
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                {t("construction.inspections.field.inspector")}
                <input
                  style={controlStyle(false)}
                  value={inspectorId}
                  onChange={(event) => setInspectorId(event.target.value)}
                />
              </label>
            </>
          ) : null}

          {dialog === "reopen" || dialog === "cancel" ? (
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              {`${t("construction.common.reasonLabel")} *`}
              <textarea
                style={{ ...controlStyle(false), minHeight: 72 }}
                placeholder={t("construction.common.reasonPlaceholder")}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          ) : null}
        </div>
      </ConstructionDialog>

      {/* Диалог ХУДАШ мефаҳмад, ки ин ихтилофи версия аст ё не. */}
      <ConstructionVersionConflictDialog
        error={staleError}
        onReload={() => {
          reloadAll();
          setStaleError(null);
          closeDialog();
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}

/** Як сатри `<dl>` — «нест» ҳамеша матни ошкоро дорад, на ҷои холӣ. */
function Row({
  label,
  value,
  fallback = "—",
}: {
  label: string;
  value: string;
  fallback?: string;
}) {
  return (
    <div>
      <dt style={{ fontSize: 12, color: constructionColors.textMuted, fontWeight: 600 }}>
        {label}
      </dt>
      <dd style={{ margin: "2px 0 0", fontSize: 14 }}>{value === "" ? fallback : value}</dd>
    </div>
  );
}

/** Ячейкаи ҷамъбаст — рақам + нишони матнӣ, на танҳо ранг. */
function SummaryCell({
  label,
  value,
  testId,
  danger = false,
}: {
  label: string;
  value: string;
  testId: string;
  danger?: boolean;
}) {
  return (
    <div>
      <dt style={{ fontSize: 12, color: constructionColors.textMuted, fontWeight: 600 }}>
        {label}
      </dt>
      <dd
        data-testid={testId}
        style={{
          margin: "2px 0 0",
          fontSize: 18,
          fontWeight: 700,
          color: danger ? constructionColors.danger : constructionColors.text,
        }}
      >
        {value}
      </dd>
    </div>
  );
}

export default function ConstructionInspectionDetailPage() {
  const params = useParams<{ inspectionId: string }>();
  const inspectionId = typeof params.inspectionId === "string" ? params.inspectionId : "";
  return (
    <QualityGuard>
      <InspectionDetailContent inspectionId={inspectionId} />
    </QualityGuard>
  );
}
