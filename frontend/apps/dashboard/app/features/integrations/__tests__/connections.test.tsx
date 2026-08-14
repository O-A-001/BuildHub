// Тестҳои бахши ПАЙВАНДҲО (Phase 12, §W2-E).
//
// Панҷ даъвои асосӣ:
//
//   1. ҳолати ҲИСОБШУДА (`status`) бар нияти эълоншуда (`requested_status`)
//      БАРТАРӢ дорад — «Пайваст шуд»-и дурӯғ манъ;
//   2. `no_active_backing` ҷумлаи ХУДРО мегирад, ки қадами баъдиро мегӯяд;
//   3. `PATCH` версияро мефиристад ва 409 паёми конфликт медиҳад;
//   4. `422 secret_like_key` калидҳои РАДшударо номбар мекунад;
//   5. `409 duplicate` аз конфликти версия ҶУДО хонда мешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { callArgs } from "../../../components/__tests__/_harness/stubs";
import OverviewPage from "../../../(protected)/settings/integrations/page";
import {
  ALL_INTEGRATION_PERMISSIONS,
  conflictError,
  duplicateConnectionError,
  makeConnection,
  makeIntegrationsAuth,
  makeProviderCatalog,
  paginated,
  secretLikeSettingsError,
  type IntegrationsClientStub,
} from "./_support";
import type { IntegrationOverview } from "@buildhub/types";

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

const EMPTY_OVERVIEW: IntegrationOverview = {
  api_keys: { total: 0, active: 0, revoked: 0, expiring_soon: 0 },
  webhooks: { total: 0, active: 0, paused: 0, disabled_by_failures: 0 },
  deliveries_24h: { total: 0, succeeded: 0, failed: 0, pending: 0, exhausted: 0 },
  deliveries_7d: [],
  last_delivery_at: null,
  last_failure_at: null,
  attention: [],
  window_hours: 24,
  generated_at: "2026-08-14T09:00:00Z",
};

beforeEach(() => {
  resetNavigation("/settings/integrations");
});

afterEach(() => {
  auth.state = null;
});

function mount(
  stub: IntegrationsClientStub["connections"] = {},
  permissions: readonly string[] = ALL_INTEGRATION_PERMISSIONS
) {
  auth.state = makeIntegrationsAuth({
    permissions: [...permissions],
    integrations: {
      overview: { get: async () => EMPTY_OVERVIEW },
      connections: {
        providers: async () => makeProviderCatalog(),
        list: async () => paginated([]),
        ...stub,
      },
    },
  });
  renderWithLocale(<OverviewPage />);
}

/** Диалоги кушода — тугмаи тасдиқ бо тугмаи корт ҳамном аст. */
function dialog(): HTMLElement {
  return screen.getByRole("dialog");
}

/** Корти як provider — ҳар даъво дар доираи корти ХУДАШ санҷида мешавад. */
async function card(providerCode: string): Promise<HTMLElement> {
  const cards = await screen.findByTestId("bhin-connections");
  const node = cards.querySelector<HTMLElement>(`[data-provider="${providerCode}"]`);
  if (node === null) throw new Error(`корти «${providerCode}» ёфт нашуд`);
  return node;
}

// =============================================================================
// 1. Каталог
// =============================================================================

describe("integrations · каталоги provider", () => {
  it("ҳар ду provider-и реестрро ҳамчун корт нишон медиҳад", async () => {
    mount();

    const webhook = await card("generic_webhook");
    expect(within(webhook).getByRole("heading", { level: 3 })).toHaveTextContent(
      t("integrations.provider.generic_webhook.name")
    );
    expect(webhook).toHaveTextContent(t("integrations.provider.generic_webhook.description"));

    const api = await card("rest_api_key");
    expect(within(api).getByRole("heading", { level: 3 })).toHaveTextContent(
      t("integrations.provider.rest_api_key.name")
    );
  });

  it("қобилиятҳо ҳамчун матн номбар мешаванд, на ҳамчун коди хом", async () => {
    mount();
    const webhook = await card("generic_webhook");
    expect(webhook).toHaveTextContent(t("integrations.capability.signed_payload"));
    expect(webhook).toHaveTextContent(t("integrations.capability.replay"));
    expect(webhook.textContent ?? "").not.toContain("signed_payload");
  });

  it("provider-и пайваст нашуда «Пайваст нашудааст» мегирад", async () => {
    mount();
    const webhook = await card("generic_webhook");
    expect(webhook).toHaveTextContent(t("integrations.connections.notConnected"));
    expect(webhook).toHaveAttribute("data-status", "none");
  });
});

// =============================================================================
// 2. Ҳолати ҲИСОБШУДА бар нияти эълоншуда
// =============================================================================

describe("integrations · ҳолати ҳисобшудаи пайванд", () => {
  it("`status`-и ҳисобшуда бартарӣ дорад, на `requested_status`", async () => {
    // Ният «пайваст», вале объекти пуштибони фаъол нест -> сервер `error` дод.
    mount({
      list: async () =>
        paginated([
          makeConnection({
            status: "error",
            status_reason: "no_active_backing",
            requested_status: "connected",
          }),
        ]),
    });

    const webhook = await card("generic_webhook");
    // Нишона аз `status` сохта мешавад…
    expect(webhook).toHaveAttribute("data-status", "error");
    expect(within(webhook).getByText(t("integrations.connectionStatus.error"))).toBeInTheDocument();
    // …ва «Пайваст» ҳеҷ ҷо ҳамчун ҲОЛАТ нишон дода намешавад.
    const badge = webhook.querySelector('[data-code="connected"]');
    expect(badge).toBeNull();
  });

  it("`no_active_backing` ҷумлаи ХУДРО бо қадами баъдӣ мегирад", async () => {
    mount({
      list: async () =>
        paginated([
          makeConnection({
            status: "error",
            status_reason: "no_active_backing",
            requested_status: "connected",
          }),
        ]),
    });

    const webhook = await card("generic_webhook");
    const reason = webhook.querySelector('[data-reason="no_active_backing"]');
    expect(reason).not.toBeNull();
    expect(reason?.textContent ?? "").toBe(
      t("integrations.connectionReason.no_active_backing")
    );
    // Коди хом ба экран намебарояд (§127).
    expect(webhook.textContent ?? "").not.toContain("no_active_backing");
  });

  it("нияти эълоншуда танҳо ҳангоми ИХТИЛОФ нишон дода мешавад", async () => {
    mount({
      list: async () =>
        paginated([
          makeConnection({
            status: "error",
            status_reason: "no_active_backing",
            requested_status: "connected",
          }),
        ]),
    });
    const withConflict = await card("generic_webhook");
    expect(withConflict.querySelector('[data-requested="connected"]')).not.toBeNull();
  });

  it("ҳолати солим сатри «нияти эълоншуда»-ро такрор намекунад", async () => {
    mount({ list: async () => paginated([makeConnection()]) });
    const healthy = await card("generic_webhook");
    expect(healthy).toHaveAttribute("data-status", "connected");
    expect(healthy.querySelector("[data-requested]")).toBeNull();
    expect(healthy.querySelector("[data-reason]")).toBeNull();
  });

  it("сабаби НОШИНОС ба ҷумлаи умумӣ меафтад, на ба коди хом", async () => {
    mount({
      list: async () =>
        paginated([
          makeConnection({ status: "error", status_reason: "some_new_reason" }),
        ]),
    });
    const webhook = await card("generic_webhook");
    expect(webhook).toHaveTextContent(t("integrations.connectionReason.unknown"));
    expect(webhook.textContent ?? "").not.toContain("some_new_reason");
  });
});

// =============================================================================
// 3. Амалҳо
// =============================================================================

describe("integrations · амалҳои пайванд", () => {
  it("«Пайваст кардан» бо калиди идемпотентӣ меравад", async () => {
    const user = userEvent.setup();
    const create = vi.fn(async () => makeConnection());
    mount({ create });

    const webhook = await card("generic_webhook");
    await user.click(
      within(webhook).getByRole("button", { name: t("integrations.connections.connect") })
    );

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(callArgs(create)[0]).toMatchObject({ provider_code: "generic_webhook" });
    const key = callArgs(create)[1];
    expect(typeof key).toBe("string");
    expect(String(key).length).toBeGreaterThan(8);
  });

  it("«Қатъ кардан» `PATCH`-и версиядор мефиристад", async () => {
    const user = userEvent.setup();
    const update = vi.fn(async () => makeConnection({ status: "disconnected" }));
    mount({ list: async () => paginated([makeConnection({ row_version: 7 })]), update });

    const webhook = await card("generic_webhook");
    await user.click(
      within(webhook).getByRole("button", { name: t("integrations.connections.disconnect") })
    );

    // Диалог ошкоро мегӯяд, ки калидҳо ва webhook-ҳо даст намехӯранд.
    expect(
      await screen.findByText(t("integrations.connections.disconnectMessage"))
    ).toBeInTheDocument();
    // Тугмаи ТАСДИҚ дар диалог ҳамон номро дорад, ки тугмаи корт — бинобар ин
    // ҷустуҷӯ ба доираи диалог маҳдуд мешавад.
    await user.click(
      within(dialog()).getByRole("button", { name: t("integrations.connections.disconnect") })
    );

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(callArgs(update)[1]).toMatchObject({
      status: "disconnected",
      expected_version: 7,
    });
  });

  it("пайванди қатъшуда тугмаи «Аз нав пайваст кардан» мегирад", async () => {
    const user = userEvent.setup();
    const update = vi.fn(async () => makeConnection());
    mount({
      list: async () =>
        paginated([
          makeConnection({ status: "disconnected", requested_status: "disconnected" }),
        ]),
      update,
    });

    const webhook = await card("generic_webhook");
    await user.click(
      within(webhook).getByRole("button", { name: t("integrations.connections.reconnect") })
    );

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(callArgs(update)[1]).toMatchObject({ status: "connected" });
  });

  it("бе `integration.manage` ягон тугмаи амал нест", async () => {
    mount({ list: async () => paginated([makeConnection()]) }, [
      "integration.view",
      "integration.view_deliveries",
    ]);

    const webhook = await card("generic_webhook");
    expect(
      within(webhook).queryByRole("button", { name: t("integrations.connections.disconnect") })
    ).not.toBeInTheDocument();
    expect(
      within(webhook).queryByRole("button", { name: t("integrations.connections.remove") })
    ).not.toBeInTheDocument();
    // Вале ҳолат ҳамоно дида мешавад — хониш `integration.view` мегирад.
    expect(webhook).toHaveAttribute("data-status", "connected");
  });
});

// =============================================================================
// 4. Хатоҳо
// =============================================================================

describe("integrations · хатоҳои пайванд", () => {
  it("`422 secret_like_key` калидҳои РАДшударо номбар мекунад", async () => {
    const user = userEvent.setup();
    mount({
      create: async () =>
        Promise.reject(secretLikeSettingsError(["api_secret", "webhook_token"])),
    });

    const webhook = await card("generic_webhook");
    await user.click(
      within(webhook).getByRole("button", { name: t("integrations.connections.connect") })
    );

    expect(
      await screen.findByText(t("integrations.connections.secretLikeKey"))
    ).toBeInTheDocument();
    expect(screen.getByText(/api_secret, webhook_token/)).toBeInTheDocument();
    // Матн мегӯяд, ки ҷои сирр куҷост.
    expect(
      screen.getByText(t("integrations.connections.secretLikeKeyHint"))
    ).toBeInTheDocument();
  });

  it("`409 duplicate` аз конфликти ВЕРСИЯ ҷудо хонда мешавад", async () => {
    const user = userEvent.setup();
    mount({ create: async () => Promise.reject(duplicateConnectionError()) });

    const webhook = await card("generic_webhook");
    await user.click(
      within(webhook).getByRole("button", { name: t("integrations.connections.connect") })
    );

    expect(
      await screen.findByText(t("integrations.connections.duplicate"))
    ).toBeInTheDocument();
    // «Аз нав бор кунед»-и конфликти версия ин ҷо НАМЕБАРОЯД.
    expect(
      screen.queryByText(t("integrations.connections.conflictMessage"))
    ).not.toBeInTheDocument();
  });

  it("`409 stale_version` паёми «касе дигар тағйир дод» медиҳад", async () => {
    const user = userEvent.setup();
    mount({
      list: async () => paginated([makeConnection()]),
      update: async () => Promise.reject(conflictError()),
    });

    const webhook = await card("generic_webhook");
    await user.click(
      within(webhook).getByRole("button", { name: t("integrations.connections.disconnect") })
    );
    await user.click(
      within(dialog()).getByRole("button", { name: t("integrations.connections.disconnect") })
    );

    expect(
      await screen.findByText(t("integrations.connections.conflictMessage"))
    ).toBeInTheDocument();
    expect(
      screen.queryByText(t("integrations.connections.duplicate"))
    ).not.toBeInTheDocument();
  });
});
