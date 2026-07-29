// Тестҳои `hooks/useCrmQuery.ts`.
//
// ТЕСТИ МАРКАЗӢ — «ҷавоби КӮҲНА ҷавоби НАВРО намепӯшонад». Ин камбудии воқеии
// Phase 2 буд: корбар филтрро зуд иваз мекунад, дархости вазнини №1 ва дархости
// сабуки №2 ҳамзамон дар парвозанд, №2 аввал ҷавоб медиҳад ва баъд №1 меояд ва
// ҷадвалро бо маълумоти филтри КӮҲНА пур мекунад.
//
// ТАСДИҚИ ОН КИ ТЕСТ ВОҚЕАН КОР МЕКУНАД: нусхаи ҳамин hook БЕ ҳисобкунаки навбат
// муваққатан сохта шуд ва ҳамин сенария ба он дода шуд — тест АФТОД
// (`expected "A" to be "B"`). Нусхаи муваққатӣ пас аз санҷиш нест карда шуд;
// коди production тағйир дода нашуд.
//
// Ҳеҷ ҷо худи hook mock намешавад — танҳо сарҳади шабака (функсияи `fetcher`).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { deferred, type Deferred } from "../../../../components/__tests__/_harness/stubs";
import { useCrmQuery } from "../hooks/useCrmQuery";

/** `AbortError`-и воқеӣ — ҳамон тавре, ки `AbortController.abort()` месозад. */
function abortError(): Error {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
}

describe("useCrmQuery — ҳимоя аз ҷавоби кӯҳна", () => {
  it("ҷавоби дархости КӮҲНА натиҷаи дархости НАВРО намепӯшонад", async () => {
    const slow = deferred<string>();
    const fast = deferred<string>();
    const seen: string[] = [];

    const { result, rerender } = renderHook(
      ({ key }: { key: string }) =>
        useCrmQuery<string>(
          () => {
            seen.push(key);
            return key === "a" ? slow.promise : fast.promise;
          },
          { deps: [key] }
        ),
      { initialProps: { key: "a" } }
    );

    // Дархости №1 (вазнин) дар парвоз аст.
    await waitFor(() => expect(seen).toEqual(["a"]));

    // Корбар филтрро иваз кард -> дархости №2 (сабук).
    rerender({ key: "b" });
    await waitFor(() => expect(seen).toEqual(["a", "b"]));

    // №2 аввал ҷавоб дод.
    await act(async () => {
      fast.resolve("B");
    });
    expect(result.current.data).toBe("B");
    expect(result.current.loading).toBe(false);

    // ВА ҲОЛО №1 меояд — он бояд РАД шавад.
    await act(async () => {
      slow.resolve("A");
    });
    expect(result.current.data).toBe("B");
    expect(result.current.error).toBeNull();
  });

  it("ХАТОИ дархости кӯҳна низ намоён намешавад", async () => {
    const slow = deferred<string>();
    const fast = deferred<string>();

    const { result, rerender } = renderHook(
      ({ key }: { key: string }) =>
        useCrmQuery<string>(() => (key === "a" ? slow.promise : fast.promise), { deps: [key] }),
      { initialProps: { key: "a" } }
    );

    rerender({ key: "b" });
    await act(async () => {
      fast.resolve("B");
    });
    await act(async () => {
      slow.reject(new Error("дархости кӯҳна ноком шуд"));
    });

    expect(result.current.error).toBeNull();
    expect(result.current.data).toBe("B");
  });

  it("`setData` давраи хониши ҷориро мебандад — ҷавоби парвозкунанда рад мешавад", async () => {
    const pending = deferred<string>();
    const { result } = renderHook(() => useCrmQuery<string>(() => pending.promise));

    await act(async () => {
      result.current.setData("аз mutation");
    });
    expect(result.current.data).toBe("аз mutation");
    expect(result.current.loading).toBe(false);

    await act(async () => {
      pending.resolve("аз сервер");
    });
    expect(result.current.data).toBe("аз mutation");
  });
});

describe("useCrmQuery — бекоркунӣ", () => {
  it("`AbortError` ҳамчун хато НИШОН ДОДА НАМЕШАВАД", async () => {
    const pending = deferred<string>();
    const { result } = renderHook(() => useCrmQuery<string>(() => pending.promise));

    await act(async () => {
      pending.reject(abortError());
    });

    expect(result.current.error).toBeNull();
    expect(result.current.data).toBeNull();
  });

  it("`signal`-и дархости кӯҳна ҳангоми тағйири вобастагиҳо бекор мешавад", async () => {
    const signals: AbortSignal[] = [];
    const { rerender } = renderHook(
      ({ key }: { key: string }) =>
        useCrmQuery<string>(
          (signal) => {
            signals.push(signal);
            return new Promise<string>(() => undefined);
          },
          { deps: [key] }
        ),
      { initialProps: { key: "a" } }
    );

    await waitFor(() => expect(signals).toHaveLength(1));
    rerender({ key: "b" });
    await waitFor(() => expect(signals).toHaveLength(2));

    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
  });

  it("ҳангоми unmount дархост бекор мешавад", async () => {
    const signals: AbortSignal[] = [];
    const { unmount } = renderHook(() =>
      useCrmQuery<string>((signal) => {
        signals.push(signal);
        return new Promise<string>(() => undefined);
      })
    );

    await waitFor(() => expect(signals).toHaveLength(1));
    unmount();
    expect(signals[0]?.aborted).toBe(true);
  });
});

describe("useCrmQuery — `enabled`", () => {
  it("`enabled: false` дархост НАМЕФИРИСТАД ва `loading` хомӯш аст", async () => {
    const fetcher = vi.fn(() => Promise.resolve("данные"));
    const { result } = renderHook(() => useCrmQuery<string>(fetcher, { enabled: false }));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.data).toBeNull();
  });

  it("баъди фаъол шудан дархост меравад", async () => {
    const fetcher = vi.fn(() => Promise.resolve("данные"));
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useCrmQuery<string>(fetcher, { enabled }),
      { initialProps: { enabled: false } }
    );

    expect(fetcher).not.toHaveBeenCalled();
    rerender({ enabled: true });

    await waitFor(() => expect(result.current.data).toBe("данные"));
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("хомӯш кардан ҷавоби парвозкунандаро рад мекунад", async () => {
    const pending = deferred<string>();
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useCrmQuery<string>(() => pending.promise, { enabled }),
      { initialProps: { enabled: true } }
    );

    rerender({ enabled: false });
    await act(async () => {
      pending.resolve("дер омад");
    });

    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(false);
  });
});

describe("useCrmQuery — вобастагиҳо, `reload` ва `keepPreviousData`", () => {
  it("тағйири вобастагиҳо дархости НАВ меорад", async () => {
    const fetcher = vi.fn((key: string) => Promise.resolve(`натиҷаи ${key}`));
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) => useCrmQuery<string>(() => fetcher(key), { deps: [key] }),
      { initialProps: { key: "a" } }
    );

    await waitFor(() => expect(result.current.data).toBe("натиҷаи a"));
    rerender({ key: "b" });
    await waitFor(() => expect(result.current.data).toBe("натиҷаи b"));
    expect(fetcher.mock.calls.map((call) => call[0])).toEqual(["a", "b"]);
  });

  it("render-и такрорӣ бо ҳамон вобастагиҳо дархости нав НАМЕЗАНАД", async () => {
    const fetcher = vi.fn(() => Promise.resolve("данные"));
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) =>
        // `fetcher` дар ҳар render функсияи НАВ аст — маҳз ин ҷо ref лозим аст.
        useCrmQuery<string>(() => fetcher(), { deps: [key] }),
      { initialProps: { key: "a" } }
    );

    await waitFor(() => expect(result.current.data).toBe("данные"));
    rerender({ key: "a" });
    rerender({ key: "a" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("`reload()` дархостро такрор мекунад", async () => {
    let counter = 0;
    const { result } = renderHook(() =>
      useCrmQuery<number>(() => {
        counter += 1;
        return Promise.resolve(counter);
      })
    );

    await waitFor(() => expect(result.current.data).toBe(1));
    await act(async () => {
      result.current.reload();
    });
    await waitFor(() => expect(result.current.data).toBe(2));
  });

  it("`keepPreviousData: false` маълумоти пешинаро фавран тоза мекунад", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) =>
        useCrmQuery<string>(() => (key === "a" ? first.promise : second.promise), {
          deps: [key],
        }),
      { initialProps: { key: "a" } }
    );

    await act(async () => {
      first.resolve("A");
    });
    expect(result.current.data).toBe("A");

    rerender({ key: "b" });
    // Саҳифаи тафсилот набояд маълумоти объекти ДИГАРРО лаҳзае нишон диҳад.
    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(true);

    await act(async () => {
      second.resolve("B");
    });
    expect(result.current.data).toBe("B");
  });

  it("`keepPreviousData: true` сатрҳоро дар экран нигоҳ медорад", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) =>
        useCrmQuery<string>(() => (key === "a" ? first.promise : second.promise), {
          deps: [key],
          keepPreviousData: true,
        }),
      { initialProps: { key: "a" } }
    );

    await act(async () => {
      first.resolve("A");
    });
    rerender({ key: "b" });

    // Ҷадвал «намеларзад»: сатрҳои кӯҳна то ҷавоби нав дар ҷои худ мемонанд.
    expect(result.current.data).toBe("A");
    expect(result.current.loading).toBe(true);

    await act(async () => {
      second.resolve("B");
    });
    expect(result.current.data).toBe("B");
  });

  it("`setData` функсияи навсозиро қабул мекунад", async () => {
    const { result } = renderHook(() => useCrmQuery<number[]>(() => Promise.resolve([1, 2])));

    await waitFor(() => expect(result.current.data).toEqual([1, 2]));
    await act(async () => {
      result.current.setData((previous) => [...(previous ?? []), 3]);
    });
    expect(result.current.data).toEqual([1, 2, 3]);
  });
});

describe("useCrmQuery — хатоҳо ва ҳаёти компонент", () => {
  it("хатои дархост дар `error` менишинад ва `loading` баста мешавад", async () => {
    const failure = new Error("сервер афтод");
    const { result } = renderHook(() => useCrmQuery<string>(() => Promise.reject(failure)));

    await waitFor(() => expect(result.current.error).toBe(failure));
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
  });

  it("`reload()` пас аз хато маълумоти дурустро меорад", async () => {
    let attempt = 0;
    const { result } = renderHook(() =>
      useCrmQuery<string>(() => {
        attempt += 1;
        return attempt === 1 ? Promise.reject(new Error("ноком")) : Promise.resolve("тайёр");
      })
    );

    await waitFor(() => expect(result.current.error).not.toBeNull());
    await act(async () => {
      result.current.reload();
    });
    await waitFor(() => expect(result.current.data).toBe("тайёр"));
    expect(result.current.error).toBeNull();
  });

  it("ҷавоби пас аз unmount ҳеҷ хато намедиҳад", async () => {
    const pending: Deferred<string> = deferred<string>();
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const { unmount } = renderHook(() => useCrmQuery<string>(() => pending.promise));
    unmount();

    await act(async () => {
      pending.resolve("дер омад");
    });

    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("`reload` ва `setData` identity-и устувор доранд", async () => {
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) => useCrmQuery<string>(() => Promise.resolve(key), { deps: [key] }),
      { initialProps: { key: "a" } }
    );

    await waitFor(() => expect(result.current.data).toBe("a"));
    const { reload, setData } = result.current;

    rerender({ key: "b" });
    await waitFor(() => expect(result.current.data).toBe("b"));

    expect(result.current.reload).toBe(reload);
    expect(result.current.setData).toBe(setData);
  });
});

describe("useCrmQuery — гигиенаи тест", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("`fetcher` ҳамеша `AbortSignal` мегирад", async () => {
    let received: unknown = null;
    const { result } = renderHook(() =>
      useCrmQuery<string>((signal) => {
        received = signal;
        return Promise.resolve("ok");
      })
    );

    await waitFor(() => expect(result.current.data).toBe("ok"));
    expect(received).toBeInstanceOf(AbortSignal);
  });
});
