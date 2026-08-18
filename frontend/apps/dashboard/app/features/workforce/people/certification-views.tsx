"use client";

// Реестри сертификатҳои кормандон (Phase 8.2) + намуди «ба анҷом наздик».
//
// *** СТАТУС ДЕРИВАТИВИСТ ***
// `status` ва филтрҳои `status`/`expiring_within` дар СЕРВЕР ҳисоб мешаванд —
// UI ҳеҷ гоҳ аз санаҳо статус намесозад. Намуди «expiring» ҳамон реестр аст
// бо филтри серверии `expiring_within=30`.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  CERTIFICATION_STATUSES,
  type WorkerCertification,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CertificationStatusBadge,
  MaskedField,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceFilters,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceTable,
  WorkforceVersionConflictDialog,
  controlStyle,
  dateText,
  isForbiddenError,
  useWorkforceError,
  useWorkforceMutation,
  type WorkforceColumn,
} from "../shared";
import {
  EXPIRING_WITHIN_DAYS,
  WORKFORCE_NAMESPACES,
  WORKFORCE_PERMISSIONS,
  workforcePeopleRoutes,
} from "./constants";
import { labelMap, useAllCertificationTypes, useCanViewSensitive, useCertificationList } from "./hooks";

export function CertificationRegistryView({ expiring = false }: { expiring?: boolean }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();
  const canViewSensitive = useCanViewSensitive();
  const canVerify = hasPermission(WORKFORCE_PERMISSIONS.verifyCertification);

  // Намуди «expiring»: филтри серверии expiring_within пешфарз мешавад.
  const list = useCertificationList(
    expiring ? { expiring_within: String(EXPIRING_WITHIN_DAYS) } : {}
  );
  const types = useAllCertificationTypes();
  const typeNames = labelMap(types.data, (item) => item.name);

  const verify = useWorkforceMutation(
    (row: WorkerCertification) =>
      client.workforce.workerCertifications.verify(row.id, row.row_version),
    {
      onSuccess: (updated) => {
        list.setItems(
          list.items.map((item) => (item.id === updated.id ? updated : item))
        );
      },
    }
  );

  const columns: ReadonlyArray<WorkforceColumn<WorkerCertification>> = [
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
      key: "type",
      header: t("workforce.common.field.type"),
      render: (row) =>
        typeNames.get(row.certification_type) ?? row.certification_type.slice(0, 8),
    },
    {
      key: "number",
      header: t("workforce.certifications.number"),
      hideOnMobile: true,
      render: (row) => <MaskedField value={row.certificate_number} canView={canViewSensitive} />,
    },
    {
      key: "expiry_date",
      header: t("workforce.certifications.expiryDate"),
      render: (row) => dateText(row.expiry_date),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => <CertificationStatusBadge status={row.status} />,
    },
    {
      key: "actions",
      header: t("workforce.common.field.actions"),
      render: (row) =>
        canVerify && row.status === "pending_verification" ? (
          <button
            type="button"
            className="bhw-focusable"
            disabled={verify.loading}
            onClick={() => void verify.mutate(row)}
          >
            {t("workforce.common.action.verify")}
          </button>
        ) : (
          "—"
        ),
    },
  ];

  const title = expiring
    ? t("workforce.certifications.expiringTitle")
    : t("workforce.certifications.title");

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={title}
        subtitle={expiring ? t("workforce.certifications.expiringHint") : undefined}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          {
            label: t("workforce.certifications.title"),
            href: expiring ? workforcePeopleRoutes.certifications : undefined,
          },
          ...(expiring ? [{ label: t("workforce.certifications.expiringSoon") }] : []),
        ]}
        actions={
          expiring ? null : (
            <Link href={workforcePeopleRoutes.certificationsExpiring} className="bhw-focusable">
              {t("workforce.certifications.expiringSoon")}
            </Link>
          )
        }
      />

      <WorkforceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="certification-status">
          {({ describedBy, invalid }) => (
            <select
              id="certification-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {CERTIFICATION_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.certificationStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.type")} htmlFor="certification-type">
          {({ describedBy, invalid }) => (
            <select
              id="certification-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.certification_type}
              onChange={(event) => list.setFilters({ certification_type: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {(types.data?.results ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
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

      {verify.error !== null && !errors.isStale(verify.error) ? (
        <WorkforceErrorState
          compact
          message={errors.message(verify.error)}
          requestId={errors.requestId(verify.error)}
          requiredPermission={errors.requiredPermission(verify.error)}
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <WorkforceEmptyState variant={list.hasActiveFilters || expiring ? "noResults" : "empty"} />
      ) : (
        <WorkforceTable
          caption={title}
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

      <WorkforceVersionConflictDialog
        error={verify.error}
        onReload={() => {
          verify.reset();
          list.reload();
        }}
        onDismiss={() => verify.reset()}
      />
    </div>
  );
}
