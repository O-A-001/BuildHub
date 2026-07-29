// Регрессия: филтри навъи рӯйдоди лента.
//
// КАМБУДИИ ВОҚЕӢ, ки ин тест мебандад: `GET /crm/timeline/` аз рӯзи аввал
// `event_type`-ро дастгирӣ мекунад ва дар пакети тарҷума калидҳои
// `crm.timeline.filterByType`/`crm.timeline.allTypes` тайёр меистоданд — вале
// ҳеҷ саҳифа филтрро render намекард. Лентаи контакти фаъол ба рӯйхати
// садҳосатраи филтрнашаванда табдил меёфт.
//
// ДУ ШАРТИ АСОСӢ:
//   1. рӯйхати навъҳо аз ПАКЕТИ ТАРҶУМА сохта мешавад, на аз массиви
//      сахткодшуда — вагарна ҳар коди нави `timeline.py` хомӯшона гум мешуд;
//   2. локатори қарордод `crm-timeline-filter-event_type` дар худи `<select>`
//      меистад ва матн ҳеҷ ҷо сахткод намешавад.

import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { localeKeys, translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { CrmTimelineFilters } from "../components/CrmTimelineFilters";

const t = (key: string): string => translate("tg", key);

/** Ҳамаи кодҳои рӯйдод, ки пакети тарҷума медонад. */
const EVENT_CODES = localeKeys("tg")
  .filter((key) => key.startsWith("crm.timeline.event."))
  .map((key) => key.slice("crm.timeline.event.".length));

describe("CrmTimelineFilters", () => {
  it("рӯйхати навъҳоро аз пакети тарҷума месозад", () => {
    renderWithLocale(
      <CrmTimelineFilters eventType="" onEventTypeChange={() => undefined} />
    );

    const select = screen.getByTestId("crm-timeline-filter-event_type");
    // «Ҳама навъҳо» + ҳар коди маълум.
    expect(select.querySelectorAll("option")).toHaveLength(EVENT_CODES.length + 1);
    expect(EVENT_CODES.length).toBeGreaterThan(20);

    // Ҳар вариант ҚИМАТИ мошинӣ ва МАТНИ тарҷумашуда дорад.
    for (const code of ["lead.converted", "showing.completed", "contact.created"]) {
      expect(EVENT_CODES).toContain(code);
      const option = select.querySelector(`option[value="${code}"]`);
      expect(option, `вариант барои «${code}» бояд бошад`).not.toBeNull();
      expect(option?.textContent).toBe(t(`crm.timeline.event.${code}`));
      // Коди хом ҳеҷ гоҳ ҳамчун матн дида намешавад.
      expect(option?.textContent).not.toBe(code);
    }
  });

  it("интихобро ҳамчун коди мошинӣ бармегардонад", async () => {
    const onChange = vi.fn();
    renderWithLocale(
      <CrmTimelineFilters eventType="" onEventTypeChange={onChange} />
    );

    await userEvent.selectOptions(
      screen.getByTestId("crm-timeline-filter-event_type"),
      "lead.assigned"
    );
    expect(onChange).toHaveBeenCalledWith("lead.assigned");
  });

  it("филтри фаъолро мешуморад ва тоза карданро пешниҳод мекунад", async () => {
    const onChange = vi.fn();
    renderWithLocale(
      <CrmTimelineFilters eventType="lead.assigned" onEventTypeChange={onChange} />
    );

    const details = document.querySelector("details");
    expect(details).not.toBeNull();
    expect(details?.getAttribute("data-active-filters")).toBe("1");

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.clearFilters") }));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("баъди hydration `data-hydrated=\"true\"` мегузорад", () => {
    renderWithLocale(
      <CrmTimelineFilters eventType="" onEventTypeChange={() => undefined} />
    );
    expect(document.querySelector("details")).toHaveAttribute("data-hydrated", "true");
  });
});
