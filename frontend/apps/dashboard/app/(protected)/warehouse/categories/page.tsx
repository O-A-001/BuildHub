"use client";

// Дарахти категорияҳои мавод.
//
// Категорияҳо каманд — тамоми рӯйхат бо як дархост меояд ва дарахт дар клиент
// аз майдони `parent` сохта мешавад (ин сохтори намоиш аст, на ҳисоби домен).

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { MaterialCategory, MaterialCategoryCreateBody } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WarehouseDialog,
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseField,
  WarehouseGuard,
  WarehouseLoadingState,
  WarehousePageHeader,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
} from "../../../features/warehouse/shared";
import { NON_FIELD_KEY } from "../../../features/warehouse/shared/errors";
import { useMaterialCategories } from "../../../features/warehouse/hooks";
import { WAREHOUSE_PERMISSIONS, warehouseRoutes } from "../../../features/warehouse/constants";

interface CategoryNode {
  category: MaterialCategory;
  children: CategoryNode[];
}

/** Дарахт аз рӯйхати ҳамвор; тартиби фарзандон — `sort_order` (аз сервер). */
function buildTree(categories: readonly MaterialCategory[]): CategoryNode[] {
  const byId = new Map<string, CategoryNode>();
  for (const category of categories) byId.set(category.id, { category, children: [] });
  const roots: CategoryNode[] = [];
  for (const node of byId.values()) {
    const parent = node.category.parent === null ? undefined : byId.get(node.category.parent);
    if (parent === undefined) roots.push(node);
    else parent.children.push(node);
  }
  return roots;
}

function CategoryBranch({ node, depth }: { node: CategoryNode; depth: number }) {
  return (
    <li style={{ listStyle: "none" }}>
      <div
        className="row"
        style={{
          gap: 8,
          padding: "8px 12px",
          paddingLeft: 12 + depth * 20,
          borderBottom: `1px solid ${warehouseColors.border}`,
        }}
      >
        <code style={{ fontSize: 12 }}>{node.category.code}</code>
        <span style={{ fontWeight: depth === 0 ? 700 : 400 }}>{node.category.name}</span>
      </div>
      {node.children.length > 0 ? (
        <ul style={{ margin: 0, padding: 0 }}>
          {node.children.map((child) => (
            <CategoryBranch key={child.category.id} node={child} depth={depth + 1} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function CategoriesContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();
  const query = useMaterialCategories();

  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);

  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");

  const create = useWarehouseMutation(
    (body: MaterialCategoryCreateBody) => client.warehouse.materialCategories.create(body),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setCode("");
        setName("");
        setParent("");
        query.reload();
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  // `?? []` объекти нав месозад — барои деп-и устувори useMemo худи `data`
  // гирифта мешавад.
  const categories = useMemo(() => query.data?.results ?? [], [query.data]);
  const tree = useMemo(() => buildTree(categories), [categories]);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.catalog.categoriesTitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.catalog.categoriesTitle") },
        ]}
        actions={
          canManage ? (
            <button
              type="button"
              className="bhw-focusable"
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                background: warehouseColors.accent,
                color: "#fff",
                fontWeight: 600,
                border: `1px solid ${warehouseColors.accent}`,
                cursor: "pointer",
              }}
              onClick={() => {
                create.reset();
                setCreateOpen(true);
              }}
            >
              {t("warehouse.common.create")}
            </button>
          ) : null
        }
      />

      {query.error !== null && query.error !== undefined ? (
        <WarehouseErrorState
          variant={errors.isForbidden(query.error) ? "forbidden" : "error"}
          message={errors.message(query.error)}
          requestId={errors.requestId(query.error)}
          requiredPermission={errors.requiredPermission(query.error)}
          onRetry={query.reload}
        />
      ) : query.loading ? (
        <WarehouseLoadingState rows={5} panel />
      ) : categories.length === 0 ? (
        <WarehouseEmptyState title={t("warehouse.catalog.categoriesEmpty")} />
      ) : (
        <ul
          style={{
            margin: 0,
            padding: 0,
            border: `1px solid ${warehouseColors.border}`,
            borderRadius: 12,
            overflow: "hidden",
          }}
        >
          {tree.map((node) => (
            <CategoryBranch key={node.category.id} node={node} depth={0} />
          ))}
        </ul>
      )}

      <WarehouseDialog
        open={createOpen}
        title={t("warehouse.common.create")}
        pending={create.loading}
        error={
          create.error !== null && create.error !== undefined
            ? (fieldErrors[NON_FIELD_KEY] ?? errors.message(create.error))
            : null
        }
        confirmDisabled={code.trim() === "" || name.trim() === ""}
        onConfirm={() => {
          const body: MaterialCategoryCreateBody = { code: code.trim(), name: name.trim() };
          if (parent !== "") body.parent = parent;
          void create.mutate(body);
        }}
        onCancel={() => {
          if (create.loading) return;
          setCreateOpen(false);
        }}
      >
        <WarehouseField
          label={t("warehouse.stock.location.code")}
          htmlFor="category-code"
          required
          error={fieldErrors.code}
        >
          {({ describedBy, invalid }) => (
            <input
              id="category-code"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.catalog.field.name")}
          htmlFor="category-name"
          required
          error={fieldErrors.name}
        >
          {({ describedBy, invalid }) => (
            <input
              id="category-name"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.catalog.category.parent")}
          htmlFor="category-parent"
          error={fieldErrors.parent}
        >
          {({ describedBy, invalid }) => (
            <select
              id="category-parent"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={parent}
              onChange={(event) => setParent(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {`${"— ".repeat(category.depth)}${category.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
      </WarehouseDialog>
    </div>
  );
}

export default function WarehouseCategoriesPage() {
  return (
    <WarehouseGuard>
      <CategoriesContent />
    </WarehouseGuard>
  );
}
