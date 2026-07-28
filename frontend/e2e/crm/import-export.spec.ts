// Сенария 21 — воридоти тамос ва lead.
// Илова — содирот ва боргирии файли натиҷа.
//
// ЧАРО ВОРИДОТ ДУ ҚАДАМ ДОРАД. `POST /crm/imports/` танҳо файлро месанҷад ва
// PREVIEW медиҳад; ҳеҷ сатр то `confirm` сохта намешавад. Ин қасдан аст:
// воридоти оммавӣ бе дидани натиҷа роҳи осони ифлос кардани пойгоҳи муштариён
// мебуд. Тест маҳз ҳамин ду қадамро ҷудо месанҷад.
//
// `confirm` ва `export` танҳо вазифаи Celery-ро ба навбат мегузоранд, бинобар
// ин натиҷа бо poll-и ҲОЛАТИ ВОҚЕӢ интизор мешавад — ҳеҷ `waitForTimeout`-и
// тахминӣ.

import {
  CRM_ROUTES,
  TG_CRM,
  crmAction,
  crmDialogConfirm,
  crmField,
  crmMutation,
  e2eEmail,
  e2ePhone,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
} from "../support/crm";

/** CSV-и хурди детерминистӣ бо сарлавҳаҳои канонии `services_imports`. */
function contactsCsv(rows: readonly { last: string; phone: string; email: string }[]): string {
  const header = "first_name,last_name,primary_phone,email,city";
  const body = rows
    .map((row) => `E2E,${row.last},${row.phone},${row.email},Душанбе`)
    .join("\n");
  return `${header}\n${body}\n`;
}

function leadsCsv(rows: readonly { last: string; phone: string; title: string }[]): string {
  const header = "contact_first_name,contact_last_name,contact_phone,title,estimated_budget_min";
  const body = rows
    .map((row) => `E2E,${row.last},${row.phone},${row.title},150000`)
    .join("\n");
  return `${header}\n${body}\n`;
}

test.describe("crm import", () => {
  test("previews a contact file and only creates rows after an explicit confirm", async ({
    authedPage,
    crmApi,
  }) => {
    const rows = [
      { last: e2eSuffix("Ворид1"), phone: e2ePhone(), email: e2eEmail() },
      { last: e2eSuffix("Ворид2"), phone: e2ePhone(), email: e2eEmail() },
    ];
    const before = (await crmApi.contacts({ page_size: 1 })).count;

    await gotoCrm(authedPage, CRM_ROUTES.import);
    await crmField(authedPage, "import", "target").selectOption("contacts");

    const uploaded = await crmMutation(
      authedPage,
      async () => {
        await authedPage.locator('input[type="file"]').setInputFiles({
          name: "e2e-contacts.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(contactsCsv(rows), "utf8"),
        });
      },
      "/api/v1/crm/imports/"
    );
    expect(uploaded.status, uploaded.body).toBe(201);

    const job = JSON.parse(uploaded.body) as { id: string; total_rows: number; status: string };
    expect(job.total_rows).toBe(rows.length);

    // Пешнамоиш САТРҲОи воқеиро нишон медиҳад — вагарна корбар кӯр-кӯрона
    // тасдиқ мекард.
    for (const row of rows) {
      await expect(authedPage.getByText(row.last).first()).toBeVisible();
    }
    // ҲЕҶ сатр то тасдиқ сохта нашуд.
    expect((await crmApi.contacts({ page_size: 1 })).count).toBe(before);

    const confirmed = await crmMutation(
      authedPage,
      () => crmAction(authedPage, "confirm-import").click(),
      `/api/v1/crm/imports/${job.id}/confirm/`
    );
    expect(confirmed.status, confirmed.body).toBe(200);

    // Worker кор мекунад — натиҷа бо poll-и ҲОЛАТ интизор мешавад.
    const finished = await crmApi.waitForImport(job.id);
    expect(["completed", "completed_with_errors"]).toContain(finished.status);
    expect(finished.created_rows).toBe(rows.length);

    // Ва контактҳо воқеан пайдо шуданд.
    for (const row of rows) {
      const found = await crmApi.contacts({ search: row.last, page_size: 5 });
      expect(found.count, `контакти «${row.last}» бояд сохта шавад`).toBeGreaterThan(0);
      for (const created of found.results) crmApi.trackContact(created.id);
    }
  });

  test("imports leads and reports invalid rows instead of failing silently", async ({
    authedPage,
    crmApi,
  }) => {
    const valid = { last: e2eSuffix("Лид"), phone: e2ePhone(), title: e2eSuffix("Дархост") };
    // Сатри дуюм БЕ телефон ва БЕ почта — шиносаи ҳатмӣ надорад.
    const csv = `${leadsCsv([valid])}E2E,${e2eSuffix("Бад")},,${e2eSuffix("Бе шиноса")},150000\n`;

    await gotoCrm(authedPage, CRM_ROUTES.import);
    await crmField(authedPage, "import", "target").selectOption("leads");

    const uploaded = await crmMutation(
      authedPage,
      async () => {
        await authedPage.locator('input[type="file"]').setInputFiles({
          name: "e2e-leads.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(csv, "utf8"),
        });
      },
      "/api/v1/crm/imports/"
    );
    expect(uploaded.status, uploaded.body).toBe(201);
    const job = JSON.parse(uploaded.body) as { id: string; invalid_rows: number };

    // Сатри нодуруст бояд ШУМОРИДА ва НИШОН дода шавад.
    const previewed = await crmApi.importJob(job.id);
    expect(previewed.invalid_rows).toBeGreaterThan(0);
    await expect(authedPage.getByText(String(previewed.invalid_rows)).first()).toBeVisible();

    const confirmed = await crmMutation(
      authedPage,
      () => crmAction(authedPage, "confirm-import").click(),
      `/api/v1/crm/imports/${job.id}/confirm/`
    );
    expect(confirmed.status, confirmed.body).toBe(200);

    const finished = await crmApi.waitForImport(job.id);
    expect(["completed", "completed_with_errors"]).toContain(finished.status);
    expect(finished.created_rows).toBeGreaterThan(0);

    const created = await crmApi.leads({ search: valid.title, page_size: 5 });
    expect(created.count).toBeGreaterThan(0);
    for (const row of created.results) crmApi.trackLead(row.id);
  });

  test("rejects a file whose headers do not match the target", async ({ authedPage }) => {
    await gotoCrm(authedPage, CRM_ROUTES.import);
    await crmField(authedPage, "import", "target").selectOption("contacts");

    const uploaded = await crmMutation(
      authedPage,
      async () => {
        await authedPage.locator('input[type="file"]').setInputFiles({
          name: "e2e-broken.csv",
          mimeType: "text/csv",
          buffer: Buffer.from("сутуни_бегона,сутуни_дигар\n1,2\n", "utf8"),
        });
      },
      "/api/v1/crm/imports/"
    );
    expect(uploaded.status).toBeGreaterThanOrEqual(400);

    // Паём бояд бигӯяд, ки маҳз ЧӢ кор кардан лозим аст.
    await expect(authedPage.getByRole("alert").first()).toBeVisible();
  });
});

test.describe("crm export", () => {
  test("creates a contact export and offers a download link when it is ready", async ({
    authedPage,
    crmApi,
  }) => {
    await gotoCrm(authedPage, CRM_ROUTES.exports);
    await expectNoErrorState(authedPage);

    await crmAction(authedPage, "create-export").click();
    await expect(authedPage.getByRole("dialog")).toBeVisible();
    await crmField(authedPage, "export", "target").selectOption("contacts");
    await crmField(authedPage, "export", "format").selectOption("csv");

    const created = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      "/api/v1/crm/exports/"
    );
    expect(created.status, created.body).toBe(201);
    const job = JSON.parse(created.body) as { id: string };

    // Worker файлро месозад — poll-и ҲОЛАТ, на интизории тахминӣ.
    const finished = await crmApi.waitForExport(job.id);
    expect(finished.status, "содирот бояд бо муваффақият анҷом ёбад").toBe("completed");
    expect(finished.result_filename).not.toBeNull();

    // Истиноди боргирӣ маҳз аз `download-url` меояд ва КӮТОҲУМР аст.
    await authedPage.reload();
    const link = await crmMutation(
      authedPage,
      () => crmAction(authedPage, "download-export").click(),
      `/api/v1/crm/exports/${job.id}/download-url/`
    );
    expect(link.status, link.body).toBe(200);
    const payload = JSON.parse(link.body) as { url: string; expires_in: number };
    expect(payload.url).not.toBe("");
    expect(payload.expires_in).toBeGreaterThan(0);
    // Худи URL-и имзошуда ҳеҷ гоҳ дар саҳифа ҳамчун матн намоён набояд бошад.
    await expect(authedPage.getByText(payload.url)).toHaveCount(0);
  });

  test("keeps the export section usable when there is nothing to show", async ({
    authedPage,
  }) => {
    await gotoCrm(authedPage, `${CRM_ROUTES.exports}?target=reservations&status=cancelled`);
    // Холӣ будан бояд ҲОЛАТИ ОШКОРО бошад, на ҷадвали холии хомӯш.
    const empty = authedPage.getByText(TG_CRM.noResults).or(authedPage.getByText(TG_CRM.emptyTitle));
    await expect(empty.first()).toBeVisible();
    await expectNoErrorState(authedPage);
  });
});
