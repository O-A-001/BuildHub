// §29 — ихтилофи версия (409 `stale_version`) зери фишори CPU.
//
// ЧӢ РӮЙ МЕДИҲАД. Як актор сатрро бо `row_version = N` мебинад. Дар ҳамин фосила
// актори ДИГАР (дархости мустақими API) версияро ба N+1 мебарорад. Пешниҳоди
// кӯҳна бо N бояд:
//   * 409 `stale_version` гирад;
//   * ҲЕҶ ЧИЗРО нанависад (муҳимтарин шарт — версия дар backend бетағйир монад).
//
// Тег `@slow-ci` дар НОМИ тест: `E2E_CPU_THROTTLE` тиреза дар байни хондани
// версия ва навиштани онро васеъ мекунад ва маҳз ҳамин race-ро дар runner-и
// суст ошкор мекунад.

import { constructionErrorCodeOf, expect, test } from "../../support/construction";

test.describe("construction optimistic locking", () => {
  test("rejects a stale write with 409 and writes nothing @slow-ci", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const userId = await constructionApi.firstMemberUserId();

    // Актори аввал версияи N-ро мебинад.
    const task = await constructionApi.createTask(projectId);
    const staleVersion = task.row_version;

    // «Актори дигар» версияро ба N+1 мебарорад.
    const bumped = await constructionApi.assignTask(task, userId);
    expect(bumped.row_version).toBeGreaterThan(staleVersion);

    // Пешниҳоди кӯҳна бо версияи N — бояд 409 `stale_version` гирад.
    const stale = await constructionApi.tryTransitionTask(
      { ...task, row_version: staleVersion },
      "planned",
      "e2e: пешниҳоди кӯҳна"
    );
    expect(stale.status).toBe(409);
    expect(constructionErrorCodeOf(stale.text), stale.text).toBe("stale_version");

    // Версия дар backend ҳамон N+1 монд — пешниҳоди кӯҳна ҳеҷ чиз нанавишт.
    const stored = await constructionApi.task(task.id);
    expect(stored.row_version).toBe(bumped.row_version);
    expect(stored.status).toBe("draft");
  });
});
