// Тестҳои саҳифаи WEBHOOK-ҳо (Phase 12).
//
// Панҷ доми воқеӣ:
//   1. ҳар сабаби `webhook_url_forbidden` паёми ҶУДО дорад ва он ба МАЙДОНИ
//      `url` мечаспад, на ба хатои умумии форма;
//   2. интихобкунандаи 136 рӯйдод бе ҷустуҷӯ ва бе «ҳамаи домен» кор
//      намекунад;
//   3. `POST /test/` 202 медиҳад — матн «ба навбат гузошта шуд» аст, на
//      «фиристода шуд»;
//   4. 409 диалоги «касе дигар тағйир дод»-ро мекушояд;
//   5. `disabled_by_failures` banner-и намоён медиҳад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LOCALES, translate, webhookUrlReasonMessage } from "@buildhub/i18n";
import { WEBHOOK_FORBID_REASONS } from "@buildhub/types";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { callArgs } from "../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import WebhooksPage from "../../../(protected)/settings/integrations/webhooks/page";
import {
  ALL_INTEGRATION_PERMISSIONS,
  conflictError,
  makeDelivery,
  makeEndpoint,
  makeEventCatalog,
  makeIntegrationsAuth,
  paginated,
  urlForbiddenError,
  type IntegrationsClientStub,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

vi.mock("../../saas/shared/entitlements", () => ({
  useEntitlements: () => ({ hasFeature: () => true }),
}));

const t = (key: string): string => translate("tg", key);

beforeEach(() => {
  resetNavigation("/settings/integrations/webhooks");
});

afterEach(() => {
  auth.state = null;
});

function mount(stub: IntegrationsClientStub["webhooks"]) {
  auth.state = makeIntegrationsAuth({
    permissions: [...ALL_INTEGRATION_PERMISSIONS],
    integrations: {
      webhooks: {
        events: async () => makeEventCatalog(),
        list: async () => paginated([makeEndpoint()]),
        ...stub,
      },
    },
  });
  renderWithLocale(<WebhooksPage />);
}

async function openCreateForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: t("integrations.webhooks.create") }));
  await screen.findByTestId("bhin-event-picker");
}

// =============================================================================
// 1. Сабабҳои SSRF
// =============================================================================

describe("integrations · сабабҳои `webhook_url_forbidden`", () => {
  it("ҳар сабаб дар ҳар се забон паёми ҶУДО дорад", () => {
    for (const locale of LOCALES) {
      const seen = new Map<string, string>();
      for (const reason of WEBHOOK_FORBID_REASONS) {
        const message = webhookUrlReasonMessage(locale, reason);
        expect(message, `${locale}/${reason}`).not.toBe("");
        // На ба паёми умумӣ меафтад ва на бо сабаби дигар такрор мешавад.
        expect(message, `${locale}/${reason}`).not.toBe(
          translate(locale, "integrations.urlReason.unknown")
        );
        expect(seen.get(message), `${locale}/${reason}`).toBeUndefined();
        seen.set(message, reason);
      }
    }
  });

  it.each(["private_ip", "loopback", "scheme", "port", "userinfo", "redirect", "dns_failed", "url_too_long"])(
    "сабаби «%s» ҳамчун хатои МАЙДОНИ `url` нишон дода мешавад",
    async (reason) => {
      const user = userEvent.setup();
      mount({ create: async () => Promise.reject(urlForbiddenError(reason)) });

      await openCreateForm(user);
      await user.type(
        screen.getByLabelText(new RegExp(t("integrations.webhooks.name"))),
        "Санҷишӣ"
      );
      await user.type(
        screen.getByLabelText(new RegExp(t("integrations.webhooks.url"))),
        "https://example.com/hook"
      );
      await user.click(screen.getByLabelText(/crm\.note\.created/));
      await user.click(screen.getByRole("button", { name: t("integrations.common.action.save") }));

      const expected = translate("tg", `integrations.urlReason.${reason}`);
      const alerts = await screen.findAllByRole("alert");
      expect(alerts.some((node) => (node.textContent ?? "").includes(expected))).toBe(true);

      // Майдон `aria-invalid` мегирад — маъмур мебинад, КАДОМ майдон хато дорад.
      expect(screen.getByLabelText(new RegExp(t("integrations.webhooks.url")))).toHaveAttribute(
        "aria-invalid",
        "true"
      );
    }
  );
});

// =============================================================================
// 2. Интихобкунандаи рӯйдод
// =============================================================================

describe("integrations · интихобкунандаи рӯйдод", () => {
  it("ҷустуҷӯ рӯйхатро филтр мекунад, вале интихобро НАМЕКУШАД", async () => {
    const user = userEvent.setup();
    mount({});
    await openCreateForm(user);

    await user.click(screen.getByLabelText(/crm\.note\.created/));
    expect(screen.getByTestId("bhin-event-count")).toHaveTextContent("1");

    await user.type(screen.getByLabelText(t("integrations.webhooks.eventSearch")), "invoice");

    // Рӯйдоди CRM аз намоиш рафт…
    expect(screen.queryByLabelText(/crm\.note\.created/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/finance\.invoice\.approved/)).toBeInTheDocument();
    // …вале интихоб ҳамоно як рӯйдод аст.
    expect(screen.getByTestId("bhin-event-count")).toHaveTextContent("1");
  });

  it("ҷустуҷӯи бенатиҷа паёми ошкор медиҳад", async () => {
    const user = userEvent.setup();
    mount({});
    await openCreateForm(user);

    await user.type(screen.getByLabelText(t("integrations.webhooks.eventSearch")), "zzzzz");
    expect(screen.getByText(t("integrations.webhooks.eventNoResults"))).toBeInTheDocument();
  });

  it("«ҳамаи домен» ҳамаи рӯйдодҳои ҳамон доменро интихоб мекунад", async () => {
    const user = userEvent.setup();
    mount({});
    await openCreateForm(user);

    const picker = screen.getByTestId("bhin-event-picker");
    const toggle = within(picker).getByText(t("integrations.webhooks.eventSelectDomain"), {
      selector: "button[data-domain-toggle='crm']",
    });
    await user.click(toggle);

    // Домени `crm` дар каталоги санҷишӣ се рӯйдод дорад.
    expect(screen.getByTestId("bhin-event-count")).toHaveTextContent("3");
    // Тугма акнун «тоза кардани домен» мешавад ва `aria-pressed` дорад.
    expect(
      within(picker).getByRole("button", { name: t("integrations.webhooks.eventClearDomain") })
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("«интихоби ҳама» ҳамаи каталогро мегирад ва «тоза кардан» онро мекушад", async () => {
    const user = userEvent.setup();
    mount({});
    await openCreateForm(user);

    await user.click(screen.getByRole("button", { name: t("integrations.webhooks.eventSelectAll") }));
    expect(screen.getByTestId("bhin-event-count")).toHaveTextContent("5");

    await user.click(screen.getByRole("button", { name: t("integrations.webhooks.eventClearAll") }));
    expect(screen.getByTestId("bhin-event-count")).toHaveTextContent("0");
  });

  it("бе рӯйдод нигоҳ доштан хатои ошкор медиҳад", async () => {
    const user = userEvent.setup();
    const create = vi.fn();
    mount({ create });
    await openCreateForm(user);

    await user.type(screen.getByLabelText(new RegExp(t("integrations.webhooks.name"))), "Х");
    await user.type(
      screen.getByLabelText(new RegExp(t("integrations.webhooks.url"))),
      "https://example.com/hook"
    );
    // Тугма хомӯш аст — дархост умуман намеравад.
    expect(screen.getByRole("button", { name: t("integrations.common.action.save") })).toBeDisabled();
    expect(create).not.toHaveBeenCalled();
  });
});

// =============================================================================
// 3. Тугмаи «Санҷиш» — 202
// =============================================================================

describe("integrations · тугмаи «Санҷиш»", () => {
  it("матни «ба навбат гузошта шуд» медиҳад, на «фиристода шуд»", async () => {
    const user = userEvent.setup();
    const test = vi.fn(async () => makeDelivery({ status: "pending", response_status: null }));
    const list = vi.fn(async () => paginated([makeEndpoint()]));
    mount({ test, list });

    await user.click(await screen.findByRole("button", { name: t("integrations.webhooks.test") }));

    const notice = await screen.findByTestId("bhin-test-notice");
    expect(notice).toHaveTextContent(t("integrations.webhooks.testQueued"));
    // Ҷавоб 202 аст: ҳолати таҳвил ҳанӯз `pending` мебошад ва матн набояд
    // ваъдаи «расид»-ро диҳад.
    expect(notice.textContent ?? "").toContain(t("integrations.webhooks.testHint"));

    // Пас аз санҷиш рӯйхат аз нав хонда мешавад.
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(1));
  });
});

// =============================================================================
// 4. 409 — касе дигар тағйир дод
// =============================================================================

describe("integrations · ихтилофи версия", () => {
  it("409 диалоги «аз нав бор кунед»-ро мекушояд", async () => {
    const user = userEvent.setup();
    mount({ update: async () => Promise.reject(conflictError()) });

    await user.click(await screen.findByRole("button", { name: t("integrations.common.action.edit") }));
    await screen.findByTestId("bhin-event-picker");
    await user.click(screen.getByRole("button", { name: t("integrations.common.action.save") }));

    expect(await screen.findByText(t("integrations.common.conflictTitle"))).toBeInTheDocument();
    expect(screen.getByText(t("integrations.webhooks.conflictMessage"))).toBeInTheDocument();
  });

  it("`PATCH` версияро аз ҳамон сатр мефиристад", async () => {
    const user = userEvent.setup();
    const update = vi.fn(async () => makeEndpoint({ row_version: 4 }));
    mount({ update });

    await user.click(await screen.findByRole("button", { name: t("integrations.common.action.edit") }));
    await screen.findByTestId("bhin-event-picker");
    await user.click(screen.getByRole("button", { name: t("integrations.common.action.save") }));

    await waitFor(() => expect(update).toHaveBeenCalled());
    const body = callArgs(update)[1] as { expected_version?: number };
    expect(body.expected_version).toBe(3);
  });
});

// =============================================================================
// 5. `disabled_by_failures`
// =============================================================================

describe("integrations · endpoint-и хомӯшшуда", () => {
  it("banner-и намоён бо роҳи барқарорсозӣ нишон медиҳад", async () => {
    const user = userEvent.setup();
    const update = vi.fn(async () => makeEndpoint({ status: "active" }));
    mount({
      list: async () =>
        paginated([
          makeEndpoint({ status: "disabled_by_failures", consecutive_failures: 20, row_version: 9 }),
        ]),
      update,
    });

    const banner = await screen.findByTestId("bhin-disabled-banner");
    expect(banner).toHaveAttribute("role", "alert");
    expect(banner).toHaveTextContent(t("integrations.webhooks.disabledTitle"));
    expect(banner).toHaveTextContent(t("integrations.webhooks.disabledRecovery"));

    // Барқарорсозӣ = `PATCH status=active` бо версияи ҳамон сатр.
    await user.click(
      within(banner).getByRole("button", { name: t("integrations.webhooks.disabledAction") })
    );
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(callArgs(update)[1]).toMatchObject({ status: "active", expected_version: 9 });
  });
});
