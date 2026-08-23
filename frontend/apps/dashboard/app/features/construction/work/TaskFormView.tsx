"use client";

// Форма-и вазифа: сохтан ва таҳрир.
//
// *** ЧАРО ЯК КОМПОНЕНТ БАРОИ ДУ РЕҶА ***
// Майдонҳо айнан якхелаанд ва танҳо феъл фарқ мекунад (`create` бар зидди
// `partial_update`). Ду компоненти ҷудогона маънои онро дошт, ки майдони нав
// дар яке илова мешавад ва дар дигаре фаромӯш — ва корбар онро танҳо баъди
// нигоҳдорӣ мефаҳмид.
//
// *** ЧАРО `status` ДАР ФОРМА НЕСТ ***
// `ConstructionTaskCreateSerializer` ва `ConstructionTaskUpdateSerializer` онро
// УМУМАН надоранд: ҳолат танҳо аз `POST …/transition/` мегузарад. Майдони
// «ҳолат» дар форма дархости шикастаро месохт ва матритсаи гузаришро дар
// frontend такрор мекард.
//
// *** ЧАРО `predecessors` МАЙДОНИ МАТНӢ АСТ ***
// Ҷустуҷӯи вазифаҳои пешин интихобгари алоҳидаро талаб мекунад, ки ба рӯйхати
// ҳамон лоиҳа вобаста аст. То он сохта шавад, майдон рӯйхати ID-ҳоро мегирад ва
// БЕХАТАР аст: сервер ҳар ID-ро тавассути `TenantPrimaryKeyRelatedField` месанҷад
// ва ID-и ширкати дигар ҳамон хатои «вуҷуд надорад»-ро мегирад.

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type {
  ConstructionTask,
  ConstructionTaskCreateBody,
  ConstructionTaskPriority,
  ConstructionTaskUpdateBody,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ConstructionAssigneePicker,
  ConstructionErrorState,
  ConstructionField,
  ConstructionPageHeader,
  ConstructionVersionConflictDialog,
  controlStyle,
  panelStyle,
  useConstructionError,
  useConstructionMutation,
  useConstructionSharedStyles,
} from "../shared";
import { resolveConstructionWorkApi, type ConstructionWorkApi } from "./api";
import { TASK_PRIORITY_OPTIONS, WORK_PERMISSIONS, taskRoutes } from "./constants";
import { useProjectOptions, useUserOptions } from "./lookups";

/** Шакли ҲАМВОРи форма — ҳамаи майдонҳо сатр, то `<input>` онҳоро гирад. */
export interface TaskFormValues {
  project: string;
  title: string;
  description: string;
  priority: string;
  planned_start_date: string;
  planned_end_date: string;
  estimated_hours: string;
  responsible_user: string;
  wbs_node: string;
  location: string;
  predecessors: string;
}

export const EMPTY_TASK_FORM: TaskFormValues = {
  project: "",
  title: "",
  description: "",
  priority: "normal",
  planned_start_date: "",
  planned_end_date: "",
  estimated_hours: "",
  responsible_user: "",
  wbs_node: "",
  location: "",
  predecessors: "",
};

/** Вазифаи хондашуда -> шакли форма. */
export function taskToForm(task: ConstructionTask): TaskFormValues {
  return {
    project: task.project,
    title: task.title,
    description: task.description,
    priority: task.priority,
    planned_start_date: task.planned_start_date ?? "",
    planned_end_date: task.planned_end_date ?? "",
    estimated_hours: task.estimated_hours ?? "",
    responsible_user: task.responsible_user ?? "",
    wbs_node: task.wbs_node ?? "",
    location: task.location ?? "",
    predecessors: task.predecessor_ids.join(", "),
  };
}

/** Рӯйхати ID-ҳо аз матни дастӣ (вергул, нуқтавергул, фосила, сатри нав). */
export function parseIdList(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

/**
 * Санҷиши МАҲАЛЛӢ пеш аз фиристодан.
 *
 * Ин ҷо ТАНҲО он чизе санҷида мешавад, ки сервер ҳам месанҷад (майдони ҳатмӣ ва
 * тартиби санаҳо). Қоидаи «худӣ» дар frontend дер ё зуд аз backend фарқ мекард
 * ва корбар дар як ҷо манъ, дар ҷои дигар иҷозат мегирифт.
 */
export function validateTaskForm(
  values: TaskFormValues,
  mode: "create" | "edit"
): Record<string, string> {
  const problems: Record<string, string> = {};
  if (values.title.trim() === "") problems.title = "required";
  if (mode === "create" && values.project === "") problems.project = "required";
  if (
    values.planned_start_date !== "" &&
    values.planned_end_date !== "" &&
    values.planned_end_date < values.planned_start_date
  ) {
    problems.planned_end_date = "order";
  }
  return problems;
}

export interface TaskFormViewProps {
  mode?: "create" | "edit";
  /** Вазифаи мавҷуда — танҳо барои `edit`. */
  task?: ConstructionTask;
  api?: ConstructionWorkApi | null;
  /** Пас аз нигоҳдории муваффақ; барои `create` пешфарз — гузариш ба корт. */
  onSaved?: (task: ConstructionTask) => void;
  onCancel?: () => void;
  /** Лоиҳаи пешакӣ интихобшуда (аз саҳифаи лоиҳа). */
  defaultProject?: string;
}

export function TaskFormView({
  mode = "create",
  task,
  api: injected,
  onSaved,
  onCancel,
  defaultProject,
}: TaskFormViewProps) {
  const { t } = useLocale();
  const router = useRouter();
  const { client, hasPermission } = useAuth();
  const errors = useConstructionError();
  useConstructionSharedStyles();

  const api = useMemo(() => injected ?? resolveConstructionWorkApi(client), [injected, client]);
  const canManage = hasPermission(WORK_PERMISSIONS.manage);

  const [values, setValues] = useState<TaskFormValues>(() =>
    task ? taskToForm(task) : { ...EMPTY_TASK_FORM, project: defaultProject ?? "" }
  );
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});

  const projects = useProjectOptions(client, canManage && mode === "create");
  const users = useUserOptions(client, canManage);

  const set = useCallback(<K extends keyof TaskFormValues>(key: K, value: TaskFormValues[K]) => {
    setValues((previous) => ({ ...previous, [key]: value }));
  }, []);

  const save = useConstructionMutation(async () => {
    if (api === null) throw new Error("construction api is not wired");

    const predecessors = parseIdList(values.predecessors);

    if (mode === "edit") {
      if (task === undefined) throw new Error("task is required in edit mode");
      const body: ConstructionTaskUpdateBody = {
        expected_version: task.row_version,
        title: values.title.trim(),
        description: values.description,
        priority: values.priority as ConstructionTaskPriority,
        // `null` маънои «тоза кун»-ро дорад ва аз «даст нарасон» фарқ мекунад:
        // сатри холии санаро ҳамчун `""` фиристодан хатои `invalid_date` медод.
        planned_start_date: values.planned_start_date === "" ? null : values.planned_start_date,
        planned_end_date: values.planned_end_date === "" ? null : values.planned_end_date,
        estimated_hours: values.estimated_hours === "" ? null : values.estimated_hours,
        wbs_node: values.wbs_node === "" ? null : values.wbs_node,
        location: values.location === "" ? null : values.location,
        predecessors,
      };
      return api.tasks.update(task.id, body, task.row_version);
    }

    const body: ConstructionTaskCreateBody = {
      project: values.project,
      title: values.title.trim(),
      description: values.description,
      priority: values.priority as ConstructionTaskPriority,
      planned_start_date: values.planned_start_date === "" ? null : values.planned_start_date,
      planned_end_date: values.planned_end_date === "" ? null : values.planned_end_date,
      estimated_hours: values.estimated_hours === "" ? null : values.estimated_hours,
      responsible_user: values.responsible_user === "" ? null : values.responsible_user,
      wbs_node: values.wbs_node === "" ? null : values.wbs_node,
      location: values.location === "" ? null : values.location,
      predecessors,
    };
    return api.tasks.create(body);
  });

  const submit = useCallback(() => {
    const problems = validateTaskForm(values, mode);
    setLocalErrors(problems);
    if (Object.keys(problems).length > 0) return;
    void save.mutate().then((result) => {
      if (result.status !== "success") return;
      if (onSaved) onSaved(result.data);
      else router.push(taskRoutes.detail(result.data.id));
    });
  }, [values, mode, save, onSaved, router]);

  if (!canManage) {
    return (
      <ConstructionErrorState variant="forbidden" requiredPermission={WORK_PERMISSIONS.manage} />
    );
  }

  if (api === null) {
    return <ConstructionErrorState variant="error" message={t("construction.errors.unknown")} />;
  }

  // Хатои МАЙДОНҲО аз сервер — ҳамон номи майдоне, ки serializer дорад.
  const serverFields = errors.fieldErrors(save.error);
  const fieldError = (name: keyof TaskFormValues): string | undefined => {
    const local = localErrors[name];
    if (local === "required") return t("construction.validation.required");
    if (local === "order") return t("construction.validation.invalidDate");
    return serverFields[name];
  };

  return (
    <form
      className="stack"
      style={{ gap: 16 }}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ConstructionPageHeader
        title={mode === "edit" ? t("construction.tasks.editTitle") : t("construction.tasks.createTitle")}
        // *** ЧАРО ИН ID «-heading» АСТ, НА «-title» ***
        //
        // Пештар ин ҷо `construction-task-form-title` буд — АЙНАН ҳамон сатре,
        // ки поёнтар `id`-и майдони ҲАТМИИ «Сарлавҳа» мебошад. Ду унсур бо як
        // `id` HTML-и нодуруст аст, ва `document.getElementById` ҳамеша
        // АВВАЛИНро медиҳад — яъне `<h1>`.
        //
        // Оқибати ченшуда дар браузери зинда:
        //     label[for="construction-task-form-title"] → мерасад ба: h1
        // Яъне майдони ҳатмии «Сарлавҳа» барои screen reader БЕ НОМ мемонад ва
        // клики label ба он фокус намедиҳад. Дар ҳамин ҳол Playwright
        // `strict mode violation` медод — ҳамон бархӯрд, вале барои абзор.
        //
        // Сарлавҳаи саҳифа ва майдони сарлавҳаи вазифа ду чизи ҶУДОянд, пас
        // ду `id`-и ҷудо доранд.
        titleId="construction-task-form-heading"
        backHref={mode === "create" ? taskRoutes.list : undefined}
        backLabel={t("construction.tasks.title")}
      />

      {save.error !== null && save.error !== undefined && !errors.isStale(save.error) ? (
        <ConstructionErrorState
          compact
          variant={errors.isBusinessRule(save.error) ? "businessRule" : "error"}
          message={errors.message(save.error)}
          requestId={errors.requestId(save.error)}
          requiredPermission={errors.requiredPermission(save.error)}
        />
      ) : null}

      <div
        style={{
          ...panelStyle,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 12,
        }}
      >
        {mode === "create" ? (
          <ConstructionField
            label={t("construction.common.selectProject")}
            htmlFor="construction-task-form-project"
            required
            error={fieldError("project")}
            hint={projects.failed ? t("construction.common.errorHint") : undefined}
          >
            {({ describedBy, invalid, required }) =>
              projects.failed ? (
                // Рӯйхат бор нашуд (аксаран 403) — вале сохтани вазифа набояд
                // манъ шавад: ID дастӣ ворид карда мешавад ва сервер онро месанҷад.
                <input
                  id="construction-task-form-project"
                  type="text"
                  value={values.project}
                  required={required}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  style={controlStyle(invalid)}
                  onChange={(event) => set("project", event.target.value)}
                />
              ) : (
                <select
                  id="construction-task-form-project"
                  value={values.project}
                  required={required}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  style={controlStyle(invalid)}
                  onChange={(event) => set("project", event.target.value)}
                >
                  <option value="">{t("construction.common.select")}</option>
                  {projects.options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )
            }
          </ConstructionField>
        ) : null}

        <ConstructionField
          label={t("construction.tasks.field.title")}
          htmlFor="construction-task-form-title"
          required
          error={fieldError("title")}
          style={{ gridColumn: "1 / -1" }}
        >
          {({ describedBy, invalid, required }) => (
            <input
              id="construction-task-form-title"
              type="text"
              maxLength={255}
              value={values.title}
              required={required}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={controlStyle(invalid)}
              onChange={(event) => set("title", event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.field.description")}
          htmlFor="construction-task-form-description"
          error={fieldError("description")}
          style={{ gridColumn: "1 / -1" }}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="construction-task-form-description"
              rows={4}
              value={values.description}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={controlStyle(invalid)}
              onChange={(event) => set("description", event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.field.priority")}
          htmlFor="construction-task-form-priority"
          error={fieldError("priority")}
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-task-form-priority"
              value={values.priority}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={controlStyle(invalid)}
              onChange={(event) => set("priority", event.target.value)}
            >
              {TASK_PRIORITY_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`construction.taskPriority.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.field.estimatedHours")}
          htmlFor="construction-task-form-hours"
          error={fieldError("estimated_hours")}
        >
          {({ describedBy, invalid }) => (
            <input
              id="construction-task-form-hours"
              type="number"
              min={0}
              step="0.01"
              value={values.estimated_hours}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={controlStyle(invalid)}
              onChange={(event) => set("estimated_hours", event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.field.plannedStartDate")}
          htmlFor="construction-task-form-start"
          error={fieldError("planned_start_date")}
        >
          {({ describedBy, invalid }) => (
            <input
              id="construction-task-form-start"
              type="date"
              value={values.planned_start_date}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={controlStyle(invalid)}
              onChange={(event) => set("planned_start_date", event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.field.plannedEndDate")}
          htmlFor="construction-task-form-end"
          error={fieldError("planned_end_date")}
        >
          {({ describedBy, invalid }) => (
            <input
              id="construction-task-form-end"
              type="date"
              value={values.planned_end_date}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={controlStyle(invalid)}
              onChange={(event) => set("planned_end_date", event.target.value)}
            />
          )}
        </ConstructionField>

        {mode === "create" ? (
          <ConstructionAssigneePicker
            id="construction-task-form-responsible"
            label={t("construction.tasks.field.responsibleUser")}
            value={values.responsible_user}
            onChange={(next) => set("responsible_user", next)}
            options={users.options}
            loading={users.loading}
            loadFailed={users.failed}
            error={fieldError("responsible_user")}
          />
        ) : (
          // Дар реҷаи таҳрир масъул аз ин ҷо тағйир НАМЕЁБАД:
          // `ConstructionTaskUpdateSerializer` онро надорад — барои он
          // `POST …/assign/` (иҷозати ҷудогонаи `construction.assign`) ҳаст.
          <p className="muted" style={{ margin: 0, fontSize: 12, gridColumn: "1 / -1" }}>
            {t("construction.tasks.assignTitle")}: {t("construction.common.assign")}
          </p>
        )}

        <ConstructionField
          label={t("construction.tasks.field.wbsNode")}
          htmlFor="construction-task-form-wbs"
          error={fieldError("wbs_node")}
        >
          {({ describedBy, invalid }) => (
            <input
              id="construction-task-form-wbs"
              type="text"
              value={values.wbs_node}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={controlStyle(invalid)}
              onChange={(event) => set("wbs_node", event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.field.location")}
          htmlFor="construction-task-form-location"
          error={fieldError("location")}
        >
          {({ describedBy, invalid }) => (
            <input
              id="construction-task-form-location"
              type="text"
              value={values.location}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={controlStyle(invalid)}
              onChange={(event) => set("location", event.target.value)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.tasks.field.predecessors")}
          htmlFor="construction-task-form-predecessors"
          error={fieldError("predecessors")}
          hint={t("construction.assignee.manualHint")}
          style={{ gridColumn: "1 / -1" }}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="construction-task-form-predecessors"
              rows={2}
              value={values.predecessors}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={controlStyle(invalid)}
              onChange={(event) => set("predecessors", event.target.value)}
            />
          )}
        </ConstructionField>
      </div>

      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button
          type="submit"
          className="bh-btn"
          data-variant="primary"
          disabled={save.loading}
          aria-busy={save.loading || undefined}
          data-testid="construction-task-form-submit"
        >
          {save.loading ? t("construction.common.submitInProgress") : t("construction.common.save")}
        </button>
        {onCancel ? (
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            onClick={onCancel}
            disabled={save.loading}
          >
            {t("construction.common.cancel")}
          </button>
        ) : null}
      </div>

      <ConstructionVersionConflictDialog
        error={save.error}
        hasUnsavedChanges
        onReload={() => {
          save.reset();
          router.refresh();
        }}
        onDismiss={() => save.reset()}
      />
    </form>
  );
}
