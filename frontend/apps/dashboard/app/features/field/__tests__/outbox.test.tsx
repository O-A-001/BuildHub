// Тестҳои НАВБАТИ ОФЛАЙН — ҳастаи мавҷи W2-A.
//
// Панҷ даъвои асосӣ, ки ҳар яке хатои ВОҚЕИРО мебандад:
//
//   1. амал дар офлайн ГУМ намешавад: `queued` -> пас аз пайваст `synced`;
//   2. 409 ба `conflict` меафтад ва ҲЕҶ ГОҲ бознавишти хомӯш намешавад —
//      муҳимтарин даъвои модул;
//   3. амали ХАТАРНОК дар офлайн ба навбат УМУМАН намеравад ва хатои фаҳмо
//      медиҳад (талаби ошкори §15.14);
//   4. `client_operation_id` ҳамчун `Idempotency-Key` ба фиристанда мерасад ва
//      такрори гардиш дархости дуюм НАМЕСОЗАД;
//   5. хатои шабака аз хатои домен ҶУДОст: якум такрор мешавад, дуюм не.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { ApiClient, ApiClientError } from "@buildhub/api-client";

import {
  OFFLINE_SAFE_ACTIONS,
  OUTBOX_ACTIONS,
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_STORAGE_KEY,
  OUTBOX_TTL_MS,
  OfflineActionBlockedError,
  applyOutboxFailure,
  classifyOutboxFailure,
  createFieldTaskSenders,
  isOfflineSafeAction,
  outboxBackoffMs,
  pruneOutbox,
  readOutbox,
  resetFieldOutboxStore,
  runOutbox,
  useFieldOutbox,
  writeOutbox,
  type OutboxAction,
  type OutboxEntry,
  type OutboxSendInput,
  type OutboxSenderMap,
} from "../shared/outbox";

// =============================================================================
// Ёварон
// =============================================================================

/** `navigator.onLine`-и jsdom ҳамеша `true` аст — онро ошкоро иваз мекунем. */
function setOnline(value: boolean): void {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    get: () => value,
  });
}

function entry(overrides: Partial<OutboxEntry> = {}): OutboxEntry {
  const now = Date.now();
  return {
    id: "op-1",
    action: "task.progress",
    resourceId: "task-1",
    expectedVersion: 7,
    payload: { progress_percent: "40.00" },
    label: "Девори блоки Б",
    status: "queued",
    attempts: 0,
    createdAt: now,
    updatedAt: now,
    nextAttemptAt: 0,
    error: null,
    ...overrides,
  };
}

function apiError(status: number, code: string): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: `${code} (${status})`,
    details: null,
    request_id: "req-1",
  });
}

beforeEach(() => {
  window.localStorage.clear();
  resetFieldOutboxStore();
  setOnline(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// =============================================================================
// 1. Нигоҳдорӣ
// =============================================================================

describe("навбати офлайн · нигоҳдорӣ", () => {
  it("сабти вайроншуда навбатро намекушад — рӯйхати холӣ мебарояд", () => {
    window.localStorage.setItem(OUTBOX_STORAGE_KEY, "{ин JSON нест");
    expect(readOutbox()).toEqual([]);
    // Ва сабти вайрон фавран бардошта мешавад, вагарна вай ҳар кушодани
    // барномаро мешикаст.
    expect(window.localStorage.getItem(OUTBOX_STORAGE_KEY)).toBeNull();
  });

  it("хатои `localStorage` берун намеравад (реҷаи private-и Safari)", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    // Ҳеҷ истисно берун намеравад — форма ҳангоми ҳар зарба намеафтад.
    expect(writeOutbox([entry()])).toBe(false);
    spy.mockRestore();
  });

  it("сабти аз мӯҳлат гузашта партофта мешавад", () => {
    const now = Date.now();
    const old = entry({ id: "op-old", createdAt: now - OUTBOX_TTL_MS - 1 });
    const fresh = entry({ id: "op-fresh", createdAt: now });
    expect(pruneOutbox([old, fresh], now).map((row) => row.id)).toEqual(["op-fresh"]);
  });

  it("сабти `syncing`-и дар диск монда ба навбат БАРМЕГАРДАД", () => {
    // Tab ҳангоми дархост баста шуд: ҷавоб нарасид ва мо намедонем, оё сервер
    // онро қабул кард. Сабт бояд такрор шавад — маҳз барои ҳамин калиди
    // идемпотентӣ вуҷуд дорад.
    writeOutbox([entry({ status: "syncing" })]);
    expect(readOutbox()[0]?.status).toBe("queued");
  });
});

// =============================================================================
// 2. Дарвозаи амали ХАТАРНОК
// =============================================================================

describe("навбати офлайн · амали хатарнок", () => {
  it("гузариши ҳолат дар рӯйхати бехатари офлайн НЕСТ", () => {
    // Талаби ошкори §15.14. Ин тест рӯйхатро ҳамчун ҚАРОР сабт мекунад: касе,
    // ки рӯзе `task.transition`-ро илова мекунад, тести сурхро мебинад ва
    // маҷбур мешавад сабабро бинависад.
    expect(OFFLINE_SAFE_ACTIONS).toEqual([
      "task.comment",
      "task.checklistComplete",
      "task.progress",
    ]);
    expect(isOfflineSafeAction("task.transition")).toBe(false);
  });

  it("дар офлайн гузариш ба навбат НАМЕАФТАД ва хатои фаҳмо медиҳад", async () => {
    setOnline(false);
    const send = vi.fn();
    const { result } = renderHook(() =>
      useFieldOutbox({ senders: { "task.transition": send } })
    );

    let caught: unknown = null;
    act(() => {
      try {
        result.current.enqueue({
          action: "task.transition",
          resourceId: "task-1",
          expectedVersion: 7,
          payload: { to_status: "completed" },
        });
      } catch (error) {
        caught = error;
      }
    });

    expect(caught).toBeInstanceOf(OfflineActionBlockedError);
    // Ва — муҳимтараш — навбат ХОЛӢ мемонад. «Дар навбат» барои амале, ки ҳеҷ
    // гоҳ намеравад, дурӯғи ошкор мебуд.
    expect(result.current.entries).toHaveLength(0);
    expect(readOutbox()).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });
});

// =============================================================================
// 3. Гардиш: офлайн -> онлайн
// =============================================================================

describe("навбати офлайн · гардиш", () => {
  it("амал дар офлайн `queued` мешавад ва пас аз пайваст `synced`", async () => {
    setOnline(false);
    const send = vi.fn().mockResolvedValue({});
    const { result } = renderHook(() => useFieldOutbox({ senders: { "task.comment": send } }));

    act(() => {
      result.current.enqueue({
        action: "task.comment",
        resourceId: "task-1",
        payload: { body: "Девор рехта шуд" },
      });
    });

    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0]?.status).toBe("queued");
    // Дар офлайн ҳеҷ дархост намеравад — сӯхтани кӯшишҳо бемаъно мебуд.
    expect(send).not.toHaveBeenCalled();

    // Шабака баргашт: браузер рӯйдоди `online` медиҳад.
    setOnline(true);
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() => expect(result.current.entries[0]?.status).toBe("synced"));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("409 ба `conflict` меафтад ва сабт ХОМӮШОНА такрор НАМЕШАВАД", async () => {
    // *** МУҲИМТАРИН ТЕСТИ МОДУЛ ***
    // Васваса чунин буд: сатрро аз нав хонда, `expected_version`-и тозаро
    // гузошта, дархостро такрор кардан. Маҳз ҳамин кор тағйироти ҲАМКОРи
    // корбарро нест мекунад. Сабт бояд ИСТАД ва интизори қарори одам шавад.
    const send = vi.fn().mockRejectedValue(apiError(409, "stale_version"));
    const queue = [entry()];

    const first = await runOutbox(queue, { "task.progress": send });
    expect(first[0]?.status).toBe("conflict");
    expect(first[0]?.error?.code).toBe("stale_version");
    expect(send).toHaveBeenCalledTimes(1);

    // Гардиши дуюм ба ҳамон сабт даст намерасонад: `conflict` ҳолати ХОТИМАВӢ
    // барои автомат аст.
    const second = await runOutbox(first, { "task.progress": send });
    expect(second[0]?.status).toBe("conflict");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("хатои ДОМЕН такрор намешавад, хатои ШАБАКА мешавад", async () => {
    // 422 — сервер қарор гирифт. Такрор ҳамон ҷавобро меорад.
    const domain = applyOutboxFailure(entry(), apiError(422, "validation_error"));
    expect(domain.status).toBe("failed");

    // 503 — сервер қарор НАГИРИФТ. Сабт бо таъхир бармегардад.
    const transient = applyOutboxFailure(entry(), apiError(503, "service_unavailable"));
    expect(transient.status).toBe("queued");
    expect(transient.attempts).toBe(1);
    expect(transient.nextAttemptAt).toBeGreaterThan(0);

    // Хатои `fetch` умуман коди HTTP надорад.
    expect(classifyOutboxFailure(new TypeError("Failed to fetch")).kind).toBe("transient");
    expect(classifyOutboxFailure(new TypeError("Failed to fetch")).error.code).toBe(
      "network_error"
    );

    // 429 «ҳозир не» аст, на «ҳеҷ гоҳ» — гарчанде 4xx бошад.
    expect(classifyOutboxFailure(apiError(429, "rate_limited")).kind).toBe("transient");
  });

  it("пас аз ҳадди кӯшишҳо сабт ба `failed` мегузарад", () => {
    const tired = entry({ attempts: OUTBOX_MAX_ATTEMPTS - 1 });
    expect(applyOutboxFailure(tired, apiError(503, "service_unavailable")).status).toBe("failed");
  });

  it("таъхири такрор мерӯяд, вале аз ҳад намегузарад", () => {
    expect(outboxBackoffMs(1)).toBeLessThan(outboxBackoffMs(3));
    expect(outboxBackoffMs(50)).toBeLessThanOrEqual(outboxBackoffMs(51));
  });
});

// =============================================================================
// 4. Идемпотентӣ
// =============================================================================

describe("навбати офлайн · идемпотентӣ", () => {
  it("`client_operation_id` ҳамчун `Idempotency-Key` ба фиристанда мерасад", async () => {
    const seen: OutboxSendInput[] = [];
    const senders: OutboxSenderMap = {
      "task.progress": async (input) => {
        seen.push(input);
        return {};
      },
    };

    const queued = entry({ id: "op-abc" });
    await runOutbox([queued], senders);

    expect(seen).toHaveLength(1);
    // Калид ва `client_operation_id` ЯК қиматанд — ду калиди мувозӣ рӯзе аз ҳам
    // ҷудо мешуданд.
    expect(seen[0]?.idempotencyKey).toBe("op-abc");
    expect(seen[0]?.entry.id).toBe("op-abc");
  });

  it("такрори гардиш сатри ДУЮМ намесозад", async () => {
    const send = vi.fn().mockResolvedValue({});
    const first = await runOutbox([entry()], { "task.progress": send });
    expect(first[0]?.status).toBe("synced");

    // Гардиши дуюм: сабти `synced` дигар ҳеҷ гоҳ фиристода намешавад.
    const second = await runOutbox(first, { "task.progress": send });
    expect(send).toHaveBeenCalledTimes(1);
    expect(second).toHaveLength(1);
  });

  it("ҳар амал калиди ЯГОНАИ худро мегирад", async () => {
    setOnline(true);
    const send = vi.fn().mockResolvedValue({});
    const { result } = renderHook(() => useFieldOutbox({ senders: { "task.comment": send } }));

    await act(async () => {
      result.current.enqueue({ action: "task.comment", resourceId: "t-1", payload: { body: "як" } });
      result.current.enqueue({ action: "task.comment", resourceId: "t-1", payload: { body: "ду" } });
    });

    const ids = new Set(result.current.entries.map((row) => row.id));
    expect(ids.size).toBe(2);
  });
});

// =============================================================================
// 4b. Қарордоди САРЛАВҲА — аз `entry.id` то худи `fetch`
// =============================================================================

describe("навбати офлайн · қарордоди сарлавҳа", () => {
  // *** ЧАРО ИН ТЕСТ ҶУДО АСТ ВА ЧАРО ӮРО РАД КАРДАН МУМКИН НЕСТ ***
  //
  // Бахши § 4-и боло фиристандаи СОХТА мегирад: он танҳо месанҷад, ки `runOutbox`
  // `idempotencyKey`-ро ба фиристанда МЕДИҲАД. Ин ҳам он гоҳ сабз мемонад, ки
  // `createFieldTaskSenders`-и ВОҚЕӢ калидро дар ҳамон сатр партояд — маҳз ҳамин
  // дар аудити Phase 18 рӯй дод: `task.progress` `entry.id`-ро умуман
  // намефиристод ва `tasks.update()` параметри калид НАДОШТ.
  //
  // Ин ҷо занҷири ПУРРА санҷида мешавад: `createFieldTaskSenders` -> методи
  // `client.construction.tasks.*` -> адаптери `ApiClient` -> `fetch`. Ягона
  // ҷои дидани сарлавҳа худи `RequestInit` аст.
  interface Sent {
    url: string;
    method: string;
    key: string | undefined;
  }

  function captureFetch(sent: Sent[]): void {
    global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      sent.push({
        url: String(url),
        method: String(init?.method ?? "GET"),
        key: headers.get("Idempotency-Key") ?? undefined,
      });
      return new Response(JSON.stringify({ id: "srv-1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;
  }

  function client(): ApiClient {
    return new ApiClient({
      getTokens: () => ({ access: "tok", refresh: null }),
      setTokens: () => undefined,
      companyId: () => "c1",
    });
  }

  /** Пуркунии payload барои ҳар чор амал — ҳар фиристанда майдони худро мехонад. */
  const PAYLOADS: Record<OutboxAction, Record<string, string>> = {
    "task.comment": { body: "Девор рехта шуд" },
    "task.checklistComplete": { item: "item-1", note: "тайёр" },
    "task.progress": { progress_percent: "40.00" },
    "task.transition": { to_status: "completed", reason: "" },
  };

  it.each(OUTBOX_ACTIONS)("`%s` сарлавҳаи `Idempotency-Key`-ро то `fetch` мебарад", async (
    action
  ) => {
    const sent: Sent[] = [];
    captureFetch(sent);
    const senders = createFieldTaskSenders(client());

    const queued = entry({ id: `op-${action}`, action, payload: PAYLOADS[action] });
    const after = await runOutbox([queued], senders);

    // Агар фиристанда набошад, сабт `queued` мемонад ва ҳеҷ дархост намеравад —
    // ин ҳам камбудист, на «гузашт».
    expect(after[0]?.status).toBe("synced");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.key, `${action}: сарлавҳа то \`fetch\` нарасид`).toBe(`op-${action}`);
  });

  it("`task.progress` маҳз `PATCH` мефиристад — на `POST`-и хомӯшона", async () => {
    // `patchWithKey` нусхаи `postWithKey` аст ва хатои нусхабардорӣ (метод
    // иваз нашуда) ҳеҷ ҷои дигар дида намешуд: сервер 405 медод, вале танҳо
    // дар браузер.
    const sent: Sent[] = [];
    captureFetch(sent);
    const senders = createFieldTaskSenders(client());

    await runOutbox(
      [entry({ id: "op-patch", action: "task.progress", payload: PAYLOADS["task.progress"] })],
      senders
    );

    expect(sent[0]?.method).toBe("PATCH");
    expect(sent[0]?.url).toContain("/construction/tasks/task-1/");
  });
});

// =============================================================================
// 5. Фиристандаи сабтнашуда
// =============================================================================

describe("навбати офлайн · фиристандаи сабтнашуда", () => {
  it("сабт дар навбат мемонад, на ин ки партофта шавад", async () => {
    // Ин ҳолати ТАНЗИМ аст, на хатои корбар: партофтани кори ӯ аз сабаби
    // камбудии рамз нораво мебуд.
    const kept = await runOutbox([entry()], {});
    expect(kept[0]?.status).toBe("queued");
  });
});
