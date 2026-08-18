"use client";

// Экрани «Пешрафт» — `/field/progress`.
//
// =============================================================================
// *** ЧАРО ТУГМАИ «ТАСДИҚ» ИН ҶО ҲЕҶ ГОҲ ПАЙДО НАМЕШАВАД ***
// =============================================================================
//
// `services_progress.transition_extra_permission` тасдиқ ва бозгардониро аз
// `construction.manage` ҶУДО мекунад ва ба онҳо `construction.approve` мемонад.
// Ҷудоӣ маънои корӣ дорад: «худам кор кардам, худам қабул кардам» манъ аст.
// Прораб `construction.approve` НАДОРАД.
//
// Экран ин қоидаро ХУДАШ намедонад ва наметавонад донад — он аз ҳар гузариши
// сервер `required_permission`-ро мегирад ва тугмаро танҳо он вақт месозад, ки
// `hasPermission(code)` рост бошад (`FieldActionBar`). Натиҷа ҳамон аст, вале
// сабабаш ДУРУСТ аст: рӯзе, ки ширкат ба прораб ҳуқуқи тасдиқ диҳад, тугма
// худ ба худ пайдо мешавад ва ҳеҷ сатри код тағйир намеёбад.
//
// Ба ҷои тугмаи мурда ҳолати ВОҚЕӢ намоён аст: `submitted` = «дар интизори
// тасдиқ». Прораб бояд бидонад, ки кораш рафт ва акнун навбати сардор аст.
//
// =============================================================================
// *** ЧАРО ЭЪЛОН ВА СУПОРИДАН ДУ ДАРХОСТИ ҶУДОАНД ***
// =============================================================================
//
// `POST /progress-updates/` сатрро дар ҳолати `draft` месозад ва
// `POST /{id}/submit/` онро ба `submitted` мебарад. Онҳоро дар як тугма
// «якҷоя» кардан васваса аст, вале хатари воқеӣ дорад: агар зинаи дуюм афтад
// (шабака), сатр дар `draft` мемонад ва корбар бояд онро БУБИНАД, вагарна ӯ
// «фиристодам» мегӯяд ва сардор ҳеҷ чиз намебинад. Аз ин рӯ рӯйхат ҳамаи
// эълонҳоро бо ҳолати ҳақиқии онҳо нишон медиҳад ва «Супоридан» аз ҳамон
// рӯйхати `allowed_transitions`-и сервер меояд.

import { useCallback, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { formatDateTime } from "@buildhub/i18n";
import {
  PROGRESS_METHODS,
  type ProgressMethod,
  type ProgressUpdate,
  type ProgressUpdateCreateBody,
  type WbsNode,
} from "@buildhub/types";

import { useLocale } from "../../../locale";
import {
  FieldEmptyState,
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
  FieldFormField,
  FieldSection,
  FieldStatusBadge,
  readFieldPresignedUpload,
  resolveFieldProgressApi,
  useFieldErrorText,
  useFieldMutation,
  useFieldProjectOptions,
  useFieldQuery,
  type FieldProgressApi,
  type FieldServerAction,
} from "./reporting-shared";

/** Фоиз бояд рақами 0…100 бошад — санҷиши МАҲАЛЛӢ пеш аз дархост. */
export function isValidPercent(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === "") return false;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100;
}

export function FieldProgressView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const online = useOnline();
  const errorText = useFieldErrorText();

  const api = useMemo(() => resolveFieldProgressApi(client), [client]);
  const projects = useFieldProjectOptions(client, api !== null);

  const [project, setProject] = useState("");

  // --- рӯйхати гиреҳҳои WBS ---
  const nodes = useFieldQuery<readonly WbsNode[]>(
    api !== null && project !== ""
      ? async () => {
          const page = await api.wbs.list({ project, page_size: 200 });
          return page.results;
        }
      : null,
    [api, project]
  );

  // --- рӯйхати эълонҳо ---
  const updates = useFieldQuery<readonly ProgressUpdate[]>(
    api !== null && project !== ""
      ? async () => {
          const page = await api.progress.list({ project, page_size: 25, ordering: "-reported_at" });
          return page.results;
        }
      : null,
    [api, project]
  );

  // --- форма ---
  const [wbsNode, setWbsNode] = useState("");
  const [location, setLocation] = useState("");
  const [taskId, setTaskId] = useState("");
  const [method, setMethod] = useState<ProgressMethod>("percent");
  const [percent, setPercent] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<Record<string, string>>({});

  const create = useFieldMutation();
  const transition = useFieldMutation();

  const onCreate = useCallback(async () => {
    if (api === null) return;
    // Санҷиши МАҲАЛЛӢ: `wbs_node` ҳатмист ва фоиз бояд дар доира бошад. Бе он
    // корбар дар шабакаи заиф даҳ сония интизор мешуд, то 400-и умумиро бинад.
    const errors: Record<string, string> = {};
    if (wbsNode.trim() === "") errors.wbs_node = t("field.progress.wbsNodeRequired");
    if (!isValidPercent(percent)) errors.percent = t("field.progress.percentRange");
    setFormError(errors);
    if (Object.keys(errors).length > 0) return;

    const body: ProgressUpdateCreateBody = {
      wbs_node: wbsNode.trim(),
      method,
      percent: percent.trim(),
      note: note.trim(),
      ...(location.trim() === "" ? {} : { location: location.trim() }),
      ...(taskId.trim() === "" ? {} : { task_id: taskId.trim() }),
    };

    const ok = await create.run(async () => {
      const row = await api.progress.create(body);
      // Зинаи дуюм ҶУДОСТ ва ошкоро: агар он афтад, сатр дар `draft` мемонад ва
      // дар рӯйхат бо ҳамон ҳолат намоён мешавад — ҳеҷ ваъдаи дурӯғ.
      return api.progress.submit(row.id, row.row_version);
    });
    if (ok) {
      setPercent("");
      setNote("");
      updates.reload();
    }
  }, [api, create, location, method, note, percent, t, taskId, updates, wbsNode]);

  const onRunAction = useCallback(
    (row: ProgressUpdate) => (action: FieldServerAction, reason: string) => {
      if (api === null) return;
      void transition
        .run(async () => {
          switch (action.key) {
            case "submitted":
              return api.progress.submit(row.id, row.row_version);
            default:
              // Тасдиқ, рад ва бозгардонӣ аз экрани майдонӣ намераванд: онҳо
              // `construction.approve` мехоҳанд ва `FieldActionBar` тугмаро
              // умуман намесозад. Агар рӯзе иҷозат дода шавад, роҳ ин ҷо илова
              // мешавад — то он рӯз дархости нимкора нафиристодан беҳтар аст.
              throw new Error(`unmapped progress transition: ${action.key}`);
          }
        })
        .then((ok) => {
          if (ok) updates.reload();
        });
    },
    [api, transition, updates]
  );

  if (api === null) {
    return (
      <>
        <FieldPageHeader title={t("field.progress.title")} />
        <FieldApiMissing />
      </>
    );
  }

  const nodeOptions = nodes.data ?? [];

  return (
    <>
      <FieldPageHeader title={t("field.progress.title")} />

      <FieldSection title={t("field.progress.create")}>
        <FieldFormField
          label={t("field.reporting.project")}
          htmlFor="bhfl-pg-project"
          required
          hint={projects.failed ? t("field.reporting.lookupFailed") : undefined}
        >
          {({ describedBy }) =>
            projects.failed ? (
              <input
                id="bhfl-pg-project"
                className="bhfl-input"
                value={project}
                aria-describedby={describedBy}
                onChange={(event) => setProject(event.target.value)}
              />
            ) : (
              <select
                id="bhfl-pg-project"
                className="bhfl-input"
                value={project}
                aria-describedby={describedBy}
                onChange={(event) => setProject(event.target.value)}
              >
                <option value="">{t("field.reporting.select")}</option>
                {projects.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            )
          }
        </FieldFormField>

        <FieldFormField
          label={t("field.progress.wbsNode")}
          htmlFor="bhfl-pg-node"
          required
          error={formError.wbs_node}
          hint={nodes.error !== null ? t("field.reporting.lookupFailed") : undefined}
        >
          {({ describedBy, invalid }) =>
            nodes.error !== null ? (
              <input
                id="bhfl-pg-node"
                className="bhfl-input"
                value={wbsNode}
                aria-required="true"
                aria-invalid={invalid ? true : undefined}
                aria-describedby={describedBy}
                onChange={(event) => setWbsNode(event.target.value)}
              />
            ) : (
              <select
                id="bhfl-pg-node"
                className="bhfl-input"
                value={wbsNode}
                aria-required="true"
                aria-invalid={invalid ? true : undefined}
                aria-describedby={describedBy}
                onChange={(event) => setWbsNode(event.target.value)}
              >
                <option value="">{t("field.reporting.select")}</option>
                {nodeOptions.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.code === "" ? node.name : `${node.code} · ${node.name}`}
                  </option>
                ))}
              </select>
            )
          }
        </FieldFormField>

        <FieldFormField label={t("field.progress.method")} htmlFor="bhfl-pg-method">
          {() => (
            <select
              id="bhfl-pg-method"
              className="bhfl-input"
              value={method}
              onChange={(event) => setMethod(event.target.value as ProgressMethod)}
            >
              {PROGRESS_METHODS.map((code) => (
                <option key={code} value={code}>
                  {t(`field.progress.method.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FieldFormField>

        <FieldFormField
          label={t("field.progress.percent")}
          htmlFor="bhfl-pg-percent"
          required
          error={formError.percent}
        >
          {({ describedBy, invalid }) => (
            <input
              id="bhfl-pg-percent"
              className="bhfl-input"
              inputMode="decimal"
              value={percent}
              aria-required="true"
              aria-invalid={invalid ? true : undefined}
              aria-describedby={describedBy}
              onChange={(event) => setPercent(event.target.value)}
            />
          )}
        </FieldFormField>

        <FieldFormField label={t("field.reporting.location")} htmlFor="bhfl-pg-location">
          {() => (
            <input
              id="bhfl-pg-location"
              className="bhfl-input"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
            />
          )}
        </FieldFormField>

        <FieldFormField label={t("field.progress.taskId")} htmlFor="bhfl-pg-task">
          {() => (
            <input
              id="bhfl-pg-task"
              className="bhfl-input"
              value={taskId}
              onChange={(event) => setTaskId(event.target.value)}
            />
          )}
        </FieldFormField>

        <FieldFormField label={t("field.reporting.note")} htmlFor="bhfl-pg-note">
          {() => (
            <textarea
              id="bhfl-pg-note"
              className="bhfl-input"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </FieldFormField>

        <button
          type="button"
          className="bhfl-btn bhfl-btn-primary"
          disabled={project === "" || create.status === "pending" || !online}
          onClick={() => void onCreate()}
        >
          {create.status === "pending" ? t("field.reporting.sending") : t("field.progress.create")}
        </button>

        {/* «Фиристода шуд» ТАНҲО баъди ҷавоби муваффақи сервер. */}
        {create.status === "done" ? (
          <p role="status" style={{ margin: "8px 0 0", fontSize: 13, color: fieldColors.positive }}>
            {t("field.reporting.sent")}
          </p>
        ) : null}
        {create.status === "error" ? (
          <p role="alert" style={{ margin: "8px 0 0", fontSize: 13, fontWeight: 600, color: fieldColors.danger }}>
            {errorText(create.error)}
          </p>
        ) : null}
        {online ? null : (
          <p role="status" style={{ margin: "8px 0 0", fontSize: 13, color: fieldColors.warning }}>
            <strong>{t("field.reporting.offlineAction")}</strong>{" "}
            {t("field.reporting.offlineActionHint")}
          </p>
        )}
      </FieldSection>

      {project === "" ? (
        <FieldEmptyState
          title={t("field.reporting.projectRequired")}
          hint={t("field.progress.emptyHint")}
        />
      ) : updates.loading ? (
        <FieldLoadingState />
      ) : updates.error !== null ? (
        <FieldErrorState message={errorText(updates.error)} onRetry={updates.reload} />
      ) : (updates.data ?? []).length === 0 ? (
        <FieldEmptyState title={t("field.progress.empty")} hint={t("field.progress.emptyHint")} />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {(updates.data ?? []).map((row) => (
            <li key={row.id}>
              <FieldSection
                title={row.wbs_node_code === "" ? row.wbs_node : row.wbs_node_code}
                action={<FieldStatusBadge code={row.status} namespace="field.progress.status" />}
              >
                <p style={{ margin: "0 0 6px", fontSize: 20, fontWeight: 700 }}>{row.percent}%</p>
                <p style={{ margin: "0 0 6px", fontSize: 13, color: fieldColors.textMuted }}>
                  {t("field.progress.previous")}: {row.previous_percent}% ·{" "}
                  {t("field.progress.delta")}: {row.delta_percent}%
                </p>
                <p style={{ margin: "0 0 6px", fontSize: 13, color: fieldColors.textMuted }}>
                  <time dateTime={row.reported_at}>{formatDateTime(locale, row.reported_at)}</time>
                </p>
                {row.note === "" ? null : (
                  <p style={{ margin: "0 0 6px", fontSize: 14 }}>{row.note}</p>
                )}
                {row.status === "submitted" ? (
                  <p style={{ margin: "0 0 6px", fontSize: 13, color: fieldColors.textMuted }}>
                    {t("field.progress.awaitingApproval")}
                  </p>
                ) : null}

                <ProgressEvidencePicker
                  api={api}
                  updateId={row.id}
                  online={online}
                  onUploaded={updates.reload}
                />

                <FieldActionBar
                  actions={row.allowed_transitions.map((item) => ({
                    key: item.to_status,
                    label: t(`field.progress.action.${item.to_status}`),
                    requiresReason: item.requires_reason,
                    requiredPermission:
                      typeof item.required_permission === "string" ? item.required_permission : "",
                    danger: item.to_status === "rejected" || item.to_status === "reversed",
                  }))}
                  hasPermission={hasPermission}
                  onRun={onRunAction(row)}
                  pending={transition.status === "pending"}
                  error={transition.status === "error" ? errorText(transition.error) : null}
                  offline={!online}
                />
              </FieldSection>
            </li>
          ))}
        </ul>
      )}

      <FieldConflictDialog
        error={transition.status === "error" ? transition.error : create.error}
        onReload={() => {
          transition.reset();
          create.reset();
          updates.reload();
        }}
        onDismiss={() => {
          transition.reset();
          create.reset();
        }}
      />
    </>
  );
}

interface ProgressEvidencePickerProps {
  api: FieldProgressApi;
  updateId: string;
  online: boolean;
  onUploaded: () => void;
}

/**
 * Далели суратии як эълон.
 *
 * *** ЧАРО КОМПОНЕНТИ ҶУДО ***
 * `FieldPhotoPicker` ҷараёни `begin`/`complete`-ро мегирад ва қадами сеюм
 * `expected_version`-и САТРИ ДАЛЕЛро мехоҳад — на эълонро. Ин версия дар ҷавоби
 * қадами якум меояд ва то қадами сеюм БОЯД нигоҳ дошта шавад. `useRef` дар
 * компоненти ҷудо ҳамон корро мекунад ва рӯйхати эълонҳо бе харитаи глобалӣ
 * мемонад.
 */
function ProgressEvidencePicker({ api, updateId, online, onUploaded }: ProgressEvidencePickerProps) {
  const { t } = useLocale();
  const versions = useRef(new Map<string, number>());

  const uploader = useMemo<FieldPhotoUploader>(
    () => ({
      async begin(input) {
        const response = await api.progressEvidence.requestUpload({
          progress_update: updateId,
          kind: "photo",
          filename: input.filename,
          content_type: input.contentType,
          size: input.size,
        });
        const upload = readFieldPresignedUpload(response.upload);
        if (upload === null) throw new Error("presigned upload is missing a url");
        versions.current.set(response.evidence.id, response.evidence.row_version);
        return { attachmentId: response.evidence.id, upload };
      },
      async complete(attachmentId) {
        const version = versions.current.get(attachmentId);
        if (version === undefined) throw new Error("evidence version was lost between steps");
        await api.progressEvidence.complete(
          attachmentId,
          { expected_version: version },
          version
        );
      },
    }),
    [api, updateId]
  );

  return (
    <div style={{ marginBottom: 12 }}>
      <p style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 600, color: fieldColors.textMuted }}>
        {t("field.progress.evidence")}
      </p>
      <FieldPhotoPicker uploader={uploader} online={online} onUploaded={onUploaded} />
    </div>
  );
}

export default FieldProgressView;
