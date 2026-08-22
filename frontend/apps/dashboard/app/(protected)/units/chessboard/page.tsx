"use client";

// Ҷадвали шоҳмотии бино (танҳо намоиш). Ҳолати воҳид дар ин ҷо тағйир дода
// намешавад — барои он саҳифаи тафсилот ва `allowed-actions` ҳаст.

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { formatDecimal, formatMoney, statusLabel } from "@buildhub/i18n";
import type { Chessboard, InventoryStats } from "@buildhub/types";
import { useQueryState } from "../../../components/unit/useQueryState";
import { useApiError } from "../../../components/unit/useApiError";
import { useHierarchy } from "../../../components/unit/useHierarchy";
import { useUnitLocale } from "../../../components/unit/unitI18n";
import { Card, LabeledField } from "../../../components/unit/ui";

const DEFAULTS = { project: "", building: "" };

function ChessboardInner() {
  const { client } = useAuth();
  const { t, locale } = useUnitLocale();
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
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{t("nav.chessboard")}</h1>
        <Link href="/units">{t("units.common.backToList")}</Link>
      </div>

      {error && <div role="alert" className="error">{error}</div>}

      <div className="row" style={{ alignItems: "flex-start" }}>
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
          <Card k={t("inventory.units")} v={String(stats.unit_count)} />
          <Card k={t("inventory.available")} v={String(stats.available_count)} />
          <Card k={t("inventory.reserved")} v={String(stats.reserved_count)} />
          <Card k={t("inventory.sold")} v={String(stats.sold_count)} />
          <Card k={t("inventory.totalArea")} v={formatDecimal(locale, stats.area.total, 2)} />
          <Card k={t("inventory.sellThrough")} v={formatDecimal(locale, stats.sell_through_rate, 2)} />
        </div>
      )}

      {!query.building && <p className="muted">{t("units.chessboard.pickBuilding")}</p>}
      {loading && <p>{t("common.loading")}</p>}

      {board && (
        <div className="stack">
          <div className="legend">
            {Object.entries(board.status_counts).map(([status, count]) => (
              <span key={status}>
                <span className={`dot st-${status}`} />
                {statusLabel(locale, status)}: {count}
              </span>
            ))}
          </div>
          <div>
            {board.floors.map((floor) => (
              <div key={String(floor.floor_number)} className="floor-row">
                <div className="floor-label">
                  {floor.floor_number ?? t("units.common.notSet")}
                </div>
                <div className="cells">
                  {floor.units.map((cell) => (
                    <Link key={cell.id} href={`/units/${cell.id}`}>
                      <div
                        className={`cell st-${cell.status}`}
                        title={`${statusLabel(locale, cell.status)} · ${formatMoney(
                          locale,
                          cell.current_price,
                          cell.currency
                        )}`}
                      >
                        <div className="num">{cell.number}</div>
                        <div className="px">
                          {formatMoney(locale, cell.current_price, cell.currency)}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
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
