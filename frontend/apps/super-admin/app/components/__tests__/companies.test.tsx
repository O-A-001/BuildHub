// Рӯйхати ширкатҳо: филтрҳо дар URL ва дар query-и дархост.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import CompaniesPage from "../../(platform)/companies/page";
import PlatformLayout from "../../(platform)/layout";
import { currentUrl, resetNavigation, setTestLocation } from "./_harness/nextNavigation";
import { installFetch, page, platformSession, type InstalledFetch } from "./_harness/platformFetch";
import { fakeCompanyRow, fakeDashboard, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

function mount(): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/companies/": page([
      fakeCompanyRow(),
      fakeCompanyRow({
        id: "bbbbbbbb-2222-3333-4444-555555555555",
        name: "Пойтахт Строй",
        slug: "poytaht",
        status: "suspended",
        owner_email: "",
        plan_code: "",
        subscription_status: "",
      }),
    ]),
  });
  renderPlatform(
    <PlatformLayout>
      <CompaniesPage />
    </PlatformLayout>
  );
  return fetchState;
}

describe("platform companies list", () => {
  beforeEach(() => {
    resetNavigation("/companies");
  });

  it("renders the rows with server-provided fallbacks", async () => {
    mount();

    expect(await screen.findByText("Сохтмони Наврӯз")).toBeInTheDocument();
    expect(screen.getByText("Пойтахт Строй")).toBeInTheDocument();
    // Сатри холии `owner_email`/`subscription_status` матни фаҳмо мегирад,
    // на катаки холӣ.
    expect(screen.getByText(tg("platform.companies.noOwner"))).toBeInTheDocument();
    expect(screen.getByText(tg("platform.companies.noSubscription"))).toBeInTheDocument();
  });

  it("reads the filters FROM the url and forwards them to the request", async () => {
    // Филтрҳо дар URL зиндагӣ мекунанд, то истинод ба ҳамкор ҳамон рӯйхатро
    // кушояд ва тугмаи «Бозгашт»-и браузер онҳоро гум накунад.
    setTestLocation("/companies?status=suspended&trial=true&search=навр&plan=starter");
    const fetchState = mount();

    await waitFor(() => {
      expect(fetchState.matching("/platform/companies/").length).toBeGreaterThan(0);
    });
    const url = fetchState.matching("/platform/companies/")[0]?.url ?? "";
    expect(url).toContain("status=suspended");
    expect(url).toContain("trial=true");
    expect(url).toContain("plan=starter");
    expect(url).toContain("search=");
  });

  it("writes a filter change back into the url", async () => {
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.selectOptions(
      screen.getByLabelText(tg("platform.companies.filter.status")),
      "suspended"
    );

    await waitFor(() => {
      expect(currentUrl()).toContain("status=suspended");
    });
  });

  it("resets pagination whenever a filter changes", async () => {
    // Саҳифаи 7-и рӯйхати кӯҳна ба саҳифаи 7-и рӯйхати НАВ рост намеояд —
    // нигоҳ доштани `page` рӯйхати холиро нишон медод.
    setTestLocation("/companies?page=7");
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(screen.getByLabelText(tg("platform.companies.filter.suspended")));

    await waitFor(() => {
      expect(currentUrl()).toContain("suspended=true");
    });
    expect(currentUrl()).not.toContain("page=7");
  });

  it("never sends `trial=false` — an unchecked box means «no filter»", async () => {
    // `services_companies._as_bool` се ҳолат дорад: набудан, `true` ва
    // `false`. `trial=false` рӯйхатро ба «ҳамаи ғайри-trial» маҳдуд мекард,
    // ҳол он ки оператор танҳо филтрро хомӯш кардааст.
    const fetchState = mount();
    await screen.findByText("Сохтмони Наврӯз");

    const url = fetchState.matching("/platform/companies/")[0]?.url ?? "";
    expect(url).not.toContain("trial=false");
    expect(url).not.toContain("suspended=false");
  });

  it("links each row to its detail page", async () => {
    mount();

    const link = await screen.findByRole("link", { name: "Сохтмони Наврӯз" });
    expect(link).toHaveAttribute(
      "href",
      "/companies/aaaaaaaa-1111-2222-3333-444444444444"
    );
  });
});
