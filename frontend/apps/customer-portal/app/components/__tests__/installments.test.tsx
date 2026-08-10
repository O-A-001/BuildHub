// Ҷадвали пардохт — муҳимтарин экрани молиявии харидор (Phase 9.4).
//
// Се даъвои ин файл маҳз он чизеанд, ки дар браузер вайрон шуда метавонанд ва
// дар typecheck намоён НЕСТАНД:
//
//   1. ҶАМЪБАСТ АЗ СЕРВЕР МЕОЯД (§42). Тест ҷамъбастеро медиҳад, ки бо ҷамъи
//      сатрҳо мувофиқ НЕСТ — ва интизор аст, ки экран ҳамон рақами СЕРВЕРро
//      нишон диҳад. Агар рӯзе касе `items.reduce(...)` нависад, ҳамин тест
//      сурх мешавад.
//   2. САТРИ МӮҲЛАТГУЗАШТА МАТН ДОРАД (§95): на танҳо класси ранг.
//   3. ҲЕҶ КОДИ ХОМ ДАР DOM (§96): `partially_paid`, `overdue`, `upcoming`.

import React from "react";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import InstallmentsPage from "../../(portal)/installments/page";
import { resetNavigation } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import {
  fakeBalance,
  fakeInstallmentPlan,
  fakeMe,
  fakeScheduleItem,
  moneyText,
  page,
  renderPortal,
} from "./_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

const BALANCE = "/portal/balance/";
const PLANS = "/portal/installments/";

describe("installments page", () => {
  beforeEach(() => {
    resetNavigation("/installments");
  });

  it("shows the server summary even when it disagrees with the row total", async () => {
    // Ҷамъи сатрҳо 15 000 аст, вале сервер `outstanding: 1000.00` медиҳад
    // (масалан сатри `cancelled` дар ҷадвал нест, вале дар ҳисоб ҳаст).
    // Экран бояд ҳамон 1000-ро нишон диҳад.
    installFetch({
      ...SESSION,
      [BALANCE]: { status: 200, body: fakeBalance({ outstanding: "1000.00" }) },
      [PLANS]: { status: 200, body: page([fakeInstallmentPlan()]) },
    });
    renderPortal(<InstallmentsPage />);

    expect(await screen.findAllByText(moneyText("tg", "1000.00", "TJS"))).not.toHaveLength(0);
    // ва ҷамъи «ҳисобшуда»-и 15 000 дар ҳеҷ ҷо нест
    expect(screen.queryByText(moneyText("tg", "15000.00", "TJS"))).not.toBeInTheDocument();
  });

  it("prints every balance figure the server sent", async () => {
    installFetch({
      ...SESSION,
      [BALANCE]: { status: 200, body: fakeBalance() },
      [PLANS]: { status: 200, body: page([fakeInstallmentPlan()]) },
    });
    renderPortal(<InstallmentsPage />);

    expect(
      await screen.findByRole("heading", { name: t("customerPortal.installments.summary.title") })
    ).toBeInTheDocument();

    for (const [label, amount] of [
      ["customerPortal.installments.summary.contractValue", "250000.00"],
      ["customerPortal.installments.summary.downPayment", "50000.00"],
      ["customerPortal.installments.summary.overdue", "5000.00"],
    ] as const) {
      expect(screen.getAllByText(t(label)).length).toBeGreaterThan(0);
      expect(screen.getAllByText(moneyText("tg", amount, "TJS")).length).toBeGreaterThan(0);
    }
  });

  it("marks the overdue row with words, not only with a colour class", async () => {
    installFetch({
      ...SESSION,
      [BALANCE]: { status: 200, body: fakeBalance() },
      [PLANS]: { status: 200, body: page([fakeInstallmentPlan()]) },
    });
    renderPortal(<InstallmentsPage />);

    // Ҳамон матн ҳам дар ҷамъбаст («Мӯҳлат гузашт» ҳамчун барчасп) ва ҳам дар
    // сатри ҷадвал вомехӯрад — ин ҷо маҳз сатри ҷадвал лозим аст.
    const overdueText = t("customerPortal.installments.status.overdue");
    const badges = await screen.findAllByText(overdueText);
    const inRow = badges.find((node) => node.closest("tr") !== null);
    expect(inRow, "матни ҳолат дар сатри ҷадвал нест").toBeDefined();

    const row = inRow?.closest("tr");
    expect(row?.className).toContain("row--overdue");
    // Матн ҲАМЕША ҳаст — синфи ранг ягона нишона намемонад.
    expect(row?.textContent).toContain(overdueText);
  });

  it("never leaks a raw status code such as partially_paid into the DOM", async () => {
    installFetch({
      ...SESSION,
      [BALANCE]: { status: 200, body: fakeBalance() },
      [PLANS]: {
        status: 200,
        body: page([
          fakeInstallmentPlan({
            items: [
              fakeScheduleItem({ status: "partially_paid", paid_amount: "4000.00" }),
              fakeScheduleItem({
                id: "aaaaaaaa-dddd-2222-3333-444444444444",
                sequence: 2,
                status: "upcoming",
              }),
            ],
          }),
        ]),
      },
    });
    renderPortal(<InstallmentsPage />);

    expect(
      await screen.findByText(t("customerPortal.installments.status.partially_paid"))
    ).toBeInTheDocument();

    const text = document.body.textContent ?? "";
    for (const raw of ["partially_paid", "upcoming", "overdue", "monthly", "active"]) {
      expect(text, raw).not.toContain(raw);
    }
    // Ва ҳеҷ калиди тарҷуманашуда.
    expect(text).not.toContain("customerPortal.");
  });

  it("keeps the schedule inside a horizontally scrollable container", async () => {
    installFetch({
      ...SESSION,
      [BALANCE]: { status: 200, body: fakeBalance() },
      [PLANS]: { status: 200, body: page([fakeInstallmentPlan()]) },
    });
    renderPortal(<InstallmentsPage />);

    const table = await screen.findByRole("table");
    // `.scroll-x` дар `globals.css` `overflow-x: auto` дорад — саҳифа худаш
    // ҳеҷ гоҳ уфуқӣ ғелонда намешавад.
    expect(table.parentElement?.className).toContain("scroll-x");
    // Дар мобил ҳамон ҷадвал ба намуди корт мешавад: ҳар хонача барчаспи
    // ХУДРО дар `data-label` дорад (матн аз i18n, на аз CSS).
    const cell = table.querySelectorAll("tbody td")[1];
    expect(cell?.getAttribute("data-label")).toBe(
      t("customerPortal.installments.schedule.dueDate")
    );
  });

  it("explains a 403 in plain words instead of showing a code", async () => {
    installFetch({
      ...SESSION,
      [BALANCE]: apiError(403, "customer_access_denied"),
      [PLANS]: apiError(403, "customer_access_denied"),
    });
    renderPortal(<InstallmentsPage />);

    const alerts = await screen.findAllByRole("alert");
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0]).toHaveTextContent(t("customerPortal.errors.customer_access_denied"));
    expect(document.body.textContent).not.toContain("customer_access_denied");
  });

  it("survives a network failure with a readable message and a retry button", async () => {
    installFetch({ ...SESSION });
    renderPortal(<InstallmentsPage />);

    // Роҳи номаълум 404 медиҳад — ҳамон ҳолати «маълумот нест».
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.length).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: t("customerPortal.common.action.retry") })
    ).toBeInTheDocument();
  });

  it("says the plan list is empty instead of drawing an empty table", async () => {
    installFetch({
      ...SESSION,
      [BALANCE]: { status: 200, body: fakeBalance() },
      [PLANS]: { status: 200, body: page([]) },
    });
    renderPortal(<InstallmentsPage />);

    expect(await screen.findByText(t("customerPortal.installments.empty"))).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
