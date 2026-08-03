"use client";

// Гардиши ҳолати ҳуҷҷат: баррасӣ -> тасдиқ/рад -> барорад -> иваз -> бойгонӣ.
//
// *** ЧАРО ҲАМАИ АМАЛҲО ЯК КОМПОНЕНТАНД ***
// Ҳар шаш амал ҳамон се чизро мехоҳанд: `expected_version`, диалоги тасдиқ ва
// коркарди 409. Агар ҳар яке ҷудо менавишт, дер ё зуд яке аз онҳо
// `expected_version`-ро фаромӯш мекард — ва маҳз ҳамон амал маълумоти корбари
// дигарро хомӯшона мепӯшонд.
//
// *** ЧАРО РӮЙХАТИ АМАЛҲО АЗ ҲОЛАТ ВОБАСТА АСТ ***
// Матритсаи гузариш дар `services_document` аст ва сервер ҳамеша ҳақ аст.
// Вале тугмаи ҳамеша намоён ба корбар ваъдаи дурӯғ медиҳад: пахш -> 422.
// Ин ҷо рӯйхат аз ҳолати ҶОРӢ сохта мешавад, ва ҳамон рӯйхат дар шарҳи
// матритса сабт шудааст. Сервер ба ҳар ҳол месанҷад — ин танҳо UX аст.
//
// ИҶОЗАТҲО: `submit-review` -> `construction.manage`; `approve`/`reject`/
// `issue`/`supersede` -> `construction.approve`; `archive` ->
// `construction.archive` (айнан `views_document.required_permissions`).

import { useCallback, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { ConstructionDocument, ConstructionDocumentStatus } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  ConstructionDialog,
  ConstructionField,
  ConstructionVersionConflictDialog,
  controlStyle,
  parseManualIds,
  useConstructionError,
  useConstructionMutation,
} from "../../shared";
import { DOCS_PERMISSIONS } from "../constants";
import { useDocsText } from "../messages";

/** Амалҳои гардиш — калид ҳам барои i18n, ҳам барои `data-action`. */
export type DocumentAction =
  | "submitReview"
  | "approve"
  | "reject"
  | "issue"
  | "supersede"
  | "archive";

/**
 * Ҳолат -> амалҳои МУМКИН.
 *
 * Сарчашма: `services_document` (матритсаи гузариш). Рӯйхат қасдан МАҲДУД аст;
 * `superseded` ва `archived` ҳолатҳои ниҳоӣ мебошанд ва ҳеҷ амал надоранд.
 */
export const ACTIONS_BY_STATUS: Readonly<Record<ConstructionDocumentStatus, DocumentAction[]>> = {
  draft: ["submitReview", "archive"],
  under_review: ["approve", "reject"],
  approved: ["issue", "archive"],
  rejected: ["submitReview", "archive"],
  issued: ["supersede", "archive"],
  superseded: ["archive"],
  archived: [],
};

/** Иҷозати ҳар амал — АЙНАН харитаи `views_document.required_permissions`. */
export const ACTION_PERMISSIONS: Readonly<Record<DocumentAction, string>> = {
  submitReview: DOCS_PERMISSIONS.manage,
  approve: DOCS_PERMISSIONS.approve,
  reject: DOCS_PERMISSIONS.approve,
  issue: DOCS_PERMISSIONS.approve,
  supersede: DOCS_PERMISSIONS.approve,
  archive: DOCS_PERMISSIONS.archive,
};

const ACTION_LABEL_KEYS: Readonly<Record<DocumentAction, string>> = {
  submitReview: "construction.documents.action.submitReview",
  approve: "construction.documents.action.approve",
  reject: "construction.documents.action.reject",
  issue: "construction.documents.action.issue",
  supersede: "construction.documents.action.supersede",
  archive: "construction.documents.action.archive",
};

export interface DocumentWorkflowProps {
  document: ConstructionDocument;
  /** Пас аз ҳар амали муваффақ ҳуҷҷат аз нав хонда мешавад. */
  onChanged: () => void | Promise<unknown>;
}

export function DocumentWorkflow({ document: row, onChanged }: DocumentWorkflowProps) {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const dt = useDocsText();
  const errors = useConstructionError();

  const [action, setAction] = useState<DocumentAction | null>(null);
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [withComments, setWithComments] = useState(false);
  const [approversRaw, setApproversRaw] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [supersededBy, setSupersededBy] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [staleError, setStaleError] = useState<unknown>(null);

  const close = useCallback(() => {
    setAction(null);
    setReason("");
    setComment("");
    setWithComments(false);
    setApproversRaw("");
    setEffectiveDate("");
    setSupersededBy("");
    setLocalError(null);
  }, []);

  const run = useConstructionMutation<[DocumentAction], ConstructionDocument>(
    async (kind) => {
      // `expected_version` ҳамеша аз ҷавоби ОХИРИНи сервер меояд, ҳеҷ гоҳ бо
      // даст «афзоиш» дода намешавад.
      const version = row.row_version;
      const api = client.construction.documents;
      if (kind === "submitReview") {
        return api.submitReview(
          row.id,
          { expected_version: version, approver_ids: parseManualIds(approversRaw), reason },
          version
        );
      }
      if (kind === "approve") {
        return api.approve(
          row.id,
          { expected_version: version, comment, with_comments: withComments },
          version
        );
      }
      if (kind === "reject") {
        return api.reject(row.id, { expected_version: version, reason }, version);
      }
      if (kind === "issue") {
        return api.issue(
          row.id,
          {
            expected_version: version,
            // Санаи холӣ бояд `null` шавад, на `""`: `DateField` сатри холиро
            // ҳамчун хатои валидатсия мегирад.
            effective_date: effectiveDate === "" ? null : effectiveDate,
            reason,
          },
          version
        );
      }
      if (kind === "supersede") {
        return api.supersede(
          row.id,
          {
            expected_version: version,
            superseded_by: supersededBy === "" ? null : supersededBy,
            reason,
          },
          version
        );
      }
      return api.archive(row.id, { expected_version: version, reason }, version);
    },
    {
      onSuccess: () => {
        void onChanged();
        close();
      },
      onStale: (staleness) => setStaleError(staleness),
    }
  );

  const available = ACTIONS_BY_STATUS[row.status].filter((kind) =>
    hasPermission(ACTION_PERMISSIONS[kind])
  );

  const submit = () => {
    if (action === null) return;
    setLocalError(null);
    // Санҷиши МАҲАЛЛӢ танҳо он ҷо, ки сервер бе он паёми норавшан медиҳад.
    if (action === "reject" && reason.trim() === "") {
      setLocalError(t("construction.common.reasonRequired"));
      return;
    }
    if (action === "submitReview" && parseManualIds(approversRaw).length === 0) {
      setLocalError(t("construction.validation.required"));
      return;
    }
    void run.mutate(action);
  };

  const fieldErrors = errors.fieldErrors(run.error);

  return (
    <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
      {available.map((kind) => (
        <button
          key={kind}
          type="button"
          className="bhc-focusable"
          data-action={kind}
          onClick={() => {
            close();
            setAction(kind);
          }}
        >
          {t(ACTION_LABEL_KEYS[kind])}
        </button>
      ))}

      {available.length === 0 ? (
        <span className="muted" style={{ fontSize: 12 }}>
          {t("construction.common.none")}
        </span>
      ) : null}

      <ConstructionDialog
        open={action !== null}
        title={action === null ? "" : t(ACTION_LABEL_KEYS[action])}
        message={
          action === "issue"
            ? t("construction.documents.issueHint")
            : action === "supersede"
              ? t("construction.documents.supersedeHint")
              : action === "archive"
                ? t("construction.common.confirmArchive")
                : undefined
        }
        danger={action === "archive" || action === "supersede" || action === "reject"}
        confirmLabel={action === null ? undefined : t(ACTION_LABEL_KEYS[action])}
        pending={run.loading}
        error={
          localError ??
          (run.error !== null && !errors.isStale(run.error) ? errors.message(run.error) : null)
        }
        onConfirm={submit}
        onCancel={() => {
          if (run.loading) return;
          close();
        }}
      >
        {action === "submitReview" ? (
          <ConstructionField
            label={dt("construction.documents.approversLabel")}
            htmlFor="workflow-approvers"
            hint={dt("construction.documents.approversHint")}
            required
            error={fieldErrors.approver_ids}
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="workflow-approvers"
                rows={2}
                value={approversRaw}
                onChange={(event) => setApproversRaw(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>
        ) : null}

        {action === "approve" ? (
          <>
            <ConstructionField
              label={t("construction.documents.approval.field.comment")}
              htmlFor="workflow-comment"
              error={fieldErrors.comment}
            >
              {({ describedBy, invalid }) => (
                <textarea
                  id="workflow-comment"
                  rows={2}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  style={controlStyle(invalid)}
                />
              )}
            </ConstructionField>
            <label className="row" style={{ gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={withComments}
                onChange={(event) => setWithComments(event.target.checked)}
                style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
              />
              <span>{t("construction.decision.approved_with_comments")}</span>
            </label>
          </>
        ) : null}

        {action === "issue" ? (
          <ConstructionField
            label={t("construction.documents.field.effectiveDate")}
            htmlFor="workflow-effective-date"
            error={fieldErrors.effective_date}
          >
            {({ describedBy, invalid }) => (
              <input
                id="workflow-effective-date"
                type="date"
                value={effectiveDate}
                onChange={(event) => setEffectiveDate(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>
        ) : null}

        {action === "supersede" ? (
          <ConstructionField
            label={t("construction.documents.field.supersededBy")}
            htmlFor="workflow-superseded-by"
            hint={t("construction.common.optional")}
            error={fieldErrors.superseded_by}
          >
            {({ describedBy, invalid }) => (
              <input
                id="workflow-superseded-by"
                type="text"
                value={supersededBy}
                onChange={(event) => setSupersededBy(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>
        ) : null}

        {action !== null && action !== "approve" ? (
          <ConstructionField
            label={t("construction.common.reasonLabel")}
            htmlFor="workflow-reason"
            hint={
              action === "reject"
                ? t("construction.common.reasonRequired")
                : t("construction.common.optional")
            }
            required={action === "reject"}
            error={fieldErrors.reason}
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="workflow-reason"
                rows={2}
                value={reason}
                placeholder={t("construction.common.reasonPlaceholder")}
                onChange={(event) => setReason(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>
        ) : null}
      </ConstructionDialog>

      <ConstructionVersionConflictDialog
        error={staleError}
        onReload={() => onChanged()}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}
