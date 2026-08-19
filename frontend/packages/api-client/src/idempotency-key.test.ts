// ГЕЙТ: калиди `Idempotency-Key` то `fetch` МЕРАСАД (таъминот · анбор · таҷҳизот).
//
// *** ЧАРО ИН ФАЙЛ ЛОЗИМ ШУД ***
//
// Ҳамаи view-ҳои навишти `apps/{procurement,warehouse,equipment}` бо
// `@idempotent(..., required=False)` пӯшида шудаанд — яъне сервер омода буд.
// Вале интерфейсҳои `ProcurementHttp`/`WarehouseHttp`/`EquipmentHttp` танҳо
// `post(path, body)` доштанд ва адаптери `ApiClient` онҳоро ба `this.post`
// мебаст, ки сарлавҳаи иловагӣ намебарад. Натиҷа: мизоҷ калидро сохта
// метавонист, вале он ҳеҷ гоҳ ба шабака намерасид ва тамоми ҳимоя ХОМӮШОНА
// беэътибор мемонд.
//
// Исботи зинда пеш аз ислоҳ: ду POST-и айнан якхела ба `/purchase-requests/`
// ду ҳуҷҷати ҷудо доданд — PR-2026-000059 ва PR-2026-000060.
//
// Тест ҚАСДАН сарлавҳаи ВОҚЕИИ `fetch`-ро мехонад, на имзои TypeScript:
// имзоро илова кардан осон аст, вале агар адаптер дар `index.ts` ҳамон тавр
// `this.post` монад, калид боз гум мешавад ва typecheck инро НАМЕБИНАД.

import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiClient } from "./index";

interface Call {
  url: string;
  init?: RequestInit;
}

const calls: Call[] = [];

/**
 * Сарлавҳаи `Idempotency-Key`-и дархости `n`-ум (ё `undefined`).
 *
 * `raw()` пеш аз `fetch` ҳамеша `new Headers(init.headers)` месозад, бинобар
 * ин ин ҷо объекти хом НЕСТ — `Headers.get` хонда мешавад (он ба ҳарфи калон
 * ва хурд бетафовут аст).
 */
function keyOf(index: number): string | null | undefined {
  const headers = calls[index]?.init?.headers;
  if (headers instanceof Headers) return headers.get("Idempotency-Key");
  return (headers as Record<string, string> | undefined)?.["Idempotency-Key"];
}

beforeEach(() => {
  calls.length = 0;
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ id: "x" }), { status: 200 });
  }) as unknown as typeof fetch;
});

const client = new ApiClient({
  getTokens: () => ({ access: "tok", refresh: null }),
  setTokens: () => {},
  companyId: () => "c1",
});

describe("Idempotency-Key дар се домени Phase 6", () => {
  it("таъминот: калид ба сарлавҳаи fetch мерасад", async () => {
    await client.procurement.purchaseRequests.create(
      { project: "p1", warehouse: "w1" } as never,
      "pr-key-1",
    );
    await client.procurement.purchaseOrders.create({ supplier: "s1" } as never, "po-key-1");

    expect(calls[0]?.url).toContain("/procurement/purchase-requests/");
    expect(keyOf(0)).toBe("pr-key-1");
    expect(keyOf(1)).toBe("po-key-1");
  });

  it("анбор: калид ба сарлавҳаи fetch мерасад", async () => {
    await client.warehouse.goodsReceipts.create({ warehouse: "w1" } as never, "grn-key-1");
    await client.warehouse.goodsReceipts.post("grn-1", 3, "grn-post-1");
    await client.warehouse.movements.create({ warehouse: "w1" } as never, "mv-key-1");

    expect(keyOf(0)).toBe("grn-key-1");
    expect(calls[1]?.url).toContain("/warehouse/goods-receipts/grn-1/post/");
    expect(keyOf(1)).toBe("grn-post-1");
    expect(keyOf(2)).toBe("mv-key-1");
  });

  it("таҷҳизот: калид ба сарлавҳаи fetch мерасад", async () => {
    await client.equipment.items.assign(
      "eq-1",
      { project: "p1" } as never,
      2,
      "assign-key-1",
    );

    expect(keyOf(0)).toBe("assign-key-1");
  });

  it("бе калид сарлавҳа ГУЗОШТА НАМЕШАВАД", async () => {
    // Регрессия ба тарафи дигар: параметри ихтиёрӣ набояд `undefined`-ро
    // ҳамчун сатр ба сарлавҳа гузорад — сервер онро калиди воқеӣ мешумурд.
    await client.warehouse.goodsReceipts.create({ warehouse: "w1" } as never);

    expect(keyOf(0) ?? undefined).toBeUndefined();
  });

  it("бадан ва expected_version бетағйир мемонанд", async () => {
    // Параметри нав ОХИРИН аст — қарордоди мавҷуда набояд ҷой иваз кунад.
    await client.warehouse.goodsReceipts.post("grn-2", 7, "k");

    const body = JSON.parse(String(calls[0]?.init?.body ?? "{}")) as Record<string, unknown>;
    expect(body.expected_version).toBe(7);
  });
});
