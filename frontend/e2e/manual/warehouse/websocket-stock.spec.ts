// §27.20 — рӯйдоди WebSocket пас аз пости қабули мол.
//
// Флоуи ws-ticket (намунаи analytics-realtime-и Phase 5, вале бо роҳи НАВИ
// бе-токен): клиент аввал ticket-и якдафъаинаи кӯтоҳумр мегирад
// (`POST /api/v1/notifications/ws-ticket/`) ва онро ба query мегузорад —
// JWT ҳеҷ гоҳ ба query/access-log намеравад. Пас аз пости GRN сервер ба
// гурӯҳи `company.<id>` рӯйдоди `warehouse.goods_receipt.posted` мефиристад.

import { expect, test } from "../../support/procurement";

interface WsEvent {
  type: string;
  data?: { event?: string; goods_receipt_id?: string; status?: string };
}

declare global {
  interface Window {
    __wsEvents?: WsEvent[];
  }
}

test.describe("warehouse websocket", () => {
  test("delivers a warehouse event over WS after a receipt is posted", async ({
    authedPage,
    p6,
  }) => {
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();

    // Ticket аз ҳамон сессияи p6 — корбар ва ширкат бо саҳифа якхелаанд.
    const ticket = await p6.wsTicket();

    await authedPage.goto("/dashboard");
    await authedPage.evaluate((wsTicket) => {
      window.__wsEvents = [];
      const url = `${location.origin.replace(/^http/, "ws")}/ws/notifications/?ticket=${wsTicket}`;
      const socket = new WebSocket(url);
      socket.onmessage = (event) => {
        window.__wsEvents?.push(JSON.parse(event.data as string) as never);
      };
    }, ticket);

    // Пайваст воқеан кушода шуд — сервер `connection.ready` фиристод.
    await expect
      .poll(
        () =>
          authedPage.evaluate(
            () => window.__wsEvents?.some((event) => event.type === "connection.ready") ?? false
          ),
        { timeout: 15_000 }
      )
      .toBe(true);

    // Ҳоло ҳодисаи воқеӣ: GRN receive -> post (танҳо пост рӯйдод мефиристад).
    const posted = await p6.seedStock(warehouse.id, material.id, "5");
    expect(posted.status).toBe("posted");

    // Рӯйдоди warehouse маҳз барои ҲАМИН ҳуҷҷат тавассути WS омад.
    await expect
      .poll(
        () =>
          authedPage.evaluate(
            (receiptId) =>
              window.__wsEvents?.some(
                (event) =>
                  event.type === "warehouse" &&
                  event.data?.event === "warehouse.goods_receipt.posted" &&
                  event.data.goods_receipt_id === receiptId
              ) ?? false,
            posted.id
          ),
        { timeout: 20_000 }
      )
      .toBe(true);
  });
});
