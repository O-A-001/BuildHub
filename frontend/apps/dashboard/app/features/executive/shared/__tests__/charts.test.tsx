// Тестҳои диаграммаҳои ХУДИИ модули роҳбарӣ.
//
// Се қоидаи ғайриқобили гузашт санҷида мешавад:
//   1. SVG ҳамеша `aria-hidden` аст ва ҳеҷ `<text>` дар дохил надорад;
//   2. `ChartWithTable` ҷадвалро ҲАМЕША render мекунад — ҳатто вақте ки
//      диаграмма холист (§124);
//   3. `RiskMatrix` 25 тугмаи воқеӣ бо рақами МАТНӢ ва `aria-label`-и пурра
//      месозад ва клик ба callback мерасад (§28).

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  ChartBar,
  ChartBars,
  ChartWithTable,
  ExecutiveGroupedBars,
  RiskMatrix,
  Sparkline,
  chartValue,
  seriesColor,
  widthPercent,
} from "../charts";
import type { ExecutiveColumn } from "../table";

const t = (key: string): string => translate("tg", key);

interface Row {
  id: string;
  name: string;
  amount: string;
}

const COLUMNS: ExecutiveColumn<Row>[] = [
  { key: "name", header: "Ном", render: (row) => row.name },
  { key: "amount", header: "Маблағ", render: (row) => row.amount, numeric: true },
];

describe("chartValue / widthPercent", () => {
  it("сатри Decimal-ро ТАНҲО барои геометрия ба адад табдил медиҳад", () => {
    expect(chartValue("1250.75")).toBeCloseTo(1250.75);
    expect(chartValue(null)).toBe(0);
    expect(chartValue(undefined)).toBe(0);
    expect(chartValue("")).toBe(0);
    // Сатри вайрон саҳифаро намешиканад.
    expect(chartValue("не рақам")).toBe(0);
  });

  it("таносубро ба фоизи бехатари CSS маҳдуд мекунад", () => {
    expect(widthPercent(0)).toBe(0);
    expect(widthPercent(0.5)).toBe(50);
    expect(widthPercent(1)).toBe(100);
    expect(widthPercent(1.5)).toBe(100);
    expect(widthPercent(-2)).toBe(0);
    expect(widthPercent(Number.NaN)).toBe(0);
  });
});

describe("ChartBar", () => {
  function renderBar(ratio: number): SVGRectElement {
    const { container } = renderWithLocale(<ChartBar ratio={ratio} color={seriesColor(0)} />);
    const rect = container.querySelector("rect");
    if (rect === null) throw new Error("rect ёфт нашуд");
    return rect as SVGRectElement;
  }

  it("ratio = 0 сутуни холӣ медиҳад", () => {
    expect(renderBar(0).getAttribute("width")).toBe("0");
  });

  it("ratio = 0.5 нисфи барро медиҳад", () => {
    expect(renderBar(0.5).getAttribute("width")).toBe("50");
  });

  it("ratio = 1.5 то 100 маҳдуд мешавад (сутун аз қуттӣ намебарояд)", () => {
    expect(renderBar(1.5).getAttribute("width")).toBe("100");
  });

  it("SVG аз дарахти дастрасӣ хориҷ аст ва ҳеҷ <text> надорад", () => {
    const { container } = renderWithLocale(<ChartBar ratio={0.4} color={seriesColor(0)} />);
    const svg = container.querySelector("svg");

    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
    // `preserveAspectRatio="none"` танҳо барои `<rect>` бехатар аст.
    expect(svg?.getAttribute("preserveAspectRatio")).toBe("none");
    expect(container.querySelectorAll("text")).toHaveLength(0);
  });
});

describe("ChartBars", () => {
  it("тамоми блокро аз дарахти дастрасӣ мебарорад", () => {
    const { container } = renderWithLocale(
      <ChartBars
        rows={[
          { key: "a", label: "Август", value: "100", ratio: 1 },
          { key: "b", label: "Июл", value: "50", ratio: 0.5 },
        ]}
      />
    );

    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelectorAll("svg")).toHaveLength(2);
    expect(container.querySelectorAll("text")).toHaveLength(0);
  });

  it("рӯйхати холӣ ҳеҷ чиз render намекунад", () => {
    const { container } = renderWithLocale(<ChartBars rows={[]} />);
    expect(container.firstChild).toBeNull();
  });
});

describe("ExecutiveGroupedBars", () => {
  it("миқёси ЯГОНА мегузорад — силсилаи хурд сутуни хурд мегирад", () => {
    const { container } = renderWithLocale(
      <ExecutiveGroupedBars
        groups={["Август"]}
        series={[
          { key: "plan", label: "Нақша", values: ["1000.00"] },
          { key: "fact", label: "Воқеӣ", values: ["250.00"] },
        ]}
        formatValue={(raw) => raw ?? "—"}
      />
    );

    const widths = [...container.querySelectorAll("rect")].map((rect) =>
      rect.getAttribute("width")
    );
    // 1000 -> 100%, 250 -> 25%: ҳарду аз ЯК миқёс.
    expect(widths).toEqual(["100", "25"]);
  });
});

describe("Sparkline", () => {
  it("`preserveAspectRatio` НАМЕГУЗОРАД — хат таҳриф намешавад", () => {
    const { container } = renderWithLocale(<Sparkline values={["1", "5", "3"]} />);
    const svg = container.querySelector("svg");

    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("preserveAspectRatio")).toBeNull();
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 100 24");
    expect(container.querySelector("polyline")?.getAttribute("vector-effect")).toBe(
      "non-scaling-stroke"
    );
    expect(container.querySelectorAll("text")).toHaveLength(0);
  });

  it("камтар аз ду нуқта хат намесозад", () => {
    const { container } = renderWithLocale(<Sparkline values={["1"]} />);
    expect(container.firstChild).toBeNull();
  });

  it("силсилаи ҲАМВОР хатро дар миёна мегузорад, на дар поён", () => {
    const { container } = renderWithLocale(<Sparkline values={["7", "7", "7"]} />);
    const points = container.querySelector("polyline")?.getAttribute("points") ?? "";
    expect(points).toBe("0.00,12.00 50.00,12.00 100.00,12.00");
  });
});

describe("ChartWithTable (§124)", () => {
  const rows: Row[] = [{ id: "r-1", name: "Tower A", amount: "1 000,00" }];

  it("ҷадвалро ҳамроҳи диаграмма render мекунад", () => {
    renderWithLocale(
      <ChartWithTable
        chart={<ChartBars rows={[{ key: "a", label: "Tower A", value: "1000", ratio: 1 }]} />}
        columns={COLUMNS}
        rows={rows}
        rowKey={(row) => row.id}
        caption="Даромад аз рӯи лоиҳа"
      />
    );

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Даромад аз рӯи лоиҳа")).toBeInTheDocument();
    // Ном ду бор ҳаст: дар диаграммаи `aria-hidden` ва дар ҷадвали РАСМӢ.
    const table = screen.getByRole("table");
    expect(table.textContent).toContain("Tower A");
  });

  it("ҷадвал ҳатто бо диаграммаи ХОЛӢ дар DOM мемонад", () => {
    renderWithLocale(
      <ChartWithTable
        chart={<ChartBars rows={[]} />}
        columns={COLUMNS}
        rows={rows}
        rowKey={(row) => row.id}
        caption="Даромад аз рӯи лоиҳа"
      />
    );

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Tower A")).toBeInTheDocument();
  });

  it("ҷадвал ҳатто бе диаграмма ва бе сатр дар DOM мемонад", () => {
    renderWithLocale(
      <ChartWithTable
        chart={null}
        columns={COLUMNS}
        rows={[]}
        rowKey={(row: Row) => row.id}
        caption="Даромад аз рӯи лоиҳа"
      />
    );

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Даромад аз рӯи лоиҳа")).toBeInTheDocument();
  });
});

describe("RiskMatrix", () => {
  const cells = [{ likelihood: "likely", impact: "major", count: 7, level: "high" }];

  it("25 тугмаи воқеӣ месозад", () => {
    renderWithLocale(<RiskMatrix cells={cells} />);
    expect(screen.getAllByRole("button")).toHaveLength(25);
  });

  it("ҳар ҳуҷайра `aria-label`-и пурраи тарҷумашуда дорад", () => {
    renderWithLocale(<RiskMatrix cells={cells} />);

    const expected =
      `${t("executive.risks.likelihood")}: ${t("executive.riskLikelihood.likely")}, ` +
      `${t("executive.risks.impact")}: ${t("executive.riskImpact.major")} — ` +
      `7 ${t("executive.risks.matrixUnit")}`;

    expect(screen.getByRole("button", { name: expected })).toBeInTheDocument();
  });

  it("ҳуҷайраи холӣ шумораи сифрро дар `aria-label` нишон медиҳад", () => {
    renderWithLocale(<RiskMatrix cells={cells} />);

    const expected =
      `${t("executive.risks.likelihood")}: ${t("executive.riskLikelihood.rare")}, ` +
      `${t("executive.risks.impact")}: ${t("executive.riskImpact.negligible")} — ` +
      `0 ${t("executive.risks.matrixUnit")}`;

    expect(screen.getByRole("button", { name: expected })).toBeInTheDocument();
  });

  it("рақам МАТН аст, на танҳо ранг", () => {
    const { container } = renderWithLocale(<RiskMatrix cells={cells} />);
    const cell = container.querySelector('[data-likelihood="likely"][data-impact="major"]');

    expect(cell?.textContent).toContain("7");
    // Ҳар ҳуҷайра номи эҳтимол ва таъсирро низ бо МАТН такрор мекунад — дар
    // экрани танг матритса ба рӯйхат мегузарад ва мавқеъ маъно намедиҳад.
    expect(cell?.textContent).toContain(t("executive.riskLikelihood.likely"));
    expect(cell?.textContent).toContain(t("executive.riskImpact.major"));
  });

  it("клик рамзи эҳтимол ва таъсирро ба callback медиҳад", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { container } = renderWithLocale(<RiskMatrix cells={cells} onSelect={onSelect} />);

    const cell = container.querySelector('[data-likelihood="likely"][data-impact="major"]');
    await user.click(cell as HTMLElement);

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("likely", "major");
  });

  it("ҳуҷайраи интихобшуда `aria-pressed` мегирад", () => {
    const { container } = renderWithLocale(
      <RiskMatrix cells={cells} selected={{ likelihood: "likely", impact: "major" }} />
    );

    const cell = container.querySelector('[data-likelihood="likely"][data-impact="major"]');
    expect(cell?.getAttribute("aria-pressed")).toBe("true");

    const other = container.querySelector('[data-likelihood="rare"][data-impact="minor"]');
    expect(other?.getAttribute("aria-pressed")).toBe("false");
  });

  it("ҳеҷ SVG намесозад — матритса grid-и CSS аст", () => {
    const { container } = renderWithLocale(<RiskMatrix cells={cells} />);
    expect(container.querySelectorAll("svg")).toHaveLength(0);
  });
});
