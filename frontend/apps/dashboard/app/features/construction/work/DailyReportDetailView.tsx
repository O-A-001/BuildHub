"use client";

// Ҳисоботи рӯз: намоиш, гузариш, суратҳо, нусхабардорӣ, таърих — MOBILE-FIRST.
//
// *** ЧАРО ЧОР ГУЗАРИШ ЧОР МЕТОДИ ҶУДОГОНА АСТ ***
// Бар хилофи вазифа, backend ин ҷо чор роҳи алоҳида дорад
// (`submit`/`approve`/`reject`/`reopen`) ва ҳар кадом иҷозати худро месанҷад.
// Як методи умумии `transition(to_status)` роҳи мавҷуднабударо месохт — барои
// ҳамин ҳадафи `allowed_transitions` ба МЕТОД харита мешавад, на ба сатри роҳ.
//
// *** ЧАРО ТАСДИҚ ДАР ХУДИ САҲИФА ***
// Ҳисоботро сармуҳандис аксаран аз телефон тасдиқ мекунад — байни ду ҷаласа.
// Гузаштан ба «саҳифаи тасдиқ» маънои се пахши иловагӣ ва як хониши иловагиро
// дошт, ки дар он фосила касе метавонист ҳисоботро иваз кунад.
//
// *** ЧАРО ТАҲРИР ҲАМИН ҶО, БО ҲАМОН ФОРМА ***
// `DailyReportFormView` реҷаи `edit` дорад: такрори 6 бахши форма дар саҳифаи
// дигар маънои ду ҷои иловаи майдонро дошт.

import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { IconEdit, IconUpload } from "@buildhub/ui";
import type {
  DailyReportAllowedTransition,
  DailyReportAttachment,
  DailyReportStatus,
  DailySiteReport,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ConstructionAuditSummary,
  ConstructionDialog,
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionEvidenceGallery,
  ConstructionField,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  ConstructionTimeline,
  ConstructionVersionConflictDialog,
  constructionColors,
  controlStyle,
  isForbiddenError,
  isNotFoundError,
  panelStyle,
  useConstructionError,
  useConstructionMutation,
  useConstructionSharedStyles,
  type ConstructionEvidenceItem,
  type ConstructionHistoryRow,
} from "../shared";
import { resolveConstructionWorkApi, type ConstructionWorkApi } from "./api";
import {
  DAILY_REPORT_SHIFT_OPTIONS,
  WORK_PERMISSIONS,
  dailyReportRoutes,
  todayIso,
} from "./constants";
import { DailyReportFormView } from "./DailyReportFormView";
import { useDailyReport, useDailyReportHistory } from "./hooks";
import { attachmentKindFor, openDownload, putPresigned } from "./upload";

export interface DailyReportDetailViewProps {
  reportId: string;
  api?: ConstructionWorkApi | null;
  today?: string;
}

type DialogKind = "transition" | "duplicate" | null;

/**
 * Ҳадафи гузариш -> методи API.
 *
 * `draft` дар рӯйхат пайдо намешавад (аз ҳеҷ ҳолат ба он бармегардад), вале
 * харита ошкоро аст: ҳадафи ношинос танҳо ба тугмаи ХОМӮШ мебарад, на ба
 * дархости роҳи мавҷуднабуда.
 */
const TRANSITION_ACTIONS: Readonly<
  Partial<Record<DailyReportStatus, "submit" | "approve" | "reject" | "reopen">>
> = {
  submitted: "submit",
  approved: "approve",
  rejected: "reject",
  reopened: "reopen",
};

/** Калиди тугма барои ҳар гузариш — ҳамаашон дар луғати `dailyReports`. */
const TRANSITION_LABEL_KEYS: Readonly<Partial<Record<DailyReportStatus, string>>> = {
  submitted: "construction.dailyReports.action.submit",
  approved: "construction.dailyReports.action.approve",
  rejected: "construction.dailyReports.action.reject",
  reopened: "construction.dailyReports.action.reopen",
};

export function DailyReportDetailView({
  reportId,
  api: injected,
  today = todayIso(),
}: DailyReportDetailViewProps) {
  const { t } = useLocale();
  const router = useRouter();
  const { client, hasPermission } = useAuth();
  const errors = useConstructionError();
  useConstructionSharedStyles();

  const api = useMemo(() => injected ?? resolveConstructionWorkApi(client), [injected, client]);

  const canView = hasPermission(WORK_PERMISSIONS.view);
  const canManage = hasPermission(WORK_PERMISSIONS.manage);
  const canApprove = hasPermission(WORK_PERMISSIONS.approve);

  const report = useDailyReport(canView ? api : null, reportId);
  const history = useDailyReportHistory(canView ? api : null, reportId);

  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [target, setTarget] = useState<DailyReportAllowedTransition | null>(null);
  const [reason, setReason] = useState("");
  const [duplicateDate, setDuplicateDate] = useState(today);
  const [duplicateShift, setDuplicateShift] = useState("day");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const row = report.data;

  const transition = useConstructionMutation(async () => {
    if (api === null || row === null || target === null) throw new Error("report is not loaded");
    const action = TRANSITION_ACTIONS[target.to_status];
    if (action === undefined) throw new Error(`unsupported transition: ${target.to_status}`);
    const body = { expected_version: row.row_version, reason };
    if (action === "submit") return api.dailyReports.submit(row.id, body, row.row_version);
    if (action === "approve") return api.dailyReports.approve(row.id, body, row.row_version);
    if (action === "reject") return api.dailyReports.reject(row.id, body, row.row_version);
    return api.dailyReports.reopen(row.id, body, row.row_version);
  });

  const duplicate = useConstructionMutation(async () => {
    if (api === null || row === null) throw new Error("report is not loaded");
    return api.dailyReports.duplicate(
      row.id,
      {
        expected_version: row.row_version,
        report_date: duplicateDate,
        shift: duplicateShift as DailySiteReport["shift"],
      },
      row.row_version
    );
  });

  const upload = useConstructionMutation(async (file: File) => {
    if (api === null || row === null) throw new Error("report is not loaded");
    const created = await api.dailyReports.requestAttachmentUpload(
      row.id,
      {
        expected_version: row.row_version,
        filename: file.name,
        content_type: file.type || "application/octet-stream",
        size: file.size,
        kind: attachmentKindFor(file.type) === "photo" ? "photo" : "document",
      },
      row.row_version
    );
    await putPresigned(created.upload, file);
    // ДИҚҚАТ: ин ҷо версияи ЗАМИМА меравад, на ҳисобот
    // (`DailyReportAttachmentCompleteSerializer`).
    return api.dailyReports.completeAttachment(
      row.id,
      { attachment: created.attachment.id, expected_version: created.attachment.row_version },
      created.attachment.row_version
    );
  });

  const removeAttachment = useConstructionMutation(async (attachment: DailyReportAttachment) => {
    if (api === null || row === null) throw new Error("report is not loaded");
    return api.dailyReports.removeAttachment(
      row.id,
      { attachment: attachment.id, expected_version: attachment.row_version },
      attachment.row_version
    );
  });

  const download = useConstructionMutation(async (attachmentId: string) => {
    if (api === null || row === null) throw new Error("report is not loaded");
    const link = await api.dailyReports.attachmentDownloadUrl(row.id, attachmentId);
    openDownload(link.url);
    return link;
  });

  const activeMutation = dialog === "duplicate" ? duplicate : transition;

  const closeDialog = useCallback(() => {
    setDialog(null);
    setTarget(null);
    setReason("");
    activeMutation.reset();
  }, [activeMutation]);

  const confirmDialog = useCallback(() => {
    void activeMutation.mutate().then((result) => {
      if (result.status !== "success") return;
      if (dialog === "duplicate") {
        // Нусха ҳуҷҷати ДИГАР аст — саҳифа ба он мегузарад, вагарна корбар
        // фикр мекард, ки ҳисоботи ҷорӣ иваз шуд. `router.push`, на
        // `location.assign`: боркунии пурраи саҳифа сессия ва ҳолати
        // клиентро аз нав месохт ва дар телефон чанд сония мегирифт.
        router.push(dailyReportRoutes.detail(result.data.id));
        return;
      }
      report.setData(result.data);
      history.reload();
      closeDialog();
    });
  }, [activeMutation, dialog, report, history, closeDialog, router]);

  // --- гейтҳо ---------------------------------------------------------------
  if (!canView) {
    return <ConstructionErrorState variant="forbidden" requiredPermission={WORK_PERMISSIONS.view} />;
  }

  if (api === null) {
    return (
      <ConstructionErrorState
        variant="error"
        message={t("construction.errors.unknown")}
        onRetry={report.reload}
      />
    );
  }

  if (report.loading && row === null) return <ConstructionLoadingState rows={6} />;

  if (report.error !== null && report.error !== undefined) {
    return (
      <ConstructionErrorState
        variant={
          isNotFoundError(report.error)
            ? "notFound"
            : isForbiddenError(report.error)
              ? "forbidden"
              : "error"
        }
        message={errors.message(report.error)}
        requestId={errors.requestId(report.error)}
        requiredPermission={errors.requiredPermission(report.error)}
        onRetry={report.reload}
        action={
          <Link href={dailyReportRoutes.list} className="bh-btn" data-variant="secondary">
            {t("construction.common.back")}
          </Link>
        }
      />
    );
  }

  if (row === null) {
    return <ConstructionEmptyState variant="empty" title={t("construction.common.notFoundTitle")} />;
  }

  if (editing) {
    return (
      <DailyReportFormView
        mode="edit"
        report={row}
        api={api}
        today={today}
        onCancel={() => setEditing(false)}
        onSaved={(updated) => {
          report.setData(updated);
          history.reload();
          setEditing(false);
        }}
      />
    );
  }

  const evidence: ConstructionEvidenceItem[] = row.attachments.map((item) => ({
    id: item.id,
    fileName: item.original_filename,
    contentType: item.content_type,
    size: item.size,
    fileStatus: item.file_status,
    kind: item.kind,
    caption: item.caption,
    // Замимаи ҳисобот вақти суратгирӣ надорад — `null`, на `created_at`:
    // омехтани ин ду «сурати дирӯза»-ро ҳамчун «имрӯза» нишон медод.
    capturedAt: null,
    createdAt: item.created_at,
  }));

  // Таърихи ҳисобот `entity_type`/`entity_id`/`changed_by_name` НАДОРАД
  // (`DailyReportHistorySerializer`), вале лента шакли ЯГОНА мехоҳад — пур
  // кардани холигоҳ маҳз ин ҷо, дар ЯК ҷой, рух медиҳад.
  const historyRows: ConstructionHistoryRow[] = (history.data ?? []).map((item) => ({
    id: item.id,
    entity_type: "construction_daily_report",
    entity_id: row.id,
    from_status: item.from_status,
    to_status: item.to_status,
    reason: item.reason,
    changed_by: item.changed_by,
    changed_by_name: "",
    occurred_at: item.occurred_at,
    metadata: item.metadata,
  }));

  const criticalIssues = row.issues.filter((item) => item.severity === "critical" && !item.resolved);

  return (
    <div className="stack" style={{ gap: 14 }}>
      <ConstructionPageHeader
        title={`${t("construction.dailyReports.detailTitle")} — ${row.report_date}`}
        titleId="construction-daily-detail-title"
        backHref={dailyReportRoutes.list}
        backLabel={t("construction.dailyReports.title")}
        badges={
          <>
            <ConstructionStatusBadge code={row.status} namespace="construction.dailyReportStatus" />
            <ConstructionStatusBadge
              tone="neutral"
              label={t(`construction.shift.${row.shift}`)}
              withDot={false}
            />
          </>
        }
        actions={
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {canManage && row.is_editable ? (
              <button
                type="button"
                className="bh-btn"
                data-variant="primary"
                data-size="lg"
                onClick={() => setEditing(true)}
              >
                <IconEdit size={16} />
                {t("construction.common.edit")}
              </button>
            ) : null}

            {row.allowed_transitions.map((option) => {
              const action = TRANSITION_ACTIONS[option.to_status];
              if (action === undefined) return null;
              const needsApprove = action !== "submit";
              const allowed = needsApprove ? canApprove : canManage;
              return (
                <button
                  key={option.to_status}
                  type="button"
                  className="bh-btn"
                  data-variant="secondary"
                  data-size="lg"
                  data-testid={`construction-daily-transition-${option.to_status}`}
                  disabled={!allowed}
                  title={
                    allowed
                      ? undefined
                      : `${t("construction.errors.requiredPermission")}: ${
                          option.required_permission || WORK_PERMISSIONS.approve
                        }`
                  }
                  onClick={() => {
                    setTarget(option);
                    setReason("");
                    setDialog("transition");
                  }}
                >
                  {t(TRANSITION_LABEL_KEYS[option.to_status] ?? "construction.common.apply")}
                </button>
              );
            })}

            {canManage ? (
              <button
                type="button"
                className="bh-btn"
                data-variant="ghost"
                data-size="lg"
                data-testid="construction-daily-duplicate"
                onClick={() => {
                  setDuplicateDate(today);
                  setDuplicateShift(row.shift);
                  setDialog("duplicate");
                }}
              >
                {t("construction.dailyReports.action.duplicate")}
              </button>
            ) : null}
          </div>
        }
        meta={
          <ConstructionAuditSummary
            compact
            createdAt={row.created_at}
            updatedAt={row.updated_at}
            rowVersion={row.row_version}
          />
        }
      />

      {!row.is_editable ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("construction.dailyReports.readOnlyNotice")}
        </p>
      ) : null}

      {row.reject_reason !== "" ? (
        <p role="alert" style={{ margin: 0, fontSize: 13, color: constructionColors.danger }}>
          {t("construction.dailyReports.field.rejectReason")}: {row.reject_reason}
        </p>
      ) : null}

      {criticalIssues.length > 0 ? (
        <p role="status" style={{ margin: 0, fontSize: 13, color: constructionColors.danger }}>
          {t("construction.dailyReports.issues.criticalNotice")} ({criticalIssues.length})
        </p>
      ) : null}

      <section aria-labelledby="construction-daily-summary" style={panelStyle}>
        <h2 id="construction-daily-summary" style={{ fontSize: 15, fontWeight: 600, margin: "0 0 10px" }}>
          {t("construction.dailyReports.detailTitle")}
        </h2>
        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
            gap: 10,
            margin: 0,
          }}
        >
          <Fact term={t("construction.dailyReports.field.weather")}>
            {t(`construction.weather.${row.weather}`)}
          </Fact>
          <Fact term={t("construction.dailyReports.field.temperature")}>
            {row.temperature_c ?? t("construction.common.unknown")}
          </Fact>
          <Fact term={t("construction.dailyReports.field.workerCount")}>{row.worker_count}</Fact>
          <Fact term={t("construction.dailyReports.field.submittedAt")}>
            {row.submitted_at ?? t("construction.common.never")}
          </Fact>
          <Fact term={t("construction.dailyReports.field.approvedAt")}>
            {row.approved_at ?? t("construction.common.never")}
          </Fact>
        </dl>
        {row.site_conditions === "" ? null : (
          <p style={{ margin: "10px 0 0", fontSize: 13, whiteSpace: "pre-wrap" }}>
            {row.site_conditions}
          </p>
        )}
      </section>

      <CollectionBlock
        title={t("construction.dailyReports.work.title")}
        empty={t("construction.dailyReports.work.emptyTitle")}
        rows={row.work_entries.map((item) => ({
          id: item.id,
          primary: item.description,
          secondary:
            item.quantity === null ? "" : `${item.quantity} ${item.unit_of_measure}`.trim(),
        }))}
      />

      <CollectionBlock
        title={t("construction.dailyReports.workers.title")}
        empty={t("construction.dailyReports.workers.emptyTitle")}
        rows={row.worker_entries.map((item) => ({
          id: item.id,
          primary: `${item.trade} — ${item.count}`,
          secondary: `${item.man_hours}`,
        }))}
      />

      <CollectionBlock
        title={t("construction.dailyReports.equipment.title")}
        empty={t("construction.dailyReports.equipment.emptyTitle")}
        rows={row.equipment_entries.map((item) => ({
          id: item.id,
          primary: item.label,
          secondary: `${item.hours_used} / ${item.downtime_hours}`,
        }))}
      />

      <CollectionBlock
        title={t("construction.dailyReports.materials.title")}
        empty={t("construction.dailyReports.materials.emptyTitle")}
        rows={row.material_notes.map((item) => ({
          id: item.id,
          primary: `${t(`construction.materialNoteKind.${item.kind}`)}: ${item.material_label}`,
          secondary:
            item.quantity === null ? item.note : `${item.quantity} ${item.unit_of_measure}`.trim(),
        }))}
      />

      <CollectionBlock
        title={t("construction.dailyReports.issues.title")}
        empty={t("construction.dailyReports.issues.emptyTitle")}
        rows={row.issues.map((item) => ({
          id: item.id,
          primary: item.description,
          secondary: `${t(`construction.issueSeverity.${item.severity}`)}${
            item.resolved ? ` · ${t("construction.dailyReports.issues.field.resolved")}` : ""
          }`,
        }))}
      />

      <section aria-labelledby="construction-daily-photos" style={panelStyle}>
        <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <h2 id="construction-daily-photos" style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>
            {t("construction.dailyReports.attachment.title")}
          </h2>
          {canManage && row.is_editable ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                // `capture="environment"` дар телефон КАМЕРАи қафоро мекушояд —
                // маҳз он чизе, ки дар майдонча лозим аст.
                accept="image/*,application/pdf"
                capture="environment"
                data-testid="construction-daily-file-input"
                style={{ display: "none" }}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  void upload.mutate(file).then((result) => {
                    if (result.status === "success") report.reload();
                  });
                }}
              />
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                data-size="lg"
                disabled={upload.loading}
                onClick={() => fileInputRef.current?.click()}
              >
                <IconUpload size={16} />
                {upload.loading
                  ? t("construction.common.submitInProgress")
                  : t("construction.dailyReports.attachment.uploadAction")}
              </button>
            </>
          ) : null}
        </div>

        {upload.error !== null && upload.error !== undefined ? (
          <p role="alert" style={{ color: constructionColors.danger, fontSize: 13 }}>
            {errors.message(upload.error)}
          </p>
        ) : null}

        <ConstructionEvidenceGallery
          items={evidence}
          emptyTitle={t("construction.dailyReports.attachment.emptyTitle")}
          kindNamespace="construction.dailyAttachmentKind"
          onDownload={(item) => {
            void download.mutate(item.id);
          }}
          onRemove={
            canManage && row.is_editable
              ? (item) => {
                  const attachment = row.attachments.find((entry) => entry.id === item.id);
                  if (attachment === undefined) return;
                  void removeAttachment.mutate(attachment).then((result) => {
                    if (result.status === "success") report.setData(result.data);
                  });
                }
              : undefined
          }
        />
      </section>

      <ConstructionTimeline
        entries={historyRows}
        loading={history.loading}
        error={history.error === null ? null : errors.message(history.error)}
        onRetry={history.reload}
        statusNamespace="construction.dailyReportStatus"
        emptyTitle={t("construction.dailyReports.history.emptyTitle")}
      />

      <ConstructionDialog
        open={dialog === "transition"}
        title={t("construction.dailyReports.transitionTitle")}
        message={
          target === null
            ? undefined
            : t(TRANSITION_LABEL_KEYS[target.to_status] ?? "construction.common.apply")
        }
        pending={transition.loading}
        error={transition.error === null ? null : errors.message(transition.error)}
        confirmDisabled={target?.requires_reason === true && reason.trim() === ""}
        onConfirm={confirmDialog}
        onCancel={closeDialog}
      >
        <ConstructionField
          label={t("construction.dailyReports.field.rejectReason")}
          htmlFor="construction-daily-reason"
          required={target?.requires_reason === true}
          error={
            target?.requires_reason === true && reason.trim() === ""
              ? t("construction.validation.reasonRequired")
              : undefined
          }
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="construction-daily-reason"
              rows={3}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </ConstructionField>
      </ConstructionDialog>

      <ConstructionDialog
        open={dialog === "duplicate"}
        title={t("construction.dailyReports.duplicateTitle")}
        message={t("construction.dailyReports.duplicate.hint")}
        pending={duplicate.loading}
        error={duplicate.error === null ? null : errors.message(duplicate.error)}
        confirmDisabled={duplicateDate === ""}
        onConfirm={confirmDialog}
        onCancel={closeDialog}
      >
        <ConstructionField
          label={t("construction.dailyReports.duplicate.field.reportDate")}
          htmlFor="construction-daily-duplicate-date"
          required
        >
          {({ describedBy, invalid, required }) => (
            <input
              id="construction-daily-duplicate-date"
              type="date"
              max={today}
              value={duplicateDate}
              required={required}
              aria-describedby={describedBy}
              style={{ ...controlStyle(invalid), minHeight: 44 }}
              onChange={(event) => setDuplicateDate(event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.dailyReports.duplicate.field.shift")}
          htmlFor="construction-daily-duplicate-shift"
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-daily-duplicate-shift"
              value={duplicateShift}
              aria-describedby={describedBy}
              style={{ ...controlStyle(invalid), minHeight: 44 }}
              onChange={(event) => setDuplicateShift(event.target.value)}
            >
              {DAILY_REPORT_SHIFT_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`construction.shift.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>
      </ConstructionDialog>

      <ConstructionVersionConflictDialog
        error={activeMutation.error}
        onReload={() => {
          activeMutation.reset();
          closeDialog();
          report.reload();
        }}
        onDismiss={() => activeMutation.reset()}
      />
    </div>
  );
}

// =============================================================================
// Кирпичҳо
// =============================================================================

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="stack" style={{ gap: 2 }}>
      <dt
        style={{
          margin: 0,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: constructionColors.textMuted,
        }}
      >
        {term}
      </dt>
      <dd style={{ margin: 0, fontSize: 13 }}>{children}</dd>
    </div>
  );
}

/** Як бахши коллексия ҳамчун рӯйхати сода — mobile-first. */
function CollectionBlock({
  title,
  empty,
  rows,
}: {
  title: string;
  empty: string;
  rows: readonly { id: string; primary: string; secondary: string }[];
}) {
  return (
    <section aria-label={title} style={panelStyle}>
      <h2 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 8px" }}>
        {title}{" "}
        <span className="muted" style={{ fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
          ({rows.length})
        </span>
      </h2>
      {rows.length === 0 ? (
        <ConstructionEmptyState compact title={empty} hint="" />
      ) : (
        <ul className="stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 6 }}>
          {rows.map((item) => (
            <li key={item.id} style={{ fontSize: 13 }}>
              <span>{item.primary}</span>
              {item.secondary === "" ? null : (
                <span className="muted" style={{ marginInlineStart: 6, fontSize: 12 }}>
                  {item.secondary}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
