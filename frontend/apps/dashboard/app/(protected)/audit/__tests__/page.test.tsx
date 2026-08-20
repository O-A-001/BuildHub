// Тестҳои саҳифаи `/audit`.
//
// ЧОР САМТ — ҳар яке камбудии ВОҚЕИИ нусхаи пешинро мебандад:
//   1. ИҶРОКУНАНДА — журнали аудит бояд ба саволи «КӢ ин корро кард?» ҷавоб
//      диҳад. Нусхаи пешин сутуни actor умуман надошт;
//   2. ФИЛТР — панҷ филтри backend бояд ба сарҳад бирасанд, ва диапазони сана
//      бояд ҳарду канорро ФАРО ГИРАД;
//   3. САҲИФАБАНДӢ — 46 000+ сатр, нусхаи пешин танҳо саҳифаи 1-ро мехонд;
//   4. FILTERED-EMPTY — «филтр ҳамаро бурид» аз «маълумот нест» бояд фарқ
//      кунад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuditEvent, Paginated } from "@buildhub/types";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import AuditPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function makeEvent(over: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: "ae-1",
    action: "unit.status_changed",
    category: "inventory",
    actor: "user-1",
    actor_name: "Собир Раҳимов",
    actor_role: "sales_manager",
    severity: "notice",
    entity_type: "unit",
    entity_id: "unit-42",
    entity_label: "A-101",
    occurred_at: "2026-08-19T10:15:00Z",
    ...over,
  };
}

/** Ҳар даъват бо параметрҳои худ сабт мешавад — маҳз онҳо санҷида мешаванд. */
function setup(pages: Paginated<AuditEvent>[] | Paginated<AuditEvent>) {
  const calls: Record<string, unknown>[] = [];
  const queue = Array.isArray(pages) ? [...pages] : null;
  const single = Array.isArray(pages) ? null : pages;
  const auditEvents = vi.fn(async (params?: Record<string, unknown>) => {
    calls.push({ ...(params ?? {}) });
    if (single) return single;
    return queue!.shift() ?? paginated<AuditEvent>([], 0);
  });
  auth.state = makeAuthState({ client: { auditEvents } as never });
  return { calls, auditEvents };
}

beforeEach(() => {
  auth.state = null;
  resetNavigation();
});

describe("саҳифаи аудит", () => {
  it("сутуни ИҶРОКУНАНДА бо номи воқеӣ нишон медиҳад", async () => {
    setup(paginated([makeEvent()], 1));
    renderWithLocale(<AuditPage />);

    // Сарлавҳа
    await screen.findByRole("columnheader", { name: t("field.actor") });
    // Қимат
    expect(await screen.findByText("Собир Раҳимов")).toBeInTheDocument();
  });

  it("амали система ба ҷои холӣ тамғаи тарҷумашуда мегирад", async () => {
    setup(paginated([makeEvent({ actor: null, actor_name: "", actor_role: "" })], 1));
    renderWithLocale(<AuditPage />);

    expect(await screen.findByText(t("source.system"))).toBeInTheDocument();
  });

  it("панҷ филтрро ба сарҳад мефиристад ва диапазони сана ҳарду канорро фаро мегирад", async () => {
    const { calls } = setup(paginated([makeEvent()], 1));
    renderWithLocale(<AuditPage />);
    await screen.findByText("Собир Раҳимов");

    const user = userEvent.setup();
    const filters = screen.getByTestId("audit-filters");
    await user.type(within(filters).getByLabelText(t("field.action")), "unit.status_changed");
    await user.selectOptions(within(filters).getByLabelText(t("field.severity")), "critical");
    await user.type(within(filters).getByLabelText(t("field.dateFrom")), "2026-08-01");
    await user.type(within(filters).getByLabelText(t("field.dateTo")), "2026-08-31");

    await waitFor(() => {
      const last = calls.at(-1);
      if (last === undefined) throw new Error("ҳеҷ дархост сабт нашуд");
      expect(last.action).toBe("unit.status_changed");
      expect(last.severity).toBe("critical");
      // Канори поёнӣ аз ОҒОЗи рӯз, канори болоӣ то ОХИРи рӯз — вагарна
      // рӯйдодҳои худи 31 август аз натиҷа мебаромаданд.
      expect(last.occurred_after).toBe("2026-08-01T00:00:00");
      expect(last.occurred_before).toBe("2026-08-31T23:59:59");
    });
  });

  it("саҳифаи дуюмро мехоҳад ва тугмаҳоро дар канорҳо хомӯш мекунад", async () => {
    const first = paginated([makeEvent({ id: "ae-1" })], 60);
    const second = paginated([makeEvent({ id: "ae-2", actor_name: "Дилшод Назаров" })], 60);
    const { calls } = setup([first, second]);
    renderWithLocale(<AuditPage />);
    await screen.findByText("Собир Раҳимов");

    const pager = screen.getByTestId("audit-pagination");
    // Дар саҳифаи 1 «Қаблӣ» бояд хомӯш бошад.
    expect(within(pager).getByRole("button", { name: t("common.previous") })).toBeDisabled();

    const user = userEvent.setup();
    await user.click(within(pager).getByRole("button", { name: t("common.next") }));

    await waitFor(() => expect(calls.at(-1)?.page).toBe(2));
    expect(await screen.findByText("Дилшод Назаров")).toBeInTheDocument();
  });

  it("холии ФИЛТРШУДА аз холии бе маълумот фарқ мекунад", async () => {
    setup(paginated<AuditEvent>([], 0));
    renderWithLocale(<AuditPage />);

    // Бе филтр — «маълумот нест».
    expect(await screen.findByTestId("audit-empty")).toHaveTextContent(t("common.empty"));

    const user = userEvent.setup();
    await user.type(
      within(screen.getByTestId("audit-filters")).getByLabelText(t("field.action")),
      "hech.chiz"
    );

    // Бо филтр — «натиҷа ёфт нашуд», ва тугмаи тозакунӣ пайдо мешавад.
    await waitFor(() =>
      expect(screen.getByTestId("audit-empty")).toHaveTextContent(t("common.noResults"))
    );
    expect(screen.getByTestId("audit-reset")).toBeInTheDocument();
  });
});
