// Мантиқи СОФи дарахти WBS: сохтан, ҳамворкунӣ, филтр, тартиб ва санҷиши давра.
//
// Ин файл ҳеҷ React, ҳеҷ дархост ва ҳеҷ матн надорад — маҳз барои ҳамин ҳар
// қоида бе jsdom ва бе mock санҷида мешавад.
//
// *** САРЧАШМАИ ШАКЛ ***
// `WbsNode` айнан `serializers_wbs.WbsNodeSerializer` аст. Ду майдон барои
// дарахт калидианд ва ҳарду аз backend меоянд:
//   * `parent`       — `null` барои решаи лоиҳа;
//   * `ancestor_ids` — `SerializerMethodField`, занҷири пурраи волидон аз реша.
// `ancestor_ids` такрори `parent` НЕСТ: он ба саҳифа имкон медиҳад занҷирро БЕ
// пайдо кардани ҳар волид бисозад ва ҳатто он гоҳ кор кунад, ки волид дар
// ҷавоби ҷорӣ набошад (масалан волид бойгонӣ шудааст ва филтр онро бурид).

import type { WbsNode } from "@buildhub/types/src/construction";

/** Як сатри намоиш — гиреҳ + он чизе, ки танҳо аз ҶОЙ дар дарахт маълум аст. */
export interface WbsRow {
  node: WbsNode;
  /** Умқи НАМОИШ (аз решаҳои ҷавоб), на `node.depth`-и мутлақи backend. */
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
  /** Рақами сатр дар байни ҳамволидон — барои «боло/поён»-и клавиатурӣ. */
  indexInParent: number;
  siblingCount: number;
}

/**
 * Тартиби ҲАМВОЛИДОН.
 *
 * Backend бо `["path", "sort_order", "code"]` мефиристад, вале ҷавоб метавонад
 * аз чанд саҳифа ҷамъ шавад ё пас аз mutation дар ҷой иваз шавад. Тартиб ин ҷо
 * АЗ НАВ татбиқ мешавад, то намоиш аз тартиби омадан вобаста НАБОШАД.
 */
function compareSiblings(left: WbsNode, right: WbsNode): number {
  if (left.sort_order !== right.sort_order) return left.sort_order - right.sort_order;
  return left.code.localeCompare(right.code);
}

/** `id -> гиреҳ`. */
export function indexById(nodes: readonly WbsNode[]): Map<string, WbsNode> {
  return new Map(nodes.map((node) => [node.id, node]));
}

/**
 * `parentId -> фарзандони тартибдодашуда`.
 *
 * Калиди решаҳо сатри холӣ аст, на `null`: `Map` калиди `null`-ро қабул
 * мекунад, вале он гоҳ ҳар хонанда маҷбур мешуд типи калидро `string | null`
 * нависад ва як ҷо фаромӯш мекард.
 */
export const ROOT_KEY = "";

export function childrenByParent(nodes: readonly WbsNode[]): Map<string, WbsNode[]> {
  const byId = indexById(nodes);
  const map = new Map<string, WbsNode[]>();
  for (const node of nodes) {
    // Гиреҳе, ки волидаш дар ҷавоб НЕСТ (филтр ё бойгонӣ онро бурид), ҳамчун
    // реша нишон дода мешавад — вагарна он умуман нопадид мешуд ва корбар
    // фикр мекард, ки гиреҳ ҳазф шудааст.
    const parentId = node.parent !== null && byId.has(node.parent) ? node.parent : ROOT_KEY;
    const bucket = map.get(parentId);
    if (bucket === undefined) map.set(parentId, [node]);
    else bucket.push(node);
  }
  for (const bucket of map.values()) bucket.sort(compareSiblings);
  return map;
}

/** ID-и ҳамаи фарзандони бевоситаи як волид бо тартиби намоиш. */
export function siblingIds(nodes: readonly WbsNode[], parentId: string | null): string[] {
  const children = childrenByParent(nodes).get(parentId ?? ROOT_KEY) ?? [];
  return children.map((child) => child.id);
}

/** Оё гиреҳ бойгонӣ шудааст? Ду аломат — ҳарду аз backend. */
export function isArchivedNode(node: WbsNode): boolean {
  return node.archived_at !== null || node.status === "archived";
}

/**
 * ID-и фарзандоне, ки `wbs/reorder/` интизор аст.
 *
 * *** ЧАРО ИН ФУНКСИЯ АЗ `siblingIds` ФАРҚ МЕКУНАД ***
 * `services_wbs.reorder` рӯйхатро бо `filter(parent=parent, archived_at=None)`
 * муқоиса мекунад ва ҳар фарқият 422 медиҳад. Ду тафовут муҳиманд:
 *   * мутобиқати ВОЛИД бояд ДАҚИҚ бошад — `childrenByParent` гиреҳи ятимро
 *     (волидаш дар ҷавоб нест) ҳамчун реша нишон медиҳад, ки барои НАМОИШ
 *     дуруст, вале барои рӯйхати тартиб ХАТО аст;
 *   * гиреҳҳои бойгонӣ ба ҳисоб НАМЕРАВАНД, ҳатто вақте
 *     `include_archived=true` онҳоро дар экран нишон медиҳад.
 */
export function orderableSiblingIds(
  nodes: readonly WbsNode[],
  parentId: string | null
): string[] {
  return nodes
    .filter((node) => (node.parent ?? null) === parentId && !isArchivedNode(node))
    .slice()
    .sort(compareSiblings)
    .map((node) => node.id);
}

/** Ҳамаи наслҳои гиреҳ (бе худи он). */
export function descendantIds(nodes: readonly WbsNode[], nodeId: string): Set<string> {
  const children = childrenByParent(nodes);
  const result = new Set<string>();
  const queue = [nodeId];
  while (queue.length > 0) {
    const current = queue.pop();
    if (current === undefined) break;
    for (const child of children.get(current) ?? []) {
      if (result.has(child.id)) continue;
      result.add(child.id);
      queue.push(child.id);
    }
  }
  return result;
}

/**
 * Занҷири волидон аз реша то худи гиреҳ.
 *
 * `ancestor_ids`-и backend истифода мешавад, на гузариши маҳаллӣ: он ҳатто он
 * гоҳ дуруст аст, ки волид дар ҷавоби ҷорӣ набошад. Гиреҳи номаълум аз занҷир
 * ҲАЗФ мешавад — ҳалқаи холии breadcrumb беҳтар аз сатри «undefined» аст.
 */
export function ancestorTrail(nodes: readonly WbsNode[], nodeId: string): WbsNode[] {
  const byId = indexById(nodes);
  const node = byId.get(nodeId);
  if (node === undefined) return [];
  const trail: WbsNode[] = [];
  for (const ancestorId of node.ancestor_ids) {
    const ancestor = byId.get(ancestorId);
    if (ancestor !== undefined) trail.push(ancestor);
  }
  trail.push(node);
  return trail;
}

// --- филтр -------------------------------------------------------------------

/** Мувофиқати матнӣ — код ва ном, бе ҳисоби ҳарфи калон. */
export function matchesQuery(node: WbsNode, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (needle === "") return true;
  return (
    node.code.toLocaleLowerCase().includes(needle) ||
    node.name.toLocaleLowerCase().includes(needle)
  );
}

export interface WbsFilterSpec {
  query: string;
  /** `""` = ҳама. */
  status: string;
  /** `""` = ҳама. */
  nodeType: string;
}

export function matchesFilter(node: WbsNode, spec: WbsFilterSpec): boolean {
  if (spec.status !== "" && node.status !== spec.status) return false;
  if (spec.nodeType !== "" && node.node_type !== spec.nodeType) return false;
  return matchesQuery(node, spec.query);
}

/**
 * Гиреҳҳои мувофиқ + ҲАМАИ волидони онҳо.
 *
 * *** ЧАРО ВОЛИДОН НИГОҲ ДОШТА МЕШАВАНД ***
 * Дар дарахт «1.2.3»-и танҳо, бе «1» ва «1.2», сатри бесоҳиб аст: корбар
 * намебинад, ки кор ба кадом марҳила тааллуқ дорад. Волид ҳамчун КОНТЕКСТ
 * мемонад ва бо `matched: false` ишора мешавад, то намоиш ҳақиқатро нагӯяд, ки
 * гӯё он ҳам ба филтр мувофиқ аст.
 */
export interface WbsFilterResult {
  visible: Set<string>;
  matched: Set<string>;
}

export function filterWithAncestors(
  nodes: readonly WbsNode[],
  spec: WbsFilterSpec
): WbsFilterResult {
  const byId = indexById(nodes);
  const matched = new Set<string>();
  const visible = new Set<string>();

  for (const node of nodes) {
    if (!matchesFilter(node, spec)) continue;
    matched.add(node.id);
    visible.add(node.id);
    for (const ancestorId of node.ancestor_ids) {
      if (byId.has(ancestorId)) visible.add(ancestorId);
    }
  }
  return { visible, matched };
}

/** Оё ҳадди ақал як филтр гузошта шудааст? */
export function isFilterActive(spec: WbsFilterSpec): boolean {
  return spec.query.trim() !== "" || spec.status !== "" || spec.nodeType !== "";
}

// --- сатрҳои намоиш ----------------------------------------------------------

export interface WbsRowsOptions {
  /** ID-и гиреҳҳои КУШОДА. Гиреҳи набуда = пӯшида. */
  expanded: ReadonlySet<string>;
  /** Натиҷаи `filterWithAncestors`; `null` = бе филтр. */
  filter: WbsFilterResult | null;
  /**
   * Ҳангоми филтри фаъол ҳамаи гиреҳҳои намоён кушода нишон дода мешаванд.
   *
   * Вагарна корбар филтрро мегузошт ва ЯК сатри реша медид — «ҳеҷ чиз ёфт
   * нашуд» менамуд, гарчанде натиҷа дар дохили гиреҳи пӯшида буд.
   */
  expandAllWhenFiltered?: boolean;
}

/**
 * Дарахтро ба рӯйхати ҲАМВОРи сатрҳо табдил медиҳад.
 *
 * Ҳамворкунӣ қасдан аст: ҳам намуди `tree` ва ҳам намуди `table` ҳамон
 * рӯйхатро мегиранд, бинобар ин тартиб, филтр ва ҳисоби ҳамволидон дар ду ҷо
 * ТАКРОР намешаванд ва аз ҳам дур шуда наметавонанд.
 */
export function wbsRows(nodes: readonly WbsNode[], options: WbsRowsOptions): WbsRow[] {
  const { expanded, filter, expandAllWhenFiltered = true } = options;
  const children = childrenByParent(nodes);
  const rows: WbsRow[] = [];
  const forceOpen = filter !== null && expandAllWhenFiltered;

  const walk = (parentKey: string, depth: number): void => {
    const bucket = children.get(parentKey) ?? [];
    const shown = filter === null ? bucket : bucket.filter((node) => filter.visible.has(node.id));
    shown.forEach((node, index) => {
      const kids = children.get(node.id) ?? [];
      const visibleKids =
        filter === null ? kids : kids.filter((kid) => filter.visible.has(kid.id));
      const hasChildren = visibleKids.length > 0;
      const isExpanded = hasChildren && (forceOpen || expanded.has(node.id));
      rows.push({
        node,
        depth,
        hasChildren,
        expanded: isExpanded,
        indexInParent: index,
        siblingCount: shown.length,
      });
      if (isExpanded) walk(node.id, depth + 1);
    });
  };

  walk(ROOT_KEY, 0);
  return rows;
}

/** ID-и ҳамаи гиреҳҳое, ки фарзанд доранд — барои «Ҳамаро кушодан». */
export function expandableIds(nodes: readonly WbsNode[]): string[] {
  const children = childrenByParent(nodes);
  return nodes.filter((node) => (children.get(node.id) ?? []).length > 0).map((node) => node.id);
}

// --- тартиб (клавиатура ва drag-and-drop) ------------------------------------

/**
 * Гиреҳро дар байни ҳамволидон як зина боло/поён мебарад.
 *
 * *** ЧАРО ИН ФУНКСИЯ ЛОЗИМ АСТ (§28) ***
 * Тағйири тартиб бо муш (drag-and-drop) барои корбари клавиатура ва screen
 * reader ДАСТНОРАС аст. Ҳамон амал бо ду тугма («боло»/«поён») дастрас мешавад,
 * ва ҳарду роҳ ба ЯГОНА функсия меоянд — бинобар ин натиҷа наметавонад фарқ
 * кунад.
 *
 * Бармегардонад: рӯйхати НАВи ID-ҳо, ё `null`, агар ҳаракат имконнопазир бошад
 * (сатри аввал «боло», сатри охир «поён», ё ID дар рӯйхат нест).
 */
export function moveWithinSiblings(
  orderedIds: readonly string[],
  nodeId: string,
  delta: number
): string[] | null {
  const from = orderedIds.indexOf(nodeId);
  if (from === -1) return null;
  const to = from + delta;
  if (to < 0 || to >= orderedIds.length) return null;
  const next = [...orderedIds];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return null;
  next.splice(to, 0, moved);
  return next;
}

/**
 * Гиреҳро ба ҶОИ гиреҳи дигар мегузорад (натиҷаи drop).
 *
 * `targetId` худи гиреҳ бошад ё дар рӯйхат набошад — `null`.
 */
export function moveToPosition(
  orderedIds: readonly string[],
  nodeId: string,
  targetId: string
): string[] | null {
  if (nodeId === targetId) return null;
  const from = orderedIds.indexOf(nodeId);
  const to = orderedIds.indexOf(targetId);
  if (from === -1 || to === -1) return null;
  const next = [...orderedIds];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return null;
  next.splice(to, 0, moved);
  return next;
}

// --- кӯчонидан ба волиди дигар -----------------------------------------------

/** Сабаби радди кӯчонидан — маҳз ҳамон қоидаҳое, ки `services_wbs` дорад. */
export type WbsMoveRejection = "same_parent" | "self" | "cycle" | "unknown_node";

/**
 * Оё кӯчонидан МАЪНО дорад?
 *
 * *** ИН САНҶИШИ ПЕШАКӢ АСТ, НА ҚОИДА ***
 * Ҳақиқати ниҳоӣ дар `services_wbs.move_node` аст (умқ, давра, тааллуқи лоиҳа —
 * ҳамааш дар як транзаксия бо қулфи сатр). Ин ҷо танҳо се ҳолати ОШКОРО пеш аз
 * дархост бурида мешаванд, то корбар барои «гиреҳро ба худаш кӯчонидан» 422-и
 * сервериро интизор нашавад. Ҳар ҷавоби сервер ба ҳар ҳол коркард мешавад.
 */
export function rejectMove(
  nodes: readonly WbsNode[],
  nodeId: string,
  newParentId: string | null
): WbsMoveRejection | null {
  const byId = indexById(nodes);
  const node = byId.get(nodeId);
  if (node === undefined) return "unknown_node";
  if (newParentId === nodeId) return "self";
  if ((node.parent ?? null) === (newParentId ?? null)) return "same_parent";
  if (newParentId !== null) {
    if (!byId.has(newParentId)) return "unknown_node";
    if (descendantIds(nodes, nodeId).has(newParentId)) return "cycle";
  }
  return null;
}

/**
 * Вариантҳои волиди нав барои диалоги кӯчонидан.
 *
 * Худи гиреҳ ва наслҳои он хориҷ мешаванд — вагарна рӯйхат интихоберо пешниҳод
 * мекард, ки сервер ҳатман бо `wbs_cycle_detected` рад мекунад.
 */
export function moveTargets(nodes: readonly WbsNode[], nodeId: string): WbsNode[] {
  const forbidden = descendantIds(nodes, nodeId);
  forbidden.add(nodeId);
  return nodes
    .filter((node) => !forbidden.has(node.id))
    .slice()
    .sort((left, right) => left.path.localeCompare(right.path));
}
