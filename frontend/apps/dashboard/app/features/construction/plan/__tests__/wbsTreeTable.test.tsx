// Компоненти дарахти WBS: ду намуд, ARIA-и иерархия ва алтернативаи клавиатурӣ.
//
// ФАРЗИЯҲОИ АСОСӢ (§28):
//   * намуди дарахт иерархияро ЭЪЛОН мекунад (`treegrid` + `aria-level`);
//   * намуди ҷадвал иерархияи БАРДУРӮҒ эълон НАМЕКУНАД;
//   * ҳар амали drag-and-drop ҷуфти КЛАВИАТУРӢ дорад ва ҳарду як натиҷа
//     медиҳанд;
//   * тугмаи амал бе иҷозат УМУМАН render намешавад (на танҳо `disabled`).

import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { WbsTreeTable } from "../components/WbsTreeTable";
import { wbsRows } from "../tree";
import { node } from "./fixtures";

const t = (key: string): string => translate("tg", key);

// Ном ва код ҚАСДАН фарқ мекунанд: агар ном такрори код мебуд, тести сутуни
// `path` ду мувофиқат меёфт ва ба ҷои камбудӣ хатои худи тестро нишон медод.
const TREE = [
  node({ id: "n1", code: "1", name: "Марҳилаи сифрӣ", sort_order: 0, path: "1" }),
  node({
    id: "n11",
    code: "1.1",
    name: "Кофтани пой",
    parent: "n1",
    ancestor_ids: ["n1"],
    sort_order: 0,
    path: "1.1",
  }),
  node({
    id: "n12",
    code: "1.2",
    name: "Фундамент",
    parent: "n1",
    ancestor_ids: ["n1"],
    sort_order: 1,
    path: "1.2",
  }),
];

function renderTree(overrides: Partial<React.ComponentProps<typeof WbsTreeTable>> = {}) {
  const props: React.ComponentProps<typeof WbsTreeTable> = {
    rows: wbsRows(TREE, { expanded: new Set(["n1"]), filter: null }),
    view: "tree",
    selectedId: null,
    onSelect: vi.fn(),
    onToggle: vi.fn(),
    filtered: false,
    canPlan: true,
    canArchive: true,
    busy: false,
    onAddChild: vi.fn(),
    onEdit: vi.fn(),
    onMove: vi.fn(),
    onChangeStatus: vi.fn(),
    onArchive: vi.fn(),
    onReorder: vi.fn(),
    onDropReorder: vi.fn(),
    ...overrides,
  };
  renderWithLocale(<WbsTreeTable {...props} />);
  return props;
}

describe("WbsTreeTable — намуди дарахт", () => {
  it("иерархияро ҳамчун `treegrid` эълон мекунад", () => {
    renderTree();
    expect(screen.getByRole("treegrid")).toBeInTheDocument();
  });

  // Бе `aria-level` корбари screen reader рӯйхати ҲАМВОРро мешунавад ва
  // намедонад, ки «1.1» фарзанди «1» аст.
  it("ба ҳар сатр `aria-level`, `aria-posinset` ва `aria-setsize` мегузорад", () => {
    renderTree();
    const root = document.querySelector('tr[data-node-id="n1"]');
    const child = document.querySelector('tr[data-node-id="n12"]');
    expect(root).toHaveAttribute("aria-level", "1");
    expect(root).toHaveAttribute("aria-expanded", "true");
    expect(child).toHaveAttribute("aria-level", "2");
    expect(child).toHaveAttribute("aria-posinset", "2");
    expect(child).toHaveAttribute("aria-setsize", "2");
  });

  it("сатри бефарзанд `aria-expanded` НАМЕГИРАД", () => {
    renderTree();
    expect(document.querySelector('tr[data-node-id="n11"]')).not.toHaveAttribute("aria-expanded");
  });

  it("тугмаи кушоиш `onToggle`-ро бо ID медиҳад", async () => {
    const user = userEvent.setup();
    const props = renderTree({
      rows: wbsRows(TREE, { expanded: new Set<string>(), filter: null }),
    });
    await user.click(screen.getByRole("button", { name: t("construction.wbs.action.expandAll") }));
    expect(props.onToggle).toHaveBeenCalledWith("n1");
  });
});

describe("WbsTreeTable — намуди ҷадвал", () => {
  it("нақши `treegrid`-ро эълон НАМЕКУНАД", () => {
    renderTree({ view: "table" });
    expect(screen.queryByRole("treegrid")).not.toBeInTheDocument();
    expect(document.querySelector('tr[data-node-id="n11"]')).not.toHaveAttribute("aria-level");
  });

  // Дар ҷадвали ҳамвор фосилаи чап маънои иерархияро гум мекунад — ба ҷои он
  // роҳи пурраи гиреҳ ҳамчун МАТН нишон дода мешавад.
  it("сутуни `path`-ро илова мекунад", () => {
    renderTree({ view: "table" });
    expect(
      screen.getByRole("columnheader", { name: t("construction.wbs.field.path") })
    ).toBeInTheDocument();
    expect(
      within(document.querySelector('tr[data-node-id="n12"]') as HTMLElement).getByText("1.2", {
        selector: "span",
      })
    ).toBeInTheDocument();
  });
});

describe("WbsTreeTable — алтернативаи клавиатурӣ ба drag-and-drop (§28)", () => {
  it("ҳар сатр тугмаҳои «боло»/«поён» дорад", () => {
    renderTree();
    expect(
      screen.getByRole("button", { name: `${t("construction.wbs.action.moveUp")}: 1.2` })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: `${t("construction.wbs.action.moveDown")}: 1.1` })
    ).toBeInTheDocument();
  });

  it("«боло» волид ва самтро медиҳад", async () => {
    const user = userEvent.setup();
    const props = renderTree();
    await user.click(
      screen.getByRole("button", { name: `${t("construction.wbs.action.moveUp")}: 1.2` })
    );
    expect(props.onReorder).toHaveBeenCalledWith("n1", "n12", -1);
  });

  it("«поён» самти муқобилро медиҳад", async () => {
    const user = userEvent.setup();
    const props = renderTree();
    await user.click(
      screen.getByRole("button", { name: `${t("construction.wbs.action.moveDown")}: 1.1` })
    );
    expect(props.onReorder).toHaveBeenCalledWith("n1", "n11", 1);
  });

  // Тугмаи «боло» дар сатри аввал ва «поён» дар сатри охир маъно надоранд —
  // клики онҳо дархости бесамар ба сервер мефиристод.
  it("дар сарҳадҳо тугмаро хомӯш мекунад", () => {
    renderTree();
    expect(
      screen.getByRole("button", { name: `${t("construction.wbs.action.moveUp")}: 1.1` })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: `${t("construction.wbs.action.moveDown")}: 1.2` })
    ).toBeDisabled();
  });

  it("ҳангоми mutation-и парвозкунанда ҳамаи тугмаҳоро хомӯш мекунад", () => {
    renderTree({ busy: true });
    expect(
      screen.getByRole("button", { name: `${t("construction.wbs.action.moveDown")}: 1.1` })
    ).toBeDisabled();
    expect(screen.getAllByRole("button", { name: t("construction.common.edit") })[0]).toBeDisabled();
  });

  it("кашоларо танҳо ҳангоми иҷозати `plan` фаъол мекунад", () => {
    renderTree();
    expect(document.querySelector('tr[data-node-id="n11"]')).toHaveAttribute("draggable", "true");
    renderTree({ canPlan: false });
    const rows = document.querySelectorAll('tr[data-node-id="n11"]');
    expect(rows[rows.length - 1]).toHaveAttribute("draggable", "false");
  });
});

describe("WbsTreeTable — иҷозат ва ҳолати холӣ", () => {
  it("бе иҷозати `plan` тугмаҳои таҳрирро УМУМАН render намекунад", () => {
    renderTree({ canPlan: false });
    expect(screen.queryByRole("button", { name: t("construction.common.edit") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("construction.wbs.action.move") })).toBeNull();
  });

  it("бе иҷозати `archive` тугмаи бойгониро намедиҳад", () => {
    renderTree({ canArchive: false });
    expect(screen.queryByRole("button", { name: t("construction.common.archive") })).toBeNull();
  });

  it("гиреҳи аллакай бойгонишуда тугмаи бойгонӣ надорад", () => {
    renderTree({
      rows: wbsRows([node({ id: "a", code: "9", status: "archived" })], {
        expanded: new Set<string>(),
        filter: null,
      }),
    });
    expect(screen.queryByRole("button", { name: t("construction.common.archive") })).toBeNull();
    expect(document.querySelector('tr[data-node-id="a"]')).toHaveAttribute(
      "data-archived",
      "true"
    );
  });

  // Ду ҳолати ТАМОМАН фарқкунанда: «ҳанӯз ҳеҷ чиз нест» ва «филтр ҳеҷ чиз
  // нагузошт». Бо як матни ягона корбар филтри фаъолро намедид.
  it("ҳолати холиро аз «натиҷа нест» ҷудо мекунад", () => {
    renderTree({ rows: [], filtered: false });
    expect(screen.getByText(t("construction.wbs.emptyTitle"))).toBeInTheDocument();

    renderTree({ rows: [], filtered: true });
    expect(screen.getByText(t("construction.common.noResults"))).toBeInTheDocument();
  });
});
