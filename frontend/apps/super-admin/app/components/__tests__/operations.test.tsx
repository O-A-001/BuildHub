// Саҳифаи «Амалиёт» (Phase 17.6).
//
// *** ЧИ ИН ФАЙЛ ҚУЛФ МЕКУНАД ***
// Се ваъдаи хатарнок, ки backend ошкоро ҳуҷҷат кардааст ва UI набояд онҳоро
// содда кунад:
//
//   1. `celery_workers.worker_count === 0` != «Celery хомӯш аст»;
//   2. `storage.ok === true` метавонад «ҳеҷ ченкунӣ иҷро нашуд» бошад;
//   3. феҳристи диққат БУРИДА мешавад ва `total` ҷамъи воқеӣ НЕСТ.
//
// Плюс: се рӯйхат саҳифабандии ҶУДО доранд (як `?page=` ҳар серо якҷоя
// ҳаракат медод) ва ҳалли нокомии вазифа ба роҳи ДУРУСТ меравад.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import type { PlatformRole } from "@buildhub/types";
import PlatformLayout from "../../(platform)/layout";
import OperationsPage from "../../(platform)/operations/page";
import { currentUrl, resetNavigation, setTestLocation } from "./_harness/nextNavigation";
import { installFetch, page, platformSession, type InstalledFetch } from "./_harness/platformFetch";
import {
  FAKE_TASK_FAILURE_ID,
  fakeAttentionFeed,
  fakeDashboard,
  fakeHealth,
  fakeNotificationDeliveryRow,
  fakeOperationsSummary,
  fakeTaskFailureRow,
  fakeWebhookDeliveryRow,
  renderPlatform,
} from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

function mount(
  overrides: Record<string, unknown> = {},
  role: PlatformRole = "super_admin"
): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() }, role }),
    "/platform/operations/attention/": { status: 200, body: fakeAttentionFeed() },
    "/platform/operations/health/": { status: 200, body: fakeHealth() },
    "/platform/operations/webhook-deliveries/": page([fakeWebhookDeliveryRow()]),
    "/platform/operations/notification-deliveries/": page([fakeNotificationDeliveryRow()]),
    "/platform/operations/task-failures/": page([fakeTaskFailureRow()]),
    "/platform/operations/": { status: 200, body: fakeOperationsSummary() },
    ...overrides,
  });
  renderPlatform(
    <PlatformLayout>
      <OperationsPage />
    </PlatformLayout>
  );
  return fetchState;
}

describe("platform operations page", () => {
  beforeEach(() => {
    resetNavigation("/operations");
  });

  it("shows the summary numbers with their exact meaning", async () => {
    mount();

    expect(await screen.findByText(tg("platform.operations.summary.title"))).toBeInTheDocument();
    // Рақами `disabled` аз `paused` ҶУДОСТ: якум қарори СИСТЕМА, дуюм қарори
    // соҳиб — омехтани онҳо оператори дастгириро ба ҷои нодуруст мебурд.
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText(tg("platform.operations.summary.endpointsDisabledHint"))).toBeInTheDocument();
    // Реестри вазифаҳо ҶАМЪбаст аст ва тиреза ба он дахл надорад.
    expect(screen.getByText(tg("platform.operations.summary.tasksHint"))).toBeInTheDocument();
  });

  it("warns OUT LOUD that the attention feed was truncated", async () => {
    // Fixture `row_limit_per_code = 2` дорад ва ду сатри ҲАМОН код медиҳад —
    // маҳз ҳолати буриш. Бе огоҳӣ «2 мушкил» ҳамчун «ҳамагӣ 2 мушкил» хонда
    // мешуд, дар ҳоле ки шояд садто бошад.
    mount();

    expect(await screen.findByText(tg("platform.operations.attention.truncated"))).toBeInTheDocument();
    expect(screen.getByText(tg("platform.operations.attention.noPaging"))).toBeInTheDocument();
  });

  it("translates the attention code and severity — no raw backend code", async () => {
    mount();

    // Интизорӣ ба САТРИ ҷадвал, на ба матни тарҷума: ҳамон матн дар
    // рӯйхати филтр ФАВРАН ҳаст ва тестро пеш аз омадани маълумот сабз
    // мекард.
    const cell = await screen.findByText("ERP-и муштарӣ");
    const row = cell.closest("tr") as HTMLElement;

    expect(
      within(row).getByText(tg("platform.attentionCode.webhook_disabled_by_failures"))
    ).toBeInTheDocument();
    expect(within(row).getByText(tg("platform.attentionSeverity.critical"))).toBeInTheDocument();
    expect(within(row).queryByText("webhook_disabled_by_failures")).toBeNull();
    expect(within(row).queryByText("critical")).toBeNull();
    // `context` ҳамчун ҷуфти калид=қимат чоп мешавад — реестри чоруми
    // тарҷума сохта намешавад.
    expect(within(row).getByText("consecutive_failures=20")).toBeInTheDocument();
  });

  it("says «no response» instead of printing an empty HTTP code", async () => {
    // `response_status === null` маънои «ҷавоб УМУМАН наомад» дорад
    // (timeout, DNS, SSRF-и рад шуда) — хонаи холӣ инро пинҳон мекард.
    mount();

    expect(
      await screen.findByText(tg("platform.operations.webhooks.noResponse"))
    ).toBeInTheDocument();
    expect(screen.getByText(tg("platform.operations.webhooks.noPayload"))).toBeInTheDocument();
  });

  it("never promises that Celery is down when nobody answered the ping", async () => {
    mount();

    expect(await screen.findByText(tg("platform.operations.health.workerZero"))).toBeInTheDocument();
    // `storage.ok === true` ҲАСТ, вале `detail` мегӯяд, ки ҳеҷ ченкунии
    // шабакавӣ иҷро нашуд — ва он ҳатман чоп мешавад.
    expect(
      screen.getByText("backend=local (ченкунии шабакавӣ иҷро нашуд)")
    ).toBeInTheDocument();
    expect(screen.getByText(tg("platform.operations.health.detailMatters"))).toBeInTheDocument();
  });

  it("keeps a SEPARATE page parameter for each of the three lists", async () => {
    // Як `?page=` ҳар серо якҷоя ҳаракат медод: гузаштан ба саҳифаи 2-и
    // таҳвили webhook рӯйхати вазифаҳоро низ мебурд ва оператор фикр мекард,
    // ки маълумот гум шуд.
    setTestLocation("/operations?wpage=3&npage=2&tpage=4");
    const fetchState = mount();

    await waitFor(() => {
      expect(fetchState.matching("/webhook-deliveries/").length).toBeGreaterThan(0);
    });
    expect(fetchState.matching("/webhook-deliveries/")[0]?.url ?? "").toContain("page=3");
    expect(fetchState.matching("/notification-deliveries/")[0]?.url ?? "").toContain("page=2");
    expect(fetchState.matching("/task-failures/")[0]?.url ?? "").toContain("page=4");
  });

  it("never sends `resolved=false` — an unchecked box means «open only»", async () => {
    // Дар backend ҳам «набуда» ва ҳам `false` маънои «танҳо КУШОДА»-ро
    // доранд; фиристодани `false` ваъдаи ҳолати сеюми набударо медод.
    const fetchState = mount();
    await screen.findByText(tg("platform.operations.tasks.title"));

    expect(fetchState.matching("/task-failures/")[0]?.url ?? "").not.toContain("resolved=false");
  });

  it("puts the window into the url and forwards it to every list", async () => {
    mount();
    await screen.findByText(tg("platform.operations.summary.title"));

    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText(tg("platform.operations.window")), "168");

    await waitFor(() => {
      expect(currentUrl()).toContain("hours=168");
    });
  });

  it("resolves a task failure through the right path and reloads", async () => {
    const fetchState = mount({
      [`/task-failures/${FAKE_TASK_FAILURE_ID}/resolve/`]: {
        status: 200,
        body: fakeTaskFailureRow({ resolved_at: "2026-08-12T10:00:00Z" }),
      },
    });
    await screen.findByText("apps.subscriptions.tasks.expire_trials");

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.operations.tasks.action.resolve") })
    );
    const dialog = await screen.findByRole("dialog");
    // Матн ошкоро мегӯяд, ки ин хомӯшкунаки доимӣ НЕСТ.
    expect(within(dialog).getByText(tg("platform.operations.tasks.resolveHint"))).toBeInTheDocument();
    await user.type(
      within(dialog).getByLabelText(tg("platform.operations.tasks.resolveNote")),
      "базаро аз нав пайваст кардем"
    );
    await user.click(within(dialog).getByRole("button", { name: tg("platform.billing.action.submit") }));

    await waitFor(() => {
      expect(fetchState.matching("/resolve/").length).toBeGreaterThan(0);
    });
    const call = fetchState.matching("/resolve/")[0];
    expect(call?.method).toBe("POST");
    expect(call?.body).toMatchObject({ note: "базаро аз нав пайваст кардем" });
  });

  it("re-probes the health endpoint only on demand, never on a timer", async () => {
    // Ping-и воқеии worker ва `head_bucket` кори сусти шабакавӣ мебошанд:
    // такрори худкор инфрасохторро бе фоида бор мекард.
    const fetchState = mount();
    await screen.findByText(tg("platform.operations.health.title"));

    const before = fetchState.matching("/operations/health/").length;
    expect(before).toBe(1);

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.operations.health.recheck") })
    );
    await waitFor(() => {
      expect(fetchState.matching("/operations/health/").length).toBe(before + 1);
    });
  });

  // --- ҷудоии хониш ва навишт ------------------------------------------------
  // Тугмаи «ҳал шуд» акнун коди ҶУДО (`platform.operations_manage`) талаб
  // мекунад. Ду тести зерин ҳамон фарқро мехкӯб мекунанд: `billing` рӯйхатро
  // МЕБИНАД, вале тугмаро НЕ.
  it("hides the resolve button from a role without `operations_manage`", async () => {
    mount({}, "billing");

    // Рӯйхат бор шуд — яъне хониш кор мекунад.
    expect(await screen.findByText("apps.subscriptions.tasks.expire_trials")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: tg("platform.operations.tasks.action.resolve") })
    ).not.toBeInTheDocument();
    // Сабаб ошкоро гуфта мешавад, на тугмаи хомӯши бе тавзеҳ.
    expect(screen.getByText(tg("platform.operations.tasks.resolveDenied"))).toBeInTheDocument();
  });

  it("keeps the resolve button for a role that holds `operations_manage`", async () => {
    mount({}, "support");

    expect(
      await screen.findByRole("button", { name: tg("platform.operations.tasks.action.resolve") })
    ).toBeInTheDocument();
  });
});
