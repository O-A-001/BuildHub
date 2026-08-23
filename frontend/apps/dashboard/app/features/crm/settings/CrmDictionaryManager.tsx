"use client";

// Идоракунандаи УМУМИИ чор луғати CRM: манбаъҳо, марҳилаҳо, сабабҳои бохт,
// навъҳои фаъолият.
//
// *** ЧАРО ЯК КОМПОНЕНТ БАРОИ ЧОР САҲИФА ***
// Чор луғат ҳамон қоидаҳоро доранд: сатри ГЛОБАЛӢ танҳохонданист, ҳазф вуҷуд
// надорад (`is_active=false`), `PATCH`-и бетағйир иҷозат аст, коди такрорӣ 409
// медиҳад. Агар ҳар саҳифа нусхаи худро медошт, яке аз онҳо дер ё зуд яке аз
// ин қоидаҳоро гум мекард. Фарқи луғатҳо танҳо дар МАЙДОНҲОи иловагӣ аст, ва
// маҳз онҳо ҳамчун prop дода мешаванд.
//
// *** БАДАНИ ДАРХОСТ АЗ ҶОНИБИ САҲИФА СОХТА МЕШАВАД ***
// `toCreateBody`/`toUpdateBody` ба саҳифа тааллуқ доранд, зеро танҳо он типи
// дақиқи баданро медонад (`LeadSourceCreateBody` ва ғ.). Ҳамин тавр ин ҷо ҳеҷ
// `as` лозим нест: компоненти умумӣ бо generic кор мекунад ва типро вайрон
// намекунад.
//
// *** КЭШИ ЛУҒАТҲО ***
// Баъди ҳар навиштан `clearCrmDictionariesCache()` даъват мешавад. Бе он
// саҳифаҳои дигар (форма-и lead, филтри аҳд) то навсозии браузер номи кӯҳнаро
// нишон медоданд — кэш дар сатҳи модул аст ва худаш кӯҳна намешавад.

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  CrmDictionaryBase,
  CrmDictionaryFilters,
  Paginated,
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
  useCrmDictionaries,
  useCrmError,
  useCrmList,
  useCrmMutation,
  type CrmColumn,
} from "../shared";
import { CrmPermissionGuard } from "../shared/stateful";
import { isDuplicateCodeError, systemLockedFields } from "./errors";

/** Иҷозати ХОНИШи ҳамаи саҳифаҳои танзимот — `services_dictionaries.VIEW_PERMISSION`. */
export const CRM_SETTINGS_VIEW_PERMISSION = "crm_settings.view";

/** Пешфарзи филтрҳо — объекти сатҳи МОДУЛ (талаботи `useCrmList`). */
const FILTER_DEFAULTS = { search: "", scope: "", include_inactive: "" };

/** Майдони иловагии як луғати мушаххас. */
export interface CrmDictionaryFieldSpec {
  /** Номи майдон дар бадани API (`source_type`, `color`, `is_closed`, ...). */
  name: string;
  label: string;
  hint?: string;
  kind: "text" | "checkbox" | "enum";
  /** Барои `kind: "enum"` — номи enum дар `/crm/meta/enums/`. */
  enumName?: string;
  /**
   * Оё сатри `is_system` инро таҳрир карда метавонад?
   *
   * Сарчашма — `services_dictionaries.SYSTEM_EDITABLE_FIELDS`. Сервер ба ҳар
   * ҳол месанҷад; ин ҷо танҳо барои он аст, ки корбар майдони бефоида нахӯрад.
   */
  systemEditable?: boolean;
}

/** Ҳолати формаи луғат. */
export interface CrmDictionaryFormState {
  code: string;
  name: string;
  description: string;
  /** Матни майдони рақамӣ — табдил дар `toCreateBody`-и саҳифа. */
  sortOrder: string;
  isActive: boolean;
  extras: Record<string, string | boolean>;
}

/** Ҳолати холии форма. */
function emptyForm(extras: Record<string, string | boolean>): CrmDictionaryFormState {
  return { code: "", name: "", description: "", sortOrder: "0", isActive: true, extras };
}

// --- хониши бехатари ҳолати форма ---------------------------------------------
// `extras` як харитаи умумист (`string | boolean`), зеро як компонент чор
// луғати гуногунро хизмат мекунад. Саҳифа бошад типи ДАҚИҚи бадан месозад,
// бинобар ин се ёрдамчии зерин ҷои ягонаи табдиланд — ҳамин тавр дар ҳеҷ
// саҳифа `as` лозим намешавад.

/** Қимати матнии майдони иловагӣ (ё сатри холӣ). */
export function extraText(extras: Record<string, string | boolean>, name: string): string {
  const value = extras[name];
  return typeof value === "string" ? value : "";
}

/** Қимати мантиқии майдони иловагӣ. */
export function extraFlag(extras: Record<string, string | boolean>, name: string): boolean {
  return extras[name] === true;
}

/**
 * Матни майдони рақамиро ба `sort_order` меорад.
 *
 * Майдони холӣ ё матни нодуруст ба `0` меафтад, на ба `NaN`: `NaN` дар JSON
 * ба `null` табдил меёфт ва сервер 400 медод.
 */
export function toSortOrder(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export interface CrmDictionaryManagerProps<TRow extends CrmDictionaryBase, TCreate, TUpdate> {
  title: string;
  hint: string;
  /** Коди иҷозати `manage_*` барои ҳамин луғат. */
  managePermission: string;
  fetchPage: (params: CrmDictionaryFilters) => Promise<Paginated<TRow>>;
  createRow: (body: TCreate) => Promise<TRow>;
  updateRow: (id: UUID, body: TUpdate) => Promise<TRow>;
  toCreateBody: (state: CrmDictionaryFormState) => TCreate;
  toUpdateBody: (state: CrmDictionaryFormState, row: TRow) => TUpdate;
  /** Майдонҳои иловагии ҳамин луғат. */
  fields?: readonly CrmDictionaryFieldSpec[];
  /** Қиматҳои иловагии сатр барои форма (`null` = сатри нав). */
  extrasOf?: (row: TRow | null) => Record<string, string | boolean>;
  /** `DealStage.is_system` — сатри қисман қулф. */
  isSystemRow?: (row: TRow) => boolean;
  /** Сутунҳои иловагии ҷадвал. */
  extraColumns?: ReadonlyArray<CrmColumn<TRow>>;
}

export function CrmDictionaryManager<TRow extends CrmDictionaryBase, TCreate, TUpdate>({
  title,
  hint,
  managePermission,
  fetchPage,
  createRow,
  updateRow,
  toCreateBody,
  toUpdateBody,
  fields = [],
  extrasOf,
  isSystemRow,
  extraColumns = [],
}: CrmDictionaryManagerProps<TRow, TCreate, TUpdate>) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const dictionaries = useCrmDictionaries();
  // Ҳар майдон `id`-и худро мегирад: тавзеҳ бо `aria-describedby` баста
  // мешавад, на дар дохили `<label>` — вагарна номи ДАСТРАСи майдон тамоми
  // абзац мешуд ва screen reader онро ҳар бор пурра мехонд.
  const formId = useId();
  const codeId = `${formId}-code`;
  const nameId = `${formId}-name`;
  const descriptionId = `${formId}-description`;
  const sortId = `${formId}-sort`;
  const activeId = `${formId}-active`;

  const canManage = hasPermission(managePermission);
  const emptyExtras = useMemo(() => extrasOf?.(null) ?? {}, [extrasOf]);

  const [editing, setEditing] = useState<TRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CrmDictionaryFormState>(() => emptyForm(emptyExtras));
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  const list = useCrmList<TRow, typeof FILTER_DEFAULTS>({
    defaults: FILTER_DEFAULTS,
    fetch: (params) =>
      fetchPage({
        page: params.page,
        page_size: params.page_size,
        search: params.search === "" ? undefined : params.search,
        scope: params.scope === "global" || params.scope === "company" ? params.scope : undefined,
        include_inactive: params.include_inactive === "1" ? true : undefined,
      }),
  });

  const { reload, setFilters, clearFilters } = list;

  /** Пас аз навиштан кэши луғатҳои муштаракро тоза мекунад. */
  const afterWrite = useCallback(
    (row: TRow) => {
      clearCrmDictionariesCache();
      dictionaries.reload();
      setSaved(true);
      setDirty(false);
      setFormOpen(false);
      setEditing(null);
      reload();
      return row;
    },
    [dictionaries, reload]
  );

  const create = useCrmMutation((body: TCreate) => createRow(body), { onSuccess: afterWrite });
  const update = useCrmMutation((id: UUID, body: TUpdate) => updateRow(id, body), {
    onSuccess: afterWrite,
  });

  const saving = create.loading || update.loading;
  const error = create.error ?? update.error;
  const serverFields = fieldErrors(error);
  const lockedFields = systemLockedFields(error);
  const duplicateCode = isDuplicateCodeError(error);

  // Паёми «нигоҳ дошта шуд» набояд абадӣ монад.
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(timer);
  }, [saved]);

  const openCreate = useCallback(() => {
    create.reset();
    update.reset();
    setEditing(null);
    setForm(emptyForm(emptyExtras));
    setDirty(false);
    setFormOpen(true);
  }, [create, emptyExtras, update]);

  const openEdit = useCallback(
    (row: TRow) => {
      create.reset();
      update.reset();
      setEditing(row);
      setForm({
        code: row.code,
        name: row.name,
        description: row.description,
        sortOrder: String(row.sort_order),
        isActive: row.is_active,
        extras: extrasOf?.(row) ?? {},
      });
      setDirty(false);
      setFormOpen(true);
    },
    [create, extrasOf, update]
  );

  const closeForm = useCallback(() => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    setFormOpen(false);
    setEditing(null);
  }, [dirty]);

  const patch = useCallback((next: Partial<CrmDictionaryFormState>) => {
    setForm((previous) => ({ ...previous, ...next }));
    setDirty(true);
  }, []);

  const patchExtra = useCallback((name: string, value: string | boolean) => {
    setForm((previous) => ({ ...previous, extras: { ...previous.extras, [name]: value } }));
    setDirty(true);
  }, []);

  const systemLocked = editing !== null && (isSystemRow?.(editing) ?? false);
  const globalLocked = editing !== null && editing.is_global;

  const columns = useMemo<ReadonlyArray<CrmColumn<TRow>>>(
    () => [
      {
        key: "name",
        header: t("crm.dictionaries.name"),
        render: (row) => (
          <span className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600 }}>{row.name}</span>
            <span className="muted" style={{ fontSize: 12 }}>
              {row.description}
            </span>
          </span>
        ),
      },
      {
        key: "code",
        header: t("crm.dictionaries.code"),
        sortable: true,
        render: (row) => <code style={{ fontSize: 12 }}>{row.code}</code>,
      },
      ...extraColumns,
      {
        key: "flags",
        header: t("crm.common.status"),
        render: (row) => (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {row.is_global ? (
              <CrmStatusBadge
                label={t("crm.dictionaries.globalRow")}
                tone="info"
                title={t("crm.dictionaries.globalRowHint")}
              />
            ) : (
              <CrmStatusBadge label={t("crm.dictionaries.companyRow")} tone="neutral" />
            )}
            {(isSystemRow?.(row) ?? false) ? (
              <CrmStatusBadge
                label={t("crm.dictionaries.systemRow")}
                tone="accent"
                title={t("crm.dictionaries.systemRowHint")}
              />
            ) : null}
            {row.is_active ? null : (
              <CrmStatusBadge
                label={t("crm.dictionaries.inactive")}
                tone="muted"
                title={t("crm.dictionaries.inactiveHint")}
              />
            )}
          </span>
        ),
      },
      {
        key: "sort_order",
        header: t("crm.dictionaries.sortOrder"),
        align: "end",
        sortable: true,
        hideOnMobile: true,
        render: (row) => row.sort_order,
      },
      {
        key: "actions",
        header: t("crm.common.actions"),
        align: "end",
        render: (row) =>
          row.is_global ? (
            // Сатри глобалиро танҳо платформа тағйир медиҳад — тугмаи
            // ғайрифаъол додан бемаънист, сабабро ошкоро менависем.
            <span className="muted" style={{ fontSize: 12 }}>
              {t("crm.dictionaries.readOnly")}
            </span>
          ) : canManage ? (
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
    [canManage, extraColumns, isSystemRow, openEdit, t]
  );

  const activeFilterCount = [
    list.filters.search,
    list.filters.scope,
    list.filters.include_inactive,
  ].filter((value) => value !== "").length;

  return (
    <CrmPermissionGuard permission={CRM_SETTINGS_VIEW_PERMISSION}>
      <div className="stack" style={{ gap: 20 }}>
        <CrmPageHeader
          title={title}
          subtitle={hint}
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
                {t("crm.settings.newEntry")}
              </button>
            ) : null
          }
        />

        {saved ? (
          <p role="status" aria-live="polite" style={{ margin: 0, color: crmColors.positive, fontWeight: 600 }}>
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
          <label className="stack" style={{ gap: 4, fontSize: 13 }}>
            <span>{t("crm.settings.scope")}</span>
            <select
              value={list.filters.scope}
              onChange={(event) => setFilters({ scope: event.target.value })}
            >
              <option value="">{t("crm.settings.scope.all")}</option>
              <option value="global">{t("crm.settings.scope.global")}</option>
              <option value="company">{t("crm.settings.scope.company")}</option>
            </select>
          </label>
          <label className="row" style={{ gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={list.filters.include_inactive === "1"}
              onChange={(event) =>
                setFilters({ include_inactive: event.target.checked ? "1" : "" })
              }
              style={{ padding: 0, margin: 0 }}
            />
            <span>{t("crm.settings.showInactive")}</span>
          </label>
        </CrmFilters>

        <CrmDataTable<TRow>
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          caption={title}
          loading={list.loading}
          error={list.error === null ? null : message(list.error)}
          onRetry={reload}
          filtered={list.hasActiveFilters}
          // *** ЧАРО МАТНИ ҲОЛАТИ ХОЛӢ БА ФИЛТР ВОБАСТА АСТ ***
          // `CrmEmptyState` сарлавҳаи ОШКОРОро аз `variant` боло мегузорад.
          // «Луғат холӣ аст» ҳангоми ҷустуҷӯ ё филтри «ғайрифаъолҳо» дурӯғ
          // мебуд — сатрҳо ҳастанд, танҳо ин филтр онҳоро намебинад.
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
            aria-label={editing === null ? t("crm.settings.createTitle") : t("crm.settings.editTitle")}
            onSubmit={(event) => {
              event.preventDefault();
              if (editing === null) void create.mutate(toCreateBody(form));
              else void update.mutate(editing.id, toUpdateBody(form, editing));
            }}
          >
            <h2 style={{ margin: 0, fontSize: 16 }}>
              {editing === null ? t("crm.settings.createTitle") : t("crm.settings.editTitle")}
            </h2>

            {globalLocked ? (
              <p role="note" className="muted" style={{ margin: 0, fontSize: 13 }}>
                {t("crm.dictionaries.globalRowHint")}
              </p>
            ) : null}
            {systemLocked ? (
              <p role="note" className="muted" style={{ margin: 0, fontSize: 13 }}>
                {t("crm.dictionaries.systemRowHint")} {t("crm.settings.editableFields")}
              </p>
            ) : null}

            <div className="stack" style={{ gap: 4, fontSize: 13 }}>
              <label htmlFor={codeId} style={{ fontWeight: 600 }}>
                {t("crm.dictionaries.code")} <span aria-hidden="true">*</span>
              </label>
              <span id={`${codeId}-hint`} className="muted" style={{ fontSize: 12 }}>
                {editing === null ? t("crm.settings.codeHint") : t("crm.settings.codeLocked")}
              </span>
              <input
                id={codeId}
                type="text"
                required
                maxLength={40}
                value={form.code}
                // Код пас аз сохтан тағйир намеёбад: ба он lead ва аҳдҳои
                // кӯҳна истинод мекунанд, ва дар сатри системавӣ сервер онро
                // ошкоро рад мекунад.
                disabled={editing !== null || saving}
                aria-invalid={duplicateCode || serverFields.code !== undefined ? true : undefined}
                aria-describedby={[
                  `${codeId}-hint`,
                  duplicateCode ? `${codeId}-error` : undefined,
                  serverFields.code === undefined ? undefined : `${codeId}-server`,
                ]
                  .filter((value): value is string => value !== undefined)
                  .join(" ")}
                onChange={(event) => patch({ code: event.target.value })}
              />
              {duplicateCode ? (
                <span id={`${codeId}-error`} className="error" style={{ fontSize: 12 }}>
                  {t("crm.dictionaries.duplicateCode")} {t("crm.dictionaries.duplicateCodeHint")}
                </span>
              ) : null}
              {serverFields.code === undefined ? null : (
                <span id={`${codeId}-server`} className="error" style={{ fontSize: 12 }}>
                  {serverFields.code}
                </span>
              )}
            </div>

            <div className="stack" style={{ gap: 4, fontSize: 13 }}>
              <label htmlFor={nameId} style={{ fontWeight: 600 }}>
                {t("crm.dictionaries.name")} <span aria-hidden="true">*</span>
              </label>
              <span id={`${nameId}-hint`} className="muted" style={{ fontSize: 12 }}>
                {t("crm.settings.nameHint")}
              </span>
              <input
                id={nameId}
                type="text"
                required
                maxLength={255}
                value={form.name}
                disabled={saving}
                aria-invalid={serverFields.name === undefined ? undefined : true}
                aria-describedby={
                  serverFields.name === undefined
                    ? `${nameId}-hint`
                    : `${nameId}-hint ${nameId}-error`
                }
                onChange={(event) => patch({ name: event.target.value })}
              />
              {serverFields.name === undefined ? null : (
                <span id={`${nameId}-error`} className="error" style={{ fontSize: 12 }}>
                  {serverFields.name}
                </span>
              )}
            </div>

            <div className="stack" style={{ gap: 4, fontSize: 13 }}>
              <label htmlFor={descriptionId} style={{ fontWeight: 600 }}>
                {t("crm.dictionaries.description")}
              </label>
              <span id={`${descriptionId}-hint`} className="muted" style={{ fontSize: 12 }}>
                {t("crm.settings.descriptionHint")}
              </span>
              <textarea
                id={descriptionId}
                rows={2}
                value={form.description}
                disabled={saving}
                aria-describedby={`${descriptionId}-hint`}
                onChange={(event) => patch({ description: event.target.value })}
              />
            </div>

            <div className="stack" style={{ gap: 4, fontSize: 13 }}>
              <label htmlFor={sortId} style={{ fontWeight: 600 }}>
                {t("crm.dictionaries.sortOrder")}
              </label>
              <span id={`${sortId}-hint`} className="muted" style={{ fontSize: 12 }}>
                {t("crm.settings.sortOrderHint")}
              </span>
              <input
                id={sortId}
                type="number"
                min={0}
                value={form.sortOrder}
                disabled={saving}
                aria-describedby={`${sortId}-hint`}
                onChange={(event) => patch({ sortOrder: event.target.value })}
              />
            </div>

            {fields.map((field) => (
              <CrmDictionaryExtraField
                key={field.name}
                field={field}
                value={form.extras[field.name] ?? (field.kind === "checkbox" ? false : "")}
                disabled={saving || (systemLocked && field.systemEditable !== true)}
                error={serverFields[field.name]}
                options={
                  field.enumName === undefined ? [] : dictionaries.options(field.enumName)
                }
                onChange={(value) => patchExtra(field.name, value)}
              />
            ))}

            <div className="row" style={{ gap: 8, fontSize: 13 }}>
              <input
                id={activeId}
                type="checkbox"
                checked={form.isActive}
                // Сатри системавӣ ғайрифаъол намешавад — сервер онро рад
                // мекунад, пас тугмаро умуман фаъол намекунем.
                disabled={saving || systemLocked}
                aria-describedby={`${activeId}-hint`}
                onChange={(event) => patch({ isActive: event.target.checked })}
                style={{ padding: 0, margin: 0 }}
              />
              <label htmlFor={activeId}>{t("crm.dictionaries.active")}</label>
            </div>
            <span id={`${activeId}-hint`} className="muted" style={{ fontSize: 12 }}>
              {systemLocked ? t("crm.settings.cannotDeactivateSystem") : t("crm.settings.activeHint")}
            </span>

            {lockedFields.length === 0 ? null : (
              <p role="alert" className="error" style={{ margin: 0, fontSize: 13 }}>
                {t("crm.dictionaries.systemRowHint")} ({lockedFields.join(", ")})
              </p>
            )}
            {error === null || duplicateCode ? null : (
              <p role="alert" className="error" style={{ margin: 0 }}>
                {message(error)}
              </p>
            )}

            <div className="row" style={{ gap: 8 }}>
              <button
                type="submit"
                className="crm-focusable"
                disabled={saving}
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
                onClick={closeForm}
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

/** Як майдони иловагии луғат. */
function CrmDictionaryExtraField({
  field,
  value,
  disabled,
  error,
  options,
  onChange,
}: {
  field: CrmDictionaryFieldSpec;
  value: string | boolean;
  disabled: boolean;
  error: string | undefined;
  options: readonly { value: string; label: string }[];
  onChange: (value: string | boolean) => void;
}) {
  const { t } = useLocale();
  // Ҳамон сабаби форма-и асосӣ: тавзеҳ БЕРУН аз `<label>` мемонад, вагарна он
  // ба номи дастраси майдон меафтад.
  const fieldId = useId();
  const hintId = `${fieldId}-hint`;
  // *** ЧАРО ХАТО ҲАМ БА `aria-describedby` МЕАФТАД (§15) ***
  // То ин ҷо `aria-invalid` гузошта мешуд, вале матни худи хато ба ҳеҷ ҷо
  // баста набуд: корбари screen reader мешунид «нодуруст», вале САБАБро не —
  // матн танҳо ба чашм дида мешуд. Ҳоло `errorId` дар ҳамон рӯйхати
  // `aria-describedby` меистад, ки шарҳ дар он аст, ва фокус ба майдон ҳарду
  // сатрро мехонад. `role="alert"` ин ҷо ҚАСДАН НЕСТ: он ҳангоми ҳар зарбаи
  // клавиша (валидатсия дар `onChange` кор мекунад) хондани ҷориро мебурид.
  const errorId = `${fieldId}-error`;
  const describedBy =
    [field.hint === undefined ? undefined : hintId, error === undefined ? undefined : errorId]
      .filter((value): value is string => value !== undefined)
      .join(" ") || undefined;

  if (field.kind === "checkbox") {
    return (
      <div className="stack" style={{ gap: 2, fontSize: 13 }}>
        <span className="row" style={{ gap: 8 }}>
          <input
            id={fieldId}
            type="checkbox"
            checked={value === true}
            disabled={disabled}
            aria-describedby={describedBy}
            onChange={(event) => onChange(event.target.checked)}
            style={{ padding: 0, margin: 0 }}
          />
          <label htmlFor={fieldId} style={{ fontWeight: 600 }}>
            {field.label}
          </label>
        </span>
        {field.hint === undefined ? null : (
          <span id={hintId} className="muted" style={{ fontSize: 12, paddingLeft: 24 }}>
            {field.hint}
          </span>
        )}
        {error === undefined ? null : (
          <span id={errorId} className="error" style={{ fontSize: 12 }}>
            {error}
          </span>
        )}
      </div>
    );
  }

  const text = typeof value === "string" ? value : "";
  return (
    <div className="stack" style={{ gap: 4, fontSize: 13 }}>
      <label htmlFor={fieldId} style={{ fontWeight: 600 }}>
        {field.label}
      </label>
      {field.hint === undefined ? null : (
        <span id={hintId} className="muted" style={{ fontSize: 12 }}>
          {field.hint}
        </span>
      )}
      {field.kind === "enum" ? (
        <select
          id={fieldId}
          value={text}
          disabled={disabled}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">{t("crm.common.notSet")}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={fieldId}
          type="text"
          value={text}
          disabled={disabled}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {error === undefined ? null : (
        <span id={errorId} className="error" style={{ fontSize: 12 }}>
          {error}
        </span>
      )}
    </div>
  );
}

export default CrmDictionaryManager;
