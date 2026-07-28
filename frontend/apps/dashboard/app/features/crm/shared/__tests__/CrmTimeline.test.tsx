// Тестҳои `components/CrmTimeline.tsx`.
//
// ДУ ФАРЗИЯИ АСОСӢ:
//   1. ГУРӮҲБАНДӢ аз рӯи РӮЗИ МАҲАЛЛӢ меравад, на аз рӯи UTC — рӯйдоди соати
//      01:00-и Душанбе набояд ба «дирӯз» афтад. Барои детерминистӣ ҳамаи
//      лаҳзаҳо аз `new Date(сол, моҳ, рӯз, соат)`-и МАҲАЛЛӢ сохта мешаванд,
//      бинобар ин тест дар ҳар минтақаи вақт якхела кор мекунад.
//   2. Сарлавҳаи рӯйдод занҷири фолбэк дорад: тарҷумаи мо -> `summary`-и сервер
//      -> «рӯйдоди номаълум». Калиди хом ҳеҷ гоҳ намоён намешавад.

import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formatDate, translate } from "@buildhub/i18n";
import type { TimelineEvent, TimelineSubject } from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  CrmTimeline,
  groupEventsByDay,
  timelineEventTitle,
} from "../components/CrmTimeline";

const t = (key: string): string => translate("tg", key);

/** «Ҳозир» — 27 июли 2026, соати 15:00 бо вақти МАҲАЛЛӢ. */
const NOW = new Date(2026, 6, 27, 15, 0, 0);

/** Лаҳзаи ISO аз фарқи рӯз ва соати МАҲАЛЛӢ. */
function at(dayOffset: number, hours: number, minutes = 0): string {
  return new Date(
    NOW.getFullYear(),
    NOW.getMonth(),
    NOW.getDate() + dayOffset,
    hours,
    minutes
  ).toISOString();
}

function event(overrides: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    event_type: "lead.created",
    occurred_at: at(0, 12),
    actor: { id: "u-1", display_name: "Карим Раҳимов" },
    subject: { type: "lead", id: "l-1" },
    summary: "Lead сохта шуд",
    metadata: {},
    ...overrides,
  };
}

describe("groupEventsByDay", () => {
  it("рӯйдодҳои як рӯз дар як гурӯҳ ҷамъ мешаванд", () => {
    const days = groupEventsByDay([
      event({ occurred_at: at(0, 9) }),
      event({ occurred_at: at(0, 18) }),
      event({ occurred_at: at(-1, 10) }),
    ]);

    expect(days).toHaveLength(2);
    expect(days[0]?.events).toHaveLength(2);
    expect(days[1]?.events).toHaveLength(1);
  });

  it("тартиби ВУРУД нигоҳ дошта мешавад", () => {
    const days = groupEventsByDay([
      event({ occurred_at: at(-2, 10), event_type: "a" }),
      event({ occurred_at: at(0, 10), event_type: "b" }),
      event({ occurred_at: at(-2, 12), event_type: "c" }),
    ]);

    expect(days.map((day) => day.events.map((item) => item.event_type))).toEqual([
      ["a", "c"],
      ["b"],
    ]);
  });

  it("рӯйдоди соати 01:00-и маҳаллӣ ба ҳамон рӯз меафтад, на ба UTC-рӯз", () => {
    const days = groupEventsByDay([
      event({ occurred_at: at(0, 1) }),
      event({ occurred_at: at(0, 23) }),
    ]);

    expect(days).toHaveLength(1);
  });

  it("санаи вайрон гурӯҳи `unknown` мегирад ва барномаро намешиканад", () => {
    const days = groupEventsByDay([
      event({ occurred_at: "не сана" }),
      event({ occurred_at: "боз не сана" }),
    ]);

    expect(days).toHaveLength(1);
    expect(days[0]?.key).toBe("unknown");
  });

  it("рӯйхати холӣ гурӯҳ намедиҳад", () => {
    expect(groupEventsByDay([])).toEqual([]);
  });
});

describe("timelineEventTitle — занҷири фолбэк", () => {
  it("1) тарҷумаи мо аз рӯи `event_type`", () => {
    const title = timelineEventTitle("tg", event({ event_type: "lead.qualified" }), "фолбэк");
    expect(title).toBe(t("crm.timeline.event.lead.qualified"));
    expect(title).not.toContain("crm.timeline");
  });

  it("тарҷума барои ҳар се забон вуҷуд дорад ва фарқ мекунад", () => {
    const sample = event({ event_type: "lead.qualified" });
    const tg = timelineEventTitle("tg", sample, "фолбэк");
    const ru = timelineEventTitle("ru", sample, "фолбэк");
    const en = timelineEventTitle("en", sample, "фолбэк");
    expect(new Set([tg, ru, en]).size).toBe(3);
  });

  it("2) `summary`-и сервер, вақте навъи рӯйдод НАВ аст", () => {
    const title = timelineEventTitle(
      "tg",
      event({ event_type: "lead.brand_new_event", summary: "Матни сервер" }),
      "фолбэк"
    );
    expect(title).toBe("Матни сервер");
  });

  it("3) матни «номаълум», вақте ҳатто `summary` холист", () => {
    const title = timelineEventTitle(
      "tg",
      event({ event_type: "lead.brand_new_event", summary: "   " }),
      t("crm.timeline.unknownEvent")
    );
    expect(title).toBe(t("crm.timeline.unknownEvent"));
    expect(title).not.toContain("brand_new_event");
  });
});

describe("CrmTimeline — гурӯҳбандӣ аз рӯи рӯз", () => {
  it("сарлавҳаҳои «Имрӯз» ва «Дирӯз» истифода мешаванд", () => {
    renderWithLocale(
      <CrmTimeline
        events={[
          event({ occurred_at: at(0, 12), event_type: "lead.created" }),
          event({ occurred_at: at(-1, 12), event_type: "lead.assigned" }),
        ]}
        now={NOW}
      />
    );

    expect(screen.getByRole("heading", { name: t("crm.common.today") })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: t("crm.common.yesterday") })).toBeInTheDocument();
  });

  it("рӯзҳои дуртар санаи пурра мегиранд", () => {
    const iso = at(-5, 12);
    renderWithLocale(<CrmTimeline events={[event({ occurred_at: iso })]} now={NOW} />);

    expect(
      screen.getByRole("heading", { name: formatDate("tg", iso) })
    ).toBeInTheDocument();
  });

  it("рӯйдодҳои як рӯз зери ЯК сарлавҳа мемонанд", () => {
    renderWithLocale(
      <CrmTimeline
        events={[
          event({ occurred_at: at(0, 9), event_type: "lead.created" }),
          event({ occurred_at: at(0, 18), event_type: "lead.assigned" }),
        ]}
        now={NOW}
      />
    );

    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(3);
  });
});

describe("CrmTimeline — мазмуни сатр", () => {
  it("сарлавҳа, навъи объект ва иҷрокунандаро нишон медиҳад", () => {
    renderWithLocale(
      <CrmTimeline
        events={[
          event({
            event_type: "lead.qualified",
            summary: "Lead тасдиқ шуд",
            actor: { id: "u-1", display_name: "Карим Раҳимов" },
          }),
        ]}
        now={NOW}
      />
    );

    expect(screen.getByText(t("crm.timeline.event.lead.qualified"))).toBeInTheDocument();
    expect(screen.getByText(t("crm.timeline.subject.lead"))).toBeInTheDocument();
    expect(screen.getByText("Карим Раҳимов")).toBeInTheDocument();
  });

  it("рӯйдоди системавӣ иҷрокунандаи «Система» мегирад", () => {
    renderWithLocale(<CrmTimeline events={[event({ actor: null })]} now={NOW} />);
    expect(screen.getByText(t("crm.timeline.actorSystem"))).toBeInTheDocument();
  });

  it("`summary`-и такрорӣ ду бор чоп намешавад", () => {
    const title = t("crm.timeline.event.lead.qualified");
    renderWithLocale(
      <CrmTimeline
        events={[event({ event_type: "lead.qualified", summary: title })]}
        now={NOW}
      />
    );

    expect(screen.getAllByText(title)).toHaveLength(1);
  });

  it("`summary`-и иловагӣ ҳамчун сатри ҷудо намоён мешавад", () => {
    renderWithLocale(
      <CrmTimeline
        events={[
          event({ event_type: "lead.qualified", summary: "Тафсилоти иловагии сервер" }),
        ]}
        now={NOW}
      />
    );

    expect(screen.getByText("Тафсилоти иловагии сервер")).toBeInTheDocument();
    expect(screen.getByText(t("crm.timeline.event.lead.qualified"))).toBeInTheDocument();
  });

  it("вақти нисбӣ бо `<time datetime>` дода мешавад", () => {
    const iso = at(0, 12);
    const { container } = renderWithLocale(
      <CrmTimeline events={[event({ occurred_at: iso })]} now={NOW} />
    );

    const time = container.querySelector("time");
    expect(time).not.toBeNull();
    expect(time?.getAttribute("datetime")).toBe(new Date(iso).toISOString());
  });

  it("`subjectHref` истиноди объектро месозад", () => {
    const subjectHref = vi.fn((subject: TimelineSubject) => `/crm/leads/${subject.id}`);
    renderWithLocale(
      <CrmTimeline
        events={[event({ event_type: "lead.qualified", subject: { type: "lead", id: "l-42" } })]}
        subjectHref={subjectHref}
        now={NOW}
      />
    );

    const link = screen.getByRole("link", {
      name: t("crm.timeline.event.lead.qualified"),
    });
    expect(link).toHaveAttribute("href", "/crm/leads/l-42");
    expect(subjectHref).toHaveBeenCalledWith({ type: "lead", id: "l-42" });
  });

  it("`subjectHref`-и `null` истинод намесозад", () => {
    renderWithLocale(
      <CrmTimeline events={[event()]} subjectHref={() => null} now={NOW} />
    );
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});

describe("CrmTimeline — ҳолатҳо", () => {
  it("боркунӣ бе рӯйдод скелетро нишон медиҳад", () => {
    renderWithLocale(<CrmTimeline events={[]} loading now={NOW} />);
    expect(screen.getByRole("status")).toHaveTextContent(t("crm.common.loading"));
  });

  it("рӯйхати холӣ матни махсуси timeline-ро медиҳад", () => {
    renderWithLocale(<CrmTimeline events={[]} now={NOW} />);

    expect(screen.getByText(t("crm.timeline.empty"))).toBeInTheDocument();
    expect(screen.getByText(t("crm.timeline.emptyHint"))).toBeInTheDocument();
  });

  it("матни холии ошкоро аз пешфарз болотар аст", () => {
    renderWithLocale(
      <CrmTimeline events={[]} emptyTitle="Барои ин lead рӯйдод нест" now={NOW} />
    );
    expect(screen.getByText("Барои ин lead рӯйдод нест")).toBeInTheDocument();
  });

  it("хато паём ва тугмаи такрор медиҳад", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    renderWithLocale(
      <CrmTimeline events={[]} error="Лента бор нашуд" onRetry={onRetry} now={NOW} />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Лента бор нашуд");
    await user.click(screen.getByRole("button", { name: t("crm.common.retry") }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("хато аз рӯйдодҳо болотар аст", () => {
    renderWithLocale(<CrmTimeline events={[event()]} error="Хато" now={NOW} />);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("тугмаи «рӯйдодҳои қаблӣ» танҳо бо `hasMore` ва `onLoadMore` пайдо мешавад", async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();

    renderWithLocale(
      <CrmTimeline events={[event()]} hasMore onLoadMore={onLoadMore} now={NOW} />
    );

    await user.click(screen.getByRole("button", { name: t("crm.timeline.loadMore") }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("бе `hasMore` тугма нест", () => {
    renderWithLocale(<CrmTimeline events={[event()]} onLoadMore={vi.fn()} now={NOW} />);
    expect(screen.queryByRole("button", { name: t("crm.timeline.loadMore") })).toBeNull();
  });

  it("ҳангоми боркунии иловагӣ тугма баста мешавад", () => {
    renderWithLocale(
      <CrmTimeline events={[event()]} hasMore onLoadMore={vi.fn()} loadingMore now={NOW} />
    );

    const button = screen.getByRole("button", { name: t("crm.common.loadingMore") });
    expect(button).toBeDisabled();
  });
});

describe("CrmTimeline — дастрасӣ", () => {
  it("минтақаи лента номи дастрас дорад", () => {
    renderWithLocale(<CrmTimeline events={[event()]} now={NOW} />);

    const section = screen.getByRole("region", { name: t("crm.timeline.title") });
    expect(section).toBeInTheDocument();
  });

  it("рӯйдодҳо дар рӯйхати мураттаб (`ol`) мемонанд", () => {
    const { container } = renderWithLocale(
      <CrmTimeline
        events={[event({ occurred_at: at(0, 9) }), event({ occurred_at: at(-1, 9) })]}
        now={NOW}
      />
    );

    const outer = container.querySelector("ol");
    expect(outer).not.toBeNull();
    // Ҳар рӯз рӯйхати дохилии худро дорад.
    expect(outer?.querySelectorAll("ol")).toHaveLength(2);
  });

  it("нуқтаҳои ранга аз a11y-tree пинҳонанд", () => {
    const { container } = renderWithLocale(<CrmTimeline events={[event()]} now={NOW} />);

    const decorations = container.querySelectorAll('[aria-hidden="true"]');
    expect(decorations.length).toBeGreaterThan(0);
  });

  it("сарлавҳаи рӯз дараҷаи 3 дорад (зери `<h1>`-и саҳифа)", () => {
    renderWithLocale(<CrmTimeline events={[event()]} now={NOW} />);

    const heading = screen.getByRole("heading", { level: 3 });
    expect(heading).toHaveTextContent(t("crm.common.today"));
  });

  it("ҳар навъи объект нишонаи худро мегирад", () => {
    renderWithLocale(
      <CrmTimeline
        events={[
          event({ subject: { type: "reservation", id: "r-1" }, event_type: "reservation.created" }),
          event({
            subject: { type: "showing", id: "s-1" },
            event_type: "showing.scheduled",
            occurred_at: at(0, 13),
          }),
        ]}
        now={NOW}
      />
    );

    const list = screen.getByRole("region", { name: t("crm.timeline.title") });
    expect(within(list).getByText(t("crm.timeline.subject.reservation"))).toBeInTheDocument();
    expect(within(list).getByText(t("crm.timeline.subject.showing"))).toBeInTheDocument();
  });
});
