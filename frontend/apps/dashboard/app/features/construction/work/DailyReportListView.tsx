"use client";

// Рӯйхати ҳисоботи рӯзона — MOBILE-FIRST.
//
// *** ЧАРО КОРТ, НА ҶАДВАЛ ***
// Ин саҳифаро прораб дар майдонча, аз телефон, бо як даст мекушояд. Ҷадвали
// ҳафтсутуна дар экрани 360px ба тӯмори уфуқӣ табдил меёбад ва «санаи имрӯз»-ро
// пайдо кардан ғайриимкон мешавад. Корт ҳамон маълумотро дар як сутун медиҳад
// ва дар экрани калон ба тӯр (grid) паҳн мешавад.
//
// *** ЧАРО ФИЛТРИ САНА ЯК САНАИ ДАҚИҚ АСТ ***
// `views_daily.filterset_fields` майдони `report_date`-ро БЕ `__gte`/`__lte`
// дорад. «Сана аз/то» дар URL филтри корнакарда месохт: сервер онро хомӯшона
// нодида мегирифт ва корбар фикр мекард, ки ҳисоботҳо гум шудаанд.

import { useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { DailySiteReportListItem } from "@buildhub/types";
import { IconAdd, IconChevronLeft, IconChevronRight } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  constructionColors,
  controlStyle,
  panelStyle,
  useConstructionError,
  useConstructionSharedStyles,
} from "../shared";
import { resolveConstructionWorkApi, type ConstructionWorkApi } from "./api";
import {
  DAILY_REPORT_SHIFT_OPTIONS,
  DAILY_REPORT_STATUS_OPTIONS,
  WORK_PERMISSIONS,
  dailyReportRoutes,
  todayIso,
} from "./constants";
import { useDailyReportList } from "./hooks";
import { useProjectOptions } from "./lookups";

export interface DailyReportListViewProps {
  api?: ConstructionWorkApi | null;
  today?: string;
}

export function DailyReportListView({ api: injected, today = todayIso() }: DailyReportListViewProps) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useConstructionError();
  useConstructionSharedStyles();

  const api = useMemo(() => injected ?? resolveConstructionWorkApi(client), [injected, client]);

  const canView = hasPermission(WORK_PERMISSIONS.view);
  const canManage = hasPermission(WORK_PERMISSIONS.manage);

  const list = useDailyReportList(canView ? api : null);
  const projects = useProjectOptions(client, canView);

  if (!canView) {
    return <ConstructionErrorState variant="forbidden" requiredPermission={WORK_PERMISSIONS.view} />;
  }

  if (api === null) {
    return (
      <ConstructionErrorState
        variant="error"
        message={t("construction.errors.unknown")}
        onRetry={list.reload}
      />
    );
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <ConstructionPageHeader
        title={t("construction.dailyReports.title")}
        subtitle={t("construction.dailyReports.subtitle")}
        titleId="construction-daily-title"
        actions={
          canManage ? (
            // Тугмаи асосии саҳифа — дар телефон он бояд бо ангушт ба осонӣ
            // пахш шавад (`data-size="lg"` = 44px дар ҳар экран).
            <Link href={dailyReportRoutes.create} className="bh-btn" data-variant="primary" data-size="lg">
              <IconAdd size={16} />
              {t("construction.dailyReports.createTitle")}
            </Link>
          ) : null
        }
        meta={
          <span className="muted" style={{ fontSize: 12 }}>
            {t("construction.common.total")}: {list.count}
          </span>
        }
      />

      <ConstructionFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <ConstructionField
            label={t("construction.dailyReports.field.reportDate")}
            htmlFor="construction-daily-filter-date"
            style={{ flex: "1 1 180px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="construction-daily-filter-date"
                type="date"
                value={String(list.filters.report_date)}
                max={today}
                aria-describedby={describedBy}
                style={{ ...controlStyle(invalid), minHeight: 44 }}
                onChange={(event) => list.setFilters({ report_date: event.target.value })}
              />
            )}
          </ConstructionField>
        }
      >
        <ConstructionField
          label={t("construction.common.selectProject")}
          htmlFor="construction-daily-filter-project"
          hint={projects.failed ? t("construction.common.errorHint") : undefined}
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-daily-filter-project"
              value={String(list.filters.project)}
              aria-describedby={describedBy}
              style={{ ...controlStyle(invalid), minHeight: 44 }}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            >
              <option value="">{t("construction.common.all")}</option>
              {projects.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.dailyReports.filter.status")}
          htmlFor="construction-daily-filter-status"
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-daily-filter-status"
              value={String(list.filters.status)}
              aria-describedby={describedBy}
              style={{ ...controlStyle(invalid), minHeight: 44 }}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("construction.common.all")}</option>
              {DAILY_REPORT_STATUS_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`construction.dailyReportStatus.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.dailyReports.filter.shift")}
          htmlFor="construction-daily-filter-shift"
        >
          {({ describedBy, invalid }) => (
            <select
              id="construction-daily-filter-shift"
              value={String(list.filters.shift)}
              aria-describedby={describedBy}
              style={{ ...controlStyle(invalid), minHeight: 44 }}
              onChange={(event) => list.setFilters({ shift: event.target.value })}
            >
              <option value="">{t("construction.common.all")}</option>
              {DAILY_REPORT_SHIFT_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`construction.shift.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>
      </ConstructionFilters>

      <ReportCards
        items={list.items}
        loading={list.loading}
        error={list.error}
        hasFilters={list.hasActiveFilters}
        canCreate={canManage}
        onRetry={list.reload}
        errorMessage={errors.message(list.error)}
        requestId={errors.requestId(list.error)}
        today={today}
      />

      {list.count > list.pageSize ? (
        <nav
          className="row"
          aria-label={t("construction.common.page")}
          style={{ gap: 8, alignItems: "center", justifyContent: "center" }}
        >
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            disabled={list.page <= 1}
            onClick={() => list.setPage(list.page - 1)}
          >
            <IconChevronLeft size={14} />
            {t("construction.common.previous")}
          </button>
          <span style={{ fontSize: 12, color: constructionColors.textMuted, fontVariantNumeric: "tabular-nums" }}>
            {list.page} / {list.pageCount}
          </span>
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            disabled={list.page >= list.pageCount}
            onClick={() => list.setPage(list.page + 1)}
          >
            {t("construction.common.next")}
            <IconChevronRight size={14} />
          </button>
        </nav>
      ) : null}
    </div>
  );
}

function ReportCards({
  items,
  loading,
  error,
  hasFilters,
  canCreate,
  onRetry,
  errorMessage,
  requestId,
  today,
}: {
  items: readonly DailySiteReportListItem[];
  loading: boolean;
  error: unknown;
  hasFilters: boolean;
  canCreate: boolean;
  onRetry: () => void;
  errorMessage: string;
  requestId: string;
  today: string;
}) {
  const { t } = useLocale();

  if (loading && items.length === 0) return <ConstructionLoadingState rows={4} />;

  if (error !== null && error !== undefined) {
    return (
      <ConstructionErrorState message={errorMessage} requestId={requestId} onRetry={onRetry} />
    );
  }

  if (items.length === 0) {
    return (
      <ConstructionEmptyState
        variant={hasFilters ? "noResults" : "empty"}
        title={hasFilters ? undefined : t("construction.dailyReports.emptyTitle")}
        hint={hasFilters ? undefined : t("construction.dailyReports.emptyHint")}
        action={
          canCreate && !hasFilters ? (
            <Link href={dailyReportRoutes.create} className="bh-btn" data-variant="primary">
              <IconAdd size={16} />
              {t("construction.dailyReports.createTitle")}
            </Link>
          ) : null
        }
      />
    );
  }

  return (
    <ul
      className="stack"
      style={{
        listStyle: "none",
        margin: 0,
        padding: 0,
        display: "grid",
        // Mobile-first: як сутун; аз 320px+ худаш ба чанд сутун паҳн мешавад.
        gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
        gap: 10,
      }}
    >
      {items.map((row) => (
        <li key={row.id} data-testid="construction-daily-card" style={panelStyle}>
          <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <Link
              href={dailyReportRoutes.detail(row.id)}
              className="bhc-focusable"
              style={{ fontWeight: 600, fontSize: 15, color: constructionColors.text }}
            >
              <time dateTime={row.report_date}>{row.report_date}</time>
              {row.report_date === today ? (
                <span className="muted" style={{ fontSize: 12, marginInlineStart: 6 }}>
                  {t("construction.common.today")}
                </span>
              ) : null}
            </Link>
            <ConstructionStatusBadge
              code={row.status}
              namespace="construction.dailyReportStatus"
            />
          </div>

          <dl
            className="row"
            style={{ gap: 12, flexWrap: "wrap", margin: "8px 0 0", fontSize: 13 }}
          >
            <div>
              <dt style={termStyle}>{t("construction.dailyReports.field.shift")}</dt>
              <dd style={{ margin: 0 }}>{t(`construction.shift.${row.shift}`)}</dd>
            </div>
            <div>
              <dt style={termStyle}>{t("construction.dailyReports.field.workerCount")}</dt>
              <dd style={{ margin: 0 }}>{row.worker_count}</dd>
            </div>
            <div>
              <dt style={termStyle}>{t("construction.dailyReports.field.weather")}</dt>
              <dd style={{ margin: 0 }}>{t(`construction.weather.${row.weather}`)}</dd>
            </div>
            {row.temperature_c === null ? null : (
              <div>
                <dt style={termStyle}>{t("construction.dailyReports.field.temperature")}</dt>
                <dd style={{ margin: 0 }}>{row.temperature_c}</dd>
              </div>
            )}
          </dl>
        </li>
      ))}
    </ul>
  );
}

const termStyle = {
  margin: 0,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: constructionColors.textMuted,
} as const;
