// Тестҳои `hooks/useCrmMutation.ts`.
//
// ДУ ФАРЗИЯИ АСОСӢ:
//
// 1. SUBMIT-И ДУКАРАТА. Дар CRM қариб ҳар mutation бебозгашт аст (сохтани deal,
//    банд кардани объект). Тугмаи `disabled` кофӣ НЕСТ: байни клики аввал ва
//    render-и нав фосилаи як tick ҳаст. Барои ҳамин қулф дар `ref` аст ва тест
//    маҳз ҳамин ҳолатро месозад — ду даъвати `mutate` БЕ `await` дар байни онҳо.
//
// 2. 409 `stale_version` аз дигар 409-ҳо ҶУДО коркард мешавад: танҳо ӯ
//    `onStale`-ро даъват мекунад, зеро танҳо ӯ маънои «саҳифаро нав кунед»-ро
//    дорад.

import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { ApiClientError } from "@buildhub/api-client";
import { deferred } from "../../../../components/__tests__/_harness/stubs";
import { useCrmMutation, type CrmMutationOutcome } from "../hooks/useCrmMutation";

function apiError(status: number, code: string): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: "матни хоми backend",
    details: null,
    request_id: "req-1",
  });
}

describe("useCrmMutation — ҳимоя аз submit-и дукарата", () => {
  it("ду клики паиҳам ЯК дархост медиҳанд", async () => {
    const pending = deferred<string>();
    const mutator = vi.fn(() => pending.promise);
    const { result } = renderHook(() => useCrmMutation(mutator));

    let outcomes: CrmMutationOutcome<string>[] = [];
    await act(async () => {
      // Ду даъват дар ҲАМОН tick — маҳз ҳамин ҳолати клики дукарата аст.
      const first = result.current.mutate();
      const second = result.current.mutate();
      outcomes = await Promise.all([second]);
      pending.resolve("сохта шуд");
      await first;
    });

    expect(mutator).toHaveBeenCalledTimes(1);
    expect(outcomes[0]).toEqual({ status: "busy" });
  });

  it("даъвати дуюм натиҷаи «busy» медиҳад, на хато", async () => {
    const pending = deferred<string>();
    const { result } = renderHook(() => useCrmMutation(() => pending.promise));

    let busy: CrmMutationOutcome<string> | null = null;
    await act(async () => {
      const first = result.current.mutate();
      busy = await result.current.mutate();
      pending.resolve("ok");
      await first;
    });

    expect(busy).toEqual({ status: "busy" });
    expect(result.current.error).toBeNull();
  });

  it("қулф пас аз анҷоми дархост озод мешавад", async () => {
    const mutator = vi.fn(() => Promise.resolve("ok"));
    const { result } = renderHook(() => useCrmMutation(mutator));

    await act(async () => {
      await result.current.mutate();
    });
    await act(async () => {
      await result.current.mutate();
    });

    expect(mutator).toHaveBeenCalledTimes(2);
  });

  it("қулф пас аз ХАТО низ озод мешавад", async () => {
    const mutator = vi.fn(() => Promise.reject(new Error("ноком")));
    const { result } = renderHook(() => useCrmMutation(mutator));

    await act(async () => {
      await result.current.mutate();
    });
    await act(async () => {
      await result.current.mutate();
    });

    expect(mutator).toHaveBeenCalledTimes(2);
  });
});

describe("useCrmMutation — 409 `stale_version`", () => {
  it("`onStale` ва `onError` ҳарду даъват мешаванд", async () => {
    const stale = apiError(409, "stale_version");
    const onStale = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useCrmMutation(() => Promise.reject(stale), { onStale, onError })
    );

    let outcome: CrmMutationOutcome<never> | null = null;
    await act(async () => {
      outcome = await result.current.mutate();
    });

    expect(onStale).toHaveBeenCalledTimes(1);
    expect(onStale).toHaveBeenCalledWith(stale);
    expect(onError).toHaveBeenCalledWith(stale);
    expect(outcome).toEqual({ status: "error", error: stale });
    expect(result.current.error).toBe(stale);
  });

  it("409-и ДОМЕНӢ `onStale`-ро даъват НАМЕКУНАД", async () => {
    const conflict = apiError(409, "unit_already_reserved");
    const onStale = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useCrmMutation(() => Promise.reject(conflict), { onStale, onError })
    );

    await act(async () => {
      await result.current.mutate();
    });

    expect(onStale).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(conflict);
  });

  it("`onStale` аргументҳои даъватро мегирад", async () => {
    const stale = apiError(409, "stale_version");
    const onStale = vi.fn();
    const { result } = renderHook(() =>
      useCrmMutation((id: string, version: number) => {
        void id;
        void version;
        return Promise.reject(stale);
      }, { onStale })
    );

    await act(async () => {
      await result.current.mutate("lead-1", 7);
    });

    expect(onStale).toHaveBeenCalledWith(stale, "lead-1", 7);
  });
});

describe("useCrmMutation — ҳолат ва callback-ҳо", () => {
  it("муваффақият: `onSuccess`, натиҷа ва тоза шудани хато", async () => {
    const onSuccess = vi.fn();
    const { result } = renderHook(() =>
      useCrmMutation((id: string) => Promise.resolve(`сохта шуд: ${id}`), { onSuccess })
    );

    let outcome: CrmMutationOutcome<string> | null = null;
    await act(async () => {
      outcome = await result.current.mutate("lead-1");
    });

    expect(outcome).toEqual({ status: "success", data: "сохта шуд: lead-1" });
    expect(onSuccess).toHaveBeenCalledWith("сохта шуд: lead-1", "lead-1");
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("`loading` дар давоми дархост фаъол аст", async () => {
    const pending = deferred<string>();
    const { result } = renderHook(() => useCrmMutation(() => pending.promise));

    expect(result.current.loading).toBe(false);

    let call: Promise<CrmMutationOutcome<string>> | null = null;
    await act(async () => {
      call = result.current.mutate();
      await Promise.resolve();
    });
    expect(result.current.loading).toBe(true);

    await act(async () => {
      pending.resolve("ok");
      await call;
    });
    expect(result.current.loading).toBe(false);
  });

  it("`reset()` хато ва `loading`-ро тоза мекунад", async () => {
    const failure = new Error("ноком");
    const { result } = renderHook(() => useCrmMutation(() => Promise.reject(failure)));

    await act(async () => {
      await result.current.mutate();
    });
    expect(result.current.error).toBe(failure);

    await act(async () => {
      result.current.reset();
    });
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("дархости нав хатои пешинаро тоза мекунад", async () => {
    let attempt = 0;
    const { result } = renderHook(() =>
      useCrmMutation(() => {
        attempt += 1;
        return attempt === 1 ? Promise.reject(new Error("ноком")) : Promise.resolve("ok");
      })
    );

    await act(async () => {
      await result.current.mutate();
    });
    expect(result.current.error).not.toBeNull();

    await act(async () => {
      await result.current.mutate();
    });
    expect(result.current.error).toBeNull();
  });

  it("нусхаи ОХИРИНи `mutator` ва callback-ҳо истифода мешавад", async () => {
    const first = vi.fn(() => Promise.resolve("аввал"));
    const second = vi.fn(() => Promise.resolve("дуюм"));

    const { result, rerender } = renderHook(
      ({ mutator }: { mutator: () => Promise<string> }) => useCrmMutation(mutator),
      { initialProps: { mutator: first } }
    );

    rerender({ mutator: second });
    await act(async () => {
      await result.current.mutate();
    });

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("`mutate` identity-и устувор дорад", async () => {
    const { result, rerender } = renderHook(
      ({ label }: { label: string }) => useCrmMutation(() => Promise.resolve(label)),
      { initialProps: { label: "a" } }
    );

    const { mutate } = result.current;
    rerender({ label: "b" });
    expect(result.current.mutate).toBe(mutate);
  });
});

describe("useCrmMutation — ҳаёти компонент", () => {
  it("баъди unmount ба state НАМЕНАВИСАД, вале `onSuccess` даъват мешавад", async () => {
    const pending = deferred<string>();
    const onSuccess = vi.fn();
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const { result, unmount } = renderHook(() =>
      useCrmMutation(() => pending.promise, { onSuccess })
    );

    let call: Promise<CrmMutationOutcome<string>> | null = null;
    await act(async () => {
      call = result.current.mutate();
      await Promise.resolve();
    });

    unmount();

    await act(async () => {
      pending.resolve("сохта шуд");
      await call;
    });

    // Callback лозим аст: он метавонад роҳи навбатиро кушояд ё рӯйхатро нав кунад.
    expect(onSuccess).toHaveBeenCalledWith("сохта шуд");
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("баъди unmount хатои дархост низ ҳеҷ огоҳӣ намедиҳад", async () => {
    const pending = deferred<string>();
    const onError = vi.fn();
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const { result, unmount } = renderHook(() =>
      useCrmMutation(() => pending.promise, { onError })
    );

    let call: Promise<CrmMutationOutcome<string>> | null = null;
    await act(async () => {
      call = result.current.mutate();
      await Promise.resolve();
    });

    unmount();
    const failure = new Error("дер афтод");
    await act(async () => {
      pending.reject(failure);
      await call;
    });

    expect(onError).toHaveBeenCalledWith(failure);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("бе callback-ҳо низ кор мекунад", async () => {
    const { result } = renderHook(() => useCrmMutation(() => Promise.resolve(42)));
    await act(async () => {
      const outcome = await result.current.mutate();
      expect(outcome).toEqual({ status: "success", data: 42 });
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
  });
});
