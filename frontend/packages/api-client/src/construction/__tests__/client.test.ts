// Рафтори API-и сохтмон: РОҲ, ФЕЪЛ ва `expected_version`.
//
// Ин тест `fetch`-ро ламс намекунад — он `ConstructionHttp`-и сохта медиҳад ва
// маҳз он чизеро сабт мекунад, ки домен даъват мекунад. Барои ҳамин ӯ ҳамон
// хатоҳоро мегирад, ки корбар дар браузер мебинад: роҳи нодуруст, феъли
// нодуруст, `expected_version`-и фаромӯшшуда.
//
// Тести ҚАРОРДОД (`contract.test.ts`) месанҷад, ки роҳ дар backend ВУҶУД
// дорад; ин тест месанҷад, ки клиент маҳз ҳамон роҳро месозад.

import { describe, expect, it } from "vitest";

import { createConstructionApi } from "../index";
import type { ConstructionHttp } from "../http";

interface Call {
  verb: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  body?: unknown;
  params?: unknown;
}

function harness(): { api: ReturnType<typeof createConstructionApi>; calls: Call[] } {
  const calls: Call[] = [];
  const http: ConstructionHttp = {
    getList: <T,>(path: string, params?: unknown) => {
      calls.push({ verb: "getList", path, params });
      return Promise.resolve({ count: 0, next: null, previous: null, results: [] as T[] });
    },
    get: <T,>(path: string, params?: unknown) => {
      calls.push({ verb: "get", path, params });
      return Promise.resolve({} as T);
    },
    post: <T,>(path: string, body?: unknown) => {
      calls.push({ verb: "post", path, body });
      return Promise.resolve({} as T);
    },
    patch: <T,>(path: string, body: unknown) => {
      calls.push({ verb: "patch", path, body });
      return Promise.resolve({} as T);
    },
    del: (path: string, body?: unknown) => {
      calls.push({ verb: "del", path, body });
      return Promise.resolve();
    },
    withVersion: (body, expectedVersion) => ({ ...body, expected_version: expectedVersion }),
  };
  return { api: createConstructionApi(http), calls };
}

const ID = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

const last = (calls: Call[]): Call => {
  const call = calls[calls.length - 1];
  if (call === undefined) throw new Error("Ягон даъват сабт нашуд.");
  return call;
};

describe("createConstructionApi: сохтори домен", () => {
  it("ҳамаи зердомен-ҳои Phase 5-ро мебарорад (ҳашт бахш, 20 калид)", () => {
    const { api } = harness();
    // Рӯйхат ҚАСДАН дастӣ навишта шудааст: агар он аз `Object.keys(api)` сохта
    // мешуд, тест кодро бо ҳамон код муқоиса мекард ва домени гумшуда ноаён
    // мемонд — ҳамон камбудии `publicContent`-и Phase 4.12.
    expect(Object.keys(api).sort()).toEqual(
      [
        "analytics",
        "baselines",
        "calendars",
        "certificates",
        "dailyReports",
        "defects",
        "dependencies",
        "documents",
        "inspections",
        "inspectionTemplates",
        "locations",
        "measurements",
        "milestones",
        "progress",
        "progressEvidence",
        "schedule",
        "tasks",
        "templates",
        "transmittals",
        "wbs",
      ].sort()
    );
  });
});

describe("роҳҳо: ҳама нисбӣ ва бо `/` тамом мешаванд", () => {
  it("ҳеҷ роҳ префикси `/api/v1` надорад ва ҳар яке бо `/` тамом мешавад", async () => {
    const { api, calls } = harness();
    await api.wbs.list();
    await api.wbs.get(ID);
    await api.wbs.listForProject(ID);
    await api.locations.list();
    await api.templates.list();
    await api.tasks.list();
    await api.tasks.get(ID);
    await api.dailyReports.list();
    await api.progress.list();
    await api.measurements.list();
    await api.progressEvidence.list();
    await api.inspectionTemplates.list();
    await api.inspections.list();
    await api.certificates.list();
    await api.defects.list();
    await api.documents.list();
    await api.transmittals.list();
    await api.schedule.get(ID);
    await api.milestones.list(ID);
    await api.dependencies.list(ID);
    await api.baselines.list(ID);
    await api.calendars.list();
    await api.analytics.projectProgress(ID);
    await api.analytics.summary();
    await api.analytics.events();

    expect(calls.length).toBeGreaterThan(20);
    for (const call of calls) {
      expect(call.path.startsWith("/construction/")).toBe(true);
      expect(call.path).not.toContain("/api/v1");
      expect(call.path.endsWith("/")).toBe(true);
      expect(call.path).not.toContain("//");
    }
  });
});

describe("expected_version: ҳар mutation-и объекти versioned", () => {
  it("PATCH-ҳо `expected_version`-ро дар бадан мебаранд", async () => {
    const { api, calls } = harness();
    await api.wbs.update(ID, { expected_version: 7, name: "нав" }, 7);
    expect(last(calls)).toMatchObject({
      verb: "patch",
      path: `/construction/wbs/${ID}/`,
      body: { expected_version: 7, name: "нав" },
    });

    await api.tasks.update(ID, { expected_version: 3, title: "нав" }, 3);
    expect(last(calls).body).toMatchObject({ expected_version: 3 });

    await api.documents.update(ID, { expected_version: 5, title: "нав" }, 5);
    expect(last(calls).body).toMatchObject({ expected_version: 5 });
  });

  it("amali бе бадан низ `expected_version` мефиристад", async () => {
    const { api, calls } = harness();
    await api.progress.submit(ID, 2);
    expect(last(calls)).toMatchObject({
      verb: "post",
      path: `/construction/progress-updates/${ID}/submit/`,
      body: { expected_version: 2 },
    });

    await api.inspections.start(ID, 4);
    expect(last(calls).body).toEqual({ expected_version: 4 });

    await api.transmittals.issue(ID, 9);
    expect(last(calls).body).toEqual({ expected_version: 9 });

    await api.certificates.issue(ID, 1);
    expect(last(calls).body).toEqual({ expected_version: 1 });
  });

  it("`withVersion` version-и додашударо бар қимати бадан БОЛО мегузорад", async () => {
    // Даъваткунанда метавонад иштибоҳан version-и кӯҳнаро дар худи бадан
    // гузорад; аргументи ошкоро ҳамеша ғолиб мемонад, вагарна қулф хомӯшона
    // кор намекард.
    const { api, calls } = harness();
    await api.tasks.transition(ID, { expected_version: 1, to_status: "ready" }, 12);
    expect(last(calls).body).toMatchObject({ expected_version: 12, to_status: "ready" });
  });
});

describe("DELETE: `expected_version` дар БАДАН меравад, на дар query", () => {
  // `views_schedule.destroy` онро бо `parse_expected_version(request.data)`
  // мехонад. `?expected_version=…` 400 `expected_version_required` медод —
  // ва ҳеҷ тести пакет инро намедид, зеро роҳ дуруст менамуд.
  it("сатри ҷадвал, marra, вобастагӣ ва тақвим ҳамон қоидаро доранд", async () => {
    const { api, calls } = harness();

    await api.schedule.deleteEntry(ID, OTHER, 3);
    expect(last(calls)).toEqual({
      verb: "del",
      path: `/construction/projects/${ID}/schedule/entries/${OTHER}/`,
      body: { expected_version: 3 },
    });

    await api.milestones.remove(ID, OTHER, 4);
    expect(last(calls).body).toEqual({ expected_version: 4 });

    await api.dependencies.remove(ID, OTHER, 5);
    expect(last(calls).body).toEqual({ expected_version: 5 });

    await api.calendars.remove(ID, 6);
    expect(last(calls)).toEqual({
      verb: "del",
      path: `/construction/calendars/${ID}/`,
      body: { expected_version: 6 },
    });

    await api.calendars.removeNonWorkingDay(ID, OTHER, 7);
    expect(last(calls)).toEqual({
      verb: "del",
      path: `/construction/calendars/${ID}/non-working-days/${OTHER}/`,
      body: { expected_version: 7 },
    });

    for (const call of calls) {
      expect(call.path).not.toContain("?");
      expect(call.body).toHaveProperty("expected_version");
    }
  });
});

describe("роҳҳои лоиҳа-scoped", () => {
  it("ҷадвал, marra, вобастагӣ ва baseline зери `projects/{id}/` мераванд", async () => {
    const { api, calls } = harness();
    await api.schedule.criticalPath(ID);
    expect(last(calls).path).toBe(`/construction/projects/${ID}/schedule/critical-path/`);

    await api.schedule.changeStatus(ID, { expected_version: 1, to_status: "active" }, 1);
    expect(last(calls).path).toBe(`/construction/projects/${ID}/schedule/change-status/`);

    await api.milestones.changeStatus(ID, OTHER, { expected_version: 1, to_status: "achieved" }, 1);
    expect(last(calls).path).toBe(
      `/construction/projects/${ID}/milestones/${OTHER}/change-status/`
    );

    await api.baselines.compare(ID, OTHER);
    expect(last(calls)).toMatchObject({
      verb: "post",
      path: `/construction/projects/${ID}/baselines/${OTHER}/compare/`,
    });

    await api.wbs.reorder(ID, { ordered_ids: [OTHER] });
    expect(last(calls).path).toBe(`/construction/projects/${ID}/wbs/reorder/`);

    await api.analytics.projectProgress(ID, { as_of: "2026-08-03" });
    expect(last(calls)).toMatchObject({
      verb: "get",
      path: `/construction/projects/${ID}/progress/`,
      params: { as_of: "2026-08-03" },
    });
  });
});

describe("сегментҳои махсус, ки осон нодуруст навишта мешаванд", () => {
  it("WBS ва нуқс `status/` доранд, marra бошад `change-status/`", async () => {
    const { api, calls } = harness();
    await api.wbs.changeStatus(ID, { expected_version: 1, to_status: "active" }, 1);
    expect(last(calls).path).toBe(`/construction/wbs/${ID}/status/`);

    await api.defects.changeStatus(ID, { expected_version: 1, to_status: "in_progress" }, 1);
    expect(last(calls).path).toBe(`/construction/defects/${ID}/status/`);
  });

  it("нуқс аз рӯи рамз сегменти `by-code/` дорад", async () => {
    const { api, calls } = harness();
    await api.defects.getByCode("D-2026-0042");
    expect(last(calls).path).toBe("/construction/defects/by-code/D-2026-0042/");
  });

  it("боркашии далели санҷиш ва сертификат `POST` аст", async () => {
    const { api, calls } = harness();
    await api.inspections.evidenceDownloadUrl(ID, OTHER);
    expect(last(calls)).toMatchObject({
      verb: "post",
      path: `/construction/inspections/${ID}/evidence/${OTHER}/download-url/`,
    });

    await api.certificates.downloadUrl(ID);
    expect(last(calls).verb).toBe("post");
  });

  it("боркашии далели нуқс ва замимаи вазифа `GET` аст", async () => {
    const { api, calls } = harness();
    await api.defects.evidenceDownloadUrl(ID, OTHER);
    expect(last(calls)).toMatchObject({
      verb: "get",
      path: `/construction/defects/${ID}/evidence/${OTHER}/download/`,
    });

    await api.tasks.attachmentDownloadUrl(ID, OTHER);
    expect(last(calls)).toMatchObject({
      verb: "get",
      path: `/construction/tasks/${ID}/attachments/${OTHER}/download/`,
    });
  });

  it("URL-и замимаи ҳисоботи рӯзона `POST` бо ID дар БАДАН аст", async () => {
    // View `request.data.attachment`-ро мехонад — ID дар роҳ НЕСТ.
    const { api, calls } = harness();
    await api.dailyReports.attachmentDownloadUrl(ID, OTHER);
    expect(last(calls)).toEqual({
      verb: "post",
      path: `/construction/daily-reports/${ID}/attachments-download-url/`,
      body: { attachment: OTHER },
    });
  });
});

describe("филтрҳо ҳамеша бо spread дода мешаванд", () => {
  it("`list` параметрҳоро ҳамчун объекти оддӣ мефиристад", async () => {
    const { api, calls } = harness();
    await api.tasks.list({ project: ID, status: "in_progress", page: 2 });
    expect(last(calls)).toMatchObject({
      verb: "getList",
      path: "/construction/tasks/",
      params: { project: ID, status: "in_progress", page: 2 },
    });

    await api.defects.list({ severity_in: "high,critical", overdue: true });
    expect(last(calls).params).toEqual({ severity_in: "high,critical", overdue: true });
  });

  it("`listForProject` фарқи «танҳо решаҳо»-ро нигоҳ медорад", async () => {
    // `parent: "null"` САТР аст — view маҳз ҳамин сатрро месанҷад.
    const { api, calls } = harness();
    await api.wbs.listForProject(ID, { parent: "null" });
    expect(last(calls).params).toEqual({ parent: "null" });
  });
});

describe("analytics: dashboard ва timeline-и ЯГОНА", () => {
  it("ҳашт роҳи analytics сегменти собити худро доранд", async () => {
    const { api, calls } = harness();
    await api.analytics.summary({ project: ID });
    await api.analytics.progress();
    await api.analytics.schedule();
    await api.analytics.tasks();
    await api.analytics.dailyReports();
    await api.analytics.inspections();
    await api.analytics.defects();
    await api.analytics.documents();

    expect(calls.map((call) => call.path)).toEqual([
      "/construction/analytics/summary/",
      "/construction/analytics/progress/",
      "/construction/analytics/schedule/",
      "/construction/analytics/tasks/",
      "/construction/analytics/daily-reports/",
      "/construction/analytics/inspections/",
      "/construction/analytics/defects/",
      "/construction/analytics/documents/",
    ]);
    // Ҳамааш `GET`-и ғайрисаҳифабандӣ: ҷавоб як объекти ҷамъбаст аст.
    expect(new Set(calls.map((call) => call.verb))).toEqual(new Set(["get"]));
    expect(calls[0]?.params).toEqual({ project: ID });
  });

  it("timeline-и ЯГОНА саҳифабандишуда аст ва филтрҳоро мебарад", async () => {
    const { api, calls } = harness();
    await api.analytics.events({ entity_type: "construction_task", entity_id: ID, page: 3 });
    expect(last(calls)).toEqual({
      verb: "getList",
      path: "/construction/timeline/",
      params: { entity_type: "construction_task", entity_id: ID, page: 3 },
    });
  });
});

describe("timeline: сарчашма -> роҳи ҳамон домен", () => {
  it("ҳар сарчашма ба `history/`-и домени худ меравад", async () => {
    const { api, calls } = harness();
    await api.analytics.timeline("defect", ID);
    expect(last(calls).path).toBe(`/construction/defects/${ID}/history/`);

    await api.analytics.timeline("daily_report", ID);
    expect(last(calls).path).toBe(`/construction/daily-reports/${ID}/history/`);

    await api.analytics.timeline("inspection", ID);
    expect(last(calls).path).toBe(`/construction/inspections/${ID}/history/`);

    await api.analytics.timeline("document", ID);
    expect(last(calls).path).toBe(`/construction/documents/${ID}/history/`);
  });

  it("таърихи ВАЗИФА саҳифабандишуда аст ва роҳи ҷудогона дорад", async () => {
    const { api, calls } = harness();
    await api.analytics.pagedTimeline("task", ID, { page: 2 });
    expect(last(calls)).toMatchObject({
      verb: "getList",
      path: `/construction/tasks/${ID}/history/`,
      params: { page: 2 },
    });
  });
});
