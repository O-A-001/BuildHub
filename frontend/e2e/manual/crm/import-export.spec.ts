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

import type { Page } from "@playwright/test";
import {
  CRM_ROUTES,
  crmAction,
  crmDialogConfirm,
  crmEmptyState,
  crmField,
  crmMutation,
  e2eEmail,
  e2ePhone,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
  tg,
} from "../../support/crm";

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

/**
 * Қадами 1-и устоди воридот: навъ, файл ва фиристодан.
 *
 * *** ЧАРО ФУНКСИЯИ ЯГОНА ***
 * Се қадам ҳатман ПАЙДАРПАЙ иҷро мешаванд ва тартибро иваз кардан мумкин нест:
 * навъи воридот РАДИОГУРӮҲ аст (`crm-import-target-<код>`), на `<select>`, ва
 * дархост на аз рӯи `change`-и файл, балки аз рӯи ФИРИСТОДАНИ форма меравад
 * (`CrmImportWizard.onSubmit`). Ҳар се spec-и воридот ҳамин занҷирро такрор
 * мекарданд — ин ҷо он як бор навишта шудааст.
 */
async function uploadImport(
  page: Page,
  target: "contacts" | "leads",
  file: { name: string; body: string }
): Promise<{ status: number; body: string }> {
  await page.getByTestId(`crm-import-target-${target}`).check();
  await page.getByTestId("crm-import-file").setInputFiles({
    name: file.name,
    mimeType: "text/csv",
    buffer: Buffer.from(file.body, "utf8"),
  });
  return crmMutation(
    page,
    () => crmAction(page, "upload-import").click(),
    "/api/v1/crm/imports/"
  );
}

/**
 * Қадами 3-и устод: тасдиқ.
 *
 * *** ЧАРО ДУ ПАХШ ***
 * `crm-action-confirm-import` дархост НАМЕФИРИСТАД — он диалоги тасдиқро
 * мекушояд, ва маҳз тугмаи ҳамон диалог воридотро оғоз мекунад. Ин қасдан аст:
 * воридоти оммавӣ амали бебозгашт аст ва набояд аз як пахши тасодуфӣ шурӯъ
 * шавад. Spec-и қаблӣ ҳамон як пахшро интизори дархост буд ва бо timeout
 * меафтод, гарчанде интерфейс комилан дуруст кор мекард.
 */
async function confirmImport(page: Page, jobId: string): Promise<{ status: number; body: string }> {
  await crmAction(page, "confirm-import").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  return crmMutation(
    page,
    () => crmDialogConfirm(page).click(),
    `/api/v1/crm/imports/${jobId}/confirm/`
  );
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
    const uploaded = await uploadImport(authedPage, "contacts", {
      name: "e2e-contacts.csv",
      body: contactsCsv(rows),
    });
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

    const confirmed = await confirmImport(authedPage, job.id);
    expect(confirmed.status, confirmed.body).toBe(200);

    // Worker кор мекунад — натиҷа бо poll-и ҲОЛАТ интизор мешавад.
    const finished = await crmApi.waitForImport(job.id);
    expect(["completed", "completed_with_errors"]).toContain(finished.status);
    // `created` — маҳз ҳамон майдонест, ки `CRMImportJobSerializer` медиҳад
    // (`created_rows` дар API умуман вуҷуд надорад).
    expect(finished.created).toBe(rows.length);

    // Ва контактҳо воқеан пайдо шуданд.
    for (const row of rows) {
      const found = await crmApi.contacts({ search: row.last, page_size: 5 });
      expect(found.count, `контакти «${row.last}» бояд сохта шавад`).toBeGreaterThan(0);
      for (const created of found.results) crmApi.trackContact(created.id);
    }
  });

  // @slow-ci: пешрафти import (poll-и job-и Celery) дар runner-и суст.
  test("imports leads and reports invalid rows instead of failing silently @slow-ci", async ({
    authedPage,
    crmApi,
  }) => {
    const valid = { last: e2eSuffix("Лид"), phone: e2ePhone(), title: e2eSuffix("Дархост") };
    // Сатри дуюм БЕ телефон ва БЕ почта — шиносаи ҳатмӣ надорад.
    const csv = `${leadsCsv([valid])}E2E,${e2eSuffix("Бад")},,${e2eSuffix("Бе шиноса")},150000\n`;

    await gotoCrm(authedPage, CRM_ROUTES.import);
    const uploaded = await uploadImport(authedPage, "leads", {
      name: "e2e-leads.csv",
      body: csv,
    });
    expect(uploaded.status, uploaded.body).toBe(201);
    const job = JSON.parse(uploaded.body) as { id: string };

    // Ҳарду сатр дар пешнамоиш ҳастанд — устод ҳеҷ чизро пеш аз тасдиқ
    // намепартояд ва корбар маҳз он чизеро мебинад, ки ба сервер рафт.
    await expect(authedPage.getByText(valid.last).first()).toBeVisible();

    const confirmed = await confirmImport(authedPage, job.id);
    expect(confirmed.status, confirmed.body).toBe(200);

    // *** ЧАРО САТРИ НОДУРУСТ МАҲЗ ДАР НАТИҶА ШУМОРИДА МЕШАВАД ***
    // `CRMImportJobSerializer` ҳеҷ `invalid_rows` надорад ва пешнамоиш сатрҳоро
    // валидатсия НАМЕКУНАД: он танҳо файлро мехонад ва харитаи сутунҳоро
    // пешниҳод мекунад. Дурустии сатр танҳо ҳангоми коркард маълум мешавад ва
    // дар `failed` ҷамъ мегардад. Spec-и қаблӣ майдони НАБУДАРО мепурсид ва бо
    // «received value must be a number» меафтод.
    const finished = await crmApi.waitForImport(job.id);
    expect(["completed", "completed_with_errors"]).toContain(finished.status);
    expect(finished.created, "сатри дуруст бояд сохта шавад").toBeGreaterThan(0);
    expect(finished.failed, "сатри бе шиноса бояд ҳамчун нокомӣ шумурда шавад").toBeGreaterThan(0);

    // Ва саҳифа ҳисобкунаки нокомиро ОШКОРО нишон медиҳад — воридот ҳеҷ гоҳ
    // «хомӯшона» ба анҷом намерасад.
    // `exact` ҳатмист: дар филтри таърихи воридот `<option>`-и «Ноком шуд» низ
    // ҳамин калимаро дар бар мегирад ва локатори фарох ба strict mode violation
    // мезад.
    await expect(
      authedPage.getByText(tg("crm.imports.failedRows"), { exact: true })
    ).toBeVisible();

    const created = await crmApi.leads({ search: valid.title, page_size: 5 });
    expect(created.count).toBeGreaterThan(0);
    for (const row of created.results) crmApi.trackLead(row.id);
  });

  test("blocks a file whose headers do not match the target", async ({ authedPage }) => {
    await gotoCrm(authedPage, CRM_ROUTES.import);
    const uploaded = await uploadImport(authedPage, "contacts", {
      name: "e2e-broken.csv",
      body: "сутуни_бегона,сутуни_дигар\n1,2\n",
    });

    // *** ЧАРО БОРКУНӢ 201 МЕДИҲАД, НА 4xx ***
    // Қадами 1 файлро ТАНҲО МЕХОНАД: он сарлавҳаҳоро мебарорад ва пешнамоиш
    // месозад. Рад кардани файл маҳз дар ҳамин ҷо НОДУРУСТ мебуд — корбар
    // сутунҳоро ДАСТӢ ба майдонҳо мутобиқ карда метавонад ва номи сутун
    // метавонад дар ҳар забон бошад. Кафолати ВОҚЕИИ маҳсулот дигар аст: то он
    // даме ки ҳеҷ сутуни ШИНОСОӢ мутобиқ нашудааст, тасдиқ ҒАЙРИФАЪОЛ мемонад
    // ва саҳифа ошкоро мегӯяд, ки чӣ намерасад. Spec-и қаблӣ 4xx-и ҳеҷ гоҳ
    // набударо интизор буд.
    expect(uploaded.status, uploaded.body).toBe(201);

    const identityAlert = authedPage
      .getByRole("alert")
      .filter({ hasText: tg("crm.imports.identityRequired") });
    await expect(identityAlert).toBeVisible();
    await expect(crmAction(authedPage, "confirm-import")).toBeDisabled();
  });
});

test.describe("crm export", () => {
  test("creates a contact export and offers a download link when it is ready", async ({
    authedPage,
    crmApi,
  }) => {
    await gotoCrm(authedPage, CRM_ROUTES.exports);
    await expectNoErrorState(authedPage);

    // Формаи содирот ДАР ХУДИ САҲИФА аст (`CrmExportForm`), на дар диалог:
    // домен, формат ва филтрҳо ҳамзамон намоён мемонанд ва корбар пеш аз оғоз
    // ҳамаашро мебинад. Формат радиогурӯҳ аст, бинобар ин `check`, на
    // `selectOption`.
    await crmField(authedPage, "export", "target").selectOption("contacts");
    await authedPage.getByTestId("crm-export-format-csv").check();

    const created = await crmMutation(
      authedPage,
      () => crmAction(authedPage, "create-export").click(),
      "/api/v1/crm/exports/"
    );
    expect(created.status, created.body).toBe(201);
    const job = JSON.parse(created.body) as { id: string };

    // Worker файлро месозад — poll-и ҲОЛАТ, на интизории тахминӣ.
    const finished = await crmApi.waitForExport(job.id);
    expect(finished.status, "содирот бояд бо муваффақият анҷом ёбад").toBe("completed");
    expect(finished.result_filename).not.toBeNull();

    // Истиноди боргирӣ маҳз аз `download-url` меояд ва КӮТОҲУМР аст.
    //
    // *** ЧАРО ТУГМА БА САТРИ ХУД ЗАМИМА МЕШАВАД ***
    // Таърихи содирот ҳамаи job-ҳои тайёрро нишон медиҳад, ва ҳар яке тугмаи
    // «Боргирӣ»-и ХУДРО дорад — яъне `crm-action-download-export` дар саҳифа
    // ЯГОНА нест ва набояд бошад. Локатори «аз рӯи саҳифа» ба strict mode
    // violation мезад ва тест аз иҷроҳои ҚАБЛӢ вобаста мешуд. Ин ҷо тугмаи маҳз
    // ҳамон job гирифта мешавад: сатр аз рӯи номи файли натиҷа ёфта мешавад.
    await authedPage.reload();
    const filename = finished.result_filename ?? "";
    expect(filename, "job-и тайёр бояд номи файл дошта бошад").not.toBe("");
    const row = authedPage.getByRole("row").filter({ hasText: filename });
    await expect(row).toBeVisible();

    const link = await crmMutation(
      authedPage,
      () => row.getByTestId("crm-action-download-export").click(),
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
    // Холӣ будан бояд ҲОЛАТИ ОШКОРО бошад, на ҷадвали холии хомӯш. Санҷиш ба
    // аломати `data-variant`-и `CrmEmptyState` баста аст: матни намоён
    // параметри домен аст (`crm.imports.export.empty`) ва ҳолати «филтр ҳеҷ чиз
    // нагузошт» маҳз бо ҳамин аломат ошкор мешавад.
    const empty = crmEmptyState(authedPage, "noResults");
    await expect(empty.first()).toBeVisible();
    await expect(empty.first()).not.toBeEmpty();
    await expectNoErrorState(authedPage);
  });
});
