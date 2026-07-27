// Тестҳои `components/CrmDataTable.tsx`.
//
// Ҷадвал компоненти generic ва ПУРРА презентатсионӣ аст: он ҳеҷ дархост
// намефиристад ва ҳеҷ рӯйхати майдонҳоро сахткод намекунад. Барои исботи ин
// ҳамаи санҷишҳо танҳо аз рӯи props-и додашуда мераванд.
//
// Диққати махсус ба ДАСТРАСӢ (role/aria) ва ба ФОЛБЭКИ МОБИЛӢ: дар экрани танг
// ҷадвал ба корт табдил меёбад ва сарлавҳаи ҳар катак аз `<span
// class="crm-cell-label">` меояд — он бояд дар DOM бошад, на дар `content:
// attr()`.

import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { CrmDataTable, type CrmColumn } from "../components/CrmDataTable";
import { CRM_STYLE_ELEMENT_ID } from "../components/styles";

interface Row {
  id: string;
  name: string;
  amount: string;
  archived?: boolean;
}

const FIRST_ROW: Row = { id: "r-1", name: "Карим", amount: "1000.00" };

const ROWS: Row[] = [
  FIRST_ROW,
  { id: "r-2", name: "Салим", amount: "2000.00" },
  { id: "r-3", name: "Карим", amount: "3000.00", archived: true },
];

const COLUMNS: ReadonlyArray<CrmColumn<Row>> = [
  { key: "name", header: "Ном", render: (row) => row.name, sortable: true },
  {
    key: "amount",
    header: "Маблағ",
    render: (row) => row.amount,
    sortable: true,
    sortField: "final_amount",
    align: "end",
    hideOnMobile: true,
    mobileLabel: "Сумма",
  },
  { key: "note", header: "Эзоҳ", render: () => "—" },
];

const t = (key: string): string => translate("tg", key);

/** Сатрҳои МАЪЛУМОТ (бе сарлавҳа ва бе сатри хидматӣ). */
function dataRows(): HTMLElement[] {
  return screen
    .getAllByRole("row")
    .filter((row) => row.getAttribute("data-row-id") !== null);
}

/**
 * Сатр аз рӯи индекс.
 *
 * Бо `noUncheckedIndexedAccess` натиҷаи `[]` метавонад `undefined` бошад; ба
 * ҷои `as` санҷиши ошкоро гузошта мешавад — тест бо паёми возеҳ меафтад.
 */
function rowAt(index: number): HTMLElement {
  const row = dataRows()[index];
  if (row === undefined) throw new Error(`сатри №${index} дар ҷадвал нест`);
  return row;
}

/** Унсури `<input>` бо навъи дақиқ — барои `checked`/`indeterminate`. */
function asCheckbox(node: HTMLElement): HTMLInputElement {
  if (!(node instanceof HTMLInputElement)) throw new Error("унсур checkbox нест");
  return node;
}

describe("CrmDataTable — сохтор ва дастрасӣ", () => {
  it("ҷадвали дуруст бо сарлавҳаҳо ва сатрҳо месозад", () => {
    renderWithLocale(<CrmDataTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} />);

    const table = screen.getByRole("table");
    expect(table).toBeInTheDocument();

    const headers = within(table).getAllByRole("columnheader");
    expect(headers.map((header) => header.textContent?.trim())).toEqual([
      "Ном",
      "Маблағ",
      "Эзоҳ",
    ]);

    expect(dataRows()).toHaveLength(3);
  });

  it("`caption` барои screen reader ҳаст, вале визуалӣ пинҳон аст", () => {
    const { container } = renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        caption="Рӯйхати lead-ҳо"
      />
    );

    const caption = container.querySelector("caption");
    expect(caption).not.toBeNull();
    expect(caption?.textContent).toBe("Рӯйхати lead-ҳо");
    expect(caption?.style.position).toBe("absolute");
  });

  it("боркунӣ бо `role=\"status\"` эълон мешавад", () => {
    renderWithLocale(
      <CrmDataTable columns={COLUMNS} rows={[]} rowKey={(row) => row.id} loading />
    );

    expect(screen.getByRole("status")).toHaveTextContent(t("crm.common.loading"));
  });

  it("`rowKey` калиди устувори сатр аст", () => {
    renderWithLocale(<CrmDataTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} />);

    // Ду сатр номи ЯКХЕЛА доранд — калид бояд аз `id` бошад, на аз матн.
    expect(dataRows().map((row) => row.getAttribute("data-row-id"))).toEqual([
      "r-1",
      "r-2",
      "r-3",
    ]);
  });

  it("сатри поёнӣ (`footer`) тамоми бари ҷадвалро мегирад", () => {
    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        footer={<span>Ҳамагӣ: 6000</span>}
      />
    );

    const footerCell = screen.getByText("Ҳамагӣ: 6000").closest("td");
    expect(footerCell?.getAttribute("colSpan") ?? footerCell?.getAttribute("colspan")).toBe("3");
  });
});

describe("CrmDataTable — сортировка", () => {
  it("сутуни `sortable` тугмаи тартиб дорад, сутуни оддӣ не", () => {
    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        onOrderingChange={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: /Ном/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Эзоҳ/ })).toBeNull();
  });

  it("бе `onOrderingChange` ҳеҷ тугмаи тартиб намебарояд", () => {
    renderWithLocale(<CrmDataTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("бе тартиби ҷорӣ пахш тартиби БОЛО медиҳад", async () => {
    const user = userEvent.setup();
    const onOrderingChange = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        onOrderingChange={onOrderingChange}
      />
    );

    await user.click(screen.getByRole("button", { name: /Ном/ }));
    expect(onOrderingChange).toHaveBeenCalledWith("name");
  });

  it("аз тартиби боло ба поён мегузарад", async () => {
    const user = userEvent.setup();
    const onOrderingChange = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        ordering="name"
        onOrderingChange={onOrderingChange}
      />
    );

    await user.click(screen.getByRole("button", { name: /Ном/ }));
    expect(onOrderingChange).toHaveBeenCalledWith("-name");
  });

  it("аз тартиби поён ба боло бармегардад", async () => {
    const user = userEvent.setup();
    const onOrderingChange = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        ordering="-name"
        onOrderingChange={onOrderingChange}
      />
    );

    await user.click(screen.getByRole("button", { name: /Ном/ }));
    expect(onOrderingChange).toHaveBeenLastCalledWith("name");
  });

  it("`sortField` номи майдони backend-ро мефиристад", async () => {
    const user = userEvent.setup();
    const onOrderingChange = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        onOrderingChange={onOrderingChange}
      />
    );

    await user.click(screen.getByRole("button", { name: /Маблағ/ }));
    expect(onOrderingChange).toHaveBeenLastCalledWith("final_amount");
  });

  it("`aria-sort` ҳолати ҷориро эълон мекунад", () => {
    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        ordering="-final_amount"
        onOrderingChange={vi.fn()}
      />
    );

    const headers = screen.getAllByRole("columnheader");
    expect(headers[0]).toHaveAttribute("aria-sort", "none");
    expect(headers[1]).toHaveAttribute("aria-sort", "descending");
    // Сутуни ғайрисортировкашаванда умуман `aria-sort` надорад.
    expect(headers[2]).not.toHaveAttribute("aria-sort");
  });
});

describe("CrmDataTable — ҳолати холӣ, скелет ва хато", () => {
  it("рӯйхати холӣ «ҳанӯз маълумот нест»-ро нишон медиҳад", () => {
    renderWithLocale(<CrmDataTable columns={COLUMNS} rows={[]} rowKey={(row) => row.id} />);

    expect(screen.getByText(t("crm.common.emptyTitle"))).toBeInTheDocument();
    expect(screen.getByText(t("crm.common.emptyHint"))).toBeInTheDocument();
  });

  it("бо филтри фаъол матни ДИГАР — «натиҷа ёфт нашуд»", () => {
    renderWithLocale(
      <CrmDataTable columns={COLUMNS} rows={[]} rowKey={(row) => row.id} filtered />
    );

    expect(screen.getByText(t("crm.common.noResults"))).toBeInTheDocument();
    expect(screen.queryByText(t("crm.common.emptyTitle"))).toBeNull();
  });

  it("матни холии ошкоро ва тугмаи амал қабул мешаванд", () => {
    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={[]}
        rowKey={(row) => row.id}
        emptyTitle="Ҳанӯз lead нест"
        emptyHint="Аввалин lead-ро созед"
        emptyAction={<button type="button">Сохтан</button>}
      />
    );

    expect(screen.getByText("Ҳанӯз lead нест")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Сохтан" })).toBeInTheDocument();
  });

  it("скелет шумораи додашударо месозад ва аз a11y пинҳон аст", () => {
    const { container } = renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={[]}
        rowKey={(row) => row.id}
        loading
        skeletonRows={4}
      />
    );

    const skeletonRows = container.querySelectorAll('tbody tr[aria-hidden="true"]');
    expect(skeletonRows).toHaveLength(4);
    expect(container.querySelectorAll(".crm-skeleton").length).toBeGreaterThan(0);
    // Ҳангоми скелет ҳолати холӣ набояд бошад.
    expect(screen.queryByText(t("crm.common.emptyTitle"))).toBeNull();
  });

  it("скелет ҳадди ақал як сатр дорад", () => {
    const { container } = renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={[]}
        rowKey={(row) => row.id}
        loading
        skeletonRows={0}
      />
    );

    expect(container.querySelectorAll('tbody tr[aria-hidden="true"]')).toHaveLength(1);
  });

  it("боркунии такрорӣ сатрҳои мавҷударо намепӯшонад", () => {
    renderWithLocale(
      <CrmDataTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} loading />
    );

    expect(dataRows()).toHaveLength(3);
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  });

  it("хато паём ва тугмаи такрорро нишон медиҳад", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={[]}
        rowKey={(row) => row.id}
        error="Маълумот бор нашуд: пайваст нест"
        onRetry={onRetry}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Маълумот бор нашуд: пайваст нест");
    // Ҳангоми хато ҳолати холӣ нишон дода намешавад — вагарна ду паёми зид мешуд.
    expect(screen.queryByText(t("crm.common.emptyTitle"))).toBeNull();

    await user.click(screen.getByRole("button", { name: t("crm.common.retry") }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("CrmDataTable — фолбэки мобилӣ", () => {
  it("ҳар катак сарлавҳаи худро дар DOM дорад", () => {
    const { container } = renderWithLocale(
      <CrmDataTable columns={COLUMNS} rows={[FIRST_ROW]} rowKey={(row) => row.id} />
    );

    const labels = [...container.querySelectorAll(".crm-cell-label")].map(
      (node) => node.textContent
    );
    // Сутуни дуюм `mobileLabel`-и кӯтоҳтар дорад.
    expect(labels).toEqual(["Ном", "Сумма", "Эзоҳ"]);
  });

  it("сутуни `hideOnMobile` синфи худро мегирад", () => {
    const { container } = renderWithLocale(
      <CrmDataTable columns={COLUMNS} rows={[FIRST_ROW]} rowKey={(row) => row.id} />
    );

    // Сарлавҳа + катак.
    expect(container.querySelectorAll(".crm-col-hide-mobile")).toHaveLength(2);
  });

  it("варақаи CSS-и муштарак ЯК маротиба ба `head` ворид мешавад", () => {
    renderWithLocale(
      <>
        <CrmDataTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} />
        <CrmDataTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} />
      </>
    );

    const styles = document.querySelectorAll(`#${CRM_STYLE_ELEMENT_ID}`);
    expect(styles).toHaveLength(1);
    expect(styles[0]?.textContent).toContain("@media (max-width: 720px)");
    expect(styles[0]?.textContent).toContain(".crm-cell-label");
  });

  it("ҷадвал дар контейнери `overflow-x` мемонад", () => {
    const { container } = renderWithLocale(
      <CrmDataTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} />
    );

    expect(container.querySelector(".crm-table-wrap")?.querySelector("table")).not.toBeNull();
  });
});

describe("CrmDataTable — интихоби сатрҳо", () => {
  it("бе ҳарду prop интихоб умуман нест", () => {
    renderWithLocale(<CrmDataTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} />);
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("сатри интихобшуда ба волид мефиристад", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        selectedIds={[]}
        onSelectionChange={onSelectionChange}
        rowLabel={(row) => `Интихоби ${row.name}`}
      />
    );

    await user.click(screen.getByRole("checkbox", { name: "Интихоби Салим" }));
    expect(onSelectionChange).toHaveBeenCalledWith(["r-2"]);
  });

  it("«ҳамаро интихоб кардан» ҳамаи сатрҳои саҳифаро мегирад", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        selectedIds={[]}
        onSelectionChange={onSelectionChange}
      />
    );

    await user.click(screen.getByRole("checkbox", { name: t("crm.common.selectAll") }));
    expect(onSelectionChange).toHaveBeenCalledWith(["r-1", "r-2", "r-3"]);
  });

  it("сатри ғайриинтихобшаванда ба «ҳама» намеафтад ва баста аст", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        selectedIds={[]}
        onSelectionChange={onSelectionChange}
        isRowSelectable={(row) => row.archived !== true}
        rowLabel={(row) => `Интихоби ${row.name}`}
      />
    );

    expect(within(rowAt(2)).getByRole("checkbox")).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: t("crm.common.selectAll") }));
    expect(onSelectionChange).toHaveBeenCalledWith(["r-1", "r-2"]);
  });

  it("ҳолати мобайнӣ (`indeterminate`) гузошта мешавад", () => {
    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        selectedIds={["r-1"]}
        onSelectionChange={vi.fn()}
      />
    );

    const selectAll = screen.getByRole("checkbox", { name: t("crm.common.selectAll") });
    expect(asCheckbox(selectAll).indeterminate).toBe(true);
    expect(asCheckbox(selectAll).checked).toBe(false);
  });

  it("ҳангоми интихоби пурра checkbox-и умумӣ пур мешавад", () => {
    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        selectedIds={["r-1", "r-2", "r-3"]}
        onSelectionChange={vi.fn()}
      />
    );

    const selectAll = screen.getByRole("checkbox", { name: t("crm.common.selectAll") });
    expect(asCheckbox(selectAll).checked).toBe(true);
    expect(asCheckbox(selectAll).indeterminate).toBe(false);
  });

  it("шумораи интихобшуда эълон мешавад ва тозакунӣ кор мекунад", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        selectedIds={["r-1", "r-2"]}
        onSelectionChange={onSelectionChange}
      />
    );

    expect(screen.getByText(`${t("crm.common.selected")}: 2`)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: t("crm.common.clearSelection") }));
    expect(onSelectionChange).toHaveBeenCalledWith([]);
  });

  it("бекор кардани интихоби як сатр боқимондаро нигоҳ медорад", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();

    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        selectedIds={["r-1", "r-2"]}
        onSelectionChange={onSelectionChange}
        rowLabel={(row) => `Интихоби ${row.name}`}
      />
    );

    await user.click(screen.getByRole("checkbox", { name: "Интихоби Салим" }));
    expect(onSelectionChange).toHaveBeenCalledWith(["r-1"]);
  });

  it("ҳангоми рӯйхати холӣ checkbox-и умумӣ баста аст", () => {
    renderWithLocale(
      <CrmDataTable
        columns={COLUMNS}
        rows={[]}
        rowKey={(row) => row.id}
        selectedIds={[]}
        onSelectionChange={vi.fn()}
      />
    );

    expect(screen.getByRole("checkbox", { name: t("crm.common.selectAll") })).toBeDisabled();
  });
});
