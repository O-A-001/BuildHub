"use client";

// Тафсилоти бино + хулосаи иерархия (блокҳо / даромадгоҳҳо / ошёнаҳо).
//
// Шумораҳо тавассути `count`-и саҳифабандӣ гирифта мешаванд (`page_size=1`),
// то тамоми рӯйхат беҳуда бор нашавад.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { formatDate, formatDecimal, formatMoney } from "@buildhub/i18n";
import type { Building, InventoryStats, Project } from "@buildhub/types";
import {
  Button,
  Card,
  IconDocuments,
  IconEdit,
  IconGrid,
  IconLayers,
  IconPhoto,
  IconWebsite,
} from "@buildhub/ui";
import { useCoreSharedStyles, useInventoryStyles } from "../../../components/coreStyles";
import { useT } from "../../../components/i18nExtra";
import { apiMessage, isStaleVersion } from "../../projects/_shared/errors";
import {
  DetailRow,
  ErrorBox,
  Loading,
  PageHeader,
  StatCard,
} from "../../projects/_shared/state";
import { StatusBadge } from "../../projects/_shared/status";

interface HierarchyCounts {
  blocks: number | null;
  entrances: number | null;
  floors: number | null;
}

export default function BuildingDetailPage() {
  const params = useParams<{ buildingId: string }>();
  const buildingId = params.buildingId;
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();
  useCoreSharedStyles();
  useInventoryStyles();

  const [building, setBuilding] = useState<Building | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [counts, setCounts] = useState<HierarchyCounts>({
    blocks: null,
    entrances: null,
    floors: null,
  });
  const [stats, setStats] = useState<InventoryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canUpdate = hasPermission("building.update");
  const canArchive = hasPermission("building.archive");
  const canRestore = hasPermission("building.restore");
  const canViewBlocks = hasPermission("block.view");
  const canViewEntrances = hasPermission("entrance.view");
  const canViewFloors = hasPermission("floor.view");
  const canViewUnits = hasPermission("unit.view");
  const canViewStats = hasPermission("inventory_stats.view");
  const canViewMedia = hasPermission("project_media.view");
  const canViewDocuments = hasPermission("project_document.view");
  const canViewPublic = hasPermission("buildings.public_view_config");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await client.building(buildingId);
      setBuilding(detail);

      const [projectDetail, blocks, entrances, floors, inventory] =
        await Promise.all([
          hasPermission("project.view")
            ? client.project(detail.project).catch(() => null)
            : null,
          canViewBlocks
            ? client
                .blocks({ building: buildingId, page_size: 1 })
                .catch(() => null)
            : null,
          canViewEntrances
            ? client
                .entrances({ building: buildingId, page_size: 1 })
                .catch(() => null)
            : null,
          canViewFloors
            ? client
                .floors({ building: buildingId, page_size: 1 })
                .catch(() => null)
            : null,
          canViewStats
            ? client.inventoryStats({ building: buildingId }).catch(() => null)
            : null,
        ]);
      setProject(projectDetail);
      setCounts({
        blocks: blocks?.count ?? null,
        entrances: entrances?.count ?? null,
        floors: floors?.count ?? null,
      });
      setStats(inventory);
    } catch (err) {
      setError(apiMessage(locale, err));
    } finally {
      setLoading(false);
    }
  }, [
    buildingId,
    canViewBlocks,
    canViewEntrances,
    canViewFloors,
    canViewStats,
    client,
    hasPermission,
    locale,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeArchiveState = async (action: "archive" | "restore") => {
    if (!building) return;
    const question =
      action === "archive" ? "dialog.confirmArchive" : "dialog.confirmRestore";
    if (!window.confirm(t(question))) return;
    setBusy(true);
    setError(null);
    try {
      const updated =
        action === "archive"
          ? await client.archiveBuilding(building.id, building.row_version)
          : await client.restoreBuilding(building.id, building.row_version);
      setBuilding(updated);
      await load();
    } catch (err) {
      setError(apiMessage(locale, err));
      if (isStaleVersion(err)) await load();
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading rows={5} />;
  if (!building) {
    return (
      <div className="stack">
        <PageHeader title={t("nav.buildings")} />
        <ErrorBox
          message={error ?? t("error.not_found")}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  const currency = project?.currency ?? "";
  const archived = building.status === "archived";
  const count = (value: number | null) =>
    value === null ? "—" : formatDecimal(locale, String(value), 0);
  const canViewHierarchy = canViewBlocks || canViewEntrances || canViewFloors;

  return (
    <div className="stack">
      <PageHeader
        title={`${building.name} [${building.code}]`}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          {
            href: `/projects/${building.project}`,
            label: project?.name ?? t("field.project"),
          },
          {
            href: `/projects/${building.project}/buildings`,
            label: t("nav.buildings"),
          },
        ]}
        badges={<StatusBadge kind="building" status={building.status} />}
        meta={
          <>
            {building.construction_type ? (
              <span>{t(`constructionType.${building.construction_type}`)}</span>
            ) : null}
            <span>
              {t("field.floorsAboveGround")}:{" "}
              {formatDecimal(locale, String(building.floors_above_ground), 0)}
            </span>
            <span>
              {t("field.updatedAt")}: {formatDate(locale, building.updated_at)}
            </span>
          </>
        }
      >
        {canUpdate && (
          <Link
            href={`/buildings/${building.id}/edit`}
            className="bh-btn"
            data-variant="secondary"
          >
            <IconEdit size={16} />
            {t("common.edit")}
          </Link>
        )}
        {canArchive && !archived && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => void changeArchiveState("archive")}
          >
            {t("common.archive")}
          </Button>
        )}
        {canRestore && archived && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void changeArchiveState("restore")}
          >
            {t("common.restore")}
          </Button>
        )}
      </PageHeader>

      <ErrorBox message={error} onRetry={() => void load()} />

      {(canViewHierarchy || canViewUnits || canViewMedia || canViewDocuments || canViewPublic) && (
        <nav className="bhinv-quicklinks" aria-label={t("common.quickLinks")}>
          {canViewHierarchy && (
            <Link href={`/buildings/${building.id}/hierarchy`}>
              <IconLayers size={16} />
              {t("nav.hierarchy")}
            </Link>
          )}
          {canViewUnits && (
            <Link href={`/buildings/${building.id}/chessboard`}>
              <IconGrid size={16} />
              {t("nav.chessboard")}
            </Link>
          )}
          {canViewMedia && (
            <Link href={`/buildings/${building.id}/media`}>
              <IconPhoto size={16} />
              {t("nav.media")}
            </Link>
          )}
          {canViewDocuments && (
            <Link href={`/buildings/${building.id}/documents`}>
              <IconDocuments size={16} />
              {t("nav.documents")}
            </Link>
          )}
          {canViewPublic && (
            <Link href={`/buildings/${building.id}/public`}>
              <IconWebsite size={16} />
              {t("unitPublic.publicPage")}
            </Link>
          )}
        </nav>
      )}

      <div className="bhcore-kpi-grid">
        <StatCard label={t("count.blocks")} value={count(counts.blocks)} tone="neutral" />
        <StatCard label={t("count.entrances")} value={count(counts.entrances)} tone="neutral" />
        <StatCard label={t("count.floors")} value={count(counts.floors)} tone="neutral" />
        {stats && (
          <>
            <StatCard
              label={t("inventory.units")}
              value={formatDecimal(locale, String(stats.unit_count), 0)}
              tone="neutral"
            />
            <StatCard
              label={t("inventory.available")}
              value={formatDecimal(locale, String(stats.available_count), 0)}
              tone="success"
            />
            <StatCard
              label={t("inventory.sold")}
              value={formatDecimal(locale, String(stats.sold_count), 0)}
              tone="danger"
            />
            <StatCard
              label={t("inventory.totalValue")}
              value={formatMoney(locale, stats.value.total, currency)}
            />
          </>
        )}
      </div>

      <Card title={t("common.details")} padding={0}>
        <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
          <table>
            <tbody>
              <DetailRow
                label={t("field.buildingNumber")}
                value={building.building_number}
              />
              <DetailRow
                label={t("field.constructionType")}
                value={
                  building.construction_type
                    ? t(`constructionType.${building.construction_type}`)
                    : ""
                }
              />
              <DetailRow
                label={t("field.floorsAboveGround")}
                value={formatDecimal(
                  locale,
                  String(building.floors_above_ground),
                  0,
                )}
              />
              <DetailRow
                label={t("field.floorsBelowGround")}
                value={formatDecimal(
                  locale,
                  String(building.floors_below_ground ?? 0),
                  0,
                )}
              />
              <DetailRow
                label={t("field.totalArea")}
                value={formatDecimal(locale, building.total_area, 2)}
              />
              <DetailRow
                label={t("field.saleableArea")}
                value={formatDecimal(locale, building.saleable_area, 2)}
              />
              <DetailRow
                label={t("field.address")}
                value={building.address ?? ""}
              />
              <DetailRow
                label={t("field.latitude")}
                value={formatDecimal(locale, building.latitude, 6)}
              />
              <DetailRow
                label={t("field.longitude")}
                value={formatDecimal(locale, building.longitude, 6)}
              />
              <DetailRow
                label={t("field.plannedCompletionDate")}
                value={formatDate(locale, building.planned_completion_date)}
              />
              <DetailRow
                label={t("field.actualCompletionDate")}
                value={formatDate(locale, building.actual_completion_date)}
              />
              <DetailRow
                label={t("field.sortOrder")}
                value={formatDecimal(locale, String(building.sort_order), 0)}
              />
              <DetailRow
                label={t("field.description")}
                value={building.description ?? ""}
              />
              <DetailRow
                label={t("field.createdAt")}
                value={formatDate(locale, building.created_at)}
              />
              <DetailRow
                label={t("field.updatedAt")}
                value={formatDate(locale, building.updated_at)}
              />
              <DetailRow
                label={t("field.archivedAt")}
                value={formatDate(locale, building.archived_at)}
              />
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
