"use client";

// `/workforce/settings` — луғатҳои танзимоти модул: қолибҳои баст, навъҳои
// ҳуҷҷат, навъҳои сертификат ва қоидаҳои дастрасӣ ба объект.
//
// Ин саҳифаи ХОНИШ аст: CRUD-и ҳар луғат аз они гурӯҳи соҳиби бахши худ аст
// (иҷозатҳои manage_attendance / manage_documents / manage_skills /
// manage_site_access). Ин ҷо маъмур ЯК ҷой мебинад, ки модул бо кадом
// қоидаҳо кор мекунад.

import type {
  CertificationType,
  ShiftTemplate,
  SiteAccessRule,
  WorkerDocumentType,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WorkforceEmptyState,
  WorkforceGuard,
  WorkforcePageHeader,
  WorkforceSectionState,
  WorkforceTable,
  countText,
  useCertificationTypes,
  useShiftTemplates,
  useSiteAccessRules,
  useWorkerDocumentTypes,
  workforceRoutes,
  type WorkforceColumn,
  type WorkforceQueryState,
} from "../../../features/workforce/insights";

/** Бахши ҷадвалии такроршаванда: сарлавҳа + ҳолатҳо + ҷадвал. */
function SettingsSection<TRow>({
  title,
  query,
  columns,
  rowKey,
}: {
  title: string;
  query: WorkforceQueryState<TRow[]>;
  columns: ReadonlyArray<WorkforceColumn<TRow>>;
  rowKey: (row: TRow) => string;
}) {
  return (
    <section className="stack" style={{ gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
      <WorkforceSectionState query={query}>
        {(rows) =>
          rows.length === 0 ? (
            <WorkforceEmptyState compact />
          ) : (
            <WorkforceTable caption={title} columns={columns} rows={rows} rowKey={rowKey} />
          )
        }
      </WorkforceSectionState>
    </section>
  );
}

function SettingsContent() {
  const { t } = useLocale();

  const shiftTemplates = useShiftTemplates();
  const documentTypes = useWorkerDocumentTypes();
  const certificationTypes = useCertificationTypes();
  const accessRules = useSiteAccessRules();

  const yesNo = (value: boolean): string => (value ? t("common.yes") : t("common.no"));

  const shiftColumns: ReadonlyArray<WorkforceColumn<ShiftTemplate>> = [
    { key: "name", header: t("workforce.common.field.name"), render: (row) => row.name },
    {
      key: "start",
      header: t("workforce.shiftTemplates.startTime"),
      render: (row) => row.start_time,
    },
    { key: "end", header: t("workforce.shiftTemplates.endTime"), render: (row) => row.end_time },
    {
      key: "break",
      header: t("workforce.shiftTemplates.breakMinutes"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(row.break_minutes),
    },
    {
      key: "grace",
      header: t("workforce.shiftTemplates.graceMinutes"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(row.grace_minutes),
    },
    {
      key: "midnight",
      header: t("workforce.shiftTemplates.crossesMidnight"),
      render: (row) => yesNo(row.crosses_midnight),
    },
  ];

  const documentTypeColumns: ReadonlyArray<WorkforceColumn<WorkerDocumentType>> = [
    { key: "code", header: t("workforce.common.field.code"), render: (row) => row.code },
    { key: "name", header: t("workforce.common.field.name"), render: (row) => row.name },
    {
      key: "expiry",
      header: t("workforce.documentTypes.requiresExpiry"),
      render: (row) => yesNo(row.requires_expiry),
    },
    {
      key: "siteAccess",
      header: t("workforce.documentTypes.requiredForSiteAccess"),
      render: (row) => yesNo(row.required_for_site_access),
    },
  ];

  const certificationTypeColumns: ReadonlyArray<WorkforceColumn<CertificationType>> = [
    { key: "code", header: t("workforce.common.field.code"), render: (row) => row.code },
    { key: "name", header: t("workforce.common.field.name"), render: (row) => row.name },
    {
      key: "expiry",
      header: t("workforce.certificationTypes.requiresExpiry"),
      render: (row) => yesNo(row.requires_expiry),
    },
    {
      key: "validity",
      header: t("workforce.certificationTypes.validityMonths"),
      numeric: true,
      render: (row) => countText(row.validity_months),
    },
  ];

  const accessRuleColumns: ReadonlyArray<WorkforceColumn<SiteAccessRule>> = [
    { key: "project", header: t("workforce.common.field.project"), render: (row) => row.project },
    {
      key: "assignment",
      header: t("workforce.siteAccess.requireAssignment"),
      render: (row) => yesNo(row.require_active_assignment),
    },
    {
      key: "induction",
      header: t("workforce.siteAccess.requireInduction"),
      render: (row) => yesNo(row.require_safety_induction),
    },
    {
      key: "certTypes",
      header: t("workforce.certificationTypes.title"),
      numeric: true,
      render: (row) => countText(row.required_certification_types.length),
    },
    {
      key: "docTypes",
      header: t("workforce.documentTypes.title"),
      numeric: true,
      render: (row) => countText(row.required_document_types.length),
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <WorkforcePageHeader
        title={`${t("workforce.common.moduleName")} · ${t("nav.settings")}`}
        backHref={workforceRoutes.home}
        backLabel={t("workforce.common.moduleName")}
      />

      <SettingsSection
        title={t("workforce.shiftTemplates.title")}
        query={shiftTemplates}
        columns={shiftColumns}
        rowKey={(row) => row.id}
      />
      <SettingsSection
        title={t("workforce.documentTypes.title")}
        query={documentTypes}
        columns={documentTypeColumns}
        rowKey={(row) => row.id}
      />
      <SettingsSection
        title={t("workforce.certificationTypes.title")}
        query={certificationTypes}
        columns={certificationTypeColumns}
        rowKey={(row) => row.id}
      />
      <SettingsSection
        title={t("workforce.siteAccess.ruleTitle")}
        query={accessRules}
        columns={accessRuleColumns}
        rowKey={(row) => row.id}
      />
    </div>
  );
}

export default function WorkforceSettingsPage() {
  return (
    <WorkforceGuard>
      <SettingsContent />
    </WorkforceGuard>
  );
}
