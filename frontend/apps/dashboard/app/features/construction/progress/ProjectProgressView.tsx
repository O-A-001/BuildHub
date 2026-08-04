"use client";

// Саҳифаи «Пешрафти лоиҳа» — rollup-и нақша бар зидди воқеӣ + эълонҳои охирин.
//
// МАНБАИ МАЪЛУМОТ:
//   * `GET /construction/projects/{id}/progress/` — `useProjectProgress`
//     (аллакай дар `features/construction/quality/hooks.ts` буд ва то ин
//     саҳифа ҳеҷ ҷо истифода намешуд);
//   * `GET /construction/progress-updates/?project=…` — эълонҳои охирин.
//
// *** ЧАРО БАХШИ «СНАПШОТҲО» НЕСТ ***
// `ProjectProgressViewSet` amali `snapshots/` дорад, вале `urls.py` онро САБТ
// НАМЕКУНАД ва api-client қасдан методи онро надорад (ниг. шарҳи
// `packages/api-client/src/construction/analytics.ts`). Методи «роҳи 404-дор»
// маҳз ҳамон камбудии Phase 4.5 мебуд. Ҳамин ки роҳ сабт шавад, бахш илова
// мегардад — типи `ProgressSnapshot` аллакай тайёр аст.
//
// *** ЧАРО ФИЛТРИ САНА ЯК МАЙДОН АСТ, НА «АЗ … ТО» ***
// Endpoint-и rollup танҳо `?as_of=YYYY-MM-DD`-ро мефаҳмад
// (`views_progress._parse_as_of`): ҳисобот ҲОЛАТИ лоиҳа дар як сана аст, на
// маҷмӯи фосила. Параметри сохтаи `date_from`/`date_to` аз ҷониби DRF хомӯшона
// партофта мешуд ва корбар «филтри корнакарда» медид. Қимат дар URL мемонад
// (`?as_of=…`), то пайванд ба ҳамкор ҳамон ҳисоботро кушояд.
//
// *** ЧАРО ҲАМАИ РАҚАМҲО САТРАНД ***
// Фоизу миқдорҳо Decimal-и сервер мебошанд («33.33») ва танҳо НАМОИШ дода
// мешаванд — ҳеҷ ҷамъу тарҳи клиентӣ нест; манбаи ҳақиқат сервер аст.

import { formatDate, formatDateTime } from "@buildhub/i18n";
import type {
  Paginated,
  ProgressNodeReport,
  ProgressUpdate,
  ProjectProgressReport,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionProgressBar,
  ConstructionStatusBadge,
  constructionColors,
  formatPercentText,
  isNotFoundError,
  panelStyle,
  useConstructionError,
  type ConstructionErrorVariant,
  type ConstructionQueryState,
} from "../shared";
import { QUALITY_NAMESPACES, QualityGuard, useProjectProgress } from "../quality";
import { constructionRoutes, useProject } from "../plan";
import { useRecentProgressUpdates } from "./hooks";
import {
  measurementUnitKey,
  nodeIndent,
  nodeQuantityText,
  nodeTypeKey,
  varianceTone,
} from "./rollup";

const cellStyle = {
  padding: "8px 10px",
  borderBottom: `1px solid ${constructionColors.border}`,
} as const;
const headStyle = {
  ...cellStyle,
  fontSize: 12,
  color: constructionColors.textMuted,
  borderBottom: `2px solid ${constructionColors.border}`,
} as const;

/** Плитаи рақами ҷамъбастӣ — ҳамон намунаи саҳифаи лоиҳа. */
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        border: `1px solid ${constructionColors.border}`,
        borderRadius: 10,
        padding: "10px 14px",
        minWidth: 140,
        background: constructionColors.surface,
      }}
    >
      <span style={{ display: "block", fontSize: 12, color: constructionColors.textMuted }}>
        {label}
      </span>
      <strong style={{ fontSize: 18 }}>{value}</strong>
    </div>
  );
}

/** Варианти ҳолати хато аз рӯи худи хато — як ҷо, на дар ҳар бахш. */
function errorVariantOf(
  error: unknown,
  isBusinessRule: (error: unknown) => boolean,
  requiredPermission: string
): ConstructionErrorVariant {
  if (isBusinessRule(error)) return "businessRule";
  if (isNotFoundError(error)) return "notFound";
  if (requiredPermission !== "") return "forbidden";
  return "error";
}

function RollupSummary({ report }: { report: ProjectProgressReport }) {
  const { t, locale } = useLocale();

  const notSet = t("construction.common.notSet");

  return (
    <section style={panelStyle} aria-label={t("construction.progress.rollupTitle")}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("construction.progress.rollupTitle")}</h2>
        <ConstructionStatusBadge
          code={report.method}
          namespace="construction.rollupMethod"
          tone="info"
          withDot={false}
        />
        {report.at_risk ? (
          <ConstructionStatusBadge
            label={t("construction.progress.snapshot.field.atRisk")}
            tone="danger"
          />
        ) : null}
        {report.is_stale ? (
          <ConstructionStatusBadge
            label={t("construction.progress.snapshot.field.isStale")}
            tone="warning"
          />
        ) : null}
      </div>

      <div style={{ marginTop: 12 }}>
        <ConstructionProgressBar
          value={report.actual_progress}
          planned={report.planned_progress}
          label={t("construction.progress.snapshot.field.actualProgress")}
          height={10}
        />
      </div>

      <div className="row" style={{ gap: 12, flexWrap: "wrap", marginTop: 12 }}>
        <Metric
          label={t("construction.progress.snapshot.field.plannedProgress")}
          value={
            report.planned_progress === null ? notSet : formatPercentText(report.planned_progress)
          }
        />
        <Metric
          label={t("construction.progress.snapshot.field.actualProgress")}
          value={formatPercentText(report.actual_progress)}
        />
        <Metric
          label={t("construction.progress.snapshot.field.scheduleDelayDays")}
          value={`${report.schedule_delay_days} ${t("construction.common.days")}`}
        />
        <Metric
          label={t("construction.progress.snapshot.field.forecastCompletion")}
          value={
            report.forecast_completion === null
              ? notSet
              : formatDate(locale, report.forecast_completion)
          }
        />
        <Metric
          label={t("construction.progress.snapshot.field.lastProgressAt")}
          value={
            report.last_progress_at === null
              ? t("construction.common.never")
              : formatDateTime(locale, report.last_progress_at)
          }
        />
      </div>

      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
        <span className="muted" style={{ fontSize: 13 }}>
          {t("construction.progress.snapshot.field.variance")}:
        </span>
        <ConstructionStatusBadge
          label={report.variance === null ? notSet : formatPercentText(report.variance)}
          tone={varianceTone(report.variance)}
          withDot={false}
        />
        <span className="muted" style={{ fontSize: 13 }}>
          {t("construction.common.dateFrom")}: {report.planned_start ?? notSet} ·{" "}
          {t("construction.common.dateTo")}: {report.planned_end ?? notSet} ·{" "}
          {t("construction.progress.asOf")}: {report.as_of}
        </span>
      </div>

      {report.is_stale ? (
        <p className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>
          {t("construction.progress.snapshot.staleHint")}
        </p>
      ) : null}
    </section>
  );
}

function NodeRow({ node }: { node: ProgressNodeReport }) {
  const { t, locale } = useLocale();

  const notSet = t("construction.common.notSet");
  const typeKey = nodeTypeKey(node.node_type);
  const unitKey = measurementUnitKey(node.unit);
  const quantity = nodeQuantityText(node);

  return (
    <tr data-testid="construction-progress-node-row" data-node-id={node.id} data-depth={node.depth}>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.wbs.field.code")}</span>
        <strong>{node.code}</strong>
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.wbs.field.name")}</span>
        <span style={{ display: "inline-block", paddingLeft: nodeIndent(node.depth) }}>
          {node.name}
        </span>
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.wbs.field.nodeType")}</span>
        <span>{typeKey === null ? notSet : t(typeKey)}</span>
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.progress.rollup.percent")}</span>
        <ConstructionProgressBar
          value={node.percent}
          label={t("construction.progress.rollup.percent")}
          style={{ minWidth: 120 }}
        />
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.progress.rollup.ownPercent")}</span>
        <span>{node.has_own_progress ? formatPercentText(node.own_percent) : notSet}</span>
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.common.quantity")}</span>
        <span>
          {quantity === null ? notSet : quantity}
          {quantity !== null && unitKey !== null ? ` ${t(unitKey)}` : ""}
        </span>
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">
          {t("construction.progress.snapshot.field.lastProgressAt")}
        </span>
        <span>
          {node.last_progress_at === null
            ? t("construction.common.never")
            : formatDateTime(locale, node.last_progress_at)}
        </span>
      </td>
    </tr>
  );
}

function RollupBreakdown({ report }: { report: ProjectProgressReport }) {
  const { t } = useLocale();

  return (
    <>
      <section style={panelStyle} aria-label={t("construction.wbs.treeTitle")}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>{t("construction.wbs.treeTitle")}</h2>
        <div className="bhc-table-wrap">
          <table className="bhc-table" aria-label={t("construction.wbs.treeTitle")}>
            <thead>
              <tr>
                <th scope="col" style={headStyle}>
                  {t("construction.wbs.field.code")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.wbs.field.name")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.wbs.field.nodeType")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.rollup.percent")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.rollup.ownPercent")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.common.quantity")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.snapshot.field.lastProgressAt")}
                </th>
              </tr>
            </thead>
            <tbody>
              {report.nodes.map((node) => (
                <NodeRow key={node.id} node={node} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {report.buildings.length > 0 ? (
        <section style={panelStyle} aria-label={t("construction.analytics.building.title")}>
          <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>
            {t("construction.analytics.building.title")}
          </h2>
          <div className="bhc-table-wrap">
            <table className="bhc-table" aria-label={t("construction.analytics.building.title")}>
              <thead>
                <tr>
                  <th scope="col" style={headStyle}>
                    {t("construction.analytics.building.field.building")}
                  </th>
                  <th scope="col" style={headStyle}>
                    {t("construction.analytics.building.field.percent")}
                  </th>
                  <th scope="col" style={headStyle}>
                    {t("construction.analytics.building.field.nodeCount")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.buildings.map((row) => (
                  <tr key={row.building_id} data-testid="construction-progress-building-row">
                    <td style={cellStyle}>
                      <span className="bhc-cell-label">
                        {t("construction.analytics.building.field.building")}
                      </span>
                      {/* Ҳисобот танҳо ID медиҳад (`ProgressBuildingReportSerializer`);
                          номи бино дар payload нест ва аз ҷои дигар сохта НАМЕШАВАД. */}
                      <code>{row.building_id.slice(0, 8)}</code>
                    </td>
                    <td style={cellStyle}>
                      <span className="bhc-cell-label">
                        {t("construction.analytics.building.field.percent")}
                      </span>
                      <span>{formatPercentText(row.percent)}</span>
                    </td>
                    <td style={cellStyle}>
                      <span className="bhc-cell-label">
                        {t("construction.analytics.building.field.nodeCount")}
                      </span>
                      <span>{row.node_count}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}

function UpdateRow({ update }: { update: ProgressUpdate }) {
  const { t, locale } = useLocale();

  return (
    <tr data-testid="construction-progress-update-row" data-update-id={update.id}>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.progress.field.reportedAt")}</span>
        <span>{formatDateTime(locale, update.reported_at)}</span>
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.progress.field.wbsNode")}</span>
        <strong>{update.wbs_node_code}</strong>
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.progress.field.method")}</span>
        <ConstructionStatusBadge
          code={update.method}
          namespace={QUALITY_NAMESPACES.progressMethod}
          withDot={false}
          tone="neutral"
        />
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.progress.field.percent")}</span>
        <span className="stack" style={{ gap: 2 }}>
          <strong>{formatPercentText(update.percent)}</strong>
          <span className="muted" style={{ fontSize: 12 }}>
            {t("construction.progress.field.deltaPercent")}: {formatPercentText(update.delta_percent)}
          </span>
        </span>
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.progress.field.status")}</span>
        {/* Нишонаи «тасдиқшуда/дар интизор» — маҳз ҳолати воқеии сатр. */}
        <ConstructionStatusBadge code={update.status} namespace={QUALITY_NAMESPACES.progressStatus} />
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.progress.field.reportedBy")}</span>
        <span>
          {update.reported_by_name === "" ? t("construction.common.unknown") : update.reported_by_name}
        </span>
      </td>
      <td style={cellStyle}>
        <span className="bhc-cell-label">{t("construction.progress.field.evidenceCount")}</span>
        <span>{update.evidence_count}</span>
      </td>
    </tr>
  );
}

function RecentUpdates({
  updates,
}: {
  updates: ConstructionQueryState<Paginated<ProgressUpdate>>;
}) {
  const { t } = useLocale();
  const errors = useConstructionError();

  const rows = updates.data?.results ?? [];

  return (
    <section style={panelStyle} aria-label={t("construction.progress.updateTitle")}>
      <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>{t("construction.progress.updateTitle")}</h2>

      {updates.loading && updates.data === null ? <ConstructionLoadingState rows={3} /> : null}

      {updates.error !== null ? (
        <ConstructionErrorState
          compact
          message={errors.message(updates.error)}
          requestId={errors.requestId(updates.error)}
          onRetry={updates.reload}
        />
      ) : null}

      {updates.error === null && !updates.loading && rows.length === 0 ? (
        <ConstructionEmptyState
          compact
          title={t("construction.progress.emptyTitle")}
          hint={t("construction.progress.emptyHint")}
        />
      ) : null}

      {rows.length > 0 ? (
        <div className="bhc-table-wrap">
          <table className="bhc-table" aria-label={t("construction.progress.updateTitle")}>
            <thead>
              <tr>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.field.reportedAt")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.field.wbsNode")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.field.method")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.field.percent")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.field.status")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.field.reportedBy")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.progress.field.evidenceCount")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((update) => (
                <UpdateRow key={update.id} update={update} />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

function ProjectProgressBody({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const errors = useConstructionError();

  // Филтри сана дар URL: пайванд бо `?as_of=…` ҳамон ҳисоботро мекушояд.
  const [query, setQuery] = useQueryState<{ as_of: string }>({ as_of: "" });
  const asOf = query.as_of;

  const project = useProject(projectId);
  const report = useProjectProgress(projectId, asOf);
  const updates = useRecentProgressUpdates(projectId);

  if (project.loading) return <ConstructionLoadingState rows={4} />;

  if (project.error !== null) {
    return (
      <ConstructionErrorState
        variant={isNotFoundError(project.error) ? "notFound" : "error"}
        message={errors.message(project.error)}
        requestId={errors.requestId(project.error)}
        onRetry={project.reload}
      />
    );
  }

  const projectName = project.data?.name ?? "";
  const projectLabel = projectName === "" ? projectId : projectName;
  const data = report.data;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.progress.title")}
        subtitle={projectLabel}
        backHref={constructionRoutes.project(projectId)}
        backLabel={projectLabel}
        breadcrumbs={[
          { label: t("construction.common.moduleTitle"), href: constructionRoutes.root() },
          { label: projectLabel, href: constructionRoutes.project(projectId) },
          { label: t("construction.progress.title") },
        ]}
        actions={
          <span className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            <label className="stack" style={{ gap: 4, fontSize: 13 }}>
              {t("construction.progress.asOf")}
              <input
                type="date"
                value={asOf}
                onChange={(event) => setQuery({ as_of: event.target.value })}
                style={{ width: "auto" }}
              />
            </label>
            <button
              type="button"
              className="bhc-focusable"
              onClick={() => {
                report.reload();
                updates.reload();
              }}
              disabled={report.loading}
            >
              {t("construction.common.refresh")}
            </button>
          </span>
        }
      />

      {report.loading && data === null ? <ConstructionLoadingState rows={5} /> : null}

      {report.error !== null ? (
        <ConstructionErrorState
          variant={errorVariantOf(
            report.error,
            errors.isBusinessRule,
            errors.requiredPermission(report.error)
          )}
          message={errors.message(report.error)}
          requestId={errors.requestId(report.error)}
          requiredPermission={errors.requiredPermission(report.error)}
          onRetry={report.reload}
        />
      ) : null}

      {data !== null && data.nodes.length === 0 ? (
        // Лоиҳа ҳанӯз ҳеҷ гиреҳи ҳисобшаванда надорад — ҳолати ОДДИИ корӣ.
        <ConstructionEmptyState
          title={t("construction.progress.emptyTitle")}
          hint={t("construction.progress.emptyHint")}
        />
      ) : null}

      {data !== null && data.nodes.length > 0 ? (
        <>
          <RollupSummary report={data} />
          <RollupBreakdown report={data} />
        </>
      ) : null}

      <RecentUpdates updates={updates} />
    </div>
  );
}

export interface ProjectProgressViewProps {
  projectId: string;
}

/**
 * Намоиши пурраи саҳифа — гейти иҷозат + бадан.
 *
 * `QualityGuard` ҳамон гейти ягонаи бахши 5.5–5.7 аст (`construction.view`);
 * бе иҷозат ҳеҷ hook-и дархосткунанда умуман render намешавад.
 */
export function ProjectProgressView({ projectId }: ProjectProgressViewProps) {
  return (
    <QualityGuard>
      {projectId === "" ? (
        <ConstructionErrorState variant="notFound" />
      ) : (
        <ProjectProgressBody projectId={projectId} />
      )}
    </QualityGuard>
  );
}

export default ProjectProgressView;
