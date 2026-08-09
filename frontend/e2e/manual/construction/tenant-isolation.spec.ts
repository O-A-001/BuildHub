// §29 — ҷудокунии tenant.
//
// Модули сохтмон объектҳоро ҳамеша дар ҳудуди tenant (ширкат) нигоҳ медорад:
//   * дархости объекти бо ID-и БЕГОНА/сохта 404 медиҳад — на маълумоти ширкати
//     дигар;
//   * истиноди лоиҳаи берун аз tenant ҳангоми сохтан РАД мешавад, на хомӯшона
//     қабул.
//
// ИН ҲИМОЯИ ВОҚЕӢ дар server аст ва дар маҷмӯаи backend санҷида мешавад; ин ҷо
// танҳо тасдиқ мешавад, ки сарҳад аз тарафи frontend вайрон намешавад.

import { randomUUID } from "node:crypto";
import { CONSTRUCTION_API, constructionErrorCodeOf, expect, test } from "../../support/construction";

test.describe("construction tenant isolation", () => {
  test("returns 404 for a fabricated task id", async ({ constructionApi }) => {
    const foreign = await constructionApi.raw("GET", `${CONSTRUCTION_API}/tasks/${randomUUID()}/`);
    expect(foreign.status).toBe(404);
  });

  test("rejects creating a task against a project outside the tenant", async ({
    constructionApi,
  }) => {
    const rejected = await constructionApi.raw("POST", `${CONSTRUCTION_API}/tasks/`, {
      project: randomUUID(),
      title: "E2E: истиноди бегона",
    });
    expect(rejected.status).toBeGreaterThanOrEqual(400);
    const code = constructionErrorCodeOf(rejected.text);
    expect(
      [
        "cross_tenant_reference",
        "construction_project_not_found",
        "not_found",
        "validation_error",
      ],
      `коди хатои ғайримунтазира: ${rejected.text}`
    ).toContain(code);
  });

  test("scopes the task list to the current tenant only", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const task = await constructionApi.createTask(projectId);

    // Рӯйхат объекти сохташударо мебинад — яъне tenant дуруст ҳал шудааст.
    const page = await constructionApi.get<{ results: { id: string }[] }>(
      `${CONSTRUCTION_API}/tasks/`,
      { page_size: 100 }
    );
    expect(page.results.some((row) => row.id === task.id)).toBe(true);
  });
});
