"use client";

// Идоракунандаи дастаҳои фурӯш (`/crm/sales-teams/`).
//
// *** ЧАРО ҶУДО АЗ `CrmDictionaryManager` ***
// `SalesTeam` луғат НЕСТ: он `TenantOwnedModel` аст (сатри глобалӣ надорад),
// `sort_order` ва `description` надорад, вале ду M2M дорад (`members`,
// `projects`) ва `manager`. Ҳамон қароре, ки backend дар `views_dictionaries`
// қабул кардааст — он низ `SalesTeamViewSet`-ро аз `_BaseDictionaryViewSet`
// ҷудо кардааст.
//
// *** ЧАРО УЗВИЯТ ҲАМЧУН РӮЙХАТИ ID ***
// Serializer `members`/`projects`-ро ҳамчун `PrimaryKeyRelatedField` медиҳад ва
// мегирад — на объекти дарунӣ. Дар қарордоди Phase 3 барои CRM ҳеҷ endpoint-и
// «корбарони ширкат»-и дастрас нест, бинобар ин рӯйхати интихоб сохта
// намешавад: ин ё дархости бегона мехост, ё рӯйхати қалбакӣ. Ба ҷои он
// майдони ID бо санҷиши ШАКЛ ва огоҳии ошкоро гузошта шудааст, ва хатои
// `cross_tenant_reference`-и сервер ҳамчун паёми фаҳмо нишон дода мешавад.
//
// *** РӮЙХАТ ПУРРА ИВАЗ МЕШАВАД ***
// `PATCH` бо `members` рӯйхатро ПУРРА мегузорад (на илова мекунад) — ҳамин дар
// тавзеҳи майдон навишта шудааст, то корбар тасодуфан ҳамаро наканад.

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  SalesTeam,
  SalesTeamCreateBody,
  SalesTeamFilters,
  SalesTeamUpdateBody,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmConfirmDialog,
  CrmDataTable,
  CrmFilters,
  CrmForm,
  CrmPageHeader,
  CrmPagination,
  CrmSearchInput,
  CrmStatusBadge,
  clearCrmDictionariesCache,
  crmColors,
  panelStyle,
  useCrmError,
  useCrmList,
  useCrmMutation,
  type CrmColumn,
} from "../shared";
import { CrmPermissionGuard } from "../shared/stateful";
import { isDuplicateCodeError } from "./errors";
import { CRM_SETTINGS_VIEW_PERMISSION } from "./CrmDictionaryManager";

/** Иҷозати таҳрири даста — `services_dictionaries.MANAGE_TEAMS_PERMISSION`. */
export const CRM_SETTINGS_MANAGE_TEAMS_PERMISSION = "crm_settings.manage_teams";

/** Пешфарзи филтрҳо — объекти сатҳи МОДУЛ (талаботи `useCrmList`). */
const FILTER_DEFAULTS = { search: "", include_inactive: "" };

/** Шакли UUID-и версияи 1..8 — ҳамон шакле, ки DRF қабул мекунад. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Оё сатр шакли UUID дорад? */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

/**
 * Рӯйхати ID-ро аз матни бо вергул ҷудошуда мебарорад.
 *
 * Бармегардонад ҳам ID-ҳои дуруст ва ҳам сатрҳои НОДУРУСТ — форма бояд маҳз
 * онҳоро ном ба ном нишон диҳад, вагарна корбар намедонад, кадомаш хатост.
 */
export function parseIdList(raw: string): { ids: UUID[]; invalid: string[] } {
  const ids: UUID[] = [];
  const invalid: string[] = [];
  for (const part of raw.split(",")) {
    const value = part.trim();
    if (value === "") continue;
    if (isUuid(value)) ids.push(value);
    else invalid.push(value);
  }
  return { ids, invalid };
}

/** Рӯйхати ID-ро ба матни таҳриршаванда меорад. */
export function formatIdList(ids: readonly UUID[]): string {
  return ids.join(", ");
}

/** Ҳолати формаи даста. */
interface TeamFormState {
  code: string;
  name: string;
  manager: string;
  members: string;
  projects: string;
  isActive: boolean;
}

const EMPTY_FORM: TeamFormState = {
  code: "",
  name: "",
  manager: "",
  members: "",
  projects: "",
  isActive: true,
};

export function CrmSalesTeamManager() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const { message, fieldErrors } = useCrmError();
  // Тавзеҳот бо `aria-describedby` баста мешаванд, на дар дохили `<label>` —
  // вагарна номи дастраси майдон тамоми абзац мешуд.
  const formId = useId();
  const fieldId = (name: string): string => `${formId}-${name}`;

  const canManage = hasPermission(CRM_SETTINGS_MANAGE_TEAMS_PERMISSION);

  const [editing, setEditing] = useState<SalesTeam | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<TeamFormState>(EMPTY_FORM);
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  const list = useCrmList<SalesTeam, typeof FILTER_DEFAULTS>({
    defaults: FILTER_DEFAULTS,
    fetch: (params) => {
      const query: SalesTeamFilters = {
        page: params.page,
        page_size: params.page_size,
        search: params.search === "" ? undefined : params.search,
        include_inactive: params.include_inactive === "1" ? true : undefined,
      };
      return client.crm.dictionaries.salesTeams.list(query);
    },
  });

  const { reload, setFilters, clearFilters } = list;

  const afterWrite = useCallback(() => {
    clearCrmDictionariesCache();
    setSaved(true);
    setDirty(false);
    setFormOpen(false);
    setEditing(null);
    reload();
  }, [reload]);

  const create = useCrmMutation(
    (body: SalesTeamCreateBody) => client.crm.dictionaries.salesTeams.create(body),
    { onSuccess: afterWrite }
  );
  const update = useCrmMutation(
    (id: UUID, body: SalesTeamUpdateBody) => client.crm.dictionaries.salesTeams.update(id, body),
    { onSuccess: afterWrite }
  );

  const saving = create.loading || update.loading;
  const error = create.error ?? update.error;
  const serverFields = fieldErrors(error);
  const duplicateCode = isDuplicateCodeError(error);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(timer);
  }, [saved]);

  const members = parseIdList(form.members);
  const projects = parseIdList(form.projects);
  const managerInvalid = form.manager.trim() !== "" && !isUuid(form.manager);
  const formInvalid = members.invalid.length > 0 || projects.invalid.length > 0 || managerInvalid;

  const patch = useCallback((next: Partial<TeamFormState>) => {
    setForm((previous) => ({ ...previous, ...next }));
    setDirty(true);
  }, []);

  const openCreate = useCallback(() => {
    create.reset();
    update.reset();
    setEditing(null);
    setForm(EMPTY_FORM);
    setDirty(false);
    setFormOpen(true);
  }, [create, update]);

  const openEdit = useCallback(
    (row: SalesTeam) => {
      create.reset();
      update.reset();
      setEditing(row);
      setForm({
        code: row.code,
        name: row.name,
        manager: row.manager ?? "",
        members: formatIdList(row.members),
        projects: formatIdList(row.projects),
        isActive: row.is_active,
      });
      setDirty(false);
      setFormOpen(true);
    },
    [create, update]
  );

  const submit = useCallback(() => {
    const managerValue = form.manager.trim();
    if (editing === null) {
      void create.mutate({
        code: form.code.trim(),
        name: form.name.trim(),
        // `null` маънои «роҳбар нест» дорад ва аз сатри холӣ фарқ мекунад.
        manager: managerValue === "" ? null : managerValue,
        members: members.ids,
        projects: projects.ids,
        is_active: form.isActive,
      });
      return;
    }
    void update.mutate(editing.id, {
      name: form.name.trim(),
      manager: managerValue === "" ? null : managerValue,
      members: members.ids,
      projects: projects.ids,
      is_active: form.isActive,
    });
  }, [create, editing, form, members.ids, projects.ids, update]);

  const columns = useMemo<ReadonlyArray<CrmColumn<SalesTeam>>>(
    () => [
      {
        key: "name",
        header: t("crm.dictionaries.name"),
        render: (row) => (
          <span className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600 }}>{row.name}</span>
            <code className="muted" style={{ fontSize: 12 }}>
              {row.code}
            </code>
          </span>
        ),
      },
      {
        key: "manager",
        header: t("crm.dictionaries.team.manager"),
        hideOnMobile: true,
        render: (row) =>
          row.manager === null ? (
            <span className="muted">{t("crm.settings.team.noManager")}</span>
          ) : (
            <code style={{ fontSize: 12 }}>{row.manager}</code>
          ),
      },
      {
        key: "members",
        header: t("crm.settings.team.memberCount"),
        align: "end",
        render: (row) => row.members.length,
      },
      {
        key: "projects",
        header: t("crm.settings.team.projectCount"),
        align: "end",
        hideOnMobile: true,
        render: (row) => row.projects.length,
      },
      {
        key: "is_active",
        header: t("crm.common.status"),
        render: (row) =>
          row.is_active ? (
            <CrmStatusBadge label={t("crm.dictionaries.active")} tone="success" />
          ) : (
            <CrmStatusBadge
              label={t("crm.dictionaries.inactive")}
              tone="muted"
              title={t("crm.dictionaries.inactiveHint")}
            />
          ),
      },
      {
        key: "actions",
        header: t("crm.common.actions"),
        align: "end",
        render: (row) =>
          canManage ? (
            <button type="button" className="crm-focusable" onClick={() => openEdit(row)}>
              {t("crm.common.edit")}
            </button>
          ) : (
            <span className="muted" style={{ fontSize: 12 }}>
              {t("crm.settings.cannotManage")}
            </span>
          ),
      },
    ],
    [canManage, openEdit, t]
  );

  const activeFilterCount = [list.filters.search, list.filters.include_inactive].filter(
    (value) => value !== ""
  ).length;

  return (
    <CrmPermissionGuard permission={CRM_SETTINGS_VIEW_PERMISSION}>
      <div className="stack" style={{ gap: 20 }}>
        <CrmPageHeader
          title={t("crm.settings.teams.title")}
          subtitle={t("crm.settings.teams.hint")}
          actions={
            canManage ? (
              <button
                type="button"
                className="crm-focusable"
                onClick={openCreate}
                style={{
                  background: crmColors.accent,
                  borderColor: crmColors.accent,
                  color: "#fff",
                  fontWeight: 600,
                }}
              >
                {t("crm.settings.newTeam")}
              </button>
            ) : null
          }
        />

        {saved ? (
          <p role="status" aria-live="polite" style={{ margin: 0, color: crmColors.accent }}>
            {t("crm.settings.saved")}
          </p>
        ) : null}

        <CrmFilters
          activeCount={activeFilterCount}
          onClear={list.hasActiveFilters ? clearFilters : undefined}
          toolbar={
            <CrmSearchInput
              value={list.filters.search}
              onChange={(value) => setFilters({ search: value })}
            />
          }
        >
          <label className="row" style={{ gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={list.filters.include_inactive === "1"}
              onChange={(event) =>
                setFilters({ include_inactive: event.target.checked ? "1" : "" })
              }
              style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
            />
            <span>{t("crm.settings.showInactive")}</span>
          </label>
        </CrmFilters>

        <CrmDataTable<SalesTeam>
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          caption={t("crm.settings.teams.title")}
          loading={list.loading}
          error={list.error === null ? null : message(list.error)}
          onRetry={reload}
          filtered={list.hasActiveFilters}
          // *** ЧАРО МАТНИ ҲОЛАТИ ХОЛӢ БА ФИЛТР ВОБАСТА АСТ ***
          // `CrmEmptyState` сарлавҳаи ОШКОРОро аз `variant` боло мегузорад.
          // «Луғат холӣ аст» ҳангоми ҷустуҷӯ ё филтри «ғайрифаъолҳо» дурӯғ
          // мебуд — дастаҳо ҳастанд, танҳо ин филтр онҳоро намебинад.
          emptyTitle={
            list.hasActiveFilters
              ? t("crm.dictionaries.emptyFiltered")
              : t("crm.dictionaries.empty")
          }
          emptyHint={
            list.hasActiveFilters
              ? t("crm.dictionaries.emptyFilteredHint")
              : t("crm.dictionaries.emptyHint")
          }
        />

        <CrmPagination
          page={list.page}
          pageSize={list.pageSize}
          count={list.count}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          disabled={list.loading}
        />

        {formOpen && canManage ? (
          <CrmForm
            className="stack"
            style={{ ...panelStyle, gap: 14 }}
            aria-label={
              editing === null ? t("crm.settings.createTeamTitle") : t("crm.settings.editTeamTitle")
            }
            onSubmit={(event) => {
              event.preventDefault();
              if (!formInvalid) submit();
            }}
          >
            <h2 style={{ margin: 0, fontSize: 16 }}>
              {editing === null
                ? t("crm.settings.createTeamTitle")
                : t("crm.settings.editTeamTitle")}
            </h2>

            <div className="stack" style={{ gap: 4, fontSize: 13 }}>
              <label htmlFor={fieldId("code")} style={{ fontWeight: 600 }}>
                {t("crm.dictionaries.code")} <span aria-hidden="true">*</span>
              </label>
              <span id={fieldId("code-hint")} className="muted" style={{ fontSize: 12 }}>
                {editing === null ? t("crm.settings.codeHint") : t("crm.settings.codeLocked")}
              </span>
              <input
                id={fieldId("code")}
                type="text"
                required
                maxLength={40}
                value={form.code}
                disabled={editing !== null || saving}
                aria-invalid={duplicateCode ? true : undefined}
                aria-describedby={
                  duplicateCode
                    ? `${fieldId("code-hint")} ${fieldId("code-error")}`
                    : fieldId("code-hint")
                }
                onChange={(event) => patch({ code: event.target.value })}
              />
              {duplicateCode ? (
                <span id={fieldId("code-error")} className="error" style={{ fontSize: 12 }}>
                  {t("crm.dictionaries.duplicateCode")} {t("crm.dictionaries.duplicateCodeHint")}
                </span>
              ) : null}
            </div>

            <div className="stack" style={{ gap: 4, fontSize: 13 }}>
              <label htmlFor={fieldId("name")} style={{ fontWeight: 600 }}>
                {t("crm.dictionaries.name")} <span aria-hidden="true">*</span>
              </label>
              <input
                id={fieldId("name")}
                type="text"
                required
                maxLength={255}
                value={form.name}
                disabled={saving}
                aria-invalid={serverFields.name === undefined ? undefined : true}
                onChange={(event) => patch({ name: event.target.value })}
              />
              {serverFields.name === undefined ? null : (
                <span className="error" style={{ fontSize: 12 }}>
                  {serverFields.name}
                </span>
              )}
            </div>

            <div className="stack" style={{ gap: 4, fontSize: 13 }}>
              <label htmlFor={fieldId("manager")} style={{ fontWeight: 600 }}>
                {t("crm.dictionaries.team.manager")}
              </label>
              <span id={fieldId("manager-hint")} className="muted" style={{ fontSize: 12 }}>
                {t("crm.settings.team.managerHint")}
              </span>
              <input
                id={fieldId("manager")}
                type="text"
                value={form.manager}
                disabled={saving}
                aria-describedby={fieldId("manager-hint")}
                aria-invalid={managerInvalid || serverFields.manager !== undefined ? true : undefined}
                onChange={(event) => patch({ manager: event.target.value })}
              />
              {managerInvalid ? (
                <span className="error" style={{ fontSize: 12 }}>
                  {t("crm.settings.team.invalidId")}
                </span>
              ) : null}
              {serverFields.manager === undefined ? null : (
                <span className="error" style={{ fontSize: 12 }}>
                  {serverFields.manager}
                </span>
              )}
            </div>

            <div className="stack" style={{ gap: 4, fontSize: 13 }}>
              <label htmlFor={fieldId("members")} style={{ fontWeight: 600 }}>
                {t("crm.dictionaries.team.members")}
              </label>
              <span id={fieldId("members-hint")} className="muted" style={{ fontSize: 12 }}>
                {t("crm.settings.team.membersHint")}
              </span>
              <textarea
                id={fieldId("members")}
                rows={2}
                value={form.members}
                disabled={saving}
                aria-describedby={fieldId("members-hint")}
                aria-invalid={members.invalid.length > 0 ? true : undefined}
                onChange={(event) => patch({ members: event.target.value })}
              />
              {members.invalid.length === 0 ? null : (
                <span className="error" style={{ fontSize: 12 }}>
                  {t("crm.settings.team.invalidId")}: {members.invalid.join(", ")}
                </span>
              )}
              {serverFields.members === undefined ? null : (
                <span className="error" style={{ fontSize: 12 }}>
                  {serverFields.members}
                </span>
              )}
            </div>

            <div className="stack" style={{ gap: 4, fontSize: 13 }}>
              <label htmlFor={fieldId("projects")} style={{ fontWeight: 600 }}>
                {t("crm.dictionaries.team.projects")}
              </label>
              <span id={fieldId("projects-hint")} className="muted" style={{ fontSize: 12 }}>
                {t("crm.settings.team.projectsHint")}
              </span>
              <textarea
                id={fieldId("projects")}
                rows={2}
                value={form.projects}
                disabled={saving}
                aria-describedby={fieldId("projects-hint")}
                aria-invalid={projects.invalid.length > 0 ? true : undefined}
                onChange={(event) => patch({ projects: event.target.value })}
              />
              {projects.invalid.length === 0 ? null : (
                <span className="error" style={{ fontSize: 12 }}>
                  {t("crm.settings.team.invalidId")}: {projects.invalid.join(", ")}
                </span>
              )}
              {serverFields.projects === undefined ? null : (
                <span className="error" style={{ fontSize: 12 }}>
                  {serverFields.projects}
                </span>
              )}
            </div>

            <div className="row" style={{ gap: 8, fontSize: 13 }}>
              <input
                id={fieldId("active")}
                type="checkbox"
                checked={form.isActive}
                disabled={saving}
                onChange={(event) => patch({ isActive: event.target.checked })}
                style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
              />
              <label htmlFor={fieldId("active")}>{t("crm.dictionaries.active")}</label>
            </div>

            {error === null || duplicateCode ? null : (
              <p role="alert" className="error" style={{ margin: 0 }}>
                {message(error)}
              </p>
            )}

            <div className="row" style={{ gap: 8 }}>
              <button
                type="submit"
                className="crm-focusable"
                disabled={saving || formInvalid}
                style={{
                  background: crmColors.accent,
                  borderColor: crmColors.accent,
                  color: "#fff",
                  fontWeight: 600,
                }}
              >
                {saving ? t("crm.common.saving") : t("crm.common.save")}
              </button>
              <button
                type="button"
                className="crm-focusable"
                disabled={saving}
                onClick={() => {
                  if (dirty) setDiscardOpen(true);
                  else {
                    setFormOpen(false);
                    setEditing(null);
                  }
                }}
              >
                {t("crm.common.cancel")}
              </button>
            </div>
          </CrmForm>
        ) : null}

        <CrmConfirmDialog
          open={discardOpen}
          title={t("crm.common.unsavedChangesTitle")}
          message={t("crm.common.confirmDiscard")}
          confirmLabel={t("crm.common.leaveWithoutSaving")}
          cancelLabel={t("crm.common.stayOnPage")}
          danger
          onConfirm={() => {
            setDiscardOpen(false);
            setDirty(false);
            setFormOpen(false);
            setEditing(null);
          }}
          onCancel={() => setDiscardOpen(false)}
        />
      </div>
    </CrmPermissionGuard>
  );
}

export default CrmSalesTeamManager;
