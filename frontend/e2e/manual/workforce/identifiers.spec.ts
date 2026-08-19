// Муҳофиз аз регрессия: реестрҳои қувваи корӣ бояд НОМ нишон диҳанд, на UUID.
//
// *** ЧИ ЧИЗ ИН ҶО ҲИМОЯ МЕШАВАД ***
// Аудит 9 ҷои воқеиро ёфт, ки дар онҳо ба чашми корбар UUID-и хом мерасид
// (дар `/workforce/assignments` — 24 сатр якбора). Дар ҳама ҷо майдони ном ё
// аллакай аз serializer меомад ва танҳо истифода намешуд, ё бо ҳамон
// қарордоди мавҷуда (`CharField(source="…")` + `select_related`) илова шуд —
// яъне ҳеҷ дархости иловагӣ нест.
//
// Ин тест ба стеки ЗИНДА мезанад, бинобар ин он маҳз ҳамон чизеро месанҷад,
// ки корбар мебинад — на mock-и тест.
//
// *** ЧАРО REGEX-и UUID, на муқоисаи матни собит ***
// Маълумоти демо метавонад иваз шавад ва номҳои собит тестро мӯрт мекунанд.
// Санҷиши устувор ин аст: дар қуттии ҷадвал ҳеҷ UUID-и ПУРРА набошад.

import { test, expect } from "../../support/fixtures";
import { gotoProtected } from "../../support/helpers";

/** UUID-и пурра — маҳз ҳамин ба чашми корбар намерасад. */
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

async function expectNoRawUuid(
  page: import("@playwright/test").Page,
  path: string,
): Promise<void> {
  await gotoProtected(page, path);
  await expect(page.locator("table").first()).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Матни НАМОЁН гирифта мешавад: UUID дар `title`/`href` мондан МУМКИН аст
  // ва ин қасдан аст — дастгирӣ бояд ба сатр расида тавонад.
  const visible = await page.locator("table").first().innerText();
  const match = visible.match(UUID_RE);

  expect(
    match,
    `${path}: дар ҷадвал UUID-и хом ба чашми корбар мерасад: ${match?.[0] ?? ""}`,
  ).toBeNull();
}

test.describe("workforce: ном ба ҷои UUID", () => {
  for (const path of [
    "/workforce/assignments",
    "/workforce/shifts",
    "/workforce/safety",
    "/workforce/settings",
  ]) {
    test(`${path} UUID-и хом нишон намедиҳад`, async ({ authedPage }) => {
      await expectNoRawUuid(authedPage, path);
    });
  }

  // *** ЧАРО ИН ТЕСТИ ИЛОВАГӢ ЛОЗИМ АСТ ***
  // Санҷиши regex-и боло ТАНҲО UUID-и ПУРРАРО мегирад. Вале роҳи кӯҳна
  // `shortId()` буд — он UUID-ро то 8 аломат мебурид, яъне «сабзи бардурӯғ»
  // медод: 8 аломати hex ба regex-и UUID рост намеояд, ҳол он ки корбар
  // ҳамон тавр чизи хонданашавандаро мебинад. Бинобар ин ин ҷо ошкоро талаб
  // мешавад, ки НОМи ВОҚЕИИ лоиҳа аз API дар ҷадвал бошад.
  test("/workforce/assignments НОМи воқеии лоиҳаро нишон медиҳад", async ({
    authedPage,
    backend,
  }) => {
    await gotoProtected(authedPage, "/workforce/assignments");
    await expect(authedPage.locator("table").first()).toBeVisible();
    await authedPage.waitForLoadState("networkidle");

    const rows = await backend.get<{ results: Array<{ project_name: string }> }>(
      "/workforce/worker-assignments/",
      { page_size: 1 },
    );
    const expected = rows.results[0]?.project_name;
    if (expected === undefined || expected === "") {
      throw new Error("маълумоти демо таъиноти лоиҳадор надорад");
    }

    await expect(
      authedPage.getByRole("link", { name: expected }).first(),
      `сутуни лоиҳа бояд «${expected}» бошад, на ихтисори UUID`,
    ).toBeVisible();
  });
});
