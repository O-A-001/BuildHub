// Огоҳиномаҳои in-app (Phase 9.7, §117).
//
// Даъвоҳои муҳим:
//   * шумораи хонданашуда пас аз «ҳамаро хондашуда кун» СИФР мешавад — ҳам
//     дар худи саҳифа, ҳам дар нишони навигатсия (анбори муштарак);
//   * матни рӯйдод аз рӯи КОДи `type` тарҷума мешавад ва коди хом
//     (`portal.request.replied`) ҳеҷ гоҳ ба экран намебарояд;
//   * `payload` чоп НАМЕШАВАД: ID-и дохилӣ ба харидор чизе намегӯяд.

import React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import NotificationsPage from "../../(portal)/notifications/page";
import { resetUnreadCount } from "../unreadNotifications";
import { resetNavigation } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import { fakeMe, fakeNotification, page, renderPortal } from "./_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

const LIST_PATH = "/portal/notifications/";
const COUNT_PATH = "/portal/notifications/unread-count/";
const READ_ALL_PATH = "/portal/notifications/read-all/";

describe("notifications page", () => {
  beforeEach(() => {
    resetNavigation("/notifications");
    resetUnreadCount();
  });

  it("translates the event code and never shows it raw", async () => {
    installFetch({
      ...SESSION,
      [COUNT_PATH]: { status: 200, body: { count: 1 } },
      [READ_ALL_PATH]: { status: 200, body: { updated: 0 } },
      [LIST_PATH]: { status: 200, body: page([fakeNotification()]) },
    });
    renderPortal(<NotificationsPage />);

    expect(
      await screen.findByRole("heading", {
        name: t("customerPortal.notifications.event.portal.request.replied"),
      })
    ).toBeInTheDocument();

    const text = document.body.textContent ?? "";
    expect(text).not.toContain("portal.request.replied");
    expect(text).not.toContain("customerPortal.");
    // `payload` низ чоп намешавад — ID-и дохилӣ ба харидор чизе намегӯяд.
    expect(text).not.toContain("request_id");
  });

  it("falls back to the server title for an unknown event code", async () => {
    installFetch({
      ...SESSION,
      [COUNT_PATH]: { status: 200, body: { count: 0 } },
      [READ_ALL_PATH]: { status: 200, body: { updated: 0 } },
      [LIST_PATH]: {
        status: 200,
        body: page([
          fakeNotification({ type: "portal.brand_new.event", title: "Хабари нав" }),
        ]),
      },
    });
    renderPortal(<NotificationsPage />);

    expect(await screen.findByRole("heading", { name: "Хабари нав" })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("portal.brand_new.event");
  });

  it("drops the unread count to zero after «mark all as read»", async () => {
    // `unread-count` ҚАСДАН ҳамеша `3` бармегардонад: агар саҳифа пас аз
    // `read-all` онро аз нав мепурсид, рақам ба 3 бармегашт ва тест инро
    // фавран мебинад. Сифр бояд аз ХУДИ амал ояд, на аз дархости такрорӣ.
    const installed = installFetch({
      ...SESSION,
      [COUNT_PATH]: { status: 200, body: { count: 3 } },
      [READ_ALL_PATH]: { status: 200, body: { updated: 3 } },
      [LIST_PATH]: { status: 200, body: page([fakeNotification()]) },
    });
    renderPortal(<NotificationsPage />);

    expect(
      await screen.findByText(`${t("customerPortal.notifications.unread")}: 3`)
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.notifications.readAll") })
    );

    expect(
      await screen.findByText(`${t("customerPortal.notifications.unread")}: 0`)
    ).toBeInTheDocument();
    expect(
      screen.getByText(t("customerPortal.notifications.readAllDone"))
    ).toBeInTheDocument();
    // Тугма дигар кор надорад.
    expect(
      screen.getByRole("button", { name: t("customerPortal.notifications.readAll") })
    ).toBeDisabled();

    // ЯК пурсиши шумора — пас аз амал он такрор намешавад.
    expect(
      installed.calls.filter((call) => call.url.includes("unread-count"))
    ).toHaveLength(1);
  });

  it("explains an empty inbox instead of showing a blank page", async () => {
    installFetch({
      ...SESSION,
      [COUNT_PATH]: { status: 200, body: { count: 0 } },
      [READ_ALL_PATH]: { status: 200, body: { updated: 0 } },
      [LIST_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<NotificationsPage />);

    expect(
      await screen.findByText(t("customerPortal.notifications.empty"))
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("customerPortal.notifications.readAll") })
    ).not.toBeInTheDocument();
  });

  it("turns a server error into a readable sentence", async () => {
    installFetch({
      ...SESSION,
      [COUNT_PATH]: { status: 200, body: { count: 0 } },
      [READ_ALL_PATH]: { status: 200, body: { updated: 0 } },
      [LIST_PATH]: apiError(403, "customer_access_denied"),
    });
    renderPortal(<NotificationsPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.errors.customer_access_denied"));
    expect(document.body.textContent).not.toContain("customer_access_denied");
  });
});
