// Матни саҳифаи WEBHOOK-ҳо ва ЖУРНАЛИ ТАҲВИЛ (Phase 12).
//
// *** МУҲИМТАРИН БАХШИ ИН ФАЙЛ — `integrations.urlReason.*` ***
// Дарвозаи SSRF 422-и `webhook_url_forbidden` бо `details.reason` медиҳад.
// Паёми умумии «URL қабул нашуд» маъмурро дар доира мегардонд: вай суроғаро
// иваз мекунад, боз ҳамон паёмро мегирад ва ҳеҷ гоҳ намефаҳмад, ки сабаб дар
// СХЕМА, дар ПОРТ ё дар ин аст, ки хост ба шабакаи дохилӣ ҳал мешавад.
// Аз ин рӯ ҳар сабаб ҷумлаи ХУДРО дорад ва ҳар ҷумла қадами баъдиро мегӯяд.

import type { IntegrationsNamespace } from "./types";

export const webhooks: IntegrationsNamespace = {
  tg: {
    "integrations.webhooks.title": "Webhook-ҳо",
    "integrations.webhooks.subtitle":
      "Суроғаҳое, ки BuildHub ба онҳо рӯйдодҳои имзошуда мефиристад",
    "integrations.webhooks.tableCaption": "Рӯйхати webhook-endpoint-ҳои ширкат",
    "integrations.webhooks.empty": "Ҳанӯз ягон endpoint нест",
    "integrations.webhooks.emptyHint":
      "Endpoint созед ва рӯйдодҳоро интихоб кунед — рӯйхати холии обуна маънои «ҳеҷ чиз» дорад, на «ҳама».",

    // --- сутунҳо ---
    "integrations.webhooks.name": "Ном",
    "integrations.webhooks.url": "Суроға",
    "integrations.webhooks.status": "Ҳолат",
    "integrations.webhooks.events": "Рӯйдодҳо",
    "integrations.webhooks.eventCount": "рӯйдод",
    "integrations.webhooks.lastSuccess": "Охирин муваффақият",
    "integrations.webhooks.lastFailure": "Охирин нокомӣ",
    "integrations.webhooks.consecutiveFailures": "Нокомиҳои пайдарпай",
    "integrations.webhooks.secretPrefix": "Оғози сирр",
    "integrations.webhooks.description": "Тавсиф",
    "integrations.webhooks.headers": "Сарлавҳаҳои иловагӣ",
    "integrations.webhooks.headersHint":
      "Сарлавҳаҳои эътимоднома (Authorization, Cookie) ва X-BuildHub-* қабул намешаванд.",
    "integrations.webhooks.headerName": "Ном",
    "integrations.webhooks.headerValue": "Қимат",
    "integrations.webhooks.addHeader": "Илова кардани сарлавҳа",
    "integrations.webhooks.removeHeader": "Хориҷ кардани сарлавҳа",
    "integrations.webhooks.createdAt": "Санаи сохт",

    // --- сохтан/таҳрир ---
    "integrations.webhooks.create": "Endpoint-и нав",
    "integrations.webhooks.createTitle": "Сохтани webhook",
    "integrations.webhooks.editTitle": "Таҳрири webhook",
    "integrations.webhooks.urlHint":
      "Танҳо HTTPS ва порти 443. Суроға бояд аз интернети оммавӣ дастрас бошад.",
    "integrations.webhooks.nameHint": "Кадом система ин рӯйдодҳоро мегирад.",

    // --- интихоби рӯйдод ---
    "integrations.webhooks.eventPicker": "Обунаи рӯйдодҳо",
    "integrations.webhooks.eventSearch": "Ҷустуҷӯи рӯйдод",
    "integrations.webhooks.eventSearchHint":
      "Аз рӯи ном ё коди рӯйдод ҷустуҷӯ кунед.",
    "integrations.webhooks.eventSelectDomain": "Ҳамаи домен",
    "integrations.webhooks.eventClearDomain": "Тоза кардани домен",
    "integrations.webhooks.eventSelectAll": "Интихоби ҳама",
    "integrations.webhooks.eventClearAll": "Тоза кардани ҳама",
    "integrations.webhooks.eventSelected": "Интихобшуда",
    "integrations.webhooks.eventRequired": "Ҳадди аққал як рӯйдодро интихоб кунед.",
    "integrations.webhooks.eventNoResults": "Ба ин ҷустуҷӯ рӯйдод мувофиқ наомад",

    // --- амалҳо ---
    "integrations.webhooks.test": "Санҷиш",
    "integrations.webhooks.testQueued":
      "Таҳвили санҷишӣ ба навбат гузошта шуд. Натиҷаро дар журнали таҳвил бинед.",
    "integrations.webhooks.testHint":
      "Санҷиш рӯйдоди integration.ping-ро ба навбат мегузорад; фиристодан дар паси замина иҷро мешавад.",
    "integrations.webhooks.rotateSecret": "Ротатсияи сирр",
    "integrations.webhooks.rotateSecretTitle": "Ротатсияи сирри имзо",
    "integrations.webhooks.rotateSecretMessage":
      "Сирри нав ФАВРАН эътибор мегирад ва имзои таҳвилҳои навбатӣ бо он ҳисоб мешавад. То он даме ки система сирри навро нагирад, тасдиқи имзо дар тарафи шумо ноком мешавад.",
    "integrations.webhooks.secretTitle": "Сирри webhook",
    "integrations.webhooks.secretWarning":
      "Ин сирр ФАҚАТ ҲОЗИР нишон дода мешавад. Пас аз пӯшидани равзана онро дигар дида наметавонед — дар сервер он танҳо дар шакли рамзгузошта мемонад.",
    "integrations.webhooks.secretLabel": "Сирри имзо",
    "integrations.webhooks.secretCopyHint":
      "Онро ба анбори сирри система гузоред ва барои тасдиқи X-BuildHub-Signature истифода баред.",
    "integrations.webhooks.pause": "Муваққатан хомӯш кардан",
    "integrations.webhooks.resume": "Фаъол кардан",
    "integrations.webhooks.deleteTitle": "Ҳазфи webhook",
    "integrations.webhooks.deleteMessage":
      "Endpoint ҳазф мешавад ва таҳвилҳои дар навбат буда партофта мешаванд.",

    // --- ҳолати хомӯшшуда аз нокомӣ ---
    "integrations.webhooks.disabledTitle": "Endpoint аз сабаби нокомӣ хомӯш шуд",
    "integrations.webhooks.disabledMessage":
      "Пас аз 20 нокомии пайдарпай система фиристоданро қатъ кард. Рӯйдодҳои нав ба ин суроға намераванд.",
    "integrations.webhooks.disabledRecovery":
      "Суроғаро санҷед, журнали таҳвилро хонед ва пас аз ислоҳ endpoint-ро дубора фаъол кунед.",
    "integrations.webhooks.disabledAction": "Дубора фаъол кардан",
    "integrations.webhooks.pausedHint": "Шумо ин endpoint-ро дастӣ хомӯш кардаед.",

    // --- ихтилофи версия ---
    "integrations.webhooks.conflictMessage":
      "Ин endpoint-ро корбари дигар тағйир дод. Саҳифаро аз нав бор кунед ва тағйироти худро дубора ворид намоед.",
  },

  ru: {
    "integrations.webhooks.title": "Webhook-и",
    "integrations.webhooks.subtitle":
      "Адреса, на которые BuildHub отправляет подписанные события",
    "integrations.webhooks.tableCaption": "Список webhook-endpoint-ов компании",
    "integrations.webhooks.empty": "Endpoint-ов пока нет",
    "integrations.webhooks.emptyHint":
      "Создайте endpoint и выберите события — пустой список подписки означает «ничего», а не «всё».",

    "integrations.webhooks.name": "Название",
    "integrations.webhooks.url": "Адрес",
    "integrations.webhooks.status": "Статус",
    "integrations.webhooks.events": "События",
    "integrations.webhooks.eventCount": "событий",
    "integrations.webhooks.lastSuccess": "Последний успех",
    "integrations.webhooks.lastFailure": "Последний сбой",
    "integrations.webhooks.consecutiveFailures": "Сбоев подряд",
    "integrations.webhooks.secretPrefix": "Начало секрета",
    "integrations.webhooks.description": "Описание",
    "integrations.webhooks.headers": "Дополнительные заголовки",
    "integrations.webhooks.headersHint":
      "Заголовки учётных данных (Authorization, Cookie) и X-BuildHub-* не принимаются.",
    "integrations.webhooks.headerName": "Имя",
    "integrations.webhooks.headerValue": "Значение",
    "integrations.webhooks.addHeader": "Добавить заголовок",
    "integrations.webhooks.removeHeader": "Убрать заголовок",
    "integrations.webhooks.createdAt": "Дата создания",

    "integrations.webhooks.create": "Новый endpoint",
    "integrations.webhooks.createTitle": "Создание webhook",
    "integrations.webhooks.editTitle": "Изменение webhook",
    "integrations.webhooks.urlHint":
      "Только HTTPS и порт 443. Адрес должен быть доступен из публичного интернета.",
    "integrations.webhooks.nameHint": "Какая система принимает эти события.",

    "integrations.webhooks.eventPicker": "Подписка на события",
    "integrations.webhooks.eventSearch": "Поиск события",
    "integrations.webhooks.eventSearchHint": "Ищите по названию или коду события.",
    "integrations.webhooks.eventSelectDomain": "Весь домен",
    "integrations.webhooks.eventClearDomain": "Снять домен",
    "integrations.webhooks.eventSelectAll": "Выбрать всё",
    "integrations.webhooks.eventClearAll": "Снять всё",
    "integrations.webhooks.eventSelected": "Выбрано",
    "integrations.webhooks.eventRequired": "Выберите хотя бы одно событие.",
    "integrations.webhooks.eventNoResults": "По этому запросу событий нет",

    "integrations.webhooks.test": "Проверка",
    "integrations.webhooks.testQueued":
      "Тестовая доставка поставлена в очередь. Результат смотрите в журнале доставок.",
    "integrations.webhooks.testHint":
      "Проверка ставит событие integration.ping в очередь; отправка идёт в фоне.",
    "integrations.webhooks.rotateSecret": "Ротация секрета",
    "integrations.webhooks.rotateSecretTitle": "Ротация секрета подписи",
    "integrations.webhooks.rotateSecretMessage":
      "Новый секрет вступает в силу СРАЗУ, и подпись следующих доставок считается по нему. Пока ваша система не получит новый секрет, проверка подписи будет падать.",
    "integrations.webhooks.secretTitle": "Секрет webhook",
    "integrations.webhooks.secretWarning":
      "Секрет показывается ТОЛЬКО СЕЙЧАС. После закрытия окна увидеть его больше нельзя — на сервере он хранится только в зашифрованном виде.",
    "integrations.webhooks.secretLabel": "Секрет подписи",
    "integrations.webhooks.secretCopyHint":
      "Положите его в хранилище секретов и используйте для проверки X-BuildHub-Signature.",
    "integrations.webhooks.pause": "Приостановить",
    "integrations.webhooks.resume": "Включить",
    "integrations.webhooks.deleteTitle": "Удаление webhook",
    "integrations.webhooks.deleteMessage":
      "Endpoint будет удалён, а стоящие в очереди доставки — отброшены.",

    "integrations.webhooks.disabledTitle": "Endpoint отключён из-за сбоев",
    "integrations.webhooks.disabledMessage":
      "После 20 сбоев подряд система прекратила отправку. Новые события на этот адрес не идут.",
    "integrations.webhooks.disabledRecovery":
      "Проверьте адрес, прочитайте журнал доставок и после исправления включите endpoint снова.",
    "integrations.webhooks.disabledAction": "Включить снова",
    "integrations.webhooks.pausedHint": "Вы приостановили этот endpoint вручную.",

    "integrations.webhooks.conflictMessage":
      "Этот endpoint изменил другой пользователь. Перезагрузите страницу и внесите свои изменения заново.",
  },

  en: {
    "integrations.webhooks.title": "Webhooks",
    "integrations.webhooks.subtitle": "Addresses BuildHub sends signed events to",
    "integrations.webhooks.tableCaption": "List of the company's webhook endpoints",
    "integrations.webhooks.empty": "No endpoints yet",
    "integrations.webhooks.emptyHint":
      "Create an endpoint and pick events — an empty subscription list means «nothing», not «everything».",

    "integrations.webhooks.name": "Name",
    "integrations.webhooks.url": "URL",
    "integrations.webhooks.status": "Status",
    "integrations.webhooks.events": "Events",
    "integrations.webhooks.eventCount": "events",
    "integrations.webhooks.lastSuccess": "Last success",
    "integrations.webhooks.lastFailure": "Last failure",
    "integrations.webhooks.consecutiveFailures": "Consecutive failures",
    "integrations.webhooks.secretPrefix": "Secret prefix",
    "integrations.webhooks.description": "Description",
    "integrations.webhooks.headers": "Extra headers",
    "integrations.webhooks.headersHint":
      "Credential headers (Authorization, Cookie) and X-BuildHub-* are rejected.",
    "integrations.webhooks.headerName": "Name",
    "integrations.webhooks.headerValue": "Value",
    "integrations.webhooks.addHeader": "Add header",
    "integrations.webhooks.removeHeader": "Remove header",
    "integrations.webhooks.createdAt": "Created",

    "integrations.webhooks.create": "New endpoint",
    "integrations.webhooks.createTitle": "Create a webhook",
    "integrations.webhooks.editTitle": "Edit webhook",
    "integrations.webhooks.urlHint":
      "HTTPS and port 443 only. The address must be reachable from the public internet.",
    "integrations.webhooks.nameHint": "Which system receives these events.",

    "integrations.webhooks.eventPicker": "Event subscription",
    "integrations.webhooks.eventSearch": "Search events",
    "integrations.webhooks.eventSearchHint": "Search by event name or code.",
    "integrations.webhooks.eventSelectDomain": "Whole domain",
    "integrations.webhooks.eventClearDomain": "Clear domain",
    "integrations.webhooks.eventSelectAll": "Select all",
    "integrations.webhooks.eventClearAll": "Clear all",
    "integrations.webhooks.eventSelected": "Selected",
    "integrations.webhooks.eventRequired": "Select at least one event.",
    "integrations.webhooks.eventNoResults": "No events match this search",

    "integrations.webhooks.test": "Test",
    "integrations.webhooks.testQueued":
      "The test delivery has been queued. Check the delivery log for the result.",
    "integrations.webhooks.testHint":
      "A test queues the integration.ping event; sending happens in the background.",
    "integrations.webhooks.rotateSecret": "Rotate secret",
    "integrations.webhooks.rotateSecretTitle": "Rotate the signing secret",
    "integrations.webhooks.rotateSecretMessage":
      "The new secret takes effect IMMEDIATELY and the next deliveries are signed with it. Until your system holds the new secret, signature verification on your side will fail.",
    "integrations.webhooks.secretTitle": "Webhook secret",
    "integrations.webhooks.secretWarning":
      "This secret is shown ONLY NOW. Once you close this dialog it can never be seen again — the server keeps it encrypted.",
    "integrations.webhooks.secretLabel": "Signing secret",
    "integrations.webhooks.secretCopyHint":
      "Put it in your secret store and use it to verify X-BuildHub-Signature.",
    "integrations.webhooks.pause": "Pause",
    "integrations.webhooks.resume": "Enable",
    "integrations.webhooks.deleteTitle": "Delete webhook",
    "integrations.webhooks.deleteMessage":
      "The endpoint will be deleted and queued deliveries will be dropped.",

    "integrations.webhooks.disabledTitle": "Endpoint disabled by failures",
    "integrations.webhooks.disabledMessage":
      "After 20 consecutive failures the system stopped sending. New events no longer reach this address.",
    "integrations.webhooks.disabledRecovery":
      "Check the URL, read the delivery log, and enable the endpoint again once it is fixed.",
    "integrations.webhooks.disabledAction": "Enable again",
    "integrations.webhooks.pausedHint": "You paused this endpoint manually.",

    "integrations.webhooks.conflictMessage":
      "Another user changed this endpoint. Reload the page and re-enter your changes.",
  },
};

/** Ҳолати endpoint — `models_webhook.WebhookEndpointStatus`. */
export const webhookStatus: IntegrationsNamespace = {
  tg: {
    "integrations.webhookStatus.active": "Фаъол",
    "integrations.webhookStatus.paused": "Муваққатан хомӯш",
    "integrations.webhookStatus.disabled_by_failures": "Хомӯш аз нокомӣ",
  },
  ru: {
    "integrations.webhookStatus.active": "Активен",
    "integrations.webhookStatus.paused": "Приостановлен",
    "integrations.webhookStatus.disabled_by_failures": "Отключён из-за сбоев",
  },
  en: {
    "integrations.webhookStatus.active": "Active",
    "integrations.webhookStatus.paused": "Paused",
    "integrations.webhookStatus.disabled_by_failures": "Disabled by failures",
  },
};

/**
 * Ҳолати таҳвил ва матни худи журнал.
 *
 * `failed` ва `exhausted` матни ҶУДО доранд: якум «танзимот нодуруст аст»,
 * дуюм «сервер ҷавоб надод». Панели дастгирӣ маҳз ҳамин фарқро мехоҳад.
 */
export const deliveries: IntegrationsNamespace = {
  tg: {
    "integrations.deliveryStatus.pending": "Дар навбат",
    "integrations.deliveryStatus.delivering": "Дар ҳоли фиристодан",
    "integrations.deliveryStatus.succeeded": "Муваффақ",
    "integrations.deliveryStatus.failed": "Ноком",
    "integrations.deliveryStatus.exhausted": "Кӯшишҳо тамом шуд",
    "integrations.deliveryStatus.dropped": "Партофта шуд",

    "integrations.deliveries.title": "Журнали таҳвил",
    "integrations.deliveries.subtitle": "Кӯшишҳои фиристодани рӯйдодҳо ба ин endpoint",
    "integrations.deliveries.tableCaption": "Таҳвилҳои webhook-endpoint",
    "integrations.deliveries.empty": "Ҳанӯз ягон таҳвил нест",
    "integrations.deliveries.emptyHint":
      "Пас аз рӯйдоди аввал ё тугмаи «Санҷиш» сатрҳо ин ҷо пайдо мешаванд.",
    "integrations.deliveries.event": "Рӯйдод",
    "integrations.deliveries.status": "Ҳолат",
    "integrations.deliveries.attempts": "Кӯшишҳо",
    "integrations.deliveries.responseStatus": "Коди ҷавоб",
    "integrations.deliveries.duration": "Муддат",
    "integrations.deliveries.createdAt": "Вақт",
    "integrations.deliveries.completedAt": "Анҷом",
    "integrations.deliveries.nextAttempt": "Кӯшиши оянда",
    "integrations.deliveries.payload": "Мазмуни рӯйдод",
    "integrations.deliveries.payloadHint":
      "Мазмун дар сервер аллакай ниқоб шудааст — маълумоти ҳассос ба журнал намеафтад.",
    "integrations.deliveries.headers": "Сарлавҳаҳои дархост",
    "integrations.deliveries.headersHint":
      "Имзо дар лаҳзаи фиристодан ҳисоб мешавад ва дар журнал нигоҳ дошта намешавад.",
    "integrations.deliveries.responseSnippet": "Порчаи ҷавоб",
    "integrations.deliveries.errorMessage": "Хато",
    "integrations.deliveries.replay": "Такрор",
    "integrations.deliveries.replayHint":
      "Такрор таҳвили НАВ месозад; сатри кӯҳна бетағйир мемонад.",
    "integrations.deliveries.replayQueued": "Такрор ба навбат гузошта шуд.",
    "integrations.deliveries.expand": "Кушодани тафсилот",
    "integrations.deliveries.collapse": "Пӯшидани тафсилот",
    "integrations.deliveries.filterStatus": "Ҳолат",
    "integrations.deliveries.filterEvent": "Рӯйдод",
    "integrations.deliveries.chartTitle": "Таҳвилҳои 7 рӯзи охир",
    "integrations.deliveries.chartHint":
      "Диаграмма такрори визуалии ҷадвали поён аст; рақамҳои дақиқ дар ҷадвал.",
    "integrations.deliveries.chartTableCaption":
      "Муваффақият ва нокомии таҳвил дар 7 рӯзи охир",
    "integrations.deliveries.day": "Рӯз",
    "integrations.deliveries.succeeded": "Муваффақ",
    "integrations.deliveries.failed": "Ноком",
    "integrations.deliveries.total": "Ҳамагӣ",
    "integrations.deliveries.ms": "мс",
    "integrations.deliveries.chartSource":
      "Диаграмма аз 100 таҳвили охирини ҳамин endpoint сохта мешавад.",
  },
  ru: {
    "integrations.deliveryStatus.pending": "В очереди",
    "integrations.deliveryStatus.delivering": "Отправляется",
    "integrations.deliveryStatus.succeeded": "Успешно",
    "integrations.deliveryStatus.failed": "Сбой",
    "integrations.deliveryStatus.exhausted": "Попытки исчерпаны",
    "integrations.deliveryStatus.dropped": "Отброшено",

    "integrations.deliveries.title": "Журнал доставок",
    "integrations.deliveries.subtitle": "Попытки отправки событий на этот endpoint",
    "integrations.deliveries.tableCaption": "Доставки webhook-endpoint",
    "integrations.deliveries.empty": "Доставок пока нет",
    "integrations.deliveries.emptyHint":
      "Строки появятся после первого события или кнопки «Проверка».",
    "integrations.deliveries.event": "Событие",
    "integrations.deliveries.status": "Статус",
    "integrations.deliveries.attempts": "Попытки",
    "integrations.deliveries.responseStatus": "Код ответа",
    "integrations.deliveries.duration": "Длительность",
    "integrations.deliveries.createdAt": "Время",
    "integrations.deliveries.completedAt": "Завершено",
    "integrations.deliveries.nextAttempt": "Следующая попытка",
    "integrations.deliveries.payload": "Содержимое события",
    "integrations.deliveries.payloadHint":
      "Содержимое уже замаскировано на сервере — чувствительные данные в журнал не попадают.",
    "integrations.deliveries.headers": "Заголовки запроса",
    "integrations.deliveries.headersHint":
      "Подпись считается в момент отправки и в журнале не хранится.",
    "integrations.deliveries.responseSnippet": "Фрагмент ответа",
    "integrations.deliveries.errorMessage": "Ошибка",
    "integrations.deliveries.replay": "Повторить",
    "integrations.deliveries.replayHint":
      "Повтор создаёт НОВУЮ доставку; старая строка не меняется.",
    "integrations.deliveries.replayQueued": "Повтор поставлен в очередь.",
    "integrations.deliveries.expand": "Раскрыть подробности",
    "integrations.deliveries.collapse": "Свернуть подробности",
    "integrations.deliveries.filterStatus": "Статус",
    "integrations.deliveries.filterEvent": "Событие",
    "integrations.deliveries.chartTitle": "Доставки за 7 дней",
    "integrations.deliveries.chartHint":
      "Диаграмма — визуальный повтор таблицы ниже; точные числа в таблице.",
    "integrations.deliveries.chartTableCaption":
      "Успешные и неуспешные доставки за последние 7 дней",
    "integrations.deliveries.day": "День",
    "integrations.deliveries.succeeded": "Успешно",
    "integrations.deliveries.failed": "Сбой",
    "integrations.deliveries.total": "Всего",
    "integrations.deliveries.ms": "мс",
    "integrations.deliveries.chartSource":
      "Диаграмма строится по 100 последним доставкам этого endpoint.",
  },
  en: {
    "integrations.deliveryStatus.pending": "Queued",
    "integrations.deliveryStatus.delivering": "Sending",
    "integrations.deliveryStatus.succeeded": "Succeeded",
    "integrations.deliveryStatus.failed": "Failed",
    "integrations.deliveryStatus.exhausted": "Attempts exhausted",
    "integrations.deliveryStatus.dropped": "Dropped",

    "integrations.deliveries.title": "Delivery log",
    "integrations.deliveries.subtitle": "Attempts to send events to this endpoint",
    "integrations.deliveries.tableCaption": "Webhook endpoint deliveries",
    "integrations.deliveries.empty": "No deliveries yet",
    "integrations.deliveries.emptyHint":
      "Rows appear after the first event or after pressing «Test».",
    "integrations.deliveries.event": "Event",
    "integrations.deliveries.status": "Status",
    "integrations.deliveries.attempts": "Attempts",
    "integrations.deliveries.responseStatus": "Response code",
    "integrations.deliveries.duration": "Duration",
    "integrations.deliveries.createdAt": "Time",
    "integrations.deliveries.completedAt": "Completed",
    "integrations.deliveries.nextAttempt": "Next attempt",
    "integrations.deliveries.payload": "Event payload",
    "integrations.deliveries.payloadHint":
      "The payload is already masked on the server — sensitive data never reaches the log.",
    "integrations.deliveries.headers": "Request headers",
    "integrations.deliveries.headersHint":
      "The signature is computed at send time and is not stored in the log.",
    "integrations.deliveries.responseSnippet": "Response snippet",
    "integrations.deliveries.errorMessage": "Error",
    "integrations.deliveries.replay": "Replay",
    "integrations.deliveries.replayHint":
      "A replay creates a NEW delivery; the old row stays unchanged.",
    "integrations.deliveries.replayQueued": "The replay has been queued.",
    "integrations.deliveries.expand": "Show details",
    "integrations.deliveries.collapse": "Hide details",
    "integrations.deliveries.filterStatus": "Status",
    "integrations.deliveries.filterEvent": "Event",
    "integrations.deliveries.chartTitle": "Deliveries over 7 days",
    "integrations.deliveries.chartHint":
      "The chart repeats the table below; exact numbers are in the table.",
    "integrations.deliveries.chartTableCaption":
      "Successful and failed deliveries over the last 7 days",
    "integrations.deliveries.day": "Day",
    "integrations.deliveries.succeeded": "Succeeded",
    "integrations.deliveries.failed": "Failed",
    "integrations.deliveries.total": "Total",
    "integrations.deliveries.ms": "ms",
    "integrations.deliveries.chartSource":
      "The chart is built from the last 100 deliveries of this endpoint.",
  },
};

/**
 * 17 сабаби `webhook_url_forbidden` — `ssrf.ForbidReason`.
 *
 * Ҳар ҷумла ду қисм дорад: ЧӢ рад шуд ва ЧӢ КОР кардан лозим. Ҷумлаи бе қадами
 * баъдӣ маъмурро дар доира мегардонд.
 */
export const urlReasons: IntegrationsNamespace = {
  tg: {
    "integrations.urlReason.url_empty": "Суроға холӣ аст — URL-и пурраро нависед.",
    "integrations.urlReason.url_too_long":
      "Суроға аз 2048 аломат дарозтар аст — онро кӯтоҳ кунед.",
    "integrations.urlReason.url_malformed":
      "Сохти суроға хонда нашуд — шакли https://example.com/hook-ро санҷед.",
    "integrations.urlReason.scheme":
      "Танҳо https қабул мешавад. Суроғаҳои http, file ва ftp рад мешаванд.",
    "integrations.urlReason.userinfo":
      "Дар суроға ном ва парол (қисми пеш аз @) вуҷуд дорад. Онро хориҷ кунед — эътимодномаро дар сарлавҳаи иловагӣ фиристед.",
    "integrations.urlReason.host_missing": "Дар суроға хост нест — доменро нависед.",
    "integrations.urlReason.port":
      "Танҳо порти 443 иҷозат дорад — порти дигар рад мешавад.",
    "integrations.urlReason.dns_failed":
      "Хост ҳал нашуд: чунин домен вуҷуд надорад ё DNS ҷавоб надод. Навишти доменро санҷед.",
    "integrations.urlReason.loopback":
      "Суроға ба худи сервер (localhost) ишора мекунад. Хости аз интернет дастрасро гузоред.",
    "integrations.urlReason.link_local":
      "Суроға ба фазои link-local (масалан сервиси метадатаи cloud) меафтад ва қатъиян манъ аст.",
    "integrations.urlReason.private_ip":
      "Хост ба шабакаи ХУСУСӢ ҳал мешавад (10.x, 172.16–31.x, 192.168.x). Webhook танҳо ба суроғаи оммавӣ фиристода мешавад.",
    "integrations.urlReason.unspecified":
      "Суроға 0.0.0.0 ё :: аст — он «худи ин мошин»-ро мефаҳмонад ва қабул намешавад.",
    "integrations.urlReason.multicast": "Суроғаи multicast барои webhook кор намекунад.",
    "integrations.urlReason.reserved": "Суроға ба фазои захирашуда меафтад.",
    "integrations.urlReason.shared_address_space":
      "Суроға ба фазои муштараки CGNAT (100.64.0.0/10) меафтад — дар абр ва Kubernetes ин шабакаи ДОХИЛӢ аст. Хости оммавиро гузоред.",
    "integrations.urlReason.not_global":
      "Суроға ҷамъиятӣ нест (диапазони махсуси IANA). Webhook танҳо ба суроғаи аз интернет дастрас фиристода мешавад.",
    "integrations.urlReason.redirect":
      "Сервери шумо ба redirect ҷавоб дод. Мо redirect-ро пайгирӣ намекунем — суроғаи НИҲОИРО гузоред.",
    "integrations.urlReason.unknown":
      "Суроға аз санҷиши бехатарӣ нагузашт. Хост, схема ва портро санҷед.",
  },
  ru: {
    "integrations.urlReason.url_empty": "Адрес пуст — впишите полный URL.",
    "integrations.urlReason.url_too_long":
      "Адрес длиннее 2048 символов — сократите его.",
    "integrations.urlReason.url_malformed":
      "Структуру адреса не удалось разобрать — проверьте вид https://example.com/hook.",
    "integrations.urlReason.scheme":
      "Принимается только https. Адреса http, file и ftp отклоняются.",
    "integrations.urlReason.userinfo":
      "В адресе есть логин и пароль (часть до @). Уберите их — передавайте учётные данные дополнительным заголовком.",
    "integrations.urlReason.host_missing": "В адресе нет хоста — укажите домен.",
    "integrations.urlReason.port": "Разрешён только порт 443 — другой порт отклоняется.",
    "integrations.urlReason.dns_failed":
      "Хост не разрешился: такого домена нет или DNS не ответил. Проверьте написание домена.",
    "integrations.urlReason.loopback":
      "Адрес указывает на сам сервер (localhost). Укажите хост, доступный из интернета.",
    "integrations.urlReason.link_local":
      "Адрес попадает в link-local (например, сервис метаданных облака) и запрещён категорически.",
    "integrations.urlReason.private_ip":
      "Хост разрешается в ЧАСТНУЮ сеть (10.x, 172.16–31.x, 192.168.x). Webhook отправляется только на публичный адрес.",
    "integrations.urlReason.unspecified":
      "Адрес 0.0.0.0 или :: — он означает «эта машина» и не принимается.",
    "integrations.urlReason.multicast": "Multicast-адрес для webhook не работает.",
    "integrations.urlReason.reserved": "Адрес попадает в зарезервированное пространство.",
    "integrations.urlReason.shared_address_space":
      "Адрес попадает в общее пространство CGNAT (100.64.0.0/10) — в облаке и Kubernetes это ВНУТРЕННЯЯ сеть. Укажите публичный хост.",
    "integrations.urlReason.not_global":
      "Адрес не является публичным (специальный диапазон IANA). Webhook отправляется только на адрес, доступный из интернета.",
    "integrations.urlReason.redirect":
      "Ваш сервер ответил редиректом. Мы не следуем за редиректами — укажите КОНЕЧНЫЙ адрес.",
    "integrations.urlReason.unknown":
      "Адрес не прошёл проверку безопасности. Проверьте хост, схему и порт.",
  },
  en: {
    "integrations.urlReason.url_empty": "The URL is empty — enter the full address.",
    "integrations.urlReason.url_too_long":
      "The URL is longer than 2048 characters — shorten it.",
    "integrations.urlReason.url_malformed":
      "The URL could not be parsed — check the https://example.com/hook shape.",
    "integrations.urlReason.scheme":
      "Only https is accepted. http, file and ftp addresses are rejected.",
    "integrations.urlReason.userinfo":
      "The URL contains a username and password (the part before @). Remove them — send credentials in an extra header instead.",
    "integrations.urlReason.host_missing": "The URL has no host — enter a domain.",
    "integrations.urlReason.port": "Only port 443 is allowed — any other port is rejected.",
    "integrations.urlReason.dns_failed":
      "The host did not resolve: the domain does not exist or DNS did not answer. Check the spelling.",
    "integrations.urlReason.loopback":
      "The address points at the server itself (localhost). Use a host reachable from the internet.",
    "integrations.urlReason.link_local":
      "The address falls into link-local space (for example a cloud metadata service) and is strictly forbidden.",
    "integrations.urlReason.private_ip":
      "The host resolves into a PRIVATE network (10.x, 172.16–31.x, 192.168.x). Webhooks are only sent to public addresses.",
    "integrations.urlReason.unspecified":
      "The address is 0.0.0.0 or :: — that means «this machine» and is not accepted.",
    "integrations.urlReason.multicast": "A multicast address does not work for webhooks.",
    "integrations.urlReason.reserved": "The address falls into reserved space.",
    "integrations.urlReason.shared_address_space":
      "The address falls into CGNAT shared space (100.64.0.0/10) — in cloud and Kubernetes that is an INTERNAL network. Use a public host.",
    "integrations.urlReason.not_global":
      "The address is not public (an IANA special-purpose range). A webhook is only sent to an internet-reachable address.",
    "integrations.urlReason.redirect":
      "Your server answered with a redirect. We never follow redirects — enter the FINAL address.",
    "integrations.urlReason.unknown":
      "The URL did not pass the safety check. Check the host, scheme and port.",
  },
};

/** Номи доменҳои каталоги рӯйдод — `event_catalog.EVENT_DOMAINS`. */
export const eventDomains: IntegrationsNamespace = {
  tg: {
    "integrations.eventDomain.construction": "Сохтмон",
    "integrations.eventDomain.procurement": "Таъминот",
    "integrations.eventDomain.warehouse": "Анбор",
    "integrations.eventDomain.equipment": "Таҷҳизот",
    "integrations.eventDomain.finance": "Молия",
    "integrations.eventDomain.workforce": "Кадрҳо",
    "integrations.eventDomain.portal": "Портали муштарӣ",
    "integrations.eventDomain.executive": "Роҳбарият",
    "integrations.eventDomain.properties": "Объектҳо",
    "integrations.eventDomain.crm": "CRM",
    "integrations.eventDomain.reservations": "Бандкунӣ",
    // Phase 13: домени каталог `documents`, вале кодҳо бо `approval.`
    // оғоз мешаванд — ниг. эзоҳи `WEBHOOK_EVENT_CODES`.
    "integrations.eventDomain.documents": "Ҳуҷҷат ва тасдиқ",
    // Phase 14: домени каталог `notifications`, вале кодҳо бо `message.` ва
    // `automation.` оғоз мешаванд — ҳамон қоидаи боло.
    "integrations.eventDomain.notifications": "Иртибот",
  },
  ru: {
    "integrations.eventDomain.construction": "Строительство",
    "integrations.eventDomain.procurement": "Закупки",
    "integrations.eventDomain.warehouse": "Склад",
    "integrations.eventDomain.equipment": "Оборудование",
    "integrations.eventDomain.finance": "Финансы",
    "integrations.eventDomain.workforce": "Кадры",
    "integrations.eventDomain.portal": "Портал клиента",
    "integrations.eventDomain.executive": "Руководство",
    "integrations.eventDomain.properties": "Объекты",
    "integrations.eventDomain.crm": "CRM",
    "integrations.eventDomain.reservations": "Бронирование",
    "integrations.eventDomain.documents": "Документы и согласование",
    "integrations.eventDomain.notifications": "Коммуникации",
  },
  en: {
    "integrations.eventDomain.construction": "Construction",
    "integrations.eventDomain.procurement": "Procurement",
    "integrations.eventDomain.warehouse": "Warehouse",
    "integrations.eventDomain.equipment": "Equipment",
    "integrations.eventDomain.finance": "Finance",
    "integrations.eventDomain.workforce": "Workforce",
    "integrations.eventDomain.portal": "Customer portal",
    "integrations.eventDomain.executive": "Executive",
    "integrations.eventDomain.properties": "Properties",
    "integrations.eventDomain.crm": "CRM",
    "integrations.eventDomain.reservations": "Reservations",
    "integrations.eventDomain.documents": "Documents and approvals",
    "integrations.eventDomain.notifications": "Communications",
  },
};
