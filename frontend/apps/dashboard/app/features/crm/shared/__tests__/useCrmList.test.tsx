// Тестҳои `hooks/useCrmList.ts`.
//
// ФАРЗИЯҲО:
//   1. ФИЛТРҲО ДАР URL мемонанд — пайванд ба ҳамкор фиристода мешавад ва
//      тугмаи «бозгашт»-и браузер кор мекунад;
//   2. ҳар тағйири филтр саҳифаро ба 1 бармегардонад, вагарна корбар дар
//      саҳифаи 7-и натиҷаи дусаҳифагӣ рӯйхати ХОЛӢ медид;
//   3. тозакунӣ ҲАМАИ филтрҳоро аз URL мебардорад (суроға тоза мемонад).
//
// URL воқеан санҷида мешавад: дубли `next/navigation` суроғаро нигоҳ медорад ва
// `currentUrl()` ҳамон сатреро медиҳад, ки браузер медид.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { Paginated } from "@buildhub/types";
import {
  currentUrl,
  resetNavigation,
  setTestLocation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { deferred, paginated } from "../../../../components/__tests__/_harness/stubs";
import {
  DEFAULT_PAGE_SIZE,
  countActiveFilters,
  useCrmList,
  type CrmListRequest,
} from "../hooks/useCrmList";

/** Сатри рӯйхат — ҳадди ақали лозима барои тест. */
interface Row {
  id: string;
  name: string;
}

/**
 * Филтрҳо ҳамчун `type` эълон мешаванд, на `interface`: танҳо он гоҳ навъ ба
 * `Record<string, QueryStateValue>` мувофиқ мешавад (index signature-и ноаён).
 */
type LeadFilters = {
  status: string;
  search: string;
  is_hot: boolean;
};

const DEFAULTS: LeadFilters = { status: "", search: "", is_hot: false };

/**
 * Ҳамон шакли ВОҚЕИИ рӯйхатҳои CRM: `ordering` дар ҳамон объекти `defaults`
 * менишинад (ниг. `features/crm/leads/constants.ts`, `contacts/constants.ts`,
 * `activities/constants.ts`), зеро он низ бояд дар URL бошад.
 */
type SortedLeadFilters = LeadFilters & { ordering: string };

const SORTED_DEFAULTS: SortedLeadFilters = { ...DEFAULTS, ordering: "" };

function row(id: string, name = `Сатр ${id}`): Row {
  return { id, name };
}

/** Дархостҳои сабтшуда — барои санҷиши он чи ВОҚЕАН ба API рафт. */
interface Recorder {
  calls: CrmListRequest<LeadFilters>[];
  fetch: (
    params: CrmListRequest<LeadFilters>,
    signal: AbortSignal
  ) => Promise<Paginated<Row>>;
}

function recorder(response: (params: CrmListRequest<LeadFilters>) => Paginated<Row>): Recorder {
  const calls: CrmListRequest<LeadFilters>[] = [];
  return {
    calls,
    fetch: (params) => {
      calls.push(params);
      return Promise.resolve(response(params));
    },
  };
}

function renderList(api: Recorder, enabled = true) {
  return renderHook(() =>
    useCrmList<Row, LeadFilters>({ defaults: DEFAULTS, fetch: api.fetch, enabled })
  );
}

function renderSortedList() {
  return renderHook(() =>
    useCrmList<Row, SortedLeadFilters>({
      defaults: SORTED_DEFAULTS,
      fetch: () => Promise.resolve(paginated<Row>([], 0)),
    })
  );
}

describe("useCrmList — ҷобаҷокунӣ ФИЛТР НЕСТ", () => {
  beforeEach(() => {
    resetNavigation("/crm/leads");
  });

  // *** КОНТРОЛИ МАНФӢ ***
  // Пеш аз ислоҳ ин тест меафтод: `hasActiveFilters` `true` мешуд ва саҳифаи
  // `/crm/leads` ҳолати «филтр ҳамаро бурид»-ро нишон дода, тугмаи «Лид нав»-ро
  // пинҳон мекард (`crm/leads/page.tsx:459`).
  it("`ordering` ба `hasActiveFilters` ҲИСОБ НАМЕШАВАД", async () => {
    setTestLocation("/crm/leads?ordering=-created_at");
    const { result } = renderSortedList();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.filters.ordering).toBe("-created_at");
    expect(result.current.hasActiveFilters).toBe(false);
    expect(countActiveFilters(result.current.filters, SORTED_DEFAULTS)).toBe(0);
  });

  it("клик ба сарсутун ҳолати «филтр фаъол»-ро намесозад", async () => {
    const { result } = renderSortedList();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasActiveFilters).toBe(false);

    await act(async () => {
      result.current.setFilters({ ordering: "amount" } as Partial<SortedLeadFilters>);
    });

    await waitFor(() => expect(result.current.filters.ordering).toBe("amount"));
    expect(currentUrl()).toBe("/crm/leads?ordering=amount");
    expect(result.current.hasActiveFilters).toBe(false);
  });

  // Муҳофиз аз «сабзи арзон»: ислоҳ набояд филтри ВОҚЕИРО хомӯш кунад.
  it("филтри ВОҚЕӢ дар паҳлӯи ҷобаҷокунӣ ҳамоно ҳисоб мешавад", async () => {
    setTestLocation("/crm/leads?ordering=-created_at&status=qualified");
    const { result } = renderSortedList();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasActiveFilters).toBe(true);
    expect(countActiveFilters(result.current.filters, SORTED_DEFAULTS)).toBe(1);
  });
});

describe("useCrmList — дархости ибтидоӣ", () => {
  beforeEach(() => {
    resetNavigation("/crm/leads");
  });

  it("бе филтр саҳифаи аввалро бо ҳаҷми пешфарз мепурсад", async () => {
    const api = recorder(() => paginated([row("1"), row("2")], 2));
    const { result } = renderList(api);

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(api.calls[0]).toEqual({
      status: "",
      search: "",
      is_hot: false,
      page: 1,
      page_size: DEFAULT_PAGE_SIZE,
    });
    // Пешфарзҳо суроғаро ифлос намекунанд.
    expect(currentUrl()).toBe("/crm/leads");
  });

  it("`count` ва `pageCount` аз ҷавоби сервер меоянд", async () => {
    const api = recorder(() => paginated([row("1")], 130));
    const { result } = renderList(api);

    await waitFor(() => expect(result.current.count).toBe(130));
    expect(result.current.pageSize).toBe(25);
    expect(result.current.pageCount).toBe(6);
  });

  it("рӯйхати холӣ ҳадди ақал як саҳифа медиҳад", async () => {
    const api = recorder(() => paginated([], 0));
    const { result } = renderList(api);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.pageCount).toBe(1);
    expect(result.current.items).toEqual([]);
  });

  it("`enabled: false` дархост намефиристад", async () => {
    const api = recorder(() => paginated([row("1")]));
    const { result } = renderList(api, false);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(api.calls).toHaveLength(0);
  });

  it("филтрҳои URL ба дархости аввал меафтанд", async () => {
    setTestLocation("/crm/leads?status=qualified&is_hot=1&page=3");
    const api = recorder(() => paginated([row("1")], 100));
    const { result } = renderList(api);

    await waitFor(() => expect(api.calls).toHaveLength(1));
    expect(api.calls[0]).toMatchObject({
      status: "qualified",
      is_hot: true,
      page: 3,
      page_size: DEFAULT_PAGE_SIZE,
    });
    expect(result.current.filters).toEqual({ status: "qualified", search: "", is_hot: true });
    expect(result.current.hasActiveFilters).toBe(true);
  });
});

describe("useCrmList — филтрҳо ба URL мераванд", () => {
  beforeEach(() => {
    resetNavigation("/crm/leads");
  });

  it("`setFilters` суроғаро иваз мекунад ва дархости нав мезанад", async () => {
    const api = recorder(() => paginated([row("1")], 1));
    const { result } = renderList(api);

    await waitFor(() => expect(api.calls).toHaveLength(1));
    await act(async () => {
      result.current.setFilters({ status: "qualified" });
    });

    await waitFor(() => expect(api.calls).toHaveLength(2));
    expect(currentUrl()).toBe("/crm/leads?status=qualified");
    expect(api.calls[1]).toMatchObject({ status: "qualified", page: 1 });
    expect(result.current.filters.status).toBe("qualified");
  });

  it("филтри мантиқӣ ҳамчун `1` рамзгузорӣ мешавад", async () => {
    const api = recorder(() => paginated([], 0));
    const { result } = renderList(api);

    await waitFor(() => expect(api.calls).toHaveLength(1));
    await act(async () => {
      result.current.setFilters({ is_hot: true });
    });

    expect(currentUrl()).toBe("/crm/leads?is_hot=1");
    await waitFor(() => expect(api.calls[api.calls.length - 1]?.is_hot).toBe(true));
  });

  it("филтри баробари ПЕШФАРЗ аз URL хориҷ мешавад", async () => {
    setTestLocation("/crm/leads?status=qualified");
    const api = recorder(() => paginated([], 0));
    const { result } = renderList(api);

    await waitFor(() => expect(api.calls).toHaveLength(1));
    await act(async () => {
      result.current.setFilters({ status: "" });
    });

    expect(currentUrl()).toBe("/crm/leads");
    expect(result.current.hasActiveFilters).toBe(false);
  });
});

describe("useCrmList — қоидаи саҳифа", () => {
  beforeEach(() => {
    resetNavigation("/crm/leads");
  });

  it("тағйири филтр саҳифаро ба 1 БАРМЕГАРДОНАД", async () => {
    setTestLocation("/crm/leads?page=7");
    const api = recorder(() => paginated([row("1")], 500));
    const { result } = renderList(api);

    await waitFor(() => expect(result.current.page).toBe(7));

    await act(async () => {
      result.current.setFilters({ status: "qualified" });
    });

    await waitFor(() => expect(result.current.page).toBe(1));
    expect(currentUrl()).toBe("/crm/leads?status=qualified");
    expect(api.calls[api.calls.length - 1]).toMatchObject({ page: 1, status: "qualified" });
  });

  it("тағйири ҳаҷми саҳифа низ саҳифаро ба 1 бармегардонад", async () => {
    setTestLocation("/crm/leads?page=4");
    const api = recorder(() => paginated([row("1")], 500));
    const { result } = renderList(api);

    await waitFor(() => expect(result.current.page).toBe(4));
    await act(async () => {
      result.current.setPageSize(50);
    });

    await waitFor(() => expect(result.current.pageSize).toBe(50));
    expect(result.current.page).toBe(1);
    expect(currentUrl()).toBe("/crm/leads?page_size=50");
  });

  it("`setPage` танҳо саҳифаро иваз мекунад", async () => {
    const api = recorder(() => paginated([row("1")], 500));
    const { result } = renderList(api);

    await waitFor(() => expect(api.calls).toHaveLength(1));
    await act(async () => {
      result.current.setPage(3);
    });

    await waitFor(() => expect(result.current.page).toBe(3));
    expect(currentUrl()).toBe("/crm/leads?page=3");
  });

  it("саҳифаи нодурусти URL ба сервер намеравад", async () => {
    setTestLocation("/crm/leads?page=0");
    const api = recorder(() => paginated([], 0));
    const { result } = renderList(api);

    await waitFor(() => expect(api.calls).toHaveLength(1));
    expect(api.calls[0]?.page).toBe(1);
    expect(result.current.page).toBe(1);
  });

  it("саҳифаи ғайрирақамии URL низ ба 1 мубаддал мешавад", async () => {
    setTestLocation("/crm/leads?page=abc&page_size=-5");
    const api = recorder(() => paginated([], 0));
    const { result } = renderList(api);

    await waitFor(() => expect(api.calls).toHaveLength(1));
    expect(api.calls[0]?.page).toBe(1);
    expect(api.calls[0]?.page_size).toBe(DEFAULT_PAGE_SIZE);
    expect(result.current.pageSize).toBe(DEFAULT_PAGE_SIZE);
  });

  it("`setPage`-и нодуруст ба 1 мубаддал мешавад", async () => {
    setTestLocation("/crm/leads?page=5");
    const api = recorder(() => paginated([row("1")], 500));
    const { result } = renderList(api);

    await waitFor(() => expect(result.current.page).toBe(5));
    await act(async () => {
      result.current.setPage(Number.NaN);
    });

    await waitFor(() => expect(result.current.page).toBe(1));
  });
});

describe("useCrmList — тозакунии филтрҳо", () => {
  beforeEach(() => {
    resetNavigation("/crm/leads");
  });

  it("`clearFilters` ҲАМАИ филтрҳоро аз URL мебардорад", async () => {
    setTestLocation("/crm/leads?status=qualified&search=Карим&is_hot=1&page=4");
    const api = recorder(() => paginated([row("1")], 500));
    const { result } = renderList(api);

    await waitFor(() => expect(result.current.hasActiveFilters).toBe(true));

    await act(async () => {
      result.current.clearFilters();
    });

    await waitFor(() => expect(currentUrl()).toBe("/crm/leads"));
    expect(result.current.filters).toEqual(DEFAULTS);
    expect(result.current.hasActiveFilters).toBe(false);
    expect(result.current.page).toBe(1);
    expect(api.calls[api.calls.length - 1]).toEqual({
      status: "",
      search: "",
      is_hot: false,
      page: 1,
      page_size: DEFAULT_PAGE_SIZE,
    });
  });

  it("`clearFilters` ҳаҷми интихобкардаи корбарро нигоҳ медорад", async () => {
    setTestLocation("/crm/leads?status=qualified&page_size=50");
    const api = recorder(() => paginated([], 0));
    const { result } = renderList(api);

    await waitFor(() => expect(result.current.pageSize).toBe(50));
    await act(async () => {
      result.current.clearFilters();
    });

    await waitFor(() => expect(currentUrl()).toBe("/crm/leads?page_size=50"));
    expect(result.current.pageSize).toBe(50);
  });
});

describe("useCrmList — маълумот ва хатоҳо", () => {
  beforeEach(() => {
    resetNavigation("/crm/leads");
  });

  it("`setItems` сатрҳоро дар ҷой иваз мекунад ва `count`-ро нигоҳ медорад", async () => {
    const api = recorder(() => paginated([row("1"), row("2")], 42));
    const { result } = renderList(api);

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    await act(async () => {
      result.current.setItems([row("1", "Ном иваз шуд")]);
    });

    expect(result.current.items).toEqual([{ id: "1", name: "Ном иваз шуд" }]);
    expect(result.current.count).toBe(42);
  });

  it("хатои дархост дар `error` менишинад", async () => {
    const failure = new Error("сервер афтод");
    const { result } = renderHook(() =>
      useCrmList<Row, LeadFilters>({
        defaults: DEFAULTS,
        fetch: () => Promise.reject(failure),
      })
    );

    await waitFor(() => expect(result.current.error).toBe(failure));
    expect(result.current.items).toEqual([]);
    expect(result.current.loading).toBe(false);
  });

  it("`reload()` дархостро такрор мекунад", async () => {
    const api = recorder(() => paginated([row("1")], 1));
    const { result } = renderList(api);

    await waitFor(() => expect(api.calls).toHaveLength(1));
    await act(async () => {
      result.current.reload();
    });
    await waitFor(() => expect(api.calls).toHaveLength(2));
  });

  it("ду тағйири зуди филтр — натиҷаи дархости ОХИРИН мемонад", async () => {
    const slow = deferred<Paginated<Row>>();
    const fast = deferred<Paginated<Row>>();
    const seen: string[] = [];

    const { result } = renderHook(() =>
      useCrmList<Row, LeadFilters>({
        defaults: DEFAULTS,
        fetch: (params) => {
          seen.push(params.status);
          if (params.status === "qualified") return slow.promise;
          if (params.status === "contacted") return fast.promise;
          return Promise.resolve(paginated([], 0));
        },
      })
    );

    await waitFor(() => expect(seen).toHaveLength(1));

    await act(async () => {
      result.current.setFilters({ status: "qualified" });
    });
    await waitFor(() => expect(seen).toContain("qualified"));

    await act(async () => {
      result.current.setFilters({ status: "contacted" });
    });
    await waitFor(() => expect(seen).toContain("contacted"));

    await act(async () => {
      fast.resolve(paginated([row("нав")], 1));
    });
    expect(result.current.items.map((item) => item.id)).toEqual(["нав"]);

    // Ҷавоби кӯҳна дертар омад — он бояд рад шавад.
    await act(async () => {
      slow.resolve(paginated([row("кӯҳна")], 99));
    });
    expect(result.current.items.map((item) => item.id)).toEqual(["нав"]);
    expect(result.current.count).toBe(1);
  });

  it("`params` айнан он чизест, ки ба API рафт", async () => {
    setTestLocation("/crm/leads?status=qualified&page=2");
    const api = recorder(() => paginated([], 0));
    const { result } = renderList(api);

    await waitFor(() => expect(api.calls).toHaveLength(1));
    expect(result.current.params).toEqual(api.calls[0]);
  });

  it("`fetch` `AbortSignal` мегирад", async () => {
    let received: unknown = null;
    const { result } = renderHook(() =>
      useCrmList<Row, LeadFilters>({
        defaults: DEFAULTS,
        fetch: (_params, signal) => {
          received = signal;
          return Promise.resolve(paginated([row("1")], 1));
        },
      })
    );

    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(received).toBeInstanceOf(AbortSignal);
  });

  it("`DEFAULT_PAGE_SIZE` ба пешфарзи backend мувофиқ аст", () => {
    expect(DEFAULT_PAGE_SIZE).toBe(25);
    expect(vi.isMockFunction(useCrmList)).toBe(false);
  });
});
