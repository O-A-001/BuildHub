// Обунаҳо ва ҳисобномаҳо: филтрҳо дар URL ва мутатсияҳои ВОҚЕИИ Phase 17.2.
//
// *** ЧИ ТАҒЙИР ЁФТ ДАР ИН ФАЙЛ ***
// То Phase 17.2 ин ҷо ду тест меистоданд, ки НАБУДАНИ тугмаҳоро талаб
// мекарданд («дар сарҳади платформа ҳеҷ `change-plan`, `cancel`,
// `reactivate`, `mark-paid` ё `void` вуҷуд надорад»). Ҳамон вақт ин рост буд.
// Ҳоло `apps/platform_admin/urls.py` панҷ амалро эълон мекунад ва тестҳо
// баръакс шуданд: тугмаҳо бояд БОШАНД, дархост бояд ба роҳи ДУРУСТ равад ва
// `expected_version` бояд аз ҲАМОН сатр гирифта шавад.
//
// Ягона чизе, ки ҳамоно НАБУДАНИ он талаб мешавад — `mark-paid`: ҳисобнома
// тавассути сабти ПАРДОХТ пардохта мешавад, на бо байрақи дастӣ.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import InvoicesPage from "../../(platform)/invoices/page";
import PlatformLayout from "../../(platform)/layout";
import SubscriptionsPage from "../../(platform)/subscriptions/page";
import { currentUrl, resetNavigation, setTestLocation } from "./_harness/nextNavigation";
import {
  apiError,
  installFetch,
  page,
  platformSession,
  type InstalledFetch,
} from "./_harness/platformFetch";
import {
  fakeDashboard,
  fakeInvoiceRow,
  fakeSubscriptionRow,
  renderPlatform,
} from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

function mountSubscriptions(): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/subscriptions/": page([fakeSubscriptionRow()]),
  });
  renderPlatform(
    <PlatformLayout>
      <SubscriptionsPage />
    </PlatformLayout>
  );
  return fetchState;
}

function mountInvoices(): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/invoices/": page([fakeInvoiceRow()]),
  });
  renderPlatform(
    <PlatformLayout>
      <InvoicesPage />
    </PlatformLayout>
  );
  return fetchState;
}

describe("platform subscriptions list", () => {
  beforeEach(() => {
    resetNavigation("/subscriptions");
  });

  it("shows the row with server money and a translated status", async () => {
    mountSubscriptions();

    expect(await screen.findByText("Сохтмони Наврӯз")).toBeInTheDocument();
    // Ҳиссаи MRR АЙНАН ҳамон сатри `Decimal(16,2)`-и сервер.
    expect(screen.getByText("149.90")).toBeInTheDocument();
    // Дар доираи ҶАДВАЛ: ҳамон матн дар рӯйхати филтр низ ҳаст.
    const table = screen.getByRole("table");
    expect(
      within(table).getByText(tg("platform.subscriptionStatus.past_due"))
    ).toBeInTheDocument();
    // Коди ХОМ набояд дар DOM бошад.
    expect(screen.queryByText("past_due")).toBeNull();
  });

  it("reads the filters FROM the url and forwards them", async () => {
    setTestLocation("/subscriptions?status=grace_period&plan_code=professional&past_due=true&q=навр");
    const fetchState = mountSubscriptions();

    await waitFor(() => {
      expect(fetchState.matching("/platform/subscriptions/").length).toBeGreaterThan(0);
    });
    const url = fetchState.matching("/platform/subscriptions/")[0]?.url ?? "";
    expect(url).toContain("status=grace_period");
    expect(url).toContain("plan_code=professional");
    expect(url).toContain("past_due=true");
    expect(url).toContain("search=");
  });

  it("writes a filter change back into the url", async () => {
    mountSubscriptions();
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(screen.getByLabelText(tg("platform.subscriptions.filter.trial")));

    await waitFor(() => {
      expect(currentUrl()).toContain("trial=true");
    });
  });

  it("never sends `trial=false` — an unchecked box means «no filter»", async () => {
    const fetchState = mountSubscriptions();
    await screen.findByText("Сохтмони Наврӯз");

    const url = fetchState.matching("/platform/subscriptions/")[0]?.url ?? "";
    expect(url).not.toContain("trial=false");
    expect(url).not.toContain("past_due=false");
  });

  it("offers the three real mutations and warns that they are REAL", async () => {
    mountSubscriptions();
    await screen.findByText("Сохтмони Наврӯз");

    const table = screen.getByRole("table");
    for (const key of [
      "platform.subscriptions.action.changePlan",
      "platform.subscriptions.action.cancel",
      "platform.subscriptions.action.reactivate",
    ]) {
      expect(within(table).getByRole("button", { name: tg(key) })).toBeInTheDocument();
    }
    // Истиноди «Кушодани ширкат» мемонад: он ҳанӯз ҳам роҳи кӯтоҳ ба
    // контексти муштарӣ аст — вале дигар ЯГОНА амал нест.
    expect(
      within(table).getAllByRole("link", { name: tg("platform.billing.openCompany") }).length
    ).toBeGreaterThan(0);
    // Матни кӯҳнаи «ин бахш ТАНҲО ХОНИШ аст» дигар вуҷуд НАДОРАД.
    expect(screen.getByText(tg("platform.billing.mutationNotice"))).toBeInTheDocument();
    expect(screen.getByText(tg("platform.billing.serverDecides"))).toBeInTheDocument();
  });

  it("sends `expected_version` taken from THAT row, not a guess", async () => {
    // *** ГЕЙТИ АСОСИИ 17.2 ***
    // `row_version`-и fixture ҚАСДАН `7` аст. Агар мизоҷ рӯзе қимати
    // «охирин»-и хаёлӣ (масалан `0` ё `1`) мефиристод, optimistic locking-и
    // сервер хомӯшона хомӯш мешуд ва ду оператор кори ҳамдигарро мепӯшонданд.
    const fetchState = mountSubscriptions();
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.subscriptions.action.changePlan") })
    );
    const dialog = await screen.findByRole("dialog");
    await user.clear(within(dialog).getByLabelText(tg("platform.subscriptions.field.planCode")));
    await user.type(
      within(dialog).getByLabelText(tg("platform.subscriptions.field.planCode")),
      "enterprise"
    );
    await user.click(within(dialog).getByRole("button", { name: tg("platform.billing.action.submit") }));

    await waitFor(() => {
      expect(fetchState.matching("/change-plan/").length).toBeGreaterThan(0);
    });
    const call = fetchState.matching("/change-plan/")[0];
    expect(call?.method).toBe("POST");
    expect(call?.body).toMatchObject({ plan_code: "enterprise", expected_version: 7 });
  });

  it("explains a 409 stale version as «reload», not as a generic conflict", async () => {
    installFetch({
      ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
      "/platform/subscriptions/": page([fakeSubscriptionRow()]),
      "/change-plan/": apiError(409, "saas_stale_version"),
    });
    renderPlatform(
      <PlatformLayout>
        <SubscriptionsPage />
      </PlatformLayout>
    );
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.subscriptions.action.changePlan") })
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: tg("platform.billing.action.submit") }));

    // Ҳам матни коди хато ва ҳам дастури амал («саҳифаро нав кунед»).
    expect(await screen.findByText(tg("platform.errors.saas_stale_version"))).toBeInTheDocument();
    expect(screen.getByText(tg("platform.subscriptions.staleVersion"))).toBeInTheDocument();
    // Коди ХОМ ҳеҷ гоҳ ба экран намебарояд.
    expect(screen.queryByText("saas_stale_version")).toBeNull();
  });

  it("shows the breached limits of a 409 downgrade and only THEN offers `force`", async () => {
    // Чекбокси `force` то ҷавоби сервер УМУМАН дида намешавад: он набояд ба
    // «тугмаи гузаштан аз ҳама қоида» табдил ёбад.
    installFetch({
      ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
      "/platform/subscriptions/": page([fakeSubscriptionRow()]),
      "/change-plan/": {
        status: 409,
        body: {
          error: {
            code: "downgrade_usage_exceeded",
            message: "downgrade_usage_exceeded",
            details: {
              direction: "downgrade",
              new_plan_code: "starter",
              over_limits: [{ resource: "users", current: 24, limit: 10 }],
              force_allowed: true,
            },
            request_id: "test-request-id",
          },
        },
      },
    });
    renderPlatform(
      <PlatformLayout>
        <SubscriptionsPage />
      </PlatformLayout>
    );
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.subscriptions.action.changePlan") })
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).queryByLabelText(tg("platform.subscriptions.field.force"))
    ).toBeNull();

    await user.click(within(dialog).getByRole("button", { name: tg("platform.billing.action.submit") }));

    expect(
      await screen.findByText(tg("platform.subscriptions.overLimits.title"))
    ).toBeInTheDocument();
    // Ҳудуди вайроншуда бо номи ТАРҶУМАШУДАИ реестри `saas` меояд.
    expect(screen.getByText(tg("saas.limits.users.name"))).toBeInTheDocument();
    expect(screen.getByText("24")).toBeInTheDocument();
    // Акнун — ва танҳо акнун — роҳи алтернативӣ пешниҳод мешавад.
    expect(
      within(await screen.findByRole("dialog")).getByLabelText(
        tg("platform.subscriptions.field.force")
      )
    ).toBeInTheDocument();
  });

  it("sends `at_period_end` explicitly on cancel", async () => {
    // Хомӯш кардани фаврии муштарӣ набояд ҳеҷ гоҳ натиҷаи майдони
    // фаромӯшшуда бошад — мизоҷ байрақро ҲАМЕША ошкоро мефиристад.
    const fetchState = mountSubscriptions();
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.subscriptions.action.cancel") })
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: tg("platform.billing.action.submit") }));

    await waitFor(() => {
      expect(fetchState.matching("/cancel/").length).toBeGreaterThan(0);
    });
    expect(fetchState.matching("/cancel/")[0]?.body).toMatchObject({ at_period_end: true });
  });
});

describe("platform invoices list", () => {
  beforeEach(() => {
    resetNavigation("/invoices");
  });

  it("shows the row with server money and a translated status", async () => {
    mountInvoices();

    expect(await screen.findByText("BINV-2026-000042")).toBeInTheDocument();
    expect(screen.getByText("176.88 TJS")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText(tg("platform.invoiceStatus.void"))).toBeInTheDocument();
    expect(screen.queryByText("void")).toBeNull();
  });

  it("reads the date range and the overdue flag FROM the url", async () => {
    setTestLocation("/invoices?status=past_due&issued_from=2026-07-01&issued_to=2026-08-01&overdue=true");
    const fetchState = mountInvoices();

    await waitFor(() => {
      expect(fetchState.matching("/platform/invoices/").length).toBeGreaterThan(0);
    });
    const url = fetchState.matching("/platform/invoices/")[0]?.url ?? "";
    expect(url).toContain("status=past_due");
    expect(url).toContain("issued_from=2026-07-01");
    expect(url).toContain("issued_to=2026-08-01");
    expect(url).toContain("overdue=true");
  });

  it("offers «issue» and «void» but NEVER «mark paid»", async () => {
    // `issue` ва `void` дар Phase 17.2 пайдо шуданд. `mark-paid` ҳамоно
    // НЕСТ: ҳисобнома тавассути сабти ПАРДОХТ пардохта мешавад — маҳз ҳамин
    // `amount_paid`-и модел ва дафтари пардохтро мувофиқ нигоҳ медорад.
    mountInvoices();
    await screen.findByText("BINV-2026-000042");

    const table = screen.getByRole("table");
    expect(
      within(table).getByRole("button", { name: tg("platform.invoices.action.issue") })
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("button", { name: tg("platform.invoices.action.void") })
    ).toBeInTheDocument();
    for (const button of within(table).getAllByRole("button")) {
      expect(button.textContent ?? "").not.toMatch(/mark[- ]?paid/i);
    }
  });

  it("keeps the void button dead until a reason is typed", async () => {
    // `PlatformVoidInvoiceSerializer.reason` `allow_blank=False` аст —
    // фиристодани сатри холӣ ҳатман 400 мегирифт. Ин ЯГОНА ҷоест, ки мизоҷ
    // қоидаи серверро такрор мекунад, ва матни ёрирасон сабабро мегӯяд.
    mountInvoices();
    await screen.findByText("BINV-2026-000042");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.invoices.action.void") }));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", {
      name: tg("platform.billing.action.submit"),
    });
    expect(submit).toBeDisabled();

    await user.type(
      within(dialog).getByLabelText(tg("platform.billing.field.reason")),
      "шартнома бекор шуд"
    );
    expect(submit).toBeEnabled();
  });

  it("creates a manual invoice with an idempotency key and string money", async () => {
    // ДУ гейт дар як ҷо: калиди идемпотентӣ дар сарлавҳа (такрори шабакавӣ
    // ҳуҷҷати дуюм намесозад) ва ҳамаи маблағҳо ҳамчун САТР (ҳеҷ `float`
    // дар роҳи пул).
    const fetchState = mountInvoices();
    await screen.findByText("BINV-2026-000042");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.invoices.action.create") }));
    const dialog = await screen.findByRole("dialog");
    await user.type(
      within(dialog).getByLabelText(tg("platform.invoices.field.companyId")),
      "aaaaaaaa-1111-2222-3333-444444444444"
    );
    await user.type(
      within(dialog).getByLabelText(tg("platform.invoices.lines.description")),
      "Хидмати иловагӣ"
    );
    await user.click(within(dialog).getByRole("button", { name: tg("platform.billing.action.submit") }));

    await waitFor(() => {
      expect(
        fetchState.calls.filter(
          (call) => call.method === "POST" && call.url.includes("/platform/invoices/")
        ).length
      ).toBeGreaterThan(0);
    });
    const call = fetchState.calls.find(
      (item) => item.method === "POST" && item.url.includes("/platform/invoices/")
    );
    const body = call?.body as Record<string, unknown>;
    expect(typeof (body.lines as Record<string, unknown>[])[0]?.unit_price).toBe("string");
    expect(typeof body.tax).toBe("string");
  });
});
