"use client";

// Омодагии бехатарӣ ва танзимоти модул (Phase 8.8) — мантиқи саҳифаҳои
// `/workforce/safety` ва `/workforce/settings`.
//
// *** ЧАРО ИН ҶО ***
// То Phase 18 ҳарду саҳифа мантиқи худро дар `page.tsx` доштанд ва ҲЕҶ тугма
// надоштанд: инструктаж, талаботи СИЗ ва қоидаи дастрасӣ танҳо аз Django
// admin идора мешуданд. Ҳоло мантиқ ба қабати `features/` кӯчид (қоидаи §21:
// `page.tsx` танҳо `export default`), CRUD пайдо шуд ва сутунҳои UUID-и хом
// бо номҳои серверӣ иваз шуданд.
//
// *** ДУ ҚАБАТИ МУШТАРАК ***
// Компонентҳои намоиш аз `../insights` меоянд (ҳамон қабате, ки ин ду саҳифа
// аз аввал истифода мебурданд — тағйир додани он экрани дигар гурӯҳҳоро
// мешикаст). Диалог/майдони шакл/mutation дар он қабат НЕСТАНД, бинобар ин
// маҳз ҳамон чор чиз аз файлҳои қабати умумии модул (`../shared/*`) ошкоро
// гирифта мешаванд — ба ҷои barrel, вагарна даҳҳо номи якхела бархӯрд
// мекарданд.
//
// *** ИҶОЗАТҲО (аз `views_safety.py`) ***
//   инструктаж + СИЗ  -> `workforce.manage_safety`
//   қоидаи дастрасӣ   -> `workforce.manage_site_access`
// Гейти UI қарори ниҳоӣ нест — сервер иҷозатро аз нав месанҷад.

import { useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import {
  PPE_ITEMS,
  SAFETY_INDUCTION_TYPES,
  type CertificationType,
  type PPEItem,
  type PPERequirement,
  type PPERequirementCreateBody,
  type PPERequirementWriteBody,
  type SafetyInduction,
  type SafetyInductionCreateBody,
  type SafetyInductionType,
  type SafetyInductionWriteBody,
  type ShiftTemplate,
  type SiteAccessRule,
  type SiteAccessRuleCreateBody,
  type SiteAccessRuleWriteBody,
  type WorkerDocumentType,
} from "@buildhub/types";
import { bhColors } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  WORKFORCE_NAMESPACES,
  WORKFORCE_PERMISSIONS,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceFilterField,
  WorkforceFilters,
  WorkforceGuard,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceSectionState,
  WorkforceStatusBadge,
  WorkforceTable,
  countText,
  dateText,
  useCertificationTypes,
  useInductionList,
  usePpeRequirementList,
  useShiftTemplates,
  useSiteAccessRules,
  useWorkerDocumentTypes,
  useWorkforceError,
  workforceRoutes,
  type WorkforceColumn,
  type WorkforceListState,
  type WorkforceQueryState,
} from "../insights";
import { WorkforceDialog, WorkforceVersionConflictDialog } from "../shared/dialogs";
import { WorkforceField, controlStyle } from "../shared/primitives";
import { useWorkforceMutation } from "../shared/hooks";
// Қабати insights `fieldErrors` надорад — харитаи «майдон -> паём» танҳо дар
// қабати умумии модул аст, бинобар ин маҳз ҳамон hook бо номи дигар меояд.
import { useWorkforceError as useWorkforceFormErrors } from "../shared/errors";
import { useActiveWorkers, useProjectOptions } from "./hooks";

// =============================================================================
// Ёварони муштарак
// =============================================================================

/** Печонаи ягонаи «хато/холӣ/ҷадвал» барои ҳарду рӯйхати саҳифаи бехатарӣ. */
function ListState<TItem, TFilters extends Record<string, string | number | boolean>>({
  list,
  caption,
  columns,
  rowKey,
}: {
  list: WorkforceListState<TItem, TFilters>;
  caption: string;
  columns: ReadonlyArray<WorkforceColumn<TItem>>;
  rowKey: (row: TItem) => string;
}) {
  const errors = useWorkforceError();

  if (list.error !== null && list.error !== undefined) {
    return (
      <WorkforceErrorState
        compact
        message={errors.message(list.error)}
        requestId={errors.requestId(list.error)}
        requiredPermission={errors.requiredPermission(list.error)}
        onRetry={list.reload}
      />
    );
  }
  // Филтри бенатиҷа ва рӯйхати ҳанӯз холӣ ду ҳолати ГУНОГУНанд: дар ҳолати
  // аввал корбар бояд филтрро тағйир диҳад, дар дуюм — сатр илова кунад.
  if (!list.loading && list.items.length === 0) {
    return (
      <WorkforceEmptyState compact variant={list.activeFilterCount > 0 ? "noResults" : "empty"} />
    );
  }

  return (
    <>
      <WorkforceTable
        caption={caption}
        columns={columns}
        rows={list.items}
        rowKey={rowKey}
        loading={list.loading}
      />
      <WorkforcePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />
    </>
  );
}

/**
 * Ном + рақами кадрӣ дар як ячейка. Агар serializer ном надода бошад (сатри
 * кӯҳна), UUID-и кӯтоҳшуда мемонад — вале ҳеҷ гоҳ UUID-и ПУРРА.
 */
function workerCell(display: string, number: string, id: string): string {
  // `typeof` қасдан: сатри КӮҲНАи кэш метавонад майдони навро тамоман надошта
  // бошад — он гоҳ `display === ""` кор намекунад ва «undefined» чоп мешуд.
  const name = typeof display === "string" && display !== "" ? display : id.slice(0, 8);
  return typeof number === "string" && number !== "" ? `${name} · ${number}` : name;
}

/** Номи лоиҳа; фолбэки бехатар барои сатри бе `project_name`. */
function projectCell(name: string, id: string): string {
  return typeof name === "string" && name !== "" ? name : id.slice(0, 8);
}

/** Тугмаҳои сатр — як шакл барои ҳамаи ҷадвалҳо. */
function RowActions({
  canManage,
  disabled,
  onEdit,
  onDelete,
  editLabel,
  deleteLabel,
}: {
  canManage: boolean;
  disabled: boolean;
  onEdit: () => void;
  onDelete: () => void;
  editLabel: string;
  deleteLabel: string;
}): ReactNode {
  if (!canManage) return "—";
  return (
    <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
      <button
        type="button"
        className="bh-btn"
        data-variant="ghost"
        data-size="sm"
        disabled={disabled}
        onClick={onEdit}
      >
        {editLabel}
      </button>
      <button
        type="button"
        className="bh-btn"
        data-variant="ghost"
        data-size="sm"
        disabled={disabled}
        onClick={onDelete}
        style={{ color: bhColors.danger }}
      >
        {deleteLabel}
      </button>
    </span>
  );
}

// =============================================================================
// 1. Саҳифаи бехатарӣ: инструктажҳо + талаботи СИЗ
// =============================================================================

type InductionDialog =
  | { kind: "create" }
  | { kind: "edit"; row: SafetyInduction }
  | { kind: "delete"; row: SafetyInduction };

type PpeDialog =
  | { kind: "create" }
  | { kind: "edit"; row: PPERequirement }
  | { kind: "delete"; row: PPERequirement };

interface InductionForm {
  worker: string;
  project: string;
  induction_type: string;
  completed_at: string;
  expires_at: string;
  trainer: string;
}

const EMPTY_INDUCTION: InductionForm = {
  worker: "",
  project: "",
  induction_type: "site_induction",
  completed_at: "",
  expires_at: "",
  trainer: "",
};

interface PpeForm {
  project: string;
  item: string;
  is_mandatory: boolean;
}

const EMPTY_PPE: PpeForm = { project: "", item: "helmet", is_mandatory: true };

/**
 * `datetime-local` -> ISO. Майдони холӣ `null` мешавад; вагарна сервер
 * сатри нопурраро рад мекард.
 */
function toIso(value: string): string | null {
  if (value === "") return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** ISO -> қимати `datetime-local` (бе минтақаи вақт, чун худи браузер). */
function toLocalInput(value: string | null): string {
  if (value === null || value === "") return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  const pad = (part: number): string => String(part).padStart(2, "0");
  return (
    `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}` +
    `T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`
  );
}

function SafetyContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();
  const formErrors = useWorkforceFormErrors();

  const canManage = hasPermission(WORKFORCE_PERMISSIONS.manageSafety);

  const inductions = useInductionList();
  const ppe = usePpeRequirementList();

  const [inductionDialog, setInductionDialog] = useState<InductionDialog | null>(null);
  const [ppeDialog, setPpeDialog] = useState<PpeDialog | null>(null);
  const [inductionForm, setInductionForm] = useState<InductionForm>(EMPTY_INDUCTION);
  const [ppeForm, setPpeForm] = useState<PpeForm>(EMPTY_PPE);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const dialogOpen = inductionDialog !== null || ppeDialog !== null;
  const projects = useProjectOptions(dialogOpen);
  const workers = useActiveWorkers(inductionDialog?.kind === "create");

  const closeDialogs = () => {
    setInductionDialog(null);
    setPpeDialog(null);
    setInductionForm(EMPTY_INDUCTION);
    setPpeForm(EMPTY_PPE);
    setFieldErrors({});
  };

  const onMutationError = (raised: unknown) => setFieldErrors(formErrors.fieldErrors(raised));

  const createInduction = useWorkforceMutation(
    (body: SafetyInductionCreateBody) => client.workforce.safetyInductions.create(body),
    {
      onSuccess: () => {
        closeDialogs();
        inductions.reload();
      },
      onError: onMutationError,
    }
  );

  const updateInduction = useWorkforceMutation(
    (row: SafetyInduction, body: SafetyInductionWriteBody) =>
      client.workforce.safetyInductions.update(row.id, body, row.row_version),
    {
      onSuccess: () => {
        closeDialogs();
        inductions.reload();
      },
      onError: onMutationError,
    }
  );

  const removeInduction = useWorkforceMutation(
    (row: SafetyInduction) =>
      client.workforce.safetyInductions.remove(row.id, row.row_version),
    {
      onSuccess: () => {
        closeDialogs();
        inductions.reload();
      },
    }
  );

  const createPpe = useWorkforceMutation(
    (body: PPERequirementCreateBody) => client.workforce.ppeRequirements.create(body),
    {
      onSuccess: () => {
        closeDialogs();
        ppe.reload();
      },
      onError: onMutationError,
    }
  );

  const updatePpe = useWorkforceMutation(
    (row: PPERequirement, body: PPERequirementWriteBody) =>
      client.workforce.ppeRequirements.update(row.id, body, row.row_version),
    {
      onSuccess: () => {
        closeDialogs();
        ppe.reload();
      },
      onError: onMutationError,
    }
  );

  const removePpe = useWorkforceMutation(
    (row: PPERequirement) => client.workforce.ppeRequirements.remove(row.id, row.row_version),
    {
      onSuccess: () => {
        closeDialogs();
        ppe.reload();
      },
    }
  );

  const mutations = [
    createInduction,
    updateInduction,
    removeInduction,
    createPpe,
    updatePpe,
    removePpe,
  ];
  const pending = mutations.some((mutation) => mutation.loading);
  const mutationError = mutations.map((mutation) => mutation.error).find((raised) => raised) ?? null;
  const conflictError =
    mutations.map((mutation) => mutation.error).find((raised) => errors.isStale(raised)) ?? null;
  const resetMutations = () => mutations.forEach((mutation) => mutation.reset());

  const openInduction = (next: InductionDialog) => {
    resetMutations();
    setFieldErrors({});
    setInductionForm(
      next.kind === "edit"
        ? {
            worker: next.row.worker,
            project: next.row.project,
            induction_type: next.row.induction_type,
            completed_at: toLocalInput(next.row.completed_at),
            expires_at: toLocalInput(next.row.expires_at),
            trainer: next.row.trainer,
          }
        : EMPTY_INDUCTION
    );
    setInductionDialog(next);
  };

  const openPpe = (next: PpeDialog) => {
    resetMutations();
    setFieldErrors({});
    setPpeForm(
      next.kind === "edit"
        ? { project: next.row.project, item: next.row.item, is_mandatory: next.row.is_mandatory }
        : EMPTY_PPE
    );
    setPpeDialog(next);
  };

  const submitInduction = () => {
    if (inductionDialog === null) return;
    if (inductionDialog.kind === "delete") {
      void removeInduction.mutate(inductionDialog.row);
      return;
    }
    const body: SafetyInductionWriteBody = {
      project: inductionForm.project,
      induction_type: inductionForm.induction_type as SafetyInductionType,
      expires_at: toIso(inductionForm.expires_at),
      trainer: inductionForm.trainer.trim(),
    };
    const completed = toIso(inductionForm.completed_at);
    if (inductionDialog.kind === "create") {
      void createInduction.mutate({
        ...body,
        worker: inductionForm.worker,
        project: inductionForm.project,
        completed_at: completed ?? "",
      });
      return;
    }
    void updateInduction.mutate(inductionDialog.row, {
      ...body,
      ...(completed === null ? {} : { completed_at: completed }),
    });
  };

  const submitPpe = () => {
    if (ppeDialog === null) return;
    if (ppeDialog.kind === "delete") {
      void removePpe.mutate(ppeDialog.row);
      return;
    }
    const body = {
      project: ppeForm.project,
      item: ppeForm.item as PPEItem,
      is_mandatory: ppeForm.is_mandatory,
    };
    if (ppeDialog.kind === "create") {
      void createPpe.mutate(body);
      return;
    }
    void updatePpe.mutate(ppeDialog.row, body);
  };

  const inductionColumns: ReadonlyArray<WorkforceColumn<SafetyInduction>> = [
    {
      key: "worker",
      header: t("workforce.common.field.worker"),
      // Ном + рақами кадрӣ — то Phase 18 ин ҷо UUID-и ПУРРА меистод.
      render: (row) => workerCell(row.worker_display, row.worker_number, row.worker),
    },
    {
      key: "project",
      header: t("workforce.common.field.project"),
      hideOnMobile: true,
      render: (row) => projectCell(row.project_name, row.project),
    },
    {
      key: "type",
      header: t("workforce.common.field.type"),
      render: (row) => (
        <WorkforceStatusBadge
          withDot={false}
          tone="info"
          code={row.induction_type}
          namespace={WORKFORCE_NAMESPACES.inductionType}
        />
      ),
    },
    {
      key: "completed",
      header: t("workforce.inductions.completedAt"),
      render: (row) => dateText(row.completed_at),
    },
    {
      key: "expires",
      header: t("workforce.inductions.expiresAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.expires_at),
    },
    {
      key: "trainer",
      header: t("workforce.inductions.trainer"),
      hideOnMobile: true,
      render: (row) => (row.trainer === "" ? "—" : row.trainer),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      // Статуси деривативӣ: valid/expired — нишонаҳо аз луғати статуси ҳуҷҷат.
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace={WORKFORCE_NAMESPACES.documentStatus} />
      ),
    },
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) => (
        <RowActions
          canManage={canManage}
          disabled={pending}
          editLabel={t("workforce.common.action.edit")}
          deleteLabel={t("workforce.common.action.delete")}
          onEdit={() => openInduction({ kind: "edit", row })}
          onDelete={() => openInduction({ kind: "delete", row })}
        />
      ),
    },
  ];

  const ppeColumns: ReadonlyArray<WorkforceColumn<PPERequirement>> = [
    {
      key: "project",
      header: t("workforce.common.field.project"),
      render: (row) => projectCell(row.project_name, row.project),
    },
    {
      key: "item",
      header: t("workforce.ppe.item"),
      render: (row) => (
        <WorkforceStatusBadge
          withDot={false}
          tone="neutral"
          code={row.item}
          namespace={WORKFORCE_NAMESPACES.ppeItem}
        />
      ),
    },
    {
      key: "mandatory",
      header: t("workforce.ppe.isMandatory"),
      render: (row) => (row.is_mandatory ? t("common.yes") : t("common.no")),
    },
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) => (
        <RowActions
          canManage={canManage}
          disabled={pending}
          editLabel={t("workforce.common.action.edit")}
          deleteLabel={t("workforce.common.action.delete")}
          onEdit={() => openPpe({ kind: "edit", row })}
          onDelete={() => openPpe({ kind: "delete", row })}
        />
      ),
    },
  ];

  const projectOptions = projects.data?.results ?? [];
  const workerOptions = workers.data?.results ?? [];

  const dialogError =
    mutationError === null || errors.isStale(mutationError) ? null : errors.message(mutationError);

  const inductionIsForm =
    inductionDialog?.kind === "create" || inductionDialog?.kind === "edit";
  const ppeIsForm = ppeDialog?.kind === "create" || ppeDialog?.kind === "edit";

  const projectField = (
    id: string,
    value: string,
    onChange: (next: string) => void
  ): ReactNode => (
    <WorkforceField
      label={t("workforce.common.field.project")}
      htmlFor={id}
      required
      error={fieldErrors.project}
    >
      {({ describedBy, invalid }) => (
        <select
          id={id}
          style={controlStyle(invalid)}
          aria-describedby={describedBy}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">{t("workforce.common.notSet")}</option>
          {projectOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      )}
    </WorkforceField>
  );

  return (
    <div className="stack" style={{ gap: 20 }}>
      <WorkforcePageHeader
        title={t("workforce.common.nav.safety")}
        subtitle={t("workforce.inductions.title")}
        backHref={workforceRoutes.home}
        backLabel={t("workforce.common.moduleName")}
      />

      <section className="stack" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>{t("workforce.inductions.title")}</h2>
          {canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              onClick={() => openInduction({ kind: "create" })}
            >
              {t("workforce.inductions.createTitle")}
            </button>
          ) : null}
        </div>

        <WorkforceFilters
          activeCount={inductions.activeFilterCount}
          onClear={inductions.clearFilters}
        >
          <WorkforceFilterField label={t("workforce.common.field.project")}>
            <input
              type="text"
              value={inductions.filters.project}
              onChange={(event) => inductions.setFilters({ project: event.target.value })}
            />
          </WorkforceFilterField>
          <WorkforceFilterField label={t("workforce.common.field.type")}>
            <select
              value={inductions.filters.induction_type}
              onChange={(event) => inductions.setFilters({ induction_type: event.target.value })}
            >
              <option value="">{t("common.all")}</option>
              {SAFETY_INDUCTION_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.inductionType}.${code}`)}
                </option>
              ))}
            </select>
          </WorkforceFilterField>
        </WorkforceFilters>

        <ListState
          list={inductions}
          caption={t("workforce.inductions.title")}
          columns={inductionColumns}
          rowKey={(row) => row.id}
        />
      </section>

      <section className="stack" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>{t("workforce.ppe.title")}</h2>
          {canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              onClick={() => openPpe({ kind: "create" })}
            >
              {t("workforce.ppe.createTitle")}
            </button>
          ) : null}
        </div>

        <WorkforceFilters activeCount={ppe.activeFilterCount} onClear={ppe.clearFilters}>
          <WorkforceFilterField label={t("workforce.common.field.project")}>
            <input
              type="text"
              value={ppe.filters.ppe_project}
              onChange={(event) => ppe.setFilters({ ppe_project: event.target.value })}
            />
          </WorkforceFilterField>
        </WorkforceFilters>

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("common.total")}: {countText(ppe.count)}
        </p>

        <ListState
          list={ppe}
          caption={t("workforce.ppe.title")}
          columns={ppeColumns}
          rowKey={(row) => row.id}
        />
      </section>

      {/* --- диалоги инструктаж --- */}
      <WorkforceDialog
        open={inductionDialog !== null && conflictError === null}
        title={
          inductionDialog?.kind === "create"
            ? t("workforce.inductions.createTitle")
            : inductionDialog?.kind === "edit"
              ? t("workforce.inductions.editTitle")
              : t("workforce.inductions.deleteTitle")
        }
        danger={inductionDialog?.kind === "delete"}
        pending={pending}
        confirmLabel={
          inductionDialog?.kind === "create"
            ? t("workforce.common.action.create")
            : inductionDialog?.kind === "edit"
              ? t("workforce.common.action.save")
              : t("workforce.common.confirm")
        }
        confirmDisabled={
          inductionIsForm &&
          (inductionForm.project === "" ||
            inductionForm.completed_at === "" ||
            (inductionDialog.kind === "create" && inductionForm.worker === ""))
        }
        error={dialogError}
        onConfirm={submitInduction}
        onCancel={closeDialogs}
      >
        {inductionIsForm ? (
          <>
            {inductionDialog.kind === "create" ? (
              <WorkforceField
                label={t("workforce.common.field.worker")}
                htmlFor="induction-worker"
                required
                error={fieldErrors.worker}
              >
                {({ describedBy, invalid }) => (
                  <select
                    id="induction-worker"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={inductionForm.worker}
                    onChange={(event) =>
                      setInductionForm((previous) => ({ ...previous, worker: event.target.value }))
                    }
                  >
                    <option value="">{t("workforce.common.notSet")}</option>
                    {workerOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.display_name === ""
                          ? `${item.last_name} ${item.first_name}`
                          : item.display_name}
                      </option>
                    ))}
                  </select>
                )}
              </WorkforceField>
            ) : null}

            {projectField("induction-project", inductionForm.project, (next) =>
              setInductionForm((previous) => ({ ...previous, project: next }))
            )}

            <WorkforceField
              label={t("workforce.common.field.type")}
              htmlFor="induction-type"
              required
              error={fieldErrors.induction_type}
            >
              {({ describedBy, invalid }) => (
                <select
                  id="induction-type"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={inductionForm.induction_type}
                  onChange={(event) =>
                    setInductionForm((previous) => ({
                      ...previous,
                      induction_type: event.target.value,
                    }))
                  }
                >
                  {SAFETY_INDUCTION_TYPES.map((code) => (
                    <option key={code} value={code}>
                      {t(`${WORKFORCE_NAMESPACES.inductionType}.${code}`)}
                    </option>
                  ))}
                </select>
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.inductions.completedAt")}
              htmlFor="induction-completed"
              required
              error={fieldErrors.completed_at}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="induction-completed"
                  type="datetime-local"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={inductionForm.completed_at}
                  onChange={(event) =>
                    setInductionForm((previous) => ({
                      ...previous,
                      completed_at: event.target.value,
                    }))
                  }
                />
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.inductions.expiresAt")}
              htmlFor="induction-expires"
              error={fieldErrors.expires_at}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="induction-expires"
                  type="datetime-local"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={inductionForm.expires_at}
                  onChange={(event) =>
                    setInductionForm((previous) => ({
                      ...previous,
                      expires_at: event.target.value,
                    }))
                  }
                />
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.inductions.trainer")}
              htmlFor="induction-trainer"
              error={fieldErrors.trainer}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="induction-trainer"
                  type="text"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={inductionForm.trainer}
                  onChange={(event) =>
                    setInductionForm((previous) => ({ ...previous, trainer: event.target.value }))
                  }
                />
              )}
            </WorkforceField>
          </>
        ) : null}
      </WorkforceDialog>

      {/* --- диалоги СИЗ --- */}
      <WorkforceDialog
        open={ppeDialog !== null && conflictError === null}
        title={
          ppeDialog?.kind === "create"
            ? t("workforce.ppe.createTitle")
            : ppeDialog?.kind === "edit"
              ? t("workforce.ppe.editTitle")
              : t("workforce.ppe.deleteTitle")
        }
        danger={ppeDialog?.kind === "delete"}
        pending={pending}
        confirmLabel={
          ppeDialog?.kind === "create"
            ? t("workforce.common.action.create")
            : ppeDialog?.kind === "edit"
              ? t("workforce.common.action.save")
              : t("workforce.common.confirm")
        }
        confirmDisabled={ppeIsForm && ppeForm.project === ""}
        error={dialogError}
        onConfirm={submitPpe}
        onCancel={closeDialogs}
      >
        {ppeIsForm ? (
          <>
            {projectField("ppe-project", ppeForm.project, (next) =>
              setPpeForm((previous) => ({ ...previous, project: next }))
            )}

            <WorkforceField
              label={t("workforce.ppe.item")}
              htmlFor="ppe-item"
              required
              error={fieldErrors.item}
            >
              {({ describedBy, invalid }) => (
                <select
                  id="ppe-item"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={ppeForm.item}
                  onChange={(event) =>
                    setPpeForm((previous) => ({ ...previous, item: event.target.value }))
                  }
                >
                  {PPE_ITEMS.map((code) => (
                    <option key={code} value={code}>
                      {t(`${WORKFORCE_NAMESPACES.ppeItem}.${code}`)}
                    </option>
                  ))}
                </select>
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.ppe.isMandatory")}
              htmlFor="ppe-mandatory"
              error={fieldErrors.is_mandatory}
            >
              {({ describedBy }) => (
                <input
                  id="ppe-mandatory"
                  type="checkbox"
                  aria-describedby={describedBy}
                  checked={ppeForm.is_mandatory}
                  onChange={(event) =>
                    setPpeForm((previous) => ({ ...previous, is_mandatory: event.target.checked }))
                  }
                />
              )}
            </WorkforceField>
          </>
        ) : null}
      </WorkforceDialog>

      <WorkforceVersionConflictDialog
        error={conflictError}
        onReload={() => {
          resetMutations();
          closeDialogs();
          inductions.reload();
          ppe.reload();
        }}
        onDismiss={resetMutations}
      />
    </div>
  );
}

export function WorkforceSafetyView() {
  return (
    <WorkforceGuard>
      <SafetyContent />
    </WorkforceGuard>
  );
}

// =============================================================================
// 2. Саҳифаи танзимот: чор луғат, қоидаи дастрасӣ CRUD дорад
// =============================================================================

/** Бахши ҷадвалии такроршаванда: сарлавҳа + амал + ҳолатҳо + ҷадвал. */
function SettingsSection<TRow>({
  title,
  query,
  columns,
  rowKey,
  action,
}: {
  title: string;
  query: WorkforceQueryState<TRow[]>;
  columns: ReadonlyArray<WorkforceColumn<TRow>>;
  rowKey: (row: TRow) => string;
  action?: ReactNode;
}) {
  return (
    <section className="stack" style={{ gap: 12 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
        {action}
      </div>
      <WorkforceSectionState query={query}>
        {(rows) =>
          rows.length === 0 ? (
            <WorkforceEmptyState compact />
          ) : (
            <WorkforceTable caption={title} columns={columns} rows={rows} rowKey={rowKey} />
          )
        }
      </WorkforceSectionState>
    </section>
  );
}

type RuleDialog =
  | { kind: "create" }
  | { kind: "edit"; row: SiteAccessRule }
  | { kind: "delete"; row: SiteAccessRule };

interface RuleForm {
  project: string;
  require_active_assignment: boolean;
  require_safety_induction: boolean;
  required_certification_types: string[];
  required_document_types: string[];
}

const EMPTY_RULE: RuleForm = {
  project: "",
  require_active_assignment: true,
  require_safety_induction: true,
  required_certification_types: [],
  required_document_types: [],
};

function SettingsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();
  const formErrors = useWorkforceFormErrors();

  const canManage = hasPermission(WORKFORCE_PERMISSIONS.manageSiteAccess);

  const shiftTemplates = useShiftTemplates();
  const documentTypes = useWorkerDocumentTypes();
  const certificationTypes = useCertificationTypes();
  const accessRules = useSiteAccessRules();

  const [dialog, setDialog] = useState<RuleDialog | null>(null);
  const [form, setForm] = useState<RuleForm>(EMPTY_RULE);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const projects = useProjectOptions(dialog?.kind === "create" || dialog?.kind === "edit");

  const closeDialog = () => {
    setDialog(null);
    setForm(EMPTY_RULE);
    setFieldErrors({});
  };

  const onMutationError = (raised: unknown) => setFieldErrors(formErrors.fieldErrors(raised));

  const create = useWorkforceMutation(
    (body: SiteAccessRuleCreateBody) => client.workforce.siteAccessRules.create(body),
    {
      onSuccess: () => {
        closeDialog();
        accessRules.reload();
      },
      onError: onMutationError,
    }
  );

  const update = useWorkforceMutation(
    (row: SiteAccessRule, body: SiteAccessRuleWriteBody) =>
      client.workforce.siteAccessRules.update(row.id, body, row.row_version),
    {
      onSuccess: () => {
        closeDialog();
        accessRules.reload();
      },
      onError: onMutationError,
    }
  );

  const remove = useWorkforceMutation(
    (row: SiteAccessRule) => client.workforce.siteAccessRules.remove(row.id, row.row_version),
    {
      onSuccess: () => {
        closeDialog();
        accessRules.reload();
      },
    }
  );

  const pending = create.loading || update.loading || remove.loading;
  const mutationError = create.error ?? update.error ?? remove.error;
  const conflictError =
    [create.error, update.error, remove.error].find((raised) => errors.isStale(raised)) ?? null;
  const resetMutations = () => {
    create.reset();
    update.reset();
    remove.reset();
  };

  const openDialog = (next: RuleDialog) => {
    resetMutations();
    setFieldErrors({});
    setForm(
      next.kind === "edit"
        ? {
            project: next.row.project,
            require_active_assignment: next.row.require_active_assignment,
            require_safety_induction: next.row.require_safety_induction,
            required_certification_types: [...next.row.required_certification_types],
            required_document_types: [...next.row.required_document_types],
          }
        : EMPTY_RULE
    );
    setDialog(next);
  };

  const submit = () => {
    if (dialog === null) return;
    if (dialog.kind === "delete") {
      void remove.mutate(dialog.row);
      return;
    }
    const body: SiteAccessRuleWriteBody = {
      require_active_assignment: form.require_active_assignment,
      require_safety_induction: form.require_safety_induction,
      required_certification_types: form.required_certification_types,
      required_document_types: form.required_document_types,
    };
    if (dialog.kind === "create") {
      void create.mutate({ ...body, project: form.project });
      return;
    }
    void update.mutate(dialog.row, body);
  };

  const yesNo = (value: boolean): string => (value ? t("common.yes") : t("common.no"));

  const shiftColumns: ReadonlyArray<WorkforceColumn<ShiftTemplate>> = [
    { key: "name", header: t("workforce.common.field.name"), render: (row) => row.name },
    {
      key: "start",
      header: t("workforce.shiftTemplates.startTime"),
      render: (row) => row.start_time,
    },
    { key: "end", header: t("workforce.shiftTemplates.endTime"), render: (row) => row.end_time },
    {
      key: "break",
      header: t("workforce.shiftTemplates.breakMinutes"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(row.break_minutes),
    },
    {
      key: "grace",
      header: t("workforce.shiftTemplates.graceMinutes"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(row.grace_minutes),
    },
    {
      key: "midnight",
      header: t("workforce.shiftTemplates.crossesMidnight"),
      render: (row) => yesNo(row.crosses_midnight),
    },
  ];

  const documentTypeColumns: ReadonlyArray<WorkforceColumn<WorkerDocumentType>> = [
    { key: "code", header: t("workforce.common.field.code"), render: (row) => row.code },
    { key: "name", header: t("workforce.common.field.name"), render: (row) => row.name },
    {
      key: "expiry",
      header: t("workforce.documentTypes.requiresExpiry"),
      render: (row) => yesNo(row.requires_expiry),
    },
    {
      key: "siteAccess",
      header: t("workforce.documentTypes.requiredForSiteAccess"),
      render: (row) => yesNo(row.required_for_site_access),
    },
  ];

  const certificationTypeColumns: ReadonlyArray<WorkforceColumn<CertificationType>> = [
    { key: "code", header: t("workforce.common.field.code"), render: (row) => row.code },
    { key: "name", header: t("workforce.common.field.name"), render: (row) => row.name },
    {
      key: "expiry",
      header: t("workforce.certificationTypes.requiresExpiry"),
      render: (row) => yesNo(row.requires_expiry),
    },
    {
      key: "validity",
      header: t("workforce.certificationTypes.validityMonths"),
      numeric: true,
      render: (row) => countText(row.validity_months),
    },
  ];

  const accessRuleColumns: ReadonlyArray<WorkforceColumn<SiteAccessRule>> = [
    {
      key: "project",
      header: t("workforce.common.field.project"),
      // То Phase 18 ин ҷо UUID-и ПУРРАИ лоиҳа меистод.
      render: (row) => projectCell(row.project_name, row.project),
    },
    {
      key: "assignment",
      header: t("workforce.siteAccess.requireAssignment"),
      render: (row) => yesNo(row.require_active_assignment),
    },
    {
      key: "induction",
      header: t("workforce.siteAccess.requireInduction"),
      render: (row) => yesNo(row.require_safety_induction),
    },
    {
      key: "certTypes",
      header: t("workforce.certificationTypes.title"),
      numeric: true,
      render: (row) => countText(row.required_certification_types.length),
    },
    {
      key: "docTypes",
      header: t("workforce.documentTypes.title"),
      numeric: true,
      render: (row) => countText(row.required_document_types.length),
    },
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) => (
        <RowActions
          canManage={canManage}
          disabled={pending}
          editLabel={t("workforce.common.action.edit")}
          deleteLabel={t("workforce.common.action.delete")}
          onEdit={() => openDialog({ kind: "edit", row })}
          onDelete={() => openDialog({ kind: "delete", row })}
        />
      ),
    },
  ];

  const isForm = dialog?.kind === "create" || dialog?.kind === "edit";

  /** Интихоби бисёркарата: ID-ҳои интихобшуда аз `<select multiple>`. */
  const multiValues = (element: HTMLSelectElement): string[] =>
    [...element.selectedOptions].map((option) => option.value);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <WorkforcePageHeader
        title={`${t("workforce.common.moduleName")} · ${t("nav.settings")}`}
        backHref={workforceRoutes.home}
        backLabel={t("workforce.common.moduleName")}
      />

      <SettingsSection
        title={t("workforce.shiftTemplates.title")}
        query={shiftTemplates}
        columns={shiftColumns}
        rowKey={(row) => row.id}
      />
      <SettingsSection
        title={t("workforce.documentTypes.title")}
        query={documentTypes}
        columns={documentTypeColumns}
        rowKey={(row) => row.id}
      />
      <SettingsSection
        title={t("workforce.certificationTypes.title")}
        query={certificationTypes}
        columns={certificationTypeColumns}
        rowKey={(row) => row.id}
      />
      <SettingsSection
        title={t("workforce.siteAccess.ruleTitle")}
        query={accessRules}
        columns={accessRuleColumns}
        rowKey={(row) => row.id}
        action={
          canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              onClick={() => openDialog({ kind: "create" })}
            >
              {t("workforce.siteAccess.ruleCreateTitle")}
            </button>
          ) : null
        }
      />

      <WorkforceDialog
        open={dialog !== null && conflictError === null}
        title={
          dialog?.kind === "create"
            ? t("workforce.siteAccess.ruleCreateTitle")
            : dialog?.kind === "edit"
              ? t("workforce.siteAccess.ruleEditTitle")
              : t("workforce.siteAccess.ruleDeleteTitle")
        }
        message={dialog?.kind === "create" ? t("workforce.siteAccess.ruleOnePerProject") : undefined}
        danger={dialog?.kind === "delete"}
        pending={pending}
        confirmLabel={
          dialog?.kind === "create"
            ? t("workforce.common.action.create")
            : dialog?.kind === "edit"
              ? t("workforce.common.action.save")
              : t("workforce.common.confirm")
        }
        confirmDisabled={isForm && dialog.kind === "create" && form.project === ""}
        error={
          mutationError === null || mutationError === undefined || errors.isStale(mutationError)
            ? null
            : errors.message(mutationError)
        }
        onConfirm={submit}
        onCancel={closeDialog}
      >
        {isForm ? (
          <>
            {dialog.kind === "create" ? (
              <WorkforceField
                label={t("workforce.common.field.project")}
                htmlFor="rule-project"
                required
                error={fieldErrors.project}
              >
                {({ describedBy, invalid }) => (
                  <select
                    id="rule-project"
                    style={controlStyle(invalid)}
                    aria-describedby={describedBy}
                    value={form.project}
                    onChange={(event) =>
                      setForm((previous) => ({ ...previous, project: event.target.value }))
                    }
                  >
                    <option value="">{t("workforce.common.notSet")}</option>
                    {(projects.data?.results ?? []).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                )}
              </WorkforceField>
            ) : null}

            <WorkforceField
              label={t("workforce.siteAccess.requireAssignment")}
              htmlFor="rule-assignment"
            >
              {({ describedBy }) => (
                <input
                  id="rule-assignment"
                  type="checkbox"
                  aria-describedby={describedBy}
                  checked={form.require_active_assignment}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      require_active_assignment: event.target.checked,
                    }))
                  }
                />
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.siteAccess.requireInduction")}
              htmlFor="rule-induction"
            >
              {({ describedBy }) => (
                <input
                  id="rule-induction"
                  type="checkbox"
                  aria-describedby={describedBy}
                  checked={form.require_safety_induction}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      require_safety_induction: event.target.checked,
                    }))
                  }
                />
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.siteAccess.requiredCertificationTypes")}
              htmlFor="rule-cert-types"
              error={fieldErrors.required_certification_types}
            >
              {({ describedBy, invalid }) => (
                <select
                  id="rule-cert-types"
                  multiple
                  size={4}
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.required_certification_types}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      required_certification_types: multiValues(event.target),
                    }))
                  }
                >
                  {(certificationTypes.data ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </WorkforceField>

            <WorkforceField
              label={t("workforce.siteAccess.requiredDocumentTypes")}
              htmlFor="rule-doc-types"
              error={fieldErrors.required_document_types}
            >
              {({ describedBy, invalid }) => (
                <select
                  id="rule-doc-types"
                  multiple
                  size={4}
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.required_document_types}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      required_document_types: multiValues(event.target),
                    }))
                  }
                >
                  {(documentTypes.data ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </WorkforceField>
          </>
        ) : null}
      </WorkforceDialog>

      <WorkforceVersionConflictDialog
        error={conflictError}
        onReload={() => {
          resetMutations();
          closeDialog();
          accessRules.reload();
        }}
        onDismiss={resetMutations}
      />
    </div>
  );
}

export function WorkforceSettingsView() {
  return (
    <WorkforceGuard>
      <SettingsContent />
    </WorkforceGuard>
  );
}
