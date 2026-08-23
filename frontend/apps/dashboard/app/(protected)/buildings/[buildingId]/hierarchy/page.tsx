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
import type { CSSProperties, ReactNode } from "react";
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
import {
  Badge,
  Button,
  Card,
  IconAdd,
  IconCheck,
  IconDelete,
  IconEdit,
  bhColors,
  bhRadius,
} from "@buildhub/ui";
import { useCoreSharedStyles, useInventoryStyles } from "../../../../components/coreStyles";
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

const LABEL: CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: bhColors.textStrong,
  lineHeight: "18px",
  marginBottom: 6,
};

/** Тамға + назорат дар шабакаи формаи сатрӣ. */
function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ display: "block", minWidth: 0 }}>
      <span style={LABEL}>{label}</span>
      {children}
    </label>
  );
}

/** Формаи сатрӣ (илова/таҳрир) — панели хира дар болои ҷадвал. */
function InlineForm({
  onSubmit,
  children,
  footer,
}: {
  onSubmit: (event: React.FormEvent) => void;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <form
      className="stack"
      onSubmit={onSubmit}
      style={{
        gap: 12,
        padding: 14,
        border: `1px solid ${bhColors.border}`,
        borderRadius: bhRadius.lg,
        background: bhColors.surfaceMuted,
      }}
    >
      <div className="bhinv-form-grid">{children}</div>
      <div className="row" style={{ gap: 8 }}>
        {footer}
      </div>
    </form>
  );
}

/** Тугмаҳои «таҳрир/ҳазф»-и сатри ҷадвал. */
function RowActions({
  busy,
  onEdit,
  onDelete,
  editLabel,
  deleteLabel,
}: {
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  editLabel: string;
  deleteLabel: string;
}) {
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      <Button variant="secondary" size="sm" icon={<IconEdit size={14} />} onClick={onEdit} disabled={busy}>
        {editLabel}
      </Button>
      <Button variant="ghost" size="sm" icon={<IconDelete size={14} />} onClick={onDelete} disabled={busy}>
        {deleteLabel}
      </Button>
    </div>
  );
}

function CellLabel({ label }: { label: string }) {
  return (
    <span className="bhcore-cell-label" aria-hidden="true">
      {label}
    </span>
  );
}

export default function BuildingHierarchyPage() {
  const params = useParams<{ buildingId: string }>();
  const buildingId = params.buildingId;
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();
  useCoreSharedStyles();
  useInventoryStyles();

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

  if (loading) return <Loading rows={5} />;

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.hierarchy")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/buildings/${buildingId}`, label: building?.name ?? buildingId },
        ]}
        meta={
          <>
            <span>
              {t("count.blocks")}: {formatDecimal(locale, String(blocks.length), 0)}
            </span>
            <span>
              {t("count.entrances")}: {formatDecimal(locale, String(entrances.length), 0)}
            </span>
            <span>
              {t("count.floors")}: {formatDecimal(locale, String(floors.length), 0)}
            </span>
          </>
        }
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
    <Card
      title={t("hierarchy.blocks")}
      actions={<Badge tone="neutral">{formatDecimal(locale, String(blocks.length), 0)}</Badge>}
    >
      <div className="stack">
        {canManage && (
          <InlineForm
            onSubmit={submit}
            footer={
              <>
                <Button
                  type="submit"
                  variant="primary"
                  icon={editingId ? <IconCheck size={16} /> : <IconAdd size={16} />}
                  disabled={busy}
                >
                  {editingId ? t("common.save") : t("hierarchy.addBlock")}
                </Button>
                {editingId && (
                  <Button type="button" variant="secondary" onClick={cancel} disabled={busy}>
                    {t("common.cancel")}
                  </Button>
                )}
              </>
            }
          >
            <Cell label={`${t("field.name")} *`}>
              <input
                value={values.name}
                onChange={(event) => set({ name: event.target.value })}
                required
              />
            </Cell>
            <Cell label={`${t("field.code")} *`}>
              <input
                value={values.code}
                onChange={(event) => set({ code: event.target.value })}
                required
              />
            </Cell>
            <Cell label={t("field.description")}>
              <input
                value={values.description}
                onChange={(event) => set({ description: event.target.value })}
              />
            </Cell>
            <Cell label={t("field.sortOrder")}>
              <input
                value={values.sort_order}
                inputMode="numeric"
                onChange={(event) => set({ sort_order: event.target.value })}
              />
            </Cell>
          </InlineForm>
        )}
        <div className="bhcore-table-wrap">
          <table className="bhcore-table">
            <thead>
              <tr>
                <th>{t("field.name")}</th>
                <th>{t("field.code")}</th>
                <th>{t("field.description")}</th>
                <th data-numeric="1">{t("field.sortOrder")}</th>
                {canManage && <th>{t("common.actions")}</th>}
              </tr>
            </thead>
            <tbody>
              {blocks.map((block) => (
                <tr key={block.id} data-selected={editingId === block.id ? "true" : undefined}>
                  <td style={{ fontWeight: 500 }}>
                    <CellLabel label={t("field.name")} />
                    {block.name}
                  </td>
                  <td>
                    <CellLabel label={t("field.code")} />
                    <code>{block.code}</code>
                  </td>
                  <td>
                    <CellLabel label={t("field.description")} />
                    {block.description || "—"}
                  </td>
                  <td data-numeric="1">
                    <CellLabel label={t("field.sortOrder")} />
                    {formatDecimal(locale, String(block.sort_order), 0)}
                  </td>
                  {canManage && (
                    <td>
                      <CellLabel label={t("common.actions")} />
                      <RowActions
                        busy={busy}
                        editLabel={t("common.edit")}
                        deleteLabel={t("common.delete")}
                        onEdit={() => startEdit(block)}
                        onDelete={() => {
                          if (window.confirm(t("dialog.confirmDelete"))) void onDelete(block);
                        }}
                      />
                    </td>
                  )}
                </tr>
              ))}
              {blocks.length === 0 && <TableEmpty colSpan={canManage ? 5 : 4} />}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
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
    <Card
      title={t("hierarchy.entrances")}
      actions={<Badge tone="neutral">{formatDecimal(locale, String(entrances.length), 0)}</Badge>}
    >
      <div className="stack">
        {canManage && (
          <InlineForm
            onSubmit={submit}
            footer={
              <>
                <Button
                  type="submit"
                  variant="primary"
                  icon={editingId ? <IconCheck size={16} /> : <IconAdd size={16} />}
                  disabled={busy}
                >
                  {editingId ? t("common.save") : t("hierarchy.addEntrance")}
                </Button>
                {editingId && (
                  <Button type="button" variant="secondary" onClick={cancel} disabled={busy}>
                    {t("common.cancel")}
                  </Button>
                )}
              </>
            }
          >
            <Cell label={`${t("field.name")} *`}>
              <input
                value={values.name}
                onChange={(event) => set({ name: event.target.value })}
                required
              />
            </Cell>
            <Cell label={`${t("field.code")} *`}>
              <input
                value={values.code}
                onChange={(event) => set({ code: event.target.value })}
                required
              />
            </Cell>
            <Cell label={t("field.block")}>
              <select value={values.block} onChange={(event) => set({ block: event.target.value })}>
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
              />
            </Cell>
            <Cell label={t("field.maxFloor")}>
              <input
                value={values.max_floor}
                inputMode="numeric"
                onChange={(event) => set({ max_floor: event.target.value })}
              />
            </Cell>
            <Cell label={t("field.sortOrder")}>
              <input
                value={values.sort_order}
                inputMode="numeric"
                onChange={(event) => set({ sort_order: event.target.value })}
              />
            </Cell>
          </InlineForm>
        )}
        <div className="bhcore-table-wrap">
          <table className="bhcore-table">
            <thead>
              <tr>
                <th>{t("field.name")}</th>
                <th>{t("field.code")}</th>
                <th>{t("field.block")}</th>
                <th data-numeric="1">{t("field.minFloor")}</th>
                <th data-numeric="1">{t("field.maxFloor")}</th>
                <th data-numeric="1">{t("field.sortOrder")}</th>
                {canManage && <th>{t("common.actions")}</th>}
              </tr>
            </thead>
            <tbody>
              {entrances.map((entrance) => (
                <tr
                  key={entrance.id}
                  data-selected={editingId === entrance.id ? "true" : undefined}
                >
                  <td style={{ fontWeight: 500 }}>
                    <CellLabel label={t("field.name")} />
                    {entrance.name}
                  </td>
                  <td>
                    <CellLabel label={t("field.code")} />
                    <code>{entrance.code}</code>
                  </td>
                  <td>
                    <CellLabel label={t("field.block")} />
                    {blockName(entrance.block)}
                  </td>
                  <td data-numeric="1">
                    <CellLabel label={t("field.minFloor")} />
                    {entrance.min_floor === null
                      ? "—"
                      : formatDecimal(locale, String(entrance.min_floor), 0)}
                  </td>
                  <td data-numeric="1">
                    <CellLabel label={t("field.maxFloor")} />
                    {entrance.max_floor === null
                      ? "—"
                      : formatDecimal(locale, String(entrance.max_floor), 0)}
                  </td>
                  <td data-numeric="1">
                    <CellLabel label={t("field.sortOrder")} />
                    {formatDecimal(locale, String(entrance.sort_order), 0)}
                  </td>
                  {canManage && (
                    <td>
                      <CellLabel label={t("common.actions")} />
                      <RowActions
                        busy={busy}
                        editLabel={t("common.edit")}
                        deleteLabel={t("common.delete")}
                        onEdit={() => startEdit(entrance)}
                        onDelete={() => {
                          if (window.confirm(t("dialog.confirmDelete"))) void onDelete(entrance);
                        }}
                      />
                    </td>
                  )}
                </tr>
              ))}
              {entrances.length === 0 && <TableEmpty colSpan={canManage ? 7 : 6} />}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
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
    <Card
      title={t("hierarchy.floors")}
      actions={<Badge tone="neutral">{formatDecimal(locale, String(floors.length), 0)}</Badge>}
    >
      <div className="stack">
        {canManage && (
          <InlineForm
            onSubmit={submit}
            footer={
              <>
                <Button
                  type="submit"
                  variant="primary"
                  icon={editingId ? <IconCheck size={16} /> : <IconAdd size={16} />}
                  disabled={busy}
                >
                  {editingId ? t("common.save") : t("hierarchy.addFloor")}
                </Button>
                {editingId && (
                  <Button type="button" variant="secondary" onClick={cancel} disabled={busy}>
                    {t("common.cancel")}
                  </Button>
                )}
              </>
            }
          >
            <Cell label={`${t("field.number")} *`}>
              <input
                value={values.number}
                inputMode="numeric"
                onChange={(event) => set({ number: event.target.value })}
                required
              />
            </Cell>
            <Cell label={t("field.label")}>
              <input value={values.label} onChange={(event) => set({ label: event.target.value })} />
            </Cell>
            <Cell label={t("field.floorType")}>
              <select
                value={values.floor_type}
                onChange={(event) => set({ floor_type: event.target.value })}
              >
                {FLOOR_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {t(`floorType.${value}`)}
                  </option>
                ))}
              </select>
            </Cell>
            <Cell label={t("field.block")}>
              <select value={values.block} onChange={(event) => set({ block: event.target.value })}>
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
              />
            </Cell>
          </InlineForm>
        )}
        <div className="bhcore-table-wrap">
          <table className="bhcore-table">
            <thead>
              <tr>
                <th data-numeric="1">{t("field.number")}</th>
                <th>{t("field.label")}</th>
                <th>{t("field.floorType")}</th>
                <th>{t("field.block")}</th>
                <th>{t("field.entrance")}</th>
                <th data-numeric="1">{t("field.sortOrder")}</th>
                {canManage && <th>{t("common.actions")}</th>}
              </tr>
            </thead>
            <tbody>
              {floors.map((floor) => (
                <tr key={floor.id} data-selected={editingId === floor.id ? "true" : undefined}>
                  <td data-numeric="1" style={{ fontWeight: 600 }}>
                    <CellLabel label={t("field.number")} />
                    {formatDecimal(locale, String(floor.number), 0)}
                  </td>
                  <td>
                    <CellLabel label={t("field.label")} />
                    {floor.label || "—"}
                  </td>
                  <td>
                    <CellLabel label={t("field.floorType")} />
                    {t(`floorType.${floor.floor_type}`)}
                  </td>
                  <td>
                    <CellLabel label={t("field.block")} />
                    {blockName(floor.block)}
                  </td>
                  <td>
                    <CellLabel label={t("field.entrance")} />
                    {entranceName(floor.entrance)}
                  </td>
                  <td data-numeric="1">
                    <CellLabel label={t("field.sortOrder")} />
                    {formatDecimal(locale, String(floor.sort_order), 0)}
                  </td>
                  {canManage && (
                    <td>
                      <CellLabel label={t("common.actions")} />
                      <RowActions
                        busy={busy}
                        editLabel={t("common.edit")}
                        deleteLabel={t("common.delete")}
                        onEdit={() => startEdit(floor)}
                        onDelete={() => {
                          if (window.confirm(t("dialog.confirmDelete"))) void onDelete(floor);
                        }}
                      />
                    </td>
                  )}
                </tr>
              ))}
              {floors.length === 0 && <TableEmpty colSpan={canManage ? 7 : 6} />}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
