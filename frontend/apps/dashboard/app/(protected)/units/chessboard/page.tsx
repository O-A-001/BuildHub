"use client";

// Ҷадвали шоҳмотии бино (танҳо намоиш). Ҳолати воҳид дар ин ҷо тағйир дода
// намешавад — барои он саҳифаи тафсилот ва `allowed-actions` ҳаст.

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { Card, IconBack, bhColors, bhRadius } from "@buildhub/ui";
import { useInventoryStyles } from "../../../components/coreStyles";
import { EmptyState, PageHeader } from "../../projects/_shared/state";
import { formatDecimal, formatMoney, statusLabel } from "@buildhub/i18n";
import type { Chessboard, InventoryStats } from "@buildhub/types";
import { useQueryState } from "../../../components/unit/useQueryState";
import { useApiError } from "../../../components/unit/useApiError";
import { useHierarchy } from "../../../components/unit/useHierarchy";
import { useUnitLocale } from "../../../components/unit/unitI18n";
import { Card as StatCard, ErrorBanner, LabeledField, LoadingBlock } from "../../../components/unit/ui";

const DEFAULTS = { project: "", building: "" };

const FILTER_PANEL: React.CSSProperties = {
  padding: 14,
  border: `1px solid ${bhColors.border}`,
  borderRadius: bhRadius.lg,
  background: bhColors.surfaceMuted,
};

function ChessboardInner() {
  const { client } = useAuth();
  const { t, locale } = useUnitLocale();
  useInventoryStyles();
  const { error, setError, fail } = useApiError();
  const [query, setQuery] = useQueryState<typeof DEFAULTS>(DEFAULTS);
  const [board, setBoard] = useState<Chessboard | null>(null);
  const [stats, setStats] = useState<InventoryStats | null>(null);
  const [loading, setLoading] = useState(false);

  const hierarchy = useHierarchy(query.project, query.building);

  useEffect(() => {
    if (!query.building) {
      setBoard(null);
      setStats(null);
      return;
    }
    setLoading(true);
    setError(null);
    Promise.all([
      client.chessboard(query.building),
      client.inventoryStats({ building: query.building }),
    ])
      .then(([boardData, statsData]) => {
        setBoard(boardData);
        setStats(statsData);
      })
      .catch(fail)
      .finally(() => setLoading(false));
  }, [client, query.building, fail, setError]);

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.chessboard")}
        breadcrumbs={[{ href: "/units", label: t("nav.units") }]}
      >
        <Link href="/units" className="bh-btn" data-variant="ghost">
          <IconBack size={16} />
          {t("units.common.backToList")}
        </Link>
      </PageHeader>

      <ErrorBanner message={error} />

      <div className="bhinv-filter-grid" style={FILTER_PANEL}>
        <LabeledField label={t("field.project")} htmlFor="bh-cb-project">
          <select
            id="bh-cb-project"
            value={query.project}
            onChange={(e) => setQuery({ project: e.target.value, building: "" })}
          >
            <option value="">{t("common.select")}</option>
            {hierarchy.projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </LabeledField>
        <LabeledField label={t("field.building")} htmlFor="bh-cb-building">
          <select
            id="bh-cb-building"
            value={query.building}
            disabled={!query.project}
            onChange={(e) => setQuery({ building: e.target.value })}
          >
            <option value="">{t("common.select")}</option>
            {hierarchy.buildings.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </LabeledField>
      </div>

      {stats && (
        <div className="cards">
          <StatCard k={t("inventory.units")} v={String(stats.unit_count)} />
          <StatCard k={t("inventory.available")} v={String(stats.available_count)} />
          <StatCard k={t("inventory.reserved")} v={String(stats.reserved_count)} />
          <StatCard k={t("inventory.sold")} v={String(stats.sold_count)} />
          <StatCard k={t("inventory.totalArea")} v={formatDecimal(locale, stats.area.total, 2)} />
          <StatCard k={t("inventory.sellThrough")} v={formatDecimal(locale, stats.sell_through_rate, 2)} />
        </div>
      )}

      {!query.building && (
        <EmptyState title={t("units.chessboard.pickBuilding")} />
      )}
      {loading && <LoadingBlock rows={5} />}

      {board && (
        <Card
          title={t("units.chessboard.legend")}
          actions={
            <ul className="bhinv-legend">
              {Object.entries(board.status_counts).map(([status, count]) => (
                <li key={status} className="bhinv-legend-item">
                  <span className={`bhinv-plate st-${status}`} aria-hidden="true" />
                  <span>
                    {statusLabel(locale, status)}: {count}
                  </span>
                </li>
              ))}
            </ul>
          }
        >
          <div className="bhinv-board">
            {board.floors.map((floor) => (
              <div key={String(floor.floor_number)} className="bhinv-floor">
                <div className="bhinv-floor-label">
                  {floor.floor_number ?? t("units.common.notSet")}
                </div>
                <div className="bhinv-cells">
                  {floor.units.map((cell) => (
                    <Link
                      key={cell.id}
                      href={`/units/${cell.id}`}
                      className={`cell st-${cell.status}`}
                      title={`${statusLabel(locale, cell.status)} · ${formatMoney(
                        locale,
                        cell.current_price,
                        cell.currency
                      )}`}
                    >
                      <span className="num">{cell.number}</span>
                      {/* Матни ҳолат ҳатмист — ранг танҳо кӯмак аст (§28). */}
                      <span className="meta">{statusLabel(locale, cell.status)}</span>
                      <span className="px">
                        {formatMoney(locale, cell.current_price, cell.currency)}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export default function UnitChessboardPage() {
  return (
    <Suspense fallback={<div />}>
      <ChessboardInner />
    </Suspense>
  );
}
