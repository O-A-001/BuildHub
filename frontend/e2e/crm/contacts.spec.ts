// Сенария 3 — сохтани тамос.
// Сенария 4 — огоҳии тамоси такрорӣ.
// Сенария 5 — муттаҳидсозии тамосҳо.
//
// Ҳар сенария натиҷаро ДУ БОР тафтиш мекунад: дар саҳифа (он чизе, ки корбар
// мебинад) ва дар backend (он чизе, ки воқеан нигоҳ дошта шуд). Бе қадами дуюм
// саҳифа метавонист қимати хаёлӣ нишон диҳад ва тест инро намедид.

import {
  CRM_ROUTES,
  DEMO,
  TG_CRM,
  UUID_TAIL,
  crmAction,
  crmDialogConfirm,
  crmField,
  crmFiltersReady,
  crmFormReady,
  crmMutation,
  crmSaveAndOpen,
  crmApplyFilter,
  crmTable,
  e2eEmail,
  e2ePhone,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
} from "../support/crm";

const CONTACT_DETAIL = new RegExp(`${CRM_ROUTES.contacts}${UUID_TAIL.source}`);

test.describe("crm contacts", () => {
  test("creates a contact from the form and stores exactly what was typed", async ({
    authedPage,
    crmApi,
  }) => {
    const lastName = e2eSuffix("Саидов");
    const phone = e2ePhone();
    const email = e2eEmail();

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/new`);
    await crmFormReady(authedPage);

    await crmField(authedPage, "contact", "first_name").fill("Фирӯз");
    await crmField(authedPage, "contact", "last_name").fill(lastName);
    await crmField(authedPage, "contact", "primary_phone").fill(phone);
    await crmField(authedPage, "contact", "email").fill(email);

    // Ризоияти маълумоти шахсӣ — талаботи ҳуқуқӣ, на «хубии интерфейс».
    await crmField(authedPage, "contact", "personal_data_consent").check();

    const created = await crmSaveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      "/api/v1/crm/contacts/",
      CONTACT_DETAIL
    );
    crmApi.trackContact(created);

    // Саҳифаи тафсилот маҳз ҳамон контактро нишон медиҳад.
    await expect(authedPage.getByRole("heading", { level: 1 })).toContainText(lastName);
    await expect(authedPage.getByText(phone)).toBeVisible();
    await expect(authedPage.getByText(email)).toBeVisible();

    // Ва backend воқеан ҳамон қиматҳоро сабт кард.
    const stored = await crmApi.contact(created);
    expect(stored.last_name).toBe(lastName);
    expect(stored.first_name).toBe("Фирӯз");
    expect(stored.email).toBe(email.toLowerCase());
    expect(stored.display_name).toContain(lastName);
  });

  test("keeps an invalid form on the page and never sends a request", async ({
    authedPage,
    crmApi,
  }) => {
    const before = (await crmApi.contacts({ page_size: 1 })).count;
    let requests = 0;
    authedPage.on("request", (request) => {
      if (request.url().includes("/api/v1/crm/contacts/") && request.method() === "POST") {
        requests += 1;
      }
    });

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/new`);
    await crmFormReady(authedPage);

    // Контакти шахс бе ном ва бе насаб — қоидаи backend
    // (`ContactWriteSerializer.validate`), ки UI бояд пеш аз дархост бинад.
    await crmField(authedPage, "contact", "primary_phone").fill(e2ePhone());
    await authedPage.getByRole("button", { name: TG_CRM.save }).click();

    // Хатои inline маҳз дар назди майдон, на дар «чизе нашуд».
    await expect(authedPage.locator(".error").first()).toBeVisible();
    expect(new URL(authedPage.url()).pathname).toBe(`${CRM_ROUTES.contacts}/new`);
    expect(requests, "формаи нодуруст набояд ягон дархост фиристад").toBe(0);
    expect((await crmApi.contacts({ page_size: 1 })).count).toBe(before);
  });

  test("warns about a duplicate contact and names the existing record", async ({
    authedPage,
    crmApi,
  }) => {
    // Контакти «мавҷуда» — маҳз ҳамон телефон дубликатро ба вуҷуд меорад.
    const existing = await crmApi.createContact({ last_name: e2eSuffix("Дубликат") });

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/new`);
    await crmFormReady(authedPage);
    await crmField(authedPage, "contact", "first_name").fill("Дубли");
    await crmField(authedPage, "contact", "last_name").fill(e2eSuffix("Такрор"));
    await crmField(authedPage, "contact", "primary_phone").fill(existing.primary_phone);
    await crmField(authedPage, "contact", "personal_data_consent").check();

    const attempt = await crmMutation(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      "/api/v1/crm/contacts/"
    );
    expect(attempt.status, "дубликат бояд 409 диҳад, на 400").toBe(409);

    // Огоҳӣ бояд НОМИ контакти мавҷударо нишон диҳад — вагарна корбар
    // намедонад, ки бо кӣ бархӯрд кард.
    await expect(authedPage.getByText(TG_CRM.duplicateContact)).toBeVisible();
    await expect(authedPage.getByText(existing.display_name)).toBeVisible();
    expect(new URL(authedPage.url()).pathname).toBe(`${CRM_ROUTES.contacts}/new`);

    // Роҳи «ба ҳар ҳол созед» вуҷуд дорад ва он воқеан кор мекунад.
    await crmField(authedPage, "contact", "force").check();
    const forced = await crmSaveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG_CRM.save }).click(),
      "/api/v1/crm/contacts/",
      CONTACT_DETAIL
    );
    crmApi.trackContact(forced);
    expect(forced).not.toBe(existing.id);
    expect((await crmApi.contact(forced)).primary_phone).toBe(existing.primary_phone);
  });

  test("merges a duplicate into the target and archives the source", async ({
    authedPage,
    crmApi,
  }) => {
    const phone = e2ePhone();
    const target = await crmApi.createContact({
      last_name: e2eSuffix("Ҳадаф"),
      primary_phone: phone,
    });
    // Дубликати ВОҚЕӢ: ҳамон телефон, бо тасдиқи ошкорои `force`.
    const source = await crmApi.createContact({
      last_name: e2eSuffix("Манбаъ"),
      primary_phone: phone,
      force: true,
    });

    // Backend ҳарду сатрро ҳамчун дубликат мебинад — ин пешшарти сенария аст.
    const duplicates = await crmApi.duplicates(target.id);
    expect(duplicates.results.map((row) => row.id)).toContain(source.id);

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/${target.id}`);
    await expect(authedPage.getByRole("heading", { level: 1 })).toContainText(target.last_name);
    // Панели дубликатҳо контакти манбаъро бо номи он нишон медиҳад.
    await expect(authedPage.getByText(source.display_name).first()).toBeVisible();

    await crmAction(authedPage, "merge").click();
    const dialog = authedPage.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await crmField(authedPage, "merge", "source_id").selectOption(source.id);
    await crmField(authedPage, "merge", "reason").fill("e2e: муттаҳидсозии дубликат");

    const merged = await crmMutation(
      authedPage,
      () => crmDialogConfirm(authedPage).click(),
      `/api/v1/crm/contacts/${target.id}/merge/`
    );
    expect(merged.status, merged.body).toBe(200);

    // Ҳадаф зинда мемонад, манбаъ ба бойгонӣ меравад — ҲЕҶ ГОҲ ҳазф намешавад,
    // зеро ба он таърих ва журнали аудит истинод мекунанд.
    const storedTarget = await crmApi.contact(target.id);
    const storedSource = await crmApi.contact(source.id);
    expect(storedTarget.archived_at).toBeNull();
    expect(storedSource.archived_at).not.toBeNull();
    expect(storedTarget.row_version).toBeGreaterThan(target.row_version);
  });

  test("filters the contact list through the URL and survives a reload", async ({
    authedPage,
    crmApi,
  }) => {
    const demoContact = await crmApi.contactByMarker(DEMO.contact);

    await gotoCrm(authedPage, CRM_ROUTES.contacts);
    await crmFiltersReady(authedPage);
    await expect(crmTable(authedPage)).toBeVisible();

    // Ҷустуҷӯ аз рӯи маркери устувори маълумоти demo.
    await crmApplyFilter(
      authedPage,
      async () => {
        await authedPage.getByRole("search").getByRole("searchbox").fill(DEMO.contact);
      },
      "/api/v1/crm/contacts/",
      `search=${encodeURIComponent(DEMO.contact)}`
    );

    await expect(crmTable(authedPage).getByRole("row")).toHaveCount(2); // сарлавҳа + 1
    await expect(authedPage.getByText(demoContact.display_name)).toBeVisible();

    // Филтр дар URL аст — пайванд ба ҳамкор фиристодан мумкин.
    expect(new URL(authedPage.url()).searchParams.get("search")).toBe(DEMO.contact);

    await authedPage.reload();
    await crmFiltersReady(authedPage);
    await expect(authedPage.getByText(demoContact.display_name)).toBeVisible();

    // Ва ҳолати «натиҷа нест» бояд фаҳмо бошад, на ҷадвали холии хомӯш.
    await crmApplyFilter(
      authedPage,
      async () => {
        await authedPage
          .getByRole("search")
          .getByRole("searchbox")
          .fill("DEMO-DOC-ҳеҷ-гоҳ-мавҷуд-набуда");
      },
      "/api/v1/crm/contacts/",
      "search="
    );
    await expect(authedPage.getByText(TG_CRM.noResults)).toBeVisible();
    await expectNoErrorState(authedPage);
  });
});
