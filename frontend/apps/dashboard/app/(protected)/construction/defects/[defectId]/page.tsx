"use client";

// Саҳифаи нуқс: ҳолат, далели «то/баъд», шарҳ, таърих ва ҳамаи гузаришҳо.
//
// *** ЧАРО ТУГМАҲО АЗ СЕРВЕР МЕОЯНД ***
// `GET …/allowed-actions/` манбаи ЯГОНАи он аст, ки ҳоло чӣ кор кардан мумкин
// аст. Матритсаи гузариш, сабаби ҳатмӣ ва иҷозати иловагӣ дар
// `services_defect` мебошанд; нусхаи дуюми ҳамон қоида дар frontend ҳатман бо
// аслаш ихтилоф мекард — корбар тугмаро медид, пахш мекард ва 422 мегирифт.
//
// *** ЧАРО ҲАР MUTATION `expected_version` ДОРАД ***
// Ҳама амалҳо БЕБОЗГАШТанд (акти қабул, таърих, сабти аудит). `row_version`
// ҳамеша аз ҷавоби ОХИРИНи сервер гирифта мешавад, ҳеҷ гоҳ бо даст «афзоиш»
// намеёбад. 409 `stale_version` диалоги `ConstructionVersionConflictDialog`-ро
// мекушояд — на паёми умумии хато, зеро такрори кӯр-кӯрона маълумоти
// ҳамкорро мепӯшонд.
//
// *** ЧАРО «ТО» ВА «БАЪД» ДУ ГАЛЕРЕЯИ ҶУДО ***
// `DefectEvidence.Kind` маҳз ҳамин ду қимат дорад ва акти қабул ҷуфти онҳоро
// талаб мекунад. Дар як галерея онҳо бо тартиби вақт омехта мешуданд ва
// «баъд»-и як нуқс дар назди «то»-и дигараш меистод.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { formatDateTime } from "@buildhub/i18n";
import type { ConstructionDefect, DefectAllowedAction } from "@buildhub/types";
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
  panelStyle,
  useConstructionError,
  useConstructionMutation,
} from "../../../../features/construction/shared";
import {
  QUALITY_NAMESPACES,
  QUALITY_PERMISSIONS,
  QualityGuard,
  contentTypeOf,
  defectHistoryRows,
  putPresigned,
  qualityRoutes,
  requireTicket,
  splitBeforeAfter,
  useDefect,
  useDefectActions,
  useDefectComments,
  useDefectEvidence,
  useDefectHistory,
  useDefectVerifications,
  useOpenSignedUrl,
} from "../../../../features/construction/quality";

/** Кадом диалог кушода аст. */
type DialogKind = "assign" | "resolve" | "verify" | "reopen" | "status" | null;

const buttonBase = {
  padding: "8px 16px",
  borderRadius: 8,
  minHeight: 44,
  fontWeight: 600,
  cursor: "pointer",
} as const;

function DefectDetailContent({ defectId }: { defectId: string }) {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useConstructionError();
  const openSigned = useOpenSignedUrl();

  const defect = useDefect(defectId);
  const actions = useDefectActions(defectId);
  const evidence = useDefectEvidence(defectId);
  const comments = useDefectComments(defectId);
  const history = useDefectHistory(defectId);
  const verifications = useDefectVerifications(defectId);

  const [dialog, setDialog] = useState<DialogKind>(null);
  const [target, setTarget] = useState<DefectAllowedAction | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [assignee, setAssignee] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [passed, setPassed] = useState(true);
  const [commentBody, setCommentBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [staleError, setStaleError] = useState<unknown>(null);
  const [uploadKind, setUploadKind] = useState<"before" | "after">("before");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const row = defect.data;
  const version = row?.row_version ?? 0;

  /** Ҳама чизро аз нав мехонад — гузариш ҳам сатр, ҳам таърихро тағйир медиҳад. */
  const reloadAll = useCallback((): void => {
    defect.reload();
    actions.reload();
    history.reload();
    verifications.reload();
  }, [actions, defect, history, verifications]);

  const closeDialog = useCallback((): void => {
    setDialog(null);
    setTarget(null);
    setReason("");
    setNote("");
  }, []);

  /** Ҳар mutation ҳамон коркард дорад: сабз -> нав кардан, 409 -> диалог. */
  const mutationOptions = {
    onSuccess: (updated: ConstructionDefect) => {
      defect.setData(updated);
      actions.reload();
      history.reload();
      verifications.reload();
      evidence.reload();
      closeDialog();
    },
    onStale: (error: unknown) => setStaleError(error),
  };

  const assign = useConstructionMutation(
    () =>
      client.construction.defects.assign(
        defectId,
        {
          assigned_to: assignee,
          note,
          ...(dueDate === "" ? {} : { due_date: dueDate }),
          expected_version: version,
        },
        version
      ),
    mutationOptions
  );

  const resolve = useConstructionMutation(
    () =>
      client.construction.defects.resolve(
        defectId,
        { note, expected_version: version },
        version
      ),
    mutationOptions
  );

  const verify = useConstructionMutation(
    () =>
      client.construction.defects.verify(
        defectId,
        { passed, note, expected_version: version },
        version
      ),
    mutationOptions
  );

  const reopen = useConstructionMutation(
    () =>
      client.construction.defects.reopen(
        defectId,
        { reason, expected_version: version },
        version
      ),
    mutationOptions
  );

  const changeStatus = useConstructionMutation(
    () =>
      client.construction.defects.changeStatus(
        defectId,
        {
          to_status: (target?.to_status ?? "open") as ConstructionDefect["status"],
          reason,
          expected_version: version,
        },
        version
      ),
    mutationOptions
  );

  const addComment = useConstructionMutation(
    () =>
      client.construction.defects.addComment(defectId, {
        body: commentBody.trim(),
        is_internal: internal,
      }),
    {
      onSuccess: () => {
        setCommentBody("");
        comments.reload();
      },
    }
  );

  /**
   * Боркунии далел: presign -> PUT -> complete.
   *
   * `expected_version` дар зинаи presign НЕСТ (сатри нуқс даст намехӯрад) —
   * ниг. `views_defect.evidence`.
   */
  const upload = useConstructionMutation(async (file: File) => {
    const ticketResponse = await client.construction.defects.requestEvidenceUpload(defectId, {
      kind: uploadKind,
      filename: file.name,
      content_type: contentTypeOf(file),
      size: file.size,
    });
    // Бе пайванди воқеӣ `complete/` иҷро НАМЕШАВАД — вагарна далели
    // БЕ БАЙТ ҳамчун пурра эълон мешуд.
    await putPresigned(requireTicket(ticketResponse.upload), file);
    await client.construction.defects.completeEvidence(defectId, ticketResponse.evidence.id, {});
    return ticketResponse.evidence;
  }, {
    onSuccess: () => {
      evidence.reload();
      if (fileRef.current !== null) fileRef.current.value = "";
    },
  });

  const download = useCallback(
    (evidenceId: string): void => {
      void client.construction.defects
        .evidenceDownloadUrl(defectId, evidenceId)
        .then((response) => openSigned(response.url));
    },
    [client, defectId, openSigned]
  );

  const pending =
    assign.loading ||
    resolve.loading ||
    verify.loading ||
    reopen.loading ||
    changeStatus.loading;

  const actionError =
    assign.error ?? resolve.error ?? verify.error ?? reopen.error ?? changeStatus.error;

  const gallery = useMemo(
    () => splitBeforeAfter(evidence.data ?? []),
    [evidence.data]
  );

  // --- ҳолатҳои саросарӣ ----------------------------------------------------
  if (defect.loading && row === null) {
    return <ConstructionLoadingState variant="panel" rows={6} />;
  }

  if (defect.error !== null && defect.error !== undefined) {
    return (
      <ConstructionErrorState
        variant={
          errors.isBusinessRule(defect.error)
            ? "businessRule"
            : errors.requiredPermission(defect.error) !== ""
              ? "forbidden"
              : "error"
        }
        message={errors.message(defect.error)}
        requestId={errors.requestId(defect.error)}
        requiredPermission={errors.requiredPermission(defect.error)}
        onRetry={defect.reload}
        action={
          <Link href={qualityRoutes.defects} className="bhc-focusable">
            {t("construction.defects.title")}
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
          <Link href={qualityRoutes.defects} className="bhc-focusable">
            {t("construction.defects.title")}
          </Link>
        }
      />
    );
  }

  const allowed = actions.data ?? [];
  const canManage = hasPermission(QUALITY_PERMISSIONS.manage);
  const canAssign = hasPermission(QUALITY_PERMISSIONS.assign);
  const canApprove = hasPermission(QUALITY_PERMISSIONS.approve);

  /** Иҷозат барои як амал — ҳам аз рӯи амал, ҳам аз рӯи талаботи сервер. */
  const permitted = (action: DefectAllowedAction): boolean => {
    if (action.required_permission !== "" && !hasPermission(action.required_permission)) {
      return false;
    }
    if (action.action === "assign") return canAssign;
    if (action.action === "verify") return canApprove;
    return canManage;
  };

  const openFor = (action: DefectAllowedAction): void => {
    setTarget(action);
    setReason("");
    setNote("");
    setAssignee("");
    setDueDate("");
    setPassed(true);
    setDialog(
      action.action === "status" ? "status" : (action.action as Exclude<DialogKind, null>)
    );
  };

  const confirm = (): void => {
    if (dialog === "assign") void assign.mutate();
    else if (dialog === "resolve") void resolve.mutate();
    else if (dialog === "verify") void verify.mutate();
    else if (dialog === "reopen") void reopen.mutate();
    else if (dialog === "status") void changeStatus.mutate();
  };

  const reasonRequired = target?.requires_reason === true;
  const confirmDisabled =
    (dialog === "assign" && assignee.trim() === "") ||
    (reasonRequired && reason.trim() === "") ||
    (dialog === "reopen" && reason.trim() === "");

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ConstructionPageHeader
        title={row.title}
        subtitle={row.short_code}
        backHref={qualityRoutes.defects}
        backLabel={t("construction.defects.title")}
        breadcrumbs={[
          { label: t("construction.defects.title"), href: qualityRoutes.defects },
          { label: row.short_code === "" ? row.id.slice(0, 8) : row.short_code },
        ]}
        badges={
          <>
            <ConstructionStatusBadge
              code={row.status}
              namespace={QUALITY_NAMESPACES.defectStatus}
              withDot
            />
            <ConstructionPriorityBadge
              code={row.severity}
              namespace={QUALITY_NAMESPACES.defectSeverity}
              withLevel
            />
            {row.priority === "" ? null : (
              <ConstructionPriorityBadge
                code={row.priority}
                namespace={QUALITY_NAMESPACES.defectPriority}
              />
            )}
            {row.is_overdue ? (
              <ConstructionPriorityBadge
                label={t("construction.defects.overdueBadge")}
                tone="danger"
              />
            ) : null}
            {row.reopened_count > 0 ? (
              <ConstructionPriorityBadge
                label={`${t("construction.defects.reopenedBadge")} ×${row.reopened_count}`}
                tone="warning"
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
            archivedAt={row.archived_at}
          />
        }
        actions={
          <div className="bhq-actions">
            {allowed.map((action) => (
              <button
                key={`${action.action}:${action.to_status}`}
                type="button"
                className="bhc-focusable"
                disabled={!permitted(action) || pending}
                title={
                  permitted(action)
                    ? undefined
                    : `${t("construction.common.forbiddenTitle")}: ${action.required_permission}`
                }
                onClick={() => openFor(action)}
                style={{
                  ...buttonBase,
                  border: `1px solid ${constructionColors.borderStrong}`,
                  background: constructionColors.surface,
                }}
              >
                {t(`construction.defectAction.${action.action}`)}
                {action.action === "status"
                  ? ` → ${t(`${QUALITY_NAMESPACES.defectStatus}.${action.to_status}`)}`
                  : ""}
              </button>
            ))}
          </div>
        }
      />

      {actions.error !== null && actions.error !== undefined ? (
        // Набудани рӯйхати амалҳо саҳифаро НАМЕШИКАНАД: маълумот ҳамон тавр
        // хонда мешавад, танҳо тугмаҳо нестанд.
        <ConstructionErrorState
          compact
          message={errors.message(actions.error)}
          onRetry={actions.reload}
        />
      ) : null}

      {/* --- маълумоти асосӣ --- */}
      <section style={panelStyle} aria-label={t("construction.defects.detailTitle")}>
        <dl className="bhq-grid-3" style={{ margin: 0 }}>
          <Row label={t("construction.defects.field.location")} value={row.location_label} />
          <Row
            label={t("construction.defects.field.assignedTo")}
            value={row.assigned_to_name}
            fallback={t("construction.common.notSet")}
          />
          <Row
            label={t("construction.defects.field.dueDate")}
            value={row.due_date ?? ""}
            fallback={t("construction.common.noDate")}
          />
          <Row
            label={t("construction.defects.field.category")}
            value={row.category === "" ? "" : t(`${QUALITY_NAMESPACES.defectCategory}.${row.category}`)}
          />
          <Row
            label={t("construction.defects.field.responsibleParty")}
            value={row.responsible_party}
          />
          <Row
            label={t("construction.defects.field.detectedAt")}
            value={formatDateTime(locale, row.detected_at)}
          />
          <Row
            label={t("construction.defects.field.resolvedAt")}
            value={row.resolved_at === null ? "" : formatDateTime(locale, row.resolved_at)}
          />
          <Row
            label={t("construction.defects.field.verifiedAt")}
            value={row.verified_at === null ? "" : formatDateTime(locale, row.verified_at)}
          />
          <Row
            label={t("construction.defects.field.sourceInspection")}
            value={row.source_inspection ?? ""}
          />
        </dl>
        {row.description === "" ? null : (
          <p style={{ marginTop: 16, whiteSpace: "pre-wrap" }}>{row.description}</p>
        )}
        {row.resolution_note === "" ? null : (
          <p style={{ marginTop: 8, fontSize: 13, color: constructionColors.textMuted }}>
            {`${t("construction.defects.field.resolutionNote")}: ${row.resolution_note}`}
          </p>
        )}
      </section>

      {/* --- далели «то» ва «баъд» --- */}
      <section style={panelStyle} aria-label={t("construction.defects.evidence.title")}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("construction.defects.evidence.title")}
        </h2>

        {canManage ? (
          <div className="bhq-actions" style={{ marginBottom: 12, alignItems: "center" }}>
            <label style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              {t("construction.defects.evidence.field.kind")}
              <select
                style={{ ...controlStyle(false), width: "auto" }}
                value={uploadKind}
                disabled={upload.loading}
                onChange={(event) => setUploadKind(event.target.value === "after" ? "after" : "before")}
              >
                <option value="before">{t(`${QUALITY_NAMESPACES.defectEvidenceKind}.before`)}</option>
                <option value="after">{t(`${QUALITY_NAMESPACES.defectEvidenceKind}.after`)}</option>
              </select>
            </label>
            {/* `capture="environment"` — камераи ПАСИ телефон фавран кушода
                мешавад: прораб дар сайт аксро дар як ламс мегирад. */}
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              disabled={upload.loading}
              aria-label={t("construction.defects.evidence.uploadAction")}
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

        <div className="bhq-before-after">
          <div>
            <h3 style={{ fontSize: 14, margin: "0 0 8px" }}>
              {t(`${QUALITY_NAMESPACES.defectEvidenceKind}.before`)}
            </h3>
            <ConstructionEvidenceGallery
              items={gallery.before}
              loading={evidence.loading}
              onDownload={(item) => download(item.id)}
              kindNamespace={QUALITY_NAMESPACES.defectEvidenceKind}
              emptyTitle={t("construction.defects.evidence.emptyTitle")}
              label={t(`${QUALITY_NAMESPACES.defectEvidenceKind}.before`)}
            />
          </div>
          <div>
            <h3 style={{ fontSize: 14, margin: "0 0 8px" }}>
              {t(`${QUALITY_NAMESPACES.defectEvidenceKind}.after`)}
            </h3>
            <ConstructionEvidenceGallery
              items={gallery.after}
              loading={evidence.loading}
              onDownload={(item) => download(item.id)}
              kindNamespace={QUALITY_NAMESPACES.defectEvidenceKind}
              emptyTitle={t("construction.defects.evidence.emptyTitle")}
              label={t(`${QUALITY_NAMESPACES.defectEvidenceKind}.after`)}
            />
          </div>
        </div>
      </section>

      {/* --- қабул (verification) --- */}
      <section style={panelStyle} aria-label={t("construction.defects.verification.title")}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("construction.defects.verification.title")}
        </h2>
        <ConstructionApprovalPanel
          records={(verifications.data ?? []).map((item) => ({
            id: item.id,
            // `passed` boolean аст, на «қарор»: онро ошкоро ба ҳамон ду коде
            // мебарем, ки нишонаи муштарак мефаҳмад.
            decision: item.passed ? "approved" : "rejected",
            note: item.note,
            decidedByName: item.verified_by_name,
            decidedById: item.verified_by,
            decidedAt: item.verified_at,
            detail: `#${item.attempt}`,
          }))}
          currentStatus={row.status}
          statusNamespace={QUALITY_NAMESPACES.defectStatus}
          error={
            verifications.error === null || verifications.error === undefined
              ? null
              : errors.message(verifications.error)
          }
        />
      </section>

      {/* --- шарҳҳо --- */}
      <section style={panelStyle} aria-label={t("construction.defects.comment.title")}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>
          {t("construction.defects.comment.title")}
        </h2>
        {canManage ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (commentBody.trim() === "") return;
              void addComment.mutate();
            }}
            style={{ display: "grid", gap: 8, marginBottom: 16 }}
          >
            <textarea
              aria-label={t("construction.defects.comment.field.body")}
              style={{ ...controlStyle(false), minHeight: 72 }}
              value={commentBody}
              disabled={addComment.loading}
              onChange={(event) => setCommentBody(event.target.value)}
            />
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              <input
                type="checkbox"
                style={{ width: 16, height: 16, minWidth: 16, margin: 0 }}
                checked={internal}
                disabled={addComment.loading}
                onChange={(event) => setInternal(event.target.checked)}
              />
              {t("construction.defects.comment.internalHint")}
            </label>
            <div>
              <button
                type="submit"
                className="bhc-focusable"
                disabled={addComment.loading || commentBody.trim() === ""}
                style={{
                  ...buttonBase,
                  border: "none",
                  background: constructionColors.accent,
                  color: "#fff",
                }}
              >
                {t("construction.defects.comment.addAction")}
              </button>
            </div>
            {addComment.error === null || addComment.error === undefined ? null : (
              <ConstructionErrorState compact message={errors.message(addComment.error)} />
            )}
          </form>
        ) : null}

        {(comments.data ?? []).length === 0 ? (
          <p style={{ margin: 0, color: constructionColors.textMuted }}>
            {t("construction.defects.comment.emptyTitle")}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
            {(comments.data ?? []).map((item) => (
              <li
                key={item.id}
                style={{
                  border: `1px solid ${constructionColors.border}`,
                  borderRadius: 10,
                  padding: 10,
                }}
              >
                <p style={{ margin: 0, fontSize: 12, color: constructionColors.textMuted }}>
                  {`${item.author_name === "" ? t("construction.common.unknown") : item.author_name} · ${formatDateTime(locale, item.created_at)}`}
                  {item.is_internal ? ` · ${t("construction.defects.comment.field.isInternal")}` : ""}
                </p>
                <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{item.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* --- лентаи таърих --- */}
      <section style={panelStyle} aria-label={t("construction.defects.history.title")}>
        <ConstructionTimeline
          entries={defectHistoryRows(history.data ?? [])}
          loading={history.loading}
          error={
            history.error === null || history.error === undefined
              ? null
              : errors.message(history.error)
          }
          onRetry={history.reload}
          statusNamespace={QUALITY_NAMESPACES.defectStatus}
          emptyTitle={t("construction.defects.history.emptyTitle")}
        />
      </section>

      {/* --- диалоги гузариш --- */}
      <ConstructionDialog
        open={dialog !== null}
        title={
          dialog === "assign"
            ? t("construction.defects.assignTitle")
            : dialog === "resolve"
              ? t("construction.defects.resolveTitle")
              : dialog === "verify"
                ? t("construction.defects.verifyTitle")
                : dialog === "reopen"
                  ? t("construction.defects.reopenTitle")
                  : t("construction.defects.statusTitle")
        }
        message={
          dialog === "resolve"
            ? t("construction.defects.resolve.hint")
            : dialog === "reopen"
              ? t("construction.defects.reopen.hint")
              : dialog === "verify" && !passed
                ? t("construction.defects.verify.failedHint")
                : undefined
        }
        danger={dialog === "status" && target?.to_status === "cancelled"}
        pending={pending}
        confirmDisabled={confirmDisabled}
        error={
          actionError === null || actionError === undefined ? null : errors.message(actionError)
        }
        confirmLabel={t("construction.common.confirm")}
        onConfirm={confirm}
        onCancel={closeDialog}
      >
        <div style={{ display: "grid", gap: 12 }}>
          {dialog === "assign" ? (
            <>
              {/* ID-и КОРБАР меравад, на ID-и узвият: `DefectAssignSerializer`
                  `User.objects` мехонад. Интихобкунандаи пурраи корбарон ба
                  иҷозати `membership.view` вобаста аст, ки прораб надорад —
                  бинобар ин майдони ID бо тавзеҳ дода мешавад. */}
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                {t("construction.defects.assignment.field.assignedTo")}
                <input
                  style={controlStyle(false)}
                  value={assignee}
                  onChange={(event) => setAssignee(event.target.value)}
                />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                {t("construction.defects.field.dueDate")}
                <input
                  type="date"
                  style={controlStyle(false)}
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </label>
            </>
          ) : null}

          {dialog === "verify" ? (
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
              <input
                type="checkbox"
                style={{ width: 16, height: 16, minWidth: 16, margin: 0 }}
                checked={passed}
                onChange={(event) => setPassed(event.target.checked)}
              />
              {t("construction.defects.verify.field.passed")}
            </label>
          ) : null}

          {dialog === "reopen" || (dialog === "status" && reasonRequired) ? (
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              {`${t("construction.common.reasonLabel")} *`}
              <textarea
                style={{ ...controlStyle(false), minHeight: 72 }}
                placeholder={t("construction.common.reasonPlaceholder")}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          ) : dialog === "status" ? (
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              {t("construction.common.reasonLabel")}
              <textarea
                style={{ ...controlStyle(false), minHeight: 72 }}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          ) : null}

          {dialog === "assign" || dialog === "resolve" || dialog === "verify" ? (
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              {t("construction.common.note")}
              <textarea
                style={{ ...controlStyle(false), minHeight: 72 }}
                value={note}
                onChange={(event) => setNote(event.target.value)}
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

export default function ConstructionDefectDetailPage() {
  const params = useParams<{ defectId: string }>();
  const defectId = typeof params.defectId === "string" ? params.defectId : "";
  return (
    <QualityGuard>
      <DefectDetailContent defectId={defectId} />
    </QualityGuard>
  );
}
