"use client";

// Ду бахши «одамӣ»: қувваи корӣ ва муштариён (Phase 10.8, §106).
//
// *** ҲЕҶ PII ДАР ИН ДУ САҲИФА ***
// Backend ҳеҷ ном, телефон, email ва суроға намедиҳад — ҳамаи рақамҳо
// ҶАМЪБАСТӢанд. Ҳатто рӯйхати «даҳ қарздори калон» сохта намешавад: он бе
// ном бемаъно ва бо ном PII мешавад. Барои чунин рӯйхат домени портал саҳифаи
// ХУДРО дорад, ки иҷозати ХУДРО талаб мекунад.

import { useMemo } from "react";
import { useLocale } from "../../../locale";
import {
  ChartBars,
  ChartWithTable,
  EXECUTIVE_PERMISSIONS,
  ExecutiveGuard,
  type ChartRow,
  type ExecutiveColumn,
} from "../shared";
import {
  AnalyticsBlock,
  AnalyticsSectionShell,
  MetricCards,
  useAnalyticsSection,
} from "./chrome";
import {
  amountText,
  quantityText,
  rateText,
  sectionCountText,
  sectionCurrency,
  sectionPercentText,
} from "./format";
import { ByProjectTable } from "./table";
import { dateText } from "../shared";

// =============================================================================
// 1. Қувваи корӣ
// =============================================================================

const WORKFORCE_FIELDS = [
  "workforce_roster",
  "workforce_present_today",
  "workforce_worked_minutes",
  "workforce_overtime_minutes",
] as const;

/** Як сатри ҷадвали сертификатҳо — луғати сервер ба сатр табдил меёбад. */
interface CertificationRow {
  status: string;
  count: number;
}

function WorkforceContent() {
  const { t, locale } = useLocale();
  const state = useAnalyticsSection("workforce");

  return (
    <AnalyticsSectionShell
      state={state}
      titleKey="executive.sections.workforce.title"
      subtitleKey="executive.sections.workforce.subtitle"
    >
      {(data) => (
        <div className="stack" style={{ gap: 16 }}>
          <AnalyticsBlock
            title={t("executive.sections.workforce.onSite")}
            testId="workforce-on-site"
          >
            <MetricCards
              items={[
                {
                  key: "present_today",
                  label: t("executive.sections.workforce.presentToday"),
                  value: sectionCountText(locale, data.on_site.present_today),
                },
                {
                  key: "roster",
                  label: t("executive.sections.workforce.roster"),
                  value: sectionCountText(locale, data.on_site.roster),
                },
                {
                  key: "active",
                  label: t("executive.sections.workforce.activeWorkers"),
                  value: sectionCountText(locale, data.on_site.active_workers),
                },
                {
                  key: "on_site_now",
                  label: t("executive.sections.workforce.onSiteNow"),
                  value: sectionCountText(locale, data.on_site.on_site_now),
                },
                {
                  key: "teams",
                  label: t("executive.sections.workforce.activeTeams"),
                  value: sectionCountText(locale, data.on_site.active_teams),
                },
                {
                  key: "contractors",
                  label: t("executive.sections.workforce.activeContractors"),
                  value: sectionCountText(locale, data.on_site.active_contractors),
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock
            title={t("executive.sections.workforce.attendance")}
            hint={`${t("executive.sections.workforce.attendanceDate")}: ${dateText(
              locale,
              data.attendance.date
            )}`}
            testId="workforce-attendance"
          >
            <MetricCards
              items={[
                {
                  key: "scheduled",
                  label: t("executive.sections.workforce.scheduled"),
                  value: sectionCountText(locale, data.attendance.scheduled),
                },
                {
                  key: "present",
                  label: t("executive.sections.workforce.present"),
                  value: sectionCountText(locale, data.attendance.present),
                },
                {
                  key: "late",
                  label: t("executive.sections.workforce.late"),
                  value: sectionCountText(locale, data.attendance.late),
                },
                {
                  key: "absent",
                  label: t("executive.sections.workforce.absent"),
                  value: sectionCountText(locale, data.attendance.absent),
                  tone: data.attendance.absent > 0 ? "warning" : "neutral",
                },
                {
                  key: "on_leave",
                  label: t("executive.sections.workforce.onLeave"),
                  value: sectionCountText(locale, data.attendance.on_leave),
                },
                {
                  key: "rate",
                  label: t("executive.sections.workforce.presenceRate"),
                  value: sectionPercentText(locale, data.attendance.presence_rate),
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock title={t("executive.sections.workforce.hours")} testId="workforce-hours">
            <MetricCards
              items={[
                {
                  key: "worked",
                  label: t("executive.sections.workforce.workedMinutes"),
                  value: sectionCountText(locale, data.hours.worked_minutes),
                },
                {
                  key: "overtime_minutes",
                  label: t("executive.sections.workforce.overtimeMinutes"),
                  value: sectionCountText(locale, data.hours.overtime_minutes),
                },
                {
                  key: "overtime_hours",
                  label: t("executive.sections.workforce.overtimeHours"),
                  value: quantityText(locale, data.hours.overtime_hours),
                },
                {
                  key: "overtime_share",
                  label: t("executive.sections.workforce.overtimeShare"),
                  value: rateText(locale, data.hours.overtime_share),
                },
              ]}
            />
          </AnalyticsBlock>

          <CertificationsBlock
            total={data.certifications.total}
            byStatus={data.certifications.by_status}
          />

          <AnalyticsBlock title={t("executive.sections.byProject")} testId="workforce-by-project">
            <ByProjectTable
              rows={data.by_project}
              fields={WORKFORCE_FIELDS}
              currency=""
              chartField="workforce_roster"
            />
          </AnalyticsBlock>
        </div>
      )}
    </AnalyticsSectionShell>
  );
}

function CertificationsBlock({
  total,
  byStatus,
}: {
  total: number;
  byStatus: Record<string, number>;
}) {
  const { t, locale } = useLocale();

  // Набори ҳолатҳо аз ДОМЕН меояд ва собит нест — рӯйхат аз худи ҷавоб сохта
  // мешавад, вагарна ҳолати нави домен хомӯшона нопадид мешуд.
  const rows = useMemo<CertificationRow[]>(
    () =>
      Object.entries(byStatus)
        .map(([status, count]) => ({ status, count }))
        .sort((left, right) => left.status.localeCompare(right.status)),
    [byStatus]
  );

  const columns = useMemo<ExecutiveColumn<CertificationRow>[]>(
    () => [
      {
        key: "status",
        header: t("executive.sections.workforce.certificationStatus"),
        render: (row) => row.status,
      },
      {
        key: "count",
        header: t("executive.sections.sales.count"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.count),
      },
    ],
    [locale, t]
  );

  const chartRows = useMemo<ChartRow[]>(() => {
    let max = 0;
    for (const row of rows) if (row.count > max) max = row.count;
    return rows.map((row) => ({
      key: row.status,
      label: row.status,
      value: sectionCountText(locale, row.count),
      ratio: max === 0 ? 0 : row.count / max,
    }));
  }, [locale, rows]);

  return (
    <AnalyticsBlock
      title={t("executive.sections.workforce.certifications")}
      testId="workforce-certifications"
    >
      <MetricCards
        items={[
          {
            key: "total",
            label: t("executive.sections.total"),
            value: sectionCountText(locale, total),
          },
        ]}
      />
      <ChartWithTable<CertificationRow>
        chart={rows.length < 2 ? null : <ChartBars rows={chartRows} />}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.status}
        caption={t("executive.sections.workforce.certificationsCaption")}
      />
    </AnalyticsBlock>
  );
}

export function ExecutiveWorkforceSectionView() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewWorkforce}>
      <WorkforceContent />
    </ExecutiveGuard>
  );
}

// =============================================================================
// 2. Муштариён
// =============================================================================

const CUSTOMER_FIELDS = [
  "receivables_scheduled",
  "receivables_paid",
  "receivables_outstanding",
  "receivables_overdue",
  "receivables_overdue_items",
  "collection_rate",
] as const;

function CustomersContent() {
  const { t, locale } = useLocale();
  const state = useAnalyticsSection("customers");

  return (
    <AnalyticsSectionShell
      state={state}
      titleKey="executive.sections.customers.title"
      subtitleKey="executive.sections.customers.subtitle"
    >
      {(data) => {
        const currency = sectionCurrency(data.by_project);
        return (
          <div className="stack" style={{ gap: 16 }}>
            <AnalyticsBlock
              title={t("executive.sections.customers.portal")}
              testId="customers-portal"
            >
              <MetricCards
                items={[
                  {
                    key: "customers",
                    label: t("executive.sections.customers.customers"),
                    value: sectionCountText(locale, data.portal.customers),
                  },
                  {
                    key: "active",
                    label: t("executive.sections.customers.activePortalUsers"),
                    value: sectionCountText(locale, data.portal.active_portal_users),
                  },
                ]}
              />
            </AnalyticsBlock>

            <AnalyticsBlock
              title={t("executive.sections.customers.receivables")}
              testId="customers-receivables"
            >
              <MetricCards
                items={[
                  {
                    key: "scheduled",
                    label: t("executive.field.receivables_scheduled"),
                    value: amountText(locale, data.receivables.scheduled, currency),
                  },
                  {
                    key: "paid",
                    label: t("executive.field.receivables_paid"),
                    value: amountText(locale, data.receivables.paid, currency),
                  },
                  {
                    key: "outstanding",
                    label: t("executive.field.receivables_outstanding"),
                    value: amountText(locale, data.receivables.outstanding, currency),
                  },
                  {
                    key: "overdue",
                    label: t("executive.field.receivables_overdue"),
                    value: amountText(locale, data.receivables.overdue, currency),
                    tone: "warning",
                  },
                  {
                    key: "overdue_items",
                    label: t("executive.field.receivables_overdue_items"),
                    value: sectionCountText(locale, data.receivables.overdue_items),
                  },
                  {
                    key: "collection_rate",
                    label: t("executive.field.collection_rate"),
                    value: sectionPercentText(locale, data.receivables.collection_rate),
                  },
                ]}
              />
            </AnalyticsBlock>

            <AnalyticsBlock
              title={t("executive.sections.customers.requests")}
              hint={t("executive.sections.customers.urgentHint")}
              testId="customers-requests"
            >
              <MetricCards
                items={[
                  {
                    key: "total",
                    label: t("executive.sections.customers.requestsTotal"),
                    value: sectionCountText(locale, data.requests.total),
                  },
                  {
                    key: "open",
                    label: t("executive.sections.customers.requestsOpen"),
                    value: sectionCountText(locale, data.requests.open),
                  },
                  {
                    key: "urgent",
                    label: t("executive.sections.customers.requestsUrgent"),
                    value: sectionCountText(locale, data.requests.urgent),
                    tone: data.requests.urgent > 0 ? "danger" : "neutral",
                  },
                ]}
              />
            </AnalyticsBlock>

            <AnalyticsBlock
              title={t("executive.sections.customers.handover")}
              testId="customers-handover"
            >
              <MetricCards
                items={[
                  {
                    key: "total",
                    label: t("executive.sections.customers.handoverTotal"),
                    value: sectionCountText(locale, data.handover.total),
                  },
                  {
                    key: "ready",
                    label: t("executive.sections.customers.handoverReady"),
                    value: sectionCountText(locale, data.handover.ready),
                  },
                  {
                    key: "completed",
                    label: t("executive.sections.customers.handoverCompleted"),
                    value: sectionCountText(locale, data.handover.completed),
                  },
                ]}
              />
            </AnalyticsBlock>

            <AnalyticsBlock
              title={t("executive.sections.customers.warranty")}
              testId="customers-warranty"
            >
              <MetricCards
                items={[
                  {
                    key: "total",
                    label: t("executive.sections.customers.warrantyTotal"),
                    value: sectionCountText(locale, data.warranty.total),
                  },
                  {
                    key: "open",
                    label: t("executive.sections.customers.warrantyOpen"),
                    value: sectionCountText(locale, data.warranty.open),
                    tone: data.warranty.open > 0 ? "warning" : "neutral",
                  },
                ]}
              />
            </AnalyticsBlock>

            <AnalyticsBlock title={t("executive.sections.byProject")} testId="customers-by-project">
              <ByProjectTable
                rows={data.by_project}
                fields={CUSTOMER_FIELDS}
                currency={currency}
                chartField="receivables_overdue"
              />
            </AnalyticsBlock>
          </div>
        );
      }}
    </AnalyticsSectionShell>
  );
}

export function ExecutiveCustomersSectionView() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewCustomers}>
      <CustomersContent />
    </ExecutiveGuard>
  );
}
