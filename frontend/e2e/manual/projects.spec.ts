// Рӯйхати лоиҳаҳо ва сохтани лоиҳаи нав аз рӯи UI.

import { test, expect } from "../support/fixtures";
import { uniqueSuffix } from "../support/backend";
import { TG } from "../support/text";
import { gotoProtected } from "../support/helpers";

const UUID_IN_PATH = /\/projects\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test.describe("projects", () => {
  test("renders the projects list with rows and pagination", async ({ authedPage, backend }) => {
    const expected = await backend.projects({ page_size: 25 });

    await gotoProtected(authedPage, "/projects");
    await expect(authedPage.getByRole("heading", { name: TG.navProjects })).toBeVisible();

    const rows = authedPage.locator("table tbody tr");
    await expect(rows).toHaveCount(Math.min(expected.count, 25));

    // Саҳифабандӣ: `nav` бо тугмаҳои «Қаблӣ»/«Баъдӣ» ва интихоби андозаи саҳифа.
    const pagination = authedPage.getByRole("navigation").filter({
      has: authedPage.getByRole("button", { name: TG.next }),
    });
    await expect(pagination.getByRole("button", { name: TG.previous })).toBeDisabled();
    await expect(pagination.getByText(new RegExp(`${TG.showing}:`))).toBeVisible();
  });

  test("creates a project and shows it in the list", async ({ authedPage, backend }) => {
    const code = uniqueSuffix("E2E");
    const name = `E2E Project ${code}`;

    await gotoProtected(authedPage, "/projects");
    await authedPage.getByRole("link", { name: TG.createProject }).click();
    await authedPage.waitForURL("**/projects/new");

    await authedPage.getByLabel(TG.fieldName).fill(name);
    await authedPage.getByLabel(TG.fieldCode).fill(code);
    await authedPage.getByRole("button", { name: TG.create }).click();

    // Баъди сохтан барнома ба саҳифаи тафсилот мегузарад.
    await authedPage.waitForURL(UUID_IN_PATH);
    const projectId = new URL(authedPage.url()).pathname.split("/").pop() ?? "";
    expect(projectId).not.toBe("");
    backend.trackProject(projectId);
    await expect(authedPage.getByRole("heading", { name, exact: false })).toBeVisible();

    // Ва дар рӯйхат бо ҷустуҷӯ пайдо мешавад.
    await gotoProtected(authedPage, "/projects");
    await authedPage.getByRole("textbox", { name: TG.search }).fill(code);
    await authedPage.getByRole("button", { name: TG.apply }).click();
    await expect(authedPage.getByRole("link", { name })).toBeVisible();
    await expect(authedPage.getByRole("cell", { name: code, exact: true })).toBeVisible();
  });
});
