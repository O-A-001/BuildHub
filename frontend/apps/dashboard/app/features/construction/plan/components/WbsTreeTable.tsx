"use client";

// Дарахти WBS: ДУ намуд (tree ва table) аз ЯГОНА рӯйхати сатрҳо.
//
// *** ЧАРО ДУ НАМУД ВА ЧАРО ЯК МАНБАЪ (§28) ***
// Намуди дарахт сохторро мефаҳмонад, вале муқоисаи «кадом кор вазни калонтар
// дорад» дар он қариб имконнопазир аст — барои ин ҷадвали ҳамвор лозим аст.
// Ҳарду намуд ҳамон `WbsRow[]`-ро мегиранд (`../tree.ts`), бинобар ин филтр,
// тартиб ва ҳисоби ҳамволидон ду ҷо ТАКРОР намешаванд ва аз ҳам дур шуда
// наметавонанд.
//
// *** DRAG-AND-DROP ҲАМЕША ҶУФТИ КЛАВИАТУРӢ ДОРАД (§28) ***
// Кашола кардан бо муш барои корбари клавиатура ва screen reader дастнорас аст.
// Ҳар сатр ду тугмаи «боло»/«поён» дорад ва ҳарду роҳ ба ЯГОНА функсияи
// `moveWithinSiblings` ва ба ҳамон дархости `wbs/reorder/` мераванд — натиҷа
// наметавонад фарқ кунад.
//
// *** ЧАРО `role="treegrid"` ***
// Ҷадвали оддӣ ба screen reader намегӯяд, ки сатр фарзанди сатри дигар аст:
// корбар рӯйхати ҳамворро мешунавад ва иерархияро гум мекунад. `treegrid` бо
// `aria-level`/`aria-expanded`/`aria-posinset`/`aria-setsize` ҳамон сохторро
// эълон мекунад. Дар намуди `table` ин нақшҳо ГУЗОШТА НАМЕШАВАНД — он ҷо
// ҷадвали ҳамвор ҳақиқат аст ва `aria-level`-и бардурӯғ гумроҳ мекард.

import { useState } from "react";
import type { CSSProperties, DragEvent } from "react";
import type { WbsNode } from "@buildhub/types/src/construction";
import { IconChevronDown, IconChevronRight, IconDown, IconUp } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  ConstructionEmptyState,
  ConstructionStatusBadge,
  useConstructionSharedStyles,
} from "../../shared";
import type { WbsRow } from "../tree";

export type WbsViewMode = "tree" | "table";

export interface WbsTreeTableProps {
  rows: readonly WbsRow[];
  view: WbsViewMode;
  /** ID-и гиреҳи интихобшуда (сатр бо `aria-selected` ишора мешавад). */
  selectedId: string | null;
  onSelect: (node: WbsNode) => void;
  onToggle: (nodeId: string) => void;
  /** `null` = ягон филтр гузошта нашуд (барои матни ҳолати холӣ). */
  filtered: boolean;
  canPlan: boolean;
  canArchive: boolean;
  /** Ҳангоми mutation-и парвозкунанда ҳамаи тугмаҳо хомӯш мешаванд. */
  busy: boolean;
  onAddChild: (parent: WbsNode) => void;
  onEdit: (node: WbsNode) => void;
  onMove: (node: WbsNode) => void;
  onChangeStatus: (node: WbsNode) => void;
  onArchive: (node: WbsNode) => void;
  /** Тартиби нави ҳамволидон; волид `null` = решаи лоиҳа. */
  onReorder: (parentId: string | null, movedId: string, delta: number) => void;
  /** Кӯчонидани сатр ба ҶОИ сатри дигар (натиҷаи drop). */
  onDropReorder: (parentId: string | null, movedId: string, targetId: string) => void;
  style?: CSSProperties;
}

/** Ҳамон сатри `data-label`, ки CSS-и мобилӣ ҳамчун сарлавҳаи ҳуҷайра мебарорад. */
function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <td>
      <span className="bhc-cell-label">{label}</span>
      <span style={{ minWidth: 0 }}>{children}</span>
    </td>
  );
}

export function WbsTreeTable({
  rows,
  view,
  selectedId,
  onSelect,
  onToggle,
  filtered,
  canPlan,
  canArchive,
  busy,
  onAddChild,
  onEdit,
  onMove,
  onChangeStatus,
  onArchive,
  onReorder,
  onDropReorder,
  style,
}: WbsTreeTableProps) {
  const { t } = useLocale();
  useConstructionSharedStyles();

  // ID-и сатре, ки ҳозир кашола шуда истодааст. Танҳо барои НИШОНАи визуалӣ —
  // ҳамаи қарорҳо дар `handleDrop` қабул мешаванд.
  const [dragId, setDragId] = useState<string | null>(null);

  if (rows.length === 0) {
    return (
      <ConstructionEmptyState
        variant={filtered ? "noResults" : "empty"}
        title={filtered ? undefined : t("construction.wbs.emptyTitle")}
        hint={filtered ? undefined : t("construction.wbs.emptyHint")}
      />
    );
  }

  const isTree = view === "tree";

  const handleDragStart = (event: DragEvent<HTMLTableRowElement>, row: WbsRow): void => {
    if (!canPlan || busy) return;
    setDragId(row.node.id);
    // `text/plain` ҳатмист: бе он Firefox умуман `drop` намедиҳад.
    event.dataTransfer.setData("text/plain", row.node.id);
    event.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (event: DragEvent<HTMLTableRowElement>, row: WbsRow): void => {
    if (dragId === null || dragId === row.node.id) return;
    // Кашола ТАНҲО дар дохили ҳамон волид: кӯчонидан ба волиди дигар амали
    // ДИГАР аст (`move/`, бо санҷиши давра ва умқ) ва онро тасодуфан бо
    // «тартиб» омехтан хатарнок аст.
    const source = rows.find((candidate) => candidate.node.id === dragId);
    if (source === undefined) return;
    if ((source.node.parent ?? null) !== (row.node.parent ?? null)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (event: DragEvent<HTMLTableRowElement>, row: WbsRow): void => {
    event.preventDefault();
    const moved = event.dataTransfer.getData("text/plain") || dragId;
    setDragId(null);
    if (!moved || moved === row.node.id) return;
    onDropReorder(row.node.parent ?? null, moved, row.node.id);
  };

  return (
    <div className="bhc-table-wrap" style={style}>
      <table
        className="bhc-table"
        {...(isTree ? { role: "treegrid" as const } : {})}
        aria-label={isTree ? t("construction.wbs.treeTitle") : t("construction.wbs.title")}
      >
        <thead>
          <tr>
            <th scope="col">
              {t("construction.wbs.field.code")}
            </th>
            <th scope="col">
              {t("construction.wbs.field.name")}
            </th>
            <th scope="col">
              {t("construction.wbs.field.nodeType")}
            </th>
            <th scope="col">
              {t("construction.wbs.field.status")}
            </th>
            <th scope="col">
              {t("construction.wbs.field.responsibleUser")}
            </th>
            <th scope="col">
              {t("construction.wbs.field.weight")}
            </th>
            {isTree ? null : (
              <th scope="col">
                {t("construction.wbs.field.path")}
              </th>
            )}
            <th scope="col">
              {t("construction.common.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const { node } = row;
            const archived = node.archived_at !== null || node.status === "archived";
            const selected = node.id === selectedId;
            return (
              <tr
                key={node.id}
                data-node-id={node.id}
                data-depth={row.depth}
                data-archived={archived ? "true" : "false"}
                aria-selected={selected}
                {...(isTree
                  ? {
                      "aria-level": row.depth + 1,
                      "aria-posinset": row.indexInParent + 1,
                      "aria-setsize": row.siblingCount,
                      ...(row.hasChildren ? { "aria-expanded": row.expanded } : {}),
                    }
                  : {})}
                draggable={isTree && canPlan && !busy}
                onDragStart={(event) => handleDragStart(event, row)}
                onDragOver={(event) => handleDragOver(event, row)}
                onDrop={(event) => handleDrop(event, row)}
                onDragEnd={() => setDragId(null)}
                // Заминаи интихобшуда аз `moduleCss` (`tr[aria-selected="true"]`).
                style={{ opacity: archived ? 0.6 : 1 }}
              >
                <Cell label={t("construction.wbs.field.code")}>
                  <span
                    className="row"
                    style={{
                      gap: 6,
                      // Танҳо дар намуди дарахт: дар ҷадвали ҳамвор фосилаи чап
                      // дурӯғ мебуд, зеро он ҷо сатрҳо иерархия надоранд.
                      paddingLeft: isTree ? row.depth * 16 : 0,
                      alignItems: "center",
                    }}
                  >
                    {isTree && row.hasChildren ? (
                      <button
                        type="button"
                        className="bh-btn"
                        data-variant="ghost"
                        data-size="sm"
                        data-icon-only="true"
                        onClick={() => onToggle(node.id)}
                        aria-expanded={row.expanded}
                        aria-label={
                          row.expanded
                            ? t("construction.wbs.action.collapseAll")
                            : t("construction.wbs.action.expandAll")
                        }
                      >
                        {row.expanded ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
                      </button>
                    ) : isTree ? (
                      <span aria-hidden="true" style={{ display: "inline-block", width: 28 }} />
                    ) : null}
                    <button
                      type="button"
                      className="bhc-link-btn"
                      onClick={() => onSelect(node)}
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {node.code}
                    </button>
                  </span>
                </Cell>

                <Cell label={t("construction.wbs.field.name")}>{node.name}</Cell>

                <Cell label={t("construction.wbs.field.nodeType")}>
                  <ConstructionStatusBadge
                    code={node.node_type}
                    namespace="construction.nodeType"
                    tone="neutral"
                    withDot={false}
                  />
                </Cell>

                <Cell label={t("construction.wbs.field.status")}>
                  <ConstructionStatusBadge code={node.status} namespace="construction.wbsStatus" />
                </Cell>

                <Cell label={t("construction.wbs.field.responsibleUser")}>
                  {node.responsible_user_name === ""
                    ? t("construction.common.notSet")
                    : node.responsible_user_name}
                </Cell>

                <Cell label={t("construction.wbs.field.weight")}>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{node.weight}</span>
                </Cell>

                {isTree ? null : <Cell label={t("construction.wbs.field.path")}>{node.path}</Cell>}

                <td>
                  <span className="bhc-cell-label">{t("construction.common.actions")}</span>
                  <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                    {canPlan ? (
                      <>
                        <button
                          type="button"
                          className="bh-btn"
                          data-variant="secondary"
                          data-size="sm"
                          data-icon-only="true"
                          disabled={busy || row.indexInParent === 0}
                          onClick={() => onReorder(node.parent ?? null, node.id, -1)}
                          aria-label={`${t("construction.wbs.action.moveUp")}: ${node.code}`}
                        >
                          <IconUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="bh-btn"
                          data-variant="secondary"
                          data-size="sm"
                          data-icon-only="true"
                          disabled={busy || row.indexInParent >= row.siblingCount - 1}
                          onClick={() => onReorder(node.parent ?? null, node.id, 1)}
                          aria-label={`${t("construction.wbs.action.moveDown")}: ${node.code}`}
                        >
                          <IconDown size={14} />
                        </button>
                        <button
                          type="button"
                          className="bh-btn"
                          data-variant="secondary"
                          data-size="sm"
                          disabled={busy}
                          onClick={() => onAddChild(node)}
                        >
                          {t("construction.wbs.action.addChild")}
                        </button>
                        <button
                          type="button"
                          className="bh-btn"
                          data-variant="secondary"
                          data-size="sm"
                          disabled={busy}
                          onClick={() => onEdit(node)}
                        >
                          {t("construction.common.edit")}
                        </button>
                        <button
                          type="button"
                          className="bh-btn"
                          data-variant="secondary"
                          data-size="sm"
                          disabled={busy}
                          onClick={() => onMove(node)}
                        >
                          {t("construction.wbs.action.move")}
                        </button>
                        <button
                          type="button"
                          className="bh-btn"
                          data-variant="secondary"
                          data-size="sm"
                          disabled={busy}
                          onClick={() => onChangeStatus(node)}
                        >
                          {t("construction.wbs.action.changeStatus")}
                        </button>
                      </>
                    ) : null}
                    {canArchive && !archived ? (
                      <button
                        type="button"
                        className="bh-btn"
                        data-variant="ghost"
                        data-size="sm"
                        disabled={busy}
                        onClick={() => onArchive(node)}
                      >
                        {t("construction.common.archive")}
                      </button>
                    ) : null}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default WbsTreeTable;
