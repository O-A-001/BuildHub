// Тестҳои саҳифаи рӯйхати deal-ҳо.
//
// Чор самт:
//   1. ҲОЛАТҲО — боркунӣ / сатрҳо / холӣ / хато / дастрасӣ нест;
//   2. МАЪЛУМОТИ НАМОИШӢ аз ҳамон як дархост меояд (ҳеҷ N+1);
//   3. ФИЛТРҲО ҳам ба URL ва ҳам ба параметри ВОҚЕИИ дархост мерасанд;
//   4. ФОРМАТИ Decimal — маблағ ҳеҷ гоҳ ҳамчун сатри хом намоиш дода намешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { formatMoney, translate } from "@buildhub/i18n";
import type { OpportunityListItem, Paginated } from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import OpportunitiesPage from "../page";
import {
  deferred,
  legacyStubs,
  makeCrmHttp,
  makeOpportunityListItem,
  paginated,
  type HttpRecorder,
  type RecordedCall,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const LIST_PATH = "/crm/opportunities/";

function setup(
  respond: () => Promise<Paginated<OpportunityListItem>>,
  permissions: readonly string[] = ["crm_opportunity.view", "crm_opportunity.create"]
): HttpRecorder {
  const { crm, calls } = makeCrmHttp({
    getList: (path) => (path === LIST_PATH ? respond() : undefined),
  });
  auth.state = makeAuthState({ client: { crm, ...legacyStubs() }, permissions });
  return calls;
}

/** Танҳо дархостҳои рӯйхати deal (бе луғатҳо). */
function listCalls(calls: HttpRecorder): RecordedCall[] {
  return calls.getList.filter((call) => call.path === LIST_PATH);
}

function lastListParams(calls: HttpRecorder): Record<string, unknown> {
  const rows = listCalls(calls);
  const last = rows[rows.length - 1];
  return (last?.params ?? {}) as Record<string, unknown>;
}

describe("OpportunitiesPage — ҳолатҳои рӯйхат", () => {
  beforeEach(() => {
    resetNavigation("/crm/opportunities");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("то ҷавоби сервер ҷадвал дар ҳолати боркунӣ мемонад", async () => {
    const pending = deferred<Paginated<OpportunityListItem>>();
    setup(() => pending.promise);

    renderWithLocale(<OpportunitiesPage />);

    expect(await screen.findByRole("table")).toHaveAttribute("aria-busy", "true");

    await act(async () => {
      pending.resolve(paginated([makeOpportunityListItem()]));
    });

    await waitFor(() => expect(screen.getByRole("table")).not.toHaveAttribute("aria-busy"));
  });

  it("сатрҳоро бо матни намоишии ҲАМОН дархост нишон медиҳад (бе дархости иловагӣ)", async () => {
    const calls = setup(() =>
      Promise.resolve(
        paginated([
          makeOpportunityListItem({
            id: "op-7",
            title: "Пентхаус",
            contact_name: "Карим Раҳимов",
            stage_name: "Тасдиқшуда",
            assigned_to_name: "Собир Ализода",
            primary_unit_number: "1201",
            primary_project_name: "Tower A",
          }),
        ])
      )
    );

    renderWithLocale(<OpportunitiesPage />);

    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(2);

    const row = rows[1];
    if (row === undefined) throw new Error("сатри deal ёфт нашуд");
    expect(within(row).getByRole("link", { name: "Пентхаус" })).toHaveAttribute(
      "href",
      "/crm/opportunities/op-7"
    );
    expect(within(row).getByText("Карим Раҳимов")).toBeInTheDocument();
    expect(within(row).getByText("Тасдиқшуда")).toBeInTheDocument();
    expect(within(row).getByText("Собир Ализода")).toBeInTheDocument();
    expect(within(row).getByText("1201")).toBeInTheDocument();

    // Ҳеҷ дархости иловагӣ барои номҳо нарафт.
    expect(listCalls(calls)).toHaveLength(1);
  });

  it("маблағро тавассути форматкунандаи Decimal нишон медиҳад, на ҳамчун сатри хом", async () => {
    setup(() =>
      Promise.resolve(
        paginated([
          makeOpportunityListItem({ estimated_value: "1234567.89", currency: "TJS" }),
        ])
      )
    );

    renderWithLocale(<OpportunitiesPage />);

    const table = await screen.findByRole("table");
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(2));

    // Муқоиса бо `textContent`, на бо `getByText`: форматкунанда фосилаи
    // ҷудонашаванда (U+00A0) мегузорад ва нормализатсияи testing-library онро
    // ба фосилаи оддӣ табдил медиҳад — он гоҳ санҷиш «сатри хом»-ро низ қабул
    // мекард. Ин ҷо ҳарду тараф аз ҳамон функсия меоянд.
    expect(table.textContent).toContain(formatMoney("tg", "1234567.89", "TJS"));
    expect(table.textContent).not.toContain("1234567.89");
  });

  it("ҳолат ва афзалиятро тавассути луғат нишон медиҳад, на ҳамчун коди хом", async () => {
    setup(() =>
      Promise.resolve(
        paginated([makeOpportunityListItem({ status: "won", priority: "urgent" })])
      )
    );

    renderWithLocale(<OpportunitiesPage />);

    const table = await screen.findByRole("table");
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(2));

    // Матн аз `/crm/meta/enums/` меояд (`OpportunityStatus`/`LeadPriority`).
    expect(within(table).getByText("Бурд")).toBeInTheDocument();
    expect(within(table).getByText("Таъҷилӣ")).toBeInTheDocument();
    expect(within(table).queryByText("won")).toBeNull();
    expect(within(table).queryByText("urgent")).toBeNull();
  });

  it("сарлавҳаҳои ҷадвал аз i18n меоянд (ҳеҷ матни сахткодшуда)", async () => {
    setup(() => Promise.resolve(paginated([makeOpportunityListItem()])));

    renderWithLocale(<OpportunitiesPage />);

    const table = await screen.findByRole("table");
    for (const key of [
      "crm.opportunities.columnTitle",
      "crm.opportunities.columnContact",
      "crm.opportunities.columnStage",
      "crm.opportunities.columnStatus",
      "crm.opportunities.columnAssignee",
    ]) {
      expect(
        within(table).getByRole("columnheader", { name: new RegExp(tg(key)) })
      ).toBeInTheDocument();
    }
  });

  it("ҳолати холиро бо матни домен нишон медиҳад", async () => {
    setup(() => Promise.resolve(paginated([])));

    renderWithLocale(<OpportunitiesPage />);

    expect(await screen.findByText(tg("crm.opportunities.empty"))).toBeInTheDocument();
  });

  it("хатои серверро бо тугмаи такрор нишон медиҳад", async () => {
    const calls = setup(() =>
      Promise.reject(
        new ApiClientError(500, {
          code: "internal_error",
          message: "боҷ",
          details: null,
          request_id: "req-1",
        })
      )
    );

    renderWithLocale(<OpportunitiesPage />);

    const retry = await screen.findByRole("button", { name: tg("crm.common.retry") });
    expect(listCalls(calls)).toHaveLength(1);

    await userEvent.click(retry);
    await waitFor(() => expect(listCalls(calls).length).toBeGreaterThan(1));
  });

  it("бе иҷозати `crm_opportunity.view` саҳифаро умуман намекушояд", async () => {
    const calls = setup(() => Promise.resolve(paginated([])), []);

    renderWithLocale(<OpportunitiesPage />);

    expect(await screen.findByText(tg("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(listCalls(calls)).toHaveLength(0);
  });

  it("тугмаи «Deal-и нав» танҳо бо иҷозати сохтан нишон дода мешавад", async () => {
    setup(() => Promise.resolve(paginated([])), ["crm_opportunity.view"]);

    renderWithLocale(<OpportunitiesPage />);

    await screen.findByText(tg("crm.opportunities.empty"));
    expect(screen.queryByRole("link", { name: tg("crm.opportunities.new") })).toBeNull();
  });
});

describe("OpportunitiesPage — филтрҳо", () => {
  beforeEach(() => {
    resetNavigation("/crm/opportunities");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("филтри ҳолатро ҳам ба URL ва ҳам ба параметри дархост мерасонад", async () => {
    const calls = setup(() => Promise.resolve(paginated([makeOpportunityListItem()])));

    renderWithLocale(<OpportunitiesPage />);
    await screen.findByRole("table");

    const status = await screen.findByLabelText(tg("crm.opportunities.filterStatus"));
    await userEvent.selectOptions(status, "won");

    await waitFor(() => expect(currentUrl()).toContain("status=won"));
    await waitFor(() => expect(lastListParams(calls).status).toBe("won"));
  });

  it("филтри «кӯҳнашуда» бо остонаи корбар ҳарду параметрро мефиристад", async () => {
    const calls = setup(() => Promise.resolve(paginated([makeOpportunityListItem()])));

    renderWithLocale(<OpportunitiesPage />);
    await screen.findByRole("table");

    await userEvent.click(await screen.findByLabelText(tg("crm.opportunities.filterStale")));
    await waitFor(() => expect(lastListParams(calls).stale).toBe(true));

    const days = await screen.findByLabelText(tg("crm.opportunities.filterStaleDays"));
    await userEvent.type(days, "30");

    await waitFor(() => expect(lastListParams(calls).stale_days).toBe(30));
    expect(currentUrl()).toContain("stale_days=30");
  });

  it("бе филтри «кӯҳнашуда» остона ба сервер намеравад", async () => {
    const calls = setup(() => Promise.resolve(paginated([makeOpportunityListItem()])));

    renderWithLocale(<OpportunitiesPage />);
    await screen.findByRole("table");

    expect(lastListParams(calls).stale).toBeUndefined();
    expect(lastListParams(calls).stale_days).toBeUndefined();
  });

  it("пахши сарлавҳаи сутун `ordering`-и дурусти backend-ро мефиристад", async () => {
    const calls = setup(() => Promise.resolve(paginated([makeOpportunityListItem()])));

    renderWithLocale(<OpportunitiesPage />);
    const table = await screen.findByRole("table");

    const header = within(table).getByRole("button", {
      name: tg("crm.opportunities.columnValue"),
    });
    await userEvent.click(header);

    await waitFor(() => expect(lastListParams(calls).ordering).toBe("estimated_value"));

    await userEvent.click(header);
    await waitFor(() => expect(lastListParams(calls).ordering).toBe("-estimated_value"));
  });

  it("тағйири филтр саҳифаро ба 1 бармегардонад", async () => {
    const calls = setup(() =>
      Promise.resolve(paginated([makeOpportunityListItem()], 200))
    );

    renderWithLocale(<OpportunitiesPage />);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: tg("crm.common.next") }));
    await waitFor(() => expect(lastListParams(calls).page).toBe(2));

    const priority = await screen.findByLabelText(tg("crm.opportunities.filterPriority"));
    await userEvent.selectOptions(priority, "high");

    await waitFor(() => expect(lastListParams(calls).page).toBe(1));
    expect(lastListParams(calls).priority).toBe("high");
  });
});
