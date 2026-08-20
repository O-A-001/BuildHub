"use client";

// Иерархияи бино: блокҳо / даромадгоҳҳо / ошёнаҳо (CRUD).
//
// ХАТОҲОИ ТАКРОР: backend такрори ошёнаро ҳамчун 409 `conflict` бо
// `details = {reason: "duplicate", field: "number"}` бармегардонад, такрори
// кодро бошад ҳамчун `validation_error` бо рӯйхати майдонҳо. Ҳар ду ҳолат ба
// корбар нишон дода мешаванд — `duplicateField` онҳоро аз «версия кӯҳна шуд»
// фарқ мекунад.
//
// Ҳар PATCH `expected_version` мефиристад (`row_version`).

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { formatDecimal } from "@buildhub/i18n";
import type {
  ApiErrorDetailField,
  Block,
  Building,
  Entrance,
  Floor,
  FloorType,
  UUID,
} from "@buildhub/types";
import { useT } from "../../../../components/i18nExtra";
import { apiMessage, duplicateField, fieldErrors } from "../../../projects/_shared/errors";
import { ErrorBox, Loading, PageHeader, TableEmpty } from "../../../projects/_shared/state";

const FLOOR_TYPES: readonly FloorType[] = [
  "basement",
  "parking",
  "technical",
  "ground",
  "residential",
  "commercial",
  "penthouse",
  "roof",
  "other",
];

function toInt(value: string, fallback = 0): number {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toIntOrNull(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="row" style={{ gap: 6 }}>
      <span className="muted">{label}</span>
      {children}
    </label>
  );
}

export default function BuildingHierarchyPage() {
  const params = useParams<{ buildingId: string }>();
  const buildingId = params.buildingId;
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();

  const [building, setBuilding] = useState<Building | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [entrances, setEntrances] = useState<Entrance[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ApiErrorDetailField[]>([]);

  const canViewBlocks = hasPermission("block.view");
  const canViewEntrances = hasPermission("entrance.view");
  const canViewFloors = hasPermission("floor.view");
  const canManageBlocks = hasPermission("block.manage");
  const canManageEntrances = hasPermission("entrance.manage");
  const canManageFloors = hasPermission("floor.manage");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setDetails([]);
    try {
      const [detail, blockPage, entrancePage, floorPage] = await Promise.all([
        client.building(buildingId),
        canViewBlocks ? client.blocks({ building: buildingId, page_size: 200 }) : null,
        canViewEntrances ? client.entrances({ building: buildingId, page_size: 200 }) : null,
        canViewFloors ? client.floors({ building: buildingId, page_size: 200 }) : null,
      ]);
      setBuilding(detail);
      setBlocks(blockPage?.results ?? []);
      setEntrances(entrancePage?.results ?? []);
      setFloors(floorPage?.results ?? []);
    } catch (err) {
      setError(apiMessage(locale, err));
    } finally {
      setLoading(false);
    }
  }, [buildingId, canViewBlocks, canViewEntrances, canViewFloors, client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Хаторо нишон медиҳад ва такрорро аз хатоҳои дигар фарқ мекунад. */
  const fail = useCallback(
    (err: unknown) => {
      const duplicate = duplicateField(err);
      setError(
        duplicate === null
          ? apiMessage(locale, err)
          : duplicate
            ? `${t("error.duplicate")} (${duplicate})`
            : t("error.duplicate")
      );
      setDetails(fieldErrors(err));
    },
    [locale, t]
  );

  /** Ҳар амали тағйирдиҳанда: тоза кардани хато -> иҷро -> refetch. */
  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      setBusy(true);
      setError(null);
      setDetails([]);
      try {
        await action();
        await load();
        return true;
      } catch (err) {
        fail(err);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [fail, load]
  );

  if (loading) return <Loading />;

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.hierarchy")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/buildings/${buildingId}`, label: building?.name ?? buildingId },
        ]}
      />
      <ErrorBox message={error} details={details} onRetry={() => void load()} />

      {canViewBlocks && (
        <BlocksSection
          blocks={blocks}
          canManage={canManageBlocks}
          busy={busy}
          onCreate={(values) =>
            run(() =>
              client.createBlock({
                building: buildingId,
                name: values.name,
                code: values.code,
                description: values.description,
                sort_order: toInt(values.sort_order),
              })
            )
          }
          onUpdate={(block, values) =>
            run(() =>
              client.updateBlock(
                block.id,
                {
                  name: values.name,
                  code: values.code,
                  description: values.description,
                  sort_order: toInt(values.sort_order),
                },
                block.row_version
              )
            )
          }
          onDelete={(block) => run(() => client.deleteBlock(block.id))}
        />
      )}

      {canViewEntrances && (
        <EntrancesSection
          entrances={entrances}
          blocks={blocks}
          canManage={canManageEntrances}
          busy={busy}
          onCreate={(values) =>
            run(() =>
              client.createEntrance({
                building: buildingId,
                block: values.block || null,
                name: values.name,
                code: values.code,
                min_floor: toIntOrNull(values.min_floor),
                max_floor: toIntOrNull(values.max_floor),
                sort_order: toInt(values.sort_order),
              })
            )
          }
          onUpdate={(entrance, values) =>
            run(() =>
              client.updateEntrance(
                entrance.id,
                {
                  block: values.block || null,
                  name: values.name,
                  code: values.code,
                  min_floor: toIntOrNull(values.min_floor),
                  max_floor: toIntOrNull(values.max_floor),
                  sort_order: toInt(values.sort_order),
                },
                entrance.row_version
              )
            )
          }
          onDelete={(entrance) => run(() => client.deleteEntrance(entrance.id))}
        />
      )}

      {canViewFloors && (
        <FloorsSection
          floors={floors}
          blocks={blocks}
          entrances={entrances}
          canManage={canManageFloors}
          busy={busy}
          onCreate={(values) =>
            run(() =>
              client.createFloor({
                building: buildingId,
                block: values.block || null,
                entrance: values.entrance || null,
                number: toInt(values.number),
                label: values.label,
                floor_type: values.floor_type,
                sort_order: toInt(values.sort_order),
              })
            )
          }
          onUpdate={(floor, values) =>
            run(() =>
              client.updateFloor(
                floor.id,
                {
                  block: values.block || null,
                  entrance: values.entrance || null,
                  number: toInt(values.number),
                  label: values.label,
                  floor_type: values.floor_type,
                  sort_order: toInt(values.sort_order),
                },
                floor.row_version
              )
            )
          }
          onDelete={(floor) => run(() => client.deleteFloor(floor.id))}
        />
      )}

      {!canViewBlocks && !canViewEntrances && !canViewFloors && (
        <ErrorBox message={t("error.permission_denied")} />
      )}

      <p className="muted">
        {t("count.floors")}: {formatDecimal(locale, String(floors.length), 0)}
      </p>
    </div>
  );
}

// --- Блокҳо -----------------------------------------------------------------
interface BlockValues {
  name: string;
  code: string;
  description: string;
  sort_order: string;
}

const EMPTY_BLOCK: BlockValues = { name: "", code: "", description: "", sort_order: "0" };

function BlocksSection({
  blocks,
  canManage,
  busy,
  onCreate,
  onUpdate,
  onDelete,
}: {
  blocks: Block[];
  canManage: boolean;
  busy: boolean;
  onCreate: (values: BlockValues) => Promise<boolean>;
  onUpdate: (block: Block, values: BlockValues) => Promise<boolean>;
  onDelete: (block: Block) => Promise<boolean>;
}) {
  const { t, locale } = useT();
  const [values, setValues] = useState<BlockValues>(EMPTY_BLOCK);
  const [editingId, setEditingId] = useState<UUID | null>(null);

  const set = (patch: Partial<BlockValues>) => setValues((current) => ({ ...current, ...patch }));

  const startEdit = (block: Block) => {
    setEditingId(block.id);
    setValues({
      name: block.name,
      code: block.code,
      description: block.description,
      sort_order: String(block.sort_order),
    });
  };

  const cancel = () => {
    setEditingId(null);
    setValues(EMPTY_BLOCK);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const target = blocks.find((block) => block.id === editingId);
    const ok = editingId && target ? await onUpdate(target, values) : await onCreate(values);
    if (ok) cancel();
  };

  return (
    <section className="stack">
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("hierarchy.blocks")}</h2>
      {canManage && (
        <form className="row" onSubmit={submit}>
          <Cell label={`${t("field.name")} *`}>
            <input
              value={values.name}
              onChange={(event) => set({ name: event.target.value })}
              required
              style={{ maxWidth: 170 }}
            />
          </Cell>
          <Cell label={`${t("field.code")} *`}>
            <input
              value={values.code}
              onChange={(event) => set({ code: event.target.value })}
              required
              style={{ maxWidth: 120 }}
            />
          </Cell>
          <Cell label={t("field.description")}>
            <input
              value={values.description}
              onChange={(event) => set({ description: event.target.value })}
              style={{ maxWidth: 200 }}
            />
          </Cell>
          <Cell label={t("field.sortOrder")}>
            <input
              value={values.sort_order}
              inputMode="numeric"
              onChange={(event) => set({ sort_order: event.target.value })}
              style={{ maxWidth: 80 }}
            />
          </Cell>
          <button type="submit" disabled={busy}>
            {editingId ? t("common.save") : t("hierarchy.addBlock")}
          </button>
          {editingId && (
            <button type="button" onClick={cancel} disabled={busy}>
              {t("common.cancel")}
            </button>
          )}
        </form>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("field.name")}</th>
              <th>{t("field.code")}</th>
              <th>{t("field.description")}</th>
              <th>{t("field.sortOrder")}</th>
              {canManage && <th>{t("common.actions")}</th>}
            </tr>
          </thead>
          <tbody>
            {blocks.map((block) => (
              <tr key={block.id}>
                <td>{block.name}</td>
                <td>{block.code}</td>
                <td>{block.description || "—"}</td>
                <td>{formatDecimal(locale, String(block.sort_order), 0)}</td>
                {canManage && (
                  <td>
                    <div className="row" style={{ gap: 6 }}>
                      <button type="button" onClick={() => startEdit(block)} disabled={busy}>
                        {t("common.edit")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(t("dialog.confirmDelete"))) void onDelete(block);
                        }}
                      >
                        {t("common.delete")}
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {blocks.length === 0 && <TableEmpty colSpan={canManage ? 5 : 4} />}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// --- Даромадгоҳҳо -----------------------------------------------------------
interface EntranceValues {
  name: string;
  code: string;
  block: string;
  min_floor: string;
  max_floor: string;
  sort_order: string;
}

const EMPTY_ENTRANCE: EntranceValues = {
  name: "",
  code: "",
  block: "",
  min_floor: "",
  max_floor: "",
  sort_order: "0",
};

function EntrancesSection({
  entrances,
  blocks,
  canManage,
  busy,
  onCreate,
  onUpdate,
  onDelete,
}: {
  entrances: Entrance[];
  blocks: Block[];
  canManage: boolean;
  busy: boolean;
  onCreate: (values: EntranceValues) => Promise<boolean>;
  onUpdate: (entrance: Entrance, values: EntranceValues) => Promise<boolean>;
  onDelete: (entrance: Entrance) => Promise<boolean>;
}) {
  const { t, locale } = useT();
  const [values, setValues] = useState<EntranceValues>(EMPTY_ENTRANCE);
  const [editingId, setEditingId] = useState<UUID | null>(null);

  const set = (patch: Partial<EntranceValues>) =>
    setValues((current) => ({ ...current, ...patch }));

  const blockName = (id: UUID | null) =>
    id ? (blocks.find((block) => block.id === id)?.name ?? id) : "—";

  const startEdit = (entrance: Entrance) => {
    setEditingId(entrance.id);
    setValues({
      name: entrance.name,
      code: entrance.code,
      block: entrance.block ?? "",
      min_floor: entrance.min_floor === null ? "" : String(entrance.min_floor),
      max_floor: entrance.max_floor === null ? "" : String(entrance.max_floor),
      sort_order: String(entrance.sort_order),
    });
  };

  const cancel = () => {
    setEditingId(null);
    setValues(EMPTY_ENTRANCE);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const target = entrances.find((entrance) => entrance.id === editingId);
    const ok = editingId && target ? await onUpdate(target, values) : await onCreate(values);
    if (ok) cancel();
  };

  return (
    <section className="stack">
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("hierarchy.entrances")}</h2>
      {canManage && (
        <form className="row" onSubmit={submit}>
          <Cell label={`${t("field.name")} *`}>
            <input
              value={values.name}
              onChange={(event) => set({ name: event.target.value })}
              required
              style={{ maxWidth: 150 }}
            />
          </Cell>
          <Cell label={`${t("field.code")} *`}>
            <input
              value={values.code}
              onChange={(event) => set({ code: event.target.value })}
              required
              style={{ maxWidth: 110 }}
            />
          </Cell>
          <Cell label={t("field.block")}>
            <select
              value={values.block}
              onChange={(event) => set({ block: event.target.value })}
              style={{ maxWidth: 160 }}
            >
              <option value="">{t("hierarchy.noBlock")}</option>
              {blocks.map((block) => (
                <option key={block.id} value={block.id}>
                  {block.name}
                </option>
              ))}
            </select>
          </Cell>
          <Cell label={t("field.minFloor")}>
            <input
              value={values.min_floor}
              inputMode="numeric"
              onChange={(event) => set({ min_floor: event.target.value })}
              style={{ maxWidth: 80 }}
            />
          </Cell>
          <Cell label={t("field.maxFloor")}>
            <input
              value={values.max_floor}
              inputMode="numeric"
              onChange={(event) => set({ max_floor: event.target.value })}
              style={{ maxWidth: 80 }}
            />
          </Cell>
          <Cell label={t("field.sortOrder")}>
            <input
              value={values.sort_order}
              inputMode="numeric"
              onChange={(event) => set({ sort_order: event.target.value })}
              style={{ maxWidth: 80 }}
            />
          </Cell>
          <button type="submit" disabled={busy}>
            {editingId ? t("common.save") : t("hierarchy.addEntrance")}
          </button>
          {editingId && (
            <button type="button" onClick={cancel} disabled={busy}>
              {t("common.cancel")}
            </button>
          )}
        </form>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("field.name")}</th>
              <th>{t("field.code")}</th>
              <th>{t("field.block")}</th>
              <th>{t("field.minFloor")}</th>
              <th>{t("field.maxFloor")}</th>
              <th>{t("field.sortOrder")}</th>
              {canManage && <th>{t("common.actions")}</th>}
            </tr>
          </thead>
          <tbody>
            {entrances.map((entrance) => (
              <tr key={entrance.id}>
                <td>{entrance.name}</td>
                <td>{entrance.code}</td>
                <td>{blockName(entrance.block)}</td>
                <td>
                  {entrance.min_floor === null
                    ? "—"
                    : formatDecimal(locale, String(entrance.min_floor), 0)}
                </td>
                <td>
                  {entrance.max_floor === null
                    ? "—"
                    : formatDecimal(locale, String(entrance.max_floor), 0)}
                </td>
                <td>{formatDecimal(locale, String(entrance.sort_order), 0)}</td>
                {canManage && (
                  <td>
                    <div className="row" style={{ gap: 6 }}>
                      <button type="button" onClick={() => startEdit(entrance)} disabled={busy}>
                        {t("common.edit")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(t("dialog.confirmDelete"))) void onDelete(entrance);
                        }}
                      >
                        {t("common.delete")}
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {entrances.length === 0 && <TableEmpty colSpan={canManage ? 7 : 6} />}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// --- Ошёнаҳо ----------------------------------------------------------------
interface FloorValues {
  number: string;
  label: string;
  floor_type: string;
  block: string;
  entrance: string;
  sort_order: string;
}

const EMPTY_FLOOR: FloorValues = {
  number: "1",
  label: "",
  floor_type: "residential",
  block: "",
  entrance: "",
  sort_order: "0",
};

function FloorsSection({
  floors,
  blocks,
  entrances,
  canManage,
  busy,
  onCreate,
  onUpdate,
  onDelete,
}: {
  floors: Floor[];
  blocks: Block[];
  entrances: Entrance[];
  canManage: boolean;
  busy: boolean;
  onCreate: (values: FloorValues) => Promise<boolean>;
  onUpdate: (floor: Floor, values: FloorValues) => Promise<boolean>;
  onDelete: (floor: Floor) => Promise<boolean>;
}) {
  const { t, locale } = useT();
  const [values, setValues] = useState<FloorValues>(EMPTY_FLOOR);
  const [editingId, setEditingId] = useState<UUID | null>(null);

  const set = (patch: Partial<FloorValues>) => setValues((current) => ({ ...current, ...patch }));

  const blockName = (id: UUID | null) =>
    id ? (blocks.find((block) => block.id === id)?.name ?? id) : "—";
  const entranceName = (id: UUID | null) =>
    id ? (entrances.find((entrance) => entrance.id === id)?.name ?? id) : "—";

  const startEdit = (floor: Floor) => {
    setEditingId(floor.id);
    setValues({
      number: String(floor.number),
      label: floor.label,
      floor_type: floor.floor_type,
      block: floor.block ?? "",
      entrance: floor.entrance ?? "",
      sort_order: String(floor.sort_order),
    });
  };

  const cancel = () => {
    setEditingId(null);
    setValues(EMPTY_FLOOR);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const target = floors.find((floor) => floor.id === editingId);
    const ok = editingId && target ? await onUpdate(target, values) : await onCreate(values);
    if (ok) cancel();
  };

  return (
    <section className="stack">
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("hierarchy.floors")}</h2>
      {canManage && (
        <form className="row" onSubmit={submit}>
          <Cell label={`${t("field.number")} *`}>
            <input
              value={values.number}
              inputMode="numeric"
              onChange={(event) => set({ number: event.target.value })}
              required
              style={{ maxWidth: 80 }}
            />
          </Cell>
          <Cell label={t("field.label")}>
            <input
              value={values.label}
              onChange={(event) => set({ label: event.target.value })}
              style={{ maxWidth: 130 }}
            />
          </Cell>
          <Cell label={t("field.floorType")}>
            <select
              value={values.floor_type}
              onChange={(event) => set({ floor_type: event.target.value })}
              style={{ maxWidth: 160 }}
            >
              {FLOOR_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`floorType.${value}`)}
                </option>
              ))}
            </select>
          </Cell>
          <Cell label={t("field.block")}>
            <select
              value={values.block}
              onChange={(event) => set({ block: event.target.value })}
              style={{ maxWidth: 150 }}
            >
              <option value="">{t("hierarchy.noBlock")}</option>
              {blocks.map((block) => (
                <option key={block.id} value={block.id}>
                  {block.name}
                </option>
              ))}
            </select>
          </Cell>
          <Cell label={t("field.entrance")}>
            <select
              value={values.entrance}
              onChange={(event) => set({ entrance: event.target.value })}
              style={{ maxWidth: 150 }}
            >
              <option value="">{t("hierarchy.noEntrance")}</option>
              {entrances.map((entrance) => (
                <option key={entrance.id} value={entrance.id}>
                  {entrance.name}
                </option>
              ))}
            </select>
          </Cell>
          <Cell label={t("field.sortOrder")}>
            <input
              value={values.sort_order}
              inputMode="numeric"
              onChange={(event) => set({ sort_order: event.target.value })}
              style={{ maxWidth: 80 }}
            />
          </Cell>
          <button type="submit" disabled={busy}>
            {editingId ? t("common.save") : t("hierarchy.addFloor")}
          </button>
          {editingId && (
            <button type="button" onClick={cancel} disabled={busy}>
              {t("common.cancel")}
            </button>
          )}
        </form>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("field.number")}</th>
              <th>{t("field.label")}</th>
              <th>{t("field.floorType")}</th>
              <th>{t("field.block")}</th>
              <th>{t("field.entrance")}</th>
              <th>{t("field.sortOrder")}</th>
              {canManage && <th>{t("common.actions")}</th>}
            </tr>
          </thead>
          <tbody>
            {floors.map((floor) => (
              <tr key={floor.id}>
                <td>{formatDecimal(locale, String(floor.number), 0)}</td>
                <td>{floor.label || "—"}</td>
                <td>{t(`floorType.${floor.floor_type}`)}</td>
                <td>{blockName(floor.block)}</td>
                <td>{entranceName(floor.entrance)}</td>
                <td>{formatDecimal(locale, String(floor.sort_order), 0)}</td>
                {canManage && (
                  <td>
                    <div className="row" style={{ gap: 6 }}>
                      <button type="button" onClick={() => startEdit(floor)} disabled={busy}>
                        {t("common.edit")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(t("dialog.confirmDelete"))) void onDelete(floor);
                        }}
                      >
                        {t("common.delete")}
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {floors.length === 0 && <TableEmpty colSpan={canManage ? 7 : 6} />}
          </tbody>
        </table>
      </div>
    </section>
  );
}
