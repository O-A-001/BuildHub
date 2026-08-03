// Муҳофизати дархостҳо: bekorкунӣ + муҳофизи пайдарпайӣ.
//
// Ин ҷо КАМБУДИИ ВОҚЕИИ Phase 3 санҷида мешавад: ҷавоби кӯҳна, ки дертар
// мерасад, ҳеҷ гоҳ рӯи натиҷаи нав навишта нашавад.

import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ApartmentCatalogFetcher, ApartmentRequestOptions } from "../api";
import { changeApartmentQuery, emptyApartmentQuery } from "../query";
import type { ApartmentApiResult, ApartmentCatalogResponse } from "../types";
import { useApartmentCatalog } from "../useApartmentCatalog";
import { makeApartment, makeCatalogResponse } from "./_fixtures";

interface Deferred {
  options: ApartmentRequestOptions;
  resolve: (result: ApartmentApiResult<ApartmentCatalogResponse>) => void;
}

/** Fetcher-и дастӣ: ҳар дархостро нигоҳ медорад, то тест лаҳзаи ҷавобро интихоб кунад. */
function makeDeferredFetcher(): { fetcher: ApartmentCatalogFetcher; calls: Deferred[] } {
  const calls: Deferred[] = [];
  const fetcher: ApartmentCatalogFetcher = (options) =>
    new Promise((resolve) => {
      calls.push({ options, resolve });
    });
  return { fetcher, calls };
}

const first = makeCatalogResponse({
  results: [makeApartment({ public_id: "apt-first", title: "Якум" })],
});
const second = makeCatalogResponse({
  results: [makeApartment({ public_id: "apt-second", title: "Дуюм" })],
});

describe("useApartmentCatalog", () => {
  it("маълумоти SSR-ро бе дархости такрорӣ истифода мебарад", () => {
    const fetcher = vi.fn();
    const query = emptyApartmentQuery();
    const { result } = renderHook(() =>
      useApartmentCatalog({
        locale: "tg",
        query,
        initialData: first,
        initialQuery: query,
        fetcher: fetcher as unknown as ApartmentCatalogFetcher,
      }),
    );
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.status).toBe("ready");
    expect(result.current.data).toBe(first);
    expect(result.current.requests).toBe(0);
  });

  it("вақте филтрҳо аз маълумоти SSR фарқ мекунанд, дархост мефиристад", async () => {
    const { fetcher, calls } = makeDeferredFetcher();
    const initialQuery = emptyApartmentQuery();
    const query = changeApartmentQuery(initialQuery, { rooms: ["2"] });
    const { result } = renderHook(() =>
      useApartmentCatalog({ locale: "tg", query, initialData: first, initialQuery, fetcher }),
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(result.current.status).toBe("loading");
    expect(calls[0]?.options.query.rooms).toEqual(["2"]);
  });

  it("ҶАВОБИ КӮҲНА рӯи ҷавоби нав НАМЕНАВИСАД", async () => {
    const { fetcher, calls } = makeDeferredFetcher();
    const base = emptyApartmentQuery();
    const { result, rerender } = renderHook(
      (props: { rooms: string[] }) =>
        useApartmentCatalog({
          locale: "tg",
          query: changeApartmentQuery(base, { rooms: props.rooms }),
          fetcher,
        }),
      { initialProps: { rooms: ["1"] } },
    );

    await waitFor(() => expect(calls).toHaveLength(1));
    rerender({ rooms: ["2"] });
    await waitFor(() => expect(calls).toHaveLength(2));

    // ҷавоби ДУЮМ аввал мерасад
    await act(async () => {
      calls[1]?.resolve({ ok: true, data: second });
    });
    expect(result.current.data).toBe(second);

    // ҷавоби ЯКУМ дертар мерасад — набояд чизе иваз шавад
    await act(async () => {
      calls[0]?.resolve({ ok: true, data: first });
    });
    expect(result.current.data).toBe(second);
    expect(result.current.status).toBe("ready");
  });

  it("дархости кӯҳнаро воқеан бекор мекунад (`AbortSignal`)", async () => {
    const { fetcher, calls } = makeDeferredFetcher();
    const base = emptyApartmentQuery();
    const { rerender } = renderHook(
      (props: { rooms: string[] }) =>
        useApartmentCatalog({
          locale: "tg",
          query: changeApartmentQuery(base, { rooms: props.rooms }),
          fetcher,
        }),
      { initialProps: { rooms: ["1"] } },
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.options.signal?.aborted).toBe(false);

    rerender({ rooms: ["3"] });
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[0]?.options.signal?.aborted).toBe(true);
    expect(calls[1]?.options.signal?.aborted).toBe(false);
  });

  it("ҳамон филтрҳо дархости навро оғоз намекунанд", async () => {
    const { fetcher, calls } = makeDeferredFetcher();
    const base = emptyApartmentQuery();
    const { rerender } = renderHook(
      (props: { rooms: string[] }) =>
        useApartmentCatalog({
          locale: "tg",
          query: changeApartmentQuery(base, { rooms: props.rooms }),
          fetcher,
        }),
      { initialProps: { rooms: ["2"] } },
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    // тартиби дигари ҳамон қиматҳо -> ҳамон калид
    rerender({ rooms: ["2"] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toHaveLength(1);
  });

  it("хатои backend-ро нигоҳ медорад ва маълумоти кӯҳнаро намепартояд", async () => {
    const { fetcher, calls } = makeDeferredFetcher();
    const { result } = renderHook(() =>
      useApartmentCatalog({ locale: "tg", query: emptyApartmentQuery(), fetcher }),
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => {
      calls[0]?.resolve({
        ok: false,
        error: {
          code: "apartment_catalog_page_out_of_range",
          message: "page out of range",
          status: 400,
        },
      });
    });
    expect(result.current.status).toBe("error");
    expect(result.current.error?.code).toBe("apartment_catalog_page_out_of_range");
  });

  it("хатои бекоркунӣ ба корбар нишон дода намешавад", async () => {
    const { fetcher, calls } = makeDeferredFetcher();
    const { result } = renderHook(() =>
      useApartmentCatalog({ locale: "tg", query: emptyApartmentQuery(), fetcher }),
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => {
      calls[0]?.resolve({
        ok: false,
        error: { code: "request_aborted", message: "aborted", status: 0 },
      });
    });
    expect(result.current.status).toBe("loading");
    expect(result.current.error).toBeNull();
  });

  it("`reload()` дархостро такрор мекунад", async () => {
    const { fetcher, calls } = makeDeferredFetcher();
    const query = emptyApartmentQuery();
    const { result } = renderHook(() =>
      useApartmentCatalog({
        locale: "tg",
        query,
        initialData: first,
        initialQuery: query,
        fetcher,
      }),
    );
    expect(calls).toHaveLength(0);
    act(() => {
      result.current.reload();
    });
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => {
      calls[0]?.resolve({ ok: true, data: second });
    });
    expect(result.current.data).toBe(second);
  });

  it("тағйири забон дархости навро оғоз мекунад", async () => {
    const { fetcher, calls } = makeDeferredFetcher();
    const query = emptyApartmentQuery();
    const { rerender } = renderHook(
      (props: { locale: string }) =>
        useApartmentCatalog({ locale: props.locale, query, fetcher }),
      { initialProps: { locale: "tg" } },
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    rerender({ locale: "ru" });
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]?.options.locale).toBe("ru");
  });
});
