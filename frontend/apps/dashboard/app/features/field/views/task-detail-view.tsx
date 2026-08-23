"use client";

// Детали ВАЗИФА — рӯйхати санҷиш, эзоҳ, акс, фоиз ва ГУЗАРИШҲО.
//
// =============================================================================
// *** ҚОИДАИ ҚАТЪӢ: МАТРИТСАИ ГУЗАРИШ ДАР ИН ФАЙЛ НЕСТ ***
// =============================================================================
//
// Дар ин файл ҳеҷ рӯйхати «аз кадом ҳолат ба кадом ҳолат» вуҷуд надорад ва
// ҳеҷ гоҳ набояд пайдо шавад. Тугмаҳо АЙНАН аз `task.allowed_transitions`
// сохта мешаванд — ҳамон массив, ки serializer медиҳад ва ҳамон матритсае, ки
// `services_task` иҷро мекунад.
//
// Ҳар се майдони он ошкоро истифода мешаванд:
//   * `to_status`           — қимате, ки ба сервер меравад;
//   * `requires_reason`     — майдони сабаб МАҶБУРӢ мешавад;
//   * `required_permission` — тугма танҳо ба соҳиби иҷозат нишон дода мешавад.
//
// Агар рӯзе матритса дар сервер тағйир ёбад, ин экран бе ягон тағйири рамз
// ҳамон рӯз дуруст кор мекунад. Нусхаи маҳаллӣ бошад, ду ҳақиқат месохт: тугма
// намоён, вале дархост 422 — ва корбар фикр мекард, ки барнома шикастааст.
//
// =============================================================================
// *** ҲАР MUTATION АЗ НАВБАТ МЕГУЗАРАД ***
// =============================================================================
//
// Ҳатто дар онлайн. Ин қасдан аст ва як роҳи КОД медиҳад:
//   * шабака дар мобайн афтад -> сабт дар навбат мемонад ва худаш такрор
//     мешавад, на ин ки хомӯшона гум шавад;
//   * 409 ҳамеша ба `conflict` меафтад ва ҳеҷ ҷо бознавишти хомӯш нест;
//   * `client_operation_id` ҳамеша ҳаст, яъне такрор сатри дуюм намесозад.
//
// Гузариши ҳолат дар ОФЛАЙН ба навбат НАМЕРАВАД — `OFFLINE_SAFE_ACTIONS` онро
// намедиҳад ва корбар хатои фаҳморо мебинад (сабаб дар `shared/outbox.ts`).

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { fieldErrorMessage } from "@buildhub/i18n";
import type {
  ConstructionTask,
  TaskAllowedTransition,
  TaskComment,
} from "@buildhub/types";

import { IconCheck, IconClock, IconSend, IconWarning } from "@buildhub/ui";

import { useLocale } from "../../../locale";
import {
  FieldBadge,
  FieldBanner,
  FieldErrorState,
  FieldLoadingState,
  FieldPageHeader,
  FieldPhotoPicker,
  OfflineActionBlockedError,
  OutboxFullError,
  createFieldTaskSenders,
  fieldCardStyle,
  fieldColors,
  fieldSectionTitleStyle,
  useFieldOutbox,
  useOnline,
  type FieldPhotoUploader,
  type OutboxEntry,
} from "../shared";

export interface FieldTaskDetailViewProps {
  taskId: string;
}

export function FieldTaskDetailView({ taskId }: FieldTaskDetailViewProps) {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const online = useOnline();

  const [task, setTask] = useState<ConstructionTask | null>(null);
  const [comments, setComments] = useState<readonly TaskComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | Error | null>(null);
  const [nonce, setNonce] = useState(0);

  const [commentDraft, setCommentDraft] = useState("");
  const [progressDraft, setProgressDraft] = useState("");
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  const senders = useMemo(() => createFieldTaskSenders(client), [client]);
  const outbox = useFieldOutbox({
    senders,
    // Пас аз фиристодани муваффақ сатр аз нав хонда мешавад: `row_version` пеш
    // рафт ва бе навсозӣ ҳар амали БАЪДӢ 409 мегирифт — конфликти сохта, ки
    // ҳеҷ ҳамкоре насохтааст.
    onSynced: reload,
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      client.construction.tasks.get(taskId),
      client.construction.tasks.listComments(taskId, { page: 1, page_size: 20 }),
    ])
      .then(([detail, page]) => {
        if (cancelled) return;
        setTask(detail);
        setComments(page.results);
        setProgressDraft(detail.progress_percent);
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setError(caught instanceof Error ? caught : new Error(String(caught)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [client, taskId, nonce]);

  /** Хатои амалро ба матни фаҳмо табдил медиҳад. */
  const describeActionError = useCallback(
    (caught: unknown): string => {
      if (caught instanceof OfflineActionBlockedError) return t("field.common.outbox.blockedHint");
      if (caught instanceof OutboxFullError) return t("field.common.outbox.full");
      if (caught instanceof ApiClientError) {
        return fieldErrorMessage(locale, caught.code, caught.message);
      }
      return fieldErrorMessage(locale, "unknown");
    },
    [t, locale]
  );

  const enqueue = useCallback(
    (input: Parameters<typeof outbox.enqueue>[0]): boolean => {
      setActionError(null);
      try {
        outbox.enqueue(input);
        return true;
      } catch (caught) {
        setActionError(describeActionError(caught));
        return false;
      }
    },
    [outbox, describeActionError]
  );

  // Конфликтҳои МАҲЗ ҳамин вазифа. Конфликти вазифаи дигар ба ин экран дахл
  // надорад ва набояд онро бо огоҳии бегона пур кунад.
  const conflicts = useMemo(
    () => outbox.conflicts.filter((entry) => entry.resourceId === taskId),
    [outbox.conflicts, taskId]
  );
  const pending = useMemo(
    () => outbox.pending.filter((entry) => entry.resourceId === taskId),
    [outbox.pending, taskId]
  );
  const failures = useMemo(
    () => outbox.failures.filter((entry) => entry.resourceId === taskId),
    [outbox.failures, taskId]
  );

  const uploader = useMemo<FieldPhotoUploader>(
    () => ({
      begin: async (input) => {
        const started = await client.construction.tasks.requestAttachmentUpload(taskId, {
          kind: input.kind,
          filename: input.filename,
          content_type: input.contentType,
          size: input.size,
        });
        return { attachmentId: started.attachment.id, upload: started.upload };
      },
      complete: async (attachmentId) => {
        await client.construction.tasks.completeAttachment(taskId, attachmentId, {});
      },
    }),
    [client, taskId]
  );

  if (loading && task === null) return <FieldLoadingState rows={5} />;

  if (task === null) {
    const notFound = error instanceof ApiClientError && error.status === 404;
    return (
      <FieldErrorState
        variant={notFound ? "notFound" : "error"}
        message={
          error instanceof ApiClientError
            ? fieldErrorMessage(locale, error.code, error.message)
            : fieldErrorMessage(locale, "network_error")
        }
        requestId={error instanceof ApiClientError ? error.requestId : null}
        onRetry={reload}
      />
    );
  }

  return (
    <section data-testid="field-task-detail">
      <FieldPageHeader title={task.title} />

      <p style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "0 0 14px" }}>
        <FieldBadge tone="neutral" label={t(`construction.status.${task.status}`)} />
        <FieldBadge
          tone="neutral"
          withDot={false}
          label={t(`construction.priority.${task.priority}`)}
        />
      </p>

      {conflicts.length > 0 ? (
        <FieldBanner
          role="alert"
          tone="danger"
          testId="field-task-conflict"
          title={t("field.tasks.conflict.title")}
          message={t("field.tasks.conflict.hint")}
          action={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="bhfl-btn bhfl-btn-inline" onClick={reload}>
                {t("field.tasks.conflict.reload")}
              </button>
              <button
                type="button"
                className="bhfl-btn bhfl-btn-inline"
                onClick={() => conflicts.forEach((entry) => outbox.discard(entry.id))}
              >
                {t("field.common.outbox.discard")}
              </button>
            </div>
          }
        />
      ) : null}

      {pending.length > 0 || failures.length > 0 ? (
        <OutboxStrip
          pending={pending}
          failures={failures}
          onRetry={outbox.retry}
          onDiscard={outbox.discard}
        />
      ) : null}

      {actionError === null ? null : (
        <p
          role="alert"
          data-testid="field-task-action-error"
          style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 600, color: fieldColors.danger }}
        >
          {actionError}
        </p>
      )}

      {/* --- Амалҳо: АЙНАН аз сервер --------------------------------------- */}
      <article style={{ ...fieldCardStyle, marginBottom: 12 }}>
        <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>
          {t("field.tasks.detail.actions")}
        </h2>
        <TaskTransitions
          transitions={task.allowed_transitions}
          hasPermission={hasPermission}
          reason={reason}
          onReason={setReason}
          onRun={(transition) => {
            if (transition.requires_reason && reason.trim() === "") {
              setActionError(t("field.tasks.detail.reasonRequired"));
              return;
            }
            const done = enqueue({
              action: "task.transition",
              resourceId: task.id,
              expectedVersion: task.row_version,
              label: task.title,
              payload: { to_status: transition.to_status, reason: reason.trim() },
            });
            if (done) setReason("");
          }}
        />
      </article>

      {/* --- Фоизи иҷро ------------------------------------------------------ */}
      <article style={{ ...fieldCardStyle, marginBottom: 12 }}>
        <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>
          {t("field.tasks.detail.progress")}
        </h2>
        <div style={{ display: "grid", gap: 10 }}>
          <input
            className="bhfl-input"
            data-testid="field-task-progress"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step={1}
            value={progressDraft}
            aria-label={t("field.tasks.detail.progress")}
            onChange={(event) => setProgressDraft(event.target.value)}
          />
          <button
            type="button"
            className="bhfl-btn"
            data-testid="field-task-progress-save"
            onClick={() =>
              enqueue({
                action: "task.progress",
                resourceId: task.id,
                expectedVersion: task.row_version,
                label: task.title,
                payload: { progress_percent: progressDraft },
              })
            }
          >
            {t("field.tasks.detail.progressSave")}
          </button>
        </div>
      </article>

      {/* --- Рӯйхати санҷиш -------------------------------------------------- */}
      <article style={{ ...fieldCardStyle, marginBottom: 12 }}>
        <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>
          {t("field.tasks.detail.checklist")}
        </h2>
        {task.checklist_items.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: fieldColors.textMuted }}>
            {t("field.tasks.detail.checklistEmpty")}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {task.checklist_items.map((item) => (
              <li
                key={item.id}
                data-testid="field-task-checklist-item"
                className="bhfl-divider"
                style={{ display: "flex", alignItems: "center", gap: 10 }}
              >
                <span className="bhfl-clamp-2" style={{ flex: "1 1 auto", fontSize: 14 }}>
                  {item.text}
                </span>
                {item.is_completed ? (
                  <FieldBadge tone="success" label={t("field.tasks.detail.checklistDone")} />
                ) : (
                  <button
                    type="button"
                    className="bhfl-btn bhfl-btn-inline"
                    onClick={() =>
                      enqueue({
                        action: "task.checklistComplete",
                        resourceId: task.id,
                        expectedVersion: task.row_version,
                        label: item.text,
                        payload: { item: item.id, note: "" },
                      })
                    }
                  >
                    <IconCheck size={16} />
                    <span>{t("field.tasks.detail.checklistComplete")}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </article>

      {/* --- Аксҳо ----------------------------------------------------------- */}
      <article style={{ ...fieldCardStyle, marginBottom: 12 }}>
        <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>
          {t("field.tasks.detail.attachments")}
        </h2>
        <FieldPhotoPicker uploader={uploader} online={online} onUploaded={reload} />
      </article>

      {/* --- Эзоҳҳо ---------------------------------------------------------- */}
      <article style={fieldCardStyle}>
        <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>
          {t("field.tasks.detail.comments")}
        </h2>

        <div style={{ display: "grid", gap: 10, marginBottom: 12 }}>
          <textarea
            className="bhfl-input"
            data-testid="field-task-comment"
            rows={3}
            value={commentDraft}
            placeholder={t("field.tasks.detail.commentPlaceholder")}
            aria-label={t("field.tasks.detail.commentPlaceholder")}
            onChange={(event) => setCommentDraft(event.target.value)}
          />
          <button
            type="button"
            className="bhfl-btn bhfl-btn-primary"
            data-testid="field-task-comment-send"
            disabled={commentDraft.trim() === ""}
            onClick={() => {
              const done = enqueue({
                action: "task.comment",
                resourceId: task.id,
                label: task.title,
                payload: { body: commentDraft.trim() },
              });
              if (done) setCommentDraft("");
            }}
          >
            <IconSend size={18} />
            <span>{t("field.tasks.detail.commentSend")}</span>
          </button>
        </div>

        {comments.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: fieldColors.textMuted }}>
            {t("field.tasks.detail.commentsEmpty")}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
            {comments.map((comment) => (
              <li key={comment.id} className="bhfl-divider" style={{ display: "grid", gap: 2 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: fieldColors.textMuted }}>
                  {comment.author_name}
                </span>
                <span style={{ fontSize: 14, overflowWrap: "anywhere" }}>{comment.body}</span>
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}

// =============================================================================
// Гузаришҳо
// =============================================================================

interface TaskTransitionsProps {
  transitions: readonly TaskAllowedTransition[];
  hasPermission: (code: string) => boolean;
  reason: string;
  onReason: (value: string) => void;
  onRun: (transition: TaskAllowedTransition) => void;
}

/**
 * Тугмаҳои гузариш — ЯГОНА манбаъ `allowed_transitions`.
 *
 * `required_permission` метавонад сатри ХОЛӢ бошад — он маънои «иҷозати махсус
 * лозим нест»-ро дорад, на «иҷозат нест». Санҷиши `code !== ""` маҳз ҳамин
 * фарқро нигоҳ медорад; бе он ҳар гузариш ба ҳама пинҳон мешуд.
 */
function TaskTransitions({
  transitions,
  hasPermission,
  reason,
  onReason,
  onRun,
}: TaskTransitionsProps) {
  const { t } = useLocale();

  const allowed = transitions.filter(
    (transition) =>
      transition.required_permission === "" || hasPermission(transition.required_permission)
  );

  if (allowed.length === 0) {
    return (
      <p style={{ margin: 0, fontSize: 14, color: fieldColors.textMuted }}>
        {t("field.tasks.detail.actionsEmpty")}
      </p>
    );
  }

  const needsReason = allowed.some((transition) => transition.requires_reason);

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {needsReason ? (
        <label style={{ display: "grid", gap: 6 }}>
          <span className="bhfl-label" style={{ marginBottom: 0 }}>{t("field.tasks.detail.reason")}</span>
          <input
            className="bhfl-input"
            data-testid="field-task-reason"
            value={reason}
            onChange={(event) => onReason(event.target.value)}
          />
        </label>
      ) : null}

      {allowed.map((transition) => (
        <button
          key={transition.to_status}
          type="button"
          className="bhfl-btn"
          data-testid="field-task-transition"
          data-to-status={transition.to_status}
          onClick={() => onRun(transition)}
        >
          {/* Ном аз луғати ҲАМОН домен меояд — нусхаи майдонии номи ҳолат нест. */}
          {t(`construction.status.${transition.to_status}`)}
        </button>
      ))}
    </div>
  );
}

// =============================================================================
// Навори навбат
// =============================================================================

interface OutboxStripProps {
  pending: readonly OutboxEntry[];
  failures: readonly OutboxEntry[];
  onRetry: (id: string) => void;
  onDiscard: (id: string) => void;
}

/**
 * Ҳолати навбат барои ҲАМИН вазифа — ростқавлона, бе «сабт шуд»-и дурӯғ.
 *
 * «Дар навбат» плейти кабуд бо соат аст, на сабзи «сабт шуд»: сатр ҳанӯз ба
 * сервер нарасидааст. Ҳар сатри афтода ду тугмаи ВОҚЕИИ 48px дорад — дар
 * дасткаш истиноди матнии 13px ҳадафи номумкин буд.
 */
function OutboxStrip({ pending, failures, onRetry, onDiscard }: OutboxStripProps) {
  const { t } = useLocale();
  return (
    <div
      data-testid="field-task-outbox"
      style={{
        ...fieldCardStyle,
        padding: 12,
        marginBottom: 12,
        display: "grid",
        gap: 10,
      }}
    >
      {pending.length > 0 ? (
        <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 14 }}>
          <FieldBadge
            tone="info"
            icon={<IconClock size={14} />}
            label={t("field.common.outbox.pending")}
          />
          <strong
            data-testid="field-task-outbox-pending"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {pending.length}
          </strong>
        </p>
      ) : null}

      {failures.map((entry) => (
        <div
          key={entry.id}
          className="bhfl-divider"
          style={{ display: "grid", gap: 8, fontSize: 13 }}
        >
          <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <FieldBadge
              tone="danger"
              icon={<IconWarning size={14} />}
              label={t("field.common.outbox.failed")}
            />
            <span style={{ flex: "1 1 160px", minWidth: 0, overflowWrap: "anywhere" }}>
              {entry.error?.message ?? ""}
            </span>
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
            <button
              type="button"
              className="bhfl-btn bhfl-btn-inline"
              onClick={() => onRetry(entry.id)}
            >
              {t("field.common.outbox.retry")}
            </button>
            <button
              type="button"
              className="bhfl-btn bhfl-btn-inline"
              onClick={() => onDiscard(entry.id)}
            >
              {t("field.common.outbox.discard")}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
