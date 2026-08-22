"use client";

// Тафсилоти додани мавод: submit -> approve -> issue -> close.
//
// Хатои 422 `material_issue_insufficient_stock` graceful нишон дода мешавад:
// корбар мебинад, ки маҳз кадом амал рад шуд ва чаро — бе диалоги «нав кунед»
// (ин ихтилофи версия нест, маълумот бояд тағйир ёбад).

import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { MaterialIssueLine } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseGuard,
  WarehouseLoadingState,
  WarehousePageHeader,
  WarehouseStatusBadge,
  WarehouseTable,
  WarehouseVersionConflictDialog,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
  type WarehouseColumn,
} from "../../../../features/warehouse/shared";
import {
  useIssue,
  useMaterialOptions,
  useUnits,
  useWarehouseOptions,
} from "../../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  formatQuantity,
  materialLabel,
  nameResolver,
  shortId,
  unitLabel,
  warehouseLabel,
  warehouseRoutes,
} from "../../../../features/warehouse/constants";

const primaryButton = {
  padding: "8px 16px",
  borderRadius: 8,
  background: warehouseColors.accent,
  color: "#fff",
  fontWeight: 600,
  border: `1px solid ${warehouseColors.accent}`,
  cursor: "pointer",
} as const;

function IssueDetailContent({ issueId }: { issueId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();

  const query = useIssue(issueId);

  // Ном ба ҷои порчаи UUID — serializer танҳо ID медиҳад. `project`, `task` ва
  // `reservation` ҳамчун ID мемонанд: онҳо ба доменҳои дигар тааллуқ доранд ва
  // модули анбор рӯйхати онҳоро бор намекунад (ниг. ҳисобот).
  const materials = useMaterialOptions();
  const units = useUnits();
  const warehouses = useWarehouseOptions();

  const materialName = nameResolver(materials.data?.results ?? [], materialLabel);
  const unitName = nameResolver(units.data?.results ?? [], unitLabel);
  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);
  const canIssue = hasPermission(WAREHOUSE_PERMISSIONS.issue);
  // Тасдиқ ваколати ҷудогона аст: backend (`MaterialIssueViewSet`) барои
  // `approve` маҳз `warehouse.manage` мехоҳад — прораб (issue) худашро
  // тасдиқ карда наметавонад.
  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);
  const [conflict, setConflict] = useState<unknown>(null);

  // Чор амал — ҳамон қолаб, versioned; ҳар кадом hook-и ҷудогона (қоидаи
  // React: даъвати hook танҳо дар сатҳи болоии компонент).
  const actionOptions = {
    onSuccess: (updated: NonNullable<typeof query.data>) => query.setData(updated),
    onStale: (raised: unknown) => setConflict(raised),
  };
  const submitAction = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialIssues.submit(id, version),
    actionOptions
  );
  const approveAction = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialIssues.approve(id, version),
    actionOptions
  );
  const issueAction = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialIssues.issue(id, version),
    actionOptions
  );
  const closeAction = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialIssues.close(id, version),
    actionOptions
  );

  if (query.loading) return <WarehouseLoadingState rows={6} panel />;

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

  const issue = query.data;
  if (issue === null) return <WarehouseEmptyState variant="empty" />;

  const lineColumns: ReadonlyArray<WarehouseColumn<MaterialIssueLine>> = [
    {
      key: "material",
      header: t("warehouse.issues.line.material"),
      render: (line) => materialName(line.material),
    },
    {
      key: "quantity",
      header: t("warehouse.issues.line.quantity"),
      numeric: true,
      render: (line) => formatQuantity(line.quantity),
    },
    {
      key: "issued",
      header: t("warehouse.issues.line.issuedQuantity"),
      numeric: true,
      render: (line) => formatQuantity(line.issued_quantity),
    },
    {
      key: "returned",
      header: t("warehouse.issues.line.returnedQuantity"),
      numeric: true,
      hideOnMobile: true,
      render: (line) => formatQuantity(line.returned_quantity),
    },
    {
      key: "unit",
      header: t("warehouse.common.unit"),
      hideOnMobile: true,
      render: (line) => unitName(line.unit),
    },
  ];

  const actionError =
    submitAction.error ?? approveAction.error ?? issueAction.error ?? closeAction.error;
  const busy =
    submitAction.loading || approveAction.loading || issueAction.loading || closeAction.loading;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={`${t("warehouse.issues.field.number")} ${issue.number === "" ? shortId(issue.id) : issue.number}`}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.issues.title"), href: warehouseRoutes.issues },
          { label: issue.number === "" ? shortId(issue.id) : issue.number },
        ]}
        backHref={warehouseRoutes.issues}
        badges={
          <WarehouseStatusBadge code={issue.status} namespace={WAREHOUSE_NAMESPACES.issueStatus} />
        }
        meta={
          <>
            <span>
              {t("warehouse.issues.field.warehouse")}: {warehouseName(issue.warehouse)}
            </span>
            <span>
              {t("warehouse.issues.field.project")}: <code>{shortId(issue.project)}</code>
            </span>
            {issue.task !== null ? (
              <span>
                {t("warehouse.issues.field.task")}: <code>{shortId(issue.task)}</code>
              </span>
            ) : null}
            {issue.reservation !== null ? (
              <span>
                {t("warehouse.issues.field.reservation")}: <code>{shortId(issue.reservation)}</code>
              </span>
            ) : null}
          </>
        }
        actions={
          canIssue || canManage ? (
            <>
              {canIssue && issue.status === "draft" ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={busy}
                  onClick={() => void submitAction.mutate(issue.id, issue.row_version)}
                >
                  {t("warehouse.issues.action.submit")}
                </button>
              ) : null}
              {canManage && issue.status === "requested" ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={busy}
                  onClick={() => void approveAction.mutate(issue.id, issue.row_version)}
                >
                  {t("warehouse.issues.action.approve")}
                </button>
              ) : null}
              {canIssue && issue.status === "approved" ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={busy}
                  onClick={() => void issueAction.mutate(issue.id, issue.row_version)}
                >
                  {t("warehouse.issues.action.issue")}
                </button>
              ) : null}
              {canIssue && (issue.status === "issued" || issue.status === "partially_returned") ? (
                <button
                  type="button"
                  className="bhw-focusable"
                  style={primaryButton}
                  disabled={busy}
                  onClick={() => void closeAction.mutate(issue.id, issue.row_version)}
                >
                  {t("warehouse.issues.action.close")}
                </button>
              ) : null}
            </>
          ) : null
        }
      />

      {issue.status === "requested" ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("warehouse.issues.approveHint")}
        </p>
      ) : null}

      {/* 422 (масалан норасоии захира) — graceful, бе диалог. */}
      {actionError !== null && actionError !== undefined && !errors.isStale(actionError) ? (
        <WarehouseErrorState
          variant={errors.isBusinessRule(actionError) ? "businessRule" : "error"}
          message={errors.message(actionError)}
          requestId={errors.requestId(actionError)}
          requiredPermission={errors.requiredPermission(actionError)}
          compact
        />
      ) : null}

      <section aria-label={t("warehouse.common.lines")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>{t("warehouse.common.lines")}</h2>
        {issue.lines.length === 0 ? (
          <WarehouseEmptyState compact />
        ) : (
          <WarehouseTable
            caption={t("warehouse.common.lines")}
            columns={lineColumns}
            rows={issue.lines}
            rowKey={(line) => line.id}
          />
        )}
      </section>

      <WarehouseVersionConflictDialog
        error={conflict}
        onReload={() => {
          setConflict(null);
          submitAction.reset();
          approveAction.reset();
          issueAction.reset();
          closeAction.reset();
          query.reload();
        }}
        onDismiss={() => {
          setConflict(null);
          submitAction.reset();
          approveAction.reset();
          issueAction.reset();
          closeAction.reset();
        }}
      />
    </div>
  );
}

export default function WarehouseIssueDetailPage() {
  const params = useParams();
  const raw = params.issueId;
  const issueId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <WarehouseGuard>
      <IssueDetailContent issueId={issueId} />
    </WarehouseGuard>
  );
}
