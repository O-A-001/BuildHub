// §29 — вобастагӣ: сохтани камон дар граф ва РАДДИ давра.
//
// `expected_version` версияи ГРАФ (сатри ҷадвал) аст, на худи вобастагӣ —
// бинобар ин версия аз `schedule` гирифта мешавад. Давра бояд аз тарафи backend
// бо коди `dependency_cycle_detected` рад шавад, на дар frontend.

import { constructionErrorCodeOf, expect, test } from "../../support/construction";

test.describe("construction dependencies", () => {
  test("creates a finish-to-start arc between two work packages", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const phase = await constructionApi.createWbsRoot(projectId);
    const first = await constructionApi.createWorkPackage(projectId, phase.id);
    const second = await constructionApi.createWorkPackage(projectId, phase.id);
    const schedule = await constructionApi.ensureSchedule(projectId);
    await constructionApi.createScheduleEntry(projectId, first.id);
    await constructionApi.createScheduleEntry(projectId, second.id);

    const dependency = await constructionApi.createDependency(
      projectId,
      first.id,
      second.id,
      schedule.row_version
    );
    expect(dependency.predecessor).toBe(first.id);
    expect(dependency.successor).toBe(second.id);
  });

  test("rejects a dependency that would create a cycle", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const phase = await constructionApi.createWbsRoot(projectId);
    const first = await constructionApi.createWorkPackage(projectId, phase.id);
    const second = await constructionApi.createWorkPackage(projectId, phase.id);
    let schedule = await constructionApi.ensureSchedule(projectId);
    await constructionApi.createScheduleEntry(projectId, first.id);
    await constructionApi.createScheduleEntry(projectId, second.id);

    await constructionApi.createDependency(projectId, first.id, second.id, schedule.row_version);

    // Граф баъди илова версияи нав дорад — онро аз нав мегирем.
    schedule = await constructionApi.ensureSchedule(projectId);
    // Камони баръакс (second -> first) давра месозад.
    const cycle = await constructionApi.tryCreateDependency(
      projectId,
      second.id,
      first.id,
      schedule.row_version
    );
    expect(cycle.status).toBeGreaterThanOrEqual(400);
    expect(constructionErrorCodeOf(cycle.text), cycle.text).toBe("dependency_cycle_detected");
  });
});
