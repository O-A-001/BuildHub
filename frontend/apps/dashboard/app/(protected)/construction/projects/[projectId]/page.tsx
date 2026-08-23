"use client";

// Шарҳи умумии нақшаи як лоиҳа.
//
// Саҳифа ҷавоби ЯК саволро медиҳад: «оё нақша дар ҳолати солим аст ва аз куҷо
// сар кунам?». Барои ҳамин ин ҷо на рӯйхати пурра, балки РАҚАМҲОи ҷамъбастӣ ва
// пайвандҳо ҳастанд.
//
// *** ЧАРО ҶАДВАЛ ХАТО НЕСТ, АГАР НАБОШАД ***
// `GET projects/{id}/schedule/` барои лоиҳаи бе ҷадвал 404 бо
// `reason: "schedule_missing"` медиҳад. Ин ҲОЛАТИ ОДДИИ корӣ аст — саҳифа онро
// ҳамчун «ҷадвал сохта нашудааст» нишон медиҳад, на ҳамчун камбудӣ.

import Link from "next/link";
import { useParams } from "next/navigation";
import { PermissionGate } from "@buildhub/permissions";
import { IconActivity, IconCalendar, IconLayers, IconStar, numericStyle } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  ConstructionErrorState,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  constructionColors,
  isNotFoundError,
  localToday,
  useConstructionError,
  useConstructionSharedStyles,
} from "../../../../features/construction/shared";
import {
  PLAN_PERMISSIONS,
  buildTimelineRows,
  constructionRoutes,
  routeParam,
  summarizeTimeline,
  useCriticalPath,
  useProject,
  useSchedule,
  useScheduleEntries,
  useWbsTree,
} from "../../../../features/construction/plan";
// Роҳи саҳифаи пешрафт дар `qualityRoutes` эълон шудааст (бахши 5.5) — ин ҷо
// танҳо истинод, на роҳи нав.
import { qualityRoutes } from "../../../../features/construction/quality";

/** Карти KPI: тасмаи аксент дар чап, тамғаи uppercase, рақами tabular. */
function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div
      style={{
        border: `1px solid ${constructionColors.border}`,
        borderLeft: `3px solid ${constructionColors.accent}`,
        borderRadius: 8,
        padding: "12px 16px",
        minWidth: 150,
        flex: "1 1 150px",
        background: constructionColors.surface,
        display: "grid",
        gap: 4,
      }}
    >
      <span
        style={{
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: constructionColors.textMuted,
        }}
      >
        {label}
      </span>
      <strong style={{ ...numericStyle, fontSize: 24, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
        {value}
      </strong>
    </div>
  );
}

function ProjectPlanBody({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const errors = useConstructionError();
  useConstructionSharedStyles();

  const project = useProject(projectId);
  const tree = useWbsTree(projectId, false);
  const schedule = useSchedule(projectId);

  // Ҷадвал набошад, ҳисоби critical path ва сатрҳо БЕМАЪНОанд — ва ҳар кадоми
  // онҳо дархости гарон аст. `enabled` онҳоро то пайдо шудани ҷадвал хомӯш
  // мекунад.
  const hasSchedule = schedule.data !== null;
  const entries = useScheduleEntries(projectId, hasSchedule);
  const criticalPath = useCriticalPath(projectId, hasSchedule);

  const today = localToday();
  const rows = buildTimelineRows({
    entries: entries.data ?? [],
    criticalPath: criticalPath.data?.nodes ?? [],
    baselineRows: [],
    today,
  });
  const summary = summarizeTimeline(rows);

  const scheduleMissing = schedule.error !== null && isNotFoundError(schedule.error);
  const projectName = project.data?.name ?? "";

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

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={projectName === "" ? projectId : projectName}
        subtitle={t("construction.common.moduleSubtitle")}
        backHref={constructionRoutes.root()}
        backLabel={t("construction.common.moduleTitle")}
        breadcrumbs={[
          { label: t("construction.common.moduleTitle"), href: constructionRoutes.root() },
          { label: projectName === "" ? projectId : projectName },
        ]}
        badges={
          hasSchedule ? (
            <ConstructionStatusBadge
              code={schedule.data?.status ?? null}
              namespace="construction.scheduleStatus"
            />
          ) : null
        }
        actions={
          <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Link href={constructionRoutes.wbs(projectId)} className="bh-btn" data-variant="secondary">
              <IconLayers size={16} />
              {t("construction.common.navWbs")}
            </Link>
            <Link href={constructionRoutes.schedule(projectId)} className="bh-btn" data-variant="secondary">
              <IconCalendar size={16} />
              {t("construction.common.navSchedule")}
            </Link>
            <Link href={constructionRoutes.milestones(projectId)} className="bh-btn" data-variant="secondary">
              <IconStar size={16} />
              {t("construction.schedule.milestone.title")}
            </Link>
            <Link href={qualityRoutes.projectProgress(projectId)} className="bh-btn" data-variant="primary">
              <IconActivity size={16} />
              {t("construction.common.navProgress")}
            </Link>
          </span>
        }
      />

      {tree.loading || schedule.loading ? <ConstructionLoadingState rows={3} /> : null}

      {/* Хатои дарахт ва хатои ҷадвал ҶУДО коркард мешаванд: набудани ҷадвал
          набояд шумораи гиреҳҳоро пинҳон кунад. */}
      {!tree.loading && tree.error !== null ? (
        <ConstructionErrorState
          variant="error"
          message={errors.message(tree.error)}
          requestId={errors.requestId(tree.error)}
          onRetry={tree.reload}
          compact
        />
      ) : null}

      {!schedule.loading && schedule.error !== null && !scheduleMissing ? (
        <ConstructionErrorState
          variant="error"
          message={errors.message(schedule.error)}
          requestId={errors.requestId(schedule.error)}
          onRetry={schedule.reload}
          compact
        />
      ) : null}

      <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
        <Metric label={t("construction.wbs.treeTitle")} value={(tree.data ?? []).length} />
        <Metric
          label={t("construction.schedule.field.entryCount")}
          value={scheduleMissing ? t("construction.common.notSet") : summary.total}
        />
        <Metric
          label={t("construction.schedule.summary.overdue")}
          value={scheduleMissing ? t("construction.common.notSet") : summary.overdue}
        />
        <Metric
          label={t("construction.schedule.summary.atRisk")}
          value={scheduleMissing ? t("construction.common.notSet") : summary.atRisk}
        />
        <Metric
          label={t("construction.schedule.summary.critical")}
          value={scheduleMissing ? t("construction.common.notSet") : summary.critical}
        />
      </div>

      {scheduleMissing ? (
        <p className="muted" style={{ margin: 0 }}>
          {t("construction.schedule.emptyHint")}{" "}
          <Link href={constructionRoutes.schedule(projectId)} className="bhc-focusable">
            {t("construction.schedule.createTitle")}
          </Link>
        </p>
      ) : null}
    </div>
  );
}

export default function ConstructionProjectPlanPage() {
  const params = useParams();
  const projectId = routeParam(params.projectId);

  return (
    <PermissionGate code={PLAN_PERMISSIONS.view} fallback={<ForbiddenState />}>
      {projectId === null ? <MissingProjectState /> : <ProjectPlanBody projectId={projectId} />}
    </PermissionGate>
  );
}

function ForbiddenState() {
  return <ConstructionErrorState variant="forbidden" requiredPermission={PLAN_PERMISSIONS.view} />;
}

function MissingProjectState() {
  return <ConstructionErrorState variant="notFound" />;
}
