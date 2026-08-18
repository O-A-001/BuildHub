"use client";

// Реестри ҳуҷҷатҳои кормандон (Phase 8.8) + намуди «ба анҷом наздик».
//
// UI ҳамеша `derived_status`-ро нишон медиҳад (статуси НИҲОИИ сервер);
// `document_number` PII-и сабук аст — `MaskedField`.

import Link from "next/link";
import {
  WORKER_DOCUMENT_STATUSES,
  type WorkerDocument,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  DOCUMENT_STATUS_TONES,
  MaskedField,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceFilters,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceStatusBadge,
  WorkforceTable,
  controlStyle,
  dateText,
  isForbiddenError,
  useWorkforceError,
  type WorkforceColumn,
} from "../shared";
import {
  EXPIRING_WITHIN_DAYS,
  WORKFORCE_NAMESPACES,
  workforcePeopleRoutes,
} from "./constants";
import { labelMap, useAllDocumentTypes, useCanViewSensitive, useDocumentList } from "./hooks";

export function DocumentRegistryView({ expiring = false }: { expiring?: boolean }) {
  const { t } = useLocale();
  const errors = useWorkforceError();
  const canViewSensitive = useCanViewSensitive();

  const list = useDocumentList(
    expiring ? { expiring_within: String(EXPIRING_WITHIN_DAYS) } : {}
  );
  const types = useAllDocumentTypes();
  const typeNames = labelMap(types.data, (item) => item.name);

  const columns: ReadonlyArray<WorkforceColumn<WorkerDocument>> = [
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
      render: (row) => typeNames.get(row.document_type) ?? row.document_type.slice(0, 8),
    },
    {
      key: "number",
      header: t("workforce.documents.number"),
      hideOnMobile: true,
      render: (row) => <MaskedField value={row.document_number} canView={canViewSensitive} />,
    },
    {
      key: "issued_date",
      header: t("workforce.documents.issuedDate"),
      hideOnMobile: true,
      render: (row) => dateText(row.issued_date),
    },
    {
      key: "expiry_date",
      header: t("workforce.documents.expiryDate"),
      render: (row) => dateText(row.expiry_date),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge
          code={row.derived_status}
          namespace={WORKFORCE_NAMESPACES.documentStatus}
          toneMap={DOCUMENT_STATUS_TONES}
        />
      ),
    },
  ];

  const title = expiring ? t("workforce.documents.expiringTitle") : t("workforce.documents.title");

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={title}
        subtitle={expiring ? t("workforce.documents.expiringHint") : undefined}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          {
            label: t("workforce.documents.title"),
            href: expiring ? workforcePeopleRoutes.documents : undefined,
          },
          ...(expiring ? [{ label: t("workforce.certifications.expiringSoon") }] : []),
        ]}
        actions={
          expiring ? null : (
            <Link href={workforcePeopleRoutes.documentsExpiring} className="bhw-focusable">
              {t("workforce.certifications.expiringSoon")}
            </Link>
          )
        }
      />

      <WorkforceFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WorkforceField label={t("workforce.common.field.status")} htmlFor="document-status">
          {({ describedBy, invalid }) => (
            <select
              id="document-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {WORKER_DOCUMENT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.documentStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>

        <WorkforceField label={t("workforce.common.field.type")} htmlFor="document-type">
          {({ describedBy, invalid }) => (
            <select
              id="document-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.document_type}
              onChange={(event) => list.setFilters({ document_type: event.target.value })}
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
    </div>
  );
}
