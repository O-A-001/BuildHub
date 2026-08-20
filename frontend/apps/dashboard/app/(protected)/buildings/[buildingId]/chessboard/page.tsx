"use client";

// Ҷадвали шоҳмотии бино.
//
// ДАСТРАСӢ: ҳолати ҳар объект бо МАТН ва ранг нишон дода мешавад — ҳеҷ гоҳ
// танҳо бо ранг (WCAG 1.4.1). Афсона низ матни ҳолатро дорад.
//
// ҚОИДА: рӯйхати амалҳои иҷозатдодашуда ҳеҷ гоҳ дар frontend ҳисоб намешавад —
// он аз `GET /units/{id}/allowed-actions/` гирифта мешавад.

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { formatDecimal, formatMoney, statusLabel } from "@buildhub/i18n";
import type {
  AllowedActions,
  Block,
  Building,
  Chessboard,
  ChessboardCell,
  Entrance,
  Unit,
} from "@buildhub/types";
import { useT } from "../../../../components/i18nExtra";
import { useQueryState } from "../../../../components/useQueryState";
import { apiMessage } from "../../../projects/_shared/errors";
import { EmptyState, ErrorBox, Loading, PageHeader } from "../../../projects/_shared/state";
import { unitStatusPalette } from "../../../projects/_shared/status";

const DEFAULTS = { block: "", entrance: "" } as const;

export default function BuildingChessboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ChessboardView />
    </Suspense>
  );
}

function ChessboardView() {
  const params = useParams<{ buildingId: string }>();
  const buildingId = params.buildingId;
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();
  const { values, setValues } = useQueryState(DEFAULTS);

  const [building, setBuilding] = useState<Building | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [entrances, setEntrances] = useState<Entrance[]>([]);
  const [board, setBoard] = useState<Chessboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [allowed, setAllowed] = useState<AllowedActions | null>(null);
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitError, setUnitError] = useState<string | null>(null);

  const canViewUnits = hasPermission("unit.view");
  const canViewBlocks = hasPermission("block.view");
  const canViewEntrances = hasPermission("entrance.view");

  // Рӯйхатҳои интихоб — як маротиба.
  useEffect(() => {
    let cancelled = false;
    const loadLists = async () => {
      const [detail, blockPage, entrancePage] = await Promise.all([
        client.building(buildingId).catch(() => null),
        canViewBlocks
          ? client.blocks({ building: buildingId, page_size: 200 }).catch(() => null)
          : null,
        canViewEntrances
          ? client.entrances({ building: buildingId, page_size: 200 }).catch(() => null)
          : null,
      ]);
      if (cancelled) return;
      setBuilding(detail);
      setBlocks(blockPage?.results ?? []);
      setEntrances(entrancePage?.results ?? []);
    };
    void loadLists();
    return () => {
      cancelled = true;
    };
  }, [buildingId, canViewBlocks, canViewEntrances, client]);

  const load = useCallback(async () => {
    if (!canViewUnits) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setBoard(
        await client.chessboard(buildingId, {
          block: values.block || undefined,
          entrance: values.entrance || undefined,
        })
      );
    } catch (err) {
      setError(apiMessage(locale, err));
    } finally {
      setLoading(false);
    }
  }, [buildingId, canViewUnits, client, locale, values.block, values.entrance]);

  useEffect(() => {
    void load();
  }, [load]);

  const openUnit = async (cell: ChessboardCell) => {
    setSelectedId(cell.id);
    setUnit(null);
    setAllowed(null);
    setUnitError(null);
    setUnitLoading(true);
    try {
      const [detail, actions] = await Promise.all([
        client.unit(cell.id),
        client.allowedActions(cell.id).catch(() => null),
      ]);
      setUnit(detail);
      setAllowed(actions);
    } catch (err) {
      setUnitError(apiMessage(locale, err));
    } finally {
      setUnitLoading(false);
    }
  };

  if (!canViewUnits) {
    return (
      <div className="stack">
        <PageHeader title={t("nav.chessboard")} />
        <ErrorBox message={t("error.permission_denied")} />
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.chessboard")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/buildings/${buildingId}`, label: building?.name ?? buildingId },
        ]}
      />

      <div className="row">
        {canViewBlocks && (
          <label className="row" style={{ gap: 6 }}>
            <span className="muted">{t("field.block")}</span>
            <select
              value={values.block}
              onChange={(event) => setValues({ block: event.target.value })}
              style={{ maxWidth: 200 }}
            >
              <option value="">{t("common.all")}</option>
              {blocks.map((block) => (
                <option key={block.id} value={block.id}>
                  {block.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {canViewEntrances && (
          <label className="row" style={{ gap: 6 }}>
            <span className="muted">{t("field.entrance")}</span>
            <select
              value={values.entrance}
              onChange={(event) => setValues({ entrance: event.target.value })}
              style={{ maxWidth: 200 }}
            >
              <option value="">{t("common.all")}</option>
              {entrances.map((entrance) => (
                <option key={entrance.id} value={entrance.id}>
                  {entrance.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" onClick={() => void load()} disabled={loading}>
          {t("common.refresh")}
        </button>
      </div>

      <ErrorBox message={error} onRetry={() => void load()} />

      {loading ? (
        <Loading />
      ) : !board || board.unit_count === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div className="stack" style={{ gap: 6 }}>
            <h2 style={{ margin: 0, fontSize: 14 }}>{t("chessboard.legend")}</h2>
            <ul className="legend" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {Object.entries(board.status_counts).map(([status, count]) => (
                <li key={status} className="row" style={{ gap: 4 }}>
                  <span
                    className="dot"
                    aria-hidden="true"
                    style={{ background: unitStatusPalette(status).bg }}
                  />
                  <span>
                    {statusLabel(locale, status)}: {formatDecimal(locale, String(count), 0)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="muted">
            {t("inventory.units")}: {formatDecimal(locale, String(board.unit_count), 0)}
          </p>

          <div>
            {board.floors.map((floor) => (
              <div key={String(floor.floor_number)} className="floor-row">
                <div className="floor-label">
                  {floor.floor_number === null
                    ? "—"
                    : formatDecimal(locale, String(floor.floor_number), 0)}
                </div>
                <div className="cells">
                  {floor.units.map((cell) => {
                    const palette = unitStatusPalette(cell.status);
                    return (
                      <button
                        key={cell.id}
                        type="button"
                        onClick={() => void openUnit(cell)}
                        aria-label={`${t("chessboard.openUnit")}: ${cell.number} — ${statusLabel(
                          locale,
                          cell.status
                        )}`}
                        aria-pressed={selectedId === cell.id}
                        style={{
                          minWidth: 84,
                          padding: "6px 8px",
                          borderRadius: 8,
                          border:
                            selectedId === cell.id ? "2px solid #0f172a" : "1px solid #e5e7eb",
                          background: palette.bg,
                          color: palette.fg,
                          fontSize: 12,
                          textAlign: "center",
                          cursor: "pointer",
                        }}
                      >
                        <span style={{ display: "block", fontWeight: 700 }}>{cell.number}</span>
                        {/* Матни ҳолат ҳатмист — ранг танҳо кӯмаки дуюмдараҷа аст. */}
                        <span style={{ display: "block" }}>{statusLabel(locale, cell.status)}</span>
                        <span style={{ display: "block" }}>
                          {formatDecimal(locale, cell.total_area, 2)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {selectedId && (
        <aside className="card" aria-live="polite">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>{t("common.details")}</h2>
            <button type="button" onClick={() => setSelectedId(null)}>
              {t("common.close")}
            </button>
          </div>
          <ErrorBox message={unitError} />
          {unitLoading && <Loading />}
          {unit && (
            <div className="table-wrap">
              <table>
                <tbody>
                  <tr>
                    <th scope="row">{t("field.number")}</th>
                    <td>{unit.number}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("field.status")}</th>
                    <td>{statusLabel(locale, unit.status)}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("field.rooms")}</th>
                    <td>{formatDecimal(locale, String(unit.rooms), 0)}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("field.floorNumber")}</th>
                    <td>
                      {unit.floor_number === null
                        ? "—"
                        : formatDecimal(locale, String(unit.floor_number), 0)}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">{t("field.totalArea")}</th>
                    <td>{formatDecimal(locale, unit.total_area, 2)}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("field.currentPrice")}</th>
                    <td>{formatMoney(locale, unit.current_price, unit.currency)}</td>
                  </tr>
                  {allowed && (
                    <tr>
                      <th scope="row">{t("common.actions")}</th>
                      <td>
                        {/* Танҳо аз backend — рӯйхати сахткодшуда мамнӯъ. */}
                        {allowed.actions.map((action) => t(`action.${action}`)).join(", ") || "—"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <p style={{ marginBottom: 0 }}>
            <Link href={`/inventory?building=${buildingId}`}>{t("nav.inventory")}</Link>
          </p>
        </aside>
      )}
    </div>
  );
}
