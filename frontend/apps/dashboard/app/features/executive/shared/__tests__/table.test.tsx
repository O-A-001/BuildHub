// Тестҳои ҷадвали муштараки модули роҳбарӣ: `<caption>`-и ҳатмӣ, сутуни
// «танҳо десктоп» ва сатри ҷамъи СЕРВЕР.

import React from "react";
import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ExecutiveTable, type ExecutiveColumn } from "../table";

interface Row {
  id: string;
  project: string;
  amount: string;
  note: string;
}

const ROWS: Row[] = [
  { id: "r-1", project: "Tower A", amount: "1 000,00", note: "эзоҳи дароз" },
  { id: "r-2", project: "Tower B", amount: "2 000,00", note: "эзоҳи дигар" },
];

const COLUMNS: ExecutiveColumn<Row>[] = [
  { key: "project", header: "Лоиҳа", render: (row) => row.project },
  { key: "amount", header: "Маблағ", render: (row) => row.amount, numeric: true },
  { key: "note", header: "Эзоҳ", render: (row) => row.note, hideOnMobile: true },
];

describe("ExecutiveTable", () => {
  it("`<caption>`-и ҳатмиро барои screen reader render мекунад", () => {
    const { container } = renderWithLocale(
      <ExecutiveTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        caption="Даромад аз рӯи лоиҳа"
      />
    );

    const caption = container.querySelector("caption");
    expect(caption?.textContent).toBe("Даромад аз рӯи лоиҳа");
    expect(screen.getByRole("table", { name: "Даромад аз рӯи лоиҳа" })).toBeInTheDocument();
  });

  it("сутуни `hideOnMobile` аломати худро мегирад, вале дар DOM мемонад", () => {
    const { container } = renderWithLocale(
      <ExecutiveTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} caption="Ҷадвал" />
    );

    // Матн ҳаст (десктоп онро мебинад), вале CSS-и мобилӣ онро мепӯшонад.
    expect(screen.getByText("эзоҳи дароз")).toBeInTheDocument();
    expect(container.querySelectorAll('td[data-hide-mobile="1"]')).toHaveLength(ROWS.length);
    // Сутунҳои дигар аломат намегиранд.
    expect(container.querySelectorAll("td[data-hide-mobile]")).toHaveLength(ROWS.length);
  });

  it("ҳар ячейка нишонаи матнии сутунро барои намуди кортӣ мегирад", () => {
    const { container } = renderWithLocale(
      <ExecutiveTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} caption="Ҷадвал" />
    );

    const labels = [...container.querySelectorAll(".bhx-cell-label")].map(
      (node) => node.textContent
    );
    expect(labels).toContain("Лоиҳа");
    expect(labels).toContain("Маблағ");
    // Нишона такрори визуалист — аз дарахти дастрасӣ хориҷ.
    expect(container.querySelector(".bhx-cell-label")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("сатри ҷамъро дар `<tfoot>` мегузорад", () => {
    const { container } = renderWithLocale(
      <ExecutiveTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        caption="Ҷадвал"
        footer={
          <tr>
            <td>Ҳамагӣ</td>
            <td>3 000,00</td>
            <td />
          </tr>
        }
      />
    );

    const foot = container.querySelector("tfoot");
    expect(foot).not.toBeNull();
    expect(foot?.textContent).toContain("3 000,00");
  });

  it("бе `footer` ҳеҷ `<tfoot>` намесозад", () => {
    const { container } = renderWithLocale(
      <ExecutiveTable columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} caption="Ҷадвал" />
    );
    expect(container.querySelector("tfoot")).toBeNull();
  });

  it("ҳангоми боркунии аввал сатрҳои скелет медиҳад", () => {
    const { container } = renderWithLocale(
      <ExecutiveTable
        columns={COLUMNS}
        rows={[]}
        rowKey={(row: Row) => row.id}
        caption="Ҷадвал"
        loading
        skeletonRows={3}
      />
    );

    expect(container.querySelectorAll("tbody tr")).toHaveLength(3);
    expect(container.querySelectorAll(".bhx-skeleton").length).toBeGreaterThan(0);
  });
});
