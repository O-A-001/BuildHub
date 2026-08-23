"use client";

// `/workforce/analytics` — ҳар 9 endpoint-и 8.9 дар як саҳифа, ҳар кадом
// бахши мустақил: хатои яке дигареро намешиканад.
//
// Ҳамаи рақамҳо АЙНАН аз сервер; сатрҳои Decimal (`labor_minutes_per_unit`)
// ҳамчун САТР нишон дода мешаванд — ҳеҷ `parseFloat`.

import { useAuth } from "@buildhub/auth";
import type {
  WorkforceContractorRow,
  WorkforceHoursProjectRow,
  WorkforceProductivityRow,
  WorkforceProjectRow,
  WorkforceTimesheetHoursProjectRow,
  WorkforceTradeRow,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WORKFORCE_NAMESPACES,
  WORKFORCE_PERMISSIONS,
  WorkforceFilterField,
  WorkforceFilters,
  WorkforceGuard,
  WorkforcePageHeader,
  WorkforceSectionState,
  WorkforceStatCard,
  WorkforceStatusBadge,
  WorkforceTable,
  countText,
  decimalText,
  useAnalyticsFilters,
  useAttendanceAnalytics,
  useComplianceAnalytics,
  useContractorsAnalytics,
  useHoursAnalytics,
  useLeaveAnalytics,
  useProductivityAnalytics,
  useProjectsAnalytics,
  useSummaryAnalytics,
  useTradesAnalytics,
  workforceColors,
  workforceRoutes,
  type AnalyticsQuery,
  type WorkforceColumn,
} from "../../../features/workforce/insights";

function SectionHeading({ title, note }: { title: string; note?: string }) {
  return (
    <div className="stack" style={{ gap: 2 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
      {note ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

function ProjectCell({ code, name }: { code: string; name: string }) {
  return (
    <span className="stack" style={{ gap: 2 }}>
      <span>{name}</span>
      <span style={{ fontSize: 12, color: workforceColors.textMuted }}>{code}</span>
    </span>
  );
}

// --- 1. Ҷамъбаст -------------------------------------------------------------

function SummarySection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const summary = useSummaryAnalytics(query);

  return (
    <section className="stack" style={{ gap: 12 }}>
      <SectionHeading title={t("workforce.analytics.summary")} />
      <WorkforceSectionState query={summary}>
        {(data) => (
          <div className="stack" style={{ gap: 8 }}>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("workforce.analytics.generatedAt")}: {data.generated_at}
              {data.cached ? ` · ${t("workforce.analytics.cached")}` : ""}
            </p>
            <div className="bhwi-grid-4">
              <WorkforceStatCard
                label={t("workforce.analytics.onSiteNow")}
                value={countText(data.on_site_now)}
              />
              <WorkforceStatCard
                label={t("workforce.analytics.activeWorkers")}
                value={countText(data.active_workers)}
              />
              <WorkforceStatCard
                label={t("workforce.analytics.activeTeams")}
                value={countText(data.active_teams)}
              />
              <WorkforceStatCard
                label={t("workforce.analytics.activeContractors")}
                value={countText(data.active_contractors)}
              />
            </div>
            <ul
              style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: 8 }}
            >
              {data.workers_by_employment_type.map((row) => (
                <li key={row.employment_type}>
                  <WorkforceStatusBadge
                    withDot={false}
                    tone="neutral"
                    label={`${t(`${WORKFORCE_NAMESPACES.employmentType}.${row.employment_type}`)}: ${countText(row.count)}`}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </WorkforceSectionState>
    </section>
  );
}

// --- 2. Ҳозирии рӯз ----------------------------------------------------------

function AttendanceSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const attendance = useAttendanceAnalytics(query);

  return (
    <section className="stack" style={{ gap: 12 }}>
      <SectionHeading title={t("workforce.analytics.attendance")} />
      <WorkforceSectionState query={attendance}>
        {(data) => (
          <div className="stack" style={{ gap: 8 }}>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("workforce.common.field.date")}: {data.date}
            </p>
            <ul
              style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: 8 }}
            >
              {Object.entries(data.by_status).map(([code, value]) => (
                <li key={code}>
                  <WorkforceStatusBadge
                    code={code}
                    label={`${t(`${WORKFORCE_NAMESPACES.attendanceStatus}.${code}`)}: ${countText(value)}`}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </WorkforceSectionState>
    </section>
  );
}

// --- 3. Соатҳо ---------------------------------------------------------------

function HoursSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const hours = useHoursAnalytics(query);

  const attendanceColumns: ReadonlyArray<WorkforceColumn<WorkforceHoursProjectRow>> = [
    {
      key: "project",
      header: t("workforce.common.field.project"),
      render: (row) => <ProjectCell code={row.project_code} name={row.project_name} />,
    },
    {
      key: "worked",
      header: t("workforce.attendance.workedMinutes"),
      numeric: true,
      render: (row) => countText(row.worked_minutes),
    },
    {
      key: "overtime",
      header: t("workforce.attendance.overtimeMinutes"),
      numeric: true,
      render: (row) => countText(row.overtime_minutes),
    },
  ];

  const timesheetColumns: ReadonlyArray<WorkforceColumn<WorkforceTimesheetHoursProjectRow>> = [
    {
      key: "project",
      header: t("workforce.common.field.project"),
      render: (row) => <ProjectCell code={row.project_code} name={row.project_name} />,
    },
    {
      key: "regular",
      header: t("workforce.timesheets.regularMinutes"),
      numeric: true,
      render: (row) => countText(row.regular_minutes),
    },
    {
      key: "overtime",
      header: t("workforce.timesheets.overtimeMinutes"),
      numeric: true,
      render: (row) => countText(row.overtime_minutes),
    },
  ];

  return (
    <section className="stack" style={{ gap: 12 }}>
      <SectionHeading title={t("workforce.analytics.hours")} note={t("workforce.analytics.neverSum")} />
      <WorkforceSectionState query={hours}>
        {(data) => (
          <div className="stack" style={{ gap: 12 }}>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("workforce.analytics.window")}: {data.window.date_from} — {data.window.date_to}
            </p>

            <h3 style={{ margin: 0, fontSize: 15 }}>{t("workforce.analytics.fromAttendance")}</h3>
            <WorkforceTable
              caption={t("workforce.analytics.fromAttendance")}
              columns={attendanceColumns}
              rows={data.attendance.by_project}
              rowKey={(row) => row.project_id}
            />

            <h3 style={{ margin: 0, fontSize: 15 }}>{t("workforce.analytics.fromTimesheets")}</h3>
            <WorkforceTable
              caption={t("workforce.analytics.fromTimesheets")}
              columns={timesheetColumns}
              rows={data.timesheets.by_project}
              rowKey={(row) => row.project_id}
            />
          </div>
        )}
      </WorkforceSectionState>
    </section>
  );
}

// --- 4. Лоиҳаҳо --------------------------------------------------------------

function ProjectsSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const projects = useProjectsAnalytics(query);

  const columns: ReadonlyArray<WorkforceColumn<WorkforceProjectRow>> = [
    {
      key: "project",
      header: t("workforce.common.field.project"),
      render: (row) => <ProjectCell code={row.project_code} name={row.project_name} />,
    },
    {
      key: "roster",
      header: t("workforce.roster.title"),
      numeric: true,
      render: (row) => countText(row.roster),
    },
    {
      key: "present",
      header: t("workforce.attendanceStatus.present"),
      numeric: true,
      render: (row) => countText(row.present_today),
    },
    {
      key: "worked",
      header: t("workforce.attendance.workedMinutes"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(row.worked_minutes),
    },
    {
      key: "overtime",
      header: t("workforce.attendance.overtimeMinutes"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(row.overtime_minutes),
    },
  ];

  return (
    <section className="stack" style={{ gap: 12 }}>
      <SectionHeading title={t("workforce.analytics.projects")} />
      <WorkforceSectionState query={projects}>
        {(data) => (
          <WorkforceTable
            caption={t("workforce.analytics.projects")}
            columns={columns}
            rows={data.projects}
            rowKey={(row) => row.project_id}
          />
        )}
      </WorkforceSectionState>
    </section>
  );
}

// --- 5. Касбҳо ---------------------------------------------------------------

function TradesSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const trades = useTradesAnalytics(query);

  const columns: ReadonlyArray<WorkforceColumn<WorkforceTradeRow>> = [
    {
      key: "trade",
      header: t("workforce.trades.singular"),
      render: (row) =>
        row.trade_id === null ? (
          <span style={{ color: workforceColors.textMuted }}>{t("common.none")}</span>
        ) : (
          <ProjectCell code={row.code} name={row.name} />
        ),
    },
    {
      key: "workers",
      header: t("workforce.analytics.activeWorkers"),
      numeric: true,
      render: (row) => countText(row.active_workers),
    },
    {
      key: "assignments",
      header: t("workforce.assignments.title"),
      numeric: true,
      render: (row) => countText(row.active_assignments),
    },
  ];

  return (
    <section className="stack" style={{ gap: 12 }}>
      <SectionHeading title={t("workforce.analytics.trades")} />
      <WorkforceSectionState query={trades}>
        {(data) => (
          <WorkforceTable
            caption={t("workforce.analytics.trades")}
            columns={columns}
            rows={data.trades}
            rowKey={(row) => row.trade_id ?? "no-trade"}
          />
        )}
      </WorkforceSectionState>
    </section>
  );
}

// --- 6. Пудратчиён -----------------------------------------------------------

function ContractorsSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const contractors = useContractorsAnalytics(query);

  const columns: ReadonlyArray<WorkforceColumn<WorkforceContractorRow>> = [
    {
      key: "contractor",
      header: t("workforce.contractors.singular"),
      render: (row) => <ProjectCell code={row.code} name={row.name} />,
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace={WORKFORCE_NAMESPACES.contractorStatus} />
      ),
    },
    {
      key: "workers",
      header: t("workforce.roster.workers"),
      numeric: true,
      render: (row) => countText(row.workers),
    },
    {
      key: "present",
      header: t("workforce.attendanceStatus.present"),
      numeric: true,
      render: (row) => countText(row.present_today),
    },
  ];

  return (
    <section className="stack" style={{ gap: 12 }}>
      <SectionHeading title={t("workforce.analytics.contractors")} />
      <WorkforceSectionState query={contractors}>
        {(data) => (
          <WorkforceTable
            caption={t("workforce.analytics.contractors")}
            columns={columns}
            rows={data.contractors}
            rowKey={(row) => row.contractor_id}
          />
        )}
      </WorkforceSectionState>
    </section>
  );
}

// --- 7. Мутобиқат ------------------------------------------------------------

function ComplianceSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const compliance = useComplianceAnalytics(query);

  return (
    <section className="stack" style={{ gap: 12 }}>
      <SectionHeading title={t("workforce.analytics.compliance")} />
      <WorkforceSectionState query={compliance}>
        {(data) => (
          <div className="stack" style={{ gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>
              {t("workforce.certifications.title")} · {t("common.total")}:{" "}
              {countText(data.certifications.total)}
            </h3>
            <ul
              style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: 8 }}
            >
              {Object.entries(data.certifications.by_status).map(([code, value]) => (
                <li key={code}>
                  <WorkforceStatusBadge
                    code={code}
                    label={`${t(`${WORKFORCE_NAMESPACES.certificationStatus}.${code}`)}: ${countText(value)}`}
                  />
                </li>
              ))}
            </ul>

            {data.documents_available && data.documents !== null ? (
              <>
                <h3 style={{ margin: 0, fontSize: 15 }}>
                  {t("workforce.documents.title")} · {t("common.total")}:{" "}
                  {countText(data.documents.total)}
                </h3>
                <ul
                  style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: 8 }}
                >
                  <li>
                    <WorkforceStatusBadge
                      code="valid"
                      label={`${t("workforce.documentStatus.valid")}: ${countText(data.documents.valid)}`}
                    />
                  </li>
                  <li>
                    <WorkforceStatusBadge
                      code="expiring_soon"
                      label={`${t("workforce.documentStatus.expiring_soon")}: ${countText(data.documents.expiring)}`}
                    />
                  </li>
                  <li>
                    <WorkforceStatusBadge
                      code="expired"
                      label={`${t("workforce.documentStatus.expired")}: ${countText(data.documents.expired)}`}
                    />
                  </li>
                </ul>
              </>
            ) : null}
          </div>
        )}
      </WorkforceSectionState>
    </section>
  );
}

// --- 8. Маҳсулнокӣ (танҳо сатҳи лоиҳа) ---------------------------------------

function ProductivitySection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const productivity = useProductivityAnalytics(query);

  const columns: ReadonlyArray<WorkforceColumn<WorkforceProductivityRow>> = [
    {
      key: "project",
      header: t("workforce.common.field.project"),
      render: (row) => <ProjectCell code={row.project_code} name={row.project_name} />,
    },
    {
      key: "worked",
      header: t("workforce.attendance.workedMinutes"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(row.worked_minutes),
    },
    {
      key: "unit",
      header: t("workforce.analytics.unit"),
      render: (row) => (row.unit === null || row.unit === "" ? "—" : row.unit),
    },
    {
      key: "quantity",
      header: t("workforce.analytics.completedQuantity"),
      numeric: true,
      render: (row) => decimalText(row.completed_quantity),
    },
    {
      key: "perUnit",
      header: t("workforce.analytics.laborPerUnit"),
      numeric: true,
      // Воҳидҳои омехта -> `null` + сабаб; сабаб ошкоро гуфта мешавад.
      render: (row) =>
        row.labor_minutes_per_unit === null ? (
          <span style={{ color: workforceColors.textMuted }}>
            {row.labor_minutes_per_unit_reason === "mixed_units"
              ? t("workforce.analytics.mixedUnits")
              : "—"}
          </span>
        ) : (
          decimalText(row.labor_minutes_per_unit)
        ),
    },
  ];

  return (
    <section className="stack" style={{ gap: 12 }}>
      <SectionHeading
        title={t("workforce.analytics.productivity")}
        note={t("workforce.analytics.noIndividualRating")}
      />
      <WorkforceSectionState query={productivity}>
        {(data) => (
          <WorkforceTable
            caption={t("workforce.analytics.productivity")}
            columns={columns}
            rows={data.projects}
            rowKey={(row) => row.project_id}
          />
        )}
      </WorkforceSectionState>
    </section>
  );
}

// --- 9. Рухсатӣ --------------------------------------------------------------

function LeaveSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const leave = useLeaveAnalytics(query);

  return (
    <section className="stack" style={{ gap: 12 }}>
      <SectionHeading title={t("workforce.analytics.leave")} />
      <WorkforceSectionState query={leave}>
        {(data) => (
          <div className="stack" style={{ gap: 8 }}>
            <div className="bhwi-grid-3">
              <WorkforceStatCard
                label={t("workforce.analytics.leaveActive")}
                value={countText(data.active)}
              />
              <WorkforceStatCard
                label={t("workforce.analytics.leaveUpcoming")}
                value={countText(data.upcoming)}
              />
              <WorkforceStatCard
                label={t("workforce.analytics.leavePending")}
                value={countText(data.pending)}
                tone={data.pending > 0 ? "warning" : undefined}
              />
            </div>
            <ul
              style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: 8 }}
            >
              {data.by_kind.map((row) => (
                <li key={row.kind === "" ? "unknown" : row.kind}>
                  <WorkforceStatusBadge
                    withDot={false}
                    tone="neutral"
                    label={`${row.kind === "" ? t("common.none") : t(`${WORKFORCE_NAMESPACES.leaveKind}.${row.kind}`)}: ${countText(row.count)}`}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </WorkforceSectionState>
    </section>
  );
}

// --- Саҳифа ------------------------------------------------------------------

function AnalyticsContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const { filters, setFilters, clear, activeCount, query } = useAnalyticsFilters();

  const canExport = hasPermission(WORKFORCE_PERMISSIONS.export);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <WorkforcePageHeader
        title={t("workforce.analytics.title")}
        backHref={workforceRoutes.home}
        backLabel={t("workforce.common.moduleName")}
        actions={
          canExport ? (
            <a className="bh-btn" data-variant="secondary" href={workforceRoutes.reports}>
              {t("workforce.common.nav.reports")}
            </a>
          ) : undefined
        }
      />

      <WorkforceFilters activeCount={activeCount} onClear={clear}>
        <WorkforceFilterField label={t("workforce.common.field.startDate")}>
          <input
            type="date"
            value={filters.date_from}
            onChange={(event) => setFilters({ date_from: event.target.value })}
          />
        </WorkforceFilterField>
        <WorkforceFilterField label={t("workforce.common.field.endDate")}>
          <input
            type="date"
            value={filters.date_to}
            onChange={(event) => setFilters({ date_to: event.target.value })}
          />
        </WorkforceFilterField>
        <WorkforceFilterField label={t("workforce.common.field.project")}>
          <input
            type="text"
            value={filters.project}
            onChange={(event) => setFilters({ project: event.target.value })}
          />
        </WorkforceFilterField>
      </WorkforceFilters>

      <SummarySection query={query} />
      <AttendanceSection query={query} />
      <HoursSection query={query} />
      <ProjectsSection query={query} />
      <TradesSection query={query} />
      <ContractorsSection query={query} />
      <ComplianceSection query={query} />
      <ProductivitySection query={query} />
      <LeaveSection query={query} />
    </div>
  );
}

export default function WorkforceAnalyticsPage() {
  return (
    <WorkforceGuard code={WORKFORCE_PERMISSIONS.viewAnalytics}>
      <AnalyticsContent />
    </WorkforceGuard>
  );
}
