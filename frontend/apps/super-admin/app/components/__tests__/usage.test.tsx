// Истифода: навори дастрас, «бемаҳдудият» ва «аз ҳад гузашт».
//
// Саҳифа аз ДУ ҷавоб сохта мешавад (`companies/` + `plans/`) — дар backend
// ҳеҷ `GET /platform/usage/` вуҷуд надорад. Тест маҳз ҳамин пайвандро
// месанҷад ва ҳамзамон талаб мекунад, ки се ҳолати ҳудуд («рақам»,
// «бемаҳдудият», «номаълум») матни ҶУДО дошта бошанд.

import React from "react";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import PlatformLayout from "../../(platform)/layout";
import UsagePage from "../../(platform)/usage/page";
import { resetNavigation, setTestLocation } from "./_harness/nextNavigation";
import { installFetch, page, platformSession, type InstalledFetch } from "./_harness/platformFetch";
import {
  fakeCompanyRow,
  fakeDashboard,
  fakePlan,
  renderPlatform,
} from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

const OVER_LIMIT_ID = "77777777-aaaa-bbbb-cccc-888888888888";
const NO_PLAN_ID = "88888888-aaaa-bbbb-cccc-999999999999";

function mount(): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    // `users: 50`, `projects: 20`, `units: null` (бемаҳдудият).
    "/platform/plans/": page([fakePlan()]),
    "/platform/companies/": page([
      // Дар доираи ҳад.
      fakeCompanyRow({ user_count: 24, project_count: 5 }),
      // Аз ҳад гузашта: 61 > 50.
      fakeCompanyRow({
        id: OVER_LIMIT_ID,
        name: "Пойтахт Строй",
        slug: "poytaht",
        user_count: 61,
        project_count: 3,
      }),
      // Обуна нест -> ҳудуд НОМАЪЛУМ, на бемаҳдудият.
      fakeCompanyRow({
        id: NO_PLAN_ID,
        name: "Нав ҶДММ",
        slug: "nav",
        plan_code: "",
        subscription_status: "",
        user_count: 2,
        project_count: 1,
      }),
    ]),
  });
  renderPlatform(
    <PlatformLayout>
      <UsagePage />
    </PlatformLayout>
  );
  return fetchState;
}

/** Сатри ҷадвал аз рӯи номи ширкат. */
async function rowOf(name: string): Promise<HTMLElement> {
  const link = await screen.findByRole("link", { name });
  const row = link.closest("tr");
  if (row === null) throw new Error(`Сатри «${name}» ёфт нашуд.`);
  return row;
}

describe("platform usage screen", () => {
  beforeEach(() => {
    resetNavigation("/usage");
  });

  it("joins the company rows with the plan limits from the catalogue", async () => {
    const fetchState = mount();
    const row = await rowOf("Сохтмони Наврӯз");

    // ДУ дархост, на як: `usage/` дар backend вуҷуд надорад.
    expect(fetchState.matching("/platform/companies/").length).toBeGreaterThan(0);
    expect(fetchState.matching("/platform/plans/").length).toBeGreaterThan(0);

    const bars = within(row).getAllByRole("progressbar");
    expect(bars.length).toBe(2);
    expect(bars[0]).toHaveAttribute("aria-valuenow", "24");
    expect(bars[0]).toHaveAttribute("aria-valuemin", "0");
    expect(bars[0]).toHaveAttribute("aria-valuemax", "50");
    expect(bars[0]).toHaveAttribute("aria-valuetext", `24 ${tg("platform.usage.of")} 50`);
  });

  it("keeps the numbers in the DOM — colour is never the only carrier", async () => {
    mount();
    const row = await rowOf("Сохтмони Наврӯз");

    expect(within(row).getByText(`24 ${tg("platform.usage.of")} 50`)).toBeInTheDocument();
    expect(within(row).getAllByText(tg("platform.usage.withinLimit")).length).toBeGreaterThan(0);
  });

  it("marks the over-limit row with TEXT, not with colour alone", async () => {
    mount();
    const row = await rowOf("Пойтахт Строй");

    expect(within(row).getByText(tg("platform.usage.overLimit"))).toBeInTheDocument();
    expect(within(row).getByText(`61 ${tg("platform.usage.of")} 50`)).toBeInTheDocument();
  });

  it("separates «limit unknown» from «unlimited»", async () => {
    // Ширкати бе обуна ҳудуди НОМАЪЛУМ дорад — гуфтани «бемаҳдудият» ба
    // қарори фурӯш зарар мезад.
    mount();
    const row = await rowOf("Нав ҶДММ");

    expect(within(row).getAllByText(tg("platform.usage.unknownLimit")).length).toBe(2);
    expect(within(row).queryByText(tg("platform.usage.unlimited"))).toBeNull();
    // Барои ҳудуди номаълум навор кашида НАМЕШАВАД: он «0%»-и дурӯғ медод.
    expect(within(row).queryAllByRole("progressbar")).toEqual([]);
  });

  it("shows the REAL storage figure — but never a limit for it", async () => {
    // *** ЧАРО ИН ТЕСТ ИВАЗ ШУД (Phase 17) ***
    // Пештар он талаб мекард, ки сутуни ҳаҷм «—» бошад, зеро `storage_bytes`
    // дар ҷавоби рӯйхат набуд. Ҳоло `company_rows` онро мефиристад ва «—»
    // дурӯғ мебуд. Вале ҳудуди захира ҳамоно ҳисоб НАМЕШАВАД: муқоисаи
    // ҷамъи КЭШШУДА бо `limits.storage_bytes` рақами қариб дурустро месохт.
    mount();
    const row = await rowOf("Сохтмони Наврӯз");

    const storage = within(row).getByTitle(tg("platform.usage.storageUnavailable"));
    // 1 610 612 736 байт = 1,5 ГБ. Ҳеҷ «истифода/ҳад» дар ин хона нест.
    expect(storage).toHaveTextContent(tg("platform.unit.gb"));
    expect(storage.textContent ?? "").not.toContain("/");
    expect(
      within(row).getByRole("link", { name: tg("platform.usage.openCompany") })
    ).toHaveAttribute("href", "/companies/aaaaaaaa-1111-2222-3333-444444444444");
  });

  it("filters the visible rows to the over-limit ones on demand", async () => {
    setTestLocation("/usage?over_limit=true");
    mount();

    await screen.findByRole("link", { name: "Пойтахт Строй" });
    expect(screen.queryByRole("link", { name: "Сохтмони Наврӯз" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Нав ҶДММ" })).toBeNull();
  });
});
