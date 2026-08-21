// Гейти БРАУЗЕРӢ: саҳифаи огоҳиномаҳои майдонӣ ҳеҷ дархости САНҶИШӢ намезанад.
//
// *** КАМБУДИИ ВОҚЕИЕ, КИ ИН ФАЙЛ МЕБАНДАД (QA §20) ***
//
// Мизоҷ пеш аз ҳар боркунӣ `GET /notifications/?status=__buildhub_probe__`
// мезад, то бифаҳмад, оё сарҳад филтрро мехонад. Он вақте навишта шуда буд,
// ки `NotificationViewSet` воқеан филтр надошт. Сарҳад баъдтар
// `filterset_class = NotificationFilterSet` гирифт, вале санҷиш монд:
//
//   * ҷавоб ҲАМЕША `400` буд ва дар console-и браузер ҳамчун хато менишаст;
//   * боркунии рӯйхат ба ҷавоби ҳамон санҷиш БАНД буд, яъне дар шабакаи
//     майдонӣ як round-trip-и пайдарпайи зиёдатӣ.
//
// Тести қарордоди мизоҷ инро НАГИРИФТ, зеро он «набудани `filterset_fields`»-ро
// месанҷид ва сарҳад роҳи ДИГАРи DRF-ро интихоб кард — триггер ҳеҷ гоҳ насӯхт.
// Аз ин рӯ гейт ин ҷо, дар браузери ВОҚЕӢ аст: он ХУДИ трафикро мешуморад.

import { FIELD_ROUTES, expect, test } from "../../support/field";

const NOTIFICATIONS_ROUTE = `${FIELD_ROUTES.today.replace(/\/today$/, "")}/notifications`;

test("як кушодан = ҳеҷ санҷиш, ҳеҷ 4xx, ҳеҷ хатои console", async ({ authedPage }) => {
  const consoleErrors: string[] = [];
  const calls: { url: string; status: number }[] = [];
  authedPage.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  authedPage.on("response", (response) => {
    if (response.url().includes("/api/v1/notifications/")) {
      calls.push({ url: response.url(), status: response.status() });
    }
  });

  await authedPage.goto(NOTIFICATIONS_ROUTE);
  // Интихоби «Хонданашуда» БЕҚАЙД render мешавад — он дигар ба ҷавоби санҷиш
  // интизор намешавад.
  await expect(authedPage.getByTestId("field-notifications-filter")).toBeVisible();
  await authedPage.waitForLoadState("networkidle");

  expect(calls.filter((call) => call.url.includes("__buildhub_probe__"))).toHaveLength(0);
  expect(calls.filter((call) => call.status >= 400)).toHaveLength(0);
  expect(consoleErrors).toEqual([]);

  // Филтр ВОҚЕАН ба сервер меравад ва 200 мегирад — яъне бардоштани санҷиш
  // қобилиятро гум накард.
  await authedPage.getByRole("button", { name: /Хонданашуда/ }).click();
  await expect
    .poll(() => calls.filter((call) => call.url.includes("status=unread")).length)
    .toBeGreaterThan(0);
  expect(calls.filter((call) => call.status >= 400)).toHaveLength(0);
});
