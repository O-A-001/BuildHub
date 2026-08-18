"use client";

// Пудратчиён (Phase 8.3): реестр + тафсилот бо гузаришҳои ҳолат.
//
// `contact_phone` PII-и сабук аст — бе `view_sensitive` маскшуда меояд ва
// `MaskedField` онро бо шарҳ нишон медиҳад.

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  CONTRACTOR_STATUSES,
  type WorkforceContractor,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CONTRACTOR_STATUS_TONES,
  MaskedField,
  WorkforceDialog,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceFilters,
  WorkforceLoadingState,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceStatusBadge,
  WorkforceTable,
  WorkforceVersionConflictDialog,
  controlStyle,
  dateText,
  isForbiddenError,
  panelStyle,
  useWorkforceError,
  useWorkforceMutation,
  type WorkforceColumn,
} from "../shared";
import {
  WORKFORCE_NAMESPACES,
  contractorActionsFor,
  workforcePeopleRoutes,
  type ContractorAction,
  type WorkforceActionSpec,
} from "./constants";
import { useCanViewSensitive, useContractor, useContractorLinks, useContractorList } from "./hooks";

// =============================================================================
// Реестр
// =============================================================================

export function ContractorListView() {
  const { t } = useLocale();
  const errors = useWorkforceError();
  const canViewSensitive = useCanViewSensitive();
  const list = useContractorList();

  const columns: ReadonlyArray<WorkforceColumn<WorkforceContractor>> = [
    {
      key: "code",
      header: t("workforce.common.field.code"),
      render: (row) => (
        <Link href={workforcePeopleRoutes.contractor(row.id)} className="bhw-focusable">
          {row.code}
        </Link>
      ),
    },
    {
      key: "name",
      header: t("workforce.common.field.name"),
      render: (row) => row.name,
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge
          code={row.status}
          namespace={WORKFORCE_NAMESPACES.contractorStatus}
          toneMap={CONTRACTOR_STATUS_TONES}
        />
      ),
    },
    {
      key: "specialization",
      header: t("workforce.contractors.specialization"),
      hideOnMobile: true,
      render: (row) => (row.specialization === "" ? "—" : row.specialization),
    },
    {
      key: "contact_phone",
      header: t("workforce.contractors.contactPhone"),
      hideOnMobile: true,
      render: (row) => <MaskedField value={row.contact_phone} canView={canViewSensitive} />,
    },
    {
      key: "insurance_expiry",
      header: t("workforce.contractors.insuranceExpiry"),
      hideOnMobile: true,
      render: (row) => dateText(row.insurance_expiry),
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.contractors.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.contractors.title") },
        ]}
      />

      <WorkforceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <WorkforceField
            label={t("workforce.common.search")}
            htmlFor="contractor-search"
            style={{ minWidth: 240 }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="contractor-search"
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
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="contractor-status">
          {({ describedBy, invalid }) => (
            <select
              id="contractor-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {CONTRACTOR_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.contractorStatus}.${code}`)}
                </option>
              ))}
            </select>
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
        <WorkforceEmptyState variant={list.hasActiveFilters ? "noResults" : "empty"} />
      ) : (
        <WorkforceTable
          caption={t("workforce.contractors.title")}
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

// =============================================================================
// Тафсилот
// =============================================================================

export function ContractorDetailView({ contractorId }: { contractorId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();
  const canViewSensitive = useCanViewSensitive();

  const query = useContractor(contractorId);
  const links = useContractorLinks(contractorId);
  const contractor = query.data;

  const [pendingAction, setPendingAction] =
    useState<WorkforceActionSpec<ContractorAction> | null>(null);
  const [reason, setReason] = useState("");

  const transition = useWorkforceMutation(
    (spec: WorkforceActionSpec<ContractorAction>, target: WorkforceContractor) =>
      client.workforce.contractors[spec.action](
        target.id,
        { reason: reason.trim() === "" ? undefined : reason.trim() },
        target.row_version
      ),
    {
      onSuccess: (updated) => {
        query.setData(updated);
        setPendingAction(null);
        setReason("");
      },
    }
  );

  if (query.error !== null) {
    const variant = errors.isNotFound(query.error)
      ? "notFound"
      : errors.isForbidden(query.error)
        ? "forbidden"
        : "error";
    return (
      <WorkforceErrorState
        variant={variant}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={variant === "error" ? query.reload : undefined}
      />
    );
  }

  if (contractor === null) {
    return <WorkforceLoadingState rows={4} variant="panel" />;
  }

  const actions = contractorActionsFor(contractor.status, hasPermission);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={contractor.name}
        subtitle={contractor.code}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.contractors.title"), href: workforcePeopleRoutes.contractors },
          { label: contractor.code },
        ]}
        backHref={workforcePeopleRoutes.contractors}
        badges={
          <WorkforceStatusBadge
            code={contractor.status}
            namespace={WORKFORCE_NAMESPACES.contractorStatus}
            toneMap={CONTRACTOR_STATUS_TONES}
          />
        }
        actions={
          actions.length === 0
            ? null
            : actions.map((spec) => (
                <button
                  key={spec.action}
                  type="button"
                  className="bhw-focusable"
                  onClick={() => {
                    transition.reset();
                    setReason("");
                    setPendingAction(spec);
                  }}
                  style={
                    spec.danger === true
                      ? { borderColor: "#b91c1c", color: "#b91c1c" }
                      : undefined
                  }
                >
                  {t(spec.labelKey)}
                </button>
              ))
        }
      />

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <div className="bhw-grid-3">
          <div className="stack" style={{ gap: 2 }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
              {t("workforce.contractors.specialization")}
            </span>
            <span>{contractor.specialization === "" ? "—" : contractor.specialization}</span>
          </div>
          <div className="stack" style={{ gap: 2 }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
              {t("workforce.contractors.contactName")}
            </span>
            <span>{contractor.contact_name === "" ? "—" : contractor.contact_name}</span>
          </div>
          <div className="stack" style={{ gap: 2 }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
              {t("workforce.contractors.contactPhone")}
            </span>
            <MaskedField value={contractor.contact_phone} canView={canViewSensitive} />
          </div>
          <div className="stack" style={{ gap: 2 }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
              {t("workforce.contractors.insuranceExpiry")}
            </span>
            <span>{dateText(contractor.insurance_expiry)}</span>
          </div>
        </div>
        {contractor.notes === "" ? null : (
          <div className="stack" style={{ gap: 2 }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
              {t("workforce.common.field.notes")}
            </span>
            <span>{contractor.notes}</span>
          </div>
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("workforce.contractorLinks.title")}</h2>
        {links.error !== null ? (
          <WorkforceErrorState
            compact
            message={errors.message(links.error)}
            requestId={errors.requestId(links.error)}
            onRetry={links.reload}
          />
        ) : links.loading && links.data === null ? (
          <WorkforceLoadingState rows={2} />
        ) : (links.data?.results ?? []).length === 0 ? (
          <WorkforceEmptyState compact />
        ) : (
          <WorkforceTable
            caption={t("workforce.contractorLinks.title")}
            rows={links.data?.results ?? []}
            rowKey={(row) => row.id}
            columns={[
              {
                key: "worker",
                header: t("workforce.common.field.worker"),
                render: (row) => (
                  <Link href={workforcePeopleRoutes.worker(row.worker)} className="bhw-focusable">
                    {row.worker_display === "" ? row.worker.slice(0, 8) : row.worker_display}
                  </Link>
                ),
              },
              {
                key: "started_at",
                header: t("workforce.contractorLinks.startedAt"),
                render: (row) => dateText(row.started_at),
              },
              {
                key: "ended_at",
                header: t("workforce.contractorLinks.endedAt"),
                render: (row) => dateText(row.ended_at),
              },
            ]}
          />
        )}
      </section>

      <WorkforceDialog
        open={pendingAction !== null && !errors.isStale(transition.error)}
        title={pendingAction === null ? "" : t(pendingAction.labelKey)}
        message={t("workforce.common.confirmTitle")}
        danger={pendingAction?.danger === true}
        pending={transition.loading}
        error={
          transition.error === null || errors.isStale(transition.error)
            ? null
            : errors.message(transition.error)
        }
        confirmDisabled={pendingAction?.requiresReason === true && reason.trim() === ""}
        onConfirm={() => {
          if (pendingAction === null) return;
          void transition.mutate(pendingAction, contractor);
        }}
        onCancel={() => {
          if (transition.loading) return;
          setPendingAction(null);
          setReason("");
          transition.reset();
        }}
      >
        {pendingAction?.requiresReason === true ? (
          <WorkforceField
            label={t("workforce.common.field.reason")}
            htmlFor="contractor-transition-reason"
            required
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="contractor-transition-reason"
                rows={3}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </WorkforceField>
        ) : null}
      </WorkforceDialog>

      <WorkforceVersionConflictDialog
        error={transition.error}
        onReload={() => {
          transition.reset();
          setPendingAction(null);
          setReason("");
          query.reload();
        }}
        onDismiss={() => transition.reset()}
      />
    </div>
  );
}
