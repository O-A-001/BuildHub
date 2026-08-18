"use client";

// Экрани як нуқс — `/field/defects/[id]`.
//
// =============================================================================
// *** АМАЛҲО АЗ `GET /{id}/allowed-actions/` МЕОЯНД — ВА ТАНҲО АЗ ОН ***
// =============================================================================
//
// Дар `packages/api-client/src/construction/defects.ts` ин ошкоро навишта
// шудааст: «Кадомаш дастрас аст — аз `allowedActions()` гирифта мешавад, на аз
// мантиқи frontend». Ин ҷо ҳамон қоида иҷро мешавад: рӯйхати амалҳо, ҳатмияти
// сабаб ва коди иҷозат — ҳамааш аз ҳамон дархост.
//
// Иҷозат: `verify` дар backend `construction.approve` мехоҳад
// (`EXTRA_PERMISSION_TARGETS`), ва прораб онро надорад. `FieldActionBar` тугмаро
// УМУМАН намесозад — на ғайрифаъол, на «хато баъди пахш». Ва боз: ин ҷо ҳеҷ
// рӯйхати «прораб чиро наметавонад» нест; экран танҳо `required_permission`-и
// сервер ва `hasPermission`-и сессияро муқоиса мекунад.
//
// =============================================================================
// *** ДУ ИСТИСНО ВА САБАБИ ҲАР ЯКЕ ***
// =============================================================================
//
// 1. `assign` аз навори умумӣ БЕРУН аст. Навор танҳо як майдон (сабаб) ҷамъ карда
//    метавонад, вале `DefectAssignSerializer` `assigned_to`-и ҲАТМӢ мехоҳад.
//    Ҳамон гейти иҷозат ба он низ ошкоро гузошта шудааст — ҳамон
//    `required_permission`-и сатри сервер.
//
// 2. Барои `resolve` ҳатмияти шарҳ ҲИСОБ мешавад ва ин ягона ҷоест, ки экран ба
//    `requires_reason`-и сервер чизе илова мекунад. Сабаб:
//    `services_defect.resolve_defect` «далели БАЪД Ё шарҳ»-ро талаб мекунад,
//    вале `allowed_actions_detail` инро гуфта наметавонад — он танҳо ҳолатро
//    мебинад, на далелҳоро. Мо далелҳоро аллакай хондаем
//    (`GET /{id}/evidence/`), яъне ҷавоб дар ДАСТИ мост ва он низ аз СЕРВЕР
//    омадааст. Бе ин ҳисоб прораб «Ҳал шуд»-ро мезад, даҳ сония интизор мешуд ва
//    422 мегирифт — маҳз он рафтуомаде, ки §«санҷиш дар мизоҷ» манъ мекунад.

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { formatDate, formatDateTime } from "@buildhub/i18n";
import type {
  ConstructionDefect,
  DefectAllowedAction,
  DefectEvidence,
  DefectEvidenceKind,
  DefectHistoryEntry,
  UUID,
} from "@buildhub/types";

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
  FieldStatusBadge,
  readFieldPresignedUpload,
  resolveFieldDefectsApi,
  useFieldErrorText,
  useFieldMutation,
  useFieldQuery,
  type FieldDefectsApi,
  type FieldServerAction,
} from "./reporting-shared";

const SEVERITY_TONES = {
  low: "neutral",
  medium: "info",
  high: "warning",
  critical: "danger",
} as const;

export interface FieldDefectDetailViewProps {
  defectId: UUID;
}

interface DefectBundle {
  defect: ConstructionDefect;
  actions: readonly DefectAllowedAction[];
  evidence: readonly DefectEvidence[];
  history: readonly DefectHistoryEntry[];
}

export function FieldDefectDetailView({ defectId }: FieldDefectDetailViewProps) {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const online = useOnline();
  const errorText = useFieldErrorText();

  const api = useMemo(() => resolveFieldDefectsApi(client), [client]);

  const query = useFieldQuery<DefectBundle>(
    api !== null
      ? async () => {
          // Чор дархост ПАРАЛЛЕЛ мераванд: пай дар пай онҳо дар шабакаи 3G
          // чор рафтуомад мешуданд ва экран якуним сония дертар мекушода мешуд.
          const [defect, actions, evidence, history] = await Promise.all([
            api.defects.get(defectId),
            api.defects.allowedActions(defectId),
            api.defects.listEvidence(defectId),
            api.defects.history(defectId),
          ]);
          return { defect, actions, evidence, history };
        }
      : null,
    [api, defectId]
  );

  const bundle = query.data;
  const defect = bundle?.defect ?? null;

  const transition = useFieldMutation();
  const assign = useFieldMutation();

  // --- «Ҳал шуд» бе далели БАЪД шарҳро ҳатмӣ мекунад (ниг. сарлавҳаи файл) ---
  const hasAfterEvidence = (bundle?.evidence ?? []).some((row) => row.kind === "after");

  const barActions: readonly FieldServerAction[] = useMemo(() => {
    const rows = bundle?.actions ?? [];
    return rows
      .filter((row) => row.action !== "assign")
      .map((row) => ({
        key: row.action === "status" ? `status:${row.to_status}` : row.action,
        label:
          row.action === "status"
            ? `${t("field.defect.action.status")}: ${t(`field.defect.status.${row.to_status}`)}`
            : t(`field.defect.action.${row.action}`),
        requiresReason:
          row.requires_reason || (row.action === "resolve" && !hasAfterEvidence),
        requiredPermission:
          typeof row.required_permission === "string" ? row.required_permission : "",
        danger: row.to_status === "rejected" || row.to_status === "cancelled",
      }));
  }, [bundle, hasAfterEvidence, t]);

  const assignAction = (bundle?.actions ?? []).find((row) => row.action === "assign") ?? null;
  const canAssign =
    assignAction !== null &&
    (assignAction.required_permission === "" ||
      typeof assignAction.required_permission !== "string" ||
      hasPermission(assignAction.required_permission));

  const onRunAction = useCallback(
    (action: FieldServerAction, reason: string) => {
      if (api === null || defect === null) return;
      const version = defect.row_version;
      void transition
        .run(async () => {
          if (action.key.startsWith("status:")) {
            const target = action.key.slice("status:".length);
            return api.defects.changeStatus(
              defect.id,
              {
                expected_version: version,
                to_status: target as ConstructionDefect["status"],
                ...(reason === "" ? {} : { reason }),
              },
              version
            );
          }
          switch (action.key) {
            case "resolve":
              return api.defects.resolve(
                defect.id,
                { expected_version: version, note: reason },
                version
              );
            case "verify":
              return api.defects.verify(
                defect.id,
                { expected_version: version, passed: true, note: reason },
                version
              );
            case "reopen":
              return api.defects.reopen(
                defect.id,
                { expected_version: version, reason },
                version
              );
            default:
              throw new Error(`unmapped defect action: ${action.key}`);
          }
        })
        .then((ok) => {
          if (ok) query.reload();
        });
    },
    [api, defect, query, transition]
  );

  // --- таъини масъул ---
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignee, setAssignee] = useState("");
  const [assignDue, setAssignDue] = useState("");
  const [assignNote, setAssignNote] = useState("");
  const [assignError, setAssignError] = useState<string | undefined>(undefined);

  const onAssign = useCallback(() => {
    if (api === null || defect === null) return;
    if (assignee.trim() === "") {
      setAssignError(t("field.defect.assigneeRequired"));
      return;
    }
    setAssignError(undefined);
    const version = defect.row_version;
    void assign
      .run(() =>
        api.defects.assign(
          defect.id,
          {
            expected_version: version,
            assigned_to: assignee.trim(),
            ...(assignDue === "" ? {} : { due_date: assignDue }),
            ...(assignNote.trim() === "" ? {} : { note: assignNote.trim() }),
          },
          version
        )
      )
      .then((ok) => {
        if (ok) {
          setAssignOpen(false);
          query.reload();
        }
      });
  }, [api, assign, assignDue, assignNote, assignee, defect, query, t]);

  if (api === null) {
    return (
      <>
        <FieldPageHeader title={t("field.defect.title")} />
        <FieldApiMissing />
      </>
    );
  }

  if (query.loading) {
    return (
      <>
        <FieldPageHeader title={t("field.defect.title")} />
        <FieldLoadingState />
      </>
    );
  }

  if (query.error !== null || bundle === null || defect === null) {
    return (
      <>
        <FieldPageHeader title={t("field.defect.title")} />
        <FieldErrorState message={errorText(query.error)} onRetry={query.reload} />
      </>
    );
  }

  return (
    <>
      <FieldPageHeader
        title={defect.title}
        action={<FieldStatusBadge code={defect.status} namespace="field.defect.status" />}
      />

      <FieldSection title={t("field.reporting.status")}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <FieldBadge
            tone={SEVERITY_TONES[defect.severity]}
            label={t(`field.defect.severity.${defect.severity}`)}
          />
          {defect.is_overdue ? <FieldBadge tone="danger" label={t("field.defect.overdue")} /> : null}
        </div>
        {defect.description === "" ? null : (
          <p style={{ margin: "0 0 8px", fontSize: 14 }}>{defect.description}</p>
        )}
        <p style={{ margin: "0 0 4px", fontSize: 13, color: fieldColors.textMuted }}>
          {t("field.reporting.location")}:{" "}
          {defect.location_label === "" ? defect.location : defect.location_label}
        </p>
        {defect.short_code === "" ? null : (
          <p style={{ margin: "0 0 4px", fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.defect.shortCode")}: <code style={{ userSelect: "all" }}>{defect.short_code}</code>
          </p>
        )}
        {defect.due_date === null ? null : (
          <p style={{ margin: "0 0 4px", fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.defect.dueDate")}: {formatDate(locale, defect.due_date)}
          </p>
        )}
        {defect.assigned_to_name === "" ? null : (
          <p style={{ margin: "0 0 4px", fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.defect.assignee")}: {defect.assigned_to_name}
          </p>
        )}
        {defect.source_inspection === null ? null : (
          <p style={{ margin: "0 0 4px", fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.defect.sourceInspection")}: {defect.source_inspection}
          </p>
        )}
        {defect.resolution_note === "" ? null : (
          <p style={{ margin: "8px 0 0", fontSize: 14 }}>
            {t("field.defect.resolutionNote")}: {defect.resolution_note}
          </p>
        )}
      </FieldSection>

      {/* --- сурат «то» ва «баъд» --- */}
      <FieldSection title={t("field.reporting.photo")}>
        {/*
          Ду панели ҶУДО, на як панел бо интихобгари навъ: «то» ва «баъд»
          маънои ҲУҚУҚӢ доранд (акти таҳвил маҳз ба далели «баъд» такя мекунад)
          ва як зарбаи нодуруст дар интихобгар онҳоро ҷой иваз мекард.
        */}
        <p style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 600, color: fieldColors.textMuted }}>
          {t("field.defect.evidenceBefore")}
        </p>
        <DefectEvidencePicker
          api={api}
          defectId={defect.id}
          kind="before"
          online={online}
          onUploaded={query.reload}
        />
        <p
          style={{
            margin: "12px 0 6px",
            fontSize: 13,
            fontWeight: 600,
            color: fieldColors.textMuted,
          }}
        >
          {t("field.defect.evidenceAfter")}
        </p>
        <DefectEvidencePicker
          api={api}
          defectId={defect.id}
          kind="after"
          online={online}
          onUploaded={query.reload}
        />
        {bundle.evidence.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.common.empty")}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
            {bundle.evidence.map((row) => (
              <li key={row.id} style={{ fontSize: 13 }}>
                {row.kind === "before"
                  ? t("field.defect.evidenceBefore")
                  : t("field.defect.evidenceAfter")}
                : {row.file_name === "" ? row.id : row.file_name}
              </li>
            ))}
          </ul>
        )}
      </FieldSection>

      {/* --- таъини масъул: майдони иловагӣ, бинобар ин навори алоҳида --- */}
      {canAssign ? (
        <FieldSection title={t("field.defect.action.assign")}>
          <button
            type="button"
            className="bhfl-btn"
            data-action="assign"
            disabled={!online || assign.status === "pending"}
            onClick={() => {
              setAssignee(defect.assigned_to ?? "");
              setAssignDue(defect.due_date ?? "");
              setAssignNote("");
              setAssignError(undefined);
              setAssignOpen(true);
            }}
          >
            {t("field.defect.action.assign")}
          </button>
        </FieldSection>
      ) : null}

      <FieldActionBar
        actions={barActions}
        hasPermission={hasPermission}
        onRun={onRunAction}
        pending={transition.status === "pending"}
        error={transition.status === "error" ? errorText(transition.error) : null}
        offline={!online}
      />

      {/* --- таърих --- */}
      <FieldSection title={t("field.reporting.history")}>
        {bundle.history.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.reporting.historyEmpty")}
          </p>
        ) : (
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
            {bundle.history.map((row) => (
              <li
                key={row.id}
                style={{ borderInlineStart: `3px solid ${fieldColors.border}`, paddingInlineStart: 10 }}
              >
                <p style={{ margin: 0, fontSize: 13 }}>
                  {row.from_status === ""
                    ? t(`field.defect.status.${row.to_status}`)
                    : `${t(`field.defect.status.${row.from_status}`)} → ${t(
                        `field.defect.status.${row.to_status}`
                      )}`}
                </p>
                <p style={{ margin: 0, fontSize: 12, color: fieldColors.textMuted }}>
                  <time dateTime={row.occurred_at}>{formatDateTime(locale, row.occurred_at)}</time>
                  {row.changed_by_name === "" ? null : ` · ${row.changed_by_name}`}
                </p>
                {row.reason === "" ? null : (
                  <p style={{ margin: 0, fontSize: 13 }}>{row.reason}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </FieldSection>

      <FieldDialog
        open={assignOpen}
        title={t("field.defect.action.assign")}
        confirmLabel={t("field.reporting.confirm")}
        cancelLabel={t("field.reporting.cancel")}
        pending={assign.status === "pending"}
        error={assignError ?? (assign.status === "error" ? errorText(assign.error) : null)}
        onConfirm={onAssign}
        onCancel={() => setAssignOpen(false)}
      >
        <FieldFormField label={t("field.defect.assignee")} htmlFor="bhfl-dd-assignee" required>
          {({ describedBy, invalid }) => (
            <input
              id="bhfl-dd-assignee"
              className="bhfl-input"
              value={assignee}
              aria-required="true"
              aria-invalid={invalid ? true : undefined}
              aria-describedby={describedBy}
              onChange={(event) => setAssignee(event.target.value)}
            />
          )}
        </FieldFormField>
        <FieldFormField label={t("field.defect.dueDate")} htmlFor="bhfl-dd-assign-due">
          {() => (
            <input
              id="bhfl-dd-assign-due"
              type="date"
              className="bhfl-input"
              value={assignDue}
              onChange={(event) => setAssignDue(event.target.value)}
            />
          )}
        </FieldFormField>
        <FieldFormField label={t("field.reporting.note")} htmlFor="bhfl-dd-assign-note">
          {() => (
            <textarea
              id="bhfl-dd-assign-note"
              className="bhfl-input"
              rows={2}
              value={assignNote}
              onChange={(event) => setAssignNote(event.target.value)}
            />
          )}
        </FieldFormField>
      </FieldDialog>

      <FieldConflictDialog
        error={transition.status === "error" ? transition.error : assign.error}
        onReload={() => {
          transition.reset();
          assign.reset();
          query.reload();
        }}
        onDismiss={() => {
          transition.reset();
          assign.reset();
        }}
      />
    </>
  );
}

interface DefectEvidencePickerProps {
  api: FieldDefectsApi;
  defectId: UUID;
  kind: DefectEvidenceKind;
  online: boolean;
  onUploaded: () => void;
}

/**
 * Далели суратии нуқс.
 *
 * Дар ин домен ҲАРДУ қадам `expected_version` НАМЕХОҲАНД: сатри нуқс даст
 * намехӯрад ва далел сатри мустақил аст (`DefectEvidenceUploadSerializer` ва
 * `DefectEvidenceCompleteSerializer` онро надоранд). Ин ягона домени сохтмон
 * аст, ки чунин рафтор дорад — маҳз аз ин рӯ ҷараёни он ин ҷо алоҳида навишта
 * мешавад ва бо санҷиш омехта намегардад.
 */
function DefectEvidencePicker({
  api,
  defectId,
  kind,
  online,
  onUploaded,
}: DefectEvidencePickerProps) {
  const uploader = useMemo<FieldPhotoUploader>(
    () => ({
      async begin(input) {
        const response = await api.defects.requestEvidenceUpload(defectId, {
          kind,
          filename: input.filename,
          content_type: input.contentType,
          size: input.size,
        });
        const upload = readFieldPresignedUpload(response.upload);
        if (upload === null) throw new Error("presigned upload is missing a url");
        return { attachmentId: response.evidence.id, upload };
      },
      async complete(attachmentId) {
        await api.defects.completeEvidence(defectId, attachmentId, {});
      },
    }),
    [api, defectId, kind]
  );

  return <FieldPhotoPicker uploader={uploader} online={online} onUploaded={onUploaded} />;
}

export default FieldDefectDetailView;
