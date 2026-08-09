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
  crmField,
  crmFiltersReady,
  crmFormReady,
  crmMutation,
  crmSaveAndOpen,
  crmApplyFilter,
  crmEmptyState,
  crmTable,
  e2eEmail,
  e2ePhone,
  e2eSuffix,
  expect,
  expectNoErrorState,
  gotoCrm,
  test,
  tg,
} from "../../support/crm";

const CONTACT_DETAIL = new RegExp(`${CRM_ROUTES.contacts}${UUID_TAIL.source}`);

test.describe("crm contacts", () => {
  // @slow-ci: сохтани контакт — формаи hydration + mutation дар CPU-и суст.
  test("creates a contact from the form and stores exactly what was typed @slow-ci", async ({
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

    // Ва backend воқеан ҳамон қиматҳоро сабт кард.
    const stored = await crmApi.contact(created);
    expect(stored.last_name).toBe(lastName);
    expect(stored.first_name).toBe("Фирӯз");
    expect(stored.email).toBe(email.toLowerCase());
    expect(stored.display_name).toContain(lastName);

    // Саҳифаи тафсилот маҳз ҳамон контактро нишон медиҳад.
    //
    // *** РАҚАМ ДАР ШАКЛИ НОРМАЛИЗАТСИЯШУДА ***
    // Сервер телефонро ба шакли ягона меорад ва `+`-ро мепартояд
    // (`+992931951035` -> `992931951035`) — маҳз ҳамин қимат нигоҳ дошта
    // мешавад ва маҳз ҳамин ба корбар нишон дода мешавад. Санҷиши қаблӣ сатри
    // ВОРИДКАРДАРО меҷуст ва барои ҳамин ҳеҷ гоҳ намеёфт. Ин ҷо ҳарду тараф
    // санҷида мешавад: рақами захирашуда ҳамонест, ки навишта шуд (бе `+`), ва
    // саҳифа маҳз ҳамонро нишон медиҳад.
    expect(stored.primary_phone).toBe(phone.replace("+", ""));
    await expect(authedPage.getByRole("heading", { level: 1 })).toContainText(lastName);
    await expect(authedPage.getByText(stored.primary_phone)).toBeVisible();
    await expect(authedPage.getByText(email)).toBeVisible();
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
    //
    // *** ЧАРО НЕ `.error` ***
    // Синфи CSS қарордод нест ва `CrmField` онро надорад: хато ҳамчун
    // `role="alert"`-и БАСТА ба майдон эълон мешавад ва худи майдон
    // `aria-invalid` мегирад. Ин ҷо маҳз ҳамон семантика санҷида мешавад — вай
    // ҳам ба screen reader маъно дорад, ҳам ба таҳрири услуб вобаста нест.
    const firstName = crmField(authedPage, "contact", "first_name");
    await expect(firstName).toHaveAttribute("aria-invalid", "true");
    await expect(
      authedPage.getByRole("alert").filter({ hasText: tg("crm.contacts.error.nameRequired") })
    ).toBeVisible();
    expect(new URL(authedPage.url()).pathname).toBe(`${CRM_ROUTES.contacts}/new`);
    expect(requests, "формаи нодуруст набояд ягон дархост фиристад").toBe(0);
    expect((await crmApi.contacts({ page_size: 1 })).count).toBe(before);
  });

  test("warns about a duplicate contact and names the existing record", async ({
    authedPage,
    crmApi,
  }) => {
    // Контакти «мавҷуда» рақами шинохташавандаро ҳамчун телефони ИЛОВАГӢ
    // мегирад.
    //
    // *** ЧАРО НЕ `primary_phone`-и якхела ***
    // `uq_crm_contact_company_phone` ду контакти ФАЪОЛРО бо як `primary_phone`
    // умуман иҷозат намедиҳад — ҳатто бо `force`: сервер `IntegrityError`-ро ба
    // ҳамон 409 `duplicate_contact` табдил медиҳад ва роҳи «ба ҳар ҳол созед»
    // ҳеҷ гоҳ кушода намешавад. Ҷустуҷӯи дубликат бошад ФАРОХТАР аст ва
    // `secondary_phone`-ро низ мебинад (`services_contacts.find_duplicates`).
    // Маҳз ҳамин ҷуфт сенарияи ВОҚЕИИ «як шахс ду бор ворид шуд»-ро медиҳад.
    const sharedPhone = e2ePhone();
    const existing = await crmApi.createContact({
      last_name: e2eSuffix("Дубликат"),
      secondary_phone: sharedPhone,
    });
    expect(existing.secondary_phone).toBe(sharedPhone.replace("+", ""));

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/new`);
    await crmFormReady(authedPage);
    await crmField(authedPage, "contact", "first_name").fill("Дубли");
    await crmField(authedPage, "contact", "last_name").fill(e2eSuffix("Такрор"));
    await crmField(authedPage, "contact", "primary_phone").fill(sharedPhone);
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
    // Рақами воридкарда АЙНАН нигоҳ дошта шуд (дар шакли нормализатсияшуда) —
    // яъне `force` сатри дубликатро воқеан сохт, на «чизе монанди он».
    expect((await crmApi.contact(forced)).primary_phone).toBe(existing.secondary_phone);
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
    // Дубликати ВОҚЕӢ: ҳамон рақам, вале ҳамчун телефони ИЛОВАГӢ.
    //
    // Ду сатри фаъол бо як `primary_phone` дар база УМУМАН вуҷуд буда
    // наметавонанд (`uq_crm_contact_company_phone`), бинобар ин ҷуфти дубликат
    // маҳз ҳамин тавр сохта мешавад: `find_duplicates` `secondary_phone`-ро низ
    // месанҷад ва endpoint-и `duplicates/` аз рӯи `primary_phone`-и ҲАДАФ
    // ҷустуҷӯ мекунад.
    const source = await crmApi.createContact({
      last_name: e2eSuffix("Манбаъ"),
      secondary_phone: phone,
      force: true,
    });

    // Backend ҳарду сатрро ҳамчун дубликат мебинад — ин пешшарти сенария аст.
    const duplicates = await crmApi.duplicates(target.id);
    expect(duplicates.results.map((row) => row.id)).toContain(source.id);

    await gotoCrm(authedPage, `${CRM_ROUTES.contacts}/${target.id}`);
    await expect(authedPage.getByRole("heading", { level: 1 })).toContainText(target.last_name);

    // Номзадҳои дубликат ДАР ДИАЛОГИ муттаҳидсозӣ нишон дода мешаванд, на дар
    // саҳифаи тафсилот: рӯйхат маҳз ҳамон ҷо маъно дорад, ки корбар аллакай
    // муттаҳид карданӣ аст (`ContactMergeDialog` -> `.../duplicates/`).
    await crmAction(authedPage, "merge").click();
    const dialog = authedPage.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(source.display_name).first()).toBeVisible();

    // Манбаъ аз рӯйхати номзадҳо интихоб мешавад — ин `<select>` нест, балки
    // тугмаи «Интихоб» дар назди ҳар номзад.
    await authedPage.getByTestId(`crm-merge-source_id-option-${source.id}`).click();
    await crmField(authedPage, "merge", "reason").fill("e2e: муттаҳидсозии дубликат");

    // Тугмаи тасдиқи ин диалог қарордоди `CrmConfirmDialog`-ро НАМЕБАРАД
    // (тартиби тугмаҳо баръакс аст), бинобар ин локатор ба коди амал баста
    // мешавад, на ба мавқеъ.
    const merged = await crmMutation(
      authedPage,
      () => crmAction(authedPage, "merge-confirm").click(),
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

  // @slow-ci: race-и филтр/URL (`router.replace` + RSC) маҳз дар сустӣ ошкор мешавад.
  test("filters the contact list through the URL and survives a reload @slow-ci", async ({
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

    // *** ЧАРО ШУМОРА АЗ API ГИРИФТА МЕШАВАД ***
    // Ҷустуҷӯи backend мутобиқати ҚИСМӢ аст, бинобар ин `DEMO-DOC-001` ҳамаи
    // маркерҳои `DEMO-DOC-0..`-ро низ меёбад. Санҷиши «сарлавҳа + 1» тахмини
    // нодуруст буд ва аз худи маълумоти demo вобаста мешуд. Ин ҷо ҷадвал бо
    // ҳамон ҳақиқате муқоиса мешавад, ки API дод — вагарна тест ё ҳамеша
    // меафтад, ё ҳеҷ чизро исбот намекунад.
    const found = await crmApi.contacts({ search: DEMO.contact, page_size: 50 });
    expect(found.count).toBeGreaterThan(0);
    await expect(crmTable(authedPage).getByRole("row")).toHaveCount(found.count + 1);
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
    // Ҳолати холӣ маҳз ҳамчун «филтр ҳеҷ чиз нагузошт» эълон мешавад.
    //
    // Санҷиш ба АЛОМАТИ ҲОЛАТ (`data-variant`-и `CrmEmptyState`) баста аст, на
    // ба матн: матни намоён параметри ДОМЕН аст ва саҳифаи контактҳо ҳоло барои
    // ҳарду ҳолат ҳамон як сарлавҳаро медиҳад (ниг. `issues` дар ҳисобот).
    // Аломат бошад ҳолати ҳақиқиро мегӯяд ва пас аз ислоҳи матн низ дуруст
    // мемонад.
    const empty = crmEmptyState(authedPage, "noResults");
    await expect(empty).toBeVisible();
    await expect(empty).not.toBeEmpty();
    await expectNoErrorState(authedPage);
  });
});
