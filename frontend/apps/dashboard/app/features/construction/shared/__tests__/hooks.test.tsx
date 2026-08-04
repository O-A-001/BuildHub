// Тестҳои hook-ҳои муштарак.
//
// ФАРЗИЯҲОИ АСОСӢ:
//   * `useConstructionMutation` submit-и ДУКАРАТАРО дар ҳамон tick мебандад —
//     тугмаи `disabled` кофӣ нест;
//   * 409-и ВЕРСИЯ ва 409-и ДОМЕН ба callback-ҳои ГУНОГУН мераванд;
//   * `useConstructionList` филтрҳоро дар URL нигоҳ медорад ва ҳар тағйир
//     саҳифаро ба 1 бармегардонад;
//   * ҷавоби КӮҲНА ҳеҷ гоҳ натиҷаи навро намепӯшонад (`useConstructionQuery`).

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { ApiClientError } from "@buildhub/api-client";
import type { Paginated } from "@buildhub/types";
import { LocaleProvider } from "../../../../locale";
import {
  currentUrl,
  resetNavigation,
  routerCalls,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { useConstructionList } from "../hooks/useConstructionList";
import { useConstructionMutation } from "../hooks/useConstructionMutation";
import { useConstructionQuery } from "../hooks/useConstructionQuery";

function wrapper({ children }: { children: ReactNode }) {
  return <LocaleProvider>{children}</LocaleProvider>;
}

function apiError(status: number, code: string): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: "паёми хоми backend",
    details: null,
    request_id: "req-1",
  } as never);
}

/** `Promise`-и дастӣ идорашаванда — барои санҷиши тартиби ҷавобҳо. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function page<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

beforeEach(() => {
  resetNavigation("/construction/tasks");
});

// =============================================================================
describe("useConstructionMutation", () => {
  // *** ҚУЛФИ SUBMIT-и ДУКАРАТА ***
  it("даъвати ДУЮМ дар ҳамон tick иҷро НАМЕШАВАД", async () => {
    const gate = deferred<string>();
    const mutator = vi.fn(() => gate.promise);
    const { result } = renderHook(() => useConstructionMutation(mutator), { wrapper });

    let first!: Promise<unknown>;
    let second!: Promise<unknown>;
    // Ҳарду даъват БЕ `await` дар байн — маҳз ҳамин ҳолати клики дукарата.
    act(() => {
      first = result.current.mutate();
      second = result.current.mutate();
    });

    expect(await second).toEqual({ status: "busy" });
    expect(mutator).toHaveBeenCalledTimes(1);

    await act(async () => {
      gate.resolve("ok");
      await first;
    });
    expect(await first).toEqual({ status: "success", data: "ok" });
  });

  it("пас аз анҷом қулф кушода мешавад", async () => {
    const mutator = vi.fn(async () => "ok");
    const { result } = renderHook(() => useConstructionMutation(mutator), { wrapper });

    await act(async () => {
      await result.current.mutate();
    });
    await act(async () => {
      await result.current.mutate();
    });
    expect(mutator).toHaveBeenCalledTimes(2);
  });

  it("қулф ҳатто ҳангоми ХАТО кушода мешавад", async () => {
    const mutator = vi.fn(async () => {
      throw apiError(422, "task_transition_invalid");
    });
    const { result } = renderHook(() => useConstructionMutation(mutator), { wrapper });

    await act(async () => {
      await result.current.mutate();
    });
    await act(async () => {
      await result.current.mutate();
    });
    expect(mutator).toHaveBeenCalledTimes(2);
  });

  // *** ДУ НАВЪИ 409 ***
  it("`stale_version` ба `onStale` меравад, на ба `onDomainConflict`", async () => {
    const onStale = vi.fn();
    const onDomainConflict = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(
      () =>
        useConstructionMutation(
          async () => {
            throw apiError(409, "stale_version");
          },
          { onStale, onDomainConflict, onError }
        ),
      { wrapper }
    );

    await act(async () => {
      await result.current.mutate();
    });
    expect(onStale).toHaveBeenCalledTimes(1);
    expect(onDomainConflict).not.toHaveBeenCalled();
    // `onError` ба ҳар ҳол даъват мешавад — паёми хато лозим аст.
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("`daily_report_already_exists` ба `onDomainConflict` меравад, на ба `onStale`", async () => {
    const onStale = vi.fn();
    const onDomainConflict = vi.fn();
    const { result } = renderHook(
      () =>
        useConstructionMutation(
          async () => {
            throw apiError(409, "daily_report_already_exists");
          },
          { onStale, onDomainConflict }
        ),
      { wrapper }
    );

    await act(async () => {
      await result.current.mutate();
    });
    expect(onDomainConflict).toHaveBeenCalledTimes(1);
    expect(onStale).not.toHaveBeenCalled();
  });

  it("`document_revision_conflict` низ ихтилофи ДОМЕН аст", async () => {
    const onDomainConflict = vi.fn();
    const { result } = renderHook(
      () =>
        useConstructionMutation(
          async () => {
            throw apiError(409, "document_revision_conflict");
          },
          { onDomainConflict }
        ),
      { wrapper }
    );

    await act(async () => {
      await result.current.mutate();
    });
    expect(onDomainConflict).toHaveBeenCalledTimes(1);
  });

  it("`onSuccess` натиҷа ва аргументҳоро мегирад", async () => {
    const onSuccess = vi.fn();
    const { result } = renderHook(
      () =>
        useConstructionMutation(async (id: string) => `done:${id}`, { onSuccess }),
      { wrapper }
    );

    await act(async () => {
      await result.current.mutate("t-1");
    });
    expect(onSuccess).toHaveBeenCalledWith("done:t-1", "t-1");
  });

  it("`loading` ва `error` ҳолати воқеиро нишон медиҳанд", async () => {
    const error = apiError(422, "progress_exceeds_plan");
    const { result } = renderHook(
      () =>
        useConstructionMutation(async () => {
          throw error;
        }),
      { wrapper }
    );

    expect(result.current.loading).toBe(false);
    await act(async () => {
      await result.current.mutate();
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe(error);

    act(() => result.current.reset());
    expect(result.current.error).toBeNull();
  });

  it("`mutate` identity-и УСТУВОР дорад — вобастагиҳои волидро наларзонад", () => {
    const { result, rerender } = renderHook(
      ({ tag }: { tag: string }) => useConstructionMutation(async () => tag),
      { wrapper, initialProps: { tag: "a" } }
    );
    const first = result.current.mutate;
    rerender({ tag: "b" });
    expect(result.current.mutate).toBe(first);
  });

  it("нусхаи ОХИРИНи mutator истифода мешавад", async () => {
    const { result, rerender } = renderHook(
      ({ tag }: { tag: string }) => useConstructionMutation(async () => tag),
      { wrapper, initialProps: { tag: "a" } }
    );
    rerender({ tag: "b" });
    await act(async () => {
      expect(await result.current.mutate()).toEqual({ status: "success", data: "b" });
    });
  });
});

// =============================================================================
describe("useConstructionQuery — ҳимоя аз ҷавоби кӯҳна", () => {
  // *** КАМБУДИИ ВОҚЕИИ PHASE 2 ***
  it("ҷавоби ДЕРИ дархости КӮҲНА натиҷаи навро НАМЕПӮШОНАД", async () => {
    const slow = deferred<string>();
    const fast = deferred<string>();
    const gates = [slow, fast];
    let call = 0;

    const { result, rerender } = renderHook(
      ({ dep }: { dep: string }) =>
        useConstructionQuery(() => gates[call++]?.promise ?? Promise.resolve("x"), {
          deps: [dep],
        }),
      { wrapper, initialProps: { dep: "a" } }
    );

    // Дархости дуюм оғоз мешавад, дар ҳоле ки якум ҳанӯз дар парвоз аст.
    rerender({ dep: "b" });

    await act(async () => {
      fast.resolve("НАВ");
      await fast.promise;
    });
    expect(result.current.data).toBe("НАВ");

    // Акнун ҷавоби КӮҲНА мерасад — он бояд РАД шавад.
    await act(async () => {
      slow.resolve("КӮҲНА");
      await slow.promise;
    });
    expect(result.current.data).toBe("НАВ");
  });

  it("`enabled: false` дархостро умуман намефиристад", () => {
    const fetcher = vi.fn(async () => "x");
    const { result } = renderHook(() => useConstructionQuery(fetcher, { enabled: false }), {
      wrapper,
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
  });

  it("`AbortError` ҳамчун хато нишон дода намешавад", async () => {
    const abort = new Error("aborted");
    abort.name = "AbortError";
    const { result } = renderHook(
      () =>
        useConstructionQuery(async () => {
          throw abort;
        }),
      { wrapper }
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.error).toBeNull();
  });

  it("хатои воқеӣ нигоҳ дошта мешавад", async () => {
    const error = apiError(500, "internal_error");
    const { result } = renderHook(
      () =>
        useConstructionQuery(async () => {
          throw error;
        }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.error).toBe(error));
    expect(result.current.loading).toBe(false);
  });

  it("`setData` давраи хониши ҷориро мебандад", async () => {
    const gate = deferred<string>();
    const { result } = renderHook(() => useConstructionQuery(() => gate.promise), { wrapper });

    act(() => result.current.setData("маҳаллӣ"));
    expect(result.current.data).toBe("маҳаллӣ");

    await act(async () => {
      gate.resolve("аз сервер");
      await gate.promise;
    });
    // Ҷавоби парвозкунанда рад шуд — вагарна навиштаи mutation гум мешуд.
    expect(result.current.data).toBe("маҳаллӣ");
  });
});

// =============================================================================
describe("useConstructionList", () => {
  const DEFAULTS = { status: "", priority: "" };

  function listHook(fetchPage: (params: Record<string, unknown>) => Promise<Paginated<string>>) {
    return renderHook(
      () =>
        useConstructionList<string, typeof DEFAULTS>({
          defaults: DEFAULTS,
          fetch: (params) => fetchPage(params as unknown as Record<string, unknown>),
        }),
      { wrapper }
    );
  }

  it("филтрҳо ва саҳифаро ба API мефиристад", async () => {
    const fetchPage = vi.fn(async () => page(["t-1", "t-2"], 2));
    const { result } = listHook(fetchPage);

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(fetchPage).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, page_size: 25, status: "", priority: "" })
    );
  });

  it("филтр ба URL меравад — пайванд ба ҳамкор фиристода мешавад", async () => {
    const fetchPage = vi.fn(async () => page<string>([]));
    const { result } = listHook(fetchPage);
    await waitFor(() => expect(fetchPage).toHaveBeenCalled());

    act(() => result.current.setFilters({ status: "blocked" }));
    await waitFor(() => expect(currentUrl()).toContain("status=blocked"));
    // `router.replace`, на `push`: филтр воридаи ҷудогонаи таърих намесозад.
    expect(routerCalls().at(-1)?.method).toBe("replace");
    expect(routerCalls().at(-1)?.scroll).toBe(false);
  });

  // *** ҚОИДАИ САҲИФА ***
  it("ҳар тағйири филтр саҳифаро ба 1 бармегардонад", async () => {
    const fetchPage = vi.fn(async () => page(["t-1"], 300));
    const { result } = listHook(fetchPage);
    await waitFor(() => expect(fetchPage).toHaveBeenCalled());

    act(() => result.current.setPage(7));
    await waitFor(() => expect(result.current.page).toBe(7));

    act(() => result.current.setFilters({ priority: "urgent" }));
    // Вагарна корбар дар саҳифаи 7-и натиҷаи нав рӯйхати ХОЛӢ медид.
    await waitFor(() => expect(result.current.page).toBe(1));
  });

  it("саҳифаи НОДУРУСТи URL ба сервер намеравад", async () => {
    resetNavigation("/construction/tasks?page=0");
    const fetchPage = vi.fn(async () => page<string>([]));
    const { result } = listHook(fetchPage);

    await waitFor(() => expect(fetchPage).toHaveBeenCalled());
    expect(result.current.page).toBe(1);
    expect(fetchPage).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
  });

  it("шумораи филтрҳои фаъол ҳисоб мешавад", async () => {
    const fetchPage = vi.fn(async () => page<string>([]));
    const { result } = listHook(fetchPage);
    await waitFor(() => expect(fetchPage).toHaveBeenCalled());

    expect(result.current.activeFilterCount).toBe(0);
    expect(result.current.hasActiveFilters).toBe(false);

    act(() => result.current.setFilters({ status: "blocked", priority: "urgent" }));
    await waitFor(() => expect(result.current.activeFilterCount).toBe(2));
    expect(result.current.hasActiveFilters).toBe(true);
  });

  it("`clearFilters` суроғаро тоза мекунад", async () => {
    resetNavigation("/construction/tasks?status=blocked&priority=urgent");
    const fetchPage = vi.fn(async () => page<string>([]));
    const { result } = listHook(fetchPage);
    await waitFor(() => expect(result.current.activeFilterCount).toBe(2));

    act(() => result.current.clearFilters());
    await waitFor(() => expect(result.current.activeFilterCount).toBe(0));
    expect(currentUrl()).not.toContain("status=");
    expect(currentUrl()).not.toContain("priority=");
  });

  it("шумораи саҳифаҳо аз `count`-и СЕРВЕР ҳисоб мешавад", async () => {
    const fetchPage = vi.fn(async () => page(["t-1"], 130));
    const { result } = listHook(fetchPage);
    await waitFor(() => expect(result.current.count).toBe(130));
    expect(result.current.pageCount).toBe(6);
  });

  it("рӯйхати холӣ ҳам ҳадди ақал ЯК саҳифа дорад", async () => {
    const fetchPage = vi.fn(async () => page<string>([], 0));
    const { result } = listHook(fetchPage);
    await waitFor(() => expect(result.current.count).toBe(0));
    expect(result.current.pageCount).toBe(1);
  });

  it("`setItems` сатрҳоро дар ҷой иваз мекунад ва `count`-ро нигоҳ медорад", async () => {
    const fetchPage = vi.fn(async () => page(["t-1", "t-2"], 130));
    const { result } = listHook(fetchPage);
    await waitFor(() => expect(result.current.items).toHaveLength(2));

    act(() => result.current.setItems(["t-1", "t-9"]));
    expect(result.current.items).toEqual(["t-1", "t-9"]);
    expect(result.current.count).toBe(130);
  });

  it("`params` он чизеро нигоҳ медорад, ки ВОҚЕАН фиристода шуд", async () => {
    resetNavigation("/construction/tasks?status=blocked");
    const fetchPage = vi.fn(async () => page<string>([]));
    const { result } = listHook(fetchPage);
    await waitFor(() => expect(fetchPage).toHaveBeenCalled());
    expect(result.current.params).toMatchObject({ status: "blocked", page: 1, page_size: 25 });
  });
});

// =============================================================================
describe("такрори варақаи CSS", () => {
  it("варақа ҲАТТО барои ду компонент ЯК маротиба ворид мешавад", async () => {
    const { ConstructionSkeleton } = await import("../components/primitives");
    render(
      <LocaleProvider>
        <ConstructionSkeleton />
        <ConstructionSkeleton />
      </LocaleProvider>
    );
    expect(document.querySelectorAll("#construction-shared-styles")).toHaveLength(1);
  });
});
