// «Квартираҳои ман»: ҳолатҳои бор/холӣ/хато + матни ҳолат.
//
// Ҳеҷ mock-и `ApiClient` — танҳо `fetch` иваз мешавад, бинобар ин тест роҳи
// ВОҚЕИИ дархостро мебинад (`/portal/properties/`) ва хатои backend аз ҳамон
// гузаргоҳи ҳақиқӣ меояд.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import PortalLayout from "../../(portal)/layout";
import PropertiesPage from "../../(portal)/properties/page";
import { resetNavigation, routerCalls } from "./_harness/nextNavigation";
import { apiError, installFetch, type InstalledFetch } from "./_harness/portalFetch";
import { fakeMe, fakePropertyListItem, renderPortal } from "./_harness/render";

const t = (key: string): string => translate("tg", key);

/** Сессияи фаъол: refresh -> access, баъд me -> профил. */
const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

function page(results: unknown[]) {
  return {
    status: 200,
    body: { count: results.length, next: null, previous: null, results },
  };
}

describe("properties list page", () => {
  let http: InstalledFetch;

  beforeEach(() => {
    resetNavigation("/properties");
  });

  it("shows the loading state before the list arrives", () => {
    // Ҷавоб ҳеҷ гоҳ намеояд — ҳолати «ҳанӯз намедонем».
    globalThis.fetch = (() => new Promise(() => {})) as unknown as typeof fetch;
    renderPortal(<PropertiesPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      t("customerPortal.common.state.loading")
    );
  });

  it("requests /portal/properties/ and renders a card per apartment", async () => {
    http = installFetch({
      ...SESSION,
      "/portal/properties/": page([
        fakePropertyListItem(),
        fakePropertyListItem({
          id: "bbbbbbbb-9999-8888-7777-666666666666",
          unit_number: "45",
          status: "handed_over",
          role: "co_buyer",
          building_name: "Блоки Б",
          rooms: 3,
          total_area: "88.00",
          floor_number: 9,
        }),
      ]),
    });
    renderPortal(<PropertiesPage />);

    expect(
      await screen.findByRole("heading", { name: t("customerPortal.properties.title") })
    ).toBeInTheDocument();

    // Ду корт — ду истиноди «Тафсилот».
    const links = await screen.findAllByRole("link", {
      name: t("customerPortal.properties.open"),
    });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", `/properties/${fakePropertyListItem().id}`);

    // Роҳи ВОҚЕӢ — на `/units/`, на API-и кормандӣ.
    expect(http.calls.some((call) => call.url.endsWith("/portal/properties/"))).toBe(true);
    expect(http.calls.some((call) => /\/api\/v1\/customers\//.test(call.url))).toBe(false);
  });

  it("shows every status as words — never the raw backend code", async () => {
    installFetch({
      ...SESSION,
      "/portal/properties/": page([
        fakePropertyListItem({ status: "contract_pending" }),
        fakePropertyListItem({
          id: "bbbbbbbb-9999-8888-7777-666666666666",
          status: "handed_over",
        }),
      ]),
    });
    renderPortal(<PropertiesPage />);

    expect(
      await screen.findByText(t("customerPortal.properties.status.contract_pending"))
    ).toBeInTheDocument();
    expect(
      screen.getByText(t("customerPortal.properties.status.handed_over"))
    ).toBeInTheDocument();
    // Матни нақш низ тарҷума мешавад.
    expect(screen.getAllByText(t("customerPortal.properties.role.buyer")).length).toBeGreaterThan(
      0
    );

    const text = document.body.textContent ?? "";
    for (const code of ["contract_pending", "handed_over", "buyer", "customerPortal."]) {
      expect(text).not.toContain(code);
    }
  });

  it("tells the customer that nothing is assigned yet — not that something broke", async () => {
    installFetch({ ...SESSION, "/portal/properties/": page([]) });
    renderPortal(<PropertiesPage />);

    expect(await screen.findByText(t("customerPortal.properties.empty"))).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("translates a backend error code and offers a retry", async () => {
    installFetch({
      ...SESSION,
      "/portal/properties/": apiError(403, "customer_portal_disabled"),
    });
    renderPortal(<PropertiesPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.errors.customer_portal_disabled"));
    expect(alert.textContent).not.toContain("customer_portal_disabled");
    expect(
      screen.getByRole("button", { name: t("customerPortal.common.action.retry") })
    ).toBeInTheDocument();
  });

  it("falls back to the page message for a code without a translation", async () => {
    installFetch({
      ...SESSION,
      "/portal/properties/": apiError(500, "brand_new_backend_code"),
    });
    renderPortal(<PropertiesPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("customerPortal.properties.error")
    );
  });

  it("stays behind the session gate — no session, no data, redirect to /login", async () => {
    installFetch({
      "/portal/auth/refresh/": apiError(401, "customer_not_found"),
      "/portal/properties/": page([fakePropertyListItem()]),
    });
    renderPortal(
      <PortalLayout>
        <PropertiesPage />
      </PortalLayout>
    );

    await waitFor(() => {
      expect(routerCalls().some((call) => call.url === "/login")).toBe(true);
    });
    expect(
      screen.queryByRole("heading", { name: t("customerPortal.properties.title") })
    ).not.toBeInTheDocument();
  });
});
