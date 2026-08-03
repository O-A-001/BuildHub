// Мантиқи дарахти WBS — тестҳои СОФ (бе DOM, бе mock).
//
// Ҳар кейс як қоидаи ВОҚЕИИ доменро месанҷад, на «функсия чизе бармегардонад».

import { describe, expect, it } from "vitest";
import {
  ancestorTrail,
  childrenByParent,
  descendantIds,
  expandableIds,
  filterWithAncestors,
  isArchivedNode,
  isFilterActive,
  moveToPosition,
  moveWithinSiblings,
  moveTargets,
  orderableSiblingIds,
  rejectMove,
  siblingIds,
  wbsRows,
} from "../tree";
import { node } from "./fixtures";

/**
 * Дарахти намунавӣ:
 *   1            (реша)
 *     1.1
 *       1.1.1
 *     1.2
 *   2            (реша)
 */
const TREE = [
  node({ id: "n1", code: "1", sort_order: 0, path: "1" }),
  node({ id: "n11", code: "1.1", parent: "n1", ancestor_ids: ["n1"], sort_order: 0, path: "1.1" }),
  node({
    id: "n111",
    code: "1.1.1",
    parent: "n11",
    ancestor_ids: ["n1", "n11"],
    sort_order: 0,
    path: "1.1.1",
  }),
  node({ id: "n12", code: "1.2", parent: "n1", ancestor_ids: ["n1"], sort_order: 1, path: "1.2" }),
  node({ id: "n2", code: "2", sort_order: 1, path: "2" }),
];

describe("childrenByParent", () => {
  it("решаҳоро бо калиди холӣ ҷамъ мекунад", () => {
    const map = childrenByParent(TREE);
    expect((map.get("") ?? []).map((item) => item.code)).toEqual(["1", "2"]);
    expect((map.get("n1") ?? []).map((item) => item.code)).toEqual(["1.1", "1.2"]);
  });

  it("фарзандонро бо `sort_order` мечинад, на бо тартиби омадан", () => {
    const shuffled = [
      node({ id: "n1", code: "1" }),
      node({ id: "b", code: "1.2", parent: "n1", sort_order: 5 }),
      node({ id: "a", code: "1.1", parent: "n1", sort_order: 1 }),
    ];
    expect((childrenByParent(shuffled).get("n1") ?? []).map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("ҳангоми баробарии `sort_order` ба код меафтад", () => {
    const same = [
      node({ id: "n1", code: "1" }),
      node({ id: "b", code: "1.9", parent: "n1", sort_order: 3 }),
      node({ id: "a", code: "1.1", parent: "n1", sort_order: 3 }),
    ];
    expect((childrenByParent(same).get("n1") ?? []).map((item) => item.id)).toEqual(["a", "b"]);
  });

  // *** ГИРЕҲИ ЯТИМ ***
  // Агар волид дар ҷавоб набошад (бойгонӣ шудааст ё филтр онро бурид), гиреҳ
  // бояд НАМОЁН монад — вагарна корбар фикр мекунад, ки он ҳазф шудааст.
  it("гиреҳи бе волиди маълумро ҳамчун реша нишон медиҳад", () => {
    const orphan = [node({ id: "x", code: "9.1", parent: "missing" })];
    expect((childrenByParent(orphan).get("") ?? []).map((item) => item.id)).toEqual(["x"]);
  });
});

describe("descendantIds ва ancestorTrail", () => {
  it("ҳамаи наслҳоро мегирад, бе худи гиреҳ", () => {
    expect([...descendantIds(TREE, "n1")].sort()).toEqual(["n11", "n111", "n12"]);
    expect(descendantIds(TREE, "n111").size).toBe(0);
  });

  it("занҷири волидонро аз `ancestor_ids` месозад ва худи гиреҳро дар охир мегузорад", () => {
    expect(ancestorTrail(TREE, "n111").map((item) => item.code)).toEqual(["1", "1.1", "1.1.1"]);
  });

  it("волиди номаълумро аз занҷир ҳазф мекунад", () => {
    const partial = [node({ id: "x", code: "9.1", ancestor_ids: ["gone"] })];
    expect(ancestorTrail(partial, "x").map((item) => item.id)).toEqual(["x"]);
  });
});

describe("filterWithAncestors", () => {
  it("волидони гиреҳи ёфташударо нигоҳ медорад", () => {
    const result = filterWithAncestors(TREE, { query: "1.1.1", status: "", nodeType: "" });
    expect([...result.matched]).toEqual(["n111"]);
    expect([...result.visible].sort()).toEqual(["n1", "n11", "n111"]);
  });

  it("волидро ҳамчун «ёфташуда» эълон намекунад", () => {
    const result = filterWithAncestors(TREE, { query: "1.1.1", status: "", nodeType: "" });
    expect(result.matched.has("n1")).toBe(false);
  });

  it("филтри ҳолат ва навъро якҷоя татбиқ мекунад", () => {
    const nodes = [
      node({ id: "a", code: "1", status: "draft", node_type: "phase" }),
      node({ id: "b", code: "2", status: "draft", node_type: "work_package" }),
    ];
    const result = filterWithAncestors(nodes, {
      query: "",
      status: "draft",
      nodeType: "phase",
    });
    expect([...result.matched]).toEqual(["a"]);
  });

  it("ҷустуҷӯро аз ҳарфи калон вобаста намекунад", () => {
    const nodes = [node({ id: "a", code: "1", name: "Фундамент" })];
    const result = filterWithAncestors(nodes, { query: "фундамент", status: "", nodeType: "" });
    expect(result.matched.has("a")).toBe(true);
  });
});

describe("isFilterActive", () => {
  it("матни танҳо аз фосила иборатро ҳамчун филтр НАМЕШУМОРАД", () => {
    expect(isFilterActive({ query: "   ", status: "", nodeType: "" })).toBe(false);
    expect(isFilterActive({ query: "1", status: "", nodeType: "" })).toBe(true);
    expect(isFilterActive({ query: "", status: "draft", nodeType: "" })).toBe(true);
  });
});

describe("wbsRows", () => {
  it("гиреҳҳои пӯшидаро кушода намекунад", () => {
    const rows = wbsRows(TREE, { expanded: new Set<string>(), filter: null });
    expect(rows.map((row) => row.node.code)).toEqual(["1", "2"]);
    expect(rows[0]?.hasChildren).toBe(true);
    expect(rows[0]?.expanded).toBe(false);
  });

  it("умқи НАМОИШ ва мавқеи ҳамволидро ҳисоб мекунад", () => {
    const rows = wbsRows(TREE, { expanded: new Set(["n1", "n11"]), filter: null });
    expect(rows.map((row) => `${row.depth}:${row.node.code}`)).toEqual([
      "0:1",
      "1:1.1",
      "2:1.1.1",
      "1:1.2",
      "0:2",
    ]);
    const child = rows.find((row) => row.node.id === "n12");
    expect(child?.indexInParent).toBe(1);
    expect(child?.siblingCount).toBe(2);
  });

  // *** ЧАРО ФИЛТР ДАРАХТРО МАҶБУРАН МЕКУШОЯД ***
  // Вагарна корбар филтрро мегузошт, ЯК сатри реша медид ва фикр мекард, ки
  // ҳеҷ чиз ёфт нашуд — дар ҳоле ки натиҷа дар дохили гиреҳи пӯшида буд.
  it("ҳангоми филтр ҳамаи гиреҳҳои намоёнро мекушояд", () => {
    const filter = filterWithAncestors(TREE, { query: "1.1.1", status: "", nodeType: "" });
    const rows = wbsRows(TREE, { expanded: new Set<string>(), filter });
    expect(rows.map((row) => row.node.code)).toEqual(["1", "1.1", "1.1.1"]);
  });

  it("шумораи ҳамволидонро аз рӯи сатрҳои НАМОЁН мегирад", () => {
    const filter = filterWithAncestors(TREE, { query: "1.1", status: "", nodeType: "" });
    const rows = wbsRows(TREE, { expanded: new Set<string>(), filter });
    // Танҳо «1.1» ва «1.1.1» мемонанд, пас «1.1» ягона фарзанди «1» аст.
    const only = rows.find((row) => row.node.id === "n11");
    expect(only?.siblingCount).toBe(1);
  });
});

describe("expandableIds", () => {
  it("танҳо гиреҳҳои фарзанддорро бармегардонад", () => {
    expect(expandableIds(TREE).sort()).toEqual(["n1", "n11"]);
  });
});

describe("siblingIds ва orderableSiblingIds", () => {
  it("`siblingIds` тартиби НАМОИШро медиҳад", () => {
    expect(siblingIds(TREE, "n1")).toEqual(["n11", "n12"]);
    expect(siblingIds(TREE, null)).toEqual(["n1", "n2"]);
  });

  // *** ФАРҚИ КАЛИДӢ БО BACKEND ***
  // `services_wbs.reorder` бо `filter(parent=…, archived_at=None)` муқоиса
  // мекунад: гиреҳи бойгонӣ ба рӯйхат НАБОЯД равад, вагарна 422 мебарояд.
  it("`orderableSiblingIds` гиреҳи бойгонишударо хориҷ мекунад", () => {
    const nodes = [
      node({ id: "a", code: "1.1", parent: "n1", sort_order: 0 }),
      node({ id: "b", code: "1.2", parent: "n1", sort_order: 1, archived_at: "2026-01-02T00:00:00Z" }),
      node({ id: "c", code: "1.3", parent: "n1", sort_order: 2, status: "archived" }),
      node({ id: "d", code: "1.4", parent: "n1", sort_order: 3 }),
    ];
    expect(orderableSiblingIds(nodes, "n1")).toEqual(["a", "d"]);
  });

  it("`orderableSiblingIds` гиреҳи ятимро ҳамчун реша НАМЕШУМОРАД", () => {
    const nodes = [node({ id: "x", code: "9.1", parent: "missing" })];
    expect(orderableSiblingIds(nodes, null)).toEqual([]);
    expect(siblingIds(nodes, null)).toEqual(["x"]);
  });

  it("`isArchivedNode` ҳарду аломати backend-ро мешиносад", () => {
    expect(isArchivedNode(node({ id: "a", code: "1" }))).toBe(false);
    expect(isArchivedNode(node({ id: "a", code: "1", status: "archived" }))).toBe(true);
    expect(isArchivedNode(node({ id: "a", code: "1", archived_at: "2026-01-01T00:00:00Z" }))).toBe(
      true
    );
  });
});

describe("moveWithinSiblings (алтернативаи клавиатурӣ ба drag-and-drop)", () => {
  const ids = ["a", "b", "c"];

  it("як зина боло мебарад", () => {
    expect(moveWithinSiblings(ids, "c", -1)).toEqual(["a", "c", "b"]);
  });

  it("як зина поён мебарад", () => {
    expect(moveWithinSiblings(ids, "a", 1)).toEqual(["b", "a", "c"]);
  });

  it("аз сарҳад берун намебарояд", () => {
    expect(moveWithinSiblings(ids, "a", -1)).toBeNull();
    expect(moveWithinSiblings(ids, "c", 1)).toBeNull();
  });

  it("барои ID-и номаълум `null` медиҳад", () => {
    expect(moveWithinSiblings(ids, "z", 1)).toBeNull();
  });

  it("массиви ВОРИДШУДАро тағйир намедиҳад", () => {
    const original = [...ids];
    moveWithinSiblings(ids, "a", 1);
    expect(ids).toEqual(original);
  });
});

describe("moveToPosition (натиҷаи drop)", () => {
  it("гиреҳро ба ҷои гиреҳи ҳадаф мегузорад", () => {
    expect(moveToPosition(["a", "b", "c"], "a", "c")).toEqual(["b", "c", "a"]);
    expect(moveToPosition(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
  });

  it("кашола ба ХУДАШ ва ID-и номаълумро рад мекунад", () => {
    expect(moveToPosition(["a", "b"], "a", "a")).toBeNull();
    expect(moveToPosition(["a", "b"], "z", "a")).toBeNull();
  });

  // ЯГОНА МАНБАЪ: муш ва клавиатура ҳарду ҳамон рӯйхатро месозанд.
  it("бо `moveWithinSiblings` натиҷаи ЯКХЕЛА медиҳад", () => {
    expect(moveToPosition(["a", "b", "c"], "b", "a")).toEqual(
      moveWithinSiblings(["a", "b", "c"], "b", -1)
    );
  });
});

describe("rejectMove", () => {
  it("кӯчонидан ба ХУДАШро рад мекунад", () => {
    expect(rejectMove(TREE, "n1", "n1")).toBe("self");
  });

  it("кӯчонидан ба ҲАМОН волидро рад мекунад", () => {
    expect(rejectMove(TREE, "n11", "n1")).toBe("same_parent");
    expect(rejectMove(TREE, "n1", null)).toBe("same_parent");
  });

  it("давраро мебинад: волид набояд насли худи гиреҳ бошад", () => {
    expect(rejectMove(TREE, "n1", "n111")).toBe("cycle");
  });

  it("гиреҳи номаълумро рад мекунад", () => {
    expect(rejectMove(TREE, "missing", null)).toBe("unknown_node");
    expect(rejectMove(TREE, "n11", "missing")).toBe("unknown_node");
  });

  it("кӯчонидани дурустро иҷозат медиҳад", () => {
    expect(rejectMove(TREE, "n111", "n2")).toBeNull();
    expect(rejectMove(TREE, "n11", null)).toBeNull();
  });
});

describe("moveTargets", () => {
  it("худи гиреҳ ва наслҳои онро аз рӯйхат хориҷ мекунад", () => {
    expect(moveTargets(TREE, "n1").map((item) => item.id)).toEqual(["n2"]);
  });

  it("рӯйхатро бо `path` мечинад, то дарахт хонда шавад", () => {
    expect(moveTargets(TREE, "n2").map((item) => item.path)).toEqual(["1", "1.1", "1.1.1", "1.2"]);
  });
});
