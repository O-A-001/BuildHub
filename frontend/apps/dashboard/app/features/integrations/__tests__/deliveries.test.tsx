// Тестҳои ЖУРНАЛИ ТАҲВИЛ (Phase 12).
//
// Се чизи ин саҳифа санҷида мешавад:
//   1. филтрҳо (ҳолат ва коди рӯйдод) ба дархости СЕРВЕР мераванд;
//   2. кушодани сатр payload, порчаи ҷавоб ва вақти кӯшиши ояндаро мекушояд;
//   3. `replay` танҳо барои таҳвили НОКОМ ҳаст ва ҷавоби 422-и сервер ҳамчун
//      «қоидаи бизнес» нишон дода мешавад, на ҳамчун «хатои сервер».
//
// Инчунин диаграмма: SVG-и худӣ `aria-hidden` аст ва рақамҳои расмӣ дар
// ҶАДВАЛи ҳамсоя мемонанд (§124).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import DeliveriesPage from "../../../(protected)/settings/integrations/webhooks/[id]/deliveries/page";
import { callArgs } from "../../../components/__tests__/_harness/stubs";
import {
  ALL_INTEGRATION_PERMISSIONS,
  apiError,
  makeDelivery,
  makeEndpoint,
  makeIntegrationsAuth,
  paginated,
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
  resetNavigation("/settings/integrations/webhooks/hook-1/deliveries");
  setTestParams({ id: "hook-1" });
});

afterEach(() => {
  auth.state = null;
});

function mount(stub: IntegrationsClientStub["webhooks"] = {}) {
  auth.state = makeIntegrationsAuth({
    permissions: [...ALL_INTEGRATION_PERMISSIONS],
    integrations: {
      webhooks: {
        get: async () => makeEndpoint(),
        deliveries: async () => paginated([makeDelivery()]),
        ...stub,
      },
    },
  });
  renderWithLocale(<DeliveriesPage />);
}

describe("integrations · журнали таҳвил", () => {
  it("филтрҳо ба дархости СЕРВЕР мераванд", async () => {
    const user = userEvent.setup();
    const deliveries = vi.fn(async () => paginated([makeDelivery()]));
    mount({ deliveries });

    await screen.findByRole("heading", { level: 1, name: t("integrations.deliveries.title") });

    await user.selectOptions(await screen.findByLabelText(t("integrations.deliveries.filterStatus")), "failed");

    await waitFor(() => {
      const last = callArgs(deliveries, deliveries.mock.calls.length - 1)[1] as
        | { status?: string }
        | undefined;
      expect(last?.status).toBe("failed");
    });

    await user.type(
      screen.getByLabelText(t("integrations.deliveries.filterEvent")),
      "crm.note.created"
    );

    await waitFor(() => {
      const last = callArgs(deliveries, deliveries.mock.calls.length - 1)[1] as
        | { event_code?: string }
        | undefined;
      expect(last?.event_code).toBe("crm.note.created");
    });
  });

  it("кушодани сатр payload ва порчаи ҷавобро нишон медиҳад", async () => {
    const user = userEvent.setup();
    mount({
      deliveries: async () =>
        paginated([
          makeDelivery({
            response_snippet: "{\"received\":true}",
            next_attempt_at: "2026-08-14T10:00:00Z",
          }),
        ]),
    });

    const expand = await screen.findByRole("button", { name: t("integrations.deliveries.expand") });
    expect(expand).toHaveAttribute("aria-expanded", "false");

    await user.click(expand);

    expect(expand).toHaveAttribute("aria-expanded", "true");
    const payload = await screen.findByTestId("bhin-delivery-payload");
    expect(payload.textContent ?? "").toContain("note-1");
    expect(screen.getByText(/received/)).toBeInTheDocument();
    // Матни ошкор: payload дар сервер аллакай ниқоб шудааст.
    expect(screen.getByText(t("integrations.deliveries.payloadHint"))).toBeInTheDocument();
  });

  it("`replay` танҳо барои таҳвили НОКОМ ҳаст", async () => {
    mount({
      deliveries: async () =>
        paginated([
          makeDelivery({ id: "ok-1", status: "succeeded" }),
          makeDelivery({ id: "bad-1", status: "exhausted" }),
        ]),
    });

    await screen.findByRole("heading", { level: 1, name: t("integrations.deliveries.title") });
    const buttons = screen.queryAllByRole("button", { name: t("integrations.deliveries.replay") });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAttribute("data-delivery", "bad-1");
  });

  it("`replay` таҳвили НАВ месозад ва рӯйхатро нав мекунад", async () => {
    const user = userEvent.setup();
    const replay = vi.fn(async () => makeDelivery({ id: "del-2", replay_of_id: "bad-1" }));
    const deliveries = vi.fn(async () =>
      paginated([makeDelivery({ id: "bad-1", status: "failed" })])
    );
    mount({ deliveries, replay });

    await user.click(await screen.findByRole("button", { name: t("integrations.deliveries.replay") }));

    await waitFor(() => expect(replay).toHaveBeenCalledWith("bad-1"));
    expect(await screen.findByTestId("bhin-replay-notice")).toHaveTextContent(
      t("integrations.deliveries.replayQueued")
    );
  });

  it("рад кардани такрор (422) ҳамчун қоидаи бизнес нишон дода мешавад", async () => {
    const user = userEvent.setup();
    mount({
      deliveries: async () => paginated([makeDelivery({ id: "bad-1", status: "failed" })]),
      replay: async () =>
        Promise.reject(
          apiError(422, "webhook_replay_not_allowed", { details: { reason: "endpoint_disabled" } })
        ),
    });

    await user.click(await screen.findByRole("button", { name: t("integrations.deliveries.replay") }));

    expect(
      await screen.findByText(t("integrations.errors.webhook_replay_not_allowed"))
    ).toBeInTheDocument();
  });

  it("диаграмма `aria-hidden` аст ва ҷадвали ҳатмӣ дорад", async () => {
    mount({
      deliveries: async () => paginated([makeDelivery()]),
    });

    const chart = await screen.findByTestId("bhin-delivery-chart");
    // Ҳар SVG аз дарахти дастрасӣ хориҷ аст.
    for (const svg of chart.querySelectorAll("svg")) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
      // Матни дохили `viewBox` манъ аст — он ҳамроҳи контейнер миқёс мешавад.
      expect(svg.querySelector("text")).toBeNull();
      expect(svg.getAttribute("viewBox")).toMatch(/^0 0 100 \d+$/);
      expect(svg.querySelector("rect")).not.toBeNull();
    }
    // Маълумоти РАСМӢ — ҷадвали ҳамсоя.
    const table = within(chart).getByRole("table", {
      name: t("integrations.deliveries.chartTableCaption"),
    });
    expect(table).toBeInTheDocument();
    // Ҳафт рӯз ҳамеша дар ҷадвал ҳастанд, ҳатто агар холӣ бошанд.
    expect(within(table).getAllByRole("row")).toHaveLength(8);
  });

  it("banner-и `disabled_by_failures`-ро низ нишон медиҳад", async () => {
    mount({ get: async () => makeEndpoint({ status: "disabled_by_failures" }) });

    const banner = await screen.findByTestId("bhin-disabled-banner");
    expect(banner).toHaveTextContent(t("integrations.webhooks.disabledTitle"));
  });
});
