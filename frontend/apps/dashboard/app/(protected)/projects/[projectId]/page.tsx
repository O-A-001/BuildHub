"use client";

// Тафсилоти лоиҳа: омор, рӯйхати биноҳо, бойгонӣ/барқарорсозӣ ва истинодҳо.
//
// Бойгонӣ ва барқарорсозӣ ҳатман `expected_version` (`row_version`) мефиристанд;
// ҳангоми 409 `stale_version` паём нишон дода шуда, маълумот аз нав бор мешавад.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { formatDate, formatDecimal, formatMoney } from "@buildhub/i18n";
import type { Building, InventoryStats, Project, ProjectSummary } from "@buildhub/types";
import { useT } from "../../../components/i18nExtra";
import { apiMessage, isStaleVersion } from "../_shared/errors";
import { DetailRow, ErrorBox, Loading, PageHeader, StatCard, TableEmpty } from "../_shared/state";
import { StatusBadge } from "../_shared/status";

export default function ProjectDetailPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();

  const [project, setProject] = useState<Project | null>(null);
  const [summary, setSummary] = useState<ProjectSummary | null>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [buildingsTotal, setBuildingsTotal] = useState(0);
  const [stats, setStats] = useState<InventoryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canUpdate = hasPermission("project.update");
  const canArchive = hasPermission("project.archive");
  const canRestore = hasPermission("project.restore");
  const canViewBuildings = hasPermission("building.view");
  const canViewMedia = hasPermission("project_media.view");
  const canViewDocuments = hasPermission("project_document.view");
  const canViewStats = hasPermission("inventory_stats.view");
  const canViewPublic = hasPermission("projects.public_view_config");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, projectSummary] = await Promise.all([
        client.project(projectId),
        client.projectSummary(projectId),
      ]);
      setProject(detail);
      setSummary(projectSummary);

      if (canViewBuildings) {
        const page = await client.buildings({ project: projectId, page_size: 10 });
        setBuildings(page.results);
        setBuildingsTotal(page.count);
      }
      if (canViewStats) {
        // Омор ихтиёрист — набудани он набояд тамоми саҳифаро вайрон кунад.
        setStats(await client.inventoryStats({ project: projectId }).catch(() => null));
      }
    } catch (err) {
      setError(apiMessage(locale, err));
    } finally {
      setLoading(false);
    }
  }, [canViewBuildings, canViewStats, client, locale, projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeArchiveState = async (action: "archive" | "restore") => {
    if (!project) return;
    const question = action === "archive" ? "dialog.confirmArchive" : "dialog.confirmRestore";
    if (!window.confirm(t(question))) return;
    setBusy(true);
    setError(null);
    try {
      const updated =
        action === "archive"
          ? await client.archiveProject(project.id, project.row_version)
          : await client.restoreProject(project.id, project.row_version);
      setProject(updated);
      await load();
    } catch (err) {
      setError(apiMessage(locale, err));
      // Версия кӯҳна шуд — маълумоти нав мегирем, то корбар аз нав кӯшиш кунад.
      if (isStaleVersion(err)) await load();
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading />;
  if (!project) {
    return (
      <div className="stack">
        <PageHeader
          title={t("nav.projects")}
          breadcrumbs={[{ href: "/projects", label: t("nav.projects") }]}
        />
        <ErrorBox message={error ?? t("error.not_found")} onRetry={() => void load()} />
      </div>
    );
  }

  const currency = project.currency;
  const archived = project.status === "archived";

  return (
    <div className="stack">
      <PageHeader
        title={`${project.name} [${project.code}]`}
        breadcrumbs={[{ href: "/projects", label: t("nav.projects") }]}
      >
        <StatusBadge kind="project" status={project.status} />
        {canUpdate && <Link href={`/projects/${project.id}/edit`}>{t("common.edit")}</Link>}
        {canArchive && !archived && (
          <button type="button" disabled={busy} onClick={() => void changeArchiveState("archive")}>
            {t("common.archive")}
          </button>
        )}
        {canRestore && archived && (
          <button type="button" disabled={busy} onClick={() => void changeArchiveState("restore")}>
            {t("common.restore")}
          </button>
        )}
      </PageHeader>

      <ErrorBox message={error} onRetry={() => void load()} />

      <div className="row" style={{ gap: 16 }}>
        {canViewBuildings && (
          <Link href={`/projects/${project.id}/buildings`}>{t("nav.buildings")}</Link>
        )}
        {canViewMedia && <Link href={`/projects/${project.id}/media`}>{t("nav.media")}</Link>}
        {canViewDocuments && (
          <Link href={`/projects/${project.id}/documents`}>{t("nav.documents")}</Link>
        )}
        {canViewPublic && (
          <Link href={`/projects/${project.id}/public`}>Public page</Link>
        )}
      </div>

      <div className="cards">
        <StatCard
          label={t("count.buildings")}
          value={formatDecimal(locale, String(summary?.buildings ?? project.buildings_count), 0)}
        />
        {stats && (
          <>
            <StatCard
              label={t("inventory.units")}
              value={formatDecimal(locale, String(stats.unit_count), 0)}
            />
            <StatCard
              label={t("inventory.available")}
              value={formatDecimal(locale, String(stats.available_count), 0)}
            />
            <StatCard
              label={t("inventory.sold")}
              value={formatDecimal(locale, String(stats.sold_count), 0)}
            />
            <StatCard
              label={t("inventory.totalValue")}
              value={formatMoney(locale, stats.value.total, currency)}
            />
            <StatCard
              label={t("inventory.sellThrough")}
              value={formatDecimal(locale, stats.sell_through_rate, 2)}
            />
          </>
        )}
      </div>

      <h2 style={{ margin: 0, fontSize: 16 }}>{t("common.details")}</h2>
      <div className="table-wrap">
        <table>
          <tbody>
            <DetailRow label={t("field.type")} value={t(`projectType.${project.project_type}`)} />
            <DetailRow label={t("field.currency")} value={currency} />
            <DetailRow label={t("field.country")} value={project.country ?? ""} />
            <DetailRow label={t("field.region")} value={project.region ?? ""} />
            <DetailRow label={t("field.city")} value={project.city} />
            <DetailRow label={t("field.district")} value={project.district ?? ""} />
            <DetailRow label={t("field.address")} value={project.address ?? ""} />
            <DetailRow
              label={t("field.latitude")}
              value={formatDecimal(locale, project.latitude, 6)}
            />
            <DetailRow
              label={t("field.longitude")}
              value={formatDecimal(locale, project.longitude, 6)}
            />
            <DetailRow
              label={t("field.plannedStartDate")}
              value={formatDate(locale, project.planned_start_date)}
            />
            <DetailRow
              label={t("field.actualStartDate")}
              value={formatDate(locale, project.actual_start_date)}
            />
            <DetailRow
              label={t("field.plannedCompletionDate")}
              value={formatDate(locale, project.planned_completion_date)}
            />
            <DetailRow
              label={t("field.actualCompletionDate")}
              value={formatDate(locale, project.actual_completion_date)}
            />
            <DetailRow
              label={t("field.landArea")}
              value={formatDecimal(locale, project.total_land_area, 2)}
            />
            <DetailRow
              label={t("field.totalBuildingArea")}
              value={formatDecimal(locale, project.total_building_area, 2)}
            />
            <DetailRow
              label={t("field.pricePerM2")}
              value={formatMoney(locale, project.default_price_per_m2, currency)}
            />
            <DetailRow label={t("field.description")} value={project.description ?? ""} />
            <DetailRow label={t("field.createdAt")} value={formatDate(locale, project.created_at)} />
            <DetailRow label={t("field.updatedAt")} value={formatDate(locale, project.updated_at)} />
            <DetailRow
              label={t("field.archivedAt")}
              value={formatDate(locale, project.archived_at)}
            />
          </tbody>
        </table>
      </div>

      {canViewBuildings && (
        <>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>{t("nav.buildings")}</h2>
            <Link href={`/projects/${project.id}/buildings`}>
              {t("common.total")}: {formatDecimal(locale, String(buildingsTotal), 0)}
            </Link>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("field.name")}</th>
                  <th>{t("field.code")}</th>
                  <th>{t("field.buildingNumber")}</th>
                  <th>{t("field.floorsAboveGround")}</th>
                  <th>{t("field.status")}</th>
                </tr>
              </thead>
              <tbody>
                {buildings.map((building) => (
                  <tr key={building.id}>
                    <td>
                      <Link href={`/buildings/${building.id}`}>{building.name}</Link>
                    </td>
                    <td>{building.code}</td>
                    <td>{building.building_number || "—"}</td>
                    <td>{formatDecimal(locale, String(building.floors_above_ground), 0)}</td>
                    <td>
                      <StatusBadge kind="building" status={building.status} />
                    </td>
                  </tr>
                ))}
                {buildings.length === 0 && <TableEmpty colSpan={5} />}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
