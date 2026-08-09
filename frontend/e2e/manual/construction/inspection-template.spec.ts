// §29 — шаблони санҷиш: сохтан ва навсозӣ.
//
// Шаблон бо бандҳо сохта мешавад (шаблони холӣ маъно надорад). Навсозии
// сарлавҳа версияро бумп мекунад; агар `items` дода шавад, рӯйхат ПУРРА иваз
// мешавад.

import { CONSTRUCTION_API, expect, test } from "../../support/construction";

test.describe("construction inspection template", () => {
  test("creates a template with items and updates its name", async ({ constructionApi }) => {
    const template = await constructionApi.createInspectionTemplate();
    expect(template.items.length).toBe(2);
    expect(template.items.some((item) => item.is_critical)).toBe(true);

    const updated = await constructionApi.patch<{ name: string; row_version: number }>(
      `${CONSTRUCTION_API}/inspection-templates/${template.id}/`,
      constructionApi.withVersion({ name: "E2E шаблони навшуда" }, template.row_version)
    );
    expect(updated.name).toBe("E2E шаблони навшуда");
    expect(updated.row_version).toBeGreaterThan(template.row_version);
  });
});
