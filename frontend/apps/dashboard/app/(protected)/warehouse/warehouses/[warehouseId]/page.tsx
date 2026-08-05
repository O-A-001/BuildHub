"use client";

// Тафсилоти анбор + дарахти ҷойгирҳо (zone -> aisle -> rack -> shelf -> bin).
//
// Ҷойгирҳо бо як дархост меоянд ва дарахт аз `parent` сохта мешавад; сохтани
// ҷойгири нав барои дорандагони `warehouse.manage`.

import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  WAREHOUSE_LOCATION_KINDS,
  type WarehouseLocation,
  type WarehouseLocationCreateBody,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WarehouseDialog,
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseField,
  WarehouseGuard,
  WarehouseLoadingState,
  WarehousePageHeader,
  WarehouseStatusBadge,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
} from "../../../../features/warehouse/shared";
import { NON_FIELD_KEY } from "../../../../features/warehouse/shared/errors";
import { useWarehouseDetail, useWarehouseLocations } from "../../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  shortId,
  warehouseRoutes,
} from "../../../../features/warehouse/constants";

interface LocationNode {
  location: WarehouseLocation;
  children: LocationNode[];
}

function buildTree(locations: readonly WarehouseLocation[]): LocationNode[] {
  const byId = new Map<string, LocationNode>();
  for (const location of locations) byId.set(location.id, { location, children: [] });
  const roots: LocationNode[] = [];
  for (const node of byId.values()) {
    const parent = node.location.parent === null ? undefined : byId.get(node.location.parent);
    if (parent === undefined) roots.push(node);
    else parent.children.push(node);
  }
  return roots;
}

function LocationBranch({ node, depth, t }: { node: LocationNode; depth: number; t: (key: string) => string }) {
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
        <code style={{ fontSize: 12 }}>{node.location.code}</code>
        <span className="muted" style={{ fontSize: 12 }}>
          {t(`${WAREHOUSE_NAMESPACES.locationKind}.${node.location.kind}`)}
        </span>
        {!node.location.is_active ? (
          <span className="muted" style={{ fontSize: 12 }}>
            {t("warehouse.warehouseStatus.inactive")}
          </span>
        ) : null}
      </div>
      {node.children.length > 0 ? (
        <ul style={{ margin: 0, padding: 0 }}>
          {node.children.map((child) => (
            <LocationBranch key={child.location.id} node={child} depth={depth + 1} t={t} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function WarehouseDetailContent({ warehouseId }: { warehouseId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();

  const query = useWarehouseDetail(warehouseId);
  const locations = useWarehouseLocations(warehouseId);
  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);

  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");
  const [kind, setKind] = useState("");
  const [parent, setParent] = useState("");

  const create = useWarehouseMutation(
    (body: WarehouseLocationCreateBody) => client.warehouse.locations.create(body),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setCode("");
        setKind("");
        setParent("");
        locations.reload();
      },
    }
  );
  const fieldErrors = errors.fieldErrors(create.error);

  // `?? []` объекти нав месозад — деп-и устувор худи `data` аст.
  const locationRows = useMemo(() => locations.data?.results ?? [], [locations.data]);
  const tree = useMemo(() => buildTree(locationRows), [locationRows]);

  if (query.loading) return <WarehouseLoadingState rows={5} panel />;

  if (query.error !== null && query.error !== undefined) {
    const variant = errors.isForbidden(query.error)
      ? ("forbidden" as const)
      : errors.isNotFound(query.error)
        ? ("notFound" as const)
        : ("error" as const);
    return (
      <WarehouseErrorState
        variant={variant}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={variant === "error" ? query.reload : undefined}
      />
    );
  }

  const warehouse = query.data;
  if (warehouse === null) return <WarehouseEmptyState variant="empty" />;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={`${warehouse.code} — ${warehouse.name}`}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.stock.warehousesTitle"), href: warehouseRoutes.warehouses },
          { label: warehouse.code },
        ]}
        backHref={warehouseRoutes.warehouses}
        badges={
          <>
            <WarehouseStatusBadge
              code={warehouse.status}
              namespace={WAREHOUSE_NAMESPACES.warehouseStatus}
            />
            <WarehouseStatusBadge
              code={warehouse.warehouse_type}
              namespace={WAREHOUSE_NAMESPACES.warehouseType}
              withDot={false}
              tone="neutral"
            />
          </>
        }
        meta={
          <>
            {warehouse.address !== "" ? <span>{warehouse.address}</span> : null}
            {warehouse.default_receiving_location !== null ? (
              <span>
                {t("warehouse.stock.warehouse.defaultReceivingLocation")}:{" "}
                <code>{shortId(warehouse.default_receiving_location)}</code>
              </span>
            ) : null}
            {warehouse.default_issue_location !== null ? (
              <span>
                {t("warehouse.stock.warehouse.defaultIssueLocation")}:{" "}
                <code>{shortId(warehouse.default_issue_location)}</code>
              </span>
            ) : null}
          </>
        }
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

      <section aria-label={t("warehouse.stock.locationsTitle")} className="stack" style={{ gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("warehouse.stock.locationsTitle")}</h2>
        {locations.error !== null && locations.error !== undefined ? (
          <WarehouseErrorState
            message={errors.message(locations.error)}
            requestId={errors.requestId(locations.error)}
            onRetry={locations.reload}
            compact
          />
        ) : locations.loading ? (
          <WarehouseLoadingState rows={4} />
        ) : locationRows.length === 0 ? (
          <WarehouseEmptyState compact title={t("warehouse.stock.locationsEmpty")} />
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
              <LocationBranch key={node.location.id} node={node} depth={0} t={t} />
            ))}
          </ul>
        )}
      </section>

      <WarehouseDialog
        open={createOpen}
        title={t("warehouse.common.create")}
        pending={create.loading}
        error={
          create.error !== null && create.error !== undefined
            ? (fieldErrors[NON_FIELD_KEY] ?? errors.message(create.error))
            : null
        }
        confirmDisabled={code.trim() === ""}
        onConfirm={() => {
          const body: WarehouseLocationCreateBody = { warehouse: warehouse.id, code: code.trim() };
          if (kind !== "") body.kind = kind as WarehouseLocationCreateBody["kind"];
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
          htmlFor="location-code"
          required
          error={fieldErrors.code}
        >
          {({ describedBy, invalid }) => (
            <input
              id="location-code"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          )}
        </WarehouseField>
        <WarehouseField
          label={t("warehouse.stock.location.kind")}
          htmlFor="location-kind"
          error={fieldErrors.kind}
        >
          {({ describedBy, invalid }) => (
            <select
              id="location-kind"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {WAREHOUSE_LOCATION_KINDS.map((codeOption) => (
                <option key={codeOption} value={codeOption}>
                  {t(`${WAREHOUSE_NAMESPACES.locationKind}.${codeOption}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
        <WarehouseField
          label={t("warehouse.stock.location.parent")}
          htmlFor="location-parent"
          error={fieldErrors.parent}
        >
          {({ describedBy, invalid }) => (
            <select
              id="location-parent"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={parent}
              onChange={(event) => setParent(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {locationRows.map((location) => (
                <option key={location.id} value={location.id}>
                  {`${"— ".repeat(location.depth)}${location.code}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
      </WarehouseDialog>
    </div>
  );
}

export default function WarehouseWarehouseDetailPage() {
  const params = useParams();
  const raw = params.warehouseId;
  const warehouseId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <WarehouseGuard>
      <WarehouseDetailContent warehouseId={warehouseId} />
    </WarehouseGuard>
  );
}
