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
  tg,
} from "../../support/crm";

/**
 * Файли санҷишӣ — PDF-и ХУРДТАРИНи эътибордор.
 *
 * *** ЧАРО НЕ `.txt` ***
 * `services_attachments.ALLOWED_BY_ATTACHMENT_TYPE` барои навъҳои ҳуҷҷат маҷмӯи
 * «расм + PDF/office»-ро иҷозат медиҳад ва `text/plain` дар ҳеҷ як маҷмӯа нест
 * — сервер онро бо 415 `file_type_not_allowed` рад мекунад. Ин ҚОИДАИ ДОМЕН
 * аст, на нозукии тест: замимаи CRM ҳуҷҷати муштарӣ аст. Бинобар ин фикстура
 * ҳамон навъеро мегирад, ки навъи ПЕШФАРЗи саҳифаи файлҳои контакт
 * (`customer_document`) қабул мекунад.
 */
const FILE_NAME_EXTENSION = ".pdf";
const FILE_CONTENT_TYPE = "application/pdf";
const FILE_BODY = [
  "%PDF-1.4",
  "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
  "2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj",
  "trailer<</Root 1 0 R>>",
  "%%EOF",
].join("\n");

/**
 * Замимаҳои контакт — вкладкаи ҶУДОГОНА, на саҳифаи тафсилот.
 *
 * Саҳифаи тафсилот `CrmAttachmentPanel`-ро УМУМАН mount намекунад (ниг.
 * `contacts/[contactId]/files/page.tsx`), бинобар ин на боркунанда ва на
 * рӯйхати файлҳо он ҷо нестанд. Spec-и қаблӣ ба решаи тафсилот мерафт ва
 * `getByLabel("Файлро интихоб кунед")`-ро дар саҳифае мепурсид, ки ҳеҷ гоҳ
 * файл надорад.
 */
function contactFilesRoute(contactId: string): string {
  return `${CRM_ROUTES.contacts}/${contactId}/files`;
}

test.describe("crm attachments", () => {
  // @slow-ci: анҷоми боркунии замима — PUT-и presigned + тасдиқи ҳолат.
  test("uploads a file through the presigned flow and offers a short-lived download @slow-ci", async ({
    authedPage,
    crmApi,
  }) => {
    const contact = await crmApi.createContact({ last_name: e2eSuffix("Замима") });
    const filename = `${e2eSuffix("e2e")}${FILE_NAME_EXTENSION}`;

    await gotoCrm(authedPage, contactFilesRoute(contact.id));
    await expect(authedPage.getByText(TG_CRM.filesTitle).first()).toBeVisible();

    // Худи `PUT` ба анбор — далели он, ки ҷараён воқеист, на сохта.
    const storagePut = authedPage.waitForRequest(
      (request) => request.method() === "PUT" && !request.url().includes("/api/v1/"),
      { timeout: 30_000 }
    );

    // Интихоби файл ҳанӯз боркунӣ НЕСТ: `CrmFileUploader` файлро нигоҳ медорад
    // ва танҳо баъди пахши «Боркунӣ» presign мепурсад. Ин қасдан аст — корбар
    // пеш аз фиристодан навъи замима ва аломати «махфӣ»-ро интихоб мекунад.
    await authedPage.getByLabel(TG_CRM.chooseFile).setInputFiles({
      name: filename,
      mimeType: FILE_CONTENT_TYPE,
      buffer: Buffer.from(FILE_BODY, "utf8"),
    });

    const requested = await crmMutation(
      authedPage,
      () => authedPage.getByRole("button", { name: tg("crm.common.upload"), exact: true }).click(),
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

    await gotoCrm(authedPage, contactFilesRoute(contact.id));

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
