// График ва алтернативаи ҶАДВАЛИИ он — §28.
//
// ФАРЗИЯИ АСОСӢ: ҳамон маълумот дар ҳарду намуд ДАСТРАС аст. Хатҳои ранга
// `aria-hidden` мебошанд ва ҳеҷ маънои ЯГОНА надоранд — санаҳо, ҳолати хатар ва
// захираи вақт ҳамеша матн мебошанд.

import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ScheduleTimeline } from "../components/ScheduleTimeline";
import { buildTimelineRows, timelineBounds } from "../timeline";
import { baselineRow, criticalPathNode, entry } from "./fixtures";

const t = (key: string): string => translate("tg", key);
const TODAY = "2026-03-15";

const ROWS = buildTimelineRows({
  entries: [
    entry({
      id: "e1",
      node: "n1",
      code: "1.1",
      name: "Кофтани пой",
      planned_start: "2026-03-01",
      planned_end: "2026-03-10",
      deadline: "2026-03-10",
      duration_days: 8,
    }),
    entry({
      id: "e2",
      node: "n2",
      code: "1.2",
      name: "Фундамент",
      planned_start: "2026-03-11",
      planned_end: "2026-03-25",
      duration_days: 11,
    }),
  ],
  criticalPath: [
    criticalPathNode({ node_id: "n2", is_critical: true, total_float_days: 0 }),
  ],
  baselineRows: [
    baselineRow({
      node_id: "n2",
      baseline_start: "2026-03-08",
      baseline_end: "2026-03-20",
      finish_variance_days: 5,
    }),
  ],
  today: TODAY,
});

function renderTimeline(
  overrides: Partial<React.ComponentProps<typeof ScheduleTimeline>> = {}
) {
  const props: React.ComponentProps<typeof ScheduleTimeline> = {
    rows: ROWS,
    bounds: timelineBounds(ROWS),
    view: "timeline",
    today: TODAY,
    baselineActive: false,
    filtered: false,
    canPlan: true,
    canArchive: true,
    busy: false,
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
  renderWithLocale(<ScheduleTimeline {...props} />);
  return props;
}

describe("ScheduleTimeline — намуди график", () => {
  it("матни сатрро дар график низ нигоҳ медорад (код, ном, санаҳо)", () => {
    renderTimeline();
    const row = document.querySelector('li[data-row-id="e1"]') as HTMLElement;
    expect(within(row).getByText("1.1")).toBeInTheDocument();
    expect(within(row).getByText("Кофтани пой")).toBeInTheDocument();
    expect(row.textContent).toContain("2026-03-01");
    expect(row.textContent).toContain("2026-03-10");
  });

  // Хатҳо ТАКРОРи визуалии ҳамон рақамҳоянд — барои screen reader онҳо шавқовар
  // нестанд ва ҳатто гумроҳ мекунанд.
  it("худи хатҳоро аз дарахти дастрасӣ пинҳон мекунад", () => {
    renderTimeline();
    const bar = document.querySelector('[data-bar="planned"]');
    expect(bar).not.toBeNull();
    expect(bar?.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("ба корбар мегӯяд, ки ҳамон маълумот дар намуди ҷадвал ҳаст", () => {
    renderTimeline();
    expect(screen.getByText(t("construction.schedule.timelineHint"))).toBeInTheDocument();
  });

  // Бе шкала як сантиметри график маънои номаълум дорад.
  it("шкалаи санаҳоро бо саршавӣ ва анҷом нишон медиҳад", () => {
    renderTimeline();
    expect(screen.getByText("2026-03-01")).toBeInTheDocument();
    expect(screen.getByText("2026-03-25")).toBeInTheDocument();
  });

  it("бе ягон сана графикро НАМЕсозад", () => {
    renderTimeline({ bounds: null });
    expect(document.querySelector('li[data-row-id="e1"]')).toBeNull();
    expect(screen.getByText(t("construction.schedule.emptyTitle"))).toBeInTheDocument();
  });
});

describe("ScheduleTimeline — намуди ҷадвал (алтернативаи ҳатмӣ)", () => {
  it("ҳамаи санаҳоро ҳамчун МАТН медиҳад", () => {
    renderTimeline({ view: "table" });
    const row = document.querySelector('tr[data-row-id="e1"]') as HTMLElement;
    expect(within(row).getByText("2026-03-01")).toBeInTheDocument();
    expect(within(row).getAllByText("2026-03-10").length).toBeGreaterThan(0);
  });

  it("«сана нест»-ро бо матни фаҳмо иваз мекунад, на бо ҳуҷайраи холӣ", () => {
    renderTimeline({ view: "table" });
    const row = document.querySelector('tr[data-row-id="e1"]') as HTMLElement;
    expect(within(row).getAllByText(t("construction.common.notSet")).length).toBeGreaterThan(0);
  });

  it("захираи вақтро аз critical path нишон медиҳад ва набудани онро пинҳон намекунад", () => {
    renderTimeline({ view: "table" });
    const withFloat = document.querySelector('tr[data-row-id="e2"]') as HTMLElement;
    expect(within(withFloat).getByText("0")).toBeInTheDocument();
  });

  // Сутунҳои baseline ТАНҲО ҳангоми муқоисаи фаъол пайдо мешаванд: ҳуҷайраи
  // холии доимӣ ба корбар мегуфт, ки маълумот гум шудааст.
  it("сутунҳои baseline-ро танҳо ҳангоми муқоиса илова мекунад", () => {
    renderTimeline({ view: "table" });
    expect(
      screen.queryByRole("columnheader", {
        name: t("construction.analytics.baseline.row.finishVariance"),
      })
    ).toBeNull();

    renderTimeline({ view: "table", baselineActive: true });
    expect(
      screen.getByRole("columnheader", {
        name: t("construction.analytics.baseline.row.finishVariance"),
      })
    ).toBeInTheDocument();
    // Ду render дар як тест: сатри ДУЮМ (охирин) ба намуди бо муқоиса тааллуқ
    // дорад — `querySelector` ҳамеша аввалинро мегирад ва натиҷаро гумроҳ
    // мекард.
    const rows = document.querySelectorAll('tr[data-row-id="e2"]');
    const row = rows[rows.length - 1] as HTMLElement;
    expect(within(row).getByText("2026-03-20")).toBeInTheDocument();
    expect(within(row).getByText("5")).toBeInTheDocument();
  });
});

describe("ScheduleTimeline — хатар ва амалҳо", () => {
  it("ҳолати хатарро ҳам ҳамчун МАТН ва ҳам дар `data-risk` медиҳад", () => {
    renderTimeline();
    const overdue = document.querySelector('li[data-row-id="e1"]') as HTMLElement;
    expect(overdue).toHaveAttribute("data-risk", "overdue");
    expect(within(overdue).getByText(t("construction.schedule.risk.overdue"))).toBeInTheDocument();
  });

  it("сатри роҳи критикиро ишора мекунад", () => {
    renderTimeline();
    const critical = document.querySelector('li[data-row-id="e2"]') as HTMLElement;
    expect(critical).toHaveAttribute("data-critical", "true");
    expect(
      within(critical).getByText(t("construction.analytics.criticalPath.field.isCritical"))
    ).toBeInTheDocument();
  });

  it("бе иҷозат тугмаҳои амалро УМУМАН render намекунад", () => {
    renderTimeline({ canPlan: false, canArchive: false });
    expect(screen.queryByRole("button", { name: t("construction.common.edit") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("construction.common.delete") })).toBeNull();
  });

  it("тугмаи таҳрир маҳз ҳамон сатрро медиҳад", async () => {
    const user = userEvent.setup();
    const props = renderTimeline();
    const row = document.querySelector('li[data-row-id="e2"]') as HTMLElement;
    await user.click(within(row).getByRole("button", { name: t("construction.common.edit") }));
    expect(props.onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "e2" }));
  });

  it("ҳангоми mutation-и парвозкунанда тугмаҳоро хомӯш мекунад", () => {
    renderTimeline({ busy: true });
    expect(screen.getAllByRole("button", { name: t("construction.common.edit") })[0]).toBeDisabled();
  });

  it("ҳолати «натиҷа нест»-ро аз «ҳанӯз холӣ» ҷудо мекунад", () => {
    renderTimeline({ rows: [], filtered: true });
    expect(screen.getByText(t("construction.common.noResults"))).toBeInTheDocument();

    renderTimeline({ rows: [], filtered: false });
    expect(screen.getByText(t("construction.schedule.emptyTitle"))).toBeInTheDocument();
  });
});
