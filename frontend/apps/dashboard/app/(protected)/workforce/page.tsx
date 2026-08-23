"use client";

// `/workforce` — DASHBOARD-и марказии қувваи корӣ (Phase 8, гурӯҳи C).
//
// Ҳар рақам АЙНАН ҷавоби endpoint-ҳои `client.workforce.analytics.*` аст —
// ҳеҷ ҷамъбасти клиентӣ. Ҳамаи 9 endpoint иҷозати ҶУДОи
// `workforce.view_analytics`-ро мехоҳанд, бинобар ин бахшҳои рақамӣ танҳо бо
// он иҷозат мехонанд; худи саҳифа бо `workforce.view` кушода мешавад ва
// пайвандҳои бахшҳо ҳамеша кор мекунанд.
//
// Ҳар корт ба рӯйхати мувофиқ ПАЙВАНД дорад — dashboard нуқтаи оғоз аст,
// на охираш.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { WorkforceHoursProjectRow } from "@buildhub/types";
import { useLocale } from "../../locale";
import {
  WORKFORCE_NAMESPACES,
  WORKFORCE_PERMISSIONS,
  WorkforceErrorState,
  WorkforceFilterField,
  WorkforceFilters,
  WorkforceGuard,
  WorkforcePageHeader,
  WorkforceSectionState,
  WorkforceStatCard,
  WorkforceStatusBadge,
  WorkforceTable,
  countText,
  useAnalyticsFilters,
  useAttendanceAnalytics,
  useComplianceAnalytics,
  useHoursAnalytics,
  useLeaveAnalytics,
  useSummaryAnalytics,
  workforceColors,
  workforceRoutes,
  type AnalyticsQuery,
  type WorkforceColumn,
} from "../../features/workforce/insights";

// =============================================================================
// Бахши 1 — ҷамъбаст: кӣ дар объект, ҳайати фаъол
// =============================================================================

function SummarySection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const summary = useSummaryAnalytics(query);

  return (
    <section className="stack" style={{ gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.analytics.summary")}</h2>

      <WorkforceSectionState query={summary}>
        {(data) => (
          <div className="stack" style={{ gap: 12 }}>
            {/* Лаҳзаи ҳисоб ва кӯҳнагии кэш — рақам бе онҳо исботнопазир аст. */}
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("workforce.analytics.generatedAt")}: {data.generated_at}
              {data.cached ? ` · ${t("workforce.analytics.cached")}` : ""}
            </p>

            <div className="bhwi-grid-4">
              <WorkforceStatCard
                label={t("workforce.analytics.onSiteNow")}
                hint={t("workforce.presence.title")}
                value={countText(data.on_site_now)}
                tone={data.on_site_now > 0 ? "success" : undefined}
                href={workforceRoutes.attendance}
              />
              <WorkforceStatCard
                label={t("workforce.analytics.activeWorkers")}
                value={countText(data.active_workers)}
                href={workforceRoutes.workers}
              />
              <WorkforceStatCard
                label={t("workforce.analytics.activeTeams")}
                value={countText(data.active_teams)}
                href={workforceRoutes.teams}
              />
              <WorkforceStatCard
                label={t("workforce.analytics.activeContractors")}
                value={countText(data.active_contractors)}
                href={workforceRoutes.contractors}
              />
            </div>
          </div>
        )}
      </WorkforceSectionState>
    </section>
  );
}

// =============================================================================
// Бахши 2 — ҳозирии имрӯз
// =============================================================================

function AttendanceSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const attendance = useAttendanceAnalytics(query);

  const status = (code: string): string => t(`${WORKFORCE_NAMESPACES.attendanceStatus}.${code}`);

  return (
    <section className="stack" style={{ gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.attendance.today")}</h2>

      <WorkforceSectionState query={attendance}>
        {(data) => (
          <div className="stack" style={{ gap: 8 }}>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("workforce.common.field.date")}: {data.date}
            </p>
            <div className="bhwi-grid-4">
              <WorkforceStatCard
                label={status("scheduled")}
                value={countText(data.scheduled)}
                href={workforceRoutes.shifts}
              />
              <WorkforceStatCard
                label={status("present")}
                value={countText(data.present)}
                tone="success"
                href={workforceRoutes.attendance}
              />
              <WorkforceStatCard
                label={status("late")}
                value={countText(data.late)}
                tone={data.late > 0 ? "warning" : undefined}
                href={workforceRoutes.attendance}
              />
              <WorkforceStatCard
                label={status("absent")}
                value={countText(data.absent)}
                tone={data.absent > 0 ? "danger" : undefined}
                href={workforceRoutes.attendance}
              />
              <WorkforceStatCard
                label={status("on_leave")}
                value={countText(data.on_leave)}
                href={workforceRoutes.leave}
              />
              <WorkforceStatCard
                label={status("missing_checkout")}
                value={countText(data.missing_checkout)}
                tone={data.missing_checkout > 0 ? "warning" : undefined}
                href={workforceRoutes.attendance}
              />
            </div>
          </div>
        )}
      </WorkforceSectionState>
    </section>
  );
}

// =============================================================================
// Бахши 3 — соатҳо аз рӯи лоиҳа ва касб
// =============================================================================

function HoursSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const hours = useHoursAnalytics(query);

  const projectColumns: ReadonlyArray<WorkforceColumn<WorkforceHoursProjectRow>> = [
    {
      key: "project",
      header: t("workforce.common.field.project"),
      render: (row) => (
        <span className="stack" style={{ gap: 2 }}>
          <span>{row.project_name}</span>
          <span style={{ fontSize: 12, color: workforceColors.textMuted }}>{row.project_code}</span>
        </span>
      ),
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

  return (
    <section className="stack" style={{ gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.analytics.hours")}</h2>
      {/* Ҳушдори доимӣ: ду манбаъ ҳеҷ гоҳ ҷамъ намешаванд. */}
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("workforce.analytics.neverSum")}
      </p>

      <WorkforceSectionState query={hours}>
        {(data) => (
          <div className="stack" style={{ gap: 12 }}>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("workforce.analytics.window")}: {data.window.date_from} — {data.window.date_to}
            </p>

            <div className="bhwi-grid-4">
              <WorkforceStatCard
                label={`${t("workforce.analytics.fromAttendance")} · ${t("workforce.attendance.workedMinutes")}`}
                value={countText(data.attendance.worked_minutes)}
              />
              <WorkforceStatCard
                label={`${t("workforce.analytics.fromAttendance")} · ${t("workforce.attendance.overtimeMinutes")}`}
                value={countText(data.attendance.overtime_minutes)}
              />
              <WorkforceStatCard
                label={`${t("workforce.analytics.fromTimesheets")} · ${t("workforce.timesheets.regularMinutes")}`}
                value={countText(data.timesheets.regular_minutes)}
              />
              <WorkforceStatCard
                label={`${t("workforce.analytics.fromTimesheets")} · ${t("workforce.timesheets.overtimeMinutes")}`}
                value={countText(data.timesheets.overtime_minutes)}
              />
            </div>

            <h3 style={{ margin: 0, fontSize: 15 }}>{t("workforce.analytics.projects")}</h3>
            <WorkforceTable
              caption={`${t("workforce.analytics.hours")} · ${t("workforce.analytics.projects")}`}
              columns={projectColumns}
              rows={data.attendance.by_project}
              rowKey={(row) => row.project_id}
            />

            <h3 style={{ margin: 0, fontSize: 15 }}>{t("workforce.analytics.trades")}</h3>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: 8 }}>
              {data.attendance.by_trade.map((row) => (
                <li key={row.trade_id ?? "no-trade"}>
                  <WorkforceStatusBadge
                    withDot={false}
                    tone="neutral"
                    label={`${row.trade_code === "" ? t("common.none") : row.trade_code}: ${countText(row.worked_minutes)}`}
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

// =============================================================================
// Бахши 4 — мутобиқат (сертификат/ҳуҷҷат)
// =============================================================================

function ComplianceSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const compliance = useComplianceAnalytics(query);

  return (
    <section className="stack" style={{ gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.analytics.compliance")}</h2>

      <WorkforceSectionState query={compliance}>
        {(data) => (
          <div className="stack" style={{ gap: 12 }}>
            <div className="stack" style={{ gap: 6 }}>
              <Link className="bhwi-focusable" href={workforceRoutes.qualifications}>
                <h3 style={{ margin: 0, fontSize: 15 }}>{t("workforce.certifications.title")}</h3>
              </Link>
              <div className="bhwi-grid-4">
                <WorkforceStatCard
                  label={t("workforce.certificationStatus.valid")}
                  value={countText(data.certifications.by_status.valid ?? 0)}
                  tone="success"
                  href={workforceRoutes.qualifications}
                />
                <WorkforceStatCard
                  label={t("workforce.certificationStatus.expiring_soon")}
                  value={countText(data.certifications.by_status.expiring_soon ?? 0)}
                  tone={(data.certifications.by_status.expiring_soon ?? 0) > 0 ? "warning" : undefined}
                  // Ин корт ҳамон буришро мекушояд, ки худаш мешуморад:
                  // саҳифаи `expiring` филтри серверии `expiring_within=30`-ро
                  // дорад, вагарна корбар аз рақами «3» ба рӯйхати ПУРРА
                  // мерафт ва бояд дастӣ филтр мекард.
                  href={workforceRoutes.qualificationsExpiring}
                />
                <WorkforceStatCard
                  label={t("workforce.certificationStatus.expired")}
                  value={countText(data.certifications.by_status.expired ?? 0)}
                  tone={(data.certifications.by_status.expired ?? 0) > 0 ? "danger" : undefined}
                  href={workforceRoutes.qualifications}
                />
                <WorkforceStatCard
                  label={t("common.total")}
                  value={countText(data.certifications.total)}
                  href={workforceRoutes.qualifications}
                />
              </div>
            </div>

            {data.documents_available && data.documents !== null ? (
              <div className="stack" style={{ gap: 6 }}>
                <Link className="bhwi-focusable" href={workforceRoutes.safety}>
                  <h3 style={{ margin: 0, fontSize: 15 }}>{t("workforce.documents.title")}</h3>
                </Link>
                <div className="bhwi-grid-4">
                  <WorkforceStatCard
                    label={t("workforce.documentStatus.valid")}
                    value={countText(data.documents.valid)}
                    tone="success"
                    href={workforceRoutes.safety}
                  />
                  <WorkforceStatCard
                    label={t("workforce.documentStatus.expiring_soon")}
                    value={countText(data.documents.expiring)}
                    tone={data.documents.expiring > 0 ? "warning" : undefined}
                    href={workforceRoutes.safety}
                  />
                  <WorkforceStatCard
                    label={t("workforce.documentStatus.expired")}
                    value={countText(data.documents.expired)}
                    tone={data.documents.expired > 0 ? "danger" : undefined}
                    href={workforceRoutes.safety}
                  />
                  <WorkforceStatCard
                    label={t("common.total")}
                    value={countText(data.documents.total)}
                    href={workforceRoutes.safety}
                  />
                </div>
              </div>
            ) : null}
          </div>
        )}
      </WorkforceSectionState>
    </section>
  );
}

// =============================================================================
// Бахши 5 — рухсатиҳо
// =============================================================================

function LeaveSection({ query }: { query: AnalyticsQuery }) {
  const { t } = useLocale();
  const leave = useLeaveAnalytics(query);

  return (
    <section className="stack" style={{ gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.analytics.leave")}</h2>

      <WorkforceSectionState query={leave}>
        {(data) => (
          <div className="bhwi-grid-3">
            <WorkforceStatCard
              label={t("workforce.analytics.leaveActive")}
              value={countText(data.active)}
              href={workforceRoutes.leave}
            />
            <WorkforceStatCard
              label={t("workforce.analytics.leaveUpcoming")}
              value={countText(data.upcoming)}
              href={workforceRoutes.leave}
            />
            <WorkforceStatCard
              label={t("workforce.analytics.leavePending")}
              value={countText(data.pending)}
              tone={data.pending > 0 ? "warning" : undefined}
              href={workforceRoutes.leave}
            />
          </div>
        )}
      </WorkforceSectionState>
    </section>
  );
}

// =============================================================================
// Саҳифа
// =============================================================================

function DashboardContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const { filters, setFilters, clear, activeCount, query } = useAnalyticsFilters();

  const canAnalytics = hasPermission(WORKFORCE_PERMISSIONS.viewAnalytics);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <WorkforcePageHeader
        title={t("workforce.common.moduleName")}
        subtitle={t("workforce.common.moduleSubtitle")}
        actions={
          <>
            <Link className="bh-btn" data-variant="secondary" href={workforceRoutes.safety}>
              {t("workforce.common.nav.safety")}
            </Link>
            <Link className="bh-btn" data-variant="secondary" href={workforceRoutes.access}>
              {t("workforce.siteAccess.title")}
            </Link>
            <Link className="bh-btn" data-variant="secondary" href={workforceRoutes.analytics}>
              {t("workforce.common.nav.analytics")}
            </Link>
            <Link className="bh-btn" data-variant="secondary" href={workforceRoutes.reports}>
              {t("workforce.common.nav.reports")}
            </Link>
            <Link className="bh-btn" data-variant="secondary" href={workforceRoutes.settings}>
              {t("nav.settings")}
            </Link>
          </>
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

      {canAnalytics ? (
        <>
          <SummarySection query={query} />
          <AttendanceSection query={query} />
          <HoursSection query={query} />
          <ComplianceSection query={query} />
          <LeaveSection query={query} />
        </>
      ) : (
        // Бахшҳои рақамӣ иҷозати ҶУДО мехоҳанд; бе он ҳатто дархост
        // намеравад ва сабаб ошкоро гуфта мешавад.
        <WorkforceErrorState
          variant="forbidden"
          compact
          requiredPermission={WORKFORCE_PERMISSIONS.viewAnalytics}
        />
      )}
    </div>
  );
}

export default function WorkforceDashboardPage() {
  return (
    <WorkforceGuard>
      <DashboardContent />
    </WorkforceGuard>
  );
}
