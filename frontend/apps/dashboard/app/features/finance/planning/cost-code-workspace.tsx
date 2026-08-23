"use client";

// `/finance/cost-codes` — дарахти кодҳо, категорияҳо ва марказҳои хароҷот.
//
// Се блок дар як саҳифа, зеро онҳо ЯК масъаларо ҳал мекунанд: «ин хароҷот
// БАРОИ ЧӢ (код), АЗ КАДОМ НАВЪ (категория) ва КУҶО (марказ)».
//
// *** ЧАРО `move` ва `archive` ТУГМАИ ҶУДО ДОРАНД ***
// `PATCH` -и оддӣ `parent`-ро қабул НАМЕКУНАД: кӯчонидан `path`/`depth`-и
// ҲАМАИ наслонро аз нав менависад ва умқи ҳадди аксарро месанҷад
// (`cost_code_cycle`). Ҳазфи ҷисмонӣ низ нест — код бойгонӣ мешавад, вагарна
// ҳуҷҷатҳои таърихӣ истиноди шикаста мегирифтанд.

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  COST_CATEGORY_KINDS,
  COST_CENTER_KINDS,
  MAX_COST_CODE_DEPTH,
  type CostCategory,
  type CostCategoryKind,
  type CostCategoryWriteBody,
  type CostCenter,
  type CostCode,
  type CostCodeCreateBody,
  type CostCodeTreeNode,
  type CostCodeUpdateBody,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { IconAdd } from "@buildhub/ui";
import { FINANCE_NAMESPACES, MANAGE_FOUNDATION, financeRoutes, pickEnum } from "../constants";
import {
  costCodeSubtreeIds,
  flattenCostCodes,
  useCostCategoryOptions,
  useCostCenterList,
  useCostCodeTree,
} from "../hooks";
import {
  FinanceDialog,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceField,
  FinanceFilters,
  FinanceLoadingState,
  FinancePageHeader,
  FinancePagination,
  FinanceStatusBadge,
  FinanceTable,
  FinanceVersionConflictDialog,
  checkboxStyle,
  controlStyle,
  financeColors,
  panelStyle,
  useFinanceError,
  useFinanceMutation,
  type FinanceColumn,
} from "../shared";
import { CostCodeTree } from "./cost-code-tree";

type CodeDialog = "create" | "edit" | "move" | "archive" | "restore";

interface CodeFormState {
  parent: string;
  code: string;
  name: string;
  description: string;
  category: string;
  is_active: boolean;
  display_order: string;
  reason: string;
}

const EMPTY_CODE: CodeFormState = {
  parent: "",
  code: "",
  name: "",
  description: "",
  category: "",
  is_active: true,
  display_order: "",
  reason: "",
};

// --- блоки дарахт ------------------------------------------------------------------

function CostCodePanel({ onStale }: { onStale: (error: unknown) => void }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const tree = useCostCodeTree();
  const categories = useCostCategoryOptions();
  const canManage = hasPermission(MANAGE_FOUNDATION);

  const [dialog, setDialog] = useState<CodeDialog | null>(null);
  const [target, setTarget] = useState<CostCodeTreeNode | null>(null);
  const [form, setForm] = useState<CodeFormState>(EMPTY_CODE);

  // `?? []` дар ҳар render массиви НАВ месохт ва `useMemo`-ҳои поён бемаъно
  // мешуданд — бинобар ин худи fallback низ memo мешавад.
  const nodes = useMemo(() => tree.data ?? [], [tree.data]);
  const flat = useMemo(() => flattenCostCodes(nodes), [nodes]);
  const categoryOptions = categories.data?.results ?? [];

  // Ҳадафи кӯчонидан наметавонад худи гиреҳ ё насли он бошад — вагарна
  // сервер `cost_code_cycle` медод ва корбар сабабро намефаҳмид.
  const forbiddenParents = useMemo(
    () => (target === null ? new Set<string>() : costCodeSubtreeIds(nodes, target.id)),
    [nodes, target]
  );

  const close = useCallback(() => {
    setDialog(null);
    setTarget(null);
    setForm(EMPTY_CODE);
  }, []);

  const save = useFinanceMutation(
    async (kind: CodeDialog): Promise<CostCode> => {
      const api = client.finance.costCodes;
      if (kind === "create") {
        const body: CostCodeCreateBody = {
          parent: form.parent === "" ? null : form.parent,
          code: form.code.trim(),
          name: form.name.trim(),
          description: form.description,
          category: form.category === "" ? null : form.category,
          is_active: form.is_active,
        };
        if (/^\d+$/.test(form.display_order)) {
          body.display_order = Number.parseInt(form.display_order, 10);
        }
        return api.create(body);
      }

      if (target === null) throw new Error("cost code is not selected");
      const version = target.row_version;

      if (kind === "edit") {
        const body: CostCodeUpdateBody = {
          code: form.code.trim(),
          name: form.name.trim(),
          description: form.description,
          category: form.category === "" ? null : form.category,
          is_active: form.is_active,
        };
        if (/^\d+$/.test(form.display_order)) {
          body.display_order = Number.parseInt(form.display_order, 10);
        }
        return api.update(target.id, body, version);
      }
      if (kind === "move") {
        return api.move(
          target.id,
          { parent: form.parent === "" ? null : form.parent, reason: form.reason },
          version
        );
      }
      if (kind === "archive") return api.archive(target.id, { reason: form.reason }, version);
      return api.restore(target.id, { reason: form.reason }, version);
    },
    { onStale }
  );

  const confirm = useCallback(() => {
    if (dialog === null) return;
    void save.mutate(dialog).then((outcome) => {
      if (outcome.status !== "success") return;
      close();
      tree.reload();
    });
  }, [close, dialog, save, tree]);

  const openCreate = useCallback((parent: CostCodeTreeNode | null) => {
    setTarget(parent);
    setForm({ ...EMPTY_CODE, parent: parent?.id ?? "" });
    setDialog("create");
  }, []);

  const openEdit = useCallback((node: CostCodeTreeNode) => {
    setTarget(node);
    setForm({
      ...EMPTY_CODE,
      parent: node.parent ?? "",
      code: node.code,
      name: node.name,
      category: node.category ?? "",
      is_active: node.is_active,
      display_order: String(node.display_order),
    });
    setDialog("edit");
  }, []);

  const fieldErrors = errors.fieldErrors(save.error);
  const dialogTitle =
    dialog === "create"
      ? t("finance.costCodes.createTitle")
      : dialog === "edit"
        ? t("finance.costCodes.editTitle")
        : dialog === "move"
          ? t("finance.costCodes.moveTitle")
          : dialog === "archive"
            ? t("finance.common.action.archive")
            : t("finance.common.action.restore");

  return (
    <section className="stack" style={{ ...panelStyle, gap: 12 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>{t("finance.costCodes.treeTitle")}</h2>
        {canManage ? (
          <button
            type="button"
            className="bh-btn"
            data-variant="primary"
            onClick={() => openCreate(null)}
          >
            <IconAdd size={16} />
            {t("finance.costCodes.createTitle")}
          </button>
        ) : null}
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {t("finance.costCodes.depthHint")}
      </p>

      {tree.error !== null && tree.error !== undefined ? (
        <FinanceErrorState
          variant={errors.isForbidden(tree.error) ? "forbidden" : "error"}
          message={errors.message(tree.error)}
          requestId={errors.requestId(tree.error)}
          requiredPermission={errors.requiredPermission(tree.error)}
          onRetry={tree.reload}
        />
      ) : tree.loading && tree.data === null ? (
        <FinanceLoadingState rows={5} />
      ) : nodes.length === 0 ? (
        <FinanceEmptyState
          title={t("finance.costCodes.emptyTitle")}
          hint={t("finance.costCodes.emptyHint")}
        />
      ) : (
        <CostCodeTree
          nodes={nodes}
          renderActions={
            canManage
              ? (node) => (
                  <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="bh-btn"
                      data-variant="secondary"
                      data-size="sm"
                      onClick={() => openEdit(node)}
                    >
                      {t("finance.common.action.edit")}
                    </button>
                    {node.depth + 1 < MAX_COST_CODE_DEPTH ? (
                      <button
                        type="button"
                        className="bh-btn"
                        data-variant="secondary"
                        data-size="sm"
                        onClick={() => openCreate(node)}
                      >
                        {t("finance.costCodes.newChild")}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="bh-btn"
                      data-variant="secondary"
                      data-size="sm"
                      onClick={() => {
                        setTarget(node);
                        setForm({ ...EMPTY_CODE, parent: node.parent ?? "" });
                        setDialog("move");
                      }}
                    >
                      {t("finance.common.action.move")}
                    </button>
                    {node.archived_at === null ? (
                      <button
                        type="button"
                        className="bh-btn"
                        data-variant="secondary"
                        data-size="sm"
                        style={{ color: financeColors.danger }}
                        onClick={() => {
                          setTarget(node);
                          setForm(EMPTY_CODE);
                          setDialog("archive");
                        }}
                      >
                        {t("finance.common.action.archive")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="bh-btn"
                        data-variant="secondary"
                        data-size="sm"
                        onClick={() => {
                          setTarget(node);
                          setForm(EMPTY_CODE);
                          setDialog("restore");
                        }}
                      >
                        {t("finance.common.action.restore")}
                      </button>
                    )}
                  </span>
                )
              : undefined
          }
        />
      )}

      <FinanceDialog
        open={dialog !== null}
        title={dialogTitle}
        danger={dialog === "archive"}
        message={
          dialog === "archive"
            ? t("finance.costCodes.archiveHint")
            : dialog === "restore"
              ? t("finance.costCodes.restoreHint")
              : dialog === "move"
                ? t("finance.costCodes.moveHint")
                : undefined
        }
        pending={save.loading}
        error={save.error === null || errors.isStale(save.error) ? null : errors.message(save.error)}
        confirmDisabled={
          (dialog === "create" || dialog === "edit") &&
          (form.code.trim() === "" || form.name.trim() === "")
        }
        confirmLabel={t("finance.common.action.save")}
        onConfirm={confirm}
        onCancel={() => {
          close();
          save.reset();
        }}
      >
        {dialog === "create" || dialog === "edit" ? (
          <>
            <FinanceField
              label={t("finance.common.field.code")}
              htmlFor="cost-code-code"
              required
              error={fieldErrors.code}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="cost-code-code"
                  type="text"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                />
              )}
            </FinanceField>

            <FinanceField
              label={t("finance.common.field.name")}
              htmlFor="cost-code-name"
              required
              error={fieldErrors.name}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="cost-code-name"
                  type="text"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              )}
            </FinanceField>

            <FinanceField
              label={t("finance.common.field.costCategory")}
              htmlFor="cost-code-category"
              error={fieldErrors.category}
            >
              {({ describedBy, invalid }) => (
                <select
                  id="cost-code-category"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                >
                  <option value="">{t("finance.common.notSet")}</option>
                  {categoryOptions.map((category) => (
                    <option key={category.id} value={category.id}>
                      {`${category.code} ${category.name}`}
                    </option>
                  ))}
                </select>
              )}
            </FinanceField>

            <FinanceField
              label={t("finance.costCodes.displayOrder")}
              htmlFor="cost-code-order"
              error={fieldErrors.display_order}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="cost-code-order"
                  type="text"
                  inputMode="numeric"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={form.display_order}
                  onChange={(event) =>
                    setForm({ ...form, display_order: event.target.value.replace(/\D/g, "") })
                  }
                />
              )}
            </FinanceField>

            <FinanceField label={t("finance.common.field.isActive")} htmlFor="cost-code-active">
              {({ describedBy }) => (
                <input
                  id="cost-code-active"
                  type="checkbox"
                  style={checkboxStyle}
                  aria-describedby={describedBy}
                  checked={form.is_active}
                  onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
                />
              )}
            </FinanceField>
          </>
        ) : null}

        {dialog === "create" || dialog === "move" ? (
          <FinanceField
            label={t("finance.costCodes.parent")}
            htmlFor="cost-code-parent"
            error={fieldErrors.parent}
          >
            {({ describedBy, invalid }) => (
              <select
                id="cost-code-parent"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={form.parent}
                onChange={(event) => setForm({ ...form, parent: event.target.value })}
              >
                <option value="">{t("finance.costCodes.parentRoot")}</option>
                {flat
                  .filter((item) => !forbiddenParents.has(item.id))
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {`${"— ".repeat(item.depth)}${item.code} ${item.name}`}
                    </option>
                  ))}
              </select>
            )}
          </FinanceField>
        ) : null}

        {dialog === "move" || dialog === "archive" || dialog === "restore" ? (
          <FinanceField label={t("finance.common.field.reason")} htmlFor="cost-code-reason">
            {({ describedBy, invalid }) => (
              <textarea
                id="cost-code-reason"
                rows={2}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              />
            )}
          </FinanceField>
        ) : null}
      </FinanceDialog>
    </section>
  );
}

// --- блоки категорияҳо ----------------------------------------------------------------

interface CategoryFormState {
  code: string;
  name: string;
  kind: CostCategoryKind;
  is_active: boolean;
}

const EMPTY_CATEGORY: CategoryFormState = {
  code: "",
  name: "",
  kind: "material",
  is_active: true,
};

function CostCategoryPanel({ onStale }: { onStale: (error: unknown) => void }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const query = useCostCategoryOptions();
  const canManage = hasPermission(MANAGE_FOUNDATION);

  const [editing, setEditing] = useState<CostCategory | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_CATEGORY);

  const save = useFinanceMutation(
    async (): Promise<CostCategory> => {
      const body: CostCategoryWriteBody = {
        code: form.code.trim(),
        name: form.name.trim(),
        kind: form.kind,
        is_active: form.is_active,
      };
      if (editing !== null) {
        return client.finance.costCategories.update(editing.id, body, editing.row_version);
      }
      return client.finance.costCategories.create(body);
    },
    { onStale }
  );

  const close = useCallback(() => {
    setCreating(false);
    setEditing(null);
    setForm(EMPTY_CATEGORY);
    save.reset();
  }, [save]);

  const fieldErrors = errors.fieldErrors(save.error);
  const rows = query.data?.results ?? [];

  const columns: ReadonlyArray<FinanceColumn<CostCategory>> = [
    { key: "code", header: t("finance.common.field.code"), render: (row) => row.code },
    { key: "name", header: t("finance.common.field.name"), render: (row) => row.name },
    {
      key: "kind",
      header: t("finance.costCategories.kind"),
      render: (row) => (
        <FinanceStatusBadge
          code={row.kind}
          namespace={FINANCE_NAMESPACES.costCategoryKind}
          withDot={false}
          tone="muted"
        />
      ),
    },
    {
      key: "is_active",
      header: t("finance.common.field.isActive"),
      render: (row) => (row.is_active ? t("finance.common.yes") : t("finance.common.no")),
    },
    {
      key: "actions",
      header: t("finance.common.field.actions"),
      render: (row) =>
        canManage ? (
          <button
            type="button"
            className="bhf-focusable"
            onClick={() => {
              setEditing(row);
              setForm({
                code: row.code,
                name: row.name,
                kind: row.kind,
                is_active: row.is_active,
              });
            }}
          >
            {t("finance.common.action.edit")}
          </button>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <section className="stack" style={{ ...panelStyle, gap: 12 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>{t("finance.costCategories.title")}</h2>
        {canManage ? (
          <button
            type="button"
            className="bhf-focusable"
            onClick={() => {
              setForm(EMPTY_CATEGORY);
              setCreating(true);
            }}
          >
            {t("finance.costCategories.createTitle")}
          </button>
        ) : null}
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {t("finance.costCategories.subtitle")}
      </p>

      {query.error !== null && query.error !== undefined ? (
        <FinanceErrorState
          compact
          message={errors.message(query.error)}
          requestId={errors.requestId(query.error)}
          requiredPermission={errors.requiredPermission(query.error)}
          onRetry={query.reload}
        />
      ) : query.loading && query.data === null ? (
        <FinanceLoadingState rows={3} />
      ) : rows.length === 0 ? (
        <FinanceEmptyState
          compact
          title={t("finance.costCategories.emptyTitle")}
          hint={t("finance.costCategories.emptyHint")}
        />
      ) : (
        <FinanceTable
          caption={t("finance.costCategories.title")}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
        />
      )}

      <FinanceDialog
        open={creating || editing !== null}
        title={
          editing === null
            ? t("finance.costCategories.createTitle")
            : t("finance.costCategories.editTitle")
        }
        pending={save.loading}
        error={save.error === null || errors.isStale(save.error) ? null : errors.message(save.error)}
        confirmDisabled={form.code.trim() === "" || form.name.trim() === ""}
        confirmLabel={t("finance.common.action.save")}
        onConfirm={() => {
          void save.mutate().then((outcome) => {
            if (outcome.status !== "success") return;
            close();
            query.reload();
          });
        }}
        onCancel={close}
      >
        <FinanceField
          label={t("finance.common.field.code")}
          htmlFor="cost-category-code"
          required
          error={fieldErrors.code}
        >
          {({ describedBy, invalid }) => (
            <input
              id="cost-category-code"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField
          label={t("finance.common.field.name")}
          htmlFor="cost-category-name"
          required
          error={fieldErrors.name}
        >
          {({ describedBy, invalid }) => (
            <input
              id="cost-category-name"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          )}
        </FinanceField>

        <FinanceField
          label={t("finance.costCategories.kind")}
          htmlFor="cost-category-kind"
          error={fieldErrors.kind}
        >
          {({ describedBy, invalid }) => (
            <select
              id="cost-category-kind"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.kind}
              onChange={(event) =>
                setForm({
                  ...form,
                  kind: pickEnum(event.target.value, COST_CATEGORY_KINDS) ?? form.kind,
                })
              }
            >
              {COST_CATEGORY_KINDS.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.costCategoryKind}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.field.isActive")} htmlFor="cost-category-active">
          {({ describedBy }) => (
            <input
              id="cost-category-active"
              type="checkbox"
              style={checkboxStyle}
              aria-describedby={describedBy}
              checked={form.is_active}
              onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
            />
          )}
        </FinanceField>
      </FinanceDialog>
    </section>
  );
}

// --- блоки марказҳо ------------------------------------------------------------------

function CostCenterPanel() {
  const { t } = useLocale();
  const errors = useFinanceError();
  const list = useCostCenterList();

  const columns: ReadonlyArray<FinanceColumn<CostCenter>> = [
    {
      key: "kind",
      header: t("finance.costCenters.kind"),
      render: (row) => (
        <FinanceStatusBadge
          code={row.kind}
          namespace={FINANCE_NAMESPACES.costCenterKind}
          withDot={false}
          tone="muted"
        />
      ),
    },
    { key: "label", header: t("finance.costCenters.label"), render: (row) => row.label },
    {
      key: "department",
      header: t("finance.costCenters.department"),
      hideOnMobile: true,
      render: (row) => (row.department === "" ? "—" : row.department),
    },
    {
      key: "is_active",
      header: t("finance.common.field.isActive"),
      render: (row) => (row.is_active ? t("finance.common.yes") : t("finance.common.no")),
    },
  ];

  return (
    <section className="stack" style={{ ...panelStyle, gap: 12 }}>
      <h2 style={{ margin: 0 }}>{t("finance.costCenters.title")}</h2>
      <p className="muted" style={{ margin: 0 }}>
        {t("finance.costCenters.targetImmutable")}
      </p>

      <FinanceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <FinanceField label={t("finance.costCenters.kind")} htmlFor="cost-center-kind">
          {({ describedBy, invalid }) => (
            <select
              id="cost-center-kind"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.kind}
              onChange={(event) => list.setFilters({ kind: event.target.value })}
            >
              <option value="">{t("finance.common.all")}</option>
              {COST_CENTER_KINDS.map((code) => (
                <option key={code} value={code}>
                  {t(`${FINANCE_NAMESPACES.costCenterKind}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FinanceField>

        <FinanceField label={t("finance.common.search")} htmlFor="cost-center-search">
          {({ describedBy, invalid }) => (
            <input
              id="cost-center-search"
              type="search"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.search}
              onChange={(event) => list.setFilters({ search: event.target.value })}
            />
          )}
        </FinanceField>
      </FinanceFilters>

      {list.error !== null && list.error !== undefined ? (
        <FinanceErrorState
          compact
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <FinanceEmptyState
          compact
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={
            list.hasActiveFilters
              ? t("finance.common.noResults")
              : t("finance.costCenters.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("finance.common.noResultsHint")
              : t("finance.costCenters.emptyHint")
          }
        />
      ) : (
        <FinanceTable
          caption={t("finance.costCenters.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <FinancePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />
    </section>
  );
}

// --- саҳифа ----------------------------------------------------------------------

export function CostCodeWorkspace() {
  const { t } = useLocale();
  const [staleError, setStaleError] = useState<unknown>(null);
  const [reloadToken, setReloadToken] = useState(0);

  return (
    <div style={{ display: "grid", gap: 16 }} key={reloadToken}>
      <FinancePageHeader
        title={t("finance.costCodes.title")}
        subtitle={t("finance.costCodes.subtitle")}
        breadcrumbs={[
          { label: t("finance.common.moduleName"), href: financeRoutes.projects },
          { label: t("finance.common.nav.costCodes") },
        ]}
      />

      <CostCodePanel onStale={setStaleError} />
      <CostCategoryPanel onStale={setStaleError} />
      <CostCenterPanel />

      <FinanceVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          setReloadToken((token) => token + 1);
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}
