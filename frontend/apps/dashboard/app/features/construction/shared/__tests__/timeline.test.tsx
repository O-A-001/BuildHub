// Тестҳои лентаи таърихи ҳолат.
//
// ФАРЗИЯҲОИ АСОСӢ:
//   * §28 — АЛТЕРНАТИВАИ ҶАДВАЛӢ ҳатмист ва ҲАМОН маълумотро дорад;
//   * landmark (`<section aria-label>`) дар ҲАМА ҳолат (боркунӣ, хато, холӣ)
//     мемонад — вагарна screen reader аз рӯи минтақа ба он гузашта наметавонист;
//   * гурӯҳбандӣ аз рӯи рӯзи МАҲАЛЛӢ меравад, на UTC.

import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ConstructionTimeline, groupHistoryByDay, localDayKey } from "../components/ConstructionTimeline";
import type { ConstructionHistoryRow } from "../contracts";

const t = (key: string): string => translate("tg", key);

function entry(overrides: Partial<ConstructionHistoryRow> = {}): ConstructionHistoryRow {
  return {
    id: "h-1",
    entity_type: "construction_task",
    entity_id: "t-1",
    from_status: "ready",
    to_status: "in_progress",
    reason: "",
    changed_by: "u-1",
    changed_by_name: "Раҳим Раҳимов",
    occurred_at: "2026-08-10T08:00:00Z",
    metadata: {},
    ...overrides,
  };
}

const ENTRIES: ConstructionHistoryRow[] = [
  entry({ id: "h-1", occurred_at: "2026-08-10T08:00:00Z" }),
  entry({
    id: "h-2",
    occurred_at: "2026-08-10T12:00:00Z",
    from_status: "in_progress",
    to_status: "blocked",
    reason: "Бетон нарасид",
  }),
  entry({
    id: "h-3",
    entity_type: "construction_defect",
    occurred_at: "2026-08-11T09:00:00Z",
    from_status: "",
    to_status: "open",
    changed_by: null,
    changed_by_name: "",
  }),
];

describe("groupHistoryByDay", () => {
  it("рӯйдодҳоро аз рӯи рӯз гурӯҳ мекунад ва тартибро нигоҳ медорад", () => {
    const days = groupHistoryByDay(ENTRIES);
    expect(days).toHaveLength(2);
    expect(days[0]?.entries.map((item) => item.id)).toEqual(["h-1", "h-2"]);
    expect(days[1]?.entries.map((item) => item.id)).toEqual(["h-3"]);
  });

  it("санаи нодуруст ба гурӯҳи `unknown` меафтад, на ба хато", () => {
    const days = groupHistoryByDay([entry({ occurred_at: "нест" })]);
    expect(days[0]?.key).toBe("unknown");
  });

  it("`localDayKey` рӯзи МАҲАЛЛИРО медиҳад", () => {
    // Муҳити тест `TZ=Asia/Dushanbe` (UTC+5) дорад: 22:00 UTC = 03:00-и рӯзи
    // ОЯНДА дар Душанбе. Маҳз ин камбудӣ дар CI-и Phase 3 буд.
    expect(localDayKey("2026-08-10T22:00:00Z")).toBe("2026-08-11");
    expect(localDayKey("нест")).toBeNull();
  });
});

describe("ConstructionTimeline — ҳолатҳо", () => {
  it("landmark ҳангоми боркунӣ ҳам мемонад", () => {
    renderWithLocale(<ConstructionTimeline entries={[]} loading />);
    expect(
      screen.getByRole("region", { name: t("construction.timeline.title") })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("landmark ҳангоми хато ҳам мемонад", () => {
    renderWithLocale(<ConstructionTimeline entries={[]} error="Хато шуд" />);
    expect(
      screen.getByRole("region", { name: t("construction.timeline.title") })
    ).toBeInTheDocument();
    expect(screen.getByRole("alert").textContent).toContain("Хато шуд");
  });

  it("landmark ҳангоми рӯйхати ХОЛӢ ҳам мемонад", () => {
    renderWithLocale(<ConstructionTimeline entries={[]} />);
    expect(
      screen.getByRole("region", { name: t("construction.timeline.title") })
    ).toBeInTheDocument();
    expect(screen.getByText(t("construction.timeline.empty"))).toBeInTheDocument();
  });

  it("тугмаи такрор дар хато волидро хабар медиҳад", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    renderWithLocale(<ConstructionTimeline entries={[]} error="Хато" onRetry={onRetry} />);
    await user.click(screen.getByRole("button", { name: t("construction.common.retry") }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("ConstructionTimeline — ду намуд (§28)", () => {
  it("тугмаҳои иваз `aria-pressed` доранд", () => {
    renderWithLocale(<ConstructionTimeline entries={ENTRIES} />);
    const group = screen.getByRole("group", { name: t("construction.timeline.viewSwitch") });
    const buttons = within(group).getAllByRole("button");
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
    expect(buttons[1]).toHaveAttribute("aria-pressed", "false");
  });

  it("намуди лента ҷадвал НАМЕСОЗАД", () => {
    const { container } = renderWithLocale(<ConstructionTimeline entries={ENTRIES} />);
    expect(container.querySelector("table")).toBeNull();
    expect(container.querySelectorAll("ol").length).toBeGreaterThan(0);
  });

  it("гузариш ба ҷадвал `<table>`-и ВОҚЕӢ бо `<th scope=\"col\">` медиҳад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<ConstructionTimeline entries={ENTRIES} />);
    await user.click(
      screen.getByRole("button", { name: t("construction.timeline.view.table") })
    );

    const table = screen.getByRole("table");
    expect(table).toBeInTheDocument();
    const headers = within(table).getAllByRole("columnheader");
    expect(headers).toHaveLength(6);
    for (const header of headers) expect(header).toHaveAttribute("scope", "col");
    // Сарлавҳаи ҷадвал (`<caption>`) — контексти минтақа барои screen reader.
    expect(table.querySelector("caption")?.textContent).toBe(
      t("construction.timeline.tableCaption")
    );
  });

  // *** ҲАМОН МАЪЛУМОТ ДАР ҲАР ДУ НАМУД ***
  it("ҷадвал ҲАМОН шумораи рӯйдодро дорад ва сабабро гум намекунад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<ConstructionTimeline entries={ENTRIES} />);

    expect(screen.getByText("Бетон нарасид")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: t("construction.timeline.view.table") })
    );
    const table = screen.getByRole("table");
    // `rowgroup`-и `tbody`: се сатр = се рӯйдод.
    expect(within(table).getAllByRole("row")).toHaveLength(ENTRIES.length + 1);
    expect(within(table).getByText("Бетон нарасид")).toBeInTheDocument();
  });

  it("намуди ибтидоӣ `defaultView` мешавад", () => {
    renderWithLocale(<ConstructionTimeline entries={ENTRIES} defaultView="table" />);
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});

describe("ConstructionTimeline — мазмун", () => {
  it("ҳолати оғозии холӣ нишонаи «аз» намесозад", () => {
    renderWithLocale(<ConstructionTimeline entries={[ENTRIES[2] as ConstructionHistoryRow]} />);
    // Танҳо ЯК нишона — `to_status`; `from_status: ""` нишонаи худро надорад.
    expect(screen.getAllByText(t("construction.status.open"))).toHaveLength(1);
    expect(screen.queryByText("→")).not.toBeInTheDocument();
  });

  it("бе номи корбар «система» навишта мешавад", () => {
    renderWithLocale(<ConstructionTimeline entries={[ENTRIES[2] as ConstructionHistoryRow]} />);
    expect(screen.getByText(new RegExp(t("construction.timeline.actorSystem")))).toBeInTheDocument();
  });

  it("`entityLabel`-и домен номи худро мегузорад", () => {
    renderWithLocale(
      <ConstructionTimeline
        entries={[ENTRIES[0] as ConstructionHistoryRow]}
        entityLabel={() => "Вазифаи сохтмон"}
      />
    );
    expect(screen.getByText(/Вазифаи сохтмон/)).toBeInTheDocument();
  });

  it("`statusNamespace` калиди дигарро интихоб мекунад", () => {
    renderWithLocale(
      <ConstructionTimeline
        entries={[ENTRIES[2] as ConstructionHistoryRow]}
        statusNamespace="construction.defectStatus"
      />
    );
    expect(screen.getByText(t("construction.defectStatus.open"))).toBeInTheDocument();
  });

  it("вақт `<time dateTime>`-и мошинхон дорад", () => {
    const { container } = renderWithLocale(
      <ConstructionTimeline entries={[ENTRIES[0] as ConstructionHistoryRow]} />
    );
    expect(container.querySelector("time")).toHaveAttribute("dateTime", "2026-08-10T08:00:00Z");
  });

  it("бе `hasMore` тугмаи «бештар» умуман нест", () => {
    renderWithLocale(<ConstructionTimeline entries={ENTRIES} />);
    expect(
      screen.queryByRole("button", { name: t("construction.timeline.loadMore") })
    ).not.toBeInTheDocument();
  });

  it("тугмаи «бештар» волидро хабар медиҳад", async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    renderWithLocale(
      <ConstructionTimeline entries={ENTRIES} hasMore onLoadMore={onLoadMore} />
    );
    await user.click(screen.getByRole("button", { name: t("construction.timeline.loadMore") }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("ҳангоми боркунии иловагӣ тугма баста мешавад", () => {
    renderWithLocale(
      <ConstructionTimeline entries={ENTRIES} hasMore onLoadMore={vi.fn()} loadingMore />
    );
    expect(
      screen.getByRole("button", { name: t("construction.common.loadingMore") })
    ).toBeDisabled();
  });
});
