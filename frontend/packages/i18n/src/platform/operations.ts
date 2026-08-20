// Матни саҳифаи «Амалиёт»-и консоли платформа (Phase 17.6) — `platform.operations.`
// ва се namespace-и enum (`platform.attention.`, `platform.deliveryStatus.`,
// `platform.healthCheck.`).
//
// *** ЧАРО МАТНИ ИН САҲИФА АЗ ҲАМА ЭҲТИЁТКОРТАР АСТ ***
// Ҳар ҷумлаи ин ҷо ба саволи «оё система кор мекунад?» ҷавоб медиҳад ва
// ҷавоби НОДУРУСТ гаронтар аз ҷавоби набуда меистад. Аз ин рӯ се қоида:
//
//   1. ҲЕҶ ВАЪДАИ ДУРӮҒ. `celery_workers.worker_count === 0` маънои «дар N
//      сония ҳеҷ кас ҷавоб надод»-ро дорад, на «Celery хомӯш аст» — сабаб
//      метавонад шабакаи суст бошад. Матн маҳз ҳамин фарқро нигоҳ медорад.
//   2. `storage`-и «ok» метавонад маънои «ҳеҷ ченкунӣ ИҶРО НАШУД»-ро дошта
//      бошад (backend-и маҳаллӣ). Аз ин рӯ саҳифа `detail`-и серверро
//      ҲАМЕША чоп мекунад — сабзи бе тавзеҳ дурӯғ мебуд.
//   3. Феҳристи диққат БУРИДА мешавад (ҳадди сатр ба ҳар код) ва матн инро
//      ошкоро мегӯяд: «20 мушкил» ҳеҷ гоҳ набояд ҳамчун «ҳамагӣ 20» хонда
//      шавад.

import type { PlatformNamespace } from "./types";

export const operations: PlatformNamespace = {
  tg: {
    // --- саҳифа ---
    "platform.operations.title": "Амалиёт",
    "platform.operations.subtitle":
      "Чӣ дар система шикастааст ва ба кадом муштарӣ дахл дорад",
    "platform.operations.notice":
      "Ин саҳифа саволи ТЕХНИКӢ мепурсад ва ҳеҷ рақами молиявӣ надорад. Ҳар се нақши платформа онро мебинанд.",
    "platform.operations.window": "Тиреза",
    "platform.operations.windowHours": "соат",
    "platform.operations.windowHint":
      "Тиреза ба ҷамъбаст ва ҳар се рӯйхат дахл дорад; реестри нокомии вазифа тиреза надорад.",
    "platform.operations.generatedAt": "Ҳисоб шуд",
    "platform.operations.refresh": "Аз нав хондан",

    // --- ҷамъбаст ---
    "platform.operations.summary.title": "Ҷамъбаст",
    "platform.operations.summary.endpoints": "Webhook-и муштариён",
    "platform.operations.summary.endpointsTotal": "Ҳамагӣ",
    "platform.operations.summary.endpointsDisabled": "Система хомӯш кард",
    "platform.operations.summary.endpointsDisabledHint":
      "Пас аз нокомии пайдарпай худи система хомӯш кард — рӯйдодҳо аллакай гум мешаванд.",
    "platform.operations.summary.endpointsPaused": "Соҳиб таваққуф кард",
    "platform.operations.summary.deliveries": "Таҳвили webhook дар тиреза",
    "platform.operations.summary.deliveriesTotal": "Ҳамагӣ",
    "platform.operations.summary.deliveriesSucceeded": "Муваффақ",
    "platform.operations.summary.deliveriesFailed": "Ноком",
    "platform.operations.summary.deliveriesExhausted": "Кӯшишҳо сарф шуданд",
    "platform.operations.summary.notifications": "Кӯшиши таҳвили паём дар тиреза",
    "platform.operations.summary.notificationsTotal": "Ҳамагӣ",
    "platform.operations.summary.notificationsSent": "Фиристода шуд",
    "platform.operations.summary.notificationsFailed": "Ноком",
    "platform.operations.summary.notificationsDeferred": "Ба таъхир (соати хомӯшӣ)",
    "platform.operations.summary.tasks": "Нокомии вазифаҳо",
    "platform.operations.summary.tasksOpen": "Кушода",
    "platform.operations.summary.tasksResolved": "Ҳалшуда",
    "platform.operations.summary.tasksHint":
      "Реестри ҶАМЪбаст: як сатр = як ҷуфти (вазифа, синфи истисно). Тиреза ба ин рақам дахл надорад.",
    "platform.operations.summary.apiKeys": "Калидҳои API",
    "platform.operations.summary.apiKeysExpiring": "Ба зудӣ тамом мешаванд",
    "platform.operations.summary.apiKeysWindow": "Тирезаи огоҳӣ (рӯз)",

    // --- феҳристи диққат ---
    "platform.operations.attention.title": "Диққат талаб мекунад",
    "platform.operations.attention.empty": "Ҳеҷ мушкили фаврӣ нест.",
    "platform.operations.attention.total": "Сатрҳои нишондодашуда",
    "platform.operations.attention.noPaging":
      "Ин феҳрист саҳифабандӣ НАДОРАД: он барои ҳар код бо ҳадди сатр бурида мешавад.",
    "platform.operations.attention.truncated":
      "БУРИШ РУХ ДОД: барои ҳадди аққал як код шумораи сатрҳо ба ҳадди боло расид. Шумораи ВОҚЕИИ мушкилот метавонад аз ин зиёд бошад — филтрро танг кунед.",
    "platform.operations.attention.rowLimit": "Ҳадди сатр ба ҳар код",
    "platform.operations.attention.column.severity": "Дараҷа",
    "platform.operations.attention.column.code": "Мушкил",
    "platform.operations.attention.column.company": "Ширкат",
    "platform.operations.attention.column.object": "Объект",
    "platform.operations.attention.column.context": "Тафсилот",
    "platform.operations.attention.filter.severity": "Дараҷа",
    "platform.operations.attention.filter.code": "Мушкил",

    // --- таҳвили webhook ---
    "platform.operations.webhooks.title": "Таҳвили webhook",
    "platform.operations.webhooks.defaultFilter":
      "Пешфарз танҳо ноком ва сарфшуда нишон дода мешаванд — барои дидани ҳама ҳолатро интихоб кунед.",
    "platform.operations.webhooks.column.company": "Ширкат",
    "platform.operations.webhooks.column.endpoint": "Endpoint",
    "platform.operations.webhooks.column.event": "Рӯйдод",
    "platform.operations.webhooks.column.status": "Ҳолат",
    "platform.operations.webhooks.column.attempts": "Кӯшишҳо",
    "platform.operations.webhooks.column.responseStatus": "Коди HTTP",
    "platform.operations.webhooks.column.error": "Хато",
    "platform.operations.webhooks.column.duration": "Давомнокӣ (мс)",
    "platform.operations.webhooks.column.nextAttempt": "Кӯшиши навбатӣ",
    "platform.operations.webhooks.column.createdAt": "Сохта шуд",
    "platform.operations.webhooks.noResponse": "ҷавоб наомад",
    "platform.operations.webhooks.filter.status": "Ҳолат",
    "platform.operations.webhooks.filter.eventCode": "Коди рӯйдод",
    "platform.operations.webhooks.noPayload":
      "Мазмуни дархост ва ҷавоби сервери муштарӣ дар ин ҷо НЕСТ ва ҳеҷ гоҳ нахоҳад буд: он маълумоти худи муштарӣ мебошад.",

    // --- таҳвили огоҳинома ---
    "platform.operations.notifications.title": "Таҳвили огоҳинома",
    "platform.operations.notifications.defaultFilter":
      "Пешфарз танҳо кӯшишҳои НОКОМ нишон дода мешаванд.",
    "platform.operations.notifications.column.company": "Ширкат",
    "platform.operations.notifications.column.type": "Навъи огоҳинома",
    "platform.operations.notifications.column.channel": "Канал",
    "platform.operations.notifications.column.provider": "Provider",
    "platform.operations.notifications.column.status": "Ҳолат",
    "platform.operations.notifications.column.attempt": "Кӯшиш",
    "platform.operations.notifications.column.errorCode": "Коди хато",
    "platform.operations.notifications.column.scheduledFor": "Ба нақша",
    "platform.operations.notifications.column.createdAt": "Сохта шуд",
    "platform.operations.notifications.filter.status": "Ҳолат",
    "platform.operations.notifications.filter.channel": "Канал",
    "platform.operations.notifications.filter.errorCode": "Коди хато",
    "platform.operations.notifications.noContent":
      "Сарлавҳа, матн ва почтаи гиранда дар ин ҷо НЕСТАНД: панел мазмуни паёми муштариро намебинад.",

    // --- нокомии вазифаҳо ---
    "platform.operations.tasks.title": "Нокомии вазифаҳои Celery",
    "platform.operations.tasks.column.task": "Вазифа",
    "platform.operations.tasks.column.queue": "Навбат",
    "platform.operations.tasks.column.exception": "Истисно",
    "platform.operations.tasks.column.message": "Паём",
    "platform.operations.tasks.column.occurrences": "Такрор",
    "platform.operations.tasks.column.firstSeen": "Бори аввал",
    "platform.operations.tasks.column.lastSeen": "Бори охир",
    "platform.operations.tasks.column.lastTaskId": "ID-и охирин иҷро",
    "platform.operations.tasks.column.resolved": "Ҳал шуд",
    "platform.operations.tasks.filter.resolved": "Ҳалшударо нишон деҳ",
    "platform.operations.tasks.filter.search": "Ҷустуҷӯ (номи вазифа ё истисно)",
    "platform.operations.tasks.filter.queue": "Навбат",
    "platform.operations.tasks.action.resolve": "Ҳал шуд",
    "platform.operations.tasks.resolveDenied":
      "Нақши шумо мушкилро МЕБИНАД, вале қайди «ҳал шуд» гузошта наметавонад.",
    "platform.operations.tasks.resolveNote": "Эзоҳ (ихтиёрӣ)",
    "platform.operations.tasks.resolveHint":
      "Сатр ҲАЗФ НАМЕШАВАД ва такрори НАВи ҳамон хато онро дубора мекушояд — ин хомӯшкунаки доимӣ нест.",
    "platform.operations.tasks.tracebackHint":
      "Traceback дар база НЕСТ. Онро аз рӯи ID-и охирин иҷро дар логи сервер ҷӯед.",
    "platform.operations.tasks.done": "Қайд гузошта шуд.",

    // --- саломатӣ ---
    "platform.operations.health.title": "Саломатии вобастагиҳо",
    "platform.operations.health.notice":
      "Ин ченкунии ЗИНДА аст ва ҳеҷ чиз кэш намешавад: рақами кэшшуда маънои «дақиқаи пеш ҳама хуб буд»-ро медошт.",
    "platform.operations.health.check": "Ченкунӣ",
    "platform.operations.health.result": "Натиҷа",
    "platform.operations.health.detail": "Маънои дақиқ",
    "platform.operations.health.latency": "Вақт (мс)",
    "platform.operations.health.ok": "Кор мекунад",
    "platform.operations.health.failed": "Ҷавоб надод",
    "platform.operations.health.statusHealthy": "Ҳамаи ченкуниҳо гузаштанд",
    "platform.operations.health.statusDegraded": "Ҳадди аққал як ченкунӣ нагузашт",
    "platform.operations.health.degradedList": "Нагузаштанд",
    "platform.operations.health.checkedAt": "Ченкунӣ шуд",
    "platform.operations.health.recheck": "Аз нав санҷидан",
    "platform.operations.health.workerCount": "Ҷавоб доданд (worker)",
    "platform.operations.health.workerTimeout": "Мӯҳлати ping (сония)",
    "platform.operations.health.workerZero":
      "Дар мӯҳлати ping ҳеҷ worker ҷавоб надод. Ин ҳатман маънои «Celery хомӯш аст»-ро НАДОРАД — сабаб метавонад шабакаи суст ё бори вазнин бошад.",
    "platform.operations.health.detailMatters":
      "Матни «Маънои дақиқ»-ро ҳатман бихонед: «кор мекунад» барои анбор метавонад маънои «ченкунии шабакавӣ УМУМАН иҷро нашуд»-ро дошта бошад.",

    // --- enum: дараҷаи диққат ---
    "platform.attentionSeverity.critical": "Ҳассос",
    "platform.attentionSeverity.warning": "Огоҳӣ",
    "platform.attentionSeverity.info": "Маълумот",

    // --- enum: коди диққат ---
    "platform.attentionCode.webhook_disabled_by_failures":
      "Endpoint-и webhook аз ҷониби система хомӯш шуд",
    "platform.attentionCode.delivery_exhausted": "Ҳамаи кӯшишҳои таҳвил сарф шуданд",
    "platform.attentionCode.api_key_expiring_soon": "Мӯҳлати калиди API ба охир мерасад",

    // --- enum: ҳолати таҳвили webhook ---
    "platform.webhookDeliveryStatus.pending": "Дар навбат",
    "platform.webhookDeliveryStatus.delivering": "Дар ҷараён",
    "platform.webhookDeliveryStatus.succeeded": "Муваффақ",
    "platform.webhookDeliveryStatus.failed": "Ноком (танзимот)",
    "platform.webhookDeliveryStatus.exhausted": "Кӯшишҳо сарф шуданд",
    "platform.webhookDeliveryStatus.dropped": "Партофта шуд",

    // --- enum: ҳолати кӯшиши огоҳинома ---
    "platform.notificationAttemptStatus.pending": "Дар навбат",
    "platform.notificationAttemptStatus.deferred": "Ба таъхир (соати хомӯшӣ)",
    "platform.notificationAttemptStatus.sent": "Фиристода шуд",
    "platform.notificationAttemptStatus.failed": "Ноком",
    "platform.notificationAttemptStatus.skipped_demo": "Канали намоишӣ — паём нарафт",

    // --- enum: канал ---
    "platform.notificationChannel.in_app": "Дар барнома",
    "platform.notificationChannel.email": "Почта",
    "platform.notificationChannel.sms": "SMS",

    // --- enum: номи ченкунӣ ---
    "platform.healthCheck.database": "Базаи маълумот",
    "platform.healthCheck.cache": "Кэш",
    "platform.healthCheck.broker": "Broker-и навбат",
    "platform.healthCheck.storage": "Анбори файл",
    "platform.healthCheck.celery_workers": "Worker-ҳои Celery",
  },

  ru: {
    "platform.operations.title": "Операции",
    "platform.operations.subtitle": "Что сломалось в системе и какого клиента это касается",
    "platform.operations.notice":
      "Эта страница отвечает на ТЕХНИЧЕСКИЙ вопрос и не содержит финансовых цифр. Её видят все три роли платформы.",
    "platform.operations.window": "Окно",
    "platform.operations.windowHours": "ч",
    "platform.operations.windowHint":
      "Окно действует на сводку и все три списка; реестр сбоев задач окна не имеет.",
    "platform.operations.generatedAt": "Посчитано",
    "platform.operations.refresh": "Перечитать",

    "platform.operations.summary.title": "Сводка",
    "platform.operations.summary.endpoints": "Webhook клиентов",
    "platform.operations.summary.endpointsTotal": "Всего",
    "platform.operations.summary.endpointsDisabled": "Отключила система",
    "platform.operations.summary.endpointsDisabledHint":
      "Система отключила после серии сбоев — события уже теряются.",
    "platform.operations.summary.endpointsPaused": "Приостановил владелец",
    "platform.operations.summary.deliveries": "Доставки webhook в окне",
    "platform.operations.summary.deliveriesTotal": "Всего",
    "platform.operations.summary.deliveriesSucceeded": "Успешно",
    "platform.operations.summary.deliveriesFailed": "Сбой",
    "platform.operations.summary.deliveriesExhausted": "Попытки исчерпаны",
    "platform.operations.summary.notifications": "Попытки доставки уведомлений в окне",
    "platform.operations.summary.notificationsTotal": "Всего",
    "platform.operations.summary.notificationsSent": "Отправлено",
    "platform.operations.summary.notificationsFailed": "Сбой",
    "platform.operations.summary.notificationsDeferred": "Отложено (тихие часы)",
    "platform.operations.summary.tasks": "Сбои задач",
    "platform.operations.summary.tasksOpen": "Открытых",
    "platform.operations.summary.tasksResolved": "Закрытых",
    "platform.operations.summary.tasksHint":
      "Это СВОДНЫЙ реестр: одна строка = пара (задача, класс исключения). Окно на эту цифру не влияет.",
    "platform.operations.summary.apiKeys": "Ключи API",
    "platform.operations.summary.apiKeysExpiring": "Скоро истекут",
    "platform.operations.summary.apiKeysWindow": "Окно предупреждения (дней)",

    "platform.operations.attention.title": "Требует внимания",
    "platform.operations.attention.empty": "Срочных проблем нет.",
    "platform.operations.attention.total": "Показано строк",
    "platform.operations.attention.noPaging":
      "У этой ленты НЕТ постраничной навигации: она обрезается лимитом строк на каждый код.",
    "platform.operations.attention.truncated":
      "ПРОИЗОШЛА ОБРЕЗКА: хотя бы для одного кода число строк достигло предела. Реальных проблем может быть больше — сузьте фильтр.",
    "platform.operations.attention.rowLimit": "Лимит строк на код",
    "platform.operations.attention.column.severity": "Уровень",
    "platform.operations.attention.column.code": "Проблема",
    "platform.operations.attention.column.company": "Компания",
    "platform.operations.attention.column.object": "Объект",
    "platform.operations.attention.column.context": "Детали",
    "platform.operations.attention.filter.severity": "Уровень",
    "platform.operations.attention.filter.code": "Проблема",

    "platform.operations.webhooks.title": "Доставки webhook",
    "platform.operations.webhooks.defaultFilter":
      "По умолчанию показаны только сбойные и исчерпанные — выберите статус, чтобы увидеть остальные.",
    "platform.operations.webhooks.column.company": "Компания",
    "platform.operations.webhooks.column.endpoint": "Endpoint",
    "platform.operations.webhooks.column.event": "Событие",
    "platform.operations.webhooks.column.status": "Статус",
    "platform.operations.webhooks.column.attempts": "Попытки",
    "platform.operations.webhooks.column.responseStatus": "Код HTTP",
    "platform.operations.webhooks.column.error": "Ошибка",
    "platform.operations.webhooks.column.duration": "Длительность (мс)",
    "platform.operations.webhooks.column.nextAttempt": "Следующая попытка",
    "platform.operations.webhooks.column.createdAt": "Создано",
    "platform.operations.webhooks.noResponse": "ответа не было",
    "platform.operations.webhooks.filter.status": "Статус",
    "platform.operations.webhooks.filter.eventCode": "Код события",
    "platform.operations.webhooks.noPayload":
      "Тела запроса и ответа сервера клиента здесь НЕТ и не будет: это данные самого клиента.",

    "platform.operations.notifications.title": "Доставки уведомлений",
    "platform.operations.notifications.defaultFilter":
      "По умолчанию показаны только СБОЙНЫЕ попытки.",
    "platform.operations.notifications.column.company": "Компания",
    "platform.operations.notifications.column.type": "Тип уведомления",
    "platform.operations.notifications.column.channel": "Канал",
    "platform.operations.notifications.column.provider": "Provider",
    "platform.operations.notifications.column.status": "Статус",
    "platform.operations.notifications.column.attempt": "Попытка",
    "platform.operations.notifications.column.errorCode": "Код ошибки",
    "platform.operations.notifications.column.scheduledFor": "Запланировано",
    "platform.operations.notifications.column.createdAt": "Создано",
    "platform.operations.notifications.filter.status": "Статус",
    "platform.operations.notifications.filter.channel": "Канал",
    "platform.operations.notifications.filter.errorCode": "Код ошибки",
    "platform.operations.notifications.noContent":
      "Заголовка, текста и адреса получателя здесь НЕТ: панель не видит содержимое сообщений клиента.",

    "platform.operations.tasks.title": "Сбои задач Celery",
    "platform.operations.tasks.column.task": "Задача",
    "platform.operations.tasks.column.queue": "Очередь",
    "platform.operations.tasks.column.exception": "Исключение",
    "platform.operations.tasks.column.message": "Сообщение",
    "platform.operations.tasks.column.occurrences": "Повторов",
    "platform.operations.tasks.column.firstSeen": "Впервые",
    "platform.operations.tasks.column.lastSeen": "Последний раз",
    "platform.operations.tasks.column.lastTaskId": "ID последнего запуска",
    "platform.operations.tasks.column.resolved": "Закрыто",
    "platform.operations.tasks.filter.resolved": "Показать закрытые",
    "platform.operations.tasks.filter.search": "Поиск (имя задачи или исключение)",
    "platform.operations.tasks.filter.queue": "Очередь",
    "platform.operations.tasks.action.resolve": "Закрыть",
    "platform.operations.tasks.resolveDenied":
      "Ваша роль ВИДИТ проблему, но не может отметить её решённой.",
    "platform.operations.tasks.resolveNote": "Заметка (необязательно)",
    "platform.operations.tasks.resolveHint":
      "Строка НЕ удаляется, и НОВОЕ повторение той же ошибки откроет её снова — это не постоянный глушитель.",
    "platform.operations.tasks.tracebackHint":
      "Traceback в базе НЕ хранится. Ищите его в логе сервера по ID последнего запуска.",
    "platform.operations.tasks.done": "Отметка поставлена.",

    "platform.operations.health.title": "Здоровье зависимостей",
    "platform.operations.health.notice":
      "Это ЖИВАЯ проверка, ничего не кэшируется: кэшированное число означало бы «минуту назад всё было хорошо».",
    "platform.operations.health.check": "Проверка",
    "platform.operations.health.result": "Результат",
    "platform.operations.health.detail": "Точное значение",
    "platform.operations.health.latency": "Время (мс)",
    "platform.operations.health.ok": "Работает",
    "platform.operations.health.failed": "Не ответила",
    "platform.operations.health.statusHealthy": "Все проверки прошли",
    "platform.operations.health.statusDegraded": "Хотя бы одна проверка не прошла",
    "platform.operations.health.degradedList": "Не прошли",
    "platform.operations.health.checkedAt": "Проверено",
    "platform.operations.health.recheck": "Проверить заново",
    "platform.operations.health.workerCount": "Ответили (worker)",
    "platform.operations.health.workerTimeout": "Таймаут ping (сек)",
    "platform.operations.health.workerZero":
      "За время ping ни один worker не ответил. Это НЕ обязательно означает «Celery выключен» — причиной может быть медленная сеть или высокая нагрузка.",
    "platform.operations.health.detailMatters":
      "Обязательно читайте «Точное значение»: «работает» для хранилища может означать «сетевая проверка ВООБЩЕ не выполнялась».",

    "platform.attentionSeverity.critical": "Критично",
    "platform.attentionSeverity.warning": "Предупреждение",
    "platform.attentionSeverity.info": "Информация",

    "platform.attentionCode.webhook_disabled_by_failures":
      "Endpoint webhook отключён системой",
    "platform.attentionCode.delivery_exhausted": "Все попытки доставки исчерпаны",
    "platform.attentionCode.api_key_expiring_soon": "Срок ключа API истекает",

    "platform.webhookDeliveryStatus.pending": "В очереди",
    "platform.webhookDeliveryStatus.delivering": "В процессе",
    "platform.webhookDeliveryStatus.succeeded": "Успешно",
    "platform.webhookDeliveryStatus.failed": "Сбой (настройка)",
    "platform.webhookDeliveryStatus.exhausted": "Попытки исчерпаны",
    "platform.webhookDeliveryStatus.dropped": "Отброшено",

    "platform.notificationAttemptStatus.pending": "В очереди",
    "platform.notificationAttemptStatus.deferred": "Отложено (тихие часы)",
    "platform.notificationAttemptStatus.sent": "Отправлено",
    "platform.notificationAttemptStatus.failed": "Сбой",
    "platform.notificationAttemptStatus.skipped_demo":
      "Демо-канал — сообщение никуда не ушло",

    "platform.notificationChannel.in_app": "В приложении",
    "platform.notificationChannel.email": "Почта",
    "platform.notificationChannel.sms": "SMS",

    "platform.healthCheck.database": "База данных",
    "platform.healthCheck.cache": "Кэш",
    "platform.healthCheck.broker": "Broker очереди",
    "platform.healthCheck.storage": "Файловое хранилище",
    "platform.healthCheck.celery_workers": "Worker-ы Celery",
  },

  en: {
    "platform.operations.title": "Operations",
    "platform.operations.subtitle": "What is broken in the system and which customer it touches",
    "platform.operations.notice":
      "This page answers a TECHNICAL question and holds no financial figures. All three platform roles can see it.",
    "platform.operations.window": "Window",
    "platform.operations.windowHours": "h",
    "platform.operations.windowHint":
      "The window applies to the summary and all three lists; the task-failure registry has no window.",
    "platform.operations.generatedAt": "Computed at",
    "platform.operations.refresh": "Reload",

    "platform.operations.summary.title": "Summary",
    "platform.operations.summary.endpoints": "Customer webhooks",
    "platform.operations.summary.endpointsTotal": "Total",
    "platform.operations.summary.endpointsDisabled": "Disabled by the system",
    "platform.operations.summary.endpointsDisabledHint":
      "The system switched them off after repeated failures — events are already being lost.",
    "platform.operations.summary.endpointsPaused": "Paused by the owner",
    "platform.operations.summary.deliveries": "Webhook deliveries in the window",
    "platform.operations.summary.deliveriesTotal": "Total",
    "platform.operations.summary.deliveriesSucceeded": "Succeeded",
    "platform.operations.summary.deliveriesFailed": "Failed",
    "platform.operations.summary.deliveriesExhausted": "Attempts exhausted",
    "platform.operations.summary.notifications": "Notification attempts in the window",
    "platform.operations.summary.notificationsTotal": "Total",
    "platform.operations.summary.notificationsSent": "Sent",
    "platform.operations.summary.notificationsFailed": "Failed",
    "platform.operations.summary.notificationsDeferred": "Deferred (quiet hours)",
    "platform.operations.summary.tasks": "Task failures",
    "platform.operations.summary.tasksOpen": "Open",
    "platform.operations.summary.tasksResolved": "Resolved",
    "platform.operations.summary.tasksHint":
      "This is an AGGREGATE registry: one row = one (task, exception class) pair. The window does not affect this figure.",
    "platform.operations.summary.apiKeys": "API keys",
    "platform.operations.summary.apiKeysExpiring": "Expiring soon",
    "platform.operations.summary.apiKeysWindow": "Warning window (days)",

    "platform.operations.attention.title": "Needs attention",
    "platform.operations.attention.empty": "No urgent problems.",
    "platform.operations.attention.total": "Rows shown",
    "platform.operations.attention.noPaging":
      "This feed has NO pagination: it is cut by a row limit applied per problem code.",
    "platform.operations.attention.truncated":
      "TRUNCATION HAPPENED: at least one code reached the row limit. The real number of problems may be higher — narrow the filter.",
    "platform.operations.attention.rowLimit": "Row limit per code",
    "platform.operations.attention.column.severity": "Severity",
    "platform.operations.attention.column.code": "Problem",
    "platform.operations.attention.column.company": "Company",
    "platform.operations.attention.column.object": "Object",
    "platform.operations.attention.column.context": "Details",
    "platform.operations.attention.filter.severity": "Severity",
    "platform.operations.attention.filter.code": "Problem",

    "platform.operations.webhooks.title": "Webhook deliveries",
    "platform.operations.webhooks.defaultFilter":
      "By default only failed and exhausted rows are shown — pick a status to see the rest.",
    "platform.operations.webhooks.column.company": "Company",
    "platform.operations.webhooks.column.endpoint": "Endpoint",
    "platform.operations.webhooks.column.event": "Event",
    "platform.operations.webhooks.column.status": "Status",
    "platform.operations.webhooks.column.attempts": "Attempts",
    "platform.operations.webhooks.column.responseStatus": "HTTP code",
    "platform.operations.webhooks.column.error": "Error",
    "platform.operations.webhooks.column.duration": "Duration (ms)",
    "platform.operations.webhooks.column.nextAttempt": "Next attempt",
    "platform.operations.webhooks.column.createdAt": "Created",
    "platform.operations.webhooks.noResponse": "no response",
    "platform.operations.webhooks.filter.status": "Status",
    "platform.operations.webhooks.filter.eventCode": "Event code",
    "platform.operations.webhooks.noPayload":
      "The request payload and the customer server's response are NOT here and never will be: that is the customer's own data.",

    "platform.operations.notifications.title": "Notification deliveries",
    "platform.operations.notifications.defaultFilter":
      "By default only FAILED attempts are shown.",
    "platform.operations.notifications.column.company": "Company",
    "platform.operations.notifications.column.type": "Notification type",
    "platform.operations.notifications.column.channel": "Channel",
    "platform.operations.notifications.column.provider": "Provider",
    "platform.operations.notifications.column.status": "Status",
    "platform.operations.notifications.column.attempt": "Attempt",
    "platform.operations.notifications.column.errorCode": "Error code",
    "platform.operations.notifications.column.scheduledFor": "Scheduled for",
    "platform.operations.notifications.column.createdAt": "Created",
    "platform.operations.notifications.filter.status": "Status",
    "platform.operations.notifications.filter.channel": "Channel",
    "platform.operations.notifications.filter.errorCode": "Error code",
    "platform.operations.notifications.noContent":
      "The title, body and recipient address are NOT here: the console never sees customer message content.",

    "platform.operations.tasks.title": "Celery task failures",
    "platform.operations.tasks.column.task": "Task",
    "platform.operations.tasks.column.queue": "Queue",
    "platform.operations.tasks.column.exception": "Exception",
    "platform.operations.tasks.column.message": "Message",
    "platform.operations.tasks.column.occurrences": "Occurrences",
    "platform.operations.tasks.column.firstSeen": "First seen",
    "platform.operations.tasks.column.lastSeen": "Last seen",
    "platform.operations.tasks.column.lastTaskId": "Last run id",
    "platform.operations.tasks.column.resolved": "Resolved",
    "platform.operations.tasks.filter.resolved": "Show resolved",
    "platform.operations.tasks.filter.search": "Search (task name or exception)",
    "platform.operations.tasks.filter.queue": "Queue",
    "platform.operations.tasks.action.resolve": "Mark resolved",
    "platform.operations.tasks.resolveDenied":
      "Your role can SEE the problem but cannot mark it resolved.",
    "platform.operations.tasks.resolveNote": "Note (optional)",
    "platform.operations.tasks.resolveHint":
      "The row is NOT deleted, and a NEW occurrence of the same error reopens it — this is not a permanent mute.",
    "platform.operations.tasks.tracebackHint":
      "The traceback is NOT stored in the database. Look it up in the server log by the last run id.",
    "platform.operations.tasks.done": "The note was saved.",

    "platform.operations.health.title": "Dependency health",
    "platform.operations.health.notice":
      "This is a LIVE probe and nothing is cached: a cached number would only say «a minute ago everything was fine».",
    "platform.operations.health.check": "Check",
    "platform.operations.health.result": "Result",
    "platform.operations.health.detail": "Exact meaning",
    "platform.operations.health.latency": "Time (ms)",
    "platform.operations.health.ok": "Working",
    "platform.operations.health.failed": "No answer",
    "platform.operations.health.statusHealthy": "All checks passed",
    "platform.operations.health.statusDegraded": "At least one check did not pass",
    "platform.operations.health.degradedList": "Did not pass",
    "platform.operations.health.checkedAt": "Checked at",
    "platform.operations.health.recheck": "Check again",
    "platform.operations.health.workerCount": "Answered (workers)",
    "platform.operations.health.workerTimeout": "Ping timeout (s)",
    "platform.operations.health.workerZero":
      "No worker answered within the ping timeout. This does NOT necessarily mean «Celery is down» — a slow network or heavy load can cause it too.",
    "platform.operations.health.detailMatters":
      "Always read «Exact meaning»: «working» for storage can mean «no network check was performed at all».",

    "platform.attentionSeverity.critical": "Critical",
    "platform.attentionSeverity.warning": "Warning",
    "platform.attentionSeverity.info": "Info",

    "platform.attentionCode.webhook_disabled_by_failures":
      "Webhook endpoint disabled by the system",
    "platform.attentionCode.delivery_exhausted": "All delivery attempts exhausted",
    "platform.attentionCode.api_key_expiring_soon": "API key is about to expire",

    "platform.webhookDeliveryStatus.pending": "Queued",
    "platform.webhookDeliveryStatus.delivering": "In flight",
    "platform.webhookDeliveryStatus.succeeded": "Succeeded",
    "platform.webhookDeliveryStatus.failed": "Failed (configuration)",
    "platform.webhookDeliveryStatus.exhausted": "Attempts exhausted",
    "platform.webhookDeliveryStatus.dropped": "Dropped",

    "platform.notificationAttemptStatus.pending": "Queued",
    "platform.notificationAttemptStatus.deferred": "Deferred (quiet hours)",
    "platform.notificationAttemptStatus.sent": "Sent",
    "platform.notificationAttemptStatus.failed": "Failed",
    "platform.notificationAttemptStatus.skipped_demo": "Demo channel — nothing was sent",

    "platform.notificationChannel.in_app": "In-app",
    "platform.notificationChannel.email": "Email",
    "platform.notificationChannel.sms": "SMS",

    "platform.healthCheck.database": "Database",
    "platform.healthCheck.cache": "Cache",
    "platform.healthCheck.broker": "Queue broker",
    "platform.healthCheck.storage": "File storage",
    "platform.healthCheck.celery_workers": "Celery workers",
  },
};
