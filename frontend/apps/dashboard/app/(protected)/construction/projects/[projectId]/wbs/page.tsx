"use client";

// Дарахти корҳо (WBS) — намуди дарахт ВА намуди ҷадвал, breadcrumbs, сохтан,
// таҳрир, кӯчонидан, тартиб ва бойгонӣ.
//
// *** ЧАРО ҲАМАИ ГИРЕҲҲО ЯК БОР БОР МЕШАВАНД ***
// Саҳифабандии серквӣ ВОЛИДОНро мебурад ва дар экран сатри бесоҳиб пайдо
// мешавад: корбар «1.2.3»-ро бе «1» ва «1.2» мебинад ва намедонад, ки кор ба
// кадом марҳила тааллуқ дорад. Барои ҳамин дарахт пурра гирифта мешавад
// (`WBS_TREE_PAGE_SIZE`) ва филтрҳои матн/ҳолат/навъ ДАР ХОТИРА бо нигоҳ
// доштани занҷири волидон татбиқ мешаванд.
//
// *** OPTIMISTIC LOCKING ***
// Ҳар mutation `expected_version = node.row_version` мефиристад. Ҷавоби 409
// `stale_version` диалоги `ConstructionVersionConflictDialog`-ро мекушояд ва
// он ЯГОНА тугмаи дурустро пешниҳод мекунад — «маълумоти навро бор кардан».

import { useCallback, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { PermissionGate } from "@buildhub/permissions";
import type { WbsNode } from "@buildhub/types/src/construction";
import { WBS_NODE_STATUSES, WBS_NODE_TYPES } from "@buildhub/types/src/construction";
import { IconAdd } from "@buildhub/ui";
import { useLocale } from "../../../../../locale";
import { useQueryState } from "../../../../../components/unit/useQueryState";
import {
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionVersionConflictDialog,
  checkboxStyle,
  controlStyle,
  isNotFoundError,
  useConstructionError,
  useConstructionMutation,
  useConstructionSharedStyles,
} from "../../../../../features/construction/shared";
import {
  PLAN_PERMISSIONS,
  WBS_FILTER_DEFAULTS,
  WbsNodeDialog,
  WbsTreeTable,
  ancestorTrail,
  constructionRoutes,
  expandableIds,
  filterWithAncestors,
  isFilterActive,
  moveToPosition,
  moveWithinSiblings,
  orderableSiblingIds,
  rejectMove,
  routeParam,
  usePlanApi,
  useProject,
  useWbsTree,
  wbsRows,
  type WbsDialogMode,
  type WbsDialogSubmit,
  type WbsFilterValues,
} from "../../../../../features/construction/plan";

/** `""` -> `undefined`, то майдони холӣ ба сервер НАРАВАД. */
function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

/** Рақами мусбат ё `undefined`; матни нодуруст ҳамчун «дода нашуд». */
function optionalInteger(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

function WbsPageBody({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useConstructionError();
  const { api, available } = usePlanApi();
  useConstructionSharedStyles();

  const [filters, setFilters] = useQueryState<WbsFilterValues>(WBS_FILTER_DEFAULTS);
  const project = useProject(projectId);
  const tree = useWbsTree(projectId, filters.include_archived);

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set<string>());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialogMode, setDialogMode] = useState<WbsDialogMode | null>(null);
  const [dialogNode, setDialogNode] = useState<WbsNode | null>(null);
  const [staleError, setStaleError] = useState<unknown>(null);

  const canPlan = hasPermission(PLAN_PERMISSIONS.plan);
  const canArchive = hasPermission(PLAN_PERMISSIONS.archive);

  const nodes = useMemo(() => tree.data ?? [], [tree.data]);

  const filterSpec = useMemo(
    () => ({ query: filters.q, status: filters.status, nodeType: filters.node_type }),
    [filters.q, filters.status, filters.node_type]
  );
  const filterActive = isFilterActive(filterSpec);
  const filterResult = useMemo(
    () => (filterActive ? filterWithAncestors(nodes, filterSpec) : null),
    [filterActive, filterSpec, nodes]
  );

  const rows = useMemo(
    () => wbsRows(nodes, { expanded, filter: filterResult }),
    [expanded, filterResult, nodes]
  );

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedId) ?? null,
    [nodes, selectedId]
  );

  const closeDialog = useCallback(() => {
    setDialogMode(null);
    setDialogNode(null);
  }, []);

  // --- mutation ---------------------------------------------------------------
  //
  // ЯК hook барои ҳамаи амалҳо: қулфи submit-и дукарата ва коркарди 409 ҳамон
  // рафтори ягонаро мегиранд. Худи амал дар `run` интихоб мешавад.
  const mutation = useConstructionMutation<[() => Promise<unknown>], unknown>(
    (run) => run(),
    {
      onSuccess: () => {
        closeDialog();
        tree.reload();
      },
      onStale: (error) => setStaleError(error),
    }
  );

  const fieldErrors = errors.fieldErrors(mutation.error);
  const errorText = mutation.error === null ? null : errors.message(mutation.error);

  const submitDialog = useCallback(
    (values: WbsDialogSubmit) => {
      if (api === null) return;
      const node = dialogNode;

      if (values.mode === "create") {
        void mutation.mutate(() =>
          api.wbs.create(projectId, {
            parent: node === null ? null : node.id,
            code: values.code.trim(),
            name: values.name.trim(),
            node_type: values.node_type,
            ...(optionalText(values.description) === undefined
              ? {}
              : { description: values.description.trim() }),
            ...(optionalInteger(values.sort_order) === undefined
              ? {}
              : { sort_order: optionalInteger(values.sort_order) }),
            ...(optionalText(values.weight) === undefined
              ? {}
              : { weight: values.weight.trim() }),
          })
        );
        return;
      }

      if (node === null) return;

      if (values.mode === "edit") {
        void mutation.mutate(() =>
          api.wbs.update(
            node.id,
            {
              expected_version: node.row_version,
              code: values.code.trim(),
              name: values.name.trim(),
              node_type: values.node_type,
              description: values.description,
              ...(optionalInteger(values.sort_order) === undefined
                ? {}
                : { sort_order: optionalInteger(values.sort_order) }),
              ...(optionalText(values.weight) === undefined
                ? {}
                : { weight: values.weight.trim() }),
            },
            node.row_version
          )
        );
        return;
      }

      if (values.mode === "move") {
        const newParent = values.new_parent === "" ? null : values.new_parent;
        // Санҷиши ПЕШАКӢ: се ҳолати ошкоро (худаш, ҳамон волид, давра) пеш аз
        // дархост бурида мешаванд. Ҳақиқати ниҳоӣ ба ҳар ҳол дар сервер аст.
        if (rejectMove(nodes, node.id, newParent) !== null) return;
        void mutation.mutate(() =>
          api.wbs.move(
            node.id,
            {
              expected_version: node.row_version,
              new_parent: newParent,
              reason: values.reason,
            },
            node.row_version
          )
        );
        return;
      }

      if (values.mode === "status") {
        void mutation.mutate(() =>
          api.wbs.changeStatus(
            node.id,
            {
              expected_version: node.row_version,
              to_status: values.to_status,
              reason: values.reason,
            },
            node.row_version
          )
        );
        return;
      }

      void mutation.mutate(() =>
        api.wbs.archive(
          node.id,
          { expected_version: node.row_version, reason: values.reason },
          node.row_version
        )
      );
    },
    [api, dialogNode, mutation, nodes, projectId]
  );

  // --- тартиб (клавиатура ва drag-and-drop) ------------------------------------
  const applyOrder = useCallback(
    (parentId: string | null, orderedIds: string[] | null) => {
      if (api === null || orderedIds === null) return;
      void mutation.mutate(() =>
        api.wbs.reorder(projectId, { parent: parentId, ordered_ids: orderedIds })
      );
    },
    [api, mutation, projectId]
  );

  const handleReorder = useCallback(
    (parentId: string | null, movedId: string, delta: number) => {
      applyOrder(parentId, moveWithinSiblings(orderableSiblingIds(nodes, parentId), movedId, delta));
    },
    [applyOrder, nodes]
  );

  const handleDropReorder = useCallback(
    (parentId: string | null, movedId: string, targetId: string) => {
      applyOrder(parentId, moveToPosition(orderableSiblingIds(nodes, parentId), movedId, targetId));
    },
    [applyOrder, nodes]
  );

  const toggle = useCallback((nodeId: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }, []);

  // --- ҳолатҳои саҳифа ---------------------------------------------------------
  if (!available) {
    return (
      <ConstructionErrorState
        variant="error"
        message={t("construction.errors.unknown")}
        hint={t("construction.common.errorHint")}
      />
    );
  }

  const projectName = project.data?.name ?? "";
  const trail = selectedNode === null ? [] : ancestorTrail(nodes, selectedNode.id);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.wbs.title")}
        subtitle={t("construction.wbs.subtitle")}
        backHref={constructionRoutes.project(projectId)}
        backLabel={projectName === "" ? projectId : projectName}
        breadcrumbs={[
          { label: t("construction.common.moduleTitle"), href: constructionRoutes.root() },
          {
            label: projectName === "" ? projectId : projectName,
            href: constructionRoutes.project(projectId),
          },
          { label: t("construction.wbs.title") },
        ]}
        actions={
          canPlan ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              disabled={mutation.loading}
              onClick={() => {
                setDialogNode(null);
                setDialogMode("create");
              }}
            >
              <IconAdd size={16} />
              {t("construction.common.create")}
            </button>
          ) : null
        }
        meta={
          selectedNode === null ? null : (
            <span className="muted" style={{ fontSize: 12 }}>
              {trail.map((item) => item.code).join(" / ")}
            </span>
          )
        }
      />

      <ConstructionFilters
        activeCount={
          (filters.q === "" ? 0 : 1) +
          (filters.status === "" ? 0 : 1) +
          (filters.node_type === "" ? 0 : 1) +
          (filters.include_archived ? 1 : 0)
        }
        onClear={() => setFilters(WBS_FILTER_DEFAULTS)}
        toolbar={
          <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
            <legend className="muted" style={{ fontSize: 12 }}>
              {t("construction.wbs.view.label")}
            </legend>
            <span className="row" style={{ gap: 12 }}>
              {(["tree", "table"] as const).map((mode) => (
                <label key={mode} className="row" style={{ gap: 6, alignItems: "center" }}>
                  <input
                    type="radio"
                    name="wbs-view"
                    value={mode}
                    checked={filters.view === mode}
                    onChange={() => setFilters({ view: mode })}
                    style={checkboxStyle}
                  />
                  <span>{t(`construction.wbs.view.${mode}`)}</span>
                </label>
              ))}
            </span>
          </fieldset>
        }
        actions={
          <span className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              onClick={() => setExpanded(new Set(expandableIds(nodes)))}
            >
              {t("construction.wbs.action.expandAll")}
            </button>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              onClick={() => setExpanded(new Set<string>())}
            >
              {t("construction.wbs.action.collapseAll")}
            </button>
          </span>
        }
      >
        <ConstructionField label={t("construction.common.search")} htmlFor="wbs-filter-q">
          {({ describedBy, invalid }) => (
            <input
              id="wbs-filter-q"
              type="search"
              value={filters.q}
              placeholder={t("construction.common.searchPlaceholder")}
              aria-describedby={describedBy}
              onChange={(event) => setFilters({ q: event.target.value })}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <ConstructionField label={t("construction.wbs.field.status")} htmlFor="wbs-filter-status">
          {({ describedBy, invalid }) => (
            <select
              id="wbs-filter-status"
              value={filters.status}
              aria-describedby={describedBy}
              onChange={(event) => setFilters({ status: event.target.value })}
              style={controlStyle(invalid)}
            >
              <option value="">{t("construction.common.all")}</option>
              {WBS_NODE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`construction.wbsStatus.${status}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField label={t("construction.wbs.field.nodeType")} htmlFor="wbs-filter-type">
          {({ describedBy, invalid }) => (
            <select
              id="wbs-filter-type"
              value={filters.node_type}
              aria-describedby={describedBy}
              onChange={(event) => setFilters({ node_type: event.target.value })}
              style={controlStyle(invalid)}
            >
              <option value="">{t("construction.common.all")}</option>
              {WBS_NODE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`construction.nodeType.${type}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <label className="row" style={{ gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={filters.include_archived}
            onChange={(event) => setFilters({ include_archived: event.target.checked })}
            style={checkboxStyle}
          />
          <span>{t("construction.common.includeArchived")}</span>
        </label>
      </ConstructionFilters>

      {canPlan ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("construction.wbs.hint.keyboardReorder")} {t("construction.wbs.hint.dragDisabled")}
        </p>
      ) : null}

      {tree.loading && nodes.length === 0 ? <ConstructionLoadingState rows={6} /> : null}

      {tree.error !== null ? (
        <ConstructionErrorState
          variant={
            errors.isBusinessRule(tree.error)
              ? "businessRule"
              : isNotFoundError(tree.error)
                ? "notFound"
                : "error"
          }
          message={errors.message(tree.error)}
          requestId={errors.requestId(tree.error)}
          requiredPermission={errors.requiredPermission(tree.error)}
          onRetry={tree.reload}
        />
      ) : null}

      {errorText !== null && !errors.isStale(mutation.error) ? (
        <ConstructionErrorState
          variant={errors.isBusinessRule(mutation.error) ? "businessRule" : "error"}
          message={errorText}
          requestId={errors.requestId(mutation.error)}
          requiredPermission={errors.requiredPermission(mutation.error)}
          compact
        />
      ) : null}

      {tree.error === null && !(tree.loading && nodes.length === 0) ? (
        <WbsTreeTable
          rows={rows}
          view={filters.view === "table" ? "table" : "tree"}
          selectedId={selectedId}
          onSelect={(node) => setSelectedId(node.id)}
          onToggle={toggle}
          filtered={filterActive}
          canPlan={canPlan}
          canArchive={canArchive}
          busy={mutation.loading}
          onAddChild={(node) => {
            setDialogNode(node);
            setDialogMode("create");
          }}
          onEdit={(node) => {
            setDialogNode(node);
            setDialogMode("edit");
          }}
          onMove={(node) => {
            setDialogNode(node);
            setDialogMode("move");
          }}
          onChangeStatus={(node) => {
            setDialogNode(node);
            setDialogMode("status");
          }}
          onArchive={(node) => {
            setDialogNode(node);
            setDialogMode("archive");
          }}
          onReorder={handleReorder}
          onDropReorder={handleDropReorder}
        />
      ) : null}

      <WbsNodeDialog
        mode={dialogMode}
        node={dialogNode}
        allNodes={nodes}
        pending={mutation.loading}
        error={errorText}
        fieldErrors={fieldErrors}
        onSubmit={submitDialog}
        onCancel={() => {
          mutation.reset();
          closeDialog();
        }}
      />

      <ConstructionVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          closeDialog();
          tree.reload();
        }}
        onDismiss={() => setStaleError(null)}
        hasUnsavedChanges={dialogMode !== null}
      />
    </div>
  );
}

export default function ConstructionWbsPage() {
  const params = useParams();
  const projectId = routeParam(params.projectId);

  return (
    <PermissionGate code={PLAN_PERMISSIONS.view} fallback={<ForbiddenState />}>
      {projectId === null ? <MissingProjectState /> : <WbsPageBody projectId={projectId} />}
    </PermissionGate>
  );
}

function ForbiddenState() {
  return <ConstructionErrorState variant="forbidden" requiredPermission={PLAN_PERMISSIONS.view} />;
}

function MissingProjectState() {
  return <ConstructionErrorState variant="notFound" />;
}
