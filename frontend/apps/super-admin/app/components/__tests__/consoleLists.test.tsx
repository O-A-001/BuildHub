// Се рӯйхати консол, ки то ин мавҷ саҳифабандӣ надоштанд ва UUID-и хом
// нишон медоданд: «Аудит», «Дастаи платформа», «Сессияҳои дастгирӣ».
//
// *** ЧАРО ИН СЕ ЯК ФАЙЛ ***
// Ҳар сеи онҳо ҲАМОН се камбудиро доштанд (пагинатсияи набуда, рамзи
// буридашуда, ҳолати холии дуфаҳма) ва ҳамон се ёварро истифода мебаранд
// (`useUrlFilters`, `PlatformPager`, `PlatformEmptyView`). Тестҳои ҷудо се
// нусхаи як harness месохтанд ва регрессия дар яке аз онҳо метавонист
// беовоз монад.
//
// *** ЧИ ЧИЗ МАҲЗ САНҶИДА МЕШАВАД ***
// 1. Дархост `page` ва `page_size`-и ВОҚЕИРО мебарад ва тугмаи «Баъдӣ»
//    дархости НАВи саҳифаи 2-ро месозад. Ин ҷо на «тугма ҳаст», балки
//    «сатрҳои 26+ дигар гум намешаванд» санҷида мешавад.
// 2. Ба ҷои порчаи «aaaaaaaa…» НОМИ ширкат меистад.
// 3. «Ҳоло ягон сабт нест» ва «Натиҷа ёфт нашуд» матни ҶУДО доранд.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import AuditPage from "../../(platform)/audit/page";
import MembersPage from "../../(platform)/members/page";
import SupportSessionsPage from "../../(platform)/support-sessions/page";
import { resetNavigation } from "./_harness/nextNavigation";
import {
  apiError,
  installFetch,
  page,
  platformSession,
  type FakeRoutes,
  type InstalledFetch,
} from "./_harness/platformFetch";
import {
  FAKE_COMPANY_ID,
  fakeAuditEvent,
  fakeCompanyRow,
  fakeDashboard,
  fakeMembership,
  fakeSupportSession,
  renderPlatform,
} from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

/** Номи ширкат дар феҳрист — ҳамон қимати `fakeCompanyRow()`. */
const COMPANY_NAME = "Сохтмони Наврӯз";

/** Порчаи UUID, ки `shortId()` месохт — он дигар набояд дар DOM бошад. */
const TRUNCATED = `${FAKE_COMPANY_ID.slice(0, 8)}…`;

function mount(
  ui: React.ReactElement,
  routes: FakeRoutes = {},
): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    // Феҳристи ширкатҳо — манбаи ном ва интихобгар.
    "/platform/companies/": page([fakeCompanyRow()]),
    ...routes,
  });
  renderPlatform(ui);
  return fetchState;
}

/**
 * Интизори омодагии ҷадвал — сатри аввали ТАНАИ он.
 *
 * `findByText(COMPANY_NAME)`-и глобалӣ кор НАМЕКУНАД: ҳамон ном дар
 * `<option>`-и интихобгари филтр ва дар сутуни «Объект» (`entity_label`) низ
 * ҳаст. Ҷустуҷӯ маҳз дар `tbody` маҳдуд мешавад, вагарна тест на аз рӯи
 * ҷадвал, балки аз рӯи рӯйхати интихобгар сабз мешуд.
 */
async function firstBodyRow(): Promise<HTMLElement> {
  return waitFor(() => {
    const row = document.querySelector("tbody tr");
    if (row === null) throw new Error("ҷадвал ҳанӯз сатр надорад");
    return row as HTMLElement;
  });
}

/** Параметри query-и охирин дархости роҳи додашуда. */
function lastQuery(fetchState: InstalledFetch, path: string): URLSearchParams {
  const calls = fetchState
    .matching(path)
    .filter((call) => call.method === "GET");
  const last = calls[calls.length - 1];
  if (last === undefined) throw new Error(`ҳеҷ дархости GET ба ${path} нарафт`);
  return new URLSearchParams(last.url.split("?")[1] ?? "");
}

describe("саҳифабандии рӯйхатҳои консол", () => {
  beforeEach(() => {
    resetNavigation("/audit");
  });

  it("аудит `page_size`-и ҳақиқиро мефиристад, на 50-и сахтнавишташуда", async () => {
    // Пештар саҳифа `page_size: 50` мефиристод ва ҳеҷ идоракунандаи саҳифа
    // надошт — сатри 51-ум ХОМӮШОНА партофта мешуд.
    const fetchState = mount(<AuditPage />, {
      "/platform/audit/": page([fakeAuditEvent()], 120),
    });
    await firstBodyRow();

    const query = lastQuery(fetchState, "/platform/audit/");
    expect(query.get("page_size")).toBe("25");
    expect(query.get("page")).toBe("1");
  });

  it("тугмаи «Баъдӣ» дар аудит дархости саҳифаи ДУЮМро месозад", async () => {
    const fetchState = mount(<AuditPage />, {
      "/platform/audit/": page([fakeAuditEvent()], 120),
    });
    await firstBodyRow();

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.common.next") }),
    );

    await waitFor(() => {
      expect(lastQuery(fetchState, "/platform/audit/").get("page")).toBe("2");
    });
  });

  it("аудит ҳамагӣ ва шумораи саҳифаҳоро аз `count`-и сервер мегирад", async () => {
    // 120 сатр / 25 = 5 саҳифа. Бе `count` оператор намедонист, ки рӯйхат
    // идома дорад.
    mount(<AuditPage />, { "/platform/audit/": page([fakeAuditEvent()], 120) });
    await firstBodyRow();

    const pager = screen.getByText(new RegExp(tg("platform.common.page")));
    expect(pager).toHaveTextContent("5");
    expect(pager).toHaveTextContent("120");
  });

  it("дастаи платформа саҳифабандӣ дорад", async () => {
    resetNavigation("/members");
    const fetchState = mount(<MembersPage />, {
      "/platform/members/": page([fakeMembership()], 80),
    });
    await screen.findByText("ops@buildhub.tj");

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.common.next") }),
    );

    await waitFor(() => {
      const query = lastQuery(fetchState, "/platform/members/");
      expect(query.get("page")).toBe("2");
      expect(query.get("page_size")).toBe("25");
    });
  });

  it("сессияҳои дастгирӣ саҳифабандӣ доранд", async () => {
    resetNavigation("/support-sessions");
    const fetchState = mount(<SupportSessionsPage />, {
      "/platform/support-sessions/": page([fakeSupportSession()], 90),
      [`/platform/companies/${FAKE_COMPANY_ID}/`]: { status: 404, body: {} },
    });
    await screen.findByText("TICKET-4821");

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: tg("platform.common.next") }),
    );

    await waitFor(() => {
      const query = lastQuery(fetchState, "/platform/support-sessions/");
      expect(query.get("page")).toBe("2");
      expect(query.get("page_size")).toBe("25");
    });
  });
});

describe("UUID-и хом дар рӯйхатҳои консол", () => {
  beforeEach(() => {
    resetNavigation("/audit");
  });

  it("аудит НОМИ ширкатро нишон медиҳад, на порчаи UUID", async () => {
    const fetchState = mount(<AuditPage />, {
      "/platform/audit/": page([fakeAuditEvent()]),
    });

    const row = await firstBodyRow();
    expect(row).toHaveTextContent(COMPANY_NAME);
    expect(row).not.toHaveTextContent(TRUNCATED);
    expect(screen.queryByText(TRUNCATED)).toBeNull();
    // Феҳрист маҳз аз роҳи cross-tenant-и мавҷуда меояд, на аз endpoint-и нав.
    expect(fetchState.matching("/platform/companies/").length).toBeGreaterThan(
      0,
    );
  });

  it("сессияҳои дастгирӣ НОМИ ширкатро нишон медиҳанд", async () => {
    resetNavigation("/support-sessions");
    mount(<SupportSessionsPage />, {
      "/platform/support-sessions/": page([fakeSupportSession()]),
      [`/platform/companies/${FAKE_COMPANY_ID}/`]: { status: 404, body: {} },
    });

    const reasonCell = await screen.findByText("TICKET-4821");
    const row = reasonCell.closest("tr");
    expect(row).not.toBeNull();
    expect(row).toHaveTextContent(COMPANY_NAME);
    expect(row).not.toHaveTextContent(TRUNCATED);
  });

  it("рамзи иҷрокунанда ПУРРА чоп мешавад, на буридашуда", async () => {
    // Иҷрокунанда ба ном табдил дода намешавад (ҳеҷ феҳристи глобалии корбар
    // нест), вале порчаи «bbbbbbbb…» ҳам ном нест, ҳам қобили нусхабардорӣ
    // нест. Қимати ПУРРА ақаллан кор мекунад.
    mount(<AuditPage />, { "/platform/audit/": page([fakeAuditEvent()]) });
    await firstBodyRow();

    expect(
      screen.getByText("bbbbbbbb-1111-2222-3333-444444444444"),
    ).toBeInTheDocument();
  });

  it("филтри ширкат ИНТИХОБГАР аст, на майдони UUID", async () => {
    // Пештар оператор рамзи 36-ҳарфаро ДАСТӢ мегузошт ва як хатои ҳарф
    // рӯйхати «холӣ»-и бе ҳеҷ паём медод.
    const fetchState = mount(<AuditPage />, {
      "/platform/audit/": page([fakeAuditEvent()]),
    });
    const field = await screen.findByLabelText(
      tg("platform.audit.filter.company"),
    );
    expect(field.tagName).toBe("SELECT");

    const user = userEvent.setup();
    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: COMPANY_NAME }),
      ).toBeInTheDocument();
    });
    await user.selectOptions(field, FAKE_COMPANY_ID);

    await waitFor(() => {
      expect(lastQuery(fetchState, "/platform/audit/").get("company")).toBe(
        FAKE_COMPANY_ID,
      );
    });
  });
});

describe("ҳолати холӣ бар зидди ҳолати филтршуда", () => {
  beforeEach(() => {
    resetNavigation("/audit");
  });

  it("рӯйхати ХОЛӢ бе филтр «ҳанӯз ягон сабт нест» мегӯяд", async () => {
    mount(<AuditPage />, { "/platform/audit/": page([]) });

    expect(
      await screen.findByText(tg("platform.common.empty")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(tg("platform.common.emptyHint")),
    ).toBeInTheDocument();
    expect(screen.queryByText(tg("platform.common.noResults"))).toBeNull();
  });

  it("рӯйхати холӣ БО филтр «филтрҳоро сабуктар кунед» мегӯяд", async () => {
    // Ду ҳолати комилан ҷудо: «ин ҷо ҳеҷ чиз рӯй надод» ва «маълумот ҲАСТ,
    // шумо онро пинҳон кардед». То ин мавҷ ҳарду як матн мегирифтанд ва дар
    // таҳқиқи ҳодиса ин ба хулосаи «рӯйдод набуд» мебурд.
    resetNavigation("/audit?severity=critical");
    mount(<AuditPage />, { "/platform/audit/": page([]) });

    expect(
      await screen.findByText(tg("platform.common.noResults")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(tg("platform.common.noResultsHint")),
    ).toBeInTheDocument();
    expect(screen.queryByText(tg("platform.common.empty"))).toBeNull();
  });

  it("`page` ҳамчун филтр ҳисоб НАМЕШАВАД", async () => {
    // Саҳифаи 3-и рӯйхати холӣ набояд маслиҳати «филтрҳоро сабуктар кунед»-ро
    // диҳад: ҳеҷ филтре нест, ки сабуктар кунӣ.
    resetNavigation("/audit?page=3");
    mount(<AuditPage />, { "/platform/audit/": page([]) });

    expect(
      await screen.findByText(tg("platform.common.empty")),
    ).toBeInTheDocument();
    expect(screen.queryByText(tg("platform.common.noResults"))).toBeNull();
  });
});

describe("реҷаи кортии ҷадвалҳо дар экрани танг", () => {
  beforeEach(() => {
    resetNavigation("/audit");
  });

  // `globals.css` ҷадвалро дар `max-width: 720px` ба кортҳо табдил медиҳад,
  // вале ТАНҲО барои `td`-е, ки `data-label` дорад. Панҷ ҷадвали консол онро
  // надоштанд ва дар телефон «тирезаи хурди лағжанда» мемонданд. CSS дар
  // jsdom иҷро намешавад, бинобар ин ин ҷо маҳз мавҷудияти атрибут — шарти
  // ЗАРУРИИ реҷаи кортӣ — санҷида мешавад.
  it("ҳар `td`-и аудит `data-label` дорад", async () => {
    mount(<AuditPage />, { "/platform/audit/": page([fakeAuditEvent()]) });
    await firstBodyRow();

    const cells = Array.from(document.querySelectorAll("tbody td"));
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.filter((cell) => !cell.hasAttribute("data-label"))).toEqual(
      [],
    );
  });

  it("ҳар `td`-и дастаи платформа `data-label` дорад", async () => {
    resetNavigation("/members");
    mount(<MembersPage />, { "/platform/members/": page([fakeMembership()]) });
    await screen.findByText("ops@buildhub.tj");

    const cells = Array.from(document.querySelectorAll("tbody td"));
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.filter((cell) => !cell.hasAttribute("data-label"))).toEqual(
      [],
    );
  });

  it("ҳар `td`-и сессияҳои дастгирӣ `data-label` дорад", async () => {
    resetNavigation("/support-sessions");
    mount(<SupportSessionsPage />, {
      "/platform/support-sessions/": page([fakeSupportSession()]),
      [`/platform/companies/${FAKE_COMPANY_ID}/`]: { status: 404, body: {} },
    });
    await screen.findByText("TICKET-4821");

    const cells = Array.from(document.querySelectorAll("tbody td"));
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.filter((cell) => !cell.hasAttribute("data-label"))).toEqual(
      [],
    );
  });
});

// =============================================================================
// Ҳангоми НОКОМИИ дархост шумора набояд «0» гуфта шавад
// =============================================================================
//
// *** КАМБУДИИ ВОҚЕИЕ, КИ ИН БЛОК МЕБАНДАД (QA §20) ***
//
// Ҳар нӯҳ рӯйхати консол дар роҳи `catch` `setCount(0)` мекарданд ва он рақам
// рост ба саҳифабандӣ мерафт. Дар браузери зинда дархости
// `/platform/support-sessions/` `429` гирифт ва саҳифа ҲАМЗАМОН ду чиз гуфт:
//
//     Хеле зиёд дархост; лутфан интизор шавед.
//     Саҳифа 1 аз 1 · Ҳамагӣ: 0
//
// «0» ДАЪВОст, «намедонам» ҳақиқат. Дар консоли платформа фарқ гарон аст:
// «0 сессияи дастгирӣ» маънои «ҳеҷ кас ба ҳисоби муштарӣ надаромадааст»-ро
// дорад — ва маҳз ҳамин саҳифа ҷои санҷиши ҳамин савол аст.
//
// Ҳамон қоидае татбиқ шуд, ки лоиҳа аллакай дорад: `unreadCount()` ҳангоми
// ҷавоб надодани сервер `null` медиҳад ва зангӯла ҳеҷ рақам нишон намедиҳад.

describe("шумора ҳангоми хато", () => {
  it("`429` ба ҷои «Ҳамагӣ: 0» хатти тире медиҳад", async () => {
    resetNavigation("/support-sessions");
    mount(<SupportSessionsPage />, {
      "/platform/support-sessions/": apiError(
        429,
        "throttled",
        "Хеле зиёд дархост",
      ),
      [`/platform/companies/${FAKE_COMPANY_ID}/`]: { status: 404, body: {} },
    });

    const pager = await screen.findByText(
      new RegExp(tg("platform.common.total")),
    );
    expect(pager.textContent).toContain(`${tg("platform.common.total")}: —`);
    expect(
      pager.textContent,
      "«0» даъвост, дар ҳоле ки ҷавоб наомад",
    ).not.toContain(`${tg("platform.common.total")}: 0`);
  });

  it("ҳангоми номаълумӣ ҳарду тугмаи саҳифабандӣ хомӯшанд", async () => {
    // Гузаштан ба саҳифаи 2-и рӯйхате, ки бор нашуд, маъно надорад.
    resetNavigation("/support-sessions");
    mount(<SupportSessionsPage />, {
      "/platform/support-sessions/": apiError(
        429,
        "throttled",
        "Хеле зиёд дархост",
      ),
      [`/platform/companies/${FAKE_COMPANY_ID}/`]: { status: 404, body: {} },
    });
    await screen.findByText(new RegExp(tg("platform.common.total")));

    expect(
      screen.getByRole("button", { name: tg("platform.common.previous") }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: tg("platform.common.next") }),
    ).toBeDisabled();
  });

  it("ҷавоби МУВАФФАҚ рақами воқеиро нишон медиҳад — гейт кӯр нест", async () => {
    resetNavigation("/support-sessions");
    mount(<SupportSessionsPage />, {
      "/platform/support-sessions/": page([fakeSupportSession()], 42),
      [`/platform/companies/${FAKE_COMPANY_ID}/`]: { status: 404, body: {} },
    });
    await screen.findByText("TICKET-4821");

    const pager = screen.getByText(new RegExp(tg("platform.common.total")));
    expect(pager.textContent).toContain(`${tg("platform.common.total")}: 42`);
  });
});
