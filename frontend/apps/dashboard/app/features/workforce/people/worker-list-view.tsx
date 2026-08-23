"use client";

// Реестри кормандон (Phase 8.1) — рӯйхат + филтрҳо дар URL.
//
// PII дар РӮЙХАТ нест: сутунҳо танҳо майдонҳои кориро нишон медиҳанд
// (телефони корӣ, на шахсӣ) — ҷустуҷӯи backend низ PII-ро дар бар намегирад.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  EMPLOYMENT_TYPES,
  WORKER_STATUSES,
  type Worker,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WorkerStatusBadge,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceFilters,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceTable,
  checkboxStyle,
  controlStyle,
  dateText,
  isForbiddenError,
  useWorkforceError,
  type WorkforceColumn,
} from "../shared";
import {
  WORKFORCE_NAMESPACES,
  WORKFORCE_PERMISSIONS,
  workforcePeopleRoutes,
} from "./constants";
import { useWorkerList } from "./hooks";

export function WorkerListView() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useWorkforceError();
  const list = useWorkerList();

  const canManage = hasPermission(WORKFORCE_PERMISSIONS.manage);

  const columns: ReadonlyArray<WorkforceColumn<Worker>> = [
    {
      key: "worker_number",
      header: t("workforce.common.field.workerNumber"),
      render: (row) => (
        <Link href={workforcePeopleRoutes.worker(row.id)} className="bhwf-focusable">
          {row.worker_number}
        </Link>
      ),
    },
    {
      key: "name",
      header: t("workforce.common.field.name"),
      render: (row) =>
        row.display_name === "" ? `${row.last_name} ${row.first_name}` : row.display_name,
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => <WorkerStatusBadge status={row.status} />,
    },
    {
      key: "employment_type",
      header: t("workforce.workers.employmentType"),
      hideOnMobile: true,
      render: (row) => t(`${WORKFORCE_NAMESPACES.employmentType}.${row.employment_type}`),
    },
    {
      key: "work_phone",
      header: t("workforce.workers.workPhone"),
      hideOnMobile: true,
      render: (row) => (row.work_phone === "" ? "—" : row.work_phone),
    },
    {
      key: "hire_date",
      header: t("workforce.workers.hireDate"),
      hideOnMobile: true,
      render: (row) => dateText(row.hire_date),
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.workers.title")}
        subtitle={t("workforce.common.moduleSubtitle")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.workers.title") },
        ]}
        actions={
          canManage ? (
            <Link href={workforcePeopleRoutes.workerNew} className="bh-btn" data-variant="primary">
              {t("workforce.workers.createTitle")}
            </Link>
          ) : null
        }
      />

      <WorkforceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <WorkforceField
            label={t("workforce.common.search")}
            htmlFor="worker-search"
            style={{ minWidth: 240 }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="worker-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </WorkforceField>
        }
      >
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="worker-status">
          {({ describedBy, invalid }) => (
            <select
              id="worker-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {WORKER_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.workerStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.workers.employmentType")} htmlFor="worker-employment">
          {({ describedBy, invalid }) => (
            <select
              id="worker-employment"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.employment_type}
              onChange={(event) => list.setFilters({ employment_type: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {EMPLOYMENT_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.employmentType}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.workers.includeArchived")} htmlFor="worker-archived">
          {({ describedBy }) => (
            <input
              id="worker-archived"
              type="checkbox"
              style={checkboxStyle}
              aria-describedby={describedBy}
              checked={list.filters.include_archived === "true"}
              onChange={(event) =>
                list.setFilters({ include_archived: event.target.checked ? "true" : "" })
              }
            />
          )}
        </WorkforceField>
      </WorkforceFilters>

      {list.error !== null && list.items.length === 0 ? (
        <WorkforceErrorState
          variant={isForbiddenError(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={isForbiddenError(list.error) ? undefined : list.reload}
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <WorkforceEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={list.hasActiveFilters ? undefined : t("workforce.workers.empty")}
        />
      ) : (
        <WorkforceTable
          caption={t("workforce.workers.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <WorkforcePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />
    </div>
  );
}
