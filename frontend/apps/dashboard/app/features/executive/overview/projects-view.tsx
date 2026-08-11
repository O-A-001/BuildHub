"use client";

// `/executive/projects` — рӯйхати лоиҳаҳо бо саломатӣ ва KPI-и асосӣ (§91)
// ва интихоби 2–10 лоиҳа барои МУҚОИСА (§22).
//
// *** ИНТИХОБ ДАР URL МЕМОНАД ***
// Тугмаи «муқоиса» ба `/executive/projects/compare?ids=…` мебарад ва ҳамон
// сатр саҳифаи муқоисаро пур мекунад. Ҳолати дохилӣ инро номумкин мекард:
// истиноди муқоиса ҳамеша холӣ мешуд.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  EXECUTIVE_COMPARE_MAX,
  EXECUTIVE_COMPARE_MIN,
  type ExecutiveProjectListResponse,
  type ExecutiveProjectListRow,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_NAMESPACES,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  HEALTH_TONES,
  countText,
  type ExecutiveColumn,
  useExecutiveError,
  useExecutiveQuery,
} from "../shared";
import { ExecutiveFiltersBar, ExecutiveSubnav } from "./chrome";
import { useExecutiveFilters } from "./filters";
import { fieldText, has, rowCurrency } from "./format";
import { executiveRoutes } from "./routes";
import { withSignal } from "./overview-view";

export function ExecutiveProjectsView() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();
  const { filters, setFilters, params, key } = useExecutiveFilters();

  const [selected, setSelected] = useState<readonly string[]>([]);

  const query = useExecutiveQuery<ExecutiveProjectListResponse>(
    (signal) => withSignal(signal, () => client.executive.projects.list(params)),
    { deps: [key], keepPreviousData: true }
  );

  // `useMemo` ин ҷо на барои суръат, балки барои УСТУВОРИИ ИСТИНОД аст:
  // `?? []` дар ҳар render массиви НАВ месохт ва `columns`-и поён ҳар бор аз
  // нав ҳисоб мешуд (огоҳии `react-hooks/exhaustive-deps`).
  const rows = useMemo(() => query.data?.projects ?? [], [query.data]);

  const toggle = (id: string): void => {
    setSelected((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]
    );
  };

  const compareHref = `${executiveRoutes.compare}?ids=${selected.join(",")}`;
  const canCompare =
    selected.length >= EXECUTIVE_COMPARE_MIN && selected.length <= EXECUTIVE_COMPARE_MAX;

  const columns = useMemo<ExecutiveColumn<ExecutiveProjectListRow>[]>(() => {
    const context = { locale, t, currency: "" };
    const base: ExecutiveColumn<ExecutiveProjectListRow>[] = [
      {
        key: "select",
        header: t("executive.compare.selectProjects"),
        render: (row) => (
          <label style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={selected.includes(row.project_id)}
              onChange={() => toggle(row.project_id)}
              aria-label={`${t("executive.compare.selectProjects")}: ${row.project_code}`}
            />
            <span className="muted" style={{ fontSize: 12 }}>
              {row.project_code}
            </span>
          </label>
        ),
      },
      {
        key: "project",
        header: t("executive.project.name"),
        render: (row) => (
          <Link href={executiveRoutes.project(row.project_id)} className="bhx-focusable">
            {row.project_name}
          </Link>
        ),
      },
      {
        key: "health",
        header: t("executive.project.health"),
        render: (row) => (
          <ExecutiveStatusBadge
            code={row.health.status}
            namespace={EXECUTIVE_NAMESPACES.healthStatus}
            toneMap={HEALTH_TONES}
            suffix={
              <span className="muted" style={{ fontSize: 11 }}>
                {countText(locale, row.health.score)}
              </span>
            }
          />
        ),
      },
    ];

    // Сутуни ба ИҶОЗАТ вобаста: агар майдон дар сатри АВВАЛ набошад, тамоми
    // сутун сохта НАМЕШАВАД. Ҳамаи сатрҳо ҳамон маскро гузаштаанд.
    const sample = rows[0];
    const optional: readonly string[] = [
      "current_budget",
      "variance_percent",
      "progress_actual",
      "schedule_delay_days",
      "units_sold",
      "receivables_overdue",
    ];
    for (const field of optional) {
      if (!has(sample, field)) continue;
      base.push({
        key: field,
        header: t(`executive.field.${field}`),
        numeric: true,
        hideOnMobile: true,
        render: (row) =>
          fieldText(
            { ...context, currency: rowCurrency(row) },
            field,
            (row as unknown as Record<string, unknown>)[field]
          ),
      });
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, rows, selected, t]);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.project.listTitle")}
        subtitle={t("executive.project.listSubtitle")}
        actions={
          canCompare ? (
            <Link href={compareHref} className="bhx-focusable" data-testid="executive-compare-link">
              {t("executive.compare.run")}
            </Link>
          ) : (
            <span className="muted" style={{ fontSize: 12 }} data-testid="executive-compare-hint">
              {selected.length > EXECUTIVE_COMPARE_MAX
                ? t("executive.compare.tooMany")
                : t("executive.compare.tooFew")}
            </span>
          )
        }
        meta={
          <span data-testid="executive-selected-count">
            {`${t("executive.compare.selected")}: ${countText(locale, selected.length)}`}
          </span>
        }
      />

      <ExecutiveSubnav />

      <ExecutiveFiltersBar filters={filters} onChange={setFilters} />

      <ExecutiveSectionState
        loading={query.loading}
        error={query.error}
        errorMessage={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        forbidden={errors.isForbidden(query.error)}
        onRetry={query.reload}
        empty={query.data !== null && rows.length === 0}
        emptyTitle={t("executive.project.empty")}
        emptyHint={t("executive.project.emptyHint")}
      >
        <ExecutiveTable
          caption={t("executive.project.listTitle")}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.project_id}
          loading={query.loading}
        />
      </ExecutiveSectionState>
    </div>
  );
}
