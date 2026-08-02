// Интеграцияи каталог: URL манбаи ҳақиқат, вобастагии филтрҳо, чипҳо,
// саҳифабандӣ, намуди намоиш ва ҳолатҳои холӣ/хато.

import axe from "axe-core";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { APT } from "../messages";
import { renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import {
  resetNavigation,
  setTestLocation,
} from "../../../components/__tests__/_harness/nextNavigation";
import { ApartmentCatalog } from "../ApartmentCatalog";
import type { ApartmentCatalogFetcher, ApartmentRequestOptions } from "../api";
import { parseApartmentQuery } from "../query";
import type { ApartmentCatalogResponse, ApartmentQuery } from "../types";
import { makeApartment, makeCatalogResponse, makeFilterOptions } from "./_fixtures";

const t = (key: string): string => translate("tg", key);
const BASE = "/tg/apartments";

interface Harness {
  calls: ApartmentRequestOptions[];
  fetcher: ApartmentCatalogFetcher;
}

/** Fetcher-и фаврӣ, ки ҳар дархостро сабт мекунад. */
function makeFetcher(response: ApartmentCatalogResponse): Harness {
  const calls: ApartmentRequestOptions[] = [];
  const fetcher: ApartmentCatalogFetcher = async (options) => {
    calls.push(options);
    return { ok: true, data: response };
  };
  return { calls, fetcher };
}

function queryFor(search: string): ApartmentQuery {
  return parseApartmentQuery(new URLSearchParams(search));
}

function mount(
  search: string,
  options: {
    response?: ApartmentCatalogResponse;
    initial?: ApartmentCatalogResponse | null;
    fetcher?: ApartmentCatalogFetcher;
    detailEnabled?: boolean;
  } = {},
) {
  resetNavigation(search === "" ? BASE : `${BASE}?${search}`);
  const response = options.response ?? makeCatalogResponse();
  const harness = makeFetcher(response);
  const fetcher = options.fetcher ?? harness.fetcher;
  const initial = options.initial === undefined ? response : options.initial;
  const view = renderWithTenant(
    <ApartmentCatalog
      initialData={initial}
      initialQuery={initial ? queryFor(search) : null}
      fetcher={fetcher}
      onNavigate={setTestLocation}
      detailEnabled={options.detailEnabled ?? false}
    />,
  );
  return { ...view, calls: harness.calls };
}

/**
 * URL-и охирине, ки худи компонент навиштааст.
 *
 * Дар маҳсулот ин `window.history.pushState` аст; дар тест ҳамон нуқтаи
 * ягона (`onNavigate`) ба harness-и `next/navigation` мебарад, то давраи
 * пурраи «навиштан -> хондан» воқеан санҷида шавад.
 */
let currentUrlRef = BASE;

function currentUrl(): string {
  return currentUrlRef;
}

beforeEach(() => {
  currentUrlRef = BASE;
  resetNavigation(BASE);
});

/** `setTestLocation`-и сабткунанда, то тест URL-и навиштаро бубинад. */
function trackedNavigate(url: string): void {
  currentUrlRef = url;
  setTestLocation(url);
}

function mountTracked(
  search: string,
  options: { response?: ApartmentCatalogResponse; initial?: ApartmentCatalogResponse | null } = {},
) {
  resetNavigation(search === "" ? BASE : `${BASE}?${search}`);
  currentUrlRef = search === "" ? BASE : `${BASE}?${search}`;
  const response = options.response ?? makeCatalogResponse();
  const harness = makeFetcher(response);
  const initial = options.initial === undefined ? response : options.initial;
  const view = renderWithTenant(
    <ApartmentCatalog
      initialData={initial}
      initialQuery={initial ? queryFor(search) : null}
      fetcher={harness.fetcher}
      onNavigate={trackedNavigate}
    />,
  );
  return { ...view, calls: harness.calls };
}

describe("ApartmentCatalog — ҳолат аз URL", () => {
  it("филтрҳоро аз URL барқарор мекунад", () => {
    mount("rooms=2&sort=price_asc&view=list");
    const roomsCheckbox = screen.getByRole("checkbox", { name: /^2/ });
    expect(roomsCheckbox).toBeChecked();
    expect(screen.getByLabelText(t(APT.sortLabel))).toHaveValue("price_asc");
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("бе параметр намуди пешфарзи «тӯр»-ро нишон медиҳад", () => {
    mount("");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("list", { name: t(APT.resultsTitle) })).toBeInTheDocument();
  });

  it("маълумоти SSR дархости такрориро нест мекунад", () => {
    const { calls } = mount("");
    expect(calls).toHaveLength(0);
  });

  it("шумораи натиҷа дар минтақаи `aria-live` аст", () => {
    const { container } = mount("", {
      response: makeCatalogResponse({
        results: [makeApartment(), makeApartment({ public_id: "apt-2" })],
        count: 42,
      }),
    });
    const count = container.querySelector(".apt-count");
    expect(count).toHaveAttribute("aria-live", "polite");
    expect(count?.textContent).toContain("42");
  });
});

describe("ApartmentCatalog — тағйири филтрҳо", () => {
  it("интихоби ҳуҷра ба URL менависад ва саҳифаро ба 1 бармегардонад", async () => {
    const user = userEvent.setup();
    mountTracked("page=3");
    await user.click(screen.getByRole("checkbox", { name: /^2/ }));
    expect(currentUrl()).toBe(`${BASE}?rooms=2`);
  });

  it("тағйири лоиҳа бино ва ошёнаро ҳам дар URL ва ҳам дар дархост тоза мекунад", async () => {
    const user = userEvent.setup();
    const { calls } = mountTracked("project=navruz&building=tower-a&floor=floor-3");
    await user.selectOptions(
      screen.getByLabelText(t(APT.project)),
      "sitora",
    );
    expect(currentUrl()).toBe(`${BASE}?project=sitora`);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.query.building).toBe("");
    expect(calls[0]?.query.floor).toBe("");
  });

  it("интихобкунандаи бино то интихоби лоиҳа ғайрифаъол аст", async () => {
    const user = userEvent.setup();
    mountTracked("");
    expect(screen.getByLabelText(t(APT.building))).toBeDisabled();
    await user.selectOptions(
      screen.getByLabelText(t(APT.project)),
      "navruz",
    );
    await waitFor(() =>
      expect(screen.getByLabelText(t(APT.building))).toBeEnabled(),
    );
    expect(screen.getByLabelText(t(APT.floor))).toBeDisabled();
  });

  it("тағйири тартиб ба URL меравад", async () => {
    const user = userEvent.setup();
    mountTracked("");
    await user.selectOptions(
      screen.getByLabelText(t(APT.sortLabel)),
      "price_desc",
    );
    expect(currentUrl()).toBe(`${BASE}?sort=price_desc`);
  });

  it("гузариши намуди намоиш саҳифаро намегардонад", async () => {
    const user = userEvent.setup();
    mountTracked("page=4");
    await user.click(screen.getByRole("button", { name: t("public.apartments.view.list") }));
    expect(currentUrl()).toBe(`${BASE}?page=4&view=list`);
  });

  it("чипҳои филтри фаъол бо label-и локализатсияшуда нишон дода мешаванд", () => {
    const { container } = mount("project=navruz&rooms=2");
    const chips = container.querySelectorAll(".apt-chip");
    expect(chips).toHaveLength(2);
    expect(chips[0]?.textContent).toContain("Навруз");
  });

  it("хориҷи чип танҳо ҳамон филтрро мебарорад", async () => {
    const user = userEvent.setup();
    const { container } = mountTracked("project=navruz&rooms=1,2");
    const chip = container.querySelector<HTMLButtonElement>('[data-chip="rooms:1"]');
    expect(chip).not.toBeNull();
    await user.click(chip!);
    expect(currentUrl()).toBe(`${BASE}?project=navruz&rooms=2`);
  });

  it("«Тоза кардани ҳама» ба route-и базавӣ бармегардад", async () => {
    const user = userEvent.setup();
    const { container } = mountTracked("project=navruz&rooms=2&sort=price_asc");
    const clear = container.querySelector<HTMLButtonElement>(".apt-chips-clear");
    expect(clear).not.toBeNull();
    await user.click(clear!);
    // тартиб нигоҳ дошта мешавад, филтрҳо не
    expect(currentUrl()).toBe(`${BASE}?sort=price_asc`);
  });
});

describe("ApartmentCatalog — back/forward", () => {
  it("баргашти браузер филтрҳоро барқарор мекунад ва дархости навро оғоз мекунад", async () => {
    const { calls } = mount("rooms=2");
    expect(screen.getByRole("checkbox", { name: /^2/ })).toBeChecked();

    // корбар «back» мезанад: Next `useSearchParams`-ро навсозӣ мекунад
    act(() => setTestLocation(BASE));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.query.rooms).toEqual([]);
    expect(screen.getByRole("checkbox", { name: /^2/ })).not.toBeChecked();

    // «forward»
    act(() => setTestLocation(`${BASE}?rooms=2`));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]?.query.rooms).toEqual(["2"]);
  });
});

describe("ApartmentCatalog — саҳифабандӣ", () => {
  const paged = makeCatalogResponse({
    results: [makeApartment()],
    count: 50,
    page: 1,
    page_size: 24,
    total_pages: 3,
  });

  it("истинодҳои саҳифа URL-и воқеӣ доранд", () => {
    mount("", { response: paged });
    const nav = screen.getByRole("navigation", { name: t(APT.paginationLabel) });
    const second = within(nav).getByRole("link", {
      name: `${t(APT.paginationPage)} 2`,
    });
    expect(second).toHaveAttribute("href", `${BASE}?page=2`);
  });

  it("саҳифаи ҷорӣ бо `aria-current` ишора мешавад", () => {
    mount("page=2", { response: { ...paged, page: 2 } });
    const nav = screen.getByRole("navigation", { name: t(APT.paginationLabel) });
    const current = within(nav).getByRole("link", {
      name: `${t(APT.paginationPage)} 2`,
    });
    expect(current).toHaveAttribute("aria-current", "page");
  });

  it("клик ба саҳифа ба URL менависад", async () => {
    const user = userEvent.setup();
    mountTracked("", { response: paged });
    const nav = screen.getByRole("navigation", { name: t(APT.paginationLabel) });
    await user.click(
      within(nav).getByRole("link", { name: `${t(APT.paginationPage)} 3` }),
    );
    expect(currentUrl()).toBe(`${BASE}?page=3`);
  });

  it("бо як саҳифа саҳифабандӣ render намешавад", () => {
    mount("");
    expect(
      screen.queryByRole("navigation", { name: t(APT.paginationLabel) }),
    ).toBeNull();
  });
});

describe("ApartmentCatalog — ҳолатҳои канорӣ", () => {
  it("натиҷаи холӣ ҳолати холиро бо тугмаи тозакунӣ нишон медиҳад", () => {
    mount("rooms=2", {
      response: makeCatalogResponse({ results: [], count: 0, total_pages: 0 }),
    });
    expect(screen.getByText(t(APT.emptyTitle))).toBeInTheDocument();
  });

  it("хатои backend матни худро дорад ва такрор мешавад", async () => {
    const user = userEvent.setup();
    const calls: ApartmentRequestOptions[] = [];
    let attempt = 0;
    const fetcher: ApartmentCatalogFetcher = async (options) => {
      calls.push(options);
      attempt += 1;
      if (attempt === 1) {
        return {
          ok: false,
          error: {
            code: "apartment_catalog_page_out_of_range",
            message: "out of range",
            status: 400,
          },
        };
      }
      return { ok: true, data: makeCatalogResponse() };
    };
    mount("page=99", { initial: null, fetcher });

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        t("public.apartments.pagination.outOfRange"),
      ),
    );
    await user.click(screen.getByRole("button", { name: t(APT.errorRetry) }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(calls).toHaveLength(2);
  });

  it("ҳангоми боркунии аввал скелет нишон дода мешавад", async () => {
    const pending: ApartmentCatalogFetcher = () => new Promise(() => {});
    const { container } = mount("", { initial: null, fetcher: pending });
    await waitFor(() => expect(container.querySelector(".apt-skeleton")).not.toBeNull());
    expect(container.querySelector(".apt-catalog-results")).toHaveAttribute("aria-busy", "true");
  });

  it("нархи бе валюта ҳангоми якчанд валютаи tenant ба backend намеравад", async () => {
    const multi = makeCatalogResponse({
      filters: makeFilterOptions({ currencies: ["TJS", "USD"] }),
    });
    const { calls, container } = mount("min_price=100000", { response: multi, initial: multi });
    expect(calls).toHaveLength(0);
    expect(container.querySelector(".apt-filter-hint")?.textContent).toBe(
      t(APT.currencyRequired),
    );
  });

  it("вайронии дастрасӣ надорад (axe)", async () => {
    const { container } = mount("rooms=2", {
      response: makeCatalogResponse({
        results: [makeApartment(), makeApartment({ public_id: "apt-2", is_featured: true })],
        count: 2,
      }),
    });
    const result = await axe.run(container);
    expect(result.violations).toEqual([]);
  });
});

describe("ApartmentCatalog — намуди рӯйхат", () => {
  it("ҷадвали семантикӣ бо сарлавҳаҳои сутун месозад", () => {
    mount("view=list");
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader")).toHaveLength(7);
    expect(within(table).getAllByRole("row")).toHaveLength(2);
  });

  it("дар ҳарду намуд ҳолати объект матни худро дорад", () => {
    const sold = makeCatalogResponse({
      results: [makeApartment({ status: "sold", public_id: "apt-sold" })],
    });
    const { container } = mount("view=list", { response: sold });
    const badge = container.querySelector('.apt-list .apt-status[data-status="sold"]');
    expect(badge?.textContent).toContain(t("public.apartments.status.sold"));
  });
});

describe("ApartmentCatalog — тазриқи fetcher", () => {
  it("filter-options аз ҳамон ҷавоби каталог гирифта мешавад (дархости иловагӣ нест)", async () => {
    const spy = vi.fn(async () => ({ ok: true as const, data: makeCatalogResponse() }));
    mount("rooms=2", { initial: null, fetcher: spy });
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(
      screen.getByRole("checkbox", { name: /Балкон/ }),
    ).toBeInTheDocument();
  });
});
