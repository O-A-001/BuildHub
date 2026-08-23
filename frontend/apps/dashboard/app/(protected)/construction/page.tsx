"use client";

// Решаи модули сохтмон — интихоби лоиҳа.
//
// *** ЧАРО САҲИФАИ АЛОҲИДА БАРОИ ИНТИХОБ ***
// Қариб ҳамаи роҳҳои backend лоиҳа-scoped мебошанд
// (`/construction/projects/{id}/…`). Бе лоиҳа саҳифаи WBS ё ҷадвал ҳатто як
// дархост фиристода наметавонад, ва «интихобгар дар кунҷи саҳифаи холӣ»
// корбарро дар экрани холӣ мегузошт. Ин ҷо интихоб худи КОР аст.
//
// Иҷозат: `construction.view` — ҳамон чизе, ки ҳар `list`-и модул талаб мекунад.

import Link from "next/link";
import { PermissionGate } from "@buildhub/permissions";
import type { Project } from "@buildhub/types";
import { IconBlocks } from "@buildhub/ui";
import { useLocale } from "../../locale";
import {
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  constructionColors,
  useConstructionError,
  useConstructionSharedStyles,
} from "../../features/construction/shared";
import {
  PLAN_PERMISSIONS,
  constructionRoutes,
  useProjectOptions,
} from "../../features/construction/plan";
// Дарвозаи ПЛАН (`feature_not_available`) ҳолати муштараки ҳамаи модулҳост —
// ниг. эзоҳи `features/saas/shared/feature-locked.tsx`.
import {
  SaasFeatureLockedState,
  isFeatureLockedError,
} from "../../features/saas/shared/feature-locked";

function ProjectCard({ project }: { project: Project }) {
  const { t } = useLocale();
  return (
    <li
      style={{
        border: `1px solid ${constructionColors.border}`,
        borderRadius: 8,
        background: constructionColors.surface,
        padding: "16px 18px",
        listStyle: "none",
      }}
    >
      <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Link
          href={constructionRoutes.project(project.id)}
          className="bhc-focusable"
          style={{ fontWeight: 600, fontSize: 15, color: constructionColors.text }}
        >
          {project.name === "" ? project.code : project.name}
        </Link>
        {/*
          Ҳолати ЛОИҲА ба луғати Phase 1 тааллуқ дорад (`projectStatus.*`), на ба
          луғати сохтмон: `planned`/`paused` дар `construction.status.*` умуман
          нестанд ва калиди хом ба корбар мерасид.
        */}
        <ConstructionStatusBadge
          code={project.status}
          labelKey={`projectStatus.${project.status}`}
          tone="neutral"
        />
      </div>
      <p className="muted" style={{ margin: "6px 0 12px", fontSize: 13 }}>
        {project.code}
        {project.city === "" ? "" : ` · ${project.city}`}
      </p>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <Link href={constructionRoutes.wbs(project.id)} className="bh-btn" data-variant="secondary" data-size="sm">
          {t("construction.common.navWbs")}
        </Link>
        <Link href={constructionRoutes.schedule(project.id)} className="bh-btn" data-variant="secondary" data-size="sm">
          {t("construction.common.navSchedule")}
        </Link>
        <Link href={constructionRoutes.milestones(project.id)} className="bh-btn" data-variant="secondary" data-size="sm">
          {t("construction.schedule.milestone.title")}
        </Link>
      </div>
    </li>
  );
}

function ConstructionHomeBody() {
  const { t } = useLocale();
  const errors = useConstructionError();
  const projects = useProjectOptions();
  useConstructionSharedStyles();

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.common.moduleTitle")}
        subtitle={t("construction.common.moduleSubtitle")}
        breadcrumbs={[{ label: t("construction.common.moduleTitle") }]}
        actions={
          <Link href={constructionRoutes.templates()} className="bh-btn" data-variant="secondary">
            <IconBlocks size={16} />
            {t("construction.common.navTemplates")}
          </Link>
        }
      />

      {projects.loading ? <ConstructionLoadingState rows={4} /> : null}

      {/* Дарвозаи план ПЕШ аз хатои умумӣ: ҳарду 403-анд, вале роҳи баромад
          фарқ мекунад — ин ҷо «такмили план», на «муроҷиат ба маъмур». */}
      {!projects.loading && isFeatureLockedError(projects.error) ? (
        <SaasFeatureLockedState requestId={errors.requestId(projects.error)} />
      ) : null}

      {!projects.loading &&
      projects.error !== null &&
      !isFeatureLockedError(projects.error) ? (
        <ConstructionErrorState
          variant={errors.isBusinessRule(projects.error) ? "businessRule" : "error"}
          message={errors.message(projects.error)}
          requestId={errors.requestId(projects.error)}
          requiredPermission={errors.requiredPermission(projects.error)}
          onRetry={projects.reload}
        />
      ) : null}

      {!projects.loading && projects.error === null && (projects.data ?? []).length === 0 ? (
        <ConstructionEmptyState
          variant="empty"
          title={t("construction.common.noProjectSelected")}
          hint={t("construction.common.selectProject")}
        />
      ) : null}

      {(projects.data ?? []).length > 0 ? (
        <ul
          className="bhc-cards"
          style={{ margin: 0, padding: 0, listStyle: "none" }}
          aria-label={t("construction.common.selectProject")}
        >
          {(projects.data ?? []).map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export default function ConstructionHomePage() {
  return (
    <PermissionGate code={PLAN_PERMISSIONS.view} fallback={<ForbiddenState />}>
      <ConstructionHomeBody />
    </PermissionGate>
  );
}

/**
 * Ҳолати «дастрасӣ нест».
 *
 * Компоненти ҷудо лозим аст, зеро `ConstructionErrorState` матнро аз
 * `useLocale()` мегирад ва hook берун аз компонент даъват намешавад.
 */
function ForbiddenState() {
  return <ConstructionErrorState variant="forbidden" requiredPermission={PLAN_PERMISSIONS.view} />;
}
