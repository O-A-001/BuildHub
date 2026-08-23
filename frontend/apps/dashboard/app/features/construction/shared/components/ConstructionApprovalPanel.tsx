"use client";

// Панели тасдиқ/рад (пешрафт, санҷиш, ҳисоботи рӯзона, ҳуҷҷат).
//
// Дар модули сохтмон чор ҷараёни тасдиқ ҳаст ва ҳамаи онҳо ҳамон шаклро
// доранд: рӯйхати append-only-и қарорҳо + ду амал. Шакли қарор дар
// `contracts.ts:ConstructionApprovalRecord` нормализатсия шудааст, зеро дар
// backend номҳо фарқ мекунанд (`note` бар зидди `comment`, `decided_by` бар
// зидди `approver`).
//
// *** ЧАРО САБАБИ РАД ҲАТМӢ АСТ ***
// Ин на «зебоӣ», балки қоидаи backend аст:
// `serializers_progress.ProgressRejectSerializer` сатри холиро рад мекунад
// («Сабаб холӣ буда наметавонад.»). Агар мо онро танҳо ба сервер мефиристодем,
// корбар пас аз ду клик хатои 400-и умумиро мегирифт ва намедонист, кадом
// майдон айбдор аст. Ин ҷо санҷиш МАҲАЛЛӢ аст ва хато дар назди худи майдон бо
// `aria-describedby` пайваст мешавад (§28).
//
// *** ИҶОЗАТ ***
// Панел ҳеҷ иҷозатро ХУДАШ намесанҷад. Саҳифа `useHasPermission("construction.approve")`
// -ро месанҷад ва `canApprove`/`canReject` медиҳад — ҳамон қоидаи «сервер
// ҳамеша ҳокими охирин».

import { useCallback, useId, useState } from "react";
import type { CSSProperties } from "react";
import { formatDateTime } from "@buildhub/i18n";
import { useLocale } from "../../../../locale";
import type { ConstructionApprovalRecord } from "../contracts";
import {
  CONSTRUCTION_STATUS_TONES,
  CONSTRUCTION_TONES,
  constructionColors,
  panelStyle,
  toneFromMap,
} from "../styles";
import { ConstructionDialog } from "./ConstructionDialog";
import { ConstructionEmptyState, ConstructionField, controlStyle } from "./primitives";
import { ConstructionStatusBadge } from "./ConstructionStatusBadge";

export type ConstructionDecision = "approved" | "rejected";

export interface ConstructionApprovalPanelProps {
  /** Таърихи қарорҳо (append-only, навтарин аввал). */
  records: readonly ConstructionApprovalRecord[];
  /** Ҳолати ҶОРИИ объект — то корбар донад, ки ҳоло чӣ гуна аст. */
  currentStatus?: string | null;
  statusNamespace?: string;
  canApprove?: boolean;
  canReject?: boolean;
  /**
   * Худи амал. Аз `useConstructionMutation` меояд, бинобар ин submit-и
   * дукарата дар ҳамон ҷо баста мешавад; ин ҷо `pending` танҳо UI-ро мебандад.
   */
  onDecide?: (decision: ConstructionDecision, note: string) => void | Promise<unknown>;
  pending?: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда (аз `useConstructionError().message`). */
  error?: string | null;
  /** Матни огоҳӣ, масалан «Банди критикӣ афтод — тасдиқ манъ аст». */
  warning?: string | null;
  /** Сабаб ҳангоми ТАСДИҚ низ ҳатмӣ бошад (баъзе ҷараёнҳо инро талаб мекунанд). */
  requireNoteOnApprove?: boolean;
  label?: string;
  style?: CSSProperties;
}

export function ConstructionApprovalPanel({
  records,
  currentStatus,
  statusNamespace = "construction.status",
  canApprove = false,
  canReject = false,
  onDecide,
  pending = false,
  error = null,
  warning = null,
  requireNoteOnApprove = false,
  label,
  style,
}: ConstructionApprovalPanelProps) {
  const { locale, t } = useLocale();
  const generatedId = useId();
  const noteId = `construction-approval-note-${generatedId}`;

  const [decision, setDecision] = useState<ConstructionDecision | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | undefined>(undefined);

  const regionLabel = label ?? t("construction.approval.title");

  const open = useCallback((next: ConstructionDecision) => {
    setDecision(next);
    setNote("");
    setNoteError(undefined);
  }, []);

  const close = useCallback(() => {
    if (pending) return;
    setDecision(null);
    setNoteError(undefined);
  }, [pending]);

  const confirm = useCallback(() => {
    if (decision === null || onDecide === undefined) return;

    const trimmed = note.trim();
    const noteRequired = decision === "rejected" || requireNoteOnApprove;
    if (noteRequired && trimmed === "") {
      // Санҷиши МАҲАЛЛӢ: сервер ҳамон чизро талаб мекунад, вале рафтуомади
      // беҳуда ва хатои умумии 400-ро сарфа мекунем.
      setNoteError(t("construction.validation.reasonRequired"));
      return;
    }

    setNoteError(undefined);
    void onDecide(decision, trimmed);
  }, [decision, note, onDecide, requireNoteOnApprove, t]);

  const noteRequired = decision === "rejected" || requireNoteOnApprove;

  return (
    <section aria-label={regionLabel} className="stack" style={{ ...panelStyle, gap: 12, ...style }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{regionLabel}</h2>
        {currentStatus ? (
          <ConstructionStatusBadge code={currentStatus} namespace={statusNamespace} />
        ) : null}
      </div>

      {warning ? (
        // `role="alert"`: огоҳӣ одатан пас аз дархост пайдо мешавад ва бе эълон
        // корбари screen reader онро намедид.
        <p role="alert" style={{ margin: 0, fontWeight: 600, color: constructionColors.danger }}>
          {warning}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="error" style={{ margin: 0 }}>
          {error}
        </p>
      ) : null}

      {records.length === 0 ? (
        <ConstructionEmptyState
          compact
          title={t("construction.approval.empty")}
          hint={t("construction.approval.emptyHint")}
        />
      ) : (
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
          {records.map((record) => (
            <li
              key={record.id}
              data-decision={record.decision}
              className="stack"
              style={{
                gap: 4,
                // Тасмаи 3px бо ранги қарор — такрори визуалии плейти матнӣ.
                borderLeft: `3px solid ${
                  CONSTRUCTION_TONES[toneFromMap(CONSTRUCTION_STATUS_TONES, record.decision)].dot
                }`,
                paddingLeft: 12,
              }}
            >
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <ConstructionStatusBadge
                  code={record.decision}
                  namespace="construction.decision"
                />
                {record.detail === "" ? null : (
                  <span className="muted" style={{ fontSize: 12 }}>
                    {record.detail}
                  </span>
                )}
              </div>

              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                <span>
                  {record.decidedByName === ""
                    ? t("construction.approval.unknownApprover")
                    : record.decidedByName}
                </span>
                {record.decidedAt ? (
                  <>
                    {" · "}
                    <time dateTime={record.decidedAt}>
                      {formatDateTime(locale, record.decidedAt)}
                    </time>
                  </>
                ) : null}
              </p>

              {record.note === "" ? null : (
                <p style={{ margin: 0, fontSize: 13 }}>{record.note}</p>
              )}
            </li>
          ))}
        </ol>
      )}

      {onDecide && (canApprove || canReject) ? (
        <div className="row" style={{ gap: 8 }}>
          {canApprove ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              disabled={pending}
              onClick={() => open("approved")}
            >
              {t("construction.approval.approve")}
            </button>
          ) : null}
          {canReject ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              disabled={pending}
              onClick={() => open("rejected")}
            >
              {t("construction.approval.reject")}
            </button>
          ) : null}
        </div>
      ) : null}

      <ConstructionDialog
        open={decision !== null}
        title={
          decision === "rejected"
            ? t("construction.approval.rejectTitle")
            : t("construction.approval.approveTitle")
        }
        message={
          decision === "rejected"
            ? t("construction.approval.rejectMessage")
            : t("construction.approval.approveMessage")
        }
        danger={decision === "rejected"}
        pending={pending}
        error={error}
        confirmLabel={
          decision === "rejected"
            ? t("construction.approval.reject")
            : t("construction.approval.approve")
        }
        onConfirm={confirm}
        onCancel={close}
      >
        <ConstructionField
          label={t("construction.approval.note")}
          htmlFor={noteId}
          hint={noteRequired ? undefined : t("construction.approval.noteOptional")}
          error={noteError}
          required={noteRequired}
        >
          {({ describedBy, invalid, required }) => (
            <textarea
              id={noteId}
              rows={3}
              value={note}
              disabled={pending}
              aria-describedby={describedBy}
              aria-required={required ? true : undefined}
              aria-invalid={invalid ? true : undefined}
              onChange={(event) => setNote(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>
      </ConstructionDialog>
    </section>
  );
}

export default ConstructionApprovalPanel;
