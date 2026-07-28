// Илова ба 22 сенария — боркунӣ ва боргирии замима.
//
// Ҷараёни ВОҚЕИИ presigned (ҳеҷ mock):
//   1. `POST /crm/attachments/request-upload/` -> сатр + маълумоти боркунӣ;
//   2. `PUT` бевосита ба MinIO бо URL-и имзошуда (браузер онро худаш мекунад);
//   3. `POST /crm/attachments/{id}/complete/` -> файл «тайёр» мешавад;
//   4. `POST /crm/attachments/{id}/download-url/` -> истиноди КӮТОҲУМР.
//
// ШАРТИ АМНИЯТӢ, ки маҳз ин ҷо санҷида мешавад: URL-и имзошуда ҳеҷ гоҳ ҳамчун
// МАТНИ намоён дар саҳифа набояд бошад — вагарна он бо скриншот, лог ё нусхаи
// саҳифа берун мебарояд.

import {
  CRM_ROUTES,
  TG_CRM,
  crmMutation,
  e2eSuffix,
  expect,
  gotoCrm,
  test,
} from "../support/crm";

const FILE_BODY = "BuildHub E2E attachment — маълумоти намоишӣ, ҳеҷ чизи ҳақиқӣ.";

test.describe("crm attachments", () => {
  test("uploads a file through the presigned flow and offers a short-lived download", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Замима") });
    const filename = `${e2eSuffix("e2e")}.txt`;

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/${contact.id}`);
    await expect(authedPage.getByText(TG_CRM.filesTitle).first()).toBeVisible();

    // Худи `PUT` ба анбор — далели он, ки ҷараён воқеист, на сохта.
    const storagePut = authedPage.waitForRequest(
      (request) => request.method() === "PUT" && !request.url().includes("/api/v1/"),
      { timeout: 30_000 }
    );

    const requested = await crmMutation(
      authedPage,
      async () => {
        await authedPage.getByLabel(TG_CRM.chooseFile).setInputFiles({
          name: filename,
          mimeType: "text/plain",
          buffer: Buffer.from(FILE_BODY, "utf8"),
        });
      },
      "/api/v1/crm/attachments/request-upload/"
    );
    expect(requested.status, requested.body).toBe(201);
    const created = JSON.parse(requested.body) as {
      attachment: { id: string };
      upload: { method: string; url: string; expires_in: number };
    };
    expect(created.upload.method).toBe("PUT");
    expect(created.upload.expires_in).toBeGreaterThan(0);

    await storagePut;

    // Қадами `complete` ҳатмист: то он файл «нотамом» мемонад.
    await expect
      .poll(
        async () => {
          const row = await crmApi.raw(
            "GET",
            `/api/v1/crm/attachments/${created.attachment.id}/`
          );
          const status = row.json?.["file_status"];
          return typeof status === "string" ? status : "";
        },
        { message: "замима бояд ба ҳолати ниҳоӣ расад", timeout: 30_000 }
      )
      .not.toBe("pending");

    // Файл дар рӯйхат бо номи ХУДАШ пайдо мешавад.
    await expect(authedPage.getByText(filename).first()).toBeVisible();

    // --- боргирӣ ---
    const download = await crmMutation(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.fileDownload }).first().click(),
      `/api/v1/crm/attachments/${created.attachment.id}/download-url/`
    );
    expect(download.status, download.body).toBe(200);
    const link = JSON.parse(download.body) as { url: string; expires_in: number };
    expect(link.url).not.toBe("");
    expect(link.expires_in).toBeGreaterThan(0);

    // URL-и имзошуда набояд ҳамчун матни намоён дар саҳифа бошад.
    await expect(authedPage.getByText(link.url)).toHaveCount(0);
  });

  test("refuses a file type the server does not allow", async ({ authedPage, crmApi }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Навъи бад") });

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/${contact.id}`);

    let requests = 0;
    authedPage.on("request", (request) => {
      if (request.url().includes("/attachments/request-upload/")) requests += 1;
    });

    await authedPage.getByLabel(TG_CRM.chooseFile).setInputFiles({
      name: "e2e-payload.exe",
      mimeType: "application/x-msdownload",
      buffer: Buffer.from("MZ", "utf8"),
    });

    // Ҳудуди навъҳо аз сервер меояд ва дар `accept` инъикос мешавад; агар
    // саҳифа ба ҳар ҳол дархост фиристад, сервер онро рад мекунад. Ҳарду роҳ
    // қобили қабул аст — ғайриқобили қабул ҳолати ХОМӮШ аст.
    await expect(authedPage.getByRole("alert").first()).toBeVisible();
    if (requests > 0) {
      await expect(authedPage.getByText("e2e-payload.exe")).toHaveCount(0);
    }
  });
});
