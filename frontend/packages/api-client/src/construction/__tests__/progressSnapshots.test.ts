// Суратҳои таърихии ҷамъбаст — роҳ, феъл ва мувофиқат бо `urls.py`.
//
// *** ЧАРО ФАЙЛИ ҶУДО ***
// Ин ду метод то ҳол УМУМАН вуҷуд надоштанд: шарҳи `analytics.ts` изҳор
// мекард, ки «`urls.py` `snapshots`/`capture-snapshot`-ро САБТ НАМЕКУНАД».
// Ин изҳорот НОДУРУСТ буд — роҳ дар `apps/construction/urls.py` васл шудааст
// ва зинда 200 медиҳад. Барои он ки ҳамон эътиқоди нодуруст бармагардад, ин
// тест роҳро мустақиман аз МАНБАИ backend мехонад, на аз ҳофиза.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { createConstructionApi } from "../index";
import type { ConstructionHttp } from "../http";

const HERE = dirname(fileURLToPath(import.meta.url));
const URLS_PY = resolve(HERE, "../../../../../../backend/apps/construction/urls.py");

interface Call {
  verb: "get" | "post";
  path: string;
  body?: unknown;
}

function harness(): { api: ReturnType<typeof createConstructionApi>; calls: Call[] } {
  const calls: Call[] = [];
  const http = {
    getList: <T,>() =>
      Promise.resolve({ count: 0, next: null, previous: null, results: [] as T[] }),
    get: <T,>(path: string) => {
      calls.push({ verb: "get", path });
      return Promise.resolve({} as T);
    },
    post: <T,>(path: string, body?: unknown) => {
      calls.push({ verb: "post", path, body });
      return Promise.resolve({} as T);
    },
    patch: <T,>() => Promise.resolve({} as T),
    del: () => Promise.resolve(),
    withVersion: (body: object, expectedVersion: number) => ({
      ...body,
      expected_version: expectedVersion,
    }),
  } as unknown as ConstructionHttp;
  return { api: createConstructionApi(http), calls };
}

const ID = "11111111-1111-1111-1111-111111111111";

const last = (calls: Call[]): Call => {
  const call = calls[calls.length - 1];
  if (call === undefined) throw new Error("Ягон даъват сабт нашуд.");
  return call;
};

describe("analytics: суратҳои пешрафт", () => {
  it("`progressSnapshots` роҳи лоиҳаро бо `GET` мезанад", async () => {
    const { api, calls } = harness();
    await api.analytics.progressSnapshots(ID);
    expect(last(calls)).toMatchObject({
      verb: "get",
      path: `/construction/projects/${ID}/progress/snapshots/`,
    });
  });

  it("`captureProgressSnapshot` ҲАМОН роҳро бо `POST` мезанад", async () => {
    const { api, calls } = harness();
    await api.analytics.captureProgressSnapshot(ID);
    expect(last(calls)).toMatchObject({
      verb: "post",
      path: `/construction/projects/${ID}/progress/snapshots/`,
    });
  });

  it("`as_of` ба QUERY меравад, на ба бадан", async () => {
    const { api, calls } = harness();
    await api.analytics.captureProgressSnapshot(ID, "2026-08-01");
    expect(last(calls).path).toBe(
      `/construction/projects/${ID}/progress/snapshots/?as_of=2026-08-01`
    );
    expect(last(calls).body).toEqual({});
  });
});

describe("қарордод бо `apps/construction/urls.py`", () => {
  it("роҳи `progress/snapshots/` ВОҚЕАН сабт шудааст ва ҳарду феълро дорад", () => {
    const source = readFileSync(URLS_PY, "utf8");
    expect(source).toContain('"projects/<uuid:project_id>/progress/snapshots/"');
    expect(source).toMatch(/"get":\s*"snapshots",\s*"post":\s*"capture_snapshot"/);
  });
});
