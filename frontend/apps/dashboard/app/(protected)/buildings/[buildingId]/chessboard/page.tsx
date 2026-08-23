"use client";

// Ҷадвали шоҳмотии бино.
//
// ДАСТРАСӢ: ҳолати ҳар объект бо МАТН ва ранг нишон дода мешавад — ҳеҷ гоҳ
// танҳо бо ранг (WCAG 1.4.1). Афсона низ матни ҳолатро дорад. Ранги катакҳо
// аз `.st-*`-и `globals.css` меояд (қулфи контраст `contrast.test.ts`).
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
import { Button, Card, IconClose, IconRefresh, bhColors, bhRadius } from "@buildhub/ui";
import { useCoreSharedStyles, useInventoryStyles } from "../../../../components/coreStyles";
import { useT } from "../../../../components/i18nExtra";
import { useQueryState } from "../../../../components/useQueryState";
import { apiMessage } from "../../../projects/_shared/errors";
import { EmptyState, ErrorBox, Loading, PageHeader } from "../../../projects/_shared/state";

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
  useCoreSharedStyles();
  useInventoryStyles();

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
        meta={
          board ? (
            <span>
              {t("inventory.units")}: {formatDecimal(locale, String(board.unit_count), 0)}
            </span>
          ) : undefined
        }
      >
        <Button
          variant="secondary"
          icon={<IconRefresh size={16} />}
          onClick={() => void load()}
          disabled={loading}
        >
          {t("common.refresh")}
        </Button>
      </PageHeader>

      {(canViewBlocks || canViewEntrances) && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            gap: 10,
            padding: 12,
            border: `1px solid ${bhColors.border}`,
            borderRadius: bhRadius.lg,
            background: bhColors.surfaceMuted,
          }}
        >
          {canViewBlocks && (
            <label style={{ display: "grid", gap: 4, fontSize: 12, color: bhColors.textMuted }}>
              <span>{t("field.block")}</span>
              <select
                value={values.block}
                onChange={(event) => setValues({ block: event.target.value })}
                style={{ width: "auto", minWidth: 180 }}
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
            <label style={{ display: "grid", gap: 4, fontSize: 12, color: bhColors.textMuted }}>
              <span>{t("field.entrance")}</span>
              <select
                value={values.entrance}
                onChange={(event) => setValues({ entrance: event.target.value })}
                style={{ width: "auto", minWidth: 180 }}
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
        </div>
      )}

      <ErrorBox message={error} onRetry={() => void load()} />

      {loading ? (
        <Loading rows={5} />
      ) : !board || board.unit_count === 0 ? (
        <EmptyState />
      ) : (
        <Card
          title={t("chessboard.legend")}
          actions={
            <ul className="bhinv-legend">
              {Object.entries(board.status_counts).map(([status, count]) => (
                <li key={status} className="bhinv-legend-item">
                  <span className={`bhinv-plate st-${status}`} aria-hidden="true" />
                  <span>
                    {statusLabel(locale, status)}: {formatDecimal(locale, String(count), 0)}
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
                  {floor.floor_number === null
                    ? "—"
                    : formatDecimal(locale, String(floor.floor_number), 0)}
                </div>
                <div className="bhinv-cells">
                  {floor.units.map((cell) => (
                    <button
                      key={cell.id}
                      type="button"
                      className="bhinv-cellbtn"
                      onClick={() => void openUnit(cell)}
                      aria-label={`${t("chessboard.openUnit")}: ${cell.number} — ${statusLabel(
                        locale,
                        cell.status
                      )}`}
                      aria-pressed={selectedId === cell.id}
                    >
                      <span className={`cell st-${cell.status}`}>
                        <span className="num">{cell.number}</span>
                        {/* Матни ҳолат ҳатмист — ранг танҳо кӯмаки дуюмдараҷа аст. */}
                        <span className="meta">{statusLabel(locale, cell.status)}</span>
                        <span className="meta">{formatDecimal(locale, cell.total_area, 2)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {selectedId && (
        <aside aria-live="polite">
          <Card
            title={t("common.details")}
            actions={
              <Button
                variant="ghost"
                size="sm"
                icon={<IconClose size={14} />}
                onClick={() => setSelectedId(null)}
              >
                {t("common.close")}
              </Button>
            }
          >
            <div className="stack">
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
                            {allowed.actions.map((action) => t(`action.${action}`)).join(", ") ||
                              "—"}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              <p style={{ margin: 0 }}>
                <Link href={`/inventory?building=${buildingId}`}>{t("nav.inventory")}</Link>
              </p>
            </div>
          </Card>
        </aside>
      )}
    </div>
  );
}
