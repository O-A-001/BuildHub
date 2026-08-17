// Гейти 18 · BUILDHUB FIELD — НАВБАТИ ОФЛАЙН аз аввал то охир.
//
// =============================================================================
// ЧАРО ИН ФАЙЛ МАВҶУДИЯТИ ХУДРО ДОРАД
// =============================================================================
//
// Навбат (`features/field/shared/outbox.ts`) ваъдаи зеринро медиҳад: «амали
// офлайн гум намешавад ва ҳангоми бозгашти шабака ЯК бор фиристода мешавад».
// Ин ваъда дар тестҳои воҳид бо фиристандаи сохта санҷида мешавад — ва ҳамон
// ҷо ҳеҷ гоҳ маълум намешавад, оё дар БАЗА як сатр пайдо шуд ё ду.
//
// Ин ҷо занҷири пурра медавад: браузери воқеӣ -> `context.setOffline(true)` ->
// `localStorage` -> бозгашти шабака -> POST-и воқеӣ -> ҲИСОБИ САТРҲО ДАР
// СЕРВЕР. Идемпотентӣ маҳз ҳамин тавр исбот мешавад ва ба таври дигар умуман
// исбот намешавад.
//
// *** ЧАРО МАҲЗ ЭЗОҲИ ВАЗИФА ***
// `OFFLINE_SAFE_ACTIONS` се амал медиҳад: эзоҳ, банди рӯйхати санҷиш ва фоизи
// иҷро. Эзоҳ ягона амалест, ки сатри НАВ месозад — яъне такрори он дар база
// ДИДА мешавад. Фоиз ва банди рӯйхат сатри мавҷударо тағйир медиҳанд ва такрор
// дар онҳо ҳеҷ изи назаррас намемонад. Барои санҷиши дубликат танҳо эзоҳ кор
// мекунад.
//
// *** ТОЗАКУНӢ ВА ҲАДДИ ПЛАН ***
// Ҳеҷ лоиҳаи нав сохта НАМЕШАВАД (ширкати `demo` ҳадди лоиҳа дорад ва иҷроҳои
// қаблӣ онро пур карда буданд). Ҳар тест ЯК вазифа месозад ва он тавассути
// `constructionApi.createTask` қайд мешавад — worker баъди анҷом ҳамаашро
// бойгонӣ мекунад.

import type { Paginated } from "../../support/types";
import {
  OUTBOX_BACKOFF_BASE_MS,
  expect,
  openFieldTask,
  readOutboxRaw,
  test,
  type TaskCommentRow,
} from "../../support/field";
import { CONSTRUCTION_API, e2eSuffix, tg } from "../../support/construction";

// Эмулятсияи офлайни Chromium ҳолатро дар сатҳи БРАУЗЕР мегузорад ва контексти
// ТОЗАи тести навбатӣ метавонад онро мерос гирад — он гоҳ тест ҳанӯз ба
// `setOffline` нарасида, экрани офлайнро мебинад. Ин ҷо ҳолат ошкоро сифр
// карда мешавад.
test.beforeEach(async ({ context }) => {
  await context.setOffline(false);
});

/** Суроғаи шарҳҳои вазифа — ҳамон роҳе, ки `ConstructionTasks.addComment` мезанад. */
function commentsPath(taskId: string): string {
  return `${CONSTRUCTION_API}/tasks/${taskId}/comments/`;
}

test.describe("field offline · навбат ва идемпотентӣ", () => {
  test("амали офлайн дар навбат мемонад ва ба сервер намеравад", async ({
    authedPage,
    context,
    constructionApi,
  }) => {
    const task = await constructionApi.createTask(await constructionApi.projectId());
    await openFieldTask(authedPage, task.id);

    await context.setOffline(true);

    const body = `E2E офлайн ${e2eSuffix("C")}`;
    await authedPage.getByTestId("field-task-comment").fill(body);
    await authedPage.getByTestId("field-task-comment-send").click();

    // Навор ҳақиқатро мегӯяд: «Дар навбат», на «сабт шуд». Матни дурӯғ дар ин
    // лаҳза бадтарин чизи имконпазир мебуд — корбар телефонро мемонд ва кор
    // ҳеҷ гоҳ намерасид.
    await expect(authedPage.getByTestId("field-task-outbox-pending")).toHaveText("1");

    // Дар ДИСК мемонад, на танҳо дар хотираи tab: телефони коргар дар майдон
    // мемирад ва барнома аз нав кушода мешавад.
    expect(await readOutboxRaw(authedPage)).toContain(body);

    // Ва дар сервер ҳанӯз ҲЕҶ ЧИЗ нест.
    const page = await constructionApi.get<Paginated<TaskCommentRow>>(commentsPath(task.id), {
      page_size: 100,
    });
    expect(page.results).toHaveLength(0);

    await context.setOffline(false);
  });

  test("пас аз бозгашти шабака навбат ХУДКОР фиристода мешавад", async ({
    authedPage,
    context,
    constructionApi,
  }) => {
    const task = await constructionApi.createTask(await constructionApi.projectId());
    await openFieldTask(authedPage, task.id);

    await context.setOffline(true);
    const body = `E2E reconnect ${e2eSuffix("C")}`;
    await authedPage.getByTestId("field-task-comment").fill(body);
    await authedPage.getByTestId("field-task-comment-send").click();
    await expect(authedPage.getByTestId("field-task-outbox-pending")).toHaveText("1");

    // Ҳеҷ тугма пахш намешавад: рӯйдоди `online` худаш гардиши навбатро меандозад.
    await context.setOffline(false);

    // Навбат холӣ мешавад — навор умуман нест мегардад (на pending ҳаст, на хато).
    await expect(authedPage.getByTestId("field-task-outbox")).toHaveCount(0);

    const page = await constructionApi.get<Paginated<TaskCommentRow>>(commentsPath(task.id), {
      page_size: 100,
    });
    expect(page.results.map((row) => row.body)).toEqual([body]);
  });

  test("ТАКРОР сатри ДУКАРАТА намесозад", async ({ authedPage, context, constructionApi }) => {
    // *** МУҲИМТАРИН ТЕСТИ ТАМОМИ ГЕЙТ ***
    //
    // Ваъдаи навбат «як амал = як сатр» аст. Роҳи ягонаи исботи он ҳисоб кардани
    // сатрҳо дар БАЗА пас аз он аст, ки навбат ЧАНД БОР гардонда шудааст.
    //
    // Ин ҷо се триггери гардиш паиҳам дода мешавад — маҳз ҳамон се триггере, ки
    // `useFieldOutbox` дорад:
    //   1. рӯйдоди `online` (бозгашти шабака);
    //   2. монтажи компонент (боркунии нави саҳифа);
    //   3. боз як рӯйдоди `online`.
    // Ҳар кадоми онҳо дар барномаи воқеӣ рух медиҳад ва ҳар кадоме метавонист
    // дубликат созад. Ғайр аз ин ҳамаи POST-ҳо шумурда мешаванд, то фарқи
    // «сервер такрорро рад кард» аз «мизоҷ такрор нафиристод» дида шавад.
    const task = await constructionApi.createTask(await constructionApi.projectId());

    const posts: string[] = [];
    authedPage.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes(`/tasks/${task.id}/comments/`)) {
        posts.push(request.url());
      }
    });

    await openFieldTask(authedPage, task.id);

    await context.setOffline(true);
    const body = `E2E идемпотентӣ ${e2eSuffix("C")}`;
    await authedPage.getByTestId("field-task-comment").fill(body);
    await authedPage.getByTestId("field-task-comment-send").click();
    await expect(authedPage.getByTestId("field-task-outbox-pending")).toHaveText("1");

    // Триггери 1 — бозгашти шабака.
    await context.setOffline(false);
    await expect(authedPage.getByTestId("field-task-outbox")).toHaveCount(0);

    // Триггери 2 — боркунии нав. Сабти `synced` то 10 дақиқа дар `localStorage`
    // мемонад, яъне монтажи нав онро аз нав мебинад. Маҳз ин ҷо навбати сохта
    // дубликат месохт.
    await authedPage.reload();
    await expect(authedPage.getByTestId("field-task-detail")).toBeVisible();

    // Триггери 3 — боз як «шабака баргашт».
    await context.setOffline(true);
    await context.setOffline(false);
    await expect(authedPage.getByTestId("field-task-outbox")).toHaveCount(0);

    const page = await constructionApi.get<Paginated<TaskCommentRow>>(commentsPath(task.id), {
      page_size: 100,
    });
    expect(page.results.map((row) => row.body)).toEqual([body]);
    // Такрор дар САТҲИ МИЗОҶ баста мешавад: дархости дуюм умуман нарафт.
    expect(posts, `POST-ҳои воқеӣ: ${posts.length}`).toHaveLength(1);
  });

  test("нокомии МУВАҚҚАТӢ такрор мешавад ва дубликат намедиҳад", async ({
    authedPage,
    context,
    constructionApi,
  }) => {
    const task = await constructionApi.createTask(await constructionApi.projectId());

    // Аввалин POST бо 503 меафтад — ин хатои ШАБАКА/СЕРВЕР аст, на қарори домен.
    // `classifyOutboxFailure` онро `transient` мешуморад ва сабт бояд ДАР НАВБАТ
    // монад, на ба `failed` афтад.
    let rejectedOnce = false;
    const posts: string[] = [];
    await authedPage.route(`**/api/v1/construction/tasks/${task.id}/comments/`, async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      posts.push(route.request().url());
      if (!rejectedOnce) {
        rejectedOnce = true;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: { code: "service_unavailable", message: "e2e: сервер муваққатан нест" },
          }),
        });
        return;
      }
      await route.continue();
    });

    await openFieldTask(authedPage, task.id);

    const body = `E2E такрор ${e2eSuffix("C")}`;
    await authedPage.getByTestId("field-task-comment").fill(body);
    await authedPage.getByTestId("field-task-comment-send").click();

    // Сабт МЕМОНАД ва ҳамчун «нашуд» эълон НАМЕШАВАД: 5xx ҳеҷ чиз дар бораи
    // қарори сервер намегӯяд ва партофтани кори корбар ин ҷо хиёнат мебуд.
    await expect(authedPage.getByTestId("field-task-outbox-pending")).toHaveText("1");
    expect(posts).toHaveLength(1);

    // ЯГОНА интизории вақтии тамоми маҷмӯа. Backoff бо соати ВОҚЕӢ чен мешавад
    // (`nextAttemptAt > Date.now()`), бинобар ин то гузаштани он ҳеҷ ҳолати нав
    // вуҷуд НАДОРАД, ки интизор шудан мумкин бошад.
    await authedPage.waitForTimeout(OUTBOX_BACKOFF_BASE_MS + 500);

    // Гардиши нав бо рӯйдоди `online` меафтад — ҳамон роҳе, ки телефон дар
    // майдон мегирад.
    await context.setOffline(true);
    await context.setOffline(false);

    await expect(authedPage.getByTestId("field-task-outbox")).toHaveCount(0);

    const page = await constructionApi.get<Paginated<TaskCommentRow>>(commentsPath(task.id), {
      page_size: 100,
    });
    expect(page.results.map((row) => row.body)).toEqual([body]);
    // Ду кӯшиш — як сатр. Такрор коркарда шуд, дубликат насохт.
    expect(posts).toHaveLength(2);
  });
});

test.describe("field offline · дарвозаи амал ва ихтилофи версия", () => {
  test("гузариши ҳолат дар ОФЛАЙН ба навбат намеравад", async ({
    authedPage,
    context,
    constructionApi,
  }) => {
    // Талаби §15.14: гузариши бебозгашт дар офлайн МАНЪ аст. Дарвоза дағал аст
    // (ҳеҷ гузариш), ва ин қасдан: барои фарқ кардани гузаришҳои «бехатар»
    // frontend бояд матритсаи серверро такрор мекард.
    const task = await constructionApi.createTask(await constructionApi.projectId());
    await openFieldTask(authedPage, task.id);

    const transition = authedPage.getByTestId("field-task-transition").first();
    await expect(transition).toBeVisible();

    await context.setOffline(true);

    // Агар ҳадафи гузариш сабабро талаб кунад, онро пур мекунем — вагарна
    // экран ба ҷои дарвозаи офлайн хатои «сабаб лозим»-ро нишон медод ва тест
    // чизи дигарро месанҷид.
    const reason = authedPage.getByTestId("field-task-reason");
    if ((await reason.count()) > 0) await reason.fill("e2e: сабаб");

    await transition.click();

    // Матни РОСТҚАВЛОНА: «такрор кунед» ин ҷо маслиҳати нодуруст мебуд —
    // амал бе пайваст ҳеҷ гоҳ иҷро намешавад.
    await expect(authedPage.getByTestId("field-task-action-error")).toHaveText(
      tg("field.common.outbox.blockedHint")
    );
    // Ва ҳеҷ чиз ба навбат нарафт: навор умуман пайдо намешавад.
    await expect(authedPage.getByTestId("field-task-outbox")).toHaveCount(0);

    await context.setOffline(false);
  });

  test("версияи КӮҲНА ба ихтилоф меафтад ва серверро ХОМӮШОНА бознависӣ намекунад", async ({
    authedPage,
    context,
    constructionApi,
  }) => {
    const task = await constructionApi.createTask(await constructionApi.projectId());
    await openFieldTask(authedPage, task.id);

    // Саҳифа акнун `row_version`-и N-ро кэш кардааст. «Ҳамкор» аз паси UI сатрро
    // пеш мебарад — маҳз ҳамон чизе, ки дар бригадаи воқеӣ ҳар рӯз мешавад.
    const before = await constructionApi.task(task.id);
    await constructionApi.addChecklistItem(before, "E2E: тағйири ҳамкор", false);
    const bumped = await constructionApi.task(task.id);
    expect(bumped.row_version).toBeGreaterThan(before.row_version);

    await context.setOffline(true);
    await authedPage.getByTestId("field-task-progress").fill("55");
    await authedPage.getByTestId("field-task-progress-save").click();
    await expect(authedPage.getByTestId("field-task-outbox-pending")).toHaveText("1");

    await context.setOffline(false);

    // Сервер 409 медиҳад ва навбат сабтро НИГОҲ медорад: ин ҳолат аз `failed`
    // ҶУДОСТ ва танҳо ОДАМ метавонад қарор гирад. Бознавишти худкор ин ҷо
    // тағйироти ҳамкорро нест мекард — ва ҳеҷ кас намефаҳмид, ки чӣ гум шуд.
    await expect(authedPage.getByTestId("field-task-conflict")).toBeVisible();

    const after = await constructionApi.get<{ progress_percent: string }>(
      `${CONSTRUCTION_API}/tasks/${task.id}/`
    );
    expect(Number(after.progress_percent)).not.toBe(55);
  });
});
