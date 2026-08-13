// Тестҳои «хром»-и платформаи SaaS — асосан КОРТИ ПЛАН.
//
// *** ТАЛАБОТИ АСОСӢ: НАРХ ҲЕҶ ГОҲ АЗ `parseFloat` НАМЕГУЗАРАД ***
// `parseFloat("1250.10")` -> `1250.1`: рақами охирини садяк ГУМ мешавад. Дар
// нархномаи обуна ин хатои воқеии пул аст, ва он дар ҷадвал хомӯшона мемонад.
// Барои ҳамин сатри сервер ҳам дар `data-price` айнан нигоҳ дошта мешавад ва
// ҳам матн ду рақами касрро нигоҳ медорад.

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { PlanCard, SaasStatCard, SaasTabs } from "../chrome";
import { makePlan } from "./_support";

const t = (key: string): string => translate("tg", key);

describe("PlanCard", () => {
  it("нархи `DecimalString`-ро АЙНАН нигоҳ медорад (ҳеҷ `parseFloat`)", () => {
    const plan = makePlan({ monthly_price: "1250.10" });

    renderWithLocale(
      <PlanCard
        code={plan.code}
        serverName={plan.name}
        price={plan.monthly_price}
        currency={plan.currency}
        period={plan.billing_period}
      />
    );

    const price = screen.getByTestId("saas-plan-price");
    // Сатри ХОМИ сервер бетағйир.
    expect(price).toHaveAttribute("data-price", "1250.10");
    // Ва дар матн садяк ГУМ НАШУД: `parseFloat` ин ҷо «1250,1» медод.
    expect(price.textContent).toContain("10");
    expect(price.textContent).toContain(plan.currency);
    expect(price.textContent).not.toContain("1250.1 ");
  });

  it("номи плани СТАНДАРТӢ аз луғат меояд, на аз сервер", () => {
    renderWithLocale(
      <PlanCard
        code="professional"
        serverName="Professional"
        price="1250.00"
        currency="TJS"
        period="monthly"
      />
    );

    expect(
      screen.getByRole("heading", { name: t("saas.plan.professional") })
    ).toBeInTheDocument();
  });

  it("номи плани ДИЛХОҲи маъмур аз сервер меояд, на коди хом", () => {
    renderWithLocale(
      <PlanCard
        code="custom_2026"
        serverName="Плани шартномавӣ"
        price="0.00"
        currency="TJS"
        period="annual"
      />
    );

    expect(screen.getByRole("heading", { name: "Плани шартномавӣ" })).toBeInTheDocument();
    expect(screen.queryByText("saas.plan.custom_2026")).toBeNull();
  });

  it("плани ҶОРӢ нишонаи МАТНӢ дорад ва тугмаи он баста аст (§28)", () => {
    renderWithLocale(
      <PlanCard
        code="starter"
        price="500.00"
        currency="TJS"
        period="monthly"
        current
        onAction={() => undefined}
      />
    );

    // Ранги ҳошия ягона аломат нест — матн ҳам ҳаст.
    expect(screen.getAllByText(t("saas.plan.current")).length).toBeGreaterThan(0);
    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("имкониятҳоро бо номи тарҷумашуда медиҳад, на бо коди хом (§127)", () => {
    renderWithLocale(
      <PlanCard
        code="business"
        price="2500.00"
        currency="TJS"
        period="monthly"
        features={["crm", "customer_portal"]}
      />
    );

    expect(screen.getByText(t("saas.features.crm.name"))).toBeInTheDocument();
    expect(screen.getByText(t("saas.features.customer_portal.name"))).toBeInTheDocument();
    expect(screen.queryByText("customer_portal")).toBeNull();
  });

  it("давраи ҳисобро тарҷума мекунад", () => {
    const { unmount } = renderWithLocale(
      <PlanCard code="starter" price="500.00" currency="TJS" period="annual" />
    );
    expect(screen.getByText(t("saas.billingPeriod.annual"))).toBeInTheDocument();
    unmount();

    renderWithLocale(<PlanCard code="starter" price="500.00" currency="TJS" period="monthly" />);
    expect(screen.getByText(t("saas.billingPeriod.monthly"))).toBeInTheDocument();
  });

  it("тугмаи интихобро танҳо барои плани ғайриҷорӣ фаъол мекунад", async () => {
    const onAction = vi.fn();
    renderWithLocale(
      <PlanCard
        code="enterprise"
        price="9000.00"
        currency="TJS"
        period="monthly"
        onAction={onAction}
      />
    );

    const button = screen.getByRole("button", { name: t("saas.plan.choose") });
    await userEvent.click(button);
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe("SaasTabs", () => {
  it("танҳо як таби интихобшуда дорад ва номи гурӯҳро эълон мекунад", () => {
    renderWithLocale(
      <SaasTabs
        label={t("saas.nav.billing")}
        active="invoices"
        onSelect={() => undefined}
        tabs={[
          { id: "overview", label: t("saas.nav.billing") },
          { id: "invoices", label: t("saas.nav.invoices") },
        ]}
      />
    );

    const list = screen.getByRole("tablist", { name: t("saas.nav.billing") });
    const selected = within(list)
      .getAllByRole("tab")
      .filter((node) => node.getAttribute("aria-selected") === "true");
    expect(selected).toHaveLength(1);
    expect(selected[0]).toHaveTextContent(t("saas.nav.invoices"));
  });
});

describe("SaasStatCard", () => {
  it("рақами тайёри серверро бо номи он медиҳад", () => {
    renderWithLocale(<SaasStatCard label={t("saas.usage.used")} value="8" />);
    expect(screen.getByText(t("saas.usage.used"))).toBeInTheDocument();
    expect(screen.getByText("8")).toBeInTheDocument();
  });
});
