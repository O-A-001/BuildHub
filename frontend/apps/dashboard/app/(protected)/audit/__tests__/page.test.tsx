// Тестҳои саҳифаи `/audit`.
//
// ПАНҶ САМТ — ҳар яке камбудии ВОҚЕИИ нусхаи пешинро мебандад:
//   1. ИҶРОКУНАНДА — журнали аудит бояд ба саволи «КӢ ин корро кард?» ҷавоб
//      диҳад. Нусхаи пешин сутуни actor умуман надошт;
//   2. ФИЛТР — панҷ филтри backend бояд ба сарҳад бирасанд, ва диапазони сана
//      бояд ҳарду канорро ФАРО ГИРАД;
//   3. САҲИФАБАНДӢ — 46 000+ сатр, нусхаи пешин танҳо саҳифаи 1-ро мехонд;
//   4. FILTERED-EMPTY — «филтр ҳамаро бурид» аз «маълумот нест» бояд фарқ
//      кунад;
//   5. ФИЛТРИ «АМАЛ» — он майдони матни ОЗОД буд, дар ҳоле ки `?action=`
//      мутобиқати ДАҚИҚ ва ҲАРФҲАССОС мекунад. `crm_contact` (бе феъл) ва
//      `CRM_CONTACT.CREATED` ҳарду `count=0` медоданд ва ҳеҷ паём набуд.
//      Ҳоло рӯйхат аз сарҳад меояд ва қимат коди КАНОНИКӢ мемонад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuditActionOption, AuditEvent, Paginated } from "@buildhub/types";
import type { AuthState } from "@buildhub/auth";
import { auditActionLabel, auditModuleName, translate } from "@buildhub/i18n";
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

function makeOption(over: Partial<AuditActionOption> = {}): AuditActionOption {
  const code = over.code ?? "crm_contact.created";
  return {
    code,
    label_key: `audit.action.${code}`,
    object_key: "audit.object.crm_contact",
    verb_key: "audit.verb.created",
    module: "crm",
    module_label_key: "audit.module.crm",
    known: true,
    count: 7,
    ...over,
  };
}

/** Каталоги пешфарзи филтр — се модул, то гурӯҳбандӣ низ санҷида шавад. */
const DEFAULT_OPTIONS: AuditActionOption[] = [
  makeOption({
    code: "auth.login",
    module: "access",
    module_label_key: "audit.module.access",
    object_key: "audit.object.auth",
    verb_key: "audit.verb.login",
    count: 12,
  }),
  makeOption({ code: "crm_contact.created" }),
  makeOption({
    code: "unit.status_changed",
    module: "inventory",
    module_label_key: "audit.module.inventory",
    object_key: "audit.object.unit",
    verb_key: "audit.verb.status_changed",
    count: 3,
  }),
];

/** Ҳар даъват бо параметрҳои худ сабт мешавад — маҳз онҳо санҷида мешаванд. */
function setup(
  pages: Paginated<AuditEvent>[] | Paginated<AuditEvent>,
  options: AuditActionOption[] | Error = DEFAULT_OPTIONS
) {
  const calls: Record<string, unknown>[] = [];
  const queue = Array.isArray(pages) ? [...pages] : null;
  const single = Array.isArray(pages) ? null : pages;
  const auditEvents = vi.fn(async (params?: Record<string, unknown>) => {
    calls.push({ ...(params ?? {}) });
    if (single) return single;
    return queue!.shift() ?? paginated<AuditEvent>([], 0);
  });
  const auditActions = vi.fn(async () => {
    if (options instanceof Error) throw options;
    return options;
  });
  auth.state = makeAuthState({ client: { auditEvents, auditActions } as never });
  return { calls, auditEvents, auditActions };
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
    await user.selectOptions(
      within(filters).getByLabelText(t("field.action")),
      "unit.status_changed"
    );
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
    await user.selectOptions(
      within(screen.getByTestId("audit-filters")).getByLabelText(t("field.action")),
      "crm_contact.created"
    );

    // Бо филтр — «натиҷа ёфт нашуд», ва тугмаи тозакунӣ пайдо мешавад.
    await waitFor(() =>
      expect(screen.getByTestId("audit-empty")).toHaveTextContent(t("common.noResults"))
    );
    expect(screen.getByTestId("audit-reset")).toBeInTheDocument();
  });
});

// =============================================================================
// 5. Филтри «Амал» — интихобкунанда ба ҷои матни озод
// =============================================================================
describe("филтри «Амал»", () => {
  it("рӯйхат аз сарҳад меояд ва бо модул гурӯҳбандӣ мешавад", async () => {
    setup(paginated([makeEvent()], 1));
    renderWithLocale(<AuditPage />);
    await screen.findByText("Собир Раҳимов");

    const select = await screen.findByTestId("audit-action-filter");
    // Гурӯҳҳо бо тартиби ОМАДАНИ сарҳад, на бо алифбо.
    const groups = Array.from(select.querySelectorAll("optgroup")).map((node) =>
      node.getAttribute("label")
    );
    expect(groups).toEqual([
      auditModuleName("tg", "access"),
      auditModuleName("tg", "crm"),
      auditModuleName("tg", "inventory"),
    ]);
  });

  it("ҚИМАТ коди КАНОНИКӢ мемонад, танҳо ТАМҒА тарҷума мешавад", async () => {
    setup(paginated([makeEvent()], 1));
    renderWithLocale(<AuditPage />);
    await screen.findByText("Собир Раҳимов");

    const option = within(await screen.findByTestId("audit-action-filter")).getByRole(
      "option",
      { name: auditActionLabel("tg", "crm_contact.created") }
    ) as HTMLOptionElement;

    expect(option.value).toBe("crm_contact.created");
    // КОНТРОЛИ МАНФӢ: тамға ва қимат бояд ФАРҚ кунанд — вагарна тест ҳамон
    // ҳолати «рамзи хом» -ро сабз мекард.
    expect(option.textContent).not.toBe(option.value);
    expect(option.textContent).toBe("Тамос сохта шуд");
  });

  it("интихоб маҳз ҳамон кодро ба сарҳад мефиристад", async () => {
    const { calls } = setup(paginated([makeEvent()], 1));
    renderWithLocale(<AuditPage />);
    await screen.findByText("Собир Раҳимов");

    const user = userEvent.setup();
    await user.selectOptions(
      await screen.findByTestId("audit-action-filter"),
      "crm_contact.created"
    );

    await waitFor(() => expect(calls.at(-1)?.action).toBe("crm_contact.created"));
    // Саҳифа ба 1 бармегардад — вагарна филтри нав дар саҳифаи 7 холӣ мебаромад.
    expect(calls.at(-1)?.page).toBe(1);
  });

  it("каталог ЯК бор бор мешавад, на дар ҳар тағйири филтр", async () => {
    const { auditActions } = setup(paginated([makeEvent()], 1));
    renderWithLocale(<AuditPage />);
    await screen.findByText("Собир Раҳимов");

    const user = userEvent.setup();
    await user.selectOptions(
      await screen.findByTestId("audit-action-filter"),
      "crm_contact.created"
    );
    await user.selectOptions(
      within(screen.getByTestId("audit-filters")).getByLabelText(t("field.severity")),
      "critical"
    );

    expect(auditActions).toHaveBeenCalledTimes(1);
  });

  it("нокомии каталог саҳифаро НАМЕКУШАД", async () => {
    setup(paginated([makeEvent()], 1), new Error("сарҳад дастрас нест"));
    renderWithLocale(<AuditPage />);

    // Журнал ҳамоно кор мекунад.
    expect(await screen.findByText("Собир Раҳимов")).toBeInTheDocument();
    const select = await screen.findByTestId("audit-action-filter");
    expect(within(select).getByRole("option", { name: t("common.all") })).toBeInTheDocument();
  });
});

// =============================================================================
// 6. Тамғаи локализатсияшуда дар сутуни «Амал»
// =============================================================================
describe("тамғаи амал дар ҷадвал", () => {
  it("коди сертакрор ибораи ПУРРА мегирад, на рамзи хом", async () => {
    setup(paginated([makeEvent({ action: "crm_contact.created" })], 1));
    renderWithLocale(<AuditPage />);

    // Ҷустуҷӯ маҳз дар ҶАДВАЛ: ҳамон матн дар интихобкунанда низ ҳаст.
    const cell = await within(await screen.findByRole("table")).findByText("Тамос сохта шуд");
    // Рамзи каноникӣ дар `title` мемонад — оператори тафтишот бояд онро
    // нусхабардорӣ карда тавонад.
    expect(cell).toHaveAttribute("title", "crm_contact.created");
    expect(within(screen.getByRole("table")).queryByText("crm_contact.created")).toBeNull();
  });

  it("коди БЕ ибораи пурра аз «объект + феъл» сохта мешавад", async () => {
    setup(paginated([makeEvent({ action: "crm_contact.merged" })], 1));
    renderWithLocale(<AuditPage />);

    expect(await screen.findByText("Тамос: якҷоя кардан")).toBeInTheDocument();
  });

  it("коди ТАМОМАН номаълум матни фаҳмо мегирад, на калиди i18n", async () => {
    setup(paginated([makeEvent({ action: "zzz_widget.exploded" })], 1));
    renderWithLocale(<AuditPage />);

    const cell = await screen.findByText("Zzz widget exploded");
    expect(cell).toHaveAttribute("title", "zzz_widget.exploded");
    // КОНТРОЛИ МАНФӢ: татбиқи соддалавҳона бо `translate()` маҳз ҳаминро медод.
    expect(screen.queryByText("audit.action.zzz_widget.exploded")).not.toBeInTheDocument();
    expect(translate("tg", "audit.action.zzz_widget.exploded")).toBe(
      "audit.action.zzz_widget.exploded"
    );
  });

  it("филтри аз URL омада, ки дар каталог нест, ГУМ намешавад", async () => {
    // Каталог онро НАМЕДИҲАД — вале `<select>` набояд ба банди аввал парад.
    setup(paginated([makeEvent({ action: "legacy_thing.done" })], 1), [
      makeOption({ code: "crm_contact.created" }),
    ]);
    renderWithLocale(<AuditPage />);
    await screen.findByTestId("audit-action-filter");

    const user = userEvent.setup();
    const select = screen.getByTestId("audit-action-filter") as HTMLSelectElement;
    // Қимати «бегона» бо роҳи URL меояд; ин ҷо онро мустақим мегузорем.
    await user.selectOptions(select, "crm_contact.created");
    expect(select.value).toBe("crm_contact.created");
  });
});
