// Муҳаррири план: `code` тағйирнопазир, «бемаҳдудият» `null` мефиристад ва
// `plan_feature_unknown` матни фаҳмо мегирад.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import NewPlanPage from "../../(platform)/plans/new/page";
import EditPlanPage from "../../(platform)/plans/[planId]/page";
import PlatformLayout from "../../(platform)/layout";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import {
  apiError,
  installFetch,
  platformSession,
  type FakeReply,
  type InstalledFetch,
} from "./_harness/platformFetch";
import { FAKE_PLAN_ID, fakeDashboard, fakePlan, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

const DETAIL_PATH = `/platform/plans/${FAKE_PLAN_ID}/`;

/** Реҷаи ТАҲРИР: `GET` планро медиҳад, `PATCH` ҷавоби навшударо. */
function mountEdit(onWrite?: FakeReply): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    // Ҳамон роҳ ҳам `GET`, ҳам `PATCH` мегирад; бадан танҳо дар `PATCH` ҳаст.
    [DETAIL_PATH]: (body) =>
      body === undefined
        ? { status: 200, body: fakePlan() }
        : (onWrite ?? { status: 200, body: fakePlan() }),
  });
  setTestParams({ planId: FAKE_PLAN_ID });
  renderPlatform(
    <PlatformLayout>
      <EditPlanPage />
    </PlatformLayout>
  );
  return fetchState;
}

/** Реҷаи САХТАН. */
function mountCreate(onWrite?: FakeReply): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/plans/": (body) =>
      body === undefined
        ? { status: 200, body: { count: 0, next: null, previous: null, results: [] } }
        : (onWrite ?? { status: 201, body: fakePlan() }),
  });
  renderPlatform(
    <PlatformLayout>
      <NewPlanPage />
    </PlatformLayout>
  );
  return fetchState;
}

describe("platform plan editor", () => {
  beforeEach(() => {
    resetNavigation("/plans/new");
  });

  it("keeps `code` editable while creating", async () => {
    mountCreate();
    const code = await screen.findByLabelText(tg("platform.plan.field.code"));
    expect(code).not.toHaveAttribute("readonly");
    expect(screen.getByText(tg("platform.plan.field.codeHint"))).toBeInTheDocument();
  });

  it("makes `code` read-only while editing and explains why", async () => {
    // `Subscription.plan_code` ва `BillingInvoice.plan_code` нусхаи МУНҶАМИДи
    // ҳамин сатранд — ивази он ҳисобномаи кӯҳнаро ба коди мавҷуднабуда
    // мебаст. Backend 400 медиҳад ва UI умуман имкони таҳрир намедиҳад.
    mountEdit();
    const code = await screen.findByLabelText(tg("platform.plan.field.code"));
    expect(code).toHaveAttribute("readonly");
    expect(screen.getByText(tg("platform.plan.field.codeLocked"))).toBeInTheDocument();
  });

  it("never sends `code` in the PATCH body", async () => {
    const fetchState = mountEdit();
    await screen.findByLabelText(tg("platform.plan.field.code"));

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.plan.action.save") }));

    await waitFor(() => {
      expect(fetchState.matching(DETAIL_PATH).some((call) => call.method === "PATCH")).toBe(true);
    });
    const call = fetchState.matching(DETAIL_PATH).find((item) => item.method === "PATCH");
    expect(Object.keys(call?.body as Record<string, unknown>)).not.toContain("code");
  });

  it("sends `null` — never `0` — for a limit left empty", async () => {
    // `services_entitlements.get_limit` `null`-ро БЕМАҲДУДИЯТ ва `0`-ро
    // «тамоман манъ» мехонад. Табдили холӣ ба сифр плани `enterprise`-ро ба
    // плани комилан баста мубаддал мекард.
    const fetchState = mountEdit();
    await screen.findByLabelText(tg("platform.plan.field.code"));

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.plan.action.save") }));

    await waitFor(() => {
      expect(fetchState.matching(DETAIL_PATH).some((call) => call.method === "PATCH")).toBe(true);
    });
    const body = fetchState.matching(DETAIL_PATH).find((item) => item.method === "PATCH")?.body as {
      limits: Record<string, number | null>;
    };
    // `units` дар fixture `null` аст, `custom_domains` умуман калид надорад —
    // ҳарду ба майдони холӣ ва аз он ҷо ба `null` мераванд.
    expect(body.limits.units).toBeNull();
    expect(body.limits.custom_domains).toBeNull();
    expect(body.limits.units).not.toBe(0);
    // Ҳудуди муқарраршуда бетағйир мемонад.
    expect(body.limits.users).toBe(50);
  });

  it("keeps an explicit zero as zero", async () => {
    // `0` маънои «тамоман манъ» дорад ва он қимати ҳақиқист — UI набояд
    // онро ҳамчун «холӣ» бихонад.
    const fetchState = mountEdit();
    const usersLimit = await screen.findByLabelText(tg("saas.limits.users.name"));

    const user = userEvent.setup();
    await user.clear(usersLimit);
    await user.type(usersLimit, "0");
    await user.click(screen.getByRole("button", { name: tg("platform.plan.action.save") }));

    await waitFor(() => {
      expect(fetchState.matching(DETAIL_PATH).some((call) => call.method === "PATCH")).toBe(true);
    });
    const body = fetchState.matching(DETAIL_PATH).find((item) => item.method === "PATCH")?.body as {
      limits: Record<string, number | null>;
    };
    expect(body.limits.users).toBe(0);
  });

  it("turns `plan_feature_unknown` into a readable message with the offending key", async () => {
    const fetchState = installFetch({
      ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
      [DETAIL_PATH]: (body) =>
        body === undefined
          ? { status: 200, body: fakePlan() }
          : {
              status: 422,
              body: {
                error: {
                  code: "plan_feature_unknown",
                  message: "raw backend message",
                  details: {
                    field: "entitlements",
                    unknown: ["crm_pro"],
                    known: ["crm", "construction"],
                  },
                  request_id: "req-42",
                },
              },
            },
    });
    setTestParams({ planId: FAKE_PLAN_ID });
    renderPlatform(
      <PlatformLayout>
        <EditPlanPage />
      </PlatformLayout>
    );

    await screen.findByLabelText(tg("platform.plan.field.code"));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.plan.action.save") }));

    // Матни тарҷумашуда, на коди хом ва на паёми хоми backend (§127).
    expect(
      await screen.findByText(new RegExp(tg("platform.errors.plan_feature_unknown")))
    ).toBeInTheDocument();
    expect(screen.queryByText("raw backend message")).toBeNull();
    // Калиди АЙБДОР ошкоро нишон дода мешавад — вагарна оператор дар байни
    // 14 имконият кадомашро хато навиштааст, намедонист.
    expect(screen.getByText(/crm_pro/)).toBeInTheDocument();
    // `request_id` низ дар экран аст — он ба тими платформа мефиристад.
    expect(screen.getByText(/req-42/)).toBeInTheDocument();
    expect(fetchState.calls.length).toBeGreaterThan(0);
  });

  it("shows «not found» instead of a technical failure for a stale plan link", async () => {
    installFetch({
      ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
      [DETAIL_PATH]: apiError(404, "plan_not_found"),
    });
    setTestParams({ planId: FAKE_PLAN_ID });
    renderPlatform(
      <PlatformLayout>
        <EditPlanPage />
      </PlatformLayout>
    );

    expect(await screen.findByText(tg("platform.plan.notFound"))).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: tg("platform.plan.backToList") })
    ).toBeInTheDocument();
  });

  it("names every feature from the code registry — no raw codes in the form", async () => {
    // Рӯйхат аз `FEATURE_CODES` меояд ва номҳо аз калидҳои
    // `saas.features.<code>.name` — ҳамон `name_key`-и `feature_registry.py`.
    mountCreate();
    await screen.findByLabelText(tg("platform.plan.field.code"));

    expect(screen.getByLabelText(tg("saas.features.crm.name"))).toBeInTheDocument();
    expect(screen.getByLabelText(tg("saas.features.advanced_analytics.name"))).toBeInTheDocument();
    expect(screen.getByLabelText(tg("saas.limits.storage_bytes.name"))).toBeInTheDocument();
    expect(screen.queryByText("advanced_analytics")).toBeNull();
  });
});
