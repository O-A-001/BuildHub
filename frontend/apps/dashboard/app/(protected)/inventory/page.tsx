"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { Building, Chessboard, InventoryStats, Project, Unit } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import { errorMessage } from "@buildhub/i18n";
import { useLocale } from "../../locale";

const STATUSES = [
  "draft",
  "available",
  "reserved",
  "booked",
  "sold",
  "blocked",
  "unavailable",
];

function stCls(status: string): string {
  return `cell st-${status}`;
}

export default function InventoryPage() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useLocale();

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [buildingId, setBuildingId] = useState("");
  const [units, setUnits] = useState<Unit[]>([]);
  const [unitTotal, setUnitTotal] = useState(0);
  const [board, setBoard] = useState<Chessboard | null>(null);
  const [stats, setStats] = useState<InventoryStats | null>(null);
  const [view, setView] = useState<"table" | "chess">("table");
  const [error, setError] = useState<string | null>(null);

  const canStatus = hasPermission("unit.change_status");
  const canPrice = hasPermission("unit.change_price");

  const fail = useCallback(
    (e: unknown) =>
      setError(e instanceof ApiClientError ? errorMessage(locale, e.code, e.message) : "…"),
    [locale]
  );

  useEffect(() => {
    client.projects().then((r) => setProjects(r.results)).catch(fail);
  }, [client, fail]);

  useEffect(() => {
    // Always clear the building selection when the project changes, otherwise
    // the previous project's units/chessboard/stats stay on screen.
    setBuildingId("");
    if (!projectId) {
      setBuildings([]);
      return;
    }
    client.buildings({ project: projectId }).then((r) => setBuildings(r.results)).catch(fail);
  }, [client, projectId, fail]);

  const loadBuilding = useCallback(
    (id: string) => {
      setError(null);
      // page_size is capped server-side (200); keep the request within the cap
      // and surface the total so a truncated table is never silently wrong.
      Promise.all([
        client.units({ building: id, page_size: 200 }),
        client.chessboard(id),
        client.inventoryStats({ building: id }),
      ])
        .then(([u, b, s]) => {
          setUnits(u.results);
          setUnitTotal(u.count);
          setBoard(b);
          setStats(s);
        })
        .catch(fail);
    },
    [client, fail]
  );

  useEffect(() => {
    if (buildingId) loadBuilding(buildingId);
    else {
      setUnits([]);
      setUnitTotal(0);
      setBoard(null);
      setStats(null);
    }
  }, [buildingId, loadBuilding]);

  const changeStatus = async (unit: Unit, to: string) => {
    setError(null);
    try {
      await client.changeUnitStatus(unit.id, to, unit.row_version);
      loadBuilding(buildingId);
    } catch (e) {
      fail(e);
    }
  };

  const changePrice = async (unit: Unit, value: string) => {
    if (!value) return;
    setError(null);
    try {
      await client.changeUnitPrice(unit.id, { base_price: value, expected_version: unit.row_version });
      loadBuilding(buildingId);
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{t("nav.inventory")}</h1>
        {hasPermission("unit_import.create") && buildingId && (
          <Link href={`/inventory/import?building=${buildingId}`}>Воридоти CSV/Excel →</Link>
        )}
      </div>
      {error && <div className="error">{error}</div>}

      <div className="row">
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} style={{ maxWidth: 240 }}>
          <option value="">— Лоиҳа —</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} [{p.code}]
            </option>
          ))}
        </select>
        <select
          value={buildingId}
          onChange={(e) => setBuildingId(e.target.value)}
          disabled={!projectId}
          style={{ maxWidth: 240 }}
        >
          <option value="">— Бино —</option>
          {buildings.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} [{b.code}]
            </option>
          ))}
        </select>
        {buildingId && (
          <div className="row" style={{ marginLeft: "auto" }}>
            <button onClick={() => setView("table")} disabled={view === "table"}>
              Ҷадвал
            </button>
            <button onClick={() => setView("chess")} disabled={view === "chess"}>
              Шаҳматӣ
            </button>
          </div>
        )}
      </div>

      {stats && (
        <div className="cards">
          <StatCard k="Объектҳо" v={String(stats.unit_count)} />
          <StatCard k="Дастрас" v={String(stats.available_count)} />
          <StatCard k="Фурӯхта" v={String(stats.sold_count)} />
          <StatCard k="Арзиши умумӣ" v={stats.value.total} />
          <StatCard k="Фурӯш (%)" v={stats.sell_through_rate} />
        </div>
      )}

      {buildingId && view === "chess" && board && <ChessboardView board={board} />}

      {buildingId && view === "table" && unitTotal > units.length && (
        <p className="muted">
          {units.length} аз {unitTotal} объект нишон дода шуд (маҳдудияти саҳифа).
        </p>
      )}

      {buildingId && view === "table" && (
        <table>
          <thead>
            <tr>
              <th>Рақам</th>
              <th>Ошёна</th>
              <th>Ҳуҷраҳо</th>
              <th>Масоҳат</th>
              <th>Нарх</th>
              <th>Ҳолат</th>
              {canPrice && <th>Нархи нав</th>}
            </tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.id}>
                <td>{u.number}</td>
                <td>{u.floor_number ?? "—"}</td>
                <td>{u.rooms}</td>
                <td>{u.total_area ?? "—"}</td>
                <td>{u.current_price ?? "—"}</td>
                <td>
                  {canStatus ? (
                    <select
                      value={u.status}
                      onChange={(e) => changeStatus(u, e.target.value)}
                      style={{ maxWidth: 150 }}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  ) : (
                    u.status
                  )}
                </td>
                {canPrice && (
                  <td>
                    <PriceEditor onSave={(v) => changePrice(u, v)} />
                  </td>
                )}
              </tr>
            ))}
            {units.length === 0 && (
              <tr>
                <td colSpan={canPrice ? 7 : 6} className="muted">
                  —
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}

function StatCard({ k, v }: { k: string; v: string }) {
  return (
    <div className="card">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
    </div>
  );
}

function PriceEditor({ onSave }: { onSave: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <div className="row" style={{ gap: 6 }}>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="0.00"
        inputMode="decimal"
        style={{ maxWidth: 110 }}
      />
      <button
        onClick={() => {
          onSave(value);
          setValue("");
        }}
      >
        ✓
      </button>
    </div>
  );
}

function ChessboardView({ board }: { board: Chessboard }) {
  return (
    <div className="stack">
      <div className="legend">
        {Object.entries(board.status_counts).map(([status, count]) => (
          <span key={status}>
            <span className={`dot st-${status}`} />
            {status}: {count}
          </span>
        ))}
      </div>
      <div>
        {board.floors.map((floor) => (
          <div key={String(floor.floor_number)} className="floor-row">
            <div className="floor-label">{floor.floor_number ?? "—"}</div>
            <div className="cells">
              {floor.units.map((cell) => (
                <div key={cell.id} className={stCls(cell.status)} title={`${cell.status} · ${cell.current_price ?? ""}`}>
                  <div className="num">{cell.number}</div>
                  <div className="px">{cell.current_price ?? ""}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
