// Каталоги планҳо: филтрҳо дар URL, диалоги архив ва тартиби нав.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import PlansPage from "../../(platform)/plans/page";
import PlatformLayout from "../../(platform)/layout";
import { currentUrl, resetNavigation, setTestLocation } from "./_harness/nextNavigation";
import { installFetch, page, platformSession, type InstalledFetch } from "./_harness/platformFetch";
import { FAKE_PLAN_ID, fakeDashboard, fakePlan, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

const SECOND_PLAN_ID = "55555555-aaaa-bbbb-cccc-666666666666";

function mount(options: { activeSubscriptions?: number } = {}): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/plans/reorder/": { status: 200, body: [] },
    [`/platform/plans/${FAKE_PLAN_ID}/archive/`]: {
      status: 200,
      body: fakePlan({ is_archived: true, archived_at: "2026-08-13T00:00:00Z" }),
    },
    "/platform/plans/": page([
      fakePlan({ active_subscriptions: options.activeSubscriptions ?? 0 }),
      fakePlan({
        id: SECOND_PLAN_ID,
        code: "enterprise",
        name: "Enterprise",
        billing_period: "annual",
        sort_order: 2,
        is_public: false,
      }),
    ]),
  });
  renderPlatform(
    <PlatformLayout>
      <PlansPage />
    </PlatformLayout>
  );
  return fetchState;
}

describe("platform plan catalogue", () => {
  beforeEach(() => {
    resetNavigation("/plans");
  });

  it("renders the catalogue rows with server-provided money", async () => {
    mount();

    expect(await screen.findByText("Professional")).toBeInTheDocument();
    expect(screen.getByText("Enterprise")).toBeInTheDocument();
    // Сатри `Decimal` АЙНАН чоп мешавад — ҳеҷ гирдкунӣ ва ҳеҷ `parseFloat`.
    // Ҳарду план ҳамон нархро доранд, бинобар ин `getAllByText`.
    expect(screen.getAllByText("149.90 TJS").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1499.00 TJS").length).toBeGreaterThan(0);
  });

  it("never shows a raw enum code — `annual` is translated", async () => {
    mount();
    await screen.findByText("Enterprise");

    expect(screen.getByText(tg("platform.billingPeriod.annual"))).toBeInTheDocument();
    // Коди хом набояд дар DOM бошад: он ҳам барои корбар бемаъно аст, ҳам
    // қарордоди backend-ро ба экран мебарорад (§127).
    expect(screen.queryByText("annual")).toBeNull();
    expect(screen.queryByText("monthly")).toBeNull();
  });

  it("reads the filters FROM the url and forwards them to the request", async () => {
    setTestLocation("/plans?archived=true&is_public=false&q=enter");
    const fetchState = mount();

    await waitFor(() => {
      expect(fetchState.matching("/platform/plans/").length).toBeGreaterThan(0);
    });
    const url = fetchState.matching("/platform/plans/")[0]?.url ?? "";
    expect(url).toContain("archived=true");
    expect(url).toContain("is_public=false");
    expect(url).toContain("search=enter");
  });

  it("writes a filter change back into the url and drops the page", async () => {
    setTestLocation("/plans?page=4");
    mount();
    await screen.findByText("Professional");

    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText(tg("platform.plans.filter.archived")), "true");

    await waitFor(() => {
      expect(currentUrl()).toContain("archived=true");
    });
    expect(currentUrl()).not.toContain("page=4");
  });

  it("opens a confirmation dialog and sends NOTHING before it is confirmed", async () => {
    // Архив каталоги фурӯшро тағйир медиҳад ва бозгашти он як зарба нест —
    // диалог ҳатмист ва то тасдиқ ҳеҷ дархост намеравад.
    const fetchState = mount();
    await screen.findByText("Professional");

    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: tg("platform.plans.action.archive") })[0] as HTMLElement);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(fetchState.matching("/archive/")).toHaveLength(0);
  });

  it("warns loudly when the plan still has live subscriptions", async () => {
    mount({ activeSubscriptions: 340 });
    await screen.findByText("Professional");

    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: tg("platform.plans.action.archive") })[0] as HTMLElement);

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(tg("platform.plans.archive.subscriptionsWarning"));
    // Худи рақам низ дар диалог аст: «340» қарорро огоҳона мекунад.
    expect(dialog).toHaveTextContent("340");
  });

  it("posts to `archive/` only after the confirmation", async () => {
    const fetchState = mount();
    await screen.findByText("Professional");

    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: tg("platform.plans.action.archive") })[0] as HTMLElement);
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: tg("platform.common.action.confirm") }));

    await waitFor(() => {
      expect(fetchState.matching("/archive/").length).toBeGreaterThan(0);
    });
    const call = fetchState.matching("/archive/")[0];
    expect(call?.method).toBe("POST");
    expect(call?.url).toContain(`/platform/plans/${FAKE_PLAN_ID}/archive/`);
  });

  it("sends the NEW order to `reorder/`, indexed by position", async () => {
    // `sort_order` аз рӯи мавқеи ҷорӣ сохта мешавад, на аз қимати кӯҳна:
    // сервер маҳз он тартиберо мегирад, ки оператор мебинад.
    const fetchState = mount();
    await screen.findByText("Professional");

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", {
        name: `${tg("platform.plans.action.moveDown")}: professional`,
      })
    );
    await user.click(screen.getByRole("button", { name: tg("platform.plans.action.saveOrder") }));

    await waitFor(() => {
      expect(fetchState.matching("/plans/reorder/").length).toBeGreaterThan(0);
    });
    const body = fetchState.matching("/plans/reorder/")[0]?.body as {
      items: { id: string; sort_order: number }[];
    };
    expect(body.items).toEqual([
      { id: SECOND_PLAN_ID, sort_order: 0 },
      { id: FAKE_PLAN_ID, sort_order: 1 },
    ]);
  });

  it("sends nothing to `reorder/` until the order is explicitly saved", async () => {
    // `POST plans/reorder/` тамоми рӯйхатро мегирад ва scope-и
    // `platform_write` сахттарин ҳадди апп аст — ҳар зарбаи «боло/поён»
    // набояд дархост созад.
    const fetchState = mount();
    await screen.findByText("Professional");

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", {
        name: `${tg("platform.plans.action.moveDown")}: professional`,
      })
    );

    expect(fetchState.matching("/plans/reorder/")).toHaveLength(0);
  });
});
