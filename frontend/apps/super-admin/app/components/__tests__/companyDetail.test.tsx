// Тафсилоти ширкат: сабаби ҲАТМӢ ва 409 ҳамчун паёми фаҳмо.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import CompanyDetailPage from "../../(platform)/companies/[companyId]/page";
import PlatformLayout from "../../(platform)/layout";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import {
  apiError,
  installFetch,
  platformSession,
  type FakeRoutes,
  type InstalledFetch,
} from "./_harness/platformFetch";
import {
  FAKE_COMPANY_ID,
  fakeCompanyDetail,
  fakeDashboard,
  renderPlatform,
} from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

const DETAIL_PATH = `/platform/companies/${FAKE_COMPANY_ID}/`;
const SUSPEND_PATH = `${DETAIL_PATH}suspend/`;
const REACTIVATE_PATH = `${DETAIL_PATH}reactivate/`;

function mount(extra: FakeRoutes = {}, detail = fakeCompanyDetail()): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    [DETAIL_PATH]: { status: 200, body: detail },
    ...extra,
  });
  renderPlatform(
    <PlatformLayout>
      <CompanyDetailPage />
    </PlatformLayout>
  );
  return fetchState;
}

async function openActionsTab(): Promise<void> {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("tab", { name: tg("platform.company.tab.actions") }));
}

describe("platform company detail", () => {
  beforeEach(() => {
    resetNavigation(`/companies/${FAKE_COMPANY_ID}`);
    setTestParams({ companyId: FAKE_COMPANY_ID });
  });

  it("renders all seven tabs", async () => {
    mount();
    await screen.findByRole("heading", { name: "Сохтмони Наврӯз" });

    for (const tab of [
      "overview",
      "subscription",
      "usage",
      "users",
      "security",
      "audit",
      "actions",
    ]) {
      expect(
        screen.getByRole("tab", { name: tg(`platform.company.tab.${tab}`) })
      ).toBeInTheDocument();
    }
  });

  it("keeps the suspend button disabled until a reason is typed", async () => {
    // `services_platform._require_reason` сатри холиро бо 422 рад мекунад ва
    // дархости пешакӣ маҳкум як «тир»-и throttle-и `platform_suspend`
    // (сахттарин ҳадди навиштан) бефоида мехӯрад.
    const fetchState = mount();
    await openActionsTab();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.company.actions.suspend") }));

    const confirm = await screen.findByRole("button", {
      name: tg("platform.common.action.confirm"),
    });
    expect(confirm).toBeDisabled();
    expect(fetchState.matching("/suspend/")).toEqual([]);

    await user.type(screen.getByLabelText(/Сабаб/), "қарзи пардохт");
    await waitFor(() => {
      expect(confirm).toBeEnabled();
    });
  });

  it("does not send whitespace as a reason", async () => {
    const fetchState = mount();
    await openActionsTab();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.company.actions.suspend") }));
    await user.type(await screen.findByLabelText(/Сабаб/), "   ");

    expect(
      screen.getByRole("button", { name: tg("platform.common.action.confirm") })
    ).toBeDisabled();
    expect(fetchState.matching("/suspend/")).toEqual([]);
  });

  it("posts the reason to the suspend endpoint", async () => {
    const fetchState = mount({
      [SUSPEND_PATH]: {
        status: 201,
        body: {
          id: "s-1",
          company_id: FAKE_COMPANY_ID,
          action: "suspended",
          reason: "қарзи пардохт",
          actor_id: null,
          metadata: {},
          created_at: "2026-08-12T10:00:00Z",
        },
      },
    });
    await openActionsTab();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.company.actions.suspend") }));
    await user.type(await screen.findByLabelText(/Сабаб/), "қарзи пардохт");
    await user.click(screen.getByRole("button", { name: tg("platform.common.action.confirm") }));

    await waitFor(() => {
      expect(fetchState.matching("/suspend/").length).toBe(1);
    });
    const call = fetchState.matching("/suspend/")[0];
    expect(call?.method).toBe("POST");
    expect(call?.body).toEqual({ reason: "қарзи пардохт" });
  });

  it("turns a 409 conflict into a readable message", async () => {
    // `company_already_suspended` маънои «оператори дигар пештар ҳамин корро
    // кард»-ро дорад, на носозии система.
    const fetchState = mount({
      [SUSPEND_PATH]: apiError(409, "company_already_suspended"),
    });
    await openActionsTab();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.company.actions.suspend") }));
    await user.type(await screen.findByLabelText(/Сабаб/), "қарзи пардохт");
    await user.click(screen.getByRole("button", { name: tg("platform.common.action.confirm") }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(tg("platform.errors.company_already_suspended"));
    expect(alert.textContent).not.toContain("company_already_suspended");
    // Пас аз 409 маълумот аз нав хонда мешавад, то экран ҳақиқати ҷориро
    // нишон диҳад.
    await waitFor(() => {
      expect(fetchState.matching(DETAIL_PATH).length).toBeGreaterThan(1);
    });
  });

  it("offers reactivate (not suspend) for an already suspended company", async () => {
    mount({}, fakeCompanyDetail({
      overview: { ...fakeCompanyDetail().overview, status: "suspended" },
    }));
    await openActionsTab();

    expect(
      screen.getByRole("button", { name: tg("platform.company.actions.suspend") })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: tg("platform.company.actions.reactivate") })
    ).toBeEnabled();
  });

  it("posts the reason to the reactivate endpoint", async () => {
    const fetchState = mount(
      {
        [REACTIVATE_PATH]: {
          status: 201,
          body: {
            id: "s-2",
            company_id: FAKE_COMPANY_ID,
            action: "reactivated",
            reason: "пардохт омад",
            actor_id: null,
            metadata: {},
            created_at: "2026-08-12T11:00:00Z",
          },
        },
      },
      fakeCompanyDetail({
        overview: { ...fakeCompanyDetail().overview, status: "suspended" },
      })
    );
    await openActionsTab();

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.company.actions.reactivate") })
    );
    await user.type(await screen.findByLabelText(/Сабаб/), "пардохт омад");
    await user.click(screen.getByRole("button", { name: tg("platform.common.action.confirm") }));

    await waitFor(() => {
      expect(fetchState.matching("/reactivate/").length).toBe(1);
    });
    expect(fetchState.matching("/reactivate/")[0]?.body).toEqual({ reason: "пардохт омад" });
  });

  it("hides the dangerous actions from a role without `company_suspend`", async () => {
    // `support` ва `billing` ҳақи боздоштан надоранд — тугмаи фаъол ба онҳо
    // ваъдаи дурӯғ медод.
    installFetch({
      ...platformSession({ dashboard: { status: 200, body: fakeDashboard() }, role: "support" }),
      [DETAIL_PATH]: { status: 200, body: fakeCompanyDetail() },
    });
    renderPlatform(
      <PlatformLayout>
        <CompanyDetailPage />
      </PlatformLayout>
    );
    await openActionsTab();

    expect(
      screen.getByRole("button", { name: tg("platform.company.actions.suspend") })
    ).toBeDisabled();
    expect(screen.getByText(tg("platform.errors.platform_access_denied"))).toBeInTheDocument();
  });
});
