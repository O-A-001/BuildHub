"use client";

// Корти вазифа: маълумот, гузариш, таъин, рӯйхати санҷиш, шарҳ, замима, лента.
//
// *** ЧАРО ГУЗАРИШҲО ҲИСОБ КАРДА НАМЕШАВАНД ***
// `task.allowed_transitions` аз ҲАМОН матритсаи `services_task` меояд, ки худи
// сервер истифода мебарад. Такрори матритса дар frontend маънои ду манбаи
// ҳақиқатро дошт: тугмаи «Анҷом» намоён мешуд, дархост 422 мегирифт ва корбар
// намедонист, ки чаро.
//
// *** ЧАРО ТАҲРИР ДАР ҲАМИН САҲИФА, НА ДАР `/edit` ***
// Ҳар mutation `expected_version`-и НАВТАРИНро талаб мекунад. Саҳифаи ҷудогонаи
// таҳрир маънои дуюм маротиба хондани сатр ва фосилаи иловагиро дошт, ки дар он
// касе дигар метавонист сатрро иваз кунад. Дар ин ҷо форма ҳамон объекти
// хондашударо мегирад ва пас аз ҳар mutation ҷавоби сервер (бо `row_version`-и
// нав) фавран ба ҳолат менишинад.
//
// *** ҲАР MUTATION 409-и ХУДРО ДОРАД ***
// Диалоги ихтилофи версия ЯК аст ва хатои mutation-и ФАЪОЛРО мегирад: ду
// диалоги ҳамзамон дар экран корбарро гумроҳ мекард.

import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { IconCheck, IconEdit, IconUpload } from "@buildhub/ui";
import type {
  ConstructionTask,
  ConstructionTaskStatus,
  TaskAllowedTransition,
  TaskChecklistItem,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ConstructionAssigneePicker,
  ConstructionAuditSummary,
  ConstructionDateRange,
  ConstructionDialog,
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionEvidenceGallery,
  ConstructionField,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionPriorityBadge,
  ConstructionProgressBar,
  ConstructionStatusBadge,
  ConstructionTimeline,
  ConstructionVersionConflictDialog,
  constructionColors,
  isForbiddenError,
  isNotFoundError,
  controlStyle,
  evidenceFromTaskAttachment,
  panelStyle,
  useConstructionError,
  useConstructionMutation,
  useConstructionSharedStyles,
} from "../shared";
import { resolveConstructionWorkApi, type ConstructionWorkApi } from "./api";
import {
  WORK_PERMISSIONS,
  isTaskOverdue,
  taskRoutes,
  todayIso,
} from "./constants";
import {
  useTask,
  useTaskAttachments,
  useTaskChecklist,
  useTaskComments,
  useTaskHistory,
} from "./hooks";
import { TaskFormView } from "./TaskFormView";
import { useUserOptions } from "./lookups";
import { attachmentKindFor, openDownload, putPresigned } from "./upload";

export interface TaskDetailViewProps {
  taskId: string;
  api?: ConstructionWorkApi | null;
  today?: string;
}

type DialogKind = "transition" | "assign" | "archive" | "restore" | "checklist" | null;

export function TaskDetailView({ taskId, api: injected, today = todayIso() }: TaskDetailViewProps) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useConstructionError();
  useConstructionSharedStyles();

  const api = useMemo(() => injected ?? resolveConstructionWorkApi(client), [injected, client]);

  const canView = hasPermission(WORK_PERMISSIONS.view);
  const canManage = hasPermission(WORK_PERMISSIONS.manage);
  const canAssign = hasPermission(WORK_PERMISSIONS.assign);
  const canArchive = hasPermission(WORK_PERMISSIONS.archive);

  const task = useTask(canView ? api : null, taskId);
  const checklist = useTaskChecklist(canView ? api : null, taskId);
  const comments = useTaskComments(canView ? api : null, taskId);
  const attachments = useTaskAttachments(canView ? api : null, taskId);
  const history = useTaskHistory(canView ? api : null, taskId);
  const users = useUserOptions(client, canAssign);

  const row = task.data;
  const version = row?.row_version ?? 0;

  // --- ҳолати диалогҳо -------------------------------------------------------
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [target, setTarget] = useState<TaskAllowedTransition | null>(null);
  const [reason, setReason] = useState("");
  const [progressInput, setProgressInput] = useState("");
  const [responsible, setResponsible] = useState("");
  const [assignees, setAssignees] = useState<readonly string[]>([]);
  const [checklistText, setChecklistText] = useState("");
  const [checklistRequired, setChecklistRequired] = useState(false);
  const [commentBody, setCommentBody] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  /** Ҷавоби ҳар mutation фавран ба ҳолат менишинад — `row_version`-и НАВ. */
  const applyTask = useCallback(
    (updated: ConstructionTask) => {
      task.setData(updated);
      checklist.reload();
      history.reload();
    },
    [task, checklist, history]
  );

  // --- mutation-ҳо -----------------------------------------------------------
  const transition = useConstructionMutation(async () => {
    if (api === null || row === null || target === null) throw new Error("task is not loaded");
    return api.tasks.transition(
      row.id,
      {
        expected_version: row.row_version,
        to_status: target.to_status,
        reason,
        ...(progressInput === "" ? {} : { progress_percent: progressInput }),
      },
      row.row_version
    );
  });

  const assign = useConstructionMutation(async () => {
    if (api === null || row === null) throw new Error("task is not loaded");
    return api.tasks.assign(
      row.id,
      {
        expected_version: row.row_version,
        responsible_user: responsible === "" ? null : responsible,
        assignees: [...assignees],
      },
      row.row_version
    );
  });

  const archive = useConstructionMutation(async () => {
    if (api === null || row === null) throw new Error("task is not loaded");
    return api.tasks.archive(row.id, { expected_version: row.row_version, reason }, row.row_version);
  });

  const restore = useConstructionMutation(async () => {
    if (api === null || row === null) throw new Error("task is not loaded");
    return api.tasks.restore(row.id, { expected_version: row.row_version, reason }, row.row_version);
  });

  const addChecklistItem = useConstructionMutation(async () => {
    if (api === null || row === null) throw new Error("task is not loaded");
    return api.tasks.addChecklistItem(
      row.id,
      { expected_version: row.row_version, text: checklistText, is_required: checklistRequired },
      row.row_version
    );
  });

  const completeChecklistItem = useConstructionMutation(async (item: TaskChecklistItem) => {
    if (api === null || row === null) throw new Error("task is not loaded");
    return api.tasks.completeChecklistItem(
      row.id,
      item.id,
      { expected_version: row.row_version },
      row.row_version
    );
  });

  // Шарҳ БЕ `expected_version` — он ҳолати вазифаро тағйир намедиҳад
  // (`TaskCommentCreateSerializer` онро умуман надорад).
  const addComment = useConstructionMutation(async () => {
    if (api === null || row === null) throw new Error("task is not loaded");
    return api.tasks.addComment(row.id, { body: commentBody });
  });

  const upload = useConstructionMutation(async (file: File) => {
    if (api === null || row === null) throw new Error("task is not loaded");
    const created = await api.tasks.requestAttachmentUpload(row.id, {
      kind: attachmentKindFor(file.type),
      filename: file.name,
      content_type: file.type || "application/octet-stream",
      size: file.size,
    });
    await putPresigned(created.upload, file);
    return api.tasks.completeAttachment(row.id, created.attachment.id, {});
  });

  const download = useConstructionMutation(async (attachmentId: string) => {
    if (api === null || row === null) throw new Error("task is not loaded");
    const link = await api.tasks.attachmentDownloadUrl(row.id, attachmentId);
    openDownload(link.url);
    return link;
  });

  /** Mutation-и ФАЪОЛ — диалоги 409 маҳз хатои ҳамонро мегирад. */
  const activeMutation =
    dialog === "assign"
      ? assign
      : dialog === "archive"
        ? archive
        : dialog === "restore"
          ? restore
          : dialog === "checklist"
            ? addChecklistItem
            : transition;

  const closeDialog = useCallback(() => {
    setDialog(null);
    setTarget(null);
    setReason("");
    setProgressInput("");
    setChecklistText("");
    setChecklistRequired(false);
    activeMutation.reset();
  }, [activeMutation]);

  const openTransition = useCallback((option: TaskAllowedTransition) => {
    setTarget(option);
    setReason("");
    setProgressInput("");
    setDialog("transition");
  }, []);

  const openAssign = useCallback(() => {
    setResponsible(row?.responsible_user ?? "");
    setAssignees((row?.task_assignees ?? []).map((item) => item.user));
    setDialog("assign");
  }, [row]);

  const confirmDialog = useCallback(() => {
    const runner = activeMutation;
    void runner.mutate().then((result) => {
      if (result.status !== "success") return;
      if (dialog === "checklist") checklist.reload();
      else applyTask(result.data as ConstructionTask);
      closeDialog();
    });
    // `mutate` identity-и УСТУВОР дорад (ниг. `useConstructionMutation`),
    // бинобар ин иваз шудани `activeMutation` танҳо ҳангоми иваз шудани ДИАЛОГ
    // рух медиҳад — на дар ҳар render.
  }, [activeMutation, dialog, checklist, applyTask, closeDialog]);

  // --- гейтҳо ---------------------------------------------------------------
  if (!canView) {
    return <ConstructionErrorState variant="forbidden" requiredPermission={WORK_PERMISSIONS.view} />;
  }

  if (api === null) {
    return (
      <ConstructionErrorState
        variant="error"
        message={t("construction.errors.unknown")}
        onRetry={task.reload}
      />
    );
  }

  if (task.loading && row === null) return <ConstructionLoadingState rows={6} />;

  if (task.error !== null && task.error !== undefined) {
    const variant = errors.isBusinessRule(task.error)
      ? "businessRule"
      : isNotFoundError(task.error)
        ? "notFound"
        : isForbiddenError(task.error)
          ? "forbidden"
          : "error";
    return (
      <ConstructionErrorState
        variant={variant}
        message={errors.message(task.error)}
        requestId={errors.requestId(task.error)}
        requiredPermission={errors.requiredPermission(task.error)}
        onRetry={task.reload}
        action={
          <Link href={taskRoutes.list} className="bh-btn" data-variant="secondary">
            {t("construction.common.back")}
          </Link>
        }
      />
    );
  }

  if (row === null) {
    return <ConstructionEmptyState variant="empty" title={t("construction.common.notFoundTitle")} />;
  }

  // *** ЧАРО ТАҲРИР ҲАМИН ҶО, НА ДАР `/edit` ***
  // Форма-и таҳрир ҳамон объекти ХОНДАШУДАро мегирад, бинобар ин
  // `expected_version` навтарин аст. Саҳифаи ҷудогона хониши дуюм ва фосилаеро
  // месохт, ки дар он касе дигар метавонист сатрро иваз кунад — ва корбар
  // 409-ро маҳз ҳангоми пахши «Нигоҳ доштан» мегирифт.
  if (editing) {
    return (
      <TaskFormView
        mode="edit"
        task={row}
        api={api}
        onCancel={() => setEditing(false)}
        onSaved={(updated) => {
          applyTask(updated);
          setEditing(false);
        }}
      />
    );
  }

  const overdue = isTaskOverdue(row.planned_end_date, row.status, today);
  const evidence = (attachments.data ?? []).map(evidenceFromTaskAttachment);
  const commentRows = comments.data?.results ?? [];
  const historyRows = history.data?.results ?? [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={row.title}
        subtitle={row.description}
        titleId="construction-task-title"
        backHref={taskRoutes.list}
        backLabel={t("construction.tasks.title")}
        badges={
          <>
            <ConstructionStatusBadge code={row.status} namespace="construction.taskStatus" />
            <ConstructionPriorityBadge code={row.priority} namespace="construction.taskPriority" />
            {overdue ? (
              <ConstructionStatusBadge
                tone="danger"
                label={t("construction.tasks.overdueBadge")}
                withDot={false}
              />
            ) : null}
            {row.archived_at !== null ? (
              <ConstructionStatusBadge
                tone="muted"
                label={t("construction.common.archived")}
                withDot={false}
              />
            ) : null}
          </>
        }
        actions={
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {canManage
              ? row.allowed_transitions.map((option) => (
                  <button
                    key={option.to_status}
                    type="button"
                    className="bh-btn"
                    data-variant="secondary"
                    data-testid={`construction-task-transition-${option.to_status}`}
                    // Гузариши иҷозати иловагӣ дошта ХОМӮШ мешавад, вале ПИНҲОН
                    // не: корбар бояд бидонад, ки чунин қадам вуҷуд дорад ва
                    // кадом ҳуқуқ намерасад.
                    disabled={
                      option.required_permission !== "" &&
                      !hasPermission(option.required_permission)
                    }
                    title={
                      option.required_permission !== "" &&
                      !hasPermission(option.required_permission)
                        ? `${t("construction.errors.requiredPermission")}: ${option.required_permission}`
                        : undefined
                    }
                    onClick={() => openTransition(option)}
                  >
                    {t(`construction.taskStatus.${option.to_status}`)}
                  </button>
                ))
              : null}
            {canManage ? (
              <button
                type="button"
                className="bh-btn"
                data-variant="primary"
                data-testid="construction-task-edit"
                onClick={() => setEditing(true)}
              >
                <IconEdit size={16} />
                {t("construction.common.edit")}
              </button>
            ) : null}
            {canAssign ? (
              <button type="button" className="bh-btn" data-variant="secondary" onClick={openAssign}>
                {t("construction.common.assign")}
              </button>
            ) : null}
            {canArchive ? (
              <button
                type="button"
                className="bh-btn"
                data-variant="ghost"
                onClick={() => setDialog(row.archived_at === null ? "archive" : "restore")}
              >
                {row.archived_at === null
                  ? t("construction.common.archive")
                  : t("construction.common.confirmRestore")}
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
            archivedAt={row.archived_at}
          />
        }
      />

      {row.allowed_transitions.length === 0 && canManage ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("construction.tasks.transition.noneAvailable")}
        </p>
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 16,
          alignItems: "start",
        }}
      >
        <section aria-labelledby="construction-task-facts" style={panelStyle}>
          <h2 id="construction-task-facts" style={{ fontSize: 15, fontWeight: 600, margin: "0 0 10px" }}>
            {t("construction.tasks.detailTitle")}
          </h2>

          <ConstructionDateRange
            plannedStart={row.planned_start_date}
            plannedEnd={row.planned_end_date}
            actualStart={row.actual_start_date}
            actualEnd={row.actual_end_date}
            today={today}
          />

          <ConstructionProgressBar
            value={row.progress_percent}
            label={t("construction.tasks.field.progressPercent")}
            style={{ marginTop: 10 }}
          />

          <dl className="stack" style={{ gap: 6, marginTop: 12 }}>
            <Fact term={t("construction.tasks.field.responsibleUser")}>
              {row.responsible_user_name === "" ? t("construction.common.none") : row.responsible_user_name}
            </Fact>
            <Fact term={t("construction.tasks.field.estimatedHours")}>
              {row.estimated_hours ?? t("construction.common.unknown")}
            </Fact>
            {row.blocked_reason !== "" ? (
              <Fact term={t("construction.tasks.field.blockedReason")}>{row.blocked_reason}</Fact>
            ) : null}
            {row.cancel_reason !== "" ? (
              <Fact term={t("construction.tasks.field.cancelReason")}>{row.cancel_reason}</Fact>
            ) : null}
            <Fact term={t("construction.tasks.field.predecessors")}>
              {row.predecessor_ids.length === 0
                ? t("construction.common.none")
                : row.predecessor_ids.length}
            </Fact>
          </dl>
        </section>

        <section aria-labelledby="construction-task-assignees" style={panelStyle}>
          <h2 id="construction-task-assignees" style={{ fontSize: 15, fontWeight: 600, margin: "0 0 10px" }}>
            {t("construction.tasks.assignee.title")}
          </h2>
          {row.task_assignees.length === 0 ? (
            <ConstructionEmptyState
              compact
              title={t("construction.tasks.assignee.emptyTitle")}
              hint=""
            />
          ) : (
            <ul className="stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 6 }}>
              {row.task_assignees.map((item) => (
                <li key={item.id} style={{ fontSize: 13 }}>
                  {item.user_name === "" ? item.user : item.user_name}
                  {item.note === "" ? null : <span className="muted"> — {item.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ChecklistSection
        items={checklist.data ?? row.checklist_items}
        loading={checklist.loading}
        error={checklist.error}
        canManage={canManage}
        pending={completeChecklistItem.loading}
        onRetry={checklist.reload}
        onAdd={() => setDialog("checklist")}
        onComplete={(item) => {
          void completeChecklistItem.mutate(item).then((result) => {
            if (result.status === "success") {
              checklist.reload();
              task.reload();
            }
          });
        }}
      />

      <section aria-labelledby="construction-task-attachments" style={panelStyle}>
        <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <h2 id="construction-task-attachments" style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>
            {t("construction.tasks.attachment.title")}
          </h2>
          {canManage ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                data-testid="construction-task-file-input"
                style={{ display: "none" }}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  // Худи `value` тоза мешавад, то интихоби ҲАМОН файл бори дуюм
                  // низ рӯйдод диҳад.
                  event.target.value = "";
                  if (!file) return;
                  void upload.mutate(file).then((result) => {
                    if (result.status === "success") attachments.reload();
                  });
                }}
              />
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                data-size="sm"
                disabled={upload.loading}
                onClick={() => fileInputRef.current?.click()}
              >
                <IconUpload size={14} />
                {upload.loading
                  ? t("construction.common.submitInProgress")
                  : t("construction.tasks.attachment.uploadAction")}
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
          loading={attachments.loading}
          emptyTitle={t("construction.tasks.attachment.emptyTitle")}
          kindNamespace="construction.taskAttachmentKind"
          onDownload={(item) => {
            void download.mutate(item.id);
          }}
        />
      </section>

      <CommentsSection
        rows={commentRows}
        loading={comments.loading}
        error={comments.error}
        canManage={canManage}
        pending={addComment.loading}
        value={commentBody}
        onChange={setCommentBody}
        onRetry={comments.reload}
        onSubmit={() => {
          if (commentBody.trim() === "") return;
          void addComment.mutate().then((result) => {
            if (result.status !== "success") return;
            setCommentBody("");
            comments.reload();
          });
        }}
      />

      <ConstructionTimeline
        entries={historyRows}
        loading={history.loading}
        error={history.error === null ? null : errors.message(history.error)}
        onRetry={history.reload}
        statusNamespace="construction.taskStatus"
        emptyTitle={t("construction.tasks.history.emptyTitle")}
      />

      {/* --- диалогҳо --- */}
      <ConstructionDialog
        open={dialog === "transition"}
        title={t("construction.tasks.transitionTitle")}
        message={
          target === null
            ? undefined
            : `${t("construction.tasks.transition.field.toStatus")}: ${t(
                `construction.taskStatus.${target.to_status}`
              )}`
        }
        pending={transition.loading}
        error={transition.error === null ? null : errors.message(transition.error)}
        confirmDisabled={target?.requires_reason === true && reason.trim() === ""}
        onConfirm={confirmDialog}
        onCancel={closeDialog}
      >
        <ConstructionField
          label={t("construction.tasks.history.field.reason")}
          htmlFor="construction-task-reason"
          required={target?.requires_reason === true}
          error={
            target?.requires_reason === true && reason.trim() === ""
              ? t("construction.validation.reasonRequired")
              : undefined
          }
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="construction-task-reason"
              rows={3}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.field.progressPercent")}
          htmlFor="construction-task-progress"
        >
          {({ describedBy, invalid }) => (
            <input
              id="construction-task-progress"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={progressInput}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setProgressInput(event.target.value)}
            />
          )}
        </ConstructionField>
      </ConstructionDialog>

      <ConstructionDialog
        open={dialog === "assign"}
        title={t("construction.tasks.assignTitle")}
        pending={assign.loading}
        error={assign.error === null ? null : errors.message(assign.error)}
        onConfirm={confirmDialog}
        onCancel={closeDialog}
      >
        <ConstructionAssigneePicker
          id="construction-task-responsible"
          label={t("construction.tasks.field.responsibleUser")}
          value={responsible}
          onChange={setResponsible}
          options={users.options}
          loading={users.loading}
          loadFailed={users.failed}
        />
        <ConstructionAssigneePicker
          multiple
          id="construction-task-assignees"
          label={t("construction.tasks.assignee.title")}
          values={assignees}
          onChangeMany={setAssignees}
          options={users.options}
          loading={users.loading}
          loadFailed={users.failed}
        />
      </ConstructionDialog>

      <ConstructionDialog
        open={dialog === "archive" || dialog === "restore"}
        danger={dialog === "archive"}
        title={t("construction.tasks.archiveTitle")}
        message={
          dialog === "archive"
            ? t("construction.common.confirmArchive")
            : t("construction.common.confirmRestore")
        }
        pending={activeMutation.loading}
        error={activeMutation.error === null ? null : errors.message(activeMutation.error)}
        onConfirm={confirmDialog}
        onCancel={closeDialog}
      >
        <ConstructionField
          label={t("construction.tasks.history.field.reason")}
          htmlFor="construction-task-archive-reason"
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="construction-task-archive-reason"
              rows={2}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </ConstructionField>
      </ConstructionDialog>

      <ConstructionDialog
        open={dialog === "checklist"}
        title={t("construction.tasks.checklist.addTitle")}
        pending={addChecklistItem.loading}
        error={addChecklistItem.error === null ? null : errors.message(addChecklistItem.error)}
        confirmDisabled={checklistText.trim() === ""}
        onConfirm={confirmDialog}
        onCancel={closeDialog}
      >
        <ConstructionField
          label={t("construction.tasks.checklist.field.text")}
          htmlFor="construction-task-checklist-text"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="construction-task-checklist-text"
              type="text"
              value={checklistText}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setChecklistText(event.target.value)}
            />
          )}
        </ConstructionField>
        <label className="row" style={{ gap: 8, alignItems: "center", fontSize: 13 }}>
          <input
            type="checkbox"
            checked={checklistRequired}
            onChange={(event) => setChecklistRequired(event.target.checked)}
          />
          {t("construction.tasks.checklist.field.isRequired")}
        </label>
      </ConstructionDialog>

      <ConstructionVersionConflictDialog
        error={activeMutation.error}
        onReload={() => {
          activeMutation.reset();
          closeDialog();
          task.reload();
        }}
        onDismiss={() => activeMutation.reset()}
      />

      {/* `version` дар DOM: тестҳои e2e бе он `expected_version`-ро дида
          наметавонанд, ва маҳз ҳамин қимат сабаби ҳар 409 аст. */}
      <span data-testid="construction-task-version" hidden>
        {version}
      </span>
    </div>
  );
}

// =============================================================================
// Қисмҳо
// =============================================================================

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="stack" style={{ gap: 2 }}>
      <dt style={{ fontSize: 12, color: constructionColors.textMuted }}>{term}</dt>
      <dd style={{ margin: 0, fontSize: 13 }}>{children}</dd>
    </div>
  );
}

function ChecklistSection({
  items,
  loading,
  error,
  canManage,
  pending,
  onRetry,
  onAdd,
  onComplete,
}: {
  items: readonly TaskChecklistItem[];
  loading: boolean;
  error: unknown;
  canManage: boolean;
  pending: boolean;
  onRetry: () => void;
  onAdd: () => void;
  onComplete: (item: TaskChecklistItem) => void;
}) {
  const { t } = useLocale();
  const errors = useConstructionError();

  const required = items.filter((item) => item.is_required);
  const openRequired = required.filter((item) => !item.is_completed).length;

  return (
    <section aria-labelledby="construction-task-checklist" style={panelStyle}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 id="construction-task-checklist" style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>
          {t("construction.tasks.checklist.title")}
        </h2>
        {canManage ? (
          <button type="button" className="bh-btn" data-variant="secondary" data-size="sm" onClick={onAdd}>
            {t("construction.tasks.checklist.addTitle")}
          </button>
        ) : null}
      </div>

      {/* Бандҳои ҲАТМИИ пурнашуда гузариш ба «анҷом»-ро манъ мекунанд
          (`task_checklist_incomplete`) — корбар бояд инро ПЕШ аз пахши тугма
          бидонад, на аз хатои 422. */}
      {openRequired > 0 ? (
        <p className="muted" style={{ margin: "6px 0 0", fontSize: 12 }}>
          {t("construction.tasks.checklist.emptyHint")} ({openRequired})
        </p>
      ) : null}

      {loading && items.length === 0 ? (
        <ConstructionLoadingState rows={2} />
      ) : error !== null && error !== undefined ? (
        <ConstructionErrorState compact message={errors.message(error)} onRetry={onRetry} />
      ) : items.length === 0 ? (
        <ConstructionEmptyState
          compact
          title={t("construction.tasks.checklist.emptyTitle")}
          hint={t("construction.tasks.checklist.emptyHint")}
        />
      ) : (
        <ul className="stack" style={{ listStyle: "none", margin: "8px 0 0", padding: 0, gap: 8 }}>
          {items.map((item) => (
            <li
              key={item.id}
              data-testid="construction-checklist-item"
              className="row"
              style={{ gap: 8, alignItems: "baseline", flexWrap: "wrap" }}
            >
              {/* Нишонаи ҳолат — танҳо ороиш; ҳолат аз матн (ном/тугма) маълум аст. */}
              <span
                aria-hidden="true"
                style={{
                  display: "inline-grid",
                  placeItems: "center",
                  width: 18,
                  height: 18,
                  borderRadius: 999,
                  flex: "0 0 auto",
                  alignSelf: "center",
                  border: `1px solid ${item.is_completed ? constructionColors.accent : constructionColors.borderStrong}`,
                  background: item.is_completed ? constructionColors.accent : constructionColors.surface,
                  color: constructionColors.accentForeground,
                }}
              >
                {item.is_completed ? <IconCheck size={12} strokeWidth={2.5} /> : null}
              </span>
              <span style={{ fontSize: 13, flex: "1 1 200px" }}>
                {item.text}
                {item.is_required ? (
                  <span style={{ color: constructionColors.danger }} aria-hidden="true">
                    {" *"}
                  </span>
                ) : null}
              </span>
              {item.is_completed ? (
                <span className="muted" style={{ fontSize: 12 }}>
                  {item.completed_by_name}
                </span>
              ) : canManage ? (
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="secondary"
                  data-size="sm"
                  disabled={pending}
                  data-testid={`construction-checklist-complete-${item.id}`}
                  onClick={() => onComplete(item)}
                >
                  {t("construction.tasks.checklist.completeAction")}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CommentsSection({
  rows,
  loading,
  error,
  canManage,
  pending,
  value,
  onChange,
  onRetry,
  onSubmit,
}: {
  rows: readonly { id: string; author_name: string; body: string; created_at: string }[];
  loading: boolean;
  error: unknown;
  canManage: boolean;
  pending: boolean;
  value: string;
  onChange: (next: string) => void;
  onRetry: () => void;
  onSubmit: () => void;
}) {
  const { t } = useLocale();
  const errors = useConstructionError();

  return (
    <section aria-labelledby="construction-task-comments" style={panelStyle}>
      <h2 id="construction-task-comments" style={{ fontSize: 15, fontWeight: 600, margin: "0 0 10px" }}>
        {t("construction.tasks.comment.title")}
      </h2>

      {loading && rows.length === 0 ? (
        <ConstructionLoadingState rows={2} />
      ) : error !== null && error !== undefined ? (
        <ConstructionErrorState compact message={errors.message(error)} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <ConstructionEmptyState compact title={t("construction.tasks.comment.emptyTitle")} hint="" />
      ) : (
        <ul className="stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 10 }}>
          {rows.map((comment) => (
            <li key={comment.id} data-testid="construction-task-comment">
              <div className="row" style={{ gap: 8, fontSize: 12, color: constructionColors.textMuted }}>
                <strong>{comment.author_name}</strong>
                <time dateTime={comment.created_at}>{comment.created_at}</time>
              </div>
              <p style={{ margin: "2px 0 0", fontSize: 13, whiteSpace: "pre-wrap" }}>{comment.body}</p>
            </li>
          ))}
        </ul>
      )}

      {canManage ? (
        <form
          className="stack"
          style={{ gap: 8, marginTop: 12 }}
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <ConstructionField
            label={t("construction.tasks.comment.field.body")}
            htmlFor="construction-task-comment"
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="construction-task-comment"
                rows={3}
                value={value}
                placeholder={t("construction.tasks.comment.placeholder")}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => onChange(event.target.value)}
              />
            )}
          </ConstructionField>
          <button
            type="submit"
            className="bh-btn"
            data-variant="secondary"
            disabled={pending || value.trim() === ""}
            style={{ justifySelf: "start" }}
          >
            {t("construction.tasks.comment.addAction")}
          </button>
        </form>
      ) : null}
    </section>
  );
}
